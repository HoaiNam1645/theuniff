import { useState, useEffect, useMemo, useRef, Suspense, lazy } from 'react';
import { useTranslation } from 'react-i18next';
import PageHeader from '../../components/PageHeader/PageHeader';
import dashboardService from '../../services/dashboardService';
import authService from '../../services/authService';
import MeoChuot from './MeoChuot';
import { BO_NOI } from './boDuLieu';
import './DashboardMau.css';

/* Năm màn dashboard, mỗi màn trả lời một câu hỏi khác nhau.
   Bố cục do các file .dc.html trong .design-dashboard/ quyết định — MauA..MauE
   sinh tự động từ đó, đừng sửa tay. Phần nối dữ liệu nằm ở boDuLieu.js. */

const MauA = lazy(() => import('./MauA'));
const MauB = lazy(() => import('./MauB'));
const MauC = lazy(() => import('./MauC'));
const MauD = lazy(() => import('./MauD'));
const MauE = lazy(() => import('./MauE'));

/* `noiBo` = chỉ vai trò trong xưởng mới xem được. Ba màn B, C, D bày số liệu
   toàn hệ thống (doanh thu mọi cửa hàng, chuyền sản xuất, bảng điểm thợ) nên
   seller không được vào. API cũng đã tự cắt phần đó, đây là lớp chặn thứ hai. */
/* Thứ tự trong mảng CHÍNH LÀ thứ tự tab, và phần tử đầu là màn mở sẵn.
   "Của tôi" đứng đầu: đây là màn nhẹ nhất, ai đăng nhập cũng hiểu ngay, còn
   bốn màn kia chỉ cách một cú bấm.
   `ma` là khoá tra vào BO_NOI và dashboard.labels.<mã> — đổi thứ tự hiển thị
   không được đổi mã, nếu không nhãn dịch sẽ lệch sang màn khác. */
const CAC_MAU = [
  { ma: 'E', khoa: 'mine',       Thanh: MauE, noiBo: false },
  { ma: 'D', khoa: 'analytics',  Thanh: MauD, noiBo: true  },
  { ma: 'B', khoa: 'business',   Thanh: MauB, noiBo: true  },
  { ma: 'A', khoa: 'operations', Thanh: MauA, noiBo: true  },
  { ma: 'C', khoa: 'production', Thanh: MauC, noiBo: true  },
];

const KHOANG = ['1', 'homqua', '7', '30', '90'];

// "Hom qua" theo UTC — ca he thong (created_at, order_stt) chay UTC.
const ngayHomQuaUTC = () => {
  const d = new Date();
  d.setUTCDate(d.getUTCDate() - 1);
  return d.toISOString().slice(0, 10);
};

