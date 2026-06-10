import { useState, useEffect, useRef, useCallback } from 'react';
import { Camera, RefreshCw, CheckCircle, AlertTriangle, Play, HelpCircle } from 'lucide-react';
import useFaceApi from '../../hooks/useFaceApi';
import api from '../../utils/api';

export default function FaceEnrollment({ cadetId, cadetName, onSuccess }) {
  const {
    modelsLoaded,
    loadingStatus,
    loadError,
    loadModels,
    detectFace,
    validateDescriptor
  } = useFaceApi();

  const [step, setStep] = useState(1); // 1: Instructions, 2: Camera scan, 3: Processing, 4: Done
  const [cameraActive, setCameraActive] = useState(false);
  const [feedback, setFeedback] = useState('Initializing webcam...');
  const [canCapture, setCanCapture] = useState(false);
  const [errorMessage, setErrorMessage] = useState('');
  const [successMessage, setSuccessMessage] = useState('');

  const [isAdmin, setIsAdmin] = useState(false);
  const [isAlreadyEnrolled, setIsAlreadyEnrolled] = useState(false);
  const [enrolledDate, setEnrolledDate] = useState('');

  const videoRef = useRef(null);
  const streamRef = useRef(null);
  const detectionIntervalRef = useRef(null);

  // Trigger model loading & check enrollment status
  useEffect(() => {
    loadModels();
    
    // Check if current user is admin
    const userStr = localStorage.getItem('ncc_user');
    const user = userStr ? JSON.parse(userStr) : null;
    setIsAdmin(user?.role === 'admin');

    const checkEnrollment = async () => {
      try {
        const res = await api.get(`/cadets/${cadetId}`);
        if (res.success && res.cadet) {
          if (Array.isArray(res.cadet.face_descriptor) && res.cadet.face_descriptor.length === 128) {
            setIsAlreadyEnrolled(true);
            if (res.cadet.face_enrolled_at) {
              setEnrolledDate(new Date(res.cadet.face_enrolled_at).toLocaleDateString());
            }
            setStep(4);
            setSuccessMessage('Face biometric already registered.');
          }
        }
      } catch (err) {
        console.error('Error checking face enrollment status:', err);
      }
    };
    checkEnrollment();
  }, [cadetId, loadModels]);

  const stopCamera = useCallback(() => {
    if (detectionIntervalRef.current) {
      clearInterval(detectionIntervalRef.current);
      detectionIntervalRef.current = null;
    }
    if (streamRef.current) {
      streamRef.current.getTracks().forEach(track => track.stop());
      streamRef.current = null;
    }
    setCameraActive(false);
  }, []);

  const startCamera = async () => {
    try {
      setErrorMessage('');
      const stream = await navigator.mediaDevices.getUserMedia({
        video: { width: 640, height: 480, facingMode: 'user' }
      });
      if (videoRef.current) {
        videoRef.current.srcObject = stream;
      }
      streamRef.current = stream;
      setCameraActive(true);
      setStep(2);
      runRealtimeQualityChecks();
    } catch (err) {
      console.error(err);
      setErrorMessage('Could not access front camera. Please verify device permissions.');
    }
  };

  const runRealtimeQualityChecks = () => {
    detectionIntervalRef.current = setInterval(async () => {
      if (!videoRef.current) return;

      const result = await detectFace(videoRef.current);
      if (!result) {
        setFeedback('No face detected');
        setCanCapture(false);
        return;
      }

      // Check for multiple faces
      // (detectFace wrapper uses detectSingleFace, so it will return null or single result.
      // But we can check if it detects a bounding box)
      const box = result.detection.box;
      const score = result.detection.score;

      if (box.width < 150) {
        setFeedback('Move closer to the camera');
        setCanCapture(false);
      } else if (score < 0.85) {
        setFeedback('Adjust lighting for better visibility');
        setCanCapture(false);
      } else {
        setFeedback('Position looks good');
        setCanCapture(true);
      }
    }, 500);
  };

  const captureAndEnroll = async () => {
    // Stop checker interval
    if (detectionIntervalRef.current) {
      clearInterval(detectionIntervalRef.current);
      detectionIntervalRef.current = null;
    }

    setStep(3);
    setFeedback('Capturing face description...');

    try {
      const descriptors = [];
      
      // Capture 3 frames at 500ms intervals
      for (let i = 0; i < 3; i++) {
        setFeedback(`Analyzing frame ${i + 1}/3...`);
        const result = await detectFace(videoRef.current);
        if (result && result.descriptor) {
          descriptors.push(result.descriptor);
        }
        // Wait 500ms
        await new Promise(resolve => setTimeout(resolve, 500));
      }

      if (descriptors.length < 3) {
        throw new Error('Could not capture enough clear face frames. Please keep still and try again.');
      }

      // Average descriptors
      const avg = new Float32Array(128);
      for (let j = 0; j < 128; j++) {
        avg[j] = (descriptors[0][j] + descriptors[1][j] + descriptors[2][j]) / 3;
      }

      if (!validateDescriptor(avg)) {
        throw new Error('Calculated biometric descriptor is out of valid range.');
      }

      // Stop camera feed immediately
      stopCamera();

      setFeedback('Enrolling descriptor with server...');
      
      // Post to the backend
      const res = await api.post(`/cadets/${cadetId}/enroll-face`, {
        descriptor: Array.from(avg)
      });

      if (res.success) {
        setStep(4);
        setSuccessMessage('Face biometric enrolled successfully.');
        if (onSuccess) onSuccess();
      } else {
        throw new Error(res.message || 'Server rejected biometric enrollment.');
      }
    } catch (err) {
      console.error(err);
      setErrorMessage(err.message || 'Face enrollment failed.');
      // Go back to scanning
      setStep(2);
      startCamera();
    }
  };

  useEffect(() => {
    return () => {
      stopCamera();
    };
  }, [stopCamera]);

  return (
    <div className="max-w-md w-full bg-white rounded-2xl shadow-lg border border-gray-100 overflow-hidden font-inter text-navy">
      {/* Header banner */}
      <div className="bg-navy p-5 text-white flex items-center justify-between border-b border-gold/20">
        <div>
          <h3 className="font-rajdhani text-sm font-bold uppercase tracking-wider">Face Biometric Registry</h3>
          <p className="text-[10px] text-gray-300 uppercase mt-0.5">{cadetName}</p>
        </div>
        <Camera className="text-gold h-5 w-5" />
      </div>

      <div className="p-6">
        {errorMessage && (
          <div className="mb-4 p-3.5 bg-red-50 border-l-4 border-ncc-red text-ncc-red text-xxs font-semibold rounded-r-lg flex items-center space-x-2">
            <AlertTriangle className="h-4 w-4 shrink-0" />
            <span>{errorMessage}</span>
          </div>
        )}

        {/* STEP 1: Instructions */}
        {step === 1 && (
          <div className="space-y-5">
            <div className="bg-[#F8F9FA] p-4 rounded-xl space-y-3 border border-gray-100">
              <h4 className="text-xs font-bold uppercase flex items-center space-x-1.5 text-navy">
                <HelpCircle className="h-4 w-4 text-gold" />
                <span>Instructions</span>
              </h4>
              <ul className="list-disc pl-5 text-[11px] text-gray-500 space-y-2 leading-relaxed">
                <li>Make sure your environment is <strong>well-lit</strong> and has no background glares.</li>
                <li><strong>Remove any glasses</strong>, masks, or caps before starting.</li>
                <li>Hold the device at <strong>eye level</strong> and look straight into the lens.</li>
                <li>Keep completely still during the short 3-frame capture capture.</li>
              </ul>
            </div>

            {loadingStatus === 'loading' ? (
              <div className="py-4 flex flex-col items-center justify-center space-y-2">
                <RefreshCw className="animate-spin text-gold h-6 w-6" />
                <span className="text-xxs text-gray-400 font-bold uppercase animate-pulse">Loading Biometric Models...</span>
              </div>
            ) : loadingStatus === 'error' ? (
              <div className="text-center py-2 text-xxs text-ncc-red font-semibold">
                Error initializing face recognition models. Please refresh.
              </div>
            ) : (
              <button
                onClick={startCamera}
                className="w-full py-2.5 bg-navy hover:bg-gold text-white font-bold text-xxs uppercase rounded-xl shadow transition-all duration-200 cursor-pointer flex items-center justify-center space-x-2"
              >
                <Play className="h-3 w-3 fill-current" />
                <span>Start Enrollment Camera</span>
              </button>
            )}
          </div>
        )}

        {/* STEP 2: Scanning screen */}
        {step === 2 && (
          <div className="flex flex-col items-center space-y-5">
            {/* Mirror Camera Circle */}
            <div className="relative w-52 h-52 rounded-full overflow-hidden border-4 border-gold shadow-md bg-black mx-auto aspect-square flex items-center justify-center">
              <video
                ref={videoRef}
                autoPlay
                playsInline
                muted
                className="w-full h-full object-cover transform -scale-x-100"
              />
              <div className="absolute inset-x-0 h-0.5 bg-gold animate-bounce opacity-80"></div>
            </div>

            <div className={`p-2 rounded text-center w-full max-w-sm text-[10px] font-bold uppercase ${
              canCapture ? 'bg-green-50 text-green-700' : 'bg-orange-50 text-orange-700'
            }`}>
              {feedback}
            </div>

            <div className="flex space-x-2 w-full">
              <button
                onClick={captureAndEnroll}
                disabled={!canCapture}
                className={`flex-1 py-2.5 text-white font-bold text-xxs uppercase rounded-xl transition-all duration-200 shadow cursor-pointer ${
                  canCapture ? 'bg-green-600 hover:bg-green-700' : 'bg-gray-300 text-gray-500 cursor-not-allowed'
                }`}
              >
                Capture Face
              </button>
              <button
                onClick={() => {
                  stopCamera();
                  setStep(1);
                }}
                className="py-2.5 px-4 bg-gray-150 hover:bg-gray-250 text-navy font-bold text-xxs uppercase rounded-xl transition-all duration-200 shadow cursor-pointer border border-gray-200"
              >
                Cancel
              </button>
            </div>
          </div>
        )}

        {/* STEP 3: Processing */}
        {step === 3 && (
          <div className="py-12 flex flex-col items-center justify-center space-y-4">
            <RefreshCw className="animate-spin text-gold h-10 w-10" />
            <p className="text-xs font-bold text-navy uppercase tracking-wider">{feedback}</p>
            <p className="text-[10px] text-gray-400">Do not close the page or turn off camera</p>
          </div>
        )}

        {/* STEP 4: Completed or Already Enrolled */}
        {step === 4 && (
          <div className="py-8 flex flex-col items-center justify-center space-y-5 text-center">
            <CheckCircle className="text-green-500 h-16 w-16 animate-scaleIn" />
            <div>
              <h4 className="text-sm font-bold text-navy uppercase tracking-wide">
                {isAlreadyEnrolled ? 'Biometric Registered' : 'Enrollment Completed'}
              </h4>
              <p className="text-xxs text-gray-500 mt-1">
                {isAlreadyEnrolled 
                  ? `Face biometric enrolled on ${enrolledDate || 'N/A'}.` 
                  : successMessage || 'Face biometric registered successfully.'
                }
              </p>
            </div>
            {isAlreadyEnrolled && !isAdmin ? (
              <p className="text-[10px] text-gray-400 max-w-[260px] mx-auto italic">
                Your face biometric is securely enrolled. If you need to re-enroll, please contact your commanding officer.
              </p>
            ) : (
              <button
                onClick={() => {
                  setIsAlreadyEnrolled(false);
                  setSuccessMessage('');
                  setStep(1);
                }}
                className="py-2.5 px-6 bg-navy hover:bg-gold text-white font-bold text-xxs uppercase rounded-xl transition-all duration-200 shadow cursor-pointer"
              >
                {isAlreadyEnrolled ? 'Re-enroll Face' : 'Okay'}
              </button>
            )}
          </div>
        )}
      </div>
    </div>
  );
}
