const express = require('express');
const router = express.Router();
const EmailAccount = require('../models/EmailAccount');
const ImapService = require('../services/ImapService');
const SmtpService = require('../services/SmtpService');
const CryptoService = require('../services/CryptoService');
const { authMiddleware } = require('../middleware/auth');

// 获取所有邮箱账户
router.get('/', authMiddleware, async (req, res) => {
  try {
    const accounts = await EmailAccount.findAll({
      where: { userId: req.user.id },
      attributes: ['id', 'email', 'provider', 'nickname', 'status', 'lastSync', 'createdAt']
    });

    res.json({
      success: true,
      data: accounts
    });
  } catch (error) {
    console.error('获取邮箱列表失败:', error);
    res.status(500).json({
      success: false,
      error: '获取邮箱列表失败: ' + error.message
    });
  }
});

// 添加新邮箱账户
router.post('/', authMiddleware, async (req, res) => {
  try {
    const { email, password, provider, nickname } = req.body;

    if (!email || !password || !provider) {
      return res.status(400).json({
        success: false,
        error: '请提供邮箱地址、密码和提供商'
      });
    }

    // 验证提供商
    const validProviders = ['outlook', '163', 'aliyun'];
    if (!validProviders.includes(provider)) {
      return res.status(400).json({
        success: false,
        error: '不支持的邮箱提供商'
      });
    }

    // 加密密码
    const encryptedPassword = CryptoService.encrypt(password);

    // 测试连接
    try {
      const testAccount = { email, password: encryptedPassword, provider };
      await ImapService.syncEmails(testAccount, 1);
    } catch (error) {
      return res.status(400).json({
        success: false,
        error: '无法连接到邮箱服务器，请检查邮箱地址和密码是否正确。注意：163/阿里邮箱需要使用授权码而非登录密码。'
      });
    }

    // 创建账户
    const account = await EmailAccount.create({
      userId: req.user.id,
      email,
      password: encryptedPassword,
      provider,
      nickname: nickname || email,
      status: 'active',
      lastSync: new Date()
    });

    res.status(201).json({
      success: true,
      data: {
        id: account.id,
        email: account.email,
        provider: account.provider,
        nickname: account.nickname,
        status: account.status,
        lastSync: account.lastSync
      },
      message: '邮箱添加成功'
    });
  } catch (error) {
    console.error('添加邮箱失败:', error);
    if (error.name === 'SequelizeUniqueConstraintError') {
      return res.status(409).json({
        success: false,
        error: '该邮箱已存在'
      });
    }
    res.status(500).json({
      success: false,
      error: '添加邮箱失败: ' + error.message
    });
  }
});

// 获取单个邮箱账户
router.get('/:id', authMiddleware, async (req, res) => {
  try {
    const account = await EmailAccount.findOne({
      where: { id: req.params.id, userId: req.user.id },
      attributes: ['id', 'email', 'provider', 'nickname', 'status', 'lastSync', 'createdAt']
    });

    if (!account) {
      return res.status(404).json({
        success: false,
        error: '邮箱账户不存在'
      });
    }

    res.json({
      success: true,
      data: account
    });
  } catch (error) {
    console.error('获取邮箱信息失败:', error);
    res.status(500).json({
      success: false,
      error: '获取邮箱信息失败: ' + error.message
    });
  }
});

// 更新邮箱账户
router.put('/:id', authMiddleware, async (req, res) => {
  try {
    const { nickname, password } = req.body;

    const account = await EmailAccount.findOne({
      where: { id: req.params.id, userId: req.user.id }
    });

    if (!account) {
      return res.status(404).json({
        success: false,
        error: '邮箱账户不存在'
      });
    }

    const updateData = {};
    if (nickname !== undefined) updateData.nickname = nickname;
    if (password) {
      updateData.password = CryptoService.encrypt(password);
      // 重置状态
      updateData.status = 'active';
      updateData.lastError = null;
    }

    await account.update(updateData);

    res.json({
      success: true,
      data: {
        id: account.id,
        email: account.email,
        provider: account.provider,
        nickname: account.nickname,
        status: account.status,
        lastSync: account.lastSync
      },
      message: '邮箱更新成功'
    });
  } catch (error) {
    console.error('更新邮箱失败:', error);
    res.status(500).json({
      success: false,
      error: '更新邮箱失败: ' + error.message
    });
  }
});

// 删除邮箱账户
router.delete('/:id', authMiddleware, async (req, res) => {
  try {
    const account = await EmailAccount.findOne({
      where: { id: req.params.id, userId: req.user.id }
    });

    if (!account) {
      return res.status(404).json({
        success: false,
        error: '邮箱账户不存在'
      });
    }

    await account.destroy();

    res.json({
      success: true,
      message: '邮箱删除成功'
    });
  } catch (error) {
    console.error('删除邮箱失败:', error);
    res.status(500).json({
      success: false,
      error: '删除邮箱失败: ' + error.message
    });
  }
});

// 测试邮箱连接
router.post('/:id/test', authMiddleware, async (req, res) => {
  try {
    const account = await EmailAccount.findOne({
      where: { id: req.params.id, userId: req.user.id }
    });

    if (!account) {
      return res.status(404).json({
        success: false,
        error: '邮箱账户不存在'
      });
    }

    try {
      await ImapService.syncEmails(account, 1);
      
      // 更新状态
      await account.update({ 
        status: 'active',
        lastError: null,
        lastSync: new Date()
      });

      res.json({
        success: true,
        message: '连接测试成功'
      });
    } catch (error) {
      await account.update({ 
        status: 'error',
        lastError: error.message
      });

      res.status(400).json({
        success: false,
        error: '连接测试失败: ' + error.message
      });
    }
  } catch (error) {
    console.error('测试连接失败:', error);
    res.status(500).json({
      success: false,
      error: '测试连接失败: ' + error.message
    });
  }
});

// 获取邮箱统计信息
router.get('/:id/stats', authMiddleware, async (req, res) => {
  try {
    const account = await EmailAccount.findOne({
      where: { id: req.params.id, userId: req.user.id }
    });

    if (!account) {
      return res.status(404).json({
        success: false,
        error: '邮箱账户不存在'
      });
    }

    const stats = await ImapService.getMailboxStats(account);

    res.json({
      success: true,
      data: stats
    });
  } catch (error) {
    console.error('获取邮箱统计失败:', error);
    res.status(500).json({
      success: false,
      error: '获取邮箱统计失败: ' + error.message
    });
  }
});

module.exports = router;
