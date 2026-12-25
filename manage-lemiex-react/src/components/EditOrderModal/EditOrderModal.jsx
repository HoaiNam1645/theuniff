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
import AddItemsPanel from './AddItemsPanel';
import { useEmbFlow } from '../../utils/features';
import FieldErrors from '../FieldErrors/FieldErrors';
import { docLoiApi, tomTatLoi, tachDuongLoi, cuonToiLoiDau, NHAN_VI_TRI } from '../../utils/apiErrors';
import './EditOrderModal.css';

const EditOrderModal = ({ order: initialOrder, onClose, onSuccess }) => {
    const { t } = useTranslation();
    const toast = useToast();
    const [order, setOrder] = useState(null);
    const embFlow = useEmbFlow(order || initialOrder);
    const [loading, setLoading] = useState(true);
    const [saving, setSaving] = useState(false);
    // Lỗi validate theo thiết kế: key `${itemId}|${position}` (vd file EMB không đọc được)
    const [loiThietKe, setLoiThietKe] = useState({});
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
    const [originalItems, setOriginalItems] = useState([]);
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

    // Ảnh xem trước của 1 vị trí thiết kế + trạng thái khi chưa có ảnh.
    // Thêu: ảnh vẽ từ file EMB (emb_preview_url). Hàng in: ảnh thiết kế in (pdf_url).
    const xemTruocThietKe = (item, design) => {
        if (isPrintOrder) {
            return { anh: design.pdf_url || null, nhan: t('editOrder.previewNoFile', 'Chưa có file') };
        }
        const goc = originalItems.find((o) => o.id === item.id)?.designs?.find((d) => d.position === design.position);
        if (design.emb_url && (design.emb_url || '') !== (goc?.emb_url || '')) {
            return { anh: null, nhan: t('editOrder.previewAfterSave', 'Lưu để tạo preview') };
        }
        const anh = design.emb_preview_url || (!embFlow ? design.pdf_url : null) || null;
        if (anh) return { anh, nhan: null };
        return {
            anh: null,
            nhan: design.emb_url ? t('editOrder.previewProcessing', 'Đang xử lý…') : t('editOrder.previewNoFile', 'Chưa có file'),
        };
    };

    const formatStitches = (value) => {
        const count = Number(value);
        return Number.isFinite(count) && count > 0 ? count.toLocaleString() : 'N/A';
    };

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
            toast.error('Không thể tải chi tiết đơn hàng');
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
            d.dst_input = d.dst_source_url || d.dst_url || '';
            d.dst_filename = d.dst_source_name || '';
        }));
        setItems(clonedItems);
        setOriginalItems(JSON.parse(JSON.stringify(clonedItems)));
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
        const viTriSua = items[itemIndex]?.designs?.[designIndex]?.position;
        if (viTriSua) {
            const k = `${items[itemIndex].id}|${viTriSua}`;
            setLoiThietKe((cu) => {
                if (!cu[k]) return cu;
                const conLai = { ...cu };
                delete conLai[k];
                return conLai;
            });
        }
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
            pes_input: '',
            dst_input: '',
            dst_filename: '',
            manual_stitch_count: ''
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
        let lineItemsGui = []; // dung de gan loi API (theo chi so payload) ve dung item/vi tri
        setLoiThietKe({});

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

            // Only send changed items/sides so large orders are not fully reprocessed.
            const changedItems = items.flatMap(item => {
                const originalItem = originalItems.find(original => original.id === item.id);
                if (!originalItem) return [];

                const itemPatch = {
                    item_id: item.id,
                    variant_id: item.variant_id,
                    method: item.method,
                };

                ['mockup', 'mockup_back', 'note'].forEach(field => {
                    if (cleanValue(item[field]) !== cleanValue(originalItem[field])) {
                        itemPatch[field] = cleanValue(item[field]);
                    }
                });

                const originalDesigns = new Map(
                    (originalItem.designs || []).map(design => [design.position, design])
                );
                const changedDesigns = [];

                (item.designs || []).forEach(design => {
                    if (!design.position) return;

                    const original = originalDesigns.get(design.position);
                    const filePatch = { key: design.position };
                    const addIfChanged = (payloadKey, currentValue, originalValue) => {
                        if (cleanValue(currentValue) !== cleanValue(originalValue)) {
                            filePatch[payloadKey] = cleanValue(currentValue);
                        }
                    };

                    if (isPrintOrder) {
                        addIfChanged('url', design.pdf_url, original?.pdf_url);
                    } else {
                        addIfChanged('url_emb', design.emb_url, original?.emb_url);
                        if (!embFlow) {
                            addIfChanged('url_pes', design.pes_input, original?.pes_input);
                            addIfChanged('url_dst', design.dst_input, original?.dst_input);
                            if (design.dst_input !== original?.dst_input && design.dst_filename) {
                                filePatch.dst_filename = design.dst_filename;
                            }
                        }
                    }
                    addIfChanged('size', design.print_size, original?.print_size);

                    if (!embFlow) {
                        const normalizeStitchCount = value => {
                            const cleaned = cleanValue(value);
                            return cleaned === null ? null : Number(cleaned);
                        };
                        const stitchCount = normalizeStitchCount(design.manual_stitch_count);
                        const originalStitchCount = normalizeStitchCount(original?.manual_stitch_count);
                        if (stitchCount !== originalStitchCount) {
                            filePatch.manual_stitch_count = stitchCount;
                        }
                    }

                    if (Object.keys(filePatch).length > 1) changedDesigns.push(filePatch);
                });

                if (changedDesigns.length > 0) itemPatch.print_files = changedDesigns;

                return Object.keys(itemPatch).some(key => !['item_id', 'variant_id', 'method'].includes(key))
                    ? [itemPatch]
                    : [];
            });

            // Construct payload matching UpdateOrderLabelShipRequest
            const payload = {
                id: order.id,
                partial_update: true,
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

            };

            if (changedItems.length > 0) payload.line_items = changedItems;
            lineItemsGui = changedItems;
            // Call API with single payload
            const response = await orderService.updateOrder(payload);

            if (response && (response.success || response.status)) {
                // Distinguish between actual update and no-change
                if (response.message === 'No changes detected') {
                    toast.info('Không phát hiện thay đổi.');
                } else {
                    toast.success('Cập nhật đơn hàng thành công');
                }
                onSuccess(response.data);
                onClose();
            } else {
                toast.error(response.message || 'Failed to update order');
            }
        } catch (err) {
            console.error('Update Form Error:', err);
            // Lỗi validate: gắn dưới đúng ô thiết kế + toast tóm tắt "Item 2 · Front: ...".
            // Đường lỗi theo chỉ số trong payload (chỉ gồm item có sửa) -> tra ngược bằng item_id + key.
            const loi = docLoiApi(err);
            const theoThietKe = {};
            Object.entries(loi.fieldErrors).forEach(([duong, ds]) => {
                const p = tachDuongLoi(duong);
                const li = p ? lineItemsGui[p.itemIndex] : null;
                const viTri = li && p.fileIndex !== null ? li.print_files?.[p.fileIndex]?.key : null;
                if (li && viTri) {
                    const k = `${li.item_id}|${viTri}`;
                    theoThietKe[k] = [...(theoThietKe[k] || []), ...ds];
                }
            });
            setLoiThietKe(theoThietKe);
            toast.error(tomTatLoi(loi, (i, j) => {
                const li = lineItemsGui[i];
                const stt = li ? items.findIndex((it) => it.id === li.item_id) + 1 : i + 1;
                const viTri = li && j !== null ? li.print_files?.[j]?.key : null;
                return { item: `Item ${stt}`, viTri: viTri ? (NHAN_VI_TRI[viTri] || viTri) : undefined };
            }) || 'Failed to update order');
            if (Object.keys(theoThietKe).length) cuonToiLoiDau();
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
                        {/* Chỉ hiện mã đơn ở góc trái */}
                        <h2 title={t('editOrder.title', 'Edit Order')}>#{order ? order.id : '...'}</h2>
                    </div>
                    <button className="eom-close-btn" onClick={onClose} aria-label="Đóng"><X size={18} /></button>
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
                                                    <option value="">Chọn hình thức</option>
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
                                                <label className="eom-required">Địa chỉ dòng 1</label>
                                                <input
                                                    type="text"
                                                    className="eom-input"
                                                    name="street1"
                                                    value={formData.street1}
                                                    onChange={handleChange}
                                                />
                                            </div>
                                            <div className="eom-form-group">
                                                <label>Địa chỉ dòng 2</label>
                                                <input
                                                    type="text"
                                                    className="eom-input"
                                                    name="street2"
                                                    value={formData.street2}
                                                    onChange={handleChange}
                                                />
                                            </div>
                                            <div className="eom-form-group">
                                                <label className="eom-required">Thành phố</label>
                                                <input
                                                    type="text"
                                                    className="eom-input"
                                                    name="city"
                                                    value={formData.city}
                                                    onChange={handleChange}

                                                />
                                            </div>
                                            <div className="eom-form-group">
                                                <label className="eom-required">Tỉnh / Bang</label>
                                                <input
                                                    type="text"
                                                    className="eom-input"
                                                    name="state"
                                                    value={formData.state}
                                                    onChange={handleChange}

                                                />
                                            </div>
                                            <div className="eom-form-group">
                                                <label className="eom-required">Mã bưu chính</label>
                                                <input
                                                    type="text"
                                                    className="eom-input"
                                                    name="zip"
                                                    value={formData.zip}
                                                    onChange={handleChange}

                                                />
                                            </div>
                                            <div className="eom-form-group">
                                                <label className="eom-required">Quốc gia</label>
                                                <input
                                                    type="text"
                                                    className="eom-input"
                                                    name="country"
                                                    value={formData.country}
                                                    onChange={handleChange}

                                                />
                                            </div>
                                            <div className="eom-form-group">
                                                <label>Số điện thoại</label>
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
                                        {items.length === 0 && (
                                            <AddItemsPanel
                                                order={order}
                                                printSizes={printSizes}
                                                disabled={!!blockReason}
                                                onDone={(data) => { onSuccess?.(data); onClose(); }}
                                            />
                                        )}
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
                                                            <h5 className="eom-sub-title">Ảnh mẫu</h5>
                                                            <div className="eom-form-group">
                                                                <label style={{ fontSize: '11px', textTransform: 'uppercase', marginBottom: '4px', display: 'block' }}>URL mặt trước</label>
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
                                                                <label style={{ fontSize: '11px', textTransform: 'uppercase', marginBottom: '4px', display: 'block' }}>URL mặt sau</label>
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
                                                                <h5 className="eom-sub-title">Tệp in / Thiết kế</h5>
                                                                <button
                                                                    className="eom-btn-add-mini"
                                                                    onClick={() => addDesign(index)}
                                                                >
                                                                    + Add Position
                                                                </button>
                                                            </div>

                                                            <div className="eom-design-list">
                                                                {item.designs && item.designs.map((design, dIndex) => (
                                                                    <div key={dIndex} className="eom-design-card eom-design-card--preview">
                                                                        {/* Xem trước thiết kế (ảnh vẽ từ EMB), bấm để mở ảnh lớn */}
                                                                        {(() => {
                                                                            const xt = xemTruocThietKe(item, design);
                                                                            return xt.anh ? (
                                                                                <a
                                                                                    key={xt.anh}
                                                                                    href={xt.anh}
                                                                                    target="_blank"
                                                                                    rel="noopener noreferrer"
                                                                                    className="eom-design-preview"
                                                                                    title={t('editOrder.openPreview', 'Mở ảnh lớn')}
                                                                                >
                                                                                    <img
                                                                                        src={xt.anh}
                                                                                        alt={`${design.position || ''} preview`}
                                                                                        loading="lazy"
                                                                                        onError={(e) => { e.currentTarget.parentElement.classList.add('is-broken'); }}
                                                                                    />
                                                                                    <span className="eom-design-preview-broken">{t('editOrder.mockupBroken', 'Không tải được ảnh')}</span>
                                                                                </a>
                                                                            ) : (
                                                                                <div className="eom-design-preview is-empty">{xt.nhan}</div>
                                                                            );
                                                                        })()}
                                                                        <div className="eom-design-main">
                                                                        {/* Position Header */}
                                                                        <div className="eom-design-header">
                                                                            <div className="eom-design-header-left">
                                                                                <select
                                                                                    className="eom-select-sm eom-design-pos-select"
                                                                                    value={design.position || ''}
                                                                                    onChange={(e) => handleDesignChange(index, dIndex, 'position', e.target.value)}
                                                                                >
                                                                                    <option value="">Vị trí...</option>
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
                                                                                {/* Luồng EMB: số mũi đọc từ EMB, không nhập tay */}
                                                                                {!embFlow && (
                                                                                    <input
                                                                                        className="eom-input-sm eom-stitch-input"
                                                                                        type="number"
                                                                                        min="0"
                                                                                        step="1"
                                                                                        inputMode="numeric"
                                                                                        title={t('editOrder.manualStitchCount', 'Manual stitch count')}
                                                                                        placeholder={t('editOrder.manualStitchCountShort', 'Manual stitches')}
                                                                                        value={design.manual_stitch_count ?? ''}
                                                                                        onChange={(e) => handleDesignChange(index, dIndex, 'manual_stitch_count', e.target.value)}
                                                                                    />
                                                                                )}
                                                                                {/* Luồng EMB: không hiện số mũi ở Edit Order */}
                                                                                {!embFlow && (
                                                                                    <span
                                                                                        className="eom-dst-stitch-badge"
                                                                                        title={design.stitch_source === 'emb'
                                                                                            ? t('editOrder.embStitchCount', 'Stitch count read from EMB')
                                                                                            : (embFlow ? t('editOrder.stitchCount', 'Stitch count') : t('editOrder.dstStitchCount', 'DST stitch count'))}
                                                                                    >
                                                                                        {design.stitch_source === 'emb' ? 'EMB' : (embFlow ? t('editOrder.stitchesShort', 'Stitches') : 'DST')} {formatStitches(design.stitch_count)}
                                                                                        {design.color_count != null && ` · ${design.color_count} ${t('orders.items.colorsShort', 'colors')}`}
                                                                                    </span>
                                                                                )}
                                                                            </div>
                                                                            <button
                                                                                className="eom-btn-remove-mini"
                                                                                onClick={() => removeDesign(index, dIndex)}
                                                                                title="Xóa thiết kế"
                                                                            >
                                                                                ×
                                                                            </button>
                                                                        </div>

                                                                        {/* File URLs */}
                                                                        <div className="eom-design-files">
                                                                            {/* Image/PDF URL — Luồng EMB: thêu không còn PDF (hàng in vẫn giữ ô ảnh IMG) */}
                                                                            {(isPrintOrder || !embFlow) && (
                                                                                                                                                        <div className="eom-file-row">
                                                                                <label className="eom-file-label">
                                                                                    <span className="eom-file-badge pdf">{isPrintOrder ? 'IMG' : 'PDF'}</span>
                                                                                </label>
                                                                                <FileUploadInput
                                                                                    value={design.pdf_url || ''}
                                                                                    onChange={(url) => handleDesignChange(index, dIndex, 'pdf_url', url)}
                                                                                    type="design"
                                                                                    placeholder={isPrintOrder ? 'Image URL' : 'PDF URL'}
                                                                                    accept={isPrintOrder ? 'image/*,.pdf' : '.pdf'}
                                                                                    embFlow={embFlow}
                                                                                    orderId={order.id}
                                                                                    compact
                                                                                />
                                                                                {design.pdf_url && (
                                                                                    <a href={design.pdf_url} target="_blank" rel="noopener noreferrer" className="eom-file-link" title={isPrintOrder ? 'View Image' : 'View PDF'}>
                                                                                        <ExternalLink size={16} />
                                                                                    </a>
                                                                                )}
                                                                            </div>
                                                                            )}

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
                                                                                            accept={embFlow ? '.emb,.png,.jpg,.jpeg,.webp' : '.emb'}
                                                                                            embFlow={embFlow}
                                                                                            orderId={order.id}
                                                                                            compact
                                                                                        />
                                                                                        {design.emb_url && (
                                                                                            <a href={design.emb_url} target="_blank" rel="noopener noreferrer" className="eom-file-link" title="Xem EMB">
                                                                                                <ExternalLink size={16} />
                                                                                            </a>
                                                                                        )}
                                                                                    </div>
                                                                                    <FieldErrors errors={loiThietKe[`${item.id}|${design.position}`]} />

                                                                                    {/* Luồng EMB: không dùng file PES/DST nữa */}
                                                                                    {!embFlow && (
                                                                                    <>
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
                                                                                            embFlow={embFlow}
                                                                                            orderId={order.id}
                                                                                        />
                                                                                        {(design.pes_input || design.pes_url) && (
                                                                                            <a href={design.pes_input || design.pes_url} target="_blank" rel="noopener noreferrer" className="eom-file-link" title="Xem PES (liên kết gốc)">
                                                                                                <ExternalLink size={16} />
                                                                                            </a>
                                                                                        )}
                                                                                    </div>
                                                                                    <div className="eom-file-row">
                                                                                        <label className="eom-file-label">
                                                                                            <span className="eom-file-badge dst">DST</span>
                                                                                        </label>
                                                                                        <FileUploadInput
                                                                                            value={design.dst_input || ''}
                                                                                            onChange={(url) => handleDesignChange(index, dIndex, 'dst_input', url)}
                                                                                            type="design"
                                                                                            placeholder="DST URL"
                                                                                            accept=".dst"
                                                                                            embFlow={embFlow}
                                                                                            orderId={order.id}
                                                                                        />
                                                                                        {design.dst_input && (
                                                                                            <a href={design.dst_input} target="_blank" rel="noopener noreferrer" className="eom-file-link" title="Xem DST">
                                                                                                <ExternalLink size={16} />
                                                                                            </a>
                                                                                        )}
                                                                                    </div>
                                                                                    </>
                                                                                    )}
                                                                                </>
                                                                            )}
                                                                        </div>
                                                                        </div>
                                                                    </div>
                                                                ))}
                                                                {(!item.designs || item.designs.length === 0) && (
                                                                    <div className="eom-no-designs">
                                                                        Chưa thêm tệp in.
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
