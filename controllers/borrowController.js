const { query, transaction } = require('../config/database');

// Create a new borrow request
const createBorrowRequest = async (req, res) => {
  try {
    const { 
      equipmentId, 
      quantityRequested = 1, 
      startDate, 
      endDate, 
      notes 
    } = req.body;
    
    const userId = req.user.id;

    // Validation
    if (!equipmentId || !startDate || !endDate) {
      return res.status(400).json({
        error: 'Equipment ID, start date, and end date are required'
      });
    }

    if (quantityRequested < 1) {
      return res.status(400).json({
        error: 'Quantity requested must be at least 1'
      });
    }

    const start = new Date(startDate);
    const end = new Date(endDate);
    const today = new Date();
    today.setHours(0, 0, 0, 0);

    if (start < today) {
      return res.status(400).json({
        error: 'Start date cannot be in the past'
      });
    }

    if (end <= start) {
      return res.status(400).json({
        error: 'End date must be after start date'
      });
    }

    // Check if equipment exists and has sufficient quantity
    const equipmentResult = await query(
      'SELECT * FROM equipment WHERE id = $1',
      [equipmentId]
    );

    if (equipmentResult.rows.length === 0) {
      return res.status(404).json({
        error: 'Equipment not found'
      });
    }

    const equipment = equipmentResult.rows[0];

    if (quantityRequested > equipment.available_quantity) {
      return res.status(400).json({
        error: `Insufficient quantity available. Requested: ${quantityRequested}, Available: ${equipment.available_quantity}`
      });
    }

    // Check for overlapping bookings
    const conflictResult = await query(`
      SELECT COUNT(*) as count
      FROM borrow_requests br
      WHERE br.equipment_id = $1 
        AND br.status IN ('approved', 'borrowed')
        AND (
          (br.start_date <= $2 AND br.end_date >= $2) OR
          (br.start_date <= $3 AND br.end_date >= $3) OR
          (br.start_date >= $2 AND br.end_date <= $3)
        )
    `, [equipmentId, startDate, endDate]);

    const overlappingRequests = parseInt(conflictResult.rows[0].count);
    const availableForPeriod = equipment.total_quantity - overlappingRequests;

    if (quantityRequested > availableForPeriod) {
      return res.status(400).json({
        error: `Equipment not available for the requested period. Available: ${availableForPeriod}, Requested: ${quantityRequested}`
      });
    }

    // Create borrow request
    const result = await query(`
      INSERT INTO borrow_requests (
        user_id, equipment_id, quantity_requested, start_date, end_date, notes
      ) VALUES ($1, $2, $3, $4, $5, $6)
      RETURNING *
    `, [userId, equipmentId, quantityRequested, startDate, endDate, notes]);

    const borrowRequest = result.rows[0];

    // Get complete request info with user and equipment details
    const completeResult = await query(`
      SELECT 
        br.*,
        u.full_name as user_name,
        u.email as user_email,
        e.name as equipment_name,
        e.category as equipment_category
      FROM borrow_requests br
      JOIN users u ON br.user_id = u.id
      JOIN equipment e ON br.equipment_id = e.id
      WHERE br.id = $1
    `, [borrowRequest.id]);

    res.status(201).json({
      message: 'Borrow request created successfully',
      borrowRequest: completeResult.rows[0]
    });

  } catch (error) {
    console.error('Create borrow request error:', error);
    res.status(500).json({
      error: 'Internal server error while creating borrow request'
    });
  }
};

