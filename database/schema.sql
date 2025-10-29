-- School Equipment Lending Platform Database Schema

-- Users table for authentication and role management
CREATE TABLE IF NOT EXISTS users (
    id SERIAL PRIMARY KEY,
    username VARCHAR(50) UNIQUE NOT NULL,
    email VARCHAR(100) UNIQUE NOT NULL,
    password_hash VARCHAR(255) NOT NULL,
    full_name VARCHAR(100) NOT NULL,
    role VARCHAR(20) CHECK (role IN ('student', 'staff', 'admin')) NOT NULL,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

-- Equipment table for managing lendable items
CREATE TABLE IF NOT EXISTS equipment (
    id SERIAL PRIMARY KEY,
    name VARCHAR(100) NOT NULL,
    category VARCHAR(50) NOT NULL,
    description TEXT,
    condition VARCHAR(20) CHECK (condition IN ('excellent', 'good', 'fair', 'poor')) DEFAULT 'good',
    total_quantity INTEGER NOT NULL DEFAULT 1,
    available_quantity INTEGER NOT NULL DEFAULT 1,
    created_by INTEGER REFERENCES users(id),
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

-- Borrow requests table for tracking lending activity
CREATE TABLE IF NOT EXISTS borrow_requests (
    id SERIAL PRIMARY KEY,
    user_id INTEGER REFERENCES users(id) NOT NULL,
    equipment_id INTEGER REFERENCES equipment(id) NOT NULL,
    quantity_requested INTEGER NOT NULL DEFAULT 1,
    request_date TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    start_date DATE NOT NULL,
    end_date DATE NOT NULL,
    status VARCHAR(20) CHECK (status IN ('pending', 'approved', 'rejected', 'borrowed', 'returned', 'overdue')) DEFAULT 'pending',
    approved_by INTEGER REFERENCES users(id),
    approved_at TIMESTAMP,
    borrowed_at TIMESTAMP,
    returned_at TIMESTAMP,
    notes TEXT,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

-- Indexes for better performance
CREATE INDEX IF NOT EXISTS idx_users_email ON users(email);
CREATE INDEX IF NOT EXISTS idx_users_username ON users(username);
CREATE INDEX IF NOT EXISTS idx_equipment_category ON equipment(category);
CREATE INDEX IF NOT EXISTS idx_equipment_available ON equipment(available_quantity);
CREATE INDEX IF NOT EXISTS idx_borrow_requests_user ON borrow_requests(user_id);
CREATE INDEX IF NOT EXISTS idx_borrow_requests_equipment ON borrow_requests(equipment_id);
CREATE INDEX IF NOT EXISTS idx_borrow_requests_status ON borrow_requests(status);
CREATE INDEX IF NOT EXISTS idx_borrow_requests_dates ON borrow_requests(start_date, end_date);

-- Function to update available quantity when borrow status changes
CREATE OR REPLACE FUNCTION update_equipment_availability() 
RETURNS TRIGGER AS $$
BEGIN
    -- When request is approved or borrowed, decrease available quantity
    IF NEW.status IN ('approved', 'borrowed') AND OLD.status = 'pending' THEN
        UPDATE equipment 
        SET available_quantity = available_quantity - NEW.quantity_requested
        WHERE id = NEW.equipment_id;
    -- When request is returned, increase available quantity
    ELSIF NEW.status = 'returned' AND OLD.status = 'borrowed' THEN
        UPDATE equipment 
        SET available_quantity = available_quantity + NEW.quantity_requested
        WHERE id = NEW.equipment_id;
    -- When request is rejected or cancelled, restore quantity if it was previously approved
    ELSIF NEW.status = 'rejected' AND OLD.status IN ('approved', 'borrowed') THEN
        UPDATE equipment 
        SET available_quantity = available_quantity + NEW.quantity_requested
        WHERE id = NEW.equipment_id;
    END IF;
    
    RETURN NEW;
END;
$$ LANGUAGE plpgsql;

-- Trigger to automatically update equipment availability
CREATE TRIGGER trigger_update_equipment_availability
    AFTER UPDATE ON borrow_requests
    FOR EACH ROW
    EXECUTE FUNCTION update_equipment_availability();

-- Insert default admin user (password: admin123)
INSERT INTO users (username, email, password_hash, full_name, role) 
VALUES ('admin', 'admin@school.edu', '$2a$10$Wl5qV4rHa8gLkEfFf2UW7OZeXr9J4t8QQ1qM4J7p5r9x8T6G0W2aO', 'System Administrator', 'admin')
ON CONFLICT (username) DO NOTHING;

-- Insert sample equipment categories
INSERT INTO equipment (name, category, description, condition, total_quantity, available_quantity, created_by) 
VALUES 
    ('Digital Camera Canon EOS', 'Camera', 'Professional DSLR camera for photography projects', 'excellent', 3, 3, 1),
    ('Microscope Olympus CX23', 'Lab Equipment', 'Biological microscope for science experiments', 'good', 5, 5, 1),
    ('Football Kit Complete', 'Sports', 'Complete football uniform with jersey, shorts, and socks', 'good', 20, 20, 1),
    ('Guitar Acoustic Yamaha', 'Musical Instrument', 'Acoustic guitar for music classes', 'excellent', 4, 4, 1),
    ('Laptop Dell Inspiron', 'Electronics', 'Laptop computer for project work', 'good', 10, 10, 1),
    ('Chemistry Lab Kit', 'Lab Equipment', 'Basic chemistry experiment kit with test tubes and chemicals', 'fair', 8, 8, 1)
ON CONFLICT DO NOTHING;