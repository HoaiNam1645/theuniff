import api, { API_BASE_URL } from '../config/api';

const orderService = {
  /**
   * Create order
   */
  async createOrder(orderData) {
    try {
      const response = await api.post('/orders/create', orderData);
      return response.data;
    } catch (error) {
      throw error;
    }
  },

  async createAdminOrder(orderData) {
    try {
      const response = await api.post('/orders/admin-create', orderData);
      return response.data;
    } catch (error) {
      throw error;
    }
  },

  /**
   * Get orders list with filters
   */
  async getOrders(params = {}) {
    try {
      const response = await api.get('/orders', { params });
      return response.data;
    } catch (error) {
      throw error;
    }
  },

  /**
   * Get filtered order IDs
   */
  async getOrderIds(params = {}) {
    try {
      const response = await api.get('/orders/ids', { params });
      return response.data;
    } catch (error) {
      throw error;
    }
  },

  /**
   * Download orders CSV with filters
   */
  async exportOrdersCsv(params = {}) {
    const queryString = new URLSearchParams();
    Object.entries(params).forEach(([key, value]) => {
      if (value === undefined || value === null || value === '') return;
      if (Array.isArray(value)) {
        if (value.length > 0) queryString.set(key, value.join(','));
        return;
      }
      queryString.set(key, String(value));
    });

    const response = await fetch(`${API_BASE_URL}/orders/export.csv?${queryString.toString()}`, {
      method: 'GET',
      headers: {
        Accept: 'text/csv',
      },
      credentials: 'include',
    });

    if (!response.ok) {
      throw new Error('Failed to export orders');
    }

    const blob = await response.blob();
    const contentDisposition = response.headers.get('Content-Disposition') || '';
    const filenameMatch = contentDisposition.match(/filename="?([^"]+)"?/);
    const filename = filenameMatch?.[1] || `orders_export_${new Date().toISOString().slice(0, 10)}.csv`;
    const url = window.URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = filename;
    document.body.appendChild(link);
    link.click();
    link.remove();
    window.URL.revokeObjectURL(url);
  },

  /**
   * Get order summary statistics
   */
  async getOrderSummary(params = {}) {
    try {
      const response = await api.get('/orders/summary', { params });
      return response.data;
    } catch (error) {
      throw error;
    }
  },

  /**
   * Get order by ID
   */
  async getOrderById(orderId) {
    try {
      const response = await api.get(`/orders/${orderId}`);
      return response.data;
    } catch (error) {
      throw error;
    }
  },

  /**
   * Get order statistics
   */
  async getOrderStats(params = {}) {
    try {
      const response = await api.get('/orders/stats', { params });
      return response.data;
    } catch (error) {
      throw error;
    }
  },

  /**
   * Get order timeline
   */
  async getOrderTimeline(orderId) {
    try {
      const response = await api.get(`/orders/${orderId}/timeline`);
      return response.data;
    } catch (error) {
      throw error;
    }
  },

  /**
   * Get all fulfill statuses with counts
   * @param {Object} params - Optional params like { category: 'embroidery' | 'print' }
   */
  async getFulfillStatuses(params = {}) {
    try {
      const response = await api.get('/orders/fulfill-statuses', { params });
      return response.data;
    } catch (error) {
      throw error;
    }
  },

  /**
   * Get distinct embroidery types from DB (for filter dropdown)
   */
  // Hoan tien label Shippo (nut thu cong, Admin). Cung endpoint dung de
  // kiem tra lai trang thai khi yeu cau dang QUEUED/PENDING.
  async refundShippingLabel(orderId) {
    const response = await api.post('/buy-label/refund', { order_id: orderId });
    return response.data;
  },

  async getEmbroideryTypes() {
    try {
      const response = await api.get('/orders/embroidery-types');
      return response.data;
    } catch (error) {
      throw error;
    }
  },

  /**
   * Change order fulfill status
   */
  async changeFulfillStatus(orderId, fulfillStatus) {
    try {
      const response = await api.put('/orders/change-fulfill-status', {
        order_id: orderId,
        fulfill_status: fulfillStatus
      });
      return response.data;
    } catch (error) {
      throw error;
    }
  },

  /**
   * Buy label for single order
   */
  async buyLabelSingle(orderId) {
    try {
      const response = await api.post('/buy-label/single', {
        order_id: orderId
      });
      return response.data;
    } catch (error) {
      throw error;
    }
  },

  /**
   * Buy labels for multiple orders (batch)
   */
  async buyLabelBatch(orderIds) {
    try {
      const response = await api.post('/buy-label/batch', {
        order_ids: orderIds
      });
      return response.data;
    } catch (error) {
      throw error;
    }
  },

  /**
   * Check which orders are eligible for buying labels
   */
  async checkEligibleOrders(orderIds) {
    try {
      const response = await api.post('/buy-label/check-eligible', {
        order_ids: orderIds
      });
      return response.data;
    } catch (error) {
      throw error;
    }
  },

  /**
   * Update order (label_ship or seller_ship)
   */
  async updateOrder(orderData) {
    try {
      const response = await api.put('/orders/update', orderData);
      return response.data;
    } catch (error) {
      throw error;
    }
  },

  /**
   * Post label - Update/convert label for order
   * Used when auto job misses or needs manual update
   */
  async postLabel(orderId) {
    try {
      const response = await api.post('/orders/post-label', {
        id: orderId
      });
      return response.data;
    } catch (error) {
      throw error;
    }
  },

  /**
   * Remake PES file - Reprocess PES conversion for specific order item metas
   * @param {number|number[]} orderItemMetaIds - Single ID or array of order_item_meta IDs
   */
  async remakeFile(orderItemMetaIds) {
    try {
      const response = await api.put('/orders/remake/file', {
        order_item_meta_ids: Array.isArray(orderItemMetaIds) ? orderItemMetaIds : [orderItemMetaIds]
      });
      return response.data;
    } catch (error) {
      throw error;
    }
  },

  /**
   * Remake QR - Regenerate QR codes for specific order items
   * @param {number|number[]} orderItemIds - Single ID or array of order_item IDs
   */
  /**
   * Remake QR - Regenerate QR codes for specific order items
   * @param {number|number[]} orderItemIds - Single ID or array of order_item IDs
   */
  async remakeQr(orderItemIds) {
    try {
      const response = await api.put('/orders/remake/qr', {
        order_item_ids: Array.isArray(orderItemIds) ? orderItemIds : [orderItemIds]
      });
      return response.data;
    } catch (error) {
      throw error;
    }
  },
  /**
   * Get videos for a specific order item
   * @param {number} orderItemId - Order item ID
   */
  async getVideos(orderItemId) {
    try {
      const response = await api.get(`/orders/videos/${orderItemId}`);
      return response.data;
    } catch (error) {
      throw error;
    }
  },
  /**
   * Get all videos with pagination
   * @param {object} params - Filter params (order_id, order_stt, per_page, page)
   */
  async getAllVideos(params = {}) {
    try {
      const response = await api.get('/orders/videos', { params });
      return response.data;
    } catch (error) {
      throw error;
    }
  },

  /**
   * Cancel order and refund shipping cost
   * @param {number} orderId - Order ID to cancel
   * @param {string} note - Optional note for cancellation
   */
  async cancelWithShippingRefund(orderId, note = '') {
    try {
      const response = await api.post('/orders/cancel-refund-shipping', {
        order_id: orderId,
        note: note
      });
      return response.data;
    } catch (error) {
      throw error;
    }
  },

  /**
   * Seller cancel order (only for unpaid new_order)
   * @param {number} orderId - Order ID to cancel
   * @param {string} reason - Optional reason for cancellation
   */
  async sellerCancel(orderId, reason = '') {
    try {
      const response = await api.post('/orders/seller-cancel', {
        order_id: orderId,
        reason: reason
      });
      return response.data;
    } catch (error) {
      throw error;
    }
  },

  /**
   * Create Tumbler Label Ship Order
   */
  async createTumblerLabelShipOrder(orderData) {
    try {
      const response = await api.post('/orders/tumbler/label-ship', orderData);
      return response.data;
    } catch (error) {
      throw error;
    }
  },

  /**
   * Create Tumbler Seller Ship Order
   */
  async createTumblerSellerShipOrder(orderData) {
    try {
      const response = await api.post('/orders/tumbler/seller-ship', orderData);
      return response.data;
    } catch (error) {
      throw error;
    }
  },

  /**
   * Batch Remake QR - Regenerate QR codes for all items in multiple orders
   * @param {number[]} orderIds - Array of order IDs
   */
  async batchRemakeQr(orderIds) {
    try {
      const response = await api.post('/orders/batch-remake-qr', {
        order_ids: orderIds
      });
      return response.data;
    } catch (error) {
      throw error;
    }
  },

  /**
   * Batch Remake Des - Regenerate design files for all metas in multiple orders
   * @param {number[]} orderIds - Array of order IDs
   */
  async batchRemakeDes(orderIds) {
    try {
      const response = await api.post('/orders/batch-remake-des', {
        order_ids: orderIds
      });
      return response.data;
    } catch (error) {
      throw error;
    }
  },

  /**
   * Batch Recalculate Pricing - Recalculate print_cost, shipping_cost, total_cost for multiple orders
   * Use this to fix orders that were created with incorrect pricing (e.g., missing variant prices)
   * @param {number[]} orderIds - Array of order IDs
   */
  async batchRecalculatePricing(orderIds) {
    try {
      const response = await api.post('/orders/batch-recalculate-pricing', {
        order_ids: orderIds
      });
      return response.data;
    } catch (error) {
      throw error;
    }
  },

  /**
   * Batch Convert Label - Re-convert labels and update tracking_id from barcode for multiple orders
   * @param {number[]} orderIds - Array of order IDs
   */
  async batchConvertLabel(orderIds) {
    try {
      const response = await api.post('/orders/batch-convert-label', {
        order_ids: orderIds
      });
      return response.data;
    } catch (error) {
      throw error;
    }
  },

  // Admin: pay a single order immediately (runs the same PayOrderJob as the 30-min autopay)
  async payNow(orderId) {
    const response = await api.post(`/orders/${orderId}/pay`);
    return response.data;
  },

  // Duplicate an order: backend clones its data into a brand-new order (new_order / pending)
  async duplicateOrder(orderId) {
    const response = await api.post(`/orders/${orderId}/duplicate`);
    return response.data;
  },

  // CSV import: upload a filled template; backend parses + creates orders via /orders/create
  async importCsv(file) {
    const fd = new FormData();
    fd.append('file', file);
    const response = await api.post('/orders/import-csv', fd);
    return response.data;
  },

  // Progress flow — step 1: parse the CSV into order payloads (no creation yet)
  async parseImportCsv(file) {
    const fd = new FormData();
    fd.append('file', file);
    const response = await api.post('/orders/import-csv/parse', fd);
    return response.data;
  },

  // Progress flow — step 2: create one batch of orders, returns per-order results
  async importBatch(orders) {
    const response = await api.post('/orders/import-csv/batch', { orders });
    return response.data;
  },

  // Download the CSV import template (blob → trigger browser download)
  async downloadImportTemplate() {
    const res = await fetch(`${API_BASE_URL}/orders/import-template`, { credentials: 'include' });
    if (!res.ok) throw new Error('Failed to download template');
    const blob = await res.blob();
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'order_import_template.csv';
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(url);
  },

};

export default orderService;
