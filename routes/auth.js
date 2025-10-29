const express = require('express');
const router = express.Router();
const authController = require('../controllers/authController');
const { authenticatedUser } = require('../middleware/auth');

// Public routes
router.post('/register', authController.register);
router.post('/login', authController.login);

// Protected routes
router.get('/profile', authenticatedUser, authController.getProfile);
router.put('/profile', authenticatedUser, authController.updateProfile);

module.exports = router;