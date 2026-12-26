import { useState, useEffect } from 'react';
import { useTranslation } from 'react-i18next';
import { getOrderStatusLabel } from '../../utils/orderStatus';
import { ChevronDown, ChevronUp, Copy, Download } from 'lucide-react';
import productService from '../../services/productService';
import orderService from '../../services/orderService';
import './OrderFilters.css';
import api from '../../config/api';
import { DONE_STATUSES } from '../../utils/orderStatus';

const OrderFilters = ({ filters, onFilterChange, onGetIds, onExport, isExporting = false, category }) => {
  const { t } = useTranslation();
  const [localFilters, setLocalFilters] = useState(filters);
  const [isExpanded, setIsExpanded] = useState(false);

  // State for cascading dropdowns
  const [styles, setStyles] = useState([]);
  const [colors, setColors] = useState([]);
  const [sizes, setSizes] = useState([]);
  const [sellers, setSellers] = useState([]);
  const [embroideryTypes, setEmbroideryTypes] = useState([]);

  // Fetch Styles and Sellers on Mount
  useEffect(() => {
    fetchStyles();
    fetchSellers();
    fetchEmbroideryTypes();
  }, []);

  const fetchStyles = async () => {
    try {
      const response = await productService.getStyles();
      if (response && response.status && response.data) {
        setStyles(response.data);
      }
    } catch (error) {
      console.error('Failed to fetch styles:', error);
    }
  };

  const fetchSellers = async () => {
    try {
      // Role ID 2 = Seller. Fetch 100 sellers
      const response = await api.get('/users', { params: { role_id: 2, per_page: 100 } });
      if (response.data.status) {
        setSellers(response.data.data.data);
      }
    } catch (error) {
      console.error('Failed to fetch sellers:', error);
    }
  };

  const fetchEmbroideryTypes = async () => {
    try {
      const response = await orderService.getEmbroideryTypes();
      if (response && response.success && response.data) {
        setEmbroideryTypes(response.data);
      }
    } catch (error) {
      console.error('Failed to fetch embroidery types:', error);
    }
  };

  // Fetch Colors when Style is available
  useEffect(() => {
    if (localFilters.style) {
      fetchColors(localFilters.style);
    } else {
      setColors([]);
    }
  }, [localFilters.style]);

  const fetchColors = async (style) => {
    try {
      const response = await productService.getColors({ style });
      if (response && response.status && response.data) {
        setColors(response.data);
      }
    } catch (error) {
      console.error('Failed to fetch colors:', error);
    }
  };

  // Fetch Sizes when Style AND Color are available
  useEffect(() => {
    if (localFilters.style && localFilters.color) {
      fetchSizes(localFilters.style, localFilters.color);
    } else {
      setSizes([]);
    }
  }, [localFilters.style, localFilters.color]);

  const fetchSizes = async (style, color) => {
    try {
      const response = await productService.getSizes({ style, color });
      if (response && response.status && response.data) {
        setSizes(response.data);
      }
    } catch (error) {
      console.error('Failed to fetch sizes:', error);
    }
  };

  const handleStyleChange = (e) => {
    const newStyle = e.target.value;
    handleInputChange('style', newStyle);
    // Reset subordinate fields
    handleInputChange('color', '');
    handleInputChange('size', '');
  };

  const handleColorChange = (e) => {
    const newColor = e.target.value;
    handleInputChange('color', newColor);
    // Reset subordinate fields
    handleInputChange('size', '');
  };

  const handleSizeChange = (e) => {
    const newSize = e.target.value;
    handleInputChange('size', newSize);
  };

  // Sync from parent
  useEffect(() => {
    if (JSON.stringify(filters) !== JSON.stringify(localFilters)) {
      setLocalFilters(filters);
    }
  }, [filters]);

  const handleInputChange = (field, value) => {
    setLocalFilters(prev => ({
      ...prev,
      [field]: value
    }));
  };

  const handleApplyFilters = () => {
    onFilterChange(localFilters);
    setIsExpanded(false); // Auto-collapse filters after search
  };

  const handleClearFilters = () => {
    const clearedFilters = {
      order_id: '',
      ref_id: '',
      tracking_number: '',
      variant_id: '',
      product_name: '',
      style: '',
      color: '',
      size: '',
      fulfill_status: [],
      payment_status: [],
      date_from: '',
      date_to: '',
      time_from: '',
      time_to: '',
      sort_by: 'created_at',
      sort_order: 'asc',
      seller_id: '',
      // Clear All returns to the default view, which hides finished orders.
      exclude_status: [...DONE_STATUSES],
      missing_shipping_info: false,
      embroidery_type: '',
    };
    setLocalFilters(clearedFilters);
    onFilterChange(clearedFilters);
  };

  const handleStatusToggle = (field, value) => {
    const currentValues = localFilters[field] || [];
    const newValues = currentValues.includes(value)
      ? currentValues.filter(v => v !== value)
      : [...currentValues, value];

    handleInputChange(field, newValues);
  };

  const handleKeyPress = (e) => {
    if (e.key === 'Enter') {
      handleApplyFilters();
    }
  };

  const activeFiltersCount = Object.entries(localFilters).filter(([key, value]) => {
    if (key === 'sort_by' || key === 'sort_order' || key === 'exclude_status') return false;
    if (typeof value === 'boolean') return value === true;
    if (Array.isArray(value)) return value.length > 0;
    return value !== '' && value !== null;
  }).length;

  // State for status counts
  const [statusCounts, setStatusCounts] = useState({});

  // Fulfill Status - đầy đủ các trạng thái với màu sắc (khớp với backend OrderFulfillStatus.php)
  const allFulfillStatuses = [
    { value: 'new_order', label: 'New Order', color: '#3b82f6' },
    { value: 'confirm', label: 'Confirm', color: '#667eea' },
    { value: 'pending_stock', label: 'Pending Stock', color: '#f59e0b' },
    { value: 'in_stock', label: 'In Stock', color: '#10b981' },
    { value: 'producing', label: 'Producing', color: '#06b6d4' },
    { value: 'qc_pass', label: 'QC Pass', color: '#14b8a6' },
    { value: 'packed', label: 'Packed', color: '#8b5cf6' },
    { value: 'awaiting_shipped', label: 'Awaiting Shipped', color: '#f97316' },
    { value: 'shipped', label: 'Shipped', color: '#22c55e' },
    { value: 'on_hold', label: 'On Hold', color: '#eab308' },
    { value: 'return_to_support', label: 'Return To Support', color: '#a855f7' },
    { value: 'cancelled', label: 'Cancelled', color: '#6b7280' },
    { value: 'cancelled_refund_shipping', label: 'Cancelled (Refund Shipping)', color: '#ef4444' },
    { value: 'closed', label: 'Closed', color: '#374151' },
    { value: 'test_order', label: 'Test Order', color: '#9ca3af' },
  ];

  // Same as Lemiex: internal users filter on every status, Sellers on the ones they deal with.
  const SELLER_STATUS_VALUES = ['new_order', 'confirm', 'producing', 'shipped', 'on_hold', 'cancelled_refund_shipping', 'cancelled', 'closed'];
  const laSeller = (() => {
    try {
      const u = JSON.parse(localStorage.getItem('user') || '{}');
      const r = u?.role?.name || u?.role_name || '';
      return r === 'Seller' || r === 'seller';
    } catch { return false; }
  })();
  const fulfillStatusesConfig = laSeller
    ? allFulfillStatuses.filter((status) => SELLER_STATUS_VALUES.includes(status.value))
    : allFulfillStatuses;

  // Fetch status counts on mount and when category changes
  useEffect(() => {
    const fetchStatusCounts = async () => {
      try {
        const response = await import('../../services/orderService').then(module => module.default.getFulfillStatuses({ category }));
        if (response && response.status && response.data) {
          const counts = {};
          response.data.forEach(item => {
            counts[item.value] = item.count;
          });
          setStatusCounts(counts);
        }
      } catch (error) {
        console.error('Failed to fetch status counts:', error);
      }
    };

    fetchStatusCounts();
  }, [category]);

  const paymentStatuses = [
    { value: 'pending', label: 'Pending', color: '#f59e0b' },
    { value: 'paid', label: 'Paid', color: '#10b981' },
    { value: 'partial_refund', label: 'Partial Refund', color: '#f59e0b' },
    { value: 'full_refund', label: 'Full Refund', color: '#ef4444' },
  ];

  return (
    <div className="order-filters">
      {/* Search Inputs Row */}
      <div className="filters-search-row">
        <div className="search-input-group">
          <label>{t('orders.filters.orderId')}</label>
          <input
            type="text"
            placeholder="e.g. 59 58 80"
            value={localFilters.order_id || ''}
            onChange={(e) => handleInputChange('order_id', e.target.value)}
            onKeyPress={handleKeyPress}
            title="Nhập nhiều mã, phân tách bằng khoảng trắng"
          />
        </div>

        <div className="search-input-group">
          <label>{t('orders.filters.variantId', 'Variant ID')}</label>
          <input
            type="text"
            placeholder="Mã biến thể"
            value={localFilters.variant_id || ''}
            onChange={(e) => handleInputChange('variant_id', e.target.value)}
            onKeyPress={handleKeyPress}
          />
        </div>

        <div className="search-input-group">
          <label>{t('orders.filters.refId')}</label>
          <input
            type="text"
            placeholder="Mã tham chiếu"
            value={localFilters.ref_id || ''}
            onChange={(e) => handleInputChange('ref_id', e.target.value)}
            onKeyPress={handleKeyPress}
          />
        </div>

        <div className="search-input-group">
          <label>{t('orders.filters.trackingNumber')}</label>
          <input
            type="text"
            placeholder="Mã vận đơn"
            value={localFilters.tracking_number || ''}
            onChange={(e) => handleInputChange('tracking_number', e.target.value)}
            onKeyPress={handleKeyPress}
          />
        </div>

        <div className="search-actions">
          <button className="btn btn-primary" onClick={handleApplyFilters}>
            {t('common.search')}
          </button>
          <button className="btn btn-secondary" onClick={handleClearFilters}>
            {t('orders.filters.clearAll')}
          </button>
          {onGetIds && (
            <button
              className="btn btn-secondary"
              onClick={onGetIds}
              style={{ display: 'flex', alignItems: 'center', gap: '6px' }}
              title="Sao chép tất cả mã đơn phù hợp"
            >
              <Copy size={16} />
              {t('orders.actions.getIds')}
            </button>
          )}
          {onExport && (
            <button
              className="btn btn-secondary"
              onClick={onExport}
              disabled={isExporting}
              style={{ display: 'flex', alignItems: 'center', gap: '6px' }}
              title={t('orders.export.title', 'Export matching orders')}
            >
              <Download size={16} />
              {isExporting ? t('common.processing', 'Processing...') : t('orders.export.button', 'Export')}
            </button>
          )}
          <button
            className="btn btn-secondary"
            onClick={() => setIsExpanded(!isExpanded)}
          >
            {isExpanded ? <ChevronUp size={16} /> : <ChevronDown size={16} />} {t('orders.filters.title')}
            {activeFiltersCount > 0 && (
              <span className="filter-badge">{activeFiltersCount}</span>
            )}
          </button>
        </div>
      </div>

      {isExpanded && (
        <div className="filters-expanded">
          {/* Fulfill Status */}
          <div className="filter-group">
            <label>{t('orders.filters.fulfillStatus')}</label>
            <div className="filter-chips">
              {fulfillStatusesConfig.map(status => (
                <button
                  key={status.value}
                  className={`filter-chip monochrome ${localFilters.fulfill_status?.includes(status.value) ? 'active' : ''}`}
                  onClick={() => handleStatusToggle('fulfill_status', status.value)}
                >
                  {getOrderStatusLabel(status.value, t)} ({statusCounts[status.value] || 0})
                </button>
              ))}
            </div>
          </div>

          {/* Payment Status */}
          <div className="filter-group">
            <label>{t('orders.filters.paymentStatus')}</label>
            <div className="filter-chips">
              {paymentStatuses.map(status => (
                <button
                  key={status.value}
                  className={`filter-chip monochrome ${localFilters.payment_status?.includes(status.value) ? 'active' : ''}`}
                  onClick={() => handleStatusToggle('payment_status', status.value)}
                >
                  {status.label}
                </button>
              ))}
            </div>
          </div>

          <hr className="filter-divider" />

          {/* Group 2: Input/Select Filters (Bottom) */}

          {/* Product Attributes Filter (Style, Color, Size) */}
          <div className="filter-group">
            <label>{t('orders.filters.productAttributes')}</label>
            <div className="filter-grid-row" style={{ gridTemplateColumns: '1fr 1fr 1fr' }}>
              {/* Style Select */}
              <div className="search-input-group" style={{ margin: 0 }}>
                <select
                  value={localFilters.style || ''}
                  onChange={handleStyleChange}
                  className="filter-control"
                >
                  <option value="">{t('orders.filters.selectStyle')}</option>
                  {styles.map((style) => (
                    <option key={style} value={style}>{style}</option>
                  ))}
                </select>
              </div>

              {/* Color Select */}
              <div className="search-input-group" style={{ margin: 0 }}>
                <select
                  value={localFilters.color || ''}
                  onChange={handleColorChange}
                  disabled={!localFilters.style}
                  className="filter-control"
                >
                  <option value="">{t('orders.filters.selectColor')}</option>
                  {colors.map((color) => (
                    <option key={color} value={color}>{color}</option>
                  ))}
                </select>
              </div>

              {/* Size Select */}
              <div className="search-input-group" style={{ margin: 0 }}>
                <select
                  value={localFilters.size || ''}
                  onChange={handleSizeChange}
                  disabled={!localFilters.color}
                  className="filter-control"
                >
                  <option value="">{t('orders.filters.selectSize')}</option>
                  {sizes.map((size) => (
                    <option key={size} value={size}>{size}</option>
                  ))}
                </select>
              </div>
            </div>
          </div>

          {/* Row: Seller, Emb Type & Product Name */}
          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr 1fr', gap: '16px' }}>
            {/* Seller Filter */}
            <div className="filter-group">
              <label>{t('orders.filters.seller')}</label>
              <div className="search-input-group" style={{ margin: 0 }}>
                <select
                  value={localFilters.seller_id || ''}
                  onChange={(e) => handleInputChange('seller_id', e.target.value)}
                  className="filter-control"
                >
                  <option value="">{t('orders.filters.allSellers')}</option>
                  {sellers.map((seller) => (
                    <option key={seller.id} value={seller.id}>{seller.username}</option>
                  ))}
                </select>
              </div>
            </div>

            {/* Embroidery Type Filter */}
            <div className="filter-group">
              <label>{t('orders.filters.embroideryType', 'Emb Type')}</label>
              <div className="search-input-group" style={{ margin: 0 }}>
                <select
                  value={localFilters.embroidery_type || ''}
                  onChange={(e) => handleInputChange('embroidery_type', e.target.value)}
                  className="filter-control"
                >
                  <option value="">{t('orders.filters.allEmbTypes', 'All Types')}</option>
                  {embroideryTypes.map((type) => (
                    <option key={type} value={type}>
                      {type.charAt(0).toUpperCase() + type.slice(1)}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            {/* Product Name */}
            <div className="filter-group">
              <label>{t('orders.filters.productName')}</label>
              <div className="search-input-group" style={{ margin: 0 }}>
                <input
                  type="text"
                  placeholder="Tên sản phẩm"
                  value={localFilters.product_name || ''}
                  onChange={(e) => handleInputChange('product_name', e.target.value)}
                  onKeyPress={handleKeyPress}
                  style={{ width: '100%' }}
                />
              </div>
            </div>
          </div>

          {/* Row: Date Range */}
          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '16px' }}>
            <div className="filter-group">
              <label>{t('orders.filters.dateFrom')}</label>
              <div className="search-input-group" style={{ margin: 0, flexDirection: 'row' }}>
                <input
                  type="date"
                  value={localFilters.date_from || ''}
                  onChange={(e) => handleInputChange('date_from', e.target.value)}
                  className="filter-control"
                  style={{ flex: 2 }}
                />
                <input
                  type="time"
                  value={localFilters.time_from || ''}
                  onChange={(e) => handleInputChange('time_from', e.target.value)}
                  className="filter-control"
                  disabled={!localFilters.date_from}
                  title={t('orders.filters.timeFromHint')}
                  style={{ flex: 1 }}
                />
              </div>
            </div>
            <div className="filter-group">
              <label>{t('orders.filters.dateTo')}</label>
              <div className="search-input-group" style={{ margin: 0, flexDirection: 'row' }}>
                <input
                  type="date"
                  value={localFilters.date_to || ''}
                  onChange={(e) => handleInputChange('date_to', e.target.value)}
                  className="filter-control"
                  style={{ flex: 2 }}
                />
                <input
                  type="time"
                  value={localFilters.time_to || ''}
                  onChange={(e) => handleInputChange('time_to', e.target.value)}
                  className="filter-control"
                  disabled={!localFilters.date_to}
                  title={t('orders.filters.timeToHint')}
                  style={{ flex: 1 }}
                />
              </div>
            </div>
          </div>

          {/* Row: Sort */}
          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '16px' }}>
            <div className="filter-group">
              <label>{t('orders.filters.sortBy')}</label>
              <div className="search-input-group" style={{ margin: 0 }}>
                <select
                  value={localFilters.sort_by || 'created_at'}
                  onChange={(e) => handleInputChange('sort_by', e.target.value)}
                  className="filter-control"
                >
                  <option value="created_at">{t('orders.filters.createdDate')}</option>
                  <option value="updated_at">{t('orders.filters.updatedDate')}</option>
                  <option value="total_cost">{t('orders.table.totalCost')}</option>
                  <option value="order_stt">Order STT</option>
                </select>
              </div>
            </div>
            <div className="filter-group">
              <label>{t('orders.filters.sortOrder')}</label>
              <div className="search-input-group" style={{ margin: 0 }}>
                <select
                  value={localFilters.sort_order || 'desc'}
                  onChange={(e) => handleInputChange('sort_order', e.target.value)}
                  className="filter-control"
                >
                  <option value="desc">{t('orders.filters.descending')}</option>
                  <option value="asc">{t('orders.filters.ascending')}</option>
                </select>
              </div>
            </div>
          </div>


        </div>
      )}
    </div>
  );
};

export default OrderFilters;
