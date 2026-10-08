import { useNavigate } from 'react-router-dom';
import { Search } from 'lucide-react';
import './NotFound.css';

const NotFound = () => {
  const navigate = useNavigate();

  return (
    <div className="page-404-container">
      <div className="page-404-content">
        <div className="page-404-icon"><Search size={24} /></div>
        <h1 className="page-404-title">404</h1>
        <h2 className="page-404-subtitle">Không tìm thấy trang</h2>
        <p className="page-404-message">
          Trang bạn đang tìm kiếm không tồn tại hoặc đã bị di chuyển.
        </p>
        <div className="page-404-actions">
          <button
            className="page-404-btn page-404-btn-primary"
            onClick={() => navigate('/dashboard')}
          >
            Về Dashboard
          </button>
          <button
            className="page-404-btn page-404-btn-secondary"
            onClick={() => navigate(-1)}
          >
            Quay lại
          </button>
        </div>
      </div>
    </div>
  );
};

export default NotFound;
