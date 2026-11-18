import React from 'react';

/* ĐƯỢC SINH TỰ ĐỘNG từ MauB.dc.html — không sửa tay.
   Sửa file .dc.html trong .design-dashboard/ rồi chạy lại chuyendoi.mjs. */

export const layDuLieu = () => {
    const tien = [1243.25,1152.04,845.45,23.50,1344.91,1020.67,1006.22,1096.69,1657.64,493.73,6.49,2578.59,1672.68,377.75];
    const don  = [41,48,38,1,62,48,44,47,65,26,1,120,71,19];
    const W = 1192, H = 190;
    const duong = (ds, max) => ds.map((v, i) => {
      const x = (i / (ds.length - 1)) * W;
      const y = H - (v / max) * (H - 16) - 8;
      return (i ? 'L' : 'M') + x.toFixed(1) + ' ' + y.toFixed(1);
    }).join(' ');
    const maxTien = Math.max(...tien), maxDon = Math.max(...don);
    return {
      nhanTruc: ['06/08','08/08','10/08','12/08','14/08','16/08','19/08'].map((c, i, a) => ({
        chu: c, trai: (i / (a.length - 1) * 100).toFixed(1) + '%',
        day: i === 0 ? '0' : i === a.length - 1 ? '-100%' : '-50%',
      })),
      viTriDinh: '77%', xDinh: '1009', yDinh: '16',
      cauChuaThu: 'chưa thu trên 170 đơn',
      cauXong: '96,5% tổng đơn đã giao xong',
      cauDaTra: 'Trên 8.965 đơn đã thanh toán',
      kyBaoCao: 'THÁNG 8/2026', doanhThu: '186.244 ₫', tangTruong: '12,4%',
      tienChuaThu: '3.576 ₫', donChuaThu: '170', donXong: '8.813', pctXong: '96,5%',
      donTrungBinh: '20,77 ₫', donDaTra: '8.965',
      moTaBieuDo: '14 ngày gần nhất · đỉnh 2.578 ₫ ngày 17/08', nhanDinh: '17/08 · 2.578 ₫',
      ghiChuShop: 'felineez chiếm 87,8% — rủi ro tập trung đáng lưu ý',
      duongDoanhThu: duong(tien, maxTien),
      duongDon: duong(don, maxDon),
      vungDoanhThu: duong(tien, maxTien) + ' L' + W + ' ' + H + ' L0 ' + H + ' Z',
      bangShop: [
        { hang: '01', ten: 'felineez',    don: '8.084', tien: '163.465,54 ₫', pct: '100%',  pctChu: '87,8%' },
        { hang: '02', ten: 'Simple Hub',  don: '278',   tien: '7.671,69 ₫',   pct: '4.7%',  pctChu: '4,1%'  },
        { hang: '03', ten: 'Etsy-Gafile', don: '197',   tien: '4.901,50 ₫',   pct: '3.0%',  pctChu: '2,6%'  },
        { hang: '04', ten: 'Bug_Media',   don: '184',   tien: '3.574,74 ₫',   pct: '2.2%',  pctChu: '1,9%'  },
        { hang: '05', ten: 'HuloStore',   don: '102',   tien: '3.101,72 ₫',   pct: '1.9%',  pctChu: '1,7%'  },
        { hang: '06', ten: 'Etsy-Fela',   don: '64',    tien: '1.550,98 ₫',   pct: '0.9%',  pctChu: '0,8%'  },
      ],
    };
};

const CSS = `
    *{box-sizing:border-box}
    .dc-goc {margin:0;background:var(--color-bg-primary);font-family:neue-haas-unica,pragmatica-web,"Helvetica Neue",Helvetica,Arial,sans-serif;color:var(--color-text-primary);-webkit-font-smoothing:antialiased}
    a{color:var(--color-accent-primary);text-decoration:none} a:hover{color:var(--color-accent-hover)}
    .num{font-variant-numeric:tabular-nums}
  `;

/* duLieu la du lieu that tu API. Khong truyen thi dung so mau trong ban
   thiet ke — nho vay ban thiet ke van mo doc lap duoc, va sinh lai file nay
   khong bao gio lam mat phan noi du lieu (phan do nam o boDuLieu.js). */
