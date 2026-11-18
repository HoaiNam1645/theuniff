import React from 'react';

/* ĐƯỢC SINH TỰ ĐỘNG từ MauA.dc.html — không sửa tay.
   Sửa file .dc.html trong .design-dashboard/ rồi chạy lại chuyendoi.mjs. */

export const layDuLieu = () => {
    const cao = [41,48,38,1,62,48,44,47,65,26,1,120,71,19];
    const max = Math.max(...cao);
    return {
      cauCapNhat: 'Cập nhật 19/08/2026 · 03:40 · dữ liệu trực tiếp',
      cauHetHang: 'biến thể trên tổng 769 —',
      cauChuyen: '47 đơn đang trong chuyền',
      cauTrungBinh: 'Trung bình 45 đơn/ngày',
      capNhat: '19/08/2026 · 03:40',
      hetHang: '243', tongBienThe: '769', pctHetHang: '31,6%', sapHet: '725',
      donChuaThu: '170', tienChuaThu: '3.576,07 ₫', donMoi: '25',
      soTrongChuyen: '47', soXacNhan: '3', soCoVai: '15', soDangTheu: '2', soTamGiu: '2',
      tbNgay: '45', ngayDau: '06/08', ngayCuoi: '19/08',
      ghiChuNhip: 'Các ngày 09/08, 16/08 chỉ có 1 đơn — nghi lỗi đồng bộ',
      donCho: [
        { ma: '5958 8012', ten: 'Comfort Colors 1717 — Unisex Garment-Dyed Tee', shop: 'felineez',    trangThai: 'Đang thêu', mau: 'var(--color-accent-primary)', nen: 'var(--color-accent-subtle)', cho: '2 giờ' },
        { ma: '5958 7744', ten: 'Gildan 18000 — Heavy Blend Crewneck Sweatshirt', shop: 'Simple Hub',  trangThai: 'Đã lấy vải', mau: 'var(--color-success)', nen: 'var(--color-success-light)', cho: '5 giờ' },
        { ma: '5958 7712', ten: 'Embroidered Organ Friends Sweatshirt',           shop: 'Etsy-Gafile', trangThai: 'Đã lấy vải', mau: 'var(--color-success)', nen: 'var(--color-success-light)', cho: '6 giờ' },
        { ma: '5958 7690', ten: '1010 — Baby tee, American Goose Tank Top',        shop: 'Bug_Media',   trangThai: 'Tạm giữ',   mau: 'var(--color-warning)', nen: 'var(--color-warning-light)', cho: '1 ngày' },
        { ma: '5958 7655', ten: 'QUARTER ZIP Jerzees 995M',                        shop: 'HuloStore',   trangThai: 'Xác nhận',  mau: 'var(--color-text-tertiary)', nen: 'var(--color-bg-tertiary)', cho: '1 ngày' },
        { ma: '5958 7601', ten: 'Smiling Friends Embroidered Sweatshirt',          shop: 'felineez',    trangThai: 'Xác nhận',  mau: 'var(--color-text-tertiary)', nen: 'var(--color-bg-tertiary)', cho: '2 ngày' },
      ],
      nhip: cao.map((v) => ({ h: Math.round((v / max) * 96) + 'px', mau: v <= 1 ? 'var(--color-warning)' : 'var(--color-accent-secondary)' })),
      shops: [
        { ten: 'felineez',    don: '8.084', pct: '100%', mau: 'var(--color-accent-primary)' },
        { ten: 'Simple Hub',  don: '278',   pct: '3.4%', mau: 'var(--color-accent-secondary)' },
        { ten: 'Etsy-Gafile', don: '197',   pct: '2.4%', mau: 'var(--color-accent-secondary)' },
        { ten: 'Bug_Media',   don: '184',   pct: '2.3%', mau: 'var(--color-accent-secondary)' },
        { ten: 'HuloStore',   don: '102',   pct: '1.3%', mau: 'var(--color-accent-secondary)' },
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
export default function MauA({ duLieu }) {
  const v = duLieu ?? layDuLieu();
  return (
    <>
      <style>{CSS}</style>
      <div className="dc-goc">
      <div className="dcm-khung" style={{ "width": "100%", "maxWidth": "1400px", "minHeight": "820px", "padding": "24px 28px", "display": "flex", "flexDirection": "column", "gap": "18px" }}>
      
        <div style={{ "display": "flex", "alignItems": "flex-end", "justifyContent": "space-between", "gap": "16px" }}>
          <div>
            <h1 style={{ "margin": "0", "fontSize": "21px", "fontWeight": "700", "letterSpacing": "-.02em" }}>{v.t.dieuHanhXuong}</h1>
            <p style={{ "margin": "3px 0 0", "fontSize": "12.5px", "color": "var(--color-text-tertiary)" }}>{v.cauCapNhat}</p>
          </div>
            </div>
      
        {/* BĂNG CẢNH BÁO: thứ cần xử lý, không phải thứ để ngắm */}
        <div className="dcm-l4" style={{ "display": "grid", "gridTemplateColumns": "repeat(4,minmax(0,1fr))", "gap": "12px" }}>
      
          <div style={{ "background": "var(--color-bg-secondary)", "border": "1px solid var(--color-border-light)", "borderLeft": "3px solid var(--color-error)", "borderRadius": "6px", "padding": "15px 17px" }}>
            <div style={{ "display": "flex", "alignItems": "center", "gap": "7px", "marginBottom": "9px" }}>
              <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="var(--color-error)" strokeWidth="2" strokeLinecap="round"><path d="M12 9v4" /><path d="M12 17h.01" /><circle cx="12" cy="12" r="9" /></svg>
              <span style={{ "fontSize": "11.5px", "fontWeight": "700", "color": "var(--color-error)", "letterSpacing": ".04em" }}>{v.t.hetHang}</span>
            </div>
            <div className="num" style={{ "fontSize": "30px", "fontWeight": "700", "lineHeight": "1" }}>{v.hetHang}</div>
            <div style={{ "fontSize": "12px", "color": "var(--color-text-secondary)", "marginTop": "5px" }}>{v.cauHetHang} <span style={{ "color": "var(--color-error)", "fontWeight": "600" }}>{v.pctHetHang}</span></div>
          </div>
      
          <div style={{ "background": "var(--color-bg-secondary)", "border": "1px solid var(--color-border-light)", "borderLeft": "3px solid var(--color-warning)", "borderRadius": "6px", "padding": "15px 17px" }}>
            <div style={{ "display": "flex", "alignItems": "center", "gap": "7px", "marginBottom": "9px" }}>
              <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="var(--color-warning)" strokeWidth="2" strokeLinecap="round"><path d="M20 13V7a2 2 0 0 0-2-2H6a2 2 0 0 0-2 2v6" /><path d="M4 13h16" /><path d="M9 17h6" /></svg>
              <span style={{ "fontSize": "11.5px", "fontWeight": "700", "color": "var(--color-warning)", "letterSpacing": ".04em" }}>{v.t.sapHet}</span>
            </div>
            <div className="num" style={{ "fontSize": "30px", "fontWeight": "700", "lineHeight": "1" }}>{v.sapHet}</div>
            <div style={{ "fontSize": "12px", "color": "var(--color-text-secondary)", "marginTop": "5px" }}>{v.t.bienTheConDuoi10}</div>
          </div>
      
          <div style={{ "background": "var(--color-bg-secondary)", "border": "1px solid var(--color-border-light)", "borderLeft": "3px solid var(--color-warning)", "borderRadius": "6px", "padding": "15px 17px" }}>
            <div style={{ "display": "flex", "alignItems": "center", "gap": "7px", "marginBottom": "9px" }}>
              <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="var(--color-warning)" strokeWidth="2" strokeLinecap="round"><rect x="2" y="5" width="20" height="14" rx="2" /><path d="M2 10h20" /></svg>
              <span style={{ "fontSize": "11.5px", "fontWeight": "700", "color": "var(--color-warning)", "letterSpacing": ".04em" }}>{v.t.chuaThuTien}</span>
            </div>
            <div className="num" style={{ "fontSize": "30px", "fontWeight": "700", "lineHeight": "1" }}>{v.donChuaThu}</div>
            <div style={{ "fontSize": "12px", "color": "var(--color-text-secondary)", "marginTop": "5px" }}>{v.t.don} <span className="num" style={{ "fontWeight": "600" }}>{v.tienChuaThu}</span> {v.t.dangTreo}</div>
          </div>
      
          <div style={{ "background": "var(--color-bg-secondary)", "border": "1px solid var(--color-border-light)", "borderLeft": "3px solid var(--color-accent-primary)", "borderRadius": "6px", "padding": "15px 17px" }}>
            <div style={{ "display": "flex", "alignItems": "center", "gap": "7px", "marginBottom": "9px" }}>
              <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="var(--color-accent-primary)" strokeWidth="2" strokeLinecap="round"><path d="M12 8v4l3 2" /><circle cx="12" cy="12" r="9" /></svg>
              <span style={{ "fontSize": "11.5px", "fontWeight": "700", "color": "var(--color-accent-primary)", "letterSpacing": ".04em" }}>{v.t.choVaoXuong}</span>
            </div>
            <div className="num" style={{ "fontSize": "30px", "fontWeight": "700", "lineHeight": "1" }}>{v.donMoi}</div>
            <div style={{ "fontSize": "12px", "color": "var(--color-text-secondary)", "marginTop": "5px" }}>{v.t.donMoiChuaPhanCong}</div>
          </div>
        </div>
      
        <div className="dcm-chia" style={{ "display": "grid", "gridTemplateColumns": "1fr 400px", "gap": "18px", "flexGrow": "1" }}>
      
          {/* HÀNG ĐỢI */}
          <div style={{ "background": "var(--color-bg-secondary)", "border": "1px solid var(--color-border-light)", "borderRadius": "6px", "boxShadow": "0 1px 3px rgba(0,0,0,.06)", "display": "flex", "flexDirection": "column" }}>
            <div style={{ "padding": "16px 20px", "borderBottom": "1px solid var(--color-border-light)", "display": "flex", "alignItems": "center", "justifyContent": "space-between" }}>
              <div>
                <h2 style={{ "margin": "0", "fontSize": "14px", "fontWeight": "600" }}>{v.t.hangDoiSanXuat}</h2>
                <p style={{ "margin": "2px 0 0", "fontSize": "12px", "color": "var(--color-text-tertiary)" }}>{v.cauChuyen}</p>
              </div>
              <a href="/orders" style={{ "fontSize": "12.5px", "color": "var(--color-accent-primary)", "fontWeight": "600", "textDecoration": "none" }}>{v.t.xemTatCa}</a>
            </div>
      
            <div className="dcm-l4" style={{ "display": "grid", "gridTemplateColumns": "repeat(4,minmax(0,1fr))", "gap": "1px", "background": "var(--color-border-light)", "borderBottom": "1px solid var(--color-border-light)" }}>
              <div style={{ "background": "var(--color-bg-secondary)", "padding": "14px 16px" }}>
                <div className="num" style={{ "fontSize": "22px", "fontWeight": "700" }}>{v.soXacNhan}</div>
                <div style={{ "fontSize": "11.5px", "color": "var(--color-text-tertiary)", "marginTop": "3px" }}>{v.t.xacNhan}</div>
              </div>
              <div style={{ "background": "var(--color-bg-secondary)", "padding": "14px 16px" }}>
                <div className="num" style={{ "fontSize": "22px", "fontWeight": "700" }}>{v.soCoVai}</div>
                <div style={{ "fontSize": "11.5px", "color": "var(--color-text-tertiary)", "marginTop": "3px" }}>{v.t.daLayVai}</div>
              </div>
              <div style={{ "background": "var(--color-bg-secondary)", "padding": "14px 16px" }}>
                <div className="num" style={{ "fontSize": "22px", "fontWeight": "700", "color": "var(--color-accent-primary)" }}>{v.soDangTheu}</div>
                <div style={{ "fontSize": "11.5px", "color": "var(--color-text-tertiary)", "marginTop": "3px" }}>{v.t.dangTheu}</div>
              </div>
              <div style={{ "background": "var(--color-bg-secondary)", "padding": "14px 16px" }}>
                <div className="num" style={{ "fontSize": "22px", "fontWeight": "700", "color": "var(--color-warning)" }}>{v.soTamGiu}</div>
                <div style={{ "fontSize": "11.5px", "color": "var(--color-text-tertiary)", "marginTop": "3px" }}>{v.t.tamGiu}</div>
              </div>
            </div>
      
            <div className="dcm-bang" style={{ "flexGrow": "1" }}>
              {(v.donCho || []).map((d, $index) => (<React.Fragment key={$index}>
                <div className="dcm-hang" style={{ "display": "grid", "gridTemplateColumns": "112px 1fr 96px 84px", "gap": "12px", "alignItems": "center", "padding": "12px 20px", "borderBottom": "1px solid var(--color-border-light)" }}>
                  <span className="num" style={{ "fontSize": "13px", "fontWeight": "600" }}>{d.ma}</span>
                  <div style={{ "minWidth": "0" }}>
                    <div style={{ "fontSize": "13px", "overflow": "hidden", "textOverflow": "ellipsis", "whiteSpace": "nowrap" }}>{d.ten}</div>
                    <div style={{ "fontSize": "11.5px", "color": "var(--color-text-muted)", "marginTop": "1px" }}>{d.shop}</div>
                  </div>
                  <span style={{ "fontSize": "11.5px", "fontWeight": "600", "color": d.mau, "background": d.nen, "padding": "4px 9px", "borderRadius": "4px", "textAlign": "center" }}>{d.trangThai}</span>
                  <span className="num" style={{ "fontSize": "12px", "color": "var(--color-text-tertiary)", "textAlign": "right" }}>{d.cho}</span>
                </div>
              </React.Fragment>))}
            </div>
          </div>
      
          {/* CỘT PHẢI */}
          <div style={{ "display": "flex", "flexDirection": "column", "gap": "18px" }}>
      
            <div style={{ "background": "var(--color-bg-secondary)", "border": "1px solid var(--color-border-light)", "borderRadius": "6px", "boxShadow": "0 1px 3px rgba(0,0,0,.06)", "padding": "18px 20px" }}>
              <h2 style={{ "margin": "0 0 4px", "fontSize": "14px", "fontWeight": "600" }}>{v.t.nhipDon14Ngay}</h2>
              <p style={{ "margin": "0 0 16px", "fontSize": "12px", "color": "var(--color-text-tertiary)" }}>{v.cauTrungBinh}</p>
              <div style={{ "display": "flex", "alignItems": "flex-end", "gap": "5px", "height": "96px" }}>
                {(v.nhip || []).map((n, $index) => (<React.Fragment key={$index}>
                  <div data-tip={n.tip} style={{ "flexGrow": "1", "display": "flex", "flexDirection": "column", "justifyContent": "flex-end", "height": "100%" }}>
                    <div data-tip={n.tip} style={{ "height": n.h, "background": n.mau, "borderRadius": "2px 2px 0 0", "minHeight": "3px" }}></div>
                  </div>
                </React.Fragment>))}
              </div>
              <div style={{ "display": "flex", "justifyContent": "space-between", "marginTop": "8px", "fontSize": "11px", "color": "var(--color-text-muted)" }}>
                <span>{v.ngayDau}</span><span>{v.ngayCuoi}</span>
              </div>
              <div style={{ "marginTop": "12px", "paddingTop": "12px", "borderTop": "1px solid var(--color-border-light)", "display": "flex", "alignItems": "center", "gap": "7px" }}>
                <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="var(--color-warning)" strokeWidth="2.2" strokeLinecap="round"><path d="M12 9v4" /><path d="M12 17h.01" /><circle cx="12" cy="12" r="9" /></svg>
                <span style={{ "fontSize": "12px", "color": "var(--color-text-secondary)" }}>{v.ghiChuNhip}</span>
              </div>
            </div>
      
            <div style={{ "background": "var(--color-bg-secondary)", "border": "1px solid var(--color-border-light)", "borderRadius": "6px", "boxShadow": "0 1px 3px rgba(0,0,0,.06)", "padding": "18px 20px", "flexGrow": "1" }}>
              <h2 style={{ "margin": "0 0 14px", "fontSize": "14px", "fontWeight": "600" }}>{v.t.taiTheoCuaHang}</h2>
              {(v.shops || []).map((s, $index) => (<React.Fragment key={$index}>
                <div style={{ "marginBottom": "13px" }}>
                  <div style={{ "display": "flex", "justifyContent": "space-between", "fontSize": "12.5px", "marginBottom": "5px" }}>
                    <span style={{ "fontWeight": "500" }}>{s.ten}</span>
                    <span className="num" style={{ "color": "var(--color-text-tertiary)" }}>{s.don}</span>
                  </div>
                  <div data-tip={s.tip} style={{ "height": "5px", "background": "var(--color-bg-tertiary)", "borderRadius": "3px", "overflow": "hidden" }}>
                    <div style={{ "height": "100%", "width": s.pct, "background": s.mau, "borderRadius": "3px" }}></div>
                  </div>
                </div>
              </React.Fragment>))}
            </div>
          </div>
        </div>
      </div>
      </div>
    </>
  );
}
