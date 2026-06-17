const jwt = require('jsonwebtoken');
const { v4: uuidv4 } = require('uuid');
const fs = require('fs');
const path = require('path');

const JWT_SECRET = 'ncc_cadet_portal_super_secret_key_2026';
const BACKEND_DIR = 'C:/Users/syeda/OneDrive/Desktop/NCC Web/backend';

// Require local db and tokenStore
const db = require(path.join(BACKEND_DIR, 'database/db'));
const { generateToken } = require(path.join(BACKEND_DIR, 'utils/tokenStore'));

const cadetId = 'test-cadet-id';
const session_token = '9999';

// Generate mock JWT token for cadet
const cadetToken = jwt.sign({ id: cadetId, role: 'cadet' }, JWT_SECRET, { expiresIn: '1h' });

async function runTests() {
  console.log('--- Starting Backend Integration Tests ---');
  
  // 1. Setup a test active session in database
  const sessions = db.read('sessions') || [];
  const testSessionId = uuidv4();
  const testSession = {
    id: testSessionId,
    title: 'Test Integration Parade',
    location: 'Test Ground',
    launched_by: '1',
    launched_at: new Date().toISOString(),
    expires_at: new Date(Date.now() + 15 * 60 * 1000).toISOString(),
    session_token,
    status: 'active',
    closed_at: null,
    total_attended: 0,
    parade_date: new Date().toISOString().split('T')[0],
    launch_lat: 12.9716, // Bangalore GPS center
    launch_lng: 77.5946,
    geofence_radius_m: 20
  };
  sessions.push(testSession);
  db.write('sessions', sessions);
  console.log(`Created active test session: ${testSessionId} with token ${session_token}`);

  try {
    // 2. Test out-of-range geofence eligibility check
    console.log('\nTest Case 1: Cadet is out of range (50m away)...');
    // Bangalore GPS: 12.9716, 77.5946. Let's send 12.9750, 77.6000 (approx ~600m away)
    const res1 = await fetch('http://localhost:5001/api/attendance/check-eligibility', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'Authorization': `Bearer ${cadetToken}`
      },
      body: JSON.stringify({
        session_id: testSessionId,
        cadet_id: cadetId,
        session_token,
        cadet_lat: 12.9750,
        cadet_lng: 77.6000
      })
    });
    
    const data1 = await res1.json();
    console.log('Response status:', res1.status);
    console.log('Response body:', data1);
    
    if (data1.marked_absent && data1.distance_m > 20) {
      console.log('PASS: Cadet successfully marked absent!');
    } else {
      throw new Error('FAIL: Cadet was not marked absent.');
    }

    // Verify record exists in DB with Absent status
    const records1 = db.read('records') || [];
    const r1 = records1.find(r => r.session_id === testSessionId && r.cadet_id === cadetId);
    if (r1 && r1.status === 'Absent' && r1.reason === 'OUTSIDE_GEOFENCE') {
      console.log('PASS: Absent record persisted in database correctly.');
    } else {
      throw new Error('FAIL: Absent record was not saved correctly in database.');
    }

    // Clean up records for next tests
    db.write('records', records1.filter(r => r.session_id !== testSessionId));

    // 3. Test in-range geofence eligibility check
    console.log('\nTest Case 2: Cadet is in range (within 20m)...');
    // Send exact same location
    const res2 = await fetch('http://localhost:5001/api/attendance/check-eligibility', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'Authorization': `Bearer ${cadetToken}`
      },
      body: JSON.stringify({
        session_id: testSessionId,
        cadet_id: cadetId,
        session_token,
        cadet_lat: 12.9716,
        cadet_lng: 77.5946
      })
    });
    
    const data2 = await res2.json();
    console.log('Response status:', res2.status);
    console.log('Response body:', data2);
    
    if (data2.eligible) {
      console.log('PASS: Cadet is eligible for camera scan!');
    } else {
      throw new Error('FAIL: Cadet was not marked eligible.');
    }

    // 4. Test verify/present marking with base64 photo capture
    console.log('\nTest Case 3: Complete liveness and verification flow...');
    
    // Call HTTP endpoint to generate liveness token on the running server
    const livenessRes = await fetch('http://localhost:5001/api/attendance/liveness-complete', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'Authorization': `Bearer ${cadetToken}`
      },
      body: JSON.stringify({ cadet_id: cadetId })
    });
    const livenessData = await livenessRes.json();
    const livenessToken = livenessData.token;
    console.log('Received liveness token from server:', livenessToken);
    
    const mockBase64Photo = 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNkYAAAAAYAAjCB0C8AAAAASUVORK5CYII=';

    const res3 = await fetch('http://localhost:5001/api/attendance/verify', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'Authorization': `Bearer ${cadetToken}`
      },
      body: JSON.stringify({
        session_id: testSessionId,
        cadet_id: cadetId,
        session_token,
        liveness_token: livenessToken,
        cadet_lat: 12.9716,
        cadet_lng: 77.5946,
        timestamp: new Date().toISOString(),
        attendance_photo: mockBase64Photo,
        descriptor: Array.from({ length: 128 }, () => 0.5)
      })
    });
    
    const data3 = await res3.json();
    console.log('Response status:', res3.status);
    console.log('Response body:', data3);
    
    if (data3.success && data3.cadet_name === 'Test Cadet') {
      console.log('PASS: Attendance marked present successfully!');
    } else {
      throw new Error('FAIL: Attendance verify failed.');
    }

    // Verify record in DB has status Present and links photo path
    const records2 = db.read('records') || [];
    const r2 = records2.find(r => r.session_id === testSessionId && r.cadet_id === cadetId);
    if (r2 && r2.status === 'Present' && r2.attendance_photo_url) {
      console.log('PASS: Present record persisted with photo URL:', r2.attendance_photo_url);
      
      // Check if file exists in uploads
      const photoFilePath = path.join(BACKEND_DIR, r2.attendance_photo_url);
      if (fs.existsSync(photoFilePath)) {
        console.log('PASS: Photo binary file saved successfully at:', photoFilePath);
      } else {
        throw new Error(`FAIL: Captured photo file not found at ${photoFilePath}`);
      }
    } else {
      throw new Error('FAIL: Present record was not saved correctly.');
    }

    // 5. Check report endpoint maps fields
    console.log('\nTest Case 4: Verify Session Roster Report output...');
    const res4 = await fetch(`http://localhost:5001/api/attendance/session/${testSessionId}/report`, {
      headers: {
        'Authorization': `Bearer ${cadetToken}`
      }
    });
    const data4 = await res4.json();
    console.log('Response status:', res4.status);
    const cadetReport = data4.report.find(r => r.cadetId === cadetId);
    console.log('Cadet report output:', cadetReport);
    if (cadetReport && cadetReport.status === 'Present' && cadetReport.attendance_photo_url) {
      console.log('PASS: Roster report contains status and attendance_photo_url.');
    } else {
      throw new Error('FAIL: Report does not contain mapped fields.');
    }

  } catch (err) {
    console.error('Test run failed with error:', err);
  } finally {
    // Cleanup database changes
    console.log('\nCleaning up database modifications...');
    const updatedSessions = db.read('sessions').filter(s => s.id !== testSessionId);
    db.write('sessions', updatedSessions);
    const updatedRecords = db.read('records').filter(r => r.session_id !== testSessionId);
    db.write('records', updatedRecords);
    console.log('DB cleanup completed.');
  }
}

runTests();
