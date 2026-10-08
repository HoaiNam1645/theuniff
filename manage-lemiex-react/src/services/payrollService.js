import api from '../config/api';

const payrollService = {
    // --- SALARY TIERS ---
    async getTiers() {
        const response = await api.get('/payroll/tiers');
        return response.data;
    },

    async createTier(data) {
        const response = await api.post('/payroll/tiers', data);
        return response.data;
    },

    async updateTier(id, data) {
        const response = await api.put(`/payroll/tiers/${id}`, data);
        return response.data;
    },

    async deleteTier(id) {
        const response = await api.delete(`/payroll/tiers/${id}`);
        return response.data;
    },

    // --- EMPLOYEE SALARY ---
    async getSalaryHistory(employeeId) {
        const response = await api.get(`/payroll/employees/${employeeId}/salary-history`);
        return response.data;
    },

    async getCurrentSalary(employeeId) {
        const response = await api.get(`/payroll/employees/${employeeId}/current-salary`);
        return response.data;
    },

    async getSalaryLog(employeeId) {
        const response = await api.get(`/payroll/employees/${employeeId}/salary-log`);
        return response.data;
    },

    async createSalary(employeeId, data) {
        const response = await api.post(`/payroll/employees/${employeeId}/salary`, data);
        return response.data;
    },

    async updateSalary(employeeId, data) {
        const response = await api.put(`/payroll/employees/${employeeId}/salary`, data);
        return response.data;
    },

    // --- ADJUSTMENTS ---
    async getAdjustments(params = {}) {
        const response = await api.get('/payroll/adjustments', { params });
        return response.data;
    },

    async createAdjustment(data) {
        const response = await api.post('/payroll/adjustments', data);
        return response.data;
    },

    async updateAdjustment(id, data) {
        const response = await api.put(`/payroll/adjustments/${id}`, data);
        return response.data;
    },

    async deleteAdjustment(id) {
        const response = await api.delete(`/payroll/adjustments/${id}`);
        return response.data;
    },

    // --- PAYROLL REPORT ---
    async getPayrollReport(arg1, employeeId = null) {
        let params = {};
        if (typeof arg1 === 'object' && arg1 !== null) {
            params = arg1;
        } else {
            params = { month: arg1 };
            if (employeeId) params.employee_id = employeeId;
        }
        const response = await api.get('/payroll/report', { params });
        return response.data;
    },

    // --- NET SALARY ---
    async updateNetSalary(data) {
        const response = await api.post('/payroll/net-salary', data);
        return response.data;
    },
};

export default payrollService;
