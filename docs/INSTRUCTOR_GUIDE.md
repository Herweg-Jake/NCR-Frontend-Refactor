# Instructor Guide - Nevada Cyber Range

This guide covers instructor-specific features for managing courses, monitoring students, and creating assignments.

## Overview

As an instructor, you have access to:

- All student-level features
- Course management dashboard
- Student VM monitoring and control
- Assignment creation and grading
- Usage statistics and reports

## Instructor Dashboard

Access your instructor dashboard from the main navigation menu.

### Course Overview

The dashboard starts with a grid of all courses you teach. Click on a course to see:

- **Students Tab** - List of enrolled students and their VMs
- **Assignments Tab** - All assignments for this course
- **Stats Tab** - Usage metrics and performance data

### Monitoring Students

In the **Students** tab, you can see:

- Every student in the course
- Their assigned VMs and current status (running/stopped)
- How long each VM has been running
- Last activity timestamp

This helps you identify:
- Students who might need help (no recent activity)
- Resource usage patterns
- VMs left running unnecessarily

### VM Control

You have full control over student VMs:

**Start VM** - Boot up a student's VM (useful if they're having trouble)

**Stop VM** - Shut down a VM (helpful when students forget)

**Restart VM** - Force restart if a VM is unresponsive

**View Console** - See exactly what the student sees (for troubleshooting)

**Important**: Students can see when you're connected to their VM. Let them know before accessing their console.

### Course Statistics

The **Stats** tab provides:

- Total students enrolled
- VMs currently running
- Average VM uptime
- Resource utilization trends

Use this to identify:
- Peak usage times
- Students who may need additional VMs
- Resource allocation issues

## Assignment Management

Navigate to **Assignments** from the main menu.

### Creating Assignments

Click **Create Assignment** and fill out:

**Basic Information**:
- Title (e.g., "Lab 3: Network Scanning")
- Description (what students need to do)
- Due date and time
- Maximum points

**Tasks** (optional):
Add specific steps or checkpoints:
- Task description
- Point value for each task
- Order/sequence

**Publishing**:
- Draft assignments are hidden from students
- Published assignments appear in student dashboards
- You can unpublish to make changes

### Assignment Types

**Manual Grading**: Students submit files or reports, you grade manually

**Auto-Graded**: System checks VM configuration or files automatically (requires setup)

**Participation**: Track VM usage and activity

### Grading Submissions

When students submit work:

1. Go to the assignment
2. Click on a student submission
3. Review their work
4. Enter a grade and feedback
5. Submit

Students see their grade and your comments immediately.

### Late Submissions

The system tracks late submissions automatically:
- Shows days/hours late
- You decide whether to accept late work
- Can adjust due dates for individual students (contact admin)

## Monitoring and Alerts

Access the **Monitoring** dashboard to track system health and student activity.

### Overview Tab

Quick glance at:
- System status (database, cache, storage)
- Active VMs across all your courses
- Current user activity
- Recent alerts

### Metrics Tab

Detailed charts showing:
- CPU and memory usage over time
- VM statistics (total, running, stopped)
- User activity patterns
- Resource trends

Use this to:
- Identify performance issues
- Plan for peak usage times
- Request additional resources if needed

### Alerts Tab

See system notifications:
- High resource usage warnings
- Failed VM operations
- Student VMs running too long
- Assignment deadline reminders

You can acknowledge or resolve alerts to keep the list clean.

## Best Practices

### Course Setup

**At Semester Start**:
1. Verify all students are enrolled
2. Check VM assignments are correct
3. Test VM templates are working
4. Set up first assignments early

**During Semester**:
- Monitor VM usage weekly
- Respond to student issues promptly
- Keep assignments published at least a week ahead
- Check for VMs left running overnight

**At Semester End**:
- Grade all remaining work
- Stop all student VMs
- Archive important data
- Notify admin to clean up resources

### Student Support

**Common Issues**:

*"I can't start my VM"*
- Check if they have other VMs running
- Try starting it yourself from instructor dashboard
- Verify the VM exists and is assigned correctly

