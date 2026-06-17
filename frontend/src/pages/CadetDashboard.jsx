import { useState, useEffect, useRef } from 'react';
import { useNavigate } from 'react-router-dom';
import { 
  User, Calendar, FileText, CheckSquare, Bell, LogOut,
  ShieldAlert, Camera, Clock, Smile, Award, Download, ArrowRight, Loader, Menu, X
} from 'lucide-react';
import api, { BACKEND_URL } from '../utils/api';
import AttendanceScan from './cadet/AttendanceScan';
import FaceEnrollment from '../components/attendance/FaceEnrollment';
import { subscribeToPushNotifications } from '../utils/pushSubscription';


const formatBranchAndYear = (branch, year) => {
  if (!branch) return '';
  const b = branch.trim().toLowerCase();
  let shortcut;

  if (b.includes('computer') || b.includes('cse')) {
    shortcut = 'CSE';
  } else if (b.includes('information') || b === 'it' || b.includes(' it ') || b.startsWith('it ') || b.endsWith(' it')) {
    shortcut = 'IT';
  } else if (b.includes('mechanical') || b.includes('mech')) {
    shortcut = 'MECH';
  } else if (b.includes('robotics') || b.includes('are')) {
    shortcut = 'ARE';
  } else if (b.includes('electronics') || b.includes('telecommunication') || b.includes('entc') || b.includes('e&tc')) {
    shortcut = 'E&TC';
  } else if (b.includes('civil')) {
    shortcut = 'CIVIL';
  } else {
    shortcut = branch.toUpperCase();
  }

  let yearStr;
  const y = String(year).trim();
  if (y === '1') yearStr = '1st Year';
  else if (y === '2') yearStr = '2nd Year';
  else if (y === '3') yearStr = '3rd Year';
  else if (y === '4') yearStr = '4th Year';
  else yearStr = `${y} Year`;

  return `${shortcut} (${yearStr})`;
};

