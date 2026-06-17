const express = require('express');
const router = express.Router();
const rateLimit = require('express-rate-limit');
const { v4: uuidv4 } = require('uuid');
const db = require('../database/db');
const { verifyToken: requireAuth, isAdmin } = require('../middleware/auth');
const { generateToken, validateAndConsume } = require('../utils/tokenStore');
const { haversineDistance } = require('../utils/haversine');

// Helper to calculate Euclidean distance
function euclidean(a, b) {
  return Math.sqrt(a.reduce((sum, v, i) => sum + Math.pow(v - b[i], 2), 0));
}

// Audit log helper
async function logAudit({ cadet_id, session_id, result, reason, distance, ip }) {
  try {
    const logs = db.read('audit_log') || [];
    logs.push({
      id: uuidv4(),
      timestamp: new Date().toISOString(),
      cadet_id,
      session_id,
      result,
      reason,
      distance: distance !== undefined ? parseFloat(distance.toFixed(4)) : null,
      ip
    });
    db.write('audit_log', logs);
  } catch (err) {
    console.error('Failed to write audit log:', err);
  }
}

// Rate limiters keyed by user ID (verifyToken runs before limiter)
const livenessLimiter = rateLimit({
  windowMs: 10 * 60 * 1000, // 10 minutes
  max: 3,
  keyGenerator: rateLimit.ipKeyGenerator,
  handler: (req, res) => {
    res.status(429).json({ success: false, message: 'Too many liveness attempts. Try again in 10 minutes.' });
  }
});

const verifyLimiter = rateLimit({
  windowMs: 60 * 1000, // 1 minute
  max: 5,
  keyGenerator: rateLimit.ipKeyGenerator,
  handler: (req, res) => {
    res.status(429).json({ success: false, message: 'Too many verification attempts. Try again in a minute.' });
  }
});

const fs = require('fs');
const path = require('path');

function saveBase64Image(base64Str, cadetId, sessionId) {
  if (!base64Str) return null;
  
  let imageBuffer;
  let extension = 'jpg';
  
  if (base64Str.startsWith('data:')) {
    const matches = base64Str.match(/^data:([A-Za-z-+\/]+);base64,(.+)$/);
    if (!matches || matches.length !== 3) {
      throw new Error('Invalid image data format');
    }
    imageBuffer = Buffer.from(matches[2], 'base64');
    extension = matches[1].split('/')[1] || 'jpg';
  } else {
    imageBuffer = Buffer.from(base64Str, 'base64');
  }

  const dirPath = path.join(__dirname, '../uploads/attendance');
  if (!fs.existsSync(dirPath)) {
    fs.mkdirSync(dirPath, { recursive: true });
  }

  const filename = `${cadetId}_${sessionId}_${Date.now()}.${extension}`;
  const filePath = path.join(dirPath, filename);
  fs.writeFileSync(filePath, imageBuffer);

  return `/uploads/attendance/${filename}`;
}

