const fs = require('fs');
const path = require('path');
const bcrypt = require('bcryptjs');

const DATA_DIR = path.join(__dirname, 'data');

// Ensure database directory exists
if (!fs.existsSync(DATA_DIR)) {
  fs.mkdirSync(DATA_DIR, { recursive: true });
}

// Database Helper
const db = {
  // Path to database files
  getPath(table) {
    return path.join(DATA_DIR, `${table}.json`);
  },

  // Read table
  read(table) {
    const filePath = this.getPath(table);
    if (!fs.existsSync(filePath)) {
      this.write(table, []);
      return [];
    }
    try {
      const data = fs.readFileSync(filePath, 'utf8');
      return JSON.parse(data);
    } catch (error) {
      console.error(`Error reading database table ${table}:`, error);
      return [];
    }
  },

  // Write table atomically
  write(table, data) {
    const filePath = this.getPath(table);
    const tempPath = `${filePath}.tmp`;
    try {
      fs.writeFileSync(tempPath, JSON.stringify(data, null, 2), 'utf8');
      fs.renameSync(tempPath, filePath);
      return true;
    } catch (error) {
      console.error(`Error writing database table ${table}:`, error);
      if (fs.existsSync(tempPath)) {
        try { fs.unlinkSync(tempPath); } catch (_) {}
      }
      return false;
    }
  },

  // Find all matches
  find(table, query = {}) {
    const rows = this.read(table);
    return rows.filter(row => {
      for (const key in query) {
        if (row[key] !== query[key]) return false;
      }
      return true;
    });
  },

  // Find one match
  findOne(table, query = {}) {
    const rows = this.read(table);
    return rows.find(row => {
      for (const key in query) {
        if (row[key] !== query[key]) return false;
      }
      return true;
    }) || null;
  },

  // Insert a new row
  insert(table, row) {
    const rows = this.read(table);
    
    // Auto increment ID
    const nextId = rows.reduce((max, r) => Math.max(max, parseInt(r.id) || 0), 0) + 1;
    const newRow = {
      id: nextId.toString(),
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
      ...row
    };
    
    rows.push(newRow);
    this.write(table, rows);
    return newRow;
  },

  // Update rows
  update(table, query, updates) {
    const rows = this.read(table);
    let updatedCount = 0;
    const updatedRows = [];

    const newRows = rows.map(row => {
      let matches = true;
      for (const key in query) {
        if (row[key] !== query[key]) {
          matches = false;
          break;
        }
      }

      if (matches) {
        updatedCount++;
        const updatedRow = {
          ...row,
          ...updates,
          id: row.id, // ID cannot be updated
          createdAt: row.createdAt, // createdAt cannot be updated
          updatedAt: new Date().toISOString()
        };
        updatedRows.push(updatedRow);
        return updatedRow;
      }
      return row;
    });

    if (updatedCount > 0) {
      this.write(table, newRows);
    }
    return updatedRows;
  },

  // Delete rows
  delete(table, query) {
    const rows = this.read(table);
    const initialLength = rows.length;
    
    const newRows = rows.filter(row => {
      let matches = true;
      for (const key in query) {
        if (row[key] !== query[key]) {
          matches = false;
          break;
        }
      }
      return !matches;
    });

    const deletedCount = initialLength - newRows.length;
    if (deletedCount > 0) {
      this.write(table, newRows);
    }
    return deletedCount;
  }
};

// Seed function for default admin
function seedDatabase() {
  const admins = db.read('admins');
  if (admins.length === 0) {
    const salt = bcrypt.genSaltSync(10);
    const passwordHash = bcrypt.hashSync('Admin@123', salt);
    
    db.insert('admins', {
      fullName: 'Commanding Officer',
      email: 'admin@aitncc.in',
      password: passwordHash,
      role: 'admin'
    });
    console.log('Seeded default admin user: admin@aitncc.in / Admin@123');
  }
}

// Run seed
seedDatabase();

module.exports = db;
