const express = require('express');
const router = express.Router();
const db = require('../database/db');
const { verifyToken, isAdmin } = require('../middleware/auth');

// Helper to compute Euclidean distance between two vectors (128 floats)
const getEuclideanDistance = (vec1, vec2) => {
  if (!vec1 || !vec2 || vec1.length !== vec2.length) return 999;
  let sum = 0;
  for (let i = 0; i < vec1.length; i++) {
    sum += Math.pow(vec1[i] - vec2[i], 2);
  }
  return Math.sqrt(sum);
};

// Admin: Create & Start Attendance Session
router.post('/session', verifyToken, isAdmin, (req, res) => {
  try {
    const { title, type } = req.body; // type: Daily Parade, Academic Parade, Camp, Special Duty

    if (!title || !type) {
      return res.status(400).json({ success: false, message: 'Title and Session Type are required' });
    }

    // Check if there is already an active session
    const activeSession = db.findOne('sessions', { status: 'active' });
    if (activeSession) {
      return res.status(400).json({
        success: false,
        message: `Session '${activeSession.title}' is already active. Close it before starting a new one.`
      });
    }

    const session = db.insert('sessions', {
      title,
      type,
      status: 'active',
      date: new Date().toISOString().split('T')[0],
      createdBy: req.userId
    });

    db.insert('audit', {
      adminId: req.userId,
      action: `Started Attendance Session: ${title} (${type})`,
      timestamp: new Date().toISOString()
    });

    res.status(201).json({ success: true, session });
  } catch (error) {
    console.error('Error starting session:', error);
    res.status(500).json({ success: false, message: 'Server error starting session' });
  }
});

// Admin: Close Active Session & Auto-mark remaining as Absent/Leave
router.post('/session/:id/close', verifyToken, isAdmin, (req, res) => {
  try {
    const { id } = req.params;
    const session = db.findOne('sessions', { id, status: 'active' });

    if (!session) {
      return res.status(404).json({ success: false, message: 'Active session not found' });
    }

    const cadets = db.find('cadets', { status: 'approved' });
    const records = db.find('records', { sessionId: id });
    const sessionDate = session.date;

    let markedAbsent = 0;
    let markedLeave = 0;

    cadets.forEach(cadet => {
      // Check if cadet already marked present/absent
      const hasRecord = records.find(r => r.cadetId === cadet.id);
      if (!hasRecord) {
        // Check if cadet is on approved leave on this date
        const leaves = db.find('leaves', { cadetId: cadet.id, status: 'approved' });
        const isOnLeave = leaves.some(leave => {
          return sessionDate >= leave.fromDate && sessionDate <= leave.toDate;
        });

        if (isOnLeave) {
          db.insert('records', {
            cadetId: cadet.id,
            sessionId: id,
            status: 'Leave',
            timestamp: new Date().toISOString(),
            deviceInfo: 'Auto-marked on leave'
          });
          markedLeave++;
        } else {
          db.insert('records', {
            cadetId: cadet.id,
            sessionId: id,
            status: 'Absent',
            timestamp: new Date().toISOString(),
            deviceInfo: 'Auto-marked absent on session close'
          });
          markedAbsent++;
        }
      }
    });

    // Update session status to closed
    db.update('sessions', { id }, { status: 'closed' });

    db.insert('audit', {
      adminId: req.userId,
      action: `Closed Attendance Session: ${session.title}. Marked ${markedAbsent} Absent, ${markedLeave} Leave.`,
      timestamp: new Date().toISOString()
    });

    res.json({
      success: true,
      message: `Session closed successfully. Marked ${markedAbsent} cadets Absent and ${markedLeave} on Leave.`
    });
  } catch (error) {
    console.error('Error closing session:', error);
    res.status(500).json({ success: false, message: 'Server error closing session' });
  }
});

// Get Active Session
router.get('/session/active', verifyToken, (req, res) => {
  try {
    const session = db.findOne('sessions', { status: 'active' });
    res.json({ success: true, session });
  } catch (error) {
    console.error('Error fetching active session:', error);
    res.status(500).json({ success: false, message: 'Server error' });
  }
});

// Get All Sessions
router.get('/sessions', verifyToken, (req, res) => {
  try {
    const sessions = db.read('sessions');
    res.json({ success: true, sessions: sessions.reverse() });
  } catch (error) {
    console.error('Error fetching sessions:', error);
    res.status(500).json({ success: false, message: 'Server error' });
  }
});