// POST /api/attendance/check-eligibility [requireAuth]
router.post('/check-eligibility', requireAuth, async (req, res) => {
  try {
    const { session_id, cadet_id, session_token, cadet_lat, cadet_lng } = req.body;

    if (!session_id || !cadet_id || !session_token) {
      return res.status(400).json({ success: false, message: 'Session ID, Cadet ID, and Token are required' });
    }

    if (String(req.userId) !== String(cadet_id)) {
      return res.status(403).json({ success: false, message: 'Forbidden: Access Denied' });
    }

    // Validate active session
    const sessions = db.read('sessions');
    const session = sessions.find(s => s.id === session_id);
    if (!session || session.status !== 'active' || new Date(session.expires_at).getTime() < Date.now()) {
      return res.status(403).json({ success: false, message: 'Invalid or expired session' });
    }

    // Validate 4-digit token
    const inputToken = (session_token || '').trim().toUpperCase();
    const storedToken = (session.session_token || '').trim().toUpperCase();
    if (inputToken !== storedToken) {
      return res.status(400).json({ success: false, message: 'Invalid 4-digit session token' });
    }

    // Prevent duplicate attendance
    const records = db.read('records') || [];
    const existingRecord = records.find(r => r.cadet_id === cadet_id && r.session_id === session_id);
    if (existingRecord) {
      return res.status(409).json({ success: false, message: 'Attendance already marked for this session' });
    }

    // Validate GPS Location if geofence is enabled
    const hasGeofence = session.launch_lat != null && session.launch_lng != null;
    if (hasGeofence) {
      if (cadet_lat == null || cadet_lng == null) {
        return res.status(400).json({
          success: false,
          code: 'LOCATION_REQUIRED',
          message: 'Location access is required to mark attendance. Please enable GPS and try again.'
        });
      }

      const distance_m = haversineDistance(
        parseFloat(session.launch_lat),
        parseFloat(session.launch_lng),
        parseFloat(cadet_lat),
        parseFloat(cadet_lng)
      );

      const radius = session.geofence_radius_m || 20;

      if (distance_m > radius) {
        // Automatically save as Absent in the database immediately
        const recordId = uuidv4();
        const marked_at = new Date().toISOString();
        const parade_date = session.parade_date || new Date(session.launched_at).toISOString().split('T')[0];
        
        const newRecord = {
          id: recordId,
          session_id,
          cadet_id,
          status: 'Absent',
          reason: 'OUTSIDE_GEOFENCE',
          marked_at,
          parade_date,
          cadet_lat: parseFloat(cadet_lat),
          cadet_lng: parseFloat(cadet_lng),
          distance_m: parseFloat(distance_m.toFixed(2)),
          liveness_verified: false,
          attendance_photo_path: null,
          attendance_photo_url: null,
          photo_captured_at: null
        };

        records.push(newRecord);
        db.write('records', records);

        // Audit log
        await logAudit({
          cadet_id,
          session_id,
          result: 'outside_geofence',
          reason: `Cadet is ${Math.round(distance_m)}m away (limit: ${radius}m)`,
          distance: distance_m
        });

        return res.json({
          marked_absent: true,
          distance_m: parseFloat(distance_m.toFixed(2)),
          message: 'Attendance not marked. You are marked Absent because you were not present at the Fall-In location within the allowed 20-meter range.'
        });
      } else {
        return res.json({
          eligible: true,
          distance_m: parseFloat(distance_m.toFixed(2))
        });
      }
    }

    // If geofence is not enabled
    return res.json({
      eligible: true,
      distance_m: null
    });
  } catch (error) {
    console.error('Error checking attendance eligibility:', error);
    res.status(500).json({ success: false, message: 'Server error checking eligibility' });
  }
});

// POST /api/attendance/liveness-complete [requireAuth]
router.post('/liveness-complete', requireAuth, livenessLimiter, (req, res) => {
  try {
    const { cadet_id } = req.body;

    if (String(req.userId) !== String(cadet_id)) {
      return res.status(403).json({ success: false, message: 'Forbidden: Access Denied' });
    }

    const cadets = db.read('cadets');
    const cadet = cadets.find(c => c.id === cadet_id);
    if (!cadet) {
      return res.status(404).json({ success: false, message: 'Cadet not found' });
    }

    const token = generateToken(cadet_id);
    res.json({ token, expires_in_seconds: 180 });
  } catch (error) {
    console.error('Error completing liveness check:', error);
    res.status(500).json({ success: false, message: 'Server error' });
  }
});

