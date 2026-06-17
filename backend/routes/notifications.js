const express = require('express');
const router = express.Router();
const db = require('../database/db');
const { verifyToken } = require('../middleware/auth');
const { publicKey } = require('../utils/pushService');

// GET /api/notifications/vapid-public-key
router.get('/vapid-public-key', (req, res) => {
  res.json({ publicKey });
});

// POST /api/notifications/subscribe [requireAuth]
router.post('/subscribe', verifyToken, (req, res) => {
  try {
    const { subscription } = req.body;
    if (!subscription || !subscription.endpoint) {
      return res.status(400).json({ success: false, message: 'Subscription details are required' });
    }

    const cadetId = req.userId;
    const subscriptions = db.read('subscriptions') || [];

    // Check if subscription already exists for this endpoint
    const existingIndex = subscriptions.findIndex(s => s.subscription.endpoint === subscription.endpoint);

    const subscriptionData = {
      cadetId,
      subscription,
      updatedAt: new Date().toISOString()
    };

    if (existingIndex !== -1) {
      subscriptions[existingIndex] = {
        ...subscriptions[existingIndex],
        ...subscriptionData
      };
    } else {
      subscriptions.push(subscriptionData);
    }

    db.write('subscriptions', subscriptions);

    res.json({ success: true, message: 'Push notification subscription registered successfully' });
  } catch (error) {
    console.error('Error saving push subscription:', error);
    res.status(500).json({ success: false, message: 'Server error saving subscription' });
  }
});

module.exports = router;
