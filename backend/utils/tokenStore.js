const crypto = require('crypto');

// Map of token -> { cadetId, expiresAt }
const store = new Map();

/**
 * Generate a cryptographically secure one-time token for liveness verification
 * @param {string} cadetId 
 * @returns {string}
 */
function generateToken(cadetId) {
  const token = crypto.randomBytes(32).toString('hex');
  const expiresAt = Date.now() + 3 * 60 * 1000; // 3 minutes expiration
  store.set(token, { cadetId, expiresAt });
  return token;
}

/**
 * Validate and immediately consume a liveness verification token
 * @param {string} token 
 * @param {string} cadetId 
 * @returns {{ valid: boolean, reason?: string }}
 */
function validateAndConsume(token, cadetId) {
  if (!token) {
    return { valid: false, reason: 'No token provided' };
  }

  const record = store.get(token);
  if (!record) {
    return { valid: false, reason: 'Token not found or already consumed' };
  }

  // Always delete immediately (one-time use)
  store.delete(token);

  if (record.cadetId !== cadetId) {
    return { valid: false, reason: 'Token cadet ID mismatch' };
  }

  if (record.expiresAt < Date.now()) {
    return { valid: false, reason: 'Token expired' };
  }

  return { valid: true };
}

// Cleanup expired tokens every 5 minutes
setInterval(() => {
  const now = Date.now();
  for (const [token, record] of store.entries()) {
    if (record.expiresAt < now) {
      store.delete(token);
    }
  }
}, 5 * 60 * 1000);

module.exports = {
  generateToken,
  validateAndConsume
};
