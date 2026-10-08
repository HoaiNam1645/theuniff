import React from 'react';

/* ĐƯỢC SINH TỰ ĐỘNG từ MauC.dc.html — không sửa tay.
   Sửa file .dc.html trong .design-dashboard/ rồi chạy lại chuyendoi.mjs. */

export const layDuLieu = () => {
    return {
      gio: '03:40', ngay: '19/08',
      moTaViTri: '44.908 lượt · mặt trước chiếm 85,8%',
      pctNhe: '36%', pctVua: '38%', pctNang: '26%',
      ghiChuViTri: 'Mặt sau chỉ 317 lượt trên 44.908 — nếu máy đang chiếm chỗ, cân nhắc dồn ca.',
      congDoan: [
        { ten: 'Thợ thêu', so: '11.235', pct: '100%', rong: '100%', mau: 'var(--color-accent-primary)', ghi: 'Đã hoàn tất toàn bộ' },
        { ten: 'Kiểm hàng', so: '11.225', pct: '100%', rong: '99.9%', mau: 'var(--color-accent-primary)', ghi: 'Kém 10 lượt so với thêu' },
        { ten: 'Đóng gói',  so: '11.224', pct: '100%', rong: '99.9%', mau: 'var(--color-accent-primary)', ghi: 'Bám sát kiểm hàng' },
        { ten: 'Xuất kho',  so: '11.224', pct: '100%', rong: '99.9%', mau: '#10b981', ghi: 'Không tồn đọng' },
      ],
      viTri: [
        { ten: 'Mặt trước',  so: '38.527', rong: '100%',  mau: 'var(--color-accent-primary)' },
        { ten: 'Tay trái',   so: '3.626',  rong: '9.4%',  mau: 'var(--color-accent-secondary)' },
        { ten: 'Tay phải',   so: '2.438',  rong: '6.3%',  mau: 'var(--color-accent-secondary)' },
        { ten: 'Mặt sau',    so: '317',    rong: '0.8%',  mau: '#6b4a2f' },
      ],
      tho: [
        { hang: '1', mauHang: '#f5c451', ten: 'Nguyễn Thị Hoa',  rong: '100%', diem: '218' },
        { hang: '2', mauHang: '#c8cdd4', ten: 'Trần Văn Nam',    rong: '100%', diem: '196' },
        { hang: '3', mauHang: '#c08457', ten: 'Lê Thị Mai',      rong: '100%', diem: '181' },
        { hang: '4', mauHang: '#565a56', ten: 'Phạm Quốc Anh',   rong: '100%', diem: '164' },
        { hang: '5', mauHang: '#565a56', ten: 'Vũ Thị Lan',      rong: '100%', diem: '152' },
      ],
    };
};

const CSS = `
    *{box-sizing:border-box}
    .dc-goc {margin:0;background:#141714;font-family:neue-haas-unica,pragmatica-web,"Helvetica Neue",Helvetica,Arial,sans-serif;color:#e8ebe8;-webkit-font-smoothing:antialiased}
    a{color:var(--color-accent-primary);text-decoration:none} a:hover{color:var(--color-accent-hover)}
    .num{font-variant-numeric:tabular-nums}
  `;

/* duLieu la du lieu that tu API. Khong truyen thi dung so mau trong ban
   thiet ke — nho vay ban thiet ke van mo doc lap duoc, va sinh lai file nay
   khong bao gio lam mat phan noi du lieu (phan do nam o boDuLieu.js). */