*"My console won't connect"*
- Have them refresh the page
- Check if VM is actually running
- Try connecting yourself to verify it works

*"I lost my work"*
- Check if files are in home directory vs /tmp
- See if VM was reset by admin
- Remind students to back up important files

### Assignment Design

**Clear Instructions**:
- List specific steps to complete
- Include expected outcomes
- Provide example screenshots if helpful
- Specify exactly what to submit

**Realistic Deadlines**:
- Allow enough time for troubleshooting
- Consider giving 48-hour warning before due date
- Build in buffer for technical issues

**Grading Rubrics**:
- Define point breakdown clearly
- Share rubric with students upfront
- Be consistent across submissions

## Notifications

You receive notifications for:
- New assignment submissions
- Students requesting help
- System issues affecting your courses
- Approaching deadlines

Click the bell icon to view and manage notifications.

## Permissions

As an instructor, you can:

✓ View and control VMs for your courses
✓ Create and grade assignments for your courses
✓ See usage stats for your students
✓ Access monitoring dashboards

You cannot:
✗ Create new courses (contact admin)
✗ Enroll/remove students (contact admin)
✗ Create or modify VM templates (contact admin)
✗ Access VMs for other instructors' courses
✗ Modify system settings

For admin-level tasks, contact the platform administrator.

## Reporting Issues

If you encounter problems:

**Student Issues**:
- Try reproducing the problem yourself
- Check monitoring dashboard for alerts
- Attempt basic troubleshooting (restart VM, etc.)
- If unresolved, contact admin with specifics

**System Issues**:
- Note exact error messages
- Record what you were doing when it happened
- Check if other instructors are affected
- Report via support ticket with details

## Tips and Tricks

### Bulk Operations

Need to stop multiple VMs at once?
- Use the Students tab
- Stop VMs one by one (bulk operations coming soon)
- Or ask admin for help with bulk actions

### Viewing Student Progress

Want to see who's ahead or behind?
- Check assignment submission status
- Look at VM usage patterns in Stats tab
- Compare grades across the class

### Preparing for Labs

Before a lab session:
- Make sure all VMs are working
- Pre-start VMs if possible to save time
- Have assignment ready and published
- Test the assignment yourself first

### Office Hours

During virtual office hours:
- Have instructor dashboard open
- Monitor who's actively working
- Can connect to student VMs to help troubleshoot
- Students see when you're viewing their console

## Advanced Features

### Assignment Tasks

Break assignments into discrete steps:
- Each task can have its own point value
- Students can track their progress
- Helps with partial credit grading
- Useful for multi-step labs

### Course Analytics

Use stats to improve your course:
- See which labs take longest
- Identify confusing assignments (low completion rates)
- Spot students falling behind early
- Adjust pacing based on actual usage

### Integration with LMS

The platform can integrate with:
- Canvas
- Blackboard
- Other LMS systems

Contact admin to set up grade sync or SSO.

## Common Scenarios

**Scenario**: Student says VM is broken and won't boot

1. Check if VM shows as running in your dashboard
2. Try stopping and restarting it yourself
3. Connect to console to see what's happening
4. If VM is corrupted, contact admin to reset it

**Scenario**: Assignment deadline is tonight but half the class hasn't submitted

1. Send reminder notification (if available)
2. Check if students are actively working (see VM status)
3. Decide whether to extend deadline
4. Coordinate with admin if extension needed

**Scenario**: Need to give specific student extra time

1. Contact admin to adjust due date for that student
2. Or allow late submission and don't penalize
3. Note in grading comments why it's late

**Scenario**: Want to see what student is seeing

1. Go to Students tab in instructor dashboard
2. Find the student's VM
3. Click "View Console"
4. You'll see their screen in real-time
5. Remember they can see you're connected

## Resources

- **Student Guide** - Share this with students who need help
- **Troubleshooting Guide** - Common issues and fixes
- **Proxmox Setup** - Technical details about VM infrastructure
- **Admin Contact** - [Add your admin's contact info]

---

**Questions?** Contact the platform administrator or check the main documentation.
