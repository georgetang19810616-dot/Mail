const CryptoJS = require('crypto-js');

class CryptoService {
  constructor() {
    this.key = process.env.ENCRYPT_KEY || 'default-32-char-encryption-key!!';
  }

  // AES-256-CBC 加密
  encrypt(text) {
    try {
      const encrypted = CryptoJS.AES.encrypt(text, this.key, {
        mode: CryptoJS.mode.CBC,
        padding: CryptoJS.pad.Pkcs7,
        iv: CryptoJS.enc.Utf8.parse(this.key.slice(0, 16))
      });
      return encrypted.toString();
    } catch (error) {
      console.error('加密失败:', error);
      throw new Error('密码加密失败');
    }
  }

  // AES-256-CBC 解密
  decrypt(encryptedText) {
    try {
      const decrypted = CryptoJS.AES.decrypt(encryptedText, this.key, {
        mode: CryptoJS.mode.CBC,
        padding: CryptoJS.pad.Pkcs7,
        iv: CryptoJS.enc.Utf8.parse(this.key.slice(0, 16))
      });
      return decrypted.toString(CryptoJS.enc.Utf8);
    } catch (error) {
      console.error('解密失败:', error);
      throw new Error('密码解密失败');
    }
  }
}

module.exports = new CryptoService();
