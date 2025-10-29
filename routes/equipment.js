const express = require('express');
const router = express.Router();
const equipmentController = require('../controllers/equipmentController');
const { authenticatedUser, adminOnly } = require('../middleware/auth');

// Public routes (accessible to all authenticated users)
router.get('/', authenticatedUser, equipmentController.getAllEquipment);
router.get('/categories', authenticatedUser, equipmentController.getCategories);
router.get('/:id', authenticatedUser, equipmentController.getEquipmentById);

// Admin-only routes
router.post('/', authenticatedUser, adminOnly, equipmentController.createEquipment);
router.put('/:id', authenticatedUser, adminOnly, equipmentController.updateEquipment);
router.delete('/:id', authenticatedUser, adminOnly, equipmentController.deleteEquipment);

module.exports = router;