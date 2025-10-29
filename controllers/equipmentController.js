const { query } = require('../config/database');

// Get all equipment with search and filter capabilities
const getAllEquipment = async (req, res) => {
  try {
    const { 
      category, 
      search, 
      condition, 
      available_only = 'false',
      page = 1, 
      limit = 20 
    } = req.query;

    let sqlQuery = `
      SELECT 
        e.*,
        u.full_name as created_by_name,
        CASE 
          WHEN e.available_quantity > 0 THEN true 
          ELSE false 
        END as is_available
      FROM equipment e
      LEFT JOIN users u ON e.created_by = u.id
      WHERE 1=1
    `;
    
    const params = [];
    let paramCount = 0;

    // Add filters
    if (category) {
      paramCount++;
      sqlQuery += ` AND LOWER(e.category) = LOWER($${paramCount})`;
      params.push(category);
    }

    if (condition) {
      paramCount++;
      sqlQuery += ` AND e.condition = $${paramCount}`;
      params.push(condition);
    }

    if (search) {
      paramCount++;
      sqlQuery += ` AND (LOWER(e.name) ILIKE $${paramCount} OR LOWER(e.description) ILIKE $${paramCount})`;
      params.push(`%${search.toLowerCase()}%`);
    }

    if (available_only === 'true') {
      sqlQuery += ` AND e.available_quantity > 0`;
    }

    // Add pagination
    sqlQuery += ` ORDER BY e.created_at DESC`;
    
    const offset = (parseInt(page) - 1) * parseInt(limit);
    paramCount++;
    sqlQuery += ` LIMIT $${paramCount}`;
    params.push(parseInt(limit));
    
    paramCount++;
    sqlQuery += ` OFFSET $${paramCount}`;
    params.push(offset);

    const result = await query(sqlQuery, params);

    // Get total count for pagination
    let countQuery = `
      SELECT COUNT(*) as total 
      FROM equipment e 
      WHERE 1=1
    `;
    
    const countParams = [];
    let countParamCount = 0;

    if (category) {
      countParamCount++;
      countQuery += ` AND LOWER(e.category) = LOWER($${countParamCount})`;
      countParams.push(category);
    }

    if (condition) {
      countParamCount++;
      countQuery += ` AND e.condition = $${countParamCount}`;
      countParams.push(condition);
    }

    if (search) {
      countParamCount++;
      countQuery += ` AND (LOWER(e.name) ILIKE $${countParamCount} OR LOWER(e.description) ILIKE $${countParamCount})`;
      countParams.push(`%${search.toLowerCase()}%`);
    }

    if (available_only === 'true') {
      countQuery += ` AND e.available_quantity > 0`;
    }

    const countResult = await query(countQuery, countParams);
    const totalItems = parseInt(countResult.rows[0].total);
    const totalPages = Math.ceil(totalItems / parseInt(limit));

    res.json({
      equipment: result.rows,
      pagination: {
        currentPage: parseInt(page),
        totalPages,
        totalItems,
        itemsPerPage: parseInt(limit)
      }
    });

  } catch (error) {
    console.error('Get equipment error:', error);
    res.status(500).json({
      error: 'Internal server error while fetching equipment'
    });
  }
};

// Get equipment by ID
const getEquipmentById = async (req, res) => {
  try {
    const { id } = req.params;

    const result = await query(`
      SELECT 
        e.*,
        u.full_name as created_by_name,
        CASE 
          WHEN e.available_quantity > 0 THEN true 
          ELSE false 
        END as is_available
      FROM equipment e
      LEFT JOIN users u ON e.created_by = u.id
      WHERE e.id = $1
    `, [id]);

    if (result.rows.length === 0) {
      return res.status(404).json({
        error: 'Equipment not found'
      });
    }

    res.json({
      equipment: result.rows[0]
    });

  } catch (error) {
    console.error('Get equipment by ID error:', error);
    res.status(500).json({
      error: 'Internal server error while fetching equipment'
    });
  }
};

// Create new equipment (Admin only)
const createEquipment = async (req, res) => {
  try {
    const { 
      name, 
      category, 
      description, 
      condition = 'good', 
      totalQuantity = 1 
    } = req.body;

    // Validation
    if (!name || !category) {
      return res.status(400).json({
        error: 'Name and category are required'
      });
    }

    if (totalQuantity < 1) {
      return res.status(400).json({
        error: 'Total quantity must be at least 1'
      });
    }

    const validConditions = ['excellent', 'good', 'fair', 'poor'];
    if (!validConditions.includes(condition)) {
      return res.status(400).json({
        error: 'Invalid condition. Must be: excellent, good, fair, or poor'
      });
    }

    const result = await query(`
      INSERT INTO equipment (name, category, description, condition, total_quantity, available_quantity, created_by)
      VALUES ($1, $2, $3, $4, $5, $5, $6)
      RETURNING *
    `, [name, category, description, condition, totalQuantity, req.user.id]);

    const newEquipment = result.rows[0];

    res.status(201).json({
      message: 'Equipment created successfully',
      equipment: newEquipment
    });

  } catch (error) {
    console.error('Create equipment error:', error);
    res.status(500).json({
      error: 'Internal server error while creating equipment'
    });
  }
};

