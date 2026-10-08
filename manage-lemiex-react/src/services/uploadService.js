import api from '../config/api';

/**
 * Upload service for handling file uploads
 */
const uploadService = {
    /**
     * Upload a file (mockup image or design file)
     * @param {File} file - The file to upload
     * @param {string} type - Type of file: 'mockup' or 'design'
     * @param {number|null} orderId - Optional order ID for organizing files
     * @returns {Promise<{success: boolean, data: {url: string, filename: string}}>}
     */
    uploadFile: async (file, type = 'mockup', orderId = null) => {
        const formData = new FormData();
        formData.append('file', file);
        formData.append('type', type);
        if (orderId) {
            formData.append('order_id', orderId);
        }

        const response = await api.post('/orders/upload/file', formData);
        return response.data;
    },
};

export default uploadService;
