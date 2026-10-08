import React, { useState, useEffect } from 'react';
import { useTranslation } from 'react-i18next';
import {
  AlertTriangle, Check, CheckCircle2, FileSpreadsheet, History, Inbox, Loader2, Lock,
  Package, Pencil, RefreshCw, X, Zap
} from 'lucide-react';
import { useToast } from '../../contexts/ToastContext';
import stockService from '../../services/stockService';
import DataTable from '../../components/DataTable/DataTable';
import LoadingSpinner from '../../components/LoadingSpinner/LoadingSpinner';
import StockHistoryModal from '../../components/StockHistoryModal/StockHistoryModal';
import StockImportExportModal from '../../components/StockImportExportModal/StockImportExportModal';
import './ManageStock.css';
import PageHeader from '../../components/PageHeader/PageHeader';

const ManageStock = () => {
  const { t } = useTranslation();
  const toast = useToast();
  const [loading, setLoading] = useState(true);
  const [updating, setUpdating] = useState(false);
  const [summary, setSummary] = useState(null);
  const [products, setProducts] = useState([]);
  const [filterOptions, setFilterOptions] = useState(null);
  const [filters, setFilters] = useState({
    variant_id: '',
    sku: '',
    style: '',
    color: '',
    size: '',
    stock_level: '',
    active_status: '',
  });
  const [selectedVariants, setSelectedVariants] = useState([]);
  const [activeProductId, setActiveProductId] = useState(null);
  const [activeTabIndex, setActiveTabIndex] = useState(0);
  const [editingVariant, setEditingVariant] = useState(null);
  const [editValues, setEditValues] = useState({});
  const [savingVariant, setSavingVariant] = useState(null);
  const [historyVariant, setHistoryVariant] = useState(null);
  const [bulkAction, setBulkAction] = useState('');
  const [bulkStockValue, setBulkStockValue] = useState('');
  const [bulkReason, setBulkReason] = useState('');
  const [showImportExportModal, setShowImportExportModal] = useState(false);

  useEffect(() => {
    loadInitialData();
  }, []);

  useEffect(() => {
    loadStock();
  }, [filters]);

  useEffect(() => {
    if (activeProductId) {
      loadSummary(activeProductId);
    }
  }, [activeProductId]);

  const loadInitialData = async () => {
    try {
      setLoading(true);
      const optionsData = await stockService.getFilterOptions();
      setFilterOptions(optionsData);
    } catch (error) {
      console.error('Error loading initial data:', error);
      toast.error(t('manageStock.failedToLoadData', 'Failed to load stock data'));
    } finally {
      setLoading(false);
    }
  };

  const loadStock = async () => {
    try {
      const data = await stockService.getStock(filters);
      // Force new array reference to trigger re-render
      setProducts([...data]);

      if (data.length > 0 && !activeProductId) {
        setActiveProductId(data[0].id);
        setActiveTabIndex(0);
      }
    } catch (error) {
      console.error('Error loading stock:', error);
      toast.error(t('manageStock.failedToLoadList', 'Failed to load stock list'));
    }
  };

  const loadSummary = async (productId = null) => {
    try {
      const summaryData = await stockService.getSummary(productId);
      setSummary(summaryData);
    } catch (error) {
      console.error('Error loading summary:', error);
    }
  };

  const handleFilterChange = (field, value) => {
    setFilters({ ...filters, [field]: value });
  };

  const handleResetFilters = () => {
    setFilters({
      variant_id: '',
      sku: '',
      style: '',
      color: '',
      size: '',
      stock_level: '',
      active_status: '',
    });
  };

  const handleTabChange = (productId, index) => {
    setActiveProductId(productId);
    setActiveTabIndex(index);
    setSelectedVariants([]);
  };

  const handleSelectAll = (variants) => {
    if (selectedVariants.length === variants.length) {
      setSelectedVariants([]);
    } else {
      setSelectedVariants(variants.map(v => v.id));
    }
  };

  const handleSelectVariant = (variantId) => {
    if (selectedVariants.includes(variantId)) {
      setSelectedVariants(selectedVariants.filter(id => id !== variantId));
    } else {
      setSelectedVariants([...selectedVariants, variantId]);
    }
  };

  const handleEdit = (variant) => {
    // Cancel any existing edit first
    if (editingVariant) {
      handleCancelEdit();
    }

    setEditingVariant(variant.id);
    setEditValues({
      sku: variant.sku || '',
      style: variant.style || '',
      stock: variant.stock || 0,
      // Store original values for cancel
      _original: {
        sku: variant.sku || '',
        style: variant.style || '',
        stock: variant.stock || 0,
      }
    });
  };

  const handleCancelEdit = () => {
    // Simply exit edit mode without reloading
    // The original data is still in the variants array
    setEditingVariant(null);
    setEditValues({});
  };

  const handleSave = async (variant) => {
    try {
      // Validate changes
      if (editValues.stock < 0) {
        toast.warning(t('manageStock.stockCannotBeNegative', 'Stock cannot be negative'));
        return;
      }

      // Check if anything changed
      const hasChanges =
        editValues.sku !== variant.sku ||
        editValues.style !== variant.style ||
        editValues.stock !== variant.stock;

      if (!hasChanges) {
        toast.info(t('manageStock.noChangesToSave', 'No changes to save'));
        setEditingVariant(null);
        setEditValues({});
        return;
      }

      // Show saving state
      setSavingVariant(variant.id);
      setUpdating(true);

      const updatedVariant = await stockService.updateVariant(variant.id, {
        sku: editValues.sku,
        style: editValues.style,
        stock: editValues.stock,
      });

      // Update local state immediately with new data
      setProducts(prevProducts => {
        return prevProducts.map(product => ({
          ...product,
          variants: product.variants.map(v =>
            v.id === variant.id ? { ...v, ...updatedVariant } : v
          )
        }));
      });

      // Exit edit mode
      setEditingVariant(null);
      setEditValues({});
      setSavingVariant(null);

      toast.success(t('manageStock.variantUpdated', 'Variant updated successfully'));

      // Reload summary in background
      loadSummary(activeProductId);
      setUpdating(false);
    } catch (error) {
      console.error('Error updating variant:', error);
      setSavingVariant(null);
      setUpdating(false);
      toast.error(error.message || t('manageStock.failedToUpdate', 'Failed to update variant'));
      // Keep edit mode open on error so user can retry
    }
  };

  const handleToggleActive = async (variant) => {
    try {
      setUpdating(true);
      const updatedVariant = await stockService.updateVariant(variant.id, { active: !variant.active });

      // Update local state immediately
      setProducts(prevProducts => {
        return prevProducts.map(product => ({
          ...product,
          variants: product.variants.map(v =>
            v.id === variant.id ? { ...v, ...updatedVariant } : v
          )
        }));
      });

      toast.success(t('manageStock.variantStatusUpdated', 'Variant status updated'));

      // Reload summary in background
      loadSummary(activeProductId);
      setUpdating(false);
    } catch (error) {
      console.error('Error updating variant:', error);
      setUpdating(false);
      toast.error(t('manageStock.failedToUpdate', 'Failed to update variant'));
    }
  };

  const handleBulkAction = async () => {
    if (!bulkAction || selectedVariants.length === 0) {
      toast.warning(t('manageStock.selectVariantsAndAction', 'Please select variants and action'));
      return;
    }

    // Check if stock value is required
    const stockActions = ['add_stock', 'subtract_stock', 'set_stock'];
    if (stockActions.includes(bulkAction)) {
      const value = parseInt(bulkStockValue);
      if (isNaN(value) || value < 0) {
        toast.warning(t('manageStock.enterValidStock', 'Please enter a valid stock value (0 or greater)'));
        return;
      }

      try {
        await stockService.bulkUpdate(selectedVariants, bulkAction, value, bulkReason || null);
        toast.success(t('manageStock.bulkUpdateSuccess', { count: selectedVariants.length, defaultValue: '{{count}} variants updated successfully' }));
      } catch (error) {
        toast.error(error.message || t('manageStock.failedToUpdate', 'Failed to update variants'));
        return;
      }
    } else {
      try {
        await stockService.bulkUpdate(selectedVariants, bulkAction, null, bulkReason || null);
        toast.success(t('manageStock.bulkUpdateSuccess', { count: selectedVariants.length, defaultValue: '{{count}} variants updated successfully' }));
      } catch (error) {
        toast.error(error.message || t('manageStock.failedToUpdate', 'Failed to update variants'));
        return;
      }
    }

    setSelectedVariants([]);
    setBulkAction('');
    setBulkStockValue('');
    setBulkReason('');
    await Promise.all([loadStock(), loadSummary(activeProductId)]);
  };

  if (loading) {
    return <LoadingSpinner />;
  }

  const activeProduct = products[activeTabIndex];
  // Sort variants alphabetically by color name for easier viewing
  const variants = (activeProduct?.variants || []).slice().sort((a, b) => {
    const colorA = (a.color || '').toLowerCase();
    const colorB = (b.color || '').toLowerCase();
    return colorA.localeCompare(colorB);
  });

  // Get row class based on stock level
  const getRowClass = (variant) => {
    if (variant.stock === 0) return 'row-out-of-stock';
    if (variant.stock < 20) return 'row-low-stock';
    return '';
  };

  // Define table columns
  const columns = [
    {
      header: (
        <input
          type="checkbox"
          checked={selectedVariants.length === variants.length && variants.length > 0}
          onChange={() => handleSelectAll(variants)}
        />
      ),
      field: 'checkbox',
      width: '50px',
      align: 'center',
      render: (variant) => (
        <input
          type="checkbox"
          checked={selectedVariants.includes(variant.id)}
          onChange={() => handleSelectVariant(variant.id)}
        />
      ),
    },
    {
      header: t('manageStock.variantId', 'Variant ID'),
      field: 'variant_id',
      minWidth: '150px',
      render: (variant) => <code className="variant-code">{variant.variant_id}</code>,
    },
    {
      header: t('manageStock.sku', 'SKU'),
      field: 'sku',
      minWidth: '120px',
      render: (variant) => {
        if (editingVariant === variant.id) {
          return (
            <input
              type="text"
              value={editValues.sku}
              onChange={(e) => setEditValues({ ...editValues, sku: e.target.value })}
              className="edit-input"
            />
          );
        }
        return variant.sku || '-';
      },
    },
    {
      header: t('manageStock.style', 'Style'),
      field: 'style',
      minWidth: '100px',
      render: (variant) => {
        if (editingVariant === variant.id) {
          return (
            <input
              type="text"
              value={editValues.style}
              onChange={(e) => setEditValues({ ...editValues, style: e.target.value })}
              className="edit-input"
            />
          );
        }
        return variant.style || '-';
      },
    },
    {
      header: t('manageStock.color', 'Color'),
      field: 'color',
      minWidth: '100px',
      render: (variant) => (
        variant.color ? <span className="color-badge">{variant.color}</span> : '-'
      ),
    },
    {
      header: t('manageStock.size', 'Size'),
      field: 'size',
      width: '80px',
      align: 'center',
      render: (variant) => <span className="size-badge">{variant.size || '-'}</span>,
    },
    {
      header: t('manageStock.stock', 'Stock'),
      field: 'stock',
      width: '100px',
      align: 'center',
      render: (variant) => {
        if (editingVariant === variant.id) {
          return (
            <input
              type="number"
              value={editValues.stock}
              onChange={(e) => setEditValues({ ...editValues, stock: parseInt(e.target.value) || 0 })}
              className="edit-input edit-input-number"
              min="0"
            />
          );
        }
        const isLow = variant.stock < 5;
        return <span className={isLow ? 'stock-low' : 'stock-normal'}>{variant.stock}</span>;
      },
    },
    {
      header: t('manageStock.reserved', 'Reserved'),
      field: 'reserved',
      width: '100px',
      align: 'center',
      render: (variant) => <span className="stock-reserved">{variant.reserved || 0}</span>,
    },
    {
      header: t('manageStock.available', 'Available'),
      field: 'available',
      width: '100px',
      align: 'center',
      render: (variant) => {
        const available = variant.available || 0;
        return <span className={available <= 0 ? 'stock-out' : 'stock-available'}>{available}</span>;
      },
    },
    {
      header: t('manageStock.active', 'Active'),
      field: 'active',
      width: '80px',
      align: 'center',
      render: (variant) => (
        <label className="toggle-switch">
          <input
            type="checkbox"
            checked={variant.active}
            onChange={() => handleToggleActive(variant)}
            disabled={editingVariant === variant.id}
          />
          <span className="toggle-slider"></span>
        </label>
      ),
    },
    {
      header: t('manageStock.actions', 'Actions'),
      field: 'actions',
      width: '120px',
      align: 'center',
      render: (variant) => {
        const isSaving = savingVariant === variant.id;

        if (editingVariant === variant.id) {
          return (
            <div className="table-actions">
              <button
                onClick={() => handleSave(variant)}
                className="table-btn table-btn-save"
                title={t('manageStock.save', 'Save')}
                disabled={isSaving}
              >
                {isSaving ? <Loader2 size={16} /> : <Check size={16} />}
              </button>
              <button
                onClick={handleCancelEdit}
                className="table-btn table-btn-cancel"
                title={t('manageStock.cancel', 'Cancel')}
                disabled={isSaving}
              >
                <X size={16} />
              </button>
            </div>
          );
        }
        return (
          <div className="table-actions">
            <button onClick={() => handleEdit(variant)} className="table-btn table-btn-view" title={t('manageStock.edit', 'Edit')}>
              <Pencil size={16} />
            </button>
            <button onClick={() => setHistoryVariant(variant)} className="table-btn table-btn-timeline" title={t('manageStock.history', 'History')}>
              <History size={16} />
            </button>
          </div>
        );
      },
    },
  ];

  return (
    <div className="stock-management-page">
      {/* Page Header */}
      {/* Page Header */}
      <PageHeader title={t('manageStock.title', 'Stock Management')}>
        <button
          className="btn-import-export"
          onClick={() => setShowImportExportModal(true)}
        >
          <FileSpreadsheet size={16} /> {t('manageStock.importExport', 'Import/Export')}
        </button>
      </PageHeader>

      {/* Summary Cards */}
      <div className="summary-cards">
        <div className="summary-card card-blue">
          <div className="card-icon"><Package size={20} /></div>
          <div className="card-content">
            <div className="card-label">{t('manageStock.totalStock', 'Total Stock')}</div>
            <div className="card-value">{summary?.total_stock?.toLocaleString() || 0}</div>
          </div>
        </div>
        <div className="summary-card card-orange">
          <div className="card-icon"><Lock size={20} /></div>
          <div className="card-content">
            <div className="card-label">{t('manageStock.reserved', 'Reserved')}</div>
            <div className="card-value">{summary?.reserved?.toLocaleString() || 0}</div>
          </div>
        </div>
        <div className="summary-card card-green">
          <div className="card-icon"><CheckCircle2 size={20} /></div>
          <div className="card-content">
            <div className="card-label">{t('manageStock.available', 'Available')}</div>
            <div className="card-value">{summary?.available?.toLocaleString() || 0}</div>
          </div>
        </div>
        <div className="summary-card card-red">
          <div className="card-icon"><AlertTriangle size={20} /></div>
          <div className="card-content">
            <div className="card-label">{t('manageStock.lowStockItems', 'Low Stock Items')}</div>
            <div className="card-value">{summary?.low_stock_items || 0}</div>
          </div>
        </div>
      </div>

      {/* Filters */}
      <div className="filters-section">
        <div className="filters-grid">
          <div className="filter-group">
            <label>{t('manageStock.variantId', 'Variant ID')}</label>
            <input
              type="text"
              placeholder={t('manageStock.searchPlaceholder', 'Search...')}
              value={filters.variant_id}
              onChange={(e) => handleFilterChange('variant_id', e.target.value)}
            />
          </div>
          <div className="filter-group">
            <label>{t('manageStock.sku', 'SKU')}</label>
            <input
              type="text"
              placeholder={t('manageStock.searchPlaceholder', 'Search...')}
              value={filters.sku}
              onChange={(e) => handleFilterChange('sku', e.target.value)}
            />
          </div>
          <div className="filter-group">
            <label>{t('manageStock.style', 'Style')}</label>
            <select value={filters.style} onChange={(e) => handleFilterChange('style', e.target.value)}>
              <option value="">{t('manageStock.allStyles', 'All Styles')}</option>
              {filterOptions?.styles?.map((style) => (
                <option key={style} value={style}>{style}</option>
              ))}
            </select>
          </div>
          <div className="filter-group">
            <label>{t('manageStock.color', 'Color')}</label>
            <select value={filters.color} onChange={(e) => handleFilterChange('color', e.target.value)}>
              <option value="">{t('manageStock.allColors', 'All Colors')}</option>
              {filterOptions?.colors?.map((color) => (
                <option key={color} value={color}>{color}</option>
              ))}
            </select>
          </div>
          <div className="filter-group">
            <label>{t('manageStock.size', 'Size')}</label>
            <select value={filters.size} onChange={(e) => handleFilterChange('size', e.target.value)}>
              <option value="">{t('manageStock.allSizes', 'All Sizes')}</option>
              {filterOptions?.sizes?.map((size) => (
                <option key={size} value={size}>{size}</option>
              ))}
            </select>
          </div>
          <div className="filter-group">
            <label>{t('manageStock.stockLevel', 'Stock Level')}</label>
            <select value={filters.stock_level} onChange={(e) => handleFilterChange('stock_level', e.target.value)}>
              <option value="">{t('manageStock.allStatus', 'All')}</option>
              <option value="low">{t('manageStock.lowStock', 'Low Stock (< 5)')}</option>
              <option value="out">{t('manageStock.outOfStock', 'Out of Stock')}</option>
            </select>
          </div>
          <div className="filter-group">
            <label>{t('manageStock.status', 'Status')}</label>
            <select value={filters.active_status} onChange={(e) => handleFilterChange('active_status', e.target.value)}>
              <option value="">{t('manageStock.allStatus', 'All')}</option>
              <option value="active">{t('manageStock.active', 'Active')}</option>
              <option value="inactive">{t('manageStock.inactive', 'Inactive')}</option>
            </select>
          </div>
          <div className="filter-group">
            <button className="btn-reset" onClick={handleResetFilters}>
              <RefreshCw size={16} /> {t('manageStock.reset', 'Reset')}
            </button>
          </div>
        </div>
      </div>

      {/* Product Tabs */}
      {products.length === 0 ? (
        <div className="empty-state">
          <div className="empty-icon"><Inbox size={20} /></div>
          <h3>{t('manageStock.noProducts', 'No products found')}</h3>
          <p>{t('manageStock.adjustFilters', 'Try adjusting your filters')}</p>
        </div>
      ) : (
        <>
          <div className="product-tabs">
            {products.map((product, index) => (
              <button
                key={product.id}
                className={`tab-button ${activeTabIndex === index ? 'active' : ''}`}
                onClick={() => handleTabChange(product.id, index)}
              >
                <span className="tab-name">{product.name}</span>
                <span className="tab-style">{product.style}</span>
                <span className="tab-count">{product.variants?.length || 0} variants</span>
              </button>
            ))}
          </div>

          {/* Bulk Actions */}
          {selectedVariants.length > 0 && (
            <div className="bulk-actions-panel">
              <div className="bulk-header">
                <div className="bulk-info">
                  <span className="bulk-icon"><Check size={16} /></span>
                  <div>
                    <div className="selected-count">{t('manageStock.variantsSelected', { count: selectedVariants.length, defaultValue: '{{count}} variants selected' })}</div>
                    <div className="selected-hint">{t('manageStock.chooseOperation', 'Choose an operation to apply to all selected variants')}</div>
                  </div>
                </div>
                <button
                  className="btn-clear-selection"
                  onClick={() => setSelectedVariants([])}
                  title={t('manageStock.clearSelection', 'Clear selection')}
                >
                  <X size={16} />
                </button>
              </div>

              <div className="bulk-form">
                <div className="bulk-row">
                  <div className="form-group">
                    <label>{t('manageStock.operation', 'Operation')}</label>
                    <select
                      value={bulkAction}
                      onChange={(e) => {
                        setBulkAction(e.target.value);
                        setBulkStockValue('');
                      }}
                      className="bulk-select"
                    >
                      <option value="">{t('manageStock.selectOperation', 'Select operation...')}</option>
                      <optgroup label={t('manageStock.stockOperations', 'Stock Operations')}>
                        <option value="add_stock">{t('manageStock.addStock', 'Add to Current Stock')}</option>
                        <option value="subtract_stock">{t('manageStock.subtractStock', 'Subtract from Current Stock')}</option>
                        <option value="set_stock">{t('manageStock.setStock', 'Set Stock Level')}</option>
                      </optgroup>
                      <optgroup label={t('manageStock.statusOperations', 'Status Operations')}>
                        <option value="activate">{t('manageStock.activate', 'Activate')}</option>
                        <option value="deactivate">{t('manageStock.deactivate', 'Deactivate')}</option>
                      </optgroup>
                    </select>
                  </div>

                  {['add_stock', 'subtract_stock', 'set_stock'].includes(bulkAction) && (
                    <div className="form-group">
                      <label>
                        {bulkAction === 'add_stock' && t('manageStock.amountToAdd', 'Amount to Add')}
                        {bulkAction === 'subtract_stock' && t('manageStock.amountToSubtract', 'Amount to Subtract')}
                        {bulkAction === 'set_stock' && t('manageStock.newStockLevel', 'New Stock Level')}
                      </label>
                      <input
                        type="number"
                        placeholder={t('manageStock.enterValue', 'Enter value...')}
                        value={bulkStockValue}
                        onChange={(e) => setBulkStockValue(e.target.value)}
                        className="bulk-input"
                        min="0"
                      />
                    </div>
                  )}

                  <div className="form-group form-group-reason">
                    <label>{t('manageStock.reason', 'Reason (Optional)')}</label>
                    <input
                      type="text"
                      placeholder={t('manageStock.reasonPlaceholder', 'e.g., New shipment arrived...')}
                      value={bulkReason}
                      onChange={(e) => setBulkReason(e.target.value)}
                      className="bulk-input"
                      maxLength="500"
                    />
                  </div>

                  <div className="form-group form-group-action">
                    <button
                      onClick={handleBulkAction}
                      disabled={!bulkAction}
                      className="btn-bulk-apply"
                    >
                      <span className="btn-icon"><Zap size={16} /></span>
                      {t('manageStock.applyTo', { count: selectedVariants.length, defaultValue: 'Apply to {{count}} variant(s)' })}
                    </button>
                  </div>
                </div>
              </div>
            </div>
          )}

          {/* Variants Table */}
          <div className="variants-table-wrapper">
            <DataTable
              columns={columns}
              data={variants}
              loading={false}
              emptyMessage={t('manageStock.noVariants', 'No variants found for this product')}
              getRowClassName={getRowClass}
            />
          </div>
        </>
      )}

      {/* History Modal */}
      {historyVariant && (
        <StockHistoryModal
          variant={historyVariant}
          onClose={() => setHistoryVariant(null)}
        />
      )}

      {/* Import/Export Modal */}
      <StockImportExportModal
        isOpen={showImportExportModal}
        onClose={() => setShowImportExportModal(false)}
        onImportSuccess={() => {
          loadStock();
          loadSummary(activeProductId);
        }}
      />
    </div>
  );
};

export default ManageStock;
