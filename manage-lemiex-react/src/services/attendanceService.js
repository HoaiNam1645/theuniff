import api from '../config/api';

const attendanceService = {
    /**
     * Get attendance list with filters
     * @param {object} params
     */
    async getAttendances(params = {}) {
        const response = await api.get('/attendances', { params });
        return response.data;
    },

    /**
     * Import attendance file
     * @param {File} file
     */
    async importAttendance(file) {
        const formData = new FormData();
        formData.append('file', file);

        const response = await api.post('/attendances/import', formData);
        return response.data;
    },

    /**
     * Get attendance logs for a specific user (paginated)
     * @param {string} userId - User ID
     * @param {object} params - { page, per_page, month, date, week }
     */
    async getUserLogs(userId, params = {}) {
        const response = await api.get(`/attendances/logs/${userId}`, { params });
        return response.data;
    },

    /**
     * Complete missing check-in/check-out for a work date
     * @param {string} userId
     * @param {object} payload
     */
    async completeMissingLog(userId, payload) {
        const response = await api.post(`/attendances/logs/${userId}/complete`, payload);
        return response.data;
    },
};

export default attendanceService;
