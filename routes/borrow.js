const express = require('express');
const router = express.Router();
const borrowController = require('../controllers/borrowController');
const { authenticatedUser, staffOrAdmin } = require('../middleware/auth');

// Routes accessible to all authenticated users
router.post('/', authenticatedUser, borrowController.createBorrowRequest);
router.get('/', authenticatedUser, borrowController.getBorrowRequests);
router.get('/stats', authenticatedUser, borrowController.getDashboardStats);
router.get('/:id', authenticatedUser, borrowController.getBorrowRequestById);

// Routes accessible to staff and admin only
router.put('/:id/approve-reject', authenticatedUser, staffOrAdmin, borrowController.updateBorrowRequestStatus);
router.put('/:id/mark-borrowed', authenticatedUser, staffOrAdmin, borrowController.markAsBorrowed);
router.put('/:id/mark-returned', authenticatedUser, staffOrAdmin, borrowController.markAsReturned);

module.exports = router;