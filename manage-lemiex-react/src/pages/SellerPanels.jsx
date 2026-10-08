import { useState, useEffect, useCallback } from 'react';
import { useTranslation } from 'react-i18next';
import { createPortal } from 'react-dom';
import { useToast } from '../contexts/ToastContext';
import PageHeader from '../components/PageHeader/PageHeader';
import LoadingSpinner from '../components/LoadingSpinner/LoadingSpinner';
import sellerPanelService from '../services/sellerPanelService';
import transactionService from '../services/transactionService';
import tierService from '../services/tierService';
import './SellerPanels.css';

const emptyForm = { name: '', panel_tier_id: '', leader_id: '', member_seller_ids: [], active: true, note: '' };

const SellerPanels = () => {
  const { t } = useTranslation();
  // Stable callbacks (not the whole toast object) to avoid effect loops.
  const { success, error } = useToast();

  const [panels, setPanels] = useState([]);
  const [sellers, setSellers] = useState([]); // Seller + SellerPartner users
  const [tiers, setTiers] = useState([]);
  const [loading, setLoading] = useState(true);

  const [showModal, setShowModal] = useState(false);
  const [editing, setEditing] = useState(null);
  const [form, setForm] = useState(emptyForm);
  const [submitting, setSubmitting] = useState(false);

  const fetchPanels = useCallback(async () => {
    setLoading(true);
    try {
      const res = await sellerPanelService.list();
      setPanels(res.data || []);
    } catch (err) {
      error(err.response?.data?.message || t('sellerPanels.messages.loadFailed', 'Failed to load panels'));
    } finally {
      setLoading(false);
    }
  }, [error, t]);

  const fetchSellers = useCallback(async () => {
    try {
      const res = await transactionService.getSellers();
      setSellers(res.data || []);
    } catch { /* non-blocking */ }
  }, []);

  const fetchTiers = useCallback(async () => {
    try {
      const res = await tierService.getTiers();
      setTiers(res.data?.tiers || res.data || []);
    } catch { /* non-blocking */ }
  }, []);

  useEffect(() => {
    fetchPanels();
    fetchSellers();
    fetchTiers();
  }, [fetchPanels, fetchSellers, fetchTiers]);

  const openCreate = () => {
    setEditing(null);
    setForm(emptyForm);
    setShowModal(true);
  };

  const openEdit = (panel) => {
    setEditing(panel);
    setForm({
      name: panel.name || '',
      panel_tier_id: panel.panel_tier_id,
      leader_id: panel.leader_id || '',
      member_seller_ids: (panel.members || []).map((m) => m.seller_id),
      active: !!panel.active,
      note: panel.note || '',
    });
    setShowModal(true);
  };

  const closeModal = () => {
    if (submitting) return;
    setShowModal(false);
  };

  const toggleMember = (sellerId) => {
    setForm((prev) => {
      const exists = prev.member_seller_ids.includes(sellerId);
      return {
        ...prev,
        member_seller_ids: exists
          ? prev.member_seller_ids.filter((id) => id !== sellerId)
          : [...prev.member_seller_ids, sellerId],
      };
    });
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (form.panel_tier_id === '') {
      error(t('sellerPanels.messages.missingTier', 'Please choose a panel tier'));
      return;
    }

    const payload = {
      name: form.name || null,
      panel_tier_id: Number(form.panel_tier_id),
      leader_id: form.leader_id ? Number(form.leader_id) : null,
      member_seller_ids: form.member_seller_ids.map(Number),
      active: form.active,
      note: form.note,
    };

    setSubmitting(true);
    try {
      if (editing) {
        await sellerPanelService.update(editing.id, payload);
        success(t('sellerPanels.messages.updated', 'Panel updated'));
      } else {
        await sellerPanelService.create(payload);
        success(t('sellerPanels.messages.created', 'Panel created'));
      }
      setShowModal(false);
      fetchPanels();
    } catch (err) {
      error(err.response?.data?.message || t('sellerPanels.messages.saveFailed', 'Failed to save panel'));
    } finally {
      setSubmitting(false);
    }
  };

  const handleDelete = async (panel) => {
    if (!window.confirm(t('sellerPanels.confirmDelete', 'Delete this panel? Existing orders keep their stored panel pricing.'))) {
      return;
    }
    try {
      await sellerPanelService.remove(panel.id);
      success(t('sellerPanels.messages.deleted', 'Panel deleted'));
      setPanels((prev) => prev.filter((p) => p.id !== panel.id));
    } catch (err) {
      error(err.response?.data?.message || t('sellerPanels.messages.deleteFailed', 'Failed to delete panel'));
    }
  };

  const sellerLabel = (s) => s.username || s.email || `#${s.id}`;
  // Leader candidates are users with the SellerPartner role.
  const partnerCandidates = sellers.filter((s) => (s.role?.name || s.role) === 'SellerPartner');

  return (
    <div className="seller-panels-page">
      <PageHeader
        title={t('sellerPanels.title', 'Panels')}
        subtitle={t('sellerPanels.subtitle', 'Group sellers under a shared pricing tier, with a partner leader')}
      >
        <button className="sp-btn sp-btn-primary" onClick={openCreate}>
          + {t('sellerPanels.add', 'New panel')}
        </button>
      </PageHeader>

      <div className="sp-card">
        {loading ? (
          <div className="sp-loading"><LoadingSpinner /></div>
        ) : panels.length === 0 ? (
          <div className="sp-empty">{t('sellerPanels.empty', 'No panels yet')}</div>
        ) : (
          <table className="sp-table">
            <thead>
              <tr>
                <th>{t('sellerPanels.cols.name', 'Panel')}</th>
                <th>{t('sellerPanels.cols.tier', 'Tier')}</th>
                <th>{t('sellerPanels.cols.leader', 'Leader')}</th>
                <th>{t('sellerPanels.cols.members', 'Members')}</th>
                <th>{t('sellerPanels.cols.active', 'Active')}</th>
                <th className="sp-actions-col">{t('sellerPanels.cols.actions', 'Actions')}</th>
              </tr>
            </thead>
            <tbody>
              {panels.map((p) => (
                <tr key={p.id}>
                  <td><div className="sp-seller-name">{p.name || `Panel #${p.id}`}</div></td>
                  <td>{p.tier_name || p.panel_tier_id}</td>
                  <td>{p.leader ? (p.leader.username || p.leader.email) : <span style={{ color: '#9ca3af' }}>—</span>}</td>
                  <td>
                    <span title={(p.members || []).map((m) => m.username || m.email || m.seller_id).join(', ')}>
                      {(p.members || []).length} {t('sellerPanels.sellersWord', 'sellers')}
                    </span>
                  </td>
                  <td>
                    <span className={`sp-badge ${p.active ? 'sp-badge-on' : 'sp-badge-off'}`}>
                      {p.active ? t('sellerPanels.on', 'On') : t('sellerPanels.off', 'Off')}
                    </span>
                  </td>
                  <td className="sp-actions-col">
                    <button className="sp-btn sp-btn-sm" onClick={() => openEdit(p)}>
                      {t('common.edit', 'Edit')}
                    </button>
                    <button className="sp-btn sp-btn-sm sp-btn-danger" onClick={() => handleDelete(p)}>
                      {t('common.delete', 'Delete')}
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </div>

      {showModal && createPortal(
        <div className="sp-modal-overlay" onClick={closeModal}>
          <div className="sp-modal" onClick={(e) => e.stopPropagation()}>
            <h2 className="sp-modal-title">
              {editing ? t('sellerPanels.modal.editTitle', 'Edit panel') : t('sellerPanels.modal.createTitle', 'New panel')}
            </h2>
            <form onSubmit={handleSubmit}>
              <div className="sp-field">
                <label>{t('sellerPanels.cols.name', 'Panel name')}</label>
                <input
                  type="text"
                  value={form.name}
                  placeholder={t('sellerPanels.namePlaceholder', 'e.g. LK 601 group')}
                  onChange={(e) => setForm({ ...form, name: e.target.value })}
                />
              </div>

              <div className="sp-field">
                <label>{t('sellerPanels.cols.tier', 'Panel tier')} *</label>
                <select
                  value={form.panel_tier_id}
                  onChange={(e) => setForm({ ...form, panel_tier_id: e.target.value })}
                >
                  <option value="">{t('sellerPanels.selectTier', '-- select tier --')}</option>
                  {tiers.map((tier) => (
                    <option key={tier.id ?? tier.tier_id} value={tier.tier_id}>
                      {tier.name} (#{tier.tier_id})
                    </option>
                  ))}
                </select>
              </div>

              <div className="sp-field">
                <label>{t('sellerPanels.cols.leader', 'Leader (SellerPartner)')}</label>
                <select
                  value={form.leader_id}
                  onChange={(e) => setForm({ ...form, leader_id: e.target.value })}
                >
                  <option value="">{t('sellerPanels.noLeader', '-- none --')}</option>
                  {partnerCandidates.map((s) => (
                    <option key={s.id} value={s.id}>{sellerLabel(s)}</option>
                  ))}
                </select>
                <small style={{ color: '#6b7280' }}>
                  {t('sellerPanels.leaderHint', 'The leader is auto-added as a member and can view the whole panel.')}
                </small>
              </div>

              <div className="sp-field">
                <label>{t('sellerPanels.cols.members', 'Members')}</label>
                <div className="sp-member-list">
                  {sellers.length === 0 && <div style={{ color: '#9ca3af', padding: '6px' }}>{t('sellerPanels.noSellers', 'No sellers')}</div>}
                  {sellers.map((s) => (
                    <label key={s.id} className="sp-member-item">
                      <input
                        type="checkbox"
                        checked={form.member_seller_ids.includes(s.id)}
                        onChange={() => toggleMember(s.id)}
                      />
                      <span>{sellerLabel(s)}</span>
                      {(s.role?.name || s.role) === 'SellerPartner' && (
                        <span className="sp-tag-partner">partner</span>
                      )}
                    </label>
                  ))}
                </div>
              </div>

              <div className="sp-field sp-field-inline">
                <label>
                  <input
                    type="checkbox"
                    checked={form.active}
                    onChange={(e) => setForm({ ...form, active: e.target.checked })}
                  />
                  {t('sellerPanels.activeLabel', 'Active')}
                </label>
              </div>

              <div className="sp-field">
                <label>{t('sellerPanels.cols.note', 'Note')}</label>
                <textarea rows={2} value={form.note} onChange={(e) => setForm({ ...form, note: e.target.value })} />
              </div>

              <div className="sp-modal-actions">
                <button type="button" className="sp-btn" onClick={closeModal} disabled={submitting}>
                  {t('common.cancel', 'Cancel')}
                </button>
                <button type="submit" className="sp-btn sp-btn-primary" disabled={submitting}>
                  {submitting ? t('common.saving', 'Saving...') : t('common.save', 'Save')}
                </button>
              </div>
            </form>
          </div>
        </div>,
        document.body
      )}
    </div>
  );
};

export default SellerPanels;
