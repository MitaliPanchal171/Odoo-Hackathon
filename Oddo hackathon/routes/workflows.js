const express = require('express');
const { body, validationResult } = require('express-validator');
const Company = require('../models/Company');
const User = require('../models/User');
const { auth, requireRole } = require('../middleware/auth');

const router = express.Router();

// @route   GET /api/workflows
// @desc    Get approval workflows for company
// @access  Private (Admin)
router.get('/', auth, requireRole(['admin']), async (req, res) => {
  try {
    const company = await Company.findById(req.user.company._id);
    res.json(company.settings.approvalWorkflows || []);
  } catch (error) {
    console.error('Get workflows error:', error);
    res.status(500).json({ message: 'Server error' });
  }
});

// @route   POST /api/workflows
// @desc    Create new approval workflow
// @access  Private (Admin)
router.post('/', auth, requireRole(['admin']), [
  body('name').trim().isLength({ min: 1 }).withMessage('Workflow name is required'),
  body('amountThreshold').isNumeric().isFloat({ min: 0 }).withMessage('Amount threshold must be a positive number'),
  body('workflowType').isIn(['sequential', 'conditional', 'hybrid']).withMessage('Invalid workflow type'),
  body('approvers').isArray({ min: 1 }).withMessage('At least one approver is required'),
  body('approvers.*.step').isInt({ min: 1 }).withMessage('Step must be a positive integer'),
  body('approvers.*.role').isIn(['manager', 'finance', 'director', 'admin', 'specific']).withMessage('Invalid approver role')
], async (req, res) => {
  try {
    const errors = validationResult(req);
    if (!errors.isEmpty()) {
      return res.status(400).json({ errors: errors.array() });
    }

    const { name, amountThreshold, workflowType, approvers, conditionalRules } = req.body;

    // Validate approvers
    for (const approver of approvers) {
      if (approver.role === 'specific' && !approver.specificUser) {
        return res.status(400).json({ message: 'Specific user must be provided for specific role' });
      }
      
      if (approver.specificUser) {
        const user = await User.findOne({ 
          _id: approver.specificUser, 
          company: req.user.company._id,
          isActive: true 
        });
        if (!user) {
          return res.status(400).json({ message: 'Invalid specific user selected' });
        }
      }
    }

    const company = await Company.findById(req.user.company._id);
    
    const newWorkflow = {
      name,
      amountThreshold,
      workflowType,
      approvers,
      conditionalRules: conditionalRules || {}
    };

    company.settings.approvalWorkflows = company.settings.approvalWorkflows || [];
    company.settings.approvalWorkflows.push(newWorkflow);

    await company.save();

    res.status(201).json({
      message: 'Workflow created successfully',
      workflow: newWorkflow
    });
  } catch (error) {
    console.error('Create workflow error:', error);
    res.status(500).json({ message: 'Server error' });
  }
});

// @route   PUT /api/workflows/:id
// @desc    Update approval workflow
// @access  Private (Admin)
router.put('/:id', auth, requireRole(['admin']), [
  body('name').optional().trim().isLength({ min: 1 }).withMessage('Workflow name cannot be empty'),
  body('amountThreshold').optional().isNumeric().isFloat({ min: 0 }).withMessage('Amount threshold must be a positive number'),
  body('workflowType').optional().isIn(['sequential', 'conditional', 'hybrid']).withMessage('Invalid workflow type')
], async (req, res) => {
  try {
    const errors = validationResult(req);
    if (!errors.isEmpty()) {
      return res.status(400).json({ errors: errors.array() });
    }

    const workflowId = req.params.id;
    const updates = req.body;

    const company = await Company.findById(req.user.company._id);
    const workflowIndex = company.settings.approvalWorkflows.findIndex(
      w => w._id.toString() === workflowId
    );

    if (workflowIndex === -1) {
      return res.status(404).json({ message: 'Workflow not found' });
    }

    // Update workflow
    Object.assign(company.settings.approvalWorkflows[workflowIndex], updates);

    await company.save();

    res.json({
      message: 'Workflow updated successfully',
      workflow: company.settings.approvalWorkflows[workflowIndex]
    });
  } catch (error) {
    console.error('Update workflow error:', error);
    res.status(500).json({ message: 'Server error' });
  }
});

// @route   DELETE /api/workflows/:id
// @desc    Delete approval workflow
// @access  Private (Admin)
router.delete('/:id', auth, requireRole(['admin']), async (req, res) => {
  try {
    const workflowId = req.params.id;

    const company = await Company.findById(req.user.company._id);
    const workflowIndex = company.settings.approvalWorkflows.findIndex(
      w => w._id.toString() === workflowId
    );

    if (workflowIndex === -1) {
      return res.status(404).json({ message: 'Workflow not found' });
    }

    company.settings.approvalWorkflows.splice(workflowIndex, 1);
    await company.save();

    res.json({ message: 'Workflow deleted successfully' });
  } catch (error) {
    console.error('Delete workflow error:', error);
    res.status(500).json({ message: 'Server error' });
  }
});

// @route   GET /api/workflows/users
// @desc    Get users for workflow configuration
// @access  Private (Admin)
router.get('/users', auth, requireRole(['admin']), async (req, res) => {
  try {
    const users = await User.find({ 
      company: req.user.company._id,
      isActive: true 
    })
    .select('name email role')
    .sort({ name: 1 });

    res.json(users);
  } catch (error) {
    console.error('Get users error:', error);
    res.status(500).json({ message: 'Server error' });
  }
});

module.exports = router;
