import React from 'react';

/* ĐƯỢC SINH TỰ ĐỘNG từ MauD.dc.html — không sửa tay.
   Sửa file .dc.html trong .design-dashboard/ rồi chạy lại chuyendoi.mjs. */

export const layDuLieu = () => {
    const don = [41,48,38,1,62,48,44,47,65,26,1,120,71,19];
    const maxDon = Math.max(...don);
    return {
      tomTat: '9.135 đơn · 769 biến thể · 39 người dùng',
      nhanBieuDo: 'ĐƠN THEO NGÀY · 14 NGÀY', ngayDau: '06/08', ngayCuoi: '19/08', trungBinh: 'TB 45',
      nhanKho: 'TỒN KHO · 769 BIẾN THỂ',
      pctHetHang: '31,6%', pctSapHet: '62,7%', pctDuHang: '5,7%',
      soNho: [
        { nhan: 'ĐƠN 30 NGÀY',   gt: '1.273',    phu: '+12,4% kỳ trước', mau: 'var(--color-success)' },
        { nhan: 'DOANH THU',     gt: '186.244 ₫', phu: 'đã thu về',        mau: 'var(--color-text-tertiary)' },
        { nhan: 'CHỜ THU',       gt: '3.576 ₫',   phu: '170 đơn',          mau: 'var(--color-warning)' },
        { nhan: 'TỶ LỆ HUỶ',     gt: '1,62%',    phu: '148 đơn',          mau: 'var(--color-error)' },
        { nhan: 'ĐƠN TB',        gt: '20,77 ₫',   phu: 'trên 8.965 đơn',   mau: 'var(--color-text-tertiary)' },
        { nhan: 'NGƯỜI DÙNG',    gt: '39',       phu: '6 cửa hàng',       mau: 'var(--color-text-tertiary)' },
      ],
      cot: don.map((v) => ({ h: Math.round((v / maxDon) * 78) + 'px', mau: v <= 1 ? 'var(--color-warning)' : 'var(--color-accent-secondary)' })),
      trangThai: [
        { ten: 'Đã giao',   so: '8.813', rong: '100%', mau: 'var(--color-success)' },
        { ten: 'Đã huỷ',    so: '148',   rong: '1.7%', mau: 'var(--color-error)' },
        { ten: 'Đã đóng',   so: '124',   rong: '1.4%', mau: 'var(--color-text-tertiary)' },
        { ten: 'Đơn mới',   so: '25',    rong: '0.3%', mau: 'var(--color-accent-primary)' },
        { ten: 'Đã có vải', so: '15',    rong: '0.2%', mau: 'var(--color-info)' },
      ],
      kho: [
        { ten: 'Hết hàng',        so: '243', mau: 'var(--color-error)' },
        { ten: 'Dưới 10 chiếc',   so: '482', mau: 'var(--color-warning)' },
        { ten: 'Đủ hàng',         so: '44',  mau: 'var(--color-success)' },
      ],
      tomTatHuy: '56 đơn huỷ · 1.447,68 ₫',
      donHuy: [
        { ten: 'simple_hub',    huy: '4', tong: '143',   tyLe: '2,8%',  mauTyLe: 'var(--color-text-secondary)', resend: '3', mauResend: 'var(--color-warning)', tien: '119,95 ₫', rong: '100%' },
        { ten: 'felineez',      huy: '4', tong: '1.608', tyLe: '0,2%',  mauTyLe: 'var(--color-text-secondary)', resend: '0', mauResend: 'var(--color-text-muted)', tien: '134,00 ₫', rong: '100%' },
      ],
      sanPham: [
        { ten: 'American Goose Tank Top — 1010 Baby Tee',         sl: '588', tien: '7.654,50 ₫', tb: '13,02 ₫', rong: '100%' },
        { ten: 'eww nope',                                        sl: '293', tien: '5.121,75 ₫', tb: '17,48 ₫', rong: '50%'  },
        { ten: 'Embroidered Organ Friends Sweatshirt',            sl: '282', tien: '4.876,75 ₫', tb: '17,29 ₫', rong: '48%'  },
        { ten: 'Product',                                         sl: '205', tien: '3.201,24 ₫', tb: '15,62 ₫', rong: '35%'  },
        { ten: 'Comfort Colors 1717 — Garment-Dyed Tee (DTF)',    sl: '146', tien: '2.087,54 ₫', tb: '14,30 ₫', rong: '25%'  },
        { ten: 'Smiling Friends Embroidered Sweatshirt',          sl: '139', tien: '2.426,00 ₫', tb: '17,45 ₫', rong: '24%'  },
      ],
    };
};

