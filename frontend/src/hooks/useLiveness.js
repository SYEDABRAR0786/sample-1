import { useState, useRef, useCallback, useEffect } from 'react';

export default function useLiveness() {
  const [challenge, setChallenge] = useState(null); // 'blink' | 'turn_right' | 'turn_left'
  const [status, setStatus] = useState('idle'); // 'idle' | 'running' | 'passed' | 'failed' | 'timeout'
  const [instruction, setInstruction] = useState('');
  const [progress, setProgress] = useState(0);

  const prevChallenge = useRef(null);
  const animFrameRef = useRef(null);

  const reset = useCallback(() => {
    setChallenge(null);
    setStatus('idle');
    setInstruction('');
    setProgress(0);
    if (animFrameRef.current) {
      cancelAnimationFrame(animFrameRef.current);
      animFrameRef.current = null;
    }
  }, []);

  const startChallenge = useCallback((videoRef, getLandmarksFn, onPass, onFail) => {
    reset();

    // Select random challenge different from previous one
    const challenges = ['blink', 'turn_right', 'turn_left'];
    const filtered = challenges.filter(c => c !== prevChallenge.current);
    const chosen = filtered[Math.floor(Math.random() * filtered.length)];
    
    prevChallenge.current = chosen;
    setChallenge(chosen);
    setStatus('running');

    let instructionText = '';
    if (chosen === 'blink') {
      instructionText = 'Blink your eyes naturally';
    } else if (chosen === 'turn_right') {
      instructionText = 'Turn your head to the right';
    } else if (chosen === 'turn_left') {
      instructionText = 'Turn your head to the left';
    }
    setInstruction(instructionText);

    const startTime = Date.now();
    const duration = 15000; // 15 seconds

    // Eye Aspect Ratio (EAR) helper
    const getEAR = (pts) => {
      const px = (p) => (p.x !== undefined ? p.x : (p._x !== undefined ? p._x : 0));
      const py = (p) => (p.y !== undefined ? p.y : (p._y !== undefined ? p._y : 0));
      const d = (a, b) => Math.sqrt((px(a) - px(b)) ** 2 + (py(a) - py(b)) ** 2);
      // pts array expects landmark positions 0 to 5 mapped to the eye landmarks
      return (d(pts[1], pts[5]) + d(pts[2], pts[4])) / (2 * d(pts[0], pts[3]));
    };

    // Blink state variables
    let eyeWasOpen = false;
    let eyeClosedFrames = 0;

    // Head turn state variables
    const baselineSamples = [];
    let baselineX = null;
    let turnFrames = 0;

    const loop = async () => {
      const elapsed = Date.now() - startTime;
      if (elapsed >= duration) {
        setStatus('timeout');
        setInstruction('Challenge timed out');
        if (onFail) onFail();
        return;
      }

      setProgress((elapsed / duration) * 100);

      const video = videoRef.current;
      // readyState 3 = HAVE_FUTURE_DATA, 4 = HAVE_ENOUGH_DATA
      if (video && (video.readyState === 4 || video.readyState === 3)) {
        try {
          const result = await getLandmarksFn(video);
          if (result) {
            const landmarks = result.landmarks;
            const videoWidth = video.videoWidth || 640;

            // 1. BLINK DETECTION
            if (chosen === 'blink') {
              const positions = landmarks.positions;
              // Left eye landmarks (indices 36-41), right eye (indices 42-47)
              const leftEyePts = positions.slice(36, 42);
              const rightEyePts = positions.slice(42, 48);

              const leftEAR = getEAR(leftEyePts);
              const rightEAR = getEAR(rightEyePts);
              const avgEAR = (leftEAR + rightEAR) / 2;

              if (avgEAR > 0.25) {
                eyeWasOpen = true;
              }

              if (eyeWasOpen && avgEAR < 0.20) {
                eyeClosedFrames++;
              }

              // If eyes open again after a short closed period (2 to 6 frames is standard blink)
              if (eyeWasOpen && eyeClosedFrames >= 1 && avgEAR > 0.25) {
                setStatus('passed');
                setInstruction('Liveness Verified!');
                if (onPass) onPass();
                return;
              }
            }

            // 2. HEAD TURN DETECTION
            if (chosen === 'turn_right' || chosen === 'turn_left') {
              const positions = landmarks.positions;
              // Average X position of all face landmarks (use .x public property; fall back to ._x)
              const currentX = positions.reduce((sum, p) => sum + (p.x !== undefined ? p.x : (p._x !== undefined ? p._x : 0)), 0) / positions.length;

              if (baselineSamples.length < 5) {
                baselineSamples.push(currentX);
                setInstruction('Hold still...');
                if (baselineSamples.length === 5) {
                  baselineX = baselineSamples.reduce((sum, v) => sum + v, 0) / 5;
                  setInstruction(instructionText);
                }
              } else {
                const threshold = videoWidth * 0.15;
                if (chosen === 'turn_right') {
                  // Check if currentX moved significantly to the right (mirrored check: currentX < baselineX - threshold)
                  if (currentX < baselineX - threshold) {
                    turnFrames++;
                  } else {
                    turnFrames = Math.max(0, turnFrames - 1);
                  }
                } else if (chosen === 'turn_left') {
                  // Check if currentX moved significantly to the left (mirrored check: currentX > baselineX + threshold)
                  if (currentX > baselineX + threshold) {
                    turnFrames++;
                  } else {
                    turnFrames = Math.max(0, turnFrames - 1);
                  }
                }

                if (turnFrames >= 8) {
                  setStatus('passed');
                  setInstruction('Liveness Verified!');
                  if (onPass) onPass();
                  return;
                }
              }
            }
          }
        } catch (detectionErr) {
          // Silently continue loop on detection errors (e.g., model inference failure)
          console.warn('Liveness detection frame error (continuing):', detectionErr.message);
        }
      }

      animFrameRef.current = requestAnimationFrame(loop);
    };

    // Begin Loop
    animFrameRef.current = requestAnimationFrame(loop);
  }, [reset]);

  useEffect(() => {
    return () => {
      if (animFrameRef.current) {
        cancelAnimationFrame(animFrameRef.current);
      }
    };
  }, []);

  return {
    challenge,
    status,
    instruction,
    progress,
    startChallenge,
    reset
  };
}
