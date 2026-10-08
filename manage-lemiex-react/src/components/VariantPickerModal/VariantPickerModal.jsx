import { useState, useEffect, useCallback } from 'react';
import { createPortal } from 'react-dom';
import { useTranslation } from 'react-i18next';
import { X, Check, Palette, Printer, Minus, Plus, Image as ImageIcon } from 'lucide-react';
import productService from '../../services/productService';
import { colorToHex, luminance, isHeather } from '../../utils/apparelColors';
import './VariantPickerModal.css';

/**
 * Chọn biến thể cho MỘT dòng hàng, trong một cửa sổ riêng.
 *
 * Trước đây ba ô select (sản phẩm → màu → size) nằm thẳng trong thẻ item, mỗi
 * dòng hàng chiếm gần nửa màn hình và màu chỉ là chữ trong dropdown — đơn 5
 * item thì cuộn mỏi tay mà vẫn không thấy được màu áo thật ra trông thế nào.
 *
 * Các bước chọn giữ nguyên như cũ (hình thức → sản phẩm → màu → size), chỉ đổi
 * cách hiển thị: màu thành ô tròn có tên, size thành nút bấm. Thẻ item ngoài
 * kia chỉ còn một nút và một dòng tóm tắt.
 *
 * Bấm Lưu mới trả kết quả ra ngoài. Đang chọn dở mà đóng thì item giữ nguyên
 * biến thể cũ, nên người dùng mở ra xem rồi thoát cũng không mất gì.
 */
const METHODS = ['embroidery', 'print'];

// Chan len don khi bien the HET HANG (stock <= 0) ngay luc chon du buoc —
// bat/tat theo tung he qua bien build VITE_CHAN_HET_HANG (theuniff bat,
// lemiex.us tat vi ben do van hanh kieu made-to-order, dat truoc nhap sau).
const CHAN_HET_HANG = import.meta.env.VITE_CHAN_HET_HANG === 'true';

