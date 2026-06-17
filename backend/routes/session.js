const express = require('express');
const router = express.Router();
const { v4: uuidv4 } = require('uuid');
const db = require('../database/db');
const { verifyToken: requireAuth, isAdmin: requireAdmin } = require('../middleware/auth');

// POST /api/session/launch [requireAuth, requireAdmin]
router.post('/launch', requireAuth, requireAdmin, (req, res) => {
  try {
    const { title, location, duration_minutes } = req.body;

    const { lat, lng, radius_meters } = req.body;

    if (!title || !location || !duration_minutes) {
      return res.status(400).json({ success: false, message: 'Title, location, and duration are required' });
    }

    const duration = parseInt(duration_minutes, 10);
    if (isNaN(duration) || duration <= 0) {
      return res.status(400).json({ success: false, message: 'Invalid duration' });
    }

    const sessions = db.read('sessions');
    const now = Date.now();

    // Check if any session is active and not expired
    const activeSession = sessions.find(s => s.status === 'active' && new Date(s.expires_at).getTime() > now);
    if (activeSession) {
      return res.status(409).json({ success: false, message: 'Another session is already active' });
    }

    // Generate sequential 4-digit token starting from 0001
    const lastTokenRecord = db.findOne('last_token', { id: '1' });
    let lastTokenVal = 0;
    if (sessions.length > 0) {
      if (lastTokenRecord && lastTokenRecord.last_token) {
        lastTokenVal = parseInt(lastTokenRecord.last_token, 10);
      } else {
        // Fallback: check sessions for the highest numeric token
        const numSessions = sessions.filter(s => s.session_token && /^\d+$/.test(s.session_token));
        if (numSessions.length > 0) {
          lastTokenVal = Math.max(...numSessions.map(s => parseInt(s.session_token, 10)));
        }
      }
    } else {
      lastTokenVal = 0;
    }
    const nextTokenVal = lastTokenVal + 1;
    // Format to 4 digits with leading zeros (wrap if exceeding 9999)
    const session_token = String(nextTokenVal % 10000).padStart(4, '0');

    // Store the last generated token record in database
    if (lastTokenRecord) {
      db.update('last_token', { id: '1' }, { last_token: session_token });
    } else {
      db.insert('last_token', { id: '1', last_token: session_token });
    }

    const parade_date = new Date().toISOString().split('T')[0];
    const newSession = {
      id: uuidv4(),
      title,
      location,
      launched_by: req.userId,
      launched_at: new Date().toISOString(),
      expires_at: new Date(now + duration * 60 * 1000).toISOString(),
      session_token,
      status: 'active',
      closed_at: null,
      total_attended: 0,
      parade_date,
      launch_lat: (lat && lng) ? parseFloat(lat) : null,
      launch_lng: (lat && lng) ? parseFloat(lng) : null,
      geofence_radius_m: parseInt(radius_meters, 10) || 20,
      // GPS Geofence — set when admin captures their location at launch
      geofence: (lat && lng) ? {
        lat: parseFloat(lat),
        lng: parseFloat(lng),
        radius_meters: parseInt(radius_meters, 10) || 20
      } : null
    };

    sessions.push(newSession);
    db.write('sessions', sessions);

    res.status(201).json({
      success: true,
      session_id: newSession.id,
      session_token,
      expires_at: newSession.expires_at
    });
  } catch (error) {
    console.error('Error launching session:', error);
    res.status(500).json({ success: false, message: 'Server error launching session' });
  }
});