// Get borrow requests (with filters)
const getBorrowRequests = async (req, res) => {
  try {
    const { 
      status, 
      userId, 
      equipmentId, 
      page = 1, 
      limit = 20 
    } = req.query;

    let sqlQuery = `
      SELECT 
        br.*,
        u.full_name as user_name,
        u.email as user_email,
        u.role as user_role,
        e.name as equipment_name,
        e.category as equipment_category,
        approver.full_name as approved_by_name
      FROM borrow_requests br
      JOIN users u ON br.user_id = u.id
      JOIN equipment e ON br.equipment_id = e.id
      LEFT JOIN users approver ON br.approved_by = approver.id
      WHERE 1=1
    `;

    const params = [];
    let paramCount = 0;

    // Role-based filtering
    if (req.user.role === 'student') {
      // Students can only see their own requests
      paramCount++;
      sqlQuery += ` AND br.user_id = $${paramCount}`;
      params.push(req.user.id);
    } else if (userId && (req.user.role === 'staff' || req.user.role === 'admin')) {
      // Staff and admin can filter by user ID
      paramCount++;
      sqlQuery += ` AND br.user_id = $${paramCount}`;
      params.push(userId);
    }

    // Add other filters
    if (status) {
      paramCount++;
      sqlQuery += ` AND br.status = $${paramCount}`;
      params.push(status);
    }

    if (equipmentId) {
      paramCount++;
      sqlQuery += ` AND br.equipment_id = $${paramCount}`;
      params.push(equipmentId);
    }

    // Add pagination
    sqlQuery += ` ORDER BY br.created_at DESC`;
    
    const offset = (parseInt(page) - 1) * parseInt(limit);
    paramCount++;
    sqlQuery += ` LIMIT $${paramCount}`;
    params.push(parseInt(limit));
    
    paramCount++;
    sqlQuery += ` OFFSET $${paramCount}`;
    params.push(offset);

    const result = await query(sqlQuery, params);

    // Get total count
    let countQuery = `
      SELECT COUNT(*) as total 
      FROM borrow_requests br 
      WHERE 1=1
    `;
    
    const countParams = [];
    let countParamCount = 0;

    if (req.user.role === 'student') {
      countParamCount++;
      countQuery += ` AND br.user_id = $${countParamCount}`;
      countParams.push(req.user.id);
    } else if (userId && (req.user.role === 'staff' || req.user.role === 'admin')) {
      countParamCount++;
      countQuery += ` AND br.user_id = $${countParamCount}`;
      countParams.push(userId);
    }

    if (status) {
      countParamCount++;
      countQuery += ` AND br.status = $${countParamCount}`;
      countParams.push(status);
    }

    if (equipmentId) {
      countParamCount++;
      countQuery += ` AND br.equipment_id = $${countParamCount}`;
      countParams.push(equipmentId);
    }

    const countResult = await query(countQuery, countParams);
    const totalItems = parseInt(countResult.rows[0].total);
    const totalPages = Math.ceil(totalItems / parseInt(limit));

    res.json({
      borrowRequests: result.rows,
      pagination: {
        currentPage: parseInt(page),
        totalPages,
        totalItems,
        itemsPerPage: parseInt(limit)
      }
    });

  } catch (error) {
    console.error('Get borrow requests error:', error);
    res.status(500).json({
      error: 'Internal server error while fetching borrow requests'
    });
  }
};

// Get borrow request by ID
const getBorrowRequestById = async (req, res) => {
  try {
    const { id } = req.params;

    const result = await query(`
      SELECT 
        br.*,
        u.full_name as user_name,
        u.email as user_email,
        u.role as user_role,
        e.name as equipment_name,
        e.category as equipment_category,
        e.condition as equipment_condition,
        approver.full_name as approved_by_name
      FROM borrow_requests br
      JOIN users u ON br.user_id = u.id
      JOIN equipment e ON br.equipment_id = e.id
      LEFT JOIN users approver ON br.approved_by = approver.id
      WHERE br.id = $1
    `, [id]);

    if (result.rows.length === 0) {
      return res.status(404).json({
        error: 'Borrow request not found'
      });
    }

    const borrowRequest = result.rows[0];

    // Check access rights
    if (req.user.role === 'student' && borrowRequest.user_id !== req.user.id) {
      return res.status(403).json({
        error: 'Access denied. You can only view your own borrow requests.'
      });
    }

    res.json({
      borrowRequest
    });

  } catch (error) {
    console.error('Get borrow request by ID error:', error);
    res.status(500).json({
      error: 'Internal server error while fetching borrow request'
    });
  }
};

