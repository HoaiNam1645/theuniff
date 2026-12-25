import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Plus, Trash2 } from 'lucide-react';
import api from '../../config/api';
import { useToast } from '../../contexts/ToastContext';
import FileUploadInput from '../FileUploadInput/FileUploadInput';
import VariantPicker from '../VariantPickerModal/VariantPicker';
import { useEmbFlow } from '../../utils/features';
import FieldErrors from '../FieldErrors/FieldErrors';
import { docLoiApi, tomTatLoi, loiCuaFile, boLoiCuaFile, cuonToiLoiDau, NHAN_VI_TRI } from '../../utils/apiErrors';

/**
 * Them san pham cho don RONG (lan tao truoc bi loi, chua co item) ngay trong
 * form sua don. Gui POST /orders/{id}/add-items — backend dung lai dung luong
 * tao don (cung kiem tra + job tao item / tinh gia / convert PES).
 */
const EMB_POSITIONS = ['front', 'back', 'sleeve_left', 'sleeve_right', 'neck'];
const PRINT_POSITIONS = ['front', 'back'];
const POSITION_LABEL = {
    front: 'Front', back: 'Back', sleeve_left: 'Left Sleeve', sleeve_right: 'Right Sleeve', neck: 'Neck',
};

const fileMoi = () => ({ key: 'front', url: '', url_pes: '', url_emb: '', size: '' });
const itemMoi = () => ({
    variant: null, pick: null, quantity: 1, note: '',
    mockup: '', mockup_back: '', print_files: [fileMoi()],
});

