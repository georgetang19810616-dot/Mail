const express = require('express');
const router = express.Router();
const EmailAccount = require('../models/EmailAccount');
const ImapService = require('../services/ImapService');
const SmtpService = require('../services/SmtpService');
const { authMiddleware } = require('../middleware/auth');

// 获取仪表板数据（所有邮箱的未读邮件）
router.get('/dashboard', authMiddleware, async (req, res) => {
  try {
    const accounts = await EmailAccount.findAll({
      where: { userId: req.user.id }
    });

    const dashboard = await Promise.all(
      accounts.map(async (account) => {
        try {
          const emails = await ImapService.syncEmails(account, 10);
          
          // 更新同步时间
          await account.update({ 
            lastSync: new Date(),
            status: 'active',
            lastError: null
          });

          return {
            id: account.id,
            nickname: account.nickname,
            email: account.email,
            provider: account.provider,
            status: 'connected',
            unreadCount: emails.length,
            recentEmails: emails.slice(0, 5).map(e => ({
              uid: e.uid,
              subject: e.subject,
              from: e.from,
              date: e.date,
              preview: e.preview
            })),
            lastSync: account.lastSync
          };
        } catch (error) {
          console.error(`同步邮箱 ${account.email} 失败:`, error.message);
          
          await account.update({ 
            status: 'error',
            lastError: error.message
          });

          return {
            id: account.id,
            nickname: account.nickname,
            email: account.email,
            provider: account.provider,
            status: 'error',
            error: error.message,
            unreadCount: 0,
            recentEmails: [],
            lastSync: account.lastSync
          };
        }
      })
    );

    res.json({
      success: true,
      data: dashboard
    });
  } catch (error) {
    console.error('获取仪表板数据失败:', error);
    res.status(500).json({
      success: false,
      error: '获取仪表板数据失败: ' + error.message
    });
  }
});

// 获取指定邮箱的邮件列表
router.get('/account/:accountId', authMiddleware, async (req, res) => {
  try {
    const { accountId } = req.params;
    const { limit = 20, folder = 'INBOX' } = req.query;

    const account = await EmailAccount.findOne({
      where: { id: accountId, userId: req.user.id }
    });

    if (!account) {
      return res.status(404).json({
        success: false,
        error: '邮箱账户不存在'
      });
    }

    const emails = await ImapService.syncEmails(account, parseInt(limit));

    res.json({
      success: true,
      data: {
        account: {
          id: account.id,
          email: account.email,
          nickname: account.nickname,
          provider: account.provider
        },
        emails: emails.map(e => ({
          uid: e.uid,
          subject: e.subject,
          from: e.from,
          to: e.to,
          date: e.date,
          preview: e.preview,
          flags: e.flags
        }))
      }
    });
  } catch (error) {
    console.error('获取邮件列表失败:', error);
    res.status(500).json({
      success: false,
      error: '获取邮件列表失败: ' + error.message
    });
  }
});

// 获取单封邮件详情
router.get('/:accountId/:uid', authMiddleware, async (req, res) => {
  try {
    const { accountId, uid } = req.params;

    const account = await EmailAccount.findOne({
      where: { id: accountId, userId: req.user.id }
    });

    if (!account) {
      return res.status(404).json({
        success: false,
        error: '邮箱账户不存在'
      });
    }

    const message = await ImapService.getFullMessage(account, parseInt(uid));

    // 标记为已读
    try {
      await ImapService.markAsRead(account, parseInt(uid));
    } catch (err) {
      console.warn('标记已读失败:', err.message);
    }

    res.json({
      success: true,
      data: message
    });
  } catch (error) {
    console.error('获取邮件详情失败:', error);
    res.status(500).json({
      success: false,
      error: '获取邮件详情失败: ' + error.message
    });
  }
});

