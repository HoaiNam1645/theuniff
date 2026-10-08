import { useState, useEffect, useMemo } from 'react';
import { DISPLAY_TZ } from '../../utils/datetime';
import { useTranslation } from 'react-i18next';
import {
  BarChart, Bar, XAxis, YAxis, CartesianGrid,
  Tooltip, ResponsiveContainer,
  LineChart, Line
} from 'recharts';
import { Package, Trophy, AlertTriangle, Calendar, ArrowUp, ArrowDown, ChevronUp, ChevronDown, ChevronsUpDown } from 'lucide-react';
import LoadingSpinner from '../../components/LoadingSpinner/LoadingSpinner';
import dashboardService from '../../services/dashboardService';
import authService from '../../services/authService';
import { getUserRole } from '../../utils/permissions';
import './Dashboard.css';

/* ==================== Constants ==================== */

const PRODUCT_COLORS = ['#8b5cf6', '#ec4899', '#f59e0b', '#10b981', '#3b82f6'];

const TRANSACTION_COLORS = {
  deposit: '#10b981',
  withdrawal: '#ef4444',
  payment: '#3b82f6',
  refund: '#f59e0b',
  other: '#6b7280',
};

const PAYMENT_STATUS_COLORS = {
  paid: '#10b981',
  pending: '#f59e0b',
  processing: '#3b82f6',
  completed: '#10b981',
  cancelled: '#ef4444',
  refunded: '#8b5cf6',
  unpaid: '#ef4444',
};

// Production pipeline — keys match FulfillStatusSelect (source of truth)
const PRODUCTION_FLOW = [
  { key: 'new_order', color: '#8b5cf6' },
  { key: 'confirm', color: '#667eea' },
  { key: 'producing', color: '#f59e0b' },
  { key: 'shipped', color: '#10b981' },
];

const FUNNEL_CELL_SIZE = 50;

// Chart axis/grid colors that read acceptably in both light and dark themes
const AXIS_TICK = '#94a3b8';
const GRID_STROKE = 'rgba(148, 163, 184, 0.25)';

/* ==================== Helpers ==================== */

const formatCurrency = (amount) =>
  new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD', maximumFractionDigits: 2 }).format(amount || 0);

const formatNumber = (num) => new Intl.NumberFormat('en-US').format(num || 0);

const formatShortDate = (value) => {
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return value;
  return `${date.getDate()}/${date.getMonth() + 1}`;
};

const getGrowthColor = (growth) => {
  if (growth > 0) return 'growth-up';
  if (growth < 0) return 'growth-down';
  return 'growth-flat';
};

// Order the product series by total volume so the strongest products draw first
const rankProductSeries = (rows, keys) =>
  [...keys]
    .map((key) => ({
      key,
      total: rows.reduce((sum, row) => sum + (typeof row[key] === 'number' ? Number(row[key]) : 0), 0),
    }))
    .sort((a, b) => b.total - a.total)
    .map((item) => item.key);

/* ==================== Chart tooltips ==================== */

const ProductSalesTooltip = ({ active, payload, label }) => {
  if (!active || !payload?.length) return null;
  const rows = payload
    .filter((e) => typeof e.value === 'number' && Number(e.value) > 0)
    .sort((a, b) => Number(b.value) - Number(a.value));
  if (rows.length === 0) return null;
  return (
    <div className="db-tooltip">
      <div className="db-tooltip-label">{label}</div>
      <div className="db-tooltip-rows">
        {rows.map((entry) => (
          <div key={String(entry.dataKey)} className="db-tooltip-row">
            <span className="db-tooltip-name">
              <span className="db-dot" style={{ backgroundColor: entry.color }} />
              {entry.name}
            </span>
            <strong>{formatNumber(Number(entry.value))}</strong>
          </div>
        ))}
      </div>
    </div>
  );
};

const MoneyTooltip = ({ active, payload, label }) => {
  if (!active || !payload?.length) return null;
  const total = payload.reduce((sum, e) => sum + (e.value || 0), 0);
  return (
    <div className="db-tooltip">
      <div className="db-tooltip-label">{label}</div>
      <div className="db-tooltip-rows">
        {payload.map((entry, i) => (
          <div key={i} className="db-tooltip-row">
            <span className="db-tooltip-name">
              <span className="db-dot" style={{ backgroundColor: entry.color }} />
              {entry.name}
            </span>
            <strong>{formatCurrency(entry.value || 0)}</strong>
          </div>
        ))}
      </div>
      <div className="db-tooltip-total">
        <span>Total</span>
        <strong>{formatCurrency(total)}</strong>
      </div>
    </div>
  );
};

