const express = require('express');
const router = express.Router();
const db = require('../database/db');
const upload = require('../middleware/upload');
const { verifyToken, isAdmin } = require('../middleware/auth');

// Helper to log audit actions
const logAction = (adminId, action) => {
  db.insert('audit', {
    adminId,
    action,
    timestamp: new Date().toISOString()
  });
};

// Admin: Post Notice (with attachment)
router.post('/post', verifyToken, isAdmin, upload.single('noticeAttachment'), (req, res) => {
  try {
    const { title, description, priority } = req.body;

    if (!title || !description) {
      return res.status(400).json({ success: false, message: 'Title and description are required' });
    }

    let attachmentPath = '';
    if (req.file) {
      attachmentPath = `/uploads/notices/${req.file.filename}`;
    }

    const notice = db.insert('notices', {
      title,
      description,
      priority: priority || 'Normal', // Normal, Urgent
      attachmentUrl: attachmentPath,
      date: new Date().toISOString().split('T')[0]
    });

    logAction(req.userId, `Posted Notice: ${title} (${priority} priority)`);

    // Dispatch SMS Alert to all approved cadets if priority is Urgent
    if (priority === 'Urgent') {
      try {
        const { sendSMS } = require('../utils/smsService');
        const approvedCadets = db.find('cadets', { status: 'approved' });
        approvedCadets.forEach(cadet => {
          if (cadet.mobileNumber) {
            sendSMS(
              cadet.mobileNumber,
              `ALERT: AIT Pune NCC Unit has posted an URGENT notice: "${title}". Please log in to your cadet portal.`,
              cadet.fullName
            );
          }
        });
      } catch (smsErr) {
        console.error('Error dispatching notice SMS:', smsErr);
      }
    }

    res.status(201).json({ success: true, message: 'Notice posted successfully!', notice });
  } catch (error) {
    console.error('Error posting notice:', error);
    res.status(500).json({ success: false, message: 'Server error posting notice' });
  }
});

// Public / Cadet: Get All Notices
router.get('/all', (req, res) => {
  try {
    const notices = db.read('notices');
    
    // Sort notices: Urgent ones first, then by date descending
    const sortedNotices = [...notices].sort((a, b) => {
      if (a.priority === 'Urgent' && b.priority !== 'Urgent') return -1;
      if (a.priority !== 'Urgent' && b.priority === 'Urgent') return 1;
      return new Date(b.createdAt) - new Date(a.createdAt);
    });

    res.json({ success: true, notices: sortedNotices });
  } catch (error) {
    console.error('Error loading notices:', error);
    res.status(500).json({ success: false, message: 'Server error' });
  }
});

// Admin: Delete Notice
router.delete('/:id', verifyToken, isAdmin, (req, res) => {
  try {
    const { id } = req.params;
    const notice = db.findOne('notices', { id });
    if (!notice) {
      return res.status(404).json({ success: false, message: 'Notice not found' });
    }

    db.delete('notices', { id });
    logAction(req.userId, `Deleted Notice: ${notice.title}`);

    res.json({ success: true, message: 'Notice deleted successfully' });
  } catch (error) {
    console.error('Error deleting notice:', error);
    res.status(500).json({ success: false, message: 'Server error' });
  }
});

// Admin: Fetch Contact Messages (to match frontend api.get('/notices/contact-messages'))
router.get('/contact-messages', verifyToken, isAdmin, (req, res) => {
  try {
    const messages = db.read('messages');
    res.json({ success: true, messages: messages.reverse() });
  } catch (error) {
    console.error('Error fetching contact messages:', error);
    res.status(500).json({ success: false, message: 'Server error' });
  }
});

module.exports = router;
