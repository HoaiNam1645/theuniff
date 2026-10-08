import { useState, useEffect } from 'react';
import { createPortal } from 'react-dom';
import { useTranslation } from 'react-i18next';
import { RefreshCw, X } from 'lucide-react';
import { useToast } from '../../contexts/ToastContext';
import authService from '../../services/authService';
import storeService from '../../services/storeService';
import './CreateStoreModal.css';

const CreateStoreModal = ({ isOpen, onClose, onSuccess, currentUser }) => {
  const { t } = useTranslation();
  const toast = useToast();
  const [users, setUsers] = useState([]);
  const [loading, setLoading] = useState(false);
  const [loadingUsers, setLoadingUsers] = useState(true);
  const [errors, setErrors] = useState({});
  const [isSeller, setIsSeller] = useState(false);

  const [formData, setFormData] = useState({
    user_id: '',
    name: '',
    api_key: generateApiKey(),
  });

  // Generate API Key in format XXXXXXXX-XXXX-XXXX-XXXX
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
    if (isOpen) {
      // Check if current user is Seller
      const userRole = currentUser?.role?.name || currentUser?.role;
      const isSellerRole = userRole === 'Seller';
      setIsSeller(isSellerRole);

      if (isSellerRole) {
        // Seller: Only show themselves
        setUsers([{
          id: currentUser.id,
          username: currentUser.username,
          email: currentUser.email,
          role: currentUser.role
        }]);
        // Auto-select the seller
        setFormData(prev => ({ ...prev, user_id: currentUser.id }));
        setLoadingUsers(false);
      } else {
        // Admin: Fetch all sellers
        fetchUsers();
      }
    }
  }, [isOpen, currentUser]);

  const fetchUsers = async () => {
    try {
      setLoadingUsers(true);
      const response = await storeService.getUsers();
      if (response.success && response.data) {
        setUsers(response.data);
      }
    } catch (error) {
      console.error('Failed to load users:', error);
      toast.error(t('storeModals.failedLoadUsers', 'Failed to load users. Please try again.'));
    } finally {
      setLoadingUsers(false);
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
      const response = await storeService.createStore(formData);

      if (response.success) {
        toast.success(t('storeModals.successCreate', 'Store created successfully!'));
        onSuccess();
        handleClose();
      }
    } catch (error) {
      console.error('Failed to create store:', error);

      // Handle validation errors from backend
      if (error.response?.data?.errors) {
        setErrors(error.response.data.errors);
        const firstError = Object.values(error.response.data.errors)[0];
        toast.error(Array.isArray(firstError) ? firstError[0] : firstError);
      } else {
        const errorMessage = error.response?.data?.message || t('storeModals.failedCreate', 'Failed to create store. Please try again.');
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
      api_key: generateApiKey(),
    });
    setErrors({});
    onClose();
  };

  if (!isOpen) return null;

  return createPortal(
    <div className="create-store-modal-overlay" onClick={handleClose}>
      <div className="create-store-modal-content" onClick={(e) => e.stopPropagation()}>
        <div className="create-store-modal-header">
          <div>
            <h2>{t('storeModals.createTitle', 'Add New Store')}</h2>
            <p className="create-store-subtitle">{t('storeModals.createSubtitle', 'Create a new store for a seller')}</p>
          </div>
          <button className="create-store-modal-close" onClick={handleClose} aria-label="Close"><X size={18} /></button>
        </div>

        <form onSubmit={handleSubmit}>
          <div className="create-store-modal-body">
            {loadingUsers ? (
              <div className="create-store-loading">
                <div className="spinner"></div>
                <p>{t('storeModals.loadingUsers', 'Loading users...')}</p>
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
                    disabled={loading || isSeller}
                  >
                    <option value="">{t('storeModals.selectUser', 'Select a user')}</option>
                    {users.map(user => (
                      <option key={user.id} value={user.id}>
                        {user.username} ({user.email})
                      </option>
                    ))}
                  </select>
                  {errors.user_id && <span className="error-message">{errors.user_id}</span>}
                  {isSeller && <p className="form-hint">{t('storeModals.onlySelf', 'You can only create stores for yourself')}</p>}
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
                      <RefreshCw size={20} />
                    </button>
                  </div>
                  {errors.api_key && <span className="error-message">{errors.api_key}</span>}
                  <p className="form-hint">{t('storeModals.apiKeyHint', 'Auto-generated API key. Click refresh to generate a new one.')}</p>
                </div>
              </>
            )}
          </div>

          <div className="create-store-modal-footer">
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
              disabled={loading || loadingUsers}
            >
              {loading ? (
                <>
                  <span className="spinner-small"></span>
                  {t('storeModals.creating', 'Creating...')}
                </>
              ) : (
                t('storeModals.create', 'Create Store')
              )}
            </button>
          </div>
        </form>
      </div>
    </div>,
    document.body
  );
};

export default CreateStoreModal;

