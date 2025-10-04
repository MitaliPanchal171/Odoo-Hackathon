const mongoose = require('mongoose');

const expenseSchema = new mongoose.Schema({
  employee: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'User',
    required: true
  },
  company: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'Company',
    required: true
  },
  amount: {
    type: Number,
    required: true,
    min: 0
  },
  currency: {
    type: String,
    required: true,
    uppercase: true
  },
  category: {
    type: String,
    required: true,
    trim: true
  },
  description: {
    type: String,
    required: true,
    trim: true
  },
  date: {
    type: Date,
    required: true
  },
  status: {
    type: String,
    enum: ['pending', 'approved', 'rejected', 'partially_approved'],
    default: 'pending'
  },
  approvalWorkflow: {
    workflowId: {
      type: String,
      default: null
    },
    currentStep: {
      type: Number,
      default: 1
    },
    totalSteps: {
      type: Number,
      default: 1
    },
    approvers: [{
      step: {
        type: Number,
        required: true
      },
      approver: {
        type: mongoose.Schema.Types.ObjectId,
        ref: 'User',
        required: true
      },
      role: {
        type: String,
        required: true
      },
      status: {
        type: String,
        enum: ['pending', 'approved', 'rejected', 'skipped'],
        default: 'pending'
      },
      action: {
        type: String,
        enum: ['approved', 'rejected', 'skipped'],
        default: undefined
      },
      comment: {
        type: String,
        trim: true
      },
      timestamp: {
        type: Date,
        default: null
      }
    }],
    conditionalApproval: {
      percentageApproved: {
        type: Number,
        default: 0
      },
      specificApproverApproved: {
        type: Boolean,
        default: false
      },
      hybridConditionMet: {
        type: Boolean,
        default: false
      }
    }
  },
  approvalHistory: [{
    approver: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true
    },
    action: {
      type: String,
      enum: ['approved', 'rejected'],
      required: true
    },
    comment: {
      type: String,
      trim: true
    },
    timestamp: {
      type: Date,
      default: Date.now
    }
  }],
  currentApprover: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'User',
    default: null
  },
  receipt: {
    type: String, // URL to uploaded receipt image
    default: null
  }
}, {
  timestamps: true
});

module.exports = mongoose.model('Expense', expenseSchema);