export default function MauB({ duLieu }) {
  const v = duLieu ?? layDuLieu();
  return (
    <>
      <style>{CSS}</style>
      <div className="dc-goc">
      <div className="dcm-khung" style={{ "width": "100%", "maxWidth": "1400px", "minHeight": "820px", "padding": "36px 44px", "display": "flex", "flexDirection": "column", "gap": "30px" }}>
      
        <div>
          <p style={{ "margin": "0", "fontSize": "11.5px", "fontWeight": "600", "letterSpacing": ".09em", "color": "var(--color-text-muted)" }}>LEMIEX EMBROIDERY · {v.kyBaoCao}</p>
          <h1 style={{ "margin": "8px 0 0", "fontSize": "27px", "fontWeight": "700", "letterSpacing": "-.025em" }}>{v.t.tinhHinhKinhDoanh}</h1>
        </div>
      
        {/* CON SỐ CHỦ ĐẠO */}
        <div className="dcm-ba" style={{ "display": "grid", "gridTemplateColumns": "1.35fr 1fr 1fr", "gap": "34px", "paddingBottom": "30px", "borderBottom": "1px solid var(--color-border-primary)" }}>
          <div>
            <p style={{ "margin": "0 0 10px", "fontSize": "12.5px", "color": "var(--color-text-tertiary)" }}>{v.t.doanhThuDaThu}</p>
            <div style={{ "display": "flex", "alignItems": "baseline", "gap": "12px" }}>
              <span className="num dcm-so-lon" style={{ "fontSize": "46px", "fontWeight": "700", "letterSpacing": "-.03em", "lineHeight": "1" }}>{v.doanhThu}</span>
              <span style={{ "display": "inline-flex", "alignItems": "center", "gap": "3px", "fontSize": "13px", "fontWeight": "600", "color": "var(--color-success)" }}>
                <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.6" strokeLinecap="round" strokeLinejoin="round"><path d="M6 15l6-6 6 6" /></svg>
                {v.tangTruong}
              </span>
            </div>
            <p style={{ "margin": "9px 0 0", "fontSize": "12.5px", "color": "var(--color-text-secondary)" }}>
              {v.t.con} <span className="num" style={{ "fontWeight": "600" }}>{v.tienChuaThu}</span> {v.cauChuaThu}
            </p>
          </div>
      
          <div>
            <p style={{ "margin": "0 0 10px", "fontSize": "12.5px", "color": "var(--color-text-tertiary)" }}>{v.t.donHoanTat}</p>
            <div className="num dcm-so-lon" style={{ "fontSize": "46px", "fontWeight": "700", "letterSpacing": "-.03em", "lineHeight": "1" }}>{v.donXong}</div>
            <p style={{ "margin": "9px 0 0", "fontSize": "12.5px", "color": "var(--color-text-secondary)" }}>{v.cauXong}</p>
          </div>
      
          <div>
            <p style={{ "margin": "0 0 10px", "fontSize": "12.5px", "color": "var(--color-text-tertiary)" }}>{v.t.giaTriDonTrungBinh}</p>
            <div className="num dcm-so-lon" style={{ "fontSize": "46px", "fontWeight": "700", "letterSpacing": "-.03em", "lineHeight": "1" }}>{v.donTrungBinh}</div>
            <p style={{ "margin": "9px 0 0", "fontSize": "12.5px", "color": "var(--color-text-secondary)" }}>{v.cauDaTra}</p>
          </div>
        </div>
      
        {/* ĐƯỜNG DOANH THU */}
        <div>
          <div className="dcm-dong-dau" style={{ "display": "flex", "alignItems": "flex-end", "justifyContent": "space-between", "marginBottom": "20px" }}>
            <div>
              <h2 style={{ "margin": "0", "fontSize": "15px", "fontWeight": "600" }}>{v.t.doanhThuTheoNgay}</h2>
              <p style={{ "margin": "3px 0 0", "fontSize": "12.5px", "color": "var(--color-text-tertiary)" }}>{v.moTaBieuDo}</p>
            </div>
            <div style={{ "display": "flex", "gap": "18px", "fontSize": "12px", "color": "var(--color-text-tertiary)" }}>
              <span style={{ "display": "inline-flex", "alignItems": "center", "gap": "6px" }}><span style={{ "width": "16px", "height": "2px", "background": "var(--color-accent-primary)", "display": "inline-block" }}></span>Doanh thu</span>
              <span style={{ "display": "inline-flex", "alignItems": "center", "gap": "6px" }}><span style={{ "width": "16px", "height": "2px", "background": "var(--color-border-secondary)", "display": "inline-block" }}></span>{v.t.soDon}</span>
            </div>
          </div>
      
          <div style={{ "position": "relative", "height": "190px", "borderBottom": "1px solid var(--color-border-primary)" }}>
            <svg viewBox="0 0 1192 190" preserveAspectRatio="none" style={{ "width": "100%", "height": "190px", "display": "block" }}>
              <defs>
                <linearGradient id="gDoanhThu" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="0%" stopColor="var(--color-accent-primary)" stopOpacity="0.16" />
                  <stop offset="100%" stopColor="var(--color-accent-primary)" stopOpacity="0" />
                </linearGradient>
              </defs>
              <path d={v.vungDoanhThu} fill="url(#gDoanhThu)" />
              <path d={v.duongDon} fill="none" stroke="var(--color-border-secondary)" strokeWidth="1.6" strokeLinejoin="round" />
              <path d={v.duongDoanhThu} fill="none" stroke="var(--color-accent-primary)" strokeWidth="2.2" strokeLinejoin="round" strokeLinecap="round" />
              <circle cx={v.xDinh} cy={v.yDinh} r="4" fill="var(--color-accent-primary)" />
                {(v.diemCham || []).map((c, $index) => (<React.Fragment key={$index}>
                  <rect data-tip={c.tip} x={c.x} y="0" width={c.rong} height="190" fill="transparent" />
                </React.Fragment>))}
            </svg>
            <div style={{ "position": "absolute", "left": v.viTriDinh, "top": "-6px", "transform": "translateX(-50%)", "background": "var(--color-text-primary)", "color": "var(--color-bg-secondary)", "padding": "5px 9px", "borderRadius": "4px", "fontSize": "11.5px", "whiteSpace": "nowrap" }}>
              <span className="num">{v.nhanDinh}</span>
            </div>
          </div>
          <div style={{ "position": "relative", "height": "16px", "marginTop": "9px", "fontSize": "10.5px", "color": "var(--color-text-muted)" }}>
            {(v.nhanTruc || []).map((nh, $index) => (<React.Fragment key={$index}>
              <span style={{ "position": "absolute", "left": nh.trai, "transform": `translateX(${nh.day})`, "whiteSpace": "nowrap" }}>{nh.chu}</span>
            </React.Fragment>))}
          </div>
        </div>
      
        {/* BẢNG XẾP HẠNG CỬA HÀNG */}
        <div className="dcm-bang" style={{ "flexGrow": "1" }}>
          <h2 style={{ "margin": "0 0 4px", "fontSize": "15px", "fontWeight": "600" }}>{v.t.cuaHangTheoDoanhThu}</h2>
          <p style={{ "margin": "0 0 16px", "fontSize": "12.5px", "color": "var(--color-text-tertiary)" }}>{v.ghiChuShop}</p>
      
          <div className="dcm-hang" style={{ "display": "grid", "gridTemplateColumns": "26px 1fr 108px 128px 74px", "gap": "14px", "padding": "0 0 9px", "borderBottom": "1px solid var(--color-border-primary)", "fontSize": "11.5px", "fontWeight": "600", "letterSpacing": ".05em", "color": "var(--color-text-muted)" }}>
            <span></span><span>{v.t.cuaHang}</span>
            <span style={{ "textAlign": "right" }}>{v.t.don}</span>
            <span style={{ "textAlign": "right" }}>DOANH THU</span>
            <span style={{ "textAlign": "right" }}>{v.t.tyTrong}</span>
          </div>
      
          {(v.bangShop || []).map((s, $index) => (<React.Fragment key={$index}>
            <div className="dcm-hang" style={{ "display": "grid", "gridTemplateColumns": "26px 1fr 108px 128px 74px", "gap": "14px", "alignItems": "center", "padding": "13px 0", "borderBottom": "1px solid var(--color-border-light)" }}>
              <span className="num" style={{ "fontSize": "12px", "color": "var(--color-text-muted)" }}>{s.hang}</span>
              <span style={{ "fontSize": "13.5px", "fontWeight": "500" }}>{s.ten}</span>
              <span className="num" style={{ "fontSize": "13px", "textAlign": "right", "color": "var(--color-text-secondary)" }}>{s.don}</span>
              <span className="num" style={{ "fontSize": "13.5px", "textAlign": "right", "fontWeight": "600" }}>{s.tien}</span>
              <div style={{ "display": "flex", "alignItems": "center", "gap": "8px", "justifyContent": "flex-end" }}>
                <div data-tip={s.tip} style={{ "width": "34px", "height": "4px", "background": "var(--color-bg-tertiary)", "borderRadius": "2px", "overflow": "hidden" }}>
                  <div style={{ "height": "100%", "width": s.pct, "background": "var(--color-accent-primary)" }}></div>
                </div>
                <span className="num" style={{ "fontSize": "12px", "color": "var(--color-text-tertiary)", "minWidth": "34px", "textAlign": "right" }}>{s.pctChu}</span>
              </div>
            </div>
          </React.Fragment>))}
        </div>
      </div>
      </div>
    </>
  );
}
