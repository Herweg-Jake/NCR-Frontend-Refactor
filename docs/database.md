# Database Architecture

## Overview

The Nevada Cyber Range uses PostgreSQL as its primary database. We chose PostgreSQL because it provides good reliability, excellent performance for our use case, and strong support for complex relationships between users, courses, and virtual machines. 

## Why This Design?

When we designed the database, we had several key requirements:

1. **Multi-tenancy**: Students should only see their own VMs, instructors should see their students' VMs, and admins should see everything
2. **Course-based organization**: VMs are always tied to a specific course, not just a user
3. **Soft deletion**: We never want to lose data accidentally, so most deletions are "soft" (marking as inactive)
4. **Audit trail**: We need to track when things were created and last accessed

## Core Concepts

### Users and Roles

The system has three types of users: students, instructors, and administrators. This isn't just a simple flag - the role fundamentally changes what features are available and what data is visible. 

Students can only see and control their own VMs. Instructors can monitor and control VMs for students in their courses. Administrators can create courses, assign instructors, and manage the entire system.

We store basic user information like username, email, and name. Passwords are currently stored in plaintext for testing (a known issue we're working to fix), but in production, these would be hashed using bcrypt or similar.

### Courses as Organizational Units

Courses are the primary way we organize access in the system. Every VM belongs to both a student AND a course. This design decision was crucial because:

- Students might take multiple courses and need different VMs for each
- Instructors need to see only their own students, not all students in the system
- We can archive or delete all VMs for a course when it ends

Each course has a name (like "CS453"), a semester, and a year. This combination uniquely identifies the course. We also track which instructor teaches each course, though the system could be extended to support multiple instructors.

### Enrollment: Linking Students to Courses

The enrollment table is what we call a "junction table" - it creates a many-to-many relationship between students and courses. A student can be enrolled in multiple courses, and a course has multiple students.

We track when each enrollment was created and whether it's currently active. This allows us to keep historical records while still being able to remove students from courses if needed.


Key aspects of environments:

- **Status tracking**: We always know if a VM is running, stopped, or in an error state
- **Proxmox integration**: We store the Proxmox VM ID and node name to communicate with the virtualization layer
- **VM types**: Support for both full VMs (QEMU) and lightweight containers (LXC)
- **Access tracking**: We record the last time each VM was accessed to identify unused resources

## Data Integrity

### Soft Deletes

Most tables have an `is_active` boolean field. When we "delete" something, we just set this to false. This approach:

- Prevents accidental data loss
- Allows easy recovery of "deleted" data
- Keeps foreign key relationships intact
- Easy to re-add students and classes

### Constraints and Validation

The database enforces several types of constraints:

- **Unique constraints**: Prevent duplicate usernames or emails
- **Check constraints**: Ensure data meets basic criteria (e.g., year > 2020)
- **Not null constraints**: Require essential fields to have values
- **Foreign key constraints**: Maintain relationship integrity