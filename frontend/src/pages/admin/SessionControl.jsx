import { useState, useEffect, useCallback, useRef } from 'react';
import { useNavigate } from 'react-router-dom';
import { 
  Play, StopCircle, Users, Download, ArrowLeft, RefreshCw, 
  MapPin, Clock, Calendar, CheckSquare, ChevronDown, ChevronUp, AlertCircle, CheckCircle2, XCircle 
} from 'lucide-react';
import useSession from '../../hooks/useSession';
import api from '../../utils/api';

export default function SessionControl() {
  const navigate = useNavigate();
  const { session, timeRemaining, isActive, isExpiringSoon, loading: sessionLoading, refetch } = useSession();

  // Set isAutomatedTest if query param is present
  const searchParams = new URLSearchParams(window.location.search);
  if (searchParams.get('isAutomatedTest') === 'true') {
    window.isAutomatedTest = true;
  }

  // Admin user verification
  const [adminUser] = useState(() => {
    const userStr = localStorage.getItem('ncc_user');
    return userStr ? JSON.parse(userStr) : null;
  });

  // Launch Form States
  const [title, setTitle] = useState('');
  const [location, setLocation] = useState('');
  const [duration, setDuration] = useState('45');
  const [launchedToken, setLaunchedToken] = useState(null);
  const [showConfirm, setShowConfirm] = useState(false);
  const [closing, setClosing] = useState(false);
  const [closeError, setCloseError] = useState(null);
  const [closeSummary, setCloseSummary] = useState(null);

  // GPS Geofence States
  const [adminLocation, setAdminLocation] = useState(null); // { lat, lng }
  const [locationStatus, setLocationStatus] = useState('idle'); // idle | detecting | granted | denied
  const [geofenceRadius] = useState(20); // metres

  // Monitor States
  const [attendanceList, setAttendanceList] = useState([]);
  const [historyList, setHistoryList] = useState([]);
  const [expandedSessionId, setExpandedSessionId] = useState(null);
  const [expandedAttendance, setExpandedAttendance] = useState({}); // session_id -> attendance list
  const [activeFilter, setActiveFilter] = useState('All');

  // Loading & error feedback
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');

  const monitorIntervalRef = useRef(null);

  // Load active attendance if session is active
  const fetchActiveAttendance = useCallback(async (sessId) => {
    try {
      const res = await api.get(`/session/${sessId}/attendance`);
      if (res.attendance) {
        setAttendanceList(res.attendance);
      }
    } catch (err) {
      console.error('Error fetching live attendance:', err);
    }
  }, []);

  // Poll live attendance list every 10 seconds while session is active
  useEffect(() => {
    if (isActive && session) {
      fetchActiveAttendance(session.session_id);
      
      monitorIntervalRef.current = setInterval(() => {
        fetchActiveAttendance(session.session_id);
      }, 10000);
    } else {
      if (monitorIntervalRef.current) {
        clearInterval(monitorIntervalRef.current);
        monitorIntervalRef.current = null;
      }
      setAttendanceList([]);
    }

    return () => {
      if (monitorIntervalRef.current) clearInterval(monitorIntervalRef.current);
    };
  }, [isActive, session, fetchActiveAttendance]);

  // Load history list
  const fetchHistory = useCallback(async () => {
    try {
      const res = await api.get('/session/history');
      if (Array.isArray(res)) {
        setHistoryList(res);
      } else if (res && Array.isArray(res.sessions)) {
        setHistoryList(res.sessions);
      }
    } catch (err) {
      console.error('Error fetching session history:', err);
    }
  }, []);

  useEffect(() => {
    fetchHistory();
  }, [fetchHistory, isActive]);

  // Auto-capture admin GPS whenever the launch form is visible (session not active)
  useEffect(() => {
    if (!isActive && locationStatus === 'idle') {
      captureAdminLocation();
    }
    // Reset location state when a new session starts so next launch re-captures
    if (isActive) {
      setAdminLocation(null);
      setLocationStatus('idle');
    }
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isActive]);

  const captureAdminLocation = () => {
    return new Promise((resolve) => {
      if (!navigator.geolocation) {
        setLocationStatus('denied');
        resolve(null);
        return;
      }
      setLocationStatus('detecting');
      navigator.geolocation.getCurrentPosition(
        (pos) => {
          const coords = { lat: pos.coords.latitude, lng: pos.coords.longitude };
          setAdminLocation(coords);
          setLocationStatus('granted');
          resolve(coords);
        },
        () => {
          // Silently denied — geofencing will be disabled for this session
          setLocationStatus('denied');
          resolve(null);
        },
        { enableHighAccuracy: true, timeout: 8000 }
      );
    });
  };

  const handleLaunchSession = async (e) => {
    e.preventDefault();
    if (!title || !location) return;

    setLoading(true);
    setError('');
    setSuccess('');

    try {
      // Capture admin GPS before launching
      let coords = adminLocation;
      if (!coords) {
        coords = await captureAdminLocation();
      }

      const res = await api.post('/session/launch', {
        title,
        location,
        duration_minutes: parseInt(duration, 10),
        ...(coords ? { lat: coords.lat, lng: coords.lng, radius_meters: geofenceRadius } : {})
      });

      if (res.success) {
        setLaunchedToken(res.session_token);
        setSuccess('Parade attendance session launched!');
        refetch(); // trigger session polling refresh
        fetchHistory();
      }
    } catch (err) {
      setError(err.message || 'Failed to launch session');
    } finally {
      setLoading(false);
    }
  };

  async function handleCloseSession() {
    if (!session) {
      setCloseError('No active session to close');
      return;
    }
    // Show confirmation dialog
    setShowConfirm(true);
  }

  async function confirmCloseSession() {
    setClosing(true);
    setCloseError(null);
    try {
      const token = localStorage.getItem('ncc_token');
      const res = await fetch('/api/session/close', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Authorization': `Bearer ${token}`
        },
        body: JSON.stringify({ session_id: session?.session_id ?? session?.id })
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.message || 'Failed to close session');
      setCloseSummary({ total_attended: data.total_attended });
      setShowConfirm(false);
      setLaunchedToken(null);
      await refetch();
      fetchHistory();
    } catch (err) {
      setCloseError(err.message);
    } finally {
      setClosing(false);
    }
  }

  const exportCSV = (sessionTitle, records, filterName = '') => {
    if (!records || records.length === 0) {
      alert('No records to export.');
      return;
    }

    const isFullReport = records[0].status !== undefined;

    const headers = isFullReport 
      ? ['Regimental Number', 'Full Name', 'Rank', 'Squad', 'Status', 'Logged Time', 'Device/IP']
      : ['Regimental Number', 'Full Name', 'Rank', 'Marked At', 'Confidence %'];

    const csvRows = [headers.join(',')];

    records.forEach(r => {
      let row;
      if (isFullReport) {
        const timeStr = r.timestamp ? new Date(r.timestamp).toLocaleTimeString() : 'N/A';
        const devStr = r.deviceInfo || r.ip_address || 'N/A';
        row = [
          `"${r.regimentalNumber}"`,
          `"${r.fullName}"`,
          `"${r.rank}"`,
          `"${r.sdsSws || 'N/A'}"`,
          `"${r.status}"`,
          `"${timeStr}"`,
          `"${devStr}"`
        ];
      } else {
        const markedTime = r.marked_at ? new Date(r.marked_at).toLocaleTimeString() : 'N/A';
        row = [
          `"${r.regimentalNumber}"`,
          `"${r.fullName}"`,
          `"${r.rank}"`,
          `"${markedTime}"`,
          `"${r.confidence_percent}%"`
        ];
      }
      csvRows.push(row.join(','));
    });

    const csvContent = csvRows.join('\n');
    const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.setAttribute('href', url);
    
    const dateStr = new Date().toISOString().split('T')[0];
    const sanitizedTitle = sessionTitle.replace(/\s+/g, '_').toLowerCase();
    const filterSuffix = filterName ? `_${filterName.toLowerCase()}` : '';
    link.setAttribute('download', `report_${sanitizedTitle}${filterSuffix}_${dateStr}.csv`);
    
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  };

  const toggleExpandSession = async (sessId) => {
    if (expandedSessionId === sessId) {
      setExpandedSessionId(null);
      return;
    }

    setExpandedSessionId(sessId);
    setActiveFilter('All');
    try {
      const res = await api.get(`/attendance/session/${sessId}/report`);
      if (res.success && res.report) {
        setExpandedAttendance(prev => ({
          ...prev,
          [sessId]: res.report
        }));
      }
    } catch (err) {
      console.error('Failed to fetch historical attendance report:', err);
    }
  };

  // Live countdown timer formatting
  const formatTime = (secs) => {
    const mins = Math.floor(secs / 60);
    const s = secs % 60;
    return `${mins}:${s < 10 ? '0' : ''}${s}`;
  };

  return (
    <div className="min-h-screen bg-[#F5F6F8] font-inter text-navy p-6 lg:p-10">
      
      {/* Top Navigation Row */}
      <div className="flex items-center justify-between mb-8 max-w-6xl mx-auto">
        <button 
          onClick={() => navigate('/admin')} 
          className="flex items-center space-x-2 text-xs font-semibold py-2 px-4 bg-white border border-gray-200 rounded-xl hover:border-gold hover:text-gold shadow-sm transition-all cursor-pointer"
        >
          <ArrowLeft size={14} />
          <span>Control Panel</span>
        </button>
        <span className="text-xs text-gray-500 font-bold uppercase tracking-wider font-rajdhani">Parade Attendance Assembly</span>
      </div>

      <div className="max-w-6xl mx-auto space-y-8">
        {error && (
          <div className="p-4 bg-red-50 border-l-4 border-ncc-red text-ncc-red text-xs font-semibold rounded-r-xl flex items-center justify-between shadow-sm">
            <span>{error}</span>
            <button onClick={() => setError('')} className="underline cursor-pointer">Dismiss</button>
          </div>
        )}

        {success && (
          <div className="p-4 bg-green-50 border-l-4 border-green-600 text-green-700 text-xs font-semibold rounded-r-xl flex items-center justify-between shadow-sm">
            <span>{success}</span>
            <button onClick={() => setSuccess('')} className="underline cursor-pointer">Dismiss</button>
          </div>
        )}

        {sessionLoading ? (
          <div className="py-24 flex flex-col items-center justify-center space-y-4">
            <RefreshCw className="animate-spin text-gold h-10 w-10" />
            <span className="text-xs text-gray-400 font-bold uppercase animate-pulse">Syncing Session Registry...</span>
          </div>
        ) : (
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
            
            {/* SECTION 1: Launch Form (Left column, 5 cols span) */}
            {!isActive ? (
              <div className="lg:col-span-5 bg-white border border-gray-150 rounded-2xl shadow-md p-6 space-y-6">
                <div>
                  <h3 className="font-rajdhani text-sm font-bold text-navy uppercase tracking-wider border-b border-gray-100 pb-3">
                    Launch Parade Session
                  </h3>
                  <p className="text-[10px] text-gray-400 mt-1.5 leading-normal">
                    Start a temporary parade session. Cadets will verify their identity using liveness check + face recognition descriptors.
                  </p>
                </div>

                <form onSubmit={handleLaunchSession} className="space-y-4 text-xs">
                  <div className="space-y-1.5">
                    <label className="font-bold text-gray-500 uppercase text-[9px] tracking-wide">Parade Title / Assembly</label>
                    <input
                      type="text"
                      required
                      placeholder="e.g. Daily Parade Assembly, Camp Briefing"
                      value={title}
                      onChange={(e) => setTitle(e.target.value)}
                      className="w-full p-2.5 bg-[#F8F9FA] border border-gray-200 rounded-xl focus:border-gold focus:outline-none focus:bg-white transition-all font-semibold"
                    />
                  </div>

                  <div className="space-y-1.5">
                    <label className="font-bold text-gray-500 uppercase text-[9px] tracking-wide">Location / Parade Ground</label>
                    <input
                      type="text"
                      required
                      placeholder="e.g. AIT Parade Ground No. 2"
                      value={location}
                      onChange={(e) => setLocation(e.target.value)}
                      className="w-full p-2.5 bg-[#F8F9FA] border border-gray-200 rounded-xl focus:border-gold focus:outline-none focus:bg-white transition-all font-semibold"
                    />
                  </div>

                  <div className="space-y-1.5">
                    <label className="font-bold text-gray-500 uppercase text-[9px] tracking-wide">Expiration / Scan Duration</label>
                    <select
                      value={duration}
                      onChange={(e) => setDuration(e.target.value)}
                      className="w-full p-2.5 bg-[#F8F9FA] border border-gray-200 rounded-xl focus:border-gold focus:outline-none focus:bg-white transition-all font-semibold"
                    >
                      <option value="15">15 Minutes</option>
                      <option value="30">30 Minutes</option>
                      <option value="45">45 Minutes</option>
                      <option value="60">1 Hour</option>
                      <option value="90">1.5 Hours</option>
                      <option value="120">2 Hours</option>
                    </select>
                  </div>

                  {/* GPS Geofence Status — auto-detected, read-only */}
                  <div className="space-y-1.5">
                    <label className="font-bold text-gray-500 uppercase text-[9px] tracking-wide flex items-center gap-1">
                      <MapPin size={10} /> Geofence — Parade Ground Location
                    </label>

                    {/* Auto-detecting */}
                    {(locationStatus === 'idle' || locationStatus === 'detecting') && (
                      <div className="flex items-center gap-2 p-2.5 bg-blue-50 border border-blue-200 rounded-xl text-blue-700 text-xxs font-semibold">
                        <RefreshCw size={12} className="animate-spin shrink-0" />
                        Detecting parade ground location automatically...
                      </div>
                    )}

                    {/* Success */}
                    {locationStatus === 'granted' && adminLocation && (
                      <div className="flex items-center gap-2 p-2.5 bg-green-50 border border-green-200 rounded-xl text-green-700 text-xxs font-semibold">
                        <CheckCircle2 size={13} className="shrink-0 text-green-600" />
                        <span>Geofence locked — only cadets within {geofenceRadius}m can mark attendance</span>
                        <span className="ml-auto text-[8px] text-green-600 font-mono whitespace-nowrap">
                          {adminLocation.lat.toFixed(5)}°, {adminLocation.lng.toFixed(5)}°
                        </span>
                      </div>
                    )}

                    {/* Silently denied — no geofence, session still works */}
                    {locationStatus === 'denied' && (
                      <div className="flex items-center gap-2 p-2.5 bg-gray-50 border border-gray-200 rounded-xl text-gray-500 text-xxs">
                        <MapPin size={12} className="shrink-0 text-gray-400" />
                        <span>Location unavailable — geofencing disabled for this session.</span>
                        <button
                          type="button"
                          onClick={captureAdminLocation}
                          className="ml-auto text-[9px] text-gold underline font-bold hover:text-navy cursor-pointer whitespace-nowrap"
                        >
                          Retry
                        </button>
                      </div>
                    )}
                  </div>

                  <button
                    type="submit"
                    disabled={loading}
                    className="w-full py-3 bg-navy hover:bg-gold text-white font-bold text-xxs uppercase rounded-xl transition-all duration-200 shadow cursor-pointer flex items-center justify-center space-x-2"
                  >
                    {loading ? <RefreshCw className="animate-spin h-3.5 w-3.5" /> : <Play className="h-3.5 w-3.5 fill-current" />}
                    <span>Launch Attendance Scan</span>
                  </button>
                </form>
              </div>

            ) : (
              // SECTION 2: Live Monitor (Left column, 5 cols span when active)
              <div className="lg:col-span-5 bg-white border border-gray-150 rounded-2xl shadow-md p-6 space-y-6">
                <div className="flex items-center justify-between border-b border-gray-100 pb-3">
                  <h3 className="font-rajdhani text-sm font-bold text-navy uppercase tracking-wider">
                    Session Diagnostics
                  </h3>
                  <span className="flex items-center space-x-1 bg-red-50 border border-red-200 text-ncc-red text-[8px] font-bold py-0.5 px-2.5 rounded-full uppercase tracking-wider animate-pulse">
                    <span className="h-1.5 w-1.5 rounded-full bg-ncc-red inline-block"></span>
                    <span>Live Running</span>
                  </span>
                </div>

                <div className="bg-[#F8F9FA] rounded-xl border border-gray-150 p-4 space-y-4 text-xxs font-inter">
                  <div className="flex justify-between items-start">
                    <div>
                      <span className="text-gray-400 font-bold uppercase text-[8px] tracking-wider">Parade Assembly</span>
                      <h4 className="font-bold text-navy text-xs uppercase mt-0.5">{session?.title}</h4>
                    </div>
                    <div className="text-right">
                      <span className="text-gray-400 font-bold uppercase text-[8px] tracking-wider">Time Remaining</span>
                      <h4 className={`font-rajdhani text-sm font-bold mt-0.5 ${isExpiringSoon ? 'text-ncc-red animate-pulse' : 'text-green-600'}`}>
                        {formatTime(timeRemaining)}
                      </h4>
                    </div>
                  </div>

                  <div className="flex items-center space-x-2 text-gray-500">
                    <MapPin size={12} className="text-gold shrink-0" />
                    <span>{session?.location}</span>
                  </div>

                  {launchedToken && (
                    <div className="bg-gold/10 border-2 border-dashed border-gold/45 p-3 rounded-lg text-center font-bold">
                      <span className="text-[8px] text-gold uppercase tracking-wider block">Verbal Verification Token</span>
                      <span className="text-sm text-navy tracking-widest font-mono select-all block mt-1">{launchedToken}</span>
                      <span className="text-[7px] text-gray-400 block mt-1 font-inter italic">* Share verbally with cadets only</span>
                    </div>
                  )}
                </div>

                {/* stats count */}
                <div className="grid grid-cols-2 gap-4 text-center font-rajdhani">
                  <div className="bg-navy/5 border border-navy/10 rounded-xl p-3">
                    <span className="text-xl font-bold text-navy">{attendanceList.length}</span>
                    <p className="text-[8px] text-gray-500 uppercase tracking-wider font-inter mt-1">Total Attended</p>
                  </div>
                  <div className="bg-navy/5 border border-navy/10 rounded-xl p-3 flex flex-col items-center justify-center">
                    <Users size={16} className="text-navy" />
                    <p className="text-[8px] text-gray-500 uppercase tracking-wider font-inter mt-1.5">Scanning Live</p>
                  </div>
                </div>

                <button
                  onClick={() => setShowConfirm(true)}
                  disabled={loading}
                  className="w-full py-3 bg-ncc-red hover:bg-[#9a0f18] text-white font-bold text-xxs uppercase rounded-xl transition-all duration-200 shadow cursor-pointer flex items-center justify-center space-x-2"
                >
                  <StopCircle className="h-3.5 w-3.5" />
                  <span>Close Session Early</span>
                </button>

                {/* Confirmation Dialog */}
                {showConfirm && (
                  <div className="fixed inset-0 bg-black/50 flex items-center justify-center z-50">
                    <div className="bg-white rounded-xl p-6 max-w-sm w-full mx-4 shadow-xl">
                      <h3 className="text-lg font-semibold text-gray-900 mb-2">Close Session Early?</h3>
                      <p className="text-gray-600 mb-4">
                        This will end the session immediately. {attendanceList.length} cadet(s) have marked attendance.
                      </p>
                      {closeError && (
                        <p className="text-red-600 text-sm mb-3">{closeError}</p>
                      )}
                      <div className="flex gap-3">
                        <button
                          onClick={() => { setShowConfirm(false); setCloseError(null); }}
                          disabled={closing}
                          className="flex-1 px-4 py-2 border border-gray-300 rounded-lg text-gray-700 hover:bg-gray-50 disabled:opacity-50"
                        >
                          Cancel
                        </button>
                        <button
                          onClick={confirmCloseSession}
                          disabled={closing}
                          className="flex-1 px-4 py-2 bg-red-600 text-white rounded-lg hover:bg-red-700 disabled:opacity-50 flex items-center justify-center gap-2"
                        >
                          {closing ? (
                            <><span className="animate-spin h-4 w-4 border-2 border-white border-t-transparent rounded-full"/> Closing...</>
                          ) : 'Yes, Close Session'}
                        </button>
                      </div>
                    </div>
                  </div>
                )}

                {/* Close Summary */}
                {closeSummary && (
                  <div className="bg-green-50 border border-green-200 rounded-xl p-4 mb-4 flex items-center gap-3">
                    <CheckCircle2 className="text-green-600 h-5 w-5 flex-shrink-0" />
                    <p className="text-green-800 font-medium">
                      Session closed. {closeSummary.total_attended} cadet(s) attended.
                    </p>
                    <button onClick={() => setCloseSummary(null)} className="ml-auto text-green-600 hover:text-green-800">✕</button>
                  </div>
                )}
              </div>
            )}

            {/* SECTION 2 Continued: Live Attendance Table (Right Column, 7 cols span) */}
            <div className="lg:col-span-7 space-y-6">
              
              {isActive && (
                <div className="bg-white border border-gray-150 rounded-2xl shadow-md p-6 space-y-4">
                  <div className="flex items-center justify-between border-b border-gray-100 pb-3">
                    <h3 className="font-rajdhani text-sm font-bold text-navy uppercase tracking-wider">
                      Live Turnout Feed
                    </h3>
                    <button
                      onClick={() => exportCSV(session?.title || 'Live', attendanceList)}
                      disabled={attendanceList.length === 0}
                      className={`flex items-center space-x-1.5 text-[10px] font-bold uppercase py-1 px-3 border rounded-lg transition-all cursor-pointer ${
                        attendanceList.length > 0 
                          ? 'border-gold text-gold hover:bg-gold/5' 
                          : 'border-gray-200 text-gray-400 cursor-not-allowed'
                      }`}
                    >
                      <Download size={12} />
                      <span>Export CSV</span>
                    </button>
                  </div>

                  {attendanceList.length === 0 ? (
                    <div className="py-16 text-center text-gray-400 italic text-xs">
                      Waiting for cadets to complete biometric validation scan...
                    </div>
                  ) : (
                    <div className="overflow-x-auto">
                      <table className="w-full text-left text-xxs font-inter border-collapse">
                        <thead>
                          <tr className="border-b border-gray-150 text-gray-400 uppercase font-bold">
                            <th className="py-2.5">Reg No</th>
                            <th className="py-2.5">Name</th>
                            <th className="py-2.5">Rank</th>
                            <th className="py-2.5">Time</th>
                            <th className="py-2.5 text-right">Confidence</th>
                          </tr>
                        </thead>
                        <tbody>
                          {attendanceList.map(item => (
                            <tr key={item.id} className="border-b border-gray-50 hover:bg-gray-50/50">
                              <td className="py-2.5 font-bold uppercase">{item.regimentalNumber}</td>
                              <td className="py-2.5 text-navy font-semibold">{item.fullName}</td>
                              <td className="py-2.5 uppercase text-gray-500">{item.rank}</td>
                              <td className="py-2.5 text-gray-500">{new Date(item.marked_at).toLocaleTimeString()}</td>
                              <td className="py-2.5 text-right">
                                <span className={`inline-block px-1.5 py-0.5 rounded font-bold ${
                                  item.confidence_percent >= 90 
                                    ? 'bg-green-50 text-green-700' 
                                    : item.confidence_percent >= 75 
                                      ? 'bg-yellow-50 text-yellow-700' 
                                      : 'bg-orange-50 text-orange-700'
                                }`}>
                                  {item.confidence_percent}%
                                </span>
                              </td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  )}
                </div>
              )}

              {/* SECTION 4: Past Sessions History */}
              <div className="bg-white border border-gray-150 rounded-2xl shadow-md p-6 space-y-4">
                <h3 className="font-rajdhani text-sm font-bold text-navy uppercase tracking-wider border-b border-gray-100 pb-3">
                  Parade Registry Archive
                </h3>

                {historyList.length === 0 ? (
                  <div className="py-12 text-center text-gray-400 italic text-xs">
                    No historical parade logs registered.
                  </div>
                ) : (
                  <div className="space-y-3 font-inter text-xxs">
                    {historyList.map(item => {
                      const isExpanded = expandedSessionId === item.id;
                      const sessionRecords = expandedAttendance[item.id] || [];
                      
                      return (
                        <div key={item.id} className="border border-gray-150 rounded-xl overflow-hidden shadow-sm">
                          
                          {/* Row Header */}
                          <div 
                            onClick={() => toggleExpandSession(item.id)}
                            className="bg-[#F8F9FA] p-3 flex flex-col sm:flex-row items-start sm:items-center justify-between cursor-pointer hover:bg-gray-100/70 transition-all space-y-2 sm:space-y-0"
                          >
                            <div className="space-y-1">
                              <span className="text-[9px] bg-navy/5 border border-navy/15 text-navy font-bold px-2 py-0.5 rounded uppercase tracking-wider">
                                {item.status}
                              </span>
                              <h4 className="font-bold text-navy text-xs uppercase block">{item.title}</h4>
                              <p className="text-[10px] text-gray-400 flex items-center space-x-1.5">
                                <Calendar size={10} />
                                <span>{new Date(item.launched_at).toLocaleDateString()}</span>
                                <MapPin size={10} />
                                <span>{item.location}</span>
                              </p>
                            </div>

                            <div className="flex items-center space-x-4">
                              <div className="text-right">
                                <span className="text-gray-400 font-bold block text-[8px] uppercase">Turnout</span>
                                <span className="font-bold text-navy">{item.total_attended || 0} Cadets</span>
                              </div>
                              {isExpanded ? <ChevronUp size={16} className="text-navy" /> : <ChevronDown size={16} className="text-navy" />}
                            </div>
                          </div>

                          {/* Expandable cadets list */}
                          {isExpanded && (() => {
                            const presentCount = sessionRecords.filter(rec => rec.status === 'Present').length;
                            const absentCount = sessionRecords.filter(rec => rec.status === 'Absent').length;
                            const leaveCount = sessionRecords.filter(rec => rec.status === 'Leave').length;
                            const totalCount = sessionRecords.length;

                            const filteredRecords = sessionRecords.filter(rec => {
                              if (activeFilter === 'All') return true;
                              if (activeFilter === 'Present') return rec.status === 'Present';
                              if (activeFilter === 'Absent') return rec.status === 'Absent';
                              if (activeFilter === 'Leave') return rec.status === 'Leave';
                              return true;
                            });

                            return (
                              <div className="p-4 bg-white border-t border-gray-150 space-y-4">
                                {/* Summary Metrics */}
                                <div className="grid grid-cols-4 gap-3 text-center">
                                  <div className="bg-navy/5 p-2 rounded-lg border border-navy/10">
                                    <span className="font-bold text-navy text-xs">{totalCount}</span>
                                    <span className="text-[8px] text-gray-500 uppercase block font-semibold">Total Cadets</span>
                                  </div>
                                  <div className="bg-green-50 p-2 rounded-lg border border-green-100">
                                    <span className="font-bold text-green-700 text-xs">{presentCount}</span>
                                    <span className="text-[8px] text-green-600 uppercase block font-semibold">Present</span>
                                  </div>
                                  <div className="bg-red-50 p-2 rounded-lg border border-red-100">
                                    <span className="font-bold text-ncc-red text-xs">{absentCount}</span>
                                    <span className="text-[8px] text-ncc-red uppercase block font-semibold">Absent</span>
                                  </div>
                                  <div className="bg-blue-50 p-2 rounded-lg border border-blue-100">
                                    <span className="font-bold text-blue-700 text-xs">{leaveCount}</span>
                                    <span className="text-[8px] text-blue-600 uppercase block font-semibold">On Leave</span>
                                  </div>
                                </div>

                                {/* Filter Tabs and Export */}
                                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-t border-gray-100 pt-3">
                                  <div className="flex flex-wrap gap-1.5">
                                    {['All', 'Present', 'Absent', 'Leave'].map(filter => {
                                      let count = totalCount;
                                      if (filter === 'Present') count = presentCount;
                                      else if (filter === 'Absent') count = absentCount;
                                      else if (filter === 'Leave') count = leaveCount;

                                      return (
                                        <button
                                          key={filter}
                                          type="button"
                                          onClick={() => setActiveFilter(filter)}
                                          className={`px-2.5 py-1 text-[9px] font-bold uppercase rounded-lg border transition-all cursor-pointer ${
                                            activeFilter === filter
                                              ? 'bg-navy border-navy text-white'
                                              : 'bg-[#F8F9FA] border-gray-200 text-gray-500 hover:bg-gray-100'
                                          }`}
                                        >
                                          {filter === 'Leave' ? 'On Leave' : filter} ({count})
                                        </button>
                                      );
                                    })}
                                  </div>
                                  
                                  <button
                                    type="button"
                                    onClick={() => exportCSV(item.title, filteredRecords, activeFilter)}
                                    disabled={filteredRecords.length === 0}
                                    className={`flex items-center justify-center space-x-1.5 text-[9px] font-bold uppercase py-1 px-3 border rounded-lg transition-all cursor-pointer ${
                                      filteredRecords.length > 0 
                                        ? 'border-gold text-gold hover:bg-gold/5' 
                                        : 'border-gray-200 text-gray-400 cursor-not-allowed'
                                    }`}
                                  >
                                    <Download size={11} />
                                    <span>Export filtered ({filteredRecords.length})</span>
                                  </button>
                                </div>

                                {filteredRecords.length === 0 ? (
                                  <div className="text-center py-6 text-gray-400 italic">No cadets matching this criteria.</div>
                                ) : (
                                  <div className="overflow-x-auto max-h-60 overflow-y-auto pr-1">
                                    <table className="w-full text-left text-[10px] border-collapse">
                                      <thead>
                                        <tr className="border-b border-gray-150 text-gray-400 font-bold uppercase">
                                          <th className="py-2">Reg No</th>
                                          <th className="py-2">Name</th>
                                          <th className="py-2">Rank / Squad</th>
                                          <th className="py-2 text-center">Status</th>
                                          <th className="py-2 text-right">Details</th>
                                        </tr>
                                      </thead>
                                      <tbody>
                                        {filteredRecords.map(rec => (
                                          <tr key={rec.cadetId || rec.id} className="border-b border-gray-50 hover:bg-gray-50/50">
                                            <td className="py-2 uppercase font-semibold">{rec.regimentalNumber}</td>
                                            <td className="py-2 text-navy font-semibold">{rec.fullName}</td>
                                            <td className="py-2 uppercase text-gray-500">{rec.rank} ({rec.sdsSws})</td>
                                            <td className="py-2 text-center">
                                              <span className={`inline-block px-1.5 py-0.5 rounded-full font-bold text-[8px] uppercase ${
                                                rec.status === 'Present' ? 'bg-green-50 text-green-700' :
                                                rec.status === 'Leave' ? 'bg-blue-50 text-blue-700' :
                                                'bg-red-50 text-ncc-red'
                                              }`}>
                                                {rec.status === 'Leave' ? 'On Leave' : rec.status}
                                              </span>
                                            </td>
                                            <td className="py-2 text-right font-mono text-[9px] text-gray-400">
                                              {rec.status === 'Present' ? (
                                                <span title={`Confidence: ${rec.confidence_percent || 100}%`}>
                                                  Logged: {rec.timestamp ? new Date(rec.timestamp).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }) : 'N/A'}
                                                </span>
                                              ) : rec.status === 'Leave' ? (
                                                <span className="italic text-blue-500">Excused Leave</span>
                                              ) : (
                                                <span className="italic text-ncc-red">Missed parade</span>
                                              )}
                                            </td>
                                          </tr>
                                        ))}
                                      </tbody>
                                    </table>
                                  </div>
                                )}
                              </div>
                            );
                          })()}

                        </div>
                      );
                    })}
                  </div>
                )}
              </div>

            </div>

          </div>
        )}
      </div>
    </div>
  );
}
