/* Nối dữ liệu API vào hình dạng mà từng bản thiết kế cần.
   Đây là chỗ DUY NHẤT biết cả hai phía. Bản thiết kế (.dc.html) không biết gì
   về API, còn API không biết gì về bố cục — sửa một bên không kéo bên kia. */

const so = (n) => new Intl.NumberFormat('vi-VN').format(Math.round(Number(n) || 0));
const tien = (n) => new Intl.NumberFormat('vi-VN', { style: 'currency', currency: 'VND' }).format(Number(n) || 0);
const tienGon = (n) => new Intl.NumberFormat('vi-VN', { style: 'currency', currency: 'VND' }).format(Math.round(Number(n) || 0));
const pct = (a, b) => (b > 0 ? (Math.round((a / b) * 1000) / 10).toString().replace('.', ',') + '%' : '0%');
/* Cả hệ thống chạy UTC — PHP, MySQL và created_at của đơn đều UTC — nên mọi
   NGÀY/GIỜ gắn với dữ liệu cũng phải đọc theo UTC. Dùng giờ máy người xem thì
   nhãn trục và mốc "hôm nay" sẽ lệch nhau đúng bằng chênh lệch múi giờ: ở
   Việt Nam (UTC+7) lúc 6 giờ sáng, "hôm nay" của dữ liệu vẫn là ngày hôm qua. */
const ngayNgan = (s) => {
  const d = new Date(s);
  return `${String(d.getUTCDate()).padStart(2, '0')}/${String(d.getUTCMonth() + 1).padStart(2, '0')}`;
};
const gioUTC = (d) => `${String(d.getUTCHours()).padStart(2, '0')}:${String(d.getUTCMinutes()).padStart(2, '0')}`;

/* Màu của từng trạng thái; TÊN thì lấy từ i18n (dashboard.data.status). */
const MAU_TRANG_THAI = {
  new_order: ['var(--color-accent-primary)', 'var(--color-accent-subtle)'],
  confirm: ['var(--color-text-tertiary)', 'var(--color-bg-tertiary)'],
  in_stock: ['var(--color-success)', 'var(--color-success-light)'],
  producing: ['var(--color-accent-primary)', 'var(--color-accent-subtle)'],
  on_hold: ['var(--color-warning)', 'var(--color-warning-light)'],
  qc_pass: ['var(--color-success)', 'var(--color-success-light)'],
  packed: ['var(--color-success)', 'var(--color-success-light)'],
  shipped: ['var(--color-success)', 'var(--color-success-light)'],
  cancelled: ['var(--color-error)', 'var(--color-error-light)'],
  closed: ['var(--color-text-tertiary)', 'var(--color-bg-tertiary)'],
};
const nhanTT = (k, t) => {
  const [mau, nen] = MAU_TRANG_THAI[k] || ['var(--color-text-tertiary)', 'var(--color-bg-tertiary)'];
  return [t(`dashboard.data.status.${k}`, k), mau, nen];
};

const cachDay = (iso, t) => {
  const p = Math.max(0, (Date.now() - new Date(iso).getTime()) / 60000);
  if (p < 60) return t('dashboard.data.ago.minutes', { so: Math.round(p) });
  if (p < 1440) return t('dashboard.data.ago.hours', { so: Math.round(p / 60) });
  return t('dashboard.data.ago.days', { so: Math.round(p / 1440) });
};

/* Đường gấp khúc cho SVG 1192×190 của bản B. Cùng công thức bản thiết kế dùng. */
const veDuong = (ds, max, W = 1192, H = 190) =>
  ds.map((v, i) => {
    const x = ds.length > 1 ? (i / (ds.length - 1)) * W : 0;
    const y = H - ((v || 0) / (max || 1)) * (H - 16) - 8;
    return (i ? 'L' : 'M') + x.toFixed(1) + ' ' + y.toFixed(1);
  }).join(' ');

