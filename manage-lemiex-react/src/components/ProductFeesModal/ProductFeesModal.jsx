import { useEffect, useMemo, useState } from 'react';
import { createPortal } from 'react-dom';
import { X } from 'lucide-react';
import { useToast } from '../../contexts/ToastContext';
import LoadingSpinner from '../LoadingSpinner/LoadingSpinner';
import productService from '../../services/productService';
import './ProductFeesModal.css';

// Phi theo product x tier. O nao chua khai rieng thi don tinh theo phi cua tier
// (hien mo, nhan "Theo tier"). Bam o de sua ngay ben duoi bang.

const POSITIONS = [
  { value: '', label: 'Mọi mặt' },
  { value: 'front', label: 'Front' },
  { value: 'back', label: 'Back' },
  { value: 'sleeve_left', label: 'Sleeve L' },
  { value: 'sleeve_right', label: 'Sleeve R' },
  { value: 'neck', label: 'Neck' },
];

const keyOf = (tierId, type, emb = '') => `${tierId}|${type}|${emb || ''}`;

const fmtNum = (v) => {
  if (v === null || v === undefined || v === '') return '∞';
  const n = Number(v);
  return n >= 1000 && n % 1000 === 0 ? `${n / 1000}k` : n.toLocaleString('en-US');
};
const fmtMoney = (v) => new Intl.NumberFormat('vi-VN', {
  style: 'currency',
  currency: 'VND',
  maximumFractionDigits: 0,
}).format(Number(v || 0));

const toEditRow = (r) => ({
  position: r.position || '',
  min_value: r.min_value ?? '',
  max_value: r.max_value ?? '',
  amount: r.amount ?? '',
});

const summarize = (cell, type) => {
  if (!cell || cell.rows.length === 0) return type === 'refund' ? 'Không hoàn' : 'Miễn phí';
  if (type === 'no_design') return fmtMoney(cell.rows[0].amount);
  if (cell.rows.every((r) => Number(r.amount) === 0)) return type === 'refund' ? 'Không hoàn' : 'Miễn phí';
  return cell.rows
    .map((r) => {
      const pos = r.position ? `${POSITIONS.find((p) => p.value === r.position)?.label || r.position}: ` : '';
      const range = r.max_value === '' || r.max_value === null
        ? `≥${fmtNum(r.min_value || 0)}`
        : `${fmtNum(r.min_value || 0)}–${fmtNum(r.max_value)}`;
      return `${pos}${range} ${fmtMoney(r.amount)}`;
    })
    .join(' · ');
};

