import { useState, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { useToast } from '../../contexts/ToastContext';
import { ArrowLeft, ClipboardList, AlertTriangle, Truck, Package, MapPin, Palette, Check, Plus, X } from 'lucide-react';
import orderService from '../../services/orderService';
import storeService from '../../services/storeService';
import tierService from '../../services/tierService';
import VariantPicker from '../../components/VariantPickerModal/VariantPicker';
import FileUploadInput from '../../components/FileUploadInput/FileUploadInput';
import ChonMau from '../../components/BangChonMau/ChonMau';
import { ORDER_STATUSES, SHIPPING_SERVICES } from '../../constants/orderConstants';
import './CreateOrder.css';

// Hang IN chi in duoc hai mat. Phai khop PRINT_POSITIONS ben backend
// (CreateOrderSellerShopRequest / CreateOrderLabelShipRequest).
const PRINT_POSITIONS = ['front', 'back'];

// Cac mat mockup phu. Mat truoc luon hien va bat buoc, nen khong nam trong day.
const MOCKUP_SIDES = [
  { key: 'mockup_back',         i18n: 'createOrderForm.mockupBackUrl',     mac: 'Mockup Back URL',     ph: 'https://example.com/mockup-back.png' },
  { key: 'mockup_sleeve_left',  i18n: 'createOrderForm.mockupSleeveLeft',  mac: 'Mockup Sleeve Left',  ph: 'https://example.com/sleeve-left.png' },
  { key: 'mockup_sleeve_right', i18n: 'createOrderForm.mockupSleeveRight', mac: 'Mockup Sleeve Right', ph: 'https://example.com/sleeve-right.png' },
];

// Mat phu hien ra khi nguoi dung tu them (_sides) HOAC khi da co san anh —
// ve sau co prefill tu don cu thi anh khong bi giau mat.
const matDangHien = (item) =>
  MOCKUP_SIDES.filter((m) => (item._sides || []).includes(m.key) || item[m.key]).map((m) => m.key);


const CreateOrderSellerShip = () => {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const toast = useToast();
  const [loading, setLoading] = useState(false);
  const [loadingStores, setLoadingStores] = useState(true);
  const [stores, setStores] = useState([]);
  const [fulfillmentPriorities, setFulfillmentPriorities] = useState([]);
  const [embroideryTypes, setEmbroideryTypes] = useState([]);
  const [printSizes, setPrintSizes] = useState([]);
  const [shippingMethods, setShippingMethods] = useState([
    { value: 'standard', label: 'Standard', description: 'Standard shipping' },
    { value: 'priority', label: 'Priority', description: 'Priority shipping' }
  ]);

  const [formData, setFormData] = useState({
    ref_id: '',
    api_key: '',
    seller_ref: '',
    order_status: 'new_order',
    shipping_method: 'standard',
    shipping_service: 'USPS',
    fulfillment_priority: 'normal',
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
        method: 'embroidery',
        product_name: '',
        quantity: 1,
        note: '',
        mockup: '',
        mockup_back: '',
        mockup_sleeve_left: '',
        mockup_sleeve_right: '',
        print_files: [
          {
            key: 'front',
            url: '',
            url_emb: '',
            url_pes: '',
            embroidery_type: 'standard',
            embroidery_color: '',
            is_no_design: false,
          },
        ],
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

  // Load stores, fulfillment priorities and embroidery types on mount
  useEffect(() => {
    loadStores();
    loadFulfillmentPriorities();
    loadEmbroideryTypes();
    loadShippingMethods();
    loadPrintSizes();
  }, []);

  const loadPrintSizes = async () => {
    try {
      const response = await tierService.getPrintSizes();
      if (response.success && Array.isArray(response.data)) {
        setPrintSizes(response.data);
      }
    } catch (error) {
      console.error('Failed to load print sizes:', error);
    }
  };

  const loadFulfillmentPriorities = async () => {
    try {
      const response = await tierService.getFulfillmentPriorities();
      if (response.status && response.data?.priorities) {
        const priorities = response.data.priorities.map(p => ({
          value: p.name,
          label: p.display_name,
          description: p.description || ''
        }));
        setFulfillmentPriorities(priorities);
      }
    } catch (error) {
      console.error('Failed to load fulfillment priorities:', error);
      setFulfillmentPriorities([
        { value: 'normal', label: 'Normal', description: 'Standard fulfillment' },
        { value: 'priority', label: 'Priority', description: 'Expedited fulfillment' }
      ]);
    }
  };

  const loadEmbroideryTypes = async () => {
    // Standard is always available as the default option
    const standardOption = { value: 'standard', label: 'Standard' };

    try {
      const response = await tierService.getEmbroideryTypes();
      if (response.status && response.data && response.data.length > 0) {
        // Filter out "standard" from API data to avoid duplicates, then prepend Standard
        const apiTypes = response.data.filter(t => t.value !== 'standard');
        setEmbroideryTypes([standardOption, ...apiTypes]);
      } else {
        // No API data - only Standard
        setEmbroideryTypes([standardOption]);
      }
    } catch (error) {
      console.error('Failed to load embroidery types:', error);
      // Fallback - only Standard
      setEmbroideryTypes([standardOption]);
    }
  };

  const loadShippingMethods = async () => {
    try {
      const response = await tierService.getShippingMethods();
      // API returns { status: true, data: [...methods] }
      if (response.status && Array.isArray(response.data)) {
        const methods = response.data.map(m => ({
          value: m.value,
          label: m.label,
          description: m.description || ''
        }));
        setShippingMethods(methods);
      } else {
        // Fallback if response format is unexpected
        setShippingMethods([
          { value: 'standard', label: 'Standard', description: 'Standard shipping' },
          { value: 'priority', label: 'Priority', description: 'Priority shipping' }
        ]);
      }
    } catch (error) {
      console.error('Failed to load shipping methods:', error);
      // Fallback to default values
      setShippingMethods([
        { value: 'standard', label: 'Standard', description: 'Standard shipping' },
        { value: 'priority', label: 'Priority', description: 'Priority shipping' }
      ]);
    }
  };

  const loadStores = async () => {
    try {
      setLoadingStores(true);
      const response = await storeService.getStores();
      const storesList = response.data;

      if (Array.isArray(storesList) && storesList.length > 0) {
        setStores(storesList);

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


  // Mockup: mo them mot mat, theo dung thu tu sau -> tay trai -> tay phai
  const themMatMockup = (index) => {
    const newItems = [...formData.line_items];
    const it = newItems[index];
    const dangHien = matDangHien(it);
    const ke = MOCKUP_SIDES.find((m) => !dangHien.includes(m.key));
    if (!ke) return;
    newItems[index] = { ...it, _sides: [...(it._sides || []), ke.key] };
    setFormData((prev) => ({ ...prev, line_items: newItems }));
  };

  // Bo mot mat: xoa luon URL, khong thi anh van duoc gui di trong khi o nhap
  // da bien mat khoi man hinh.
  const boMatMockup = (index, key) => {
    const newItems = [...formData.line_items];
    const it = newItems[index];
    newItems[index] = { ...it, [key]: '', _sides: (it._sides || []).filter((k) => k !== key) };
    setFormData((prev) => ({ ...prev, line_items: newItems }));
  };

  // Modal tra ve day du mot lan: hinh thuc, bien the, va dau vet lua chon.
  //
  // `_pick` chi de mo lai modal dung cho cu — no KHONG duoc gui len API, xem
  // cho loc o handleSubmit.
  const handleVariantPicked = (index, kq) => {
    const newItems = [...formData.line_items];
    const cu = newItems[index];

    // Doi sang IN thi cac vi tri chi theu duoc (tay ao, co) khong con hop le.
    // O select se hien trong va backend tra 422, nen keo ve 'front' — giu
    // nguyen URL nguoi dung da nhap, chi sua rieng vi tri.
    const print_files = kq.method === 'print'
      ? (cu.print_files || []).map((f) =>
          PRINT_POSITIONS.includes(f.key) ? f : { ...f, key: 'front' })
      : (cu.print_files || []);

    newItems[index] = {
      ...cu,
      print_files,
      method: kq.method,
      quantity: kq.quantity,
      variant_id: kq.variant_id,
      product_name: kq.full_name,
      _pick: {
        productId: kq.product_id,
        color: kq.color,
        size: kq.size,
        url_mockup: kq.url_mockup,
      },
    };
    setFormData((prev) => ({ ...prev, line_items: newItems }));
  };

  const handlePrintFileChange = (itemIndex, fileIndex, field, value) => {
    const newItems = [...formData.line_items];
    newItems[itemIndex].print_files[fileIndex][field] = value;
    // Doi loai theu thi mau cu khong con y nghia (danh sach mau thuoc ve
    // tung loai) — xoa de khoi gui nham mau cua loai truoc.
    if (field === 'embroidery_type') {
      newItems[itemIndex].print_files[fileIndex].embroidery_color = '';
    }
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
      embroidery_type: 'standard',
      embroidery_color: '',
      is_no_design: false,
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

  const addItem = () => {
    setFormData((prev) => ({
      ...prev,
      line_items: [
        ...prev.line_items,
        {
          variant_id: '',
          method: 'embroidery',
          product_name: '',
          quantity: 1,
          note: '',
          mockup: '',
          mockup_back: '',
          mockup_sleeve_left: '',
          mockup_sleeve_right: '',
          print_files: [
            {
              key: 'front',
              url: '',
              url_emb: '',
              url_pes: '',
              embroidery_type: 'standard',
              embroidery_color: '',
              is_no_design: false,
            },
          ],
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
      // Moi khoa bat dau bang '_' chi phuc vu giao dien (`_pick` de mo lai
      // modal dung cho cu, `_sides` de nho nhung mat mockup dang mo) — loc het
      // truoc khi gui API.
      const line_items = formData.line_items.map((item) =>
        Object.fromEntries(Object.entries(item).filter(([k]) => !k.startsWith('_')))
      );

      const orderData = {
        order_type: 'seller_ship',
        product_type: 'Shirt',
        ...formData,
        line_items,
      };

      const response = await orderService.createOrder(orderData);

      if (response.status) {
        toast.success(`Order created successfully! Order ID: ${response.data.order_id}`);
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
    <div className="page-container create-order-page">
      <div className="page-header">
        <div>
          <h1 className="page-title">{t('createOrderForm.titleSellerShip', 'Create Order - Seller Ship')}</h1>
          <p className="page-subtitle">
            Create orders with design files and shipping address. Higher shipping costs but no label needed.
          </p>
        </div>
        <button className="btn btn-secondary" onClick={() => navigate('/orders')}>
          <ArrowLeft size={16} /> {t('orders.detail.backToOrders', 'Back to Orders')}
        </button>
      </div>

      <form onSubmit={handleSubmit} className="order-form">
        {/* Order Information */}
        <div className="form-section">
          <div className="section-header">
            <h2><ClipboardList size={20} /> {t('createOrderForm.orderInfo', 'Order Information')}</h2>
            <span className="section-badge">{t('createOrderForm.required', 'Required')}</span>
          </div>

          <div className="form-grid">
            <div className="form-group col-3">
              <label htmlFor="ref_id">
                {t('createOrderForm.orderRefId', 'Order Reference ID')} <span className="required">*</span>
              </label>
              <input
                type="text"
                id="ref_id"
                name="ref_id"
                value={formData.ref_id}
                onChange={handleInputChange}
                placeholder={t('createOrderForm.orderRefIdPlaceholder', 'e.g., ORDER-12345')}
                required
              />
              <small>{t('createOrderForm.orderRefIdHint', 'Unique identifier for this order')}</small>
            </div>

            <div className="form-group col-3">
              <label htmlFor="api_key">
                {t('createOrderForm.storeApiKey', 'Store / API Key')} <span className="required">*</span>
              </label>
              {loadingStores ? (
                <div className="loading-select">
                  <span className="spinner-small"></span>
                  {t('createOrderForm.loadingStores', 'Loading stores...')}
                </div>
              ) : stores.length > 0 ? (
                <>
                  <select
                    id="api_key"
                    name="api_key"
                    value={formData.api_key}
                    onChange={handleInputChange}
                    required
                  >
                    <option value="">{t('createOrderForm.selectStore', 'Select a store...')}</option>
                    {stores.map((store) => (
                      <option key={store.id} value={store.api_key || ''}>
                        {store.name} {store.api_key ? `(${store.api_key.substring(0, 20)}...)` : t('createOrderForm.noApiKey', '(No API Key)')}
                      </option>
                    ))}
                  </select>
                  <small>
                    {stores.length} {t('createOrderForm.storesAvailable', 'store(s) available')}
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
                    placeholder={t('createOrderForm.yourApiKey', 'Your API key')}
                    required
                  />
                  <small className="hint-warning">
                    <AlertTriangle size={16} /> {t('createOrderForm.noStoresFound', 'No stores found. Please enter API key manually.')}
                  </small>
                </>
              )}
            </div>

            <div className="form-group col-3">
              <label htmlFor="seller_ref">{t('createOrderForm.sellerRef', 'Seller Reference')}</label>
              <input
                type="text"
                id="seller_ref"
                name="seller_ref"
                value={formData.seller_ref}
                onChange={handleInputChange}
                placeholder={t('createOrderForm.sellerRefPlaceholder', 'e.g., SHOP-12345')}
              />
            </div>

            <div className="form-group col-3">
              <label htmlFor="order_status">
                {t('createOrderForm.orderStatus', 'Order Status')} <span className="required">*</span>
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
                {ORDER_STATUSES.find(s => s.value === formData.order_status)?.description}
              </small>
            </div>
          </div>
        </div>

        {/* Shipping Information */}
        <div className="form-section">
          <div className="section-header">
            <h2><Truck size={20} /> {t('createOrderForm.shippingInfo', 'Shipping Information')}</h2>
            <span className="section-badge">{t('createOrderForm.required', 'Required')}</span>
          </div>

          <div className="form-grid">
            <div className="form-group col-4">
              <label htmlFor="shipping_method">
                {t('createOrderForm.shippingMethod', 'Shipping Method')} <span className="required">*</span>
              </label>
              <select
                id="shipping_method"
                name="shipping_method"
                value={formData.shipping_method}
                onChange={handleInputChange}
                required
              >
                {shippingMethods.map((method) => (
                  <option key={method.value} value={method.value}>
                    {method.label}
                  </option>
                ))}
              </select>
              <small>
                {shippingMethods.find(m => m.value === formData.shipping_method)?.description}
              </small>
            </div>

            <div className="form-group col-4">
              <label htmlFor="shipping_service">{t('createOrderForm.shippingService', 'Shipping Service')}</label>
              <input
                type="text"
                id="shipping_service"
                name="shipping_service"
                value="USPS"
                readOnly
              />
              <small>{t('createOrderForm.fixedShippingService', 'Fixed shipping service for Seller Ship orders')}</small>
            </div>

            <div className="form-group col-4">
              <label htmlFor="fulfillment_priority">{t('createOrderForm.fulfillmentPriority', 'Fulfillment Priority')}</label>
              <select
                id="fulfillment_priority"
                name="fulfillment_priority"
                value={formData.fulfillment_priority}
                onChange={handleInputChange}
              >
                {fulfillmentPriorities.map((priority) => (
                  <option key={priority.value} value={priority.value}>
                    {priority.label}
                  </option>
                ))}
              </select>
              <small>
                {fulfillmentPriorities.find(p => p.value === formData.fulfillment_priority)?.description}
              </small>
            </div>

            <div className="form-group col-12">
              <label htmlFor="note">{t('createOrderForm.orderNotes', 'Order Notes')}</label>
              <textarea
                id="note"
                name="note"
                value={formData.note}
                onChange={handleInputChange}
                placeholder={t('createOrderForm.orderNotesPlaceholder', 'Add any special instructions or notes...')}
                rows="3"
              />
            </div>
          </div>

          <div className="info-box">
            <span className="info-icon"><Package size={16} /></span>
            <div>
              <strong>{t('createOrderForm.sellerShipTitle', 'SELLER SHIP')}:</strong> {t('createOrderForm.sellerShipDesc', 'Higher shipping costs ($4.50-$8.00+) but no TikTok label needed. We\'ll create labels based on the address you provide below.')}
            </div>
          </div>
        </div>

        {/* Shipping Address */}
        <div className="form-section">
          <div className="section-header">
            <h2><MapPin size={20} /> {t('createOrderForm.shippingAddress', 'Shipping Address')}</h2>
            <span className="section-badge">{t('createOrderForm.required', 'Required')}</span>
          </div>

          <div className="form-grid">
            <div className="form-group col-6">
              <label htmlFor="address_name">
                {t('createOrderForm.fullName', 'Recipient Name')} <span className="required">*</span>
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
              <small>{t('createOrderForm.fullNameHint', 'Full name of the recipient')}</small>
            </div>

            <div className="form-group col-6">
              <label htmlFor="address_phone">{t('createOrderForm.phone', 'Phone Number')}</label>
              <input
                type="tel"
                id="address_phone"
                name="phone"
                value={formData.address.phone}
                onChange={handleAddressChange}
                placeholder="+1234567890"
              />
            </div>

            <div className="form-group col-8">
              <label htmlFor="address_street1">
                {t('createOrderForm.streetAddress', 'Street Address')} <span className="required">*</span>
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
            </div>

            <div className="form-group col-4">
              <label htmlFor="address_street2">{t('createOrderForm.apartment', 'Apartment, suite, etc.')}</label>
              <input
                type="text"
                id="address_street2"
                name="street2"
                value={formData.address.street2}
                onChange={handleAddressChange}
                placeholder="Apartment, suite, unit, building, floor, etc."
              />
            </div>

            <div className="form-group col-3">
              <label htmlFor="address_city">
                {t('createOrderForm.city', 'City')} <span className="required">*</span>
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

            <div className="form-group col-3">
              <label htmlFor="address_state">
                {t('createOrderForm.stateProvince', 'State/Province')} <span className="required">*</span>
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
            </div>

            <div className="form-group col-3">
              <label htmlFor="address_zip">
                {t('createOrderForm.zipCode', 'ZIP/Postal Code')} <span className="required">*</span>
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

            <div className="form-group col-3">
              <label htmlFor="address_country">
                {t('createOrderForm.country', 'Country')} <span className="required">*</span>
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
            </div>
          </div>
        </div>

        {/* Line Items */}
        <div className="form-section">
          <div className="section-header">
            <h2><Package size={20} /> {t('createOrderForm.productsDesigns', 'Products & Design Files')}</h2>
            <button type="button" className="btn btn-sm btn-primary" onClick={addItem}>
              + {t('createOrderForm.addProduct', 'Add Product')}
            </button>
          </div>

          {formData.line_items.map((item, itemIndex) => (
            <div key={itemIndex} className="line-item-card">
              <div className="line-item-header">
                <h3>
                  <span className="item-num">#{itemIndex + 1}</span>
                  {t('createOrderForm.product', 'Product')}
                </h3>
                {formData.line_items.length > 1 && (
                  <button
                    type="button"
                    className="btn btn-sm btn-danger"
                    onClick={() => removeItem(itemIndex)}
                  >
                    {t('createOrderForm.remove', 'Remove')}
                  </button>
                )}
              </div>

              <div className="form-grid">
                <div className="form-group col-5">
                  <label>
                    {t('createOrderForm.productVariant', 'Product Variant')} <span className="required">*</span>
                  </label>
                  <VariantPicker
                    value={{
                      variant_id: item.variant_id,
                      product_name: item.product_name,
                      method: item.method,
                      quantity: item.quantity,
                      url_mockup: item._pick?.url_mockup,
                    }}
                    pick={item._pick}
                    onChange={(kq) => handleVariantPicked(itemIndex, kq)}
                  />
                </div>


                <div className="form-group col-3">
                  <label>{t('createOrderForm.productName', 'Product Name')} <span className="required">*</span></label>
                  <input
                    type="text"
                    value={item.product_name}
                    onChange={(e) => handleItemChange(itemIndex, 'product_name', e.target.value)}
                    placeholder={t('createOrderForm.productNamePlaceholder', 'Enter custom product name...')}
                    required
                  />
                  <small>{t('createOrderForm.productNameHint', 'Custom name for this product (will be shown in order)')}</small>
                </div>

                {/* Mockup mặt trước. Nút '+' nằm ngay trên hàng nhãn thay vì
                    đứng riêng một ô — một nút to chỉ để mở thêm ô thì vừa
                    chiếm chỗ vừa làm hàng lệch khi chưa mở mặt nào. */}
                <div className="form-group col-4">
                  <label className="label-with-action">
                    <span>
                      {t('createOrderForm.mockupFrontUrl', 'Mockup Front URL')} <span className="required">*</span>
                    </span>
                    {matDangHien(item).length < MOCKUP_SIDES.length && (
                      <button
                        type="button"
                        className="side-add-icon"
                        onClick={() => themMatMockup(itemIndex)}
                        title={t('createOrderForm.addMockupSide', 'Thêm mặt mockup')}
                        aria-label={t('createOrderForm.addMockupSide', 'Thêm mặt mockup')}
                      >
                        <Plus size={14} />
                      </button>
                    )}
                  </label>
                  <FileUploadInput
                    value={item.mockup}
                    onChange={(url) => handleItemChange(itemIndex, 'mockup', url)}
                    type="mockup"
                    placeholder="https://example.com/mockup-front.png"
                    required
                    hint={t('createOrderForm.mockupHint', 'Upload image or paste URL')}
                    showPreview={false}
                    compact
                  />
                </div>

                {MOCKUP_SIDES.filter((mat) => matDangHien(item).includes(mat.key)).map((mat) => (
                  <div key={mat.key} className="form-group col-4">
                    <label className="label-with-action">
                      <span>{t(mat.i18n, mat.mac)}</span>
                      <button
                        type="button"
                        className="side-drop"
                        onClick={() => boMatMockup(itemIndex, mat.key)}
                        title={t('createOrderForm.removeMockupSide', 'Bỏ mặt này')}
                        aria-label={t('createOrderForm.removeMockupSide', 'Bỏ mặt này')}
                      >
                        <X size={13} />
                      </button>
                    </label>
                    <FileUploadInput
                      value={item[mat.key]}
                      onChange={(url) => handleItemChange(itemIndex, mat.key, url)}
                      type="mockup"
                      placeholder={mat.ph}
                      showPreview={false}
                      compact
                    />
                  </div>
                ))}

                {/* Ghi chú riêng của sản phẩm này. API nhận line_items[].note từ lâu
                    (validate max:1000, lưu vào order_items.note, bắn Telegram khi có)
                    nhưng form chưa có chỗ nhập — màn chi tiết đơn đã hiển thị sẵn. */}
                <div className="form-group col-12">
                  <label>{t('createOrderForm.itemNote', 'Item Note')}</label>
                  <textarea
                    value={item.note || ''}
                    onChange={(e) => handleItemChange(itemIndex, 'note', e.target.value)}
                    placeholder={t('createOrderForm.itemNotePlaceholder', 'Special instructions for this product...')}
                    rows={2}
                    maxLength={1000}
                  />
                </div>
              </div>

              {/* Print Files */}
              <div className="design-block">
                <div className="design-block-header">
                  <h4>
                    <Palette size={16} /> {t('createOrderForm.designFiles', 'Design Files')} <span className="required">*</span>
                  </h4>
                  <button
                    type="button"
                    className="btn btn-sm btn-primary"
                    onClick={() => addPrintFile(itemIndex)}
                  >
                    + {t('createOrderForm.addDesignSide', 'Add Design Side')}
                  </button>
                </div>

                {item.print_files.map((file, fileIndex) => (
                  <div key={fileIndex} className="design-card">
                    <div className="design-card-header">
                      <strong>{t('createOrderForm.design', 'Design')} #{fileIndex + 1}</strong>
                      <div className="design-card-actions">
                        <label
                          className="nodesign-toggle"
                          title={t('createOrderForm.isNoDesignHint', 'Charge no-design fee for this side')}
                        >
                          <input
                            type="checkbox"
                            checked={!!file.is_no_design}
                            onChange={(e) => handlePrintFileChange(itemIndex, fileIndex, 'is_no_design', e.target.checked)}
                          />
                          {t('createOrderForm.isNoDesign', 'No Design')}
                        </label>
                        {item.print_files.length > 1 && (
                          <button
                            type="button"
                            className="btn btn-sm btn-danger"
                            onClick={() => removePrintFile(itemIndex, fileIndex)}
                          >
                            {t('createOrderForm.remove', 'Remove')}
                          </button>
                        )}
                      </div>
                    </div>

                    <div className="form-grid">
                      <div className="form-group col-4">
                        <label>{t('createOrderForm.position', 'Position')} <span className="required">*</span></label>
                        <select
                          value={file.key}
                          onChange={(e) => handlePrintFileChange(itemIndex, fileIndex, 'key', e.target.value)}
                          required
                        >
                          {/* In chi in duoc mat truoc/sau; theu them tay ao va co.
                              Danh sach phai khop voi PRINT_POSITIONS o backend. */}
                          <option value="front">{t('createOrderForm.positionFront', 'Front')}</option>
                          <option value="back">{t('createOrderForm.positionBack', 'Back')}</option>
                          {item.method !== 'print' && (
                            <>
                              <option value="sleeve_left">{t('createOrderForm.positionSleeveLeft', 'Sleeve Left')}</option>
                              <option value="sleeve_right">{t('createOrderForm.positionSleeveRight', 'Sleeve Right')}</option>
                              <option value="neck">{t('createOrderForm.positionNeck', 'Neck')}</option>
                            </>
                          )}
                        </select>
                      </div>

                      {/* ---- Chi HANG IN ----
                          In chi can mot file anh cho moi mat. Khong co kieu
                          theu, khong co kho theu, khong co file may (.emb/.pes)
                          — nhung thu do thuoc ve nghe theu. */}
                      {item.method === 'print' && (
                        <div className="form-group col-8">
                          <label>
                            {t('createOrderForm.designFileUrl', 'File thiết kế')} <span className="required">*</span>
                          </label>
                          <FileUploadInput
                            value={file.url}
                            onChange={(url) => handlePrintFileChange(itemIndex, fileIndex, 'url', url)}
                            type="design"
                            placeholder="https://example.com/design.png"
                            accept="image/*,.pdf"
                            compact
                          />
                        </div>
                      )}

                      {/* ---- Chi HANG THEU ---- */}
                      {item.method !== 'print' && (
                        <>
                          <div className="form-group col-4">
                            <label>{t('createOrderForm.embroideryType', 'Embroidery Type')}</label>
                            <select
                              value={file.embroidery_type}
                              onChange={(e) => handlePrintFileChange(itemIndex, fileIndex, 'embroidery_type', e.target.value)}
                            >
                              {embroideryTypes.map((type) => (
                                <option key={type.value} value={type.value}>
                                  {type.label}
                                </option>
                              ))}
                            </select>
                          </div>

                            {/* Mau chi — chi hien khi loai theu dang chon co danh sach mau
                                (khai trong man Tiers). Gia KHONG doi theo mau. */}
                            {(() => {
                              const dsMau = (embroideryTypes.find((x) => x.value === file.embroidery_type)?.colors) || [];
                              return dsMau.length > 0 && (
                                <div className="form-group col-4">
                                  <label>{t('createOrderForm.embroideryColor', 'Thread Color')}</label>
                                  <ChonMau
                                    value={file.embroidery_color || ''}
                                    onChange={(mau) => handlePrintFileChange(itemIndex, fileIndex, 'embroidery_color', mau)}
                                    colors={dsMau}
                                  />
                                </div>
                              );
                            })()}

                          {printSizes.length > 0 && (
                            <div className="form-group col-4">
                              <label>{t('createOrderForm.printSize', 'Print Size')}</label>
                              <select
                                value={file.size || ''}
                                onChange={(e) => handlePrintFileChange(itemIndex, fileIndex, 'size', e.target.value)}
                              >
                                <option value="">{t('createOrderForm.printSizeNone', '— None —')}</option>
                                {printSizes.map((s) => (
                                  <option key={s.value} value={s.value}>{s.label}</option>
                                ))}
                              </select>
                            </div>
                          )}

                          <div className="form-group col-6">
                            <label>{t('createOrderForm.embFileUrl', 'EMB File URL')}</label>
                            <FileUploadInput
                              value={file.url_emb}
                              onChange={(url) => handlePrintFileChange(itemIndex, fileIndex, 'url_emb', url)}
                              type="design"
                              placeholder="https://example.com/design.emb"
                              accept=".emb"
                              compact
                            />
                          </div>

                          <div className="form-group col-6">
                            <label>{t('createOrderForm.pesFileUrl', 'PES File URL')}</label>
                            <FileUploadInput
                              value={file.url_pes}
                              onChange={(url) => handlePrintFileChange(itemIndex, fileIndex, 'url_pes', url)}
                              type="design"
                              placeholder="https://example.com/design.pes"
                              accept=".pes"
                              compact
                            />
                          </div>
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
          <button type="button" className="btn btn-secondary" onClick={() => navigate('/orders')}>
            {t('common.cancel', 'Cancel')}
          </button>
          <button
            type="submit"
            className="btn btn-primary btn-lg"
            disabled={loading}
            style={{ minWidth: '180px', opacity: loading ? 0.6 : 1 }}
          >
            {loading ? t('createOrderForm.creating', 'Creating...') : <><Check size={16} /> {t('createOrderForm.createOrder', 'Create Order')}</>}
          </button>
        </div>
      </form>
    </div>
  );
};

export default CreateOrderSellerShip;