// ==================== A · ĐIỀU HÀNH ====================
export function mauA(d, nguoiDung, t) {
  const nhan = t(`dashboard.labels.A`, { returnObjects: true }) || {};
  const vh = d.operations || {};
  const kho = vh.stock_breakdown || {};
  // Màn Vận hành là màn cảnh báo: tiền treo phải là TOÀN BỘ còn nợ, không
  // theo khoảng đang lọc — nợ từ tuần trước vẫn phải đòi.
  const chuaThu = vh.unpaid_all || vh.unpaid || {};
  const tt = d.orders_by_fulfill_status || {};
  const nhipGoc = (d.order_count_chart || []).slice(-14);
  const max = Math.max(1, ...nhipGoc.map((x) => x.orders));
  const tong = nhipGoc.reduce((a, x) => a + x.orders, 0);
  const ngayIt = nhipGoc.filter((x) => x.orders <= 1).map((x) => ngayNgan(x.date));

  return {
    t: nhan,
    cauCapNhat: t('dashboard.text.updatedAt', {
      // Ghi rõ UTC: người xem ở múi giờ khác sẽ thấy lệch so với đồng hồ của họ,
      // nói thẳng ra vẫn hơn để họ tự đoán.
      luc: `${ngayNgan(new Date())} ${gioUTC(new Date())} UTC`,
    }),
    hetHang: so(kho.out_of_stock), tongBienThe: so(kho.total_variants),
    pctHetHang: pct(kho.out_of_stock, kho.total_variants), sapHet: so(kho.low_stock),
    cauHetHang: t('dashboard.text.outOfTotal', { tong: so(kho.total_variants) }),
    donChuaThu: so(chuaThu.orders), tienChuaThu: tien(chuaThu.amount),
    donMoi: so(tt.new_order || 0),
    cauChuyen: t('dashboard.text.inLine', {
      so: so((tt.new_order || 0) + (tt.confirm || 0) + (tt.in_stock || 0) + (tt.producing || 0) + (tt.on_hold || 0)),
    }),
    soXacNhan: so(tt.confirm || 0), soCoVai: so(tt.in_stock || 0),
    soDangTheu: so(tt.producing || 0), soTamGiu: so(tt.on_hold || 0),
    cauTrungBinh: t('dashboard.text.avgPerDay', { so: so(nhipGoc.length ? tong / nhipGoc.length : 0) }),
    ngayDau: nhipGoc.length ? ngayNgan(nhipGoc[0].date) : '', ngayCuoi: nhipGoc.length ? ngayNgan(nhipGoc.at(-1).date) : '',
    ghiChuNhip: ngayIt.length
      ? t('dashboard.text.oddDays', { nhan: t(ngayIt.length === 1 ? 'dashboard.data.oneDay' : 'dashboard.data.manyDays'), ngay: ngayIt.join(', ') })
      : t('dashboard.text.paceNormal'),
    donCho: (d.recent_orders || []).slice(0, 6).map((o) => {
      const [nhan, mau, nen] = nhanTT(o.fulfill_status, t);
      return { ma: String(o.id).replace(/(\d{4})(?=\d)/g, '$1 ').trim(), ten: o.ref_id || '—', shop: o.store_name, trangThai: nhan, mau, nen, cho: cachDay(o.created_at, t) };
    }),
    nhip: nhipGoc.map((x) => ({
      h: Math.round((x.orders / max) * 96) + 'px',
      mau: x.orders <= 1 ? 'var(--color-warning)' : 'var(--color-accent-secondary)',
      tip: `${ngayNgan(x.date)}\n${t('dashboard.data.kpi.nOrders', { so: so(x.orders) })}`,
    })),
    shops: (d.shop_stats || []).slice(0, 5).map((s, i) => ({
      ten: s.shop_name, don: so(s.total),
      pct: pct(s.total, d.shop_stats[0]?.total || 1), mau: i === 0 ? 'var(--color-accent-primary)' : 'var(--color-accent-secondary)',
      tip: `${s.shop_name}\n${t('dashboard.data.kpi.nOrders', { so: so(s.total) })} · ${tien(s.paid_amount)}`,
    })),
  };
}

