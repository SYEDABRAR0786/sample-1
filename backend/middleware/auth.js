const jwt = require('jsonwebtoken');
const db = require('../database/db');

const JWT_SECRET = 'ncc_cadet_portal_super_secret_key_2026';

const verifyToken = (req, res, next) => {
  const authHeader = req.headers['authorization'];
  const token = authHeader && authHeader.split(' ')[1];
  
  if (!token) {
    return res.status(403).json({ success: false, message: 'Access Denied: No token provided' });
  }

  try {
    const decoded = jwt.verify(token, JWT_SECRET);
    req.userId = decoded.id;
    req.userRole = decoded.role;
    next();
  } catch (error) {
    return res.status(401).json({ success: false, message: 'Access Denied: Invalid or expired token' });
  }
};

const isAdmin = (req, res, next) => {
  if (req.userRole === 'admin') {
    next();
  } else {
    return res.status(403).json({ success: false, message: 'Access Denied: Requires Administrator role' });
  }
};

const isCadet = (req, res, next) => {
  if (req.userRole === 'cadet') {
    next();
  } else {
    return res.status(403).json({ success: false, message: 'Access Denied: Requires Cadet role' });
  }
};

const isApprovedCadet = (req, res, next) => {
  if (req.userRole === 'cadet') {
    const cadet = db.findOne('cadets', { id: req.userId });
    if (cadet && cadet.status === 'approved') {
      next();
    } else {
      return res.status(403).json({ success: false, message: 'Access Denied: Your cadet profile is pending approval' });
    }
  } else {
    next();
  }
};

module.exports = {
  verifyToken,
  isAdmin,
  isCadet,
  isApprovedCadet,
  JWT_SECRET
};
