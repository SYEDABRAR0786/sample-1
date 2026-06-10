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

// Admin: Assign Duty
router.post('/assign', verifyToken, isAdmin, (req, res) => {
  try {
    const { title, date, time, location, instructions, assignedCadetIds } = req.body;

    if (!title || !date || !time || !location || !assignedCadetIds || assignedCadetIds.length === 0) {
      return res.status(400).json({ success: false, message: 'Missing required duty fields' });
    }

    const duty = db.insert('duties', {
      title,
      date,
      time,
      location,
      instructions: instructions || '',
      assignedCadetIds, // Array of cadet IDs
      status: 'pending' // pending, completed
    });

    logAction(req.userId, `Assigned Duty: ${title} on ${date} at ${location}`);

    // Send SMS alerts to each assigned cadet
    try {
      const { sendSMS } = require('../utils/smsService');
      const cadets = db.read('cadets');
      assignedCadetIds.forEach(cadetId => {
        const cadet = cadets.find(c => c.id === cadetId);
        if (cadet && cadet.mobileNumber) {
          sendSMS(
            cadet.mobileNumber,
            `DUTY ASSIGNMENT: Cadet ${cadet.fullName}, you have been assigned to "${title}" on ${date} at ${time}. Location: ${location}. Check portal.`,
            cadet.fullName
          );
        }
      });
    } catch (smsErr) {
      console.error('Error dispatching duty SMS notifications:', smsErr);
    }

    res.status(201).json({ success: true, message: 'Duty assigned successfully!', duty });
  } catch (error) {
    console.error('Error assigning duty:', error);
    res.status(500).json({ success: false, message: 'Server error assigning duty' });
  }
});

// Admin: Get All Duties
router.get('/all', verifyToken, isAdmin, (req, res) => {
  try {
    const duties = db.read('duties');
    const cadets = db.read('cadets');
    
    // Enrich duties with cadet names
    const enrichedDuties = duties.map(duty => {
      const assignedCadets = (duty.assignedCadetIds || []).map(id => {
        const cadet = cadets.find(c => c.id === id);
        return cadet ? { id: cadet.id, fullName: cadet.fullName, regimentalNumber: cadet.regimentalNumber } : null;
      }).filter(Boolean);

      return {
        ...duty,
        assignedCadets
      };
    });

    res.json({ success: true, duties: enrichedDuties.reverse() });
  } catch (error) {
    console.error('Error fetching duties:', error);
    res.status(500).json({ success: false, message: 'Server error' });
  }
});

// Admin: Get All Duties alias (to match frontend api.get('/duties'))
router.get('/', verifyToken, isAdmin, (req, res) => {
  try {
    const duties = db.read('duties');
    const cadets = db.read('cadets');
    
    // Enrich duties with cadet names
    const enrichedDuties = duties.map(duty => {
      const assignedCadets = (duty.assignedCadetIds || []).map(id => {
        const cadet = cadets.find(c => c.id === id);
        return cadet ? { id: cadet.id, fullName: cadet.fullName, regimentalNumber: cadet.regimentalNumber } : null;
      }).filter(Boolean);

      return {
        ...duty,
        assignedCadets
      };
    });

    res.json({ success: true, duties: enrichedDuties.reverse() });
  } catch (error) {
    console.error('Error fetching duties:', error);
    res.status(500).json({ success: false, message: 'Server error' });
  }
});

// Cadet: Get Assigned Duties
router.get('/my', verifyToken, (req, res) => {
  try {
    const duties = db.read('duties');
    
    // Find duties where cadetId is in the list
    const myDuties = duties.filter(duty => 
      (duty.assignedCadetIds || []).includes(req.userId)
    );

    res.json({ success: true, duties: myDuties.reverse() });
  } catch (error) {
    console.error('Error fetching cadet duties:', error);
    res.status(500).json({ success: false, message: 'Server error' });
  }
});

// Admin: Update Duty Status (Pending -> Completed)
router.put('/:id/status', verifyToken, isAdmin, (req, res) => {
  try {
    const { id } = req.params;
    const { status } = req.body; // pending, completed

    if (!['pending', 'completed'].includes(status)) {
      return res.status(400).json({ success: false, message: 'Invalid status. Must be pending or completed' });
    }

    const duty = db.findOne('duties', { id });
    if (!duty) {
      return res.status(404).json({ success: false, message: 'Duty assignment not found' });
    }

    db.update('duties', { id }, { status });
    logAction(req.userId, `Updated Duty status for '${duty.title}' to ${status}`);

    res.json({ success: true, message: `Duty status updated to ${status}` });
  } catch (error) {
    console.error('Error updating duty status:', error);
    res.status(500).json({ success: false, message: 'Server error' });
  }
});

module.exports = router;
