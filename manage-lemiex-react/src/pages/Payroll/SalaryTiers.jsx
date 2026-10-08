import { useState, useEffect } from 'react';
import { useTranslation } from 'react-i18next';
import { useToast } from '../../contexts/ToastContext';
import payrollService from '../../services/payrollService';
import PageHeader from '../../components/PageHeader/PageHeader';
import DataTable from '../../components/DataTable/DataTable';
import LoadingSpinner from '../../components/LoadingSpinner/LoadingSpinner';
import Modal from '../../components/Modal/Modal';
import './Payroll.css';

const SalaryTiers = () => {
    const { t } = useTranslation();
    const toast = useToast();

    const [loading, setLoading] = useState(true);
    const [tiers, setTiers] = useState([]);

    // Modals
    const [showCreateModal, setShowCreateModal] = useState(false);
    const [showEditModal, setShowEditModal] = useState(false);
    const [showDeleteModal, setShowDeleteModal] = useState(false);

    const [selectedTier, setSelectedTier] = useState(null);
    const [saving, setSaving] = useState(false);

    const [formData, setFormData] = useState({
        name: '',
        hourly_rate: '',
        currency: 'USD',
        description: ''
    });

    useEffect(() => {
        loadTiers();
    }, []);

    const loadTiers = async () => {
        try {
            setLoading(true);
            const response = await payrollService.getTiers();
            if (response.status) {
                setTiers(response.data || []);
            }
        } catch (error) {
            console.error('Failed to load tiers:', error);
            toast.error(t('payroll.messages.failedLoadTiers'));
        } finally {
            setLoading(false);
        }
    };

    const resetForm = () => {
        setFormData({ name: '', hourly_rate: '', currency: 'USD', description: '' });
    };

    const openCreateModal = () => {
        resetForm();
        setShowCreateModal(true);
    };

    const openEditModal = (tier) => {
        setSelectedTier(tier);
        setFormData({
            name: tier.name,
            hourly_rate: tier.hourly_rate,
            currency: tier.currency || 'USD',
            description: tier.description || ''
        });
        setShowEditModal(true);
    };

    const openDeleteModal = (tier) => {
        setSelectedTier(tier);
        setShowDeleteModal(true);
    };

    const handleCreate = async (e) => {
        e.preventDefault();

        if (!formData.name || !formData.hourly_rate) {
            toast.error(t('payroll.messages.fillTypeAmount'));
            return;
        }

        try {
            setSaving(true);
            const response = await payrollService.createTier({
                name: formData.name,
                hourly_rate: parseFloat(formData.hourly_rate),
                currency: formData.currency,
                description: formData.description
            });

            if (response.status) {
                toast.success(t('payroll.messages.tierCreated'));
                setShowCreateModal(false);
                resetForm();
                loadTiers();
            }
        } catch (error) {
            toast.error(t('payroll.messages.failedCreateTier'));
        } finally {
            setSaving(false);
        }
    };

    const handleUpdate = async (e) => {
        e.preventDefault();

        if (!formData.name || !formData.hourly_rate) {
            toast.error(t('payroll.messages.fillTypeAmount'));
            return;
        }

        try {
            setSaving(true);
            const response = await payrollService.updateTier(selectedTier.id, {
                name: formData.name,
                hourly_rate: parseFloat(formData.hourly_rate),
                currency: formData.currency,
                description: formData.description
            });

            if (response.status) {
                toast.success(t('payroll.messages.tierUpdated'));
                setShowEditModal(false);
                resetForm();
                loadTiers();
            }
        } catch (error) {
            toast.error(t('payroll.messages.failedUpdateTier'));
        } finally {
            setSaving(false);
        }
    };

    const handleDelete = async () => {
        try {
            setSaving(true);
            const response = await payrollService.deleteTier(selectedTier.id);

            if (response.status) {
                toast.success(t('payroll.messages.tierDeleted'));
                setShowDeleteModal(false);
                loadTiers();
            }
        } catch (error) {
            toast.error(t('payroll.messages.failedDeleteTier'));
        } finally {
            setSaving(false);
        }
    };

    const columns = [
        {
            header: 'ID',
            field: 'id',
            width: '80px',
            align: 'center'
        },
        {
            header: t('payroll.tiers.tierName'),
            field: 'name',
            width: '200px',
            render: (row) => <strong>{row.name}</strong>
        },
        {
            header: t('payroll.tiers.hourlyRate'),
            field: 'hourly_rate',
            width: '150px',
            align: 'center',
            render: (row) => (
                <span className="tier-rate-badge">
                    ${parseFloat(row.hourly_rate).toFixed(2)}/hr
                </span>
            )
        },
        {
            header: t('payroll.tiers.currency'),
            field: 'currency',
            width: '100px',
            align: 'center',
            render: (row) => <span className="badge badge-info">{row.currency || 'USD'}</span>
        },
        {
            header: t('payroll.tiers.description'),
            field: 'description',
            width: 'auto',
            render: (row) => <span className="text-muted">{row.description || '-'}</span>
        },
        {
            header: t('payroll.actions'),
            field: 'actions',
            width: '180px',
            align: 'center',
            render: (row) => (
                <div className="action-buttons">
                    <button
                        className="btn-action btn-edit"
                        onClick={() => openEditModal(row)}
                    >
                        {t('payroll.edit')}
                    </button>
                    <button
                        className="btn-action btn-delete"
                        onClick={() => openDeleteModal(row)}
                    >
                        {t('common.delete')}
                    </button>
                </div>
            )
        }
    ];

    return (
        <div className="page-container payroll-page">
            <PageHeader
                title={t('payroll.tiersTitle')}
                subtitle={t('payroll.tiersSubtitle')}
            >
                <div className="header-actions">
                    <button
                        className="header-btn primary"
                        onClick={openCreateModal}
                    >
                        {t('payroll.tiers.createTier')}
                    </button>
                </div>
            </PageHeader>

            <div className="page-content">
                {loading ? (
                    <LoadingSpinner />
                ) : (
                    <DataTable
                        columns={columns}
                        data={tiers}
                        loading={loading}
                        emptyMessage={t('payroll.tiers.noTiers')}
                    />
                )}
            </div>

            {/* Create Modal */}
            {showCreateModal && (
                <Modal
                    title={t('payroll.tiers.createModal.title')}
                    onClose={() => setShowCreateModal(false)}
                >
                    <form onSubmit={handleCreate}>
                        <div className="form-group">
                            <label>{t('payroll.tiers.tierName')} *</label>
                            <input
                                type="text"
                                className="form-control"
                                placeholder={t('payroll.tiers.createModal.namePlaceholder')}
                                value={formData.name}
                                onChange={(e) => setFormData({ ...formData, name: e.target.value })}
                                autoFocus
                            />
                        </div>

                        <div className="form-group">
                            <label>{t('payroll.tiers.hourlyRate')} ($) *</label>
                            <input
                                type="number"
                                step="0.01"
                                className="form-control"
                                placeholder={t('payroll.tiers.createModal.ratePlaceholder')}
                                value={formData.hourly_rate}
                                onChange={(e) => setFormData({ ...formData, hourly_rate: e.target.value })}
                            />
                        </div>

                        <div className="form-group">
                            <label>{t('payroll.tiers.currency')}</label>
                            <select
                                className="form-control"
                                value={formData.currency}
                                onChange={(e) => setFormData({ ...formData, currency: e.target.value })}
                            >
                                <option value="USD">USD ($)</option>
                                <option value="VND">VND (₫)</option>
                                <option value="EUR">EUR (€)</option>
                            </select>
                        </div>

                        <div className="form-group">
                            <label>{t('payroll.tiers.description')}</label>
                            <textarea
                                className="form-control"
                                rows="2"
                                placeholder={t('payroll.tiers.createModal.descriptionPlaceholder')}
                                value={formData.description}
                                onChange={(e) => setFormData({ ...formData, description: e.target.value })}
                            />
                        </div>
                        <div className="modal-actions">
                            <button
                                type="button"
                                className="btn btn-secondary"
                                onClick={() => setShowCreateModal(false)}
                            >
                                {t('common.cancel')}
                            </button>
                            <button
                                type="submit"
                                className="btn btn-primary"
                                disabled={saving}
                            >
                                {saving ? t('payroll.tiers.createModal.creating') : t('payroll.tiers.createModal.createBtn')}
                            </button>
                        </div>
                    </form>
                </Modal>
            )}

            {/* Edit Modal */}
            {showEditModal && (
                <Modal
                    title={`${t('payroll.tiers.editModal.title')}: ${selectedTier?.name}`}
                    onClose={() => setShowEditModal(false)}
                >
                    <form onSubmit={handleUpdate}>
                        <div className="form-group">
                            <label>{t('payroll.tiers.tierName')} *</label>
                            <input
                                type="text"
                                className="form-control"
                                placeholder={t('payroll.tiers.createModal.namePlaceholder')}
                                value={formData.name}
                                onChange={(e) => setFormData({ ...formData, name: e.target.value })}
                            />
                        </div>

                        <div className="form-group">
                            <label>{t('payroll.tiers.hourlyRate')} ($) *</label>
                            <input
                                type="number"
                                step="0.01"
                                className="form-control"
                                placeholder={t('payroll.tiers.createModal.ratePlaceholder')}
                                value={formData.hourly_rate}
                                onChange={(e) => setFormData({ ...formData, hourly_rate: e.target.value })}
                            />
                        </div>

                        <div className="form-group">
                            <label>{t('payroll.tiers.currency')}</label>
                            <select
                                className="form-control"
                                value={formData.currency}
                                onChange={(e) => setFormData({ ...formData, currency: e.target.value })}
                            >
                                <option value="USD">USD ($)</option>
                                <option value="VND">VND (₫)</option>
                                <option value="EUR">EUR (€)</option>
                            </select>
                        </div>

                        <div className="form-group">
                            <label>{t('payroll.tiers.description')}</label>
                            <textarea
                                className="form-control"
                                rows="2"
                                placeholder={t('payroll.tiers.createModal.descriptionPlaceholder')}
                                value={formData.description}
                                onChange={(e) => setFormData({ ...formData, description: e.target.value })}
                            />
                        </div>
                        <div className="modal-actions">
                            <button
                                type="button"
                                className="btn btn-secondary"
                                onClick={() => setShowEditModal(false)}
                            >
                                {t('common.cancel')}
                            </button>
                            <button
                                type="submit"
                                className="btn btn-primary"
                                disabled={saving}
                            >
                                {saving ? t('payroll.tiers.editModal.saving') : t('payroll.tiers.editModal.saveBtn')}
                            </button>
                        </div>
                    </form>
                </Modal>
            )}

            {/* Delete Confirmation Modal */}
            {showDeleteModal && (
                <Modal
                    title={t('payroll.tiers.deleteModal.title')}
                    onClose={() => setShowDeleteModal(false)}
                    size="small"
                >
                    <div className="confirm-message">
                        {t('payroll.tiers.deleteModal.confirmMessage')} <strong>"{selectedTier?.name}"</strong>?
                        <br />
                        <small className="text-muted">{t('payroll.tiers.deleteModal.cannotUndo')}</small>
                    </div>
                    <div className="modal-actions">
                        <button
                            type="button"
                            className="btn btn-secondary"
                            onClick={() => setShowDeleteModal(false)}
                        >
                            {t('common.cancel')}
                        </button>
                        <button
                            type="button"
                            className="btn btn-danger"
                            onClick={handleDelete}
                            disabled={saving}
                        >
                            {saving ? t('payroll.tiers.deleteModal.deleting') : t('common.delete')}
                        </button>
                    </div>
                </Modal>
            )}
        </div>
    );
};

export default SalaryTiers;