// ==================== B · CẤP CAO ====================
export function mauB(d, nguoiDung, t) {
  const nhan = t(`dashboard.labels.B`, { returnObjects: true }) || {};
  const o = d.overview || {}, vh = d.operations || {}, chuaThu = vh.unpaid || {};
  const tt = d.orders_by_fulfill_status || {};
  /* Dùng TRỌN khoảng người dùng chọn, không cắt cứng 14 ngày nữa — chọn 30 ngày
     mà biểu đồ chỉ vẽ 14 thì con số dưới tiêu đề và đường vẽ nói hai chuyện. */
  const dt = d.revenue_chart || [], don = d.order_count_chart || [];
  const gtDt = dt.map((x) => x.paid), gtDon = don.map((x) => x.orders);
  const maxDt = Math.max(1, ...gtDt), maxDon = Math.max(1, ...gtDon);
  const dinh = dt.reduce((a, x) => (x.paid > (a?.paid ?? -1) ? x : a), null);
  // Vị trí đỉnh trên đường: trước đây nhãn ghim cứng left:920px nên nó chỉ đúng
  // với đúng bộ số lúc dựng thiết kế. Nay tính từ chỉ số thật của ngày đỉnh.
  const iDinh = dinh ? dt.indexOf(dinh) : 0;
  const xDinh = dt.length > 1 ? (iDinh / (dt.length - 1)) * 1192 : 0;
  const yDinh = 190 - ((dinh?.paid || 0) / maxDt) * (190 - 16) - 8;
  const tongDon = Object.values(tt).reduce((a, b) => a + b, 0) || 1;
  const daTra = Number(o.total_orders) - (chuaThu.orders || 0);
  /* Nhãn trục: mỗi nhãn canh đúng vào điểm của nó, không chia đều ô.
     Chỉ bốn mốc như trước thì chọn 30 ngày mà dưới trục vẻn vẹn 4 con số, đọc
     ra rất khó biết đang ở đoạn nào. Nay hiện dày nhất có thể mà chữ không
     chồng nhau: ước lượng mỗi nhãn cần ~46px, còn bao nhiêu chỗ thì hiện bấy
     nhiêu. Điểm đầu bám mép trái, điểm cuối bám mép phải, còn lại canh giữa. */
  const soNhanToiDa = Math.max(2, Math.floor(1192 / 46));
  const buocNhan = Math.max(1, Math.ceil(dt.length / soNhanToiDa));
  const nhanTruc = dt
    .map((x, i) => ({ i, chu: ngayNgan(x.date) }))
    // Luôn giữ điểm cuối, nhưng nếu nó sát nhãn trước thì bỏ nhãn trước đi —
    // để cả hai thì hai con số chạm nhau ở mép phải.
    .filter(({ i }, _k, ds) => {
      const cuoi = dt.length - 1;
      if (i === cuoi) return true;
      if (i % buocNhan !== 0) return false;
      return cuoi - i >= buocNhan / 2;
    })
    .map(({ i, chu }) => ({
      chu,
      trai: (dt.length > 1 ? (i / (dt.length - 1)) * 100 : 50).toFixed(2) + '%',
      day: i === 0 ? '0' : i === dt.length - 1 ? '-100%' : '-50%',
    }));
  const dan = d.shop_stats || [];
  const tongTien = dan.reduce((a, s) => a + Number(s.paid_amount || 0), 0) || 1;

  return {
    t: nhan,
    kyBaoCao: new Date().toLocaleDateString(undefined, { month: 'long', year: 'numeric', timeZone: 'UTC' }).toUpperCase(),
    doanhThu: tienGon(o.revenue_collected ?? o.total_revenue), tangTruong: (Number(o.revenue_growth) || 0).toFixed(1).replace('.', ',') + '%',
    tienChuaThu: tienGon(chuaThu.amount),
    cauChuaThu: t('dashboard.text.unpaidOn', { so: so(chuaThu.orders) }),
    donXong: so(tt.shipped || 0),
    cauXong: t('dashboard.text.ofAllShipped', { pct: pct(tt.shipped || 0, tongDon) }),
    donTrungBinh: daTra > 0 ? tien(Number(o.revenue_collected ?? o.total_revenue) / daTra) : tien(0),
    cauDaTra: t('dashboard.text.overPaidOrders', { so: so(daTra) }),
    moTaBieuDo: dinh ? t('dashboard.text.peakDay', { tien: tienGon(dinh.paid), ngay: ngayNgan(dinh.date) }) : t('dashboard.text.last14'),
    nhanDinh: dinh ? `${ngayNgan(dinh.date)} · ${tienGon(dinh.paid)}` : '',
    nhanTruc,
    ghiChuShop: dan.length
      ? t('dashboard.text.shopShare', { ten: dan[0].shop_name, pct: pct(dan[0].paid_amount, tongTien) })
      : t('dashboard.text.noShopData'),
    viTriDinh: (dt.length > 1 ? (iDinh / (dt.length - 1)) * 100 : 0).toFixed(1) + '%',
    xDinh: xDinh.toFixed(1), yDinh: yDinh.toFixed(1),
    // Vùng chạm vô hình phủ lên đường: rê vào dải nào cũng bắt được ngày đó,
    // chứ bắt đúng nét vẽ 2px thì gần như không rê trúng.
    /* Dải chạm phải CANH GIỮA vào điểm của nó.
       Điểm thứ i nằm ở i/(n-1)*1192, nhưng trước đây tôi chia dải theo 1/n —
       hai bước khác nhau nên càng về cuối càng lệch, rê vào điểm này lại hiện
       ngày khác. Đúng là: bề rộng dải = khoảng cách giữa hai điểm, và dải lùi
       về trái nửa bề rộng để ôm lấy điểm. */
    diemCham: dt.map((x, i) => {
      const buoc = dt.length > 1 ? 1192 / (dt.length - 1) : 1192;
      const giua = dt.length > 1 ? (i / (dt.length - 1)) * 1192 : 596;
      const trai = Math.max(0, giua - buoc / 2);
      return {
        x: trai.toFixed(1),
        rong: Math.min(buoc, 1192 - trai).toFixed(1),
        tip: `${ngayNgan(x.date)}\n${tien(x.paid)} · ${t('dashboard.data.kpi.nOrders', { so: so(don[i]?.orders || 0) })}`,
      };
    }),
    duongDoanhThu: veDuong(gtDt, maxDt), duongDon: veDuong(gtDon, maxDon),
    vungDoanhThu: veDuong(gtDt, maxDt) + ' L1192 190 L0 190 Z',
    bangShop: dan.slice(0, 6).map((s, i) => ({
      hang: String(i + 1).padStart(2, '0'), ten: s.shop_name, don: so(s.total),
      tien: tien(s.paid_amount), pct: pct(s.paid_amount, dan[0].paid_amount || 1),
      tip: `${s.shop_name}\n${t('dashboard.data.kpi.nOrders', { so: so(s.total) })} · ${tien(s.paid_amount)}`,
      pctChu: pct(s.paid_amount, tongTien),
    })),
  };
}

