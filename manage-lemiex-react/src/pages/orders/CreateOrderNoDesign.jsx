import { useState, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import { useToast } from '../../contexts/ToastContext';
import { ArrowLeft, ClipboardList, AlertTriangle, Truck, MapPin, Package, Info, Check } from 'lucide-react';
import orderService from '../../services/orderService';
import storeService from '../../services/storeService';
import ProductVariantCascade from '../../components/ProductVariantCascade/ProductVariantCascade';
import { ORDER_STATUSES, SHIPPING_METHODS, SHIPPING_SERVICES } from '../../constants/orderConstants';
import './CreateOrderNoDesign.css';

const CreateOrderNoDesign = () => {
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
        toast.success(`Order created successfully! Order ID: ${response.data.order_id}`);
        // Optional: Navigate after a short delay
        setTimeout(() => navigate('/orders'), 1500);
      } else {
        toast.error(response.message || 'Failed to create order');
      }
    } catch (err) {
      console.error('Error creating order:', err);
      const errorMessage = err.response?.data?.message || err.message || 'Failed to create order';
      toast.error(errorMessage);
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="page-container order-form-page">
      <div className="page-header">
        <div>
          <h1 className="page-title">Create Order - No Design</h1>
          <p className="page-subtitle">
            Create blank product orders without design files. Provide shipping address instead of labels.
          </p>
        </div>
        <button className="btn btn-secondary" onClick={() => navigate('/orders')}>
          <ArrowLeft size={16} /> Back to Orders
        </button>
      </div>

      <form onSubmit={handleSubmit} className="order-form">
        {/* Order Information */}
        <div className="form-section">
          <div className="section-header">
            <h2><ClipboardList size={20} /> Order Information</h2>
            <span className="section-badge">Required</span>
          </div>

          <div className="form-grid">
            <div className="form-group">
              <label htmlFor="ref_id">
                Order Reference ID <span className="required">*</span>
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
              <small>Unique identifier for this order</small>
            </div>

            <div className="form-group">
              <label htmlFor="api_key">
                Store / API Key <span className="required">*</span>
              </label>
              {loadingStores ? (
                <div className="loading-select">
                  <span className="spinner-small"></span>
                  Loading stores...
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
                    <option value="">Select a store...</option>
                    {stores.map((store) => (
                      <option key={store.id} value={store.api_key || ''}>
                        {store.name} {store.api_key ? `(${store.api_key.substring(0, 20)}...)` : '(No API Key)'}
                      </option>
                    ))}
                  </select>
                  <small style={{ display: 'block', marginTop: '4px', color: '#666' }}>
                    {stores.length} store(s) available • Selected: {formData.api_key ? 'Yes' : 'None'}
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
                    placeholder="Your API key"
                    required
                  />
                  <small style={{ display: 'block', marginTop: '4px', color: '#f59e0b' }}>
                    <AlertTriangle size={16} /> No stores found. Please enter API key manually or contact admin.
                  </small>
                </>
              )}
            </div>

            <div className="form-group">
              <label htmlFor="seller_ref">Seller Reference</label>
              <input
                type="text"
                id="seller_ref"
                name="seller_ref"
                value={formData.seller_ref}
                onChange={handleInputChange}
                placeholder="e.g., SHOP-12345"
              />
              <small>Optional seller reference</small>
            </div>

            <div className="form-group">
              <label htmlFor="order_status">
                Order Status <span className="required">*</span>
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
                    {status.label}
                  </option>
                ))}
              </select>
              <small>
                {ORDER_STATUSES.find(s => s.value === formData.order_status)?.description || 'Order priority level'}
              </small>
            </div>
          </div>
        </div>

        {/* Shipping Information */}
        <div className="form-section">
          <div className="section-header">
            <h2><Truck size={20} /> Shipping Information</h2>
            <span className="section-badge">Required</span>
          </div>

          <div className="form-grid">
            <div className="form-group">
              <label htmlFor="shipping_method">
                Shipping Method <span className="required">*</span>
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
              <label htmlFor="shipping_service">Shipping Service</label>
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
              <label htmlFor="note">Order Notes</label>
              <textarea
                id="note"
                name="note"
                value={formData.note}
                onChange={handleInputChange}
                placeholder="Add any special instructions or notes..."
                rows="3"
              />
            </div>
          </div>
        </div>

        {/* Shipping Address */}
        <div className="form-section">
          <div className="section-header">
            <h2><MapPin size={20} /> Shipping Address</h2>
            <span className="section-badge">Required</span>
          </div>

          <div className="form-grid">
            <div className="form-group">
              <label htmlFor="address_name">
                Recipient Name <span className="required">*</span>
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
              <small>Full name of the recipient</small>
            </div>

            <div className="form-group">
              <label htmlFor="address_phone">Phone Number</label>
              <input
                type="tel"
                id="address_phone"
                name="phone"
                value={formData.address.phone}
                onChange={handleAddressChange}
                placeholder="+1234567890"
              />
              <small>Contact phone number</small>
            </div>

            <div className="form-group full-width">
              <label htmlFor="address_street1">
                Street Address <span className="required">*</span>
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
              <small>Street address, P.O. box, company name, c/o</small>
            </div>

            <div className="form-group full-width">
              <label htmlFor="address_street2">Apartment, suite, etc.</label>
              <input
                type="text"
                id="address_street2"
                name="street2"
                value={formData.address.street2}
                onChange={handleAddressChange}
                placeholder="Apartment, suite, unit, building, floor, etc."
              />
            </div>

            <div className="form-group">
              <label htmlFor="address_city">
                City <span className="required">*</span>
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
                State/Province <span className="required">*</span>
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
              <small>State, province, or region</small>
            </div>

            <div className="form-group">
              <label htmlFor="address_zip">
                ZIP/Postal Code <span className="required">*</span>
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
                Country <span className="required">*</span>
              </label>
              <select
                id="address_country"
                name="country"
                value={formData.address.country}
                onChange={handleAddressChange}
                required
              >
                <option value="US">United States</option>
                <option value="CA">Canada</option>
                <option value="GB">United Kingdom</option>
                <option value="AU">Australia</option>
                <option value="DE">Germany</option>
                <option value="FR">France</option>
                <option value="JP">Japan</option>
                <option value="VN">Vietnam</option>
              </select>
              <small>Select the destination country</small>
            </div>
          </div>

          <div className="info-box">
            <span className="info-icon"><Package size={16} /></span>
            <div>
              <strong>NO DESIGN Orders:</strong> We'll create shipping labels based on this address.
              No need to provide TikTok shipping labels for this order type.
            </div>
          </div>
        </div>

        {/* Line Items */}
        <div className="form-section">
          <div className="section-header">
            <h2><Package size={20} /> Products</h2>
            <button type="button" className="btn btn-sm btn-primary" onClick={addItem}>
              + Add Product
            </button>
          </div>

          {formData.line_items.map((item, index) => (
            <div key={index} className="line-item-card">
              <div className="line-item-header">
                <h3>Product #{index + 1}</h3>
                {formData.line_items.length > 1 && (
                  <button
                    type="button"
                    className="btn btn-sm btn-danger"
                    onClick={() => removeItem(index)}
                  >
                    Remove
                  </button>
                )}
              </div>

              <div className="form-grid">
                <div className="form-group full-width">
                  <label>
                    Product Variant <span className="required">*</span>
                  </label>
                  <ProductVariantCascade
                    value={item.variant_id}
                    onChange={(variantId) => handleItemChange(index, 'variant_id', variantId)}
                    onVariantSelect={(variantData) => handleVariantSelect(index, variantData)}
                  />
                  <small>
                    Select product, then color, then size to get the variant
                  </small>
                </div>

                <div className="form-group full-width">
                  <label>
                    Variant ID <span className="required">*</span>
                  </label>
                  <input
                    type="text"
                    value={item.variant_id || ''}
                    readOnly
                    placeholder="Select product, color, and size above"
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
                    Quantity <span className="required">*</span>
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
                  <label>Sides</label>
                  <input
                    type="number"
                    value={item.sides}
                    onChange={(e) => handleItemChange(index, 'sides', parseInt(e.target.value))}
                    min="1"
                  />
                </div>

                <div className="form-group full-width">
                  <label>
                    Mockup Front URL <span className="required">*</span>
                  </label>
                  <input
                    type="url"
                    value={item.mockup}
                    onChange={(e) => handleItemChange(index, 'mockup', e.target.value)}
                    placeholder="https://example.com/mockup-front.png"
                    required
                  />
                  <small>At least one mockup is required</small>
                </div>

                <div className="form-group">
                  <label>Mockup Back URL</label>
                  <input
                    type="url"
                    value={item.mockup_back}
                    onChange={(e) => handleItemChange(index, 'mockup_back', e.target.value)}
                    placeholder="https://example.com/mockup-back.png"
                  />
                </div>

                <div className="form-group">
                  <label>Mockup Sleeve Left URL</label>
                  <input
                    type="url"
                    value={item.mockup_sleeve_left}
                    onChange={(e) => handleItemChange(index, 'mockup_sleeve_left', e.target.value)}
                    placeholder="https://example.com/mockup-sleeve-left.png"
                  />
                </div>

                <div className="form-group">
                  <label>Mockup Sleeve Right URL</label>
                  <input
                    type="url"
                    value={item.mockup_sleeve_right}
                    onChange={(e) => handleItemChange(index, 'mockup_sleeve_right', e.target.value)}
                    placeholder="https://example.com/mockup-sleeve-right.png"
                  />
                </div>

                <div className="form-group">
                  <label>Style ID</label>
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
                  <strong>NO DESIGN Order:</strong> Print files must be empty. This is for blank
                  products only. We'll create shipping labels based on the address provided above.
                </div>
              </div>
            </div>
          ))}
        </div>

        {/* Submit Button */}
        <div className="form-actions">
          <button type="button" className="btn btn-secondary" onClick={() => navigate('/orders')}>
            Cancel
          </button>
          <button
            type="submit"
            className="btn btn-primary btn-lg"
            disabled={loading}
            style={{ minWidth: '180px', opacity: loading ? 0.6 : 1 }}
          >
            {loading ? 'Creating...' : <><Check size={16} /> Create Order</>}
          </button>
        </div>
      </form>
    </div>
  );
};

export default CreateOrderNoDesign;
