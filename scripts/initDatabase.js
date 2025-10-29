const fs = require('fs');
const path = require('path');
const { Pool } = require('pg');
require('dotenv').config();

const pool = new Pool({
  user: process.env.DB_USER || 'postgres',
  host: process.env.DB_HOST || 'localhost',
  database: 'postgres', // Connect to default database first
  password: process.env.DB_PASSWORD,
  port: process.env.DB_PORT || 5432,
});

const targetDbName = process.env.DB_NAME || 'equipment_lending';

async function initializeDatabase() {
  let client;
  
  try {
    console.log('🔄 Connecting to PostgreSQL...');
    client = await pool.connect();
    
    // Check if database exists
    const dbCheckResult = await client.query(
      'SELECT 1 FROM pg_database WHERE datname = $1',
      [targetDbName]
    );
    
    if (dbCheckResult.rows.length === 0) {
      console.log(`📦 Creating database: ${targetDbName}`);
      await client.query(`CREATE DATABASE ${targetDbName}`);
      console.log('✅ Database created successfully');
    } else {
      console.log(`✅ Database ${targetDbName} already exists`);
    }
    
    client.release();
    
    // Connect to the target database
    const targetPool = new Pool({
      user: process.env.DB_USER || 'postgres',
      host: process.env.DB_HOST || 'localhost',
      database: targetDbName,
      password: process.env.DB_PASSWORD,
      port: process.env.DB_PORT || 5432,
    });
    
    const targetClient = await targetPool.connect();
    
    // Read and execute schema file
    const schemaPath = path.join(__dirname, '..', 'database', 'schema.sql');
    console.log('📖 Reading schema file...');
    
    if (!fs.existsSync(schemaPath)) {
      throw new Error(`Schema file not found at: ${schemaPath}`);
    }
    
    const schema = fs.readFileSync(schemaPath, 'utf8');
    
    console.log('🔄 Executing schema...');
    await targetClient.query(schema);
    console.log('✅ Schema executed successfully');
    
    // Verify tables were created
    const tableCheckResult = await targetClient.query(`
      SELECT table_name 
      FROM information_schema.tables 
      WHERE table_schema = 'public' 
        AND table_type = 'BASE TABLE'
      ORDER BY table_name
    `);
    
    console.log('📋 Created tables:');
    tableCheckResult.rows.forEach(row => {
      console.log(`   - ${row.table_name}`);
    });
    
    // Verify sample data
    const userCount = await targetClient.query('SELECT COUNT(*) as count FROM users');
    const equipmentCount = await targetClient.query('SELECT COUNT(*) as count FROM equipment');
    
    console.log(`👥 Users in database: ${userCount.rows[0].count}`);
    console.log(`🛠️  Equipment in database: ${equipmentCount.rows[0].count}`);
    
    targetClient.release();
    await targetPool.end();
    
    console.log(`
🎉 Database initialization completed successfully!

Database Details:
• Database Name: ${targetDbName}
• Host: ${process.env.DB_HOST || 'localhost'}
• Port: ${process.env.DB_PORT || 5432}

Default Admin Account:
• Username: admin
• Email: admin@school.edu  
• Password: admin123

Next Steps:
1. Copy .env.example to .env and configure your database settings
2. Run 'npm install' to install dependencies
3. Run 'npm start' to start the server
4. Test the API at http://localhost:${process.env.PORT || 5000}
    `);
    
  } catch (error) {
    console.error('❌ Database initialization failed:', error.message);
    
    if (error.code === '28P01') {
      console.error('Authentication failed - please check your database credentials');
    } else if (error.code === 'ECONNREFUSED') {
      console.error('Connection refused - please ensure PostgreSQL is running');
    }
    
    process.exit(1);
  } finally {
    if (client) {
      client.release();
    }
    await pool.end();
  }
}

// Run initialization
if (require.main === module) {
  initializeDatabase();
}

module.exports = { initializeDatabase };