export default function CadetDashboard() {
  const navigate = useNavigate();
  const videoRef = useRef(null);
  const streamRef = useRef(null);
  const scanIntervalRef = useRef(null);

  const [activeTab, setActiveTab] = useState('overview');
  const [cadetUser] = useState(() => {
    const userStr = localStorage.getItem('ncc_user');
    return userStr ? JSON.parse(userStr) : null;
  });
  const [cadetProfile, setCadetProfile] = useState(null);
  const [isMobileMenuOpen, setIsMobileMenuOpen] = useState(false);

  // States for stats and lists
  const [attendance, setAttendance] = useState(null);
  const [activeSession, setActiveSession] = useState(null);
  const [leaves, setLeaves] = useState([]);
  const [duties, setDuties] = useState([]);
  const [camps, setCamps] = useState([]);
  const [notices, setNotices] = useState([]);
  const [expandedNoticeId, setExpandedNoticeId] = useState(null);

  // Leave Form
  const [leaveFrom, setLeaveFrom] = useState('');
  const [leaveTo, setLeaveTo] = useState('');
  const [leaveReason, setLeaveReason] = useState('');
  const [leaveFile, setLeaveFile] = useState(null);

  // Scanner UI States
  const [modelsLoaded, setModelsLoaded] = useState(false);
  const [cameraActive, setCameraActive] = useState(false);
  const [scanning, setScanning] = useState(false);
  const [scannerStatus, setScannerStatus] = useState('Standby');
  const [scanProgress, setScanProgress] = useState('');
  const [eyeBlinked, setEyeBlinked] = useState(false);
  
  // Liveness Tracker State Machine
  // 0: Waiting for face, 1: Prompting blink, 2: Blink detected, 3: Completed
  const [livenessState, setLivenessState] = useState(0);

  // Global messages
  const [loading, setLoading] = useState(false);
  const [actionLoading, setActionLoading] = useState(false);
  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');

  // 1. Initial Load & Auth check
  useEffect(() => {
    const token = localStorage.getItem('ncc_token');

    if (!token || !cadetUser) {
      navigate('/login');
      return;
    }

    if (cadetUser.role !== 'cadet') {
      navigate('/login');
      return;
    }

    loadCadetData(cadetUser.id);
    subscribeToPushNotifications();

    // Pre-load face recognition models in background (handled by components now)
    setModelsLoaded(true);

    return () => stopScanner();
  }, [navigate, cadetUser]);

  async function loadCadetData(id) {
    setLoading(true);
    setError('');
    
    // Fetch critical profile info first
    try {
      const profileRes = await api.get(`/cadets/${id}`);
      if (profileRes.success) {
        setCadetProfile(profileRes.cadet);
      } else {
        throw new Error(profileRes.message || 'Failed to fetch profile data');
      }
    } catch (err) {
      console.error('Error fetching cadet profile:', err);
      setError('Error syncing profile data: ' + err.message);
      setLoading(false);
      return;
    }

    // Fetch other optional or supplemental endpoints in individual try-catch blocks to prevent dashboard crashes
    try {
      const attendanceRes = await api.get('/attendance/history/my');
      if (attendanceRes.success) setAttendance(attendanceRes);
    } catch (err) {
      console.error('Error loading attendance history:', err);
    }

    try {
      const activeSessionRes = await api.get('/attendance/session/active');
      if (activeSessionRes.success) setActiveSession(activeSessionRes.session);
    } catch (err) {
      console.error('Error loading active attendance session:', err);
    }

    try {
      const leavesRes = await api.get('/leaves/my');
      if (leavesRes.success) setLeaves(leavesRes.leaves);
    } catch (err) {
      console.error('Error loading leaves history:', err);
    }

    try {
      const dutiesRes = await api.get('/duties/my');
      if (dutiesRes.success) setDuties(dutiesRes.duties);
    } catch (err) {
      console.error('Error loading duties:', err);
    }

    try {
      const campsRes = await api.get('/camps/my');
      if (campsRes.success) setCamps(campsRes.camps);
    } catch (err) {
      console.error('Error loading camps:', err);
    }

    try {
      const noticesRes = await api.get('/notices/all');
      if (noticesRes.success) setNotices(noticesRes.notices);
    } catch (err) {
      console.error('Error loading circular board notices:', err);
    }

    setLoading(false);
  }

  const handleLogout = () => {
    stopScanner();
    localStorage.removeItem('ncc_token');
    localStorage.removeItem('ncc_user');
    navigate('/login');
  };

  // 2. Leave Request Submission
  const handleApplyLeave = async (e) => {
    e.preventDefault();
    setActionLoading(true);
    setError('');
    setSuccess('');

    try {
      const form = new FormData();
      form.append('fromDate', leaveFrom);
      form.append('toDate', leaveTo);
      form.append('reason', leaveReason);
      if (leaveFile) {
        form.append('leaveDocument', leaveFile);
      }

      const res = await api.post('/leaves/apply', form, true);
      if (res.success) {
        setSuccess('Leave request submitted for review!');
        setLeaveFrom('');
        setLeaveTo('');
        setLeaveReason('');
        setLeaveFile(null);
        loadCadetData(cadetUser.id);
      }
    } catch (err) {
      setError(err.message);
    } finally {
      setActionLoading(false);
    }
  };

  // 3. Attendance Smart Face Scanner & Blink Liveness Check
  async function startScanner() {
    try {
      setError('');
      setScannerStatus('Starting webcam...');
      const stream = await navigator.mediaDevices.getUserMedia({ 
        video: { width: 640, height: 480, facingMode: 'user' } 
      });
      videoRef.current.srcObject = stream;
      streamRef.current = stream;
      setCameraActive(true);
      setScannerStatus('Camera active. Position your face in center.');
      setLivenessState(0);
      setEyeBlinked(false);
      
      // Start processing frames
      setScanning(true);
      runBiometricLoop();
    } catch (err) {
      console.error(err);
      setError('Could not access camera. Please confirm device permissions.');
    }
  }

  function stopScanner() {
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

  function runBiometricLoop() {
    let blinkPhase = 0; // 0: eye open, 1: eye closed (blink detected), 2: eye open again (blink complete)

    scanIntervalRef.current = setInterval(async () => {
      if (!videoRef.current || !modelsLoaded) return;

      const result = await scanFaceFrame(videoRef.current);
      if (!result) {
        setScanProgress('Position face clearly in front of camera...');
        return;
      }

      const { descriptor, ear } = result;

      // Liveness State Machine
      if (blinkPhase === 0) {
        setScanProgress('Blink your eyes to verify liveness...');
        setLivenessState(1);
        
        // Blink starts when EAR drops below 0.22
        if (ear < 0.21) {
          blinkPhase = 1;
          setLivenessState(2);
        }
      } else if (blinkPhase === 1) {
        setScanProgress('Keep blinking...');
        
        // Blink completes when EAR rises back above 0.25
        if (ear > 0.25) {
          blinkPhase = 2;
          setEyeBlinked(true);
          setLivenessState(3);
        }
      } else if (blinkPhase === 2) {
        setScanProgress('Liveness verified! Mark attendance.');
        stopScanner();

        // 4. Submit Face Scan to Backend
        submitAttendance(descriptor);
      }
    }, 200);
  }

  async function captureFaceManually() {
    if (!videoRef.current || !modelsLoaded) return;
    
    setError('');
    setScannerStatus('Scanning face descriptor manually...');
    const result = await scanFaceFrame(videoRef.current);
    if (!result) {
      setError('Could not detect face. Make sure your face is centered and well-lit.');
      setScannerStatus('Face detection failed. Try again.');
      return;
    }

    const { descriptor } = result;
    setLivenessState(3);
    setEyeBlinked(true);
    setScanProgress('Biometric captured manually! Mark attendance.');
    stopScanner();
    submitAttendance(descriptor);
  }

  async function submitAttendance(descriptor) {
    setActionLoading(true);
    setError('');
    setSuccess('');
    try {
      const payload = {
        sessionId: activeSession.id,
        faceDescriptor: descriptor,
        deviceInfo: `${navigator.platform} (${navigator.userAgent})`,
        livenessVerified: true
      };
      
      const res = await api.post('/attendance/scan', payload);
      if (res.success) {
        setSuccess(res.message);
        loadCadetData(cadetUser.id);
      }
    } catch (err) {
      setError(err.message);
    } finally {
      setActionLoading(false);
    }
  }

  const printIDCard = () => {
    window.print();
  };

  const handleNoticeClick = async (notice) => {
    setExpandedNoticeId(expandedNoticeId === notice.id ? null : notice.id);

    if (!notice.read) {
      try {
        await api.post(`/notices/${notice.id}/read`);
        // Update local notice read state
        setNotices(prev => prev.map(n => n.id === notice.id ? { ...n, read: true } : n));
      } catch (err) {
        console.error('Error marking notice as read:', err);
      }
    }
  };


  return (
    <div class="min-h-screen bg-[#F5F6F8] font-poppins flex flex-col lg:flex-row text-navy">
      
      {/* Mobile Header (Top Bar) */}
      <header className="lg:hidden w-full bg-[#0B1F3A] text-white px-6 py-4 flex items-center justify-between border-b border-white/5 shadow-md sticky top-0 z-30 print:hidden">
        <div className="flex items-center space-x-3">
          <img src="/ncc-logo.png" alt="NCC Logo" className="h-8 w-auto object-contain" />
          <div>
            <h2 className="text-xs font-bold font-rajdhani uppercase tracking-wider leading-none">
              Cadet Workspace
            </h2>
            <span className="text-[10px] text-gray-400 font-inter">AIT Pune Unit</span>
          </div>
        </div>
        <button 
          onClick={() => setIsMobileMenuOpen(true)}
          className="p-1.5 hover:bg-white/10 rounded-lg transition-all focus:outline-none cursor-pointer"
        >
          <Menu size={20} className="text-gray-300 hover:text-white" />
        </button>
      </header>

      {/* Mobile Drawer Sidebar Overlay */}
      {isMobileMenuOpen && (
        <div 
          className="lg:hidden fixed inset-0 bg-black/60 z-40 backdrop-blur-sm transition-opacity duration-300"
          onClick={() => setIsMobileMenuOpen(false)}
        />
      )}

      {/* Mobile Drawer Sidebar Content */}
      <aside className={`lg:hidden fixed inset-y-0 left-0 w-64 bg-[#0B1F3A] text-white flex flex-col justify-between z-50 transform transition-transform duration-300 ease-in-out print:hidden ${isMobileMenuOpen ? 'translate-x-0' : '-translate-x-full'}`}>
        <div>
          {/* Drawer Header */}
          <div className="px-6 py-5 border-b border-white/5 flex items-center justify-between">
            <div className="flex items-center space-x-3">
              <img src="/ncc-logo.png" alt="NCC Logo" className="h-8 w-auto object-contain" />
              <div>
                <h2 className="text-xs font-bold font-rajdhani uppercase tracking-wider leading-none">
                  Cadet Workspace
                </h2>
                <span className="text-[10px] text-gray-400 font-inter">AIT Pune Unit</span>
              </div>
            </div>
            <button 
              onClick={() => setIsMobileMenuOpen(false)}
              className="p-1.5 hover:bg-white/10 rounded-lg transition-all focus:outline-none cursor-pointer"
            >
              <X size={18} className="text-gray-300 hover:text-white" />
            </button>
          </div>

          {/* Navigation Links */}
          <nav className="p-4 space-y-1.5 font-inter text-xs font-semibold">
            <button 
              onClick={() => { setActiveTab('overview'); setError(''); setSuccess(''); setIsMobileMenuOpen(false); }}
              className={`w-full flex items-center space-x-3 px-4 py-3 rounded-lg transition-all cursor-pointer ${activeTab === 'overview' ? 'bg-ncc-red text-white' : 'text-gray-300 hover:bg-white/5 hover:text-white'}`}
            >
              <User size={16} />
              <span>My Profile & Stats</span>
            </button>

            <button 
              onClick={() => { setActiveTab('attendance'); setError(''); setSuccess(''); setIsMobileMenuOpen(false); }}
              className={`w-full flex items-center space-x-3 px-4 py-3 rounded-lg transition-all cursor-pointer ${activeTab === 'attendance' ? 'bg-ncc-red text-white' : 'text-gray-300 hover:bg-white/5 hover:text-white'}`}
            >
              <Camera size={16} />
              <span>Mark Attendance</span>
              {activeSession && (
                <span className="h-2 w-2 rounded-full bg-ncc-red inline-block animate-pulse ml-auto"></span>
              )}
            </button>

            <button 
              onClick={() => { setActiveTab('leaves'); setError(''); setSuccess(''); setIsMobileMenuOpen(false); }}
              className={`w-full flex items-center space-x-3 px-4 py-3 rounded-lg transition-all cursor-pointer ${activeTab === 'leaves' ? 'bg-ncc-red text-white' : 'text-gray-300 hover:bg-white/5 hover:text-white'}`}
            >
              <FileText size={16} />
              <span>Leave Application</span>
            </button>

            <button 
              onClick={() => { setActiveTab('duties'); setError(''); setSuccess(''); setIsMobileMenuOpen(false); }}
              className={`w-full flex items-center space-x-3 px-4 py-3 rounded-lg transition-all cursor-pointer ${activeTab === 'duties' ? 'bg-ncc-red text-white' : 'text-gray-300 hover:bg-white/5 hover:text-white'}`}
            >
              <CheckSquare size={16} />
              <span>Assigned Duties</span>
              {duties.filter(d => d.status === 'pending').length > 0 && (
                <span className="bg-gold text-navy text-[10px] font-bold px-1.5 py-0.5 rounded-full ml-auto">
                  {duties.filter(d => d.status === 'pending').length}
                </span>
              )}
            </button>

            <button 
              onClick={() => { setActiveTab('camps'); setError(''); setSuccess(''); setIsMobileMenuOpen(false); }}
              className={`w-full flex items-center space-x-3 px-4 py-3 rounded-lg transition-all cursor-pointer ${activeTab === 'camps' ? 'bg-ncc-red text-white' : 'text-gray-300 hover:bg-white/5 hover:text-white'}`}
            >
              <Award size={16} />
              <span>Camp Selections</span>
            </button>

            <button 
              onClick={() => { setActiveTab('notices'); setError(''); setSuccess(''); setIsMobileMenuOpen(false); }}
              className={`w-full flex items-center space-x-3 px-4 py-3 rounded-lg transition-all cursor-pointer ${activeTab === 'notices' ? 'bg-ncc-red text-white' : 'text-gray-300 hover:bg-white/5 hover:text-white'}`}
            >
              <Bell size={16} />
              <span>Circular Board</span>
            </button>
          </nav>
        </div>

        {/* Profile Card & Logout */}
        <div className="p-4 border-t border-white/5 bg-[#0B1F3A]/40 text-xs font-inter">
          <div className="flex items-center space-x-3 mb-4">
            {cadetProfile?.profilePhoto ? (
              <img 
                src={`${BACKEND_URL}${cadetProfile.profilePhoto}`}
                alt="Cadet Thumbnail"
                className="h-9 w-9 rounded-full object-cover border border-white/10"
              />
            ) : (
              <div className="h-9 w-9 bg-gold/20 border border-gold/40 text-gold rounded-full flex items-center justify-center font-bold">
                {cadetProfile?.fullName?.charAt(0) || 'C'}
              </div>
            )}
            <div>
              <p className="font-bold text-gray-200 truncate w-32">{cadetProfile?.fullName || 'Cadet'}</p>
              <p className="text-[10px] text-gray-400 font-inter">{cadetProfile?.regimentalNumber}</p>
            </div>
          </div>
          <button 
            onClick={() => { setIsMobileMenuOpen(false); handleLogout(); }}
            className="w-full py-2 bg-white/5 hover:bg-ncc-red/20 border border-white/10 hover:border-ncc-red/30 text-gray-300 hover:text-white rounded-lg transition-all flex items-center justify-center space-x-2 font-bold cursor-pointer"
          >
            <LogOut size={14} />
            <span>Sign Out</span>
          </button>
        </div>
      </aside>

      {/* Sidebar Navigation */}
      <aside class="hidden lg:flex w-64 bg-[#0B1F3A] text-white flex-col justify-between shrink-0 shadow-lg relative z-20 print:hidden">
        <div>
          {/* Logo Brand */}
          <div class="px-6 py-6 border-b border-white/5 flex items-center space-x-3">
            <img src="/ncc-logo.png" alt="NCC Logo" class="h-9 w-auto object-contain" />
            <div>
              <h2 class="text-sm font-bold font-rajdhani uppercase tracking-wider leading-none">
                Cadet Workspace
              </h2>
              <span class="text-xxs text-gray-400 font-inter">AIT Pune Unit</span>
            </div>
          </div>

          {/* Navigation Links */}
          <nav class="p-4 space-y-1.5 font-inter text-xs font-semibold">
            <button 
              onClick={() => { setActiveTab('overview'); setError(''); setSuccess(''); }}
              class={`w-full flex items-center space-x-3 px-4 py-3 rounded-lg transition-all cursor-pointer ${activeTab === 'overview' ? 'bg-ncc-red text-white' : 'text-gray-300 hover:bg-white/5 hover:text-white'}`}
            >
              <User size={16} />
              <span>My Profile & Stats</span>
            </button>

            <button 
              onClick={() => { setActiveTab('attendance'); setError(''); setSuccess(''); }}
              class={`w-full flex items-center space-x-3 px-4 py-3 rounded-lg transition-all cursor-pointer ${activeTab === 'attendance' ? 'bg-ncc-red text-white' : 'text-gray-300 hover:bg-white/5 hover:text-white'}`}
            >
              <Camera size={16} />
              <span>Mark Attendance</span>
              {activeSession && (
                <span class="h-2 w-2 rounded-full bg-ncc-red inline-block animate-pulse ml-auto"></span>
              )}
            </button>

            <button 
              onClick={() => { setActiveTab('leaves'); setError(''); setSuccess(''); }}
              class={`w-full flex items-center space-x-3 px-4 py-3 rounded-lg transition-all cursor-pointer ${activeTab === 'leaves' ? 'bg-ncc-red text-white' : 'text-gray-300 hover:bg-white/5 hover:text-white'}`}
            >
              <FileText size={16} />
              <span>Leave Application</span>
            </button>

            <button 
              onClick={() => { setActiveTab('duties'); setError(''); setSuccess(''); }}
              class={`w-full flex items-center space-x-3 px-4 py-3 rounded-lg transition-all cursor-pointer ${activeTab === 'duties' ? 'bg-ncc-red text-white' : 'text-gray-300 hover:bg-white/5 hover:text-white'}`}
            >
              <CheckSquare size={16} />
              <span>Assigned Duties</span>
              {duties.filter(d => d.status === 'pending').length > 0 && (
                <span class="bg-gold text-navy text-xxs font-bold px-1.5 py-0.5 rounded-full ml-auto">
                  {duties.filter(d => d.status === 'pending').length}
                </span>
              )}
            </button>

            <button 
              onClick={() => { setActiveTab('camps'); setError(''); setSuccess(''); }}
              class={`w-full flex items-center space-x-3 px-4 py-3 rounded-lg transition-all cursor-pointer ${activeTab === 'camps' ? 'bg-ncc-red text-white' : 'text-gray-300 hover:bg-white/5 hover:text-white'}`}
            >
              <Award size={16} />
              <span>Camp Selections</span>
            </button>

            <button 
              onClick={() => { setActiveTab('notices'); setError(''); setSuccess(''); }}
              class={`w-full flex items-center space-x-3 px-4 py-3 rounded-lg transition-all cursor-pointer ${activeTab === 'notices' ? 'bg-ncc-red text-white' : 'text-gray-300 hover:bg-white/5 hover:text-white'}`}
            >
              <Bell size={16} />
              <span>Circular Board</span>
            </button>
          </nav>
        </div>

        {/* Profile Card & Logout */}
        <div class="p-4 border-t border-white/5 bg-[#0B1F3A]/40 text-xs font-inter">
          <div class="flex items-center space-x-3 mb-4">
            {cadetProfile?.profilePhoto ? (
              <img 
                src={`${BACKEND_URL}${cadetProfile.profilePhoto}`}
                alt="Cadet Thumbnail"
                class="h-9 w-9 rounded-full object-cover border border-white/10"
              />
            ) : (
              <div class="h-9 w-9 bg-gold/20 border border-gold/40 text-gold rounded-full flex items-center justify-center font-bold">
                {cadetProfile?.fullName?.charAt(0) || 'C'}
              </div>
            )}
            <div>
              <p class="font-bold text-gray-200 truncate w-32">{cadetProfile?.fullName || 'Cadet'}</p>
              <p class="text-xxs text-gray-400 font-inter">{cadetProfile?.regimentalNumber}</p>
            </div>
          </div>
          <button 
            onClick={handleLogout}
            class="w-full py-2 bg-white/5 hover:bg-ncc-red/20 border border-white/10 hover:border-ncc-red/30 text-gray-300 hover:text-white rounded-lg transition-all flex items-center justify-center space-x-2 font-bold cursor-pointer"
          >
            <LogOut size={14} />
            <span>Sign Out</span>
          </button>
        </div>
      </aside>

      {/* Main Workspace */}
      <main class="flex-1 p-4 sm:p-6 lg:p-10 lg:max-h-screen overflow-y-auto print:p-0 print:overflow-visible">
        
        {/* Top Header */}
        <header class="flex flex-col sm:flex-row items-start sm:items-center justify-between border-b border-gray-200 pb-5 mb-8 print:hidden">
          <div>
            <h1 class="text-2xl font-bold font-rajdhani uppercase text-navy">
              NCC Cadet Portal Space
            </h1>
            <p class="text-xs text-gray-500 font-inter mt-1">
              Welcome, Cadet {cadetProfile?.fullName}. Review your stats, register attendance, or apply for leaves.
            </p>
          </div>

          <button 
            onClick={() => loadCadetData(cadetUser.id)}
            class="mt-4 sm:mt-0 px-4 py-2 border border-gray-200 hover:border-gold hover:text-gold bg-white text-navy font-semibold text-xs rounded-lg shadow-sm transition-all cursor-pointer font-inter"
          >
            Sync Portal Data
          </button>
        </header>

        {/* Global Notifications */}
        {error && (
          <div class="mb-6 p-4 rounded-xl bg-red-50 border-l-4 border-ncc-red text-ncc-red text-xs font-semibold font-inter flex items-center justify-between print:hidden">
            <span>{error}</span>
            <button onClick={() => setError('')} class="text-xs hover:underline cursor-pointer">Dismiss</button>
          </div>
        )}

        {success && (
          <div class="mb-6 p-4 rounded-xl bg-green-50 border-l-4 border-green-600 text-green-700 text-xs font-semibold font-inter flex items-center justify-between print:hidden">
            <span>{success}</span>
            <button onClick={() => setSuccess('')} class="text-xs hover:underline cursor-pointer">Dismiss</button>
          </div>
        )}

        {/* Loading Spinner */}
        {loading && (
          <div class="py-24 flex flex-col items-center justify-center space-y-4 print:hidden">
            <Loader size={48} class="animate-spin text-gold" />
            <p class="text-xs font-bold text-navy uppercase tracking-wider animate-pulse font-inter">Loading Cadet Portal...</p>
          </div>
        )}

        {!loading && (
          <div class="font-inter">
            
            {/* TAB ROUTING */}

            {/* TAB 1: OVERVIEW & PROFILE */}
            {activeTab === 'overview' && (
              <div class="space-y-8">
                
                {/* Face Enrollment Prompt if not enrolled */}
                {cadetProfile && (!Array.isArray(cadetProfile.face_descriptor) || cadetProfile.face_descriptor.length !== 128) && (
                  <div className="flex justify-center w-full">
                    <FaceEnrollment 
                      cadetId={cadetProfile.id} 
                      cadetName={cadetProfile.fullName} 
                      onSuccess={() => loadCadetData(cadetUser.id)} 
                    />
                  </div>
                )}

                {/* Visual stats and digital ID card grid */}
                <div class="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
                  
                  {/* Left part: Stats + Profile General details (7 cols) */}
                  <div class="lg:col-span-7 space-y-6 print:hidden">
                    {/* General details grid */}
                    <div class="bg-white p-6 rounded-2xl border border-gray-100 shadow-sm space-y-6">
                      <h3 class="text-sm font-bold font-rajdhani uppercase text-navy border-b border-gray-100 pb-3">
                        General Profile Information
                      </h3>
                      
                      <div class="grid grid-cols-1 sm:grid-cols-2 gap-4 text-xs font-inter">
                        <div>
                          <span class="text-gray-400 block mb-0.5">Rank & Squad</span>
                          <span class="font-bold text-navy uppercase">{cadetProfile?.rank} ({cadetProfile?.sdsSws})</span>
                        </div>
                        <div>
                          <span class="text-gray-400 block mb-0.5">College Branch / Year</span>
                          <span class="font-bold text-navy uppercase">{formatBranchAndYear(cadetProfile?.branch, cadetProfile?.year)}</span>
                        </div>
                        <div>
                          <span class="text-gray-400 block mb-0.5">Mobile Contact</span>
                          <span class="font-bold text-navy">{cadetProfile?.mobileNumber}</span>
                        </div>
                        <div>
                          <span class="text-gray-400 block mb-0.5">Email Address</span>
                          <span class="font-bold text-navy truncate block w-44">{cadetProfile?.email}</span>
                        </div>
                        <div>
                          <span class="text-gray-400 block mb-0.5">Father / Guardian</span>
                          <span class="font-bold text-navy uppercase">{cadetProfile?.fatherName}</span>
                        </div>
                        <div>
                          <span class="text-gray-400 block mb-0.5">Blood Group</span>
                          <span class="font-bold text-ncc-red uppercase">{cadetProfile?.bloodGroup}</span>
                        </div>
                      </div>
                    </div>

                    {/* Attendance stats and history list */}
                    <div class="bg-white p-6 rounded-2xl border border-gray-100 shadow-sm space-y-6">
                      <h3 class="text-sm font-bold font-rajdhani uppercase text-navy border-b border-gray-100 pb-3">
                        Attendance Records & Statistics
                      </h3>
                      
                      <div class="grid grid-cols-2 sm:grid-cols-4 gap-4 text-center font-rajdhani">
                        <div class="bg-[#F8F9FA] p-3 rounded-xl border border-gray-100">
                          <span class="text-xl font-bold text-navy">{attendance?.attendancePercentage || '100'}%</span>
                          <p class="text-xxs text-gray-500 font-inter uppercase mt-1">Percentage</p>
                        </div>
                        <div class="bg-green-50/50 p-3 rounded-xl border border-green-100">
                          <span class="text-xl font-bold text-green-700">{attendance?.presentCount || 0}</span>
                          <p class="text-xxs text-gray-500 font-inter uppercase mt-1">Present</p>
                        </div>
                        <div class="bg-red-50/50 p-3 rounded-xl border border-red-100">
                          <span class="text-xl font-bold text-ncc-red">{attendance?.absentCount || 0}</span>
                          <p class="text-xxs text-gray-500 font-inter uppercase mt-1">Absent</p>
                        </div>
                        <div class="bg-blue-50/50 p-3 rounded-xl border border-blue-100">
                          <span class="text-xl font-bold text-blue-700">{attendance?.leaveCount || 0}</span>
                          <p class="text-xxs text-gray-500 font-inter uppercase mt-1">Leave</p>
                        </div>
                      </div>

                      {/* Conducted History list */}
                      <div class="space-y-2">
                        <span class="font-bold text-navy text-xxs block mb-2 uppercase tracking-wide">Absent Parade Log Entries</span>
                        {(() => {
                          const absentHistory = (attendance?.history || []).filter(h => h.status === 'Absent');
                          if (absentHistory.length === 0) {
                            return <div class="p-3 text-center text-gray-400 italic text-xxs">No absent records logged. Excellent turnout!</div>;
                          }
                          return (
                            <div class="space-y-2 max-h-48 overflow-y-auto pr-1 text-xxs font-inter">
                              {absentHistory.map(h => (
                                <div key={h.id} class="p-2.5 bg-red-50/50 border border-red-100 rounded-lg flex items-center justify-between">
                                  <div>
                                    <span class="font-bold text-ncc-red uppercase block">{h.sessionTitle}</span>
                                    <span class="text-[9px] text-gray-400 mt-0.5">{h.date} • {h.sessionType}</span>
                                  </div>
                                  <span class="px-2 py-0.5 rounded font-bold uppercase bg-red-100 text-ncc-red font-inter">
                                    {h.status}
                                  </span>
                                </div>
                              ))}
                            </div>
                          );
                        })()}
                      </div>
                    </div>
                  </div>

                  {/* Right part: Cadet ID Card (5 cols) */}
                  <div class="lg:col-span-5 flex flex-col items-center print:w-full print:p-0">
                    <h3 class="text-sm font-bold font-rajdhani uppercase text-navy border-b border-gray-100 pb-3 w-full text-center mb-6 print:hidden">
                      Step 3: Official Digitized ID Card
                    </h3>
                    
                    {/* ID Card Wrapper */}
                    <div id="ncc-id-card" class="w-full max-w-[340px] bg-white border border-gray-200 rounded-2xl shadow-xl overflow-hidden font-inter border-t-8 border-t-navy relative print:border-none print:shadow-none print:w-[320px]">
                      {/* Flag stripe header */}
                      <div class="flex h-1.5 w-full">
                        <div class="w-1/3 bg-ncc-red"></div>
                        <div class="w-1/3 bg-white"></div>
                        <div class="w-1/3 bg-navy"></div>
                      </div>

                      {/* Header brand */}
                      <div class="p-4 bg-navy text-white text-center border-b border-gold/30">
                        <h4 class="font-bold font-rajdhani text-sm uppercase tracking-wider">National Cadet Corps</h4>
                        <p class="text-[9px] font-semibold text-gold tracking-widest uppercase font-inter mt-0.5">2 MH NCC BN • AIT PUNE</p>
                      </div>

                      {/* Card Content body */}
                      <div class="p-5 flex flex-col items-center text-center space-y-4">
                        {/* Cadet Photo */}
                        {cadetProfile?.profilePhoto ? (
                          <img 
                            src={`${BACKEND_URL}${cadetProfile.profilePhoto}`}
                            alt="Cadet ID"
                            class="h-24 w-24 rounded-lg object-cover border-2 border-gold/40 shadow-md"
                          />
                        ) : (
                          <div class="h-24 w-24 rounded-lg bg-navy/5 border-2 border-gold/40 text-navy flex items-center justify-center font-bold text-3xl shadow">
                            {cadetProfile?.fullName?.charAt(0)}
                          </div>
                        )}

                        {/* Cadet Name & Rank */}
                        <div>
                          <h5 class="text-sm font-bold uppercase text-navy">{cadetProfile?.fullName}</h5>
                          <span class="text-[9px] bg-gold/20 text-[#a27814] font-bold font-inter px-2 py-0.5 rounded-full uppercase mt-1 inline-block">
                            {cadetProfile?.rank}
                          </span>
                        </div>

                        {/* Particulars Table */}
                        <div class="w-full border-t border-gray-100 pt-3 space-y-1.5 text-left text-xxs font-inter">
                          <div class="flex justify-between">
                            <span class="text-gray-400 font-semibold uppercase">Reg. Number:</span>
                            <span class="font-bold text-navy uppercase">{cadetProfile?.regimentalNumber}</span>
                          </div>
                          <div class="flex justify-between">
                            <span class="text-gray-400 font-semibold uppercase">Squad (SDS/SWS):</span>
                            <span class="font-bold text-navy">{cadetProfile?.sdsSws}</span>
                          </div>
                          <div class="flex justify-between">
                            <span class="text-gray-400 font-semibold uppercase">Blood Group:</span>
                            <span class="font-bold text-ncc-red">{cadetProfile?.bloodGroup}</span>
                          </div>
                          <div class="flex justify-between">
                            <span class="text-gray-400 font-semibold uppercase">Institution:</span>
                            <span class="font-bold text-navy text-right">Army Inst of Tech, Pune</span>
                          </div>
                          <div class="flex justify-between">
                            <span class="text-gray-400 font-semibold uppercase">Emergency Contact:</span>
                            <span class="font-bold text-navy">{cadetProfile?.mobileNumber}</span>
                          </div>
                        </div>

                        {/* QR Code and barcode placeholder */}
                        <div class="border-t border-gray-100 pt-3 w-full flex items-center justify-between">
                          <div class="text-[8px] text-gray-400 text-left font-inter font-semibold max-w-[180px] leading-tight">
                            * This card is the property of AIT Pune NCC. If found, please return to office.
                          </div>
                          
                          {/* Stylized CSS QR Code */}
                          <div class="h-10 w-10 border border-gray-200 p-0.5 rounded bg-white flex flex-col justify-between shrink-0">
                            <div class="grid grid-cols-3 gap-0.5 h-full w-full">
                              <div class="bg-navy rounded-sm"></div>
                              <div class="bg-gray-100"></div>
                              <div class="bg-navy rounded-sm"></div>
                              <div class="bg-gray-100"></div>
                              <div class="bg-navy rounded-sm"></div>
                              <div class="bg-gray-100"></div>
                              <div class="bg-navy rounded-sm"></div>
                              <div class="bg-gray-100"></div>
                              <div class="bg-navy rounded-sm"></div>
                            </div>
                          </div>
                        </div>

                      </div>
                    </div>

                    <button
                      onClick={printIDCard}
                      class="mt-6 w-full max-w-[340px] py-2.5 bg-navy hover:bg-gold text-white font-bold text-xxs uppercase rounded-xl shadow flex items-center justify-center space-x-2 cursor-pointer transition-all print:hidden"
                    >
                      <Download size={12} />
                      <span>Download ID Card PDF</span>
                    </button>
                  </div>

                </div>

              </div>
            )}

            {/* TAB 2: ATTENDANCE SCANNER */}
            {activeTab === 'attendance' && (
              <AttendanceScan />
            )}

            {/* TAB 3: LEAVE APPLICATION */}
            {activeTab === 'leaves' && (
              <div class="grid grid-cols-1 lg:grid-cols-12 gap-8">
                {/* Form to Apply (5 cols) */}
                <div class="lg:col-span-5 bg-white p-6 rounded-2xl border border-gray-100 shadow-sm self-start">
                  <h3 class="text-sm font-bold font-rajdhani uppercase text-navy border-b border-gray-100 pb-3 mb-4">
                    Apply for Parade Leave
                  </h3>

                  <form onSubmit={handleApplyLeave} class="space-y-4 text-xs text-navy font-inter">
                    <div class="grid grid-cols-2 gap-4">
                      <div>
                        <label class="block font-bold uppercase mb-1">From Date</label>
                        <input 
                          type="date" 
                          value={leaveFrom}
                          onChange={(e) => setLeaveFrom(e.target.value)}
                          class="w-full px-3 py-2 border border-gray-200 rounded-lg bg-[#F8F9FA] focus:outline-none focus:border-gold"
                          required
                        />
                      </div>
                      <div>
                        <label class="block font-bold uppercase mb-1">To Date</label>
                        <input 
                          type="date" 
                          value={leaveTo}
                          onChange={(e) => setLeaveTo(e.target.value)}
                          class="w-full px-3 py-2 border border-gray-200 rounded-lg bg-[#F8F9FA] focus:outline-none focus:border-gold"
                          required
                        />
                      </div>
                    </div>

                    <div>
                      <label class="block font-bold uppercase mb-1">Reason for Leave Request</label>
                      <textarea 
                        rows="3"
                        placeholder="Detail the reason (medical illness, academic exams...)" 
                        value={leaveReason}
                        onChange={(e) => setLeaveReason(e.target.value)}
                        class="w-full px-3 py-2 border border-gray-200 rounded-lg bg-[#F8F9FA] focus:outline-none focus:border-gold"
                        required
                      ></textarea>
                    </div>

                    <div>
                      <label class="block font-bold uppercase mb-1">Supporting Document (PDF/Image)</label>
                      <input 
                        type="file" 
                        accept="image/*,.pdf"
                        onChange={(e) => setLeaveFile(e.target.files[0])}
                        class="w-full px-1.5 py-1.5 border border-gray-200 rounded-lg bg-[#F8F9FA]"
                      />
                      <span class="text-[9px] text-gray-400 mt-1 block">Max file size: 5MB (Medical certificate or exam schedules)</span>
                    </div>

                    <button
                      type="submit"
                      disabled={actionLoading}
                      class="w-full py-2 bg-navy hover:bg-gold text-white font-bold text-xxs uppercase rounded-lg shadow transition-all cursor-pointer"
                    >
                      Submit Leave Request
                    </button>
                  </form>
                </div>

                {/* List of Previous Leaves (7 cols) */}
                <div class="lg:col-span-7 bg-white p-6 rounded-2xl border border-gray-100 shadow-sm">
                  <h3 class="text-sm font-bold font-rajdhani uppercase text-navy border-b border-gray-100 pb-3 mb-4">
                    Leave Request History & Status
                  </h3>

                  {leaves.length === 0 ? (
                    <div class="py-12 text-center text-gray-400 italic text-xs">No leave requests logged.</div>
                  ) : (
                    <div class="space-y-4 max-h-[400px] overflow-y-auto pr-2">
                      {leaves.map(l => (
                        <div key={l.id} class="p-4 bg-[#F8F9FA] border border-gray-100 rounded-xl space-y-3 text-xxs font-inter">
                          <div class="flex items-start justify-between">
                            <div>
                              <span class="font-bold text-navy block">Duration: {l.fromDate} to {l.toDate}</span>
                              <p class="text-[10px] text-gray-500 mt-0.5">Submitted on: {new Date(l.createdAt).toLocaleDateString()}</p>
                            </div>
                            <span class={`px-2 py-0.5 rounded text-[10px] font-bold uppercase ${
                              l.status === 'approved' ? 'bg-green-100 text-green-700' :
                              l.status === 'rejected' ? 'bg-red-100 text-ncc-red' : 'bg-gold/15 text-[#9e7514]'
                            }`}>
                              {l.status}
                            </span>
                          </div>
                          
                          <p class="text-gray-500 leading-normal bg-white p-2.5 rounded border border-gray-100">
                            <span class="font-semibold block text-navy text-[10px] mb-1">Reason:</span>
                            {l.reason}
                          </p>

                          {l.documentUrl && (
                            <a 
                              href={`${BACKEND_URL}${l.documentUrl}`} 
                              target="_blank" 
                              rel="noreferrer"
                              class="text-[10px] font-bold text-gold hover:underline block pt-1"
                            >
                              Open Attached document
                            </a>
                          )}
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              </div>
            )}

            {/* TAB 4: ASSIGNED DUTIES */}
            {activeTab === 'duties' && (
              <div class="space-y-6">
                <h3 class="text-sm font-bold font-rajdhani uppercase text-navy border-b border-gray-100 pb-3 mb-4">
                  My Assigned Duty Tasks
                </h3>

                {duties.length === 0 ? (
                  <div class="bg-white p-12 rounded-2xl border border-gray-100 text-center shadow-sm max-w-2xl mx-auto">
                    <CheckSquare class="mx-auto text-gray-300 mb-4" size={40} />
                    <p class="text-sm font-bold text-gray-400">No duty assignments scheduled for you.</p>
                  </div>
                ) : (
                  <div class="grid grid-cols-1 md:grid-cols-2 gap-6 max-w-4xl">
                    {duties.map(d => (
                      <div key={d.id} class="bg-white p-5 rounded-2xl border border-gray-100 shadow-sm space-y-4 flex flex-col justify-between font-inter text-xxs">
                        <div>
                          <div class="flex items-start justify-between">
                            <h4 class="font-bold text-navy text-xs uppercase pr-6">{d.title}</h4>
                            <span class={`px-2 py-0.5 rounded text-[10px] font-bold uppercase shrink-0 ${
                              d.status === 'completed' ? 'bg-green-100 text-green-700' : 'bg-orange-100 text-orange-700'
                            }`}>
                              {d.status}
                            </span>
                          </div>

                          <div class="space-y-1.5 text-gray-500 mt-3">
                            <div class="flex items-center space-x-1.5">
                              <Calendar size={12} />
                              <span>{d.date} at {d.time}</span>
                            </div>
                            <div class="flex items-center space-x-1.5">
                              <Smile size={12} />
                              <span>Location: {d.location}</span>
                            </div>
                          </div>

                          {d.instructions && (
                            <p class="mt-4 p-2.5 bg-[#F8F9FA] rounded border border-gray-100 leading-normal italic text-gray-600">
                              {d.instructions}
                            </p>
                          )}
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            )}

            {/* TAB 5: CAMP SELECTIONS */}
            {activeTab === 'camps' && (
              <div class="space-y-6">
                <h3 class="text-sm font-bold font-rajdhani uppercase text-navy border-b border-gray-100 pb-3 mb-4">
                  Selected Camp Registries
                </h3>

                {camps.length === 0 ? (
                  <div class="bg-white p-12 rounded-2xl border border-gray-100 text-center shadow-sm max-w-2xl mx-auto">
                    <Award class="mx-auto text-gray-300 mb-4" size={40} />
                    <p class="text-sm font-bold text-gray-400">You are not selected in any upcoming camps.</p>
                  </div>
                ) : (
                  <div class="space-y-6 max-w-4xl">
                    {camps.map(c => (
                      <div key={c.id} class="bg-white p-6 rounded-2xl border border-gray-100 shadow-sm space-y-4 font-inter text-xxs">
                        <div class="flex items-start justify-between border-b border-gray-100 pb-3">
                          <div>
                            <h4 class="font-bold text-navy text-xs uppercase">{c.name}</h4>
                            <p class="text-[10px] text-gray-500 mt-1">{c.startDate} to {c.endDate} • {c.location} ({c.type})</p>
                          </div>
                          <span class={`px-2 py-0.5 rounded text-[10px] font-bold uppercase ${
                            c.status === 'completed' ? 'bg-green-100 text-green-700' : 'bg-orange-100 text-orange-700'
                          }`}>
                            {c.status}
                          </span>
                        </div>

                        <div class="grid grid-cols-1 md:grid-cols-3 gap-4 text-gray-600 leading-relaxed">
                          <div>
                            <span class="font-bold text-navy block uppercase mb-1">Kit Requirements</span>
                            <p class="bg-[#F8F9FA] p-2 rounded border border-gray-100">{c.kitList || 'N/A'}</p>
                          </div>
                          <div>
                            <span class="font-bold text-navy block uppercase mb-1">Required Documents</span>
                            <p class="bg-[#F8F9FA] p-2 rounded border border-gray-100">{c.requiredDocs || 'N/A'}</p>
                          </div>
                          <div>
                            <span class="font-bold text-navy block uppercase mb-1">Reporting details</span>
                            <p class="bg-[#F8F9FA] p-2 rounded border border-gray-100">Report at: {c.reportingTime || 'N/A'}</p>
                          </div>
                        </div>

                        {c.instructions && (
                          <div class="p-3 bg-[#F8F9FA] rounded border border-gray-100 leading-normal text-gray-500">
                            <span class="font-bold text-navy block mb-1 uppercase">Special Instructions</span>
                            {c.instructions}
                          </div>
                        )}

                        {c.myCertificateUrl && (
                          <div class="bg-green-50 border border-green-100 p-4 rounded-xl flex items-center justify-between">
                            <div>
                              <span class="font-bold text-green-700 block uppercase">Camp Completion Certificate</span>
                              <p class="text-[10px] text-gray-500 mt-0.5">Your official completion certificate has been uploaded by the Admin.</p>
                            </div>
                            <a
                              href={`${BACKEND_URL}${c.myCertificateUrl}`}
                              target="_blank"
                              rel="noreferrer"
                              class="px-3 py-1.5 bg-green-600 hover:bg-green-700 text-white text-[10px] font-bold uppercase rounded flex items-center space-x-1 cursor-pointer"
                            >
                              <Download size={10} />
                              <span>Download Certificate</span>
                            </a>
                          </div>
                        )}

                      </div>
                    ))}
                  </div>
                )}
              </div>
            )}

            {/* TAB 6: NOTICES */}
            {activeTab === 'notices' && (
              <div class="space-y-6">
                <h3 class="text-sm font-bold font-rajdhani uppercase text-navy border-b border-gray-100 pb-3 mb-4">
                  Official Notice & Circular Board
                </h3>

                {notices.length === 0 ? (
                  <div class="bg-white p-12 rounded-2xl border border-gray-100 text-center shadow-sm max-w-2xl mx-auto">
                    <Bell class="mx-auto text-gray-300 mb-4" size={40} />
                    <p class="text-sm font-bold text-gray-400">Notice board is clear.</p>
                  </div>
                ) : (
                  <div class="grid grid-cols-1 md:grid-cols-2 gap-6 max-w-4xl">
                    {notices.map(n => (
                      <div 
                        key={n.id} 
                        onClick={() => handleNoticeClick(n)}
                        className={`bg-white p-5 rounded-2xl border shadow-sm relative flex flex-col justify-between font-inter text-xxs cursor-pointer hover:border-gold transition-all duration-200 ${
                          !n.read ? 'border-l-4 border-l-gold border-gray-150' : 'border-gray-100'
                        }`}
                      >
                        {n.priority === 'Urgent' ? (
                          <span class="absolute top-4 right-4 bg-ncc-red text-white text-[9px] px-1.5 py-0.5 rounded font-bold animate-pulse">
                            URGENT
                          </span>
                        ) : (!n.read && (
                          <span class="absolute top-4 right-4 h-2 w-2 rounded-full bg-gold animate-pulse"></span>
                        ))}
                        <div class="space-y-2">
                          <div class="flex items-center space-x-1.5 text-gray-400 text-[10px]">
                            <Clock size={12} />
                            <span>{n.date}</span>
                          </div>
                          <h4 class="font-bold text-navy text-xs uppercase pr-12">{n.title}</h4>
                          <p className={`text-gray-500 leading-relaxed font-inter transition-all ${
                            expandedNoticeId === n.id ? '' : 'line-clamp-3'
                          }`}>{n.description}</p>
                        </div>
                        
                        <div className="mt-4 pt-2 border-t border-gray-50 flex items-center justify-between text-[10px] text-gray-400">
                          <span>{expandedNoticeId === n.id ? 'Click to collapse' : 'Click to read full circular'}</span>
                          {n.attachmentUrl && (
                            <a
                              href={`${BACKEND_URL}${n.attachmentUrl}`}
                              target="_blank"
                              rel="noreferrer"
                              onClick={(e) => e.stopPropagation()} // prevent card click toggle
                              className="text-[10px] font-bold text-gold hover:underline flex items-center space-x-1"
                            >
                              <span>Download attachment</span>
                              <ArrowRight size={10} />
                            </a>
                          )}
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            )}

          </div>
        )}

      </main>

    </div>
  );
}
