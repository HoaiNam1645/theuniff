import { useState, useEffect } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { ChevronLeft, SquarePen } from 'lucide-react';
import api from '../../config/api';
import { formatDate } from '../../utils/datetime';
import './ViewUser.css';

const ViewUser = () => {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const { id } = useParams();
  const [user, setUser] = useState(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    fetchUser();
  }, [id]);

  const fetchUser = async () => {
    try {
      const response = await api.get(`/users/${id}`);
      if (response.data.status) {
        setUser(response.data.data);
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

  const getStatusBadge = (status) => {
    const statusMap = {
      'Active': { className: 'active', label: t('users.status.active', 'Active') },
      'Unconfirmed': { className: 'unconfirmed', label: t('users.status.unconfirmed', 'Unconfirmed') },
      'Banned': { className: 'banned', label: t('users.status.banned', 'Banned') }
    };
    const statusInfo = statusMap[status] || statusMap['Unconfirmed'];
    return <span className={`status-badge ${statusInfo.className}`}>{statusInfo.label}</span>;
  };

  if (loading) {
    return <div className="loading-container">Đang tải...</div>;
  }

  if (!user) {
    return null;
  }

  return (
    <div className="view-user-container">
      <div className="view-user-header">
        <button className="btn-back" onClick={() => navigate('/systems/users')}>
          <ChevronLeft size={16} />
          {t('users.backToList', 'Back to Users')}
        </button>
        <div className="header-actions">
          <h1 className="view-user-title">{t('users.viewTitle', 'User Details')}</h1>
          <button
            className="btn-edit"
            onClick={() => navigate(`/systems/users/${id}/edit`)}
          >
            <SquarePen size={18} />
            {t('users.editTitle', 'Edit User')}
          </button>
        </div>
      </div>

      <div className="view-user-content">
        {/* Profile Card */}
        <div className="profile-card">
          <div className="profile-avatar-section">
            {user.profile?.avatar ? (
              <img src={user.profile.avatar} alt={user.username} className="profile-avatar-large" />
            ) : (
              <div className="profile-avatar-placeholder-large">
                {user.username?.charAt(0).toUpperCase()}
              </div>
            )}
            <div className="profile-main-info">
              <h2>{user.profile?.first_name || user.profile?.last_name
                ? `${user.profile.first_name || ''} ${user.profile.last_name || ''}`.trim()
                : user.username}</h2>
              <p className="profile-email">{user.email}</p>
              <div className="profile-badges">
                {getStatusBadge(user.status)}
                <span className="role-badge">{user.role?.display_name || user.role?.name}</span>
              </div>
            </div>
          </div>
        </div>

        {/* Info Sections */}
        <div className="info-grid">
          {/* Account Information */}
          <div className="info-section">
            <h3 className="section-title">{t('users.form.accountInfo', 'Account Information')}</h3>
            <div className="info-rows">
              <div className="info-row">
                <span className="info-label">{t('users.form.username', 'Username')}:</span>
                <span className="info-value">{user.username || 'N/A'}</span>
              </div>
              <div className="info-row">
                <span className="info-label">{t('users.form.email', 'Email')}:</span>
                <span className="info-value">{user.email}</span>
              </div>
              <div className="info-row">
                <span className="info-label">{t('users.form.role', 'Role')}:</span>
                <span className="info-value">{user.role?.display_name || user.role?.name}</span>
              </div>
              <div className="info-row">
                <span className="info-label">{t('users.form.status', 'Status')}:</span>
                <span className="info-value">{getStatusBadge(user.status)}</span>
              </div>
              <div className="info-row">
                <span className="info-label">{t('users.columns.registrationDate', 'Registration Date')}:</span>
                <span className="info-value">{formatDate(user.created_at, { month: 'long', day: 'numeric' })}</span>
              </div>
            </div>
          </div>

          {/* Personal Information */}
          <div className="info-section">
            <h3 className="section-title">{t('users.form.userDetails', 'User Details')}</h3>
            <div className="info-rows">
              <div className="info-row">
                <span className="info-label">{t('users.form.firstName', 'First Name')}:</span>
                <span className="info-value">{user.profile?.first_name || 'N/A'}</span>
              </div>
              <div className="info-row">
                <span className="info-label">{t('users.form.lastName', 'Last Name')}:</span>
                <span className="info-value">{user.profile?.last_name || 'N/A'}</span>
              </div>
              <div className="info-row">
                <span className="info-label">{t('users.form.phone', 'Phone')}:</span>
                <span className="info-value">{user.profile?.phone || 'N/A'}</span>
              </div>
              <div className="info-row">
                <span className="info-label">{t('users.form.dob', 'Date of Birth')}:</span>
                <span className="info-value">{formatDate(user.profile?.birthday, { month: 'long', day: 'numeric' })}</span>
              </div>
              <div className="info-row">
                <span className="info-label">{t('users.form.address', 'Address')}:</span>
                <span className="info-value">{user.profile?.address || 'N/A'}</span>
              </div>
            </div>
          </div>

          {user.role?.name === 'Seller' && (
          <div className="info-section">
            <h3 className="section-title">{t('users.columns.tier', 'Tier')}</h3>
            <div className="info-rows">
              <div className="info-row">
                <span className="info-label">{t('users.columns.tier', 'Tier')}:</span>
                <span className="info-value">
                  {user.profile?.tier?.name || user.tier?.name || user.profile?.private_seller || 'N/A'}
                </span>
              </div>
            </div>
          </div>
          )}
        </div>
      </div>
    </div>
  );
};

export default ViewUser;

