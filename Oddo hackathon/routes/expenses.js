const express = require('express');
const { body, validationResult } = require('express-validator');
const Expense = require('../models/Expense');
const User = require('../models/User');
const { auth, requireRole } = require('../middleware/auth');
const ApprovalWorkflowService = require('../services/approvalWorkflowService');

const router = express.Router();

// @route   POST /api/expenses
// @desc    Submit new expense
// @access  Private (Employee)
router.post('/', auth, requireRole(['employee', 'manager', 'admin']), [
  body('amount').isNumeric().isFloat({ min: 0.01 }).withMessage('Amount must be a positive number'),
  body('currency').trim().isLength({ min: 3, max: 3 }).withMessage('Currency must be 3 characters'),
  body('category').trim().isLength({ min: 1 }).withMessage('Category is required'),
  body('description').trim().isLength({ min: 1 }).withMessage('Description is required'),
  body('date').isISO8601().withMessage('Valid date is required')
], async (req, res) => {
  try {
    const errors = validationResult(req);
    if (!errors.isEmpty()) {
      return res.status(400).json({ errors: errors.array() });
    }

    const { amount, currency, category, description, date, receipt } = req.body;

    // Create expense first
    const expense = new Expense({
      employee: req.user._id,
      company: req.user.company._id,
      amount,
      currency: currency.toUpperCase(),
      category,
      description,
      date: new Date(date),
      receipt: receipt || null
    });

    // Populate employee data for workflow determination
    await expense.populate('employee');

    // Determine approval workflow
    const workflow = await ApprovalWorkflowService.determineWorkflow(expense, req.user.company);
    expense.approvalWorkflow = workflow;

    // Set current approver (first step)
    if (workflow.approvers.length > 0) {
      expense.currentApprover = workflow.approvers[0].approver;
    }

    await expense.save();

    // Populate employee and current approver info
    await expense.populate([
      { path: 'employee', select: 'name email' },
      { path: 'currentApprover', select: 'name email role' }
    ]);

    res.status(201).json({
      message: 'Expense submitted successfully',
      expense
    });
  } catch (error) {
    console.error('Submit expense error:', error);
    res.status(500).json({ message: 'Server error' });
  }
});

// @route   GET /api/expenses
// @desc    Get user's expenses
// @access  Private
router.get('/', auth, async (req, res) => {
  try {
    const { status, page = 1, limit = 10 } = req.query;
    
    let query = { 
      employee: req.user._id,
      company: req.user.company._id 
    };
    
    if (status && ['pending', 'approved', 'rejected'].includes(status)) {
      query.status = status;
    }

    const expenses = await Expense.find(query)
      .populate('currentApprover', 'name email role')
      .sort({ createdAt: -1 })
      .limit(limit * 1)
      .skip((page - 1) * limit);

    const total = await Expense.countDocuments(query);

    res.json({
      expenses,
      totalPages: Math.ceil(total / limit),
      currentPage: page,
      total
    });
  } catch (error) {
    console.error('Get expenses error:', error);
    res.status(500).json({ message: 'Server error' });
  }
});

// @route   GET /api/expenses/pending
// @desc    Get expenses pending approval
// @access  Private (Manager/Admin/Finance/Director)
router.get('/pending', auth, requireRole(['manager', 'admin', 'finance', 'director']), async (req, res) => {
  try {
    const { page = 1, limit = 10 } = req.query;
    
    let query = { 
      company: req.user.company._id,
      status: { $in: ['pending', 'partially_approved'] }
    };

    // Filter by current approver for non-admin users
    if (req.user.role !== 'admin') {
      query['approvalWorkflow.approvers'] = {
        $elemMatch: {
          approver: req.user._id,
          status: 'pending'
        }
      };
    }

    const expenses = await Expense.find(query)
      .populate('employee', 'name email')
      .populate('currentApprover', 'name email role')
      .populate('approvalWorkflow.approvers.approver', 'name email role')
      .sort({ createdAt: -1 })
      .limit(limit * 1)
      .skip((page - 1) * limit);

    const total = await Expense.countDocuments(query);

    // Add workflow progress to each expense
    const expensesWithProgress = expenses.map(expense => ({
      ...expense.toObject(),
      workflowProgress: ApprovalWorkflowService.getWorkflowProgress(expense)
    }));

    res.json({
      expenses: expensesWithProgress,
      totalPages: Math.ceil(total / limit),
      currentPage: page,
      total
    });
  } catch (error) {
    console.error('Get pending expenses error:', error);
    res.status(500).json({ message: 'Server error' });
  }
});

