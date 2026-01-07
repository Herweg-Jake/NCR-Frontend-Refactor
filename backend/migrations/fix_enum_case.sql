-- Migration: Fix enum case to match SQLAlchemy models
-- Run this script to convert lowercase enum values to uppercase
-- This is required because SQLAlchemy enums expect uppercase values

-- Fix user roles (lowercase -> uppercase)
UPDATE users SET role = 'STUDENT' WHERE role = 'student';
UPDATE users SET role = 'ADMIN' WHERE role = 'admin';
UPDATE users SET role = 'INSTRUCTOR' WHERE role = 'instructor';

-- Fix environment status (lowercase -> uppercase)
UPDATE environments SET status = 'UNDEFINED' WHERE status = 'undefined';
UPDATE environments SET status = 'STARTED' WHERE status = 'started';
UPDATE environments SET status = 'STOPPED' WHERE status = 'stopped';
UPDATE environments SET status = 'DELETED' WHERE status = 'deleted';
UPDATE environments SET status = 'ERROR' WHERE status = 'error';

-- Update the CHECK constraints if needed (PostgreSQL)
-- Note: This may fail if the constraint already exists with the correct values
-- In that case, you may need to drop and recreate the table or use ALTER TABLE

-- Verify the changes
SELECT username, role FROM users;
SELECT instance_name, status FROM environments;
