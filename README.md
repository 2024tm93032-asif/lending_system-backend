# School Equipment Lending Platform - Backend API

A Node.js and PostgreSQL backend API for managing equipment lending in schools. This system allows students and teachers to request equipment, and lab assistants/admins to approve, issue, and track items.

## Features

### 🔐 User Authentication & Authorization
- JWT-based authentication
- Role-based access control (student, staff, admin)
- User registration and login
- Profile management

### 🛠️ Equipment Management
- CRUD operations for equipment
- Search and filter by category, condition, availability
- Inventory tracking with quantity management
- Equipment categorization

### 📋 Borrowing System
- Students can request equipment
- Staff/admin approval workflow
- Borrow request tracking and history
- Return management
- Availability checking and conflict prevention
- Dashboard statistics

### 📊 API Features
- RESTful API design
- Comprehensive error handling
- Request rate limiting
- CORS support
- Pagination for large datasets
- Transaction support for data consistency

## Tech Stack

- **Backend**: Node.js with Express.js
- **Database**: PostgreSQL with native SQL queries
- **Authentication**: JWT (JSON Web Tokens)
- **Security**: bcryptjs for password hashing, rate limiting
- **Environment**: dotenv for configuration

## Project Structure

```
backend/
├── app.js                     # Main server file
├── package.json              # Dependencies and scripts
├── .env.example              # Environment variables template
├── .gitignore               # Git ignore rules
├── config/
│   └── database.js          # Database connection configuration
├── controllers/
│   ├── authController.js    # Authentication logic
│   ├── equipmentController.js # Equipment management logic
│   └── borrowController.js   # Borrowing system logic
├── middleware/
│   └── auth.js              # Authentication & authorization middleware
├── routes/
│   ├── auth.js              # Authentication routes
│   ├── equipment.js         # Equipment routes
│   └── borrow.js            # Borrowing routes
├── database/
│   └── schema.sql           # Database schema and sample data
└── scripts/
    └── initDatabase.js      # Database initialization script
```

## Installation & Setup

### Prerequisites
- Node.js (v14 or higher)
- PostgreSQL (v12 or higher)
- npm or yarn

### 1. Clone and Install Dependencies
```bash
cd backend
npm install
```

### 2. Database Setup
```bash
# Start PostgreSQL service
# Create a database user if needed

# Copy environment file
copy .env.example .env

# Edit .env file with your database credentials
# DB_HOST=localhost
# DB_PORT=5432
# DB_NAME=equipment_lending
# DB_USER=your_username
# DB_PASSWORD=your_password
# JWT_SECRET=your_jwt_secret_key
```

### 3. Initialize Database
```bash
npm run init-db
```

This will:
- Create the database if it doesn't exist
- Create all required tables
- Insert sample equipment data
- Create default admin user

### 4. Start the Server
```bash
# Development mode (with nodemon)
npm run dev

# Production mode
npm start
```

The server will start on `http://localhost:5000`

## API Documentation

### Base URL
```
http://localhost:5000/api
```

### Authentication Endpoints

| Method | Endpoint | Description | Access |
|--------|----------|-------------|---------|
| POST | `/auth/register` | Register new user | Public |
| POST | `/auth/login` | User login | Public |
| GET | `/auth/profile` | Get user profile | Authenticated |
| PUT | `/auth/profile` | Update user profile | Authenticated |

### Equipment Endpoints

| Method | Endpoint | Description | Access |
|--------|----------|-------------|---------|
| GET | `/equipment` | Get all equipment (with filters) | Authenticated |
| GET | `/equipment/categories` | Get equipment categories | Authenticated |
| GET | `/equipment/:id` | Get equipment by ID | Authenticated |
| POST | `/equipment` | Create new equipment | Admin |
| PUT | `/equipment/:id` | Update equipment | Admin |
| DELETE | `/equipment/:id` | Delete equipment | Admin |

### Borrow Request Endpoints

| Method | Endpoint | Description | Access |
|--------|----------|-------------|---------|
| GET | `/borrow` | Get borrow requests | Authenticated |
| POST | `/borrow` | Create borrow request | Authenticated |
| GET | `/borrow/stats` | Get dashboard statistics | Authenticated |
| GET | `/borrow/:id` | Get borrow request by ID | Authenticated |
| PUT | `/borrow/:id/approve-reject` | Approve/reject request | Staff/Admin |
| PUT | `/borrow/:id/mark-borrowed` | Mark as borrowed | Staff/Admin |
| PUT | `/borrow/:id/mark-returned` | Mark as returned | Staff/Admin |

