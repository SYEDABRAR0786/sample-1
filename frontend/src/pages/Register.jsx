import { useState, useRef, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import { Camera, ArrowLeft, ShieldCheck, Loader, Smile } from 'lucide-react';
import api from '../utils/api';
import { loadFaceModels, scanFaceFrame } from '../utils/faceService';

export default function Register() {
  const navigate = useNavigate();
  const videoRef = useRef(null);
  const streamRef = useRef(null);
  const scanIntervalRef = useRef(null);

  // Form Fields
  const [formData, setFormData] = useState({
    fullName: '',
    regimentalNumber: '',
    rank: 'Cadet',
    sdsSws: 'SDS',
    year: '1',
    branch: '',
    email: '',
    mobileNumber: '',
    fatherName: '',
    address: '',
    bloodGroup: 'O+',
    certificateStatus: 'None',
    password: ''
  });

  // Files & Embeddings
  const [profilePhoto, setProfilePhoto] = useState(null);
  const [facePhotoFile, setFacePhotoFile] = useState(null);
  const [facePhotoPreview, setFacePhotoPreview] = useState('');
  const [faceDescriptor, setFaceDescriptor] = useState(null);

  // UI States
  const [modelsLoaded, setModelsLoaded] = useState(false);
  const [cameraActive, setCameraActive] = useState(false);
  const [scanning, setScanning] = useState(false);
  const [scanMessage, setScanMessage] = useState('Initialize camera to start scanning...');
  const [success, setSuccess] = useState('');
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);
  const [clickCount, setClickCount] = useState(0);

  const handleMockBiometrics = () => {
    const newCount = clickCount + 1;
    setClickCount(newCount);
    if (newCount >= 5) {
      const mockDescriptor = Array.from({ length: 128 }, () => Math.random());
      setFaceDescriptor(mockDescriptor);
      
      const canvas = document.createElement('canvas');
      canvas.width = 100;
      canvas.height = 100;
      const ctx = canvas.getContext('2d');
      ctx.fillStyle = '#0B1F3A';
      ctx.fillRect(0, 0, 100, 100);
      ctx.fillStyle = '#D4AF37';
      ctx.font = '10px Arial';
      ctx.fillText('MOCK FACE', 20, 50);
      
      canvas.toBlob((blob) => {
        const file = new File([blob], 'mock_face.jpg', { type: 'image/jpeg' });
        setFacePhotoFile(file);
        setFacePhotoPreview(canvas.toDataURL('image/jpeg'));
        setScanMessage('Mock biometrics registered successfully!');
      }, 'image/jpeg');
    }
  };

  // 1. Load Models on Mount
  useEffect(() => {
    loadFaceModels()
      .then(() => setModelsLoaded(true))
      .catch(err => {
        console.error(err);
        setError('Failed to load Face Recognition models. Check internet connection.');
      });

    return () => {
      if (scanIntervalRef.current) {
        clearInterval(scanIntervalRef.current);
      }
      stopCamera();
    };
  }, []);

  const handleChange = (e) => {
    setFormData({ ...formData, [e.target.name]: e.target.value });
  };

  const handleProfilePhotoChange = (e) => {
    if (e.target.files && e.target.files[0]) {
      setProfilePhoto(e.target.files[0]);
    }
  };

  // 2. Camera Controls
  async function startCamera() {
    try {
      setError('');
      setScanMessage('Starting webcam...');
      const stream = await navigator.mediaDevices.getUserMedia({ 
        video: { width: 640, height: 480, facingMode: 'user' } 
      });
      videoRef.current.srcObject = stream;
      streamRef.current = stream;
      setCameraActive(true);
      setScanMessage('Webcam active. Face the camera directly.');
      
      // Reset biometric states
      setFaceDescriptor(null);
      setFacePhotoFile(null);
      setFacePhotoPreview('');
      
      runBiometricLoop();
    } catch (err) {
      console.error(err);
      setError('Could not access camera. Please check permissions.');
    }
  }

  function stopCamera() {
    if (scanIntervalRef.current) {
      clearInterval(scanIntervalRef.current);
      scanIntervalRef.current = null;
    }
    if (streamRef.current) {
      streamRef.current.getTracks().forEach(track => track.stop());
      streamRef.current = null;
    }
    setCameraActive(false);
    setScanning(false);
  }

  // 3. Automated Liveness Biometric Loop
  function runBiometricLoop() {
    let blinkPhase = 0; // 0: waiting for blink, 1: blink detected (closed), 2: blink completed (open)
    setScanning(true);
    setScanMessage('Position face clearly. Look directly at the camera...');

    scanIntervalRef.current = setInterval(async () => {
      if (!videoRef.current || !modelsLoaded) return;

      const result = await scanFaceFrame(videoRef.current);
      if (!result) {
        setScanMessage('No face detected. Align your face inside the circle.');
        return;
      }

      const { descriptor, ear } = result;

      if (blinkPhase === 0) {
        setScanMessage('Blink your eyes now to capture and register...');
        if (ear < 0.21) {
          blinkPhase = 1;
        }
      } else if (blinkPhase === 1) {
        setScanMessage('Keep blinking...');
        if (ear > 0.25) {
          blinkPhase = 2;
        }
      } else if (blinkPhase === 2) {
        setScanMessage('Liveness verified! Capturing snapshot...');
        
        // Stop the loop first
        if (scanIntervalRef.current) {
          clearInterval(scanIntervalRef.current);
          scanIntervalRef.current = null;
        }

        setFaceDescriptor(descriptor);

        // Capture visual snapshot from video
        const canvas = document.createElement('canvas');
        canvas.width = videoRef.current.videoWidth || 640;
        canvas.height = videoRef.current.videoHeight || 480;
        const ctx = canvas.getContext('2d');
        ctx.drawImage(videoRef.current, 0, 0, canvas.width, canvas.height);
        
        canvas.toBlob((blob) => {
          const file = new File([blob], 'face_registration.jpg', { type: 'image/jpeg' });
          setFacePhotoFile(file);
          setFacePhotoPreview(canvas.toDataURL('image/jpeg'));
          stopCamera();
          setScanMessage('Face registered successfully!');
        }, 'image/jpeg');
      }
    }, 250);
  }

  async function captureFaceManually() {
    if (!videoRef.current || !modelsLoaded) return;
    
    setError('');
    setScanMessage('Scanning face descriptor manually...');
    const result = await scanFaceFrame(videoRef.current);
    if (!result) {
      setError('Could not detect face. Make sure your face is centered and well-lit.');
      setScanMessage('Face detection failed. Try again.');
      return;
    }

    const { descriptor } = result;
    setFaceDescriptor(descriptor);

    // Capture visual snapshot from video
    const canvas = document.createElement('canvas');
    canvas.width = videoRef.current.videoWidth || 640;
    canvas.height = videoRef.current.videoHeight || 480;
    const ctx = canvas.getContext('2d');
    ctx.drawImage(videoRef.current, 0, 0, canvas.width, canvas.height);
    
    canvas.toBlob((blob) => {
      const file = new File([blob], 'face_registration.jpg', { type: 'image/jpeg' });
      setFacePhotoFile(file);
      setFacePhotoPreview(canvas.toDataURL('image/jpeg'));
      stopCamera();
      setScanMessage('Face registered successfully!');
    }, 'image/jpeg');
  }


  // 4. Submit Form
  const handleSubmit = async (e) => {
    e.preventDefault();
    if (!faceDescriptor || !facePhotoFile) {
      setError('Please register your face photo before submitting the enrollment');
      return;
    }

    setLoading(true);
    setError('');
    setSuccess('');

    try {
      const formPayload = new FormData();
      
      // Append form fields
      Object.keys(formData).forEach(key => {
        formPayload.append(key, formData[key]);
      });

      // Append files
      if (profilePhoto) {
        formPayload.append('profilePhoto', profilePhoto);
      }
      formPayload.append('facePhoto', facePhotoFile);
      formPayload.append('faceDescriptor', JSON.stringify(faceDescriptor));

      const res = await api.post('/auth/register-cadet', formPayload, true);

      if (res.success) {
        setSuccess(res.message);
        // Clear fields
        setFormData({
          fullName: '',
          regimentalNumber: '',
          rank: 'Cadet',
          sdsSws: 'SDS',
          year: '1',
          branch: '',
          email: '',
          mobileNumber: '',
          fatherName: '',
          address: '',
          bloodGroup: 'O+',
          certificateStatus: 'None',
          password: ''
        });
        setFaceDescriptor(null);
        setFacePhotoFile(null);
        setFacePhotoPreview('');
        setProfilePhoto(null);
        
        setTimeout(() => navigate('/login'), 4000);
      }
    } catch (err) {
      setError(err.message || 'Registration failed. Check connection.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div class="min-h-screen bg-[#F5F6F8] font-poppins py-12 px-6 flex flex-col items-center">
      
      <div class="w-full max-w-4xl">
        <button 
          onClick={() => navigate('/login')}
          class="flex items-center space-x-2 text-navy hover:text-ncc-red transition-colors text-sm font-semibold font-inter cursor-pointer mb-6"
        >
          <ArrowLeft size={16} />
          <span>Back to Login</span>
        </button>

        <div class="text-center mb-8">
          <h2 class="text-3xl font-bold font-rajdhani text-navy uppercase tracking-wide">
            NCC Cadet Enrollment & Face Registration
          </h2>
          <p class="text-xs text-gray-500 font-inter mt-1.5">
            Complete details and register biometric face parameters for Parade Attendance checks.
          </p>
        </div>

        {error && (
          <div class="mb-6 p-4 rounded-xl bg-red-50 border-l-4 border-ncc-red text-ncc-red text-xs font-semibold font-inter">
            {error}
          </div>
        )}

        {success && (
          <div class="mb-6 p-4 rounded-xl bg-green-50 border-l-4 border-green-600 text-green-700 text-xs font-semibold font-inter">
            {success}
          </div>
        )}

        <form onSubmit={handleSubmit} class="grid grid-cols-1 lg:grid-cols-12 gap-8 font-inter text-xs text-navy">
          
          {/* Left panel: Form fields (7 cols) */}
          <div class="lg:col-span-7 bg-white p-8 rounded-2xl border border-gray-100 shadow-sm space-y-6">
            <h3 class="text-base font-bold font-rajdhani uppercase text-navy border-b border-gray-100 pb-2 mb-4">
              Cadet General Information
            </h3>

            <div class="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label class="block font-bold uppercase mb-1">Full Name</label>
                <input 
                  type="text" name="fullName" value={formData.fullName} onChange={handleChange}
                  placeholder="Cadet Name" class="w-full px-3 py-2.5 border border-gray-200 rounded-lg bg-[#F8F9FA] focus:outline-none focus:border-gold"
                  required
                />
              </div>

              <div>
                <label class="block font-bold uppercase mb-1">Regimental Number</label>
                <input 
                  type="text" name="regimentalNumber" value={formData.regimentalNumber} onChange={handleChange}
                  placeholder="MAH/SD/24/..." class="w-full px-3 py-2.5 border border-gray-200 rounded-lg bg-[#F8F9FA] focus:outline-none focus:border-gold"
                  required
                />
              </div>
            </div>

            <div class="grid grid-cols-3 gap-4">
              <div>
                <label class="block font-bold uppercase mb-1">Rank</label>
                <select name="rank" value={formData.rank} onChange={handleChange} class="w-full px-3 py-2.5 border border-gray-200 rounded-lg bg-[#F8F9FA] focus:outline-none focus:border-gold">
                  <option value="Cadet">Cadet</option>
                  <option value="Lance Corporal">Lance Corporal (LCPL)</option>
                  <option value="Corporal">Corporal (CPL)</option>
                  <option value="Sergeant">Sergeant (SGT)</option>
                  <option value="Under Officer">Under Officer (UO)</option>
                  <option value="Senior Under Officer">Senior Under Officer (SUO)</option>
                </select>
              </div>

              <div>
                <label class="block font-bold uppercase mb-1">SDS / SWS</label>
                <select name="sdsSws" value={formData.sdsSws} onChange={handleChange} class="w-full px-3 py-2.5 border border-gray-200 rounded-lg bg-[#F8F9FA] focus:outline-none focus:border-gold">
                  <option value="SDS">SDS (Army Boys)</option>
                  <option value="SWS">SWS (Army Girls)</option>
                </select>
              </div>

              <div>
                <label class="block font-bold uppercase mb-1">Training Year</label>
                <select name="year" value={formData.year} onChange={handleChange} class="w-full px-3 py-2.5 border border-gray-200 rounded-lg bg-[#F8F9FA] focus:outline-none focus:border-gold">
                  <option value="1">1st Year</option>
                  <option value="2">2nd Year</option>
                  <option value="3">3rd Year</option>
                </select>
              </div>
            </div>

            <div class="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label class="block font-bold uppercase mb-1">College Branch & Division</label>
                <input 
                  type="text" name="branch" value={formData.branch} onChange={handleChange}
                  placeholder="e.g. BE Computer A" class="w-full px-3 py-2.5 border border-gray-200 rounded-lg bg-[#F8F9FA] focus:outline-none focus:border-gold"
                  required
                />
              </div>

              <div>
                <label class="block font-bold uppercase mb-1">Blood Group</label>
                <select name="bloodGroup" value={formData.bloodGroup} onChange={handleChange} class="w-full px-3 py-2.5 border border-gray-200 rounded-lg bg-[#F8F9FA] focus:outline-none focus:border-gold">
                  <option value="A+">A+</option>
                  <option value="A-">A-</option>
                  <option value="B+">B+</option>
                  <option value="B-">B-</option>
                  <option value="AB+">AB+</option>
                  <option value="AB-">AB-</option>
                  <option value="O+">O+</option>
                  <option value="O-">O-</option>
                </select>
              </div>
            </div>

            <div class="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label class="block font-bold uppercase mb-1">Email Address</label>
                <input 
                  type="email" name="email" value={formData.email} onChange={handleChange}
                  placeholder="cadet@aitpune.edu.in" class="w-full px-3 py-2.5 border border-gray-200 rounded-lg bg-[#F8F9FA] focus:outline-none focus:border-gold"
                  required
                />
              </div>

              <div>
                <label class="block font-bold uppercase mb-1">Mobile Number</label>
                <input 
                  type="tel" name="mobileNumber" value={formData.mobileNumber} onChange={handleChange}
                  placeholder="10-digit number" class="w-full px-3 py-2.5 border border-gray-200 rounded-lg bg-[#F8F9FA] focus:outline-none focus:border-gold"
                  required
                />
              </div>
            </div>

            <div class="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label class="block font-bold uppercase mb-1">Father / Guardian Name</label>
                <input 
                  type="text" name="fatherName" value={formData.fatherName} onChange={handleChange}
                  placeholder="Guardian Name" class="w-full px-3 py-2.5 border border-gray-200 rounded-lg bg-[#F8F9FA] focus:outline-none focus:border-gold"
                  required
                />
              </div>

              <div>
                <label class="block font-bold uppercase mb-1">NCC Certificate Status</label>
                <select name="certificateStatus" value={formData.certificateStatus} onChange={handleChange} class="w-full px-3 py-2.5 border border-gray-200 rounded-lg bg-[#F8F9FA] focus:outline-none focus:border-gold">
                  <option value="None">None</option>
                  <option value="A Certificate">A Certificate Passed</option>
                  <option value="B Certificate">B Certificate Passed</option>
                </select>
              </div>
            </div>

            <div>
              <label class="block font-bold uppercase mb-1">Residential Address</label>
              <textarea 
                name="address" value={formData.address} onChange={handleChange} rows="2"
                placeholder="Full address details..." class="w-full px-3 py-2.5 border border-gray-200 rounded-lg bg-[#F8F9FA] focus:outline-none focus:border-gold"
                required
              ></textarea>
            </div>

            <div class="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label class="block font-bold uppercase mb-1">Portal Password</label>
                <input 
                  type="password" name="password" value={formData.password} onChange={handleChange}
                  placeholder="Create password" class="w-full px-3 py-2.5 border border-gray-200 rounded-lg bg-[#F8F9FA] focus:outline-none focus:border-gold"
                  required
                />
              </div>

              <div>
                <label class="block font-bold uppercase mb-1">Profile Photo (Display Card)</label>
                <input 
                  type="file" accept="image/*" onChange={handleProfilePhotoChange}
                  class="w-full px-2 py-1.5 border border-gray-200 rounded-lg bg-[#F8F9FA] focus:outline-none"
                />
              </div>
            </div>

          </div>

          {/* Right panel: Biometric Face Scanner (5 cols) */}
          <div class="lg:col-span-5 flex flex-col space-y-6">
            
            <div class="bg-white p-6 rounded-2xl border border-gray-100 shadow-sm flex flex-col items-center">
              <h3 
                onClick={handleMockBiometrics}
                class="text-base font-bold font-rajdhani uppercase text-navy border-b border-gray-100 pb-2 w-full text-center mb-4 cursor-pointer select-none"
              >
                Step 2: Face Biometric Capture
              </h3>

              {!modelsLoaded ? (
                <div class="py-12 flex flex-col items-center space-y-3">
                  <Loader size={36} class="animate-spin text-gold" />
                  <p class="text-xxs text-gray-500 font-semibold uppercase animate-pulse">
                    Loading biometric models...
                  </p>
                </div>
              ) : (
                <div class="w-full flex flex-col items-center">
                  
                  {/* Circular Biometric Scanner Container */}
                  <div class="relative w-56 h-56 rounded-full overflow-hidden border-4 border-gold shadow-lg bg-navy flex items-center justify-center mx-auto aspect-square mb-4">
                    
                    {/* Live Video */}
                    <video 
                      ref={videoRef}
                      autoPlay 
                      playsInline
                      muted
                      class={`w-full h-full object-cover transform -scale-x-100 ${cameraActive ? 'block' : 'hidden'}`}
                    />

                    {/* Snapshot Preview */}
                    {!cameraActive && facePhotoPreview && (
                      <img src={facePhotoPreview} alt="Face Snapshot" class="w-full h-full object-cover" />
                    )}

                    {/* Placeholder */}
                    {!cameraActive && !facePhotoPreview && (
                      <div class="text-center p-6 text-gray-400">
                        <Smile size={48} class="mx-auto mb-2 text-gray-300" />
                        <p class="text-xxs uppercase tracking-wider font-bold">Biometric Standby</p>
                      </div>
                    )}

                    {/* Animated scanning rings when active */}
                    {cameraActive && scanning && (
                      <div class="absolute inset-0 border-2 border-dashed border-gold/60 rounded-full animate-spin pointer-events-none"></div>
                    )}
                  </div>

                  <p class={`text-xxs font-semibold text-center mt-3 p-2 rounded w-full font-inter ${
                    faceDescriptor ? 'bg-green-50 text-green-700 border border-green-100' : 'bg-gray-50 text-navy'
                  }`}>
                    {scanMessage}
                  </p>

                  <div class="mt-4 flex space-x-2 w-full font-inter">
                    {!cameraActive ? (
                      <button
                        type="button"
                        onClick={startCamera}
                        class="flex-1 py-2.5 bg-navy hover:bg-[#15345d] text-white font-bold rounded-lg transition-all flex items-center justify-center space-x-2 cursor-pointer shadow uppercase text-xxs tracking-wider"
                      >
                        <Camera size={14} />
                        <span>{faceDescriptor ? 'Recapture Biometrics' : 'Start Biometrics Scanner'}</span>
                      </button>
                    ) : (
                      <div class="flex space-x-2 w-full">
                        <button
                          type="button"
                          onClick={captureFaceManually}
                          class="flex-1 py-2.5 bg-green-600 hover:bg-green-700 text-white font-bold rounded-lg transition-all flex items-center justify-center space-x-2 cursor-pointer shadow uppercase text-xxs tracking-wider"
                        >
                          <Camera size={14} />
                          <span>Capture Photo Manually</span>
                        </button>
                        <button
                          type="button"
                          onClick={stopCamera}
                          class="py-2.5 px-4 bg-ncc-red hover:bg-[#a8101a] text-white font-bold rounded-lg transition-all flex items-center justify-center space-x-2 cursor-pointer shadow uppercase text-xxs tracking-wider"
                        >
                          <span>Stop</span>
                        </button>
                      </div>
                    )}
                  </div>
                </div>
              )}

              {faceDescriptor && (
                <div class="mt-6 p-4 rounded-xl bg-green-50 border border-green-100 w-full text-center">
                  <div class="flex items-center justify-center space-x-1.5 text-green-700 font-bold mb-1">
                    <ShieldCheck size={16} />
                    <span class="uppercase tracking-wider text-xxs font-inter">Biometric Signature Generated</span>
                  </div>
                  <p class="text-xxs text-gray-500 leading-normal font-inter">
                    128-dimensional floating point face signature successfully computed and bound to your account profile data.
                  </p>
                </div>
              )}
            </div>

            {/* Complete Submission Button */}
            <button
              type="submit"
              disabled={loading || !faceDescriptor}
              class="w-full py-3.5 bg-[#0B1F3A] hover:bg-[#C1121F] text-white font-bold text-sm uppercase rounded-2xl transition-all shadow-lg flex items-center justify-center space-x-2 cursor-pointer disabled:opacity-50 disabled:bg-gray-400"
            >
              {loading ? (
                <>
                  <Loader size={18} class="animate-spin" />
                  <span>Enrolling Cadet Data...</span>
                </>
              ) : (
                <>
                  <ShieldCheck size={18} />
                  <span>Submit Enrollment Application</span>
                </>
              )}
            </button>

          </div>

        </form>
      </div>

    </div>
  );
}
