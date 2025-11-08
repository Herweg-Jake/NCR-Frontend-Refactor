# 🚀 NCR Quick Start Guide

This guide will help you get the Nevada Cyber Range development environment up and running in seconds!

## ✨ One-Command Startup

### Option 1: Using npm (Recommended)
```bash
npm start
```
or
```bash
npm run dev
```

### Option 2: Using the bash script directly
```bash
./start-dev.sh
```

That's it! The script will automatically:
- ✅ Check for required dependencies (Docker, Node, npm)
- ✅ Install/update frontend dependencies if needed
- ✅ Start all backend services (Database, Redis, API)
- ✅ Start the frontend development server
- ✅ Show you all the URLs to access your services

## 🌐 Access Your Application

Once started, you can access:

- **Frontend Application**: http://localhost:3000
- **Backend API**: http://localhost:8000
- **API Documentation**: http://localhost:8000/docs

## 🎨 New UI Features

The frontend now includes:
- 🌓 **Dark/Light Mode Toggle** - Click the sun/moon icon in the header
- 🎯 **Modern UI Components** - Beautiful cards, inputs, and buttons
- 🚀 **Theme System** - Persistent theme selection
- ⚡ **Real-time Updates** - WebSocket connections for live data

## 🛑 Stopping Services

Simply press `Ctrl+C` in the terminal where you started the script. It will gracefully shut down:
- Frontend server
- Backend API
- Docker containers (PostgreSQL, Redis)

## 📦 Other Useful Commands

### Install all dependencies
```bash
npm run install-all
```

### Run only frontend
```bash
npm run frontend
```

### Run only backend
```bash
npm run backend
```

### Docker commands
```bash
npm run docker:up      # Start Docker services
npm run docker:down    # Stop Docker services
npm run docker:logs    # View Docker logs
```

### Clean everything
```bash
npm run clean
```

## 🔧 Requirements

Make sure you have these installed:
- Docker & Docker Compose
- Node.js (v18 or higher)
- npm
- Python 3.9+ (for backend)

## 🐛 Troubleshooting

### Port already in use
If ports 3000 or 8000 are already in use, you'll need to:
1. Stop the services using those ports
2. Or modify the ports in the configuration files

### Dependencies installation fails
Run this to clean and reinstall:
```bash
npm run clean
npm run install-all
```

### Docker services won't start
Check if Docker is running:
```bash
docker ps
```

Restart Docker services:
```bash
npm run docker:down
npm run docker:up
```

## 💡 Tips

1. **First time setup**: The first run will take longer as it installs dependencies
2. **Subsequent runs**: Much faster as dependencies are cached
3. **Theme persistence**: Your dark/light mode choice is saved in browser storage
4. **Hot reload**: Both frontend and backend support hot reloading during development

## 📚 Next Steps

After starting the application:
1. Navigate to http://localhost:3000
2. Try the theme toggle in the header
3. Check out the API docs at http://localhost:8000/docs
4. Start building!

---

**Happy coding! 🎉**