// Cadet: Smart Face Recognition Scan Endpoint
router.post('/scan', verifyToken, (req, res) => {
  try {
    const { sessionId, faceDescriptor, deviceInfo, livenessVerified } = req.body;

    if (!sessionId || !faceDescriptor) {
      return res.status(400).json({ success: false, message: 'Session ID and face descriptor are required' });
    }

    // 1. Verify session is active
    const session = db.findOne('sessions', { id: sessionId, status: 'active' });
    if (!session) {
      return res.status(400).json({ success: false, message: 'Attendance scan rejected: Session is not active' });
    }

    // 2. Ensure cadet is approved
    const cadet = db.findOne('cadets', { id: req.userId, status: 'approved' });
    if (!cadet) {
      return res.status(403).json({ success: false, message: 'Profile pending approval. Cannot mark attendance.' });
    }

    // 3. Ensure liveness detection passed
    if (!livenessVerified) {
      // Log suspicious attempt: liveness failed
      db.insert('audit', {
        action: `SUSPICIOUS ATTEMPT: Liveness detection failed for Cadet ${cadet.fullName} (${cadet.regimentalNumber})`,
        deviceInfo: deviceInfo || 'Unknown Device',
        timestamp: new Date().toISOString(),
        isSuspicious: true
      });
      return res.status(400).json({ success: false, message: 'Liveness detection failed! Please blink to confirm.' });
    }

    // 4. Anti-Fraud: check if already marked
    const existingRecord = db.findOne('records', { sessionId, cadetId: cadet.id });
    if (existingRecord) {
      return res.status(400).json({ success: false, message: 'Attendance already marked for this session' });
    }

    // 5. Match Face Descriptor (Euclidean Distance check)
    if (!cadet.faceDescriptor) {
      return res.status(400).json({ success: false, message: 'No registered face descriptor found for your profile. Please contact Admin.' });
    }

    const distance = getEuclideanDistance(faceDescriptor, cadet.faceDescriptor);
    const MATCH_THRESHOLD = 0.55; // Lower is a stricter match

    if (distance > MATCH_THRESHOLD) {
      // Log suspicious attempt: face mismatched
      db.insert('audit', {
        action: `SUSPICIOUS ATTEMPT: Face mismatch (Distance: ${distance.toFixed(3)}) for Cadet ${cadet.fullName} (${cadet.regimentalNumber})`,
        deviceInfo: deviceInfo || 'Unknown Device',
        timestamp: new Date().toISOString(),
        isSuspicious: true
      });
      return res.status(400).json({ success: false, message: 'Face not recognized. Please position your face clearly.' });
    }

    // 6. Record Attendance
    const newRecord = db.insert('records', {
      cadetId: cadet.id,
      sessionId,
      status: 'Present',
      timestamp: new Date().toISOString(),
      deviceInfo: deviceInfo || 'Unknown Device',
      matchDistance: distance
    });

    res.json({
      success: true,
      message: `Welcome, ${cadet.fullName}. Attendance marked as Present successfully!`,
      record: newRecord
    });
  } catch (error) {
    console.error('Error during face scan:', error);
    res.status(500).json({ success: false, message: 'Server error during attendance scanning' });
  }
});

// Admin: Get Detailed Session Report
router.get('/session/:id/report', verifyToken, (req, res) => {
  try {
    const { id } = req.params;
    const session = db.findOne('sessions', { id });
    if (!session) {
      return res.status(404).json({ success: false, message: 'Session not found' });
    }

    const records = db.find('records', { sessionId: id });
    const cadets = db.find('cadets', { status: 'approved' });

    const report = cadets.map(cadet => {
      const record = records.find(r => r.cadetId === cadet.id);
      return {
        cadetId: cadet.id,
        fullName: cadet.fullName,
        regimentalNumber: cadet.regimentalNumber,
        rank: cadet.rank,
        sdsSws: cadet.sdsSws,
        status: record ? record.status : (session.status === 'active' ? 'Pending Scan' : 'Absent'),
        timestamp: record ? record.timestamp : null,
        deviceInfo: record ? record.deviceInfo : null
      };
    });

    res.json({
      success: true,
      session,
      report
    });
  } catch (error) {
    console.error('Error fetching session report:', error);
    res.status(500).json({ success: false, message: 'Server error' });
  }
});

// Cadet: Get Own Attendance Summary & History
router.get('/history/my', verifyToken, (req, res) => {
  try {
    const records = db.find('records', { cadetId: req.userId });
    const sessions = db.read('sessions');

    const history = records.map(record => {
      const session = sessions.find(s => s.id === record.sessionId);
      return {
        id: record.id,
        sessionTitle: session ? session.title : 'Deleted Session',
        sessionType: session ? session.type : 'N/A',
        date: session ? session.date : 'N/A',
        status: record.status,
        timestamp: record.timestamp
      };
    });

    // Calculate percentages
    const totalSessions = sessions.filter(s => s.status === 'closed').length;
    const presentCount = records.filter(r => r.status === 'Present').length;
    const leaveCount = records.filter(r => r.status === 'Leave').length;
    
    // Leaves act as excused (either counted as present or excluded from denominator)
    // Here we count Present + Leave out of total sessions, or handle it as Present/Total
    const attendancePercentage = totalSessions > 0 
      ? (((presentCount + leaveCount) / totalSessions) * 100).toFixed(1)
      : '100.0';

    res.json({
      success: true,
      attendancePercentage,
      presentCount,
      leaveCount,
      absentCount: totalSessions - presentCount - leaveCount,
      totalSessions,
      history: history.reverse()
    });
  } catch (error) {
    console.error('Error fetching attendance history:', error);
    res.status(500).json({ success: false, message: 'Server error' });
  }
});

// Admin: Filtered Attendance Records List
router.get('/history/all', verifyToken, isAdmin, (req, res) => {
  try {
    const { date, sessionType, sdsSws, cadetId } = req.query;

    const records = db.read('records');
    const sessions = db.read('sessions');
    const cadets = db.read('cadets');

    let filteredReport = [];

    records.forEach(r => {
      const session = sessions.find(s => s.id === r.sessionId);
      const cadet = cadets.find(c => c.id === r.cadetId);

      if (!session || !cadet) return;

      // Apply Filters
      if (date && session.date !== date) return;
      if (sessionType && session.type !== sessionType) return;
      if (sdsSws && cadet.sdsSws !== sdsSws) return;
      if (cadetId && cadet.id !== cadetId) return;

      filteredReport.push({
        id: r.id,
        cadetName: cadet.fullName,
        regimentalNumber: cadet.regimentalNumber,
        sdsSws: cadet.sdsSws,
        sessionTitle: session.title,
        sessionType: session.type,
        date: session.date,
        status: r.status,
        timestamp: r.timestamp,
        deviceInfo: r.deviceInfo
      });
    });

    res.json({ success: true, history: filteredReport.reverse() });
  } catch (error) {
    console.error('Error loading full history:', error);
    res.status(500).json({ success: false, message: 'Server error' });
  }
});

module.exports = router;
