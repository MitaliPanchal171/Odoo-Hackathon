const express = require('express');
const { body, validationResult } = require('express-validator');
const User = require('../models/User');
const { auth, requireRole } = require('../middleware/auth');

const router = express.Router();

// @route   GET /api/users
// @desc    Get all users in company
// @access  Private (Admin/Manager)
router.get('/', auth, requireRole(['admin', 'manager']), async (req, res) => {
  try {
    const users = await User.find({ 
      company: req.user.company._id,
      isActive: true 
    })
    .select('-password')
    .populate('manager', 'name email')
    .sort({ createdAt: -1 });

    res.json(users);
  } catch (error) {
    console.error('Get users error:', error);
    res.status(500).json({ message: 'Server error' });
  }
});

// @route   POST /api/users
// @desc    Create new employee/manager
// @access  Private (Admin only)
router.post('/', auth, requireRole(['admin']), [
  body('name').trim().isLength({ min: 2 }).withMessage('Name must be at least 2 characters'),
  body('email').isEmail().normalizeEmail().withMessage('Please provide a valid email'),
  body('password').isLength({ min: 6 }).withMessage('Password must be at least 6 characters'),
  body('role').isIn(['employee', 'manager', 'finance', 'director']).withMessage('Role must be employee, manager, finance, or director'),
  body('managerId').optional().isMongoId().withMessage('Invalid manager ID')
], async (req, res) => {
  try {
    const errors = validationResult(req);
    if (!errors.isEmpty()) {
      return res.status(400).json({ errors: errors.array() });
    }

    const { name, email, password, role, managerId } = req.body;

    // Check if user already exists
    const existingUser = await User.findOne({ email });
    if (existingUser) {
      return res.status(400).json({ message: 'User with this email already exists' });
    }

    // Validate manager if provided
    let manager = null;
    if (managerId) {
      manager = await User.findOne({ 
        _id: managerId, 
        company: req.user.company._id,
        role: 'manager',
        isActive: true
      });
      if (!manager) {
        return res.status(400).json({ message: 'Invalid manager selected' });
      }
    }

    // Create user
    const user = new User({
      name,
      email,
      password,
      role,
      company: req.user.company._id,
      manager: managerId || null
    });

    await user.save();

    // Populate manager info for response
    await user.populate('manager', 'name email');

    res.status(201).json({
      message: 'User created successfully',
      user: {
        id: user._id,
        name: user.name,
        email: user.email,
        role: user.role,
        manager: user.manager
      }
    });
  } catch (error) {
    console.error('Create user error:', error);
    res.status(500).json({ message: 'Server error' });
  }
});

// @route   PUT /api/users/:id
// @desc    Update user role or manager
// @access  Private (Admin only)
router.put('/:id', auth, requireRole(['admin']), [
  body('role').optional().isIn(['employee', 'manager', 'finance', 'director']).withMessage('Role must be employee, manager, finance, or director'),
  body('managerId').optional().isMongoId().withMessage('Invalid manager ID')
], async (req, res) => {
  try {
    const errors = validationResult(req);
    if (!errors.isEmpty()) {
      return res.status(400).json({ errors: errors.array() });
    }

    const { role, managerId } = req.body;
    const userId = req.params.id;

    // Find user in same company
    const user = await User.findOne({ 
      _id: userId, 
      company: req.user.company._id,
      isActive: true
    });

    if (!user) {
      return res.status(404).json({ message: 'User not found' });
    }

    // Don't allow changing admin role
    if (user.role === 'admin') {
      return res.status(400).json({ message: 'Cannot modify admin user' });
    }

    // Validate manager if provided
    if (managerId) {
      const manager = await User.findOne({ 
        _id: managerId, 
        company: req.user.company._id,
        role: 'manager',
        isActive: true
      });
      if (!manager) {
        return res.status(400).json({ message: 'Invalid manager selected' });
      }
    }

    // Update user
    if (role) user.role = role;
    if (managerId !== undefined) user.manager = managerId || null;

    await user.save();
    await user.populate('manager', 'name email');

    res.json({
      message: 'User updated successfully',
      user: {
        id: user._id,
        name: user.name,
        email: user.email,
        role: user.role,
        manager: user.manager
      }
    });
  } catch (error) {
    console.error('Update user error:', error);
    res.status(500).json({ message: 'Server error' });
  }
});

// @route   DELETE /api/users/:id
// @desc    Deactivate user
// @access  Private (Admin only)
router.delete('/:id', auth, requireRole(['admin']), async (req, res) => {
  try {
    const userId = req.params.id;

    // Find user in same company
    const user = await User.findOne({ 
      _id: userId, 
      company: req.user.company._id,
      isActive: true
    });

    if (!user) {
      return res.status(404).json({ message: 'User not found' });
    }

    // Don't allow deactivating admin
    if (user.role === 'admin') {
      return res.status(400).json({ message: 'Cannot deactivate admin user' });
    }

    // Deactivate user
    user.isActive = false;
    await user.save();

    res.json({ message: 'User deactivated successfully' });
  } catch (error) {
    console.error('Deactivate user error:', error);
    res.status(500).json({ message: 'Server error' });
  }
});

// @route   GET /api/users/managers
// @desc    Get all managers in company
// @access  Private (Admin)
router.get('/managers', auth, requireRole(['admin']), async (req, res) => {
  try {
    const managers = await User.find({ 
      company: req.user.company._id,
      role: 'manager',
      isActive: true 
    })
    .select('name email')
    .sort({ name: 1 });

    res.json(managers);
  } catch (error) {
    console.error('Get managers error:', error);
    res.status(500).json({ message: 'Server error' });
  }
});

module.exports = router;
