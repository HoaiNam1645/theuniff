import { useState, useEffect } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { ChevronLeft } from 'lucide-react';
import api from '../../config/api';
import './CreateUser.css';

const EditUser = () => {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const { id } = useParams();
  const [loading, setLoading] = useState(true);
  const [formData, setFormData] = useState({
    email: '',
    username: '',
    role_id: '',
    status: 'Active',
    first_name: '',
    last_name: '',
    phone: '',
    address: '',
    birthday: '',
    webhook_url: '',
    telegram_id: '',
    api_key: '',
    max_debit: '0',
    max_date_debit: '0',
    min_date_debit: '0',
    is_support_us: false,
    tier_id: 0
  });
  const [errors, setErrors] = useState({});
  const [roles, setRoles] = useState([]);
  const [loadingRoles, setLoadingRoles] = useState(true);
  const [tiers, setTiers] = useState([]);

  useEffect(() => {
    fetchRoles();
    fetchTiers();
    fetchUser();
  }, [id]);

  const fetchRoles = async () => {
    try {
      const response = await api.get('/users/roles');
      if (response.data.status && response.data.data) {
        setRoles(response.data.data);
      }
    } catch (error) {
      console.error('Failed to fetch roles:', error);
    } finally {
      setLoadingRoles(false);
    }
  };

  const fetchTiers = async () => {
    try {
      const response = await api.get('/tiers');
      if (response.data.success && response.data.data?.tiers) {
        setTiers(response.data.data.tiers);
      }
    } catch (error) {
      console.error('Failed to fetch tiers:', error);
    }
  };

  const fetchUser = async () => {
    try {
      const response = await api.get(`/users/${id}`);
      if (response.data.status) {
        const user = response.data.data;
        setFormData({
          email: user.email || '',
          username: user.username || '',
          role_id: user.role_id?.toString() || '2',
          status: user.status || 'Active',
          first_name: user.profile?.first_name || '',
          last_name: user.profile?.last_name || '',
          phone: user.profile?.phone || '',
          address: user.profile?.address || '',
          birthday: user.profile?.birthday || '',
          webhook_url: user.profile?.webhook_url || '',
          telegram_id: user.profile?.telegram_id || '',
          api_key: user.api_key && user.api_key.trim().toUpperCase() !== 'N/A' ? user.api_key : '',
          max_debit: user.profile?.max_debit?.toString() || '0',
          max_date_debit: user.profile?.max_date_debit?.toString() || '0',
          min_date_debit: user.profile?.min_date_debit?.toString() || '0',
          is_support_us: user.profile?.is_support_us || false,
          tier_id: user.profile?.private_seller ?? 0
        });
      } else {
        alert(t('users.messages.notFound', 'User not found'));
        navigate('/systems/users');
      }
    } catch (error) {
      alert(t('users.messages.loadFailed', 'Failed to load user information'));
      navigate('/systems/users');
    } finally {
      setLoading(false);
    }
  };

  const handleChange = (e) => {
    const { name, value, type, checked } = e.target;
    setFormData(prev => {
      const newData = {
        ...prev,
        [name]: type === 'checkbox' ? checked : value
      };

      // Reset tier_id to 0 when changing from Seller to another role
      if (name === 'role_id') {
        const selectedRole = roles.find(r => r.id === parseInt(value));
        if (selectedRole?.name !== 'Seller') {
          newData.tier_id = 0;
        }
      }

      return newData;
    });
    if (errors[name]) {
      setErrors(prev => ({ ...prev, [name]: '' }));
    }
  };

  // Check if current role is Seller
  const isSellerRole = () => {
    const selectedRole = roles.find(r => r.id === parseInt(formData.role_id));
    return selectedRole?.name === 'Seller';
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    setErrors({});

    try {
      const response = await api.put(`/users/${id}`, formData);

      if (response.data.status) {
        alert(t('users.messages.updateSuccess', 'User updated successfully!'));
        navigate(`/systems/users/${id}`);
      } else {
        if (response.data.message && typeof response.data.message === 'object') {
          setErrors(response.data.message);
        } else {
          alert(response.data.message || t('users.messages.error', 'An error occurred'));
        }
      }
    } catch (error) {
      alert(t('users.messages.error', 'An error occurred'));
    }
  };



  if (loading) {
    return <div className="loading-container">Loading...</div>;
  }

  return (
    <div className="create-user-container">
      <div className="create-user-header">
        <button className="btn-back" onClick={() => navigate(`/systems/users/${id}`)}>
          <ChevronLeft size={16} />
          {t('users.backToDetail', 'Back to Details')}
        </button>
        <h1 className="create-user-title">{t('users.editTitle', 'Edit User')}</h1>
      </div>

      <div className="create-user-card">
        <form onSubmit={handleSubmit}>
          {/* Account Information */}
          <div className="form-section">
            <h3 className="section-title">{t('users.form.accountInfo', 'Account Information')}</h3>
            <div className="form-grid">
              <div className="form-group">
                <label htmlFor="email">{t('users.form.email', 'Email')} <span className="required">*</span></label>
                <input
                  type="email"
                  id="email"
                  name="email"
                  placeholder={t('users.form.email', 'Email')}
                  value={formData.email}
                  onChange={handleChange}
                  className={errors.email ? 'error' : ''}
                  required
                />
                {errors.email && <span className="error-message">{errors.email[0]}</span>}
              </div>

              <div className="form-group">
                <label htmlFor="username">{t('users.form.username', 'Username')}</label>
                <input
                  type="text"
                  id="username"
                  name="username"
                  placeholder={t('users.form.optional', '(optional)')}
                  value={formData.username}
                  onChange={handleChange}
                  className={errors.username ? 'error' : ''}
                />
                {errors.username && <span className="error-message">{errors.username[0]}</span>}
              </div>

              <div className="form-group">
                <label htmlFor="password">{t('users.form.newPassword', 'New Password')}</label>
                <input
                  type="password"
                  id="password"
                  name="password"
                  placeholder={t('users.form.leaveBlank', 'Leave blank to keep current password')}
                  value={formData.password || ''}
                  onChange={handleChange}
                  className={errors.password ? 'error' : ''}
                />
                {errors.password && <span className="error-message">{errors.password[0]}</span>}
              </div>

              <div className="form-group">
                <label htmlFor="password_confirmation">{t('users.form.confirmNewPassword', 'Confirm New Password')}</label>
                <input
                  type="password"
                  id="password_confirmation"
                  name="password_confirmation"
                  placeholder={t('users.form.confirmNewPassword', 'Confirm new password')}
                  value={formData.password_confirmation || ''}
                  onChange={handleChange}
                  className={errors.password_confirmation ? 'error' : ''}
                />
                {errors.password_confirmation && <span className="error-message">{errors.password_confirmation[0]}</span>}
              </div>
            </div>
          </div>

          {/* User Details */}
          <div className="form-section">
            <h3 className="section-title">{t('users.form.userDetails', 'User Details')}</h3>
            <div className="form-grid">
              <div className="form-group">
                <label htmlFor="role_id">{t('users.form.role', 'Role')} <span className="required">*</span></label>
                <select
                  id="role_id"
                  name="role_id"
                  value={formData.role_id}
                  onChange={handleChange}
                  className={errors.role_id ? 'error' : ''}
                  required
                  disabled={loadingRoles}
                >
                  {loadingRoles ? (
                    <option value="">{t('users.form.loadingRoles', 'Loading roles...')}</option>
                  ) : roles.length === 0 ? (
                    <option value="">{t('users.form.noRoles', 'No roles available')}</option>
                  ) : (
                    roles.map(role => (
                      <option key={role.id} value={role.id}>
                        {role.display_name || role.name}
                      </option>
                    ))
                  )}
                </select>
                {errors.role_id && <span className="error-message">{errors.role_id[0]}</span>}
              </div>

              <div className="form-group">
                <label htmlFor="status">{t('users.form.status', 'Status')} <span className="required">*</span></label>
                <select
                  id="status"
                  name="status"
                  value={formData.status}
                  onChange={handleChange}
                  required
                >
                  <option value="Active">{t('users.status.active', 'Active')}</option>
                  <option value="Unconfirmed">{t('users.status.unconfirmed', 'Unconfirmed')}</option>
                  <option value="Banned">{t('users.status.banned', 'Banned')}</option>
                </select>
              </div>

              <div className="form-group">
                <label htmlFor="first_name">{t('users.form.firstName', 'First Name')}</label>
                <input
                  type="text"
                  id="first_name"
                  name="first_name"
                  placeholder={t('users.form.firstName', 'First Name')}
                  value={formData.first_name}
                  onChange={handleChange}
                />
              </div>

              <div className="form-group">
                <label htmlFor="last_name">{t('users.form.lastName', 'Last Name')}</label>
                <input
                  type="text"
                  id="last_name"
                  name="last_name"
                  placeholder={t('users.form.lastName', 'Last Name')}
                  value={formData.last_name}
                  onChange={handleChange}
                />
              </div>

              <div className="form-group">
                <label htmlFor="phone">{t('users.form.phone', 'Phone')}</label>
                <input
                  type="text"
                  id="phone"
                  name="phone"
                  placeholder={t('users.form.phone', 'Phone')}
                  value={formData.phone}
                  onChange={handleChange}
                />
              </div>

              <div className="form-group">
                <label htmlFor="birthday">{t('users.form.dob', 'Date of Birth')}</label>
                <input
                  type="date"
                  id="birthday"
                  name="birthday"
                  value={formData.birthday}
                  onChange={handleChange}
                />
              </div>

              <div className="form-group full-width">
                <label htmlFor="address">{t('users.form.address', 'Address')}</label>
                <input
                  type="text"
                  id="address"
                  name="address"
                  placeholder={t('users.form.address', 'Address')}
                  value={formData.address}
                  onChange={handleChange}
                />
              </div>
            </div>
          </div>

          {/* Integration Settings */}
          <div className="form-section">
            <h3 className="section-title">{t('users.form.integrationSettings', 'Integration Settings')}</h3>
            <div className="form-grid">
              <div className="form-group">
                <label htmlFor="webhook_url">{t('users.form.webhookUrl', 'Webhook URL')}</label>
                <input
                  type="url"
                  id="webhook_url"
                  name="webhook_url"
                  placeholder={t('users.form.webhookUrl', 'Webhook URL')}
                  value={formData.webhook_url}
                  onChange={handleChange}
                />
              </div>

              <div className="form-group">
                <label htmlFor="telegram_id">{t('users.form.telegramId', 'Telegram ID')}</label>
                <input
                  type="text"
                  id="telegram_id"
                  name="telegram_id"
                  placeholder={t('users.form.telegramId', 'Telegram ID')}
                  value={formData.telegram_id}
                  onChange={handleChange}
                />
              </div>

              <div className="form-group full-width">
                <label htmlFor="api_key">{t('users.form.apiKey', 'API Key')}</label>
                <input
                  type="text"
                  id="api_key"
                  name="api_key"
                  placeholder={t('users.form.apiKey', 'API Key')}
                  value={formData.api_key}
                  onChange={handleChange}
                />
              </div>
            </div>
          </div>

          {/* Debit Settings */}
          <div className="form-section">
            <h3 className="section-title">{t('users.form.debitSettings', 'Debit Settings')}</h3>
            <div className="form-grid">
              <div className="form-group">
                <label htmlFor="max_debit">{t('users.form.maxDebit', 'Max Debit')}</label>
                <input
                  type="number"
                  id="max_debit"
                  name="max_debit"
                  placeholder="0"
                  value={formData.max_debit}
                  onChange={handleChange}
                  min="0"
                  step="0.01"
                />
              </div>

              <div className="form-group">
                <label htmlFor="max_date_debit">{t('users.form.maxDateDebit', 'Max Date Debit')}</label>
                <input
                  type="number"
                  id="max_date_debit"
                  name="max_date_debit"
                  placeholder="0"
                  value={formData.max_date_debit}
                  onChange={handleChange}
                  min="0"
                />
              </div>

              <div className="form-group">
                <label htmlFor="min_date_debit">{t('users.form.minDateDebit', 'Min Date Debit')}</label>
                <input
                  type="number"
                  id="min_date_debit"
                  name="min_date_debit"
                  placeholder="0"
                  value={formData.min_date_debit}
                  onChange={handleChange}
                  min="0"
                />
              </div>
            </div>
          </div>

          {/* Additional Options */}
          <div className="form-section">
            <h3 className="section-title">{t('users.form.additionalOptions', 'Additional Options')}</h3>
            <div className="form-grid">
              <div className="form-group">
                <label htmlFor="is_support_us">{t('users.form.supportUs', 'Support Us')}</label>
                <select
                  id="is_support_us"
                  name="is_support_us"
                  value={formData.is_support_us ? '1' : '0'}
                  onChange={(e) => setFormData(prev => ({ ...prev, is_support_us: e.target.value === '1' }))}
                >
                  <option value="0">{t('users.form.no', 'No')}</option>
                  <option value="1">{t('users.form.yes', 'Yes')}</option>
                </select>
              </div>

              {isSellerRole() && (
                <div className="form-group">
                  <label htmlFor="tier_id">{t('users.columns.tier', 'Tier')}</label>
                  <select
                    id="tier_id"
                    name="tier_id"
                    value={formData.tier_id}
                    onChange={(e) => setFormData(prev => ({ ...prev, tier_id: parseInt(e.target.value) }))}
                  >
                    {tiers.map(tier => (
                      <option key={tier.tier_id} value={tier.tier_id}>
                        {tier.name}
                      </option>
                    ))}
                  </select>
                </div>
              )}
            </div>
          </div>

          <div className="form-actions">
            <button
              type="button"
              className="btn-cancel"
              onClick={() => navigate(`/systems/users/${id}`)}
            >
              {t('users.form.cancel', 'Cancel')}
            </button>
            <button
              type="submit"
              className="btn-submit"
            >
              {t('users.form.update', 'Update User')}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};

export default EditUser;
