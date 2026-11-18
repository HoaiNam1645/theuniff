import { useState, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { useToast } from '../../contexts/ToastContext';
import { ArrowLeft, ClipboardList, AlertTriangle, Truck, MapPin, Package, Info, Check } from 'lucide-react';
import orderService from '../../services/orderService';
import storeService from '../../services/storeService';
import ProductVariantCascade from '../../components/ProductVariantCascade/ProductVariantCascade';
import { ORDER_STATUSES, SHIPPING_METHODS, SHIPPING_SERVICES } from '../../constants/orderConstants';
import { getOrderStatusLabel } from '../../utils/orderStatus';
import './CreateOrderNoDesign.css';

const CreateOrderNoDesign = () => {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const toast = useToast();
  const [loading, setLoading] = useState(false);
  const [loadingStores, setLoadingStores] = useState(true);
  const [stores, setStores] = useState([]);

  const [formData, setFormData] = useState({
    ref_id: '',
    api_key: '',
    seller_ref: '',
    order_status: 'new_order',
    shipping_method: 'standard',
    shipping_service: 'USPS',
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
    line_items: [
      {
        variant_id: '',
        product_name: '',
        quantity: 1,
        mockup: '',
        mockup_back: '',
        mockup_sleeve_left: '',
        mockup_sleeve_right: '',
        print_files: [],
        sides: 1,
        id_style: '',
      },
    ],
  });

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

  // Load stores on mount
  useEffect(() => {
    loadStores();
  }, []);

  const loadStores = async () => {
    try {
      setLoadingStores(true);
      const response = await storeService.getStores();

      // response.data is already the stores array
      const storesList = response.data;

      if (Array.isArray(storesList) && storesList.length > 0) {
        setStores(storesList);

        // Auto-select if only one store
        if (storesList.length === 1 && storesList[0].api_key) {
          setFormData((prev) => ({
            ...prev,
            api_key: storesList[0].api_key,
          }));
        }
      }
    } catch (error) {
      console.error('Failed to load stores:', error);
    } finally {
      setLoadingStores(false);
    }
  };

  const handleItemChange = (index, field, value) => {
    const newItems = [...formData.line_items];
    newItems[index][field] = value;
    setFormData((prev) => ({
      ...prev,
      line_items: newItems,
    }));
  };

  const handleVariantSelect = (index, variantData) => {
    const newItems = [...formData.line_items];
    newItems[index] = {
      ...newItems[index],
      variant_id: variantData.variant_id,
      product_name: variantData.full_name,
      // Keep other fields as is
    };
    setFormData((prev) => ({
      ...prev,
      line_items: newItems,
    }));
  };

  const addItem = () => {
    setFormData((prev) => ({
      ...prev,
      line_items: [
        ...prev.line_items,
        {
          variant_id: '',
          product_name: '',
          quantity: 1,
          mockup: '',
          mockup_back: '',
          mockup_sleeve_left: '',
          mockup_sleeve_right: '',
          print_files: [],
          sides: 1,
          id_style: '',
        },
      ],
    }));
  };

  const removeItem = (index) => {
    if (formData.line_items.length === 1) return;
    const newItems = formData.line_items.filter((_, i) => i !== index);
    setFormData((prev) => ({
      ...prev,
      line_items: newItems,
    }));
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    setLoading(true);

    try {
      const orderData = {
        order_type: 'no_design',
        product_type: 'Shirt',
        ...formData,
      };

      const response = await orderService.createOrder(orderData);

      if (response.status) {
        toast.success(`Tạo đơn hàng thành công! Mã đơn: ${response.data.order_id}`);
        // Optional: Navigate after a short delay
        setTimeout(() => navigate('/orders'), 1500);
      } else {
        toast.error(response.message || 'Không thể tạo đơn hàng');
      }
    } catch (err) {
      console.error('Lỗi khi tạo đơn hàng:', err);
      const errorMessage = err.response?.data?.message || err.message || 'Không thể tạo đơn hàng';
      toast.error(errorMessage);
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="page-container order-form-page">
      <div className="page-header">
        <div>
          <h1 className="page-title">Tạo đơn - Không thiết kế</h1>
          <p className="page-subtitle">
            Tạo đơn sản phẩm trống không có tệp thiết kế. Cung cấp địa chỉ giao hàng thay cho nhãn vận chuyển.
          </p>
        </div>
        <button className="btn btn-secondary" onClick={() => navigate('/orders')}>
          <ArrowLeft size={16} /> Quay lại danh sách đơn
        </button>
      </div>

      <form onSubmit={handleSubmit} className="order-form">
        {/* Thông tin đơn hàng */}
        <div className="form-section">
          <div className="section-header">
            <h2><ClipboardList size={20} /> Thông tin đơn hàng</h2>
            <span className="section-badge">Bắt buộc</span>
          </div>

          <div className="form-grid">
            <div className="form-group">
              <label htmlFor="ref_id">
                Mã tham chiếu đơn hàng <span className="required">*</span>
              </label>
              <input
                type="text"
                id="ref_id"
                name="ref_id"
                value={formData.ref_id}
                onChange={handleInputChange}
                placeholder="e.g., ORDER-12345"
                required
              />
              <small>Mã định danh duy nhất của đơn hàng</small>
            </div>

            <div className="form-group">
              <label htmlFor="api_key">
                Cửa hàng / API Key <span className="required">*</span>
              </label>
              {loadingStores ? (
                <div className="loading-select">
                  <span className="spinner-small"></span>
                  Đang tải cửa hàng...
                </div>
              ) : stores.length > 0 ? (
                <>
                  <select
                    id="api_key"
                    name="api_key"
                    value={formData.api_key}
                    onChange={handleInputChange}
                    required
                    style={{ width: '100%' }}
                  >
                    <option value="">Chọn cửa hàng...</option>
                    {stores.map((store) => (
                      <option key={store.id} value={store.api_key || ''}>
                        {store.name} {store.api_key ? `(${store.api_key.substring(0, 20)}...)` : '(Không có API Key)'}
                      </option>
                    ))}
                  </select>
                  <small style={{ display: 'block', marginTop: '4px', color: '#666' }}>
                    {stores.length} cửa hàng khả dụng • Đã chọn: {formData.api_key ? 'Có' : 'Không'}
                  </small>
                </>
              ) : (
                <>
                  <input
                    type="text"
                    id="api_key"
                    name="api_key"
                    value={formData.api_key}
                    onChange={handleInputChange}
                    placeholder="API key của bạn"
                    required
                  />
                  <small style={{ display: 'block', marginTop: '4px', color: '#f59e0b' }}>
                    <AlertTriangle size={16} /> Không tìm thấy cửa hàng. Vui lòng nhập API key thủ công hoặc liên hệ quản trị viên.
                  </small>
                </>
              )}
            </div>

            <div className="form-group">
              <label htmlFor="seller_ref">Tham chiếu người bán</label>
              <input
                type="text"
                id="seller_ref"
                name="seller_ref"
                value={formData.seller_ref}
                onChange={handleInputChange}
                placeholder="e.g., SHOP-12345"
              />
              <small>Tham chiếu tùy chọn của người bán</small>
            </div>

            <div className="form-group">
              <label htmlFor="order_status">
                Trạng thái đơn hàng <span className="required">*</span>
              </label>
              <select
                id="order_status"
                name="order_status"
                value={formData.order_status}
                onChange={handleInputChange}
                required
              >
                {ORDER_STATUSES.map((status) => (
                  <option key={status.value} value={status.value}>
                    {getOrderStatusLabel(status.value, t)}
                  </option>
                ))}
              </select>
              <small>
                {ORDER_STATUSES.find(s => s.value === formData.order_status)?.description || 'Mức độ ưu tiên của đơn hàng'}
              </small>
            </div>
          </div>
        </div>

        {/* Thông tin vận chuyển */}
        <div className="form-section">
          <div className="section-header">
            <h2><Truck size={20} /> Thông tin vận chuyển</h2>
            <span className="section-badge">Bắt buộc</span>
          </div>

          <div className="form-grid">
            <div className="form-group">
              <label htmlFor="shipping_method">
                Phương thức vận chuyển <span className="required">*</span>
              </label>
              <select
                id="shipping_method"
                name="shipping_method"
                value={formData.shipping_method}
                onChange={handleInputChange}
                required
              >
                {SHIPPING_METHODS.map((method) => (
                  <option key={method.value} value={method.value}>
                    {method.label}
                  </option>
                ))}
              </select>
              <small>
                {SHIPPING_METHODS.find(m => m.value === formData.shipping_method)?.description}
              </small>
            </div>

            <div className="form-group">
              <label htmlFor="shipping_service">Dịch vụ vận chuyển</label>
              <select
                id="shipping_service"
                name="shipping_service"
                value={formData.shipping_service}
                onChange={handleInputChange}
              >
                {SHIPPING_SERVICES.map((service) => (
                  <option key={service.value} value={service.value}>
                    {service.label}
                  </option>
                ))}
              </select>
              <small>
                {SHIPPING_SERVICES.find(s => s.value === formData.shipping_service)?.description}
              </small>
            </div>



            <div className="form-group full-width">
              <label htmlFor="note">Ghi chú đơn hàng</label>
              <textarea
                id="note"
                name="note"
                value={formData.note}
                onChange={handleInputChange}
                placeholder="Thêm hướng dẫn hoặc ghi chú đặc biệt..."
                rows="3"
              />
            </div>
          </div>
        </div>

        {/* Địa chỉ giao hàng */}
        <div className="form-section">
          <div className="section-header">
            <h2><MapPin size={20} /> Địa chỉ giao hàng</h2>
            <span className="section-badge">Bắt buộc</span>
          </div>

          <div className="form-grid">
            <div className="form-group">
              <label htmlFor="address_name">
                Tên người nhận <span className="required">*</span>
              </label>
              <input
                type="text"
                id="address_name"
                name="name"
                value={formData.address.name}
                onChange={handleAddressChange}
                placeholder="John Doe"
                required
              />
              <small>Họ tên đầy đủ của người nhận</small>
            </div>

            <div className="form-group">
              <label htmlFor="address_phone">Số điện thoại</label>
              <input
                type="tel"
                id="address_phone"
                name="phone"
                value={formData.address.phone}
                onChange={handleAddressChange}
                placeholder="+1234567890"
              />
              <small>Số điện thoại liên hệ</small>
            </div>

            <div className="form-group full-width">
              <label htmlFor="address_street1">
                Địa chỉ <span className="required">*</span>
              </label>
              <input
                type="text"
                id="address_street1"
                name="street1"
                value={formData.address.street1}
                onChange={handleAddressChange}
                placeholder="123 Main Street"
                required
              />
              <small>Địa chỉ đường, hộp thư, tên công ty hoặc người nhận thay</small>
            </div>

            <div className="form-group full-width">
              <label htmlFor="address_street2">Căn hộ, phòng, tầng...</label>
              <input
                type="text"
                id="address_street2"
                name="street2"
                value={formData.address.street2}
                onChange={handleAddressChange}
                placeholder="Căn hộ, phòng, tòa nhà, tầng..."
              />
            </div>

            <div className="form-group">
              <label htmlFor="address_city">
                Thành phố <span className="required">*</span>
              </label>
              <input
                type="text"
                id="address_city"
                name="city"
                value={formData.address.city}
                onChange={handleAddressChange}
                placeholder="New York"
                required
              />
            </div>

            <div className="form-group">
              <label htmlFor="address_state">
                Tỉnh/Bang <span className="required">*</span>
              </label>
              <input
                type="text"
                id="address_state"
                name="state"
                value={formData.address.state}
                onChange={handleAddressChange}
                placeholder="NY"
                required
              />
              <small>Tỉnh, bang hoặc khu vực</small>
            </div>

            <div className="form-group">
              <label htmlFor="address_zip">
                Mã bưu chính <span className="required">*</span>
              </label>
              <input
                type="text"
                id="address_zip"
                name="zip"
                value={formData.address.zip}
                onChange={handleAddressChange}
                placeholder="10001"
                required
              />
            </div>

            <div className="form-group">
              <label htmlFor="address_country">
                Quốc gia <span className="required">*</span>
              </label>
              <select
                id="address_country"
                name="country"
                value={formData.address.country}
                onChange={handleAddressChange}
                required
              >
                <option value="US">Hoa Kỳ</option>
                <option value="CA">Canada</option>
                <option value="GB">Vương quốc Anh</option>
                <option value="AU">Úc</option>
                <option value="DE">Đức</option>
                <option value="FR">Pháp</option>
                <option value="JP">Nhật Bản</option>
                <option value="VN">Việt Nam</option>
              </select>
              <small>Chọn quốc gia nhận hàng</small>
            </div>
          </div>

          <div className="info-box">
            <span className="info-icon"><Package size={16} /></span>
            <div>
              <strong>ĐƠN KHÔNG THIẾT KẾ:</strong> Hệ thống sẽ tạo nhãn vận chuyển dựa trên địa chỉ này.
              Không cần cung cấp nhãn vận chuyển TikTok cho loại đơn này.
            </div>
          </div>
        </div>

        {/* Line Items */}
        <div className="form-section">
          <div className="section-header">
            <h2><Package size={20} /> Sản phẩm</h2>
            <button type="button" className="btn btn-sm btn-primary" onClick={addItem}>
              + Thêm sản phẩm
            </button>
          </div>

          {formData.line_items.map((item, index) => (
            <div key={index} className="line-item-card">
              <div className="line-item-header">
                <h3>Sản phẩm #{index + 1}</h3>
                {formData.line_items.length > 1 && (
                  <button
                    type="button"
                    className="btn btn-sm btn-danger"
                    onClick={() => removeItem(index)}
                  >
                    Xóa
                  </button>
                )}
              </div>

              <div className="form-grid">
                <div className="form-group full-width">
                  <label>
                    Biến thể sản phẩm <span className="required">*</span>
                  </label>
                  <ProductVariantCascade
                    value={item.variant_id}
                    onChange={(variantId) => handleItemChange(index, 'variant_id', variantId)}
                    onVariantSelect={(variantData) => handleVariantSelect(index, variantData)}
                  />
                  <small>
                    Chọn sản phẩm, sau đó chọn màu và kích thước để lấy biến thể
                  </small>
                </div>

                <div className="form-group full-width">
                  <label>
                    Mã biến thể <span className="required">*</span>
                  </label>
                  <input
                    type="text"
                    value={item.variant_id || ''}
                    readOnly
                    placeholder="Chọn sản phẩm, màu và kích thước ở trên"
                    required
                    style={{
                      background: item.variant_id ? '#f0fdf4' : '#f9fafb',
                      cursor: 'not-allowed',
                      fontWeight: item.variant_id ? '600' : '400',
                      color: item.variant_id ? '#166534' : '#6b7280'
                    }}
                  />
                  <small>
                    {item.variant_id
                      ? <><Check size={16} /> Variant selected: {item.product_name || item.variant_id}</>
                      : 'Will be auto-filled when you select product, color, and size'}
                  </small>
                </div>

                <div className="form-group">
                  <label>
                    Số lượng <span className="required">*</span>
                  </label>
                  <input
                    type="number"
                    value={item.quantity}
                    onChange={(e) => handleItemChange(index, 'quantity', parseInt(e.target.value))}
                    min="1"
                    required
                  />
                </div>

                <div className="form-group">
                  <label>Số mặt</label>
                  <input
                    type="number"
                    value={item.sides}
                    onChange={(e) => handleItemChange(index, 'sides', parseInt(e.target.value))}
                    min="1"
                  />
                </div>

                <div className="form-group full-width">
                  <label>
                    URL ảnh mẫu mặt trước <span className="required">*</span>
                  </label>
                  <input
                    type="url"
                    value={item.mockup}
                    onChange={(e) => handleItemChange(index, 'mockup', e.target.value)}
                    placeholder="https://example.com/mockup-front.png"
                    required
                  />
                  <small>Cần ít nhất một ảnh mẫu</small>
                </div>

                <div className="form-group">
                  <label>URL ảnh mẫu mặt sau</label>
                  <input
                    type="url"
                    value={item.mockup_back}
                    onChange={(e) => handleItemChange(index, 'mockup_back', e.target.value)}
                    placeholder="https://example.com/mockup-back.png"
                  />
                </div>

                <div className="form-group">
                  <label>URL ảnh mẫu tay trái</label>
                  <input
                    type="url"
                    value={item.mockup_sleeve_left}
                    onChange={(e) => handleItemChange(index, 'mockup_sleeve_left', e.target.value)}
                    placeholder="https://example.com/mockup-sleeve-left.png"
                  />
                </div>

                <div className="form-group">
                  <label>URL ảnh mẫu tay phải</label>
                  <input
                    type="url"
                    value={item.mockup_sleeve_right}
                    onChange={(e) => handleItemChange(index, 'mockup_sleeve_right', e.target.value)}
                    placeholder="https://example.com/mockup-sleeve-right.png"
                  />
                </div>

                <div className="form-group">
                  <label>Mã kiểu dáng</label>
                  <input
                    type="text"
                    value={item.id_style}
                    onChange={(e) => handleItemChange(index, 'id_style', e.target.value)}
                    placeholder="e.g., STYLE-001"
                  />
                </div>
              </div>

              <div className="info-box">
                <span className="info-icon"><Info size={16} /></span>
                <div>
                  <strong>ĐƠN KHÔNG THIẾT KẾ:</strong> Tệp in phải để trống. Đây là đơn sản phẩm trống
                  products only. We'll create shipping labels based on the address provided above.
                </div>
              </div>
            </div>
          ))}
        </div>

        {/* Submit Button */}
        <div className="form-actions">
          <button type="button" className="btn btn-secondary" onClick={() => navigate('/orders')}>
            Hủy
          </button>
          <button
            type="submit"
            className="btn btn-primary btn-lg"
            disabled={loading}
            style={{ minWidth: '180px', opacity: loading ? 0.6 : 1 }}
          >
            {loading ? 'Đang tạo...' : <><Check size={16} /> Tạo đơn hàng</>}
          </button>
        </div>
      </form>
    </div>
  );
};

export default CreateOrderNoDesign;
