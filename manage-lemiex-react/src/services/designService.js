import api from '../config/api';

const designService = {
  // List order items (one row per item) with order_id, mockup and the 4 sides' design files.
  // Supports separate filters: order_id, ref_id.
  async list(params = {}) {
    // Drop empty/undefined values so we never send ?ref_id=undefined
    const clean = {};
    Object.entries(params).forEach(([k, v]) => {
      if (v !== undefined && v !== null && v !== '') clean[k] = v;
    });
    const response = await api.get('/designs', { params: clean });
    return response.data;
  },

  // Upload/replace the design file for one side of an order item (accepts any format)
  async upload(itemId, side, file) {
    const fd = new FormData();
    fd.append('item_id', itemId);
    fd.append('side', side);
    fd.append('file', file);
    const response = await api.post('/designs/upload', fd);
    return response.data;
  },

  // Remove a side's design file
  async deleteFile(designItemId) {
    const response = await api.delete(`/designs/file/${designItemId}`);
    return response.data;
  },
};

export default designService;
