// API Configuration
export const API_BASE_URL = import.meta.env.VITE_API_BASE_URL || 'http://localhost:8000/api';

export const API_ENDPOINTS = {
  LOGIN: '/auth/login',
  LOGOUT: '/auth/logout',
  ME: '/auth/me',
  USERS: '/users',
  ORDERS: '/orders',
  CREATE_ORDER: '/orders/create',
};

// HTTP Status Codes
export const HTTP_CODE = {
  SUCCESS: 200,
  VALIDATION_ERROR: 422,
  NOT_FOUND: 404,
  UNAUTHORIZED: 401,
  SERVER_ERROR: 500,
};

// API Helper using fetch
const api = {
  async get(endpoint, options = {}) {
    const { params, ...fetchOptions } = options;
    
    // Build query string from params
    let url = `${API_BASE_URL}${endpoint}`;
    if (params) {
      const queryString = new URLSearchParams(params).toString();
      url += `?${queryString}`;
    }

    const response = await fetch(url, {
      method: 'GET',
      headers: {
        'Content-Type': 'application/json',
        'Accept': 'application/json',
      },
      credentials: 'include', // Important for cookies (httpOnly token)
      ...fetchOptions,
    });

    return this.handleResponse(response);
  },

  async post(endpoint, data, options = {}) {
    // Check if data is FormData
    const isFormData = data instanceof FormData;
    
    const headers = {
      'Accept': 'application/json',
    };
    
    // Only set Content-Type for JSON, let browser set it for FormData
    if (!isFormData) {
      headers['Content-Type'] = 'application/json';
    }

    const response = await fetch(`${API_BASE_URL}${endpoint}`, {
      method: 'POST',
      headers: {
        ...headers,
        ...options.headers,
      },
      credentials: 'include', // Important for cookies (httpOnly token)
      body: isFormData ? data : JSON.stringify(data),
      ...options,
    });

    return this.handleResponse(response);
  },

  async put(endpoint, data, options = {}) {
    const response = await fetch(`${API_BASE_URL}${endpoint}`, {
      method: 'PUT',
      headers: {
        'Content-Type': 'application/json',
        'Accept': 'application/json',
      },
      credentials: 'include', // Important for cookies (httpOnly token)
      body: JSON.stringify(data),
      ...options,
    });

    return this.handleResponse(response);
  },

  async delete(endpoint, options = {}) {
    const response = await fetch(`${API_BASE_URL}${endpoint}`, {
      method: 'DELETE',
      headers: {
        'Content-Type': 'application/json',
        'Accept': 'application/json',
      },
      credentials: 'include', // Important for cookies (httpOnly token)
      ...options,
    });

    return this.handleResponse(response);
  },

  async handleResponse(response) {
    const data = await response.json();

    // Handle unauthorized
    if (response.status === 401) {
      localStorage.removeItem('token');
      localStorage.removeItem('user');
      
      // Chỉ redirect nếu không phải đang ở trang login
      const currentPath = window.location.pathname;
      if (!currentPath.startsWith('/login')) {
        window.location.href = '/login';
      }
      
      throw new Error('Unauthorized');
    }

    // Handle validation errors and other errors
    if (!response.ok) {
      const error = new Error(data.message || 'Request failed');
      error.response = {
        data,
        status: response.status,
        statusText: response.statusText,
      };
      throw error;
    }

    // Return response in axios-like format for compatibility
    return {
      data,
      status: response.status,
      statusText: response.statusText,
    };
  }
};

export default api;