const ProductFeesModal = ({ isOpen, onClose, product }) => {
  const toast = useToast();
  const [loading, setLoading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [tiers, setTiers] = useState([]);
  const [embTypes, setEmbTypes] = useState([]);
  const [cells, setCells] = useState({});
  const [dirty, setDirty] = useState({});
  const [editing, setEditing] = useState(null); // { tierId, type, emb }

  const feeRows = useMemo(() => [
    { type: 'stitch', label: 'Stitch Fee', hint: 'theo số mũi' },
    { type: 'color', label: 'Colors Fee', hint: 'theo số màu' },
    ...embTypes.map((emb) => ({ type: 'embroidery', emb, label: `Embroidery ${emb}`, hint: 'theo số mũi' })),
    { type: 'refund', label: 'Refund Fee', hint: 'hoàn khi ít mũi, 1 mặt' },
    { type: 'no_design', label: 'No Design', hint: 'mỗi sản phẩm' },
  ], [embTypes]);

  const load = async () => {
    if (!product?.id) return;
    setLoading(true);
    try {
      const res = await productService.getProductFees(product.id);
      const data = res?.data || {};
      const own = {};
      (data.fees || []).forEach((f) => {
        const k = keyOf(f.tier_id, f.fee_type, f.embroidery_type);
        (own[k] ||= []).push(toEditRow(f));
      });
      const tierDefault = {};
      (data.tier_fees || []).forEach((f) => {
        const k = keyOf(f.tier_id, f.fee_type, f.embroidery_type);
        (tierDefault[k] ||= []).push(toEditRow(f));
      });
      const next = {};
      const types = ['stitch', 'color', 'refund', 'no_design'];
      (data.tiers || []).forEach((tier) => {
        const all = [...types.map((t) => [t, '']), ...(data.embroidery_types || []).map((e) => ['embroidery', e])];
        all.forEach(([t, e]) => {
          const k = keyOf(tier.tier_id, t, e);
          next[k] = own[k]
            ? { useTier: false, rows: own[k], tierRows: tierDefault[k] || [] }
            : { useTier: true, rows: tierDefault[k] || [], tierRows: tierDefault[k] || [] };
        });
      });
      setTiers(data.tiers || []);
      setEmbTypes(data.embroidery_types || []);
      setCells(next);
      setDirty({});
      setEditing(null);
    } catch (e) {
      toast.error(e?.response?.data?.message || 'Không tải được phí của product');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (isOpen) load();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isOpen, product?.id]);

  if (!isOpen) return null;

  const editKey = editing ? keyOf(editing.tierId, editing.type, editing.emb) : null;
  const editCell = editKey ? cells[editKey] : null;
  const editTier = editing ? tiers.find((t) => t.tier_id === editing.tierId) : null;
  const editLabel = editing ? feeRows.find((r) => r.type === editing.type && (r.emb || '') === (editing.emb || ''))?.label : '';

  const setCell = (k, cell) => {
    setCells((prev) => ({ ...prev, [k]: cell }));
    setDirty((prev) => ({ ...prev, [k]: true }));
  };

  const updateRows = (rows) => setCell(editKey, { ...editCell, useTier: false, rows });
  const changeRow = (i, field, value) =>
    updateRows(editCell.rows.map((r, idx) => (idx === i ? { ...r, [field]: value } : r)));

  const addRange = () => {
    const rows = editCell.rows;
    const last = rows[rows.length - 1];
    const from = last && last.max_value !== '' ? Number(last.max_value) + 1 : 0;
    updateRows([...rows, { position: '', min_value: from, max_value: '', amount: '' }]);
  };

  const setFree = () => {
    const amount0 = { position: '', min_value: 0, max_value: '', amount: 0 };
    updateRows(editing.type === 'no_design' ? [{ ...amount0, min_value: '' }] : [amount0]);
  };

  const useTierFee = () => setCell(editKey, { ...editCell, useTier: true, rows: editCell.tierRows });

  const copyToAllTiers = () => {
    setCells((prev) => {
      const next = { ...prev };
      tiers.forEach((t) => {
        const k = keyOf(t.tier_id, editing.type, editing.emb);
        if (k !== editKey && next[k]) next[k] = { ...next[k], useTier: editCell.useTier, rows: editCell.useTier ? next[k].tierRows : editCell.rows.map((r) => ({ ...r })) };
      });
      return next;
    });
    setDirty((prev) => {
      const next = { ...prev };
      tiers.forEach((t) => { next[keyOf(t.tier_id, editing.type, editing.emb)] = true; });
      return next;
    });
    toast.success(`Đã chép ${editLabel} sang ${tiers.length} tier (chưa lưu)`);
  };

  const save = async () => {
    const payload = Object.keys(dirty).map((k) => {
      const [tierId, type, emb] = k.split('|');
      const c = cells[k];
      return {
        tier_id: Number(tierId),
        fee_type: type,
        embroidery_type: emb || null,
        use_tier: c.useTier,
        rows: c.useTier ? [] : c.rows.map((r) => ({
          position: r.position || null,
          min_value: r.min_value === '' ? null : Number(r.min_value),
          max_value: r.max_value === '' ? null : Number(r.max_value),
          amount: Number(r.amount || 0),
        })),
      };
    });
    if (payload.length === 0) {
      onClose();
      return;
    }
    setSaving(true);
    try {
      await productService.updateProductFees(product.id, payload);
      toast.success('Đã lưu phí. Áp dụng cho đơn tính phí từ bây giờ.');
      await load();
    } catch (e) {
      toast.error(e?.response?.data?.message || 'Lưu phí thất bại');
    } finally {
      setSaving(false);
    }
  };

  const hasRange = editing && editing.type !== 'no_design';
  const hasPosition = editing && (editing.type === 'stitch' || editing.type === 'color');
  const unit = editing?.type === 'color' ? 'màu' : 'mũi';
  const dirtyCount = Object.keys(dirty).length;

  return createPortal(
    <div className="product-fees-overlay" onClick={onClose}>
      <div className="product-fees-modal" onClick={(e) => e.stopPropagation()} role="dialog" aria-modal="true">
        <div className="pf-header">
          <div>
            <h2>Phí theo tier · {product?.name}</h2>
            <p>Ô mờ “Theo tier” là đang dùng phí chung của tier. Bấm ô để đặt phí riêng cho product này.</p>
          </div>
          <button type="button" className="pf-close" onClick={onClose} aria-label="Close"><X size={20} /></button>
        </div>

        <div className="pf-body">
          {loading ? (
            <div className="pf-loading"><LoadingSpinner size="small" /> Đang tải…</div>
          ) : (
            <>
              <div className="pf-table-wrap">
                <table className="pf-table">
                  <thead>
                    <tr>
                      <th className="pf-sticky">Fees</th>
                      {tiers.map((t) => <th key={t.tier_id}>{t.name}</th>)}
                    </tr>
                  </thead>
                  <tbody>
                    {feeRows.map((row) => (
                      <tr key={`${row.type}-${row.emb || ''}`}>
                        <th className="pf-sticky">
                          <span>{row.label}</span>
                          <small>{row.hint}</small>
                        </th>
                        {tiers.map((t) => {
                          const k = keyOf(t.tier_id, row.type, row.emb);
                          const c = cells[k];
                          const active = k === editKey;
                          return (
                            <td key={k}>
                              <button
                                type="button"
                                className={`pf-cell ${c?.useTier ? 'is-tier' : 'is-own'} ${active ? 'is-active' : ''} ${dirty[k] ? 'is-dirty' : ''}`}
                                onClick={() => setEditing(active ? null : { tierId: t.tier_id, type: row.type, emb: row.emb || '' })}
                              >
                                <span>{summarize(c, row.type)}</span>
                                {c?.useTier && <em>Theo tier</em>}
                              </button>
                            </td>
                          );
                        })}
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>

              {editCell && (
                <div className="pf-editor">
                  <div className="pf-editor-head">
                    <strong>{editLabel} · {editTier?.name}</strong>
                    <span>{editCell.useTier ? 'Đang dùng phí của tier' : 'Phí riêng của product'}</span>
                  </div>

                  {editCell.rows.length === 0 && (
                    <div className="pf-empty">
                      {editCell.useTier ? 'Tier chưa khai phí này, nên hiện không thu.' : 'Chưa có dòng nào.'}
                    </div>
                  )}

                  {editCell.rows.map((r, i) => (
                    <div className="pf-row" key={i}>
                      {hasPosition && (
                        <select value={r.position} onChange={(e) => changeRow(i, 'position', e.target.value)} aria-label="Mặt">
                          {POSITIONS.map((p) => <option key={p.value} value={p.value}>{p.label}</option>)}
                        </select>
                      )}
                      {hasRange && (
                        <>
                          <label>Từ
                            <input type="number" min="0" value={r.min_value} onChange={(e) => changeRow(i, 'min_value', e.target.value)} />
                          </label>
                          <label>Đến
                            <input type="number" min="0" placeholder="trở lên" value={r.max_value} onChange={(e) => changeRow(i, 'max_value', e.target.value)} />
                          </label>
                          <span className="pf-unit">{unit}</span>
                        </>
                      )}
                      <label>{editing.type === 'refund' ? 'Tiền hoàn' : 'Mức phí'}
                        <input type="number" min="0" step="0.01" value={r.amount} onChange={(e) => changeRow(i, 'amount', e.target.value)} />
                      </label>
                      {(hasRange || editCell.rows.length > 1) && (
                        <button type="button" className="pf-link danger" onClick={() => updateRows(editCell.rows.filter((_, idx) => idx !== i))}>Xóa</button>
                      )}
                    </div>
                  ))}

                  <div className="pf-editor-actions">
                    {hasRange && <button type="button" className="btn btn-secondary" onClick={addRange}>Thêm khoảng</button>}
                    {editing.type === 'no_design' && editCell.rows.length === 0 && (
                      <button type="button" className="btn btn-secondary" onClick={() => updateRows([{ position: '', min_value: '', max_value: '', amount: '' }])}>Nhập phí</button>
                    )}
                    <button type="button" className="btn btn-secondary" onClick={setFree}>{editing.type === 'refund' ? 'Không hoàn' : 'Miễn phí'}</button>
                    {!editCell.useTier && <button type="button" className="btn btn-secondary" onClick={useTierFee}>Dùng phí tier</button>}
                    <button type="button" className="btn btn-secondary" onClick={copyToAllTiers}>Chép sang mọi tier</button>
                    <button type="button" className="btn btn-primary" onClick={() => setEditing(null)}>Xong</button>
                  </div>
                </div>
              )}
            </>
          )}
        </div>

        <div className="pf-footer">
          <span>{dirtyCount > 0 ? `${dirtyCount} ô chưa lưu` : 'Chỉ áp cho đơn tính phí sau khi lưu.'}</span>
          <div>
            <button type="button" className="btn btn-secondary" onClick={onClose} disabled={saving}>Đóng</button>
            <button type="button" className="btn btn-primary" onClick={save} disabled={saving || loading || dirtyCount === 0}>
              {saving ? 'Đang lưu…' : 'Lưu phí'}
            </button>
          </div>
        </div>
      </div>
    </div>,
    document.body
  );
};

export default ProductFeesModal;