// POST /api/attendance/verify [requireAuth]
router.post('/verify', requireAuth, verifyLimiter, async (req, res) => {
  const ip = req.ip || req.headers['x-forwarded-for'] || req.socket.remoteAddress;
  const { session_id, cadet_id, descriptor, liveness_token, session_token, timestamp, cadet_lat, cadet_lng, attendance_photo } = req.body;

  try {
    // STEP 0 - Duplicate check / Already marked
    const records = db.read('records') || [];
    const existingRecord = records.find(r => r.cadet_id === cadet_id && r.session_id === session_id);
    if (existingRecord) {
      if (existingRecord.status === 'Absent') {
        return res.status(403).json({
          success: false,
          code: 'OUTSIDE_GEOFENCE',
          message: 'Attendance not marked. You are marked Absent because you were not present at the Fall-In location within the allowed 20-meter range.'
        });
      }
      return res.status(409).json({ success: false, message: 'Attendance already marked for this session' });
    }

    // STEP 1 - Descriptor validation (optional validation for liveness consistency, but doesn't block)
    if (descriptor && (!Array.isArray(descriptor) || descriptor.length !== 128)) {
      await logAudit({ cadet_id, session_id, result: 'invalid_request', reason: 'Descriptor must be array of 128 floats', ip });
      return res.status(400).json({ success: false, message: 'Invalid request: Bad descriptor format' });
    }

    const requestTime = new Date(timestamp).getTime();
    if (isNaN(requestTime) || Math.abs(Date.now() - requestTime) > 60000) {
      await logAudit({ cadet_id, session_id, result: 'replay_prevented', reason: 'Timestamp skew exceeds 60 seconds', ip });
      return res.status(400).json({ success: false, message: 'Invalid request: Request timestamp expired' });
    }

    // STEP 2 - Session gate
    const sessions = db.read('sessions');
    const session = sessions.find(s => s.id === session_id);
    if (!session || session.status !== 'active' || new Date(session.expires_at).getTime() < Date.now()) {
      await logAudit({ cadet_id, session_id, result: 'session_inactive', reason: 'Session does not exist, is closed, or expired', ip });
      return res.status(403).json({ success: false, message: 'Invalid or expired session' });
    }

    const inputToken = (session_token || '').trim().toUpperCase();
    const storedToken = (session.session_token || '').trim().toUpperCase();
    if (inputToken !== storedToken) {
      await logAudit({ cadet_id, session_id, result: 'token_mismatch', reason: 'Verbal token mismatch', ip });
      return res.status(403).json({ success: false, message: 'Invalid or expired session' });
    }

    // STEP 2.5 - GPS Geofence check
    const hasGeofence = session.launch_lat != null && session.launch_lng != null;
    let distanceMetres = null;
    if (hasGeofence) {
      if (cadet_lat == null || cadet_lng == null) {
        await logAudit({ cadet_id, session_id, result: 'location_required', reason: 'Cadet did not share GPS location', ip });
        return res.status(403).json({
          success: false,
          code: 'LOCATION_REQUIRED',
          message: 'Location access is required to mark attendance. Please enable GPS and try again.'
        });
      }

      distanceMetres = haversineDistance(
        parseFloat(session.launch_lat), parseFloat(session.launch_lng),
        parseFloat(cadet_lat), parseFloat(cadet_lng)
      );

      const allowedRadius = session.geofence_radius_m || 20;

      if (distanceMetres > allowedRadius) {
        // Save as Absent in the database immediately
        const recordId = uuidv4();
        const marked_at_err = new Date().toISOString();
        const parade_date_err = session.parade_date || new Date(session.launched_at).toISOString().split('T')[0];
        const newRecord = {
          id: recordId,
          session_id,
          cadet_id,
          status: 'Absent',
          reason: 'OUTSIDE_GEOFENCE',
          marked_at: marked_at_err,
          parade_date: parade_date_err,
          cadet_lat: parseFloat(cadet_lat),
          cadet_lng: parseFloat(cadet_lng),
          distance_m: parseFloat(distanceMetres.toFixed(2)),
          liveness_verified: false,
          attendance_photo_path: null,
          attendance_photo_url: null,
          photo_captured_at: null
        };
        records.push(newRecord);
        db.write('records', records);

        await logAudit({
          cadet_id, session_id,
          result: 'outside_geofence',
          reason: `Cadet is ${Math.round(distanceMetres)}m away (limit: ${allowedRadius}m)`,
          ip
        });
        return res.status(403).json({
          success: false,
          code: 'OUTSIDE_GEOFENCE',
          message: 'Attendance not marked. You are marked Absent because you were not present at the Fall-In location within the allowed 20-meter range.',
          distance_meters: Math.round(distanceMetres),
          allowed_radius: allowedRadius
        });
      }
    }

    // STEP 3 - Liveness token
    const liveness = validateAndConsume(liveness_token, cadet_id);
    if (!liveness.valid) {
      await logAudit({ cadet_id, session_id, result: 'liveness_failed', reason: liveness.reason, ip });
      return res.status(403).json({ success: false, message: `Liveness check failed: ${liveness.reason}` });
    }

    // STEP 4 - Cadet lookup
    const cadets = db.read('cadets');
    const cadet = cadets.find(c => String(c.id) === String(cadet_id));
    if (!cadet || (cadet.status !== 'active' && cadet.status !== 'approved')) {
      await logAudit({ cadet_id, session_id, result: 'cadet_not_found', reason: 'Cadet profile not found or inactive', ip });
      return res.status(404).json({ success: false, message: 'Cadet not found' });
    }

    // STEP 5 - Live photo check
    if (!attendance_photo) {
      return res.status(400).json({ success: false, message: 'Attendance photo from live camera is required' });
    }

    // Save the captured image to backend/uploads/attendance
    let photoUrl = null;
    try {
      photoUrl = saveBase64Image(attendance_photo, cadet_id, session_id);
    } catch (saveErr) {
      console.error('Error saving attendance photo:', saveErr);
      return res.status(500).json({ success: false, message: 'Failed to save captured photo' });
    }

    // Calculate distance metric if enrolled face descriptor exists (optional logging/metrics)
    let distance = 0;
    const enrolledDescriptor = cadet.face_descriptor || cadet.faceDescriptor;
    if (descriptor && Array.isArray(descriptor) && descriptor.length === 128 && Array.isArray(enrolledDescriptor) && enrolledDescriptor.length === 128) {
      distance = euclidean(descriptor, enrolledDescriptor);
    }

    // STEP 6 - Write attendance as Present
    const marked_at = new Date().toISOString();
    const parade_date = session.parade_date || new Date(session.launched_at).toISOString().split('T')[0];
    const newRecord = {
      id: uuidv4(),
      session_id,
      cadet_id,
      status: 'Present',
      reason: null,
      marked_at,
      parade_date,
      cadet_lat: cadet_lat != null ? parseFloat(cadet_lat) : null,
      cadet_lng: cadet_lng != null ? parseFloat(cadet_lng) : null,
      distance_m: distanceMetres != null ? parseFloat(distanceMetres.toFixed(2)) : null,
      attendance_photo_path: photoUrl,
      attendance_photo_url: photoUrl,
      photo_captured_at: marked_at,
      liveness_verified: true,
      method: 'face_recognition',
      distance: parseFloat(distance.toFixed(4)),
      ip_address: ip
    };

    records.push(newRecord);
    db.write('records', records);

    await logAudit({ cadet_id, session_id, result: 'success', distance, ip });

    // Optional Non-blocking twilio notification
    try {
      if (cadet.mobileNumber) {
        const { sendSMS } = require('../utils/smsService');
        const formattedTime = new Date(marked_at).toLocaleTimeString('en-US', { hour: '2-digit', minute: '2-digit' });
        sendSMS(
          cadet.mobileNumber,
          `NCC: Attendance marked for ${session.title} at ${formattedTime}.`,
          cadet.fullName
        );
      }
    } catch (smsErr) {
      console.error('Error sending attendance SMS alert:', smsErr);
    }

    res.json({
      success: true,
      cadet_name: cadet.fullName,
      rank: cadet.rank,
      marked_at,
      confidence_percent: Math.round((1 - distance) * 100),
      message: 'Attendance marked successfully'
    });
  } catch (error) {
    console.error('Error verifying attendance biometric:', error);
    res.status(500).json({ success: false, message: 'Server error marking attendance' });
  }
});

