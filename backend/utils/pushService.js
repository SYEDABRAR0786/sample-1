const fs = require('fs');
const path = require('path');
const webpush = require('web-push');

const VAPID_FILE = path.join(__dirname, '..', 'database', 'data', 'vapid.json');
const MAILTO = 'mailto:admin@aitncc.in';

let vapidKeys;

// Ensure database/data directory exists
const dataDir = path.dirname(VAPID_FILE);
if (!fs.existsSync(dataDir)) {
  fs.mkdirSync(dataDir, { recursive: true });
}

// Load or generate VAPID keys
if (fs.existsSync(VAPID_FILE)) {
  try {
    const raw = fs.readFileSync(VAPID_FILE, 'utf8');
    vapidKeys = JSON.parse(raw);
    console.log('Loaded existing VAPID keys.');
  } catch (err) {
    console.error('Error reading VAPID file, regenerating keys:', err);
  }
}

if (!vapidKeys) {
  vapidKeys = webpush.generateVAPIDKeys();
  fs.writeFileSync(VAPID_FILE, JSON.stringify(vapidKeys, null, 2), 'utf8');
  console.log('Generated new VAPID keys and saved to database.');
}

// Set VAPID details
webpush.setVapidDetails(
  MAILTO,
  vapidKeys.publicKey,
  vapidKeys.privateKey
);

/**
 * Send push notification to a subscription
 * @param {object} subscription - The push subscription object from client
 * @param {object} payload - Notification payload object { title, body, ... }
 * @returns {Promise<any>}
 */
async function sendPushNotification(subscription, payload) {
  try {
    const response = await webpush.sendNotification(
      subscription,
      JSON.stringify(payload)
    );
    return { success: true, response };
  } catch (error) {
    console.error('Error sending push notification:', error.statusCode, error.message);
    // If the subscription is no longer active (410 Gone / 404 Not Found), return that information
    if (error.statusCode === 410 || error.statusCode === 404) {
      return { success: false, expired: true, error: error.message };
    }
    return { success: false, expired: false, error: error.message };
  }
}

module.exports = {
  publicKey: vapidKeys.publicKey,
  sendPushNotification
};
