import { useNavigate } from 'react-router-dom';
import authService from '../services/authService';
import { trangDich } from '../utils/trangDich';
import './Forbidden.css';

const Forbidden = () => {
  const navigate = useNavigate();

  return (
    <div className="page-403-container">
      <div className="page-403-content">

        <h1 className="page-403-title">403</h1>
        <h2 className="page-403-subtitle">Không được phép truy cập</h2>
        <p className="page-403-message">
          Bạn không có quyền truy cập trang này. Vui lòng liên hệ quản trị viên nếu bạn cho rằng đây là lỗi.
        </p>
        <div className="page-403-actions">
          <button
            className="page-403-btn page-403-btn-primary"
            onClick={() => navigate(trangDich(authService.getUser()))}
          >
            Về Dashboard
          </button>
          <button
            className="page-403-btn page-403-btn-secondary"
            onClick={() => navigate(-1)}
          >
            Quay lại
          </button>
        </div>
      </div>
    </div>
  );
};

export default Forbidden;