// 标记邮件为已读
router.put('/:accountId/:uid/read', authMiddleware, async (req, res) => {
  try {
    const { accountId, uid } = req.params;

    const account = await EmailAccount.findOne({
      where: { id: accountId, userId: req.user.id }
    });

    if (!account) {
      return res.status(404).json({
        success: false,
        error: '邮箱账户不存在'
      });
    }

    await ImapService.markAsRead(account, parseInt(uid));

    res.json({
      success: true,
      message: '已标记为已读'
    });
  } catch (error) {
    console.error('标记已读失败:', error);
    res.status(500).json({
      success: false,
      error: '标记已读失败: ' + error.message
    });
  }
});

// 删除邮件
router.delete('/:accountId/:uid', authMiddleware, async (req, res) => {
  try {
    const { accountId, uid } = req.params;

    const account = await EmailAccount.findOne({
      where: { id: accountId, userId: req.user.id }
    });

    if (!account) {
      return res.status(404).json({
        success: false,
        error: '邮箱账户不存在'
      });
    }

    await ImapService.deleteMessage(account, parseInt(uid));

    res.json({
      success: true,
      message: '邮件已删除'
    });
  } catch (error) {
    console.error('删除邮件失败:', error);
    res.status(500).json({
      success: false,
      error: '删除邮件失败: ' + error.message
    });
  }
});

// 发送邮件
router.post('/send', authMiddleware, async (req, res) => {
  try {
    const { accountId, to, cc, bcc, subject, text, html, attachments } = req.body;

    if (!accountId || !to || !subject) {
      return res.status(400).json({
        success: false,
        error: '请提供发件账户、收件人地址和邮件主题'
      });
    }

    const account = await EmailAccount.findOne({
      where: { id: accountId, userId: req.user.id }
    });

    if (!account) {
      return res.status(404).json({
        success: false,
        error: '邮箱账户不存在'
      });
    }

    const result = await SmtpService.sendMail(account, {
      to,
      cc,
      bcc,
      subject,
      text,
      html,
      attachments
    });

    res.json({
      success: true,
      data: result,
      message: '邮件发送成功'
    });
  } catch (error) {
    console.error('发送邮件失败:', error);
    res.status(500).json({
      success: false,
      error: '发送邮件失败: ' + error.message
    });
  }
});

// 回复邮件
router.post('/reply', authMiddleware, async (req, res) => {
  try {
    const { accountId, originalUid, text, html, attachments } = req.body;

    if (!accountId || !originalUid || !text) {
      return res.status(400).json({
        success: false,
        error: '请提供发件账户、原始邮件ID和回复内容'
      });
    }

    const account = await EmailAccount.findOne({
      where: { id: accountId, userId: req.user.id }
    });

    if (!account) {
      return res.status(404).json({
        success: false,
        error: '邮箱账户不存在'
      });
    }

    // 获取原始邮件
    const originalMessage = await ImapService.getFullMessage(account, parseInt(originalUid));

    const result = await SmtpService.replyToMail(account, originalMessage, {
      text,
      html,
      attachments
    });

    res.json({
      success: true,
      data: result,
      message: '回复发送成功'
    });
  } catch (error) {
    console.error('回复邮件失败:', error);
    res.status(500).json({
      success: false,
      error: '回复邮件失败: ' + error.message
    });
  }
});

// 转发邮件
router.post('/forward', authMiddleware, async (req, res) => {
  try {
    const { accountId, originalUid, to, text, attachments } = req.body;

    if (!accountId || !originalUid || !to) {
      return res.status(400).json({
        success: false,
        error: '请提供发件账户、原始邮件ID和收件人地址'
      });
    }

    const account = await EmailAccount.findOne({
      where: { id: accountId, userId: req.user.id }
    });

    if (!account) {
      return res.status(404).json({
        success: false,
        error: '邮箱账户不存在'
      });
    }

    // 获取原始邮件
    const originalMessage = await ImapService.getFullMessage(account, parseInt(originalUid));

    const result = await SmtpService.forwardMail(account, originalMessage, {
      to,
      text,
      attachments
    });

    res.json({
      success: true,
      data: result,
      message: '转发发送成功'
    });
  } catch (error) {
    console.error('转发邮件失败:', error);
    res.status(500).json({
      success: false,
      error: '转发邮件失败: ' + error.message
    });
  }
});

module.exports = router;
