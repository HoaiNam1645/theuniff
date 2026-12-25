import { useState, useEffect } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { ArrowLeft, ClipboardList, DollarSign, Download, Images, Package, QrCode, Truck, User, Video, Zap } from 'lucide-react';
import orderService from '../../services/orderService';
import authService from '../../services/authService';
import { useToast } from '../../contexts/ToastContext';
import TimelineModal from '../../components/TimelineModal/TimelineModal';
import FulfillStatusSelect from '../../components/FulfillStatusSelect/FulfillStatusSelect';
import EditOrderModal from '../../components/EditOrderModal/EditOrderModal';
import { formatDateTime } from '../../utils/datetime';
import { getOrderStatusLabel } from '../../utils/orderStatus';
import './OrderDetail.css';

const OrderDetail = () => {
  const { id } = useParams();
  const navigate = useNavigate();
  const toast = useToast();
  const { t } = useTranslation();
  const [order, setOrder] = useState(null);
  const [refundingLabel, setRefundingLabel] = useState(false);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [userRole, setUserRole] = useState('');
  const [showTimeline, setShowTimeline] = useState(false);
  const [updatingLabel, setUpdatingLabel] = useState(false);
  const [editingOrder, setEditingOrder] = useState(null);

  useEffect(() => {
    const currentUser = authService.getUser();
    if (currentUser && currentUser.role) {
      setUserRole(currentUser.role.name || currentUser.role);
    }
    fetchOrderDetail();
  }, [id]);

  const fetchOrderDetail = async () => {
    try {
      setLoading(true);
      const response = await orderService.getOrderById(id);
      setOrder(response.data);
    } catch (err) {
      setError(err.message || 'Failed to load order details');
    } finally {
      setLoading(false);
    }
  };

  // Hoan label Shippo — tien that, nen lan dau bat xac nhan; cac lan sau
  // (dang QUEUED/PENDING) chi la kiem tra trang thai, khoi hoi lai.
  const handleRefundLabel = async () => {
    const dangCho = order.label_refund && ['QUEUED', 'PENDING'].includes(order.label_refund.status);
    if (!dangCho) {
      const chac = window.confirm(t('orders.detail.refundLabelConfirm',
        'Request a refund for this shipping label? Carrier only approves if the label is unused; money returns in ~14 days.'));
      if (!chac) return;
    }
    try {
      setRefundingLabel(true);
      const res = await orderService.refundShippingLabel(order.id);
      if (res.status) {
        toast.success(res.message);
        if (res.data) setOrder((prev) => ({ ...prev, label_refund: res.data }));
      } else {
        toast.error(res.message || 'Refund failed');
      }
    } catch (err) {
      toast.error(err.response?.data?.message || err.message || 'Refund failed');
    } finally {
      setRefundingLabel(false);
    }
  };

  const handleUpdateLabel = async () => {
    if (!order) return;

    try {
      setUpdatingLabel(true);
      const response = await orderService.postLabel(order.id);

      if (response.status) {
        toast.success('Cập nhật nhãn thành công!');
        // Refresh order data to get updated label info
        await fetchOrderDetail();
      } else {
        toast.error(response.message || 'Failed to update label');
      }
    } catch (err) {
      console.error('Update label error:', err);
      toast.error(err.response?.data?.message || err.message || 'Failed to update label');
    } finally {
      setUpdatingLabel(false);
    }
  };

  const formatCurrency = (amount) => {
    return new Intl.NumberFormat('vi-VN', {
      style: 'currency',
      currency: 'VND',
    }).format(amount || 0);
  };

  const getShippingCustomerName = () => {
    const address = order?.shipping?.address || {};
    return [address.first_name, address.last_name].filter(Boolean).join(' ') || 'N/A';
  };

  const canViewCustomerAddress = ['Admin', 'Staff', 'Seller', 'SellerPartner'].includes(userRole);

  const getStatusColor = (status) => {
    const colors = {
      new_order: '#8b5cf6',
      producing: '#f59e0b',
      confirm: '#667eea',
      awaiting_shipped: '#f97316',
      shipped: '#10b981',
      on_hold: '#ef4444',
      cancelled: '#6b7280',
      cancelled_refund_shipping: '#f87171',
      closed: '#374151',
    };
    return colors[status] || '#6b7280';
  };

  // Seller cancel order handler
  const handleSellerCancel = async () => {
    if (!order) return;

    const confirmMessage = `Are you sure you want to cancel order #${order.id}?\n\nNote: This action cannot be undone.`;
    if (!window.confirm(confirmMessage)) {
      return;
    }

    try {
      const response = await orderService.sellerCancel(order.id, 'Cancelled by seller');
      if (response.status) {
        toast.success('Hủy đơn hàng thành công');
        setOrder({ ...order, fulfill_status: 'cancelled' });
      } else {
        toast.error(response.message || 'Failed to cancel order');
      }
    } catch (error) {
      console.error('Failed to cancel order:', error);
      const errorMessage = error.response?.data?.message || error.message || 'Failed to cancel order';
      toast.error(errorMessage);
    }
  };

  if (loading) {
    return (
      <div className="order-detail-loading">
        <div className="spinner"></div>
        <p>{t('orders.detail.loadingOrder')}</p>
      </div>
    );
  }

  if (error) {
    return (
      <div className="order-detail-error">
        <h2>{t('common.error')}</h2>
        <p>{error}</p>
        <button onClick={() => ('/orders')}>{t('orders.detail.backToOrders')}</button>
      </div>
    );
  }

  if (!order) {
    return (
      <div className="order-detail-error">
        <h2>{t('orders.detail.orderNotFound')}</h2>
        <button onClick={() => navigate('/orders')}>{t('orders.detail.backToOrders')}</button>
      </div>
    );
  }

  return (
    <div className="order-detail-container">
      {/* Header */}
      <div className="order-detail-header">
        <button className="back-button" onClick={() => navigate('/orders')}>
          <ArrowLeft size={16} /> {t('orders.detail.backToOrders')}
        </button>
        <div className="header-content">
          <div className="header-left">
            <h1 title={`Order ${order.order_stt}`}>#{order.id}</h1>
          </div>
          <div className="header-right">
            {(userRole === 'Admin' || userRole === 'Staff') ? (
              <FulfillStatusSelect
                orderId={order.id}
                currentStatus={order.fulfill_status}
                onStatusChange={(updatedOrder) => {
                  setOrder({ ...order, fulfill_status: updatedOrder.fulfill_status });
                }}
              />
            ) : (
              <>
                <span
                  className="status-badge-large"
                  style={{ backgroundColor: getStatusColor(order.fulfill_status) }}
                >
                  {getOrderStatusLabel(order.fulfill_status, t)}
                </span>
                {/* Cancel button for Seller - only show when new_order and unpaid */}
                {userRole === 'Seller' &&
                  order.fulfill_status === 'new_order' &&
                  order.payment_status !== 'paid' && (
                    <button
                      onClick={handleSellerCancel}
                      style={{
                        marginLeft: '12px',
                        padding: '8px 16px',
                        borderRadius: '8px',
                        fontSize: '14px',
                        fontWeight: '600',
                        color: 'white',
                        backgroundColor: '#ef4444',
                        border: 'none',
                        cursor: 'pointer'
                      }}
                    >
                      {t('orders.actions.cancelOrder')}
                    </button>
                  )}
              </>
            )}
          </div>
        </div>
      </div>

      {/* Main Content Grid */}
      <div className="order-detail-grid">

        {/* Left Column */}
        <div className="detail-column-left">

          {/* Order Information */}
          <div className="detail-section">
            <h2 className="section-title"><ClipboardList size={20} /> {t('orders.detail.orderInfo')}</h2>
            <div className="info-grid">
              <div className="info-item">
                <span className="label">{t('orders.detail.orderStt')}</span>
                <span className="value">{order.order_stt}</span>
              </div>
              <div className="info-item">
                <span className="label">{t('orders.detail.referenceId')}</span>
                <span className="value">{order.ref_id}</span>
              </div>
              {order.seller_ref && (
                <div className="info-item">
                  <span className="label">{t('orders.detail.sellerRef')}</span>
                  <span className="value">{order.seller_ref}</span>
                </div>
              )}
              <div className="info-item">
                <span className="label">{t('orders.table.paymentStatus')}</span>
                <span className="value payment-status">{order.payment_status}</span>
              </div>
              <div className="info-item">
                <span className="label">{t('orders.table.createdAt')}</span>
                <span className="value">{formatDateTime(order.timestamps?.created_at || order.created_at)}</span>
              </div>
            </div>
          </div>

          {/* Seller Information - Admin & Staff */}
          {(userRole === 'Admin' || userRole === 'Staff') && order.seller && (
            <div className="detail-section">
              <h2 className="section-title"><User size={20} /> {t('orders.detail.sellerInfo')}</h2>
              <div className="info-grid">
                <div className="info-item">
                  <span className="label">{t('orders.detail.username')}</span>
                  <span className="value">{order.seller.username}</span>
                </div>
                {userRole === 'Admin' && order.seller.email && (
                  <div className="info-item">
                    <span className="label">{t('orders.detail.email')}</span>
                    <span className="value">{order.seller.email}</span>
                  </div>
                )}
                {order.seller.tier && (
                  <div className="info-item">
                    <span className="label">{t('orders.detail.tier')}</span>
                    <span className="value tier-badge">{order.seller.tier}</span>
                  </div>
                )}
                {order.seller.store_name && (
                  <div className="info-item">
                    <span className="label">{t('orders.detail.store')}</span>
                    <span className="value">{order.seller.store_name}</span>
                  </div>
                )}
              </div>
            </div>
          )}

          {/* Shipping Information */}
          <div className="detail-section">
            <h2 className="section-title"><Truck size={20} /> {t('orders.detail.shippingInfo')}</h2>
            <div className="info-grid">
              <div className="info-item">
                <span className="label">{t('orders.detail.service')}</span>
                <span className="value">{order.shipping?.service || 'N/A'}</span>
              </div>
              <div className="info-item">
                <span className="label">{t('orders.detail.method')}</span>
                <span className="value">{order.shipping?.method || 'N/A'}</span>
              </div>
              {order.shipping?.tracking_id && (
                <div className="info-item full-width">
                  <span className="label">{t('orders.detail.trackingId')}</span>
                  <span className="value tracking-id">{order.shipping.tracking_id}</span>
                </div>
              )}
              {canViewCustomerAddress && order.shipping?.address && (
                <>
                  <div className="info-item">
                    <span className="label">{t('orders.detail.customerName', 'Customer Name')}</span>
                    <span className="value">{getShippingCustomerName()}</span>
                  </div>
                  <div className="info-item">
                    <span className="label">{t('orders.detail.phone', 'Phone')}</span>
                    <span className="value">{order.shipping.address.phone || 'N/A'}</span>
                  </div>
                  <div className="info-item full-width">
                    <span className="label">{t('orders.detail.address')}</span>
                    <span className="value address-text">
                      {order.shipping.address.street1 || 'N/A'}
                      {order.shipping.address.street2 && `, ${order.shipping.address.street2}`}
                      <br />
                      {[order.shipping.address.city, order.shipping.address.state, order.shipping.address.zip].filter(Boolean).join(' ') || 'N/A'}
                      <br />
                      {order.shipping.address.country || 'N/A'}
                    </span>
                  </div>
                </>
              )}
              {(userRole === 'Admin' || userRole === 'Staff') && (
                <>
                  {order.shipping?.label_url && (
                    <div className="info-item full-width">
                      <span className="label">{t('orders.detail.shippingLabel')}</span>
                      <a href={order.shipping.label_url} target="_blank" rel="noopener noreferrer" className="link-button">
                        {t('orders.detail.viewLabel')}
                      </a>
                    </div>
                  )}
                  {order.convert_label && (
                    <div className="info-item full-width">
                      <span className="label">{t('orders.detail.convertLabel')}</span>
                      <a href={order.convert_label} target="_blank" rel="noopener noreferrer" className="link-button">
                        {t('orders.detail.viewConvert')}
                      </a>
                    </div>
                  )}
                </>
              )}
            </div>
          </div>

          {/* Items */}
          <div className="detail-section">
            <h2 className="section-title"><Package size={20} /> {t('orders.detail.orderItems')}</h2>
            <div className="items-list">
              {order.items && order.items.map((item, index) => (
                <div key={item.id} className="item-card">
                  <div className="item-header">
                    <span className="item-number">#{index + 1}</span>
                    <span className="item-name">{item.product_name}</span>
                    <span className="item-qty">{t('orders.detail.quantity')}: {item.quantity}</span>
                  </div>

                  {item.variant && (
                    <div className="item-variant-info">
                      <span className="variant-tag">{t('orders.filters.style')}: {item.variant.style}</span>
                      <span className="variant-tag">{t('orders.filters.color')}: {item.variant.color}</span>
                      <span className="variant-tag">{t('orders.filters.size')}: {item.variant.size}</span>
                      {item.variant.sku && <span className="variant-tag">SKU: {item.variant.sku}</span>}
                    </div>
                  )}

                  {item.note && (
                    <div className="item-note-detail">
                      <span className="item-note-label">{t('orders.detail.itemNote', 'Note')}:</span>
                      <span className="item-note-text">{item.note}</span>
                    </div>
                  )}

                  {item.designs && item.designs.some((d) => d.print_size) && (
                    <div className="item-printsizes">
                      <span className="printsize-caption">{t('orders.detail.printSize', 'Print Size')}:</span>
                      {item.designs
                        .filter((d) => d.print_size)
                        .map((d, i) => (
                          <span key={i} className="printsize-tag">{d.position}: {d.print_size}</span>
                        ))}
                    </div>
                  )}

                  <div className="item-images">
                    {item.mockup && (
                      <a href={item.mockup} target="_blank" rel="noopener noreferrer">
                        <img src={item.mockup} alt="Front" className="item-image" />
                      </a>
                    )}
                    {item.mockup_back && (
                      <a href={item.mockup_back} target="_blank" rel="noopener noreferrer">
                        <img src={item.mockup_back} alt="Back" className="item-image" />
                      </a>
                    )}
                    {item.designs && item.designs.map((design, idx) => (
                      design.pdf_url && (
                        <a key={idx} href={design.pdf_url} target="_blank" rel="noopener noreferrer">
                          <img src={design.pdf_url} alt={`${design.position} PDF`} className="item-image" />
                        </a>
                      )
                    ))}
                    {item.designs && item.designs.map((design, idx) => (
                      design.print_url && /\.(png|jpe?g|webp|gif)(\?.*)?$/i.test(design.print_url) && (
                        <a key={`print-${idx}`} href={design.print_url} target="_blank" rel="noopener noreferrer">
                          <img src={design.print_url} alt={`File in ${design.position}`} className="item-image" />
                        </a>
                      )
                    ))}
                  </div>

                  {item.designs && item.designs.length > 0 && (
                    <div className="item-designs">
                      {item.designs.map((design, idx) => (
                        <div key={idx} className="design-files">
                          <span className="design-label">{design.position.toUpperCase()}{design.print_size ? ` · ${design.print_size}` : ''}:</span>
                          <div className="file-buttons">
                            {design.dst_url && (
                              <a href={design.dst_url} target="_blank" rel="noopener noreferrer" className="file-btn dst">DST</a>
                            )}
                            {design.emb_url && (
                              <a href={design.emb_url} target="_blank" rel="noopener noreferrer" className="file-btn emb">EMB</a>
                            )}
                            {design.pes_url && (
                              <a href={design.pes_url} target="_blank" rel="noopener noreferrer" className="file-btn pes">PES</a>
                            )}
                            {design.print_url && (
                              <a href={design.print_url} target="_blank" rel="noopener noreferrer" className="file-btn print">FILE IN</a>
                            )}
                          </div>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              ))}
            </div>
          </div>

          {/* QR Codes Section */}
          {(userRole === 'Admin' || userRole === 'Staff') && order.items && (() => {
            // Collect all QR codes from all items
            const allQrCodes = order.items.flatMap((item, itemIndex) =>
              (item.qr_codes || []).map((qrUrl, qrIndex) => ({
                url: qrUrl,
                label: `Item ${itemIndex + 1} - QR ${qrIndex + 1}`,
                filename: `order_${order.order_stt}_item${itemIndex + 1}_qr${qrIndex + 1}.png`
              }))
            );

            if (allQrCodes.length === 0) return null;

            const API_BASE_URL = import.meta.env.VITE_API_BASE_URL || 'http://localhost:8000/api';

            const handleDownloadQR = async (url, filename) => {
              try {
                // Use backend proxy to avoid CORS issues
                const proxyUrl = `${API_BASE_URL}/proxy/download?url=${encodeURIComponent(url)}&filename=${encodeURIComponent(filename)}`;

                const response = await fetch(proxyUrl);

                if (!response.ok) {
                  throw new Error('Download failed');
                }

                const blob = await response.blob();
                const link = document.createElement('a');
                link.href = URL.createObjectURL(blob);
                link.download = filename;
                document.body.appendChild(link);
                link.click();
                document.body.removeChild(link);
                URL.revokeObjectURL(link.href);
              } catch (err) {
                console.error('Download failed:', err);
                // Fallback: Open in new tab
                window.open(url, '_blank');
                toast.error('Tải xuống thất bại, đã mở trong tab mới');
              }
            };

            const handleDownloadAllQR = async () => {
              toast.info('Đang bắt đầu tải xuống...');
              let successCount = 0;
              for (const qr of allQrCodes) {
                try {
                  await handleDownloadQR(qr.url, qr.filename);
                  successCount++;
                  await new Promise(resolve => setTimeout(resolve, 500)); // Delay between downloads
                } catch (err) {
                  console.error('Failed to download:', qr.url);
                }
              }
              toast.success(`Downloaded ${successCount}/${allQrCodes.length} QR codes`);
            };

            return (
              <div className="detail-section">
                <div className="section-header-with-action">
                  <h2 className="section-title"><QrCode size={20} /> {t('orders.detail.qrCodes')} ({allQrCodes.length})</h2>
                  <button
                    className="action-btn download-all"
                    onClick={handleDownloadAllQR}
                  >
                    <Download size={16} /> {t('orders.detail.downloadAll')}
                  </button>
                </div>
                <div className="qr-codes-grid">
                  {allQrCodes.map((qr, idx) => (
                    <div key={idx} className="qr-code-item">
                      <a href={qr.url} target="_blank" rel="noopener noreferrer">
                        <img src={qr.url} alt={qr.label} className="qr-code-image" />
                      </a>
                      <div className="qr-code-info">
                        <span className="qr-code-label">{qr.label}</span>
                        <button
                          className="qr-download-btn"
                          onClick={() => handleDownloadQR(qr.url, qr.filename)}
                          title="Tải mã QR"
                        >
                          <Download size={18} />
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            );
          })()}

          {/* Merge Images Section (for Tumbler/Print orders) */}
          {order.items && (() => {
            // Collect all merge images from all items
            const allMergeImages = order.items.flatMap((item, itemIndex) =>
              (item.merge_images || []).map((imgUrl, imgIndex) => ({
                url: imgUrl,
                label: `Item ${itemIndex + 1} - Merge ${imgIndex + 1}`,
                filename: `order_${order.order_stt}_item${itemIndex + 1}_merge${imgIndex + 1}.png`
              }))
            );

            if (allMergeImages.length === 0) return null;

            return (
              <div className="detail-section">
                <h2 className="section-title"><Images size={20} /> {t('orders.detail.mergedImages')} ({allMergeImages.length})</h2>
                <div className="qr-codes-grid">
                  {allMergeImages.map((img, idx) => (
                    <div key={idx} className="qr-code-item merge-image-item">
                      <a href={img.url} target="_blank" rel="noopener noreferrer">
                        <img src={img.url} alt={img.label} className="qr-code-image" />
                      </a>
                      <div className="qr-code-info">
                        <span className="qr-code-label">{img.label}</span>
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            );
          })()}

        </div>

        {/* Right Column */}
        <div className="detail-column-right">

          {/* Pricing Summary */}
          {order.pricing && (
            <div className="detail-section pricing-section">
              <h2 className="section-title"><DollarSign size={20} /> {t('orders.detail.pricing')}</h2>
              <div className="pricing-list">
                <div className="pricing-row">
                  <span>{t('orders.detail.printCost')}</span>
                  <span>{formatCurrency(order.pricing.print_cost)}</span>
                </div>
                <div className="pricing-row">
                  <span>{t('orders.detail.shippingCost')}</span>
                  <span>{formatCurrency(order.pricing.shipping_cost)}</span>
                </div>
                {(order.pricing.extra_fee ?? 0) > 0 && (
                  <div className="pricing-row">
                    <span>{t('orders.detail.extraFee')}</span>
                    <span>{formatCurrency(order.pricing.extra_fee)}</span>
                  </div>
                )}
                {(order.pricing.refund_fee ?? 0) > 0 && (
                  <div className="pricing-row refund">
                    <span>{t('orders.detail.refundFee')}</span>
                    <span>-{formatCurrency(order.pricing.refund_fee)}</span>
                  </div>
                )}
                <div className="pricing-row total">
                  <span>{t('orders.detail.totalCost')}</span>
                  <span>{formatCurrency(order.pricing.total_cost)}</span>
                </div>
                {userRole === 'Admin' && order.pricing.profit_margin && (
                  <div className="pricing-row profit">
                    <span>{t('orders.detail.profitMargin')}</span>
                    <span>{order.pricing.profit_margin}%</span>
                  </div>
                )}
              </div>
            </div>
          )}

          {/* Actions */}
          <div className="detail-section">
            <h2 className="section-title"><Zap size={20} /> {t('orders.detail.actionsTitle')}</h2>
            <div className="action-buttons">
              <button
                className="action-btn timeline"
                onClick={() => setShowTimeline(true)}
              >
                {t('orders.modal.timeline')}
              </button>
              {/* Edit button: Admin/Staff can edit any status, Seller only new_order/on_hold */}
              {(userRole === 'Admin' || userRole === 'Staff' ||
                (userRole === 'Seller' && ['new_order', 'on_hold'].includes(order.fulfill_status))
              ) && (
                  <button
                    className="action-btn edit"
                    onClick={() => setEditingOrder(order)}
                  >
                    {t('common.edit')}
                  </button>
                )}
              <button className="action-btn support">
                Hỗ trợ
              </button>
              {(userRole === 'Admin' || userRole === 'Support' || userRole === 'Seller') && (
                <button
                  className="action-btn update-label"
                  onClick={handleUpdateLabel}
                  disabled={updatingLabel}
                >
                  {updatingLabel ? t('orders.detail.updatingLabel') : t('orders.detail.updateLabel')}
                </button>
              )}
              {userRole === 'Admin' && order.can_refund_label && (
                order.label_refund?.status === 'SUCCESS' ? (
                  <span className="action-btn refund-label-done" title={t('orders.detail.refundLabelDoneHint', 'Shippo confirmed the refund')}>
                    {t('orders.detail.refundLabelDone', 'Label refunded')}
                  </span>
                ) : (
                  <button
                    className="action-btn refund-label"
                    onClick={handleRefundLabel}
                    disabled={refundingLabel}
                    title={order.label_refund ? `Shippo: ${order.label_refund.status}` : undefined}
                  >
                    {refundingLabel
                      ? '…'
                      : order.label_refund
                        ? t('orders.detail.refundLabelCheck', { status: order.label_refund.status })
                        : t('orders.detail.refundLabel', 'Refund label')}
                  </button>
                )
              )}
              {(userRole === 'Admin' || userRole === 'Staff') && (
                <button
                  className="action-btn videos"
                  onClick={() => navigate(`/videos?order_id=${order.id}`)}
                >
                  <Video size={16} /> {t('orders.detail.videos')}
                </button>
              )}
            </div>
          </div>

        </div>

      </div>

      {/* Timeline Modal */}
      {showTimeline && (
        <TimelineModal
          orderId={order.id}
          orderStt={order.order_stt}
          onClose={() => setShowTimeline(false)}
        />
      )}

      {/* Edit Order Modal */}
      {editingOrder && (
        <EditOrderModal
          order={editingOrder}
          onClose={() => setEditingOrder(null)}
          onSuccess={() => {
            fetchOrderDetail();
            setEditingOrder(null);
          }}
        />
      )}
    </div>
  );
};

export default OrderDetail;
