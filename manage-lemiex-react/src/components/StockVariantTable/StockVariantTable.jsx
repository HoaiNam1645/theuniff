import React, { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Check, X, Pencil, History } from 'lucide-react';
import StockHistoryModal from '../StockHistoryModal/StockHistoryModal';
import './StockVariantTable.css';

const StockVariantTable = ({
  product,
  variants,
  selectedVariants,
  onSelectedVariantsChange,
  onVariantUpdate,
  onBulkUpdate,
}) => {
  const { t } = useTranslation();
  const [editingVariant, setEditingVariant] = useState(null);
  const [editValues, setEditValues] = useState({});
  const [historyVariant, setHistoryVariant] = useState(null);
  const [bulkAction, setBulkAction] = useState('');
  const [bulkStockAdjustment, setBulkStockAdjustment] = useState('');

  const handleSelectAll = (e) => {
    if (e.target.checked) {
      const allIds = variants.map((v) => v.id);
      onSelectedVariantsChange(allIds);
    } else {
      onSelectedVariantsChange([]);
    }
  };

  const handleSelectVariant = (variantId) => {
    if (selectedVariants.includes(variantId)) {
      onSelectedVariantsChange(selectedVariants.filter((id) => id !== variantId));
    } else {
      onSelectedVariantsChange([...selectedVariants, variantId]);
    }
  };

  const handleEdit = (variant) => {
    setEditingVariant(variant.id);
    setEditValues({
      sku: variant.sku || '',
      style: variant.style || '',
      stock: variant.stock || 0,
    });
  };

  const handleCancelEdit = () => {
    setEditingVariant(null);
    setEditValues({});
  };

  const handleSave = async (variant) => {
    try {
      await onVariantUpdate(variant.id, editValues);
      setEditingVariant(null);
      setEditValues({});
    } catch (error) {
      // Error handled in parent
    }
  };

  const handleToggleActive = async (variant) => {
    try {
      await onVariantUpdate(variant.id, { active: !variant.active });
    } catch (error) {
      // Error handled in parent
    }
  };

  const handleBulkAction = () => {
    if (!bulkAction) return;

    if (bulkAction === 'adjust_stock') {
      const adjustment = parseInt(bulkStockAdjustment);
      if (isNaN(adjustment)) {
        alert(t('stock.table.invalidAdjustment', 'Please enter a valid number for stock adjustment'));
        return;
      }
      onBulkUpdate(bulkAction, adjustment);
    } else {
      onBulkUpdate(bulkAction);
    }

    setBulkAction('');
    setBulkStockAdjustment('');
  };

  const getColorBadge = (color) => {
    // Simple color mapping - you can expand this
    const colorMap = {
      Black: '#000000',
      White: '#FFFFFF',
      Red: '#EF4444',
      Blue: '#3B82F6',
      Green: '#10B981',
      Yellow: '#F59E0B',
      Pink: '#EC4899',
      Purple: '#8B5CF6',
      Gray: '#6B7280',
      Navy: '#1E3A8A',
    };

    const hexColor = colorMap[color] || '#6B7280';
    const isLight = hexColor === '#FFFFFF' || hexColor === '#F59E0B';

    return (
      <span
        className="color-badge"
        style={{
          backgroundColor: hexColor,
          color: isLight ? '#000' : '#fff',
          border: isLight ? '1px solid #d1d5db' : 'none',
        }}
      >
        {color}
      </span>
    );
  };

  const isAllSelected = variants.length > 0 && selectedVariants.length === variants.length;
  const isSomeSelected = selectedVariants.length > 0 && selectedVariants.length < variants.length;

  return (
    <div className="stock-variant-table">
      {selectedVariants.length > 0 && (
        <div className="bulk-actions-bar">
          <span className="selected-count">{t('stock.table.variantsSelected', '{{count}} variants selected', { count: selectedVariants.length })}</span>
          <div className="bulk-actions">
            <select
              value={bulkAction}
              onChange={(e) => setBulkAction(e.target.value)}
              className="bulk-action-select"
            >
              <option value="">{t('stock.table.selectAction', 'Select action...')}</option>
              <option value="activate">{t('stock.table.activate', 'Activate')}</option>
              <option value="deactivate">{t('stock.table.deactivate', 'Deactivate')}</option>
              <option value="adjust_stock">{t('stock.table.adjustStock', 'Adjust Stock')}</option>
            </select>

            {bulkAction === 'adjust_stock' && (
              <input
                type="number"
                placeholder={t('stock.table.amountPlaceholder', '±Amount')}
                value={bulkStockAdjustment}
                onChange={(e) => setBulkStockAdjustment(e.target.value)}
                className="bulk-stock-input"
              />
            )}

            <button
              onClick={handleBulkAction}
              disabled={!bulkAction}
              className="btn-bulk-apply"
            >
              {t('stock.table.apply', 'Apply')}
            </button>
          </div>
        </div>
      )}

      <div className="table-wrapper">
        <table className="variants-table">
          <thead>
            <tr>
              <th className="col-checkbox">
                <input
                  type="checkbox"
                  checked={isAllSelected}
                  ref={(el) => el && (el.indeterminate = isSomeSelected)}
                  onChange={handleSelectAll}
                />
              </th>
              <th>{t('stock.table.variantId', 'Variant ID')}</th>
              <th>{t('stock.table.sku', 'SKU')}</th>
              <th>{t('stock.table.style', 'Style')}</th>
              <th>{t('stock.table.color', 'Color')}</th>
              <th>{t('stock.table.size', 'Size')}</th>
              <th>{t('stock.table.stockCol', 'Stock')}</th>
              <th>{t('stock.table.reserved', 'Reserved')}</th>
              <th>{t('stock.table.available', 'Available')}</th>
              <th>{t('stock.table.active', 'Active')}</th>
              <th>{t('stock.table.actions', 'Actions')}</th>
            </tr>
          </thead>
          <tbody>
            {variants.map((variant) => {
              const isEditing = editingVariant === variant.id;
              const available = (variant.stock || 0) - (variant.reserved || 0);
              const isLowStock = variant.stock < 5;

              return (
                <tr key={variant.id} className={isLowStock ? 'low-stock' : ''}>
                  <td className="col-checkbox">
                    <input
                      type="checkbox"
                      checked={selectedVariants.includes(variant.id)}
                      onChange={() => handleSelectVariant(variant.id)}
                    />
                  </td>
                  <td>
                    <code className="variant-code">{variant.variant_id}</code>
                  </td>
                  <td>
                    {isEditing ? (
                      <input
                        type="text"
                        value={editValues.sku}
                        onChange={(e) =>
                          setEditValues({ ...editValues, sku: e.target.value })
                        }
                        className="edit-input"
                      />
                    ) : (
                      variant.sku || '-'
                    )}
                  </td>
                  <td>
                    {isEditing ? (
                      <input
                        type="text"
                        value={editValues.style}
                        onChange={(e) =>
                          setEditValues({ ...editValues, style: e.target.value })
                        }
                        className="edit-input"
                      />
                    ) : (
                      variant.style || '-'
                    )}
                  </td>
                  <td>{variant.color ? getColorBadge(variant.color) : '-'}</td>
                  <td>
                    <span className="size-badge">{variant.size || '-'}</span>
                  </td>
                  <td>
                    {isEditing ? (
                      <input
                        type="number"
                        value={editValues.stock}
                        onChange={(e) =>
                          setEditValues({ ...editValues, stock: parseInt(e.target.value) || 0 })
                        }
                        className="edit-input edit-input-number"
                        min="0"
                      />
                    ) : (
                      <span className={isLowStock ? 'stock-low' : 'stock-normal'}>
                        {variant.stock || 0}
                      </span>
                    )}
                  </td>
                  <td>{variant.reserved || 0}</td>
                  <td>
                    <span className={available <= 0 ? 'stock-out' : ''}>
                      {available}
                    </span>
                  </td>
                  <td>
                    <label className="toggle-switch">
                      <input
                        type="checkbox"
                        checked={variant.active}
                        onChange={() => handleToggleActive(variant)}
                        disabled={isEditing}
                      />
                      <span className="toggle-slider"></span>
                    </label>
                  </td>
                  <td className="col-actions">
                    {isEditing ? (
                      <div className="edit-actions">
                        <button
                          onClick={() => handleSave(variant)}
                          className="btn-save"
                          title={t('common.save', 'Save')}
                        >
                          <Check size={16} />
                        </button>
                        <button
                          onClick={handleCancelEdit}
                          className="btn-cancel"
                          title={t('common.cancel', 'Cancel')}
                        >
                          <X size={16} />
                        </button>
                      </div>
                    ) : (
                      <div className="row-actions">
                        <button
                          onClick={() => handleEdit(variant)}
                          className="btn-edit"
                          title={t('common.edit', 'Edit')}
                        >
                          <Pencil size={16} />
                        </button>
                        <button
                          onClick={() => setHistoryVariant(variant)}
                          className="btn-history"
                          title={t('stock.table.history', 'History')}
                        >
                          <History size={16} />
                        </button>
                      </div>
                    )}
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>

      {historyVariant && (
        <StockHistoryModal
          variant={historyVariant}
          onClose={() => setHistoryVariant(null)}
        />
      )}
    </div>
  );
};

export default StockVariantTable;
