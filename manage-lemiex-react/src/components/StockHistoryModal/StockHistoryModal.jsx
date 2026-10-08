import React, { useState, useEffect } from 'react';
import { createPortal } from 'react-dom';
import { useTranslation } from 'react-i18next';
import {
  CheckCircle2,
  Clock,
  Download,
  Globe,
  MessageSquare,
  Palette,
  ScrollText,
  Tag,
  TrendingDown,
  TrendingUp,
  User,
  Wrench,
  X,
  XCircle,
  Zap,
} from 'lucide-react';
import stockService from '../../services/stockService';
import './StockHistoryModal.css';

const StockHistoryModal = ({ variant, onClose }) => {
  const { t } = useTranslation();
  const [history, setHistory] = useState([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    loadHistory();
  }, []);

  const loadHistory = async () => {
    try {
      setLoading(true);
      const data = await stockService.getVariantHistory(variant.id);
      setHistory(data);
    } catch (error) {
      console.error('Error loading history:', error);
    } finally {
      setLoading(false);
    }
  };

  const getActionBadge = (action) => {
    const badges = {
      increase: { icon: TrendingUp, label: t('stockHistory.increase', 'Increase'), color: '#10b981' },
      decrease: { icon: TrendingDown, label: t('stockHistory.decrease', 'Decrease'), color: '#ef4444' },
      adjust: { icon: Wrench, label: t('stockHistory.adjust', 'Adjust'), color: '#3b82f6' },
      import: { icon: Download, label: t('stockHistory.import', 'Import'), color: '#8b5cf6' },
      update_sku: { icon: Tag, label: t('stockHistory.skuUpdated', 'SKU Updated'), color: '#f59e0b' },
      update_style: { icon: Palette, label: t('stockHistory.styleUpdated', 'Style Updated'), color: '#ec4899' },
      activate: { icon: CheckCircle2, label: t('stockHistory.activated', 'Activated'), color: '#10b981' },
      deactivate: { icon: XCircle, label: t('stockHistory.deactivated', 'Deactivated'), color: '#ef4444' },
      bulk_update: { icon: Zap, label: t('stockHistory.bulkUpdate', 'Bulk Update'), color: '#8b5cf6' },
    };

    const badge = badges[action] || { icon: null, label: action, color: '#6b7280' };
    const BadgeIcon = badge.icon;

    return (
      <span
        className="action-badge"
        style={{ backgroundColor: badge.color }}
      >
        {BadgeIcon && <BadgeIcon size={16} />}
        {badge.label}
      </span>
    );
  };

  const formatDate = (dateString) => {
    const date = new Date(dateString);
    return date.toLocaleString('en-US', {
      timeZone: 'UTC', // show the exact stored time (UTC), not the viewer's machine timezone
      year: 'numeric',
      month: 'short',
      day: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
    });
  };

  return createPortal(
    <div className="modal-overlay" onClick={onClose}>
      <div className="modal-content stock-history-modal" onClick={(e) => e.stopPropagation()}>
        <div className="modal-header">
          <h2><ScrollText size={20} /> {t('stockHistory.title', 'Stock History')}</h2>
          <button className="modal-close" onClick={onClose} aria-label="Close"><X size={18} /></button>
        </div>

        <div className="variant-info">
          <div className="info-item">
            <span className="info-label">{t('manageStock.variantId', 'Variant ID')}:</span>
            <code>{variant.variant_id}</code>
          </div>
          <div className="info-item">
            <span className="info-label">{t('manageStock.sku', 'SKU')}:</span>
            <span>{variant.sku || '-'}</span>
          </div>
          <div className="info-item">
            <span className="info-label">{t('stockHistory.currentStock', 'Current Stock')}:</span>
            <span className="stock-value">{variant.stock}</span>
          </div>
        </div>

        <div className="modal-body">
          {loading ? (
            <div className="loading-state">{t('stockHistory.loading', 'Loading history...')}</div>
          ) : history.length === 0 ? (
            <div className="empty-state">{t('stockHistory.noRecords', 'No history records found')}</div>
          ) : (
            <>
              <div className="history-list">
                {history.map((record) => {
                  const metadata = record.metadata || {};
                  const isStockChange = record.before_quantity !== null && record.after_quantity !== null;
                  const isFieldChange = metadata.field && metadata.old_value !== undefined;

                  return (
                    <div key={record.id} className="history-item">
                      <div className="history-header">
                        {getActionBadge(record.action)}
                        <span className="history-date">{formatDate(record.created_at)}</span>
                      </div>
                      <div className="history-details">
                        {/* Stock quantity changes */}
                        {isStockChange && (
                          <div className="stock-change">
                            <span className="before">{record.before_quantity}</span>
                            <span className="arrow">→</span>
                            <span className="after">{record.after_quantity}</span>
                            <span className="diff">
                              ({record.after_quantity - record.before_quantity > 0 ? '+' : ''}
                              {record.after_quantity - record.before_quantity})
                            </span>
                          </div>
                        )}

                        {/* Field changes (SKU, Style, Active) */}
                        {isFieldChange && (
                          <div className="field-change">
                            <span className="field-name">
                              {t(`stockHistory.${metadata.field.toLowerCase()}`, metadata.field.toUpperCase())}:
                            </span>
                            <span className="change-values">
                              <span className="old-value">
                                {metadata.old_value === null || metadata.old_value === ''
                                  ? t('stockHistory.empty', '(empty)')
                                  : String(metadata.old_value)}
                              </span>
                              <span className="arrow">→</span>
                              <span className="new-value">
                                {metadata.new_value === null || metadata.new_value === ''
                                  ? t('stockHistory.empty', '(empty)')
                                  : String(metadata.new_value)}
                              </span>
                            </span>
                          </div>
                        )}

                        {/* Additional metadata info */}
                        {metadata.bulk_action && (
                          <div className="metadata-tag">
                            <span className="tag-bulk">{t('stockHistory.bulkOperation', 'Bulk Operation')}</span>
                          </div>
                        )}

                        {metadata.operation && (
                          <div className="metadata-info">
                            {t('stockHistory.operation', 'Operation')}: <strong>{metadata.operation}</strong>
                            {metadata.amount_added && ` (+${metadata.amount_added})`}
                            {metadata.amount_subtracted && ` (-${metadata.amount_subtracted})`}
                            {metadata.new_value !== undefined && metadata.operation === 'set' && ` (set to ${metadata.new_value})`}
                          </div>
                        )}

                        {/* User info */}
                        {record.user && (
                          <div className="history-user">
                            <User size={16} /> {record.user.username} ({record.user.email})
                          </div>
                        )}

                        {/* Reason */}
                        {record.reason && (
                          <div className="history-reason">
                            <MessageSquare size={16} /> {record.reason}
                          </div>
                        )}

                        {/* IP and timestamp */}
                        {metadata.ip && (
                          <div className="metadata-footer">
                            <span className="metadata-ip"><Globe size={16} /> {metadata.ip}</span>
                            {metadata.timestamp && (
                              <span className="metadata-timestamp"><Clock size={16} /> {metadata.timestamp}</span>
                            )}
                          </div>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>

              <div className="history-footer">
                <span className="history-count">{t('stockHistory.showingLast', 'Showing last 20 changes')}</span>
              </div>
            </>
          )}
        </div>
      </div>
    </div>,
    document.body
  );
};

export default StockHistoryModal;

