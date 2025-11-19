# Student Guide - Nevada Cyber Range

Welcome to the Nevada Cyber Range! This platform gives you access to virtual machines for your cybersecurity coursework. Everything runs in your web browser - no VPN or special software needed.

## Getting Started

### Logging In

1. Go to the NCR website
2. Click "Login" and enter your credentials
3. You'll see your dashboard with all available virtual machines

Your account is tied to the courses you're enrolled in. If you don't see any VMs, contact your instructor.

## Working with Virtual Machines

### Your Dashboard

When you log in, you'll see a list of VMs assigned to you. Each VM card shows:

- **VM Name** - Usually indicates what the VM is for (e.g., "Kali Linux - Security Lab")
- **Status** - Whether the VM is running, stopped, or starting up
- **Course** - Which class this VM belongs to
- **Template** - What operating system and tools are installed

### Starting a VM

1. Find the VM you want to use
2. Click the **Start** button
3. Wait for the status to change to "Running" (usually takes 30-60 seconds)
4. The **Console** button will become active

**Important**: VMs may auto-shutdown after being idle to save resources. Always save your work frequently.

### Connecting to Your VM

Once your VM is running:

1. Click the **Console** button
2. A new window opens with your VM's desktop
3. You can now interact with it like a regular computer

The console supports:
- Full keyboard and mouse control
- Copy/paste between your computer and the VM
- Different connection types (VNC for desktop, SSH for terminal)

### Stopping a VM

When you're done working:

1. Save all your files inside the VM
2. Click the **Stop** button on the dashboard
3. Wait for confirmation

**Note**: Don't just close the console window - that leaves the VM running. Always stop it properly.

## Assignments

### Viewing Assignments

Click **Assignments** in the navigation menu to see:

- All assignments for your courses
- Due dates and point values
- Your submission status
- Grades for completed work

Assignments are color-coded by urgency:
- **Red**: Overdue
- **Orange**: Due within 48 hours
- **Green**: Upcoming

### Submitting Work

Most assignments involve work you do in your VM. Specific submission instructions vary by assignment:

- Some require file uploads
- Others are auto-graded based on VM configuration
- Some need written reports or screenshots

Always check the assignment description for details.

## Tips and Best Practices

### Save Your Work

VMs can be reset to their original state. To keep your work:

1. **Use the VM's home directory** - Files in `/home/student` or similar persist between sessions
2. **Back up important files** - Download them to your computer or use cloud storage
3. **Take screenshots** - Helpful for documenting your progress

### Connection Issues

If the console won't connect:

1. Make sure the VM is actually running (check status)
2. Try refreshing the browser page
3. Check your internet connection
4. If problems persist, stop the VM and start it again

### Resource Limits

You can only run a limited number of VMs at once (usually 1-2). If you can't start a VM:

- Stop any VMs you're not using
- Check if you have other VMs running from different courses

## Getting Help

### Technical Problems

If something isn't working:

1. **Check VM Status** - Make sure it's running
2. **Try Again** - Sometimes starting/stopping fixes issues
3. **Browser Issues** - Clear cache or try a different browser (Chrome and Firefox work best)
4. **Contact Support** - Use the help link in the dashboard

### Assignment Questions

For questions about lab assignments or coursework:

- Email your instructor
- Check the course discussion board
- Attend office hours

## Notifications

The bell icon in the top navigation shows important updates:

- Assignment deadlines approaching
- VM status changes
- System maintenance notices
- Messages from instructors

Click the bell to view and dismiss notifications.

## Account Information

Your user info appears in the top right corner:

- Your name and role (Student)
- Connection status (green = connected)
- Theme toggle (dark/light mode)
- Logout button

## Common Questions

**Q: Can I install software on my VM?**
A: It depends on the VM and assignment. Some VMs let you install packages, others are locked down. Check with your instructor.

**Q: What happens to my files when I stop the VM?**
A: Files in your home directory are saved. Temporary files or work in `/tmp` may be lost.

**Q: Can I access VMs from home?**
A: Yes! That's the point. As long as you have internet access, you can use NCR from anywhere.

**Q: Why is my VM slow?**
A: Multiple users share the same servers. Performance varies based on load. Running too many programs at once in the VM can also slow things down.

**Q: Can I reset my VM if I break something?**
A: Contact your instructor. They can reset your VM to its original state, but this erases all your changes.

## Browser Recommendations

For the best experience:
- **Chrome** or **Chromium** - Recommended
- **Firefox** - Also works well
- **Safari** - Supported but may have quirks
- **Edge** - Works fine

Make sure your browser is up to date and allows popups from the NCR site (needed for console windows).

---

**Need Help?** Contact your instructor or check the troubleshooting guide at the help desk.
