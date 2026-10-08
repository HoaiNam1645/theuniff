import api from '../config/api';

const tierService = {
  // Get all tiers with extra fees and refund fees
  getTiers: async () => {
    const response = await api.get('/tiers');
    return response.data;
  },

  // Get tier options
  getTierOptions: async () => {
    const response = await api.get('/tiers/options');
    return response.data;
  },

  // Create a new tier
  createTier: async (name) => {
    const response = await api.post('/tiers', { name });
    return response.data;
  },

  // Update tier name
  updateTier: async (id, name) => {
    const response = await api.put(`/tiers/${id}`, { name });
    return response.data;
  },

  // Delete tier
  deleteTier: async (id) => {
    const response = await api.delete(`/tiers/${id}`);
    return response.data;
  },

  // Extra Fee Management
  addExtraFee: async (tierId, data) => {
    const response = await api.post(`/tiers/${tierId}/extra-fee`, data);
    return response.data;
  },

  updateExtraFee: async (tierId, feeId, data) => {
    const response = await api.put(`/tiers/${tierId}/extra-fee/${feeId}`, data);
    return response.data;
  },

  deleteExtraFee: async (tierId, feeId) => {
    const response = await api.delete(`/tiers/${tierId}/extra-fee/${feeId}`);
    return response.data;
  },

  // Refund Fee Management
  addRefundFee: async (tierId, data) => {
    const response = await api.post(`/tiers/${tierId}/refund-fee`, data);
    return response.data;
  },

  updateRefundFee: async (tierId, feeId, data) => {
    const response = await api.put(`/tiers/${tierId}/refund-fee/${feeId}`, data);
    return response.data;
  },

  deleteRefundFee: async (tierId, feeId) => {
    const response = await api.delete(`/tiers/${tierId}/refund-fee/${feeId}`);
    return response.data;
  },

  // Embroidery Fee Management
  addEmbroideryFee: async (tierId, data) => {
    const response = await api.post(`/tiers/${tierId}/embroidery-fee`, data);
    return response.data;
  },

  updateEmbroideryFee: async (tierId, feeId, data) => {
    const response = await api.put(`/tiers/${tierId}/embroidery-fee/${feeId}`, data);
    return response.data;
  },

  deleteEmbroideryFee: async (tierId, feeId) => {
    const response = await api.delete(`/tiers/${tierId}/embroidery-fee/${feeId}`);
    return response.data;
  },

  // No Design Fee Management (single amount per tier; upsert)
  setNoDesignFee: async (tierId, amount) => {
    const response = await api.put(`/tiers/${tierId}/no-design-fee`, { amount });
    return response.data;
  },

  // Print Size price Management (many (size, amount) rows per tier)
  addPrintSize: async (tierId, data) => {
    const response = await api.post(`/tiers/${tierId}/print-size`, data);
    return response.data;
  },

  updatePrintSize: async (tierId, id, data) => {
    const response = await api.put(`/tiers/${tierId}/print-size/${id}`, data);
    return response.data;
  },

  // Bulk-rename a khổ thêu label across all its rows in a tier.
  renamePrintSizeGroup: async (tierId, data) => {
    const response = await api.put(`/tiers/${tierId}/print-size/rename-group`, data);
    return response.data;
  },

  deletePrintSize: async (tierId, id) => {
    const response = await api.delete(`/tiers/${tierId}/print-size/${id}`);
    return response.data;
  },

  // Distinct print sizes (for the order-create select)
  getPrintSizes: async () => {
    const response = await api.get('/print-sizes');
    return response.data;
  },

  // Fulfillment Priority Management
  getFulfillmentPriorities: async () => {
    const response = await api.get('/fulfillment-priorities');
    return response.data;
  },

  updateFulfillmentPriorities: async (priorities) => {
    const response = await api.put('/fulfillment-priorities', { priorities });
    return response.data;
  },

  // Tier-specific Fulfillment Priority Fee Management
  addPriorityFee: async (tierId, data) => {
    const response = await api.post(`/tiers/${tierId}/priority-fee`, data);
    return response.data;
  },

  updatePriorityFee: async (tierId, feeId, data) => {
    const response = await api.put(`/tiers/${tierId}/priority-fee/${feeId}`, data);
    return response.data;
  },

  deletePriorityFee: async (tierId, feeId) => {
    const response = await api.delete(`/tiers/${tierId}/priority-fee/${feeId}`);
    return response.data;
  },

  // Embroidery Types
  getEmbroideryTypes: async () => {
    const response = await api.get('/embroidery-types');
    return response.data;
  },

  // Shipping Methods
  getShippingMethods: async () => {
    const response = await api.get('/metadata/shipping-methods');
    return response.data;
  },
};

export default tierService;