## API Usage Examples

### 1. User Registration
```bash
curl -X POST http://localhost:5000/api/auth/register \
  -H "Content-Type: application/json" \
  -d '{
    "username": "john_doe",
    "email": "john@school.edu",
    "password": "password123",
    "fullName": "John Doe",
    "role": "student"
  }'
```

### 2. User Login
```bash
curl -X POST http://localhost:5000/api/auth/login \
  -H "Content-Type: application/json" \
  -d '{
    "username": "admin",
    "password": "admin123"
  }'
```

### 3. Get Equipment (with filters)
```bash
curl -X GET "http://localhost:5000/api/equipment?category=Camera&available_only=true" \
  -H "Authorization: Bearer YOUR_JWT_TOKEN"
```

### 4. Create Borrow Request
```bash
curl -X POST http://localhost:5000/api/borrow \
  -H "Content-Type: application/json" \
  -H "Authorization: Bearer YOUR_JWT_TOKEN" \
  -d '{
    "equipmentId": 1,
    "quantityRequested": 1,
    "startDate": "2024-01-15",
    "endDate": "2024-01-20",
    "notes": "For photography project"
  }'
```

### 5. Approve Borrow Request (Staff/Admin)
```bash
curl -X PUT http://localhost:5000/api/borrow/1/approve-reject \
  -H "Content-Type: application/json" \
  -H "Authorization: Bearer YOUR_JWT_TOKEN" \
  -d '{
    "status": "approved",
    "notes": "Approved for photography class"
  }'
```

## Default Accounts

### Admin Account
- **Username**: `admin`
- **Email**: `admin@school.edu`
- **Password**: `admin123`
- **Role**: `admin`

## Database Schema

### Users Table
- `id`, `username`, `email`, `password_hash`, `full_name`, `role`, `created_at`, `updated_at`

### Equipment Table
- `id`, `name`, `category`, `description`, `condition`, `total_quantity`, `available_quantity`, `created_by`, `created_at`, `updated_at`

### Borrow Requests Table
- `id`, `user_id`, `equipment_id`, `quantity_requested`, `request_date`, `start_date`, `end_date`, `status`, `approved_by`, `approved_at`, `borrowed_at`, `returned_at`, `notes`, `created_at`, `updated_at`

## Security Features

- JWT token authentication
- Password hashing with bcrypt
- Role-based access control
- Rate limiting (100 requests per 15 minutes)
- Input validation
- SQL injection prevention
- CORS configuration

## Error Handling

The API returns consistent error responses:

```json
{
  "error": "Error message describing what went wrong"
}
```

HTTP status codes used:
- `200` - Success
- `201` - Created
- `400` - Bad Request
- `401` - Unauthorized
- `403` - Forbidden
- `404` - Not Found
- `409` - Conflict
- `500` - Internal Server Error

## Development

### Available Scripts
- `npm start` - Start production server
- `npm run dev` - Start development server with nodemon
- `npm run init-db` - Initialize database

### Environment Variables
```env
NODE_ENV=development
PORT=5000
DB_HOST=localhost
DB_PORT=5432
DB_NAME=equipment_lending
DB_USER=postgres
DB_PASSWORD=your_password
JWT_SECRET=your_jwt_secret
JWT_EXPIRES_IN=24h
CORS_ORIGIN=http://localhost:3000
```

## Testing the API

1. **Health Check**:
   ```bash
   curl http://localhost:5000/health
   ```

2. **API Documentation**:
   Visit `http://localhost:5000` for interactive API documentation

3. **Test with Default Admin**:
   - Login with `admin`/`admin123`
   - Create equipment items
   - Test the borrowing workflow

## Production Deployment

1. Set `NODE_ENV=production`
2. Use strong JWT secret
3. Configure PostgreSQL with proper credentials
4. Set up reverse proxy (nginx)
5. Use PM2 for process management
6. Set up database backups
7. Configure logging

## Contributing

1. Follow the existing code structure
2. Add proper error handling
3. Include input validation
4. Write clear API documentation
5. Test all endpoints

## License

This project is licensed under the MIT License.