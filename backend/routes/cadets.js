const express = require('express');
const router = express.Router();
const db = require('../database/db');
const { verifyToken, isAdmin } = require('../middleware/auth');

// Helper to log audit actions
const logAction = (adminId, action) => {
  db.insert('audit', {
    adminId,
    action,
    timestamp: new Date().toISOString()
  });
};

// Admin: Get all cadets (with search, filter, and sorting)
router.get('/', verifyToken, isAdmin, (req, res) => {
  try {
    const { sdsSws, status, search } = req.query;
    let cadets = db.read('cadets');

    // Filter by SDS/SWS
    if (sdsSws) {
      cadets = cadets.filter(c => c.sdsSws === sdsSws);
    }

    // Filter by Status
    if (status) {
      cadets = cadets.filter(c => c.status === status);
    }

    // Search by Name or Regimental Number
    if (search) {
      const q = search.toLowerCase();
      cadets = cadets.filter(c => 
        c.fullName.toLowerCase().includes(q) || 
        c.regimentalNumber.toLowerCase().includes(q) ||
        c.email.toLowerCase().includes(q)
      );
    }

    // Sort by name
    cadets.sort((a, b) => a.fullName.localeCompare(b.fullName));

    // Remove sensitive data (passwords) before returning
    const safeCadets = cadets.map(c => {
      const { password, ...safe } = c;
      return safe;
    });

    res.json({ success: true, cadets: safeCadets });
  } catch (error) {
    console.error('Error fetching cadets:', error);
    res.status(500).json({ success: false, message: 'Server error fetching cadets' });
  }
});

// Get Cadet Profile (Self profile for Cadet, or Admin viewing cadet)
router.get('/:id', verifyToken, (req, res) => {
  try {
    const { id } = req.params;

    // A Cadet can only view their own profile
    if (req.userRole === 'cadet' && req.userId !== id) {
      return res.status(403).json({ success: false, message: 'Access denied: Cannot view other cadet profiles' });
    }

    const cadet = db.findOne('cadets', { id });
    if (!cadet) {
      return res.status(404).json({ success: false, message: 'Cadet not found' });
    }

    const { password, ...safeCadet } = cadet;
    res.json({ success: true, cadet: safeCadet });
  } catch (error) {
    console.error('Error fetching cadet profile:', error);
    res.status(500).json({ success: false, message: 'Server error' });
  }
});

// Admin: Approve Cadet Enrollment
router.put('/:id/approve', verifyToken, isAdmin, (req, res) => {
  try {
    const { id } = req.params;
    
    const cadet = db.findOne('cadets', { id });
    if (!cadet) {
      return res.status(404).json({ success: false, message: 'Cadet not found' });
    }

    db.update('cadets', { id }, { status: 'approved' });
    
    logAction(req.userId, `Approved Cadet ${cadet.fullName} (${cadet.regimentalNumber})`);

    // Send Approval SMS Notification
    try {
      const { sendSMS } = require('../utils/smsService');
      if (cadet.mobileNumber) {
        sendSMS(
          cadet.mobileNumber,
          `ENROLLMENT APPROVED: Congratulations Cadet ${cadet.fullName}! Your AIT Pune NCC enrollment has been approved. You can now login to your cadet portal.`,
          cadet.fullName
        );
      }
    } catch (smsErr) {
      console.error('Error dispatching cadet approval SMS:', smsErr);
    }

    res.json({ success: true, message: `Cadet ${cadet.fullName} approved successfully` });
  } catch (error) {
    console.error('Error approving cadet:', error);
    res.status(500).json({ success: false, message: 'Server error' });
  }
});

// Update Cadet Profile
router.put('/:id', verifyToken, (req, res) => {
  try {
    const { id } = req.params;
    const updateData = req.body;

    // A Cadet can only update their own profile
    if (req.userRole === 'cadet' && req.userId !== id) {
      return res.status(403).json({ success: false, message: 'Access denied: Cannot update other cadet profiles' });
    }

    const cadet = db.findOne('cadets', { id });
    if (!cadet) {
      return res.status(404).json({ success: false, message: 'Cadet not found' });
    }

    // Limit fields a Cadet can update (Admin can update everything, Cadet only contact info or face description if re-enrolling)
    let allowedUpdates = {};
    if (req.userRole === 'admin') {
      allowedUpdates = { ...updateData };
      // Log admin update
      logAction(req.userId, `Updated details of Cadet ${cadet.fullName} (${cadet.regimentalNumber})`);
    } else {
      // Cadet updates
      allowedUpdates = {
        mobileNumber: updateData.mobileNumber || cadet.mobileNumber,
        address: updateData.address || cadet.address,
      };
      
      // If updating face descriptor (e.g. re-registering face)
      if (updateData.faceDescriptor) {
        try {
          allowedUpdates.faceDescriptor = JSON.parse(updateData.faceDescriptor);
        } catch (_) {}
      }
    }

    db.update('cadets', { id }, allowedUpdates);

    res.json({ success: true, message: 'Profile updated successfully' });
  } catch (error) {
    console.error('Error updating profile:', error);
    res.status(500).json({ success: false, message: 'Server error' });
  }
});

// Admin: Delete Cadet
router.delete('/:id', verifyToken, isAdmin, (req, res) => {
  try {
    const { id } = req.params;
    const cadet = db.findOne('cadets', { id });
    if (!cadet) {
      return res.status(404).json({ success: false, message: 'Cadet not found' });
    }

    db.delete('cadets', { id });
    
    logAction(req.userId, `Deleted Cadet ${cadet.fullName} (${cadet.regimentalNumber})`);

    res.json({ success: true, message: 'Cadet profile deleted successfully' });
  } catch (error) {
    console.error('Error deleting cadet:', error);
    res.status(500).json({ success: false, message: 'Server error' });
  }
});

module.exports = router;