export default function DashboardMau() {
  const { t } = useTranslation();
  const sanRef = useRef(null);
  const nguoiDung = authService.getUser();

  const [dangXem, datDangXem] = useState('E');
  /* Mặc định là HÔM NAY. Máy chủ chạy UTC nên "hôm nay" ở đây là ngày UTC —
     cùng đồng hồ với created_at của đơn, nên bộ lọc và dữ liệu luôn khớp. */
  const [khoang, datKhoang] = useState('1');
  /* Chọn ngày cụ thể / khoảng ngày.
     `nhap` là thứ đang gõ, `apDung` là thứ đã bấm áp dụng — tách ra để mỗi lần
     gõ một ký tự không bắn một lượt gọi API.
     Để trống ô "đến" nghĩa là xem đúng MỘT ngày. */
  const [moChonNgay, datMoChonNgay] = useState(false);
  const [nhapNgay, datNhapNgay] = useState({ tu: '', den: '' });
  const [apDungNgay, datApDungNgay] = useState(null);
  const [soLieu, datSoLieu] = useState(null);
  const [dangTai, datDangTai] = useState(true);
  const [loi, datLoi] = useState(null);

  const [lanTai, datLanTai] = useState(0);

  useEffect(() => {
    let huy = false;
    // Chỉ hiện trạng thái "đang tải" ở lần đầu; các lượt tự làm mới sau đó
    // thay số tại chỗ, không nháy màn hình.
    if (lanTai === 0) datDangTai(true);
    datLoi(null);
    dashboardService
      .getStatistics(
        apDungNgay
          ? { start_date: apDungNgay.tu, end_date: apDungNgay.den }
          : { time_range: khoang }
      )
      .then((r) => { if (!huy) datSoLieu(r?.data ?? r); })
      .catch((e) => { if (!huy) datLoi(e?.message || t('dashboard.loadFailed')); })
      .finally(() => { if (!huy) datDangTai(false); });
    return () => { huy = true; };
  }, [khoang, lanTai, apDungNgay]);


  /* Ai được xem màn nào.
     Nguồn phán quyết là `is_seller` do BACKEND tính — nó đã gộp cả Seller lẫn
     SellerPartner và cả trường hợp vai trò đổi tên. Trước đây chỗ này tự so
     chuỗi tên vai trò và viết nhầm 'Seller Partner' (có dấu cách) trong khi tên
     thật là 'SellerPartner', nên tài khoản partner lọt qua và thấy đủ 5 tab.
     Khi chưa có dữ liệu thì nghiêng về phía CHẶT: chỉ hiện màn của mình. */
  /* Staff: backend vẫn trả đủ số liệu, nên phải chặn ở đây — họ chỉ xem màn của
     mình, không xem doanh thu toàn hệ thống hay bảng điểm thợ. */
  const VAI_TRO_HAN_CHE = ['Staff'];
  const laHanChe =
    (soLieu ? Boolean(soLieu.is_seller) : true) ||
    VAI_TRO_HAN_CHE.includes(nguoiDung?.role?.name || nguoiDung?.role);

  const duocXem = useMemo(
    () => CAC_MAU.filter((m) => (laHanChe ? !m.noiBo : true)),
    [laHanChe]
  );

  const mau = duocXem.find((m) => m.ma === dangXem) ?? duocXem[0];
  const { Thanh } = mau;

  /* Màn Sản xuất là màn treo tường, nó nói rõ "làm mới mỗi 60 giây" — nên phải
     làm thật. Bốn màn còn lại có người ngồi xem, tự nạp lại chỉ tổ giật số dưới
     tay họ, nên để yên. */
  useEffect(() => {
    if (mau.ma !== 'C') return undefined;
    const hen = setInterval(() => datLanTai((n) => n + 1), 60000);
    return () => clearInterval(hen);
  }, [mau.ma]);

  const duLieu = useMemo(() => {
    if (!soLieu) return null;
    try {
      return BO_NOI[mau.ma](soLieu, nguoiDung, t);
    } catch (e) {
      console.error('Nối dữ liệu thất bại cho màn ' + mau.ma, e);
      return null;
    }
  }, [soLieu, mau.ma, nguoiDung, t]);

  return (
    <div className="page-container dashboard-mau-page">
      <PageHeader
        title={t('dashboard.title', 'Dashboard')}
        subtitle={t(`dashboard.views.${mau.khoa}.question`)}
        tabs={
          <div className="category-tabs">
            {duocXem.map((m) => (
              <button
                key={m.ma}
                className={`category-tab ${m.ma === dangXem ? 'active' : ''}`}
                onClick={() => datDangXem(m.ma)}
                title={t(`dashboard.views.${m.khoa}.question`)}
              >
                {t(`dashboard.views.${m.khoa}.name`)}
              </button>
            ))}
          </div>
        }
      >
        <div className="dbm-loc-thoi-gian">
          <div className="dbm-khoang">
            {KHOANG.map((k) => {
              // "Hom qua" khong phai time_range N-ngay: no la mot NGAY cu the,
              // nen di duong start_date/end_date nhu bo chon ngay.
              if (k === 'homqua') {
                const homQua = ngayHomQuaUTC();
                const dangHomQua = apDungNgay && apDungNgay.tu === homQua && apDungNgay.den === homQua;
                return (
                  <button
                    key={k}
                    className={`dbm-khoang-nut ${dangHomQua ? 'active' : ''}`}
                    onClick={() => datApDungNgay({ tu: homQua, den: homQua })}
                  >
                    {t('dashboard.ranges.yesterday', 'Hôm qua')}
                  </button>
                );
              }
              return (
                <button
                  key={k}
                  className={`dbm-khoang-nut ${!apDungNgay && k === khoang ? 'active' : ''}`}
                  onClick={() => { datApDungNgay(null); datKhoang(k); }}
                >
                  {t(`dashboard.ranges.${k}`)}
                </button>
              );
            })}
            <button
              className={`dbm-khoang-nut ${apDungNgay && !(apDungNgay.tu === ngayHomQuaUTC() && apDungNgay.den === apDungNgay.tu) ? 'active' : ''}`}
              onClick={() => datMoChonNgay((v) => !v)}
              aria-expanded={moChonNgay}
            >
              {apDungNgay && !(apDungNgay.tu === ngayHomQuaUTC() && apDungNgay.den === apDungNgay.tu)
                ? (apDungNgay.tu === apDungNgay.den
                    ? apDungNgay.tu
                    : `${apDungNgay.tu} → ${apDungNgay.den}`)
                : t('dashboard.ranges.custom')}
            </button>
          </div>

          {moChonNgay && (
            <div className="dbm-chon-ngay">
              <label>
                <span>{t('dashboard.dateFrom')}</span>
                <input
                  type="date"
                  value={nhapNgay.tu}
                  max={nhapNgay.den || undefined}
                  onChange={(e) => datNhapNgay((v) => ({ ...v, tu: e.target.value }))}
                />
              </label>
              <label>
                <span>{t('dashboard.dateTo')}</span>
                <input
                  type="date"
                  value={nhapNgay.den}
                  min={nhapNgay.tu || undefined}
                  onChange={(e) => datNhapNgay((v) => ({ ...v, den: e.target.value }))}
                />
              </label>

              <div className="dbm-chon-ngay-nut">
                <button
                  className="dbm-nut-chinh"
                  disabled={!nhapNgay.tu}
                  onClick={() => {
                    // Bỏ trống ô "đến" = xem đúng một ngày
                    datApDungNgay({ tu: nhapNgay.tu, den: nhapNgay.den || nhapNgay.tu });
                    datMoChonNgay(false);
                  }}
                >
                  {t('dashboard.apply')}
                </button>
                {apDungNgay && (
                  <button
                    className="dbm-nut-phu"
                    onClick={() => { datApDungNgay(null); datNhapNgay({ tu: '', den: '' }); datMoChonNgay(false); }}
                  >
                    {t('dashboard.clear')}
                  </button>
                )}
              </div>

              <p className="dbm-chu-utc">{t('dashboard.utcNote')}</p>
            </div>
          )}
        </div>
      </PageHeader>

      <div className="dbm-san" ref={sanRef}>
        {loi ? (
          <div className="dbm-trang-thai dbm-loi">{loi}</div>
        ) : dangTai && !duLieu ? (
          <div className="dbm-trang-thai">{t('dashboard.loading')}</div>
        ) : (
          <Suspense fallback={<div className="dbm-trang-thai">{t('dashboard.opening', { ten: t(`dashboard.views.${mau.khoa}.name`) })}</div>}>
            <Thanh duLieu={duLieu} />
          </Suspense>
        )}
      </div>

      {/* Một bộ chú giải duy nhất cho mọi biểu đồ trong 5 màn */}
      <MeoChuot trong={sanRef} />
    </div>
  );
}
