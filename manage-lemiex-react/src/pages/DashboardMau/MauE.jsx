import React from 'react';

/* ĐƯỢC SINH TỰ ĐỘNG từ MauE.dc.html — không sửa tay.
   Sửa file .dc.html trong .design-dashboard/ rồi chạy lại chuyendoi.mjs. */

export const layDuLieu = () => {
    const buoc = (n) => ['Nhận đơn', 'Thêu', 'Kiểm hàng', 'Đã gửi'].map((ten, i) => ({
      ten,
      chamNen:  i < n ? 'var(--color-accent-primary)' : 'var(--color-bg-secondary)',
      chamVien: i < n ? 'var(--color-accent-primary)' : 'var(--color-border-secondary)',
      duong:    i < n - 1 ? 'var(--color-accent-primary)' : 'var(--color-border-primary)',
      chu:      i < n ? 'var(--color-text-primary)' : 'var(--color-text-muted)',
      dam:      i === n - 1 ? '600' : '400',
    }));
    return {
      loiChao: 'Chào buổi sáng, Simple Hub',
      donHomNay: '19 đơn', cauDonHomNay: 'vào xưởng hôm nay, tất cả đã có file thêu.',
      ghiChuDon: 'Không đơn nào đang chờ bạn xử lý.',
      soDu: '112,18 ₫', cauSoDu: 'đủ cho khoảng 5 đơn nữa.',
      ghiChuSoDu: 'Nên nạp thêm trước cuối tuần để đơn không bị treo.',
      donDaGiao: '278 đơn', tongTien: '7.671 ₫',
      ghiChuGiao: 'Tỷ lệ huỷ 1,6% — thấp hơn mức chung của hệ thống.',
      dangChay: [
        { ma: '5958 8012', ten: 'Comfort Colors 1717 · Black · S', mo: 'Đặt 2 giờ trước',  buoc: buoc(2) },
        { ma: '5958 7744', ten: 'Gildan 18000 · Ash · 3XL',        mo: 'Đặt 5 giờ trước',  buoc: buoc(3) },
        { ma: '5958 7690', ten: '1010 Baby tee · White · M',       mo: 'Đặt hôm qua',      buoc: buoc(4) },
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
export default function MauE({ duLieu }) {
  const v = duLieu ?? layDuLieu();
  return (
    <>
      <style>{CSS}</style>
      <div className="dc-goc">
      <div className="dcm-khung" style={{ "width": "100%", "maxWidth": "1400px", "minHeight": "820px", "padding": "34px 40px", "display": "flex", "flexDirection": "column", "gap": "20px" }}>
      
        <div>
          <h1 style={{ "margin": "0", "fontSize": "24px", "fontWeight": "700", "letterSpacing": "-.02em" }}>{v.loiChao}</h1>
          <p style={{ "margin": "6px 0 0", "fontSize": "14px", "color": "var(--color-text-secondary)" }}>{v.t.dayLaNhungGiDa}</p>
        </div>
      
        {/* BA CÂU CHUYỆN */}
        <div className="dcm-l3" style={{ "display": "grid", "gridTemplateColumns": "repeat(3,minmax(0,1fr))", "gap": "16px" }}>
      
          <div style={{ "background": "var(--color-bg-secondary)", "border": "1px solid var(--color-border-light)", "borderRadius": "8px", "boxShadow": "0 1px 3px rgba(0,0,0,.06)", "padding": "22px 24px" }}>
            <div style={{ "display": "flex", "alignItems": "center", "gap": "9px", "marginBottom": "16px" }}>
              <span style={{ "width": "30px", "height": "30px", "borderRadius": "7px", "background": "var(--color-accent-subtle)", "display": "inline-flex", "alignItems": "center", "justifyContent": "center" }}>
                <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="var(--color-accent-primary)" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M3 6h18l-2 12H5L3 6Z" /><path d="M9 10v4" /><path d="M15 10v4" /></svg>
              </span>
              <span style={{ "fontSize": "13.5px", "fontWeight": "600", "color": "var(--color-text-secondary)" }}>{v.t.donCuaBan}</span>
            </div>
            <p style={{ "margin": "0", "fontSize": "19px", "lineHeight": "1.5", "fontWeight": "500" }}>
              <span className="num" style={{ "fontWeight": "700" }}>{v.donHomNay}</span> {v.cauDonHomNay}
            </p>
            <p style={{ "margin": "14px 0 0", "fontSize": "13.5px", "color": "var(--color-text-tertiary)", "lineHeight": "1.55" }}>
              {v.ghiChuDon}
            </p>
          </div>
      
          <div style={{ "background": "var(--color-bg-secondary)", "border": "1px solid var(--color-border-light)", "borderRadius": "8px", "boxShadow": "0 1px 3px rgba(0,0,0,.06)", "padding": "22px 24px" }}>
            <div style={{ "display": "flex", "alignItems": "center", "gap": "9px", "marginBottom": "16px" }}>
              <span style={{ "width": "30px", "height": "30px", "borderRadius": "7px", "background": "var(--color-warning-light)", "display": "inline-flex", "alignItems": "center", "justifyContent": "center" }}>
                <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="var(--color-warning)" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><rect x="2" y="6" width="20" height="13" rx="2" /><path d="M2 11h20" /></svg>
              </span>
              <span style={{ "fontSize": "13.5px", "fontWeight": "600", "color": "var(--color-text-secondary)" }}>{v.t.viCuaBan}</span>
            </div>
            <p style={{ "margin": "0", "fontSize": "19px", "lineHeight": "1.5", "fontWeight": "500" }}>
              {v.t.soDu} <span className="num" style={{ "fontWeight": "700" }}>{v.soDu}</span> — {v.cauSoDu}
            </p>
            <p style={{ "margin": "14px 0 0", "fontSize": "13.5px", "color": "var(--color-warning)", "lineHeight": "1.55", "fontWeight": "500" }}>
              {v.ghiChuSoDu}
            </p>
          </div>
      
          <div style={{ "background": "var(--color-bg-secondary)", "border": "1px solid var(--color-border-light)", "borderRadius": "8px", "boxShadow": "0 1px 3px rgba(0,0,0,.06)", "padding": "22px 24px" }}>
            <div style={{ "display": "flex", "alignItems": "center", "gap": "9px", "marginBottom": "16px" }}>
              <span style={{ "width": "30px", "height": "30px", "borderRadius": "7px", "background": "var(--color-success-light)", "display": "inline-flex", "alignItems": "center", "justifyContent": "center" }}>
                <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="var(--color-success)" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M5 12l5 5L20 7" /></svg>
              </span>
              <span style={{ "fontSize": "13.5px", "fontWeight": "600", "color": "var(--color-text-secondary)" }}>{v.t.daGiao}</span>
            </div>
            <p style={{ "margin": "0", "fontSize": "19px", "lineHeight": "1.5", "fontWeight": "500" }}>
              <span className="num" style={{ "fontWeight": "700" }}>{v.donDaGiao}</span> {v.t.daToiTayKhachTong} <span className="num" style={{ "fontWeight": "700" }}>{v.tongTien}</span>.
            </p>
            <p style={{ "margin": "14px 0 0", "fontSize": "13.5px", "color": "var(--color-text-tertiary)", "lineHeight": "1.55" }}>
              {v.ghiChuGiao}
            </p>
          </div>
        </div>
      
        {/* TIẾN ĐỘ ĐƠN ĐANG CHẠY */}
        <div style={{ "background": "var(--color-bg-secondary)", "border": "1px solid var(--color-border-light)", "borderRadius": "8px", "boxShadow": "0 1px 3px rgba(0,0,0,.06)", "padding": "24px 26px" }}>
          <h2 style={{ "margin": "0 0 3px", "fontSize": "15px", "fontWeight": "600" }}>{v.t.donDangChay}</h2>
          <p style={{ "margin": "0 0 22px", "fontSize": "13.5px", "color": "var(--color-text-tertiary)" }}>{v.t.bamVaoDonBatKy}</p>
      
          {(v.dangChay || []).map((d, $index) => (<React.Fragment key={$index}>
            <div style={{ "padding": "16px 0", "borderTop": "1px solid var(--color-border-light)" }}>
              <div className="dcm-dong-dau" style={{ "display": "flex", "alignItems": "center", "justifyContent": "space-between", "marginBottom": "13px" }}>
                <div className="dcm-nhom-dau" style={{ "display": "flex", "alignItems": "baseline", "gap": "12px" }}>
                  <span className="num" style={{ "fontSize": "14px", "fontWeight": "600" }}>{d.ma}</span>
                  <span style={{ "fontSize": "13.5px", "color": "var(--color-text-secondary)" }}>{d.ten}</span>
                </div>
                <span style={{ "fontSize": "13px", "color": "var(--color-text-tertiary)" }}>{d.mo}</span>
              </div>
      
              <div style={{ "display": "flex", "alignItems": "center", "gap": "0" }}>
                {(d.buoc || []).map((b, $index) => (<React.Fragment key={$index}>
                  <div style={{ "flexGrow": "1", "display": "flex", "flexDirection": "column", "gap": "8px" }}>
                    <div style={{ "display": "flex", "alignItems": "center", "gap": "0" }}>
                      <span style={{ "width": "15px", "height": "15px", "borderRadius": "50%", "background": b.chamNen, "border": `2px solid ${b.chamVien}`, "flexShrink": "0" }}></span>
                      <div style={{ "height": "2px", "flexGrow": "1", "background": b.duong }}></div>
                    </div>
                    <span style={{ "fontSize": "12.5px", "color": b.chu, "fontWeight": b.dam }}>{b.ten}</span>
                  </div>
                </React.Fragment>))}
              </div>
            </div>
          </React.Fragment>))}
        </div>
      
        </div>
      </div>
    </>
  );
}
