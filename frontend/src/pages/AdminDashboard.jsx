import React, { useState, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import { 
  LayoutDashboard, Users, Calendar, FileText, 
  CheckSquare, Bell, Shield, LogOut, ChevronRight,
  TrendingUp, Award, UserCheck, UserPlus, HelpCircle, 
  Plus, Search, Download, Trash2, Eye, EyeOff, Loader, Upload, AlertTriangle, Mail
} from 'lucide-react';
import api, { BACKEND_URL } from '../utils/api';

const formatBranchAndYear = (branch, year) => {
  if (!branch) return '';
  const b = branch.trim().toLowerCase();
  let shortcut = branch.trim();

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

  let yearStr = '';
  const y = String(year).trim();
  if (y === '1') yearStr = '1st Year';
  else if (y === '2') yearStr = '2nd Year';
  else if (y === '3') yearStr = '3rd Year';
  else if (y === '4') yearStr = '4th Year';
  else yearStr = `${y} Year`;

  return `${shortcut} (${yearStr})`;
};

export default function AdminDashboard() {
  const navigate = useNavigate();
  const [activeTab, setActiveTab] = useState('overview');
  const [adminUser, setAdminUser] = useState(null);

  // States for lists
  const [stats, setStats] = useState(null);
  const [cadets, setCadets] = useState([]);
  const [sessions, setSessions] = useState([]);
  const [leaves, setLeaves] = useState([]);
  const [duties, setDuties] = useState([]);
  const [camps, setCamps] = useState([]);
  const [notices, setNotices] = useState([]);
  const [auditLogs, setAuditLogs] = useState([]);
  const [smsLogs, setSmsLogs] = useState([]);
  const [contactMessages, setContactMessages] = useState([]);
  
  // Loading & error states
  const [loading, setLoading] = useState(false);
  const [actionLoading, setActionLoading] = useState(false);
  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');

  // Search & Filter inputs
  const [cadetSearch, setCadetSearch] = useState('');
  const [cadetSdsFilter, setCadetSdsFilter] = useState('');
  const [cadetStatusFilter, setCadetStatusFilter] = useState('');
  const [historyDate, setHistoryDate] = useState('');
  const [historyType, setHistoryType] = useState('');

  // Form Inputs
  const [sessionTitle, setSessionTitle] = useState('');
  const [sessionType, setSessionType] = useState('Daily Parade');
  const [noticeTitle, setNoticeTitle] = useState('');
  const [noticeDesc, setNoticeDesc] = useState('');
  const [noticePriority, setNoticePriority] = useState('Normal');
  const [noticeFile, setNoticeFile] = useState(null);
  
  const [dutyTitle, setDutyTitle] = useState('');
  const [dutyDate, setDutyDate] = useState('');
  const [dutyTime, setDutyTime] = useState('');
  const [dutyLoc, setDutyLoc] = useState('');
  const [dutyInst, setDutyInst] = useState('');
  const [dutyAssignedIds, setDutyAssignedIds] = useState([]);
  
  const [campName, setCampName] = useState('');
  const [campType, setCampType] = useState('ATC');
  const [campLoc, setCampLoc] = useState('');
  const [campStart, setCampStart] = useState('');
  const [campEnd, setCampEnd] = useState('');
  const [campReporting, setCampReporting] = useState('');
  const [campInst, setCampInst] = useState('');
  const [campKit, setCampKit] = useState('');
  const [campDocs, setCampDocs] = useState('');
  const [campAssignedIds, setCampAssignedIds] = useState([]);
  const [campCertificateFile, setCampCertificateFile] = useState(null);
  const [campCertificateCadetId, setCampCertificateCadetId] = useState('');

  // Selected Session Report View
  const [selectedSessionId, setSelectedSessionId] = useState('');
  const [sessionReport, setSessionReport] = useState([]);
  const [activeSession, setActiveSession] = useState(null);
  const [confirmCloseSessionId, setConfirmCloseSessionId] = useState(null);

  // 1. Initial Load & Auth Check
  useEffect(() => {
    const userStr = localStorage.getItem('ncc_user');
    const token = localStorage.getItem('ncc_token');
    
    if (!token || !userStr) {
      navigate('/login');
      return;
    }
    
    const parsedUser = JSON.parse(userStr);
    if (parsedUser.role !== 'admin') {
      navigate('/login');
      return;
    }
    
    setAdminUser(parsedUser);
    loadAllData();
  }, [navigate]);

  const loadAllData = async () => {
    setLoading(true);
    setError('');
    try {
      const statsRes = await api.get('/admin/stats');
      if (statsRes.success) setStats(statsRes.stats);

      const cadetsRes = await api.get('/cadets');
      if (cadetsRes.success) setCadets(cadetsRes.cadets);

      const sessionsRes = await api.get('/attendance/sessions');
      if (sessionsRes.success) setSessions(sessionsRes.sessions);

      const activeSessionRes = await api.get('/attendance/session/active');
      if (activeSessionRes.success) setActiveSession(activeSessionRes.session);

      const leavesRes = await api.get('/leaves/all');
      if (leavesRes.success) setLeaves(leavesRes.leaves);

      const dutiesRes = await api.get('/duties/all');
      if (dutiesRes.success) setDuties(dutiesRes.duties);

      const campsRes = await api.get('/camps/all');
      if (campsRes.success) setCamps(campsRes.camps);

      const noticesRes = await api.get('/notices/all');
      if (noticesRes.success) setNotices(noticesRes.notices);

      const auditRes = await api.get('/audit');
      if (auditRes.success) setAuditLogs(auditRes.logs);

      const smsRes = await api.get('/admin/sms-logs');
      if (smsRes.success) setSmsLogs(smsRes.logs);

      const contactMessagesRes = await api.get('/admin/contact-messages');
      if (contactMessagesRes.success) setContactMessages(contactMessagesRes.messages);
    } catch (err) {
      setError('Error loading portal data: ' + err.message);
    } finally {
      setLoading(false);
    }
  };

  const handleLogout = () => {
    localStorage.removeItem('ncc_token');
    localStorage.removeItem('ncc_user');
    navigate('/login');
  };

  // 2. Action Handlers

  // Start Session
  const handleStartSession = async (e) => {
    e.preventDefault();
    if (!sessionTitle) return;
    setActionLoading(true);
    try {
      const res = await api.post('/attendance/session', { title: sessionTitle, type: sessionType });
      if (res.success) {
        setSuccess('Attendance Session started!');
        setSessionTitle('');
        loadAllData();
      }
    } catch (err) {
      setError(err.message);
    } finally {
      setActionLoading(false);
    }
  };

  // Close Session
  const handleCloseSession = async (sessionId) => {
    setActionLoading(true);
    try {
      const res = await api.post(`/attendance/session/${sessionId}/close`);
      if (res.success) {
        setSuccess(res.message);
        setConfirmCloseSessionId(null);
        loadAllData();
        setSelectedSessionId('');
      }
    } catch (err) {
      setError(err.message);
    } finally {
      setActionLoading(false);
    }
  };

  // View Session Report
  const viewSessionReport = async (sessionId) => {
    setSelectedSessionId(sessionId);
    try {
      const res = await api.get(`/attendance/session/${sessionId}/report`);
      if (res.success) {
        setSessionReport(res.report);
      }
    } catch (err) {
      setError('Could not load session report: ' + err.message);
    }
  };

  // Approve Cadet
  const handleApproveCadet = async (cadetId) => {
    setActionLoading(true);
    try {
      const res = await api.put(`/cadets/${cadetId}/approve`);
      if (res.success) {
        setSuccess('Cadet approved successfully!');
        loadAllData();
      }
    } catch (err) {
      setError(err.message);
    } finally {
      setActionLoading(false);
    }
  };

  // Delete Cadet
  const handleDeleteCadet = async (cadetId) => {
    if (!window.confirm('Are you sure you want to permanently delete this cadet profile?')) return;
    setActionLoading(true);
    try {
      const res = await api.delete(`/cadets/${cadetId}`);
      if (res.success) {
        setSuccess('Cadet profile deleted!');
        loadAllData();
      }
    } catch (err) {
      setError(err.message);
    } finally {
      setActionLoading(false);
    }
  };

  const handleDeleteContactMessage = async (id) => {
    if (!window.confirm('Are you sure you want to delete this message?')) return;
    setActionLoading(true);
    try {
      const res = await api.delete(`/admin/contact-messages/${id}`);
      if (res.success) {
        setSuccess('Message deleted successfully!');
        loadAllData();
      }
    } catch (err) {
      setError(err.message);
    } finally {
      setActionLoading(false);
    }
  };

  // Update Leave Status
  const handleUpdateLeaveStatus = async (leaveId, status) => {
    setActionLoading(true);
    try {
      const res = await api.put(`/leaves/${leaveId}/status`, { status });
      if (res.success) {
        setSuccess(`Leave request ${status}!`);
        loadAllData();
      }
    } catch (err) {
      setError(err.message);
    } finally {
      setActionLoading(false);
    }
  };

  // Post Notice
  const handlePostNotice = async (e) => {
    e.preventDefault();
    setActionLoading(true);
    try {
      const form = new FormData();
      form.append('title', noticeTitle);
      form.append('description', noticeDesc);
      form.append('priority', noticePriority);
      if (noticeFile) {
        form.append('noticeAttachment', noticeFile);
      }

      const res = await api.post('/notices/post', form, true);
      if (res.success) {
        setSuccess('Notice posted successfully!');
        setNoticeTitle('');
        setNoticeDesc('');
        setNoticeFile(null);
        loadAllData();
      }
    } catch (err) {
      setError(err.message);
    } finally {
      setActionLoading(false);
    }
  };

  // Delete Notice
  const handleDeleteNotice = async (noticeId) => {
    if (!window.confirm('Are you sure you want to delete this notice?')) return;
    setActionLoading(true);
    try {
      const res = await api.delete(`/notices/${noticeId}`);
      if (res.success) {
        setSuccess('Notice deleted!');
        loadAllData();
      }
    } catch (err) {
      setError(err.message);
    } finally {
      setActionLoading(false);
    }
  };

  // Assign Duty
  const handleAssignDuty = async (e) => {
    e.preventDefault();
    if (dutyAssignedIds.length === 0) {
      setError('Please select at least one cadet');
      return;
    }
    setActionLoading(true);
    try {
      const payload = {
        title: dutyTitle,
        date: dutyDate,
        time: dutyTime,
        location: dutyLoc,
        instructions: dutyInst,
        assignedCadetIds: dutyAssignedIds
      };
      const res = await api.post('/duties/assign', payload);
      if (res.success) {
        setSuccess('Duty assigned successfully!');
        setDutyTitle('');
        setDutyLoc('');
        setDutyInst('');
        setDutyAssignedIds([]);
        loadAllData();
      }
    } catch (err) {
      setError(err.message);
    } finally {
      setActionLoading(false);
    }
  };

  // Update Duty Status
  const handleCompleteDuty = async (dutyId) => {
    setActionLoading(true);
    try {
      const res = await api.put(`/duties/${dutyId}/status`, { status: 'completed' });
      if (res.success) {
        setSuccess('Duty marked completed!');
        loadAllData();
      }
    } catch (err) {
      setError(err.message);
    } finally {
      setActionLoading(false);
    }
  };

  // Create Camp
  const handleCreateCamp = async (e) => {
    e.preventDefault();
    setActionLoading(true);
    try {
      const payload = {
        name: campName,
        type: campType,
        location: campLoc,
        startDate: campStart,
        endDate: campEnd,
        reportingTime: campReporting,
        instructions: campInst,
        kitList: campKit,
        requiredDocs: campDocs,
        selectedCadetIds: campAssignedIds
      };
      const res = await api.post('/camps/create', payload);
      if (res.success) {
        setSuccess('Camp scheduled successfully!');
        setCampName('');
        setCampLoc('');
        setCampInst('');
        setCampKit('');
        setCampDocs('');
        setCampAssignedIds([]);
        loadAllData();
      }
    } catch (err) {
      setError(err.message);
    } finally {
      setActionLoading(false);
    }
  };

  // Upload Camp Certificate
  const handleUploadCampCertificate = async (e, campId) => {
    e.preventDefault();
    if (!campCertificateCadetId || !campCertificateFile) {
      setError('Please select a cadet and select a file');
      return;
    }
    setActionLoading(true);
    try {
      const form = new FormData();
      form.append('cadetId', campCertificateCadetId);
      form.append('campCertificate', campCertificateFile);

      const res = await api.post(`/camps/${campId}/upload-certificate`, form, true);
      if (res.success) {
        setSuccess(res.message);
        setCampCertificateFile(null);
        setCampCertificateCadetId('');
        loadAllData();
      }
    } catch (err) {
      setError(err.message);
    } finally {
      setActionLoading(false);
    }
  };

  // Multi-select for duty assignment
  const toggleDutyCadetSelection = (id) => {
    if (dutyAssignedIds.includes(id)) {
      setDutyAssignedIds(dutyAssignedIds.filter(x => x !== id));
    } else {
      setDutyAssignedIds([...dutyAssignedIds, id]);
    }
  };

  // Multi-select for camp assignment
  const toggleCampCadetSelection = (id) => {
    if (campAssignedIds.includes(id)) {
      setCampAssignedIds(campAssignedIds.filter(x => x !== id));
    } else {
      setCampAssignedIds([...campAssignedIds, id]);
    }
  };

  // Export CSV
  const exportSessionReportCSV = () => {
    if (sessionReport.length === 0) return;
    const headers = ['Regimental Number', 'Full Name', 'Rank', 'SDS/SWS', 'Status', 'Timestamp', 'Device Info'];
    const rows = sessionReport.map(r => [
      r.regimentalNumber,
      r.fullName,
      r.rank,
      r.sdsSws,
      r.status,
      r.timestamp || '-',
      r.deviceInfo || '-'
    ]);

    const csvContent = "data:text/csv;charset=utf-8," 
      + [headers, ...rows].map(e => e.map(val => `"${val.replace(/"/g, '""')}"`).join(",")).join("\n");
    
    const encodedUri = encodeURI(csvContent);
    const link = document.createElement("a");
    link.setAttribute("href", encodedUri);
    link.setAttribute("download", `NCC_Attendance_${selectedSessionId}.csv`);
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  };

  // Print PDF View
  const printReport = () => {
    window.print();
  };

  // Filtered Cadets list
  const filteredCadetsList = cadets.filter(c => {
    const q = cadetSearch.toLowerCase();
    const matchSearch = c.fullName.toLowerCase().includes(q) || c.regimentalNumber.toLowerCase().includes(q);
    const matchSds = cadetSdsFilter ? c.sdsSws === cadetSdsFilter : true;
    const matchStatus = cadetStatusFilter ? c.status === cadetStatusFilter : true;
    return matchSearch && matchSds && matchStatus;
  });

  return (
    <div class="min-h-screen bg-[#F5F6F8] font-poppins flex flex-col lg:flex-row text-navy">
      
      {/* Sidebar Navigation */}
      <aside class="w-full lg:w-64 bg-navy text-white flex flex-col justify-between shrink-0 shadow-lg relative z-20">
        <div>
          {/* Logo Brand */}
          <div class="px-6 py-6 border-b border-white/5 flex items-center space-x-3">
            <img src="/ncc-logo.png" alt="NCC Logo" class="h-9 w-auto object-contain" />
            <div>
              <h2 class="text-sm font-bold font-rajdhani uppercase tracking-wider leading-none">
                AIT PUNE
              </h2>
              <span class="text-xxs text-gray-400 font-inter">NCC Portal Admin</span>
            </div>
          </div>

          {/* Navigation Links */}
          <nav class="p-4 space-y-1.5 font-inter text-xs font-semibold">
            <button 
              onClick={() => { setActiveTab('overview'); setError(''); setSuccess(''); }}
              class={`w-full flex items-center space-x-3 px-4 py-3 rounded-lg transition-all cursor-pointer ${activeTab === 'overview' ? 'bg-ncc-red text-white' : 'text-gray-300 hover:bg-white/5 hover:text-white'}`}
            >
              <LayoutDashboard size={16} />
              <span>Dashboard Overview</span>
            </button>
            
            <button 
              onClick={() => { setActiveTab('cadets'); setError(''); setSuccess(''); }}
              class={`w-full flex items-center space-x-3 px-4 py-3 rounded-lg transition-all cursor-pointer ${activeTab === 'cadets' ? 'bg-ncc-red text-white' : 'text-gray-300 hover:bg-white/5 hover:text-white'}`}
            >
              <Users size={16} />
              <span>Cadet Database</span>
            </button>

            <button 
              onClick={() => { setActiveTab('attendance'); setError(''); setSuccess(''); }}
              class={`w-full flex items-center space-x-3 px-4 py-3 rounded-lg transition-all cursor-pointer ${activeTab === 'attendance' ? 'bg-ncc-red text-white' : 'text-gray-300 hover:bg-white/5 hover:text-white'}`}
            >
              <Calendar size={16} />
              <span>Parade Attendance</span>
            </button>

            <button 
              onClick={() => { setActiveTab('leaves'); setError(''); setSuccess(''); }}
              class={`w-full flex items-center space-x-3 px-4 py-3 rounded-lg transition-all cursor-pointer ${activeTab === 'leaves' ? 'bg-ncc-red text-white' : 'text-gray-300 hover:bg-white/5 hover:text-white'}`}
            >
              <FileText size={16} />
              <span>Leave Applications</span>
              {leaves.filter(l => l.status === 'pending').length > 0 && (
                <span class="bg-gold text-navy text-xxs font-bold px-1.5 py-0.5 rounded-full ml-auto">
                  {leaves.filter(l => l.status === 'pending').length}
                </span>
              )}
            </button>

            <button 
              onClick={() => { setActiveTab('duties'); setError(''); setSuccess(''); }}
              class={`w-full flex items-center space-x-3 px-4 py-3 rounded-lg transition-all cursor-pointer ${activeTab === 'duties' ? 'bg-ncc-red text-white' : 'text-gray-300 hover:bg-white/5 hover:text-white'}`}
            >
              <CheckSquare size={16} />
              <span>Duty Assignments</span>
            </button>

            <button 
              onClick={() => { setActiveTab('camps'); setError(''); setSuccess(''); }}
              class={`w-full flex items-center space-x-3 px-4 py-3 rounded-lg transition-all cursor-pointer ${activeTab === 'camps' ? 'bg-ncc-red text-white' : 'text-gray-300 hover:bg-white/5 hover:text-white'}`}
            >
              <Calendar size={16} />
              <span>Camp Records</span>
            </button>

            <button 
              onClick={() => { setActiveTab('notices'); setError(''); setSuccess(''); }}
              class={`w-full flex items-center space-x-3 px-4 py-3 rounded-lg transition-all cursor-pointer ${activeTab === 'notices' ? 'bg-ncc-red text-white' : 'text-gray-300 hover:bg-white/5 hover:text-white'}`}
            >
              <Bell size={16} />
              <span>Notice Board</span>
            </button>

            <button 
              onClick={() => { setActiveTab('audit'); setError(''); setSuccess(''); }}
              class={`w-full flex items-center space-x-3 px-4 py-3 rounded-lg transition-all cursor-pointer ${activeTab === 'audit' ? 'bg-ncc-red text-white' : 'text-gray-300 hover:bg-white/5 hover:text-white'}`}
            >
              <Shield size={16} />
              <span>Security & Audit Logs</span>
              {auditLogs.filter(log => log.isSuspicious).length > 0 && (
                <span class="bg-ncc-red text-white text-xxs font-bold px-1.5 py-0.5 rounded ml-auto flex items-center space-x-0.5 animate-pulse">
                  <AlertTriangle size={10} />
                  <span>SUSP</span>
                </span>
              )}
            </button>

            <button 
              onClick={() => { setActiveTab('smsLogs'); setError(''); setSuccess(''); }}
              class={`w-full flex items-center space-x-3 px-4 py-3 rounded-lg transition-all cursor-pointer ${activeTab === 'smsLogs' ? 'bg-ncc-red text-white' : 'text-gray-300 hover:bg-white/5 hover:text-white'}`}
            >
              <Mail size={16} />
              <span>Outbound SMS Logs</span>
            </button>

            <button 
              onClick={() => { setActiveTab('contactMessages'); setError(''); setSuccess(''); }}
              class={`w-full flex items-center space-x-3 px-4 py-3 rounded-lg transition-all cursor-pointer ${activeTab === 'contactMessages' ? 'bg-ncc-red text-white' : 'text-gray-300 hover:bg-white/5 hover:text-white'}`}
            >
              <Mail size={16} />
              <span>Inbound Messages</span>
            </button>
          </nav>
        </div>

        {/* Profile Card & Logout */}
        <div class="p-4 border-t border-white/5 bg-navy/40 text-xs font-inter">
          <div class="flex items-center space-x-3 mb-4">
            <div class="h-9 w-9 bg-gold/20 border border-gold/40 text-gold rounded-full flex items-center justify-center font-bold">
              CO
            </div>
            <div>
              <p class="font-bold text-gray-200">{adminUser?.fullName || 'Commanding Officer'}</p>
              <p class="text-xxs text-gray-400">ncc@aitpune.edu.in</p>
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

      {/* Main Workspace (Tabs Router Container) */}
      <main class="flex-1 p-6 lg:p-10 max-h-screen overflow-y-auto print:p-0 print:overflow-visible">
        
        {/* Top Header */}
        <header class="flex flex-col sm:flex-row items-start sm:items-center justify-between border-b border-gray-200 pb-5 mb-8 print:hidden">
          <div>
            <h1 class="text-2xl font-bold font-rajdhani uppercase text-navy">
              NCC Commanding Control Workspace
            </h1>
            <p class="text-xs text-gray-500 font-inter mt-1">
              Welcome back, Commanding Officer. Manage parade assemblies, verify face metrics, and review leave requests.
            </p>
          </div>
          
          <button 
            onClick={loadAllData}
            class="mt-4 sm:mt-0 px-4 py-2 border border-gray-200 hover:border-gold hover:text-gold bg-white text-navy font-semibold text-xs rounded-lg shadow-sm transition-all cursor-pointer font-inter"
          >
            Refresh System Data
          </button>
        </header>

        {/* Notification Banners */}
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

        {/* Global Loading overlay */}
        {loading && (
          <div class="py-24 flex flex-col items-center justify-center space-y-4 print:hidden">
            <Loader size={48} class="animate-spin text-gold" />
            <p class="text-xs font-bold text-navy uppercase tracking-wider animate-pulse">Syncing Control Database...</p>
          </div>
        )}

        {!loading && (
          <div class="font-inter">
            
            {/* TABS SELECTOR */}

            {/* TAB 1: OVERVIEW */}
            {activeTab === 'overview' && (
              <div class="space-y-8">
                {/* Stats cards Grid */}
                <div class="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-6">
                  {/* Card 1 */}
                  <div class="p-6 bg-white border border-gray-100 rounded-2xl shadow-sm flex items-center justify-between">
                    <div>
                      <span class="text-xxs text-gray-500 font-bold uppercase tracking-wider">Total Enrolled Cadets</span>
                      <h3 class="text-2xl font-bold font-rajdhani text-navy mt-1">{stats?.totalCadets || 0}</h3>
                      <div class="flex items-center space-x-1 text-xxs text-green-600 font-semibold mt-2">
                        <UserCheck size={12} />
                        <span>Active Approved Unit</span>
                      </div>
                    </div>
                    <div class="bg-navy/5 text-navy p-3.5 rounded-xl">
                      <Users size={24} />
                    </div>
                  </div>

                  {/* Card 2 */}
                  <div class="p-6 bg-white border border-gray-100 rounded-2xl shadow-sm flex items-center justify-between">
                    <div>
                      <span class="text-xxs text-gray-500 font-bold uppercase tracking-wider">Attendance Rate</span>
                      <h3 class="text-2xl font-bold font-rajdhani text-navy mt-1">{stats?.overallAttendanceRate || '100.0'}%</h3>
                      <div class="flex items-center space-x-1 text-xxs text-ncc-red font-semibold mt-2">
                        <TrendingUp size={12} />
                        <span>Parades & Camps</span>
                      </div>
                    </div>
                    <div class="bg-ncc-red/5 text-ncc-red p-3.5 rounded-xl">
                      <Award size={24} />
                    </div>
                  </div>

                  {/* Card 3 */}
                  <div class="p-6 bg-white border border-gray-100 rounded-2xl shadow-sm flex items-center justify-between">
                    <div>
                      <span class="text-xxs text-gray-500 font-bold uppercase tracking-wider">Pending Approvals</span>
                      <h3 class="text-2xl font-bold font-rajdhani text-navy mt-1">{stats?.pendingCadets || 0}</h3>
                      <div class="flex items-center space-x-1 text-xxs text-gold font-semibold mt-2">
                        <UserPlus size={12} />
                        <span>Registration Requests</span>
                      </div>
                    </div>
                    <div class="bg-gold/10 text-gold p-3.5 rounded-xl">
                      <Users size={24} />
                    </div>
                  </div>

                  {/* Card 4 */}
                  <div class="p-6 bg-white border border-gray-100 rounded-2xl shadow-sm flex items-center justify-between">
                    <div>
                      <span class="text-xxs text-gray-500 font-bold uppercase tracking-wider">Pending Leaves</span>
                      <h3 class="text-2xl font-bold font-rajdhani text-navy mt-1">{stats?.pendingLeaves || 0}</h3>
                      <div class="flex items-center space-x-1 text-xxs text-blue-600 font-semibold mt-2">
                        <FileText size={12} />
                        <span>Awaiting Authorization</span>
                      </div>
                    </div>
                    <div class="bg-blue-50 text-blue-600 p-3.5 rounded-xl">
                      <FileText size={24} />
                    </div>
                  </div>
                </div>

                {/* Second Row: Latest Session and SDS stats */}
                <div class="grid grid-cols-1 lg:grid-cols-12 gap-8">
                  {/* Latest session snapshot (8 cols) */}
                  <div class="lg:col-span-8 bg-white p-6 rounded-2xl border border-gray-100 shadow-sm flex flex-col justify-between">
                    <div>
                      <h3 class="text-sm font-bold font-rajdhani uppercase text-navy border-b border-gray-100 pb-3 mb-4">
                        Latest Closed Session Attendance Snapshot
                      </h3>
                      
                      {stats?.latestSessionSnapshot ? (
                        <div class="space-y-6">
                          <div class="flex justify-between items-center bg-[#F5F6F8] p-4 rounded-xl">
                            <div>
                              <h4 class="font-bold text-navy text-xs uppercase">{stats.latestSessionSnapshot.title}</h4>
                              <p class="text-xxs text-gray-500 mt-1">Conducted on {stats.latestSessionSnapshot.date}</p>
                            </div>
                            <span class="bg-navy text-white text-xxs font-bold px-2 py-0.5 rounded font-inter">CLOSED</span>
                          </div>

                          <div class="grid grid-cols-3 gap-4 text-center font-rajdhani">
                            <div class="bg-green-50 border border-green-100 p-4 rounded-xl">
                              <span class="text-2xl font-bold text-green-700">{stats.latestSessionSnapshot.present}</span>
                              <p class="text-xxs text-gray-500 font-inter uppercase mt-1">Present</p>
                            </div>
                            <div class="bg-red-50 border border-red-100 p-4 rounded-xl">
                              <span class="text-2xl font-bold text-ncc-red">{stats.latestSessionSnapshot.absent}</span>
                              <p class="text-xxs text-gray-500 font-inter uppercase mt-1">Absent</p>
                            </div>
                            <div class="bg-blue-50 border border-blue-100 p-4 rounded-xl">
                              <span class="text-2xl font-bold text-blue-700">{stats.latestSessionSnapshot.leave}</span>
                              <p class="text-xxs text-gray-500 font-inter uppercase mt-1">On Leave</p>
                            </div>
                          </div>
                        </div>
                      ) : (
                        <div class="py-12 text-center text-gray-400 italic text-xs">
                          No closed parade session statistics available yet. Start an attendance session to begin logs.
                        </div>
                      )}
                    </div>
                  </div>

                  {/* SDS / SWS division (4 cols) */}
                  <div class="lg:col-span-4 bg-white p-6 rounded-2xl border border-gray-100 shadow-sm flex flex-col justify-between">
                    <div>
                      <h3 class="text-sm font-bold font-rajdhani uppercase text-navy border-b border-gray-100 pb-3 mb-4">
                        Unit Demographics
                      </h3>
                      <div class="space-y-4 pt-2">
                        {/* SDS */}
                        <div>
                          <div class="flex justify-between text-xs font-bold text-navy uppercase mb-1">
                            <span>SDS (Army Boys Squad)</span>
                            <span>{stats?.sdsCount || 0} Cadets</span>
                          </div>
                          <div class="w-full bg-gray-100 h-2.5 rounded-full overflow-hidden">
                            <div 
                              class="bg-navy h-full transition-all" 
                              style={{ width: `${stats?.totalCadets > 0 ? (stats.sdsCount / stats.totalCadets) * 100 : 50}%` }}
                            ></div>
                          </div>
                        </div>

                        {/* SWS */}
                        <div>
                          <div class="flex justify-between text-xs font-bold text-navy uppercase mb-1">
                            <span>SWS (Army Girls Squad)</span>
                            <span>{stats?.swsCount || 0} Cadets</span>
                          </div>
                          <div class="w-full bg-gray-100 h-2.5 rounded-full overflow-hidden">
                            <div 
                              class="bg-ncc-red h-full transition-all" 
                              style={{ width: `${stats?.totalCadets > 0 ? (stats.swsCount / stats.totalCadets) * 100 : 50}%` }}
                            ></div>
                          </div>
                        </div>
                      </div>
                    </div>

                    <div class="border-t border-gray-100 pt-4 mt-6 text-center text-xxs text-gray-400 leading-normal">
                      Gender division conforms to the official SDS (Senior Division) and SWS (Senior Wing) classification schemas.
                    </div>
                  </div>
                </div>
              </div>
            )}

            {/* TAB 2: CADETS */}
            {activeTab === 'cadets' && (
              <div class="space-y-6">
                
                {/* Filters Row */}
                <div class="bg-white p-4 rounded-xl border border-gray-100 shadow-sm flex flex-col md:flex-row items-center justify-between gap-4 font-inter text-xs">
                  <div class="relative w-full md:w-80">
                    <span class="absolute inset-y-0 left-0 pl-3 flex items-center text-gray-400">
                      <Search size={14} />
                    </span>
                    <input 
                      type="text" 
                      placeholder="Search Name or Regimental Number..." 
                      value={cadetSearch}
                      onChange={(e) => setCadetSearch(e.target.value)}
                      class="w-full pl-9 pr-4 py-2 border border-gray-200 rounded-lg bg-[#F8F9FA] focus:outline-none focus:border-gold"
                    />
                  </div>

                  <div class="flex items-center space-x-2 w-full md:w-auto">
                    <select 
                      value={cadetSdsFilter} 
                      onChange={(e) => setCadetSdsFilter(e.target.value)}
                      class="px-3 py-2 border border-gray-200 rounded-lg bg-white focus:outline-none"
                    >
                      <option value="">All Squads (SDS/SWS)</option>
                      <option value="SDS">SDS (Army Boys)</option>
                      <option value="SWS">SWS (Army Girls)</option>
                    </select>

                    <select 
                      value={cadetStatusFilter} 
                      onChange={(e) => setCadetStatusFilter(e.target.value)}
                      class="px-3 py-2 border border-gray-200 rounded-lg bg-white focus:outline-none"
                    >
                      <option value="">All Status</option>
                      <option value="approved">Approved</option>
                      <option value="pending">Pending Approval</option>
                    </select>
                  </div>
                </div>

                {/* Cadet Grid List */}
                {filteredCadetsList.length === 0 ? (
                  <div class="bg-white p-12 rounded-2xl border border-gray-100 text-center shadow-sm">
                    <Users class="mx-auto text-gray-300 mb-4" size={40} />
                    <p class="text-sm font-bold text-gray-400">No cadets found matching criteria.</p>
                  </div>
                ) : (
                  <div class="bg-white rounded-2xl border border-gray-100 shadow-sm overflow-hidden">
                    <table class="w-full text-left border-collapse text-xs">
                      <thead class="bg-[#F8F9FA] border-b border-gray-100 font-bold uppercase text-navy font-rajdhani">
                        <tr>
                          <th class="p-4">Photo</th>
                          <th class="p-4">Regimental No. / Name</th>
                          <th class="p-4">Rank / Year</th>
                          <th class="p-4">Squad</th>
                          <th class="p-4">Contact</th>
                          <th class="p-4">Status</th>
                          <th class="p-4 text-center">Actions</th>
                        </tr>
                      </thead>
                      <tbody class="divide-y divide-gray-100 font-inter">
                        {filteredCadetsList.map(cadet => (
                          <tr key={cadet.id} class="hover:bg-gray-50/50 transition-colors">
                            <td class="p-4">
                              {cadet.profilePhoto ? (
                                <img 
                                  src={`${BACKEND_URL}${cadet.profilePhoto}`} 
                                  alt="Cadet Profile"
                                  class="h-10 w-10 rounded-full object-cover border border-gray-200"
                                />
                              ) : (
                                <div class="h-10 w-10 rounded-full bg-navy/5 border border-gray-200 text-navy flex items-center justify-center font-bold">
                                  {cadet.fullName.charAt(0)}
                                </div>
                              )}
                            </td>
                            <td class="p-4">
                              <p class="font-bold text-navy uppercase text-xxs tracking-wider">{cadet.regimentalNumber}</p>
                              <p class="text-xs font-semibold text-gray-700 mt-0.5">{cadet.fullName}</p>
                            </td>
                            <td class="p-4">
                              <p class="font-semibold text-navy">{cadet.rank}</p>
                              <p class="text-xxs text-gray-500 mt-0.5">{formatBranchAndYear(cadet.branch, cadet.year)}</p>
                            </td>
                            <td class="p-4 font-semibold">{cadet.sdsSws}</td>
                            <td class="p-4">
                              <p class="text-xxs text-gray-600">{cadet.email}</p>
                              <p class="text-xxs text-gray-400 mt-0.5">{cadet.mobileNumber}</p>
                            </td>
                            <td class="p-4">
                              <span class={`px-2 py-0.5 rounded text-xxs font-bold uppercase ${
                                cadet.status === 'approved' ? 'bg-green-100 text-green-700' : 'bg-gold/15 text-[#aa7a18]'
                              }`}>
                                {cadet.status}
                              </span>
                            </td>
                            <td class="p-4">
                              <div class="flex items-center justify-center space-x-2">
                                {cadet.status === 'pending' && (
                                  <button
                                    onClick={() => handleApproveCadet(cadet.id)}
                                    disabled={actionLoading}
                                    class="px-2 py-1 bg-green-600 hover:bg-green-700 text-white rounded text-xxs font-bold uppercase transition-all cursor-pointer"
                                  >
                                    Approve
                                  </button>
                                )}
                                <button
                                  onClick={() => handleDeleteCadet(cadet.id)}
                                  disabled={actionLoading}
                                  class="p-1.5 text-ncc-red hover:bg-red-50 rounded transition-all cursor-pointer"
                                  title="Delete Profile"
                                >
                                  <Trash2 size={14} />
                                </button>
                              </div>
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}
              </div>
            )}

            {/* TAB 3: ATTENDANCE */}
            {activeTab === 'attendance' && (
              <div class="space-y-8">
                
                {/* Top session controls panel */}
                <div class="grid grid-cols-1 lg:grid-cols-12 gap-8">
                  {/* Start New Session Form (5 cols) */}
                  <div class="lg:col-span-5 bg-white p-6 rounded-2xl border border-gray-100 shadow-sm print:hidden">
                    <h3 class="text-sm font-bold font-rajdhani uppercase text-navy border-b border-gray-100 pb-3 mb-4">
                      Start Parade Attendance Session
                    </h3>
                    
                    {activeSession ? (
                      <div class="p-5 rounded-xl bg-orange-50 border border-orange-100 space-y-4">
                        <div>
                          <div class="flex items-center space-x-1.5 text-orange-800 font-bold text-xs uppercase mb-1">
                            <span class="h-2.5 w-2.5 rounded-full bg-ncc-red animate-ping inline-block"></span>
                            <span>Active Parade Session Run</span>
                          </div>
                          <h4 class="font-bold text-navy text-sm mt-2">{activeSession.title}</h4>
                          <p class="text-xxs text-gray-500 mt-1">Started on {activeSession.date} ({activeSession.type})</p>
                        </div>
                        {confirmCloseSessionId === activeSession.id ? (
                          <div class="space-y-2 bg-white p-3 rounded-lg border border-orange-200">
                            <p class="text-xxs font-bold text-orange-850 uppercase leading-snug">
                              Confirm: Remaining cadets will be marked Absent. Proceed?
                            </p>
                            <div class="grid grid-cols-2 gap-2 pt-1">
                              <button
                                onClick={() => handleCloseSession(activeSession.id)}
                                disabled={actionLoading}
                                class="py-1.5 bg-ncc-red hover:bg-[#a00f1a] text-white font-bold text-xxs uppercase rounded cursor-pointer transition-all"
                              >
                                Yes, Close
                              </button>
                              <button
                                onClick={() => setConfirmCloseSessionId(null)}
                                class="py-1.5 bg-gray-200 hover:bg-gray-300 text-navy font-bold text-xxs uppercase rounded cursor-pointer transition-all"
                              >
                                Cancel
                              </button>
                            </div>
                          </div>
                        ) : (
                          <button
                            onClick={() => setConfirmCloseSessionId(activeSession.id)}
                            disabled={actionLoading}
                            class="w-full py-2 bg-ncc-red hover:bg-[#a00f1a] text-white font-bold text-xxs uppercase rounded-lg shadow transition-all cursor-pointer"
                          >
                            Close Session & Auto-Mark Absentees
                          </button>
                        )}
                      </div>
                    ) : (
                      <form onSubmit={handleStartSession} class="space-y-4 text-xs text-navy font-inter">
                        <div>
                          <label class="block font-bold uppercase mb-1">Session Title / Topic</label>
                          <input 
                            type="text" 
                            placeholder="e.g. Weekly Drill & Parade Assembly" 
                            value={sessionTitle}
                            onChange={(e) => setSessionTitle(e.target.value)}
                            class="w-full px-3 py-2 border border-gray-200 rounded-lg bg-[#F8F9FA] focus:outline-none focus:border-gold"
                            required
                          />
                        </div>
                        <div>
                          <label class="block font-bold uppercase mb-1">Session Type</label>
                          <select 
                            value={sessionType} 
                            onChange={(e) => setSessionType(e.target.value)}
                            class="w-full px-3 py-2 border border-gray-200 rounded-lg bg-[#F8F9FA] focus:outline-none focus:border-gold"
                          >
                            <option value="Daily Parade">Daily Parade</option>
                            <option value="Academic Parade">Academic Parade</option>
                            <option value="Camp">Camp Parade</option>
                            <option value="Special Duty">Special Duty assembly</option>
                          </select>
                        </div>
                        <button
                          type="submit"
                          disabled={actionLoading}
                          class="w-full py-2.5 bg-navy hover:bg-gold text-white font-bold text-xxs uppercase rounded-lg shadow-md transition-all cursor-pointer"
                        >
                          Start Live Scanning Session
                        </button>
                      </form>
                    )}
                  </div>

                  {/* List of Previous Sessions (7 cols) */}
                  <div class="lg:col-span-7 bg-white p-6 rounded-2xl border border-gray-100 shadow-sm print:hidden">
                    <h3 class="text-sm font-bold font-rajdhani uppercase text-navy border-b border-gray-100 pb-3 mb-4">
                      Conducted Attendance Sessions
                    </h3>

                    {sessions.length === 0 ? (
                      <div class="py-12 text-center text-gray-400 italic text-xs">No previous parade logs.</div>
                    ) : (
                      <div class="max-h-60 overflow-y-auto space-y-3 pr-2">
                        {sessions.map(s => (
                          <div 
                            key={s.id} 
                            onClick={() => viewSessionReport(s.id)}
                            class={`p-3 border rounded-xl flex items-center justify-between cursor-pointer transition-all ${
                              selectedSessionId === s.id 
                                ? 'bg-navy/5 border-navy/30' 
                                : 'bg-[#F8F9FA] border-gray-100 hover:border-gray-300'
                            }`}
                          >
                            <div>
                              <h4 class="font-bold text-navy text-xs uppercase">{s.title}</h4>
                              <p class="text-xxs text-gray-500 mt-1">{s.date} • {s.type}</p>
                            </div>
                            <div class="flex items-center space-x-2">
                              <span class={`text-xxs px-2 py-0.5 rounded font-bold uppercase ${
                                s.status === 'active' ? 'bg-orange-100 text-orange-700 animate-pulse' : 'bg-gray-200 text-gray-600'
                              }`}>
                                {s.status}
                              </span>
                              <ChevronRight size={14} class="text-gray-400" />
                            </div>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                </div>

                {/* Section to render report for selected session */}
                {selectedSessionId && (
                  <div class="bg-white p-6 rounded-2xl border border-gray-100 shadow-sm print:border-none print:shadow-none space-y-6">
                    <div class="flex flex-col sm:flex-row items-start sm:items-center justify-between border-b border-gray-100 pb-4 print:hidden">
                      <div>
                        <h3 class="text-sm font-bold font-rajdhani uppercase text-navy">
                          Detailed Attendance Roster Report
                        </h3>
                        <p class="text-xxs text-gray-500 mt-1">Reviewing logs for session ID: {selectedSessionId}</p>
                      </div>
                      <div class="flex items-center space-x-2 mt-4 sm:mt-0">
                        <button
                          onClick={exportSessionReportCSV}
                          class="px-3 py-1.5 border border-gray-200 hover:border-navy text-navy font-semibold text-xxs rounded-lg flex items-center space-x-1 cursor-pointer transition-all shadow-sm"
                        >
                          <Download size={12} />
                          <span>Export Excel</span>
                        </button>
                        <button
                          onClick={printReport}
                          class="px-3 py-1.5 bg-navy hover:bg-gold text-white font-semibold text-xxs rounded-lg flex items-center space-x-1 cursor-pointer transition-all shadow"
                        >
                          <FileText size={12} />
                          <span>Print PDF</span>
                        </button>
                      </div>
                    </div>

                    {/* Report Stats Summary */}
                    <div class="grid grid-cols-3 gap-4 text-center max-w-md mx-auto font-rajdhani print:max-w-none print:mx-0">
                      <div class="border border-green-200 bg-green-50/50 p-3 rounded-xl">
                        <span class="text-xl font-bold text-green-700">
                          {sessionReport.filter(r => r.status === 'Present').length}
                        </span>
                        <p class="text-xxs text-gray-500 font-inter uppercase mt-0.5">Present</p>
                      </div>
                      <div class="border border-red-200 bg-red-50/50 p-3 rounded-xl">
                        <span class="text-xl font-bold text-ncc-red">
                          {sessionReport.filter(r => r.status === 'Absent').length}
                        </span>
                        <p class="text-xxs text-gray-500 font-inter uppercase mt-0.5">Absent</p>
                      </div>
                      <div class="border border-blue-200 bg-blue-50/50 p-3 rounded-xl">
                        <span class="text-xl font-bold text-blue-700">
                          {sessionReport.filter(r => r.status === 'Leave').length}
                        </span>
                        <p class="text-xxs text-gray-500 font-inter uppercase mt-0.5">Leave</p>
                      </div>
                    </div>

                    {/* Table View */}
                    <div class="overflow-x-auto rounded-xl border border-gray-100">
                      <table class="w-full text-left text-xs border-collapse">
                        <thead class="bg-[#F8F9FA] border-b border-gray-100 font-bold uppercase text-navy font-rajdhani">
                          <tr>
                            <th class="p-3">Regimental Number</th>
                            <th class="p-3">Name</th>
                            <th class="p-3">Squad (SDS/SWS)</th>
                            <th class="p-3">Status</th>
                            <th class="p-3">Time Marked</th>
                            <th class="p-3">Verification Details</th>
                          </tr>
                        </thead>
                        <tbody class="divide-y divide-gray-100 font-inter">
                          {sessionReport.map(r => (
                            <tr key={r.cadetId} class="hover:bg-gray-50/20">
                              <td class="p-3 font-bold uppercase text-navy text-xxs tracking-wider">{r.regimentalNumber}</td>
                              <td class="p-3 font-semibold text-gray-700">{r.fullName}</td>
                              <td class="p-3">{r.sdsSws}</td>
                              <td class="p-3">
                                <span class={`px-2 py-0.5 rounded text-xxs font-bold uppercase ${
                                  r.status === 'Present' ? 'bg-green-100 text-green-700' :
                                  r.status === 'Leave' ? 'bg-blue-100 text-blue-700' : 'bg-red-100 text-ncc-red'
                                }`}>
                                  {r.status}
                                </span>
                              </td>
                              <td class="p-3 text-xxs text-gray-500">
                                {r.timestamp ? new Date(r.timestamp).toLocaleTimeString() : '-'}
                              </td>
                              <td class="p-3 text-xxs text-gray-400 italic">
                                {r.deviceInfo || '-'}
                              </td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  </div>
                )}
              </div>
            )}

            {/* TAB 4: LEAVES */}
            {activeTab === 'leaves' && (
              <div class="space-y-6">
                <h3 class="text-sm font-bold font-rajdhani uppercase text-navy border-b border-gray-100 pb-3 mb-4">
                  Cadet Leave Request Review Panel
                </h3>

                {leaves.length === 0 ? (
                  <div class="bg-white p-12 rounded-2xl border border-gray-100 text-center shadow-sm">
                    <FileText class="mx-auto text-gray-300 mb-4" size={40} />
                    <p class="text-sm font-bold text-gray-400">No leave requests logged in database.</p>
                  </div>
                ) : (
                  <div class="bg-white rounded-2xl border border-gray-100 shadow-sm overflow-hidden">
                    <table class="w-full text-left text-xs border-collapse">
                      <thead class="bg-[#F8F9FA] border-b border-gray-100 font-bold uppercase text-navy font-rajdhani">
                        <tr>
                          <th class="p-4">Regimental No / Name</th>
                          <th class="p-4">Squad</th>
                          <th class="p-4">Leave Duration</th>
                          <th class="p-4">Reason Details</th>
                          <th class="p-4">Document Attachment</th>
                          <th class="p-4">Status</th>
                          <th class="p-4 text-center">Approve/Reject</th>
                        </tr>
                      </thead>
                      <tbody class="divide-y divide-gray-100 font-inter">
                        {leaves.map(l => (
                          <tr key={l.id} class="hover:bg-gray-50/50">
                            <td class="p-4">
                              <p class="font-bold text-navy uppercase text-xxs tracking-wider">{l.regimentalNumber}</p>
                              <p class="text-xs font-semibold text-gray-700 mt-0.5">{l.cadetName}</p>
                            </td>
                            <td class="p-4 font-semibold">{l.sdsSws}</td>
                            <td class="p-4">
                              <p class="font-semibold text-gray-700">{l.fromDate} to {l.toDate}</p>
                            </td>
                            <td class="p-4 max-w-xs leading-relaxed text-gray-500 font-inter text-xxs">
                              {l.reason}
                            </td>
                            <td class="p-4">
                              {l.documentUrl ? (
                                <a 
                                  href={`${BACKEND_URL}${l.documentUrl}`} 
                                  target="_blank" 
                                  rel="noreferrer"
                                  class="text-xxs font-bold text-gold hover:underline"
                                >
                                  View Supporting Doc
                                </a>
                              ) : (
                                <span class="text-xxs text-gray-400 italic">No document</span>
                              )}
                            </td>
                            <td class="p-4">
                              <span class={`px-2 py-0.5 rounded text-xxs font-bold uppercase ${
                                l.status === 'approved' ? 'bg-green-100 text-green-700' :
                                l.status === 'rejected' ? 'bg-red-100 text-ncc-red' : 'bg-gold/15 text-[#aa7713]'
                              }`}>
                                {l.status}
                              </span>
                            </td>
                            <td class="p-4">
                              {l.status === 'pending' ? (
                                <div class="flex items-center justify-center space-x-1.5">
                                  <button
                                    onClick={() => handleUpdateLeaveStatus(l.id, 'approved')}
                                    disabled={actionLoading}
                                    class="px-2 py-1 bg-green-600 hover:bg-green-700 text-white rounded text-xxs font-bold uppercase cursor-pointer"
                                  >
                                    Approve
                                  </button>
                                  <button
                                    onClick={() => handleUpdateLeaveStatus(l.id, 'rejected')}
                                    disabled={actionLoading}
                                    class="px-2 py-1 bg-ncc-red hover:bg-red-700 text-white rounded text-xxs font-bold uppercase cursor-pointer"
                                  >
                                    Reject
                                  </button>
                                </div>
                              ) : (
                                <span class="text-center block text-xxs text-gray-400 italic">Reviewed</span>
                              )}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}
              </div>
            )}

            {/* TAB 5: DUTIES */}
            {activeTab === 'duties' && (
              <div class="grid grid-cols-1 lg:grid-cols-12 gap-8">
                {/* Form to Assign Duty (5 cols) */}
                <div class="lg:col-span-5 bg-white p-6 rounded-2xl border border-gray-100 shadow-sm self-start">
                  <h3 class="text-sm font-bold font-rajdhani uppercase text-navy border-b border-gray-100 pb-3 mb-4">
                    Assign New Duty Task
                  </h3>
                  <form onSubmit={handleAssignDuty} class="space-y-4 text-xs text-navy font-inter">
                    <div>
                      <label class="block font-bold uppercase mb-1">Duty Title</label>
                      <input 
                        type="text" 
                        placeholder="e.g. Guard of Honor at Main Gate" 
                        value={dutyTitle}
                        onChange={(e) => setDutyTitle(e.target.value)}
                        class="w-full px-3 py-2 border border-gray-200 rounded-lg bg-[#F8F9FA] focus:outline-none focus:border-gold"
                        required
                      />
                    </div>
                    <div class="grid grid-cols-2 gap-4">
                      <div>
                        <label class="block font-bold uppercase mb-1">Date</label>
                        <input 
                          type="date" 
                          value={dutyDate}
                          onChange={(e) => setDutyDate(e.target.value)}
                          class="w-full px-3 py-2 border border-gray-200 rounded-lg bg-[#F8F9FA] focus:outline-none focus:border-gold"
                          required
                        />
                      </div>
                      <div>
                        <label class="block font-bold uppercase mb-1">Time</label>
                        <input 
                          type="time" 
                          value={dutyTime}
                          onChange={(e) => setDutyTime(e.target.value)}
                          class="w-full px-3 py-2 border border-gray-200 rounded-lg bg-[#F8F9FA] focus:outline-none focus:border-gold"
                          required
                        />
                      </div>
                    </div>
                    <div>
                      <label class="block font-bold uppercase mb-1">Location</label>
                      <input 
                        type="text" 
                        placeholder="e.g. College Campus Main Entrance" 
                        value={dutyLoc}
                        onChange={(e) => setDutyLoc(e.target.value)}
                        class="w-full px-3 py-2 border border-gray-200 rounded-lg bg-[#F8F9FA] focus:outline-none focus:border-gold"
                        required
                      />
                    </div>
                    <div>
                      <label class="block font-bold uppercase mb-1">Instructions / Kit details</label>
                      <textarea 
                        rows="2"
                        placeholder="Wear ceremonial uniforms, report 10 mins early..." 
                        value={dutyInst}
                        onChange={(e) => setDutyInst(e.target.value)}
                        class="w-full px-3 py-2 border border-gray-200 rounded-lg bg-[#F8F9FA] focus:outline-none focus:border-gold"
                      ></textarea>
                    </div>
                    <div>
                      <label class="block font-bold uppercase mb-1">Select Cadets (Check to assign)</label>
                      <div class="max-h-40 overflow-y-auto border border-gray-100 rounded-lg p-2 space-y-1 bg-[#F8F9FA]">
                        {cadets.filter(c => c.status === 'approved').map(c => (
                          <label key={c.id} class="flex items-center space-x-2 py-1 px-1.5 hover:bg-gray-100 rounded cursor-pointer text-xxs">
                            <input 
                              type="checkbox" 
                              checked={dutyAssignedIds.includes(c.id)}
                              onChange={() => toggleDutyCadetSelection(c.id)}
                              class="rounded border-gray-300 text-gold focus:ring-gold"
                            />
                            <span>{c.fullName} ({c.regimentalNumber})</span>
                          </label>
                        ))}
                      </div>
                    </div>
                    <button
                      type="submit"
                      disabled={actionLoading}
                      class="w-full py-2 bg-navy hover:bg-gold text-white font-bold text-xxs uppercase rounded-lg shadow-md cursor-pointer transition-all"
                    >
                      Issue Duty Assignment
                    </button>
                  </form>
                </div>

                {/* List of Active Assignments (7 cols) */}
                <div class="lg:col-span-7 bg-white p-6 rounded-2xl border border-gray-100 shadow-sm">
                  <h3 class="text-sm font-bold font-rajdhani uppercase text-navy border-b border-gray-100 pb-3 mb-4">
                    Active Duty Task Roster
                  </h3>

                  {duties.length === 0 ? (
                    <div class="py-12 text-center text-gray-400 italic text-xs">No duty rosters scheduled.</div>
                  ) : (
                    <div class="space-y-4 max-h-[500px] overflow-y-auto pr-2">
                      {duties.map(d => (
                        <div key={d.id} class="p-4 bg-[#F8F9FA] border border-gray-100 rounded-xl space-y-3">
                          <div class="flex items-start justify-between">
                            <div>
                              <h4 class="font-bold text-navy text-xs uppercase">{d.title}</h4>
                              <p class="text-xxs text-gray-500 mt-1">{d.date} at {d.time} • Location: {d.location}</p>
                            </div>
                            <span class={`px-2 py-0.5 rounded text-xxs font-bold uppercase ${
                              d.status === 'completed' ? 'bg-green-100 text-green-700' : 'bg-orange-100 text-orange-700'
                            }`}>
                              {d.status}
                            </span>
                          </div>
                          
                          {d.instructions && (
                            <p class="text-xxs text-gray-500 font-inter italic leading-normal p-2 bg-white rounded border border-gray-100">
                              {d.instructions}
                            </p>
                          )}

                          <div class="flex items-center justify-between pt-2">
                            <div class="flex flex-wrap gap-1 max-w-sm">
                              {d.assignedCadets.map(c => (
                                <span key={c.id} class="px-2 py-0.5 bg-navy/5 text-navy font-semibold text-xxs rounded">
                                  {c.fullName}
                                </span>
                              ))}
                            </div>

                            {d.status === 'pending' && (
                              <button
                                onClick={() => handleCompleteDuty(d.id)}
                                disabled={actionLoading}
                                class="px-2 py-1 bg-green-600 hover:bg-green-700 text-white rounded text-xxs font-bold uppercase cursor-pointer"
                              >
                                Mark Done
                              </button>
                            )}
                          </div>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              </div>
            )}

            {/* TAB 6: CAMPS */}
            {activeTab === 'camps' && (
              <div class="grid grid-cols-1 lg:grid-cols-12 gap-8">
                {/* Form to Schedule Camp (5 cols) */}
                <div class="lg:col-span-5 bg-white p-6 rounded-2xl border border-gray-100 shadow-sm self-start">
                  <h3 class="text-sm font-bold font-rajdhani uppercase text-navy border-b border-gray-100 pb-3 mb-4">
                    Schedule New Camp Record
                  </h3>
                  <form onSubmit={handleCreateCamp} class="space-y-4 text-xs text-navy font-inter">
                    <div>
                      <label class="block font-bold uppercase mb-1">Camp Name</label>
                      <input 
                        type="text" 
                        placeholder="e.g. Combined Annual Training Camp (CATC)" 
                        value={campName}
                        onChange={(e) => setCampName(e.target.value)}
                        class="w-full px-3 py-2 border border-gray-200 rounded-lg bg-[#F8F9FA] focus:outline-none focus:border-gold"
                        required
                      />
                    </div>
                    <div class="grid grid-cols-2 gap-4">
                      <div>
                        <label class="block font-bold uppercase mb-1">Camp Type</label>
                        <select 
                          value={campType} 
                          onChange={(e) => setCampType(e.target.value)}
                          class="w-full px-3 py-2 border border-gray-200 rounded-lg bg-[#F8F9FA] focus:outline-none focus:border-gold"
                        >
                          <option value="ATC">ATC</option>
                          <option value="TSC">Thal Sainik Camp (TSC)</option>
                          <option value="RDC">Republic Day Camp (RDC)</option>
                          <option value="EBSB">EBSB Camp</option>
                          <option value="Treks">National Trekking</option>
                        </select>
                      </div>
                      <div>
                        <label class="block font-bold uppercase mb-1">Location</label>
                        <input 
                          type="text" 
                          placeholder="e.g. Pune Headquarter" 
                          value={campLoc}
                          onChange={(e) => setCampLoc(e.target.value)}
                          class="w-full px-3 py-2 border border-gray-200 rounded-lg bg-[#F8F9FA] focus:outline-none focus:border-gold"
                          required
                        />
                      </div>
                    </div>
                    <div class="grid grid-cols-2 gap-4">
                      <div>
                        <label class="block font-bold uppercase mb-1">Start Date</label>
                        <input 
                          type="date" 
                          value={campStart}
                          onChange={(e) => setCampStart(e.target.value)}
                          class="w-full px-3 py-2 border border-gray-200 rounded-lg bg-[#F8F9FA] focus:outline-none focus:border-gold"
                          required
                        />
                      </div>
                      <div>
                        <label class="block font-bold uppercase mb-1">End Date</label>
                        <input 
                          type="date" 
                          value={campEnd}
                          onChange={(e) => setCampEnd(e.target.value)}
                          class="w-full px-3 py-2 border border-gray-200 rounded-lg bg-[#F8F9FA] focus:outline-none focus:border-gold"
                          required
                        />
                      </div>
                    </div>
                    <div class="grid grid-cols-2 gap-4">
                      <div>
                        <label class="block font-bold uppercase mb-1">Reporting Time</label>
                        <input 
                          type="text" 
                          placeholder="e.g. 0600 hrs" 
                          value={campReporting}
                          onChange={(e) => setCampReporting(e.target.value)}
                          class="w-full px-3 py-2 border border-gray-200 rounded-lg bg-[#F8F9FA] focus:outline-none focus:border-gold"
                        />
                      </div>
                      <div>
                        <label class="block font-bold uppercase mb-1">Required Documents</label>
                        <input 
                          type="text" 
                          placeholder="Medical, Indemnity, Adhaar" 
                          value={campDocs}
                          onChange={(e) => setCampDocs(e.target.value)}
                          class="w-full px-3 py-2 border border-gray-200 rounded-lg bg-[#F8F9FA] focus:outline-none focus:border-gold"
                        />
                      </div>
                    </div>
                    <div>
                      <label class="block font-bold uppercase mb-1">Kit List Checklist</label>
                      <input 
                        type="text" 
                        placeholder="2 sets uniform, DMS boots, toiletries..." 
                        value={campKit}
                        onChange={(e) => setCampKit(e.target.value)}
                        class="w-full px-3 py-2 border border-gray-200 rounded-lg bg-[#F8F9FA] focus:outline-none focus:border-gold"
                      />
                    </div>
                    <div>
                      <label class="block font-bold uppercase mb-1">Special Instructions</label>
                      <textarea 
                        rows="2"
                        placeholder="Drill training, weapon cleaning exercises..." 
                        value={campInst}
                        onChange={(e) => setCampInst(e.target.value)}
                        class="w-full px-3 py-2 border border-gray-200 rounded-lg bg-[#F8F9FA] focus:outline-none focus:border-gold"
                      ></textarea>
                    </div>
                    <div>
                      <label class="block font-bold uppercase mb-1">Select Cadets (Check to select)</label>
                      <div class="max-h-36 overflow-y-auto border border-gray-100 rounded-lg p-2 space-y-1 bg-[#F8F9FA]">
                        {cadets.filter(c => c.status === 'approved').map(c => (
                          <label key={c.id} class="flex items-center space-x-2 py-1 px-1.5 hover:bg-gray-100 rounded cursor-pointer text-xxs">
                            <input 
                              type="checkbox" 
                              checked={campAssignedIds.includes(c.id)}
                              onChange={() => toggleCampCadetSelection(c.id)}
                              class="rounded border-gray-300 text-gold focus:ring-gold"
                            />
                            <span>{c.fullName} ({c.regimentalNumber})</span>
                          </label>
                        ))}
                      </div>
                    </div>
                    <button
                      type="submit"
                      disabled={actionLoading}
                      class="w-full py-2 bg-navy hover:bg-gold text-white font-bold text-xxs uppercase rounded-lg shadow-md cursor-pointer transition-all"
                    >
                      Schedule Camp Event
                    </button>
                  </form>
                </div>

                {/* List of Scheduled Camps (7 cols) */}
                <div class="lg:col-span-7 bg-white p-6 rounded-2xl border border-gray-100 shadow-sm space-y-6">
                  <h3 class="text-sm font-bold font-rajdhani uppercase text-navy border-b border-gray-100 pb-3 mb-4">
                    Scheduled NCC Camp Registries
                  </h3>

                  {camps.length === 0 ? (
                    <div class="py-12 text-center text-gray-400 italic text-xs">No active camp schedules.</div>
                  ) : (
                    <div class="space-y-6 max-h-[500px] overflow-y-auto pr-2">
                      {camps.map(c => (
                        <div key={c.id} class="p-4 bg-[#F8F9FA] border border-gray-100 rounded-xl space-y-4">
                          <div class="flex items-start justify-between">
                            <div>
                              <h4 class="font-bold text-navy text-xs uppercase">{c.name}</h4>
                              <p class="text-xxs text-gray-500 mt-1">{c.startDate} to {c.endDate} • {c.location} ({c.type})</p>
                            </div>
                            <span class={`px-2 py-0.5 rounded text-xxs font-bold uppercase ${
                              c.status === 'completed' ? 'bg-green-100 text-green-700' : 'bg-orange-100 text-orange-700'
                            }`}>
                              {c.status}
                            </span>
                          </div>

                          <div class="grid grid-cols-2 gap-4 text-xxs font-inter">
                            <div>
                              <span class="font-bold text-navy block">Required Kit:</span>
                              <span class="text-gray-500">{c.kitList || 'N/A'}</span>
                            </div>
                            <div>
                              <span class="font-bold text-navy block">Reporting details:</span>
                              <span class="text-gray-500">{c.reportingTime || 'N/A'}</span>
                            </div>
                          </div>

                          <div class="border-t border-gray-200/60 pt-3">
                            <span class="font-bold text-navy text-xxs block mb-1">Selected Cadets:</span>
                            <div class="flex flex-wrap gap-1">
                              {c.selectedCadets.map(cad => (
                                <span key={cad.id} class="px-2 py-0.5 bg-navy/5 text-navy font-semibold text-xxs rounded flex items-center space-x-1">
                                  <span>{cad.fullName}</span>
                                  {c.certificates && c.certificates[cad.id] && (
                                    <span class="text-[9px] text-green-700 font-bold font-inter" title="Certificate Uploaded">✓ CERT</span>
                                  )}
                                </span>
                              ))}
                            </div>
                          </div>

                          {/* Certificate Upload Form for this Camp */}
                          <div class="border-t border-gray-200/60 pt-3 bg-white p-3 rounded-lg border border-gray-100">
                            <span class="font-bold text-navy text-xxs block mb-2 uppercase tracking-wide">Upload Cadet Completion Certificate</span>
                            
                            <form 
                              onSubmit={(e) => handleUploadCampCertificate(e, c.id)}
                              class="flex flex-col sm:flex-row items-end gap-3 text-xxs"
                            >
                              <div class="flex-1 w-full">
                                <label class="block text-gray-500 mb-1">Select Cadet</label>
                                <select 
                                  value={campCertificateCadetId}
                                  onChange={(e) => setCampCertificateCadetId(e.target.value)}
                                  class="w-full px-2 py-1.5 border border-gray-200 rounded focus:outline-none"
                                >
                                  <option value="">-- Select Cadet --</option>
                                  {c.selectedCadets.map(cad => (
                                    <option key={cad.id} value={cad.id}>{cad.fullName}</option>
                                  ))}
                                </select>
                              </div>
                              <div class="flex-1 w-full">
                                <label class="block text-gray-500 mb-1">Select Certificate PDF/Image</label>
                                <input 
                                  type="file" 
                                  accept="image/*,.pdf"
                                  onChange={(e) => setCampCertificateFile(e.target.files[0])}
                                  class="w-full px-1 py-1 border border-gray-200 rounded"
                                />
                              </div>
                              <button 
                                type="submit"
                                class="px-3 py-2 bg-navy hover:bg-gold text-white font-bold rounded uppercase cursor-pointer"
                              >
                                Upload
                              </button>
                            </form>
                          </div>

                        </div>
                      ))}
                    </div>
                  )}
                </div>
              </div>
            )}

            {/* TAB 7: NOTICES */}
            {activeTab === 'notices' && (
              <div class="grid grid-cols-1 lg:grid-cols-12 gap-8">
                {/* Form to Post Notice (5 cols) */}
                <div class="lg:col-span-5 bg-white p-6 rounded-2xl border border-gray-100 shadow-sm self-start">
                  <h3 class="text-sm font-bold font-rajdhani uppercase text-navy border-b border-gray-100 pb-3 mb-4">
                    Post Notice or Circular
                  </h3>
                  <form onSubmit={handlePostNotice} class="space-y-4 text-xs text-navy font-inter">
                    <div>
                      <label class="block font-bold uppercase mb-1">Notice Title</label>
                      <input 
                        type="text" 
                        placeholder="e.g. B Certificate Exam Registration 2026" 
                        value={noticeTitle}
                        onChange={(e) => setNoticeTitle(e.target.value)}
                        class="w-full px-3 py-2 border border-gray-200 rounded-lg bg-[#F8F9FA] focus:outline-none focus:border-gold"
                        required
                      />
                    </div>
                    <div>
                      <label class="block font-bold uppercase mb-1">Notice Description</label>
                      <textarea 
                        rows="4"
                        placeholder="Circular contents..." 
                        value={noticeDesc}
                        onChange={(e) => setNoticeDesc(e.target.value)}
                        class="w-full px-3 py-2 border border-gray-200 rounded-lg bg-[#F8F9FA] focus:outline-none focus:border-gold"
                        required
                      ></textarea>
                    </div>
                    <div class="grid grid-cols-2 gap-4">
                      <div>
                        <label class="block font-bold uppercase mb-1">Priority</label>
                        <select 
                          value={noticePriority} 
                          onChange={(e) => setNoticePriority(e.target.value)}
                          class="w-full px-3 py-2 border border-gray-200 rounded-lg bg-[#F8F9FA] focus:outline-none focus:border-gold"
                        >
                          <option value="Normal">Normal</option>
                          <option value="Urgent">Urgent (Flags Red)</option>
                        </select>
                      </div>
                      <div>
                        <label class="block font-bold uppercase mb-1">Attachment (PDF/Image)</label>
                        <input 
                          type="file" 
                          accept="image/*,.pdf"
                          onChange={(e) => setNoticeFile(e.target.files[0])}
                          class="w-full px-1.5 py-1.5 border border-gray-200 rounded-lg bg-[#F8F9FA]"
                        />
                      </div>
                    </div>
                    <button
                      type="submit"
                      disabled={actionLoading}
                      class="w-full py-2 bg-navy hover:bg-gold text-white font-bold text-xxs uppercase rounded-lg shadow-md cursor-pointer transition-all"
                    >
                      Post Official Notice
                    </button>
                  </form>
                </div>

                {/* List of Notices (7 cols) */}
                <div class="lg:col-span-7 bg-white p-6 rounded-2xl border border-gray-100 shadow-sm">
                  <h3 class="text-sm font-bold font-rajdhani uppercase text-navy border-b border-gray-100 pb-3 mb-4">
                    Active Notices & Circulars
                  </h3>

                  {notices.length === 0 ? (
                    <div class="py-12 text-center text-gray-400 italic text-xs">No active notices.</div>
                  ) : (
                    <div class="space-y-4 max-h-[500px] overflow-y-auto pr-2">
                      {notices.map(n => (
                        <div key={n.id} class="p-4 bg-[#F8F9FA] border border-gray-100 rounded-xl flex items-start justify-between relative">
                          <div class="space-y-1">
                            <div class="flex items-center space-x-2 text-xxs text-gray-400">
                              <span>{n.date}</span>
                              <span class={`font-bold ${n.priority === 'Urgent' ? 'text-ncc-red animate-pulse' : 'text-gray-400'}`}>
                                • {n.priority} Priority
                              </span>
                            </div>
                            <h4 class="font-bold text-navy text-xs uppercase pr-12">{n.title}</h4>
                            <p class="text-xxs text-gray-500 font-inter leading-relaxed max-w-md line-clamp-3">
                              {n.description}
                            </p>
                            
                            {n.attachmentUrl && (
                              <a 
                                href={`${BACKEND_URL}${n.attachmentUrl}`}
                                target="_blank"
                                rel="noreferrer"
                                class="text-[10px] font-bold text-gold hover:underline block pt-2"
                              >
                                View Attachment Circular
                              </a>
                            )}
                          </div>
                          
                          <button
                            onClick={() => handleDeleteNotice(n.id)}
                            disabled={actionLoading}
                            class="p-1.5 text-ncc-red hover:bg-red-50 rounded transition-all cursor-pointer absolute top-3 right-3"
                            title="Delete Notice"
                          >
                            <Trash2 size={14} />
                          </button>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              </div>
            )}

            {/* TAB 8: SECURITY & AUDIT */}
            {activeTab === 'audit' && (
              <div class="space-y-8 animate-fadeIn">
                
                {/* Suspicious Scans Section */}
                <div class="bg-white p-6 rounded-2xl border border-red-100 shadow-sm">
                  <div class="flex items-center space-x-2 border-b border-red-50 pb-3 mb-4">
                    <AlertTriangle class="text-ncc-red" size={18} />
                    <h3 class="text-sm font-bold font-rajdhani uppercase text-ncc-red">
                      Suspicious Attendance Scan Attempts
                    </h3>
                  </div>

                  {auditLogs.filter(log => log.isSuspicious).length === 0 ? (
                    <div class="py-6 text-center text-gray-400 italic text-xs">
                      No fraudulent scan or liveness mismatch alerts recorded.
                    </div>
                  ) : (
                    <div class="space-y-3 max-h-60 overflow-y-auto pr-2">
                      {auditLogs.filter(log => log.isSuspicious).map(log => (
                        <div key={log.id} class="p-3 bg-red-50 border border-red-100 rounded-xl flex items-start justify-between text-xxs font-inter">
                          <div>
                            <p class="font-bold text-ncc-red uppercase">{log.action}</p>
                            <p class="text-gray-500 mt-1">Device/Session: {log.deviceInfo}</p>
                          </div>
                          <span class="text-gray-400">{new Date(log.timestamp).toLocaleString()}</span>
                        </div>
                      ))}
                    </div>
                  )}
                </div>

                {/* General Admin Action Audit Logs */}
                <div class="bg-white p-6 rounded-2xl border border-gray-100 shadow-sm">
                  <h3 class="text-sm font-bold font-rajdhani uppercase text-navy border-b border-gray-100 pb-3 mb-4">
                    Security & Command Audit Trail
                  </h3>

                  {auditLogs.length === 0 ? (
                    <div class="py-12 text-center text-gray-400 italic text-xs">No audit logs found.</div>
                  ) : (
                    <div class="space-y-3 max-h-[400px] overflow-y-auto pr-2">
                      {auditLogs.map(log => (
                        <div key={log.id} class="p-3 bg-[#F8F9FA] border border-gray-100 rounded-xl flex items-start justify-between text-xxs font-inter">
                          <div>
                            <p class="font-bold text-navy leading-normal">{log.action}</p>
                            <p class="text-gray-400 mt-1">Operator: {log.adminId === '1' ? 'Commanding Officer' : 'System Script'}</p>
                          </div>
                          <span class="text-gray-400">{new Date(log.timestamp).toLocaleString()}</span>
                        </div>
                      ))}
                    </div>
                  )}
                </div>

              </div>
            )}

            {/* TAB 9: OUTBOUND SMS LOGS */}
            {activeTab === 'smsLogs' && (
              <div class="space-y-6 animate-fadeIn font-inter">
                <div class="bg-white p-6 rounded-2xl border border-gray-100 shadow-sm">
                  <h3 class="text-sm font-bold font-rajdhani uppercase text-navy border-b border-gray-100 pb-3 mb-4">
                    Outbound SMS Transmission Logs
                  </h3>
                  <p class="text-xs text-gray-500 font-inter leading-relaxed mb-6">
                    This log monitors SMS alerts pushed to cadets' mobile numbers for critical updates like Enrollment Approvals, Urgent Notice Circulars, and Parade Duty Assignments.
                  </p>

                  {smsLogs.length === 0 ? (
                    <div class="py-12 text-center text-gray-400 italic text-xs">No outbound SMS transmissions logged.</div>
                  ) : (
                    <div class="space-y-3 max-h-[500px] overflow-y-auto pr-2">
                      {smsLogs.map(log => (
                        <div key={log.id} class="p-4 bg-[#F8F9FA] border border-gray-100 rounded-xl space-y-2 text-xxs font-inter">
                          <div class="flex items-center justify-between">
                            <span class="font-bold text-navy">To: {log.cadetName} ({log.mobileNumber})</span>
                            <span class="px-2 py-0.5 bg-green-100 text-green-700 font-bold uppercase rounded text-[10px]">
                              {log.status}
                            </span>
                          </div>
                          <p class="text-gray-600 bg-white p-2.5 rounded border border-gray-100 leading-normal">
                            {log.message}
                          </p>
                          <span class="text-gray-400 block text-[9px] text-right">
                            Sent at: {new Date(log.timestamp).toLocaleString()}
                          </span>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              </div>
            )}

            {/* TAB 10: INBOUND CONTACT MESSAGES */}
            {activeTab === 'contactMessages' && (
              <div class="space-y-6 animate-fadeIn font-inter">
                <div class="bg-white p-6 rounded-2xl border border-gray-100 shadow-sm">
                  <h3 class="text-sm font-bold font-rajdhani uppercase text-navy border-b border-gray-100 pb-3 mb-4">
                    Inbound Visitor Messages
                  </h3>
                  <p class="text-xs text-gray-500 font-inter leading-relaxed mb-6">
                    Below are the inquiries and messages submitted by visitors through the contact form on the home page.
                  </p>

                  {contactMessages.length === 0 ? (
                    <div class="py-12 text-center text-gray-400 italic text-xs">No inbound messages received.</div>
                  ) : (
                    <div class="space-y-4 max-h-[600px] overflow-y-auto pr-2">
                      {contactMessages.map(msg => (
                        <div key={msg.id} class="p-4 bg-[#F8F9FA] border border-gray-100 rounded-xl relative hover:border-gold/30 transition-all animate-fadeIn">
                          <div class="space-y-1">
                            <div class="flex flex-col sm:flex-row sm:items-center sm:space-x-3 text-xxs text-gray-400">
                              <span class="font-bold text-navy">{msg.fullName} ({msg.email})</span>
                              <span class="hidden sm:inline">•</span>
                              <span>Received: {new Date(msg.createdAt).toLocaleString()}</span>
                            </div>
                            <h4 class="font-bold text-navy text-xs uppercase pt-1 pr-12">{msg.subject}</h4>
                            <p class="text-xxs text-gray-600 bg-white p-3 rounded-lg border border-gray-100 mt-2 font-inter leading-relaxed whitespace-pre-line">
                              {msg.message}
                            </p>
                          </div>

                          <button
                            onClick={() => handleDeleteContactMessage(msg.id)}
                            disabled={actionLoading}
                            class="p-1.5 text-ncc-red hover:bg-red-50 rounded transition-all cursor-pointer absolute top-3 right-3"
                            title="Delete Message"
                          >
                            <Trash2 size={14} />
                          </button>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              </div>
            )}

          </div>
        )}

      </main>

    </div>
  );
}
