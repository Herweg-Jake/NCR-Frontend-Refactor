#!/bin/sh

# Replace environment variables in JavaScript files
echo "Substituting environment variables..."

# Create env-config.js with runtime environment variables
cat <<EOF > /usr/share/nginx/html/env-config.js
window._env_ = {
  VITE_API_URL: "${VITE_API_URL:-/api/v1}",
  VITE_WS_URL: "${VITE_WS_URL:-ws://localhost:8000}",
  VITE_PROXY_URL: "${VITE_PROXY_URL:-http://localhost:8001}",
  VITE_ENABLE_MOCK_DATA: "${VITE_ENABLE_MOCK_DATA:-false}",
  VITE_ENABLE_DEBUG_LOGS: "${VITE_ENABLE_DEBUG_LOGS:-false}"
};
EOF

# Update index.html to include env-config.js
if [ -f /usr/share/nginx/html/index.html ]; then
  sed -i 's|</head>|<script src="/env-config.js"></script></head>|g' /usr/share/nginx/html/index.html
fi

# Start nginx
echo "Starting nginx..."
exec "$@"