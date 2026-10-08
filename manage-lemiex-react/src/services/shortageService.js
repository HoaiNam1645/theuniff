import api from '../config/api';

const shortageService = {
    /**
     * Get shortage report with pagination and filters
     * Now returns orders with their shortage information (order-centric)
     */
    async getShortageReport(params = {}) {
        try {
            const response = await api.get('/stock/shortage', { params });
            return response.data;
        } catch (error) {
            throw error;
        }
    },

    /**
     * Get shortage variants for a specific order
     */
    async getShortageVariants(orderId, params = {}) {
        try {
            const response = await api.get(`/stock/shortage/orders/${orderId}`, { params });
            return response.data;
        } catch (error) {
            throw error;
        }
    },

    /**
     * Get shortage report grouped by variant (variant-centric)
     * Returns variants with their affected orders
     */
    async getShortageByVariant(params = {}) {
        try {
            const response = await api.get('/stock/shortage/by-variant', { params });
            return response.data;
        } catch (error) {
            throw error;
        }
    },

    /**
     * Get filter options
     */
    async getFilterOptions() {
        try {
            const response = await api.get('/stock/shortage/filter-options');
            return response.data;
        } catch (error) {
            throw error;
        }
    },

    /**
     * Export shortage report to CSV
     */
    async exportReport(params = {}) {
        try {
            const response = await api.get('/stock/shortage/export', { params });
            return response.data;
        } catch (error) {
            throw error;
        }
    },
};

export default shortageService;
