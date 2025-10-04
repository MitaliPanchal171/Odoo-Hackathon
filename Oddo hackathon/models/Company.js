const mongoose = require('mongoose');

const companySchema = new mongoose.Schema({
  name: {
    type: String,
    required: true,
    trim: true
  },
  currency: {
    type: String,
    required: true,
    default: 'USD',
    uppercase: true
  },
  country: {
    type: String,
    required: true,
    trim: true
  },
  settings: {
    approvalWorkflows: [{
      name: {
        type: String,
        required: true
      },
      amountThreshold: {
        type: Number,
        required: true
      },
      workflowType: {
        type: String,
        enum: ['sequential', 'conditional', 'hybrid'],
        default: 'sequential'
      },
      approvers: [{
        step: {
          type: Number,
          required: true
        },
        role: {
          type: String,
          enum: ['manager', 'finance', 'director', 'admin', 'specific'],
          required: true
        },
        specificUser: {
          type: mongoose.Schema.Types.ObjectId,
          ref: 'User',
          default: null
        },
        isRequired: {
          type: Boolean,
          default: true
        }
      }],
      conditionalRules: {
        percentageRule: {
          enabled: {
            type: Boolean,
            default: false
          },
          percentage: {
            type: Number,
            min: 0,
            max: 100,
            default: 60
          }
        },
        specificApproverRule: {
          enabled: {
            type: Boolean,
            default: false
          },
          approverRole: {
            type: String,
            enum: ['manager', 'finance', 'director', 'admin']
          },
          specificUser: {
            type: mongoose.Schema.Types.ObjectId,
            ref: 'User'
          }
        },
        hybridRule: {
          enabled: {
            type: Boolean,
            default: false
          },
          logic: {
            type: String,
            enum: ['AND', 'OR'],
            default: 'OR'
          }
        }
      }
    }],
    defaultApprovalFlow: {
      type: String,
      enum: ['manager', 'admin'],
      default: 'manager'
    }
  }
}, {
  timestamps: true
});

module.exports = mongoose.model('Company', companySchema);
