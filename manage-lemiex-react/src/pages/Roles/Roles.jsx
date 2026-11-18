import { useEffect, useState } from 'react';
import { Plus, Search, X } from 'lucide-react';
import { useToast } from '../../contexts/ToastContext';
import roleService from '../../services/roleService';
import PageHeader from '../../components/PageHeader/PageHeader';
import LoadingSpinner from '../../components/LoadingSpinner/LoadingSpinner';
import './Roles.css';

const emptyForm = { name: '', display_name: '', description: '' };

const Roles = () => {
    const toast = useToast();
    const [loading, setLoading] = useState(true);
    const [saving, setSaving] = useState(false);
    const [roles, setRoles] = useState([]);
    const [search, setSearch] = useState('');

    const [modalOpen, setModalOpen] = useState(false);
    const [editingRole, setEditingRole] = useState(null); // null = create mode
    const [form, setForm] = useState(emptyForm);
    const [formErrors, setFormErrors] = useState({});

    const [confirmDelete, setConfirmDelete] = useState(null); // { role, users? }

    useEffect(() => {
        fetchRoles();
    }, []);

    const fetchRoles = async (q = '') => {
        try {
            setLoading(true);
            const res = await roleService.list(q);
            if (res.status) {
                setRoles(res.data || []);
            } else {
                toast.error(res.message || 'Failed to load roles');
            }
        } catch (err) {
            console.error(err);
            toast.error('Không thể tải danh sách vai trò');
        } finally {
            setLoading(false);
        }
    };

    const handleSearch = (e) => {
        e.preventDefault();
        fetchRoles(search.trim());
    };

    const openCreate = () => {
        setEditingRole(null);
        setForm(emptyForm);
        setFormErrors({});
        setModalOpen(true);
    };

    const openEdit = (role) => {
        setEditingRole(role);
        setForm({
            name: role.name,
            display_name: role.display_name || '',
            description: role.description || '',
        });
        setFormErrors({});
        setModalOpen(true);
    };

    const closeModal = () => {
        if (saving) return;
        setModalOpen(false);
        setEditingRole(null);
        setForm(emptyForm);
        setFormErrors({});
    };

    const submitForm = async (e) => {
        e.preventDefault();
        if (saving) return;
        setFormErrors({});

        const payload = {
            name: form.name.trim(),
            display_name: form.display_name.trim() || null,
            description: form.description.trim() || null,
        };

        if (!payload.name) {
            setFormErrors({ name: ['Name is required'] });
            return;
        }

        try {
            setSaving(true);
            const res = editingRole
                ? await roleService.update(editingRole.id, payload)
                : await roleService.create(payload);

            if (res.status) {
                toast.success(res.message || (editingRole ? 'Role updated' : 'Role created'));
                closeModal();
                fetchRoles(search.trim());
            } else {
                if (res.errors) setFormErrors(res.errors);
                toast.error(res.message || 'Operation failed');
            }
        } catch (err) {
            const apiErrors = err?.response?.data?.errors;
            if (apiErrors) setFormErrors(apiErrors);
            toast.error(err?.response?.data?.message || 'Operation failed');
        } finally {
            setSaving(false);
        }
    };

    const requestDelete = async (role) => {
        try {
            // Pre-fetch users assigned to this role so we can show a useful confirmation
            const res = await roleService.users(role.id);
            const users = res.status ? (res.data?.users || []) : [];
            setConfirmDelete({ role, users });
        } catch {
            setConfirmDelete({ role, users: [] });
        }
    };

    const confirmDeleteRole = async () => {
        if (!confirmDelete) return;
        try {
            setSaving(true);
            const res = await roleService.remove(confirmDelete.role.id);
            if (res.status) {
                toast.success(res.message || 'Role deleted');
                setConfirmDelete(null);
                fetchRoles(search.trim());
            } else {
                toast.error(res.message || 'Cannot delete role');
            }
        } catch (err) {
            toast.error(err?.response?.data?.message || 'Cannot delete role');
        } finally {
            setSaving(false);
        }
    };

    return (
        <div className="page-container roles-page">
            <PageHeader
                title="Quản lý vai trò"
                subtitle="Tạo, sửa và xóa vai trò. Vai trò hệ thống được bảo vệ."
            />

            <div className="roles-toolbar">
                <form className="roles-search" onSubmit={handleSearch}>
                    <Search size={18} />
                    <input
                        type="text"
                        placeholder="Tìm theo tên, tên hiển thị hoặc mô tả..."
                        value={search}
                        onChange={(e) => setSearch(e.target.value)}
                    />
                    {search && (
                        <button
                            type="button"
                            className="roles-search__clear"
                            onClick={() => { setSearch(''); fetchRoles(''); }}
                        ><X size={16} /></button>
                    )}
                </form>

                <button type="button" className="btn-primary roles-create" onClick={openCreate}>
                    <Plus size={18} />
                    Thêm vai trò
                </button>
            </div>

            {loading ? (
                <div className="roles-loading"><LoadingSpinner /></div>
            ) : roles.length === 0 ? (
                <div className="roles-empty">
                    No roles found{search ? ` for "${search}"` : ''}.
                </div>
            ) : (
                <div className="roles-grid">
                    {roles.map(role => (
                        <div key={role.id} className={`role-card${!role.removable ? ' role-card--system' : ''}`}>
                            <div className="role-card__head">
                                <div className="role-card__title">
                                    <h3>{role.display_name || role.name}</h3>
                                    <code className="role-card__slug">{role.name}</code>
                                </div>
                                {!role.removable && (
                                    <span className="role-card__badge" title="Vai trò hệ thống — không thể xóa hoặc đổi tên">Hệ thống</span>
                                )}
                            </div>

                            {role.description && (
                                <p className="role-card__desc">{role.description}</p>
                            )}

                            <div className="role-card__stats">
                                <div className="role-stat">
                                    <span className="role-stat__value">{role.users_count ?? 0}</span>
                                    <span className="role-stat__label">user{role.users_count === 1 ? '' : 's'}</span>
                                </div>
                                <div className="role-stat">
                                    <span className="role-stat__value">{role.permissions_count ?? 0}</span>
                                    <span className="role-stat__label">permission{role.permissions_count === 1 ? '' : 's'}</span>
                                </div>
                            </div>

                            <div className="role-card__actions">
                                <button
                                    type="button"
                                    className="role-action role-action--edit"
                                    onClick={() => openEdit(role)}
                                >
                                    Sửa
                                </button>
                                <button
                                    type="button"
                                    className="role-action role-action--delete"
                                    onClick={() => requestDelete(role)}
                                    disabled={!role.removable}
                                    title={!role.removable ? 'System role cannot be deleted' : undefined}
                                >
                                    Xóa
                                </button>
                            </div>
                        </div>
                    ))}
                </div>
            )}

            {/* Create / Edit Modal */}
            {modalOpen && (
                <div className="role-modal-backdrop" onClick={closeModal}>
                    <div className="role-modal" onClick={e => e.stopPropagation()}>
                        <div className="role-modal__head">
                            <h2>{editingRole ? `Edit role: ${editingRole.display_name || editingRole.name}` : 'Create new role'}</h2>
                            <button type="button" className="role-modal__close" onClick={closeModal} aria-label="Đóng"><X size={18} /></button>
                        </div>

                        <form onSubmit={submitForm} className="role-form">
                            <div className="role-field">
                                <label>
                                    Tên (slug) <span className="required">*</span>
                                </label>
                                <input
                                    type="text"
                                    value={form.name}
                                    onChange={(e) => setForm({ ...form, name: e.target.value })}
                                    placeholder="Ví dụ: Nhân viên thêu"
                                    disabled={editingRole && !editingRole.removable}
                                />
                                {editingRole && !editingRole.removable && (
                                    <small className="role-field__hint">
                                        Tên vai trò hệ thống bị khóa vì việc kiểm tra quyền phụ thuộc vào tên này.
                                    </small>
                                )}
                                {formErrors.name && (
                                    <div className="role-field__error">{formErrors.name[0]}</div>
                                )}
                            </div>

                            <div className="role-field">
                                <label>Tên hiển thị</label>
                                <input
                                    type="text"
                                    value={form.display_name}
                                    onChange={(e) => setForm({ ...form, display_name: e.target.value })}
                                    placeholder="Tên dễ đọc hiển thị trên giao diện"
                                />
                                {formErrors.display_name && (
                                    <div className="role-field__error">{formErrors.display_name[0]}</div>
                                )}
                            </div>

                            <div className="role-field">
                                <label>Mô tả</label>
                                <textarea
                                    value={form.description}
                                    onChange={(e) => setForm({ ...form, description: e.target.value })}
                                    rows={3}
                                    placeholder="Vai trò này thực hiện công việc gì?"
                                />
                                {formErrors.description && (
                                    <div className="role-field__error">{formErrors.description[0]}</div>
                                )}
                            </div>

                            <div className="role-modal__actions">
                                <button type="button" className="btn-secondary" onClick={closeModal} disabled={saving}>
                                    Hủy
                                </button>
                                <button type="submit" className="btn-primary" disabled={saving}>
                                    {saving ? 'Saving…' : editingRole ? 'Save changes' : 'Create role'}
                                </button>
                            </div>
                        </form>
                    </div>
                </div>
            )}

            {/* Delete Confirmation */}
            {confirmDelete && (
                <div className="role-modal-backdrop" onClick={() => !saving && setConfirmDelete(null)}>
                    <div className="role-modal role-modal--confirm" onClick={e => e.stopPropagation()}>
                        <div className="role-modal__head">
                            <h2>Xóa vai trò</h2>
                            <button type="button" className="role-modal__close" onClick={() => !saving && setConfirmDelete(null)}><X size={18} /></button>
                        </div>

                        <div className="role-modal__body">
                            <p>
                                Xóa vai trò <strong>{confirmDelete.role.display_name || confirmDelete.role.name}</strong>?
                                This cannot be undone.
                            </p>
                            {confirmDelete.users.length > 0 ? (
                                <div className="role-confirm-block role-confirm-block--blocked">
                                    <strong>{confirmDelete.users.length} user(s)</strong> are still assigned to this role.
                                    Reassign them before deleting:
                                    <ul>
                                        {confirmDelete.users.slice(0, 10).map(u => (
                                            <li key={u.id}>{u.username} <span className="muted">({u.email})</span></li>
                                        ))}
                                        {confirmDelete.users.length > 10 && (
                                            <li className="muted">…and {confirmDelete.users.length - 10} more</li>
                                        )}
                                    </ul>
                                </div>
                            ) : (
                                <div className="role-confirm-block role-confirm-block--ok">
                                    Không có người dùng nào được gán vai trò này.
                                </div>
                            )}
                        </div>

                        <div className="role-modal__actions">
                            <button type="button" className="btn-secondary" onClick={() => setConfirmDelete(null)} disabled={saving}>
                                Hủy
                            </button>
                            <button
                                type="button"
                                className="btn-danger"
                                onClick={confirmDeleteRole}
                                disabled={saving || confirmDelete.users.length > 0}
                            >
                                {saving ? 'Deleting…' : 'Delete'}
                            </button>
                        </div>
                    </div>
                </div>
            )}
        </div>
    );
};

export default Roles;
