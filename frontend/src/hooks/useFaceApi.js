import { useState, useCallback } from 'react';
import * as faceapi from '@vladmandic/face-api';

export default function useFaceApi() {
  const [modelsLoaded, setModelsLoaded] = useState(false);
  const [loadingStatus, setLoadingStatus] = useState('idle');
  const [loadError, setLoadError] = useState(null);

  const loadModels = useCallback(async () => {
    // If already loaded or currently loading, don't trigger again
    if (loadingStatus === 'ready' || loadingStatus === 'loading') return;

    setLoadingStatus('loading');
    setLoadError(null);

    try {
      // Load SSD MobileNet, Landmark, and Face Recognition models
      await Promise.all([
        faceapi.nets.ssdMobilenetv1.loadFromUri('/models'),
        faceapi.nets.faceLandmark68Net.loadFromUri('/models'),
        faceapi.nets.faceRecognitionNet.loadFromUri('/models')
      ]);

      setModelsLoaded(true);
      setLoadingStatus('ready');
    } catch (err) {
      console.error('Error loading face-api models:', err);
      setLoadingStatus('error');
      setLoadError(err.message || 'Failed to load face-api models');
    }
  }, [loadingStatus]);

  const detectFace = useCallback(async (videoEl) => {
    if (!videoEl) return null;
    try {
      const result = await faceapi
        .detectSingleFace(videoEl, new faceapi.SsdMobilenetv1Options({ minConfidence: 0.85 }))
        .withFaceLandmarks()
        .withFaceDescriptor();
      return result || null;
    } catch (err) {
      console.error('Error detecting face:', err);
      return null;
    }
  }, []);

  const getFaceLandmarks = useCallback(async (videoEl) => {
    if (!videoEl) return null;
    try {
      const result = await faceapi
        .detectSingleFace(videoEl, new faceapi.SsdMobilenetv1Options({ minConfidence: 0.85 }))
        .withFaceLandmarks();
      return result || null;
    } catch (err) {
      console.error('Error getting face landmarks:', err);
      return null;
    }
  }, []);

  const validateDescriptor = useCallback((d) => {
    return (
      Array.isArray(d) &&
      d.length === 128 &&
      d.every((v) => typeof v === 'number' && isFinite(v) && v >= -1 && v <= 1)
    );
  }, []);

  return {
    modelsLoaded,
    loadingStatus,
    loadError,
    loadModels,
    detectFace,
    getFaceLandmarks,
    validateDescriptor
  };
}
