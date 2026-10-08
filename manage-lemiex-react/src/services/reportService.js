import api from '../config/api';

const reportService = {
    getStaffReport: async (params) => {
        try {
            const response = await api.get('/reports/staff', { params });
            return response.data;
        } catch (error) {
            console.error('Error fetching staff report:', error);
            throw error;
        }
    },

    getStaffList: async (role) => {
        try {
            const params = role ? { role } : undefined;
            const response = await api.get('/reports/staff-list', { params });
            return response.data;
        } catch (error) {
            console.error('Error fetching staff list:', error);
            throw error;
        }
    },

    getWorkflowRoles: async () => {
        try {
            const response = await api.get('/reports/workflow-roles');
            return response.data;
        } catch (error) {
            console.error('Error fetching workflow roles:', error);
            throw error;
        }
    }
};

export default reportService;
