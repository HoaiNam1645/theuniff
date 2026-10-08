import { useState, useEffect, useCallback, memo } from 'react';
import { useTranslation, Trans } from 'react-i18next';
import { createPortal } from 'react-dom';
import BangChonMau from '../components/BangChonMau/BangChonMau';
import { ChevronDown, CircleDollarSign, Gem, Palette, Pencil, Plus, Sparkles, Trash2, Undo2, X, Zap } from 'lucide-react';
import { useToast } from '../contexts/ToastContext';
import LoadingSpinner from '../components/LoadingSpinner/LoadingSpinner';
import tierService from '../services/tierService';
import productService from '../services/productService';
import './Tiers.css';
import PageHeader from '../components/PageHeader/PageHeader';

const EMBROIDERY_TYPES = [
  { value: 'standard', label: 'Standard' },
  { value: 'metallic', label: 'Metallic' },
  { value: 'glow', label: 'Glow' },
  { value: 'puff', label: 'Puff' },
];

// Memoized Modal Components
const ModalOverlay = memo(({ children, onClose }) => (
  <div className="tier-modal-overlay" onClick={onClose}>{children}</div>
));

const CreateTierModal = memo(({ show, onClose, onSubmit, submitting }) => {
  const { t } = useTranslation();
  const [name, setName] = useState('');

  useEffect(() => {
    if (!show) {
      setName('');
    }
  }, [show]);

  if (!show) return null;

  const handleSubmit = (e) => {
    e.preventDefault();
    onSubmit(name);
  };

  return createPortal(
    <ModalOverlay onClose={onClose}>
      <div className="tier-modal" onClick={(e) => e.stopPropagation()}>
        <div className="tier-modal-header">
          <h3>{t('tiers.modals.create.title', 'Create New Tier')}</h3>
          <button className="modal-close" onClick={onClose} aria-label="Close"><X size={18} /></button>
        </div>
        <form onSubmit={handleSubmit}>
          <div className="tier-modal-body">
            <div className="form-group">
              <label>{t('tiers.modals.create.nameLabel', 'Tier Name')}</label>
              <input
                type="text"
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder={t('tiers.modals.create.namePlaceholder', 'Enter tier name')}
                required
              />
            </div>
          </div>
          <div className="tier-modal-footer">
            <button type="button" className="btn btn-secondary" onClick={onClose}>{t('tiers.modals.common.cancel', 'Cancel')}</button>
            <button type="submit" className="btn btn-primary" disabled={submitting}>
              {submitting ? t('tiers.modals.create.submitting', 'Creating...') : t('tiers.modals.create.submit', 'Create Tier')}
            </button>
          </div>
        </form>
      </div>
    </ModalOverlay>,
    document.body
  );
});

const EditTierModal = memo(({ show, onClose, initialName, onSubmit, submitting }) => {
  const { t } = useTranslation();
  const [name, setName] = useState(initialName || '');

  useEffect(() => { setName(initialName || ''); }, [initialName]);

  if (!show) return null;

  return createPortal(
    <ModalOverlay onClose={onClose}>
      <div className="tier-modal" onClick={(e) => e.stopPropagation()}>
        <div className="tier-modal-header">
          <h3>{t('tiers.modals.edit.title', 'Edit Tier')}</h3>
          <button className="modal-close" onClick={onClose} aria-label="Close"><X size={18} /></button>
        </div>
        <form onSubmit={(e) => { e.preventDefault(); onSubmit(name); }}>
          <div className="tier-modal-body">
            <div className="form-group">
              <label>{t('tiers.modals.edit.nameLabel', 'Tier Name')}</label>
              <input type="text" value={name} onChange={(e) => setName(e.target.value)} placeholder={t('tiers.modals.edit.namePlaceholder', 'Enter tier name')} required />
            </div>
          </div>
          <div className="tier-modal-footer">
            <button type="button" className="btn btn-secondary" onClick={onClose}>{t('tiers.modals.common.cancel', 'Cancel')}</button>
            <button type="submit" className="btn btn-primary" disabled={submitting}>
              {submitting ? t('tiers.modals.edit.submitting', 'Saving...') : t('tiers.modals.edit.submit', 'Save Changes')}
            </button>
          </div>
        </form>
      </div>
    </ModalOverlay>,
    document.body
  );
});

const ExtraFeeModal = memo(({ show, onClose, initialData, isEdit, onSubmit, submitting }) => {
  const { t } = useTranslation();
  const [form, setForm] = useState({ min_stitch: '', max_stitch: '', amount: '' });

  useEffect(() => {
    if (initialData) {
      setForm({ min_stitch: initialData.min_stitch || '', max_stitch: initialData.max_stitch || '', amount: initialData.amount || '' });
    } else {
      setForm({ min_stitch: '', max_stitch: '', amount: '' });
    }
  }, [initialData]);

  if (!show) return null;

  return createPortal(
    <ModalOverlay onClose={onClose}>
      <div className="tier-modal" onClick={(e) => e.stopPropagation()}>
        <div className="tier-modal-header">
          <h3>{isEdit ? t('tiers.modals.extraFee.editTitle', 'Edit Extra Fee') : t('tiers.modals.extraFee.addTitle', 'Add Extra Fee')}</h3>
          <button className="modal-close" onClick={onClose} aria-label="Close"><X size={18} /></button>
        </div>
        <form onSubmit={(e) => { e.preventDefault(); onSubmit(form); }}>
          <div className="tier-modal-body">
            <div className="form-row">
              <div className="form-group">
                <label>{t('tiers.modals.extraFee.minStitch', 'Min Stitch')}</label>
                <input type="number" value={form.min_stitch} onChange={(e) => setForm(f => ({ ...f, min_stitch: e.target.value }))} placeholder={`${t('tiers.modals.common.e_g', 'e.g.')} 5000`} min="0" required />
              </div>
              <div className="form-group">
                <label>{t('tiers.modals.extraFee.maxStitch', 'Max Stitch')}</label>
                <input type="number" value={form.max_stitch} onChange={(e) => setForm(f => ({ ...f, max_stitch: e.target.value }))} placeholder={`${t('tiers.modals.common.e_g', 'e.g.')} 10000`} min="0" required />
              </div>
            </div>
            <div className="form-group">
              <label>{t('tiers.modals.extraFee.amount', 'Amount ($)')}</label>
              <input type="number" step="0.01" value={form.amount} onChange={(e) => setForm(f => ({ ...f, amount: e.target.value }))} placeholder={`${t('tiers.modals.common.e_g', 'e.g.')} 2.50`} min="0" required />
            </div>
          </div>
          <div className="tier-modal-footer">
            <button type="button" className="btn btn-secondary" onClick={onClose}>{t('tiers.modals.common.cancel', 'Cancel')}</button>
            <button type="submit" className="btn btn-primary" disabled={submitting}>
              {submitting ? t('tiers.modals.extraFee.submitting', 'Saving...') : (isEdit ? t('tiers.modals.extraFee.update', 'Update') : t('tiers.modals.extraFee.submit', 'Add'))}
            </button>
          </div>
        </form>
      </div>
    </ModalOverlay>,
    document.body
  );
});

const RefundFeeModal = memo(({ show, onClose, initialData, isEdit, onSubmit, submitting }) => {
  const { t } = useTranslation();
  const [form, setForm] = useState({ stitch: '', amount: '' });

  useEffect(() => {
    if (initialData) {
      setForm({ stitch: initialData.stitch || '', amount: initialData.amount || '' });
    } else {
      setForm({ stitch: '', amount: '' });
    }
  }, [initialData]);

  if (!show) return null;

  return createPortal(
    <ModalOverlay onClose={onClose}>
      <div className="tier-modal" onClick={(e) => e.stopPropagation()}>
        <div className="tier-modal-header">
          <h3>{isEdit ? t('tiers.modals.refundFee.editTitle', 'Edit Refund Fee') : t('tiers.modals.refundFee.addTitle', 'Add Refund Fee')}</h3>
          <button className="modal-close" onClick={onClose} aria-label="Close"><X size={18} /></button>
        </div>
        <form onSubmit={(e) => { e.preventDefault(); onSubmit(form); }}>
          <div className="tier-modal-body">
            <div className="form-group">
              <label>{t('tiers.modals.refundFee.stitchCount', 'Stitch Count')}</label>
              <input type="number" value={form.stitch} onChange={(e) => setForm(f => ({ ...f, stitch: e.target.value }))} placeholder={`${t('tiers.modals.common.e_g', 'e.g.')} 5000`} min="0" required />
            </div>
            <div className="form-group">
              <label>{t('tiers.modals.refundFee.refundAmount', 'Refund Amount ($)')}</label>
              <input type="number" step="0.01" value={form.amount} onChange={(e) => setForm(f => ({ ...f, amount: e.target.value }))} placeholder={`${t('tiers.modals.common.e_g', 'e.g.')} 1.00`} min="0" required />
            </div>
          </div>
          <div className="tier-modal-footer">
            <button type="button" className="btn btn-secondary" onClick={onClose}>{t('tiers.modals.common.cancel', 'Cancel')}</button>
            <button type="submit" className="btn btn-primary" disabled={submitting}>
              {submitting ? t('tiers.modals.refundFee.submitting', 'Saving...') : (isEdit ? t('tiers.modals.refundFee.update', 'Update') : t('tiers.modals.refundFee.submit', 'Add'))}
            </button>
          </div>
        </form>
      </div>
    </ModalOverlay>,
    document.body
  );
});