// Update equipment (Admin only)
const updateEquipment = async (req, res) => {
  try {
    const { id } = req.params;
    const { 
      name, 
      category, 
      description, 
      condition, 
      totalQuantity 
    } = req.body;

    // Check if equipment exists
    const existingEquipment = await query('SELECT * FROM equipment WHERE id = $1', [id]);
    
    if (existingEquipment.rows.length === 0) {
      return res.status(404).json({
        error: 'Equipment not found'
      });
    }

    const currentEquipment = existingEquipment.rows[0];

    // Validation
    if (totalQuantity !== undefined && totalQuantity < 1) {
      return res.status(400).json({
        error: 'Total quantity must be at least 1'
      });
    }

    if (condition && !['excellent', 'good', 'fair', 'poor'].includes(condition)) {
      return res.status(400).json({
        error: 'Invalid condition. Must be: excellent, good, fair, or poor'
      });
    }

    // Check if reducing total quantity would make available quantity negative
    if (totalQuantity !== undefined) {
      const borrowedQuantity = currentEquipment.total_quantity - currentEquipment.available_quantity;
      if (totalQuantity < borrowedQuantity) {
        return res.status(400).json({
          error: `Cannot reduce total quantity below ${borrowedQuantity}. ${borrowedQuantity} items are currently borrowed.`
        });
      }
    }

    // Build update query dynamically
    let updateFields = [];
    let params = [];
    let paramCount = 0;

    if (name !== undefined) {
      paramCount++;
      updateFields.push(`name = $${paramCount}`);
      params.push(name);
    }

    if (category !== undefined) {
      paramCount++;
      updateFields.push(`category = $${paramCount}`);
      params.push(category);
    }

    if (description !== undefined) {
      paramCount++;
      updateFields.push(`description = $${paramCount}`);
      params.push(description);
    }

    if (condition !== undefined) {
      paramCount++;
      updateFields.push(`condition = $${paramCount}`);
      params.push(condition);
    }

    if (totalQuantity !== undefined) {
      paramCount++;
      updateFields.push(`total_quantity = $${paramCount}`);
      params.push(totalQuantity);

      // Update available quantity proportionally
      const borrowedQuantity = currentEquipment.total_quantity - currentEquipment.available_quantity;
      const newAvailableQuantity = totalQuantity - borrowedQuantity;
      
      paramCount++;
      updateFields.push(`available_quantity = $${paramCount}`);
      params.push(newAvailableQuantity);
    }

    if (updateFields.length === 0) {
      return res.status(400).json({
        error: 'No fields to update'
      });
    }

    updateFields.push('updated_at = CURRENT_TIMESTAMP');

    paramCount++;
    params.push(id);

    const updateQuery = `
      UPDATE equipment 
      SET ${updateFields.join(', ')}
      WHERE id = $${paramCount}
      RETURNING *
    `;

    const result = await query(updateQuery, params);

    res.json({
      message: 'Equipment updated successfully',
      equipment: result.rows[0]
    });

  } catch (error) {
    console.error('Update equipment error:', error);
    res.status(500).json({
      error: 'Internal server error while updating equipment'
    });
  }
};

// Delete equipment (Admin only)
const deleteEquipment = async (req, res) => {
  try {
    const { id } = req.params;

    // Check if equipment exists
    const existingEquipment = await query('SELECT * FROM equipment WHERE id = $1', [id]);
    
    if (existingEquipment.rows.length === 0) {
      return res.status(404).json({
        error: 'Equipment not found'
      });
    }

    // Check if equipment has pending or active borrow requests
    const activeBorrows = await query(`
      SELECT COUNT(*) as count 
      FROM borrow_requests 
      WHERE equipment_id = $1 AND status IN ('pending', 'approved', 'borrowed')
    `, [id]);

    if (parseInt(activeBorrows.rows[0].count) > 0) {
      return res.status(400).json({
        error: 'Cannot delete equipment with active or pending borrow requests'
      });
    }

    // Delete equipment
    await query('DELETE FROM equipment WHERE id = $1', [id]);

    res.json({
      message: 'Equipment deleted successfully'
    });

  } catch (error) {
    console.error('Delete equipment error:', error);
    res.status(500).json({
      error: 'Internal server error while deleting equipment'
    });
  }
};

// Get equipment categories
const getCategories = async (req, res) => {
  try {
    const result = await query(`
      SELECT DISTINCT category, COUNT(*) as count
      FROM equipment 
      GROUP BY category 
      ORDER BY category
    `);

    res.json({
      categories: result.rows
    });

  } catch (error) {
    console.error('Get categories error:', error);
    res.status(500).json({
      error: 'Internal server error while fetching categories'
    });
  }
};

module.exports = {
  getAllEquipment,
  getEquipmentById,
  createEquipment,
  updateEquipment,
  deleteEquipment,
  getCategories
};