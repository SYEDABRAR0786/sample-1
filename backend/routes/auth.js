const express = require('express');
const router = require('express').Router();
const bcrypt = require('bcryptjs');
const jwt = require('jsonwebtoken');
const db = require('../database/db');
const upload = require('../middleware/upload');
const { JWT_SECRET } = require('../middleware/auth');
const { sendSMS } = require('../utils/smsService');
const { sendEmail } = require('../utils/emailService');

// Helper to log audit actions
const logAction = (adminId, action) => {
  db.insert('audit', {
    adminId,
    action,
    timestamp: new Date().toISOString()
  });
};

// Cadet Registration Endpoint (with file uploads)
router.post('/register-cadet', upload.fields([
  { name: 'profilePhoto', maxCount: 1 },
  { name: 'facePhoto', maxCount: 1 }
]), (req, res) => {
  try {
    const cadetData = req.body;
    
    // Check if cadet already exists by Regimental Number or Email
    const existingReg = db.findOne('cadets', { regimentalNumber: cadetData.regimentalNumber });
    if (existingReg) {
      return res.status(400).json({ success: false, message: 'Cadet with this Regimental Number already exists' });
    }
    
    const existingEmail = db.findOne('cadets', { email: cadetData.email });
    if (existingEmail) {
      return res.status(400).json({ success: false, message: 'Cadet with this email already exists' });
    }

    // Encrypt Password
    const salt = bcrypt.genSaltSync(10);
    const passwordHash = bcrypt.hashSync(cadetData.password || 'Cadet@123', salt);

    // Process file paths
    let profilePhotoPath = '';
    let facePhotoPath = '';
    
    if (req.files) {
      if (req.files.profilePhoto) {
        profilePhotoPath = `/uploads/profiles/${req.files.profilePhoto[0].filename}`;
      }
      if (req.files.facePhoto) {
        facePhotoPath = `/uploads/profiles/${req.files.facePhoto[0].filename}`;
      }
    }

    // Parse face descriptor (comes as JSON string array of 128 numbers)
    let faceDescriptor = null;
    if (cadetData.faceDescriptor) {
      try {
        faceDescriptor = JSON.parse(cadetData.faceDescriptor);
      } catch (err) {
        console.error('Error parsing face descriptor:', err);
      }
    }

    // Create Cadet Record
    const newCadet = db.insert('cadets', {
      fullName: cadetData.fullName,
      regimentalNumber: cadetData.regimentalNumber,
      rank: cadetData.rank || 'Cadet',
      sdsSws: cadetData.sdsSws, // SDS / SWS
      year: cadetData.year,
      branch: cadetData.branch,
      email: cadetData.email,
      mobileNumber: cadetData.mobileNumber,
      fatherName: cadetData.fatherName,
      address: cadetData.address,
      bloodGroup: cadetData.bloodGroup,
      certificateStatus: cadetData.certificateStatus || 'None',
      profilePhoto: profilePhotoPath,
      facePhoto: facePhotoPath,
      faceDescriptor: faceDescriptor, // Array of 128 numbers
      face_descriptor: faceDescriptor, // Array of 128 numbers (for compatibility)
      face_enrolled_at: faceDescriptor ? new Date().toISOString() : null,
      enrollmentDate: cadetData.enrollmentDate || new Date().toISOString().split('T')[0],
      status: 'pending', // Starts as pending, needs admin approval
      password: passwordHash,
      role: 'cadet'
    });

    // Remove password hash from response
    delete newCadet.password;

    res.status(201).json({
      success: true,
      message: 'Cadet registered successfully! Pending approval from Admin.',
      cadet: newCadet
    });
  } catch (error) {
    console.error('Error registering cadet:', error);
    res.status(500).json({ success: false, message: 'Server error during registration' });
  }
});

