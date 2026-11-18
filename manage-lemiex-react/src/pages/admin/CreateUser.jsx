import { useState, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { ChevronLeft } from 'lucide-react';
import api from '../../config/api';
import './CreateUser.css';

const CreateUser = () => {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const [formData, setFormData] = useState({
    email: '',
    username: '',
    password: '',
    password_confirmation: '',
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

  // Fetch roles and tiers from API
  useEffect(() => {
    const fetchRoles = async () => {
      try {
        const response = await api.get('/users/roles');
        if (response.data.status && response.data.data) {
          setRoles(response.data.data);
          // Set default role to first role if available
          if (response.data.data.length > 0 && !formData.role_id) {
            setFormData(prev => ({ ...prev, role_id: String(response.data.data[0].id) }));
          }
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
    fetchRoles();
    fetchTiers();
  }, []);

  useEffect(() => {
    const selectedRole = roles.find(role => role.id === parseInt(formData.role_id));
    if (selectedRole?.name !== 'Seller' || tiers.length === 0) return;

    setFormData(prev => {
      const hasValidTier = tiers.some(tier => tier.tier_id === Number(prev.tier_id));
      return hasValidTier ? prev : { ...prev, tier_id: tiers[0].tier_id };
    });
  }, [roles, tiers, formData.role_id]);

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
        if (selectedRole?.name === 'Seller') {
          const hasValidTier = tiers.some(tier => tier.tier_id === Number(newData.tier_id));
          if (!hasValidTier) newData.tier_id = tiers[0]?.tier_id ?? 0;
        } else {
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
      const response = await api.post('/users', formData);

      if (response.data.status) {
        alert(t('users.messages.createSuccess', 'User created successfully!'));
        navigate('/systems/users');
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

  return (
    <div className="create-user-container">
      <div className="create-user-header">
        <button className="btn-back" onClick={() => navigate('/systems/users')}>
          <ChevronLeft size={16} />
          {t('users.backToList', 'Back to Users')}
        </button>
        <h1 className="create-user-title">{t('users.createTitle', 'Add New User')}</h1>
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
                <label htmlFor="password">{t('users.form.password', 'Password')} <span className="required">*</span></label>
                <input
                  type="password"
                  id="password"
                  name="password"
                  value={formData.password}
                  onChange={handleChange}
                  className={errors.password ? 'error' : ''}
                  required
                />
                {errors.password && <span className="error-message">{errors.password[0]}</span>}
              </div>

              <div className="form-group">
                <label htmlFor="password_confirmation">{t('users.form.confirmPassword', 'Confirm Password')} <span className="required">*</span></label>
                <input
                  type="password"
                  id="password_confirmation"
                  name="password_confirmation"
                  value={formData.password_confirmation}
                  onChange={handleChange}
                  className={errors.password_confirmation ? 'error' : ''}
                  required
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

          {isSellerRole() && (
          <div className="form-section">
            <div className="form-grid">
              <div className="form-group">
                <label htmlFor="tier_id">{t('users.columns.tier', 'Tier')}</label>
                <select
                  id="tier_id"
                  name="tier_id"
                  value={formData.tier_id}
                  onChange={(e) => setFormData(prev => ({ ...prev, tier_id: parseInt(e.target.value) }))}
                >
                  {tiers.map(tier => (
                    <option key={tier.tier_id} value={tier.tier_id}>{tier.name}</option>
                  ))}
                </select>
              </div>
            </div>
          </div>
          )}

          <div className="form-actions">
            <button
              type="button"
              className="btn-cancel"
              onClick={() => navigate('/systems/users')}
            >
              {t('users.form.cancel', 'Cancel')}
            </button>
            <button
              type="submit"
              className="btn-submit"
            >
              {t('users.form.submit', 'Create User')}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};

export default CreateUser;
