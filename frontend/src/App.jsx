import { BrowserRouter as Router, Routes, Route } from 'react-router-dom'
import Home from './pages/Home'
import Login from './pages/Login'
import Register from './pages/Register'
import AdminDashboard from './pages/AdminDashboard'
import CadetDashboard from './pages/CadetDashboard'
import AttendanceScan from './pages/cadet/AttendanceScan'
import SessionControl from './pages/admin/SessionControl'

function App() {
  return (
    <Router>
      <Routes>
        <Route path="/" element={<Home />} />
        <Route path="/login" element={<Login />} />
        <Route path="/register" element={<Register />} />
        <Route path="/admin" element={<AdminDashboard />} />
        <Route path="/cadet" element={<CadetDashboard />} />
        <Route path="/cadet/attendance" element={<AttendanceScan />} />
        <Route path="/admin/session" element={<SessionControl />} />
      </Routes>
    </Router>
  )
}

export default App
