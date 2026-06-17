require('dotenv').config();
const express = require('express');
const cors = require('cors');
const path = require('path');
const fs = require('fs');
const db = require('./database/db');
const { verifyToken, isAdmin } = require('./middleware/auth');

const app = express();
const PORT = 5001; // forced port to avoid conflict

// Enable CORS
app.use(cors());

// Parse JSON & URL-encoded bodies
app.use(express.json({ limit: '10mb' }));
app.use(express.urlencoded({ limit: '10mb', extended: true }));

// Serve Uploaded Files
app.use('/uploads', express.static(path.join(__dirname, 'uploads')));

// Ensure Uploads folder exists
const uploadsPath = path.join(__dirname, 'uploads');
if (!fs.existsSync(uploadsPath)) {
  fs.mkdirSync(uploadsPath);
}

// Routes
app.use('/api/auth', require('./routes/auth'));
app.use('/api/cadets', require('./routes/cadets'));
app.use('/api/attendance', require('./routes/attendance'));
app.use('/api/session', require('./routes/session'));
app.use('/api/leaves', require('./routes/leaves'));
app.use('/api/duties', require('./routes/duties'));
app.use('/api/camps', require('./routes/camps'));
app.use('/api/notices', require('./routes/notices'));
app.use('/api/notifications', require('./routes/notifications'));
app.use('/api/audit', require('./routes/audit'));

// Admin Dashboard Analytics Stats Route
app.get('/api/admin/stats', verifyToken, isAdmin, (req, res) => {
  try {
    const cadets = db.read('cadets');
    const sessions = db.read('sessions');
    const records = db.read('records');
    const leaves = db.read('leaves');
    const duties = db.read('duties');

    // 1. Cadet counts
    const totalCadets = cadets.filter(c => c.status === 'approved').length;
    const pendingCadets = cadets.filter(c => c.status === 'pending').length;

    // 2. SDS / SWS division
    const sdsCount = cadets.filter(c => c.status === 'approved' && c.sdsSws === 'SDS').length;
    const swsCount = cadets.filter(c => c.status === 'approved' && c.sdsSws === 'SWS').length;

    // 3. Attendance Analytics
    const closedSessions = sessions.filter(s => s.status === 'closed');
    const totalRecords = records.length;
    const presentRecords = records.filter(r => r.status === 'Present').length;
    
    // Average attendance rate across closed sessions
    let overallAttendanceRate = '100.0';
    if (closedSessions.length > 0 && totalCadets > 0) {
      const totalPossibleAttendances = closedSessions.length * totalCadets;
      // We calculate present + leave as attended (leaves are excused)
      const excusedAttendances = records.filter(r => r.status === 'Present' || r.status === 'Leave').length;
      overallAttendanceRate = ((excusedAttendances / totalPossibleAttendances) * 100).toFixed(1);
    }

    // 4. Leave Statistics
    const pendingLeaves = leaves.filter(l => l.status === 'pending').length;
    const activeLeaves = leaves.filter(l => {
      const today = new Date().toISOString().split('T')[0];
      return l.status === 'approved' && today >= l.fromDate && today <= l.toDate;
    }).length;

    // 5. Duty Statistics
    const pendingDuties = duties.filter(d => d.status === 'pending').length;
    const completedDuties = duties.filter(d => d.status === 'completed').length;

    // 6. Latest session attendance snapshot (if any closed session exists)
    let latestSessionSnapshot = null;
    if (closedSessions.length > 0) {
      const latestSession = [...closedSessions].sort((a, b) => new Date(b.createdAt) - new Date(a.createdAt))[0];
      const sessionRecords = records.filter(r => r.sessionId === latestSession.id);
      
      latestSessionSnapshot = {
        title: latestSession.title,
        date: latestSession.date,
        present: sessionRecords.filter(r => r.status === 'Present').length,
        absent: sessionRecords.filter(r => r.status === 'Absent').length,
        leave: sessionRecords.filter(r => r.status === 'Leave').length
      };
    }

    res.json({
      success: true,
      stats: {
        totalCadets,
        pendingCadets,
        sdsCount,
        swsCount,
        overallAttendanceRate,
        pendingLeaves,
        activeLeaves,
        pendingDuties,
        completedDuties,
        latestSessionSnapshot
      }
    });
  } catch (error) {
    console.error('Error compiling dashboard stats:', error);
    res.status(500).json({ success: false, message: 'Server error loading stats' });
  }
});

// Admin: Fetch SMS logs
app.get('/api/admin/sms-logs', verifyToken, isAdmin, (req, res) => {
  try {
    const logs = db.read('sms_logs');
    res.json({ success: true, logs: logs.reverse() });
  } catch (error) {
    console.error('Error fetching SMS logs:', error);
    res.status(500).json({ success: false, message: 'Server error' });
  }
});

// Public Contact Message Submit Route
app.post('/api/contact', (req, res) => {
  try {
    const { fullName, email, subject, message } = req.body;
    if (!fullName || !email || !subject || !message) {
      return res.status(400).json({ success: false, message: 'All fields are required' });
    }
    const newMessage = db.insert('messages', {
      fullName,
      email,
      subject,
      message,
      status: 'unread'
    });
    res.status(201).json({ success: true, message: 'Message sent successfully!', contactMessage: newMessage });
  } catch (error) {
    console.error('Error saving contact message:', error);
    res.status(500).json({ success: false, message: 'Server error saving message' });
  }
});

// Admin: Fetch Contact Messages
app.get('/api/admin/contact-messages', verifyToken, isAdmin, (req, res) => {
  try {
    const messages = db.read('messages');
    res.json({ success: true, messages: messages.reverse() });
  } catch (error) {
    console.error('Error fetching contact messages:', error);
    res.status(500).json({ success: false, message: 'Server error' });
  }
});

// Admin: Delete Contact Message
app.delete('/api/admin/contact-messages/:id', verifyToken, isAdmin, (req, res) => {
  try {
    const { id } = req.params;
    db.delete('messages', { id });
    res.json({ success: true, message: 'Message deleted successfully' });
  } catch (error) {
    console.error('Error deleting contact message:', error);
    res.status(500).json({ success: false, message: 'Server error' });
  }
});


// Root Route
app.get('/', (req, res) => {
  res.send('NCC Cadet Portal API is running.');
});

// Start Server
app.listen(PORT, () => {
  console.log(`Server is running on port ${PORT}`);
});
