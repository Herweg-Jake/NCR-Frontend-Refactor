-- Drop PostgreSQL enum types created by SQLAlchemy
-- This is needed because we're switching to native_enum=False

-- First, alter columns to use VARCHAR instead of the enum
ALTER TABLE users ALTER COLUMN role TYPE VARCHAR(20);
ALTER TABLE environments ALTER COLUMN status TYPE VARCHAR(20);

-- Now drop the enum types
DROP TYPE IF EXISTS userrole CASCADE;
DROP TYPE IF EXISTS environmentstatus CASCADE;

-- Verify the change
SELECT column_name, data_type
FROM information_schema.columns
WHERE table_name IN ('users', 'environments')
  AND column_name IN ('role', 'status');
