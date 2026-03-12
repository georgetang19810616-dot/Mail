const { DataTypes } = require('sequelize');
const sequelize = require('../config/database');

const EmailAccount = sequelize.define('EmailAccount', {
  id: {
    type: DataTypes.INTEGER,
    primaryKey: true,
    autoIncrement: true
  },
  userId: {
    type: DataTypes.INTEGER,
    allowNull: false,
    field: 'user_id'
  },
  email: {
    type: DataTypes.STRING(255),
    allowNull: false,
    validate: {
      isEmail: true
    }
  },
  password: {
    type: DataTypes.TEXT,
    allowNull: false
  },
  provider: {
    type: DataTypes.STRING(50),
    allowNull: false,
    validate: {
      isIn: [['outlook', '163', 'aliyun']]
    }
  },
  nickname: {
    type: DataTypes.STRING(100),
    allowNull: true
  },
  status: {
    type: DataTypes.STRING(20),
    defaultValue: 'active',
    validate: {
      isIn: [['active', 'error', 'disabled']]
    }
  },
  lastSync: {
    type: DataTypes.DATE,
    allowNull: true,
    field: 'last_sync'
  },
  lastError: {
    type: DataTypes.TEXT,
    allowNull: true,
    field: 'last_error'
  },
  createdAt: {
    type: DataTypes.DATE,
    defaultValue: DataTypes.NOW,
    field: 'created_at'
  },
  updatedAt: {
    type: DataTypes.DATE,
    defaultValue: DataTypes.NOW,
    field: 'updated_at'
  }
}, {
  tableName: 'email_accounts',
  timestamps: false,
  indexes: [
    {
      fields: ['user_id']
    },
    {
      fields: ['email'],
      unique: true
    }
  ]
});

module.exports = EmailAccount;
