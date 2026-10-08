import api from '../config/api';

const stockAuditLogService = {
  /**
   * Get audit logs with filters and pagination
   */
  getAuditLogs: async (params = {}) => {
    const response = await api.get('/stock/audit-logs', { params });
    return response.data;
  },

  /**
   * Get filter options (styles, colors, sizes, actions)
   */
  getFilterOptions: async () => {
    const response = await api.get('/stock/audit-logs/filter-options');
    return response.data;
  },

  /**
   * Check variant productions
   */
  checkVariantProductions: async (variantId) => {
    const response = await api.get('/stock/audit-logs/check-variant', {
      params: { variant_id: variantId }
    });
    return response.data;
  },
};

export default stockAuditLogService;
