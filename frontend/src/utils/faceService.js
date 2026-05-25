import * as faceapi from '@vladmandic/face-api';

const MODEL_URL = 'https://cdn.jsdelivr.net/gh/justadudewhohacks/face-api.js@master/weights/';

let modelsPromise = null;

export const loadFaceModels = () => {
  if (modelsPromise) return modelsPromise;
  
  modelsPromise = new Promise(async (resolve, reject) => {
    try {
      console.log('Loading face-api.js models from CDN...');
      await faceapi.nets.tinyFaceDetector.loadFromUri(MODEL_URL);
      await faceapi.nets.faceLandmark68Net.loadFromUri(MODEL_URL);
      await faceapi.nets.faceRecognitionNet.loadFromUri(MODEL_URL);
      console.log('All face-api.js models loaded successfully!');
      resolve(true);
    } catch (error) {
      console.error('Failed to load face-api.js models:', error);
      modelsPromise = null; // Reset to try again next time
      reject(error);
    }
  });

  return modelsPromise;
};

// Calculate Eye Aspect Ratio (EAR) for liveness check
export const calculateEAR = (landmarks) => {
  const getEAR = (eye) => {
    // vertical distances
    const v1 = Math.hypot(eye[1].x - eye[5].x, eye[1].y - eye[5].y);
    const v2 = Math.hypot(eye[2].x - eye[4].x, eye[2].y - eye[4].y);
    // horizontal distance
    const h = Math.hypot(eye[0].x - eye[3].x, eye[0].y - eye[3].y);
    
    return (v1 + v2) / (2.0 * h);
  };

  const leftEye = landmarks.getLeftEye();
  const rightEye = landmarks.getRightEye();

  const leftEAR = getEAR(leftEye);
  const rightEAR = getEAR(rightEye);

  return (leftEAR + rightEAR) / 2.0;
};

// Check if head turned left or right (yaw approximation)
// We compare distance of nose bridge center to left and right face edges
export const getFaceOrientation = (landmarks) => {
  const jaw = landmarks.getJawOutline();
  const nose = landmarks.getNose();
  
  const leftEdge = jaw[0];
  const rightEdge = jaw[16];
  const noseTip = nose[3]; // Point on nose tip

  const leftDist = Math.hypot(noseTip.x - leftEdge.x, noseTip.y - leftEdge.y);
  const rightDist = Math.hypot(noseTip.x - rightEdge.x, noseTip.y - rightEdge.y);

  const ratio = leftDist / rightDist;

  if (ratio > 1.6) return 'right';
  if (ratio < 0.6) return 'left';
  return 'center';
};

// Process video frame for facial landmarks & descriptor
export const scanFaceFrame = async (videoElement) => {
  try {
    const detection = await faceapi.detectSingleFace(videoElement, new faceapi.TinyFaceDetectorOptions({ inputSize: 224, scoreThreshold: 0.5 }))
      .withFaceLandmarks()
      .withFaceDescriptor();
      
    if (!detection) return null;
    
    const ear = calculateEAR(detection.landmarks);
    const orientation = getFaceOrientation(detection.landmarks);

    return {
      descriptor: Array.from(detection.descriptor), // Convert Float32Array to standard JS Array
      ear,
      orientation,
      detection
    };
  } catch (error) {
    console.error('Error scanning video frame:', error);
    return null;
  }
};
