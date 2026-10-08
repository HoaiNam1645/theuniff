import api from '../config/api';

const roleService = {
    list: async (search = '') => {
        const params = search ? { search } : undefined;
        const response = await api.get('/roles', { params });
        return response.data;
    },

    get: async (id) => {
        const response = await api.get(`/roles/${id}`);
        return response.data;
    },

    create: async (payload) => {
        const response = await api.post('/roles', payload);
        return response.data;
    },

    update: async (id, payload) => {
        const response = await api.put(`/roles/${id}`, payload);
        return response.data;
    },

    remove: async (id) => {
        const response = await api.delete(`/roles/${id}`);
        return response.data;
    },

    users: async (id) => {
        const response = await api.get(`/roles/${id}/users`);
        return response.data;
    },
};

export default roleService;
