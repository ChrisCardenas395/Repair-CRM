const crypto = require('node:crypto');
const { promisify } = require('node:util');
const scrypt = promisify(crypto.scrypt);
const settings = { N: 32768, r: 8, p: 3, maxmem: 64 * 1024 * 1024 };

function validHash(hash) {
  return typeof hash === 'string' && /^scrypt\$[a-f0-9]{32}\$[a-f0-9]{128}$/.test(hash);
}

// Save a salted hash so the real password never needs to be stored in a file.
async function hashPassword(password) {
  if (typeof password !== 'string' || password.length < 12 || Buffer.byteLength(password) > 1024) {
    throw new Error('Choose a password with at least 12 characters and no more than 1024 bytes.');
  }
  const salt = crypto.randomBytes(16).toString('hex');
  const hash = await scrypt(password, salt, 64, settings);
  return `scrypt$${salt}$${hash.toString('hex')}`;
}

async function checkPassword(password, storedHash) {
  if (!validHash(storedHash) || typeof password !== 'string' || Buffer.byteLength(password) > 1024) return false;
  const [, salt, expected] = storedHash.split('$');
  const actual = await scrypt(password, salt, 64, settings);
  return crypto.timingSafeEqual(actual, Buffer.from(expected, 'hex'));
}

module.exports = { hashPassword, checkPassword, validHash };