const CSS = `
    *{box-sizing:border-box}
    .dc-goc {margin:0;background:var(--color-bg-primary);font-family:neue-haas-unica,pragmatica-web,"Helvetica Neue",Helvetica,Arial,sans-serif;color:var(--color-text-primary);-webkit-font-smoothing:antialiased}
    a{color:var(--color-accent-primary);text-decoration:none} a:hover{color:var(--color-accent-hover)}
    .num{font-variant-numeric:tabular-nums}
    .box{background:var(--color-bg-secondary);border:1px solid var(--color-border-light);border-radius:6px;padding:14px 16px}
    .lbl{font-size:11px;font-weight:600;letter-spacing:.05em;color:var(--color-text-muted);margin:0 0 9px}
  `;

/* duLieu la du lieu that tu API. Khong truyen thi dung so mau trong ban
   thiet ke — nho vay ban thiet ke van mo doc lap duoc, va sinh lai file nay
   khong bao gio lam mat phan noi du lieu (phan do nam o boDuLieu.js). */
export default function MauD({ duLieu }) {
  const v = duLieu ?? layDuLieu();
  return (
    <>
      <style>{CSS}</style>
      <div className="dc-goc">
      <div className="dcm-khung" style={{ "width": "100%", "maxWidth": "1400px", "minHeight": "820px", "padding": "20px 24px", "display": "flex", "flexDirection": "column", "gap": "12px" }}>
      
        <div className="dcm-dong-dau" style={{ "display": "flex", "alignItems": "center", "justifyContent": "space-between", "paddingBottom": "12px", "borderBottom": "1px solid var(--color-border-primary)" }}>
          <div className="dcm-nhom-dau" style={{ "display": "flex", "alignItems": "baseline", "gap": "14px" }}>
            <h1 style={{ "margin": "0", "fontSize": "17px", "fontWeight": "700" }}>{v.t.phanTichVanHanh}</h1>
            <span style={{ "fontSize": "12px", "color": "var(--color-text-muted)" }}>{v.tomTat}</span>
          </div>
          
        </div>
      
        {/* DÃY SỐ NHỎ */}
        <div className="dcm-l6" style={{ "display": "grid", "gridTemplateColumns": "repeat(6,minmax(0,1fr))", "gap": "10px" }}>
          {(v.soNho || []).map((s, $index) => (<React.Fragment key={$index}>
            <div className="box" style={{ "padding": "12px 14px" }}>
              <p className="lbl" style={{ "marginBottom": "7px" }}>{s.nhan}</p>
              <div className="num" style={{ "fontSize": "21px", "fontWeight": "700", "lineHeight": "1" }}>{s.gt}</div>
              <div style={{ "fontSize": "11.5px", "color": s.mau, "marginTop": "5px" }}>{s.phu}</div>
            </div>
          </React.Fragment>))}
        </div>
      
        <div className="dcm-l3" style={{ "display": "grid", "gridTemplateColumns": "1fr 1fr 1fr", "gap": "12px" }}>
      
          <div className="box">
            <p className="lbl">{v.nhanBieuDo}</p>
            <div style={{ "display": "flex", "alignItems": "flex-end", "gap": "3px", "height": "78px" }}>
              {(v.cot || []).map((c, $index) => (<React.Fragment key={$index}>
                <div data-tip={c.tip} style={{ "flexGrow": "1", "background": c.mau, "height": c.h, "borderRadius": "1px", "minHeight": "3px" }}></div>
              </React.Fragment>))}
            </div>
            <div style={{ "display": "flex", "justifyContent": "space-between", "marginTop": "7px", "fontSize": "10.5px", "color": "var(--color-text-muted)" }}>
              <span>{v.ngayDau}</span><span className="num">{v.trungBinh}</span><span>{v.ngayCuoi}</span>
            </div>
          </div>
      
          <div className="box">
            <p className="lbl">{v.t.trangThaiThucHien}</p>
            {(v.trangThai || []).map((dong, $index) => (<React.Fragment key={$index}>
              <div style={{ "display": "grid", "gridTemplateColumns": "1fr 52px 42px", "gap": "8px", "alignItems": "center", "padding": "4.5px 0" }}>
                <span style={{ "fontSize": "12px" }}>{dong.ten}</span>
                <div data-tip={dong.tip} style={{ "height": "4px", "background": "var(--color-bg-tertiary)", "borderRadius": "2px", "overflow": "hidden" }}>
                  <div style={{ "height": "100%", "width": dong.rong, "background": dong.mau }}></div>
                </div>
                <span className="num" style={{ "fontSize": "11.5px", "color": "var(--color-text-secondary)", "textAlign": "right" }}>{dong.so}</span>
              </div>
            </React.Fragment>))}
          </div>
      
          <div className="box">
            <p className="lbl">{v.nhanKho}</p>
            <div style={{ "display": "flex", "height": "15px", "borderRadius": "3px", "overflow": "hidden", "marginBottom": "14px" }}>
              <div style={{ "width": v.pctHetHang, "background": "var(--color-error)" }}></div>
              <div style={{ "width": v.pctSapHet, "background": "var(--color-warning)" }}></div>
              <div style={{ "width": v.pctDuHang, "background": "var(--color-success)" }}></div>
            </div>
            {(v.kho || []).map((k, $index) => (<React.Fragment key={$index}>
              <div style={{ "display": "flex", "alignItems": "center", "gap": "8px", "padding": "4px 0" }}>
                <span style={{ "width": "8px", "height": "8px", "borderRadius": "2px", "background": k.mau, "display": "inline-block", "flexShrink": "0" }}></span>
                <span style={{ "fontSize": "12px", "flexGrow": "1" }}>{k.ten}</span>
                <span className="num" style={{ "fontSize": "12px", "fontWeight": "600" }}>{k.so}</span>
              </div>
            </React.Fragment>))}
          </div>
        </div>
      
        {/* BẢNG SẢN PHẨM */}
        <div className="dcm-bang-rong dcm-bang box" style={{ "flexGrow": "1", "padding": "0" }}>
          <div style={{ "padding": "14px 16px", "borderBottom": "1px solid var(--color-border-light)", "display": "flex", "alignItems": "center", "justifyContent": "space-between" }}>
            <p className="lbl" style={{ "margin": "0" }}>{v.t.sanPhamBanChay}</p>
            <span style={{ "fontSize": "11.5px", "color": "var(--color-text-muted)" }}>{v.t.theoSoSanPhamDa}</span>
          </div>
      
          <div className="dcm-hang" style={{ "display": "grid", "gridTemplateColumns": "1fr 78px 108px 96px 120px", "gap": "12px", "padding": "9px 16px", "background": "var(--color-bg-primary)", "borderBottom": "1px solid var(--color-border-light)", "fontSize": "10.5px", "fontWeight": "600", "letterSpacing": ".05em", "color": "var(--color-text-muted)" }}>
            <span>{v.t.sanPham}</span>
            <span style={{ "textAlign": "right" }}>{v.t.soLuong}</span>
            <span style={{ "textAlign": "right" }}>DOANH THU</span>
            <span style={{ "textAlign": "right" }}>{v.t.tbChiec}</span>
            <span>{v.t.tyTrong}</span>
          </div>
      
          {(v.sanPham || []).map((p, $index) => (<React.Fragment key={$index}>
            <div className="dcm-hang" style={{ "display": "grid", "gridTemplateColumns": "1fr 78px 108px 96px 120px", "gap": "12px", "alignItems": "center", "padding": "10px 16px", "borderBottom": "1px solid var(--color-border-light)" }}>
              <span style={{ "fontSize": "12.5px", "overflow": "hidden", "textOverflow": "ellipsis", "whiteSpace": "nowrap" }}>{p.ten}</span>
              <span className="num" style={{ "fontSize": "12.5px", "textAlign": "right" }}>{p.sl}</span>
              <span className="num" style={{ "fontSize": "12.5px", "textAlign": "right", "fontWeight": "600" }}>{p.tien}</span>
              <span className="num" style={{ "fontSize": "12.5px", "textAlign": "right", "color": "var(--color-text-secondary)" }}>{p.tb}</span>
              <div data-tip={p.tip} style={{ "height": "4px", "background": "var(--color-bg-tertiary)", "borderRadius": "2px", "overflow": "hidden" }}>
                <div style={{ "height": "100%", "width": p.rong, "background": "var(--color-accent-primary)" }}></div>
              </div>
            </div>
          </React.Fragment>))}
        </div>
      
        {/* BẢNG ĐƠN HUỶ THEO SELLER */}
        <div className="dcm-bang-rong dcm-bang box" style={{ "padding": "0" }}>
          <div style={{ "padding": "14px 16px", "borderBottom": "1px solid var(--color-border-light)", "display": "flex", "alignItems": "center", "justifyContent": "space-between" }}>
            <p className="lbl" style={{ "margin": "0" }}>{v.t.donHuyTheoSeller}</p>
            <span style={{ "fontSize": "11.5px", "color": "var(--color-text-muted)" }}>{v.tomTatHuy}</span>
          </div>
      
          <div className="dcm-hang" style={{ "display": "grid", "gridTemplateColumns": "1fr 88px 96px 92px 100px 108px 120px", "gap": "12px", "padding": "9px 16px", "background": "var(--color-bg-primary)", "borderBottom": "1px solid var(--color-border-light)", "fontSize": "10.5px", "fontWeight": "600", "letterSpacing": ".05em", "color": "var(--color-text-muted)" }}>
            <span>{v.t.seller}</span>
            <span style={{ "textAlign": "right" }}>{v.t.donHuy}</span>
            <span style={{ "textAlign": "right" }}>{v.t.tongDon}</span>
            <span style={{ "textAlign": "right" }}>{v.t.tyLeHuy}</span>
            <span style={{ "textAlign": "right" }}>{v.t.donResend}</span>
            <span style={{ "textAlign": "right" }}>{v.t.giaTri}</span>
            <span>{v.t.tyTrong}</span>
          </div>
      
          {(v.donHuy || []).map((h, $index) => (<React.Fragment key={$index}>
            <div className="dcm-hang" style={{ "display": "grid", "gridTemplateColumns": "1fr 88px 96px 92px 100px 108px 120px", "gap": "12px", "alignItems": "center", "padding": "10px 16px", "borderBottom": "1px solid var(--color-border-light)" }}>
              <span style={{ "fontSize": "12.5px", "overflow": "hidden", "textOverflow": "ellipsis", "whiteSpace": "nowrap" }}>{h.ten}</span>
              <span className="num" style={{ "fontSize": "12.5px", "textAlign": "right", "fontWeight": "600", "color": "var(--color-error)" }}>{h.huy}</span>
              <span className="num" style={{ "fontSize": "12.5px", "textAlign": "right", "color": "var(--color-text-secondary)" }}>{h.tong}</span>
              <span className="num" style={{ "fontSize": "12.5px", "textAlign": "right", "color": h.mauTyLe }}>{h.tyLe}</span>
              <span className="num" style={{ "fontSize": "12.5px", "textAlign": "right", "color": h.mauResend }} title={h.tipResend}>{h.resend}</span>
              <span className="num" style={{ "fontSize": "12.5px", "textAlign": "right" }}>{h.tien}</span>
              <div data-tip={h.tip} style={{ "height": "4px", "background": "var(--color-bg-tertiary)", "borderRadius": "2px", "overflow": "hidden" }}>
                <div style={{ "height": "100%", "width": h.rong, "background": "var(--color-error)" }}></div>
              </div>
            </div>
          </React.Fragment>))}
        </div>
      </div>
      </div>
    </>
  );
}
