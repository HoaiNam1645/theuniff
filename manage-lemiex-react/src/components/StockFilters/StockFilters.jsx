import React, { useState, useEffect } from 'react';
import { useTranslation } from 'react-i18next';
import { RefreshCw } from 'lucide-react';
import './StockFilters.css';

const StockFilters = ({ filters, onFilterChange, filterOptions, onReset }) => {
  const { t } = useTranslation();
  const [localFilters, setLocalFilters] = useState(filters);

  useEffect(() => {
    setLocalFilters(filters);
  }, [filters]);

  const handleChange = (field, value) => {
    const newFilters = { ...localFilters, [field]: value };
    setLocalFilters(newFilters);
    onFilterChange(newFilters);
  };

  const handleReset = () => {
    const emptyFilters = {
      variant_id: '',
      sku: '',
      style: '',
      color: '',
      size: '',
      stock_level: '',
      active_status: '',
    };
    setLocalFilters(emptyFilters);
    onReset();
  };

  return (
    <div className="stock-filters">
      <div className="filters-grid">
        <div className="filter-group">
          <label>{t('stock.filters.variantId', 'Variant ID')}</label>
          <input
            type="text"
            placeholder={t('stock.filters.searchVariantId', 'Search variant ID...')}
            value={localFilters.variant_id || ''}
            onChange={(e) => handleChange('variant_id', e.target.value)}
          />
        </div>

        <div className="filter-group">
          <label>{t('stock.filters.sku', 'SKU')}</label>
          <input
            type="text"
            placeholder={t('stock.filters.searchSku', 'Search SKU...')}
            value={localFilters.sku || ''}
            onChange={(e) => handleChange('sku', e.target.value)}
          />
        </div>

        <div className="filter-group">
          <label>{t('stock.filters.style', 'Style')}</label>
          <select
            value={localFilters.style || ''}
            onChange={(e) => handleChange('style', e.target.value)}
          >
            <option value="">{t('stock.filters.allStyles', 'All Styles')}</option>
            {filterOptions?.styles?.map((style) => (
              <option key={style} value={style}>
                {style}
              </option>
            ))}
          </select>
        </div>

        <div className="filter-group">
          <label>{t('stock.filters.color', 'Color')}</label>
          <select
            value={localFilters.color || ''}
            onChange={(e) => handleChange('color', e.target.value)}
          >
            <option value="">{t('stock.filters.allColors', 'All Colors')}</option>
            {filterOptions?.colors?.map((color) => (
              <option key={color} value={color}>
                {color}
              </option>
            ))}
          </select>
        </div>

        <div className="filter-group">
          <label>{t('stock.filters.size', 'Size')}</label>
          <select
            value={localFilters.size || ''}
            onChange={(e) => handleChange('size', e.target.value)}
          >
            <option value="">{t('stock.filters.allSizes', 'All Sizes')}</option>
            {filterOptions?.sizes?.map((size) => (
              <option key={size} value={size}>
                {size}
              </option>
            ))}
          </select>
        </div>

        <div className="filter-group">
          <label>{t('stock.filters.stockLevel', 'Stock Level')}</label>
          <select
            value={localFilters.stock_level || ''}
            onChange={(e) => handleChange('stock_level', e.target.value)}
          >
            <option value="">{t('stock.filters.all', 'All')}</option>
            <option value="low">{t('stock.filters.lowStock', 'Low Stock (< 5)')}</option>
            <option value="out">{t('stock.filters.outOfStock', 'Out of Stock')}</option>
          </select>
        </div>

        <div className="filter-group">
          <label>{t('stock.filters.activeStatus', 'Active Status')}</label>
          <select
            value={localFilters.active_status || ''}
            onChange={(e) => handleChange('active_status', e.target.value)}
          >
            <option value="">{t('stock.filters.all', 'All')}</option>
            <option value="active">{t('stock.filters.active', 'Active')}</option>
            <option value="inactive">{t('stock.filters.inactive', 'Inactive')}</option>
          </select>
        </div>

        <div className="filter-group filter-actions">
          <button className="btn-reset" onClick={handleReset}>
            <RefreshCw size={16} /> {t('stock.filters.reset', 'Reset Filters')}
          </button>
        </div>
      </div>
    </div>
  );
};

export default StockFilters;
