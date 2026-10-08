import { useState, useEffect } from 'react';
import { createPortal } from 'react-dom';
import { useTranslation } from 'react-i18next';
import { RefreshCw, X } from 'lucide-react';
import { useToast } from '../../contexts/ToastContext';
import authService from '../../services/authService';
import storeService from '../../services/storeService';
import './EditStoreModal.css';

const EditStoreModal = ({ isOpen, onClose, onSuccess, store, currentUser }) => {
  const { t } = useTranslation();
  const toast = useToast();
  const [users, setUsers] = useState([]);
  const [loading, setLoading] = useState(false);
  const [loadingData, setLoadingData] = useState(true);
  const [errors, setErrors] = useState({});
  const [isAdmin, setIsAdmin] = useState(false);

  const [formData, setFormData] = useState({
    user_id: '',
    name: '',
    api_key: '',
    status: 'Active',
  });

  // Generate API Keyrmat XXXXXXXX-XXXX-XXXX-XXXX
  function generateApiKey() {
    const chars = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789';
    const segments = [8, 4, 4, 4];

    return segments
      .map(length => {
        let segment = '';
        for (let i = 0; i < length; i++) {
          segment += chars.charAt(Math.floor(Math.random() * chars.length));
        }
        return segment;
      })
      .join('-');
  }

  useEffect(() => {
    if (isOpen && store) {
      initializeForm();
    }
  }, [isOpen, store]);

  const initializeForm = async () => {
    try {
      setLoadingData(true);

      // Check if user is Admin
      const userRole = currentUser?.role?.name || currentUser?.role;
      const isAdminRole = userRole === 'Admin';
      setIsAdmin(isAdminRole);

      // Set form data from store
      setFormData({
        user_id: store.user?.id || '',
        name: store.name || '',
        api_key: '', // Will be loaded from API
        status: store.status || 'Active',
      });

      // Fetch full store details (including api_key)
      const storeResponse = await storeService.getStoreById(store.id);
      if (storeResponse.status && storeResponse.data) {
        setFormData(prev => ({
          ...prev,
          api_key: storeResponse.data.api_key || ''
        }));
      }

      // Fetch users if Admin
      if (isAdminRole) {
        const usersResponse = await storeService.getUsers();
        if (usersResponse.success && usersResponse.data) {
          setUsers(usersResponse.data);
        }
      } else {
        // Seller: Only show themselves
        setUsers([{
          id: currentUser.id,
          username: currentUser.username,
          email: currentUser.email,
          role: currentUser.role
        }]);
      }
    } catch (error) {
      console.error('Failed to load store data:', error);
      toast.error(t('storeModals.failedLoadStore', 'Failed to load store data. Please try again.'));
    } finally {
      setLoadingData(false);
    }
  };

  const handleChange = (e) => {
    const { name, value } = e.target;
    setFormData(prev => ({ ...prev, [name]: value }));
    // Clear error for this field
    if (errors[name]) {
      setErrors(prev => ({ ...prev, [name]: '' }));
    }
  };

  const handleRefreshApiKey = () => {
    setFormData(prev => ({ ...prev, api_key: generateApiKey() }));
  };

  const validateForm = () => {
    const newErrors = {};

    if (!formData.user_id) {
      newErrors.user_id = t('storeModals.validation.requiredUser', 'Please select a user');
    }

    if (!formData.name.trim()) {
      newErrors.name = t('storeModals.validation.requiredName', 'Store name is required');
    }

    if (!formData.api_key) {
      newErrors.api_key = t('storeModals.validation.requiredApiKey', 'API Key is required');
    }

    setErrors(newErrors);
    return Object.keys(newErrors).length === 0;
  };

  const handleSubmit = async (e) => {
    e.preventDefault();

    if (!validateForm()) {
      return;
    }

    try {
      setLoading(true);
      const response = await storeService.updateStore(store.id, formData);

      if (response.success) {
        toast.success(t('storeModals.successUpdate', 'Store updated successfully!'));
        onSuccess();
        handleClose();
      }
    } catch (error) {
      console.error('Failed to update store:', error);

      // Handle validation errors from backend
      if (error.response?.data?.errors) {
        setErrors(error.response.data.errors);
        const firstError = Object.values(error.response.data.errors)[0];
        toast.error(Array.isArray(firstError) ? firstError[0] : firstError);
      } else {
        const errorMessage = error.response?.data?.message || t('storeModals.failedUpdate', 'Failed to update store. Please try again.');
        toast.error(errorMessage);
      }
    } finally {
      setLoading(false);
    }
  };

  const handleClose = () => {
    setFormData({
      user_id: '',
      name: '',
      api_key: '',
      status: 'Active',
    });
    setErrors({});
    onClose();
  };

  if (!isOpen || !store) return null;

  return createPortal(
    <div className="edit-store-modal-overlay" onClick={handleClose}>
      <div className="edit-store-modal-content" onClick={(e) => e.stopPropagation()}>
        <div className="edit-store-modal-header">
          <div>
            <h2>{t('storeModals.editTitle', 'Edit Store')}</h2>
            <p className="edit-store-subtitle">{t('storeModals.editSubtitle', 'Update store information')}</p>
          </div>
          <button className="edit-store-modal-close" onClick={handleClose} aria-label="Close"><X size={18} /></button>
        </div>

        <form onSubmit={handleSubmit}>
          <div className="edit-store-modal-body">
            {loadingData ? (
              <div className="edit-store-loading">
                <div className="spinner"></div>
                <p>{t('storeModals.loadingStore', 'Loading store data...')}</p>
              </div>
            ) : (
              <>
                {/* User Selection */}
                <div className="form-group">
                  <label htmlFor="user_id" className="form-label">
                    {t('storeModals.user', 'User (Seller)')} <span className="required">*</span>
                  </label>
                  <select
                    id="user_id"
                    name="user_id"
                    value={formData.user_id}
                    onChange={handleChange}
                    className={`form-select ${errors.user_id ? 'error' : ''}`}
                    disabled={loading || !isAdmin}
                  >
                    <option value="">{t('storeModals.selectUser', 'Select a user')}</option>
                    {users.map(user => (
                      <option key={user.id} value={user.id}>
                        {user.username} ({user.email})
                      </option>
                    ))}
                  </select>
                  {errors.user_id && <span className="error-message">{errors.user_id}</span>}
                  {!isAdmin && <p className="form-hint">{t('storeModals.onlyAdmin', 'Only Admin can change store owner')}</p>}
                </div>

                {/* Store Name */}
                <div className="form-group">
                  <label htmlFor="name" className="form-label">
                    {t('storeModals.storeName', 'Store Name')} <span className="required">*</span>
                  </label>
                  <input
                    type="text"
                    id="name"
                    name="name"
                    value={formData.name}
                    onChange={handleChange}
                    placeholder={t('storeModals.enterStoreName', 'Enter store name')}
                    className={`form-input ${errors.name ? 'error' : ''}`}
                    disabled={loading}
                  />
                  {errors.name && <span className="error-message">{errors.name}</span>}
                </div>

                {/* Status (Admin only) */}
                {isAdmin && (
                  <div className="form-group">
                    <label htmlFor="status" className="form-label">
                      {t('storeModals.status', 'Status')} <span className="required">*</span>
                    </label>
                    <select
                      id="status"
                      name="status"
                      value={formData.status}
                      onChange={handleChange}
                      className={`form-select ${errors.status ? 'error' : ''}`}
                      disabled={loading}
                    >
                      <option value="Active">{t('stores.status.active', 'Active')}</option>
                      <option value="Unconfirmed">{t('stores.status.unconfirmed', 'Unconfirmed')}</option>
                      <option value="Banned">{t('stores.status.banned', 'Banned')}</option>
                    </select>
                    {errors.status && <span className="error-message">{errors.status}</span>}
                    <p className="form-hint">{t('storeModals.statusHint', "This will update the user's status")}</p>
                  </div>
                )}

                {/* API Key */}
                <div className="form-group">
                  <label htmlFor="api_key" className="form-label">
                    {t('storeModals.apiKey', 'API Key')} <span className="required">*</span>
                  </label>
                  <div className="api-key-group">
                    <input
                      type="text"
                      id="api_key"
                      name="api_key"
                      value={formData.api_key}
                      onChange={handleChange}
                      className={`form-input api-key-input ${errors.api_key ? 'error' : ''}`}
                      disabled={loading}
                      readOnly
                    />
                    <button
                      type="button"
                      className="btn-refresh-key"
                      onClick={handleRefreshApiKey}
                      disabled={loading}
                      title={t('storeModals.refreshKey', 'Generate new API key')}
                    >
                      <RefreshCw size={18} />
                    </button>
                  </div>
                  {errors.api_key && <span className="error-message">{errors.api_key}</span>}
                  <p className="form-hint">{t('storeModals.apiKeyEditHint', 'Click refresh to generate a new API key')}</p>
                </div>
              </>
            )}
          </div>

          <div className="edit-store-modal-footer">
            <button
              type="button"
              className="btn-cancel"
              onClick={handleClose}
              disabled={loading}
            >
              {t('storeModals.cancel', 'Cancel')}
            </button>
            <button
              type="submit"
              className="btn-submit"
              disabled={loading || loadingData}
            >
              {loading ? (
                <>
                  <span className="spinner-small"></span>
                  {t('storeModals.updating', 'Updating...')}
                </>
              ) : (
                t('storeModals.update', 'Update Store')
              )}
            </button>
          </div>
        </form>
      </div>
    </div>,
    document.body
  );
};

export default EditStoreModal;

