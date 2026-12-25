import { useState, useEffect } from 'react';
import {
  Camera, Check, CheckCircle2, Clock, Copy, LogIn, Settings, SlidersVertical, User
} from 'lucide-react';
import authService from '../services/authService';
import { getUserAvatar } from '../utils/imageHelper';
import { formatDate, formatDateTime } from '../utils/datetime';
import './Profile.css';

const Profile = () => {
  const [user, setUser] = useState(null);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [success, setSuccess] = useState(false);
  const [saveError, setSaveError] = useState('');
  const [formData, setFormData] = useState({
    first_name: '',
    last_name: '',
    phone: '',
    address: '',
    birthday: '',
    telegram_id: '',
    max_debit: '',
    max_date_debit: '',
    min_date_debit: ''
  });

  useEffect(() => {
    fetchUserData();
  }, []);

  const fetchUserData = async () => {
    setLoading(true);
    const result = await authService.fetchUser();
    if (result.success) {
      setUser(result.user);
      setFormData({
        first_name: result.user.profile?.first_name || '',
        last_name: result.user.profile?.last_name || '',
        phone: result.user.profile?.phone || '',
        address: result.user.profile?.address || '',
        birthday: result.user.profile?.birthday ? result.user.profile.birthday.split('T')[0] : '',
        telegram_id: result.user.profile?.telegram_id || '',
        max_debit: result.user.profile?.max_debit || '',
        max_date_debit: result.user.profile?.max_date_debit || '',
        min_date_debit: result.user.profile?.min_date_debit || ''
      });
    }
    setLoading(false);
  };

  const handleChange = (e) => {
    const { name, value } = e.target;
    setFormData(prev => ({
      ...prev,
      [name]: value
    }));
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    setSaving(true);
    setSuccess(false);
    setSaveError('');

    const result = await authService.updateProfile({
      first_name: formData.first_name,
      last_name: formData.last_name,
      phone: formData.phone || null,
      address: formData.address || null,
      birthday: formData.birthday || null,
      telegram_id: formData.telegram_id || null,
    });
    setSaving(false);
    if (result.success) {
      setUser(result.user);
      setSuccess(true);
      setTimeout(() => setSuccess(false), 3000);
    } else {
      setSaveError(result.message || 'Không thể cập nhật hồ sơ');
    }
  };

  const handleCancel = () => {
    if (user) {
      setFormData({
        first_name: user.profile?.first_name || '',
        last_name: user.profile?.last_name || '',
        phone: user.profile?.phone || '',
        address: user.profile?.address || '',
        birthday: user.profile?.birthday ? user.profile.birthday.split('T')[0] : '',
        telegram_id: user.profile?.telegram_id || '',
        max_debit: user.profile?.max_debit || '',
        max_date_debit: user.profile?.max_date_debit || '',
        min_date_debit: user.profile?.min_date_debit || ''
      });
    }
  };

  if (loading) {
    return (
      <div className="profile-page">
        <div className="page-container">
          <p>Đang tải...</p>
        </div>
      </div>
    );
  }

  return (
    <div className="profile-page">
      {/* Profile Header */}
      <div className="profile-header">
        <div className="profile-header-content">
          <div className="profile-avatar-section">
            <div className="profile-avatar-large">
              {getUserAvatar(user) ? (
                <img src={getUserAvatar(user)} alt="Avatar" />
              ) : (
                <User size={20} />
              )}
            </div>
            <button className="avatar-upload-btn" title="Đổi ảnh đại diện">
              <Camera size={18} />
            </button>
          </div>

          <div className="profile-header-info">
            <h1 className="profile-name">
              {user?.profile ? `${user.profile.first_name} ${user.profile.last_name}` : user?.username}
            </h1>
            <div className="profile-role-badge">
              {user?.role?.display_name || 'User'}
            </div>
            <div className="profile-stats">
              <div className="profile-stat">
                <div className="profile-stat-label">Email</div>
                <div className="profile-stat-value" style={{ fontSize: '16px' }}>{user?.email}</div>
              </div>
              <div className="profile-stat">
                <div className="profile-stat-label">Thành viên từ</div>
                <div className="profile-stat-value" style={{ fontSize: '16px' }}>
                  {formatDate(user?.created_at)}
                </div>
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* Profile Content */}
      <div className="profile-content">
        {/* Left Column - Profile Form */}
        <div className="profile-section">
          <h2 className="profile-section-title">
            <User size={20} />
            Thông tin cá nhân
          </h2>

          {success && (
            <div className="success-message">
              <CheckCircle2 size={20} />
              <span>Cập nhật hồ sơ thành công!</span>
            </div>
          )}
          {saveError && <div className="error-message">{saveError}</div>}

          <form onSubmit={handleSubmit} className="profile-form">
            <div className="form-row">
              <div className="form-field">
                <label htmlFor="first_name">Tên</label>
                <input
                  type="text"
                  id="first_name"
                  name="first_name"
                  value={formData.first_name}
                  onChange={handleChange}
                  disabled={saving}
                  required
                />
              </div>
              <div className="form-field">
                <label htmlFor="last_name">Họ</label>
                <input
                  type="text"
                  id="last_name"
                  name="last_name"
                  value={formData.last_name}
                  onChange={handleChange}
                  disabled={saving}
                  required
                />
              </div>
            </div>

            <div className="form-row">
              <div className="form-field">
                <label htmlFor="email">Email</label>
                <input
                  type="email"
                  id="email"
                  value={user?.email || ''}
                  disabled
                />
              </div>
              <div className="form-field">
                <label htmlFor="phone">Số điện thoại</label>
                <input
                  type="tel"
                  id="phone"
                  name="phone"
                  value={formData.phone}
                  onChange={handleChange}
                  disabled={saving}
                />
              </div>
            </div>

            <div className="form-field">
              <label htmlFor="birthday">Ngày sinh</label>
              <input
                type="date"
                id="birthday"
                name="birthday"
                value={formData.birthday}
                onChange={handleChange}
                disabled={saving}
              />
            </div>

            <div className="form-field full-width">
              <label htmlFor="address">Địa chỉ</label>
              <textarea
                id="address"
                name="address"
                value={formData.address}
                onChange={handleChange}
                disabled={saving}
                rows={3}
              />
            </div>

            <div className="form-actions">
              <button type="submit" className="btn btn-primary" disabled={saving}>
                {saving ? (
                  <>
                    <span className="spinner"></span>
                    <span>Đang lưu...</span>
                  </>
                ) : (
                  <>
                    <Check size={16} />
                    <span>Lưu thay đổi</span>
                  </>
                )}
              </button>
              <button type="button" className="btn btn-secondary" onClick={handleCancel} disabled={saving}>
                Hủy
              </button>
            </div>
          </form>
        </div>

        {/* Right Column - Wallet & Activity */}
        <div>
          {/* Wallet Card */}
          <div className="info-card">
            <div className="info-card-title">Số dư ví</div>
            <div className="info-card-value">
              {parseFloat(user?.profile?.wallet_balance || 0).toLocaleString('vi-VN')} ₫
            </div>
            <button className="info-card-action">Nạp tiền</button>
          </div>

          {/* Account Settings */}
          <div className="profile-section">
            <h2 className="profile-section-title">
              <Settings size={20} />
              Cài đặt tài khoản
            </h2>

            <div className="settings-list">
              <div className="setting-item">
                <div className="setting-label">Trạng thái tài khoản</div>
                <div className={`setting-value status-badge ${user?.status?.toLowerCase()}`}>
                  {user?.status || 'Active'}
                </div>
              </div>

              <div className="setting-item">
                <div className="setting-label">API Key</div>
                <div className="setting-value api-key">
                  {user?.api_key && user.api_key !== 'N/A' ? (
                    <>
                      <code>{user.api_key}</code>
                      <button className="copy-btn" title="Sao chép API Key" onClick={() => navigator.clipboard.writeText(user.api_key)}>
                        <Copy size={16} />
                      </button>
                    </>
                  ) : (
                    <span className="text-muted">{user?.api_key === 'N/A' ? 'Not set' : 'Not available'}</span>
                  )}
                </div>
              </div>

              <div className="setting-item">
                <div className="setting-label">Trạng thái công nợ</div>
                <div className="setting-value">
                  <span className={`status-indicator ${user?.profile?.debit_status ? 'active' : 'inactive'}`}>
                    {user?.profile?.debit_status ? 'Enabled' : 'Disabled'}
                  </span>
                </div>
              </div>
            </div>
          </div>

          {/* Recent Activity */}
          <div className="profile-section">
            <h2 className="profile-section-title">
              <Clock size={20} />
              Hoạt động gần đây
            </h2>
            <div className="activity-list">
              <div className="activity-item">
                <div className="activity-icon">
                  <LogIn size={18} />
                </div>
                <div className="activity-content">
                  <div className="activity-title">Đã đăng nhập</div>
                  <div className="activity-time">
                    {user?.last_login ? formatDateTime(user.last_login) : 'Just now'}
                  </div>
                </div>
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* Advanced Settings Section */}
      <div className="profile-section" style={{ marginTop: '24px' }}>
        <h2 className="profile-section-title">
          <SlidersVertical size={20} />
          Cài đặt nâng cao
        </h2>

        <form onSubmit={handleSubmit} className="profile-form">
          <div className="form-row">
            <div className="form-field">
              <label htmlFor="telegram_id">Telegram ID</label>
              <input
                type="text"
                id="telegram_id"
                name="telegram_id"
                value={formData.telegram_id}
                onChange={handleChange}
                disabled={saving}
                placeholder="Nhập Telegram ID"
              />
            </div>
            <div className="form-field">
              <label htmlFor="max_debit">Mức nợ tối đa (₫)</label>
              <input
                type="number"
                id="max_debit"
                name="max_debit"
                value={formData.max_debit}
                onChange={handleChange}
                disabled={saving}
                step="0.01"
                min="0"
                placeholder="0.00"
              />
            </div>
          </div>

          <div className="form-row">
            <div className="form-field">
              <label htmlFor="min_date_debit">Thời hạn nợ tối thiểu (ngày)</label>
              <input
                type="number"
                id="min_date_debit"
                name="min_date_debit"
                value={formData.min_date_debit}
                onChange={handleChange}
                disabled={saving}
                min="0"
                placeholder="Nhập số ngày tối thiểu"
              />
            </div>
            <div className="form-field">
              <label htmlFor="max_date_debit">Thời hạn nợ tối đa (ngày)</label>
              <input
                type="number"
                id="max_date_debit"
                name="max_date_debit"
                value={formData.max_date_debit}
                onChange={handleChange}
                disabled={saving}
                min="0"
                placeholder="Nhập số ngày tối đa"
              />
            </div>
          </div>

          <div className="form-actions">
            <button type="submit" className="btn btn-primary" disabled={saving}>
              {saving ? (
                <>
                  <span className="spinner"></span>
                  <span>Đang lưu...</span>
                </>
              ) : (
                <>
                  <Check size={16} />
                  <span>Lưu cài đặt nâng cao</span>
                </>
              )}
            </button>
            <button type="button" className="btn btn-secondary" onClick={handleCancel} disabled={saving}>
              Hủy
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};

export default Profile;
