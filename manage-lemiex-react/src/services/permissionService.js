import { API_BASE_URL } from '../config/api';

/**
 * Permission Service - Handle permission and role-permission APIs
 */
class PermissionService {
    /**
     * Get all permissions
     */
    async getAll() {
        try {
            const token = localStorage.getItem('token');
            const response = await fetch(`${API_BASE_URL}/permissions`, {
                method: 'GET',
                headers: {
                    'Content-Type': 'application/json',
                    'Accept': 'application/json',
                    'Authorization': `Bearer ${token}`,
                },
                credentials: 'include',
            });

            const data = await response.json();
            return data;
        } catch (error) {
            console.error('Failed to get permissions:', error);
            throw error;
        }
    }

    /**
     * Get permission matrix - roles with their permissions
     */
    async getMatrix() {
        try {
            const token = localStorage.getItem('token');
            const response = await fetch(`${API_BASE_URL}/permissions/matrix`, {
                method: 'GET',
                headers: {
                    'Content-Type': 'application/json',
                    'Accept': 'application/json',
                    'Authorization': `Bearer ${token}`,
                },
                credentials: 'include',
            });

            const data = await response.json();
            return data;
        } catch (error) {
            console.error('Failed to get permission matrix:', error);
            throw error;
        }
    }

    /**
     * Update permissions for a role
     */
    async updateRolePermissions(roleId, permissionIds) {
        try {
            const token = localStorage.getItem('token');
            const response = await fetch(`${API_BASE_URL}/permissions/roles/${roleId}`, {
                method: 'PUT',
                headers: {
                    'Content-Type': 'application/json',
                    'Accept': 'application/json',
                    'Authorization': `Bearer ${token}`,
                },
                credentials: 'include',
                body: JSON.stringify({ permissions: permissionIds }),
            });

            const data = await response.json();
            return data;
        } catch (error) {
            console.error('Failed to update role permissions:', error);
            throw error;
        }
    }

    /**
     * Seed permissions from API routes
     */
    async seedPermissions() {
        try {
            const token = localStorage.getItem('token');
            const response = await fetch(`${API_BASE_URL}/permissions/seed`, {
                method: 'POST',
                headers: {
                    'Content-Type': 'application/json',
                    'Accept': 'application/json',
                    'Authorization': `Bearer ${token}`,
                },
                credentials: 'include',
            });

            const data = await response.json();
            return data;
        } catch (error) {
            console.error('Failed to seed permissions:', error);
            throw error;
        }
    }

    /**
     * Create a new permission
     */
    async create(permission) {
        try {
            const token = localStorage.getItem('token');
            const response = await fetch(`${API_BASE_URL}/permissions`, {
                method: 'POST',
                headers: {
                    'Content-Type': 'application/json',
                    'Accept': 'application/json',
                    'Authorization': `Bearer ${token}`,
                },
                credentials: 'include',
                body: JSON.stringify(permission),
            });

            const data = await response.json();
            return data;
        } catch (error) {
            console.error('Failed to create permission:', error);
            throw error;
        }
    }

    /**
     * Delete a permission
     */
    async delete(id) {
        try {
            const token = localStorage.getItem('token');
            const response = await fetch(`${API_BASE_URL}/permissions/${id}`, {
                method: 'DELETE',
                headers: {
                    'Content-Type': 'application/json',
                    'Accept': 'application/json',
                    'Authorization': `Bearer ${token}`,
                },
                credentials: 'include',
            });

            const data = await response.json();
            return data;
        } catch (error) {
            console.error('Failed to delete permission:', error);
            throw error;
        }
    }
}

export default new PermissionService();
