import { useState, useEffect, useCallback } from 'react';
import { useTranslation } from 'react-i18next';
import { X } from 'lucide-react';
import { useToast } from '../contexts/ToastContext';
import PageHeader from '../components/PageHeader/PageHeader';
import DataTable from '../components/DataTable/DataTable';
import Pagination from '../components/Pagination/Pagination';
import designService from '../services/designService';
import './Designs.css';

const SIDES = [
  { key: 'front', label: 'Front' },
  { key: 'back', label: 'Back' },
  { key: 'sleeve_left', label: 'Sleeve Left' },
  { key: 'sleeve_right', label: 'Sleeve Right' },
];

const IMAGE_EXT = ['png', 'jpg', 'jpeg', 'gif', 'webp', 'bmp', 'svg', 'avif'];

// True when the file looks like an image (by extension of name or URL).
const isImageFile = (f) => {
  const src = `${f?.file_name || ''} ${f?.url || ''}`.toLowerCase();
  const ext = (src.split('?')[0].match(/\.([a-z0-9]+)(?:\s|$)/g) || [])
    .map((m) => m.replace(/[.\s]/g, ''));
  return ext.some((e) => IMAGE_EXT.includes(e));
};

// One upload/replace cell for a given side of an order item.
const SideCell = ({ row, side, busy, onUpload, onDelete, t }) => {
  const f = row.sides?.[side];
  return (
    <div className="design-side-cell">
      {f ? (
        <div className="design-file">
          <a href={f.url} target="_blank" rel="noreferrer" title={f.file_name}>
            {isImageFile(f)
              ? <img src={f.url} alt="" className="design-file-thumb" loading="lazy" />
              : t('designs.viewFile', 'View file')}
          </a>
          <button
            type="button"
            className="design-file-remove"
            onClick={() => onDelete(row.item_id, side, f.design_item_id)}
            title={t('common.delete', 'Delete')}
          >
            <X size={16} />
          </button>
        </div>
      ) : null}
      <label className={`design-upload-btn ${busy ? 'busy' : ''}`}>
        {busy ? '…' : (f ? t('designs.replace', 'Replace') : t('designs.upload', 'Upload'))}
        <input
          type="file"
          style={{ display: 'none' }}
          disabled={busy}
          onChange={(e) => { onUpload(row.item_id, side, e.target.files?.[0]); e.target.value = ''; }}
        />
      </label>
    </div>
  );
};

