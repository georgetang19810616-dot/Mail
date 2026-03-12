const Imap = require('imap');
const { simpleParser } = require('mailparser');
const CryptoService = require('./CryptoService');

class ImapService {
  constructor() {
    this.connections = new Map();
    this.providerConfigs = {
      outlook: {
        host: 'outlook.office365.com',
        port: 993,
        tls: true,
        authTimeout: 10000,
        connTimeout: 30000
      },
      '163': {
        host: 'imap.163.com',
        port: 993,
        tls: true,
        authTimeout: 10000,
        connTimeout: 30000
      },
      aliyun: {
        host: 'imap.aliyun.com',
        port: 993,
        tls: true,
        authTimeout: 10000,
        connTimeout: 30000
      }
    };
  }

  // 获取IMAP配置
  getImapConfig(provider) {
    const config = this.providerConfigs[provider];
    if (!config) {
      throw new Error(`不支持的邮箱提供商: ${provider}`);
    }
    return config;
  }

  // 创建IMAP连接
  createConnection(account) {
    const config = this.getImapConfig(account.provider);
    const password = CryptoService.decrypt(account.password);

    return new Imap({
      ...config,
      user: account.email,
      password: password
    });
  }

  // 同步未读邮件
  async syncEmails(account, limit = 20) {
    return new Promise((resolve, reject) => {
      const imap = this.createConnection(account);
      const emails = [];

      imap.once('ready', () => {
        imap.openBox('INBOX', false, (err, box) => {
          if (err) {
            imap.end();
            return reject(new Error(`打开收件箱失败: ${err.message}`));
          }

          // 搜索未读邮件
          imap.search(['UNSEEN'], (err, results) => {
            if (err) {
              imap.end();
              return reject(new Error(`搜索邮件失败: ${err.message}`));
            }

            if (!results || results.length === 0) {
              imap.end();
              return resolve([]);
            }

            // 只获取最新的limit封邮件
            const fetchResults = results.slice(-limit);
            
            const fetch = imap.fetch(fetchResults, {
              bodies: 'HEADER.FIELDS (FROM TO SUBJECT DATE MESSAGE-ID)',
              struct: true
            });

            fetch.on('message', (msg, seqno) => {
              const email = { 
                id: seqno, 
                accountId: account.id,
                uid: null,
                subject: '',
                from: '',
                to: '',
                date: null,
                preview: '',
                flags: []
              };

              msg.on('body', (stream) => {
                let buffer = '';
                stream.on('data', chunk => {
                  buffer += chunk.toString('utf8');
                });
                stream.once('end', () => {
                  simpleParser(buffer, (err, parsed) => {
                    if (!err) {
                      email.subject = parsed.subject || '(无主题)';
                      email.from = parsed.from?.text || '';
                      email.to = parsed.to?.text || '';
                      email.date = parsed.date;
                      email.messageId = parsed.messageId;
                    }
                  });
                });
              });

              msg.once('attributes', (attrs) => {
                email.flags = attrs.flags || [];
                email.uid = attrs.uid;
              });

              msg.once('end', () => {
                emails.push(email);
              });
            });

            fetch.once('error', (err) => {
              imap.end();
              reject(new Error(`获取邮件失败: ${err.message}`));
            });

            fetch.once('end', () => {
              imap.end();
              // 按日期排序，最新的在前
              emails.sort((a, b) => new Date(b.date) - new Date(a.date));
              resolve(emails);
            });
          });
        });
      });

      imap.once('error', (err) => {
        reject(new Error(`IMAP连接失败: ${err.message}`));
      });

      imap.once('end', () => {
        console.log(`IMAP连接已关闭: ${account.email}`);
      });

      try {
        imap.connect();
      } catch (err) {
        reject(new Error(`连接异常: ${err.message}`));
      }
    });
  }

  // 获取邮件完整内容
  async getFullMessage(account, uid) {
    return new Promise((resolve, reject) => {
      const imap = this.createConnection(account);

      imap.once('ready', () => {
        imap.openBox('INBOX', false, (err, box) => {
          if (err) {
            imap.end();
            return reject(err);
          }

          const fetch = imap.fetch([uid], {
            bodies: '',
            struct: true
          });

          fetch.on('message', (msg, seqno) => {
            let fullBody = '';

            msg.on('body', (stream) => {
              stream.on('data', chunk => {
                fullBody += chunk.toString('utf8');
              });
            });

            msg.once('end', () => {
              simpleParser(fullBody, (err, parsed) => {
                if (err) {
                  imap.end();
                  return reject(err);
                }

                const result = {
                  uid: uid,
                  subject: parsed.subject || '(无主题)',
                  from: parsed.from,
                  to: parsed.to,
                  cc: parsed.cc,
                  bcc: parsed.bcc,
                  date: parsed.date,
                  text: parsed.text,
                  html: parsed.html,
                  attachments: parsed.attachments?.map(att => ({
                    filename: att.filename,
                    contentType: att.contentType,
                    size: att.size
                  })) || []
                };

                imap.end();
                resolve(result);
              });
            });
          });

          fetch.once('error', (err) => {
            imap.end();
            reject(err);
          });
        });
      });

      imap.once('error', (err) => {
        reject(err);
      });

      imap.connect();
    });
  }

  // 标记邮件为已读
  async markAsRead(account, uid) {
    return new Promise((resolve, reject) => {
      const imap = this.createConnection(account);

      imap.once('ready', () => {
        imap.openBox('INBOX', false, (err, box) => {
          if (err) {
            imap.end();
            return reject(err);
          }

          imap.addFlags([uid], '\\Seen', (err) => {
            imap.end();
            if (err) {
              return reject(err);
            }
            resolve({ success: true });
          });
        });
      });

      imap.once('error', (err) => {
        reject(err);
      });

      imap.connect();
    });
  }

  // 删除邮件
  async deleteMessage(account, uid) {
    return new Promise((resolve, reject) => {
      const imap = this.createConnection(account);

      imap.once('ready', () => {
        imap.openBox('INBOX', false, (err, box) => {
          if (err) {
            imap.end();
            return reject(err);
          }

          imap.addFlags([uid], '\\Deleted', (err) => {
            if (err) {
              imap.end();
              return reject(err);
            }

            imap.expunge((err) => {
              imap.end();
              if (err) {
                return reject(err);
              }
              resolve({ success: true });
            });
          });
        });
      });

      imap.once('error', (err) => {
        reject(err);
      });

      imap.connect();
    });
  }

  // 获取邮件总数和未读数
  async getMailboxStats(account) {
    return new Promise((resolve, reject) => {
      const imap = this.createConnection(account);

      imap.once('ready', () => {
        imap.openBox('INBOX', false, (err, box) => {
          if (err) {
            imap.end();
            return reject(err);
          }

          const stats = {
            total: box.messages.total,
            new: box.messages.new,
            unread: box.messages.total - box.messages.new
          };

          imap.end();
          resolve(stats);
        });
      });

      imap.once('error', (err) => {
        reject(err);
      });

      imap.connect();
    });
  }
}

module.exports = new ImapService();
