import api from '../config/api';

const supportService = {
  /**
   * Get tickets list with pagination and filters
   */
  async getTickets(params = {}) {
    try {
      const response = await api.get('/tickets', { params });
      return response.data;
    } catch (error) {
      throw error;
    }
  },

  /**
   * Get ticket by ID with messages
   */
  async getTicketById(id) {
    try {
      const response = await api.get(`/tickets/${id}`);
      return response.data;
    } catch (error) {
      throw error;
    }
  },

  /**
   * Create new ticket
   */
  async createTicket(data) {
    try {
      // Don't set Content-Type manually for FormData
      // Browser will automatically set it with boundary
      const response = await api.post('/tickets', data);
      return response.data;
    } catch (error) {
      throw error;
    }
  },

  /**
   * Update ticket status
   */
  async updateTicketStatus(id, status) {
    try {
      const response = await api.put(`/tickets/${id}/status`, { status });
      return response.data;
    } catch (error) {
      throw error;
    }
  },

  /**
   * Send message to ticket
   */
  async sendMessage(id, message, file = null) {
    try {
      let data;
      
      if (file) {
        // If file is attached, use FormData
        data = new FormData();
        data.append('message', message);
        data.append('file', file);
      } else {
        // Otherwise, send JSON
        data = { message };
      }

      const response = await api.post(`/tickets/${id}/messages`, data);
      return response.data;
    } catch (error) {
      throw error;
    }
  },

  /**
   * Get sellers for filter dropdown
   */
  async getSellers() {
    try {
      const response = await api.get('/tickets/sellers');
      return response.data;
    } catch (error) {
      throw error;
    }
  },

  /**
   * Get support users for filter dropdown
   */
  async getSupports() {
    try {
      const response = await api.get('/tickets/supports');
      return response.data;
    } catch (error) {
      throw error;
    }
  },
};

export default supportService;