export default function MauC({ duLieu }) {
  const v = duLieu ?? layDuLieu();
  return (
    <>
      <style>{CSS}</style>
      <div className="dc-goc">
      <div className="dcm-khung" style={{ "width": "100%", "maxWidth": "1400px", "minHeight": "820px", "padding": "30px 34px", "display": "flex", "flexDirection": "column", "gap": "22px" }}>
      
        <div style={{ "display": "flex", "alignItems": "center", "justifyContent": "space-between" }}>
          <div>
            <h1 style={{ "margin": "0", "fontSize": "24px", "fontWeight": "700", "letterSpacing": "-.02em" }}>{v.t.chuyenSanXuat}</h1>
            <p style={{ "margin": "4px 0 0", "fontSize": "13px", "color": "#848984" }}>{v.t.manHinhTreoXuongLam}</p>
          </div>
          <div style={{ "display": "flex", "alignItems": "center", "gap": "10px", "padding": "8px 15px", "background": "#1d211d", "border": "1px solid #2b302b", "borderRadius": "6px" }}>
            <span style={{ "width": "8px", "height": "8px", "borderRadius": "50%", "background": "#10b981", "display": "inline-block" }}></span>
            <span className="num" style={{ "fontSize": "14px", "fontWeight": "600" }}>{v.gio}</span>
            <span style={{ "fontSize": "13px", "color": "#848984" }}>{v.ngay}</span>
          </div>
        </div>
      
        {/* PHỄU CÔNG ĐOẠN */}
        <div style={{ "background": "#1d211d", "border": "1px solid #2b302b", "borderRadius": "8px", "padding": "24px 28px" }}>
          <h2 style={{ "margin": "0 0 20px", "fontSize": "14px", "fontWeight": "600", "letterSpacing": ".03em", "color": "#a3a8a3" }}>{v.t.bonCongDoanLuyKe}</h2>
          <div className="dcm-l4" style={{ "display": "grid", "gridTemplateColumns": "repeat(4,minmax(0,1fr))", "gap": "14px", "alignItems": "end" }}>
            {(v.congDoan || []).map((c, $index) => (<React.Fragment key={$index}>
              <div>
                <div style={{ "display": "flex", "alignItems": "baseline", "justifyContent": "space-between", "marginBottom": "10px" }}>
                  <span style={{ "fontSize": "15px", "fontWeight": "600" }}>{c.ten}</span>
                  <span className="num" style={{ "fontSize": "13px", "color": "#10b981", "fontWeight": "600" }}>{c.pct}</span>
                </div>
                <div className="num" style={{ "fontSize": "34px", "fontWeight": "700", "lineHeight": "1", "letterSpacing": "-.02em" }}>{c.so}</div>
                <div data-tip={c.tip} style={{ "height": "6px", "background": "#2b302b", "borderRadius": "3px", "marginTop": "12px", "overflow": "hidden" }}>
                  <div style={{ "height": "100%", "width": c.rong, "background": c.mau, "borderRadius": "3px" }}></div>
                </div>
                <div style={{ "fontSize": "12px", "color": "#848984", "marginTop": "8px" }}>{c.ghi}</div>
              </div>
            </React.Fragment>))}
          </div>
        </div>
      
        <div className="dcm-doi" style={{ "display": "grid", "gridTemplateColumns": "1fr 1fr", "gap": "22px", "flexGrow": "1" }}>
      
          {/* VỊ TRÍ THÊU */}
          <div style={{ "background": "#1d211d", "border": "1px solid #2b302b", "borderRadius": "8px", "padding": "24px 28px", "display": "flex", "flexDirection": "column" }}>
            <h2 style={{ "margin": "0 0 5px", "fontSize": "14px", "fontWeight": "600", "letterSpacing": ".03em", "color": "#a3a8a3" }}>{v.t.viTriTheu}</h2>
            <p style={{ "margin": "0 0 22px", "fontSize": "13px", "color": "#565a56" }}>{v.moTaViTri}</p>
      
            {(v.viTri || []).map((v, $index) => (<React.Fragment key={$index}>
              <div style={{ "marginBottom": "20px" }}>
                <div style={{ "display": "flex", "justifyContent": "space-between", "alignItems": "baseline", "marginBottom": "8px" }}>
                  <span style={{ "fontSize": "14px" }}>{v.ten}</span>
                  <span className="num" style={{ "fontSize": "15px", "fontWeight": "600" }}>{v.so}</span>
                </div>
                <div data-tip={v.tip} style={{ "height": "10px", "background": "#2b302b", "borderRadius": "5px", "overflow": "hidden" }}>
                  <div style={{ "height": "100%", "width": v.rong, "background": v.mau, "borderRadius": "5px" }}></div>
                </div>
              </div>
            </React.Fragment>))}
      
            <div style={{ "marginTop": "auto", "paddingTop": "18px", "borderTop": "1px solid #2b302b", "fontSize": "12.5px", "color": "#848984", "lineHeight": "1.55" }}>
              {v.ghiChuViTri}
            </div>
          </div>
      
          {/* ĐỘ KHÓ + THỢ */}
          <div style={{ "display": "flex", "flexDirection": "column", "gap": "22px" }}>
      
            <div style={{ "background": "#1d211d", "border": "1px solid #2b302b", "borderRadius": "8px", "padding": "24px 28px" }}>
              <h2 style={{ "margin": "0 0 5px", "fontSize": "14px", "fontWeight": "600", "letterSpacing": ".03em", "color": "#a3a8a3" }}>{v.t.doKhoTheoSoMui}</h2>
              <p style={{ "margin": "0 0 20px", "fontSize": "13px", "color": "#565a56" }}>{v.t.phanLoaiTuFileDst}</p>
              <div style={{ "display": "flex", "height": "38px", "borderRadius": "6px", "overflow": "hidden" }}>
                <div style={{ "width": v.pctNhe, "background": "#10b981", "display": "flex", "alignItems": "center", "justifyContent": "center", "fontSize": "13px", "fontWeight": "600", "color": "#08281d" }}>Easy {v.pctNhe}</div>
                <div style={{ "width": v.pctVua, "background": "#d97706", "display": "flex", "alignItems": "center", "justifyContent": "center", "fontSize": "13px", "fontWeight": "600", "color": "#2b1a05" }}>Medium {v.pctVua}</div>
                <div style={{ "width": v.pctNang, "background": "#dc2626", "display": "flex", "alignItems": "center", "justifyContent": "center", "fontSize": "13px", "fontWeight": "600", "color": "#fff" }}>Hard {v.pctNang}</div>
              </div>
              <div style={{ "display": "grid", "gridTemplateColumns": "repeat(3,1fr)", "gap": "14px", "marginTop": "16px", "fontSize": "12px", "color": "#848984" }}>
                <span>{v.t.lt10000Mui}</span>
                <span style={{ "textAlign": "center" }}>10.000 – 20.000</span>
                <span style={{ "textAlign": "right" }}>{v.t.gt20000Mui}</span>
              </div>
            </div>
      
            <div className="dcm-bang" style={{ "background": "#1d211d", "border": "1px solid #2b302b", "borderRadius": "8px", "padding": "24px 28px", "flexGrow": "1" }}>
              <h2 style={{ "margin": "0 0 20px", "fontSize": "14px", "fontWeight": "600", "letterSpacing": ".03em", "color": "#a3a8a3" }}>{v.t.thoTheuDiemTuanNay}</h2>
              {(v.tho || []).map((dong, $index) => (<React.Fragment key={$index}>
                <div className="dcm-hang" style={{ "display": "grid", "gridTemplateColumns": "24px 1fr 122px 62px", "gap": "12px", "alignItems": "center", "padding": "11px 0", "borderBottom": "1px solid #262b26" }}>
                  <span className="num" style={{ "fontSize": "13px", "color": dong.mauHang, "fontWeight": "600" }}>{dong.hang}</span>
                  <span style={{ "fontSize": "14px" }}>{dong.ten}</span>
                  <div data-tip={dong.tip} style={{ "height": "5px", "background": "#2b302b", "borderRadius": "2px", "overflow": "hidden" }}>
                    <div style={{ "height": "100%", "width": dong.rong, "background": "var(--color-accent-primary)", "borderRadius": "2px" }}></div>
                  </div>
                  <span className="num" style={{ "fontSize": "15px", "fontWeight": "700", "textAlign": "right" }}>{dong.diem}</span>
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