const AddItemsPanel = ({ order, printSizes = [], disabled = false, onDone }) => {
    const { t } = useTranslation();
    const embFlow = useEmbFlow(order);
    const toast = useToast();
    const [items, setItems] = useState([itemMoi()]);
    const [saving, setSaving] = useState(false);
    const [loiTruong, setLoiTruong] = useState({}); // lỗi API theo line_items.i.print_files.j.*

    const sua = (i, patch) => setItems(prev => prev.map((it, k) => (k === i ? { ...it, ...patch } : it)));
    const suaFile = (i, j, patch) => {
        setLoiTruong((cu) => boLoiCuaFile(cu, i, j));
        setItems(prev => prev.map((it, k) => (k !== i ? it : {
            ...it,
            print_files: it.print_files.map((f, m) => (m === j ? { ...f, ...patch } : f)),
        })));
    };

    const kiemTra = () => {
        for (const [i, it] of items.entries()) {
            const so = i + 1;
            if (!it.variant?.variant_id) return `Item ${so}: ${t('addItems.needVariant', 'chọn sản phẩm')}`;
            if (!it.mockup && !it.mockup_back) return `Item ${so}: ${t('addItems.needMockup', 'cần ít nhất 1 mockup')}`;
            if (!it.print_files.length) return `Item ${so}: ${t('addItems.needFile', 'cần ít nhất 1 vị trí thiết kế')}`;
            for (const f of it.print_files) {
                if (!f.url && !f.url_pes && !f.url_emb) {
                    return `Item ${so} (${POSITION_LABEL[f.key] || f.key}): ${t('addItems.needDesign', 'cần file thiết kế')}`;
                }
                if (f.url_pes && !/\.pes(\?|$)/i.test(f.url_pes)) {
                    return `Item ${so} (${POSITION_LABEL[f.key] || f.key}): ${t('addItems.pesOnly', 'ô PES chỉ nhận file .pes')}`;
                }
            }
        }
        return null;
    };

    const gui = async () => {
        const loi = kiemTra();
        if (loi) { toast.error(loi); return; }

        const lineItems = items.map(it => ({
            variant_id: String(it.variant.variant_id),
            method: it.variant.method || 'embroidery',
            product_name: it.variant.full_name || it.variant.product_name || String(it.variant.variant_id),
            quantity: Math.max(1, Number(it.quantity) || 1),
            note: it.note || null,
            mockup: it.mockup || null,
            mockup_back: it.mockup_back || null,
            print_files: it.print_files.map(f => ({
                key: f.key,
                url: f.url || null,
                url_pes: f.url_pes || null,
                url_emb: f.url_emb || null,
                size: f.size || null,
            })),
        }));

        try {
            setSaving(true);
            setLoiTruong({});
            const res = await api.post(`/orders/${order.id}/add-items`, { line_items: lineItems });
            toast.success(res.data?.message || 'Items added');
            onDone?.(res.data?.data);
        } catch (err) {
            // Lỗi validate: gắn dưới đúng ô (vd file EMB không đọc được) + toast "Item 1 · Front: ..."
            const loi = docLoiApi(err);
            setLoiTruong(loi.fieldErrors);
            toast.error(tomTatLoi(loi, (i, j) => {
                const key = j !== null ? items[i]?.print_files?.[j]?.key : null;
                return { item: `Item ${i + 1}`, viTri: key ? (NHAN_VI_TRI[key] || key) : undefined };
            }) || 'Failed to add items');
            if (Object.keys(loi.fieldErrors).length) cuonToiLoiDau();
        } finally {
            setSaving(false);
        }
    };

    return (
        <div className="eom-add-items">
            <div className="eom-add-items-hint">
                {t('addItems.hint', 'Chọn sản phẩm và tải file để tiếp tục xử lý đơn.')}
            </div>

            {items.map((it, i) => {
                const positions = it.variant?.method === 'print' ? PRINT_POSITIONS : EMB_POSITIONS;
                const laPrint = it.variant?.method === 'print';
                return (
                    <div key={i} className="eom-item-card">
                        <div className="eom-item-header">
                            <div className="eom-item-title">
                                <span className="eom-item-number">{i + 1}</span>
                                <div style={{ flex: 1, minWidth: 0 }}>
                                    <VariantPicker
                                        value={it.variant}
                                        pick={it.pick}
                                        disabled={disabled || saving}
                                        onChange={(kq) => sua(i, {
                                            variant: kq,
                                            pick: { productId: kq.product_id, color: kq.color, size: kq.size, method: kq.method },
                                            quantity: kq.quantity || it.quantity,
                                        })}
                                    />
                                </div>
                            </div>
                            <div className="eom-badges">
                                <label style={{ fontSize: 12 }}>Qty</label>
                                <input
                                    className="eom-input-sm"
                                    type="number" min="1" step="1"
                                    style={{ width: 64 }}
                                    value={it.quantity}
                                    onChange={(e) => sua(i, { quantity: e.target.value })}
                                />
                                {items.length > 1 && (
                                    <button className="eom-btn-remove-mini" title={t('addItems.removeItem')}
                                        onClick={() => { setLoiTruong({}); setItems(prev => prev.filter((_, k) => k !== i)); }}>
                                        <Trash2 size={14} />
                                    </button>
                                )}
                            </div>
                        </div>

                        <div className="eom-item-note">
                            <label className="eom-item-note-label">{t('editOrder.itemNote', 'Item note')}</label>
                            <textarea className="eom-item-note-input" rows={2}
                                value={it.note} onChange={(e) => sua(i, { note: e.target.value })} />
                        </div>

                        <div className="eom-item-body-grid">
                            <div className="eom-col-mockups">
                                <h5 className="eom-sub-title">{t('addItems.mockups')}</h5>
                                <div className="eom-form-group">
                                    <label className="eom-mini-label">{t('addItems.front')}</label>
                                    <FileUploadInput value={it.mockup} onChange={(url) => sua(i, { mockup: url })}
                                        type="mockup" placeholder="https://..." orderId={order.id} showPreview={false} />
                                </div>
                                <div className="eom-form-group" style={{ marginTop: 8 }}>
                                    <label className="eom-mini-label">{t('addItems.back')}</label>
                                    <FileUploadInput value={it.mockup_back} onChange={(url) => sua(i, { mockup_back: url })}
                                        type="mockup" placeholder="https://..." orderId={order.id} showPreview={false} />
                                </div>
                            </div>

                            <div className="eom-col-designs">
                                <div className="eom-designs-header-clean">
                                    <h5 className="eom-sub-title">{t('addItems.files')}</h5>
                                    <button className="eom-btn-add-mini"
                                        onClick={() => sua(i, { print_files: [...it.print_files, fileMoi()] })}>
                                        + Add Position
                                    </button>
                                </div>
                                <div className="eom-design-list">
                                    {it.print_files.map((f, j) => (
                                        <div key={j} className="eom-design-card">
                                            <div className="eom-design-header">
                                                <div className="eom-design-header-left">
                                                    <select className="eom-select-sm eom-design-pos-select" value={f.key}
                                                        onChange={(e) => suaFile(i, j, { key: e.target.value })}>
                                                        {positions.map(p => <option key={p} value={p}>{POSITION_LABEL[p]}</option>)}
                                                    </select>
                                                    <select className="eom-select-sm eom-design-pos-select" value={f.size}
                                                        title={t('editOrder.printSize', 'Print Size')}
                                                        onChange={(e) => suaFile(i, j, { size: e.target.value })}>
                                                        <option value="">{t('editOrder.printSizeNone', '— Size —')}</option>
                                                        {printSizes.map(s => <option key={s.value} value={s.value}>{s.label}</option>)}
                                                    </select>
                                                </div>
                                                {it.print_files.length > 1 && (
                                                    <button className="eom-btn-remove-mini" title={t('addItems.removeDesign')}
                                                        onClick={() => { setLoiTruong({}); sua(i, { print_files: it.print_files.filter((_, m) => m !== j) }); }}>
                                                        ×
                                                    </button>
                                                )}
                                            </div>
                                            <div className="eom-design-files">
                                                <div className="eom-file-row">
                                                    <label className="eom-file-label"><span className="eom-file-badge pdf">{laPrint ? 'IMG' : 'PDF'}</span></label>
                                                    <FileUploadInput value={f.url} onChange={(url) => suaFile(i, j, { url })}
                                                        type="design" placeholder={laPrint ? 'Image URL' : 'PDF / image URL'} orderId={order.id} />
                                                </div>
                                                {!laPrint && (
                                                    <>
                                                        {/* Luồng EMB: không dùng file PES nữa */}
                                                        {!embFlow && (
                                                            <div className="eom-file-row">
                                                                <label className="eom-file-label"><span className="eom-file-badge pes">PES</span></label>
                                                                <FileUploadInput value={f.url_pes} onChange={(url) => suaFile(i, j, { url_pes: url })}
                                                                    type="design" placeholder="PES URL (.pes)" accept=".pes" orderId={order.id} />
                                                            </div>
                                                        )}
                                                        <div className="eom-file-row">
                                                            <label className="eom-file-label"><span className="eom-file-badge emb">EMB</span></label>
                                                            <FileUploadInput value={f.url_emb} onChange={(url) => suaFile(i, j, { url_emb: url })}
                                                                type="design" placeholder="EMB URL" accept=".emb" orderId={order.id} />
                                                        </div>
                                                        <FieldErrors errors={loiCuaFile(loiTruong, i, j)} />
                                                    </>
                                                )}
                                            </div>
                                        </div>
                                    ))}
                                </div>
                            </div>
                        </div>
                    </div>
                );
            })}

            <div className="eom-add-items-actions">
                <button className="eom-btn-add-mini" disabled={disabled || saving}
                    onClick={() => setItems(prev => [...prev, itemMoi()])}>
                    <Plus size={12} /> {t('addItems.addAnother', 'Thêm sản phẩm khác')}
                </button>
                <button className="eom-btn-save" disabled={disabled || saving} onClick={gui}>
                    {saving ? t('editOrder.saving', 'Saving...') : t('addItems.submit', 'Thêm sản phẩm & xử lý lại')}
                </button>
            </div>
        </div>
    );
};

export default AddItemsPanel;
