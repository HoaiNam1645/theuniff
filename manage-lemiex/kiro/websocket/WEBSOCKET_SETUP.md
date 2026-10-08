# WebSocket Setup Guide for Real-time Chat

This guide will help you set up WebSocket for real-time ticket chat functionality.

## Option 1: Using Laravel WebSockets (Recommended for Development)

### 1. Install Laravel WebSockets Package

```bash
composer require beyondcode/laravel-websockets
```

### 2. Publish Configuration

```bash
php artisan vendor:publish --provider="BeyondCode\LaravelWebSockets\WebSocketsServiceProvider" --tag="migrations"
php artisan migrate
php artisan vendor:publish --provider="BeyondCode\LaravelWebSockets\WebSocketsServiceProvider" --tag="config"
```

### 3. Update `.env` File

```env
BROADCAST_DRIVER=pusher

PUSHER_APP_ID=local
PUSHER_APP_KEY=local-key
PUSHER_APP_SECRET=local-secret
PUSHER_APP_CLUSTER=mt1

# Laravel WebSockets
PUSHER_HOST=127.0.0.1
PUSHER_PORT=6001
PUSHER_SCHEME=http
```

### 4. Update `config/broadcasting.php`

```php
'pusher' => [
    'driver' => 'pusher',
    'key' => env('PUSHER_APP_KEY'),
    'secret' => env('PUSHER_APP_SECRET'),
    'app_id' => env('PUSHER_APP_ID'),
    'options' => [
        'cluster' => env('PUSHER_APP_CLUSTER'),
        'host' => env('PUSHER_HOST', '127.0.0.1'),
        'port' => env('PUSHER_PORT', 6001),
        'scheme' => env('PUSHER_SCHEME', 'http'),
        'encrypted' => true,
        'useTLS' => env('PUSHER_SCHEME', 'http') === 'https',
    ],
],
```

### 5. Start WebSocket Server

```bash
php artisan websockets:serve
```

The WebSocket server will run on `http://127.0.0.1:6001`

### 6. Access WebSocket Dashboard (Optional)

Visit: `http://your-domain/laravel-websockets`

---

## Option 2: Using Pusher (Production Ready)

### 1. Create Pusher Account

Go to [https://pusher.com](https://pusher.com) and create a free account.

### 2. Create New App

Create a new Channels app and get your credentials.

### 3. Install Pusher PHP SDK

```bash
composer require pusher/pusher-php-server
```

### 4. Update `.env` File

```env
BROADCAST_DRIVER=pusher

PUSHER_APP_ID=your-app-id
PUSHER_APP_KEY=your-app-key
PUSHER_APP_SECRET=your-app-secret
PUSHER_APP_CLUSTER=your-cluster
```

---

## Frontend Setup

### 1. Install Required Packages

```bash
cd manage-lemiex-react
npm install laravel-echo pusher-js
```

### 2. Update `.env` File

For Laravel WebSockets:
```env
VITE_PUSHER_APP_KEY=local-key
VITE_PUSHER_APP_CLUSTER=mt1
VITE_PUSHER_HOST=localhost
VITE_PUSHER_PORT=6001
VITE_PUSHER_SCHEME=http
```

For Pusher:
```env
VITE_PUSHER_APP_KEY=your-app-key
VITE_PUSHER_APP_CLUSTER=your-cluster
VITE_PUSHER_HOST=
VITE_PUSHER_PORT=
VITE_PUSHER_SCHEME=https
```

---

## Testing WebSocket Connection

### 1. Start Backend Server

```bash
cd manage-lemiex
php artisan serve
```

### 2. Start WebSocket Server (if using Laravel WebSockets)

```bash
php artisan websockets:serve
```

### 3. Start Frontend

```bash
cd manage-lemiex-react
npm run dev
```

### 4. Test Real-time Chat

1. Open two browser windows
2. Login with different users
3. Open the same ticket in both windows
4. Send a message from one window
5. The message should appear in real-time in the other window

---

## Troubleshooting

### Connection Failed

1. Check if WebSocket server is running
2. Verify `.env` configuration matches on both backend and frontend
3. Check browser console for errors
4. Ensure firewall allows port 6001

### Authentication Failed

1. Verify JWT token is being sent in headers
2. Check `routes/api.php` has `Broadcast::routes(['middleware' => ['jwt.auth']])`
3. Ensure `routes/channels.php` exists and has ticket channel authorization

### Messages Not Appearing

1. Check browser console for WebSocket events
2. Verify event name matches: `.message.sent`
3. Check Laravel logs for broadcast errors
4. Ensure `BROADCAST_DRIVER=pusher` in `.env`

---

## Production Deployment

### Using Laravel WebSockets

1. Use a process manager like Supervisor to keep WebSocket server running
2. Configure Nginx/Apache to proxy WebSocket connections
3. Use SSL/TLS for secure connections

### Using Pusher

1. No additional server setup required
2. Update `.env` with production Pusher credentials
3. Pusher handles all infrastructure

---

## Queue Workers (Important!)

For better performance, run queue workers to handle broadcasting:

```bash
php artisan queue:work --queue=default
```

Or use Supervisor for production:

```ini
[program:laravel-worker]
process_name=%(program_name)s_%(process_num)02d
command=php /path/to/artisan queue:work --sleep=3 --tries=3
autostart=true
autorestart=true
user=www-data
numprocs=2
redirect_stderr=true
stdout_logfile=/path/to/worker.log
```
