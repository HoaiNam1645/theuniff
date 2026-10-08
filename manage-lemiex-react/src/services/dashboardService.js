import api from '../config/api';

const dashboardService = {
  /**
   * Get dashboard statistics
   */
  async getStatistics(params = {}) {
    try {
      const response = await api.get('/dashboard/statistics', { params });
      return response.data;
    } catch (error) {
      throw error;
    }
  },
};

export default dashboardService;
