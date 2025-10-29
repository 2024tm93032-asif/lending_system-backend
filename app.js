const express = require('express');
const cors = require('cors');
const rateLimit = require('express-rate-limit');
require('dotenv').config();

const { testConnection } = require('./config/database');

// Import routes
const authRoutes = require('./routes/auth');
const equipmentRoutes = require('./routes/equipment');
const borrowRoutes = require('./routes/borrow');

const app = express();
const PORT = process.env.PORT || 5000;

// Rate limiting
const limiter = rateLimit({
  windowMs: 15 * 60 * 1000, // 15 minutes
  max: 100, // Limit each IP to 100 requests per windowMs
  message: {
    error: 'Too many requests from this IP, please try again later.'
  }
});

// Apply rate limiting to all routes
app.use('/api/', limiter);

// Middleware
app.use(cors({
  origin: process.env.CORS_ORIGIN || 'http://localhost:3000',
  credentials: true
}));

app.use(express.json({ limit: '10mb' }));
app.use(express.urlencoded({ extended: true, limit: '10mb' }));

// Request logging middleware
app.use((req, res, next) => {
  console.log(`${new Date().toISOString()} - ${req.method} ${req.path}`);
  next();
});

// Health check endpoint
app.get('/health', (req, res) => {
  res.json({
    status: 'OK',
    timestamp: new Date().toISOString(),
    uptime: process.uptime(),
    environment: process.env.NODE_ENV || 'development'
  });
});

// API Routes
app.use('/api/auth', authRoutes);
app.use('/api/equipment', equipmentRoutes);
app.use('/api/borrow', borrowRoutes);

// Root endpoint
app.get('/', (req, res) => {
  res.json({
    message: 'School Equipment Lending Platform API',
    version: '1.0.0',
    documentation: {
      auth: '/api/auth - Authentication endpoints (register, login, profile)',
      equipment: '/api/equipment - Equipment management endpoints',
      borrow: '/api/borrow - Borrow request management endpoints',
      health: '/health - Health check endpoint'
    },
    endpoints: {
      'POST /api/auth/register': 'Register new user',
      'POST /api/auth/login': 'User login',
      'GET /api/auth/profile': 'Get user profile (requires auth)',
      'PUT /api/auth/profile': 'Update user profile (requires auth)',
      'GET /api/equipment': 'Get all equipment (with search/filter)',
      'GET /api/equipment/categories': 'Get equipment categories',
      'GET /api/equipment/:id': 'Get equipment by ID',
      'POST /api/equipment': 'Create equipment (admin only)',
      'PUT /api/equipment/:id': 'Update equipment (admin only)',
      'DELETE /api/equipment/:id': 'Delete equipment (admin only)',
      'GET /api/borrow': 'Get borrow requests',
      'POST /api/borrow': 'Create borrow request',
      'GET /api/borrow/stats': 'Get dashboard statistics',
      'GET /api/borrow/:id': 'Get borrow request by ID',
      'PUT /api/borrow/:id/approve-reject': 'Approve/reject request (staff/admin)',
      'PUT /api/borrow/:id/mark-borrowed': 'Mark as borrowed (staff/admin)',
      'PUT /api/borrow/:id/mark-returned': 'Mark as returned (staff/admin)'
    }
  });
});

// 404 handler
app.use('*', (req, res) => {
  res.status(404).json({
    error: 'Endpoint not found',
    message: `The endpoint ${req.method} ${req.originalUrl} does not exist.`,
    availableEndpoints: [
      'GET /',
      'GET /health',
      'POST /api/auth/register',
      'POST /api/auth/login',
      'GET /api/equipment',
      'GET /api/borrow'
    ]
  });
});

// Global error handler
app.use((error, req, res, next) => {
  console.error('Global error handler:', error);
  
  // Handle specific error types
  if (error.type === 'entity.parse.failed') {
    return res.status(400).json({
      error: 'Invalid JSON in request body'
    });
  }

  if (error.type === 'entity.too.large') {
    return res.status(413).json({
      error: 'Request body too large'
    });
  }

  // Default error response
  res.status(error.status || 500).json({
    error: process.env.NODE_ENV === 'production' 
      ? 'Internal server error' 
      : error.message,
    ...(process.env.NODE_ENV !== 'production' && { stack: error.stack })
  });
});

// Graceful shutdown handling
process.on('SIGTERM', () => {
  console.log('SIGTERM received, shutting down gracefully');
  app.close(() => {
    console.log('Process terminated');
  });
});

process.on('SIGINT', () => {
  console.log('SIGINT received, shutting down gracefully');
  process.exit(0);
});

// Start server
const startServer = async () => {
  try {
    // Test database connection
    await testConnection();
    
    app.listen(PORT, () => {
      console.log(`
🚀 School Equipment Lending Platform API
📍 Server running on port ${PORT}
🌍 Environment: ${process.env.NODE_ENV || 'development'}
📖 API Documentation: http://localhost:${PORT}
❤️  Health Check: http://localhost:${PORT}/health

Available endpoints:
• POST /api/auth/register - Register new user
• POST /api/auth/login - User login  
• GET /api/equipment - Browse equipment
• POST /api/borrow - Create borrow request

Default admin credentials:
• Username: admin
• Password: admin123
      `);
    });
  } catch (error) {
    console.error('Failed to start server:', error);
    process.exit(1);
  }
};

startServer();

module.exports = app;