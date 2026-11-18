import { useCallback, useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Layers, RefreshCw, Usb } from 'lucide-react';
import { Link } from 'react-router-dom';
import PageHeader from '../../components/PageHeader/PageHeader';
import LoadingSpinner from '../../components/LoadingSpinner/LoadingSpinner';
import api from '../../config/api';
import { getOrderStatusLabel } from '../../utils/orderStatus';
import './XepChuyenTheu.css';

/**
 * Xếp chuyến thêu — gom các item KHÁC design nhưng TRÙNG MÃ MÀU CHỈ thành
 * từng nhóm: mỗi nhóm chép chung một USB, gá chỉ một lần, giữa các des chỉ
 * thay vài cuộn. Bảng chỉ đã chuẩn hoá ~40 màu chính nên des khác nhau rất
 * hay trùng màu (yêu cầu thợ máy 27/08/2026).
 */
const XepChuyenTheu = () => {
  const { t } = useTranslation();
  const [duLieu, setDuLieu] = useState(null);
  const [dangTai, setDangTai] = useState(true);
  const [loi, setLoi] = useState('');
  const [minTrung, setMinTrung] = useState(2);
  const [trangThai, setTrangThai] = useState('new_order,confirm,on_hold,in_stock,pending_stock,producing');

  const tai = useCallback(async () => {
    try {
      setDangTai(true);
      setLoi('');
      const res = await api.get('/embroidery-batches', {
        params: { min_trung: minTrung, statuses: trangThai },
      });
      if (res.data?.status) {
        setDuLieu(res.data.data);
      } else {
        setLoi(res.data?.message || 'Lỗi không xác định');
      }
    } catch (e) {
      setLoi(e.response?.data?.message || e.message);
    } finally {
      setDangTai(false);
    }
  }, [minTrung, trangThai]);

  useEffect(() => { tai(); }, [tai]);

  const Chip = ({ ma, noiBat }) => (
    <span className={`xct-chip${noiBat ? ' xct-chip--chung' : ''}`}>{ma}</span>
  );

  // Vị trí thêu: có file PES thì thành link tải, không thì chữ thường
  const ViTri = ({ tv }) => tv.vi_tri.map((vt, i) => (
    <span key={vt}>
      {i > 0 && ', '}
      {tv.pes?.[vt] ? (
        <a href={tv.pes[vt]} target="_blank" rel="noreferrer" className="xct-pes" title={t('xepChuyen.pesLink', 'Mở file PES')}>{vt}</a>
      ) : vt}
    </span>
  ));

  return (
    <div className="page-container xct-page">
      <PageHeader
        title={t('xepChuyen.title', 'Xếp chuyến thêu')}
        subtitle={t('xepChuyen.subtitle', 'Gom des trùng màu chỉ — mỗi nhóm một lần chép USB, một lần gá chỉ')}
      >
        <div className="xct-controls">
          <label className="xct-control">
            {t('xepChuyen.minShared', 'Trùng từ')}
            <select value={minTrung} onChange={(e) => setMinTrung(Number(e.target.value))}>
              {[2, 3, 4, 5].map((n) => <option key={n} value={n}>{n}</option>)}
            </select>
            {t('xepChuyen.colors', 'màu')}
          </label>
          <label className="xct-control">
            {t('xepChuyen.scope', 'Trạng thái')}
            <select value={trangThai} onChange={(e) => setTrangThai(e.target.value)}>
              <option value="new_order,confirm,on_hold,in_stock,pending_stock,producing">{t('xepChuyen.scopeAll', 'Tất cả đơn chờ thêu')}</option>
              <option value="new_order,confirm">{t('xepChuyen.scopeReady', 'Mới + đã xác nhận')}</option>
              <option value="new_order">{t('xepChuyen.scopeNew', 'Đơn mới')}</option>
              <option value="confirm">{t('xepChuyen.scopeConfirm', 'Đã xác nhận')}</option>
              <option value="on_hold">{t('xepChuyen.scopeHold', 'Tạm giữ')}</option>
              <option value="in_stock,pending_stock">{t('xepChuyen.scopeStock', 'Kho: có hàng + chờ hàng')}</option>
              <option value="producing">{t('xepChuyen.scopeProducing', 'Đang sản xuất')}</option>
            </select>
          </label>
          <button className="btn btn-secondary xct-refresh" onClick={tai} disabled={dangTai}>
            <RefreshCw size={15} className={dangTai ? 'xct-quay' : ''} />
            {t('common.refresh', 'Làm mới')}
          </button>
        </div>
      </PageHeader>

      {dangTai && !duLieu ? (
        <LoadingSpinner />
      ) : loi ? (
        <div className="xct-loi">{loi}</div>
      ) : duLieu && (
        <>
          <p className="xct-tomtat">
            {t('xepChuyen.summary', '{{item}} item chờ thêu → {{nhom}} nhóm ghép được, {{le}} des lẻ', {
              item: duLieu.tong_item,
              nhom: duLieu.nhom.length,
              le: duLieu.le.length,
            })}
          </p>

          {duLieu.nhom.length === 0 && (
            <div className="xct-trong">
              {t('xepChuyen.empty', 'Chưa có nhóm nào trùng đủ màu — thử hạ ngưỡng trùng xuống.')}
            </div>
          )}

          {duLieu.nhom.map((nhom, idx) => (
            <div className="xct-nhom" key={nhom.seed_item_id}>
              <div className="xct-nhom-dau">
                <h2>
                  <Usb size={17} />
                  {t('xepChuyen.groupTitle', 'Chuyến {{so}}', { so: idx + 1 })}
                  <span className="xct-nhom-dem">
                    {t('xepChuyen.groupMeta', '{{des}} des · gá {{ga}} màu · {{chung}} màu chung cả nhóm', {
                      des: nhom.so_thanh_vien,
                      ga: nhom.tong_mau.length,
                      chung: nhom.mau_chung.length,
                    })}
                  </span>
                </h2>
                <div className="xct-bo-mau">
                  <span className="xct-bo-mau-nhan">{t('xepChuyen.groupColors', 'Bộ chỉ cả chuyến')}:</span>
                  {nhom.tong_mau.map((ma) => (
                    <Chip key={ma} ma={ma} noiBat={nhom.mau_chung.includes(ma)} />
                  ))}
                </div>
              </div>
              <div className="xct-bang-boc">
                <table className="xct-bang">
                  <thead>
                    <tr>
                      <th>{t('xepChuyen.colOrder', 'Đơn / Item')}</th>
                      <th>{t('xepChuyen.colProduct', 'Sản phẩm')}</th>
                      <th>{t('xepChuyen.colPos', 'Vị trí')}</th>
                      <th>{t('xepChuyen.colShared', 'Trùng seed')}</th>
                      <th>{t('xepChuyen.colCodes', 'Mã màu của des')}</th>
                    </tr>
                  </thead>
                  <tbody>
                    {nhom.thanh_vien.map((tv) => (
                      <tr key={tv.item_id} className={tv.item_id === nhom.seed_item_id ? 'xct-seed' : ''}>
                        <td>
                          <Link to={`/orders/${tv.order_id}`} className="xct-ma-don">#{tv.order_id}</Link>
                          <div className="xct-item-id">item {tv.item_id}{tv.item_id === nhom.seed_item_id ? ` · ${t('xepChuyen.seed', 'hạt giống')}` : ''}</div>
                        </td>
                        <td>
                          {[tv.style, tv.color, tv.size].filter(Boolean).join(' · ') || '—'}
                          <div className="xct-item-id">{getOrderStatusLabel(tv.fulfill_status, t)}</div>
                        </td>
                        <td><ViTri tv={tv} /></td>
                        <td className="xct-so">{tv.trung_voi_seed}/{tv.so_mau}</td>
                        <td className="xct-o-ma">
                          {tv.ma_mau.map((ma) => (
                            <Chip key={ma} ma={ma} noiBat={nhom.mau_chung.includes(ma)} />
                          ))}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          ))}

          {duLieu.le.length > 0 && (
            <div className="xct-nhom xct-nhom--le">
              <div className="xct-nhom-dau">
                <h2>
                  <Layers size={17} />
                  {t('xepChuyen.loose', 'Des lẻ — không trùng đủ {{n}} màu với nhóm nào', { n: duLieu.min_trung })}
                </h2>
              </div>
              <div className="xct-bang-boc">
                <table className="xct-bang">
                  <tbody>
                    {duLieu.le.map((tv) => (
                      <tr key={tv.item_id}>
                        <td><Link to={`/orders/${tv.order_id}`} className="xct-ma-don">#{tv.order_id}</Link><div className="xct-item-id">item {tv.item_id}</div></td>
                        <td>{[tv.style, tv.color, tv.size].filter(Boolean).join(' · ') || '—'}</td>
                        <td><ViTri tv={tv} /></td>
                        <td className="xct-o-ma">{tv.ma_mau.map((ma) => <Chip key={ma} ma={ma} />)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}
        </>
      )}
    </div>
  );
};

export default XepChuyenTheu;