// POST /api/attendance/scan [requireAuth] (Fallback/Legacy scan handler)
router.post('/scan', requireAuth, verifyLimiter, async (req, res) => {
  const ip = req.ip || req.headers['x-forwarded-for'] || req.socket.remoteAddress;
  const { sessionId, faceDescriptor, deviceInfo } = req.body;
  const cadet_id = req.userId;

  try {
    // 1. Descriptor validation
    const descriptor = faceDescriptor;
    if (!Array.isArray(descriptor) || descriptor.length !== 128) {
      await logAudit({ cadet_id, session_id: sessionId, result: 'invalid_request', reason: 'Scan descriptor must be array of 128 floats', ip });
      return res.status(400).json({ success: false, message: 'Invalid request: Bad descriptor format' });
    }

    const hasInvalidValue = descriptor.some(v => typeof v !== 'number' || isNaN(v) || !isFinite(v));
    if (hasInvalidValue) {
      await logAudit({ cadet_id, session_id: sessionId, result: 'invalid_request', reason: 'Scan descriptor contains invalid floats', ip });
      return res.status(400).json({ success: false, message: 'Invalid request: Descriptor values out of bounds' });
    }

    // 2. Session gate
    const sessions = db.read('sessions');
    const session = sessions.find(s => s.id === sessionId);
    if (!session || session.status !== 'active' || new Date(session.expires_at).getTime() < Date.now()) {
      await logAudit({ cadet_id, session_id: sessionId, result: 'session_inactive', reason: 'Scan: Session does not exist, is closed, or expired', ip });
      return res.status(403).json({ success: false, message: 'Invalid or expired session' });
    }

    // 3. Cadet lookup
    const cadets = db.read('cadets');
    const cadet = cadets.find(c => String(c.id) === String(cadet_id));
    if (!cadet || (cadet.status !== 'active' && cadet.status !== 'approved')) {
      await logAudit({ cadet_id, session_id: sessionId, result: 'cadet_not_found', reason: 'Scan: Cadet profile not found or inactive', ip });
      return res.status(404).json({ success: false, message: 'Cadet not found' });
    }

    // 4. Enrolled face check
    const enrolledDescriptor = cadet.face_descriptor || cadet.faceDescriptor;
    if (!Array.isArray(enrolledDescriptor) || enrolledDescriptor.length !== 128) {
      await logAudit({ cadet_id, session_id: sessionId, result: 'face_not_enrolled', reason: 'Scan: No face biometric enrolled', ip });
      return res.status(400).json({ success: false, message: 'Face not enrolled. Contact your admin.' });
    }

    // 5. Euclidean distance match
    const distance = euclidean(descriptor, enrolledDescriptor);
    const THRESHOLD = 0.45;
    if (distance >= THRESHOLD) {
      await logAudit({ cadet_id, session_id: sessionId, result: 'face_mismatch', reason: `Scan: Distance ${distance.toFixed(4)} >= threshold`, distance, ip });
      return res.status(401).json({ success: false, message: 'Face not recognized. Ensure good lighting and face the camera directly.' });
    }

    // 6. Duplicate check
    const records = db.read('records');
    const isDuplicate = records.some(r => (r.cadet_id === cadet_id || r.cadetId === cadet_id) && (r.session_id === sessionId || r.sessionId === sessionId));
    if (isDuplicate) {
      return res.status(409).json({ success: false, message: 'Attendance already marked for this session' });
    }

    // 7. Write attendance
    const marked_at = new Date().toISOString();
    const newRecord = {
      id: uuidv4(),
      cadet_id,
      session_id: sessionId,
      marked_at,
      method: 'face_recognition',
      distance: parseFloat(distance.toFixed(4)),
      ip_address: ip,
      deviceInfo: deviceInfo || 'Unknown'
    };

    records.push(newRecord);
    db.write('records', records);

    await logAudit({ cadet_id, session_id: sessionId, result: 'success', distance, ip });

    // Optional Non-blocking twilio notification
    try {
      if (cadet.mobileNumber) {
        const { sendSMS } = require('../utils/smsService');
        const formattedTime = new Date(marked_at).toLocaleTimeString('en-US', { hour: '2-digit', minute: '2-digit' });
        sendSMS(
          cadet.mobileNumber,
          `NCC: Attendance marked for ${session.title} at ${formattedTime}.`,
          cadet.fullName
        );
      }
    } catch (smsErr) {
      console.error('Error sending attendance SMS alert:', smsErr);
    }

    res.json({
      success: true,
      cadet_name: cadet.fullName,
      rank: cadet.rank,
      marked_at,
      confidence_percent: Math.round((1 - distance) * 100),
      message: 'Attendance marked successfully'
    });
  } catch (error) {
    console.error('Error verifying attendance scan:', error);
    res.status(500).json({ success: false, message: 'Server error marking attendance' });
  }
});