const EmbroideryFeeModal = memo(({ show, onClose, initialData, isEdit, onSubmit, submitting }) => {
  const { t } = useTranslation();
  const [form, setForm] = useState({ embroidery_type: '', colors: [], min_stitch: '', max_stitch: '', amount: '' });

  useEffect(() => {
    if (initialData) {
      setForm({
        embroidery_type: initialData.embroidery_type || '',
        min_stitch: initialData.min_stitch || '',
        max_stitch: initialData.max_stitch || '',
        amount: initialData.amount || ''
      });
    } else {
      setForm({ embroidery_type: '', colors: [], min_stitch: '', max_stitch: '', amount: '' });
    }
  }, [initialData]);

  if (!show) return null;

  return createPortal(
    <ModalOverlay onClose={onClose}>
      <div className="tier-modal" onClick={(e) => e.stopPropagation()}>
        <div className="tier-modal-header">
          <h3>{isEdit ? t('tiers.modals.embroideryFee.editTitle', 'Edit Embroidery Fee') : t('tiers.modals.embroideryFee.addTitle', 'Add Embroidery Fee')}</h3>
          <button className="modal-close" onClick={onClose} aria-label="Close"><X size={18} /></button>
        </div>
        <form onSubmit={(e) => { e.preventDefault(); onSubmit(form); }}>
          <div className="tier-modal-body">
            <div className="form-group">
              <label>{t('tiers.modals.embroideryFee.type', 'Embroidery Type')}</label>
              <input
                type="text"
                value={form.embroidery_type}
                onChange={(e) => setForm(f => ({ ...f, embroidery_type: e.target.value }))}
                placeholder={`${t('tiers.modals.common.e_g', 'e.g.')} standard, metallic-gold, 3d-puff`}
                required
              />
              <small className="form-hint">{t('tiers.modals.embroideryFee.typeHint', 'Enter type name (e.g. metallic-gold)')}</small>
            </div>
            {/* Mau cua loai theu: danh sach de seller CHON khi tao don —
                gia van tinh theo type, mau chi de hien thi cho xuong. */}
            <div className="form-group">
              <label>{t('tiers.modals.embroideryFee.colors', 'Colors')}</label>
              <BangChonMau
                value={form.colors}
                onChange={(mau) => setForm(f => ({ ...f, colors: mau }))}
              />
              <small className="form-hint">{t('tiers.modals.embroideryFee.colorsHint', 'Pick from the palette; price stays per type')}</small>
            </div>
            <div className="form-row">
              <div className="form-group">
                <label>{t('tiers.modals.embroideryFee.minStitch', 'Min Stitch')}</label>
                <input type="number" value={form.min_stitch} onChange={(e) => setForm(f => ({ ...f, min_stitch: e.target.value }))} placeholder={`${t('tiers.modals.common.e_g', 'e.g.')} 0`} min="0" required />
              </div>
              <div className="form-group">
                <label>{t('tiers.modals.embroideryFee.maxStitch', 'Max Stitch')}</label>
                <input type="number" value={form.max_stitch} onChange={(e) => setForm(f => ({ ...f, max_stitch: e.target.value }))} placeholder={`${t('tiers.modals.common.e_g', 'e.g.')} 10000`} min="0" required />
              </div>
            </div>
            <div className="form-group">
              <label>{t('tiers.modals.embroideryFee.amount', 'Amount ($)')}</label>
              <input type="number" step="0.01" value={form.amount} onChange={(e) => setForm(f => ({ ...f, amount: e.target.value }))} placeholder={`${t('tiers.modals.common.e_g', 'e.g.')} 1.50`} min="0" required />
            </div>
          </div>
          <div className="tier-modal-footer">
            <button type="button" className="btn btn-secondary" onClick={onClose}>{t('tiers.modals.common.cancel', 'Cancel')}</button>
            <button type="submit" className="btn btn-primary" disabled={submitting}>
              {submitting ? t('tiers.modals.embroideryFee.submitting', 'Saving...') : (isEdit ? t('tiers.modals.embroideryFee.update', 'Update') : t('tiers.modals.embroideryFee.submit', 'Add'))}
            </button>
          </div>
        </form>
      </div>
    </ModalOverlay>,
    document.body
  );
});

const PriorityFeeModal = memo(({ show, onClose, initialData, isEdit, onSubmit, submitting }) => {
  const { t } = useTranslation();
  const [form, setForm] = useState({ name: '', display_name: '', description: '', price: '' });

  useEffect(() => {
    if (initialData) {
      setForm({
        name: initialData.name || '',
        display_name: initialData.display_name || '',
        description: initialData.description || '',
        price: initialData.price || ''
      });
    } else {
      setForm({ name: '', display_name: '', description: '', price: '' });
    }
  }, [initialData]);

  if (!show) return null;

  const PRIORITY_NAMES = [
    { value: 'normal', label: t('tiers.modals.priorityFee.normal', 'Normal - Standard processing') },
    { value: 'priority', label: t('tiers.modals.priorityFee.priority', 'Priority - Expedited processing') },
  ];

  return createPortal(
    <ModalOverlay onClose={onClose}>
      <div className="tier-modal" onClick={(e) => e.stopPropagation()}>
        <div className="tier-modal-header">
          <h3>{isEdit ? t('tiers.modals.priorityFee.editTitle', 'Edit Priority Fee') : t('tiers.modals.priorityFee.addTitle', 'Add Priority Fee')}</h3>
          <button className="modal-close" onClick={onClose} aria-label="Close"><X size={18} /></button>
        </div>
        <form onSubmit={(e) => { e.preventDefault(); onSubmit(form); }}>
          <div className="tier-modal-body">
            <div className="form-group">
              <label>{t('tiers.modals.priorityFee.priorityName', 'Priority Name')}</label>
              <select value={form.name} onChange={(e) => {
                const selected = PRIORITY_NAMES.find(p => p.value === e.target.value);
                setForm(f => ({
                  ...f,
                  name: e.target.value,
                  display_name: selected ? (e.target.value === 'normal' ? t('tiers.modals.priorityFee.displayNormal', 'Normal') : t('tiers.modals.priorityFee.displayPriority', 'Priority')) : ''
                }));
              }} required disabled={isEdit}>
                <option value="">{t('tiers.modals.create.selectPlaceholder', '-- Select priority --')}</option>
                {PRIORITY_NAMES.map((p) => (
                  <option key={p.value} value={p.value}>{p.label}</option>
                ))}
              </select>
            </div>
            <div className="form-group">
              <label>{t('tiers.modals.priorityFee.displayName', 'Display Name')}</label>
              <input type="text" value={form.display_name} onChange={(e) => setForm(f => ({ ...f, display_name: e.target.value }))} placeholder={`${t('tiers.modals.common.e_g', 'e.g.')} Normal, Priority`} required />
            </div>
            <div className="form-group">
              <label>{t('tiers.modals.priorityFee.description', 'Description')}</label>
              <input type="text" value={form.description} onChange={(e) => setForm(f => ({ ...f, description: e.target.value }))} placeholder={`${t('tiers.modals.common.e_g', 'e.g.')} Standard processing 3-5 days`} />
            </div>
            <div className="form-group">
              <label>{t('tiers.modals.priorityFee.price', 'Price ($)')}</label>
              <input type="number" step="0.01" value={form.price} onChange={(e) => setForm(f => ({ ...f, price: e.target.value }))} placeholder={`${t('tiers.modals.common.e_g', 'e.g.')} 2.50`} min="0" required />
            </div>
          </div>
          <div className="tier-modal-footer">
            <button type="button" className="btn btn-secondary" onClick={onClose}>{t('tiers.modals.common.cancel', 'Cancel')}</button>
            <button type="submit" className="btn btn-primary" disabled={submitting}>
              {submitting ? t('tiers.modals.extraFee.submitting', 'Saving...') : (isEdit ? t('tiers.modals.extraFee.update', 'Update') : t('tiers.modals.extraFee.submit', 'Add'))}
            </button>
          </div>
        </form>
      </div>
    </ModalOverlay>,
    document.body
  );
});