// ==================== C · MÀN HÌNH XƯỞNG ====================

export function mauC(d, nguoiDung, t) {
  const nhan = t(`dashboard.labels.C`, { returnObjects: true }) || {};
  const p = d.operations?.production || {};
  const cd = p.stages || [], vt = p.positions || [], dk = p.difficulty || {};
  const maxCd = Math.max(1, ...cd.map((x) => x.total));
  const tongVt = vt.reduce((a, x) => a + x.count, 0) || 1;
  const maxVt = Math.max(1, ...vt.map((x) => x.count));
  const tongDk = (dk.easy || 0) + (dk.medium || 0) + (dk.hard || 0) || 1;
  const cuoi = vt.at(-1);
  const now = new Date();
  const maxDiem = Math.max(1, ...(d.operations?.top_staff || []).map((t) => t.score));
  const HUY = ['#f5c451', '#c8cdd4', '#c08457', '#565a56', '#565a56'];

  return {
    t: nhan,
    gio: gioUTC(now) + ' UTC',
    ngay: ngayNgan(now),
    moTaViTri: t('dashboard.text.posSummary', { tong: so(tongVt), ten: t(`dashboard.data.position.${vt[0]?.position}`, t('dashboard.data.frontMost')), pct: pct(vt[0]?.count || 0, tongVt) }),
    pctNhe: pct(dk.easy, tongDk), pctVua: pct(dk.medium, tongDk), pctNang: pct(dk.hard, tongDk),
    ghiChuViTri: cuoi
      ? t('dashboard.text.posNote', { ten: t(`dashboard.data.position.${cuoi.position}`, cuoi.position), so: so(cuoi.count), tong: so(tongVt) })
      : '',
    congDoan: cd.map((c, i) => ({
      ten: t(`dashboard.data.stage.${c.stage}`, c.stage), so: so(c.total),
      pct: pct(c.done, c.total), rong: pct(c.total, maxCd),
      mau: i === cd.length - 1 ? '#10b981' : 'var(--color-accent-primary)',
      ghi: c.done < c.total ? `Còn ${so(c.total - c.done)} lượt chưa xong` : t('dashboard.text.allDone'),
      tip: `${t(`dashboard.data.stage.${c.stage}`, c.stage)}\n${so(c.done)} / ${so(c.total)} · ${pct(c.done, c.total)}`,
    })),
    viTri: vt.map((v, i) => ({
      ten: t(`dashboard.data.position.${v.position}`, v.position), so: so(v.count),
      rong: pct(v.count, maxVt), mau: i === 0 ? 'var(--color-accent-primary)' : i < 3 ? 'var(--color-accent-secondary)' : '#6b4a2f',
      tip: `${t(`dashboard.data.position.${v.position}`, v.position)}\n${so(v.count)} · ${pct(v.count, tongVt)}`,
    })),
    tho: (d.operations?.top_staff || []).map((t, i) => ({
      hang: String(i + 1), mauHang: HUY[i] || '#565a56', ten: t.name,
      rong: pct(t.score, maxDiem),
      diem: so(t.score),
      tip: `${t.name}\n${so(t.score)} điểm · ${so(t.items)} lượt`,
    })),
  };
}

