import api from '../config/api';

const sellerPanelService = {
  // List all seller panels (admin)
  async list() {
    const response = await api.get('/seller-panels');
    return response.data;
  },

  // Assign a seller to a panel
  async create(data) {
    const response = await api.post('/seller-panels', data);
    return response.data;
  },

  // Update a panel (tier, active, note)
  async update(id, data) {
    const response = await api.put(`/seller-panels/${id}`, data);
    return response.data;
  },

  // Remove a seller from the panel
  async remove(id) {
    const response = await api.delete(`/seller-panels/${id}`);
    return response.data;
  },
};

export default sellerPanelService;
