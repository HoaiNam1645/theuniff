import { useState } from 'react';
import { createPortal } from 'react-dom';
import { useTranslation } from 'react-i18next';
import { Inbox } from 'lucide-react';
import { useToast } from '../../contexts/ToastContext';
import orderService from '../../services/orderService';
import './OrderItemsModal.css';

const OrderItemsModal = ({ order, onClose }) => {
  const { t } = useTranslation();
  const toast = useToast();
  const [selectedMetaIds, setSelectedMetaIds] = useState([]);
  const [selectedItemIds, setSelectedItemIds] = useState([]);
  const [isRemaking, setIsRemaking] = useState(false);
  const [isRemakingQr, setIsRemakingQr] = useState(false);

  if (!order) return null;

  // Toggle meta selection for remake
  const handleToggleMeta = (metaId) => {
    setSelectedMetaIds((prev) =>
      prev.includes(metaId) ? prev.filter((id) => id !== metaId) : [...prev, metaId]
    );
  };

  // Toggle item selection for QR remake
  const handleToggleItem = (itemId) => {
    setSelectedItemIds((prev) =>
      prev.includes(itemId) ? prev.filter((id) => id !== itemId) : [...prev, itemId]
    );
  };

  // Remake selected designs
  const handleRemakeSelected = async () => {
    if (selectedMetaIds.length === 0) {
      toast.error('Vui lòng chọn ít nhất một thiết kế để tạo lại');
      return;
    }

    if (!window.confirm(`Remake ${selectedMetaIds.length} selected design(s)?`)) {
      return;
    }

    setIsRemaking(true);
    try {
      const response = await orderService.remakeFile(selectedMetaIds);
      if (response.status) {
        toast.success(`Successfully remade ${response.data.processed_metas?.length || 0} design(s)!`);
        setSelectedMetaIds([]);
      } else {
        toast.error(response.message || 'Remake failed');
      }
    } catch (error) {
      toast.error(error.response?.data?.message || 'An error occurred');
    } finally {
      setIsRemaking(false);
    }
  };

  // Remake selected QR codes
  const handleRemakeQr = async () => {
    if (selectedItemIds.length === 0) {
      toast.error('Vui lòng chọn ít nhất một sản phẩm để tạo lại QR');
      return;
    }

    if (!window.confirm(`Remake QR for ${selectedItemIds.length} selected item(s)?`)) {
      return;
    }

    setIsRemakingQr(true);
    try {
      const response = await orderService.remakeQr(selectedItemIds);
      if (response.status) {
        toast.success(response.message || 'QR codes remade successfully');
        setSelectedItemIds([]);
      } else {
        toast.error(response.message || 'Remake QR failed');
      }
    } catch (error) {
      toast.error(error.response?.data?.message || 'An error occurred');
    } finally {
      setIsRemakingQr(false);
    }
  };

  const formatCurrency = (amount) => {
    return new Intl.NumberFormat('vi-VN', {
      style: 'currency',
      currency: 'VND',
    }).format(amount || 0);
  };

  return createPortal(
    <div className="oim-overlay" onClick={onClose}>
      <div className="oim-container" onClick={(e) => e.stopPropagation()}>
        {/* Body */}
        <div className="oim-body">
          {!order.items || order.items.length === 0 ? (
            <div className="oim-empty">
              <div className="oim-empty-icon"><Inbox size={24} /></div>
              <p className="oim-empty-text">{t('orderItems.noItems', 'No items found in this order')}</p>
            </div>
          ) : (
            <div className="oim-items-grid">
              {order.items.map((item, index) => (
                <div key={item.id || index} className="oim-item-card">
                  {/* Item Header */}
                  <div className="oim-item-header">
                    <div className="oim-item-select">
                      <input
                        type="checkbox"
                        checked={selectedItemIds.includes(item.id)}
                        onChange={() => handleToggleItem(item.id)}
                        title="Chọn để tạo lại QR"
                      />
                    </div>
                    <span className="oim-item-index">{index + 1}</span>
                    <div className="oim-item-title-wrap">
                      <h3 className="oim-item-name">{item.product_name || 'Unnamed Product'}</h3>
                      {item.sku && <span className="oim-item-sku">SKU: {item.sku}</span>}
                    </div>
                    <div className="oim-item-qty-badge">
                      <span className="oim-qty-label">Qty</span>
                      <span className="oim-qty-value">{item.quantity}</span>
                    </div>
                  </div>

                  {/* Item Content */}
                  <div className="oim-item-content">
                    {/* Images Section */}
                    <div className="oim-images-section">
                      {item.mockup ? (
                        <a href={item.mockup} target="_blank" rel="noopener noreferrer" className="oim-image-link">
                          <img src={item.mockup} alt="Front Mockup" className="oim-image" />
                          <span className="oim-image-label">Mặt trước</span>
                        </a>
                      ) : (
                        <div className="oim-image-placeholder">
                          <span>Không có mặt trước</span>
                        </div>
                      )}
                      {item.mockup_back ? (
                        <a href={item.mockup_back} target="_blank" rel="noopener noreferrer" className="oim-image-link">
                          <img src={item.mockup_back} alt="Back Mockup" className="oim-image" />
                          <span className="oim-image-label">Mặt sau</span>
                        </a>
                      ) : (
                        <div className="oim-image-placeholder">
                          <span>Không có mặt sau</span>
                        </div>
                      )}
                    </div>

                    {/* Details Section */}
                    <div className="oim-details-section">
                      <div className="oim-details-grid">
                        {item.variant_id && (
                          <div className="oim-detail-item">
                            <span className="oim-detail-label">Mã biến thể</span>
                            <span className="oim-detail-value">{item.variant_id}</span>
                          </div>
                        )}
                        {item.color && (
                          <div className="oim-detail-item">
                            <span className="oim-detail-label">{t('orders.filters.color', 'Color')}</span>
                            <span className="oim-detail-value oim-color-value">
                              <span
                                className="oim-color-dot"
                                style={{ backgroundColor: item.color.toLowerCase() }}
                              ></span>
                              {item.color}
                            </span>
                          </div>
                        )}
                        {item.size && (
                          <div className="oim-detail-item">
                            <span className="oim-detail-label">{t('orders.filters.size', 'Size')}</span>
                            <span className="oim-detail-value oim-size-badge">{item.size}</span>
                          </div>
                        )}
                        {item.style && (
                          <div className="oim-detail-item">
                            <span className="oim-detail-label">{t('orders.filters.style', 'Style')}</span>
                            <span className="oim-detail-value">{item.style}</span>
                          </div>
                        )}
                        {item.stitch_count && (
                          <div className="oim-detail-item">
                            <span className="oim-detail-label">Số mũi thêu</span>
                            <span className="oim-detail-value">{item.stitch_count.toLocaleString()}</span>
                          </div>
                        )}
                        {item.price && (
                          <div className="oim-detail-item">
                            <span className="oim-detail-label">Giá</span>
                            <span className="oim-detail-value oim-price">{formatCurrency(item.price)}</span>
                          </div>
                        )}
                      </div>

                      {/* Design Files */}
                      {item.designs && item.designs.length > 0 && (
                        <div className="oim-designs-section">
                          <div className="oim-designs-header">
                            <span className="oim-designs-title">{t('orderItems.designFiles', 'Design Files')}</span>
                            {selectedMetaIds.length > 0 && (
                              <button
                                className="oim-remake-btn"
                                onClick={handleRemakeSelected}
                                disabled={isRemaking}
                              >
                                {isRemaking ? '...' : `Remake (${selectedMetaIds.length})`}
                              </button>
                            )}
                          </div>
                          <div className="oim-designs-list">
                            {item.designs.map((design, idx) => (
                              <div key={idx} className="oim-design-row">
                                {/* Checkbox for remake - only show if has PES file */}
                                {design.meta_id && design.pes_url && (
                                  <input
                                    type="checkbox"
                                    className="oim-design-checkbox"
                                    checked={selectedMetaIds.includes(design.meta_id)}
                                    onChange={() => handleToggleMeta(design.meta_id)}
                                    title="Chọn để tạo lại"
                                  />
                                )}
                                <span className="oim-design-position">{design.position?.toUpperCase() || 'N/A'}</span>
                                <div className="oim-design-files">
                                  {design.dst_url && (
                                    <a href={design.dst_url} target="_blank" rel="noopener noreferrer" className="oim-file-btn oim-file-dst">DST</a>
                                  )}
                                  {design.emb_url && (
                                    <a href={design.emb_url} target="_blank" rel="noopener noreferrer" className="oim-file-btn oim-file-emb">EMB</a>
                                  )}
                                  {design.pes_url && (
                                    <a href={design.pes_url} target="_blank" rel="noopener noreferrer" className="oim-file-btn oim-file-pes">PES</a>
                                  )}
                                  {design.pdf_url && (
                                    <a href={design.pdf_url} target="_blank" rel="noopener noreferrer" className="oim-file-btn oim-file-pdf">PDF</a>
                                  )}
                                </div>
                              </div>
                            ))}
                          </div>
                        </div>
                      )}
                    </div>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>

        {/* Footer */}
        <div className="oim-footer">
          {selectedItemIds.length > 0 && (
            <div className="oim-footer-actions">
              <button
                className="oim-remake-qr-btn"
                onClick={handleRemakeQr}
                disabled={isRemakingQr}
              >
                {isRemakingQr ? 'Remaking...' : `Remake QR (${selectedItemIds.length})`}
              </button>
            </div>
          )}
          <div className="oim-summary">
            <div className="oim-summary-item">
              <span className="oim-summary-label">{t('orderItems.totalItems', 'Total Items')}</span>
              <span className="oim-summary-value">{order.items?.length || 0}</span>
            </div>
            <div className="oim-summary-item">
              <span className="oim-summary-label">{t('orderItems.totalQuantity', 'Total Quantity')}</span>
              <span className="oim-summary-value">
                {order.items?.reduce((sum, item) => sum + (item.quantity || 0), 0) || 0}
              </span>
            </div>
          </div>
          <button className="oim-close-footer-btn" onClick={onClose}>
            {t('common.close')}
          </button>
        </div>
      </div>
    </div>,
    document.body
  );
};

export default OrderItemsModal;
