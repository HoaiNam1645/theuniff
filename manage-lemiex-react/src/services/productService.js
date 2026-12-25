import api from '../config/api';

const productService = {
  /**
   * Get all products (defaults to embroidery)
   */
  async getProducts(params = {}) {
    try {
      const response = await api.get('/products', { params });
      return response.data;
    } catch (error) {
      throw error;
    }
  },

  /**
   * Get print products only (for tumbler orders)
   */
  async getPrintProducts(params = {}) {
    try {
      const response = await api.get('/products/print', { params });
      return response.data;
    } catch (error) {
      throw error;
    }
  },

  /**
   * Get product variants with search and filters
   */
  async getVariants(params = {}) {
    try {
      const response = await api.get('/products/variants', { params });
      return response.data;
    } catch (error) {
      throw error;
    }
  },

  /**
   * Get products with variants grouped (for management page)
   */
  async getProductsWithVariants(params = {}) {
    try {
      const response = await api.get('/products/with-variants', { params });
      return response.data;
    } catch (error) {
      throw error;
    }
  },

  /**
   * Get variant by variant_id
   */
  async getVariantById(variantId) {
    try {
      const response = await api.get(`/products/variants/${variantId}`);
      return response.data;
    } catch (error) {
      throw error;
    }
  },

  /**
   * Get available styles
   */
  async getStyles(params = {}) {
    try {
      const response = await api.get('/styles', { params });
      return response.data;
    } catch (error) {
      throw error;
    }
  },

  /**
   * Get available colors
   */
  async getColors(params = {}) {
    try {
      const response = await api.get('/colors', { params });
      return response.data;
    } catch (error) {
      throw error;
    }
  },

  /**
   * Get available sizes
   */
  async getSizes(params = {}) {
    try {
      const response = await api.get('/sizes', { params });
      return response.data;
    } catch (error) {
      throw error;
    }
  },

  // ==================== PRINT PRODUCT APIs ====================

  /**
   * Get print product styles (for tumbler orders)
   */
  async getPrintStyles(params = {}) {
    try {
      const response = await api.get('/print/styles', { params });
      return response.data;
    } catch (error) {
      throw error;
    }
  },

  /**
   * Get print product colors (for tumbler orders)
   */
  async getPrintColors(params = {}) {
    try {
      const response = await api.get('/print/colors', { params });
      return response.data;
    } catch (error) {
      throw error;
    }
  },

  /**
   * Get print product sizes (for tumbler orders)
   */
  async getPrintSizes(params = {}) {
    try {
      const response = await api.get('/print/sizes', { params });
      return response.data;
    } catch (error) {
      throw error;
    }
  },

  /**
   * Get print product variants (for tumbler orders)
   */
  async getPrintVariants(params = {}) {
    try {
      const response = await api.get('/print/all-variants', { params });
      return response.data;
    } catch (error) {
      throw error;
    }
  },

  /**
   * Get product detail with all variants
   */
  async getProductDetail(productId) {
    try {
      const response = await api.get(`/products/${productId}`);
      return response.data;
    } catch (error) {
      throw error;
    }
  },

  /**
   * Update variant stock (add or subtract)
   */
  async updateStock(data) {
    try {
      const response = await api.post('/products/updatestock', data);
      return response.data;
    } catch (error) {
      throw error;
    }
  },

  /**
   * Create a new product with variants and prices
   */
  async createProduct(data) {
    try {
      const response = await api.post('/products', data);
      return response.data;
    } catch (error) {
      throw error;
    }
  },

  /**
   * Add a variant to an existing product
   */
  async createVariant(productId, data) {
    const response = await api.post(`/products/${productId}/variants`, data);
    return response.data;
  },

  /**
   * Get filter options for product creation
   */
  async getFilterOptions() {
    try {
      const response = await api.get('/products/filter-options');
      return response.data;
    } catch (error) {
      throw error;
    }
  },

  /**
   * Get metadata (tiers, price types) for product creation
   */
  async getMetadata() {
    try {
      const response = await api.get('/products/metadata');
      return response.data;
    } catch (error) {
      throw error;
    }
  },

  /**
   * Update product information
   */
  async updateProduct(productId, data) {
    try {
      const response = await api.put(`/products/${productId}`, data);
      return response.data;
    } catch (error) {
      throw error;
    }
  },

  async getProductFees(productId) {
    const response = await api.get(`/products/${productId}/fees`);
    return response.data;
  },

  async updateProductFees(productId, cells) {
    const response = await api.put(`/products/${productId}/fees`, { cells });
    return response.data;
  },

  /**
   * Update variant information
   */
  async updateVariant(variantId, data) {
    try {
      const response = await api.put(`/products/variants/${variantId}`, data);
      return response.data;
    } catch (error) {
      throw error;
    }
  },

  /**
   * Update variant tier pricing
   */
  async updateVariantPricing(variantId, priceData) {
    try {
      const response = await api.put(`/products/variants/${variantId}/pricing`, { prices: priceData });
      return response.data;
    } catch (error) {
      throw error;
    }
  },

  /**
   * Download CSV import template
   */
  async downloadImportTemplate() {
    try {
      // Use fetch directly for blob/text response (api helper uses json())
      const API_BASE_URL = import.meta.env.VITE_API_BASE_URL || 'http://localhost:8000/api';
      const response = await fetch(`${API_BASE_URL}/products/import/template`, {
        method: 'GET',
        credentials: 'include',
      });

      if (!response.ok) {
        throw new Error('Failed to download template');
      }

      return await response.blob();
    } catch (error) {
      throw error;
    }
  },

  /**
   * Download current product data in import CSV format
   */
  async downloadCurrentImportData() {
    try {
      const API_BASE_URL = import.meta.env.VITE_API_BASE_URL || 'http://localhost:8000/api';
      const response = await fetch(`${API_BASE_URL}/products/import/export`, {
        method: 'GET',
        credentials: 'include',
      });

      if (!response.ok) {
        throw new Error('Failed to download current import data');
      }

      return await response.blob();
    } catch (error) {
      throw error;
    }
  },

  /**
   * Preview CSV import (validate without importing)
   */
  async previewImport(file) {
    try {
      const formData = new FormData();
      formData.append('file', file);
      // Don't set Content-Type header - browser will set it with correct boundary
      const response = await api.post('/products/import/preview', formData);
      return response.data;
    } catch (error) {
      throw error;
    }
  },

  /**
   * Import products from CSV file
   */
  async importCSV(file) {
    try {
      const formData = new FormData();
      formData.append('file', file);
      // Don't set Content-Type header - browser will set it with correct boundary
      const response = await api.post('/products/import', formData);
      return response.data;
    } catch (error) {
      throw error;
    }
  },
};

export default productService;
