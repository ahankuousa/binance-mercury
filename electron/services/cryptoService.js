const crypto = require('crypto');
const { safeStorage } = require('electron');
const path = require('path');
const fs = require('fs');
const { app } = require('electron');

const ITERATIONS = 100000;
const KEY_LENGTH = 32; // 256 bits
const ALGORITHM = 'aes-256-gcm';

function getCredentialPath() {
  return path.join(app.getPath('userData'), 'credentials.enc');
}

function readCredentialsFile() {
  const p = getCredentialPath();
  if (!fs.existsSync(p)) return {};
  try {
    return JSON.parse(fs.readFileSync(p, 'utf8'));
  } catch {
    return {};
  }
}

function writeCredentialsFile(data) {
  const p = getCredentialPath();
  const dir = path.dirname(p);
  if (!fs.existsSync(dir)) fs.mkdirSync(dir, { recursive: true });
  fs.writeFileSync(p, JSON.stringify(data), 'utf8');
}

class CryptoService {
  deriveKey(password, salt) {
    return crypto.pbkdf2Sync(password, salt, ITERATIONS, KEY_LENGTH, 'sha256');
  }

  encrypt(apiKey, apiSecret, password) {
    const salt = crypto.randomBytes(32);
    const iv = crypto.randomBytes(16);
    const key = this.deriveKey(password, salt);
    
    const cipher = crypto.createCipheriv(ALGORITHM, key, iv);
    const plaintext = JSON.stringify({ apiKey, apiSecret });
    
    let encrypted = cipher.update(plaintext, 'utf8', 'hex');
    encrypted += cipher.final('hex');
    const authTag = cipher.getAuthTag().toString('hex');
    
    // Additional encryption with safeStorage
    const dataToStore = JSON.stringify({
      ciphertext: encrypted,
      authTag,
      salt: salt.toString('hex'),
      iv: iv.toString('hex')
    });
    
    const safeEncrypted = safeStorage.encryptString(dataToStore);
    writeCredentialsFile({ encryptedCredentials: safeEncrypted.toString('base64') });
    
    return true;
  }

  decrypt(password) {
    const creds = readCredentialsFile();
    try {
      const safeEncrypted = Buffer.from(creds.encryptedCredentials, 'base64');
      const rawData = safeStorage.decryptString(safeEncrypted);
      const { ciphertext, authTag, salt, iv } = JSON.parse(rawData);
      
      const key = this.deriveKey(password, Buffer.from(salt, 'hex'));
      const decipher = crypto.createDecipheriv(ALGORITHM, key, Buffer.from(iv, 'hex'));
      decipher.setAuthTag(Buffer.from(authTag, 'hex'));
      
      let decrypted = decipher.update(ciphertext, 'hex', 'utf8');
      decrypted += decipher.final('utf8');
      
      return JSON.parse(decrypted);
    } catch (error) {
      throw new Error('Decryption failed - invalid password');
    }
  }

  isStored() {
    const creds = readCredentialsFile();
    return !!creds.encryptedCredentials;
  }
}

module.exports = new CryptoService();
