#!/bin/bash

echo "========================================="
echo "Installing WebSocket Packages for Frontend"
echo "========================================="
echo ""

# Check if npm is installed
if ! command -v npm &> /dev/null; then
    echo "❌ npm is not installed. Please install Node.js and npm first."
    exit 1
fi

echo "📦 Installing laravel-echo and pusher-js..."
npm install laravel-echo pusher-js

echo ""
echo "✅ WebSocket packages installed successfully!"
echo ""
echo "========================================="
echo "Next Steps:"
echo "========================================="
echo ""
echo "1. Update your .env file with WebSocket configuration"
echo "2. Start your development server: npm run dev"
echo "3. Make sure backend WebSocket server is running"
echo ""