// POST /api/session/close [requireAuth, requireAdmin]
router.post('/close', requireAuth, requireAdmin, (req, res) => {
  try {
    const { session_id } = req.body;
    if (!session_id) {
      return res.status(400).json({ success: false, message: 'Session ID is required' });
    }

    const sessions = db.read('sessions');
    const sessionIdx = sessions.findIndex(s => s.id === session_id);

    if (sessionIdx === -1) {
      return res.status(404).json({ success: false, message: 'Session not found' });
    }

    const session = sessions[sessionIdx];
    if (session.status === 'closed') {
      return res.status(400).json({ success: false, message: 'Session is already closed' });
    }

    const records = db.read('records');
    const total_attended = records.filter(r => r.session_id === session_id).length;

    session.status = 'closed';
    session.closed_at = new Date().toISOString();
    session.total_attended = total_attended;

    db.write('sessions', sessions);

    res.json({ success: true, total_attended });
  } catch (error) {
    console.error('Error closing session:', error);
    res.status(500).json({ success: false, message: 'Server error closing session' });
  }
});

// GET /api/session/active [requireAuth]
router.get('/active', requireAuth, (req, res) => {
  try {
    const sessions = db.read('sessions');
    const now = Date.now();

    const activeSessionIdx = sessions.findIndex(s => s.status === 'active');
    if (activeSessionIdx === -1) {
      return res.json({ active: false });
    }

    const session = sessions[activeSessionIdx];
    const expiresTime = new Date(session.expires_at).getTime();

    // Auto close if expired
    if (expiresTime < now) {
      const records = db.read('records');
      const total_attended = records.filter(r => r.session_id === session.id).length;

      session.status = 'closed';
      session.closed_at = session.expires_at; // closed at expiration
      session.total_attended = total_attended;
      
      db.write('sessions', sessions);
      return res.json({ active: false, reason: 'expired' });
    }

    const time_remaining_seconds = Math.max(0, Math.round((expiresTime - now) / 1000));

    res.json({
      active: true,
      session_id: session.id,
      title: session.title,
      location: session.location,
      launched_at: session.launched_at,
      expires_at: session.expires_at,
      time_remaining_seconds
    });
  } catch (error) {
    console.error('Error fetching active session:', error);
    res.status(500).json({ success: false, message: 'Server error' });
  }
});

// GET /api/session/:id/attendance [requireAuth, requireAdmin]
router.get('/:id/attendance', requireAuth, requireAdmin, (req, res) => {
  try {
    const { id } = req.params;
    const sessions = db.read('sessions');
    const session = sessions.find(s => s.id === id);

    if (!session) {
      return res.status(404).json({ success: false, message: 'Session not found' });
    }

    const records = db.read('records');
    const cadets = db.read('cadets');

    const sessionRecords = records.filter(r => r.session_id === id);
    const attendance = sessionRecords.map(record => {
      const cadet = cadets.find(c => c.id === record.cadet_id);
      return {
        id: record.id,
        cadet_id: record.cadet_id,
        marked_at: record.marked_at,
        method: record.method,
        distance: record.distance,
        confidence_percent: Math.round((1 - record.distance) * 100),
        ip_address: record.ip_address,
        regimentalNumber: cadet ? cadet.regimentalNumber : 'N/A',
        fullName: cadet ? cadet.fullName : 'Unknown Cadet',
        rank: cadet ? cadet.rank : 'N/A'
      };
    });

    // Sort newest first
    attendance.sort((a, b) => new Date(b.marked_at) - new Date(a.marked_at));

    // Exclude session_token and sensitive info
    const safeSession = { ...session };
    delete safeSession.session_token;

    res.json({
      session: safeSession,
      attendance
    });
  } catch (error) {
    console.error('Error fetching session attendance:', error);
    res.status(500).json({ success: false, message: 'Server error' });
  }
});

// GET /api/session/history [requireAuth, requireAdmin]
router.get('/history', requireAuth, requireAdmin, (req, res) => {
  try {
    const sessions = db.read('sessions');
    // Sort sorted newest first
    const sorted = [...sessions].sort((a, b) => new Date(b.launched_at) - new Date(a.launched_at));
    res.json({ sessions: sorted });
  } catch (error) {
    console.error('Error fetching session history:', error);
    res.status(500).json({ success: false, message: 'Server error' });
  }
});

module.exports = router;