const PRINT_SIZE_VARIANTS = ['S', 'M', 'L', 'XL', '2XL', '3XL', '4XL', '5XL'];

const PrintSizeModal = memo(({ show, onClose, initialData, isEdit, onSubmit, submitting, products = [] }) => {
  const { t } = useTranslation();
  const [form, setForm] = useState({ product_id: '', size: '', size_variant: '', amount: '' });

  useEffect(() => {
    if (initialData) {
      setForm({
        product_id: initialData.product_id != null ? String(initialData.product_id) : '',
        size: initialData.size || '',
        size_variant: initialData.size_variant || '',
        amount: initialData.amount || '',
      });
    } else {
      setForm({ product_id: '', size: '', size_variant: '', amount: '' });
    }
  }, [initialData]);

  if (!show) return null;

  return createPortal(
    <ModalOverlay onClose={onClose}>
      <div className="tier-modal" onClick={(e) => e.stopPropagation()}>
        <div className="tier-modal-header">
          <h3>{isEdit ? t('tiers.modals.printSize.editTitle', 'Edit Print Size') : t('tiers.modals.printSize.addTitle', 'Add Print Size')}</h3>
          <button className="modal-close" onClick={onClose} aria-label="Close"><X size={18} /></button>
        </div>
        <form onSubmit={(e) => { e.preventDefault(); onSubmit(form); }}>
          <div className="tier-modal-body">
            <div className="form-group">
              <label>{t('tiers.modals.printSize.product', 'Product')}</label>
              <select
                value={form.product_id}
                onChange={(e) => setForm(f => ({ ...f, product_id: e.target.value }))}
              >
                <option value="">{t('tiers.modals.printSize.allProducts', 'All products')}</option>
                {products.map(p => (
                  <option key={p.id} value={p.id}>{p.name}</option>
                ))}
              </select>
              <small className="form-hint">{t('tiers.modals.printSize.productHint', 'Leave "All products" to apply to every product')}</small>
            </div>
            <div className="form-group">
              <label>{t('tiers.modals.printSize.size', 'Size')}</label>
              <input
                type="text"
                value={form.size}
                onChange={(e) => setForm(f => ({ ...f, size: e.target.value }))}
                placeholder={`${t('tiers.modals.common.e_g', 'e.g.')} 4.72 × 4.72 in`}
                required
              />
              <small className="form-hint">{t('tiers.modals.printSize.sizeHint', 'Print dimension label, e.g. "7x7 in" or "8.66 × 2.56 in"')}</small>
            </div>
            <div className="form-group">
              <label>{t('tiers.modals.printSize.sizeVariant', 'Variant Size')}</label>
              <select
                value={form.size_variant}
                onChange={(e) => setForm(f => ({ ...f, size_variant: e.target.value }))}
              >
                <option value="">{t('tiers.modals.printSize.allSizes', 'All sizes')}</option>
                {PRINT_SIZE_VARIANTS.map(s => (
                  <option key={s} value={s}>{s}</option>
                ))}
              </select>
              <small className="form-hint">{t('tiers.modals.printSize.sizeVariantHint', 'Leave "All sizes" to apply to every garment size')}</small>
            </div>
            <div className="form-group">
              <label>{t('tiers.modals.printSize.amount', 'Amount ($)')}</label>
              <input type="number" step="0.01" value={form.amount} onChange={(e) => setForm(f => ({ ...f, amount: e.target.value }))} placeholder={`${t('tiers.modals.common.e_g', 'e.g.')} 1.50`} min="0" required />
            </div>
          </div>
          <div className="tier-modal-footer">
            <button type="button" className="btn btn-secondary" onClick={onClose}>{t('tiers.modals.common.cancel', 'Cancel')}</button>
            <button type="submit" className="btn btn-primary" disabled={submitting}>
              {submitting ? t('tiers.modals.refundFee.submitting', 'Saving...') : (isEdit ? t('tiers.modals.extraFee.update', 'Update') : t('tiers.modals.extraFee.submit', 'Add'))}
            </button>
          </div>
        </form>
      </div>
    </ModalOverlay>,
    document.body
  );
});

// Bulk-rename one khổ thêu label across all its rows in a tier.
const RenamePrintSizeModal = memo(({ show, onClose, initialSize, onSubmit, submitting }) => {
  const { t } = useTranslation();
  const [size, setSize] = useState('');

  useEffect(() => { setSize(initialSize || ''); }, [initialSize]);

  if (!show) return null;

  return createPortal(
    <ModalOverlay onClose={onClose}>
      <div className="tier-modal" onClick={(e) => e.stopPropagation()}>
        <div className="tier-modal-header">
          <h3>{t('tiers.modals.printSize.renameTitle', 'Rename Print Size')}</h3>
          <button className="modal-close" onClick={onClose} aria-label="Close"><X size={18} /></button>
        </div>
        <form onSubmit={(e) => { e.preventDefault(); onSubmit(size); }}>
          <div className="tier-modal-body">
            <div className="form-group">
              <label>{t('tiers.modals.printSize.size', 'Size')}</label>
              <input type="text" value={size} onChange={(e) => setSize(e.target.value)} required autoFocus />
              <small className="form-hint">{t('tiers.modals.printSize.renameHint', 'Renames this print size for every product & variant size in this tier')}</small>
            </div>
          </div>
          <div className="tier-modal-footer">
            <button type="button" className="btn btn-secondary" onClick={onClose}>{t('tiers.modals.common.cancel', 'Cancel')}</button>
            <button type="submit" className="btn btn-primary" disabled={submitting}>
              {submitting ? t('tiers.modals.refundFee.submitting', 'Saving...') : t('tiers.modals.extraFee.update', 'Update')}
            </button>
          </div>
        </form>
      </div>
    </ModalOverlay>,
    document.body
  );
});


