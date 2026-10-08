import { useState, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import { formatDistanceToNow } from 'date-fns';
import { AlertTriangle, ChevronDown, Store, Truck, DollarSign, Package, FileText, Factory, StickyNote } from 'lucide-react';
import { useToast } from '../../contexts/ToastContext';
import authService from '../../services/authService';
import orderService from '../../services/orderService';
import TimelineModal from '../TimelineModal/TimelineModal';
import FulfillStatusSelect from '../FulfillStatusSelect/FulfillStatusSelect';
import { formatDateTime } from '../../utils/datetime';
import './OrderCard.css';

const OrderCard = ({ order, onClick, onOrderUpdate, onCreateTicket, onEdit, isSelected, onSelect, showCheckbox }) => {
  const navigate = useNavigate();
  const toast = useToast();
  const [userRole, setUserRole] = useState('');
  const [showTimeline, setShowTimeline] = useState(false);
  const [currentOrder, setCurrentOrder] = useState(order);
  const [isExpanded, setIsExpanded] = useState(false);
  const [selectedMetaIds, setSelectedMetaIds] = useState([]);
  const [selectedItemIds, setSelectedItemIds] = useState([]);
  const [isRemaking, setIsRemaking] = useState(false);
  const [isRemakingQr, setIsRemakingQr] = useState(false);

  useEffect(() => {
    const currentUser = authService.getUser();
    if (currentUser && currentUser.role) {
      const roleName = currentUser.role.name || currentUser.role;
      setUserRole(roleName);
    }
  }, []);

  useEffect(() => {
    setCurrentOrder(order);
  }, [order]);

  const getStatusColor = (status) => {
    const colors = {
      new_order: '#8b5cf6',
      producing: '#f59e0b',
      confirm: '#667eea',
      awaiting_shipped: '#f97316',
      shipped: '#10b981',
      on_hold: '#ef4444',
      cancelled: '#6b7280',
      test_order: '#9ca3af',
      cancelled_refund_shipping: '#f87171',
    };
    return colors[status] || '#6b7280';
  };

  const getPaymentStatusColor = (status) => {
    const colors = {
      pending: '#f59e0b',
      paid: '#10b981',
      partial_refund: '#f59e0b',
      full_refund: '#ef4444',
    };
    return colors[status] || '#6b7280';
  };

  const getTierColor = (tier) => {
    const colors = {
      Diamond: 'linear-gradient(135deg, #667eea 0%, #764ba2 100%)',
      Platinum: 'linear-gradient(135deg, #a8edea 0%, #fed6e3 100%)',
      Gold: 'linear-gradient(135deg, #f6d365 0%, #fda085 100%)',
      Silver: 'linear-gradient(135deg, #e0e0e0 0%, #bdbdbd 100%)',
    };
    return colors[tier] || colors.Silver;
  };

  const formatStatus = (status) => {
    return status
      .split('_')
      .map(word => word.charAt(0).toUpperCase() + word.slice(1))
      .join(' ');
  };

  const formatCurrency = (amount) => {
    return new Intl.NumberFormat('en-US', {
      style: 'currency',
      currency: 'USD',
    }).format(amount || 0);
  };

  const getTimeAgo = (dateString) => {
    if (!dateString) return 'N/A';
    try {
      return formatDistanceToNow(new Date(dateString), { addSuffix: true });
    } catch {
      return 'N/A';
    }
  };

  const formatDate = (dateString) => formatDateTime(dateString);

  const handleActionClick = (e, action) => {
    e.stopPropagation();
    switch (action) {
      case 'edit':
        if (onEdit) {
          onEdit(order);
        } else {
          navigate(`/orders/${order.id}/edit`);
        }
        break;
      case 'detail':
        onClick();
        break;
      case 'support':
        if (onCreateTicket) {
          onCreateTicket(order.id, e);
        }
        break;
      default:
        break;
    }
  };

  const toggleExpand = (e) => {
    e.stopPropagation();
    setIsExpanded(!isExpanded);
  };

  // Toggle meta selection for remake
  const handleToggleMeta = (metaId, e) => {
    e.stopPropagation();
    setSelectedMetaIds((prev) =>
      prev.includes(metaId) ? prev.filter((id) => id !== metaId) : [...prev, metaId]
    );
  };

  // Toggle item selection for QR remake
  const handleToggleItem = (itemId, e) => {
    e.stopPropagation();
    setSelectedItemIds((prev) =>
      prev.includes(itemId) ? prev.filter((id) => id !== itemId) : [...prev, itemId]
    );
  };

  // Remake selected designs
  const handleRemakeSelected = async (e) => {
    e.stopPropagation();
    if (selectedMetaIds.length === 0) {
      toast.error('Please select at least 1 design to remake');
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
  const handleRemakeQr = async (e) => {
    e.stopPropagation();
    if (selectedItemIds.length === 0) {
      toast.error('Please select at least 1 item to remake QR');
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

  // Calculate summary info
  const totalItems = order.items?.length || 0;
  const totalQty = order.items?.reduce((sum, item) => sum + (item.quantity || 0), 0) || 0;
  const totalCost = order.pricing?.total_cost || 0;

  return (
    <div className={`order-card ${order.has_ticket ? 'has-ticket' : ''} ${isSelected ? 'selected' : ''} ${isExpanded ? 'expanded' : ''}`}>
      {/* Checkbox for Buy Label */}
      {showCheckbox && (
        <div className="order-card-checkbox" onClick={(e) => e.stopPropagation()}>
          <input
            type="checkbox"
            checked={isSelected}
            onChange={onSelect}
            onClick={(e) => e.stopPropagation()}
          />
        </div>
      )}

      {/* Header - Always visible */}
      <div className="order-card-header">
        <div className="order-card-id">
          <div className="order-stt-wrapper">
            <span className="order-stt">#{order.id}</span>
            {order.order_type && (
              <span className="order-type-badge">{order.order_type}</span>
            )}
          </div>
          <span className="order-ref">{order.ref_id}</span>
          {order.seller_ref && (
            <span className="seller-ref">Seller Ref: {order.seller_ref}</span>
          )}
        </div>
        <div className="order-card-badges">
          {(userRole === 'Admin' || userRole === 'Staff') ? (
            <FulfillStatusSelect
              orderId={currentOrder.id}
              currentStatus={currentOrder.fulfill_status}
              onStatusChange={(updatedOrder) => {
                setCurrentOrder({ ...currentOrder, fulfill_status: updatedOrder.fulfill_status });
                if (onOrderUpdate) onOrderUpdate(updatedOrder);
              }}
            />
          ) : (
            <span
              className="status-badge"
              style={{ backgroundColor: getStatusColor(currentOrder.fulfill_status) }}
            >
              {formatStatus(currentOrder.fulfill_status)}
            </span>
          )}
          {currentOrder.days_since_created > 3 && currentOrder.fulfill_status !== 'shipped' && currentOrder.fulfill_status !== 'cancelled' && (
            <span className="warning-badge"><AlertTriangle size={16} /> {currentOrder.days_since_created}d</span>
          )}
        </div>
      </div>

      {/* Summary Row - Always visible */}
      <div className="order-card-summary">
        {(userRole === 'Admin' || userRole === 'Staff') && order.seller && (
          <div className="summary-item summary-seller">
            <span className="summary-text">{order.seller.username}</span>
            {order.seller.tier && (
              <span className="summary-tier" style={{ background: getTierColor(order.seller.tier) }}>
                {order.seller.tier}
              </span>
            )}
          </div>
        )}
        <div className="summary-item summary-product">
          <span className="summary-product-name">
            {order.items?.[0]?.product_name || 'No product'}
            {totalItems > 1 && <span className="summary-more">+{totalItems - 1}</span>}
          </span>
        </div>
        <div className="summary-item summary-price-item">
          <span className="summary-price">{formatCurrency(totalCost)}</span>
        </div>
      </div>

      <button className="expand-toggle-btn" onClick={toggleExpand}>
        <span className="expand-text">{isExpanded ? 'Collapse' : 'View details'}</span>
        <span className={`expand-icon ${isExpanded ? 'rotated' : ''}`}><ChevronDown size={16} /></span>
      </button>

      {/* Expandable Content */}
      {isExpanded && (
        <div className="order-card-details">
          {/* Seller & Store - Admin & Staff */}
          {(userRole === 'Admin' || userRole === 'Staff') && order.seller && (
            <div className="info-section">
              <div className="section-title"><Store size={16} /> Seller & Store</div>
              <div className="info-row">
                <div className="info-item">
                  <span className="info-label">Seller</span>
                  <span className="info-value">
                    {order.seller.username || 'N/A'}
                    {order.seller.tier && (
                      <span className="tier-badge" style={{ background: getTierColor(order.seller.tier) }}>
                        {order.seller.tier}
                      </span>
                    )}
                  </span>
                </div>
                {order.seller.store_name && (
                  <div className="info-item">
                    <span className="info-label">Store</span>
                    <span className="info-value">{order.seller.store_name}</span>
                  </div>
                )}
              </div>
            </div>
          )}

          {/* Shipping */}
          <div className="info-section">
            <div className="section-title"><Truck size={16} /> Shipping</div>
            <div className="info-row">
              <div className="info-item">
                <span className="info-label">Service</span>
                <span className="info-value">
                  {order.shipping?.service || 'N/A'} - {formatStatus(order.shipping?.method || 'standard')}
                </span>
              </div>
              {order.shipping?.tracking_id && (
                <div className="info-item">
                  <span className="info-label">Tracking</span>
                  <span className="info-value tracking-id">{order.shipping.tracking_id}</span>
                </div>
              )}
            </div>

            {(userRole === 'Admin' || userRole === 'Staff') && (
              <>
                {order.shipping?.address && order.shipping.address.street1 && (
                  <div className="info-row">
                    <div className="info-item full-width">
                      <span className="info-label">Address</span>
                      <span className="info-value address-text">
                        {order.shipping.address.street1}
                        {order.shipping.address.street2 && `, ${order.shipping.address.street2}`}
                        {`, ${order.shipping.address.city}, ${order.shipping.address.state} ${order.shipping.address.zip}, ${order.shipping.address.country}`}
                      </span>
                    </div>
                  </div>
                )}
                <div className="info-row">
                  {order.shipping?.label_url && (
                    <div className="info-item">
                      <span className="info-label">Shipping Label</span>
                      <a href={order.shipping.label_url} target="_blank" rel="noopener noreferrer" className="info-value link">
                        View Label
                      </a>
                    </div>
                  )}
                  {order.convert_label && (
                    <div className="info-item">
                      <span className="info-label">Convert Label</span>
                      <a href={order.convert_label} target="_blank" rel="noopener noreferrer" className="info-value link">
                        View Convert
                      </a>
                    </div>
                  )}
                </div>
              </>
            )}

            {userRole === 'Seller' && order.shipping?.address && (
              <div className="info-row">
                <div className="info-item full-width">
                  <span className="info-label">Destination</span>
                  <span className="info-value address-text">
                    {order.shipping.address.city}, {order.shipping.address.state}, {order.shipping.address.country}
                  </span>
                </div>
              </div>
            )}
          </div>

          {/* Pricing */}
          {order.pricing && (
            <div className="info-section costs-section">
              <div className="section-title"><DollarSign size={16} /> Pricing</div>
              <div className="costs-grid">
                <div className="cost-item">
                  <span className="cost-label">Print Cost</span>
                  <span className="cost-value">{formatCurrency(order.pricing.print_cost ?? 0)}</span>
                </div>
                <div className="cost-item">
                  <span className="cost-label">Shipping Cost</span>
                  <span className="cost-value">{formatCurrency(order.pricing.shipping_cost ?? 0)}</span>
                </div>
                {(order.pricing.extra_fee ?? 0) > 0 && (
                  <div className="cost-item">
                    <span className="cost-label">Extra Fee</span>
                    <span className="cost-value">{formatCurrency(order.pricing.extra_fee)}</span>
                  </div>
                )}
                {(order.pricing.refund_fee ?? 0) > 0 && (
                  <div className="cost-item">
                    <span className="cost-label">Refund Fee</span>
                    <span className="cost-value refund">{formatCurrency(order.pricing.refund_fee)}</span>
                  </div>
                )}
              </div>
              <div className="costs-total">
                <div className="total-row">
                  <span className="total-label">Total Cost</span>
                  <span className="total-value">{formatCurrency(order.pricing.total_cost ?? 0)}</span>
                </div>
                {userRole === 'Admin' && order.pricing.profit_margin && (
                  <div className="profit-row">
                    <span className="profit-label">Profit Margin</span>
                    <span className="profit-value">{order.pricing.profit_margin}%</span>
                  </div>
                )}
              </div>
            </div>
          )}

          {/* Items Details - Staff Only */}
          {userRole === 'Staff' && order.items && order.items.length > 0 && (
            <div className="info-section items-details-section">
              <div className="section-title">
                <Package size={16} /> Items Details
                <div className="section-actions" style={{ marginLeft: 'auto', display: 'flex', gap: '8px' }}>
                  {selectedMetaIds.length > 0 && (
                    <button
                      className="remake-selected-btn"
                      onClick={handleRemakeSelected}
                      disabled={isRemaking}
                    >
                      {isRemaking ? '...' : `Remake Des (${selectedMetaIds.length})`}
                    </button>
                  )}
                  {selectedItemIds.length > 0 && (
                    <button
                      className="remake-selected-btn"
                      onClick={handleRemakeQr}
                      disabled={isRemakingQr}
                      style={{ background: 'linear-gradient(135deg, #10b981 0%, #059669 100%)' }}
                    >
                      {isRemakingQr ? '...' : `Remake QR (${selectedItemIds.length})`}
                    </button>
                  )}
                </div>
              </div>
              {order.items.map((item, index) => (
                <div key={item.id} className="item-detail-card">
                  <div className="item-detail-header">
                    <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                      <input
                        type="checkbox"
                        checked={selectedItemIds.includes(item.id)}
                        onChange={(e) => handleToggleItem(item.id, e)}
                        onClick={(e) => e.stopPropagation()}
                        title="Select for QR Remake"
                        style={{ width: '16px', height: '16px', cursor: 'pointer' }}
                      />
                      <span className="item-number">#{index + 1}</span>
                    </div>
                    <span className="item-name">{item.product_name}</span>
                    <span className="item-qty">Qty: {item.quantity}</span>
                  </div>

                  <div className="item-mockups">
                    {item.mockup && (
                      <a href={item.mockup} target="_blank" rel="noopener noreferrer" className="mockup-link">
                        <img src={item.mockup} alt="Front mockup" className="mockup-thumb" />
                      </a>
                    )}
                    {item.mockup_back && (
                      <a href={item.mockup_back} target="_blank" rel="noopener noreferrer" className="mockup-link">
                        <img src={item.mockup_back} alt="Back mockup" className="mockup-thumb" />
                      </a>
                    )}
                    {item.designs && item.designs.map((design, idx) => (
                      design.pdf_url && (
                        <a key={idx} href={design.pdf_url} target="_blank" rel="noopener noreferrer" className="mockup-link pdf-preview">
                          <img
                            src={design.pdf_url}
                            alt={`${design.position} PDF`}
                            className="mockup-thumb pdf-image"
                            onError={(e) => {
                              e.target.style.display = 'none';
                              e.target.nextElementSibling.style.display = 'flex';
                            }}
                          />
                          <div className="pdf-thumb" style={{ display: 'none' }}>
                            <span className="pdf-icon"><FileText size={20} /></span>
                            <span className="pdf-label">{design.position.toUpperCase()}</span>
                          </div>
                        </a>
                      )
                    ))}
                    {!item.mockup && !item.mockup_back && (!item.designs || item.designs.every(d => !d.pdf_url)) && (
                      <span className="no-mockup">No mockup available</span>
                    )}
                  </div>

                  {item.designs && item.designs.length > 0 && (
                    <div className="item-designs">
                      {item.designs.map((design, idx) => (
                        <div key={idx} className="design-row">
                          {/* Checkbox for remake - only show if has PES file */}
                          {design.meta_id && design.pes_url && (
                            <input
                              type="checkbox"
                              className="design-checkbox"
                              checked={selectedMetaIds.includes(design.meta_id)}
                              onChange={(e) => handleToggleMeta(design.meta_id, e)}
                              onClick={(e) => e.stopPropagation()}
                              title="Select to remake"
                            />
                          )}
                          <span className="design-position-label">{design.position.toUpperCase()}:</span>
                          <div className="design-files-row">
                            {design.dst_url && (
                              <a href={design.dst_url} target="_blank" rel="noopener noreferrer" className="file-btn file-dst">DST</a>
                            )}
                            {design.emb_url && (
                              <a href={design.emb_url} target="_blank" rel="noopener noreferrer" className="file-btn file-emb">EMB</a>
                            )}
                            {design.pes_url && (
                              <a href={design.pes_url} target="_blank" rel="noopener noreferrer" className="file-btn file-pes">PES</a>
                            )}
                          </div>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              ))}
            </div>
          )}

          {/* Production Status - Inline */}
          {(userRole === 'Admin' || userRole === 'Staff') && order.production_statuses && order.production_statuses.length > 0 && (
            <div className="production-status-inline">
              <span className="production-inline-label"><Factory size={16} /> Production:</span>
              <div className="production-badges-inline">
                {order.production_statuses.map((status, idx) => (
                  <span key={idx} className={`production-badge-small production-${status}`}>
                    {formatStatus(status)}
                  </span>
                ))}
              </div>
            </div>
          )}

          {/* Notes & Tags - Admin & Staff */}
          {(userRole === 'Admin' || userRole === 'Staff') && order.metadata?.internal_notes && (
            <div className="footer-note">
              <span className="note-icon"><StickyNote size={16} /></span>
              <span className="note-text">{order.metadata.internal_notes}</span>
            </div>
          )}

          {userRole === 'Admin' && order.metadata?.tags && order.metadata.tags.length > 0 && (
            <div className="footer-tags">
              {order.metadata.tags.map((tag, idx) => (
                <span key={idx} className="tag">{tag}</span>
              ))}
            </div>
          )}
        </div>
      )}

      {/* Action Buttons - Always visible */}
      <div className="order-actions">
        <button
          className="action-btn action-btn-detail"
          onClick={(e) => handleActionClick(e, 'detail')}
          title="View order details"
        >
          Detail
        </button>

        <button
          className="action-btn action-btn-timeline"
          onClick={(e) => {
            e.stopPropagation();
            setShowTimeline(true);
          }}
          title="View order timeline"
        >
          Timeline
        </button>

        {/* Edit button: Admin/Staff can edit any status, Seller only new_order/on_hold */}
        {(userRole === 'Admin' || userRole === 'Staff' ||
          (userRole === 'Seller' && ['new_order', 'on_hold'].includes(order.fulfill_status))
        ) && (
            <button
              className="action-btn action-btn-edit"
              onClick={(e) => handleActionClick(e, 'edit')}
              title="Edit order information"
            >
              Edit
            </button>
          )}

        {/* Support button - Only for Admin, Seller, Support */}
        {(userRole === 'Admin' || userRole === 'Seller' || userRole === 'Support') && (
          <button
            className="action-btn action-btn-support"
            onClick={(e) => handleActionClick(e, 'support')}
            title="Contact support for this order"
          >
            Support
          </button>
        )}
      </div>

      {/* Timeline Modal */}
      {showTimeline && (
        <TimelineModal
          orderId={order.id}
          orderStt={order.order_stt}
          onClose={() => setShowTimeline(false)}
        />
      )}
    </div>
  );
};

export default OrderCard;
