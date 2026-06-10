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

// Cadet: Apply for Leave (with document upload)
router.post('/apply', verifyToken, upload.single('leaveDocument'), (req, res) => {
  try {
    const { fromDate, toDate, reason } = req.body;

    if (!fromDate || !toDate || !reason) {
      return res.status(400).json({ success: false, message: 'From date, to date, and reason are required' });
    }

    const cadet = db.findOne('cadets', { id: req.userId });
    if (!cadet) {
      return res.status(404).json({ success: false, message: 'Cadet not found' });
    }

    let documentPath = '';
    if (req.file) {
      documentPath = `/uploads/documents/${req.file.filename}`;
    }

    const leave = db.insert('leaves', {
      cadetId: req.userId,
      cadetName: cadet.fullName,
      regimentalNumber: cadet.regimentalNumber,
      sdsSws: cadet.sdsSws,
      fromDate,
      toDate,
      reason,
      documentUrl: documentPath,
      status: 'pending' // pending, approved, rejected
    });

    res.status(201).json({ success: true, message: 'Leave request submitted successfully!', leave });
  } catch (error) {
    console.error('Error applying for leave:', error);
    res.status(500).json({ success: false, message: 'Server error applying for leave' });
  }
});

// Cadet: Get Own Leaves
router.get('/my', verifyToken, (req, res) => {
  try {
    const leaves = db.find('leaves', { cadetId: req.userId });
    res.json({ success: true, leaves: leaves.reverse() });
  } catch (error) {
    console.error('Error loading leaves:', error);
    res.status(500).json({ success: false, message: 'Server error' });
  }
});

// Admin: Get All Leaves (with optional status filter)
router.get('/all', verifyToken, isAdmin, (req, res) => {
  try {
    const { status } = req.query;
    let leaves = db.read('leaves');

    if (status) {
      leaves = leaves.filter(l => l.status === status);
    }

    res.json({ success: true, leaves: leaves.reverse() });
  } catch (error) {
    console.error('Error loading all leaves:', error);
    res.status(500).json({ success: false, message: 'Server error' });
  }
});

// Admin: Get All Leaves alias (to match frontend api.get('/leaves'))
router.get('/', verifyToken, isAdmin, (req, res) => {
  try {
    const { status } = req.query;
    let leaves = db.read('leaves');

    if (status) {
      leaves = leaves.filter(l => l.status === status);
    }

    res.json({ success: true, leaves: leaves.reverse() });
  } catch (error) {
    console.error('Error loading all leaves:', error);
    res.status(500).json({ success: false, message: 'Server error' });
  }
});

// Admin: Approve or Reject Leave
router.put('/:id/status', verifyToken, isAdmin, (req, res) => {
  try {
    const { id } = req.params;
    const { status } = req.body; // approved or rejected

    if (!['approved', 'rejected'].includes(status)) {
      return res.status(400).json({ success: false, message: 'Invalid status. Must be approved or rejected' });
    }

    const leave = db.findOne('leaves', { id });
    if (!leave) {
      return res.status(404).json({ success: false, message: 'Leave request not found' });
    }

    db.update('leaves', { id }, { status });
    
    logAction(req.userId, `${status.toUpperCase()} Leave Request for ${leave.cadetName} from ${leave.fromDate} to ${leave.toDate}`);

    res.json({ success: true, message: `Leave request ${status} successfully` });
  } catch (error) {
    console.error('Error updating leave status:', error);
    res.status(500).json({ success: false, message: 'Server error' });
  }
});

module.exports = router;
