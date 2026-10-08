import Echo from 'laravel-echo';
import Pusher from 'pusher-js';

// Make Pusher available globally for Laravel Echo
window.Pusher = Pusher;

// Initialize Laravel Echo with Reverb
const echo = new Echo({
  broadcaster: 'pusher',
  key: import.meta.env.VITE_REVERB_APP_KEY,
  wsHost: import.meta.env.VITE_REVERB_HOST,
  wsPort: import.meta.env.VITE_REVERB_PORT ?? 8009,
  wssPort: import.meta.env.VITE_REVERB_PORT ?? 8009,
  forceTLS: false,
  encrypted: false,
  disableStats: true,
  enabledTransports: ['ws', 'wss'],
  cluster: '',
  // IMPORTANT: Reverb doesn't use /app/ path like Pusher
  // Override the path to connect directly to root
  wsPath: '',
  authEndpoint: `${import.meta.env.VITE_API_URL || 'http://localhost:8000'}/api/broadcasting/auth`,
  auth: {
    headers: {
      Accept: 'application/json',
    },
  },
  // IMPORTANT: Enable credentials to send httpOnly cookies
  authorizer: (channel, options) => {
    return {
      authorize: (socketId, callback) => {
        const token = localStorage.getItem('token');
        
        fetch(options.authEndpoint, {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            'Accept': 'application/json',
            'Authorization': token ? `Bearer ${token}` : '',
          },
          credentials: 'include',
          body: JSON.stringify({
            socket_id: socketId,
            channel_name: channel.name,
          }),
        })
          .then((response) => {
            if (!response.ok) {
              throw new Error(`HTTP ${response.status}`);
            }
            return response.json();
          })
          .then((data) => {
            callback(null, data);
          })
          .catch((error) => {
            callback(error, null);
          });
      },
    };
  },
});

export const updateEchoAuth = () => {
  // Token is read from localStorage on each auth request
};

// Disconnect Echo
export const disconnectEcho = () => {
  if (echo) {
    echo.disconnect();
  }
};

export default echo;