// Approve or reject borrow request (Staff/Admin only)
const updateBorrowRequestStatus = async (req, res) => {
  try {
    const { id } = req.params;
    const { status, notes } = req.body;

    // Validation
    const validStatuses = ['approved', 'rejected'];
    if (!validStatuses.includes(status)) {
      return res.status(400).json({
        error: 'Invalid status. Must be approved or rejected.'
      });
    }

    // Get current request
    const currentResult = await query(`
      SELECT br.*, e.available_quantity, e.total_quantity
      FROM borrow_requests br
      JOIN equipment e ON br.equipment_id = e.id
      WHERE br.id = $1
    `, [id]);

    if (currentResult.rows.length === 0) {
      return res.status(404).json({
        error: 'Borrow request not found'
      });
    }

    const currentRequest = currentResult.rows[0];

    if (currentRequest.status !== 'pending') {
      return res.status(400).json({
        error: `Cannot update request. Current status: ${currentRequest.status}`
      });
    }

    // If approving, check availability again
    if (status === 'approved') {
      if (currentRequest.quantity_requested > currentRequest.available_quantity) {
        return res.status(400).json({
          error: 'Insufficient equipment quantity available'
        });
      }
    }

    await transaction(async (client) => {
      // Update request status
      await client.query(`
        UPDATE borrow_requests 
        SET status = $1, approved_by = $2, approved_at = CURRENT_TIMESTAMP, notes = $3, updated_at = CURRENT_TIMESTAMP
        WHERE id = $4
      `, [status, req.user.id, notes, id]);

      // Update equipment availability if approved
      if (status === 'approved') {
        await client.query(`
          UPDATE equipment 
          SET available_quantity = available_quantity - $1
          WHERE id = $2
        `, [currentRequest.quantity_requested, currentRequest.equipment_id]);
      }
    });

    // Get updated request info
    const updatedResult = await query(`
      SELECT 
        br.*,
        u.full_name as user_name,
        u.email as user_email,
        e.name as equipment_name,
        e.category as equipment_category,
        approver.full_name as approved_by_name
      FROM borrow_requests br
      JOIN users u ON br.user_id = u.id
      JOIN equipment e ON br.equipment_id = e.id
      LEFT JOIN users approver ON br.approved_by = approver.id
      WHERE br.id = $1
    `, [id]);

    res.json({
      message: `Borrow request ${status} successfully`,
      borrowRequest: updatedResult.rows[0]
    });

  } catch (error) {
    console.error('Update borrow request status error:', error);
    res.status(500).json({
      error: 'Internal server error while updating borrow request'
    });
  }
};

// Mark item as borrowed (when physically handed over)
const markAsBorrowed = async (req, res) => {
  try {
    const { id } = req.params;
    const { notes } = req.body;

    // Get current request
    const result = await query('SELECT * FROM borrow_requests WHERE id = $1', [id]);

    if (result.rows.length === 0) {
      return res.status(404).json({
        error: 'Borrow request not found'
      });
    }

    const request = result.rows[0];

    if (request.status !== 'approved') {
      return res.status(400).json({
        error: `Cannot mark as borrowed. Current status: ${request.status}`
      });
    }

    // Update to borrowed status
    const updateResult = await query(`
      UPDATE borrow_requests 
      SET status = 'borrowed', borrowed_at = CURRENT_TIMESTAMP, notes = $1, updated_at = CURRENT_TIMESTAMP
      WHERE id = $2
      RETURNING *
    `, [notes, id]);

    // Get complete info
    const completeResult = await query(`
      SELECT 
        br.*,
        u.full_name as user_name,
        u.email as user_email,
        e.name as equipment_name,
        e.category as equipment_category,
        approver.full_name as approved_by_name
      FROM borrow_requests br
      JOIN users u ON br.user_id = u.id
      JOIN equipment e ON br.equipment_id = e.id
      LEFT JOIN users approver ON br.approved_by = approver.id
      WHERE br.id = $1
    `, [id]);

    res.json({
      message: 'Item marked as borrowed successfully',
      borrowRequest: completeResult.rows[0]
    });

  } catch (error) {
    console.error('Mark as borrowed error:', error);
    res.status(500).json({
      error: 'Internal server error while marking as borrowed'
    });
  }
};