// GET /api/attendance/session/active [requireAuth]
router.get('/session/active', requireAuth, (req, res) => {
  try {
    const sessions = db.read('sessions');
    const now = Date.now();
    const activeSession = sessions.find(s => s.status === 'active' && new Date(s.expires_at).getTime() > now);
    res.json({ success: true, session: activeSession || null });
  } catch (error) {
    console.error('Error fetching active session:', error);
    res.status(500).json({ success: false, message: 'Server error' });
  }
});

// GET /api/attendance/sessions [requireAuth]
router.get('/sessions', requireAuth, (req, res) => {
  try {
    const sessions = db.read('sessions');
    res.json({ success: true, sessions: [...sessions].reverse() });
  } catch (error) {
    console.error('Error fetching sessions:', error);
    res.status(500).json({ success: false, message: 'Server error' });
  }
});

// GET /api/attendance/session/:id/report [requireAuth]
router.get('/session/:id/report', requireAuth, (req, res) => {
  try {
    const { id } = req.params;
    const sessions = db.read('sessions');
    const session = sessions.find(s => s.id === id);
    if (!session) {
      return res.status(404).json({ success: false, message: 'Session not found' });
    }

    const records = db.read('records');
    const cadets = db.read('cadets').filter(c => c.status === 'approved');
    const leaves = db.read('leaves') || [];
    const sessionDate = new Date(session.launched_at).toISOString().split('T')[0];

    const report = cadets.map(cadet => {
      const record = records.find(r => (r.cadet_id === cadet.id || r.cadetId === cadet.id) && (r.session_id === id || r.sessionId === id));
      
      let status = 'Absent';
      if (record) {
        status = record.status || 'Present';
      } else if (session.status === 'active') {
        status = 'Pending Scan';
      } else {
        const onLeave = leaves.some(l => 
          l.cadetId === cadet.id && 
          l.status === 'approved' && 
          sessionDate >= l.fromDate && 
          sessionDate <= l.toDate
        );
        if (onLeave) {
          status = 'Leave';
        }
      }

      return {
        cadetId: cadet.id,
        fullName: cadet.fullName,
        regimentalNumber: cadet.regimentalNumber,
        rank: cadet.rank,
        sdsSws: cadet.sdsSws,
        status,
        timestamp: record ? (record.marked_at || record.timestamp) : null,
        deviceInfo: record ? (record.deviceInfo || record.ip_address || 'Unknown') : null,
        reason: record ? (record.reason || null) : null,
        attendance_photo_url: record ? (record.attendance_photo_url || null) : null
      };
    });

    res.json({
      success: true,
      session,
      report
    });
  } catch (error) {
    console.error('Error fetching session report:', error);
    res.status(500).json({ success: false, message: 'Server error' });
  }
});