// @route   PUT /api/expenses/:id/approve
// @desc    Approve expense
// @access  Private (Manager/Admin/Finance/Director)
router.put('/:id/approve', auth, requireRole(['manager', 'admin', 'finance', 'director']), [
  body('comment').optional().trim()
], async (req, res) => {
  try {
    const errors = validationResult(req);
    if (!errors.isEmpty()) {
      return res.status(400).json({ errors: errors.array() });
    }

    const { comment } = req.body;
    const expenseId = req.params.id;

    const expense = await Expense.findOne({
      _id: expenseId,
      company: req.user.company._id,
      status: { $in: ['pending', 'partially_approved'] }
    }).populate('employee');

    if (!expense) {
      return res.status(404).json({ message: 'Expense not found or already processed' });
    }

    // Check if current user is authorized to approve this expense
    const currentApprover = expense.approvalWorkflow.approvers.find(
      a => a.approver.toString() === req.user._id.toString() && 
           a.step === expense.approvalWorkflow.currentStep &&
           a.status === 'pending'
    );

    if (!currentApprover) {
      return res.status(403).json({ message: 'You are not authorized to approve this expense at this step' });
    }

    // Process approval using workflow service
    const result = await ApprovalWorkflowService.processApproval(
      expense, 
      req.user._id, 
      'approved', 
      comment
    );

    await expense.save();

    // Populate for response
    await expense.populate([
      { path: 'employee', select: 'name email' },
      { path: 'approvalHistory.approver', select: 'name email role' },
      { path: 'approvalWorkflow.approvers.approver', select: 'name email role' }
    ]);

    res.json({
      message: result.message,
      expense,
      workflowProgress: ApprovalWorkflowService.getWorkflowProgress(expense)
    });
  } catch (error) {
    console.error('Approve expense error:', error);
    res.status(500).json({ message: 'Server error' });
  }
});

// @route   PUT /api/expenses/:id/reject
// @desc    Reject expense
// @access  Private (Manager/Admin/Finance/Director)
router.put('/:id/reject', auth, requireRole(['manager', 'admin', 'finance', 'director']), [
  body('comment').trim().isLength({ min: 1 }).withMessage('Rejection comment is required')
], async (req, res) => {
  try {
    const errors = validationResult(req);
    if (!errors.isEmpty()) {
      return res.status(400).json({ errors: errors.array() });
    }

    const { comment } = req.body;
    const expenseId = req.params.id;

    const expense = await Expense.findOne({
      _id: expenseId,
      company: req.user.company._id,
      status: { $in: ['pending', 'partially_approved'] }
    }).populate('employee');

    if (!expense) {
      return res.status(404).json({ message: 'Expense not found or already processed' });
    }

    // Check if current user is authorized to reject this expense
    const currentApprover = expense.approvalWorkflow.approvers.find(
      a => a.approver.toString() === req.user._id.toString() && 
           a.step === expense.approvalWorkflow.currentStep &&
           a.status === 'pending'
    );

    if (!currentApprover) {
      return res.status(403).json({ message: 'You are not authorized to reject this expense at this step' });
    }

    // Process rejection using workflow service
    const result = await ApprovalWorkflowService.processApproval(
      expense, 
      req.user._id, 
      'rejected', 
      comment
    );

    await expense.save();

    // Populate for response
    await expense.populate([
      { path: 'employee', select: 'name email' },
      { path: 'approvalHistory.approver', select: 'name email role' },
      { path: 'approvalWorkflow.approvers.approver', select: 'name email role' }
    ]);

    res.json({
      message: result.message,
      expense,
      workflowProgress: ApprovalWorkflowService.getWorkflowProgress(expense)
    });
  } catch (error) {
    console.error('Reject expense error:', error);
    res.status(500).json({ message: 'Server error' });
  }
});

// @route   GET /api/expenses/:id
// @desc    Get single expense details
// @access  Private
router.get('/:id', auth, async (req, res) => {
  try {
    const expense = await Expense.findOne({
      _id: req.params.id,
      company: req.user.company._id
    })
    .populate('employee', 'name email')
    .populate('currentApprover', 'name email role')
    .populate('approvalHistory.approver', 'name email role');

    if (!expense) {
      return res.status(404).json({ message: 'Expense not found' });
    }

    // Check if user can view this expense
    if (expense.employee._id.toString() !== req.user._id.toString() && 
        req.user.role !== 'admin' && 
        expense.currentApprover?._id.toString() !== req.user._id.toString()) {
      return res.status(403).json({ message: 'Access denied' });
    }

    res.json(expense);
  } catch (error) {
    console.error('Get expense error:', error);
    res.status(500).json({ message: 'Server error' });
  }
});

module.exports = router;