// Mark item as returned
const markAsReturned = async (req, res) => {
  try {
    const { id } = req.params;
    const { notes } = req.body;

    await transaction(async (client) => {
      // Get current request
      const result = await client.query('SELECT * FROM borrow_requests WHERE id = $1', [id]);

      if (result.rows.length === 0) {
        throw new Error('Borrow request not found');
      }

      const request = result.rows[0];

      if (request.status !== 'borrowed') {
        throw new Error(`Cannot mark as returned. Current status: ${request.status}`);
      }

      // Update to returned status
      await client.query(`
        UPDATE borrow_requests 
        SET status = 'returned', returned_at = CURRENT_TIMESTAMP, notes = $1, updated_at = CURRENT_TIMESTAMP
        WHERE id = $2
      `, [notes, id]);

      // Return equipment to available stock
      await client.query(`
        UPDATE equipment 
        SET available_quantity = available_quantity + $1
        WHERE id = $2
      `, [request.quantity_requested, request.equipment_id]);
    });

    // Get complete info
    const completeResult = await query(`
      SELECT 
        br.*,
        u.full_name as user_name,
        u.email as user_email,
        e.name as equipment_name,
        e.category as equipment_category,
        approver.full_name as approved_by_name
      FROM borrow_requests br
      JOIN users u ON br.user_id = u.id
      JOIN equipment e ON br.equipment_id = e.id
      LEFT JOIN users approver ON br.approved_by = approver.id
      WHERE br.id = $1
    `, [id]);

    res.json({
      message: 'Item marked as returned successfully',
      borrowRequest: completeResult.rows[0]
    });

  } catch (error) {
    console.error('Mark as returned error:', error);
    if (error.message === 'Borrow request not found') {
      return res.status(404).json({ error: error.message });
    }
    if (error.message.includes('Cannot mark as returned')) {
      return res.status(400).json({ error: error.message });
    }
    res.status(500).json({
      error: 'Internal server error while marking as returned'
    });
  }
};

// Get dashboard statistics
const getDashboardStats = async (req, res) => {
  try {
    let stats = {};

    if (req.user.role === 'student') {
      // Student dashboard stats
      const studentStats = await query(`
        SELECT 
          COUNT(CASE WHEN status = 'pending' THEN 1 END) as pending_requests,
          COUNT(CASE WHEN status = 'approved' THEN 1 END) as approved_requests,
          COUNT(CASE WHEN status = 'borrowed' THEN 1 END) as borrowed_items,
          COUNT(CASE WHEN status = 'returned' THEN 1 END) as returned_items
        FROM borrow_requests 
        WHERE user_id = $1
      `, [req.user.id]);

      stats = {
        userRole: 'student',
        pendingRequests: parseInt(studentStats.rows[0].pending_requests),
        approvedRequests: parseInt(studentStats.rows[0].approved_requests),
        borrowedItems: parseInt(studentStats.rows[0].borrowed_items),
        returnedItems: parseInt(studentStats.rows[0].returned_items)
      };
    } else {
      // Staff/Admin dashboard stats
      const adminStats = await query(`
        SELECT 
          COUNT(CASE WHEN br.status = 'pending' THEN 1 END) as pending_requests,
          COUNT(CASE WHEN br.status = 'approved' THEN 1 END) as approved_requests,
          COUNT(CASE WHEN br.status = 'borrowed' THEN 1 END) as borrowed_items,
          COUNT(CASE WHEN br.status = 'overdue' THEN 1 END) as overdue_items,
          COUNT(DISTINCT e.id) as total_equipment,
          SUM(e.available_quantity) as available_equipment
        FROM borrow_requests br
        FULL OUTER JOIN equipment e ON 1=1
      `);

      const userStats = await query(`
        SELECT 
          COUNT(CASE WHEN role = 'student' THEN 1 END) as total_students,
          COUNT(CASE WHEN role = 'staff' THEN 1 END) as total_staff
        FROM users
      `);

      stats = {
        userRole: req.user.role,
        pendingRequests: parseInt(adminStats.rows[0].pending_requests || 0),
        approvedRequests: parseInt(adminStats.rows[0].approved_requests || 0),
        borrowedItems: parseInt(adminStats.rows[0].borrowed_items || 0),
        overdueItems: parseInt(adminStats.rows[0].overdue_items || 0),
        totalEquipment: parseInt(adminStats.rows[0].total_equipment || 0),
        availableEquipment: parseInt(adminStats.rows[0].available_equipment || 0),
        totalStudents: parseInt(userStats.rows[0].total_students || 0),
        totalStaff: parseInt(userStats.rows[0].total_staff || 0)
      };
    }

    res.json({ stats });

  } catch (error) {
    console.error('Get dashboard stats error:', error);
    res.status(500).json({
      error: 'Internal server error while fetching dashboard statistics'
    });
  }
};

module.exports = {
  createBorrowRequest,
  getBorrowRequests,
  getBorrowRequestById,
  updateBorrowRequestStatus,
  markAsBorrowed,
  markAsReturned,
  getDashboardStats
};