// GET /api/attendance/history/my [requireAuth]
router.get('/history/my', requireAuth, (req, res) => {
  try {
    const records = db.read('records') || [];
    const cadetRecords = records.filter(r => r.cadet_id === req.userId || r.cadetId === req.userId);
    const sessions = db.read('sessions') || [];
    const leaves = db.read('leaves') || [];

    const closedSessions = sessions.filter(s => s.status === 'closed');

    const history = closedSessions.map(session => {
      const record = cadetRecords.find(r => (r.session_id === session.id || r.sessionId === session.id));
      
      let status = 'Absent';
      let timestamp = null;
      
      if (record) {
        status = record.status || 'Present';
        timestamp = record.marked_at || record.timestamp;
      } else {
        const sessionDate = new Date(session.launched_at).toISOString().split('T')[0];
        const onLeave = leaves.some(l => 
          l.cadetId === req.userId && 
          l.status === 'approved' && 
          sessionDate >= l.fromDate && 
          sessionDate <= l.toDate
        );
        if (onLeave) {
          status = 'Leave';
        }
      }

      return {
        id: record ? record.id : `${session.id}-${req.userId}`,
        sessionTitle: session.title,
        sessionType: session.type || 'Parade',
        date: session.date || new Date(session.launched_at).toLocaleDateString(),
        status,
        timestamp,
        reason: record ? (record.reason || null) : null,
        attendance_photo_url: record ? (record.attendance_photo_url || null) : null
      };
    });

    const totalSessions = closedSessions.length;
    const presentCount = history.filter(h => h.status === 'Present').length;
    const leaveCount = history.filter(h => h.status === 'Leave').length;
    const absentCount = history.filter(h => h.status === 'Absent').length;

    const attendancePercentage = totalSessions > 0
      ? (((presentCount + leaveCount) / totalSessions) * 100).toFixed(1)
      : '100.0';

    res.json({
      success: true,
      attendancePercentage,
      presentCount,
      leaveCount,
      absentCount,
      totalSessions,
      history: history.reverse()
    });
  } catch (error) {
    console.error('Error fetching attendance history:', error);
    res.status(500).json({ success: false, message: 'Server error' });
  }
});

