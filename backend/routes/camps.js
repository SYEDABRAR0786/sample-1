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

// Admin: Create Camp
router.post('/create', verifyToken, isAdmin, (req, res) => {
  try {
    const {
      name,
      type,
      location,
      startDate,
      endDate,
      reportingTime,
      instructions,
      kitList,
      requiredDocs,
      selectedCadetIds
    } = req.body;

    if (!name || !type || !location || !startDate || !endDate) {
      return res.status(400).json({ success: false, message: 'Missing required camp details' });
    }

    const camp = db.insert('camps', {
      name,
      type,
      location,
      startDate,
      endDate,
      reportingTime: reportingTime || '',
      instructions: instructions || '',
      kitList: kitList || '',
      requiredDocs: requiredDocs || '',
      selectedCadetIds: selectedCadetIds || [], // Array of cadet IDs
      status: 'upcoming', // upcoming, completed
      certificates: {} // Map of cadetId -> certificateUrl
    });

    logAction(req.userId, `Created Camp: ${name} (${type}) from ${startDate} to ${endDate}`);

    res.status(201).json({ success: true, message: 'Camp scheduled successfully!', camp });
  } catch (error) {
    console.error('Error creating camp:', error);
    res.status(500).json({ success: false, message: 'Server error creating camp' });
  }
});

// Admin: Get All Camps
router.get('/all', verifyToken, isAdmin, (req, res) => {
  try {
    const camps = db.read('camps');
    const cadets = db.read('cadets');

    // Enrich camp selections with cadet details
    const enrichedCamps = camps.map(camp => {
      const selectedCadets = (camp.selectedCadetIds || []).map(id => {
        const cadet = cadets.find(c => c.id === id);
        return cadet ? { id: cadet.id, fullName: cadet.fullName, regimentalNumber: cadet.regimentalNumber } : null;
      }).filter(Boolean);

      return {
        ...camp,
        selectedCadets
      };
    });

    res.json({ success: true, camps: enrichedCamps.reverse() });
  } catch (error) {
    console.error('Error loading camps:', error);
    res.status(500).json({ success: false, message: 'Server error' });
  }
});

// Admin: Get All Camps alias (to match frontend api.get('/camps'))
router.get('/', verifyToken, isAdmin, (req, res) => {
  try {
    const camps = db.read('camps');
    const cadets = db.read('cadets');

    // Enrich camp selections with cadet details
    const enrichedCamps = camps.map(camp => {
      const selectedCadets = (camp.selectedCadetIds || []).map(id => {
        const cadet = cadets.find(c => c.id === id);
        return cadet ? { id: cadet.id, fullName: cadet.fullName, regimentalNumber: cadet.regimentalNumber } : null;
      }).filter(Boolean);

      return {
        ...camp,
        selectedCadets
      };
    });

    res.json({ success: true, camps: enrichedCamps.reverse() });
  } catch (error) {
    console.error('Error loading camps:', error);
    res.status(500).json({ success: false, message: 'Server error' });
  }
});

// Cadet: Get Selected Camps
router.get('/my', verifyToken, (req, res) => {
  try {
    const camps = db.read('camps');
    
    // Find camps where cadet is selected
    const myCamps = camps.filter(camp => 
      (camp.selectedCadetIds || []).includes(req.userId)
    );

    // Format for cadet view (including their specific certificate URL if present)
    const formattedCamps = myCamps.map(camp => {
      const certificateUrl = camp.certificates ? camp.certificates[req.userId] : null;
      return {
        ...camp,
        myCertificateUrl: certificateUrl || null
      };
    });

    res.json({ success: true, camps: formattedCamps.reverse() });
  } catch (error) {
    console.error('Error loading cadet camps:', error);
    res.status(500).json({ success: false, message: 'Server error' });
  }
});

// Admin: Upload Camp Certificate for a Cadet
router.post('/:id/upload-certificate', verifyToken, isAdmin, upload.single('campCertificate'), (req, res) => {
  try {
    const { id } = req.params; // campId
    const { cadetId } = req.body;

    if (!cadetId || !req.file) {
      return res.status(400).json({ success: false, message: 'Cadet ID and certificate file are required' });
    }

    const camp = db.findOne('camps', { id });
    if (!camp) {
      return res.status(404).json({ success: false, message: 'Camp record not found' });
    }

    const cadet = db.findOne('cadets', { id: cadetId });
    if (!cadet) {
      return res.status(404).json({ success: false, message: 'Cadet not found' });
    }

    const certificateUrl = `/uploads/certificates/${req.file.filename}`;
    const certificates = camp.certificates || {};
    certificates[cadetId] = certificateUrl;

    db.update('camps', { id }, { 
      certificates,
      status: 'completed' // Automatic mark camp completed upon certificate upload
    });

    logAction(req.userId, `Uploaded Camp Certificate for Cadet ${cadet.fullName} in Camp '${camp.name}'`);

    res.json({ success: true, message: `Certificate uploaded successfully for ${cadet.fullName}`, certificateUrl });
  } catch (error) {
    console.error('Error uploading camp certificate:', error);
    res.status(500).json({ success: false, message: 'Server error' });
  }
});

module.exports = router;
