const nodemailer = require('nodemailer');
const CryptoService = require('./CryptoService');

class SmtpService {
  constructor() {
    this.providerConfigs = {
      outlook: {
        host: 'smtp.office365.com',
        port: 587,
        secure: false,
        tls: {
          ciphers: 'SSLv3'
        }
      },
      '163': {
        host: 'smtp.163.com',
        port: 465,
        secure: true
      },
      aliyun: {
        host: 'smtp.aliyun.com',
        port: 465,
        secure: true
      }
    };
  }

  // 获取SMTP配置
  getSmtpConfig(provider) {
    const config = this.providerConfigs[provider];
    if (!config) {
      throw new Error(`不支持的邮箱提供商: ${provider}`);
    }
    return config;
  }

  // 创建邮件传输器
  createTransporter(account) {
    const config = this.getSmtpConfig(account.provider);
    const password = CryptoService.decrypt(account.password);

    return nodemailer.createTransporter({
      ...config,
      auth: {
        user: account.email,
        pass: password
      }
    });
  }

  // 发送邮件
  async sendMail(account, { to, cc, bcc, subject, text, html, attachments = [] }) {
    const transporter = this.createTransporter(account);

    const mailOptions = {
      from: `"${account.nickname || account.email}" <${account.email}>`,
      to: to,
      cc: cc,
      bcc: bcc,
      subject: subject,
      text: text,
      html: html,
      attachments: attachments.map(att => ({
        filename: att.filename,
        content: att.content,
        contentType: att.contentType
      }))
    };

    try {
      const info = await transporter.sendMail(mailOptions);
      console.log('邮件发送成功:', info.messageId);
      return { success: true, messageId: info.messageId };
    } catch (error) {
      console.error('邮件发送失败:', error);
      throw new Error(`发送失败: ${error.message}`);
    }
  }

  // 回复邮件
  async replyToMail(account, originalMessage, { text, html, attachments = [] }) {
    const subject = originalMessage.subject.startsWith('Re:') 
      ? originalMessage.subject 
      : `Re: ${originalMessage.subject}`;

    // 构建回复内容
    const replyText = `\n\n-------- 原始邮件 --------\n` +
      `发件人: ${originalMessage.from?.text || ''}\n` +
      `时间: ${new Date(originalMessage.date).toLocaleString()}\n` +
      `主题: ${originalMessage.subject}\n\n` +
      `${originalMessage.text || ''}`;

    const replyHtml = html + `
      <br><br>
      <div style="border-left: 2px solid #ccc; margin-left: 10px; padding-left: 10px; color: #666;">
        <p><strong>原始邮件</strong></p>
        <p><strong>发件人:</strong> ${originalMessage.from?.text || ''}</p>
        <p><strong>时间:</strong> ${new Date(originalMessage.date).toLocaleString()}</p>
        <p><strong>主题:</strong> ${originalMessage.subject}</p>
        <hr>
        ${originalMessage.html || `<pre>${originalMessage.text || ''}</pre>`}
      </div>
    `;

    return this.sendMail(account, {
      to: originalMessage.from?.text || originalMessage.from,
      subject: subject,
      text: text + replyText,
      html: replyHtml,
      attachments
    });
  }

  // 转发邮件
  async forwardMail(account, originalMessage, { to, text, attachments = [] }) {
    const subject = originalMessage.subject.startsWith('Fw:') 
      ? originalMessage.subject 
      : `Fw: ${originalMessage.subject}`;

    const forwardText = `${text || ''}\n\n-------- 转发邮件 --------\n` +
      `发件人: ${originalMessage.from?.text || ''}\n` +
      `时间: ${new Date(originalMessage.date).toLocaleString()}\n` +
      `主题: ${originalMessage.subject}\n\n` +
      `${originalMessage.text || ''}`;

    const forwardHtml = `
      <p>${text || ''}</p>
      <br>
      <div style="border-left: 2px solid #ccc; margin-left: 10px; padding-left: 10px; color: #666;">
        <p><strong>转发邮件</strong></p>
        <p><strong>发件人:</strong> ${originalMessage.from?.text || ''}</p>
        <p><strong>时间:</strong> ${new Date(originalMessage.date).toLocaleString()}</p>
        <p><strong>主题:</strong> ${originalMessage.subject}</p>
        <hr>
        ${originalMessage.html || `<pre>${originalMessage.text || ''}</pre>`}
      </div>
    `;

    // 包含原始附件
    const allAttachments = [
      ...attachments,
      ...(originalMessage.attachments || []).map(att => ({
        filename: att.filename,
        content: att.content,
        contentType: att.contentType
      }))
    ];

    return this.sendMail(account, {
      to: to,
      subject: subject,
      text: forwardText,
      html: forwardHtml,
      attachments: allAttachments
    });
  }

  // 验证邮箱配置
  async verifyAccount(account) {
    const transporter = this.createTransporter(account);
    
    try {
      await transporter.verify();
      return { valid: true };
    } catch (error) {
      return { valid: false, error: error.message };
    }
  }
}

module.exports = new SmtpService();
