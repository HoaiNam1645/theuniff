import { useState, useEffect } from 'react';
import { ChevronRight, RefreshCw } from 'lucide-react';
import { useToast } from '../../contexts/ToastContext';
import permissionService from '../../services/permissionService';
import PageHeader from '../../components/PageHeader/PageHeader';
import LoadingSpinner from '../../components/LoadingSpinner/LoadingSpinner';
import './Permissions.css';

const Permissions = () => {
    const toast = useToast();
    const [loading, setLoading] = useState(true);
    const [saving, setSaving] = useState(false);
    const [roles, setRoles] = useState([]);
    const [permissions, setPermissions] = useState([]);
    const [grouped, setGrouped] = useState({});
    const [matrix, setMatrix] = useState({}); // { roleId: [permissionIds] }
    const [expandedGroups, setExpandedGroups] = useState({});

    useEffect(() => {
        loadData();
    }, []);

    const loadData = async () => {
        try {
            setLoading(true);
            const response = await permissionService.getMatrix();

            if (response.status && response.data) {
                setRoles(response.data.roles || []);
                setPermissions(response.data.permissions || []);
                setGrouped(response.data.grouped || {});

                // Build matrix from response
                const newMatrix = {};
                Object.entries(response.data.matrix || {}).forEach(([roleId, data]) => {
                    newMatrix[roleId] = data.permissions || [];
                });
                setMatrix(newMatrix);

                // Expand all groups by default
                const expanded = {};
                Object.keys(response.data.grouped || {}).forEach(group => {
                    expanded[group] = true;
                });
                setExpandedGroups(expanded);
            }
        } catch (error) {
            toast.error('Failed to load permissions data');
            console.error(error);
        } finally {
            setLoading(false);
        }
    };

    const toggleGroup = (group) => {
        setExpandedGroups(prev => ({
            ...prev,
            [group]: !prev[group]
        }));
    };

    const hasPermission = (roleId, permissionId) => {
        return matrix[roleId]?.includes(permissionId) || false;
    };

    const togglePermission = (roleId, permissionId) => {
        setMatrix(prev => {
            const current = prev[roleId] || [];
            const newPermissions = current.includes(permissionId)
                ? current.filter(id => id !== permissionId)
                : [...current, permissionId];

            return {
                ...prev,
                [roleId]: newPermissions
            };
        });
    };

    const toggleAllInGroup = (roleId, groupPermissions, checked) => {
        setMatrix(prev => {
            const current = prev[roleId] || [];
            const groupIds = groupPermissions.map(p => p.id);

            let newPermissions;
            if (checked) {
                // Add all group permissions
                newPermissions = [...new Set([...current, ...groupIds])];
            } else {
                // Remove all group permissions
                newPermissions = current.filter(id => !groupIds.includes(id));
            }

            return {
                ...prev,
                [roleId]: newPermissions
            };
        });
    };

    const isAllInGroupChecked = (roleId, groupPermissions) => {
        const current = matrix[roleId] || [];
        return groupPermissions.every(p => current.includes(p.id));
    };

    const isSomeInGroupChecked = (roleId, groupPermissions) => {
        const current = matrix[roleId] || [];
        return groupPermissions.some(p => current.includes(p.id)) &&
            !groupPermissions.every(p => current.includes(p.id));
    };

    const savePermissions = async (roleId) => {
        try {
            setSaving(true);
            const response = await permissionService.updateRolePermissions(
                roleId,
                matrix[roleId] || []
            );

            if (response.status) {
                toast.success('Permissions saved successfully');
            } else {
                toast.error(response.message || 'Failed to save permissions');
            }
        } catch (error) {
            toast.error('Failed to save permissions');
            console.error(error);
        } finally {
            setSaving(false);
        }
    };

    const seedPermissions = async () => {
        try {
            setSaving(true);
            const response = await permissionService.seedPermissions();

            if (response.status) {
                toast.success(`Created ${response.data.created} new permissions`);
                loadData(); // Reload data
            } else {
                toast.error(response.message || 'Failed to create permissions');
            }
        } catch (error) {
            toast.error('Failed to create permissions');
            console.error(error);
        } finally {
            setSaving(false);
        }
    };

    const isAdminRole = (role) => role?.name === 'Admin' || role?.name === 'HR';

    if (loading) {
        return (
            <div className="permissions-page">
                <PageHeader
                    title="Permissions"
                    subtitle="Manage role-based access control"
                />
                <div className="loading-container">
                    <LoadingSpinner />
                </div>
            </div>
        );
    }

    return (
        <div className="permissions-page">
            <PageHeader
                title="Permissions"
                subtitle={`${permissions.length} permissions | ${roles.length} roles`}
            >
                <div className="header-actions">
                    <button
                        className="btn btn-secondary"
                        onClick={seedPermissions}
                        disabled={saving}
                    >
                        <RefreshCw size={18} />
                        Sync Permissions
                    </button>
                </div>
            </PageHeader>

            <div className="permissions-container">
                {/* Matrix Header - Role Names */}
                <div className="permissions-matrix">
                    <div className="matrix-header">
                        <div className="permission-name-col">Permission</div>
                        {roles.map(role => (
                            <div key={role.id} className="role-col">
                                <span className="role-name">{role.display_name || role.name}</span>
                                <button
                                    className="btn-save-role"
                                    onClick={() => savePermissions(role.id)}
                                    disabled={saving || isAdminRole(role)}
                                    title={isAdminRole(role) ? 'Admin has all permissions' : 'Save permissions'}
                                >
                                    {saving ? '...' : 'Save'}
                                </button>
                            </div>
                        ))}
                    </div>

                    {/* Permission Groups */}
                    <div className="matrix-body">
                        {Object.entries(grouped).map(([group, groupPermissions]) => (
                            <div key={group} className="permission-group">
                                {/* Group Header */}
                                <div
                                    className="group-header"
                                    onClick={() => toggleGroup(group)}
                                >
                                    <div className="group-title">
                                        <ChevronRight
                                            className={`expand-icon ${expandedGroups[group] ? 'expanded' : ''}`}
                                            size={18}
                                        />
                                        <span>{group || 'Other'}</span>
                                        <span className="group-count">({groupPermissions.length})</span>
                                    </div>

                                    {/* Select all for each role in group */}
                                    {roles.map(role => (
                                        <div key={role.id} className="role-col group-checkbox">
                                            <input
                                                type="checkbox"
                                                checked={isAllInGroupChecked(role.id, groupPermissions)}
                                                ref={el => {
                                                    if (el) {
                                                        el.indeterminate = isSomeInGroupChecked(role.id, groupPermissions);
                                                    }
                                                }}
                                                onChange={(e) => {
                                                    e.stopPropagation();
                                                    toggleAllInGroup(role.id, groupPermissions, e.target.checked);
                                                }}
                                                disabled={isAdminRole(role)}
                                                title={isAdminRole(role) ? 'Admin has all permissions' : 'Select all in group'}
                                            />
                                        </div>
                                    ))}
                                </div>

                                {/* Group Permissions */}
                                {expandedGroups[group] && (
                                    <div className="group-permissions">
                                        {groupPermissions.map(permission => (
                                            <div key={permission.id} className="permission-row">
                                                <div className="permission-name-col">
                                                    <span className="permission-display-name">
                                                        {permission.display_name}
                                                    </span>
                                                    <span className="permission-name-code">
                                                        {permission.name}
                                                    </span>
                                                </div>

                                                {roles.map(role => (
                                                    <div key={role.id} className="role-col">
                                                        <input
                                                            type="checkbox"
                                                            checked={isAdminRole(role) || hasPermission(role.id, permission.id)}
                                                            onChange={() => togglePermission(role.id, permission.id)}
                                                            disabled={isAdminRole(role)}
                                                            className="permission-checkbox"
                                                        />
                                                    </div>
                                                ))}
                                            </div>
                                        ))}
                                    </div>
                                )}
                            </div>
                        ))}
                    </div>
                </div>

                {/* Legend */}
                <div className="permissions-legend">
                <div className="legend-item">
                        <input type="checkbox" checked disabled className="legend-checkbox" />
                        <span>Admin/HR has full access (read-only)</span>
                    </div>
                    <div className="legend-item">
                        <input type="checkbox" checked readOnly className="legend-checkbox" />
                        <span>Has Permission</span>
                    </div>
                    <div className="legend-item">
                        <input type="checkbox" readOnly className="legend-checkbox" />
                        <span>No Permission</span>
                    </div>
                </div>
            </div>
        </div>
    );
};

export default Permissions;