// Login Endpoint (Unified for Admin and Cadet)
router.post('/login', (req, res) => {
  const { email, password } = req.body;

  if (!email || !password) {
    return res.status(400).json({ success: false, message: 'Please provide email/regimental number and password' });
  }

  const queryIdentifier = (email || '').trim();

  // 1. Check if user is Admin
  const admin = db.findOne('admins', { email: queryIdentifier.toLowerCase() });
  if (admin) {
    const isMatch = bcrypt.compareSync(password, admin.password);
    if (!isMatch) {
      return res.status(401).json({ success: false, message: 'Invalid credentials' });
    }

    const token = jwt.sign({ id: admin.id, role: 'admin' }, JWT_SECRET, { expiresIn: '24h' });
    
    // Log admin login action
    logAction(admin.id, 'Admin Login');

    return res.json({
      success: true,
      token,
      user: {
        id: admin.id,
        fullName: admin.fullName,
        email: admin.email,
        role: 'admin'
      }
    });
  }

  // 2. Check if user is Cadet (Match STRICTLY by case-insensitive Regimental Number)
  const cadetsList = db.read('cadets');
  const cadet = cadetsList.find(c => 
    c.regimentalNumber && c.regimentalNumber.trim().toUpperCase() === queryIdentifier.toUpperCase()
  ) || null;

  if (cadet) {
    const isMatch = bcrypt.compareSync(password, cadet.password);
    if (!isMatch) {
      return res.status(401).json({ success: false, message: 'Invalid credentials' });
    }

    // Check approval status
    if (cadet.status !== 'approved') {
      return res.status(403).json({
        success: false,
        message: 'Your profile has not been approved by the Admin yet. Please wait for authorization.'
      });
    }

    const token = jwt.sign({ id: cadet.id, role: 'cadet' }, JWT_SECRET, { expiresIn: '24h' });

    return res.json({
      success: true,
      token,
      user: {
        id: cadet.id,
        fullName: cadet.fullName,
        regimentalNumber: cadet.regimentalNumber,
        rank: cadet.rank,
        role: 'cadet',
        profilePhoto: cadet.profilePhoto
      }
    });
  }

  return res.status(404).json({ success: false, message: 'User not found' });
});

// Request Forgot Password OTP
router.post('/forgot-password-request', async (req, res) => {
  try {
    const { regimentalNumber, email } = req.body;

    if (!regimentalNumber || !email) {
      return res.status(400).json({ success: false, message: 'Please provide both Regimental Number and Email' });
    }

    const regNumClean = regimentalNumber.trim().toUpperCase();
    const emailClean = email.trim().toLowerCase();

    // Find cadet matching both regimental number AND email
    const cadets = db.read('cadets');
    const cadet = cadets.find(c => 
      c.regimentalNumber && c.regimentalNumber.trim().toUpperCase() === regNumClean &&
      c.email && c.email.trim().toLowerCase() === emailClean
    );

    if (!cadet) {
      return res.status(404).json({ success: false, message: 'No cadet found with this Regimental Number and registered Email' });
    }

    // Generate 6-digit OTP
    const otp = Math.floor(100000 + Math.random() * 900000).toString();
    const otpExpires = Date.now() + 10 * 60 * 1000; // 10 minutes expiry

    // Save OTP to cadet record
    db.update('cadets', { id: cadet.id }, { resetOtp: otp, resetOtpExpires: otpExpires });

    // Send SMS (Simulated / Real depending on Twilio credentials)
    const smsMessage = `Your AIT Pune NCC Portal verification OTP is ${otp}. Valid for 10 minutes.`;
    await sendSMS(cadet.mobileNumber, smsMessage, cadet.fullName);

    // Send Email (Simulated / Real depending on SMTP credentials)
    const emailMessage = `Your verification OTP is ${otp}. Valid for 10 minutes.`;
    await sendEmail(cadet.email, 'NCC Portal Password Reset OTP', emailMessage, cadet.fullName);

    res.json({ 
      success: true, 
      message: 'OTP has been successfully sent to your registered Email and Mobile Number.' 
    });
  } catch (error) {
    console.error('Error requesting password reset OTP:', error);
    res.status(500).json({ success: false, message: 'Server error requesting OTP' });
  }
});

// Reset Password with OTP
router.post('/reset-password-otp', (req, res) => {
  try {
    const { regimentalNumber, otp, newPassword } = req.body;

    if (!regimentalNumber || !otp || !newPassword) {
      return res.status(400).json({ success: false, message: 'All fields are required' });
    }

    const regNumClean = regimentalNumber.trim().toUpperCase();

    // Find cadet
    const cadets = db.read('cadets');
    const cadet = cadets.find(c => 
      c.regimentalNumber && c.regimentalNumber.trim().toUpperCase() === regNumClean
    );

    if (!cadet) {
      return res.status(404).json({ success: false, message: 'Cadet not found' });
    }

    // Verify OTP
    if (!cadet.resetOtp || cadet.resetOtp !== otp.trim()) {
      return res.status(400).json({ success: false, message: 'Invalid OTP code' });
    }

    // Check expiry
    if (Date.now() > (cadet.resetOtpExpires || 0)) {
      return res.status(400).json({ success: false, message: 'OTP code has expired' });
    }

    // Hash new password
    const salt = bcrypt.genSaltSync(10);
    const passwordHash = bcrypt.hashSync(newPassword, salt);

    // Update cadet record
    db.update('cadets', { id: cadet.id }, { 
      password: passwordHash, 
      resetOtp: null, 
      resetOtpExpires: null 
    });

    res.json({ success: true, message: 'Password has been reset successfully. You can now log in.' });
  } catch (error) {
    console.error('Error resetting password:', error);
    res.status(500).json({ success: false, message: 'Server error resetting password' });
  }
});

module.exports = router;