const OrderCountTooltip = ({ active, payload, label }) => {
  if (!active || !payload?.length) return null;
  return (
    <div className="db-tooltip">
      <div className="db-tooltip-label">{label}</div>
      <div className="db-tooltip-row">
        <span className="db-tooltip-name">
          <span className="db-dot" style={{ backgroundColor: '#3b82f6' }} />
          Orders
        </span>
        <strong>{formatNumber(payload[0]?.value || 0)}</strong>
      </div>
    </div>
  );
};

/* ==================== Reusable cards ==================== */

const CompactStatsCard = ({ title, rows }) => (
  <div className="db-card db-compact-card">
    <div className="db-compact-title">{title}</div>
    <div className="db-compact-rows">
      {rows.map((row) => (
        <div key={row.label} className="db-compact-row">
          <span className="db-compact-label">{row.label}</span>
          <span className="db-compact-value-wrap">
            <span className={`db-compact-value ${row.tone ? `tone-${row.tone}` : ''}`}>{row.value}</span>
            {typeof row.growth === 'number' && (
              <span className={`db-growth ${getGrowthColor(row.growth)}`}>
                {row.growth > 0 ? <ArrowUp size={16} /> : row.growth < 0 ? <ArrowDown size={16} /> : null}
                {Math.abs(row.growth).toFixed(1)}%
              </span>
            )}
          </span>
        </div>
      ))}
    </div>
  </div>
);

const StatusBreakdownCard = ({ title, totalLabel, total, entries, colorMap, emptyText }) => (
  <div className="db-card db-breakdown-card">
    <div className="db-breakdown-head">
      <span className="db-compact-title">{title}</span>
      <span className="db-breakdown-total-label">{totalLabel}</span>
    </div>
    <div className="db-breakdown-total">{formatNumber(total)}</div>
    {entries.length > 0 ? (
      <div className="db-breakdown-list">
        {entries.slice(0, 6).map(([key, count]) => {
          const pct = total > 0 ? (count / total) * 100 : 0;
          const color = colorMap[key] || '#94a3b8';
          return (
            <div key={key} className="db-breakdown-item">
              <div className="db-breakdown-row">
                <span className="db-breakdown-name">
                  <span className="db-dot-sm" style={{ backgroundColor: color }} />
                  {key.replaceAll('_', ' ')}
                </span>
                <span className="db-breakdown-count">{formatNumber(count)}</span>
              </div>
              <div className="db-breakdown-track">
                <div className="db-breakdown-fill" style={{ width: `${pct}%`, backgroundColor: color }} />
              </div>
            </div>
          );
        })}
      </div>
    ) : (
      <div className="db-empty">{emptyText}</div>
    )}
  </div>
);

const RankingTable = ({ title, subtitle, icon, iconClass, rankLabel, nameLabel, metricLabel, rows, emptyText }) => (
  <div className="db-card db-ranking-card">
    <div className="db-ranking-head">
      <div className={`db-ranking-icon ${iconClass}`}>{icon}</div>
      <div className="db-ranking-titles">
        <div className="db-ranking-title">{title}</div>
        {subtitle && <div className="db-ranking-subtitle">{subtitle}</div>}
      </div>
    </div>
    {rows.length > 0 ? (
      <div className="db-ranking-table">
        <div className="db-ranking-header-row">
          <span>{rankLabel}</span>
          <span>{nameLabel}</span>
          <span className="db-right">{metricLabel}</span>
        </div>
        <div className="db-ranking-body">
          {rows.map((row, index) => (
            <div key={`${row.name}-${index}`} className="db-ranking-row">
              <span className={`db-rank rank-${index < 3 ? index + 1 : 'n'}`}>#{index + 1}</span>
              <span className="db-ranking-name">{row.name}</span>
              <span className="db-ranking-value">{row.value}</span>
            </div>
          ))}
        </div>
      </div>
    ) : (
      <div className="db-empty">{emptyText}</div>
    )}
  </div>
);

