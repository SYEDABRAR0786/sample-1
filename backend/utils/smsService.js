const db = require('../database/db');

/**
 * Sends SMS notification to cadet mobile.
 * If Twilio keys are configured in environment variables, sends a real SMS.
 * Otherwise, falls back to simulation mode (db logging and console logging).
 */
const sendSMS = async (mobileNumber, messageText, cadetName = 'Cadet') => {
  const cleanNumber = mobileNumber ? mobileNumber.trim() : 'Unknown';
  
  // Environment variables
  const accountSid = process.env.TWILIO_ACCOUNT_SID;
  const authToken = process.env.TWILIO_AUTH_TOKEN;
  const fromNumber = process.env.TWILIO_PHONE_NUMBER;

  const isTwilioConfigured = accountSid && authToken && fromNumber;
  let status = 'Sent (Simulated)';

  try {
    // 1. Local console print
    console.log(`\n=== [SMS GATEWAY TRANSMISSION] ===`);
    console.log(`Recipient: Cadet ${cadetName} (${cleanNumber})`);
    console.log(`Message  : "${messageText}"`);
    console.log(`Mode     : ${isTwilioConfigured ? 'REAL (Twilio)' : 'SIMULATION (Local Logs Only)'}`);
    console.log(`==================================\n`);

    // 2. Real dispatch if keys are present
    if (isTwilioConfigured) {
      const twilio = require('twilio');
      const client = new twilio(accountSid, authToken);
      const formattedTo = cleanNumber.startsWith('+') ? cleanNumber : `+91${cleanNumber}`;
      
      await client.messages.create({
        body: messageText,
        to: formattedTo,
        from: fromNumber
      });
      status = 'Delivered (Twilio)';
      console.log(`Real SMS successfully sent via Twilio to ${formattedTo}`);
    }

    // 3. Save logs to database for Admin dashboard
    db.insert('sms_logs', {
      mobileNumber: cleanNumber,
      cadetName,
      message: messageText,
      status,
      timestamp: new Date().toISOString()
    });

    return { success: true, method: isTwilioConfigured ? 'twilio' : 'simulation' };
  } catch (error) {
    console.error('SMS Gateway Error:', error);
    
    // Log failure log to database
    db.insert('sms_logs', {
      mobileNumber: cleanNumber,
      cadetName,
      message: messageText,
      status: `Failed: ${error.message}`,
      timestamp: new Date().toISOString()
    });

    return { success: false, error: error.message };
  }
};

module.exports = { sendSMS };
