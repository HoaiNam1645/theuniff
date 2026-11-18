import { useEffect, useMemo, useState } from 'react';
import { createPortal } from 'react-dom';
import { useNavigate } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { Check, Copy, FileText, Minus, PackagePlus, Pencil, Plus, Trash2, WalletCards, X } from 'lucide-react';
import VariantPickerModal from '../../components/VariantPickerModal/VariantPickerModal';
import { useToast } from '../../contexts/ToastContext';
import retailSaleService from '../../services/retailSaleService';
import './RetailSale.css';

const newRowId = () => `${Date.now()}-${Math.random().toString(36).slice(2)}`;

const RetailSale = ({ onClose }) => {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const toast = useToast();
  const [customerName, setCustomerName] = useState('');
  const [customerPhone, setCustomerPhone] = useState('');
  const [items, setItems] = useState([]);
  const [pickerOpen, setPickerOpen] = useState(false);
  const [editingId, setEditingId] = useState(null);
  const [submitting, setSubmitting] = useState(false);
  const [confirmingPayment, setConfirmingPayment] = useState(false);
  const [receipt, setReceipt] = useState(null);
  const closeModal = onClose || (() => navigate('/orders'));

  useEffect(() => {
    const previousOverflow = document.body.style.overflow;
    const handleKeyDown = (event) => {
      if (event.key === 'Escape' && !pickerOpen) closeModal();
    };
    document.body.style.overflow = 'hidden';
    window.addEventListener('keydown', handleKeyDown);
    return () => {
      document.body.style.overflow = previousOverflow;
      window.removeEventListener('keydown', handleKeyDown);
    };
  }, [closeModal, pickerOpen]);

  const editingItem = items.find((item) => item.rowId === editingId) || null;
  const total = useMemo(
    () => items.reduce((sum, item) => sum + ((Number(item.quantity) || 0) * (Number(item.unitPrice) || 0)), 0),
    [items]
  );

  const formatMoney = (value) => new Intl.NumberFormat('vi-VN').format(Number(value) || 0);

  const openNewItem = () => {
    setEditingId(null);
    setPickerOpen(true);
  };

  const openEditItem = (rowId) => {
    setEditingId(rowId);
    setPickerOpen(true);
  };

  const handlePicked = (picked) => {
    if (editingId) {
      setItems((current) => current.map((item) => (
        item.rowId === editingId
          ? { ...item, ...picked }
          : item
      )));
    } else {
      setItems((current) => [...current, { ...picked, rowId: newRowId(), unitPrice: '' }]);
    }
    setPickerOpen(false);
    setEditingId(null);
    setReceipt(null);
  };

  const updatePrice = (rowId, value) => {
    const normalized = value === '' ? '' : Math.max(0, Number(value));
    setItems((current) => current.map((item) => (
      item.rowId === rowId ? { ...item, unitPrice: normalized } : item
    )));
    setReceipt(null);
  };

  const updateQuantity = (rowId, adjustment) => {
    setItems((current) => current.map((item) => (
      item.rowId === rowId
        ? { ...item, quantity: Math.max(1, (Number(item.quantity) || 1) + adjustment) }
        : item
    )));
    setReceipt(null);
  };

  const removeItem = (rowId) => {
    setItems((current) => current.filter((item) => item.rowId !== rowId));
    setReceipt(null);
  };

  const resetForm = () => {
    setCustomerName('');
    setCustomerPhone('');
    setItems([]);
    setReceipt(null);
  };

  const submit = async (event) => {
    event.preventDefault();
    if (receipt) return;
    if (!items.length) {
      toast.error(t('retailSale.itemRequired', 'Vui lòng thêm ít nhất một sản phẩm'));
      return;
    }
    if (items.some((item) => item.unitPrice === '' || Number(item.unitPrice) < 0)) {
      toast.error(t('retailSale.priceRequired', 'Vui lòng nhập đơn giá cho tất cả sản phẩm'));
      return;
    }

    setSubmitting(true);
    try {
      const response = await retailSaleService.create({
        customer_name: customerName.trim() || null,
        customer_phone: customerPhone.trim() || null,
        items: items.map((item) => ({
          variant_id: item.variant_id,
          quantity: Number(item.quantity),
          unit_price: Number(item.unitPrice),
        })),
      });
      setReceipt(response.data);
      toast.success(response.message || t('retailSale.created', 'Đã tạo hóa đơn bán lẻ'));
    } catch (error) {
      const errors = error.response?.data?.errors;
      const firstError = errors ? Object.values(errors).flat()[0] : null;
      toast.error(firstError || error.response?.data?.message || t('retailSale.createFailed', 'Không thể tạo hóa đơn'));
    } finally {
      setSubmitting(false);
    }
  };

  const copyLink = async () => {
    if (!receipt?.pdf_url) return;
    await navigator.clipboard.writeText(receipt.pdf_url);
    toast.success(t('retailSale.linkCopied', 'Đã sao chép link PDF'));
  };

  const confirmPayment = async () => {
    if (!receipt || receipt.is_paid || confirmingPayment) return;
    if (!window.confirm(t('retailSale.confirmPaymentPrompt', 'Xác nhận khách đã thanh toán? Kho sẽ được trừ ngay.'))) return;

    setConfirmingPayment(true);
    try {
      const response = await retailSaleService.confirmPayment(receipt.id);
      setReceipt((current) => ({ ...current, ...response.data }));
      toast.success(response.message || t('retailSale.paymentConfirmed', 'Đã xác nhận thanh toán'));
    } catch (error) {
      const errors = error.response?.data?.errors;
      const firstError = errors ? Object.values(errors).flat()[0] : null;
      toast.error(firstError || error.response?.data?.message || t('retailSale.paymentFailed', 'Không thể xác nhận thanh toán'));
    } finally {
      setConfirmingPayment(false);
    }
  };

  return createPortal(
    <>
      <div className="retail-modal-overlay" onMouseDown={(event) => {
        if (event.target === event.currentTarget && !pickerOpen) closeModal();
      }}>
        <div className="retail-modal-shell retail-sale-page" role="dialog" aria-modal="true" aria-labelledby="retail-sale-title">
          <header className="retail-modal-header">
            <div>
              <span>{t('retailSale.button', 'Bán Lẻ')}</span>
              <h2 id="retail-sale-title">{t('retailSale.subtitle', 'Chọn sản phẩm, nhập giá bán và xuất hóa đơn PDF')}</h2>
            </div>
            <button type="button" onClick={closeModal} aria-label={t('common.close', 'Đóng')}>
              <X size={20} />
            </button>
          </header>

          <div className="retail-modal-body">
            <form className="retail-form" onSubmit={submit}>
        <section className="retail-panel customer-panel">
          <div className="retail-section-heading">
            <div>
              <span className="retail-kicker">01</span>
              <h2>{t('retailSale.customer', 'Khách hàng')}</h2>
            </div>
            <span>{t('retailSale.optional', 'Không bắt buộc')}</span>
          </div>
          <div className="retail-customer-grid">
            <div className="form-group">
              <label htmlFor="retail-customer-name">{t('retailSale.customerName', 'Tên khách hàng')}</label>
              <input
                id="retail-customer-name"
                value={customerName}
                onChange={(event) => { setCustomerName(event.target.value); setReceipt(null); }}
                placeholder={t('retailSale.walkInCustomer', 'Để trống sẽ hiển thị Khách lẻ')}
              />
            </div>
            <div className="form-group">
              <label htmlFor="retail-customer-phone">{t('retailSale.customerPhone', 'Số điện thoại')}</label>
              <input
                id="retail-customer-phone"
                value={customerPhone}
                onChange={(event) => { setCustomerPhone(event.target.value); setReceipt(null); }}
                placeholder="0900 000 000"
                inputMode="tel"
              />
            </div>
          </div>
        </section>

        <section className="retail-panel">
          <div className="retail-section-heading">
            <div>
              <span className="retail-kicker">02</span>
              <h2>{t('retailSale.products', 'Sản phẩm bán lẻ')}</h2>
            </div>
            <button type="button" className="btn btn-secondary" onClick={openNewItem}>
              <Plus size={16} /> {t('retailSale.addProduct', 'Thêm sản phẩm')}
            </button>
          </div>

          {!items.length ? (
            <button type="button" className="retail-empty" onClick={openNewItem}>
              <PackagePlus size={34} />
              <strong>{t('retailSale.pickFirstProduct', 'Chọn sản phẩm đầu tiên')}</strong>
              <span>{t('retailSale.pickHint', 'Chọn hình thức, sản phẩm, màu, size và số lượng')}</span>
            </button>
          ) : (
            <div className="retail-items">
              {items.map((item, index) => (
                <article className="retail-item" key={item.rowId}>
                  <div className="retail-item-index">{String(index + 1).padStart(2, '0')}</div>
                  <div className="retail-item-main">
                    <strong>{item.product_name}</strong>
                    <span>{item.color} / {item.size} · {item.variant_id}</span>
                  </div>
                  <div className="retail-quantity">
                    <span>{t('retailSale.quantity', 'Số lượng')}</span>
                    <div className="retail-quantity-control">
                      <button
                        type="button"
                        onClick={() => updateQuantity(item.rowId, -1)}
                        disabled={Number(item.quantity) <= 1}
                        aria-label={t('retailSale.decreaseQuantity', 'Giảm số lượng')}
                      >
                        <Minus size={14} />
                      </button>
                      <strong>{formatMoney(item.quantity)}</strong>
                      <button
                        type="button"
                        onClick={() => updateQuantity(item.rowId, 1)}
                        aria-label={t('retailSale.increaseQuantity', 'Tăng số lượng')}
                      >
                        <Plus size={14} />
                      </button>
                    </div>
                  </div>
                  <label className="retail-price">
                    <span>{t('retailSale.unitPrice', 'Đơn giá')}</span>
                    <div>
                      <input
                        type="number"
                        min="0"
                        step="1"
                        inputMode="numeric"
                        value={item.unitPrice}
                        onChange={(event) => updatePrice(item.rowId, event.target.value)}
                        placeholder="0"
                        required
                      />
                      <b>đ</b>
                    </div>
                  </label>
                  <div className="retail-line-total">
                    <span>{t('retailSale.lineTotal', 'Thành tiền')}</span>
                    <strong>{formatMoney((Number(item.quantity) || 0) * (Number(item.unitPrice) || 0))} đ</strong>
                  </div>
                  <div className="retail-item-actions">
                    <button type="button" onClick={() => openEditItem(item.rowId)} title={t('common.edit', 'Sửa')}>
                      <Pencil size={16} />
                    </button>
                    <button type="button" className="danger" onClick={() => removeItem(item.rowId)} title={t('common.delete', 'Xóa')}>
                      <Trash2 size={16} />
                    </button>
                  </div>
                </article>
              ))}
            </div>
          )}
        </section>

        <section className="retail-checkout">
          <div>
            <span>{t('retailSale.grandTotal', 'Tổng thanh toán')}</span>
            <strong>{formatMoney(total)} đ</strong>
            <small>{t('retailSale.totalFormula', 'Tổng = số lượng × đơn giá của từng sản phẩm')}</small>
          </div>
          <button type="submit" className="btn btn-primary retail-submit" disabled={submitting || !items.length || Boolean(receipt)}>
            {submitting
              ? t('retailSale.creating', 'Đang tạo hóa đơn...')
              : <><FileText size={17} /> {t('retailSale.createInvoice', 'Tạo hóa đơn PDF')}</>}
          </button>
        </section>

        {receipt && (
          <section className="retail-success" aria-live="polite">
            <div className="retail-success-icon"><Check size={22} /></div>
            <div>
              <strong>{t('retailSale.invoiceReady', 'Hóa đơn đã sẵn sàng')}</strong>
              <span>{receipt.receipt_number} · {formatMoney(receipt.total)} đ</span>
            </div>
            {receipt.is_paid ? (
              <span className="retail-paid"><Check size={16} /> {t('retailSale.paid', 'Đã thanh toán')}</span>
            ) : (
              <button type="button" className="btn btn-primary" onClick={confirmPayment} disabled={confirmingPayment}>
                <WalletCards size={16} />
                {confirmingPayment
                  ? t('retailSale.confirmingPayment', 'Đang xác nhận...')
                  : t('retailSale.confirmPayment', 'Xác nhận thanh toán')}
              </button>
            )}
            <a className="btn btn-primary" href={receipt.pdf_url} target="_blank" rel="noreferrer">
              <FileText size={16} /> {t('retailSale.openPdf', 'Mở PDF để in')}
            </a>
            <button type="button" className="btn btn-secondary" onClick={copyLink}>
              <Copy size={16} /> {t('retailSale.copyLink', 'Sao chép link')}
            </button>
            <button type="button" className="retail-new" onClick={resetForm}>
              {t('retailSale.newReceipt', 'Tạo phiếu mới')}
            </button>
          </section>
        )}
            </form>
          </div>
        </div>
      </div>

      <VariantPickerModal
        isOpen={pickerOpen}
        showAllProducts
        onClose={() => { setPickerOpen(false); setEditingId(null); }}
        onConfirm={handlePicked}
        initial={editingItem ? {
          method: editingItem.method,
          productId: editingItem.product_id,
          color: editingItem.color,
          size: editingItem.size,
          quantity: editingItem.quantity,
        } : null}
      />
    </>,
    document.body
  );
};

export default RetailSale;
