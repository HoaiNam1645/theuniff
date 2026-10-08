import api from '../config/api';

const transactionService = {
  /**
   * Get transactions list with pagination and filters
   */
  async getTransactions(params = {}) {
    try {
      const response = await api.get('/transactions', { params });
      return response.data;
    } catch (error) {
      throw error;
    }
  },

  /**
   * Add fund to wallet (creates pending request)
   */
  async addFund(data) {
    try {
      const response = await api.post('/transactions/add-fund', data);
      return response.data;
    } catch (error) {
      throw error;
    }
  },

  /**
   * Get pending fund requests (Admin only)
   */
  async getPendingRequests(params = {}) {
    try {
      const response = await api.get('/transactions/pending', { params });
      return response.data;
    } catch (error) {
      throw error;
    }
  },

  /**
   * Approve a pending fund request (Admin only)
   */
  async approveRequest(transactionId) {
    try {
      const response = await api.post(`/transactions/${transactionId}/approve`);
      return response.data;
    } catch (error) {
      throw error;
    }
  },

  /**
   * Reject a pending fund request (Admin only)
   */
  async rejectRequest(transactionId, reason = null) {
    try {
      const response = await api.post(`/transactions/${transactionId}/reject`, { reason });
      return response.data;
    } catch (error) {
      throw error;
    }
  },

  /**
   * Export transactions to CSV
   */
  async exportTransactions(params = {}) {
    try {
      const response = await api.get('/transactions/export', { params });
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
      const response = await api.get('/transactions/sellers');
      return response.data;
    } catch (error) {
      throw error;
    }
  },
};

export default transactionService;
