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
    return new Intl.NumberFormat('en-US', {
      style: 'currency',
      currency: 'USD',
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
          <h3><BarChart3 size={20} /> Admin Dashboard</h3>
          <span className="role-badge admin-badge">Admin</span>
        </div>

        <div className="summary-grid">
          {/* Overview Stats */}
          <div className="summary-section overview-stats">
            <h4>Overview</h4>
            <div className="stats-row">
              <div className="stat-item">
                <span className="stat-value">{formatNumber(summary.total_orders)}</span>
                <span className="stat-label">Total Orders</span>
              </div>
              <div className="stat-item">
                <span className="stat-value">{formatCurrency(summary.total_value)}</span>
                <span className="stat-label">Total Value</span>
              </div>
              <div className="stat-item">
                <span className="stat-value">{formatCurrency(summary.total_profit)}</span>
                <span className="stat-label">Total Profit</span>
              </div>
              <div className="stat-item">
                <span className="stat-value">{formatCurrency(summary.avg_order_value)}</span>
                <span className="stat-label">Avg Order Value</span>
              </div>
            </div>
          </div>

          {/* Status Breakdown */}
          <div className="summary-section status-breakdown">
            <h4>By Status</h4>
            <div className="status-grid">
              <div className="status-item">
                <span className="status-count">{summary.by_status?.pending || 0}</span>
                <span className="status-label">Pending</span>
              </div>
              <div className="status-item">
                <span className="status-count">{summary.by_status?.processing || 0}</span>
                <span className="status-label">Processing</span>
              </div>
              <div className="status-item">
                <span className="status-count">{summary.by_status?.shipped || 0}</span>
                <span className="status-label">Shipped</span>
              </div>
              <div className="status-item">
                <span className="status-count">{summary.by_status?.delivered || 0}</span>
                <span className="status-label">Delivered</span>
              </div>
            </div>
          </div>

          {/* Revenue Metrics */}
          <div className="summary-section revenue-metrics">
            <h4>Revenue Metrics</h4>
            <div className="revenue-grid">
              <div className="revenue-item">
                <span className="revenue-value">{formatCurrency(summary.revenue_metrics?.today)}</span>
                <span className="revenue-label">Today</span>
              </div>
              <div className="revenue-item">
                <span className="revenue-value">{formatCurrency(summary.revenue_metrics?.this_week)}</span>
                <span className="revenue-label">This Week</span>
              </div>
              <div className="revenue-item">
                <span className="revenue-value">{formatCurrency(summary.revenue_metrics?.this_month)}</span>
                <span className="revenue-label">This Month</span>
              </div>
              <div className="revenue-item">
                <span className="revenue-value growth-rate">{formatPercentage(summary.revenue_metrics?.growth_rate)}</span>
                <span className="revenue-label">Growth Rate</span>
              </div>
            </div>
          </div>

          {/* Tier Breakdown */}
          <div className="summary-section tier-breakdown">
            <h4>By Tier</h4>
            <div className="tier-grid">
              <div className="tier-item diamond">
                <span className="tier-count">{summary.by_tier?.diamond || 0}</span>
                <span className="tier-label">Diamond</span>
              </div>
              <div className="tier-item platinum">
                <span className="tier-count">{summary.by_tier?.platinum || 0}</span>
                <span className="tier-label">Platinum</span>
              </div>
              <div className="tier-item gold">
                <span className="tier-count">{summary.by_tier?.gold || 0}</span>
                <span className="tier-label">Gold</span>
              </div>
              <div className="tier-item silver">
                <span className="tier-count">{summary.by_tier?.silver || 0}</span>
                <span className="tier-label">Silver</span>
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
          <h3><Wrench size={20} /> Production Dashboard</h3>
          <span className="role-badge staff-badge">Staff</span>
        </div>

        <div className="summary-grid">
          {/* Production Stats */}
          <div className="summary-section production-stats">
            <h4>Production Status</h4>
            <div className="stats-row">
              <div className="stat-item">
                <span className="stat-value">{formatNumber(summary.pending_production)}</span>
                <span className="stat-label">Pending Production</span>
              </div>
              <div className="stat-item">
                <span className="stat-value">{formatNumber(summary.in_production)}</span>
                <span className="stat-label">In Production</span>
              </div>
              <div className="stat-item">
                <span className="stat-value">{formatNumber(summary.ready_to_ship)}</span>
                <span className="stat-label">Ready to Ship</span>
              </div>
              <div className="stat-item">
                <span className="stat-value">{formatNumber(summary.shipped_today)}</span>
                <span className="stat-label">Shipped Today</span>
              </div>
            </div>
          </div>

          {/* Production Metrics */}
          <div className="summary-section production-metrics">
            <h4>Performance Metrics</h4>
            <div className="metrics-grid">
              <div className="metric-item">
                <span className="metric-value">{summary.production_metrics?.avg_production_time}</span>
                <span className="metric-label">Avg Production Time</span>
              </div>
              <div className="metric-item">
                <span className="metric-value">{formatPercentage(summary.production_metrics?.on_time_delivery_rate)}</span>
                <span className="metric-label">On-time Delivery</span>
              </div>
              <div className="metric-item">
                <span className="metric-value">{formatPercentage(summary.production_metrics?.quality_score)}</span>
                <span className="metric-label">Quality Score</span>
              </div>
              <div className="metric-item">
                <span className="metric-value">{formatPercentage(summary.production_metrics?.capacity_utilization)}</span>
                <span className="metric-label">Capacity Utilization</span>
              </div>
            </div>
          </div>

          {/* Workload */}
          <div className="summary-section workload">
            <h4>Current Workload</h4>
            <div className="workload-grid">
              <div className="workload-item">
                <span className="workload-count">{summary.workload?.no_design_orders || 0}</span>
                <span className="workload-label">No Design Orders</span>
              </div>
              <div className="workload-item">
                <span className="workload-count">{summary.workload?.design_orders || 0}</span>
                <span className="workload-label">Design Orders</span>
              </div>
              <div className="workload-item priority">
                <span className="workload-count">{summary.workload?.priority_orders || 0}</span>
                <span className="workload-label">Priority Orders</span>
              </div>
              <div className="workload-item overdue">
                <span className="workload-count">{summary.workload?.overdue_orders || 0}</span>
                <span className="workload-label">Overdue Orders</span>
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
          <h3><Briefcase size={20} /> Your Business Dashboard</h3>
          <span className="role-badge seller-badge">Seller</span>
        </div>

        <div className="summary-grid">
          {/* Business Stats */}
          <div className="summary-section business-stats">
            <h4>Your Performance</h4>
            <div className="stats-row">
              <div className="stat-item">
                <span className="stat-value">{formatNumber(summary.total_orders)}</span>
                <span className="stat-label">Total Orders</span>
              </div>
              <div className="stat-item">
                <span className="stat-value">{formatCurrency(summary.total_sales)}</span>
                <span className="stat-label">Total Sales</span>
              </div>
              <div className="stat-item">
                <span className="stat-value">{formatCurrency(summary.total_profit)}</span>
                <span className="stat-label">Your Profit</span>
              </div>
              <div className="stat-item">
                <span className="stat-value">{formatCurrency(summary.avg_order_value)}</span>
                <span className="stat-label">Avg Order Value</span>
              </div>
            </div>
          </div>

          {/* Order Status */}
          <div className="summary-section order-status">
            <h4>Order Status</h4>
            <div className="status-grid">
              <div className="status-item">
                <span className="status-count">{summary.order_status?.pending || 0}</span>
                <span className="status-label">Pending</span>
              </div>
              <div className="status-item">
                <span className="status-count">{summary.order_status?.processing || 0}</span>
                <span className="status-label">Processing</span>
              </div>
              <div className="status-item">
                <span className="status-count">{summary.order_status?.shipped || 0}</span>
                <span className="status-label">Shipped</span>
              </div>
              <div className="status-item">
                <span className="status-count">{summary.order_status?.delivered || 0}</span>
                <span className="status-label">Delivered</span>
              </div>
            </div>
          </div>

          {/* Performance Metrics */}
          <div className="summary-section performance-metrics">
            <h4>Performance</h4>
            <div className="performance-grid">
              <div className="performance-item">
                <span className="performance-value">{formatPercentage(summary.performance?.success_rate)}</span>
                <span className="performance-label">Success Rate</span>
              </div>
              <div className="performance-item">
                <span className="performance-value">{summary.performance?.avg_fulfillment_time}</span>
                <span className="performance-label">Avg Fulfillment</span>
              </div>
              <div className="performance-item">
                <span className="performance-value">{summary.performance?.customer_rating}/5</span>
                <span className="performance-label">Customer Rating</span>
              </div>
              <div className="performance-item">
                <span className="performance-value">{formatPercentage(summary.performance?.return_rate)}</span>
                <span className="performance-label">Return Rate</span>
              </div>
            </div>
          </div>

          {/* Earnings */}
          <div className="summary-section earnings">
            <h4>Earnings</h4>
            <div className="earnings-grid">
              <div className="earnings-item">
                <span className="earnings-value">{formatCurrency(summary.earnings?.this_month)}</span>
                <span className="earnings-label">This Month</span>
              </div>
              <div className="earnings-item">
                <span className="earnings-value">{formatCurrency(summary.earnings?.last_month)}</span>
                <span className="earnings-label">Last Month</span>
              </div>
              <div className="earnings-item growth">
                <span className="earnings-value">{formatPercentage(summary.earnings?.growth)}</span>
                <span className="earnings-label">Growth</span>
              </div>
              <div className="earnings-item pending">
                <span className="earnings-value">{formatCurrency(summary.earnings?.pending_payout)}</span>
                <span className="earnings-label">Pending Payout</span>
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
