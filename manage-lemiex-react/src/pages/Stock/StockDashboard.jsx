import { useState, useEffect } from 'react';
import { useTranslation } from 'react-i18next';
import {
  LineChart, Line, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer,
  PieChart, Pie, Cell, Legend
} from 'recharts';
import api from '../../config/api';
import LoadingSpinner from '../../components/LoadingSpinner/LoadingSpinner';
import { formatDateTime } from '../../utils/datetime';
import './StockDashboard.css';

const COLORS = ['#6366f1', '#10b981', '#f59e0b', '#ef4444', '#06b6d4', '#8b5cf6'];

const CustomTooltip = ({ active, payload, label }) => {
  if (active && payload && payload.length) {
    return (
      <div style={{
        backgroundColor: 'rgba(17, 24, 39, 0.9)',
        border: '1px solid rgba(255,255,255,0.1)',
        backdropFilter: 'blur(8px)',
        padding: '12px 16px',
        borderRadius: '12px',
        boxShadow: '0 10px 15px -3px rgba(0, 0, 0, 0.5)',
        color: '#fff'
      }}>
        <p style={{ margin: 0, fontSize: '12px', color: '#9ca3af', fontWeight: 500 }}>{label}</p>
        <p style={{ margin: '4px 0 0', fontSize: '16px', fontWeight: 600, color: '#fff' }}>
          {payload[0].value.toLocaleString()} items
        </p>
      </div>
    );
  }
  return null;
};

