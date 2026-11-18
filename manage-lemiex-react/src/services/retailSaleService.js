import api from '../config/api';

const retailSaleService = {
  async getAll(params = {}) {
    const response = await api.get('/retail-sales', { params });
    return response.data;
  },

  async create(payload) {
    const response = await api.post('/retail-sales', payload);
    return response.data;
  },

  async confirmPayment(receiptId) {
    const response = await api.post(`/retail-sales/${receiptId}/confirm-payment`);
    return response.data;
  },
};

export default retailSaleService;