const Designs = () => {
  const { t } = useTranslation();
  const { success, error } = useToast();

  const [items, setItems] = useState([]);
  const [loading, setLoading] = useState(true);
  // Applied filters (sent to the API) vs. the raw input fields.
  const [filters, setFilters] = useState({ order_id: '', ref_id: '' });
  const [orderIdInput, setOrderIdInput] = useState('');
  const [refIdInput, setRefIdInput] = useState('');
  const [uploadingKey, setUploadingKey] = useState(null); // `${itemId}-${side}`
  const [pagination, setPagination] = useState({ current_page: 1, last_page: 1, per_page: 20, total: 0 });

  const loadDesigns = useCallback(async () => {
    setLoading(true);
    try {
      const res = await designService.list({
        page: pagination.current_page,
        per_page: pagination.per_page,
        order_id: filters.order_id || undefined,
        ref_id: filters.ref_id || undefined,
      });
      if (res.status && res.data) {
        setItems(res.data.items || []);
        const p = res.data.pagination || {};
        setPagination((prev) => ({
          ...prev,
          current_page: p.current_page || 1,
          last_page: p.last_page || 1,
          total: p.total || 0,
        }));
      }
    } catch (err) {
      error(err.response?.data?.message || t('designs.loadFailed', 'Failed to load designs'));
    } finally {
      setLoading(false);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [pagination.current_page, pagination.per_page, filters.order_id, filters.ref_id]);

  useEffect(() => {
    loadDesigns();
  }, [loadDesigns]);

  const handleSearch = (e) => {
    e.preventDefault();
    setPagination((prev) => ({ ...prev, current_page: 1 }));
    setFilters({ order_id: orderIdInput.trim(), ref_id: refIdInput.trim() });
  };

  const handleReset = () => {
    setOrderIdInput('');
    setRefIdInput('');
    setPagination((prev) => ({ ...prev, current_page: 1 }));
    setFilters({ order_id: '', ref_id: '' });
  };

  const handleUpload = async (itemId, side, file) => {
    if (!file) return;
    const key = `${itemId}-${side}`;
    setUploadingKey(key);
    try {
      const res = await designService.upload(itemId, side, file);
      if (res.status && res.data) {
        // Update just this cell so we don't reload the whole page
        setItems((prev) => prev.map((it) => it.item_id === itemId
          ? { ...it, sides: { ...it.sides, [side]: { design_item_id: res.data.design_item_id, file_name: res.data.file_name, url: res.data.url } } }
          : it));
        success(t('designs.uploaded', 'Uploaded'));
      } else {
        error(res.message || t('designs.uploadFailed', 'Upload failed'));
      }
    } catch (err) {
      error(err.response?.data?.message || t('designs.uploadFailed', 'Upload failed'));
    } finally {
      setUploadingKey(null);
    }
  };

  const handleDelete = async (itemId, side, designItemId) => {
    if (!window.confirm(t('designs.confirmDelete', 'Remove this design file?'))) return;
    try {
      const res = await designService.deleteFile(designItemId);
      if (res.status) {
        setItems((prev) => prev.map((it) => it.item_id === itemId
          ? { ...it, sides: { ...it.sides, [side]: null } }
          : it));
        success(t('designs.removed', 'Removed'));
      } else {
        error(res.message || t('designs.removeFailed', 'Remove failed'));
      }
    } catch (err) {
      error(err.response?.data?.message || t('designs.removeFailed', 'Remove failed'));
    }
  };

  const columns = [
    {
      header: t('designs.cols.order', 'Order'),
      field: 'order_id',
      minWidth: '130px',
      render: (row) => (
        <div>
          <div style={{ fontWeight: 600 }}>{row.order_stt || `#${row.order_id}`}</div>
          {row.order_ref && <div style={{ fontSize: 11, color: '#6b7280' }} title={row.order_ref}>{row.order_ref}</div>}
        </div>
      ),
    },
    {
      header: t('designs.cols.item', 'Item'),
      field: 'item_id',
      minWidth: '150px',
      render: (row) => (
        <div>
          <div>#{row.item_id}</div>
          {row.variant && (
            <div style={{ fontSize: 11, color: '#6b7280' }}>
              {[row.variant.style, row.variant.color, row.variant.size].filter(Boolean).join(' / ')}
            </div>
          )}
        </div>
      ),
    },
    {
      header: t('designs.cols.mockup', 'Mockup'),
      field: 'mockup',
      minWidth: '80px',
      align: 'center',
      render: (row) => (row.mockup
        ? <a href={row.mockup} target="_blank" rel="noreferrer"><img src={row.mockup} alt="mockup" className="design-mockup-thumb" /></a>
        : <span style={{ color: '#9ca3af' }}>-</span>),
    },
    ...SIDES.map((s) => ({
      header: t(`designs.cols.${s.key}`, s.label),
      field: s.key,
      minWidth: '120px',
      render: (row) => (
        <SideCell
          row={row}
          side={s.key}
          busy={uploadingKey === `${row.item_id}-${s.key}`}
          onUpload={handleUpload}
          onDelete={handleDelete}
          t={t}
        />
      ),
    })),
  ];

  return (
    <div className="designs-page">
      <PageHeader
        title={t('designs.title', 'Designs')}
        subtitle={t('designs.subtitle', 'Upload design files per order item (4 sides)')}
      >
        <form onSubmit={handleSearch} className="designs-search">
          <input
            type="text"
            value={orderIdInput}
            onChange={(e) => setOrderIdInput(e.target.value)}
            placeholder={t('designs.searchOrderId', 'Order ID')}
          />
          <input
            type="text"
            value={refIdInput}
            onChange={(e) => setRefIdInput(e.target.value)}
            placeholder={t('designs.searchRefId', 'Ref ID')}
          />
          <button type="submit" className="btn btn-primary">{t('common.search', 'Search')}</button>
          {(filters.order_id || filters.ref_id) && (
            <button type="button" className="btn btn-secondary" onClick={handleReset}>
              {t('common.reset', 'Reset')}
            </button>
          )}
        </form>
      </PageHeader>

      <DataTable
        columns={columns}
        data={items}
        loading={loading}
        emptyMessage={t('designs.empty', 'No items found')}
      />

      <Pagination
        currentPage={pagination.current_page}
        lastPage={pagination.last_page}
        perPage={pagination.per_page}
        total={pagination.total}
        onPageChange={(page) => setPagination((prev) => ({ ...prev, current_page: page }))}
        onPerPageChange={(val) => setPagination((prev) => ({ ...prev, per_page: val, current_page: 1 }))}
        itemName="items"
      />
    </div>
  );
};

export default Designs;
