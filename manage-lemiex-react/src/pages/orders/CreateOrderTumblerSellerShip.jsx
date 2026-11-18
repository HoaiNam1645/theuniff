import { useState, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { AlertTriangle, ArrowLeft, Check, ClipboardList, CupSoda, MapPin, Package, Palette, Plus, Truck } from 'lucide-react';
import { useToast } from '../../contexts/ToastContext';
import orderService from '../../services/orderService';
import storeService from '../../services/storeService';
import tierService from '../../services/tierService';
import ProductVariantCascade from '../../components/ProductVariantCascade/ProductVariantCascade';
import { ORDER_STATUSES, SHIPPING_METHODS, SHIPPING_SERVICES, TUMBLER_PRINT_POSITIONS } from '../../constants/orderConstants';
import { getOrderStatusLabel } from '../../utils/orderStatus';
import './CreateOrderNoDesign.css';

const CreateOrderTumblerSellerShip = () => {
    const { t } = useTranslation();
    const navigate = useNavigate();
    const toast = useToast();
    const [loading, setLoading] = useState(false);
    const [loadingStores, setLoadingStores] = useState(true);
    const [stores, setStores] = useState([]);
    const [fulfillmentPriorities, setFulfillmentPriorities] = useState([]);

    const [formData, setFormData] = useState({
        ref_id: '',
        api_key: '',
        seller_ref: '',
        order_status: 'new_order',
        shipping_method: 'standard',
        shipping_service: 'USPS',
        fulfillment_priority: 'normal',
        note: '',
        product_type: 'Tumbler',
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
                print_files: [
                    {
                        key: 'front',
                        url: '',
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

    useEffect(() => {
        loadStores();
        loadFulfillmentPriorities();
    }, []);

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
        setFormData((prev) => {
            const newLineItems = [...prev.line_items];
            newLineItems[index] = {
                ...newLineItems[index],
                [field]: value,
            };
            return {
                ...prev,
                line_items: newLineItems,
            };
        });
    };

    const handleVariantSelect = (index, variantData) => {
        if (variantData) {
            const productName = `${variantData.style || ''} - ${variantData.color || ''} - ${variantData.size || ''}`.trim();
            handleItemChange(index, 'product_name', productName);
        }
    };

    const handlePrintFileChange = (itemIndex, fileIndex, field, value) => {
        const newLineItems = [...formData.line_items];
        const newPrintFiles = [...newLineItems[itemIndex].print_files];
        newPrintFiles[fileIndex] = {
            ...newPrintFiles[fileIndex],
            [field]: value,
        };
        newLineItems[itemIndex].print_files = newPrintFiles;
        setFormData((prev) => ({
            ...prev,
            line_items: newLineItems,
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
                    print_files: [
                        {
                            key: 'wrap',
                            url: '',
                        },
                    ],
                },
            ],
        }));
    };

    const removeItem = (index) => {
        if (formData.line_items.length === 1) {
            toast.warning('Cần ít nhất một sản phẩm');
            return;
        }
        const newLineItems = formData.line_items.filter((_, i) => i !== index);
        setFormData((prev) => ({
            ...prev,
            line_items: newLineItems,
        }));
    };

    const handleSubmit = async (e) => {
        e.preventDefault();

        // Validation
        if (!formData.ref_id.trim()) {
            toast.error('Mã tham chiếu là bắt buộc');
            return;
        }
        if (!formData.api_key) {
            toast.error('Vui lòng chọn cửa hàng');
            return;
        }

        // Validate address
        const { address } = formData;
        if (!address.name.trim()) {
            toast.error('Tên người nhận là bắt buộc');
            return;
        }
        if (!address.street1.trim()) {
            toast.error('Địa chỉ là bắt buộc');
            return;
        }
        if (!address.city.trim()) {
            toast.error('Thành phố là bắt buộc');
            return;
        }
        if (!address.state.trim()) {
            toast.error('Tỉnh/Bang là bắt buộc');
            return;
        }
        if (!address.zip.trim()) {
            toast.error('Mã bưu chính là bắt buộc');
            return;
        }

        // Validate line items
        for (let i = 0; i < formData.line_items.length; i++) {
            const item = formData.line_items[i];
            if (!item.variant_id) {
                toast.error(`Please select a product for item ${i + 1}`);
                return;
            }
            if (!item.mockup) {
                toast.error(`Mockup image is required for item ${i + 1}`);
                return;
            }
            for (let j = 0; j < item.print_files.length; j++) {
                const file = item.print_files[j];
                if (!file.url) {
                    toast.error(`Design image URL is required for item ${i + 1}, position ${file.key}`);
                    return;
                }
            }
        }

        try {
            setLoading(true);
            const response = await orderService.createTumblerSellerShipOrder(formData);

            if (response.status) {
                toast.success('Tạo đơn Tumbler thành công!');
                navigate('/orders');
            } else {
                toast.error(response.message || 'Failed to create order');
            }
        } catch (error) {
            console.error('Failed to create tumbler order:', error);
            toast.error(error.response?.data?.message || 'Failed to create order');
        } finally {
            setLoading(false);
        }
    };

    return (
        <div className="page-container order-form-page">
            <div className="page-header">
                <div>
                    <h1 className="page-title"><CupSoda size={20} /> {t('createOrderForm.titleTumblerSellerShip', 'Create Tumbler Order - Seller Ship')}</h1>
                    <p className="page-subtitle">{t('createOrderForm.subtitleTumblerSellerShip', 'Create tumbler orders with designs and shipping address.')}</p>
                </div>
                <button
                    type="button"
                    className="btn btn-secondary"
                    onClick={() => navigate('/orders')}
                >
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
                                                {store.name} {store.api_key ? `(${store.api_key.substring(0, 20)}...)` : '(No API Key)'}
                                            </option>
                                        ))}
                                    </select>
                                    <small>
                                        {stores.length} store(s) available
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
                                    <small style={{ color: '#f59e0b' }}>
                                        <AlertTriangle size={16} /> Không tìm thấy cửa hàng. Vui lòng nhập API key thủ công.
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
                                {ORDER_STATUSES.find(s => s.value === formData.order_status)?.description}
                            </small>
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
                        <div className="form-group">
                            <label htmlFor="name">
                                {t('createOrderForm.fullName', 'Recipient Name')} <span className="required">*</span>
                            </label>
                            <input
                                type="text"
                                id="name"
                                name="name"
                                value={formData.address.name}
                                onChange={handleAddressChange}
                                placeholder="John Doe"
                                required
                            />
                            <small>{t('createOrderForm.fullNameHint', 'Full name of the recipient')}</small>
                        </div>

                        <div className="form-group">
                            <label htmlFor="phone">{t('createOrderForm.phone', 'Phone Number')}</label>
                            <input
                                type="tel"
                                id="phone"
                                name="phone"
                                value={formData.address.phone}
                                onChange={handleAddressChange}
                                placeholder="+1 (555) 123-4567"
                            />
                        </div>

                        <div className="form-group full-width">
                            <label htmlFor="street1">
                                {t('createOrderForm.streetAddress', 'Street Address')} <span className="required">*</span>
                            </label>
                            <input
                                type="text"
                                id="street1"
                                name="street1"
                                value={formData.address.street1}
                                onChange={handleAddressChange}
                                placeholder="123 Main Street"
                                required
                            />
                        </div>

                        <div className="form-group full-width">
                            <label htmlFor="street2">{t('createOrderForm.apartment', 'Apartment, Suite, etc.')}</label>
                            <input
                                type="text"
                                id="street2"
                                name="street2"
                                value={formData.address.street2}
                                onChange={handleAddressChange}
                                placeholder="Apt 4B (optional)"
                            />
                        </div>

                        <div className="form-group">
                            <label htmlFor="city">
                                {t('createOrderForm.city', 'City')} <span className="required">*</span>
                            </label>
                            <input
                                type="text"
                                id="city"
                                name="city"
                                value={formData.address.city}
                                onChange={handleAddressChange}
                                placeholder="New York"
                                required
                            />
                        </div>

                        <div className="form-group">
                            <label htmlFor="state">
                                {t('createOrderForm.stateProvince', 'State')} <span className="required">*</span>
                            </label>
                            <input
                                type="text"
                                id="state"
                                name="state"
                                value={formData.address.state}
                                onChange={handleAddressChange}
                                placeholder="NY"
                                required
                            />
                        </div>

                        <div className="form-group">
                            <label htmlFor="zip">
                                {t('createOrderForm.zipCode', 'ZIP Code')} <span className="required">*</span>
                            </label>
                            <input
                                type="text"
                                id="zip"
                                name="zip"
                                value={formData.address.zip}
                                onChange={handleAddressChange}
                                placeholder="10001"
                                required
                            />
                        </div>

                        <div className="form-group">
                            <label htmlFor="country">{t('createOrderForm.country', 'Country')}</label>
                            <input
                                type="text"
                                id="country"
                                name="country"
                                value={formData.address.country}
                                onChange={handleAddressChange}
                                placeholder="US"
                                maxLength={2}
                            />
                            <small>2-letter country code (default: US)</small>
                        </div>
                    </div>
                </div>

                {/* Shipping Options */}
                <div className="form-section">
                    <div className="section-header">
                        <h2><Truck size={20} /> {t('createOrderForm.shippingInfo', 'Shipping Options')}</h2>
                    </div>

                    <div className="form-grid">
                        <div className="form-group">
                            <label htmlFor="shipping_method">{t('createOrderForm.shippingMethod', 'Shipping Method')}</label>
                            <select
                                id="shipping_method"
                                name="shipping_method"
                                value={formData.shipping_method}
                                onChange={handleInputChange}
                            >
                                {SHIPPING_METHODS.map((method) => (
                                    <option key={method.value} value={method.value}>
                                        {method.label}
                                    </option>
                                ))}
                            </select>
                        </div>

                        <div className="form-group">
                            <label htmlFor="shipping_service">{t('createOrderForm.shippingService', 'Shipping Service')}</label>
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
                        </div>

                        <div className="form-group">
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

                        <div className="form-group full-width">
                            <label htmlFor="note">{t('createOrderForm.orderNotes', 'Order Notes')}</label>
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

                    <div className="info-box">
                        <span className="info-icon"><CupSoda size={20} /></span>
                        <div>
                            <strong>TUMBLER NGƯỜI BÁN VẬN CHUYỂN:</strong> We will purchase and apply the shipping label.
                            Only image files (PNG/JPG) are supported - no PES/EMB files.
                        </div>
                    </div>
                </div>

                {/* Line Items */}
                <div className="form-section">
                    <div className="section-header">
                        <h2><Package size={20} /> {t('createOrderForm.productsDesigns', 'Products & Design Files')}</h2>
                        <button type="button" className="btn btn-sm btn-primary" onClick={addItem}>
                            <Plus size={16} /> {t('createOrderForm.addProduct', 'Add Product')}
                        </button>
                    </div>

                    {formData.line_items.map((item, itemIndex) => (
                        <div key={itemIndex} className="line-item-card">
                            <div className="line-item-header">
                                <h3>{t('createOrderForm.product', 'Product')} #{itemIndex + 1}</h3>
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
                                <div className="form-group full-width">
                                    <label>
                                        {t('createOrderForm.productVariant', 'Product Variant')} <span className="required">*</span>
                                    </label>
                                    <ProductVariantCascade
                                        key={`cascade-${itemIndex}`}
                                        value={item.variant_id}
                                        onChange={(variantId) => handleItemChange(itemIndex, 'variant_id', variantId)}
                                        onVariantSelect={(variantData) => handleVariantSelect(itemIndex, variantData)}
                                        usePrintProducts={true}
                                    />
                                </div>

                                <div className="form-group full-width">
                                    <label>{t('createOrderForm.variantId', 'Variant ID')} <span className="required">*</span></label>
                                    <input
                                        type="text"
                                        value={item.variant_id || ''}
                                        readOnly
                                        placeholder={t('createOrderForm.variantIdPlaceholder', 'Select product, color, and size above')}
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
                                            ? <><Check size={16} /> {t('createOrderForm.variantSelected', 'Variant selected')}: {item.variant_id}</>
                                            : t('createOrderForm.variantAutoFilled', 'Auto-filled when you select product')}
                                    </small>
                                </div>

                                <div className="form-group">
                                    <label>{t('createOrderForm.quantity', 'Quantity')} <span className="required">*</span></label>
                                    <input
                                        type="number"
                                        value={item.quantity}
                                        onChange={(e) => handleItemChange(itemIndex, 'quantity', parseInt(e.target.value))}
                                        min="1"
                                        required
                                    />
                                </div>

                                <div className="form-group full-width">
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

                                <div className="form-group full-width">
                                    <label>{t('createOrderForm.mockupFrontUrl', 'Mockup Image URL')} <span className="required">*</span></label>
                                    <input
                                        type="url"
                                        value={item.mockup}
                                        onChange={(e) => handleItemChange(itemIndex, 'mockup', e.target.value)}
                                        placeholder="https://example.com/mockup.png"
                                        required
                                    />
                                </div>
                            </div>

                            {/* Design Files - Simpler for Tumbler */}
                            <div style={{ marginTop: '24px' }}>
                                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '16px' }}>
                                    <h4 style={{ margin: 0, fontSize: '16px', fontWeight: '600' }}>
                                        <Palette size={20} /> {t('createOrderForm.designFiles', 'Design Files')} <span className="required">*</span>
                                    </h4>
                                </div>

                                {item.print_files.map((file, fileIndex) => (
                                    <div key={fileIndex} style={{ background: 'white', padding: '16px', borderRadius: '8px', marginBottom: '12px', border: '1px solid #e5e7eb' }}>
                                        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '12px' }}>
                                            <strong>{t('createOrderForm.design', 'Design')} #{fileIndex + 1}</strong>
                                        </div>

                                        <div className="form-grid">
                                            <div className="form-group">
                                                <label>{t('createOrderForm.position', 'Position')} <span className="required">*</span></label>
                                                <select
                                                    value={file.key}
                                                    onChange={(e) => handlePrintFileChange(itemIndex, fileIndex, 'key', e.target.value)}
                                                    required
                                                >
                                                    {TUMBLER_PRINT_POSITIONS.map((pos) => (
                                                        <option key={pos.value} value={pos.value}>
                                                            {pos.label}
                                                        </option>
                                                    ))}
                                                </select>
                                            </div>

                                            <div className="form-group full-width">
                                                <label>{t('createOrderForm.designWrap', 'Design Image URL (PNG/JPG)')} <span className="required">*</span></label>
                                                <input
                                                    type="url"
                                                    value={file.url}
                                                    onChange={(e) => handlePrintFileChange(itemIndex, fileIndex, 'url', e.target.value)}
                                                    placeholder="https://example.com/design.png"
                                                    required
                                                />
                                                <small>{t('createOrderForm.designWrapHint', 'Only PNG/JPG images supported for Tumbler orders')}</small>
                                            </div>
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
                        {t('common.cancel')}
                    </button>
                    <button
                        type="submit"
                        className="btn btn-primary"
                        disabled={loading}
                    >
                        {loading ? t('createOrderForm.creating', 'Creating...') : <><Check size={16} /> {t('createOrderForm.createOrder', 'Create Order')}</>}
                    </button>
                </div>
            </form>
        </div>
    );
};

export default CreateOrderTumblerSellerShip;