const DeleteConfirmModal = memo(({ show, onClose, deleteType, tier, fee, onConfirm, submitting }) => {
  const { t } = useTranslation();
  if (!show) return null;

  const formatNumber = (num) => new Intl.NumberFormat('en-US').format(num || 0);
  const getEmbroideryTypeLabel = (type) => {
    const found = EMBROIDERY_TYPES.find(t => t.value === type);
    return found ? t(`tiers.embroideryTypes.${found.value}`, found.label) : type;
  };

  return createPortal(
    <ModalOverlay onClose={onClose}>
      <div className="tier-modal tier-modal-sm" onClick={(e) => e.stopPropagation()}>
        <div className="tier-modal-header">
          <h3>{t('tiers.modals.delete.title', 'Confirm Delete')}</h3>
          <button className="modal-close" onClick={onClose} aria-label="Close"><X size={18} /></button>
        </div>
        <div className="tier-modal-body">
          <p className="delete-warning">
            {deleteType === 'tier' && (
              <Trans i18nKey="tiers.modals.delete.tierMessage" values={{ name: tier?.name }}>
                Are you sure you want to delete <strong>{tier?.name}</strong>? This will also delete all associated fees.
              </Trans>
            )}
            {deleteType === 'extraFee' && t('tiers.modals.delete.extraFeeMessage', { min: formatNumber(fee?.min_stitch), max: formatNumber(fee?.max_stitch), defaultValue: `Are you sure you want to delete this extra fee (${formatNumber(fee?.min_stitch)} - ${formatNumber(fee?.max_stitch)} stitch)?` })}
            {deleteType === 'refundFee' && t('tiers.modals.delete.refundFeeMessage', { stitch: formatNumber(fee?.stitch), defaultValue: `Are you sure you want to delete this refund fee (${formatNumber(fee?.stitch)} stitch)?` })}
            {deleteType === 'embroideryFee' && t('tiers.modals.delete.embroideryFeeMessage', {
              type: getEmbroideryTypeLabel(fee?.embroidery_type),
              min: formatNumber(fee?.min_stitch),
              max: formatNumber(fee?.max_stitch),
              defaultValue: `Are you sure you want to delete this embroidery fee (${getEmbroideryTypeLabel(fee?.embroidery_type)}: ${formatNumber(fee?.min_stitch)} - ${formatNumber(fee?.max_stitch)} stitch)?`
            })}
            {deleteType === 'priorityFee' && (
              <Trans i18nKey="tiers.modals.delete.priorityFeeMessage" values={{ name: fee?.display_name, price: fee?.price }}>
                Are you sure you want to delete this priority fee (<strong>{fee?.display_name}</strong> - ${fee?.price})?
              </Trans>
            )}
            {deleteType === 'printSize' && t('tiers.modals.delete.printSizeMessage', { size: fee?.size, defaultValue: `Are you sure you want to delete this print size (${fee?.size})?` })}
          </p>
        </div>
        <div className="tier-modal-footer">
          <button type="button" className="btn btn-secondary" onClick={onClose}>{t('tiers.modals.common.cancel', 'Cancel')}</button>
          <button type="button" className="btn btn-danger" onClick={onConfirm} disabled={submitting}>
            {submitting ? t('tiers.modals.delete.submitting', 'Deleting...') : t('tiers.modals.delete.submit', 'Delete')}
          </button>
        </div>
      </div>
    </ModalOverlay>,
    document.body
  );
});

// No Design fee is a single amount per tier — inline editor (no add/edit/delete modal).
const NoDesignFeeSection = memo(({ tier, onSave, saving }) => {
  const { t } = useTranslation();
  // Initialized from the prop on mount. The card content unmounts when collapsed, so re-expanding
  // remounts this with the latest saved amount — no effect-based sync needed.
  const [amount, setAmount] = useState(tier.no_design_fee?.amount ?? '');

  return (
    <div className="fee-section">
      <div className="fee-section-header">
        <h4>{t('tiers.card.sections.noDesignFee.title', 'No Design Fee')}</h4>
      </div>
      <div className="no-design-fee-editor">
        <label>{t('tiers.card.sections.noDesignFee.amount', 'Amount ($) — per no-design side × quantity')}</label>
        <div className="no-design-fee-input-row">
          <input
            type="number"
            step="0.01"
            min="0"
            value={amount}
            onChange={(e) => setAmount(e.target.value)}
            placeholder={`${t('tiers.modals.common.e_g', 'e.g.')} 1.50`}
          />
          <button type="button" className="btn btn-primary" disabled={saving} onClick={() => onSave(amount)}>
            {saving ? t('tiers.modals.refundFee.submitting', 'Saving...') : t('tiers.card.sections.noDesignFee.save', 'Save')}
          </button>
        </div>
        <small className="form-hint">
          {t('tiers.card.sections.noDesignFee.hint', 'Charged for each print file marked no-design, × item quantity. Set 0 to disable.')}
        </small>
      </div>
    </div>
  );
});

