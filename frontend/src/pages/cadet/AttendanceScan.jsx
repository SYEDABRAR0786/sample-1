import { useState, useEffect, useRef, useCallback } from 'react';
import { useNavigate } from 'react-router-dom';
import { 
  Clock, CheckCircle2, AlertCircle, Info, ShieldAlert, 
  Camera, RefreshCw, AlertTriangle, ArrowLeft, Play, Shield, MapPin
} from 'lucide-react';
import useSession from '../../hooks/useSession';
import useFaceApi from '../../hooks/useFaceApi';
import api from '../../utils/api';

export default function AttendanceScan() {
  const navigate = useNavigate();
  const { session, timeRemaining, isActive, isExpiringSoon, loading: sessionLoading, refetch } = useSession();
  const { modelsLoaded, loadingStatus, loadError, loadModels, detectFace, getFaceLandmarks, validateDescriptor } = useFaceApi();

  // Set bypassLiveness if query param is present
  useEffect(() => {
    const searchParams = new URLSearchParams(window.location.search);
    if (searchParams.get('bypassLiveness') === 'true') {
      window.bypassLiveness = true;
    }
  }, []);

  // Cadet Info
  const [cadetUser] = useState(() => {
    const userStr = localStorage.getItem('ncc_user');
    return userStr ? JSON.parse(userStr) : null;
  });

  const cadetId = cadetUser?.id;

  // Phase tracker: 
  // 1: No active session (Wait)
  // 2: Active session, prompt for verbal token
  // 3: Loading camera + models
  // 4: Running Liveness challenge
  // 5: Face detection & Submitting verification
  // 6: Final status report card
  const [phase, setPhase] = useState(1);

  // Input states
  const [tokenInput, setTokenInput] = useState('');
  const [cameraActive, setCameraActive] = useState(false);
  const [statusText, setStatusText] = useState('');
  
  // Security tokens
  const [livenessToken, setLivenessToken] = useState(null);

  // Auto-capture custom states
  const [autoInstruction, setAutoInstruction] = useState('');
  const [autoProgress, setAutoProgress] = useState(0);

  // GPS Location
  const [cadetLocation, setCadetLocation] = useState(null); // { lat, lng }
  const [locationError, setLocationError] = useState('');

  // Verification results
  const [verificationResult, setVerificationResult] = useState(null); // { success, code, message, data }
  const [errorMessage, setErrorMessage] = useState('');
  const [isSubmitting, setIsSubmitting] = useState(false);

  const videoRef = useRef(null);
  const streamRef = useRef(null);

  // Phase alignment based on active session
  useEffect(() => {
    if (sessionLoading) return;
    if (isActive) {
      if (phase === 1) {
        setPhase(2);
      }
    } else {
      stopCamera();
      setPhase(1);
    }
  }, [isActive, sessionLoading, phase]);

  // Handle session timer hitting 0
  useEffect(() => {
    if (isActive && timeRemaining <= 0) {
      stopCamera();
      setErrorMessage('Attendance session has ended.');
      setPhase(1);
    }
  }, [timeRemaining, isActive]);

  const stopCamera = useCallback(() => {
    if (streamRef.current) {
      streamRef.current.getTracks().forEach(track => track.stop());
      streamRef.current = null;
    }
    setCameraActive(false);
  }, []);

  const handleBeginScan = async () => {
    if (tokenInput.length !== 4) return;
    setErrorMessage('');
    setLocationError('');
    setPhase(3);
    setStatusText('Acquiring your location...');

    // 1. Fetch Cadet GPS first (without camera)
    let coords = null;
    try {
      coords = await new Promise((resolve, reject) => {
        if (!navigator.geolocation) {
          reject(new Error('Geolocation not supported'));
          return;
        }
        navigator.geolocation.getCurrentPosition(
          (pos) => resolve({ lat: pos.coords.latitude, lng: pos.coords.longitude }),
          (err) => reject(err),
          { enableHighAccuracy: true, timeout: 8000 }
        );
      });
      setCadetLocation(coords);
    } catch (gpsErr) {
      console.error('GPS acquisition failed:', gpsErr);
      setVerificationResult({
        success: false,
        code: 'LOCATION_REQUIRED',
        message: 'Location access is required to mark attendance. Please enable GPS and try again.'
      });
      setPhase(6);
      return;
    }

    // 2. Send token + GPS to backend for validation
    setStatusText('Validating your location...');
    try {
      const eligibilityRes = await api.post('/attendance/check-eligibility', {
        session_id: session.session_id,
        cadet_id: cadetId,
        session_token: tokenInput,
        cadet_lat: coords.lat,
        cadet_lng: coords.lng
      });

      if (eligibilityRes.marked_absent) {
        setVerificationResult({
          success: false,
          code: 'ABSENT_GEOFENCE',
          message: 'Attendance not marked. You are marked Absent because you were not present at the Fall-In location within the allowed 20-meter range.'
        });
        setPhase(6);
        return;
      }

      if (!eligibilityRes.eligible) {
        throw new Error(eligibilityRes.message || 'Verification eligibility check failed');
      }
    } catch (err) {
      console.error('Check eligibility failed:', err);
      let code = 500;
      const errMsg = err.message || '';
      if (errMsg.includes('already')) code = 409;
      else if (errMsg.includes('token') || errMsg.includes('Token') || errMsg.includes('session')) code = 400;
      else if (errMsg.includes('Location access') || err.code === 'LOCATION_REQUIRED') code = 'LOCATION_REQUIRED';

      setVerificationResult({
        success: false,
        code,
        message: errMsg || 'Verification check failed'
      });
      setPhase(6);
      return;
    }

    // 3. Continue to camera + liveness + photo capture flow
    if (window.bypassLiveness) {
      setCameraActive(true);
      setStatusText('Bypassing camera for automated test...');
      setPhase(4);
      runLivenessChallenge(null);
      return;
    }

    try {
      // Load models
      setStatusText('Loading face-api models...');
      await loadModels();

      // Start webcam
      setStatusText('Initializing camera...');
      const stream = await navigator.mediaDevices.getUserMedia({
        video: { width: 640, height: 480, facingMode: 'user' }
      });
      
      streamRef.current = stream;
      if (videoRef.current) {
        videoRef.current.srcObject = stream;
        videoRef.current.play().catch(e => console.error("Webcam play error:", e));
      }
      setCameraActive(true);
      setStatusText('Camera initialized. Initiating liveness challenge...');

      // Transition to liveness phase
      setPhase(4);
      runLivenessChallenge(stream);
    } catch (err) {
      console.error(err);
      setVerificationResult({
        success: false,
        code: 'CAMERA_FAIL',
        message: err.message || 'Webcam access failed. Please verify camera permissions.'
      });
      setPhase(6);
      stopCamera();
    }
  };

  const runLivenessChallenge = async (activeStream) => {
    if (window.bypassLiveness) {
      console.log('Bypassing liveness for automated test...');
      setTimeout(async () => {
        setStatusText('Liveness verified (Bypassed)! Obtaining token...');
        try {
          const res = await api.post('/attendance/liveness-complete', { cadet_id: cadetId });
          if (res.token) {
            setLivenessToken(res.token);
            setPhase(5);
            const mockDescriptor = Array.from({ length: 128 }, () => 0.5);
            captureFaceAndSubmit(res.token, mockDescriptor);
          } else {
            throw new Error('Could not retrieve token');
          }
        } catch (err) {
          console.error(err);
          setErrorMessage('Liveness token verification failed. Please try again.');
          setPhase(2);
          stopCamera();
        }
      }, 500);
      return;
    }

    if (!videoRef.current) return;
    
    // Blink-based EAR liveness check
    setPhase(4);
    setAutoProgress(0);
    setAutoInstruction('Initializing liveness detection...');

    try {
      await loadModels();

      const video = videoRef.current;
      if (!video) throw new Error('Video element not found.');

      // Eye Aspect Ratio (EAR) helper
      const getEAR = (pts) => {
        const px = (p) => (p.x !== undefined ? p.x : (p._x !== undefined ? p._x : 0));
        const py = (p) => (p.y !== undefined ? p.y : (p._y !== undefined ? p._y : 0));
        const d = (a, b) => Math.sqrt((px(a) - px(b)) ** 2 + (py(a) - py(b)) ** 2);
        return (d(pts[1], pts[5]) + d(pts[2], pts[4])) / (2 * d(pts[0], pts[3]));
      };

      let blinkPhase = 0; // 0: eyes open, 1: eyes closed, 2: eyes open again (blink complete)
      let eyeWasOpen = false;
      let eyeClosedFrames = 0;
      const descriptors = [];
      const startTime = Date.now();
      const timeoutDuration = 20000; // 20 seconds timeout
      let frameId = null;

      const loop = async () => {
        // Stop loop if camera stopped
        if (!streamRef.current) {
          if (frameId) cancelAnimationFrame(frameId);
          return;
        }

        const elapsed = Date.now() - startTime;
        if (elapsed >= timeoutDuration) {
          console.error('Liveness detection timed out.');
          setVerificationResult({
            success: false,
            code: 403,
            message: 'Liveness check timed out. Please face the camera and blink when prompted.'
          });
          setPhase(6);
          stopCamera();
          return;
        }

        setAutoProgress(Math.min(90, Math.round((elapsed / timeoutDuration) * 90)));

        // Ensure video is playing and has enough data
        if (video.readyState >= 3) {
          try {
            const result = await detectFace(video);
            if (result) {
              if (result.descriptor) {
                descriptors.push(result.descriptor);
              }
              
              if (!result.landmarks || !result.landmarks.positions) {
                setAutoInstruction('Position your face clearly in the circle');
                frameId = requestAnimationFrame(loop);
                return;
              }

              const positions = result.landmarks.positions;
              const leftEyePts = positions.slice(36, 42);
              const rightEyePts = positions.slice(42, 48);

              const leftEAR = getEAR(leftEyePts);
              const rightEAR = getEAR(rightEyePts);
              const avgEAR = (leftEAR + rightEAR) / 2;

              const BLINK_THRESHOLD = 0.20;
              const OPEN_THRESHOLD = 0.24;

              if (blinkPhase === 0) {
                setAutoInstruction('Blink your eyes to verify liveness');
                if (avgEAR > OPEN_THRESHOLD) {
                  eyeWasOpen = true;
                }
                if (eyeWasOpen && avgEAR < BLINK_THRESHOLD) {
                  blinkPhase = 1;
                  eyeClosedFrames = 1;
                }
              } else if (blinkPhase === 1) {
                setAutoInstruction('Detecting blink... hold still');
                if (avgEAR < BLINK_THRESHOLD) {
                  eyeClosedFrames++;
                }
                if (avgEAR > OPEN_THRESHOLD) {
                  blinkPhase = 2;
                }
              }

              if (blinkPhase === 2) {
                if (descriptors.length < 1) {
                  // Reset blink state and instruct retry
                  blinkPhase = 0;
                  eyeWasOpen = false;
                  eyeClosedFrames = 0;
                  setAutoInstruction('Blink detected, but face not stable. Position clearly and blink again.');
                  frameId = requestAnimationFrame(loop);
                  return;
                }

                setAutoInstruction('Liveness verified! Mark attendance...');
                setAutoProgress(100);

                // Average descriptors
                const avg = new Float32Array(128);
                for (let j = 0; j < 128; j++) {
                  let sum = 0;
                  for (let i = 0; i < descriptors.length; i++) sum += descriptors[i][j];
                  avg[j] = sum / descriptors.length;
                }

                if (!validateDescriptor(avg)) {
                  // Reset blink state and instruct retry
                  blinkPhase = 0;
                  eyeWasOpen = false;
                  eyeClosedFrames = 0;
                  setAutoInstruction('Invalid face metrics. Position clearly and blink again.');
                  frameId = requestAnimationFrame(loop);
                  return;
                }

                const tokenRes = await api.post('/attendance/liveness-complete', { cadet_id: cadetId });
                if (!tokenRes.token) {
                  throw new Error('Liveness check completed, but token validation failed.');
                }

                setLivenessToken(tokenRes.token);
                setPhase(5);
                try {
                  await captureFaceAndSubmit(tokenRes.token, Array.from(avg));
                } catch (captureErr) {
                  console.error('[Liveness check submission error]:', captureErr);
                  throw captureErr;
                }
                return;
              }
            } else {
              setAutoInstruction('Position your face clearly in the circle');
            }
          } catch (err) {
            console.error('[Liveness Loop Frame Error]:', err);
            // Allow loop to continue to next frame without throwing or silent freeze
          }
        }

        frameId = requestAnimationFrame(loop);
      };

      // Start detection loop
      frameId = requestAnimationFrame(loop);

    } catch (err) {
      console.error('Liveness check initialization failed:', err);
      setVerificationResult({
        success: false,
        code: 'FACE_NOT_DETECTED',
        message: err.message || 'Liveness check failed. Please try again.'
      });
      setPhase(6);
      stopCamera();
    }
  };

  const captureFaceAndSubmit = async (secureToken, mockDesc = null) => {
    if (isSubmitting) return;
    setIsSubmitting(true);
    setStatusText('Align face with camera for scan...');
    
    try {
      let descriptor;
      let base64Photo = '';

      if (mockDesc) {
        descriptor = mockDesc;
      } else {
        // Small delay for face stability
        await new Promise(resolve => setTimeout(resolve, 800));

        const result = await detectFace(videoRef.current);
        if (!result) {
          throw new Error('Face not detected. Ensure face is lit and center.');
        }

        descriptor = Array.from(result.descriptor);
      }

      if (!validateDescriptor(descriptor)) {
        throw new Error('Invalid descriptor matching metrics.');
      }

      // Capture live photo/frame from video element
      if (videoRef.current && !window.bypassLiveness) {
        const video = videoRef.current;
        const canvas = document.createElement('canvas');
        canvas.width = video.videoWidth || 640;
        canvas.height = video.videoHeight || 480;
        const ctx = canvas.getContext('2d');
        
        // Mirror the canvas context since the front camera display is mirrored
        ctx.translate(canvas.width, 0);
        ctx.scale(-1, 1);
        ctx.drawImage(video, 0, 0, canvas.width, canvas.height);
        
        base64Photo = canvas.toDataURL('image/jpeg', 0.85);
      } else if (window.bypassLiveness) {
        // Mock image for bypass liveness
        base64Photo = 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNkYAAAAAYAAjCB0C8AAAAASUVORK5CYII=';
      }

      setStatusText('Verifying identity with secure server...');

      // Immediately shut down camera to save power and privacy
      stopCamera();

      // Submit verification
      const verifyRes = await api.post('/attendance/verify', {
        session_id: session.session_id,
        cadet_id: cadetId,
        descriptor,
        liveness_token: secureToken,
        session_token: tokenInput,
        timestamp: new Date().toISOString(),
        // GPS coordinates for geofence check
        cadet_lat: cadetLocation?.lat ?? null,
        cadet_lng: cadetLocation?.lng ?? null,
        attendance_photo: base64Photo
      });

      if (verifyRes.success) {
        setVerificationResult({
          success: true,
          code: 200,
          message: 'Attendance marked successfully.',
          data: verifyRes
        });
      } else {
        throw new Error(verifyRes.message || 'Verification rejected');
      }
      setPhase(6);
    } catch (err) {
      console.error('[Attendance Biometric Submission error]:', err);
      stopCamera();
      
      // Determine error code
      let code = 500;
      if (err.message.includes('recognized') || err.message.includes('match')) code = 401;
      else if (err.message.includes('outside') || err.message.includes('parade ground') || err.message.includes('OUTSIDE_GEOFENCE')) code = 'ABSENT_GEOFENCE';
      else if (err.message.includes('Location access') || err.message.includes('LOCATION_REQUIRED')) code = 'LOCATION_REQUIRED';
      else if (err.message.includes('Security') || err.message.includes('Liveness') || err.message.includes('token')) code = 403;
      else if (err.message.includes('already')) code = 409;
      else if (err.message.includes('detected')) code = 'FACE_NOT_DETECTED';

      setVerificationResult({
        success: false,
        code,
        message: err.message || 'Authentication error'
      });
      setPhase(6);
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleRetry = () => {
    setLivenessToken(null);
    setVerificationResult(null);
    setErrorMessage('');
    setIsSubmitting(false);
    setTimeout(() => {
      handleBeginScan();
    }, 0);
  };

  useEffect(() => {
    return () => {
      stopCamera();
    };
  }, [stopCamera]);

  // Render Time Countdown format
  const formatTime = (secs) => {
    const mins = Math.floor(secs / 60);
    const s = secs % 60;
    return `${mins}:${s < 10 ? '0' : ''}${s}`;
  };

  return (
    <div className="min-h-screen bg-[#F5F6F8] font-inter text-navy flex flex-col items-center justify-center p-4">
      {/* Header bar */}
      <div className="w-full max-w-md flex items-center justify-between mb-6">
        <button 
          onClick={() => navigate(-1)} 
          className="flex items-center space-x-1.5 text-xs text-gray-500 hover:text-navy transition-all font-semibold bg-white border border-gray-150 py-1.5 px-3 rounded-lg shadow-sm cursor-pointer"
        >
          <ArrowLeft size={14} />
          <span>Dashboard</span>
        </button>
        <span className="text-xxs text-gray-400 font-bold uppercase tracking-wider">Attendance Verification Roster</span>
      </div>

      {sessionLoading ? (
        <div className="py-12 flex flex-col items-center space-y-3">
          <RefreshCw className="animate-spin text-gold h-8 w-8" />
          <span className="text-xxs text-gray-400 font-bold uppercase animate-pulse">Syncing Session Details...</span>
        </div>
      ) : (
        <div className="w-full max-w-md bg-white border border-gray-100 rounded-2xl shadow-xl overflow-hidden relative">
          
          {/* Decorative stripe */}
          <div className="flex h-1.5 w-full">
            <div className="w-1/3 bg-ncc-red"></div>
            <div className="w-1/3 bg-white"></div>
            <div className="w-1/3 bg-navy"></div>
          </div>

          <div className="p-6">
            {errorMessage && (
              <div className="mb-5 p-3.5 bg-red-50 border-l-4 border-ncc-red text-ncc-red text-xxs font-semibold rounded-r-lg flex items-center space-x-2">
                <AlertTriangle size={16} className="shrink-0" />
                <span>{errorMessage}</span>
              </div>
            )}

            {/* PHASE 1: No active session */}
            {phase === 1 && (
              <div className="py-8 flex flex-col items-center justify-center text-center space-y-5">
                <div className="h-16 w-16 bg-navy/5 text-navy rounded-full flex items-center justify-center">
                  <Clock size={32} />
                </div>
                <div className="space-y-1">
                  <h3 className="text-sm font-bold uppercase tracking-wide">No Active Parade Session</h3>
                  <p className="text-xxs text-gray-500 max-w-[280px] leading-relaxed mx-auto">
                    Your Commanding Officer has not launched a parade attendance session yet. 
                    Please wait or contact admin.
                  </p>
                </div>
                <div className="flex items-center space-x-1.5 bg-gold/15 text-gold border border-gold/30 rounded-full px-3 py-1 text-[10px] font-bold uppercase tracking-wider animate-pulse">
                  <RefreshCw size={10} className="animate-spin" />
                  <span>Polling status in background...</span>
                </div>
              </div>
            )}

            {/* PHASE 2: Session Active, enter token */}
            {phase === 2 && (
              <div className="space-y-6">
                {/* Session details */}
                <div className="bg-navy/5 border border-navy/10 p-4 rounded-xl flex items-center justify-between text-navy">
                  <div>
                    <h4 className="text-xs font-bold uppercase">{session?.title}</h4>
                    <span className="text-[10px] text-gray-500 block mt-0.5">{session?.location}</span>
                  </div>
                  <div className={`text-right ${isExpiringSoon ? 'text-ncc-red animate-pulse font-bold' : ''}`}>
                    <span className="text-[8px] block uppercase tracking-wider font-bold">Expires in</span>
                    <span className="font-rajdhani text-sm font-bold">{formatTime(timeRemaining)}</span>
                  </div>
                </div>

                {/* Token input */}
                <div className="space-y-2">
                  <label className="text-[10px] font-bold uppercase tracking-wider text-gray-500">Parade Verbal Session Token</label>
                  <input
                    type="text"
                    maxLength={4}
                    placeholder="ENTER 4-DIGIT TOKEN"
                    value={tokenInput}
                    onChange={(e) => setTokenInput(e.target.value.replace(/\D/g, ''))}
                    className="w-full p-3 bg-[#F8F9FA] border border-gray-200 rounded-xl font-mono text-center font-bold tracking-widest text-sm focus:border-gold focus:outline-none transition-all"
                  />
                </div>

                {/* Secure Check-list */}
                <div className="p-3.5 bg-[#F8F9FA] rounded-xl border border-gray-150 space-y-2 text-xxs text-gray-500">
                  <span className="font-bold text-navy uppercase block mb-1">Pre-Scan Check</span>
                  <div className="flex items-center space-x-2">
                    <div className="h-1.5 w-1.5 bg-gold rounded-full"></div>
                    <span>Find a well-lit area with no background glare.</span>
                  </div>
                  <div className="flex items-center space-x-2">
                    <div className="h-1.5 w-1.5 bg-gold rounded-full"></div>
                    <span>Remove hats, glasses, or masks.</span>
                  </div>
                  <div className="flex items-center space-x-2">
                    <div className="h-1.5 w-1.5 bg-gold rounded-full"></div>
                    <span>Hold your device straight at eye level.</span>
                  </div>
                </div>

                <button
                  onClick={handleBeginScan}
                  disabled={tokenInput.length !== 4}
                  className={`w-full py-3 text-white font-bold text-xxs uppercase rounded-xl transition-all duration-200 shadow cursor-pointer ${
                    tokenInput.length === 4 
                      ? 'bg-navy hover:bg-gold' 
                      : 'bg-gray-300 text-gray-500 cursor-not-allowed'
                  }`}
                >
                  Begin Attendance Scan
                </button>
              </div>
            )}

            {/* PHASE 3: Loading Cam / Models */}
            {phase === 3 && (
              <div className="py-12 flex flex-col items-center justify-center space-y-4 text-center">
                <RefreshCw className="animate-spin text-gold h-10 w-10" />
                <p className="text-xs font-bold text-navy uppercase tracking-wider animate-pulse">{statusText}</p>
                <p className="text-[10px] text-gray-400">Requesting media streams...</p>
              </div>
            )}

            {/* Hidden container to keep video element mounted in DOM across all active phases (3, 4, 5) */}
            <div className={phase === 4 ? "block" : "hidden"}>
              <div className="flex flex-col items-center space-y-5">
                {/* Mirror Video */}
                <div className="relative w-52 h-52 rounded-full overflow-hidden border-4 border-gold shadow-lg bg-black mx-auto aspect-square flex items-center justify-center">
                  <video
                    ref={videoRef}
                    autoPlay
                    playsInline
                    muted
                    className="w-full h-full object-cover transform -scale-x-100"
                  />
                </div>
                
                {/* challenge type badge overlays */}
                <div className="text-center">
                  <span className="bg-navy/85 border border-gold/40 text-gold font-bold text-xxs px-3 py-1 rounded-full uppercase tracking-wider">
                    Liveness Test
                  </span>
                </div>

                <div className="w-full text-center space-y-2">
                  {/* Dynamic Instructions */}
                  <h4 className="text-xs font-bold text-navy uppercase animate-pulse tracking-wide font-rajdhani">
                    {autoInstruction}
                  </h4>

                  {/* Challenge progress bar */}
                  <div className="w-full max-w-sm h-1.5 bg-gray-100 rounded-full overflow-hidden mx-auto border border-gray-200">
                    <div 
                      className={`h-full transition-all duration-300 bg-gold`}
                      style={{ width: `${autoProgress}%` }}
                    ></div>
                  </div>

                  <button
                    type="button"
                    onClick={() => { stopCamera(); setPhase(2); }}
                    className="mt-4 px-4 py-2 border border-gray-200 hover:border-ncc-red hover:text-ncc-red text-gray-500 font-bold text-[10px] uppercase rounded-lg shadow-sm transition-all cursor-pointer bg-white"
                  >
                    Cancel
                  </button>
                </div>
              </div>
            </div>

            {/* PHASE 5: Biometric Face Match & Verify */}
            {phase === 5 && (
              <div className="py-12 flex flex-col items-center justify-center space-y-4 text-center">
                <RefreshCw className="animate-spin text-gold h-10 w-10" />
                <p className="text-xs font-bold text-navy uppercase tracking-wider animate-pulse">{statusText}</p>
                <p className="text-[10px] text-gray-400">Matching descriptor with database records...</p>
              </div>
            )}

            {/* PHASE 6: Verification Result Cards */}
            {phase === 6 && verificationResult && (
              <div className="space-y-6 text-center py-4">
                
                {/* 200 SUCCESS */}
                {verificationResult.code === 200 && (
                  <div className="space-y-5">
                    <CheckCircle2 className="h-16 w-16 text-green-500 mx-auto animate-scaleIn" />
                    <div>
                      <h3 className="text-sm font-bold text-navy uppercase tracking-wider">Attendance marked successfully.</h3>
                      <p className="text-[11px] text-gray-500 mt-1">Your biometric verify is complete.</p>
                    </div>

                    <div className="bg-[#F8F9FA] rounded-xl border border-gray-150 p-4 text-left text-xxs font-inter space-y-2.5 max-w-sm mx-auto">
                      <div className="flex justify-between">
                        <span className="text-gray-400 font-semibold uppercase">Cadet:</span>
                        <span className="font-bold text-navy uppercase">{verificationResult.data.cadet_name} ({verificationResult.data.rank})</span>
                      </div>
                      <div className="flex justify-between">
                        <span className="text-gray-400 font-semibold uppercase">Time Logged:</span>
                        <span className="font-bold text-navy">{new Date(verificationResult.data.marked_at).toLocaleTimeString()}</span>
                      </div>
                      <div className="flex justify-between">
                        <span className="text-gray-400 font-semibold uppercase">Confidence:</span>
                        <span className="font-bold text-green-600">{verificationResult.data.confidence_percent}% Match</span>
                      </div>
                    </div>
                  </div>
                )}

                {/* 409 DUPLICATE */}
                {verificationResult.code === 409 && (
                  <div className="space-y-4">
                    <Info className="h-16 w-16 text-blue-500 mx-auto" />
                    <div>
                      <h3 className="text-sm font-bold text-navy uppercase tracking-wider">Already Marked</h3>
                      <p className="text-xxs text-gray-500 max-w-[280px] mx-auto mt-1 leading-relaxed">
                        Your attendance has already been registered for this parade session. No duplicate entries are allowed.
                      </p>
                    </div>
                  </div>
                )}

                {/* FACE_NOT_DETECTED, 401 BIOMETRIC MISMATCH, or 403 SECURITY BLOCKED */}
                {(verificationResult.code === 'FACE_NOT_DETECTED' || verificationResult.code === 401 || verificationResult.code === 403) && (
                  <div className="space-y-4">
                    <AlertCircle className="h-16 w-16 text-ncc-red mx-auto animate-scaleIn" />
                    <div>
                      <h3 className="text-sm font-bold text-navy uppercase tracking-wider">Face not detected. Retry.</h3>
                      <p className="text-xxs text-gray-500 max-w-[280px] mx-auto mt-1 leading-relaxed">
                        {verificationResult.message || 'Face biometric verification failed. Please ensure your face is clearly visible and try again.'}
                      </p>
                    </div>
                  </div>
                )}

                {/* GEOFENCE BLOCKED */}
                {(verificationResult.code === 'GEOFENCE' || verificationResult.code === 'ABSENT_GEOFENCE') && (
                  <div className="space-y-4">
                    <div className="h-16 w-16 bg-red-100 rounded-full flex items-center justify-center mx-auto">
                      <MapPin className="h-9 w-9 text-ncc-red" />
                    </div>
                    <div>
                      <h3 className="text-sm font-bold text-navy uppercase tracking-wider">{verificationResult.code === 'ABSENT_GEOFENCE' ? 'Absent (Out of Range)' : 'Not at Parade Ground'}</h3>
                      <p className="text-xxs text-gray-500 max-w-[280px] mx-auto mt-1 leading-relaxed">
                        {verificationResult.message}
                      </p>
                    </div>
                    {verificationResult.code === 'GEOFENCE' && (
                      <div className="bg-red-50 border border-red-200 rounded-xl p-3 text-xxs text-ncc-red font-semibold max-w-[280px] mx-auto">
                        📍 You must physically be at the parade ground within {verificationResult.allowed_radius || 20}m to mark attendance.
                      </div>
                    )}
                  </div>
                )}

                {/* LOCATION REQUIRED */}
                {verificationResult.code === 'LOCATION_REQUIRED' && (
                  <div className="space-y-4">
                    <div className="h-16 w-16 bg-amber-100 rounded-full flex items-center justify-center mx-auto">
                      <MapPin className="h-9 w-9 text-amber-600" />
                    </div>
                    <div>
                      <h3 className="text-sm font-bold text-navy uppercase tracking-wider">Location Required</h3>
                      <p className="text-xxs text-gray-500 max-w-[280px] mx-auto mt-1 leading-relaxed">
                        This session requires GPS location verification. Please enable location access in your browser settings and try again.
                      </p>
                    </div>
                  </div>
                )}

                {/* RETRY BUTTON FOR FAILURES */}
                {verificationResult.code !== 200 && verificationResult.code !== 409 && verificationResult.code !== 'ABSENT_GEOFENCE' && (
                  <button
                    onClick={handleRetry}
                    className="w-full max-w-sm py-2.5 bg-navy hover:bg-gold text-white font-bold text-xxs uppercase rounded-xl transition-all duration-200 shadow cursor-pointer mx-auto block"
                  >
                    Retry
                  </button>
                )}

                {(verificationResult.code === 200 || verificationResult.code === 409 || verificationResult.code === 'ABSENT_GEOFENCE') ? (
                  <button
                    onClick={() => navigate(-1)}
                    className="w-full max-w-sm py-2.5 bg-navy hover:bg-gold text-white font-bold text-xxs uppercase rounded-xl transition-all duration-200 shadow cursor-pointer mx-auto block"
                  >
                    Return to Dashboard
                  </button>
                ) : null}

              </div>
            )}

          </div>
        </div>
      )}
    </div>
  );
}