const FulfillFunnel = ({ entries, emptyText, flowLabels }) => {
  const countMap = Object.fromEntries(entries);
  const flowCounts = PRODUCTION_FLOW.map((s) => countMap[s.key] || 0);
  const max = Math.max(...flowCounts, 1);
  const totalCells = Math.ceil(max / FUNNEL_CELL_SIZE) || 1;
  const total = entries.reduce((sum, [, v]) => sum + v, 0);

  if (total === 0) return <div className="db-empty">{emptyText}</div>;

  return (
    <div className="db-funnel">
      {PRODUCTION_FLOW.map((stage, index) => {
        const count = countMap[stage.key] || 0;
        const fullCells = Math.floor(count / FUNNEL_CELL_SIZE);
        const remainder = (count % FUNNEL_CELL_SIZE) / FUNNEL_CELL_SIZE;
        return (
          <div key={stage.key}>
            <div className="db-funnel-stage">
              <div className="db-funnel-label">{flowLabels[stage.key] || stage.key}</div>
              <div className="db-funnel-cells">
                {Array.from({ length: totalCells }).map((_, i) => {
                  const isFull = i < fullCells;
                  const isPartial = i === fullCells && remainder > 0;
                  return (
                    <div key={i} className="db-funnel-cell">
                      {isFull ? (
                        <div className="db-funnel-fill" style={{ backgroundColor: stage.color }} />
                      ) : isPartial ? (
                        <div className="db-funnel-fill" style={{ width: `${remainder * 100}%`, backgroundColor: stage.color }} />
                      ) : null}
                    </div>
                  );
                })}
              </div>
              <div className="db-funnel-count">{formatNumber(count)}</div>
            </div>
            {index < PRODUCTION_FLOW.length - 1 && <div className="db-funnel-connector" />}
          </div>
        );
      })}
    </div>
  );
};

/* ==================== Icons ==================== */

const IconPackage = <Package size={20} />;

const IconTrophy = <Trophy size={20} />;

/* ==================== Skeleton ==================== */

const DashboardSkeleton = () => (
  <div className="db-skeleton">
    <div className="db-skel-head">
      <div>
        <div className="db-skel db-skel-title" />
        <div className="db-skel db-skel-subtitle" />
      </div>
      <div className="db-skel db-skel-range" />
    </div>
    <div className="db-grid-3">
      {Array.from({ length: 3 }).map((_, i) => (
        <div key={i} className="db-skel db-skel-card" />
      ))}
    </div>
    <div className="db-grid-2">
      <div className="db-skel db-skel-chart" />
      <div className="db-skel db-skel-chart" />
    </div>
  </div>
);

/* ==================== Page ==================== */

