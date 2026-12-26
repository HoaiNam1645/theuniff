import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Package, Pencil, Plus, Palette, Printer, Image as ImageIcon } from 'lucide-react';
import { colorToHex, luminance, isHeather } from '../../utils/apparelColors';
import VariantPickerModal from './VariantPickerModal';
import './VariantPicker.css';

/**
 * Ô chọn biến thể của một dòng hàng: một nút, và khi đã chọn thì một dòng
 * tóm tắt gọn.
 *
 * Thay cho bộ ba select cũ nằm thẳng trong thẻ item. Việc chọn dời hết vào
 * [[VariantPickerModal]]; ở đây chỉ hiện kết quả, nên thẻ item thu lại còn
 * vài dòng và đơn nhiều item vẫn nhìn được hết trong một màn hình.
 *
 * `pick` là dấu vết lựa chọn (sản phẩm/màu/size) để lần sau mở modal còn dựng
 * lại đúng chỗ cũ. Nó chỉ phục vụ giao diện — form phải bỏ nó ra trước khi
 * gửi API.
 */
const VariantPicker = ({ value, pick, onChange, disabled = false }) => {
    const { t } = useTranslation();
    const [open, setOpen] = useState(false);

    const daChon = Boolean(value?.variant_id);

    const xacNhan = (kq) => {
        onChange(kq);
        setOpen(false);
    };

    const hex = colorToHex(pick?.color);

    return (
        <div className="variant-picker-field">
            {!daChon ? (
                <button
                    type="button"
                    className="vpf-trigger"
                    onClick={() => setOpen(true)}
                    disabled={disabled}
                >
                    <Plus size={16} />
                    {t('variantPicker.choose', 'Chọn sản phẩm')}
                </button>
            ) : (
                <div className="vpf-card">
                    <div className="vpf-thumb">
                        {value.url_mockup ? (
                            <img
                                src={value.url_mockup}
                                alt={value.variant_id}
                                onError={(e) => {
                                    e.target.style.display = 'none';
                                    e.target.nextSibling.style.display = 'flex';
                                }}
                            />
                        ) : null}
                        <span className="vpf-thumb-fallback" style={{ display: value.url_mockup ? 'none' : 'flex' }}>
                            <ImageIcon size={18} />
                        </span>
                    </div>

                    <div className="vpf-info">
                        <div className="vpf-name">
                            <Package size={14} />
                            {value.product_name || value.variant_id}
                        </div>

                        <div className="vpf-tags">
                            <span className="vpf-tag">
                                {value.method === 'print' ? <Printer size={12} /> : <Palette size={12} />}
                                {value.method === 'print'
                                    ? t('createOrderForm.methodPrint', 'In')
                                    : t('createOrderForm.methodEmbroidery', 'Thêu')}
                            </span>

                            {pick?.color && (
                                <span className="vpf-tag">
                                    <span
                                        className={
                                            'vpf-dot'
                                            + (hex ? '' : ' unknown')
                                            + (hex && luminance(hex) > 0.82 ? ' pale' : '')
                                            + (isHeather(pick.color) ? ' heather' : '')
                                        }
                                        style={hex ? { '--dot': hex } : undefined}
                                    />
                                    {pick.color}
                                </span>
                            )}

                            {pick?.size && <span className="vpf-tag">{pick.size}</span>}

                            {/* Số lượng nay chọn trong modal, nên phải hiện rõ
                                ở đây — không còn ô nhập riêng ngoài thẻ item. */}
                            <span className="vpf-tag vpf-tag-qty">
                                × {value.quantity || 1}
                            </span>

                            <span className="vpf-tag vpf-tag-id" title={t('createOrderForm.variantId', 'Variant ID')}>
                                {value.variant_id}
                            </span>
                        </div>
                    </div>

                    <button
                        type="button"
                        className="vpf-change"
                        onClick={() => setOpen(true)}
                        disabled={disabled}
                    >
                        <Pencil size={14} />
                        {t('variantPicker.change', 'Đổi')}
                    </button>
                </div>
            )}

            {/* Chặn submit khi chưa chọn biến thể.
                Ô Variant ID cũ có `required` nhưng cũng có `readOnly`, mà input
                readonly thì bị loại khỏi kiểm tra ràng buộc của trình duyệt —
                nên thực tế nó chưa bao giờ chặn được gì.

                Ô này phải ẩn bằng opacity chứ không phải display:none: trình
                duyệt từ chối focus phần tử đã ẩn hẳn và sẽ nghẽn ở
                "not focusable" thay vì hiện lời nhắc. */}
            <input
                type="text"
                value={value?.variant_id || ''}
                onChange={() => {}}
                required
                tabIndex={-1}
                aria-label={t('createOrderForm.variantId', 'Variant ID')}
                className="vpf-required-proxy"
            />

            <VariantPickerModal
                isOpen={open}
                onClose={() => setOpen(false)}
                onConfirm={xacNhan}
                method={value?.method}
                initial={daChon || pick
                    ? { method: value?.method, quantity: value?.quantity, ...pick }
                    : null}
            />
        </div>
    );
};

export default VariantPicker;
