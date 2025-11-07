#!/bin/bash
# Start the VM status worker in background
python3 -m app.core.vm_status &
# Start the main application
exec uvicorn main:app --host 0.0.0.0 --port 8000