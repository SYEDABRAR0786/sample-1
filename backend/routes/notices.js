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

// Admin: Post Notice (with attachment & push alerts)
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

    // --- Web Push Alerts Dispatch ---
    try {
      const subscriptions = db.read('subscriptions') || [];
      const { sendPushNotification } = require('../utils/pushService');

      const pushPayload = {
        title: `New Notice: ${title}`,
        body: description.length > 80 ? `${description.substring(0, 80)}...` : description,
        tag: `notice-${notice.id}`,
        data: {
          id: notice.id,
          url: '/dashboard'
        }
      };

      const inactiveEndpoints = [];
      const sendPromises = subscriptions.map(async (subRecord) => {
        const result = await sendPushNotification(subRecord.subscription, pushPayload);
        if (!result.success && result.expired) {
          inactiveEndpoints.push(subRecord.subscription.endpoint);
        }
      });

      Promise.all(sendPromises).then(() => {
        if (inactiveEndpoints.length > 0) {
          const currentSubs = db.read('subscriptions') || [];
          const filtered = currentSubs.filter(s => !inactiveEndpoints.includes(s.subscription.endpoint));
          db.write('subscriptions', filtered);
          console.log(`Cleaned up ${inactiveEndpoints.length} expired subscriptions.`);
        }
      });
    } catch (pushErr) {
      console.error('Error dispatching Web Push Notifications:', pushErr);
    }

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
    
    // Optional Auth decode to check read status for cadet
    let cadetId = null;
    const authHeader = req.headers['authorization'];
    const token = authHeader && authHeader.split(' ')[1];
    if (token) {
      try {
        const jwt = require('jsonwebtoken');
        const { JWT_SECRET } = require('../middleware/auth');
        const decoded = jwt.verify(token, JWT_SECRET);
        if (decoded.role === 'cadet') {
          cadetId = decoded.id;
        }
      } catch (_) {}
    }

    const views = db.read('notice_views') || [];

    // Sort notices: Urgent ones first, then by date descending
    const sortedNotices = [...notices].sort((a, b) => {
      if (a.priority === 'Urgent' && b.priority !== 'Urgent') return -1;
      if (a.priority !== 'Urgent' && b.priority === 'Urgent') return 1;
      return new Date(b.createdAt) - new Date(a.createdAt);
    });

    const noticesWithRead = sortedNotices.map(notice => {
      const read = cadetId ? views.some(v => v.noticeId === notice.id && v.cadetId === cadetId) : false;
      const readCount = views.filter(v => v.noticeId === notice.id).length;
      return {
        ...notice,
        read,
        readCount
      };
    });

    res.json({ success: true, notices: noticesWithRead });
  } catch (error) {
    console.error('Error loading notices:', error);
    res.status(500).json({ success: false, message: 'Server error' });
  }
});

// Cadet: Mark Notice as Read [requireAuth]
router.post('/:id/read', verifyToken, (req, res) => {
  try {
    const { id } = req.params;
    const cadetId = req.userId;

    const views = db.read('notice_views') || [];
    const alreadyRead = views.some(v => v.noticeId === id && v.cadetId === cadetId);

    if (!alreadyRead) {
      db.insert('notice_views', {
        noticeId: id,
        cadetId,
        readAt: new Date().toISOString()
      });
    }

    res.json({ success: true });
  } catch (error) {
    console.error('Error marking notice as read:', error);
    res.status(500).json({ success: false, message: 'Server error marking notice as read' });
  }
});

// Admin: Get Notice Read Receipts [requireAuth, isAdmin]
router.get('/:id/receipts', verifyToken, (req, res) => {
  try {
    const { id } = req.params;
    const views = db.read('notice_views') || [];
    const cadets = db.read('cadets') || [];
    const approvedCadets = cadets.filter(c => c.status === 'approved');

    const receipts = approvedCadets.map(cadet => {
      const viewRecord = views.find(v => v.noticeId === id && v.cadetId === cadet.id);
      return {
        cadetId: cadet.id,
        fullName: cadet.fullName,
        regimentalNumber: cadet.regimentalNumber,
        rank: cadet.rank,
        sdsSws: cadet.sdsSws,
        read: !!viewRecord,
        readAt: viewRecord ? viewRecord.readAt : null
      };
    });

    res.json({ success: true, receipts });
  } catch (error) {
    console.error('Error fetching notice receipts:', error);
    res.status(500).json({ success: false, message: 'Server error fetching receipts' });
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
    // Also clean up read receipts associated with this notice
    db.delete('notice_views', { noticeId: id });
    
    logAction(req.userId, `Deleted Notice: ${notice.title}`);

    res.json({ success: true, message: 'Notice deleted successfully' });
  } catch (error) {
    console.error('Error deleting notice:', error);
    res.status(500).json({ success: false, message: 'Server error' });
  }
});

// Admin: Fetch Contact Messages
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
