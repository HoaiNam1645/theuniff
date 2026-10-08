import api from '../config/api';
import { API_BASE_URL } from '../config/api';

const stockService = {
  // Get stock summary statistics (optionally for a specific product)
  getSummary: async (productId = null) => {
    const url = productId 
      ? `/stock/summary?product_id=${productId}` 
      : '/stock/summary';
    const response = await api.get(url);
    // API returns: { code, status, message, data }
    if (response.data.status && response.data.data) {
      return response.data.data;
    }
    throw new Error(response.data.message || 'Failed to get summary');
  },

  // Get filter options (styles, colors, sizes)
  getFilterOptions: async () => {
    const response = await api.get('/stock/filter-options');
    if (response.data.status && response.data.data) {
      return response.data.data;
    }
    throw new Error(response.data.message || 'Failed to get filter options');
  },

  // Get products with variants (with filters)
  getStock: async (filters = {}) => {
    const params = new URLSearchParams();
    
    Object.keys(filters).forEach(key => {
      if (filters[key] !== null && filters[key] !== undefined && filters[key] !== '') {
        params.append(key, filters[key]);
      }
    });

    const response = await api.get(`/stock?${params.toString()}`);
    if (response.data.status && response.data.data) {
      return response.data.data;
    }
    throw new Error(response.data.message || 'Failed to get stock list');
  },

  // Update a variant
  updateVariant: async (variantId, data) => {
    const response = await api.put(`/stock/variants/${variantId}`, data);
    if (response.data.status && response.data.data) {
      return response.data.data;
    }
    throw new Error(response.data.message || 'Failed to update variant');
  },

  // Get variant history (last 20 changes)
  getVariantHistory: async (variantId) => {
    const response = await api.get(`/stock/variants/${variantId}/history`);
    if (response.data.status && response.data.data) {
      return response.data.data;
    }
    throw new Error(response.data.message || 'Failed to get variant history');
  },

  // Bulk update variants
  bulkUpdate: async (variantIds, action, stockValue = null, reason = null) => {
    const response = await api.post('/stock/bulk-update', {
      variant_ids: variantIds,
      action,
      stock_value: stockValue,
      reason,
    });
    if (response.data.status) {
      return response.data;
    }
    throw new Error(response.data.message || 'Failed to bulk update variants');
  },

  // Export stock to CSV
  exportStock: async (filters = {}) => {
    try {
      const params = new URLSearchParams();
      
      Object.keys(filters).forEach(key => {
        if (filters[key] !== null && filters[key] !== undefined && filters[key] !== '') {
          params.append(key, filters[key]);
        }
      });

      const response = await fetch(`${API_BASE_URL}/stock/exports?${params.toString()}`, {
        method: 'GET',
        headers: {
          'Accept': 'text/csv',
        },
        credentials: 'include',
      });

      if (!response.ok) {
        throw new Error('Export failed');
      }

      // Get filename from Content-Disposition header
      const contentDisposition = response.headers.get('Content-Disposition');
      let filename = 'stock_export.csv';
      if (contentDisposition) {
        const filenameMatch = contentDisposition.match(/filename="(.+)"/);
        if (filenameMatch) {
          filename = filenameMatch[1];
        }
      }

      // Get blob and trigger download
      const blob = await response.blob();
      const url = window.URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = filename;
      a.click();
      window.URL.revokeObjectURL(url);

      return {
        success: true,
        message: 'Export completed successfully'
      };
    } catch (error) {
      console.error('Export error:', error);
      return {
        success: false,
        message: error.message || 'Failed to export stock'
      };
    }
  },

  // Import stock from CSV
  importStock: async (file, stockType = 'set') => {
    try {
      const formData = new FormData();
      formData.append('file', file);
      formData.append('stock_type', stockType);

      console.log('FormData contents:');
      for (let pair of formData.entries()) {
        console.log(pair[0], pair[1]);
      }

      const response = await api.post('/stock/imports', formData);

      return {
        success: response.data.status,
        message: response.data.message,
        data: response.data.data,
      };
    } catch (error) {
      console.error('Import error caught:', error);
      
      // Handle validation errors from backend
      if (error.response?.data) {
        const errorData = error.response.data;
        
        // Format validation errors
        let errorMessages = [];
        if (errorData.errors) {
          errorMessages = Object.values(errorData.errors).flat();
        } else if (errorData.message) {
          errorMessages = [errorData.message];
        }

        return {
          success: false,
          message: errorData.message || 'Import failed',
          data: {
            success_count: 0,
            failed_count: 0,
            errors: errorMessages
          }
        };
      }
      
      throw error;
    }
  },
};

export default stockService;
