#!/bin/bash
echo "🔄 Killing existing Node.js processes..."
pkill -f "node index.js" 2>/dev/null || true
pkill -f "npm start" 2>/dev/null || true

echo "🚀 Starting server..."
npm start