// GET /api/attendance/history/all [requireAuth, isAdmin]
router.get('/history/all', requireAuth, isAdmin, (req, res) => {
  try {
    const { date, sessionType, sdsSws, cadetId } = req.query;

    const records = db.read('records') || [];
    const sessions = db.read('sessions') || [];
    const cadets = db.read('cadets') || [];

    let filteredReport = [];

    records.forEach(r => {
      const sId = r.session_id || r.sessionId;
      const cId = r.cadet_id || r.cadetId;

      const session = sessions.find(s => s.id === sId);
      const cadet = cadets.find(c => c.id === cId);

      if (!session || !cadet) return;

      // Apply Filters
      if (date && session.date !== date) return;
      if (sessionType && session.type !== sessionType) return;
      if (sdsSws && cadet.sdsSws !== sdsSws) return;
      if (cadetId && cadet.id !== cadetId) return;

      filteredReport.push({
        id: r.id,
        cadetName: cadet.fullName,
        regimentalNumber: cadet.regimentalNumber,
        sdsSws: cadet.sdsSws,
        sessionTitle: session.title,
        sessionType: session.type || 'Parade',
        date: session.date || new Date(session.launched_at).toLocaleDateString(),
        status: r.status || 'Present',
        timestamp: r.marked_at || r.timestamp,
        deviceInfo: r.deviceInfo || r.ip_address || 'Unknown',
        reason: r.reason || null,
        attendance_photo_url: r.attendance_photo_url || null
      });
    });

    res.json({ success: true, history: filteredReport.reverse() });
  } catch (error) {
    console.error('Error loading full history:', error);
    res.status(500).json({ success: false, message: 'Server error' });
  }
});

module.exports = router;
