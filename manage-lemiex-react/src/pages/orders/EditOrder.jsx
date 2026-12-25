import { useState, useEffect } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { ArrowLeft, ArrowRight, Ban, Check, ClipboardList, Info, Package, Palette, Plus, Tag, Truck } from 'lucide-react';
import { useToast } from '../../contexts/ToastContext';
import orderService from '../../services/orderService';
import LoadingSpinner from '../../components/LoadingSpinner/LoadingSpinner';
import { SHIPPING_METHODS, SHIPPING_SERVICES } from '../../constants/orderConstants';
import { getOrderStatusLabel } from '../../utils/orderStatus';
import './CreateOrderNoDesign.css';
import { useEmbFlow } from '../../utils/features';

const EditOrder = () => {
  const { t } = useTranslation();
  const systemEmbFlow = useEmbFlow();
  const { orderId } = useParams();
  const navigate = useNavigate();
  const toast = useToast();
  const [loading, setLoading] = useState(false);
  const [loadingOrder, setLoadingOrder] = useState(true);
  const [originalOrder, setOriginalOrder] = useState(null);
  const embFlow = systemEmbFlow && originalOrder?.emb_flow !== false;
  const [canUpdate, setCanUpdate] = useState(true);
  const [blockReason, setBlockReason] = useState('');

  const [formData, setFormData] = useState({
    id: '',
    order_type: '',
    ref_id: '',
    api_key: '',
    seller_ref: '',
    order_status: '',
    shipping_method: 'standard',
    shipping_service: 'USPS',
    shipping_label: '',
    tracking_id: '',
    note: '',
    address: {
      name: '',
      phone: '',
      street1: '',
      street2: '',
      city: '',
      state: '',
      zip: '',
      country: 'US',
    },
    line_items: [],
  });

  useEffect(() => {
    loadOrder();
  }, [orderId]);

  const loadOrder = async () => {
    try {
      setLoadingOrder(true);
      const response = await orderService.getOrderById(orderId);

      // Handle both response formats: {success, data} or {status, data}
      const isSuccess = response.success || response.status;
      if (isSuccess && response.data) {
        const order = response.data;
        setOriginalOrder(order);

        // Determine order type: 
        // - label_ship: convert_label has value (URL string)
        // - seller_ship: convert_label is null/undefined/empty
        const hasConvertLabel = order.convert_label && order.convert_label.trim() !== '';
        const orderType = hasConvertLabel ? 'label_ship' : 'seller_ship';

        // Check if order can be updated
        checkCanUpdate(order, orderType);

        // Build recipient name from first_name + last_name
        const firstName = order.shipping?.address?.first_name || '';
        const lastName = order.shipping?.address?.last_name || '';
        const recipientName = `${firstName} ${lastName}`.trim();

        // Map order data to form - hiển thị dữ liệu cũ
        setFormData({
          id: order.id,
          order_type: orderType,
          ref_id: order.ref_id || '',
          api_key: order.store?.api_key || '',
          seller_ref: order.seller_ref || '',
          order_status: order.fulfill_status || 'new_order',
          shipping_method: order.shipping?.method || 'standard',
          shipping_service: order.shipping?.service || 'USPS',
          shipping_label: order.convert_label || order.shipping?.label_url || '',
          tracking_id: order.shipping?.tracking_id || order.tracking_id || '',
          note: order.note || order.production?.notes || '',
          address: {
            name: recipientName,
            phone: order.shipping?.address?.phone || '',
            street1: order.shipping?.address?.street1 || '',
            street2: order.shipping?.address?.street2 || '',
            city: order.shipping?.address?.city || '',
            state: order.shipping?.address?.state || '',
            zip: order.shipping?.address?.zip || '',
            country: order.shipping?.address?.country || 'US',
          },
          line_items: (order.items || []).map(item => ({
            variant_id: item.variant_id || '',
            // Hinh thuc trang tri cua rieng item nay; quyet dinh form hien
            // nhung o nao ben duoi.
            method: item.method || 'embroidery',
            product_name: item.product_name || '',
            quantity: item.quantity || 1,
            mockup: item.mockup || '',
            mockup_back: item.mockup_back || '',
            mockup_sleeve_left: item.mockup_sleeve_left || '',
            mockup_sleeve_right: item.mockup_sleeve_right || '',
            print_files: mapDesignsToPrintFiles(item.designs || []),
          })),
        });
      } else {
        toast.error('Không thể tải dữ liệu đơn hàng');
        navigate('/orders');
      }
    } catch (error) {
      console.error('Không thể tải đơn hàng:', error);
      toast.error('Không thể tải đơn hàng');
      navigate('/orders');
    } finally {
      setLoadingOrder(false);
    }
  };

  // Check conditions that block update
  const checkCanUpdate = (order, orderType) => {
    // Check fulfill_status: producing, shipped, cancelled
    const lockedStatuses = ['producing', 'shipped', 'cancelled'];
    if (lockedStatuses.includes(order.fulfill_status)) {
      setCanUpdate(false);
      setBlockReason(`Order cannot be updated. Status: ${order.fulfill_status}`);
      return;
    }

    // Check tracking_id (only for label_ship)
    if (orderType === 'label_ship' && order.shipping?.tracking_id) {
      setCanUpdate(false);
      setBlockReason('Order cannot be updated. Label already purchased.');
      return;
    }

    // Check production status
    const hasActiveProduction = order.items?.some(item =>
      item.productions?.some(p => ['maped', 'completed'].includes(p.status))
    );
    if (hasActiveProduction) {
      setCanUpdate(false);
      setBlockReason('Order cannot be updated. Production already started.');
      return;
    }

    // Check items status = true (processed)
    const hasProcessedItems = order.items?.some(item => item.status === true);
    if (hasProcessedItems) {
      setCanUpdate(false);
      setBlockReason('Order cannot be updated. Items already processed.');
      return;
    }

    setCanUpdate(true);
    setBlockReason('');
  };

  // Map designs from API to print_files format
  const mapDesignsToPrintFiles = (designs) => {
    if (!designs || designs.length === 0) {
      return [{
        key: 'front',
        url: '',
        url_emb: '',
        url_pes: '',
      }];
    }

    return designs.map(design => ({
      key: design.position || 'front',
      url: design.pdf_url || '',
      url_emb: design.emb_url || '',
      url_pes: design.pes_url || '',
    }));
  };

  const handleInputChange = (e) => {
    const { name, value } = e.target;
    setFormData((prev) => ({
      ...prev,
      [name]: value,
    }));
  };

  const handleAddressChange = (e) => {
    const { name, value } = e.target;
    setFormData((prev) => ({
      ...prev,
      address: {
        ...prev.address,
        [name]: value,
      },
    }));
  };

  const handleItemChange = (index, field, value) => {
    const newItems = [...formData.line_items];
    newItems[index][field] = value;
    setFormData((prev) => ({
      ...prev,
      line_items: newItems,
    }));
  };

  const handlePrintFileChange = (itemIndex, fileIndex, field, value) => {
    const newItems = [...formData.line_items];
    newItems[itemIndex].print_files[fileIndex][field] = value;
    setFormData((prev) => ({
      ...prev,
      line_items: newItems,
    }));
  };

  const addPrintFile = (itemIndex) => {
    const newItems = [...formData.line_items];
    newItems[itemIndex].print_files.push({
      key: 'back',
      url: '',
      url_emb: '',
      url_pes: '',
    });
    setFormData((prev) => ({
      ...prev,
      line_items: newItems,
    }));
  };

  const removePrintFile = (itemIndex, fileIndex) => {
    const newItems = [...formData.line_items];
    if (newItems[itemIndex].print_files.length > 1) {
      newItems[itemIndex].print_files.splice(fileIndex, 1);
      setFormData((prev) => ({
        ...prev,
        line_items: newItems,
      }));
    }
  };

  const handleSubmit = async (e) => {
    e.preventDefault();

    if (!canUpdate) {
      toast.error(blockReason);
      return;
    }

    setLoading(true);

    try {
      const orderData = {
        id: formData.id,
        order_type: formData.order_type,
        ref_id: formData.ref_id,
        api_key: formData.api_key,
        seller_ref: formData.seller_ref,
        order_status: formData.order_status,
        shipping_method: formData.shipping_method,
        shipping_service: formData.shipping_service,
        tracking_id: formData.tracking_id,
        note: formData.note,
        // Luồng EMB: API không còn trả link PES/DST — không gửi url_pes/url_dst để khỏi xoá file cũ.
        line_items: embFlow
          ? formData.line_items.map((li) => ({
              ...li,
              print_files: (li.print_files || []).map(({ url_pes, url_dst, ...f }) => f), // eslint-disable-line no-unused-vars
            }))
          : formData.line_items,
      };

      // Add shipping_label for label_ship
      if (formData.order_type === 'label_ship') {
        orderData.shipping_label = formData.shipping_label;
      }

      // Add address for both label_ship and seller_ship
      orderData.address = formData.address;

      const response = await orderService.updateOrder(orderData);

      if (response.status) {
        toast.success('Cập nhật đơn hàng thành công!');
        // Refresh data tại chỗ thay vì redirect
        await loadOrder();
      } else {
        toast.error(response.message || 'Không thể cập nhật đơn hàng');
      }
    } catch (err) {
      console.error('Error updating order:', err);
      const errorData = err.response?.data;

      // Handle validation errors from backend
      if (errorData?.errors) {
        const errorMessages = Object.values(errorData.errors).flat();
        errorMessages.forEach(msg => toast.error(msg));
      } else {
        const errorMessage = errorData?.message || err.message || 'Không thể cập nhật đơn hàng';
        toast.error(errorMessage);
      }
    } finally {
      setLoading(false);
    }
  };

  if (loadingOrder) {
    return (
      <div className="page-container order-form-page">
        <div className="loading-container">
          <LoadingSpinner />
          <p>Đang tải đơn hàng...</p>
        </div>
      </div>
    );
  }

  const isLabelShip = formData.order_type === 'label_ship';
  const isSellerShip = formData.order_type === 'seller_ship';

  return (
    <div className="page-container order-form-page">
      <div className="page-header">
        <div>
          <h1 className="page-title">Edit Order #{originalOrder?.order_stt}</h1>
          <p className="page-subtitle">
            {isLabelShip ? <><Tag size={16} /> Đơn dùng nhãn có sẵn</> : <><Truck size={16} /> Đơn người bán vận chuyển</>} - {formData.ref_id}
          </p>
        </div>
        <button className="btn btn-secondary" onClick={() => navigate(`/orders`)}>
          <ArrowLeft size={16} /> Quay lại đơn hàng
        </button>
      </div>

      {/* Block Warning */}
      {!canUpdate && (
        <div className="info-box" style={{ background: '#fee2e2', borderColor: '#ef4444', marginBottom: '24px' }}>
          <span className="info-icon"><Ban size={20} /></span>
          <div>
            <strong>Không thể cập nhật:</strong> {blockReason}
          </div>
        </div>
      )}

      {/* Info Box */}
      {canUpdate && (
        <div className="info-box" style={{ background: '#dbeafe', borderColor: '#3b82f6', marginBottom: '24px' }}>
          <span className="info-icon"><Info size={20} /></span>
          <div>
            <strong>Các trường có thể sửa:</strong> Phương thức vận chuyển, dịch vụ, ghi chú, ảnh mẫu và tệp thiết kế
            {isLabelShip && ', shipping label'}
            {', recipient address'}
          </div>
        </div>
      )}

      <form onSubmit={handleSubmit} className="order-form">
        {/* Thông tin đơn hàng - Chỉ đọc */}
        <div className="form-section">
          <div className="section-header">
            <h2><ClipboardList size={20} /> Thông tin đơn hàng</h2>
            <span className="section-badge" style={{ background: '#6b7280' }}>Chỉ đọc</span>
          </div>

          <div className="form-grid">
            <div className="form-group">
              <label>Mã đơn</label>
              <input type="text" value={formData.id} disabled className="input-disabled" />
            </div>

            <div className="form-group">
              <label>Mã tham chiếu</label>
              <input type="text" value={formData.ref_id} disabled className="input-disabled" />
            </div>

            <div className="form-group">
              <label>Loại đơn</label>
              <input
                type="text"
                value={isLabelShip ? 'Label Ship' : 'Seller Ship'}
                disabled
                className="input-disabled"
              />
            </div>

            <div className="form-group">
              <label>Cửa hàng / API Key</label>
              <input type="text" value={formData.api_key} disabled className="input-disabled" />
            </div>

            <div className="form-group">
              <label>Tham chiếu người bán</label>
              <input type="text" value={formData.seller_ref || 'N/A'} disabled className="input-disabled" />
            </div>

            <div className="form-group">
              <label>Trạng thái hoàn thành</label>
              <div className="status-display">
                <span className={`status-badge status-${formData.order_status}`}>
                  {getOrderStatusLabel(formData.order_status, t)}
                </span>
              </div>
            </div>
          </div>
        </div>

        {/* Thông tin vận chuyển */}
        <div className="form-section">
          <div className="section-header">
            <h2><Truck size={20} /> Thông tin vận chuyển</h2>
            <span className="section-badge" style={{ background: canUpdate ? '#10b981' : '#6b7280' }}>
              {canUpdate ? 'Có thể sửa' : 'Đã khóa'}
            </span>
          </div>

          <div className="form-grid">
            <div className="form-group">
              <label htmlFor="shipping_method">Phương thức vận chuyển</label>
              <select
                id="shipping_method"
                name="shipping_method"
                value={formData.shipping_method}
                onChange={handleInputChange}
                disabled={!canUpdate}
              >
                {SHIPPING_METHODS.map((method) => (
                  <option key={method.value} value={method.value}>
                    {method.label}
                  </option>
                ))}
              </select>
            </div>

            <div className="form-group">
              <label htmlFor="shipping_service">Dịch vụ vận chuyển</label>
              <select
                id="shipping_service"
                name="shipping_service"
                value={formData.shipping_service}
                onChange={handleInputChange}
                disabled={!canUpdate}
              >
                {SHIPPING_SERVICES.map((service) => (
                  <option key={service.value} value={service.value}>
                    {service.label}
                  </option>
                ))}
              </select>
            </div>

            <div className="form-group full-width">
              <label htmlFor="tracking_id">Mã vận đơn</label>
              <input
                type="text"
                id="tracking_id"
                name="tracking_id"
                value={formData.tracking_id}
                onChange={handleInputChange}
                placeholder="9400..."
                disabled={!canUpdate}
              />
            </div>

            {/* Shipping Label - Only for Label Ship */}
            {isLabelShip && (
              <div className="form-group full-width">
                <label htmlFor="shipping_label">
                  URL nhãn vận chuyển
                </label>
                <input
                  type="text"
                  id="shipping_label"
                  name="shipping_label"
                  value={formData.shipping_label}
                  onChange={handleInputChange}
                  placeholder="https://open-fs.tiktokshops.us/label/12345.pdf"
                  disabled={!canUpdate}
                />
                {formData.shipping_label && (
                  <a href={formData.shipping_label} target="_blank" rel="noopener noreferrer" className="field-link">
                    Xem nhãn hiện tại <ArrowRight size={16} />
                  </a>
                )}
              </div>
            )}

            {/* Address - For both Label Ship and Seller Ship */}
            <>
              <div className="form-group">
                <label htmlFor="name">Tên người nhận</label>
                <input
                  type="text"
                  id="name"
                  name="name"
                  value={formData.address.name}
                  onChange={handleAddressChange}
                  placeholder="John Doe"
                  disabled={!canUpdate}
                />
              </div>

              <div className="form-group">
                <label htmlFor="phone">Số điện thoại</label>
                <input
                  type="text"
                  id="phone"
                  name="phone"
                  value={formData.address.phone}
                  onChange={handleAddressChange}
                  placeholder="+1 234 567 8900"
                  disabled={!canUpdate}
                />
              </div>

              <div className="form-group full-width">
                <label htmlFor="street1">Địa chỉ dòng 1</label>
                <input
                  type="text"
                  id="street1"
                  name="street1"
                  value={formData.address.street1}
                  onChange={handleAddressChange}
                  placeholder="123 Main St"
                  disabled={!canUpdate}
                />
              </div>

              <div className="form-group full-width">
                <label htmlFor="street2">Địa chỉ dòng 2</label>
                <input
                  type="text"
                  id="street2"
                  name="street2"
                  value={formData.address.street2}
                  onChange={handleAddressChange}
                  placeholder="Apt 4B"
                  disabled={!canUpdate}
                />
              </div>

              <div className="form-group">
                <label htmlFor="city">Thành phố</label>
                <input
                  type="text"
                  id="city"
                  name="city"
                  value={formData.address.city}
                  onChange={handleAddressChange}
                  placeholder="New York"
                  disabled={!canUpdate}
                />
              </div>

              <div className="form-group">
                <label htmlFor="state">Tỉnh/Bang</label>
                <input
                  type="text"
                  id="state"
                  name="state"
                  value={formData.address.state}
                  onChange={handleAddressChange}
                  placeholder="NY"
                  disabled={!canUpdate}
                />
              </div>

              <div className="form-group">
                <label htmlFor="zip">Mã bưu chính</label>
                <input
                  type="text"
                  id="zip"
                  name="zip"
                  value={formData.address.zip}
                  onChange={handleAddressChange}
                  placeholder="10001"
                  disabled={!canUpdate}
                />
              </div>

              <div className="form-group">
                <label htmlFor="country">Quốc gia</label>
                <input
                  type="text"
                  id="country"
                  name="country"
                  value={formData.address.country}
                  onChange={handleAddressChange}
                  placeholder="US"
                  disabled={!canUpdate}
                />
              </div>
            </>

            <div className="form-group full-width">
              <label htmlFor="note">Ghi chú đơn hàng</label>
              <textarea
                id="note"
                name="note"
                value={formData.note}
                onChange={handleInputChange}
                placeholder="Thêm hướng dẫn hoặc ghi chú đặc biệt..."
                rows="3"
                disabled={!canUpdate}
              />
            </div>
          </div>
        </div>

        {/* Line Items */}
        <div className="form-section">
          <div className="section-header">
            <h2><Package size={20} /> Sản phẩm & tệp thiết kế</h2>
            <span className="section-badge" style={{ background: canUpdate ? '#10b981' : '#6b7280' }}>
              {canUpdate ? 'Có thể sửa' : 'Đã khóa'}
            </span>
          </div>

          {formData.line_items.map((item, itemIndex) => (
            <div key={itemIndex} className="line-item-card">
              <div className="line-item-header">
                <h3>Sản phẩm #{itemIndex + 1}</h3>
              </div>

              <div className="form-grid">
                {/* Read-only fields */}
                <div className="form-group">
                  <label>Mã biến thể</label>
                  <input
                    type="text"
                    value={item.variant_id}
                    disabled
                    className="input-disabled"
                  />
                </div>

                <div className="form-group">
                  <label>Tên sản phẩm</label>
                  <input
                    type="text"
                    value={item.product_name}
                    disabled
                    className="input-disabled"
                  />
                </div>

                <div className="form-group">
                  <label>Số lượng</label>
                  <input
                    type="number"
                    value={item.quantity}
                    disabled
                    className="input-disabled"
                  />
                </div>

                {/* Editable mockup fields */}
                <div className="form-group full-width">
                  <label>URL ảnh mẫu mặt trước</label>
                  <input
                    type="url"
                    value={item.mockup}
                    onChange={(e) => handleItemChange(itemIndex, 'mockup', e.target.value)}
                    placeholder="https://example.com/mockup-front.png"
                    disabled={!canUpdate}
                  />
                  {item.mockup && (
                    <a href={item.mockup} target="_blank" rel="noopener noreferrer" className="field-link">
                      Xem ảnh mẫu <ArrowRight size={16} />
                    </a>
                  )}
                </div>

                <div className="form-group full-width">
                  <label>URL ảnh mẫu mặt sau</label>
                  <input
                    type="url"
                    value={item.mockup_back}
                    onChange={(e) => handleItemChange(itemIndex, 'mockup_back', e.target.value)}
                    placeholder="https://example.com/mockup-back.png"
                    disabled={!canUpdate}
                  />
                  {item.mockup_back && (
                    <a href={item.mockup_back} target="_blank" rel="noopener noreferrer" className="field-link">
                      Xem ảnh mẫu <ArrowRight size={16} />
                    </a>
                  )}
                </div>
              </div>

              {/* Print Files */}
              <div style={{ marginTop: '24px' }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '16px' }}>
                  <h4 style={{ margin: 0, fontSize: '16px', fontWeight: '600' }}>
                    <Palette size={20} /> Tệp thiết kế
                  </h4>
                  {canUpdate && (
                    <button
                      type="button"
                      className="btn btn-sm btn-primary"
                      onClick={() => addPrintFile(itemIndex)}
                    >
                      <Plus size={16} /> Thêm mặt thiết kế
                    </button>
                  )}
                </div>

                {item.print_files.map((file, fileIndex) => (
                  <div key={fileIndex} className="print-file-card">
                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '12px' }}>
                      <strong>Thiết kế #{fileIndex + 1} - {file.key.toUpperCase()}</strong>
                      {canUpdate && item.print_files.length > 1 && (
                        <button
                          type="button"
                          className="btn btn-sm btn-danger"
                          onClick={() => removePrintFile(itemIndex, fileIndex)}
                        >
                          Xóa
                        </button>
                      )}
                    </div>

                    <div className="form-grid">
                      <div className="form-group">
                        <label>Vị trí</label>
                        <select
                          value={file.key}
                          onChange={(e) => handlePrintFileChange(itemIndex, fileIndex, 'key', e.target.value)}
                          disabled={!canUpdate}
                        >
                          {/* In chi in duoc mat truoc/sau; theu them tay ao.
                              Phai khop PRINT_POSITIONS o backend. */}
                          <option value="front">Mặt trước</option>
                          <option value="back">Mặt sau</option>
                          {item.method !== 'print' && (
                            <>
                              <option value="sleeve_left">Tay trái</option>
                              <option value="sleeve_right">Tay phải</option>
                              <option value="special_design">Thiết kế đặc biệt</option>
                            </>
                          )}
                        </select>
                      </div>

                      {/* ---- Chi HANG IN: mot file anh cho moi mat ---- */}
                      {item.method === 'print' && (
                        <div className="form-group full-width">
                          <label>File thiết kế</label>
                          <input
                            type="url"
                            value={file.url}
                            onChange={(e) => handlePrintFileChange(itemIndex, fileIndex, 'url', e.target.value)}
                            placeholder="https://example.com/design.png"
                            disabled={!canUpdate}
                          />
                          {file.url && (
                            <a href={file.url} target="_blank" rel="noopener noreferrer" className="field-link">
                              Xem file <ArrowRight size={16} />
                            </a>
                          )}
                        </div>
                      )}

                      {/* ---- Chi HANG THEU: file may ---- */}
                      {item.method !== 'print' && (
                        <>
                          <div className="form-group">
                            <label>URL tệp EMB</label>
                            <input
                              type="url"
                              value={file.url_emb}
                              onChange={(e) => handlePrintFileChange(itemIndex, fileIndex, 'url_emb', e.target.value)}
                              placeholder="https://example.com/design.emb or Google Drive link"
                              disabled={!canUpdate}
                            />
                            {file.url_emb && (
                              <a href={file.url_emb} target="_blank" rel="noopener noreferrer" className="field-link">
                                Xem EMB <ArrowRight size={16} />
                              </a>
                            )}
                          </div>

                          {/* Luồng EMB: không dùng file PES nữa */}
                          {!embFlow && (
                          <div className="form-group">
                            <label>URL tệp PES</label>
                            <input
                              type="url"
                              value={file.url_pes}
                              onChange={(e) => handlePrintFileChange(itemIndex, fileIndex, 'url_pes', e.target.value)}
                              placeholder="https://example.com/design.pes or Google Drive link"
                              disabled={!canUpdate}
                            />
                            {file.url_pes && (
                              <a href={file.url_pes} target="_blank" rel="noopener noreferrer" className="field-link">
                                Xem PES <ArrowRight size={16} />
                              </a>
                            )}
                          </div>
                          )}
                        </>
                      )}
                    </div>
                  </div>
                ))}
              </div>
            </div>
          ))}
        </div>

        {/* Submit Button */}
        <div className="form-actions">
          <button type="button" className="btn btn-secondary" onClick={() => navigate(`/orders/${orderId}`)}>
            Hủy
          </button>
          <button
            type="submit"
            className="btn btn-primary btn-lg"
            disabled={loading || !canUpdate}
            style={{ minWidth: '180px', opacity: (loading || !canUpdate) ? 0.6 : 1 }}
          >
            {loading ? 'Đang cập nhật...' : <><Check size={16} /> Cập nhật đơn hàng</>}
          </button>
        </div>
      </form>

      <style>{`
        .input-disabled {
          background: #f3f4f6 !important;
          color: #6b7280 !important;
          cursor: not-allowed;
        }
        .field-link {
          display: inline-flex;
          align-items: center;
          gap: 4px;
          margin-top: 4px;
          font-size: 12px;
          color: #6366f1;
          text-decoration: none;
        }
        .field-link:hover {
          text-decoration: underline;
        }
        .print-file-card {
          background: white;
          padding: 16px;
          border-radius: 8px;
          margin-bottom: 12px;
          border: 1px solid #e5e7eb;
        }
        .status-display {
          padding: 8px 0;
        }
        .status-badge {
          display: inline-block;
          padding: 6px 12px;
          border-radius: 20px;
          font-size: 13px;
          font-weight: 600;
          color: white;
        }
        .status-new_order { background: #8b5cf6; }
        .status-confirm { background: #667eea; }
        .status-producing { background: #f59e0b; }
        .status-shipped { background: #10b981; }
        .status-on_hold { background: #ef4444; }
        .status-cancelled { background: #6b7280; }
        .status-test_order { background: #9ca3af; }
        .field-hint {
          display: block;
          margin-top: 4px;
          font-size: 11px;
          color: #9ca3af;
          font-style: italic;
        }
      `}</style>
    </div>
  );
};

export default EditOrder;