// ==================== D · PHÂN TÍCH ====================
export function mauD(d, nguoiDung, t) {
  const nhan = t(`dashboard.labels.D`, { returnObjects: true }) || {};
  const o = d.overview || {}, vh = d.operations || {}, kho = vh.stock_breakdown || {}, chuaThu = vh.unpaid || {};
  const tt = d.orders_by_fulfill_status || {};
  const don = (d.order_count_chart || []).slice(-14);
  const max = Math.max(1, ...don.map((x) => x.orders));
  const tongTT = Object.values(tt).reduce((a, b) => a + b, 0) || 1;
  const maxTT = Math.max(1, ...Object.values(tt));
  const daTra = Number(o.total_orders) - (chuaThu.orders || 0);
  const MAU_TT = { shipped: 'var(--color-success)', cancelled: 'var(--color-error)', closed: 'var(--color-text-tertiary)', new_order: 'var(--color-accent-primary)', in_stock: 'var(--color-info)' };
  const sp = d.top_products || [];
  const maxSp = Math.max(1, ...sp.map((x) => Number(x.total_quantity)));
  const huy = d.cancelled_by_seller || [];
  const maxHuy = Math.max(1, ...huy.map((x) => Number(x.cancelled)));

  return {
    t: nhan,
    tomTat: t('dashboard.text.overview', { don: so(o.total_orders), bienThe: so(kho.total_variants), nguoiDung: so(o.total_users) }),
    nhanBieuDo: t('dashboard.text.ordersByDay', { so: don.length }),
    ngayDau: don.length ? ngayNgan(don[0].date) : '', ngayCuoi: don.length ? ngayNgan(don.at(-1).date) : '',
    trungBinh: 'TB ' + so(don.length ? don.reduce((a, x) => a + x.orders, 0) / don.length : 0),
    nhanKho: t('dashboard.text.stockLabel', { so: so(kho.total_variants) }),
    pctHetHang: pct(kho.out_of_stock, kho.total_variants),
    pctSapHet: pct(kho.low_stock, kho.total_variants),
    pctDuHang: pct(kho.healthy, kho.total_variants),
    soNho: [
      { nhan: t('dashboard.data.kpi.ordersPeriod'), gt: so(o.orders_this_period), phu: t('dashboard.data.kpi.vsPrev', { pct: (Number(o.orders_growth) >= 0 ? '+' : '') + (Number(o.orders_growth) || 0).toFixed(1).replace('.', ',') + '%' }), mau: Number(o.orders_growth) >= 0 ? 'var(--color-success)' : 'var(--color-error)' },
      { nhan: t('dashboard.data.kpi.revenue'), gt: tienGon(o.revenue_collected ?? o.total_revenue), phu: t('dashboard.data.kpi.collected'), mau: 'var(--color-text-tertiary)' },
      { nhan: t('dashboard.data.kpi.pendingCash'), gt: tienGon(chuaThu.amount), phu: t('dashboard.data.kpi.nOrders', { so: so(chuaThu.orders) }), mau: 'var(--color-warning)' },
      { nhan: t('dashboard.data.kpi.cancelRate'), gt: pct(tt.cancelled || 0, tongTT), phu: t('dashboard.data.kpi.nOrders', { so: so(tt.cancelled || 0) }), mau: 'var(--color-error)' },
      { nhan: t('dashboard.data.kpi.avgOrder'), gt: daTra > 0 ? tien(Number(o.revenue_collected ?? o.total_revenue) / daTra) : tien(0), phu: t('dashboard.data.kpi.overNOrders', { so: so(daTra) }), mau: 'var(--color-text-tertiary)' },
      { nhan: t('dashboard.data.kpi.users'), gt: so(o.total_users), phu: t('dashboard.data.kpi.nShops', { so: so((d.shop_stats || []).length) }), mau: 'var(--color-text-tertiary)' },
    ],
    cot: don.map((x) => ({
      h: Math.round((x.orders / max) * 78) + 'px',
      mau: x.orders <= 1 ? 'var(--color-warning)' : 'var(--color-accent-secondary)',
      tip: `${ngayNgan(x.date)}\n${t('dashboard.data.kpi.nOrders', { so: so(x.orders) })}`,
    })),
    trangThai: Object.entries(tt).sort((a, b) => b[1] - a[1]).slice(0, 5).map(([k, v]) => ({
      ten: nhanTT(k, t)[0], so: so(v), rong: pct(v, maxTT), mau: MAU_TT[k] || 'var(--color-text-tertiary)',
      tip: `${nhanTT(k, t)[0]}\n${so(v)} · ${pct(v, tongTT)}`,
    })),
    kho: [
      { ten: t('dashboard.data.stock.out'), so: so(kho.out_of_stock), mau: 'var(--color-error)' },
      { ten: t('dashboard.data.stock.low'), so: so(kho.low_stock), mau: 'var(--color-warning)' },
      { ten: t('dashboard.data.stock.ok'), so: so(kho.healthy), mau: 'var(--color-success)' },
    ],
    tomTatHuy: t('dashboard.text.cancelSummary', {
      so: so(huy.reduce((a, x) => a + Number(x.cancelled || 0), 0)),
      tien: tienGon(huy.reduce((a, x) => a + Number(x.amount || 0), 0)),
    }),
    // Tô màu theo tỷ lệ huỷ RIÊNG của seller: dưới 5% coi như bình thường,
    // 5-10% đáng để ý, trên 10% là bất thường cần hỏi lại.
    donHuy: huy.map((x) => ({
      ten: x.username,
      huy: so(x.cancelled),
      tong: so(x.orders),
      tyLe: (Number(x.cancel_rate) || 0).toFixed(1).replace('.', ',') + '%',
      mauTyLe: Number(x.cancel_rate) >= 10 ? 'var(--color-error)'
        : Number(x.cancel_rate) >= 5 ? 'var(--color-warning)' : 'var(--color-text-secondary)',
      tien: tien(x.amount),
      // Don resend: seller danh dau bang duoi `_refund` o ref_id
      resend: so(x.resend || 0),
      mauResend: Number(x.resend) > 0 ? 'var(--color-warning)' : 'var(--color-text-muted)',
      tipResend: Number(x.resend) > 0
        ? `${so(x.resend)} đơn resend · ${tien(x.resend_amount)}`
        : 'Không có đơn resend',
      rong: pct(Number(x.cancelled), maxHuy),
      tip: `${x.username}\n${so(x.cancelled)}/${so(x.orders)} đơn · ${(Number(x.cancel_rate) || 0)}% · ${tien(x.amount)}`,
    })),
    sanPham: sp.map((x) => ({
      ten: x.product_name, sl: so(x.total_quantity),
      tien: tien(x.total_revenue), 
      tb: Number(x.total_quantity) > 0 ? tien(Number(x.total_revenue) / Number(x.total_quantity)) : tien(0),
      rong: pct(Number(x.total_quantity), maxSp),
      tip: `${x.product_name}\n${so(x.total_quantity)} chiếc · ${tien(x.total_revenue)}`,
    })),
  };
}

