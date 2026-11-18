import { useState } from 'react';
import { trangDich } from '../utils/trangDich';
import { useNavigate } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { AlertCircle, User, Lock, Eye, EyeOff } from 'lucide-react';
import authService from '../services/authService';
import LanguageSwitcher from '../components/LanguageSwitcher/LanguageSwitcher';
import './Login.css';

/**
 * Màn đăng nhập, bố cục hai cột: ảnh thương hiệu bên trái, form bên phải.
 *
 * Cột trái hiển thị trọn poster thương hiệu, không cắt nội dung.
 *
 * Dưới 900px cột ảnh ẩn hẳn: trên điện thoại nó chỉ đẩy form xuống dưới màn
 * hình chứ không giúp gì.
 */
const HERO = '/images/bia_login.jpg';

const Login = () => {
  const navigate = useNavigate();
  const { t } = useTranslation();
  const [formData, setFormData] = useState({ login: '', password: '', remember: false });
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [hienMatKhau, setHienMatKhau] = useState(false);

  const handleChange = (e) => {
    const { name, value, type, checked } = e.target;
    setFormData((prev) => ({ ...prev, [name]: type === 'checkbox' ? checked : value }));
    if (error) setError('');
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    setLoading(true);
    setError('');

    try {
      const result = await authService.login(formData.login, formData.password);
      if (result.success) navigate(trangDich(result.user ?? authService.getUser()));
      else setError(result.message);
    } catch {
      setError(t('login.errorOccurred'));
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="login-page">
      {/* ---- Cột trái: ảnh thương hiệu ---- */}
      <aside
        className="login-visual"
        style={{ backgroundImage: `url(${HERO})` }}
        aria-label="Theuniff - Chuyên thiết kế, in, may, thêu"
      />

      {/* ---- Cột phải: form ---- */}
      <main className="login-panel">
        <div className="login-panel-top">
          <LanguageSwitcher />
        </div>

        <div className="login-form-wrap">
          <div className="login-card">
          <h1>{t('login.title')}</h1>
          <p className="login-sub">{t('login.subtitle')}</p>

          <form onSubmit={handleSubmit} className="login-form">
            {error && (
              <div className="login-error" role="alert">
                <AlertCircle size={18} />
                <span>{error}</span>
              </div>
            )}

            <div className="login-field">
              <label htmlFor="login">{t('login.emailOrUsername')}</label>
              <div className="login-input">
                <User size={18} />
                <input
                  type="text"
                  id="login"
                  name="login"
                  value={formData.login}
                  onChange={handleChange}
                  placeholder={t('login.emailPlaceholder')}
                  autoComplete="username"
                  disabled={loading}
                  required
                />
              </div>
            </div>

            <div className="login-field">
              <label htmlFor="password">{t('login.password')}</label>
              <div className="login-input">
                <Lock size={18} />
                <input
                  type={hienMatKhau ? 'text' : 'password'}
                  id="password"
                  name="password"
                  value={formData.password}
                  onChange={handleChange}
                  placeholder={t('login.passwordPlaceholder')}
                  autoComplete="current-password"
                  disabled={loading}
                  required
                />
                <button
                  type="button"
                  className="login-eye"
                  onClick={() => setHienMatKhau((v) => !v)}
                  aria-label={t(hienMatKhau ? 'login.hidePassword' : 'login.showPassword', hienMatKhau ? 'Ẩn mật khẩu' : 'Hiện mật khẩu')}
                  tabIndex={-1}
                >
                  {hienMatKhau ? <EyeOff size={17} /> : <Eye size={17} />}
                </button>
              </div>
            </div>

            <div className="login-options">
              <label className="login-check">
                <input
                  type="checkbox"
                  name="remember"
                  checked={formData.remember}
                  onChange={handleChange}
                  disabled={loading}
                />
                <span>{t('login.rememberMe')}</span>
              </label>
              <a href="#" className="login-forgot">{t('login.forgotPassword')}</a>
            </div>

            <button type="submit" className="login-submit" disabled={loading}>
              {loading ? t('login.loggingIn') : t('login.loginButton')}
            </button>
          </form>
          </div>
        </div>

        <p className="login-foot">{t('login.footer')}</p>
      </main>
    </div>
  );
};

export default Login;
