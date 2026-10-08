#!/bin/bash

echo "========================================="
echo "WebSocket Setup Script"
echo "========================================="
echo ""

# Check if composer is installed
if ! command -v composer &> /dev/null; then
    echo "❌ Composer is not installed. Please install Composer first."
    exit 1
fi

echo "📦 Installing Laravel WebSockets package..."
composer require beyondcode/laravel-websockets

echo ""
echo "📝 Publishing migrations..."
php artisan vendor:publish --provider="BeyondCode\LaravelWebSockets\WebSocketsServiceProvider" --tag="migrations"

echo ""
echo "🗄️  Running migrations..."
php artisan migrate

echo ""
echo "⚙️  Publishing configuration..."
php artisan vendor:publish --provider="BeyondCode\LaravelWebSockets\WebSocketsServiceProvider" --tag="config"

echo ""
echo "✅ WebSocket package installed successfully!"
echo ""
echo "========================================="
echo "Next Steps:"
echo "========================================="
echo ""
echo "1. Update your .env file with:"
echo "   BROADCAST_DRIVER=pusher"
echo "   PUSHER_APP_ID=local"
echo "   PUSHER_APP_KEY=local-key"
echo "   PUSHER_APP_SECRET=local-secret"
echo "   PUSHER_APP_CLUSTER=mt1"
echo "   PUSHER_HOST=127.0.0.1"
echo "   PUSHER_PORT=6001"
echo "   PUSHER_SCHEME=http"
echo ""
echo "2. Start the WebSocket server:"
echo "   php artisan websockets:serve"
echo ""
echo "3. Install frontend packages:"
echo "   cd manage-lemiex-react"
echo "   npm install laravel-echo pusher-js"
echo ""
echo "4. Update frontend .env file with WebSocket config"
echo ""
echo "5. Read WEBSOCKET_SETUP.md for detailed instructions"
echo ""