const Dashboard = () => {
  const { t } = useTranslation();
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [timeRange, setTimeRange] = useState('30');
  const [showCustom, setShowCustom] = useState(false);
  const [rangeInput, setRangeInput] = useState({ start: '', end: '' });
  const [appliedRange, setAppliedRange] = useState({ start: '', end: '' });
  const [stats, setStats] = useState(null);
  const [shopSort, setShopSort] = useState({ key: 'total', dir: 'desc' });

  const user = authService.getUser();
  const userRole = getUserRole(user);
  const isStaff = userRole === 'Staff';
  const isSeller = userRole === 'Seller' || userRole === 'SellerPartner';
  const isCustom = Boolean(appliedRange.start && appliedRange.end);

  useEffect(() => {
    let active = true;
    const load = async () => {
      try {
        setLoading(true);
        setError(null);
        const params = { time_range: timeRange };
        if (appliedRange.start && appliedRange.end) {
          params.start_date = appliedRange.start;
          params.end_date = appliedRange.end;
        }
        const response = await dashboardService.getStatistics(params);
        if (active && response.code === 200) setStats(response.data);
      } catch (err) {
        if (active) setError(err.response?.data?.message || t('dashboard.failedToLoad'));
      } finally {
        if (active) setLoading(false);
      }
    };
    load();
    return () => { active = false; };
  }, [timeRange, appliedRange, t]);

  const handlePreset = (value) => {
    setAppliedRange({ start: '', end: '' });
    setRangeInput({ start: '', end: '' });
    setShowCustom(false);
    setTimeRange(value);
  };

  const handleApplyRange = () => {
    if (rangeInput.start && rangeInput.end) {
      setAppliedRange({ ...rangeInput });
      setShowCustom(false);
    }
  };

  const handleClearRange = () => {
    setAppliedRange({ start: '', end: '' });
    setRangeInput({ start: '', end: '' });
    setShowCustom(false);
  };

  const recentOrders = useMemo(() => stats?.recent_orders || [], [stats]);

  // Seller/store ranking — prefer authoritative shop_stats (full-period),
  // fall back to deriving order counts per store from recent orders.
  const topSellers = useMemo(() => {
    const shops = stats?.shop_stats || [];
    if (shops.length > 0) {
      return [...shops]
        .map((s) => ({ name: s.shop_name || 'Unknown', count: s.total || 0 }))
        .sort((a, b) => b.count - a.count)
        .slice(0, 10);
    }
    const map = new Map();
    recentOrders.forEach((order) => {
      const name = order.store_name || 'Unknown';
      map.set(name, (map.get(name) || 0) + 1);
    });
    return Array.from(map.entries())
      .sort((a, b) => b[1] - a[1])
      .slice(0, 10)
      .map(([name, count]) => ({ name, count }));
  }, [stats, recentOrders]);

  const productSalesChart = useMemo(() => stats?.product_sales_chart || [], [stats]);
  const productSeries = useMemo(() => stats?.top_product_names || [], [stats]);
  const displayedSeries = useMemo(
    () => rankProductSeries(productSalesChart, productSeries).slice(0, 4),
    [productSalesChart, productSeries]
  );
  const revenueChart = useMemo(() => stats?.revenue_chart || [], [stats]);
  const transactionChart = useMemo(() => stats?.transaction_chart || [], [stats]);

  const paymentStatuses = useMemo(() => {
    const keys = new Set();
    revenueChart.forEach((p) => Object.entries(p).forEach(([k, v]) => {
      if (k !== 'date' && typeof v === 'number' && v > 0) keys.add(k);
    }));
    return Array.from(keys);
  }, [revenueChart]);

  const transactionTypes = useMemo(() => {
    const keys = new Set();
    transactionChart.forEach((p) => Object.keys(p).forEach((k) => { if (k !== 'date') keys.add(k); }));
    return Array.from(keys);
  }, [transactionChart]);

  if (loading) {
    return (
      <div className="dashboard-page">
        <DashboardSkeleton />
      </div>
    );
  }

  if (error || !stats) {
    return (
      <div className="dashboard-page">
        <div className="alert alert-error">
          <span className="alert-icon"><AlertTriangle size={16} /></span>
          <div>
            <strong>{t('common.error')}:</strong> {error || t('dashboard.failedToLoad')}
          </div>
        </div>
      </div>
    );
  }

  const overview = stats.overview || {};
  const paymentStatusEntries = Object.entries(stats.orders_by_payment_status || {});
  const fulfillStatusEntries = Object.entries(stats.orders_by_fulfill_status || {});
  const topProducts = stats.top_products || [];
  const orderCountChart = stats.order_count_chart || [];
  const transactionSummary = stats.transaction_summary;
  const shopStats = stats.shop_stats || [];
  const updatedLabel = `${t('dashboard.ranking.updated')} ${new Date().toLocaleDateString('vi-VN', { timeZone: DISPLAY_TZ })}`;

  // Client-side sort for the shop stats table (amount-based for money columns)
  const SHOP_SORT_FIELDS = {
    total: 'total',
    refund: 'refund',
    paid: 'paid_amount',
    processing: 'processing_amount',
    on_hold: 'on_hold_amount',
    sellers: 'seller_count',
  };
  const sortedShops = [...shopStats].sort((a, b) => {
    const field = SHOP_SORT_FIELDS[shopSort.key] || 'total';
    const av = Number(a[field]) || 0;
    const bv = Number(b[field]) || 0;
    return shopSort.dir === 'asc' ? av - bv : bv - av;
  });
  const toggleShopSort = (key) =>
    setShopSort((prev) =>
      prev.key === key ? { key, dir: prev.dir === 'desc' ? 'asc' : 'desc' } : { key, dir: 'desc' }
    );
  const sortableTh = (key, label) => (
    <th className="db-sortable" onClick={() => toggleShopSort(key)}>
      <span className="db-th-inner">
        {label}
        <span className={`db-sort-icon ${shopSort.key === key ? 'active' : ''}`}>
          {shopSort.key === key
            ? (shopSort.dir === 'asc' ? <ChevronUp size={16} /> : <ChevronDown size={16} />)
            : <ChevronsUpDown size={16} />}
        </span>
      </span>
    </th>
  );

  const presets = [
    { value: '1', label: t('dashboard.timeRange.today') },
    { value: '2', label: t('dashboard.timeRange.yesterday') },
    { value: '7', label: t('dashboard.timeRange.last7DaysShort') },
    { value: '30', label: t('dashboard.timeRange.last30DaysShort') },
    { value: '90', label: t('dashboard.timeRange.last90DaysShort') },
    { value: '365', label: t('dashboard.timeRange.lastYearShort') },
  ];

  return (
    <div className="dashboard-page">
      {/* Header */}
      <div className="db-header">
        <div className="db-header-text">
          <h1 className="db-title">{t('dashboard.title')}</h1>
          <p className="db-subtitle">{t('dashboard.subtitle')}</p>
        </div>

        <div className="db-range">
          <div className="db-range-label">{t('dashboard.timeRange.label')}</div>
          <div className="db-range-controls">
            <div className="db-segment">
              {presets.map((p) => (
                <button
                  key={p.value}
                  className={`db-segment-btn ${!isCustom && timeRange === p.value ? 'active' : ''}`}
                  onClick={() => handlePreset(p.value)}
                >
                  {p.label}
                </button>
              ))}
            </div>
            <div className="db-custom-wrap">
              <button
                className={`db-custom-btn ${isCustom ? 'active' : ''}`}
                onClick={() => setShowCustom((s) => !s)}
              >
                <Calendar size={16} className="db-cal-icon" />
                {isCustom ? (
                  <span className="db-tnum">{appliedRange.start} – {appliedRange.end}</span>
                ) : (
                  <span className="db-muted">{t('dashboard.timeRange.custom')}</span>
                )}
              </button>
              {showCustom && (
                <div className="db-custom-panel">
                  <label className="db-custom-field">
                    <span>{t('dashboard.timeRange.startDate')}</span>
                    <input
                      type="date"
                      value={rangeInput.start}
                      max={rangeInput.end || undefined}
                      onChange={(e) => setRangeInput((r) => ({ ...r, start: e.target.value }))}
                    />
                  </label>
                  <label className="db-custom-field">
                    <span>{t('dashboard.timeRange.endDate')}</span>
                    <input
                      type="date"
                      value={rangeInput.end}
                      min={rangeInput.start || undefined}
                      onChange={(e) => setRangeInput((r) => ({ ...r, end: e.target.value }))}
                    />
                  </label>
                  <div className="db-custom-actions">
                    {isCustom && (
                      <button className="db-btn-ghost" onClick={handleClearRange}>
                        {t('dashboard.timeRange.clear')}
                      </button>
                    )}
                    <button
                      className="db-btn-primary"
                      disabled={!rangeInput.start || !rangeInput.end}
                      onClick={handleApplyRange}
                    >
                      {t('dashboard.timeRange.apply')}
                    </button>
                  </div>
                </div>
              )}
            </div>
          </div>
          {isSeller && <p className="db-scope-note">{t('dashboard.sellerScope')}</p>}
        </div>
      </div>

      {/* Compact overview cards */}
      <div className={`db-grid-${isStaff ? '2' : '3'}`}>
        <CompactStatsCard
          title={t('dashboard.overview.orders')}
          rows={[
            { label: t('dashboard.row.total'), value: formatNumber(overview.total_orders) },
            { label: t('dashboard.row.producing'), value: formatNumber(stats.orders_by_fulfill_status?.producing || 0) },
            { label: t('dashboard.row.shipping'), value: formatNumber(stats.orders_by_fulfill_status?.shipped || 0), tone: 'positive' },
            { label: t('dashboard.row.onHold'), value: formatNumber(stats.orders_by_fulfill_status?.on_hold || 0), tone: 'negative' },
          ]}
        />

        {!isStaff && (
          <CompactStatsCard
            title={t('dashboard.overview.revenue')}
            rows={[
              { label: t('dashboard.row.totalRevenue'), value: formatCurrency(overview.total_revenue), tone: 'positive' },
              { label: t('dashboard.row.thisPeriod'), value: formatCurrency(overview.revenue_this_period), tone: 'positive', growth: overview.revenue_growth },
              ...(transactionSummary
                ? [
                    { label: t('dashboard.row.paid'), value: formatCurrency(transactionSummary.total_payments) },
                    { label: t('dashboard.row.pendingApproval'), value: formatNumber(transactionSummary.pending_transactions), tone: 'muted' },
                  ]
                : []),
            ]}
          />
        )}

        <CompactStatsCard
          title={t('dashboard.overview.productsStock')}
          rows={[
            { label: t('dashboard.row.products'), value: formatNumber(overview.total_products) },
            { label: t('dashboard.row.variants'), value: `${formatNumber(overview.total_variants)} · ${formatNumber(overview.active_variants)} ${t('dashboard.row.active')}` },
            { label: t('dashboard.row.stock'), value: formatNumber(overview.total_stock) },
            { label: t('dashboard.row.lowStock'), value: formatNumber(overview.low_stock_variants), tone: (overview.low_stock_variants || 0) > 0 ? 'negative' : 'muted' },
          ]}
        />
      </div>

      {/* Payment breakdown + financials */}
      {!isStaff && (
        <div className="db-grid-2">
          <StatusBreakdownCard
            title={t('dashboard.breakdown.paymentTitle')}
            totalLabel={`${formatNumber(overview.total_orders)} ${t('dashboard.breakdown.ordersUnit')}`}
            total={overview.total_orders || 0}
            entries={paymentStatusEntries}
            colorMap={PAYMENT_STATUS_COLORS}
            emptyText={t('dashboard.empty')}
          />
          {transactionSummary && (
            <CompactStatsCard
              title={t('dashboard.financials.title')}
              rows={[
                { label: t('dashboard.row.deposits'), value: formatCurrency(transactionSummary.total_deposits), tone: 'positive' },
                { label: t('dashboard.row.withdrawals'), value: formatCurrency(transactionSummary.total_withdrawals), tone: 'negative' },
                { label: t('dashboard.row.payments'), value: formatCurrency(transactionSummary.total_payments) },
                { label: t('dashboard.row.txThisPeriod'), value: formatNumber(transactionSummary.transactions_this_period), tone: 'muted' },
              ]}
            />
          )}
        </div>
      )}

      {/* Ranking tables */}
      <div className={`db-grid-${isSeller ? '1' : '2'}`}>
        <RankingTable
          title={t('dashboard.ranking.productsTitle')}
          subtitle={updatedLabel}
          icon={IconPackage}
          iconClass="icon-violet"
          rankLabel={t('dashboard.ranking.rank')}
          nameLabel={t('dashboard.ranking.productName')}
          metricLabel={t('dashboard.ranking.unitsSold')}
          rows={topProducts.slice(0, 10).map((p) => ({
            name: p.product_name || t('dashboard.empty'),
            value: `${formatNumber(p.total_quantity)} ${t('dashboard.ranking.units')}`,
          }))}
          emptyText={t('dashboard.ranking.noProducts')}
        />
        {!isSeller && (
          <RankingTable
            title={t('dashboard.ranking.sellersTitle')}
            subtitle={updatedLabel}
            icon={IconTrophy}
            iconClass="icon-amber"
            rankLabel={t('dashboard.ranking.rank')}
            nameLabel={t('dashboard.ranking.seller')}
            metricLabel={t('dashboard.shop.total')}
            rows={topSellers.map((s) => ({ name: s.name, value: formatNumber(s.count) }))}
            emptyText={t('dashboard.ranking.noSellers')}
          />
        )}
      </div>

      {/* Shop stats table — Admin/Support only (contains $ amounts) */}
      {!isStaff && !isSeller && (
        <div className="db-card db-shop-card">
          <p className="db-card-title">{t('dashboard.shop.title')}</p>
          {shopStats.length > 0 ? (
            <div className="db-table-scroll">
              <table className="db-shop-table">
                <thead>
                  <tr>
                    <th>{t('dashboard.shop.index')}</th>
                    <th>{t('dashboard.shop.name')}</th>
                    {sortableTh('total', t('dashboard.shop.total'))}
                    {sortableTh('refund', t('dashboard.shop.refund'))}
                    {sortableTh('paid', t('dashboard.shop.paid'))}
                    {sortableTh('processing', t('dashboard.shop.processing'))}
                    {sortableTh('on_hold', t('dashboard.shop.onHold'))}
                    {sortableTh('sellers', t('dashboard.shop.sellers'))}
                  </tr>
                </thead>
                <tbody>
                  {sortedShops.map((shop, index) => (
                    <tr key={shop.shop_id ?? shop.shop_name ?? index}>
                      <td className="db-muted">{index + 1}</td>
                      <td className="db-strong">{shop.shop_name || '—'}</td>
                      <td className="db-tnum">{formatNumber(shop.total)}</td>
                      <td className="db-tnum">
                        {(shop.refund || 0) > 0 ? (
                          <span>{formatNumber(shop.refund)} <span className="db-muted">({(shop.refund_pct || 0).toFixed(1)}%)</span></span>
                        ) : (
                          <span className="db-dash">—</span>
                        )}
                      </td>
                      <td className="db-tnum">
                        <span className="db-pos">{formatCurrency(shop.paid_amount)}</span>
                        <span className="db-muted"> ({formatNumber(shop.paid)})</span>
                      </td>
                      <td className="db-tnum">
                        <span className="db-info">{formatCurrency(shop.processing_amount)}</span>
                        <span className="db-muted"> ({formatNumber(shop.processing)})</span>
                      </td>
                      <td className="db-tnum">
                        {(shop.on_hold || 0) > 0 ? (
                          <>
                            <span className="db-warn">{formatCurrency(shop.on_hold_amount)}</span>
                            <span className="db-muted"> ({formatNumber(shop.on_hold)})</span>
                          </>
                        ) : (
                          <span className="db-dash">—</span>
                        )}
                      </td>
                      <td className="db-tnum">{formatNumber(shop.seller_count)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          ) : (
            <div className="db-empty">{t('dashboard.shop.noData')}</div>
          )}
        </div>
      )}

      {/* Charts row 1 */}
      <div className={`db-grid-${isStaff ? '1' : '2'}`}>
        <div className="db-card db-chart-card">
          <div className="db-chart-head">
            <h3 className="db-chart-title">{t('dashboard.charts.productSalesQuantity')}</h3>
            <p className="db-chart-subtitle">{t('dashboard.charts.top5Products')}</p>
          </div>
          {productSalesChart.length > 0 ? (
            <>
              <div className="db-chart-box">
                <ResponsiveContainer width="100%" height="100%">
                  <LineChart data={productSalesChart} margin={{ top: 8, right: 16, bottom: 8, left: 0 }}>
                    <CartesianGrid stroke={GRID_STROKE} strokeDasharray="4 4" vertical={false} />
                    <XAxis dataKey="date" tickFormatter={formatShortDate} fontSize={12} tickLine={false} axisLine={false} dy={6} tick={{ fill: AXIS_TICK }} />
                    <YAxis fontSize={12} allowDecimals={false} tickLine={false} axisLine={false} width={36} tick={{ fill: AXIS_TICK }} />
                    <Tooltip cursor={{ stroke: 'rgba(59,130,246,0.35)', strokeDasharray: '4 4' }} content={<ProductSalesTooltip />} />
                    {displayedSeries.map((name, index) => (
                      <Line
                        key={name}
                        dataKey={name}
                        type="linear"
                        stroke={PRODUCT_COLORS[index % PRODUCT_COLORS.length]}
                        strokeWidth={index === 0 ? 3 : 2}
                        dot={false}
                        activeDot={{ r: 5, fill: PRODUCT_COLORS[index % PRODUCT_COLORS.length], stroke: '#fff', strokeWidth: 2 }}
                      />
                    ))}
                  </LineChart>
                </ResponsiveContainer>
              </div>
              <div className="db-legend">
                {displayedSeries.map((name, index) => (
                  <div key={name} className="db-legend-item">
                    <span className="db-dot-sm" style={{ backgroundColor: PRODUCT_COLORS[index % PRODUCT_COLORS.length] }} />
                    <span>{name}</span>
                  </div>
                ))}
              </div>
            </>
          ) : (
            <div className="db-chart-empty">{t('dashboard.charts.noSalesData')}</div>
          )}
        </div>

        {!isStaff && (
          <div className="db-card db-chart-card">
            <div className="db-chart-head">
              <h3 className="db-chart-title">{t('dashboard.charts.revenueByPaymentStatus')}</h3>
              <p className="db-chart-subtitle">{t('dashboard.charts.dailyBreakdown')}</p>
            </div>
            {revenueChart.length > 0 && paymentStatuses.length > 0 ? (
              <div className="db-chart-box">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={revenueChart}>
                    <CartesianGrid stroke={GRID_STROKE} strokeDasharray="3 3" vertical={false} />
                    <XAxis dataKey="date" tickFormatter={formatShortDate} fontSize={12} tick={{ fill: AXIS_TICK }} tickLine={false} axisLine={false} />
                    <YAxis fontSize={12} tick={{ fill: AXIS_TICK }} tickLine={false} axisLine={false} tickFormatter={(v) => `$${Math.round(Number(v) / 1000)}k`} />
                    <Tooltip content={<MoneyTooltip />} />
                    {paymentStatuses.map((status, index) => (
                      <Bar key={status} dataKey={status} stackId="revenue" fill={PAYMENT_STATUS_COLORS[status] || PRODUCT_COLORS[index % PRODUCT_COLORS.length]} name={status.replace('_', ' ')} />
                    ))}
                  </BarChart>
                </ResponsiveContainer>
              </div>
            ) : (
              <div className="db-chart-empty">{t('dashboard.charts.noRevenueData')}</div>
            )}
          </div>
        )}
      </div>

      {/* Charts row 2 */}
      <div className={`db-grid-${isStaff ? '1' : '2'}`}>
        <div className="db-card db-chart-card">
          <div className="db-chart-head">
            <h3 className="db-chart-title">{t('dashboard.charts.dailyOrders')}</h3>
            <p className="db-chart-subtitle">{t('dashboard.charts.ordersPerDay')}</p>
          </div>
          {orderCountChart.length > 0 ? (
            <div className="db-chart-box">
              <ResponsiveContainer width="100%" height="100%">
                <LineChart data={orderCountChart} margin={{ top: 8, right: 12, bottom: 12, left: 0 }}>
                  <CartesianGrid stroke={GRID_STROKE} strokeDasharray="4 4" vertical={false} />
                  <XAxis dataKey="date" tickFormatter={formatShortDate} fontSize={12} tickLine={false} axisLine={false} dy={6} tick={{ fill: AXIS_TICK }} />
                  <YAxis allowDecimals={false} fontSize={12} tickLine={false} axisLine={false} width={32} tick={{ fill: AXIS_TICK }} />
                  <Tooltip content={<OrderCountTooltip />} />
                  <Line type="monotone" dataKey="orders" stroke="#3b82f6" strokeWidth={2} dot={false} activeDot={{ r: 5, fill: '#3b82f6', stroke: '#fff', strokeWidth: 2 }} />
                </LineChart>
              </ResponsiveContainer>
            </div>
          ) : (
            <div className="db-chart-empty">{t('dashboard.charts.noOrderData')}</div>
          )}
        </div>

        {!isStaff && (
          <div className="db-card db-chart-card">
            <div className="db-chart-head">
              <h3 className="db-chart-title">{t('dashboard.charts.transactionsOverview')}</h3>
              <p className="db-chart-subtitle">{t('dashboard.charts.dailyTransactions')}</p>
            </div>
            {transactionChart.length > 0 && transactionTypes.length > 0 ? (
              <div className="db-chart-box">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={transactionChart}>
                    <CartesianGrid stroke={GRID_STROKE} strokeDasharray="3 3" vertical={false} />
                    <XAxis dataKey="date" tickFormatter={formatShortDate} fontSize={12} tick={{ fill: AXIS_TICK }} tickLine={false} axisLine={false} />
                    <YAxis fontSize={12} tick={{ fill: AXIS_TICK }} tickLine={false} axisLine={false} tickFormatter={(v) => `$${Math.round(Number(v) / 1000)}k`} />
                    <Tooltip content={<MoneyTooltip />} />
                    {transactionTypes.map((type) => (
                      <Bar key={type} dataKey={type} stackId="transactions" fill={TRANSACTION_COLORS[type] || TRANSACTION_COLORS.other} name={type.charAt(0).toUpperCase() + type.slice(1)} />
                    ))}
                  </BarChart>
                </ResponsiveContainer>
              </div>
            ) : (
              <div className="db-chart-empty">{t('dashboard.charts.noTransactionData')}</div>
            )}
          </div>
        )}
      </div>

      {/* Production pipeline funnel */}
      <div className="db-card db-funnel-card">
        <div className="db-chart-head">
          <h3 className="db-chart-title">{t('dashboard.cards.ordersByFulfillStatus')}</h3>
        </div>
        <FulfillFunnel
          entries={fulfillStatusEntries}
          emptyText={t('dashboard.empty')}
          flowLabels={{
            new_order: t('dashboard.funnel.newOrder'),
            confirm: t('dashboard.funnel.confirmed'),
            producing: t('dashboard.funnel.producing'),
            shipped: t('dashboard.funnel.shipped'),
          }}
        />
      </div>
    </div>
  );
};

export default Dashboard;