const VariantPickerModal = ({ isOpen, onClose, onConfirm, initial = null }) => {
    const { t } = useTranslation();

    const [draft, setDraft] = useState({ method: 'embroidery', productId: '', color: '', size: '' });
    const [soLuong, setSoLuong] = useState(1);
    const [products, setProducts] = useState([]);
    const [colors, setColors] = useState([]);
    const [sizes, setSizes] = useState([]);
    const [loading, setLoading] = useState({ products: false, colors: false, sizes: false, variant: false });
    const [variant, setVariant] = useState(null);
    const [notFound, setNotFound] = useState(false);

    // Mở lên thì dựng lại đúng lựa chọn cũ của item, để người bấm "Đổi" chỉ
    // phải sửa thứ mình muốn sửa chứ không phải chọn lại từ đầu.
    useEffect(() => {
        if (!isOpen) return;
        setDraft({
            method: initial?.method || 'embroidery',
            productId: initial?.productId ? String(initial.productId) : '',
            color: initial?.color || '',
            size: initial?.size || '',
        });
        setSoLuong(Number(initial?.quantity) > 0 ? Number(initial.quantity) : 1);
        setVariant(null);
        setNotFound(false);
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [isOpen]);

    // Esc để đóng — modal khác trong dự án cũng vậy
    useEffect(() => {
        if (!isOpen) return;
        const onKey = (e) => { if (e.key === 'Escape') onClose(); };
        window.addEventListener('keydown', onKey);
        return () => window.removeEventListener('keydown', onKey);
    }, [isOpen, onClose]);

    const tai = useCallback(async (khoa, goi, dat) => {
        try {
            setLoading((p) => ({ ...p, [khoa]: true }));
            const res = await goi();
            dat(Array.isArray(res?.data) ? res.data : []);
        } catch (e) {
            console.error(`Không tải được ${khoa}:`, e);
            dat([]);
        } finally {
            setLoading((p) => ({ ...p, [khoa]: false }));
        }
    }, []);

    // Danh sách sản phẩm lọc theo hình thức, nên không thể chọn nhầm kênh
    useEffect(() => {
        if (!isOpen) return;
        tai('products', () => productService.getProducts({ category: draft.method }), setProducts);
    }, [isOpen, draft.method, tai]);

    useEffect(() => {
        if (!isOpen || !draft.productId) { setColors([]); return; }
        tai('colors', () => productService.getColors({ product_id: draft.productId, category: draft.method }), setColors);
    }, [isOpen, draft.productId, draft.method, tai]);

    useEffect(() => {
        if (!isOpen || !draft.productId || !draft.color) { setSizes([]); return; }
        tai('sizes', () => productService.getSizes({ product_id: draft.productId, color: draft.color, category: draft.method }), setSizes);
    }, [isOpen, draft.productId, draft.color, draft.method, tai]);

    // Đủ ba bậc thì tra ra biến thể, hiện trước cho người dùng đối chiếu rồi
    // mới cho Lưu — tránh lưu nhầm rồi mới phát hiện sai.
    useEffect(() => {
        if (!isOpen || !draft.productId || !draft.color || !draft.size) {
            setVariant(null);
            setNotFound(false);
            return;
        }

        let huy = false;
        (async () => {
            try {
                setLoading((p) => ({ ...p, variant: true }));
                setNotFound(false);

                const res = await productService.getVariants({
                    product_id: draft.productId,
                    color: draft.color,
                    size: draft.size,
                    per_page: 1,
                });

                const ds = res?.data?.data?.data || res?.data?.data || (Array.isArray(res?.data) ? res.data : []);
                if (huy) return;

                if (!ds.length) { setVariant(null); setNotFound(true); return; }

                const chiTiet = await productService.getVariantById(ds[0].variant_id);
                if (huy) return;
                setVariant(chiTiet?.data || ds[0]);
            } catch (e) {
                if (!huy) { console.error('Không tra được biến thể:', e); setVariant(null); setNotFound(true); }
            } finally {
                if (!huy) setLoading((p) => ({ ...p, variant: false }));
            }
        })();

        return () => { huy = true; };
    }, [isOpen, draft.productId, draft.color, draft.size]);

    if (!isOpen) return null;

    // Đổi bậc trên thì các bậc dưới không còn hợp lệ nữa
    const chonHinhThuc = (method) => setDraft({ method, productId: '', color: '', size: '' });
    const chonSanPham = (productId) => setDraft((p) => ({ ...p, productId, color: '', size: '' }));
    const chonMau = (color) => setDraft((p) => ({ ...p, color, size: '' }));
    const chonSize = (size) => setDraft((p) => ({ ...p, size }));

    const sanPham = products.find((p) => String(p.id) === String(draft.productId));
    const anh = variant?.url_mockup || sanPham?.mockup || '';

    const hetHang = CHAN_HET_HANG && variant && Number(variant.stock) <= 0;

    const luu = () => {
        if (!variant || hetHang) return;
        onConfirm({
            quantity: Math.max(1, Number(soLuong) || 1),
            method: draft.method,
            variant_id: variant.variant_id,
            full_name: variant.full_name || `${sanPham?.name || ''} - ${draft.color} - ${draft.size}`,
            url_mockup: variant.url_mockup || '',
            product_id: draft.productId,
            product_name: sanPham?.name || '',
            color: draft.color,
            size: draft.size,
        });
    };

    return createPortal(
        <div className="modal-overlay" onMouseDown={(e) => { if (e.target === e.currentTarget) onClose(); }}>
            <div className="modal-container variant-picker" role="dialog" aria-modal="true">
                <div className="modal-header">
                    <h2>{t('variantPicker.title', 'Chọn sản phẩm')}</h2>
                    <button type="button" className="modal-close" onClick={onClose} aria-label={t('common.close', 'Đóng')}>
                        <X size={18} />
                    </button>
                </div>

                <div className="modal-body variant-picker-body">
                    {/* Bậc 1 — hình thức */}
                    <section className="vp-step">
                        <h3 className="vp-step-title">
                            <span className="vp-step-num">1</span>
                            {t('variantPicker.method', 'Hình thức')}
                        </h3>
                        <div className="vp-method-group" role="radiogroup">
                            {METHODS.map((m) => (
                                <button
                                    key={m}
                                    type="button"
                                    role="radio"
                                    aria-checked={draft.method === m}
                                    className={`vp-method-btn${draft.method === m ? ' active' : ''}`}
                                    onClick={() => chonHinhThuc(m)}
                                >
                                    {m === 'print' ? <Printer size={15} /> : <Palette size={15} />}
                                    {m === 'print'
                                        ? t('createOrderForm.methodPrint', 'In')
                                        : t('createOrderForm.methodEmbroidery', 'Thêu')}
                                </button>
                            ))}
                        </div>
                    </section>

                    {/* Bậc 2 — sản phẩm */}
                    <section className="vp-step">
                        <h3 className="vp-step-title">
                            <span className="vp-step-num">2</span>
                            {t('variantCascade.product', 'Sản phẩm')}
                        </h3>
                        <select
                            className="vp-select"
                            value={draft.productId}
                            onChange={(e) => chonSanPham(e.target.value)}
                            disabled={loading.products}
                        >
                            <option value="">
                                {loading.products
                                    ? t('common.loading', 'Đang tải...')
                                    : t('variantCascade.selectProduct', 'Chọn sản phẩm...')}
                            </option>
                            {products.map((p) => (
                                <option key={p.id} value={p.id}>{p.name}</option>
                            ))}
                        </select>
                        {!loading.products && !products.length && (
                            <p className="vp-empty">
                                {t('variantPicker.noProduct', 'Chưa có sản phẩm nào làm được hình thức này')}
                            </p>
                        )}
                    </section>

                    {/* Bậc 3 — màu */}
                    <section className={`vp-step${draft.productId ? '' : ' disabled'}`}>
                        <h3 className="vp-step-title">
                            <span className="vp-step-num">3</span>
                            {t('variantCascade.color', 'Màu')}
                            {draft.color && <span className="vp-chosen">{draft.color}</span>}
                        </h3>

                        {!draft.productId ? (
                            <p className="vp-hint">{t('variantPicker.pickProductFirst', 'Chọn sản phẩm trước')}</p>
                        ) : loading.colors ? (
                            <p className="vp-hint">{t('common.loading', 'Đang tải...')}</p>
                        ) : !colors.length ? (
                            <p className="vp-empty">{t('variantPicker.noColor', 'Sản phẩm này chưa có màu nào')}</p>
                        ) : (
                            <div className="vp-colors">
                                {colors.map((c) => {
                                    const hex = colorToHex(c);
                                    return (
                                        <button
                                            key={c}
                                            type="button"
                                            className={`vp-color${draft.color === c ? ' active' : ''}`}
                                            onClick={() => chonMau(c)}
                                            title={c}
                                        >
                                            <span
                                                className={
                                                    'vp-color-dot'
                                                    + (hex ? '' : ' unknown')
                                                    + (hex && luminance(hex) > 0.82 ? ' pale' : '')
                                                    + (isHeather(c) ? ' heather' : '')
                                                }
                                                style={hex ? { '--dot': hex } : undefined}
                                            >
                                                {draft.color === c && <Check size={14} strokeWidth={3} />}
                                            </span>
                                            <span className="vp-color-name">{c}</span>
                                        </button>
                                    );
                                })}
                            </div>
                        )}
                    </section>

                    {/* Bậc 4 và 5 là hai cột cạnh nhau: hai tiêu đề thẳng một
                        hàng, hai ô điều khiển thẳng hàng dưới. Size nhiều thì
                        các nút tự xuống dòng trong cột của nó, còn màn quá hẹp
                        thì cả cột số lượng rơi xuống. */}
                    <div className="vp-step-row">
                        <section className={`vp-step vp-col-size${draft.color ? '' : ' disabled'}`}>
                            <h3 className="vp-step-title">
                                <span className="vp-step-num">4</span>
                                {t('variantCascade.size', 'Size')}
                                {draft.size && <span className="vp-chosen">{draft.size}</span>}
                            </h3>

                            {!draft.color ? (
                                <p className="vp-hint">{t('variantPicker.pickColorFirst', 'Chọn màu trước')}</p>
                            ) : loading.sizes ? (
                                <p className="vp-hint">{t('common.loading', 'Đang tải...')}</p>
                            ) : !sizes.length ? (
                                <p className="vp-empty">{t('variantPicker.noSize', 'Màu này chưa có size nào')}</p>
                            ) : (
                                <div className="vp-sizes">
                                    {sizes.map((s) => (
                                        <button
                                            key={s}
                                            type="button"
                                            className={`vp-size${draft.size === s ? ' active' : ''}`}
                                            onClick={() => chonSize(s)}
                                        >
                                            {s}
                                        </button>
                                    ))}
                                </div>
                            )}
                        </section>

                        <section className={`vp-step vp-col-qty${draft.color ? '' : ' disabled'}`}>
                            <h3 className="vp-step-title">
                                <span className="vp-step-num">5</span>
                                {t('createOrderForm.quantity', 'Số lượng')}
                            </h3>

                            <div className="vp-qty">
                                <button
                                    type="button"
                                    className="vp-qty-btn"
                                    onClick={() => setSoLuong((n) => Math.max(1, (Number(n) || 1) - 1))}
                                    disabled={Number(soLuong) <= 1}
                                    aria-label={t('variantPicker.qtyMinus', 'Bớt một')}
                                >
                                    <Minus size={15} />
                                </button>
                                <input
                                    type="number"
                                    min="1"
                                    value={soLuong}
                                    onChange={(e) => setSoLuong(e.target.value)}
                                    onBlur={() => setSoLuong((n) => Math.max(1, Number(n) || 1))}
                                    aria-label={t('createOrderForm.quantity', 'Số lượng')}
                                />
                                <button
                                    type="button"
                                    className="vp-qty-btn"
                                    onClick={() => setSoLuong((n) => (Number(n) || 1) + 1)}
                                    aria-label={t('variantPicker.qtyPlus', 'Thêm một')}
                                >
                                    <Plus size={15} />
                                </button>
                            </div>
                        </section>
                    </div>

                    {/* Kết quả — hiện trước khi lưu để đối chiếu */}
                    <div className={`vp-result${variant ? ' ok' : ''}`}>
                        <div className="vp-result-thumb">
                            {anh ? (
                                <img
                                    src={anh}
                                    alt={variant?.variant_id || ''}
                                    onError={(e) => {
                                        e.target.style.display = 'none';
                                        e.target.nextSibling.style.display = 'flex';
                                    }}
                                />
                            ) : null}
                            <span className="vp-thumb-fallback" style={{ display: anh ? 'none' : 'flex' }}>
                                <ImageIcon size={18} />
                            </span>
                        </div>

                        <div className="vp-result-text">
                            {loading.variant ? (
                                <span className="vp-hint">{t('variantPicker.resolving', 'Đang tra biến thể...')}</span>
                            ) : variant ? (
                                <>
                                    <strong>{variant.variant_id}</strong>
                                    <span>{variant.full_name || sanPham?.name}</span>
                                    {CHAN_HET_HANG && (
                                        hetHang ? (
                                            <span className="vp-error" style={{ fontWeight: 700 }}>
                                                {t('variantPicker.outOfStock', 'HẾT HÀNG — không thể lên đơn biến thể này')}
                                            </span>
                                        ) : (
                                            <span className="vp-hint">
                                                {t('variantPicker.inStock', 'Tồn kho: {{so}}', { so: Number(variant.stock) || 0 })}
                                            </span>
                                        )
                                    )}
                                </>
                            ) : notFound ? (
                                <span className="vp-error">
                                    {t('variantPicker.notFound', 'Không tìm thấy biến thể cho lựa chọn này')}
                                </span>
                            ) : (
                                <span className="vp-hint">
                                    {t('variantPicker.pending', 'Chọn đủ 4 bước để ra Variant ID')}
                                </span>
                            )}
                        </div>
                    </div>
                </div>

                <div className="modal-footer">
                    <button type="button" className="btn btn-secondary" onClick={onClose}>
                        {t('common.cancel', 'Huỷ')}
                    </button>
                    <button type="button" className="btn btn-primary" onClick={luu} disabled={!variant || hetHang}>
                        <Check size={16} />
                        {t('common.save', 'Lưu')}
                    </button>
                </div>
            </div>
        </div>,
        document.body
    );
};

export default VariantPickerModal;
