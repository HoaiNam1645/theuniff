import { useState, useEffect } from 'react';
import { BarChart3, Briefcase, Wrench } from 'lucide-react';
import authService from '../../services/authService';
import './OrderSummary.css';

const OrderSummary = ({ summary }) => {
  const [userRole, setUserRole] = useState('');

  useEffect(() => {
    const currentUser = authService.getUser();
    if (currentUser && currentUser.role) {
      const roleName = currentUser.role.name || currentUser.role;
      setUserRole(roleName);
    }
  }, []);

  if (!summary) return null;

  const formatCurrency = (amount) => {
    return new Intl.NumberFormat('vi-VN', {
      style: 'currency',
      currency: 'VND',
    }).format(amount || 0);
  };

  const formatNumber = (number) => {
    return new Intl.NumberFormat('en-US').format(number || 0);
  };

  const formatPercentage = (percentage) => {
    return `${percentage || 0}%`;
  };

  // Admin Summary
  if (userRole === 'Admin') {
    return (
      <div className="order-summary admin-summary">
        <div className="summary-header">
          <h3><BarChart3 size={20} /> Bảng điều khiển quản trị</h3>
          <span className="role-badge admin-badge">Quản trị</span>
        </div>

        <div className="summary-grid">
          {/* Overview Stats */}
          <div className="summary-section overview-stats">
            <h4>Tổng quan</h4>
            <div className="stats-row">
              <div className="stat-item">
                <span className="stat-value">{formatNumber(summary.total_orders)}</span>
                <span className="stat-label">Tổng đơn hàng</span>
              </div>
              <div className="stat-item">
                <span className="stat-value">{formatCurrency(summary.total_value)}</span>
                <span className="stat-label">Tổng giá trị</span>
              </div>
              <div className="stat-item">
                <span className="stat-value">{formatCurrency(summary.total_profit)}</span>
                <span className="stat-label">Tổng lợi nhuận</span>
              </div>
              <div className="stat-item">
                <span className="stat-value">{formatCurrency(summary.avg_order_value)}</span>
                <span className="stat-label">Giá trị đơn trung bình</span>
              </div>
            </div>
          </div>

          {/* Status Breakdown */}
          <div className="summary-section status-breakdown">
            <h4>Theo trạng thái</h4>
            <div className="status-grid">
              <div className="status-item">
                <span className="status-count">{summary.by_status?.pending || 0}</span>
                <span className="status-label">Đang chờ</span>
              </div>
              <div className="status-item">
                <span className="status-count">{summary.by_status?.processing || 0}</span>
                <span className="status-label">Đang xử lý</span>
              </div>
              <div className="status-item">
                <span className="status-count">{summary.by_status?.shipped || 0}</span>
                <span className="status-label">Đã gửi hàng</span>
              </div>
              <div className="status-item">
                <span className="status-count">{summary.by_status?.delivered || 0}</span>
                <span className="status-label">Đã giao hàng</span>
              </div>
            </div>
          </div>

          {/* Revenue Metrics */}
          <div className="summary-section revenue-metrics">
            <h4>Chỉ số doanh thu</h4>
            <div className="revenue-grid">
              <div className="revenue-item">
                <span className="revenue-value">{formatCurrency(summary.revenue_metrics?.today)}</span>
                <span className="revenue-label">Hôm nay</span>
              </div>
              <div className="revenue-item">
                <span className="revenue-value">{formatCurrency(summary.revenue_metrics?.this_week)}</span>
                <span className="revenue-label">Tuần này</span>
              </div>
              <div className="revenue-item">
                <span className="revenue-value">{formatCurrency(summary.revenue_metrics?.this_month)}</span>
                <span className="revenue-label">Tháng này</span>
              </div>
              <div className="revenue-item">
                <span className="revenue-value growth-rate">{formatPercentage(summary.revenue_metrics?.growth_rate)}</span>
                <span className="revenue-label">Tỷ lệ tăng trưởng</span>
              </div>
            </div>
          </div>

          {/* Tier Breakdown */}
          <div className="summary-section tier-breakdown">
            <h4>Theo hạng</h4>
            <div className="tier-grid">
              <div className="tier-item diamond">
                <span className="tier-count">{summary.by_tier?.diamond || 0}</span>
                <span className="tier-label">Kim cương</span>
              </div>
              <div className="tier-item platinum">
                <span className="tier-count">{summary.by_tier?.platinum || 0}</span>
                <span className="tier-label">Bạch kim</span>
              </div>
              <div className="tier-item gold">
                <span className="tier-count">{summary.by_tier?.gold || 0}</span>
                <span className="tier-label">Vàng</span>
              </div>
              <div className="tier-item silver">
                <span className="tier-count">{summary.by_tier?.silver || 0}</span>
                <span className="tier-label">Bạc</span>
              </div>
            </div>
          </div>
        </div>
      </div>
    );
  }

  // Staff Summary
  if (userRole === 'Staff') {
    return (
      <div className="order-summary staff-summary">
        <div className="summary-header">
          <h3><Wrench size={20} /> Bảng điều khiển sản xuất</h3>
          <span className="role-badge staff-badge">Nhân viên</span>
        </div>

        <div className="summary-grid">
          {/* Production Stats */}
          <div className="summary-section production-stats">
            <h4>Trạng thái sản xuất</h4>
            <div className="stats-row">
              <div className="stat-item">
                <span className="stat-value">{formatNumber(summary.pending_production)}</span>
                <span className="stat-label">Sản xuất đang chờ</span>
              </div>
              <div className="stat-item">
                <span className="stat-value">{formatNumber(summary.in_production)}</span>
                <span className="stat-label">Đang sản xuất</span>
              </div>
              <div className="stat-item">
                <span className="stat-value">{formatNumber(summary.ready_to_ship)}</span>
                <span className="stat-label">Sẵn sàng giao</span>
              </div>
              <div className="stat-item">
                <span className="stat-value">{formatNumber(summary.shipped_today)}</span>
                <span className="stat-label">Đã gửi hôm nay</span>
              </div>
            </div>
          </div>

          {/* Production Metrics */}
          <div className="summary-section production-metrics">
            <h4>Chỉ số hiệu suất</h4>
            <div className="metrics-grid">
              <div className="metric-item">
                <span className="metric-value">{summary.production_metrics?.avg_production_time}</span>
                <span className="metric-label">Thời gian sản xuất TB</span>
              </div>
              <div className="metric-item">
                <span className="metric-value">{formatPercentage(summary.production_metrics?.on_time_delivery_rate)}</span>
                <span className="metric-label">Giao hàng đúng hạn</span>
              </div>
              <div className="metric-item">
                <span className="metric-value">{formatPercentage(summary.production_metrics?.quality_score)}</span>
                <span className="metric-label">Điểm chất lượng</span>
              </div>
              <div className="metric-item">
                <span className="metric-value">{formatPercentage(summary.production_metrics?.capacity_utilization)}</span>
                <span className="metric-label">Mức sử dụng công suất</span>
              </div>
            </div>
          </div>

          {/* Workload */}
          <div className="summary-section workload">
            <h4>Khối lượng công việc hiện tại</h4>
            <div className="workload-grid">
              <div className="workload-item">
                <span className="workload-count">{summary.workload?.no_design_orders || 0}</span>
                <span className="workload-label">Đơn không thiết kế</span>
              </div>
              <div className="workload-item">
                <span className="workload-count">{summary.workload?.design_orders || 0}</span>
                <span className="workload-label">Đơn thiết kế</span>
              </div>
              <div className="workload-item priority">
                <span className="workload-count">{summary.workload?.priority_orders || 0}</span>
                <span className="workload-label">Đơn ưu tiên</span>
              </div>
              <div className="workload-item overdue">
                <span className="workload-count">{summary.workload?.overdue_orders || 0}</span>
                <span className="workload-label">Đơn quá hạn</span>
              </div>
            </div>
          </div>
        </div>
      </div>
    );
  }

  // Seller Summary
  if (userRole === 'Seller') {
    return (
      <div className="order-summary seller-summary">
        <div className="summary-header">
          <h3><Briefcase size={20} /> Bảng điều khiển kinh doanh của bạn</h3>
          <span className="role-badge seller-badge">Người bán</span>
        </div>

        <div className="summary-grid">
          {/* Business Stats */}
          <div className="summary-section business-stats">
            <h4>Hiệu suất của bạn</h4>
            <div className="stats-row">
              <div className="stat-item">
                <span className="stat-value">{formatNumber(summary.total_orders)}</span>
                <span className="stat-label">Tổng đơn hàng</span>
              </div>
              <div className="stat-item">
                <span className="stat-value">{formatCurrency(summary.total_sales)}</span>
                <span className="stat-label">Tổng doanh số</span>
              </div>
              <div className="stat-item">
                <span className="stat-value">{formatCurrency(summary.total_profit)}</span>
                <span className="stat-label">Lợi nhuận của bạn</span>
              </div>
              <div className="stat-item">
                <span className="stat-value">{formatCurrency(summary.avg_order_value)}</span>
                <span className="stat-label">Giá trị đơn trung bình</span>
              </div>
            </div>
          </div>

          {/* Order Status */}
          <div className="summary-section order-status">
            <h4>Trạng thái đơn hàng</h4>
            <div className="status-grid">
              <div className="status-item">
                <span className="status-count">{summary.order_status?.pending || 0}</span>
                <span className="status-label">Đang chờ</span>
              </div>
              <div className="status-item">
                <span className="status-count">{summary.order_status?.processing || 0}</span>
                <span className="status-label">Đang xử lý</span>
              </div>
              <div className="status-item">
                <span className="status-count">{summary.order_status?.shipped || 0}</span>
                <span className="status-label">Đã gửi hàng</span>
              </div>
              <div className="status-item">
                <span className="status-count">{summary.order_status?.delivered || 0}</span>
                <span className="status-label">Đã giao hàng</span>
              </div>
            </div>
          </div>

          {/* Performance Metrics */}
          <div className="summary-section performance-metrics">
            <h4>Hiệu suất</h4>
            <div className="performance-grid">
              <div className="performance-item">
                <span className="performance-value">{formatPercentage(summary.performance?.success_rate)}</span>
                <span className="performance-label">Tỷ lệ thành công</span>
              </div>
              <div className="performance-item">
                <span className="performance-value">{summary.performance?.avg_fulfillment_time}</span>
                <span className="performance-label">Thời gian hoàn thành TB</span>
              </div>
              <div className="performance-item">
                <span className="performance-value">{summary.performance?.customer_rating}/5</span>
                <span className="performance-label">Đánh giá khách hàng</span>
              </div>
              <div className="performance-item">
                <span className="performance-value">{formatPercentage(summary.performance?.return_rate)}</span>
                <span className="performance-label">Tỷ lệ hoàn</span>
              </div>
            </div>
          </div>

          {/* Earnings */}
          <div className="summary-section earnings">
            <h4>Thu nhập</h4>
            <div className="earnings-grid">
              <div className="earnings-item">
                <span className="earnings-value">{formatCurrency(summary.earnings?.this_month)}</span>
                <span className="earnings-label">Tháng này</span>
              </div>
              <div className="earnings-item">
                <span className="earnings-value">{formatCurrency(summary.earnings?.last_month)}</span>
                <span className="earnings-label">Tháng trước</span>
              </div>
              <div className="earnings-item growth">
                <span className="earnings-value">{formatPercentage(summary.earnings?.growth)}</span>
                <span className="earnings-label">Tăng trưởng</span>
              </div>
              <div className="earnings-item pending">
                <span className="earnings-value">{formatCurrency(summary.earnings?.pending_payout)}</span>
                <span className="earnings-label">Thanh toán đang chờ</span>
              </div>
            </div>
          </div>
        </div>
      </div>
    );
  }

  return null;
};

export default OrderSummary;
