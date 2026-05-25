const nodemailer = require('nodemailer');

/**
 * Sends email notification to cadet.
 * If SMTP keys are configured in environment variables, sends a real email.
 * Otherwise, falls back to simulation mode (console logging).
 */
const sendEmail = async (toEmail, subject, messageText, cadetName = 'Cadet') => {
  const cleanEmail = toEmail ? toEmail.trim() : 'Unknown';
  
  const smtpHost = process.env.SMTP_HOST;
  const smtpPort = process.env.SMTP_PORT;
  const smtpUser = process.env.SMTP_USER;
  const smtpPass = process.env.SMTP_PASS;
  
  const isSmtpConfigured = smtpHost && smtpPort && smtpUser && smtpPass;

  try {
    // 1. Local console print
    console.log(`\n=== [EMAIL GATEWAY TRANSMISSION] ===`);
    console.log(`Sender   : AIT Pune NCC Unit <ncc.aitpune@gmail.com>`);
    console.log(`Recipient: Cadet ${cadetName} (${cleanEmail})`);
    console.log(`Subject  : ${subject}`);
    console.log(`Message  : "${messageText}"`);
    console.log(`Mode     : ${isSmtpConfigured ? 'REAL (Nodemailer)' : 'SIMULATION (Local Logs Only)'}`);
    console.log(`====================================\n`);

    // 2. Real dispatch if SMTP keys are present
    if (isSmtpConfigured) {
      const transporter = nodemailer.createTransport({
        host: smtpHost,
        port: parseInt(smtpPort, 10),
        secure: parseInt(smtpPort, 10) === 465, // true for 465, false for other ports (like 587)
        auth: {
          user: smtpUser,
          pass: smtpPass
        }
      });

      await transporter.sendMail({
        from: `"AIT Pune NCC Unit" <${smtpUser || 'ncc.aitpune@gmail.com'}>`,
        to: cleanEmail,
        subject: subject,
        text: messageText,
        html: `<div style="font-family: Arial, sans-serif; padding: 20px; border: 1px solid #ddd; border-radius: 8px; max-width: 600px;">
          <h2 style="color: #0b2240; border-bottom: 2px solid #b38f4d; pb-10px;">AIT Pune NCC Unit</h2>
          <p>Hello <strong>${cadetName}</strong>,</p>
          <p>${messageText}</p>
          <br />
          <hr style="border: 0; border-top: 1px solid #eee;" />
          <p style="font-size: 11px; color: #777;">This is an automated security transmission. Please do not reply directly to this mail.</p>
        </div>`
      });
      console.log(`Real Email successfully sent via SMTP to ${cleanEmail}`);
    }

    return { success: true, method: isSmtpConfigured ? 'nodemailer' : 'simulation' };
  } catch (error) {
    console.error('Email Gateway Error:', error);
    return { success: false, error: error.message };
  }
};

module.exports = { sendEmail };
