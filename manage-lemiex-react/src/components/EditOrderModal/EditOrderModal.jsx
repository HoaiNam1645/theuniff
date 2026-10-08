import { createPortal } from 'react-dom';
import { useState, useEffect } from 'react';
import { useTranslation } from 'react-i18next';
import { ExternalLink, X } from 'lucide-react';
import { useToast } from '../../contexts/ToastContext';
import orderService from '../../services/orderService';
import tierService from '../../services/tierService';
import { SHIPPING_METHODS, SHIPPING_SERVICES, FULFILLMENT_PRIORITIES } from '../../constants/orderConstants';
import LoadingSpinner from '../LoadingSpinner/LoadingSpinner';
import FileUploadInput from '../FileUploadInput/FileUploadInput';
import './EditOrderModal.css';

const EditOrderModal = ({ order: initialOrder, onClose, onSuccess }) => {
    const { t } = useTranslation();
    const toast = useToast();
    const [order, setOrder] = useState(null);
    const [loading, setLoading] = useState(true);
    const [saving, setSaving] = useState(false);
    const [blockReason, setBlockReason] = useState(null);

    // Form State
    const [formData, setFormData] = useState({
        shipping_method: '',
        shipping_service: '',
        fulfillment_priority: 'normal',
        shipping_label: '', // for label_ship
        tracking_id: '',
        note: '',
        // Address fields for seller_ship
        name: '',
        street1: '',
        street2: '',
        city: '',
        state: '',
        zip: '',
        country: '',
        phone: '',
    });

    const [items, setItems] = useState([]);
    const [printSizes, setPrintSizes] = useState([]); // [{ value, label }] valid khổ options

    const isPrintOrder = order?.order_type === 'Tumbler';
    const designPositions = isPrintOrder
        ? [
            { value: 'front', label: 'Front' },
            { value: 'wrap', label: 'Wrap' },
        ]
        : [
            { value: 'front', label: 'Front' },
            { value: 'back', label: 'Back' },
            { value: 'sleeve_left', label: 'Left Sleeve' },
            { value: 'sleeve_right', label: 'Right Sleeve' },
            { value: 'neck', label: 'Neck' },
        ];

    useEffect(() => {
        fetchOrderDetails();
    }, [initialOrder.id]);

    // Load valid print sizes (khổ) once so the design "Print Size" field can be a safe dropdown
    // instead of free text — the value must match the print_size table exactly to be surcharged.
    useEffect(() => {
        (async () => {
            try {
                const res = await tierService.getPrintSizes();
                if (res?.data) setPrintSizes(res.data);
            } catch (err) {
                console.error('Failed to load print sizes:', err);
            }
        })();
    }, []);

    const fetchOrderDetails = async () => {
        try {
            setLoading(true);
            const response = await orderService.getOrderById(initialOrder.id);
            const fullOrder = response.data;
            setOrder(fullOrder);
            initializeForm(fullOrder);
            checkCanUpdate(fullOrder);
        } catch (err) {
            console.error('Failed to fetch order details:', err);
            toast.error('Failed to load order details');
            onClose();
        } finally {
            setLoading(false);
        }
    };

    const checkCanUpdate = (orderData) => {
        // Get current user role
        const currentUser = JSON.parse(localStorage.getItem('user') || '{}');
        const userRole = currentUser?.role?.name || currentUser?.role || '';

        // Admin and Staff can edit ALL orders without restrictions
        if (userRole === 'Admin' || userRole === 'Staff') {
            setBlockReason(null);
            return;
        }

        // Seller restrictions: only new_order and on_hold
        const sellerEditableStatuses = ['new_order', 'on_hold'];
        if (!sellerEditableStatuses.includes(orderData.fulfill_status)) {
            setBlockReason(`Seller can only edit orders with status: new_order or on_hold. Current: ${orderData.fulfill_status}`);
            return;
        }

        setBlockReason(null);
    };

    const initializeForm = (orderData) => {
        if (!orderData) return;

        const shipping = orderData.shipping || {};
        const address = shipping.address || {};

        // Helper to combine name if separated (API returns first_name + last_name)
        const fullName = address.name
            || ((address.first_name || '') + ' ' + (address.last_name || '')).trim()
            || orderData.name
            || ((orderData.first_name || '') + ' ' + (orderData.last_name || '')).trim();

        setFormData({
            // Shipping Info - try flat fields first, then nested
            shipping_method: orderData.shipping_method || shipping.method || '',
            shipping_service: orderData.shipping_service || shipping.service || '',
            fulfillment_priority: orderData.fulfillment_priority || 'normal',
            shipping_label: orderData.shipping_label || shipping.label_url || '',
            tracking_id: orderData.tracking_id || shipping.tracking_id || '',
            note: orderData.note || '',

            // Address Info - Map Backend Flat Fields to Form
            name: fullName || '',
            street1: address.street1 || orderData.address_1 || '',
            street2: address.street2 || orderData.address_2 || '',
            city: address.city || orderData.city || '',
            state: address.state || orderData.state || '',
            zip: address.zip || orderData.postcode || '',
            country: address.country || orderData.country || '',
            phone: address.phone || orderData.phone || '',
        });

        // Initialize items with design logic
        // Deep copy items to avoid mutating original
        const clonedItems = JSON.parse(JSON.stringify(orderData.items || []));
        // pes_input drives the PES input's DISPLAYED value (original link, fallback to the
        // production B2 pes_url). pes_url is kept untouched so an unchanged save still submits
        // the production link — see handleSubmit. New designs start with an empty pes_input.
        clonedItems.forEach(it => (it.designs || []).forEach(d => {
            d.pes_input = d.pes_original_url || d.pes_url || '';
        }));
        setItems(clonedItems);
    };

    const handleChange = (e) => {
        const { name, value } = e.target;
        setFormData(prev => ({ ...prev, [name]: value }));
    };

    const handleItemChange = (index, field, value) => {
        const newItems = [...items];
        newItems[index][field] = value;
        setItems(newItems);
    };

    const handleDesignChange = (itemIndex, designIndex, field, value) => {
        const newItems = [...items];
        if (!newItems[itemIndex].designs) newItems[itemIndex].designs = [];
        newItems[itemIndex].designs[designIndex][field] = value;
        setItems(newItems);
    };

    const addDesign = (itemIndex) => {
        const newItems = [...items];
        if (!newItems[itemIndex].designs) newItems[itemIndex].designs = [];
        newItems[itemIndex].designs.push({
            position: '',
            pdf_url: '',
            emb_url: '',
            pes_url: '',
            pes_input: ''
        });
        setItems(newItems);
    };

    const removeDesign = (itemIndex, designIndex) => {
        const newItems = [...items];
        newItems[itemIndex].designs.splice(designIndex, 1);
        setItems(newItems);
    };

    const handleSubmit = async () => {
        if (blockReason) return;

        try {
            setSaving(true);

            // Validate API requirements
            // if (!order.store?.api_key) {
            //     toast.error('Store API Key is missing. Cannot update order.');
            //     return;
            // }

            // Helper to convert empty strings to null for accurate DB comparison
            const cleanValue = (val) => {
                if (val === null || val === undefined || val === '') return null;
                return typeof val === 'string' ? val.trim() : val;
            };

            // Determine order type based on convert_label matches Backend Logic
            const calculatedOrderType = !order.convert_label ? 'seller_ship' : 'label_ship';

            // Construct payload matching UpdateOrderLabelShipRequest
            const payload = {
                id: order.id,
                order_type: calculatedOrderType,
                ref_id: order.ref_id,
                api_key: order.store.api_key,
                order_status: order.fulfill_status,

                // Editable fields - Clean values to avoid false-positive changes
                shipping_method: cleanValue(formData.shipping_method),
                shipping_service: cleanValue(formData.shipping_service),
                fulfillment_priority: formData.fulfillment_priority || 'normal',
                note: cleanValue(formData.note),

                // Shipping Label (for both label_ship and seller_ship)
                shipping_label: cleanValue(formData.shipping_label) || order.shipping_label || order.convert_label || order.shipping?.label_url || null,
                tracking_id: cleanValue(formData.tracking_id),

                // Address (for both label_ship and seller_ship)
                address: {
                    name: cleanValue(formData.name),
                    street1: cleanValue(formData.street1),
                    street2: cleanValue(formData.street2),
                    city: cleanValue(formData.city),
                    state: cleanValue(formData.state),
                    zip: cleanValue(formData.zip),
                    country: cleanValue(formData.country),
                    phone: cleanValue(formData.phone),
                },

                // Line Items
                line_items: items.map(item => ({
                    // Required fields
                    variant_id: item.variant_id,
                    product_name: item.product_name,
                    quantity: parseInt(item.quantity) || 0,

                    // Updatable fields
                    mockup: cleanValue(item.mockup),
                    mockup_back: cleanValue(item.mockup_back),
                    note: cleanValue(item.note),

                    // Map designs to print_files - include if has position and at least one URL
                    print_files: (item.designs || [])
                        .filter(d => d.position && (d.pdf_url || d.emb_url || d.pes_url || d.pes_input))
                        .map(d => {
                            const file = {
                                key: d.position,
                                url: d.pdf_url || null,
                                size: cleanValue(d.print_size),
                            };

                            if (!isPrintOrder) {
                                // The PES input shows the original link (pes_input). Only submit it when the
                                // user actually changed it from what we displayed; otherwise keep the
                                // production B2 link (pes_url) so the update flow / production stay unchanged.
                                const shownDefault = d.pes_original_url || d.pes_url || '';
                                const typed = (d.pes_input ?? '').trim();
                                if (typed === '') {
                                    file.url_pes = null;
                                } else if (typed === shownDefault && d.pes_url) {
                                    file.url_pes = d.pes_url; // unchanged → keep B2, no re-push
                                } else {
                                    file.url_pes = typed;     // genuinely changed/new → submit it
                                }
                                file.url_emb = d.emb_url || null;
                            }

                            return file;
                        })
                }))
            };

            // Call API with single payload
            const response = await orderService.updateOrder(payload);

            if (response && (response.success || response.status)) {
                // Distinguish between actual update and no-change
                if (response.message === 'No changes detected') {
                    toast.info('No changes detected.');
                } else {
                    toast.success('Order updated successfully');
                }
                onSuccess(response.data);
                onClose();
            } else {
                toast.error(response.message || 'Failed to update order');
            }
        } catch (err) {
            console.error('Update Form Error:', err);
            // Handle validation errors from backend
            if (err.response?.data?.errors) {
                const errorMsg = Object.values(err.response.data.errors).flat().join('\n');
                toast.error(errorMsg);
            } else {
                toast.error(err.response?.data?.message || err.message || 'Failed to update order');
            }
        } finally {
            setSaving(false);
        }
    };

    if (!initialOrder) return null;

    return createPortal(
        <div className="eom-overlay" onClick={onClose}>
            <div className="eom-modal" onClick={e => e.stopPropagation()}>
                <div className="eom-header">
                    <div>
                        <h2>{t('editOrder.title', 'Edit Order')} #{order ? order.order_stt : '...'}</h2>
                        <p className="eom-subtitle">{t('editOrder.reference', 'Reference')}: {order?.ref_id}</p>
                    </div>
                    <button className="eom-close-btn" onClick={onClose} aria-label="Close"><X size={18} /></button>
                </div>

                <div className="eom-body">
                    {loading ? (
                        <div style={{ padding: '40px', textAlign: 'center' }}>
                            <LoadingSpinner />
                        </div>
                    ) : (
                        <>
                            {blockReason && (
                                <div className="eom-alert eom-alert-error">
                                    <strong>{t('editOrder.cannotEdit', 'Cannot Edit')}:</strong> {blockReason}
                                </div>
                            )}

                            {!blockReason && (
                                <div className="eom-form">

                                    {/* General Info */}
                                    <div className="eom-form-section">
                                        <h3 className="eom-section-title">{t('editOrder.generalInfo', 'General Information')}</h3>
                                        <div className="eom-form-group">
                                            <label>{t('editOrder.note', 'Note')}</label>
                                            <textarea
                                                className="eom-textarea"
                                                name="note"
                                                value={formData.note}
                                                onChange={handleChange}
                                                rows="3"
                                            />
                                        </div>
                                    </div>

                                    {/* Shipping Info */}
                                    <div className="eom-form-section">
                                        <h3 className="eom-section-title">{t('editOrder.shippingDetails', 'Shipping Details')}</h3>
                                        <div className="eom-form-grid">
                                            <div className="eom-form-group">
                                                <label>{t('editOrder.shippingMethod', 'Shipping Method')}</label>
                                                <select
                                                    className="eom-select"
                                                    name="shipping_method"
                                                    value={formData.shipping_method}
                                                    onChange={handleChange}
                                                >
                                                    <option value="">Select Method</option>
                                                    {SHIPPING_METHODS.map(method => (
                                                        <option key={method.value} value={method.value}>
                                                            {method.label}
                                                        </option>
                                                    ))}
                                                </select>
                                            </div>
                                            <div className="eom-form-group">
                                                <label>{t('editOrder.shippingService', 'Shipping Service')}</label>
                                                <input
                                                    type="text"
                                                    className="eom-input"
                                                    name="shipping_service"
                                                    value={formData.shipping_service}
                                                    onChange={handleChange}
                                                    list="shipping-services"
                                                />
                                                <datalist id="shipping-services">
                                                    {SHIPPING_SERVICES.map(service => (
                                                        <option key={service.value} value={service.value} />
                                                    ))}
                                                </datalist>
                                            </div>
                                            <div className="eom-form-group">
                                                <label>{t('editOrder.fulfillmentPriority', 'Priority')}</label>
                                                <select
                                                    className="eom-select"
                                                    name="fulfillment_priority"
                                                    value={formData.fulfillment_priority}
                                                    onChange={handleChange}
                                                >
                                                    {FULFILLMENT_PRIORITIES.map(p => (
                                                        <option key={p.value} value={p.value}>
                                                            {p.label}
                                                        </option>
                                                    ))}
                                                </select>
                                            </div>

                                            <div className="eom-form-group eom-full-width">
                                                <label>{t('editOrder.trackingId', 'Tracking ID')}</label>
                                                <input
                                                    type="text"
                                                    className="eom-input"
                                                    name="tracking_id"
                                                    value={formData.tracking_id}
                                                    onChange={handleChange}
                                                    placeholder="9400..."
                                                />
                                            </div>

                                            <div className="eom-form-group eom-full-width">
                                                <label>{t('editOrder.shippingLabelUrl', 'Shipping Label URL')}</label>
                                                <input
                                                    type="text"
                                                    className="eom-input"
                                                    name="shipping_label"
                                                    value={formData.shipping_label}
                                                    onChange={handleChange}
                                                    placeholder="https://..."
                                                />
                                                {formData.shipping_label && (
                                                    <a href={formData.shipping_label} target="_blank" rel="noopener noreferrer" className="eom-link-preview">
                                                        {t('orders.detail.viewLabel', 'View Label')}
                                                    </a>
                                                )}
                                            </div>
                                        </div>
                                    </div>

                                    {/* Address (for both label_ship and seller_ship) */}
                                    <div className="eom-form-section">
                                        <h3 className="eom-section-title">{t('editOrder.addressInfo', 'Address Information')}</h3>
                                        <div className="eom-form-grid">
                                            <div className="eom-form-group">
                                                <label className="eom-required">{t('editOrder.fullName', 'Full Name')}</label>
                                                <input
                                                    type="text"
                                                    className="eom-input"
                                                    name="name"
                                                    value={formData.name}
                                                    onChange={handleChange}
                                                />
                                            </div>
                                            <div className="eom-form-group">
                                                <label className="eom-required">Address Line 1</label>
                                                <input
                                                    type="text"
                                                    className="eom-input"
                                                    name="street1"
                                                    value={formData.street1}
                                                    onChange={handleChange}
                                                />
                                            </div>
                                            <div className="eom-form-group">
                                                <label>Address Line 2</label>
                                                <input
                                                    type="text"
                                                    className="eom-input"
                                                    name="street2"
                                                    value={formData.street2}
                                                    onChange={handleChange}
                                                />
                                            </div>
                                            <div className="eom-form-group">
                                                <label className="eom-required">City</label>
                                                <input
                                                    type="text"
                                                    className="eom-input"
                                                    name="city"
                                                    value={formData.city}
                                                    onChange={handleChange}

                                                />
                                            </div>
                                            <div className="eom-form-group">
                                                <label className="eom-required">State / Province</label>
                                                <input
                                                    type="text"
                                                    className="eom-input"
                                                    name="state"
                                                    value={formData.state}
                                                    onChange={handleChange}

                                                />
                                            </div>
                                            <div className="eom-form-group">
                                                <label className="eom-required">Zip / Postal Code</label>
                                                <input
                                                    type="text"
                                                    className="eom-input"
                                                    name="zip"
                                                    value={formData.zip}
                                                    onChange={handleChange}

                                                />
                                            </div>
                                            <div className="eom-form-group">
                                                <label className="eom-required">Country</label>
                                                <input
                                                    type="text"
                                                    className="eom-input"
                                                    name="country"
                                                    value={formData.country}
                                                    onChange={handleChange}

                                                />
                                            </div>
                                            <div className="eom-form-group">
                                                <label>Phone</label>
                                                <input
                                                    type="text"
                                                    className="eom-input"
                                                    name="phone"
                                                    value={formData.phone}
                                                    onChange={handleChange}

                                                />
                                            </div>
                                        </div>
                                    </div>

                                    {/* Order Items */}
                                    <div className="eom-form-section">
                                        <h3 className="eom-section-title">{t('orders.detail.orderItems', 'Order Items')}</h3>
                                        <div className="eom-items-list">
                                            {items.map((item, index) => (
                                                <div key={item.id || index} className="eom-item-card">

                                                    {/* Header: Product Name & Specs */}
                                                    <div className="eom-item-header">
                                                        <h4>{item.product_name}</h4>
                                                        <div className="eom-badges">
                                                            <span className="eom-variant-badge" title="Color">{item.color}</span>
                                                            <span className="eom-variant-badge" title="Size">{item.size}</span>
                                                            <span className="eom-variant-badge" style={{ background: '#dbeafe', color: '#1e40af' }}>Qty: {item.quantity}</span>
                                                        </div>
                                                    </div>

                                                    {/* Per-item note (editable; saved with Save Changes) */}
                                                    <div className="eom-item-note">
                                                        <label className="eom-item-note-label">{t('editOrder.itemNote', 'Item note')}</label>
                                                        <textarea
                                                            className="eom-item-note-input"
                                                            value={item.note || ''}
                                                            onChange={(e) => handleItemChange(index, 'note', e.target.value)}
                                                            placeholder={t('editOrder.itemNotePh', 'Note for this item...')}
                                                            rows={2}
                                                        />
                                                    </div>

                                                    <div className="eom-item-body-grid">
                                                        {/* Left Col: Mockups */}
                                                        <div className="eom-col-mockups">
                                                            <h5 className="eom-sub-title">Mockup Images</h5>
                                                            <div className="eom-form-group">
                                                                <label style={{ fontSize: '11px', textTransform: 'uppercase', marginBottom: '4px', display: 'block' }}>Front View URL</label>
                                                                <FileUploadInput
                                                                    value={item.mockup || ''}
                                                                    onChange={(url) => handleItemChange(index, 'mockup', url)}
                                                                    type="mockup"
                                                                    placeholder="https://..."
                                                                    orderId={order.id}
                                                                    showPreview={false}
                                                                />
                                                            </div>
                                                            <div className="eom-form-group" style={{ marginTop: '8px' }}>
                                                                <label style={{ fontSize: '11px', textTransform: 'uppercase', marginBottom: '4px', display: 'block' }}>Back View URL</label>
                                                                <FileUploadInput
                                                                    value={item.mockup_back || ''}
                                                                    onChange={(url) => handleItemChange(index, 'mockup_back', url)}
                                                                    type="mockup"
                                                                    placeholder="https://..."
                                                                    orderId={order.id}
                                                                    showPreview={false}
                                                                />
                                                            </div>
                                                        </div>

                                                        {/* Right Col: Designs */}
                                                        <div className="eom-col-designs">
                                                            <div className="eom-designs-header-clean">
                                                                <h5 className="eom-sub-title">Print Files / Designs</h5>
                                                                <button
                                                                    className="eom-btn-add-mini"
                                                                    onClick={() => addDesign(index)}
                                                                >
                                                                    + Add Position
                                                                </button>
                                                            </div>

                                                            <div className="eom-design-list">
                                                                {item.designs && item.designs.map((design, dIndex) => (
                                                                    <div key={dIndex} className="eom-design-card">
                                                                        {/* Position Header */}
                                                                        <div className="eom-design-header">
                                                                            <div className="eom-design-header-left">
                                                                                <select
                                                                                    className="eom-select-sm eom-design-pos-select"
                                                                                    value={design.position || ''}
                                                                                    onChange={(e) => handleDesignChange(index, dIndex, 'position', e.target.value)}
                                                                                >
                                                                                    <option value="">Position...</option>
                                                                                    {designPositions.map((position) => (
                                                                                        <option key={position.value} value={position.value}>
                                                                                            {position.label}
                                                                                        </option>
                                                                                    ))}
                                                                                </select>
                                                                                <select
                                                                                    className="eom-select-sm eom-design-pos-select"
                                                                                    title={t('editOrder.printSize', 'Print Size')}
                                                                                    value={design.print_size || ''}
                                                                                    onChange={(e) => handleDesignChange(index, dIndex, 'print_size', e.target.value)}
                                                                                >
                                                                                    <option value="">{t('editOrder.printSizeNone', '— Size —')}</option>
                                                                                    {printSizes.map((s) => (
                                                                                        <option key={s.value} value={s.value}>{s.label}</option>
                                                                                    ))}
                                                                                    {design.print_size && !printSizes.some((s) => s.value === design.print_size) && (
                                                                                        <option value={design.print_size}>{design.print_size} (cũ)</option>
                                                                                    )}
                                                                                </select>
                                                                            </div>
                                                                            <button
                                                                                className="eom-btn-remove-mini"
                                                                                onClick={() => removeDesign(index, dIndex)}
                                                                                title="Remove design"
                                                                            >
                                                                                ×
                                                                            </button>
                                                                        </div>

                                                                        {/* File URLs */}
                                                                        <div className="eom-design-files">
                                                                            {/* Image/PDF URL */}
                                                                            <div className="eom-file-row">
                                                                                <label className="eom-file-label">
                                                                                    <span className="eom-file-badge pdf">{isPrintOrder ? 'IMG' : 'PDF'}</span>
                                                                                </label>
                                                                                <FileUploadInput
                                                                                    value={design.pdf_url || ''}
                                                                                    onChange={(url) => handleDesignChange(index, dIndex, 'pdf_url', url)}
                                                                                    type="design"
                                                                                    placeholder={isPrintOrder ? 'Image URL' : 'PDF URL'}
                                                                                    orderId={order.id}
                                                                                />
                                                                                {design.pdf_url && (
                                                                                    <a href={design.pdf_url} target="_blank" rel="noopener noreferrer" className="eom-file-link" title={isPrintOrder ? 'View Image' : 'View PDF'}>
                                                                                        <ExternalLink size={16} />
                                                                                    </a>
                                                                                )}
                                                                            </div>

                                                                            {!isPrintOrder && (
                                                                                <>
                                                                                    <div className="eom-file-row">
                                                                                        <label className="eom-file-label">
                                                                                            <span className="eom-file-badge emb">EMB</span>
                                                                                        </label>
                                                                                        <FileUploadInput
                                                                                            value={design.emb_url || ''}
                                                                                            onChange={(url) => handleDesignChange(index, dIndex, 'emb_url', url)}
                                                                                            type="design"
                                                                                            placeholder="EMB URL"
                                                                                            accept=".emb"
                                                                                            orderId={order.id}
                                                                                        />
                                                                                        {design.emb_url && (
                                                                                            <a href={design.emb_url} target="_blank" rel="noopener noreferrer" className="eom-file-link" title="View EMB">
                                                                                                <ExternalLink size={16} />
                                                                                            </a>
                                                                                        )}
                                                                                    </div>

                                                                                    <div className="eom-file-row">
                                                                                        <label className="eom-file-label">
                                                                                            <span className="eom-file-badge pes">PES</span>
                                                                                        </label>
                                                                                        <FileUploadInput
                                                                                            value={design.pes_input || ''}
                                                                                            onChange={(url) => handleDesignChange(index, dIndex, 'pes_input', url)}
                                                                                            type="design"
                                                                                            placeholder="PES URL"
                                                                                            accept=".pes"
                                                                                            orderId={order.id}
                                                                                        />
                                                                                        {(design.pes_input || design.pes_url) && (
                                                                                            <a href={design.pes_input || design.pes_url} target="_blank" rel="noopener noreferrer" className="eom-file-link" title="View PES (link gốc)">
                                                                                                <ExternalLink size={16} />
                                                                                            </a>
                                                                                        )}
                                                                                    </div>
                                                                                </>
                                                                            )}
                                                                        </div>
                                                                    </div>
                                                                ))}
                                                                {(!item.designs || item.designs.length === 0) && (
                                                                    <div className="eom-no-designs">
                                                                        No print files added.
                                                                    </div>
                                                                )}
                                                            </div>
                                                        </div>
                                                    </div>
                                                </div>
                                            ))}
                                        </div>
                                    </div>

                                </div>
                            )}
                        </>
                    )}
                </div>

                <div className="eom-footer">
                    <button className="eom-btn-cancel" onClick={onClose}>{t('common.cancel')}</button>
                    <button
                        className="eom-btn-save"
                        onClick={handleSubmit}
                        disabled={loading || saving || blockReason}
                    >
                        {saving ? t('editOrder.saving', 'Saving...') : t('editOrder.saveChanges', 'Save Changes')}
                    </button>
                </div>
            </div>
        </div>,
        document.body
    );
};

export default EditOrderModal;
