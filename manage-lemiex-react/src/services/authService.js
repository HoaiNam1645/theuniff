import { API_BASE_URL, API_ENDPOINTS } from '../config/api';

class AuthService {
  normalizeUserRole(user) {
    if (!user?.role) return user;

    const role = typeof user.role === 'object' ? { ...user.role } : { name: user.role };

    if (role.name === 'HR') {
      role.original_name = role.name;
      role.name = 'Admin';
    }

    return {
      ...user,
      role,
    };
  }

  /**
   * Login with email or username
   * @param {string} login - Email or username
   * @param {string} password - Password
   */
  async login(login, password) {
    try {
      const response = await fetch(`${API_BASE_URL}${API_ENDPOINTS.LOGIN}`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Accept': 'application/json',
        },
        credentials: 'include', // Important for cookies
        body: JSON.stringify({
          email: login,  // Backend accepts both 'email' and 'login'
          login: login,  // For new backend support
          password
        }),
      });

      const data = await response.json();

      if (data.status && data.data?.token) {
        const normalizedUser = this.normalizeUserRole(data.data.user);

        // Store token in localStorage
        localStorage.setItem('token', data.data.token);
        localStorage.setItem('user', JSON.stringify(normalizedUser));
        return {
          success: true,
          data: {
            ...data.data,
            user: normalizedUser,
          }
        };
      }

      return {
        success: false,
        message: this.formatErrorMessage(data.message)
      };
    } catch (error) {
      console.error('Login error:', error);
      return {
        success: false,
        message: 'Không thể kết nối đến server. Vui lòng thử lại sau.'
      };
    }
  }

  async logout() {
    try {
      const token = this.getToken();

      if (token) {
        const response = await fetch(`${API_BASE_URL}${API_ENDPOINTS.LOGOUT}`, {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            'Accept': 'application/json',
            'Authorization': `Bearer ${token}`,
          },
          credentials: 'include',
        });

        await response.json();
      }
    } catch (error) {
      console.error('Logout error:', error);
    } finally {
      // Always clear local storage even if API call fails
      localStorage.removeItem('token');
      localStorage.removeItem('user');
    }
  }

  formatErrorMessage(message) {
    if (typeof message === 'string') {
      return message;
    }

    if (typeof message === 'object') {
      // Handle validation errors
      const errors = Object.values(message).flat();
      return errors.join(', ');
    }

    return 'Đã có lỗi xảy ra. Vui lòng thử lại.';
  }

  async fetchUser() {
    try {
      const response = await fetch(`${API_BASE_URL}${API_ENDPOINTS.ME}`, {
        method: 'GET',
        headers: {
          'Content-Type': 'application/json',
          'Accept': 'application/json',
        },
        credentials: 'include',
      });

      const data = await response.json();

      if (data.status && data.data) {
        const normalizedUser = this.normalizeUserRole(data.data);

        // Update user in localStorage
        localStorage.setItem('user', JSON.stringify(normalizedUser));
        return { success: true, user: normalizedUser };
      }

      return { success: false, message: data.message };
    } catch (error) {
      console.error('Fetch user error:', error);
      return { success: false, message: 'Không thể lấy thông tin user' };
    }
  }

  async updateProfile(payload) {
    return this.sendProfileRequest('/auth/profile', payload, (data) => {
      const user = this.normalizeUserRole(data.data);
      localStorage.setItem('user', JSON.stringify(user));
      return { success: true, user };
    });
  }

  async changePassword(payload) {
    return this.sendProfileRequest('/auth/password', payload, (data) => {
      if (data.data?.token) localStorage.setItem('token', data.data.token);
      return { success: true, message: data.message };
    });
  }

  async sendProfileRequest(path, payload, onSuccess) {
    try {
      const token = this.getToken();
      const response = await fetch(`${API_BASE_URL}${path}`, {
        method: 'PUT',
        headers: {
          'Content-Type': 'application/json',
          Accept: 'application/json',
          ...(token ? { Authorization: `Bearer ${token}` } : {}),
        },
        credentials: 'include',
        body: JSON.stringify(payload),
      });
      const data = await response.json().catch(() => ({}));
      if (response.ok && data.status) return onSuccess(data);
      return { success: false, message: data.message || 'Đã có lỗi xảy ra.', errors: data.errors || {} };
    } catch (error) {
      return { success: false, message: error.message || 'Không thể kết nối server.', errors: {} };
    }
  }

  getToken() {
    return localStorage.getItem('token');
  }

  getUser() {
    const user = localStorage.getItem('user');
    if (!user) return null;

    return this.normalizeUserRole(JSON.parse(user));
  }

  isAuthenticated() {
    return !!this.getToken();
  }
}

export default new AuthService();
