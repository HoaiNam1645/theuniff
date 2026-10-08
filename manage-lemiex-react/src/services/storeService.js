import api from '../config/api';

const storeService = {
  /**
   * Get all stores (simple list for dropdowns)
   */
  async getStores() {
    try {
      const response = await api.get('/stores');
      return response.data;
    } catch (error) {
      throw error;
    }
  },

  /**
   * Get stores list with pagination and filters
   */
  async getStoresList(params = {}) {
    try {
      const response = await api.get('/stores/list', { params });
      return response.data;
    } catch (error) {
      throw error;
    }
  },

  /**
   * Get store by ID
   */
  async getStoreById(storeId) {
    try {
      const response = await api.get(`/stores/${storeId}`);
      return response.data;
    } catch (error) {
      throw error;
    }
  },

  /**
   * Get users for store creation (Sellers only)
   */
  async getUsers() {
    try {
      const response = await api.get('/stores/users');
      return response.data;
    } catch (error) {
      throw error;
    }
  },

  /**
   * Create new store
   */
  async createStore(storeData) {
    try {
      const response = await api.post('/stores', storeData);
      return response.data;
    } catch (error) {
      throw error;
    }
  },

  /**
   * Update store
   */
  async updateStore(storeId, storeData) {
    try {
      const response = await api.put(`/stores/${storeId}`, storeData);
      return response.data;
    } catch (error) {
      throw error;
    }
  },
};

export default storeService;
