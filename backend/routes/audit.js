const express = require('express');
const router = express.Router();
const db = require('../database/db');
const { verifyToken, isAdmin } = require('../middleware/auth');

// Admin: Get all Audit Logs
router.get('/', verifyToken, isAdmin, (req, res) => {
  try {
    const logs = db.read('audit');
    
    // Sort logs: newest first
    const sortedLogs = [...logs].reverse();
    res.json({ success: true, logs: sortedLogs });
  } catch (error) {
    console.error('Error fetching audit logs:', error);
    res.status(500).json({ success: false, message: 'Server error' });
  }
});

// Admin: Get all Audit Logs alias (to match frontend api.get('/audit/all'))
router.get('/all', verifyToken, isAdmin, (req, res) => {
  try {
    const logs = db.read('audit');
    const sortedLogs = [...logs].reverse();
    res.json({ success: true, logs: sortedLogs });
  } catch (error) {
    console.error('Error fetching audit logs:', error);
    res.status(500).json({ success: false, message: 'Server error' });
  }
});

// Admin: Fetch SMS logs (to match frontend api.get('/audit/sms'))
router.get('/sms', verifyToken, isAdmin, (req, res) => {
  try {
    const logs = db.read('sms_logs');
    res.json({ success: true, logs: logs.reverse() });
  } catch (error) {
    console.error('Error fetching SMS logs:', error);
    res.status(500).json({ success: false, message: 'Server error' });
  }
});

// Admin: Get Suspicious Scan Attempts
router.get('/suspicious', verifyToken, isAdmin, (req, res) => {
  try {
    const logs = db.find('audit', { isSuspicious: true });
    res.json({ success: true, logs: logs.reverse() });
  } catch (error) {
    console.error('Error fetching suspicious scans:', error);
    res.status(500).json({ success: false, message: 'Server error' });
  }
});

module.exports = router;
