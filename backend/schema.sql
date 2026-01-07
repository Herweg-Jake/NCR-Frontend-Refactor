-- NCR Platform Database Schema
-- Creates all necessary tables for the NCR platform

-- Enable UUID extension if needed
-- CREATE EXTENSION IF NOT EXISTS "uuid-ossp";

-- Users table
CREATE TABLE IF NOT EXISTS users (
    id SERIAL PRIMARY KEY,
    username VARCHAR UNIQUE NOT NULL,
    password VARCHAR NOT NULL,
    first_name VARCHAR NOT NULL,
    last_name VARCHAR NOT NULL,
    email VARCHAR UNIQUE NOT NULL,
    role VARCHAR NOT NULL CHECK (role IN ('STUDENT', 'ADMIN', 'INSTRUCTOR')),
    created_date TIMESTAMP DEFAULT NOW(),
    is_active BOOLEAN DEFAULT TRUE
);

-- Courses table
CREATE TABLE IF NOT EXISTS courses (
    id SERIAL PRIMARY KEY,
    course_name VARCHAR NOT NULL,
    instructor_id INTEGER REFERENCES users(id),
    semester VARCHAR NOT NULL,
    year INTEGER NOT NULL,
    created_date TIMESTAMP DEFAULT NOW(),
    is_active BOOLEAN DEFAULT TRUE
);

-- Enrollments table (many-to-many between users and courses)
CREATE TABLE IF NOT EXISTS enrollments (
    id SERIAL PRIMARY KEY,
    student_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    course_id INTEGER NOT NULL REFERENCES courses(id) ON DELETE CASCADE,
    enrollment_date TIMESTAMP DEFAULT NOW(),
    is_active BOOLEAN DEFAULT TRUE,
    UNIQUE(student_id, course_id)
);

-- Environments table (VMs/Containers assigned to students)
CREATE TABLE IF NOT EXISTS environments (
    id SERIAL PRIMARY KEY,
    student_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    course_id INTEGER NOT NULL REFERENCES courses(id),
    instance_name VARCHAR NOT NULL,
    status VARCHAR NOT NULL DEFAULT 'UNDEFINED' CHECK (status IN ('UNDEFINED', 'STARTED', 'STOPPED', 'DELETED', 'ERROR')),
    vm_type VARCHAR NOT NULL,  -- 'qemu' or 'lxc'
    ip_address VARCHAR,
    vmid INTEGER NOT NULL,
    node VARCHAR,  -- Proxmox node name (e.g., 'pve-node1', 'pve-node2')
    created_date TIMESTAMP DEFAULT NOW(),
    last_accessed TIMESTAMP DEFAULT NOW()
);

-- Create indexes for better performance
CREATE INDEX IF NOT EXISTS idx_users_username ON users(username);
CREATE INDEX IF NOT EXISTS idx_users_email ON users(email);
CREATE INDEX IF NOT EXISTS idx_users_role ON users(role);
CREATE INDEX IF NOT EXISTS idx_enrollments_student ON enrollments(student_id);
CREATE INDEX IF NOT EXISTS idx_enrollments_course ON enrollments(course_id);
CREATE INDEX IF NOT EXISTS idx_environments_student ON environments(student_id);
CREATE INDEX IF NOT EXISTS idx_environments_course ON environments(course_id);
CREATE INDEX IF NOT EXISTS idx_environments_vmid ON environments(vmid);
CREATE INDEX IF NOT EXISTS idx_environments_status ON environments(status);

-- Insert a test admin user (password: 'admin' - hash this properly in production!)
INSERT INTO users (username, password, first_name, last_name, email, role, is_active)
VALUES ('admin', 'admin', 'Admin', 'User', 'admin@ncr.edu', 'ADMIN', true)
ON CONFLICT (username) DO NOTHING;

-- Insert a test student user (password: 'student')
INSERT INTO users (username, password, first_name, last_name, email, role, is_active)
VALUES ('student', 'student', 'Test', 'Student', 'student@ncr.edu', 'STUDENT', true)
ON CONFLICT (username) DO NOTHING;

-- Insert a test instructor user (password: 'instructor')
INSERT INTO users (username, password, first_name, last_name, email, role, is_active)
VALUES ('instructor', 'instructor', 'Test', 'Instructor', 'instructor@ncr.edu', 'INSTRUCTOR', true)
ON CONFLICT (username) DO NOTHING;

-- Display created users
SELECT id, username, role, email FROM users ORDER BY id;