const StockDashboard = () => {
  const { t } = useTranslation();
  const [loading, setLoading] = useState(true);
  const [summary, setSummary] = useState({
    total_items: 0,
    total_value: 0,
    low_stock_count: 0,
    out_of_stock_count: 0
  });
  const [analytics, setAnalytics] = useState({ history: [], distribution: [] });
  const [activities, setActivities] = useState([]);

  useEffect(() => {
    fetchDashboardData();
  }, []);

  const fetchDashboardData = async () => {
    try {
      setLoading(true);
      const [summaryRes, analyticsRes, activitiesRes] = await Promise.all([
        api.get('/stock/dashboard/summary'),
        api.get('/stock/dashboard/analytics'),
        api.get('/stock/dashboard/activities')
      ]);

      if (summaryRes.data.success) setSummary(summaryRes.data.data);
      if (analyticsRes.data.success) setAnalytics(analyticsRes.data.data);
      if (activitiesRes.data.success) setActivities(activitiesRes.data.data);

    } catch (error) {
      console.error('Failed to load stock dashboard data:', error);
    } finally {
      setLoading(false);
    }
  };

  const formatCurrency = (value) => {
    return new Intl.NumberFormat('vi-VN', {
      style: 'currency',
      currency: 'VND',
      maximumFractionDigits: 0
    }).format(value);
  };

  if (loading) {
    return (
      <div className="page-container">
        <LoadingSpinner />
      </div>
    );
  }

  return (
    <div className="page-container stock-dashboard">
      <div className="stock-dashboard-header">
        <h1>Tổng quan tồn kho</h1>
        <p style={{ color: '#6b7280' }}>Theo dõi và phân tích tồn kho theo thời gian thực</p>
      </div>

      {/* KPI Cards */}
      <div className="kpi-grid">
        <div className="kpi-card">
          <div className="kpi-content">
            <span className="kpi-label">Tổng sản phẩm</span>
            <span className="kpi-value">{summary.total_items.toLocaleString()}</span>
          </div>
        </div>
        <div className="kpi-card">
          <div className="kpi-content">
            <span className="kpi-label">Tổng giá trị</span>
            <span className="kpi-value">{formatCurrency(summary.total_value)}</span>
          </div>
        </div>
        <div className="kpi-card">
          <div className="kpi-content">
            <span className="kpi-label">Sắp hết hàng</span>
            <span className="kpi-value warning">{summary.low_stock_count}</span>
          </div>
        </div>
        <div className="kpi-card">
          <div className="kpi-content">
            <span className="kpi-label">Hết hàng</span>
            <span className="kpi-value danger">{summary.out_of_stock_count}</span>
          </div>
        </div>
      </div>

      {/* Charts Section */}
      <div className="analytics-grid">
        {/* Stock History Chart */}
        <div className="chart-card">
          <div className="chart-header">
            <h3>Xu hướng tồn kho</h3>
          </div>
          <div style={{ width: '100%', height: '350px' }}>
            <ResponsiveContainer width="100%" height="100%">
              <LineChart data={analytics.history} margin={{ top: 20, right: 20, left: 0, bottom: 0 }}>
                <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#e5e7eb" />
                <XAxis
                  dataKey="date"
                  axisLine={false}
                  tickLine={false}
                  tick={{ fontSize: 12, fill: '#6b7280' }}
                  tickFormatter={(d) => d.slice(5)}
                  dy={10}
                />
                <YAxis
                  axisLine={false}
                  tickLine={false}
                  tick={{ fontSize: 12, fill: '#6b7280' }}
                />
                <Tooltip content={<CustomTooltip />} cursor={{ stroke: '#9ca3af', strokeWidth: 1, strokeDasharray: '4 4' }} />
                <Line
                  type="monotone"
                  dataKey="total_stock"
                  stroke="#4f46e5"
                  strokeWidth={3}
                  dot={{ r: 4, stroke: '#4f46e5', strokeWidth: 2, fill: '#fff' }}
                  activeDot={{ r: 6, stroke: '#4f46e5', strokeWidth: 0, fill: '#4f46e5' }}
                  animationDuration={2000}
                />
              </LineChart>
            </ResponsiveContainer>
          </div>
        </div>

        {/* Category Distribution Chart - Donut */}
        <div className="chart-card">
          <div className="chart-header">
            <h3>Tồn kho theo kiểu dáng</h3>
          </div>
          <div style={{ width: '100%', height: '350px', position: 'relative' }}>
            <ResponsiveContainer width="100%" height="100%">
              <PieChart>
                <Pie
                  data={analytics.distribution}
                  cx="50%"
                  cy="50%"
                  innerRadius={70}
                  outerRadius={90}
                  paddingAngle={6}
                  dataKey="value"
                  cornerRadius={6}
                  stroke="none"
                >
                  {analytics.distribution.map((entry, index) => (
                    <Cell key={`cell-${index}`} fill={COLORS[index % COLORS.length]} />
                  ))}
                </Pie>
                <Tooltip
                  contentStyle={{
                    backgroundColor: 'rgba(17, 24, 39, 0.9)',
                    border: 'none',
                    borderRadius: '8px',
                    color: '#fff',
                    boxShadow: '0 4px 12px rgba(0,0,0,0.5)'
                  }}
                  itemStyle={{ color: '#fff' }}
                />
                <Legend
                  layout="horizontal"
                  verticalAlign="bottom"
                  align="center"
                  wrapperStyle={{ fontSize: '12px', paddingTop: '20px' }}
                />
              </PieChart>
            </ResponsiveContainer>
            {/* Center Text */}
            <div style={{
              position: 'absolute',
              top: '50%',
              left: '50%',
              transform: 'translate(-50%, -65%)',
              textAlign: 'center',
              pointerEvents: 'none'
            }}>
              <span style={{ display: 'block', fontSize: '12px', color: '#9ca3af', fontWeight: 500 }}>Tổng</span>
              <span style={{ fontSize: '24px', fontWeight: 700, color: '#1f2937' }}>{summary.total_items.toLocaleString()}</span>
            </div>
          </div>
        </div>
      </div>

      {/* Recent Activity Section */}
      <div className="activity-card">
        <div className="chart-header">
          <h3>Hoạt động kho gần đây</h3>
        </div>
        <table className="activity-table">
          <thead>
            <tr>
              <th>Thời gian</th>
              <th>Người dùng</th>
              <th>Thao tác</th>
              <th>Biến thể sản phẩm</th>
              <th>Thay đổi số lượng</th>
              <th>Tồn kho mới</th>
            </tr>
          </thead>
          <tbody>
            {activities.length > 0 ? (
              activities.map(log => (
                <tr key={log.id}>
                  <td>{formatDateTime(log.created_at)}</td>
                  <td>{log.user}</td>
                  <td>
                    <span className={`badge badge-${log.action === 'import' ? 'import' : log.action === 'export' ? 'export' : 'edit'}`}>
                      {log.action ? log.action.toUpperCase() : 'UNKNOWN'}
                    </span>
                  </td>
                  <td>
                    <div style={{ display: 'flex', flexDirection: 'column' }}>
                      <span style={{ fontWeight: 500 }}>{log.variant}</span>
                      <span style={{ fontSize: '12px', color: '#9ca3af' }}>SKU: {log.sku}</span>
                    </div>
                  </td>
                  <td style={{ fontWeight: 600, color: log.quantity_change > 0 ? '#15803d' : '#b91c1c' }}>
                    {log.quantity_change > 0 ? '+' : ''}{log.quantity_change}
                  </td>
                  <td>{log.new_stock}</td>
                </tr>
              ))
            ) : (
              <tr>
                <td colSpan="6" style={{ textAlign: 'center', padding: '24px' }}>Không có hoạt động gần đây</td>
              </tr>
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
};

export default StockDashboard;