// ==================== E · CHO SELLER ====================
export function mauE(d, nguoiDung, t) {
  const nhan = t(`dashboard.labels.E`, { returnObjects: true }) || {};
  const o = d.overview || {}, tt = d.orders_by_fulfill_status || {};
  const don = d.order_count_chart || [];
  // Dem DU so don trong khoang dang loc — truoc day lay don.at(-1) (ngay
  // cuoi) nen doi filter 7/30 ngay ma the "Don cua ban" van tro tro mot ngay.
  const donKy = don.reduce((a, x) => a + (Number(x.orders) || 0), 0);
  const homNayUTC = new Date().toISOString().slice(0, 10);
  const motNgay = don.length <= 1;
  const laHomNay = motNgay && (!don.length || String(don[0].date).slice(0, 10) === homNayUTC);
  const tongTT = Object.values(tt).reduce((a, b) => a + b, 0) || 1;
  const soDu = Number(o.wallet_balance) || 0;
  const daTra = Number(o.total_orders) || 1;
  const donTB = Number(o.total_revenue) / daTra || 1;
  const conDatDuoc = Math.floor(soDu / donTB);
  // Lời chào bám giờ máy người xem — nó nói về NGƯỜI, không phải về dữ liệu,
  // nên chào "buổi sáng" theo đồng hồ họ đang nhìn mới đúng.
  const gio = new Date().getHours();
  const chao = t(gio < 11 ? 'dashboard.data.greet.morning' : gio < 18 ? 'dashboard.data.greet.afternoon' : 'dashboard.data.greet.evening');
  const dangCho = (tt.new_order || 0) + (tt.on_hold || 0);

  return {
    t: nhan,
    loiChao: t('dashboard.data.seller.hello', { chao, ten: nguoiDung?.username || nguoiDung?.name || t('dashboard.data.greet.you') }),
    donHomNay: t('dashboard.data.seller.nOrders', { so: so(donKy) }),
    cauDonHomNay: laHomNay
      ? t('dashboard.data.seller.intoLine')
      : motNgay
        ? t('dashboard.data.seller.intoLineDay', { ngay: ngayNgan(don[0]?.date) })
        : t('dashboard.data.seller.intoLineRange', { so: so(don.length) }),
    ghiChuDon: dangCho > 0 ? t('dashboard.data.seller.waiting', { so: so(dangCho) }) : t('dashboard.text.nothingWaiting'),
    soDu: tien(soDu),
    cauSoDu: conDatDuoc > 0 ? `đủ cho khoảng ${so(conDatDuoc)} đơn nữa.` : t('dashboard.text.notEnough'),
    ghiChuSoDu: conDatDuoc < 10 ? t('dashboard.text.topUp') : t('dashboard.text.balanceFine'),
    donDaGiao: t('dashboard.data.seller.nOrders', { so: so(tt.shipped || 0) }), tongTien: tienGon(o.revenue_collected ?? o.total_revenue),
    ghiChuGiao: t('dashboard.text.cancelNote', { pct: pct(tt.cancelled || 0, tongTT) }),
    goiYTieuDe: t('dashboard.text.suggestTitle'), goiYMoTa: t('dashboard.text.suggestBody'),
    dangChay: (d.recent_orders || []).slice(0, 3).map((r) => {
      const buoc = ['new_order', 'producing', 'qc_pass', 'shipped'].indexOf(r.fulfill_status) + 1 || 1;
      return {
        ma: String(r.id).replace(/(\d{4})(?=\d)/g, '$1 ').trim(), ten: r.ref_id || '—',
        mo: t('dashboard.data.ago.placed', { lau: cachDay(r.created_at, t) }),
        buoc: ['received', 'embroider', 'qc', 'sent'].map((k, i) => ({ ten: t(`dashboard.data.step.${k}`),
          chamNen: i < buoc ? 'var(--color-accent-primary)' : 'var(--color-bg-secondary)', chamVien: i < buoc ? 'var(--color-accent-primary)' : 'var(--color-border-secondary)',
          duong: i < buoc - 1 ? 'var(--color-accent-primary)' : 'var(--color-border-primary)',
          chu: i < buoc ? 'var(--color-text-primary)' : 'var(--color-text-muted)', dam: i === buoc - 1 ? '600' : '400',
        })),
      };
    }),
  };
}

/* Mỗi hàm trả thêm khoá `t` — gói nhãn tĩnh của bản thiết kế, lấy từ
   dashboard.labels.<mã>. Nhờ vậy chữ trong thiết kế cũng đổi theo ngôn ngữ mà
   file .dc.html không phải biết gì về i18n. */
export const BO_NOI = { A: mauA, B: mauB, C: mauC, D: mauD, E: mauE };
