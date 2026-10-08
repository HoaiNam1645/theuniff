import React from 'react';
import { useTranslation } from 'react-i18next';
import { Palette, Printer } from 'lucide-react';
import './ItemMethodSelect.css';

/**
 * Chọn hình thức trang trí cho MỘT dòng item.
 *
 * Đứng TRƯỚC ô chọn sản phẩm và lọc luôn danh sách bên dưới, nên người dùng
 * không thể chọn nhầm sản phẩm khác kênh. Đây là lý do nó không nhận danh
 * sách nhãn của sản phẩm: lúc này chưa có sản phẩm nào được chọn.
 *
 * Trước đây in hay thêu là thuộc tính của cả đơn, suy từ `order_type`
 * (Shirt → thêu, Tumbler → in). Nay mỗi item tự mang hình thức riêng, nên
 * một đơn có thể vừa có hàng thêu vừa có hàng in.
 *
 * Danh sách hình thức lấy từ hằng số, không phụ thuộc dữ liệu hiện có —
 * thêm bao nhiêu sản phẩm cũng không phải sửa gì ở đây.
 */
const METHODS = ['embroidery', 'print'];

const ItemMethodSelect = ({ value = 'embroidery', onChange, disabled = false }) => {
    const { t } = useTranslation();

    const nhan = (m) =>
        m === 'print'
            ? t('createOrderForm.methodPrint', 'In')
            : t('createOrderForm.methodEmbroidery', 'Thêu');

    return (
        <div className="item-method">
            <span className="item-method-label">
                {t('createOrderForm.method', 'Hình thức')} <span className="required">*</span>
            </span>

            <div className="item-method-group" role="radiogroup">
                {METHODS.map((m) => (
                    <button
                        key={m}
                        type="button"
                        role="radio"
                        aria-checked={value === m}
                        className={`item-method-btn ${value === m ? 'active' : ''}`}
                        onClick={() => onChange(m)}
                        disabled={disabled}
                    >
                        {m === 'print' ? <Printer size={14} /> : <Palette size={14} />}
                        {nhan(m)}
                    </button>
                ))}
            </div>

            <span className="item-method-hint">
                {t('createOrderForm.methodHint', 'Danh sách sản phẩm bên dưới lọc theo lựa chọn này')}
            </span>
        </div>
    );
};

export default ItemMethodSelect;