// Memoized TierCard Component
const TierCard = memo(({ tier, expanded, onToggle, onEdit, onDelete, onAddExtraFee, onEditExtraFee, onDeleteExtraFee, onAddRefundFee, onEditRefundFee, onDeleteRefundFee, onAddEmbroideryFee, onEditEmbroideryFee, onDeleteEmbroideryFee, onAddPriorityFee, onEditPriorityFee, onDeletePriorityFee, onSaveNoDesignFee, noDesignSaving, onAddPrintSize, onEditPrintSize, onDeletePrintSize, onRenamePrintSizeGroup }) => {
  const { t } = useTranslation();
  const getTierBadgeClass = (tierId) => ({ 0: 'silver', 1: 'gold', 2: 'platinum', 3: 'diamond' }[tierId] || 'silver');

  // Group print sizes: product -> khổ thêu -> size áo (ordered S→5XL, "All" first),
  // preserving first-seen order for products and khổ clusters.
  const groupedPrintSizes = (() => {
    const order = (v) => {
      if (!v) return -1; // "All sizes" (NULL) first
      const i = PRINT_SIZE_VARIANTS.indexOf(v);
      return i === -1 ? 999 : i;
    };
    const byProduct = new Map(); // productKey -> Map(khổ -> rows[])
    for (const row of (tier.print_sizes || [])) {
      const pk = row.product_id == null ? '__all__' : row.product_id;
      if (!byProduct.has(pk)) byProduct.set(pk, new Map());
      const byKho = byProduct.get(pk);
      if (!byKho.has(row.size)) byKho.set(row.size, []);
      byKho.get(row.size).push(row);
    }
    const out = [];
    for (const byKho of byProduct.values()) {
      let firstOfProduct = true;
      for (const rows of byKho.values()) {
        rows.sort((a, b) => order(a.size_variant) - order(b.size_variant));
        let firstOfKho = true;
        for (const row of rows) {
          out.push({ row, firstOfProduct, firstOfKho });
          firstOfProduct = false;
          firstOfKho = false;
        }
      }
    }
    return out;
  })();
  const printSizeProductLabel = (row) => row.product?.name || (row.product_id == null ? t('tiers.card.table.allProducts', 'All products') : `#${row.product_id}`);
  const formatCurrency = (amount) => new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD' }).format(amount || 0);
  const formatNumber = (num) => new Intl.NumberFormat('en-US').format(num || 0);
  const getEmbroideryTypeLabel = (type) => {
    const found = EMBROIDERY_TYPES.find(t => t.value === type);
    return found ? t(`tiers.embroideryTypes.${found.value}`, found.label) : type;
  };

  return (
    <div className={`tier-card ${expanded ? 'expanded' : ''}`}>
      <div className="tier-card-header" onClick={onToggle}>
        <div className="tier-info">
          <span className={`tier-badge ${getTierBadgeClass(tier.tier_id)}`}>
            {t('tiers.card.tierBadge', { id: tier.tier_id, defaultValue: `Tier ${tier.tier_id}` })}
          </span>
          <h3 className="tier-name">{tier.name}</h3>
          <div className="tier-stats">
            <span className="stat"><CircleDollarSign size={16} />{tier.extra_fees?.length || 0} {t('tiers.card.stats.extra', 'Extra')}</span>
            <span className="stat"><Undo2 size={16} />{tier.refund_fees?.length || 0} {t('tiers.card.stats.refund', 'Refund')}</span>
            <span className="stat"><Palette size={16} />{tier.embroidery_fees?.length || 0} {t('tiers.card.stats.embroidery', 'Embroidery')}</span>
            <span className="stat"><Zap size={16} />{tier.priority_fees?.length || 0} {t('tiers.card.stats.priority', 'Priority')}</span>
            {tier.no_design_fee && Number(tier.no_design_fee.amount) > 0 && (
              <span className="stat"><Sparkles size={16} />{formatCurrency(tier.no_design_fee.amount)} {t('tiers.card.stats.noDesign', 'No Design')}</span>
            )}
          </div>
        </div>
        <div className="tier-actions">
          <button className="btn-icon btn-edit" onClick={(e) => { e.stopPropagation(); onEdit(); }} title={t('tiers.card.actions.edit', 'Edit Tier')}>
            <Pencil size={16} />
          </button>
          <button className="btn-icon btn-delete" onClick={(e) => { e.stopPropagation(); onDelete(); }} title={t('tiers.card.actions.delete', 'Delete Tier')}>
            <Trash2 size={16} />
          </button>
          <ChevronDown className="expand-icon" size={20} />
        </div>
      </div>
      {expanded && (
        <div className="tier-card-content">
          {/* Extra Fees */}
          <div className="fee-section">
            <div className="fee-section-header">
              <h4>{t('tiers.card.sections.stitchFees.title', 'Stitch Fees')}</h4>
              <button className="btn-add-fee" onClick={onAddExtraFee}>{t('tiers.card.sections.stitchFees.add', '+ Add Extra Fee')}</button>
            </div>
            {tier.extra_fees?.length > 0 ? (
              <table className="fee-table">
                <thead><tr><th>{t('tiers.card.table.minStitch', 'Min Stitch')}</th><th>{t('tiers.card.table.maxStitch', 'Max Stitch')}</th><th>{t('tiers.card.table.amount', 'Amount')}</th><th>{t('tiers.card.table.actions', 'Actions')}</th></tr></thead>
                <tbody>
                  {tier.extra_fees.map((fee) => (
                    <tr key={fee.id}>
                      <td>{formatNumber(fee.min_stitch)}</td>
                      <td>{formatNumber(fee.max_stitch)}</td>
                      <td className="amount">{formatCurrency(fee.amount)}</td>
                      <td className="actions">
                        <button className="btn-table-action edit" onClick={() => onEditExtraFee(fee)}>{t('tiers.card.table.edit', 'Edit')}</button>
                        <button className="btn-table-action delete" onClick={() => onDeleteExtraFee(fee)}>{t('tiers.card.table.delete', 'Delete')}</button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            ) : <p className="no-data">{t('tiers.card.sections.stitchFees.empty', 'No extra fees configured')}</p>}
          </div>

          {/* Refund Fees */}
          <div className="fee-section">
            <div className="fee-section-header">
              <h4>{t('tiers.card.sections.refundFees.title', 'Refund Fees')}</h4>
              <button className="btn-add-fee" onClick={onAddRefundFee}>{t('tiers.card.sections.refundFees.add', '+ Add Refund Fee')}</button>
            </div>
            {tier.refund_fees?.length > 0 ? (
              <table className="fee-table">
                <thead><tr><th>{t('tiers.card.table.stitchCount', 'Stitch Count')}</th><th>{t('tiers.card.table.refundAmount', 'Refund Amount')}</th><th>{t('tiers.card.table.actions', 'Actions')}</th></tr></thead>
                <tbody>
                  {tier.refund_fees.map((fee) => (
                    <tr key={fee.id}>
                      <td>{formatNumber(fee.stitch)}</td>
                      <td className="amount">{formatCurrency(fee.amount)}</td>
                      <td className="actions">
                        <button className="btn-table-action edit" onClick={() => onEditRefundFee(fee)}>{t('tiers.card.table.edit', 'Edit')}</button>
                        <button className="btn-table-action delete" onClick={() => onDeleteRefundFee(fee)}>{t('tiers.card.table.delete', 'Delete')}</button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            ) : <p className="no-data">{t('tiers.card.sections.refundFees.empty', 'No refund fees configured')}</p>}
          </div>

          {/* Embroidery Fees */}
          <div className="fee-section">
            <div className="fee-section-header">
              <h4>{t('tiers.card.sections.embroideryFees.title', 'Embroidery Fees')}</h4>
              <button className="btn-add-fee" onClick={onAddEmbroideryFee}>{t('tiers.card.sections.embroideryFees.add', '+ Add Embroidery Fee')}</button>
            </div>
            {tier.embroidery_fees?.length > 0 ? (
              <table className="fee-table">
                <thead><tr><th>{t('tiers.card.table.type', 'Type')}</th><th>{t('tiers.card.table.colors', 'Colors')}</th><th>{t('tiers.card.table.minStitch', 'Min Stitch')}</th><th>{t('tiers.card.table.maxStitch', 'Max Stitch')}</th><th>{t('tiers.card.table.amount', 'Amount')}</th><th>{t('tiers.card.table.actions', 'Actions')}</th></tr></thead>
                <tbody>
                  {tier.embroidery_fees.map((fee) => (
                    <tr key={fee.id}>
                      <td>{getEmbroideryTypeLabel(fee.embroidery_type)}</td>
                      <td>{Array.isArray(fee.colors) && fee.colors.length ? fee.colors.join(', ') : '—'}</td>
                      <td>{formatNumber(fee.min_stitch)}</td>
                      <td>{formatNumber(fee.max_stitch)}</td>
                      <td className="amount">{formatCurrency(fee.amount)}</td>
                      <td className="actions">
                        <button className="btn-table-action edit" onClick={() => onEditEmbroideryFee(fee)}>{t('tiers.card.table.edit', 'Edit')}</button>
                        <button className="btn-table-action delete" onClick={() => onDeleteEmbroideryFee(fee)}>{t('tiers.card.table.delete', 'Delete')}</button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            ) : <p className="no-data">{t('tiers.card.sections.embroideryFees.empty', 'No embroidery fees configured')}</p>}
          </div>

          {/* Priority Fees */}
          <div className="fee-section">
            <div className="fee-section-header">
              <h4>{t('tiers.card.sections.priorityFees.title', 'Fulfillment Priority Fees')}</h4>
              <button className="btn-add-fee" onClick={onAddPriorityFee}>{t('tiers.card.sections.priorityFees.add', '+ Add Priority Fee')}</button>
            </div>
            {tier.priority_fees?.length > 0 ? (
              <table className="fee-table">
                <thead><tr><th>{t('tiers.card.table.priorityName', 'Priority Name')}</th><th>{t('tiers.card.table.displayName', 'Display Name')}</th><th>{t('tiers.card.table.description', 'Description')}</th><th>{t('tiers.card.table.price', 'Price')}</th><th>{t('tiers.card.table.actions', 'Actions')}</th></tr></thead>
                <tbody>
                  {tier.priority_fees.map((fee) => (
                    <tr key={fee.id}>
                      <td>{fee.name}</td>
                      <td><strong>{fee.display_name}</strong></td>
                      <td style={{ fontSize: '13px', color: '#6b7280' }}>{fee.description || '-'}</td>
                      <td className="amount">{formatCurrency(fee.price)}</td>
                      <td className="actions">
                        <button className="btn-table-action edit" onClick={() => onEditPriorityFee(fee)}>{t('tiers.card.table.edit', 'Edit')}</button>
                        <button className="btn-table-action delete" onClick={() => onDeletePriorityFee(fee)}>{t('tiers.card.table.delete', 'Delete')}</button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            ) : <p className="no-data">{t('tiers.card.sections.priorityFees.empty', 'No priority fees configured. Add Normal ($0) and Priority fees.')}</p>}
          </div>

          {/* No Design Fee (single amount per tier) */}
          <NoDesignFeeSection tier={tier} onSave={onSaveNoDesignFee} saving={noDesignSaving} />

          {/* Print Size prices */}
          <div className="fee-section">
            <div className="fee-section-header">
              <h4>{t('tiers.card.sections.printSizes.title', 'Print Sizes')}</h4>
              <button className="btn-add-fee" onClick={onAddPrintSize}>{t('tiers.card.sections.printSizes.add', '+ Add Print Size')}</button>
            </div>
            {tier.print_sizes?.length > 0 ? (
              <table className="fee-table">
                <thead><tr><th>{t('tiers.card.table.product', 'Product')}</th><th>{t('tiers.card.table.size', 'Size')}</th><th>{t('tiers.card.table.sizeVariant', 'Variant Size')}</th><th>{t('tiers.card.table.amount', 'Amount')}</th><th>{t('tiers.card.table.actions', 'Actions')}</th></tr></thead>
                <tbody>
                  {groupedPrintSizes.map(({ row, firstOfProduct, firstOfKho }) => (
                    <tr key={row.id} className={firstOfProduct ? 'print-size-group-start' : ''} style={firstOfProduct ? { borderTop: '2px solid var(--border-color, #e5e7eb)' } : undefined}>
                      <td style={{ fontWeight: firstOfProduct ? 600 : 400 }}>{firstOfProduct ? printSizeProductLabel(row) : ''}</td>
                      <td style={{ fontWeight: firstOfKho ? 500 : 400 }}>
                        {firstOfKho && (
                          <span style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}>
                            {row.size}
                            <button
                              type="button"
                              className="btn-icon-edit"
                              title={t('tiers.card.table.renameKho', 'Rename this print size')}
                              onClick={() => onRenamePrintSizeGroup(row.size)}
                              style={{ background: 'none', border: 'none', cursor: 'pointer', padding: 2, color: '#6366f1', display: 'inline-flex' }}
                            >
                              <Pencil size={16} />
                            </button>
                          </span>
                        )}
                      </td>
                      <td>{row.size_variant || t('tiers.card.table.allSizes', 'All')}</td>
                      <td className="amount">{formatCurrency(row.amount)}</td>
                      <td className="actions">
                        <button className="btn-table-action edit" onClick={() => onEditPrintSize(row)}>{t('tiers.card.table.edit', 'Edit')}</button>
                        <button className="btn-table-action delete" onClick={() => onDeletePrintSize(row)}>{t('tiers.card.table.delete', 'Delete')}</button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            ) : <p className="no-data">{t('tiers.card.sections.printSizes.empty', 'No print sizes configured')}</p>}
          </div>
        </div>
      )}
    </div>
  );
});

// Main Component
const Tiers = () => {
  const { t } = useTranslation();
  const toast = useToast();
  const [tiers, setTiers] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [submitting, setSubmitting] = useState(false);
  const [expandedTiers, setExpandedTiers] = useState({});
  const [noDesignSavingId, setNoDesignSavingId] = useState(null); // tier.id whose no-design fee is saving
  const [products, setProducts] = useState([]); // for the print-size product dropdown

  // Fulfillment Priorities state
  const [fulfillmentPriorities, setFulfillmentPriorities] = useState([]);
  const [priorityTiers, setPriorityTiers] = useState({});
  const [priorityEditing, setPriorityEditing] = useState({});
  const [prioritySubmitting, setPrioritySubmitting] = useState(false);

  // Modal states
  const [modalState, setModalState] = useState({
    create: false,
    edit: false,
    extraFee: false,
    refundFee: false,
    embroideryFee: false,
    priorityFee: false,
    printSize: false,
    renameKho: false,
    delete: false
  });
  const [selectedTier, setSelectedTier] = useState(null);
  const [selectedFee, setSelectedFee] = useState(null);
  const [deleteType, setDeleteType] = useState(null);
  const [renameKhoSize, setRenameKhoSize] = useState(''); // current khổ thêu label being renamed

  const fetchTiers = useCallback(async () => {
    try {
      setLoading(true);
      const response = await tierService.getTiers();
      if (response.success) {
        setTiers(response.data.tiers || []);
      }
    } catch (err) {
      setError(err.response?.data?.message || t('tiers.messages.loadingFailed', 'Failed to load tiers'));
    } finally {
      setLoading(false);
    }
  }, [t]);

  const fetchFulfillmentPriorities = useCallback(async () => {
    try {
      const response = await tierService.getFulfillmentPriorities();
      if (response.status) {
        setFulfillmentPriorities(response.data.priorities || []);
        setPriorityTiers(response.data.tiers || {});
        // Initialize editing state with current prices
        const editState = {};
        (response.data.priorities || []).forEach(p => {
          editState[p.name] = { ...p.prices };
        });
        setPriorityEditing(editState);
      }
    } catch (err) {
      console.error('Failed to load fulfillment priorities:', err);
    }
  }, []);

  const fetchProducts = useCallback(async () => {
    try {
      const response = await productService.getProducts();
      const list = response?.data?.products || response?.data || [];
      setProducts(Array.isArray(list) ? list : []);
    } catch (err) {
      console.error('Failed to load products:', err);
    }
  }, []);

  useEffect(() => {
    fetchTiers();
    fetchFulfillmentPriorities();
    fetchProducts();
  }, [fetchTiers, fetchFulfillmentPriorities, fetchProducts]);

  const closeAllModals = useCallback(() => {
    setModalState({ create: false, edit: false, extraFee: false, refundFee: false, embroideryFee: false, priorityFee: false, printSize: false, renameKho: false, delete: false });
    setSelectedFee(null);
  }, []);

  // Optimistic update helpers
  const updateTierInState = useCallback((tierId, updater) => {
    setTiers(prev => prev.map(t => t.id === tierId ? updater(t) : t));
  }, []);

  const handleCreateTier = useCallback(async (name) => {
    if (!name?.trim()) { toast.error(t('tiers.messages.enterDetails', 'Please enter tier name')); return; }
    try {
      setSubmitting(true);
      const response = await tierService.createTier(name.trim());
      if (response.success) {
        const newTier = response.data;
        setTiers(prev => [...prev, { ...newTier, extra_fees: [], refund_fees: [], embroidery_fees: [], priority_fees: [], print_sizes: [] }].sort((a, b) => a.tier_id - b.tier_id));
        toast.success(t('tiers.messages.createSuccess', 'Tier created successfully'));
        closeAllModals();
      }
    } catch (err) {
      toast.error(err.response?.data?.message || t('tiers.messages.createFailed', 'Failed to create tier'));
    } finally {
      setSubmitting(false);
    }
  }, [toast, closeAllModals, t]);

  const handleUpdateTier = useCallback(async (name) => {
    if (!name.trim()) { toast.error(t('tiers.messages.enterDetails', 'Please enter tier name')); return; }
    try {
      setSubmitting(true);
      const response = await tierService.updateTier(selectedTier.id, name);
      if (response.success) {
        // Optimistic: Update tier name in state
        updateTierInState(selectedTier.id, t => ({ ...t, name }));
        toast.success(t('tiers.messages.updateSuccess', 'Tier updated successfully'));
        closeAllModals();
      }
    } catch (err) {
      toast.error(err.response?.data?.message || t('tiers.messages.updateFailed', 'Failed to update tier'));
    } finally {
      setSubmitting(false);
    }
  }, [selectedTier, toast, closeAllModals, updateTierInState, t]);

  const handleSaveExtraFee = useCallback(async (form) => {
    if (!form.min_stitch || !form.max_stitch || !form.amount) { toast.error(t('tiers.messages.fillFields', 'Please fill all fields')); return; }
    try {
      setSubmitting(true);
      const data = { min_stitch: parseInt(form.min_stitch), max_stitch: parseInt(form.max_stitch), amount: parseFloat(form.amount) };
      const response = selectedFee
        ? await tierService.updateExtraFee(selectedTier.tier_id, selectedFee.id, data)
        : await tierService.addExtraFee(selectedTier.tier_id, data);
      if (response.success) {
        const newFee = response.data;
        updateTierInState(selectedTier.id, t => ({
          ...t,
          extra_fees: selectedFee
            ? t.extra_fees.map(f => f.id === selectedFee.id ? newFee : f)
            : [...(t.extra_fees || []), newFee]
        }));
        toast.success(t('tiers.messages.extraFeeSuccess', { action: selectedFee ? t('tiers.messages.updated') : t('tiers.messages.added') }));
        closeAllModals();
      }
    } catch (err) {
      toast.error(err.response?.data?.message || t('tiers.messages.extraFeeFailed', 'Failed to save extra fee'));
    } finally {
      setSubmitting(false);
    }
  }, [selectedTier, selectedFee, toast, closeAllModals, updateTierInState, t]);

  const handleSaveRefundFee = useCallback(async (form) => {
    if (!form.stitch || !form.amount) { toast.error(t('tiers.messages.fillFields', 'Please fill all fields')); return; }
    try {
      setSubmitting(true);
      const data = { stitch: parseInt(form.stitch), amount: parseFloat(form.amount) };
      const response = selectedFee
        ? await tierService.updateRefundFee(selectedTier.tier_id, selectedFee.id, data)
        : await tierService.addRefundFee(selectedTier.tier_id, data);
      if (response.success) {
        const newFee = response.data;
        updateTierInState(selectedTier.id, t => ({
          ...t,
          refund_fees: selectedFee
            ? t.refund_fees.map(f => f.id === selectedFee.id ? newFee : f)
            : [...(t.refund_fees || []), newFee]
        }));
        toast.success(t('tiers.messages.refundFeeSuccess', { action: selectedFee ? t('tiers.messages.updated') : t('tiers.messages.added') }));
        closeAllModals();
      }
    } catch (err) {
      toast.error(err.response?.data?.message || t('tiers.messages.refundFeeFailed', 'Failed to save refund fee'));
    } finally {
      setSubmitting(false);
    }
  }, [selectedTier, selectedFee, toast, closeAllModals, updateTierInState, t]);

  const handleSaveEmbroideryFee = useCallback(async (form) => {
    if (!form.embroidery_type || !form.min_stitch || !form.max_stitch || !form.amount) { toast.error(t('tiers.messages.fillFields', 'Please fill all fields')); return; }
    try {
      setSubmitting(true);
      const data = { embroidery_type: form.embroidery_type, colors: Array.isArray(form.colors) ? form.colors : [], min_stitch: parseInt(form.min_stitch), max_stitch: parseInt(form.max_stitch), amount: parseFloat(form.amount) };
      const response = selectedFee
        ? await tierService.updateEmbroideryFee(selectedTier.tier_id, selectedFee.id, data)
        : await tierService.addEmbroideryFee(selectedTier.tier_id, data);
      if (response.success) {
        const newFee = response.data;
        updateTierInState(selectedTier.id, t => ({
          ...t,
          embroidery_fees: selectedFee
            ? t.embroidery_fees.map(f => f.id === selectedFee.id ? newFee : f)
            : [...(t.embroidery_fees || []), newFee]
        }));
        toast.success(t('tiers.messages.embroideryFeeSuccess', { action: selectedFee ? t('tiers.messages.updated') : t('tiers.messages.added') }));
        closeAllModals();
      }
    } catch (err) {
      toast.error(err.response?.data?.message || t('tiers.messages.embroideryFeeFailed', 'Failed to save embroidery fee'));
    } finally {
      setSubmitting(false);
    }
  }, [selectedTier, selectedFee, toast, closeAllModals, updateTierInState, t]);

  const handleSavePrintSize = useCallback(async (form) => {
    if (!form.size || form.amount === '') { toast.error(t('tiers.messages.fillFields', 'Please fill all fields')); return; }
    try {
      setSubmitting(true);
      const data = { product_id: form.product_id ? parseInt(form.product_id, 10) : null, size: form.size.trim(), size_variant: form.size_variant || null, amount: parseFloat(form.amount) };
      const response = selectedFee
        ? await tierService.updatePrintSize(selectedTier.tier_id, selectedFee.id, data)
        : await tierService.addPrintSize(selectedTier.tier_id, data);
      if (response.success) {
        const newRow = response.data;
        updateTierInState(selectedTier.id, t => ({
          ...t,
          print_sizes: selectedFee
            ? (t.print_sizes || []).map(f => f.id === selectedFee.id ? newRow : f)
            : [...(t.print_sizes || []), newRow]
        }));
        toast.success(t('tiers.messages.printSizeSuccess', { action: selectedFee ? t('tiers.messages.updated') : t('tiers.messages.added'), defaultValue: 'Print size saved' }));
        closeAllModals();
      }
    } catch (err) {
      toast.error(err.response?.data?.message || t('tiers.messages.printSizeFailed', 'Failed to save print size'));
    } finally {
      setSubmitting(false);
    }
  }, [selectedTier, selectedFee, toast, closeAllModals, updateTierInState, t]);

  const handleSaveRenamePrintSize = useCallback(async (newSize) => {
    const trimmed = (newSize || '').trim();
    if (!trimmed) { toast.error(t('tiers.messages.fillFields', 'Please fill all fields')); return; }
    if (trimmed === renameKhoSize) { closeAllModals(); return; }
    try {
      setSubmitting(true);
      const response = await tierService.renamePrintSizeGroup(selectedTier.tier_id, { old_size: renameKhoSize, new_size: trimmed });
      if (response.success) {
        const merged = response.data?.merged || 0;
        if (merged > 0) {
          // Some rows were merged into an existing label (deleted) -> refetch for accurate state.
          await fetchTiers();
          toast.success(t('tiers.messages.printSizeMerged', { merged, defaultValue: `Renamed; ${merged} duplicate(s) merged` }));
        } else {
          updateTierInState(selectedTier.id, tr => ({
            ...tr,
            print_sizes: (tr.print_sizes || []).map(r => r.size === renameKhoSize ? { ...r, size: trimmed } : r)
          }));
          toast.success(t('tiers.messages.printSizeRenamed', 'Print size renamed'));
        }
        closeAllModals();
      }
    } catch (err) {
      toast.error(err.response?.data?.message || t('tiers.messages.printSizeFailed', 'Failed to rename print size'));
    } finally {
      setSubmitting(false);
    }
  }, [selectedTier, renameKhoSize, toast, closeAllModals, updateTierInState, fetchTiers, t]);

  const handleSavePriorityFee = useCallback(async (form) => {
    if (!form.name || !form.display_name || form.price === '') { toast.error(t('tiers.messages.fillFields', 'Please fill all required fields')); return; }
    try {
      setSubmitting(true);
      const data = {
        name: form.name,
        display_name: form.display_name,
        description: form.description || null,
        price: parseFloat(form.price)
      };
      const response = selectedFee
        ? await tierService.updatePriorityFee(selectedTier.tier_id, selectedFee.id, data)
        : await tierService.addPriorityFee(selectedTier.tier_id, data);
      if (response.success) {
        const newFee = response.data;
        updateTierInState(selectedTier.id, t => ({
          ...t,
          priority_fees: selectedFee
            ? (t.priority_fees || []).map(f => f.id === selectedFee.id ? newFee : f)
            : [...(t.priority_fees || []), newFee]
        }));
        toast.success(t('tiers.messages.priorityFeeSuccess', { action: selectedFee ? t('tiers.messages.updated') : t('tiers.messages.added') }));
        closeAllModals();
      }
    } catch (err) {
      toast.error(err.response?.data?.message || t('tiers.messages.priorityFeeFailed', 'Failed to save priority fee'));
    } finally {
      setSubmitting(false);
    }
  }, [selectedTier, selectedFee, toast, closeAllModals, updateTierInState, t]);

  const handleSaveNoDesignFee = useCallback(async (tier, amount) => {
    const value = parseFloat(amount);
    if (amount === '' || amount === null || Number.isNaN(value) || value < 0) {
      toast.error(t('tiers.messages.fillFields', 'Please enter a valid amount'));
      return;
    }
    try {
      setNoDesignSavingId(tier.id);
      const response = await tierService.setNoDesignFee(tier.tier_id, value);
      if (response.success) {
        updateTierInState(tier.id, tt => ({ ...tt, no_design_fee: response.data }));
        toast.success(t('tiers.messages.noDesignFeeSuccess', 'No Design fee saved'));
      }
    } catch (err) {
      toast.error(err.response?.data?.message || t('tiers.messages.noDesignFeeFailed', 'Failed to save no-design fee'));
    } finally {
      setNoDesignSavingId(null);
    }
  }, [toast, updateTierInState, t]);

  const handleDelete = useCallback(async () => {
    try {
      setSubmitting(true);
      let response;
      if (deleteType === 'tier') {
        response = await tierService.deleteTier(selectedTier.id);
        if (response?.success) {
          setTiers(prev => prev.filter(t => t.id !== selectedTier.id));
        }
      } else if (deleteType === 'extraFee') {
        response = await tierService.deleteExtraFee(selectedTier.tier_id, selectedFee.id);
        if (response?.success) {
          updateTierInState(selectedTier.id, t => ({
            ...t,
            extra_fees: t.extra_fees.filter(f => f.id !== selectedFee.id)
          }));
        }
      } else if (deleteType === 'refundFee') {
        response = await tierService.deleteRefundFee(selectedTier.tier_id, selectedFee.id);
        if (response?.success) {
          updateTierInState(selectedTier.id, t => ({
            ...t,
            refund_fees: t.refund_fees.filter(f => f.id !== selectedFee.id)
          }));
        }
      } else if (deleteType === 'embroideryFee') {
        response = await tierService.deleteEmbroideryFee(selectedTier.tier_id, selectedFee.id);
        if (response?.success) {
          updateTierInState(selectedTier.id, t => ({
            ...t,
            embroidery_fees: t.embroidery_fees.filter(f => f.id !== selectedFee.id)
          }));
        }
      } else if (deleteType === 'priorityFee') {
        response = await tierService.deletePriorityFee(selectedTier.tier_id, selectedFee.id);
        if (response?.success) {
          updateTierInState(selectedTier.id, t => ({
            ...t,
            priority_fees: (t.priority_fees || []).filter(f => f.id !== selectedFee.id)
          }));
        }
      } else if (deleteType === 'printSize') {
        response = await tierService.deletePrintSize(selectedTier.tier_id, selectedFee.id);
        if (response?.success) {
          updateTierInState(selectedTier.id, t => ({
            ...t,
            print_sizes: (t.print_sizes || []).filter(f => f.id !== selectedFee.id)
          }));
        }
      }
      if (response?.success) {
        toast.success(t('tiers.messages.deleteSuccess', 'Deleted successfully'));
        closeAllModals();
        setSelectedTier(null);
      }
    } catch (err) {
      toast.error(err.response?.data?.message || t('tiers.messages.deleteFailed', 'Failed to delete'));
    } finally {
      setSubmitting(false);
    }
  }, [deleteType, selectedTier, selectedFee, toast, closeAllModals, updateTierInState, t]);

  const toggleTierExpand = useCallback((tierId) => {
    setExpandedTiers(prev => ({ ...prev, [tierId]: !prev[tierId] }));
  }, []);

  // Fulfillment Priority handlers
  const handlePriorityPriceChange = useCallback((priorityName, tierId, value) => {
    setPriorityEditing(prev => ({
      ...prev,
      [priorityName]: {
        ...prev[priorityName],
        [tierId]: value
      }
    }));
  }, []);

  const handleSavePriorities = useCallback(async () => {
    try {
      setPrioritySubmitting(true);
      const priorities = [];
      Object.entries(priorityEditing).forEach(([name, prices]) => {
        Object.entries(prices).forEach(([tierId, price]) => {
          priorities.push({
            name,
            tier_id: parseInt(tierId),
            price: parseFloat(price) || 0,
            display_name: name === 'normal' ? 'Normal' : 'Priority'
          });
        });
      });

      const response = await tierService.updateFulfillmentPriorities(priorities);
      if (response.status) {
        toast.success(t('tiers.messages.priorityUpdateSuccess', 'Fulfillment priorities updated successfully'));
        fetchFulfillmentPriorities();
      }
    } catch (err) {
      toast.error(err.response?.data?.message || t('tiers.messages.priorityUpdateFailed', 'Failed to update priorities'));
    } finally {
      setPrioritySubmitting(false);
    }
  }, [priorityEditing, toast, fetchFulfillmentPriorities, t]);

  const formatCurrency = (amount) => new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD' }).format(amount || 0);

  return (
    <div className="tiers-container">
      <PageHeader
        title={t('tiers.title', 'Pricing Tiers')}
        subtitle={tiers.length > 0 ? t('tiers.subtitle.configured', { count: tiers.length, defaultValue: `${tiers.length} tiers configured` }) : t('tiers.subtitle.default', 'Manage pricing tiers and fees')}
      >
        <button className="btn-add-tier" onClick={() => setModalState(s => ({ ...s, create: true }))}>
          <Plus size={16} />
          {t('tiers.addNew', 'Add New Tier')}
        </button>
      </PageHeader>

      {error && <div className="alert alert-error"><strong>Error:</strong> {error}</div>}

      {loading ? (
        <div className="loading-container"><LoadingSpinner /><p>{t('tiers.loading', 'Loading tiers...')}</p></div>
      ) : tiers.length === 0 ? (
        <div className="empty-state">
          <div className="empty-state-icon"><Gem size={20} /></div>
          <h2>{t('tiers.empty.title', 'No tiers configured')}</h2>
          <p>{t('tiers.empty.message', 'Create your first pricing tier to get started')}</p>
          <button className="btn btn-primary" onClick={() => setModalState(s => ({ ...s, create: true }))}>{t('tiers.empty.createButton', 'Create Tier')}</button>
        </div>
      ) : (
        <div className="tiers-list">
          {tiers.map((tier) => (
            <TierCard
              key={tier.id}
              tier={tier}
              expanded={expandedTiers[tier.id]}
              onToggle={() => toggleTierExpand(tier.id)}
              onEdit={() => { setSelectedTier(tier); setModalState(s => ({ ...s, edit: true })); }}
              onDelete={() => { setSelectedTier(tier); setDeleteType('tier'); setModalState(s => ({ ...s, delete: true })); }}
              onAddExtraFee={() => { setSelectedTier(tier); setSelectedFee(null); setModalState(s => ({ ...s, extraFee: true })); }}
              onEditExtraFee={(fee) => { setSelectedTier(tier); setSelectedFee(fee); setModalState(s => ({ ...s, extraFee: true })); }}
              onDeleteExtraFee={(fee) => { setSelectedTier(tier); setSelectedFee(fee); setDeleteType('extraFee'); setModalState(s => ({ ...s, delete: true })); }}
              onAddRefundFee={() => { setSelectedTier(tier); setSelectedFee(null); setModalState(s => ({ ...s, refundFee: true })); }}
              onEditRefundFee={(fee) => { setSelectedTier(tier); setSelectedFee(fee); setModalState(s => ({ ...s, refundFee: true })); }}
              onDeleteRefundFee={(fee) => { setSelectedTier(tier); setSelectedFee(fee); setDeleteType('refundFee'); setModalState(s => ({ ...s, delete: true })); }}
              onAddEmbroideryFee={() => { setSelectedTier(tier); setSelectedFee(null); setModalState(s => ({ ...s, embroideryFee: true })); }}
              onEditEmbroideryFee={(fee) => { setSelectedTier(tier); setSelectedFee(fee); setModalState(s => ({ ...s, embroideryFee: true })); }}
              onDeleteEmbroideryFee={(fee) => { setSelectedTier(tier); setSelectedFee(fee); setDeleteType('embroideryFee'); setModalState(s => ({ ...s, delete: true })); }}
              onAddPriorityFee={() => { setSelectedTier(tier); setSelectedFee(null); setModalState(s => ({ ...s, priorityFee: true })); }}
              onEditPriorityFee={(fee) => { setSelectedTier(tier); setSelectedFee(fee); setModalState(s => ({ ...s, priorityFee: true })); }}
              onDeletePriorityFee={(fee) => { setSelectedTier(tier); setSelectedFee(fee); setDeleteType('priorityFee'); setModalState(s => ({ ...s, delete: true })); }}
              onSaveNoDesignFee={(amount) => handleSaveNoDesignFee(tier, amount)}
              noDesignSaving={noDesignSavingId === tier.id}
              onAddPrintSize={() => { setSelectedTier(tier); setSelectedFee(null); setModalState(s => ({ ...s, printSize: true })); }}
              onEditPrintSize={(row) => { setSelectedTier(tier); setSelectedFee(row); setModalState(s => ({ ...s, printSize: true })); }}
              onDeletePrintSize={(row) => { setSelectedTier(tier); setSelectedFee(row); setDeleteType('printSize'); setModalState(s => ({ ...s, delete: true })); }}
              onRenamePrintSizeGroup={(size) => { setSelectedTier(tier); setRenameKhoSize(size); setModalState(s => ({ ...s, renameKho: true })); }}
            />
          ))}
        </div>
      )}

      {/* Modals */}
      <CreateTierModal show={modalState.create} onClose={closeAllModals} onSubmit={handleCreateTier} submitting={submitting} />
      <EditTierModal show={modalState.edit} onClose={closeAllModals} initialName={selectedTier?.name} onSubmit={handleUpdateTier} submitting={submitting} />
      <ExtraFeeModal show={modalState.extraFee} onClose={closeAllModals} initialData={selectedFee} isEdit={!!selectedFee} onSubmit={handleSaveExtraFee} submitting={submitting} />
      <RefundFeeModal show={modalState.refundFee} onClose={closeAllModals} initialData={selectedFee} isEdit={!!selectedFee} onSubmit={handleSaveRefundFee} submitting={submitting} />
      <EmbroideryFeeModal show={modalState.embroideryFee} onClose={closeAllModals} initialData={selectedFee} isEdit={!!selectedFee} onSubmit={handleSaveEmbroideryFee} submitting={submitting} />
      <PrintSizeModal show={modalState.printSize} onClose={closeAllModals} initialData={selectedFee} isEdit={!!selectedFee} onSubmit={handleSavePrintSize} submitting={submitting} products={products} />
      <RenamePrintSizeModal show={modalState.renameKho} onClose={closeAllModals} initialSize={renameKhoSize} onSubmit={handleSaveRenamePrintSize} submitting={submitting} />
      <PriorityFeeModal show={modalState.priorityFee} onClose={closeAllModals} initialData={selectedFee} isEdit={!!selectedFee} onSubmit={handleSavePriorityFee} submitting={submitting} />
      <DeleteConfirmModal show={modalState.delete} onClose={closeAllModals} deleteType={deleteType} tier={selectedTier} fee={selectedFee} onConfirm={handleDelete} submitting={submitting} />
    </div>
  );
};

export default Tiers;
