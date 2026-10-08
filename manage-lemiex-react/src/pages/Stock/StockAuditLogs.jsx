import { useState, useEffect } from 'react';
import { useTranslation } from 'react-i18next';
import { AlertTriangle, ClipboardList } from 'lucide-react';
import { useToast } from '../../contexts/ToastContext';
import DataTable from '../../components/DataTable/DataTable';
import LoadingSpinner from '../../components/LoadingSpinner/LoadingSpinner';
import Pagination from '../../components/Pagination/Pagination';
import VariantProductionsModal from '../../components/VariantProductionsModal/VariantProductionsModal';
import stockAuditLogService from '../../services/stockAuditLogService';
import { formatDateTime } from '../../utils/datetime';
import './StockAuditLogs.css';
import PageHeader from '../../components/PageHeader/PageHeader';

const StockAuditLogs = () => {
  const { t } = useTranslation();
  const toast = useToast();

  // Data states
  const [logs, setLogs] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);

  // Pagination
  const [currentPage, setCurrentPage] = useState(1);
  const [totalPages, setTotalPages] = useState(1);
  const [totalLogs, setTotalLogs] = useState(0);
  const [perPage, setPerPage] = useState(20);

  // Filter options
  const [filterOptions, setFilterOptions] = useState({
    styles: [],
    colors: [],
    sizes: [],
    actions: []
  });

  // Filters
  const [filters, setFilters] = useState({
    variant_id: '',
    style: '',
    color: '',
    size: '',
    action: '',
    order_id: '',
    date_from: '',
    date_to: '',
  });

  // Modal state
  const [showProductionsModal, setShowProductionsModal] = useState(false);
  const [selectedVariantId, setSelectedVariantId] = useState(null);
  const [variantProductions, setVariantProductions] = useState([]);

  useEffect(() => {
    loadFilterOptions();
  }, []);

  useEffect(() => {
    loadAuditLogs();
  }, [currentPage, perPage, filters]);

  const loadFilterOptions = async () => {
    try {
      const response = await stockAuditLogService.getFilterOptions();
      if (response.code === 200) {
        setFilterOptions(response.data);
      }
    } catch (err) {
      console.error('Failed to load filter options:', err);
      toast.error(t('stockAuditLogs.failedToLoadOptions', 'Failed to load filter options'));
    }
  };

  const loadAuditLogs = async () => {
    try {
      setLoading(true);
      setError(null);

      // Build params object, excluding empty values
      const params = {
        page: currentPage,
        per_page: perPage,
      };

      // Only add filter params if they have values
      Object.keys(filters).forEach(key => {
        if (filters[key] !== '' && filters[key] !== null && filters[key] !== undefined) {
          params[key] = filters[key];
        }
      });

      const response = await stockAuditLogService.getAuditLogs(params);

      if (response.code === 200 && response.data) {
        setLogs(response.data.logs || []);
        const pagination = response.data.pagination;
        setTotalPages(pagination.last_page || 1);
        setTotalLogs(pagination.total || 0);
        setCurrentPage(pagination.current_page || 1);
      }
    } catch (err) {
      console.error('Failed to load audit logs:', err);
      setError(err.response?.data?.message || t('stockAuditLogs.failedToLoadLogs', 'Failed to load audit logs'));
    } finally {
      setLoading(false);
    }
  };

  const handleFilterChange = (key, value) => {
    setFilters(prev => ({ ...prev, [key]: value }));
    setCurrentPage(1);
  };

  const handlePageChange = (page) => {
    if (page === currentPage) return;
    setCurrentPage(page);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const handlePerPageChange = (value) => {
    setPerPage(value);
    setCurrentPage(1);
  };

  const clearFilters = () => {
    setFilters({
      variant_id: '',
      style: '',
      color: '',
      size: '',
      action: '',
      order_id: '',
      date_from: '',
      date_to: '',
    });
    setCurrentPage(1);
  };

  const hasActiveFilters = Object.entries(filters).some(([key, value]) => value !== '');

  const handleCheckVariant = async (variantId, e) => {
    e.stopPropagation();

    try {
      const response = await stockAuditLogService.checkVariantProductions(variantId);

      if (response.code === 200 && response.data) {
        setSelectedVariantId(variantId);
        setVariantProductions(response.data.productions);
        setShowProductionsModal(true);
      }
    } catch (err) {
      toast.error(t('stockAuditLogs.failedToCheckProductions', 'Failed to check variant productions'));
      console.error(err);
    }
  };

  const getActionBadgeClass = (action) => {
    const classes = {
      'increase': 'sal-badge-success',
      'decrease': 'sal-badge-danger',
      'adjust': 'sal-badge-warning',
      'map': 'sal-badge-info',
      'restore': 'sal-badge-primary',
      'manual': 'sal-badge-secondary',
    };
    return classes[action] || 'sal-badge-secondary';
  };

  const getActionLabel = (action) => {
    const labels = {
      'increase': t('stockAuditLogs.stockIncrease', 'Stock Increase'),
      'decrease': t('stockAuditLogs.stockDecrease', 'Stock Decrease'),
      'adjust': t('stockAuditLogs.stockAdjustment', 'Stock Adjustment'),
      'map': t('stockAuditLogs.stockMapped', 'Stock Mapped'),
      'restore': t('stockAuditLogs.stockRestored', 'Stock Restored'),
      'manual': t('stockAuditLogs.manualAdjustment', 'Manual Adjustment'),
    };
    return labels[action] || action;
  };

  const getAuditLogsTableColumns = () => {
    return [
      {
        header: t('stockAuditLogs.dateTime', 'Date/Time'),
        field: 'created_at',
        minWidth: '160px',
        render: (log) => (
          <div style={{ fontSize: '13px', color: '#374151' }}>
            {formatDateTime(log.created_at, { month: '2-digit' })}
          </div>
        )
      },
      {
        header: t('stockAuditLogs.user', 'User'),
        field: 'user',
        minWidth: '120px',
        render: (log) => (
          <div style={{ fontSize: '13px', color: '#374151' }}>
            {log.user ? log.user.username : 'System'}
          </div>
        )
      },
      {
        header: t('manageStock.variantId', 'Variant ID'),
        field: 'variant_id',
        minWidth: '120px',
        render: (log) => (
          <button
            className="sal-variant-id-link"
            onClick={(e) => handleCheckVariant(log.variant_id, e)}
            title={t('stockAuditLogs.clickToCheckProductions', 'Click to check productions')}
          >
            {log.variant_id}
          </button>
        )
      },
      {
        header: t('stockAuditLogs.product', 'Product'),
        field: 'product',
        minWidth: '200px',
        render: (log) => (
          <div style={{ display: 'flex', flexDirection: 'column', gap: '2px' }}>
            <strong style={{ fontSize: '13px', color: '#111827' }}>
              {log.product?.name || 'N/A'}
            </strong>
            <span style={{ fontSize: '11px', color: '#6b7280' }}>
              {log.product?.brand || ''}
            </span>
          </div>
        )
      },
      {
        header: t('manageStock.style', 'Style'),
        field: 'style',
        minWidth: '80px',
        align: 'center',
        render: (log) => (
          <span style={{ fontSize: '12px', color: '#8b5cf6', fontWeight: '600' }}>
            {log.product?.style || 'N/A'}
          </span>
        )
      },
      {
        header: t('manageStock.color', 'Color'),
        field: 'color',
        minWidth: '100px',
        align: 'center',
        render: (log) => (
          <span style={{ fontSize: '13px', color: '#374151' }}>
            {log.variant?.color || 'N/A'}
          </span>
        )
      },
      {
        header: t('manageStock.size', 'Size'),
        field: 'size',
        minWidth: '80px',
        align: 'center',
        render: (log) => (
          <span className="sal-size-badge">
            {log.variant?.size || 'N/A'}
          </span>
        )
      },
      {
        header: t('stockAuditLogs.action', 'Action'),
        field: 'action',
        minWidth: '140px',
        align: 'center',
        render: (log) => (
          <span className={`sal-action-badge ${getActionBadgeClass(log.action)}`}>
            {getActionLabel(log.action)}
          </span>
        )
      },
      {
        header: t('stockAuditLogs.before', 'Before'),
        field: 'before_quantity',
        minWidth: '80px',
        align: 'center',
        render: (log) => (
          <span style={{ fontSize: '14px', fontWeight: '600', color: '#374151' }}>
            {log.before_quantity !== null ? log.before_quantity : '-'}
          </span>
        )
      },
      {
        header: t('stockAuditLogs.after', 'After'),
        field: 'after_quantity',
        minWidth: '80px',
        align: 'center',
        render: (log) => (
          <span style={{ fontSize: '14px', fontWeight: '600', color: '#374151' }}>
            {log.after_quantity !== null ? log.after_quantity : '-'}
          </span>
        )
      },
      {
        header: t('stockAuditLogs.change', 'Change'),
        field: 'change',
        minWidth: '80px',
        align: 'center',
        render: (log) => {
          if (log.change === null) {
            return <span style={{ color: '#9ca3af' }}>-</span>;
          }

          const isPositive = log.change > 0;
          const isNegative = log.change < 0;

          return (
            <span style={{
              fontSize: '14px',
              fontWeight: '700',
              color: isPositive ? '#10b981' : isNegative ? '#ef4444' : '#6b7280'
            }}>
              {isPositive ? '+' : ''}{log.change}
            </span>
          );
        }
      },
      {
        header: t('manageStock.reason', 'Reason'),
        field: 'reason',
        minWidth: '250px',
        render: (log) => (
          <div style={{ fontSize: '12px', color: '#6b7280', lineHeight: '1.4' }}>
            {log.reason || 'N/A'}
          </div>
        )
      },
    ];
  };

  return (
    <div className="page-container stock-audit-logs-page">
      {/* Header */}
      {/* Header */}
      <PageHeader
        title={t('stockAuditLogs.title', 'Stock Audit Logs')}
        subtitle={t('stockAuditLogs.subtitle', 'Track all stock changes and history')}
      />

      {/* Filters */}
      <div className="filters-section">
        <div className="filters-grid">
          {/* Variant ID */}
          <div className="filter-group">
            <label className="filter-label">{t('manageStock.variantId', 'Variant ID')}</label>
            <input
              type="text"
              className="filter-input"
              placeholder={t('stockAuditLogs.enterVariantId', 'Enter variant ID...')}
              value={filters.variant_id}
              onChange={(e) => handleFilterChange('variant_id', e.target.value)}
            />
          </div>

          {/* Style */}
          <div className="filter-group">
            <label className="filter-label">{t('manageStock.style', 'Style')}</label>
            <select
              className="filter-select"
              value={filters.style}
              onChange={(e) => handleFilterChange('style', e.target.value)}
            >
              <option value="">{t('manageStock.allStyles', 'All Styles')}</option>
              {filterOptions.styles.map((style, index) => (
                <option key={index} value={style}>{style}</option>
              ))}
            </select>
          </div>

          {/* Color */}
          <div className="filter-group">
            <label className="filter-label">{t('manageStock.color', 'Color')}</label>
            <select
              className="filter-select"
              value={filters.color}
              onChange={(e) => handleFilterChange('color', e.target.value)}
            >
              <option value="">{t('manageStock.allColors', 'All Colors')}</option>
              {filterOptions.colors.map((color, index) => (
                <option key={index} value={color}>{color}</option>
              ))}
            </select>
          </div>

          {/* Size */}
          <div className="filter-group">
            <label className="filter-label">{t('manageStock.size', 'Size')}</label>
            <select
              className="filter-select"
              value={filters.size}
              onChange={(e) => handleFilterChange('size', e.target.value)}
            >
              <option value="">{t('manageStock.allSizes', 'All Sizes')}</option>
              {filterOptions.sizes.map((size, index) => (
                <option key={index} value={size}>{size}</option>
              ))}
            </select>
          </div>

          {/* Action */}
          <div className="filter-group">
            <label className="filter-label">{t('stockAuditLogs.action', 'Action')}</label>
            <select
              className="filter-select"
              value={filters.action}
              onChange={(e) => handleFilterChange('action', e.target.value)}
            >
              <option value="">{t('stockAuditLogs.allActions', 'All Actions')}</option>
              {filterOptions.actions.map((action, index) => (
                <option key={index} value={action}>{getActionLabel(action)}</option>
              ))}
            </select>
          </div>

          {/* Order ID */}
          <div className="filter-group">
            <label className="filter-label">{t('stockAuditLogs.orderId', 'Order ID')}</label>
            <input
              type="text"
              className="filter-input"
              placeholder={t('stockAuditLogs.enterOrderId', 'Enter order ID...')}
              value={filters.order_id}
              onChange={(e) => handleFilterChange('order_id', e.target.value)}
            />
          </div>

          {/* Date From */}
          <div className="filter-group">
            <label className="filter-label">{t('stockAuditLogs.dateFrom', 'Date From')}</label>
            <input
              type="date"
              className="filter-input"
              value={filters.date_from}
              onChange={(e) => handleFilterChange('date_from', e.target.value)}
            />
          </div>

          {/* Date To */}
          <div className="filter-group">
            <label className="filter-label">{t('stockAuditLogs.dateTo', 'Date To')}</label>
            <input
              type="date"
              className="filter-input"
              value={filters.date_to}
              onChange={(e) => handleFilterChange('date_to', e.target.value)}
            />
          </div>
        </div>

        {hasActiveFilters && (
          <div className="filters-actions">
            <button className="btn btn-secondary btn-sm" onClick={clearFilters}>
              {t('shortageReport.clearFilters', 'Clear Filters')}
            </button>
          </div>
        )}
      </div>

      {/* Content */}
      <div className="page-content">
        {error && (
          <div className="alert alert-error">
            <span className="alert-icon"><AlertTriangle size={20} /></span>
            <div>
              <strong>Error:</strong> {error}
            </div>
          </div>
        )}

        {loading ? (
          <div className="loading-container">
            <LoadingSpinner />
            <p>{t('stockAuditLogs.loading', 'Loading audit logs...')}</p>
          </div>
        ) : logs.length === 0 ? (
          <div className="empty-state">
            <div className="empty-state-icon"><ClipboardList size={24} /></div>
            <h2>{t('stockAuditLogs.noLogs', 'No audit logs found')}</h2>
            {hasActiveFilters ? (
              <>
                <p>{t('manageStock.adjustFilters', 'Try adjusting your filters')}</p>
                <button className="btn btn-secondary" onClick={clearFilters}>
                  {t('shortageReport.clearFilters', 'Clear Filters')}
                </button>
              </>
            ) : (
              <p>{t('stockAuditLogs.noLogsDesc', 'No stock changes recorded yet')}</p>
            )}
          </div>
        ) : (
          <>
            {/* Audit Logs Table */}
            <DataTable
              columns={getAuditLogsTableColumns()}
              data={logs}
              emptyMessage={t('stockAuditLogs.noLogs', 'No audit logs found')}
            />

            {/* Pagination */}
            <Pagination
              currentPage={currentPage}
              lastPage={totalPages}
              perPage={perPage}
              total={totalLogs}
              onPageChange={handlePageChange}
              onPerPageChange={handlePerPageChange}
              itemName="logs"
            />
          </>
        )}
      </div>

      {/* Variant Productions Modal */}
      <VariantProductionsModal
        isOpen={showProductionsModal}
        onClose={() => setShowProductionsModal(false)}
        variantId={selectedVariantId}
        productions={variantProductions}
      />
    </div>
  );
};

export default StockAuditLogs;

