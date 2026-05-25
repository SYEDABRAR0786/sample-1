const multer = require('multer');
const path = require('path');
const fs = require('fs');

const UPLOADS_DIR = path.join(__dirname, '../uploads');

// Create upload folders if they don't exist
const folders = [
  UPLOADS_DIR,
  path.join(UPLOADS_DIR, 'profiles'),
  path.join(UPLOADS_DIR, 'documents'),
  path.join(UPLOADS_DIR, 'notices'),
  path.join(UPLOADS_DIR, 'certificates')
];

folders.forEach(folder => {
  if (!fs.existsSync(folder)) {
    fs.mkdirSync(folder, { recursive: true });
  }
});

// Configure Storage
const storage = multer.diskStorage({
  destination: (req, file, cb) => {
    let subfolder = 'documents';
    
    if (file.fieldname === 'profilePhoto' || file.fieldname === 'facePhoto') {
      subfolder = 'profiles';
    } else if (file.fieldname === 'noticeAttachment') {
      subfolder = 'notices';
    } else if (file.fieldname === 'campCertificate') {
      subfolder = 'certificates';
    }
    
    cb(null, path.join(UPLOADS_DIR, subfolder));
  },
  filename: (req, file, cb) => {
    const uniqueSuffix = Date.now() + '-' + Math.round(Math.random() * 1e9);
    const ext = path.extname(file.originalname);
    cb(null, file.fieldname + '-' + uniqueSuffix + ext);
  }
});

// File Filter
const fileFilter = (req, file, cb) => {
  const allowedExtensions = ['.png', '.jpg', '.jpeg', '.pdf', '.doc', '.docx'];
  const ext = path.extname(file.originalname).toLowerCase();
  
  if (allowedExtensions.includes(ext)) {
    cb(null, true);
  } else {
    cb(new Error('Invalid file type. Only JPG, JPEG, PNG, PDF, and DOC files are allowed.'), false);
  }
};

const upload = multer({
  storage: storage,
  fileFilter: fileFilter,
  limits: {
    fileSize: 5 * 1024 * 1024 // 5MB limit
  }
});

module.exports = upload;
