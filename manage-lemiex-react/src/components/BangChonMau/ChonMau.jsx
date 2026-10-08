import React, { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { ChevronDown } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { hexCua } from './BangChonMau';
import './BangChonMau.css';

/**
 * Chọn MỘT màu — dùng ở màn tạo đơn cho ô "Màu chỉ".
 *
 * Trông như select nhưng hiện ô màu + tên (ô màu suông không phân biệt nổi
 * Silver với Ash); bấm thì mở popup danh sách màu của loại thêu đang chọn.
 *
 * Popup gắn qua portal vào <body> và định vị fixed — nằm trong form thường
 * thì popover con hay bị tổ tiên `overflow: hidden` cắt cụt (đúng vết xe đổ
 * của popup chọn ngày ở Dashboard).
 */
const ChonMau = ({ value = '', onChange, colors = [], placeholder }) => {
  const { t } = useTranslation();
  const [mo, datMo] = useState(null); // null | {left, top, width, lenTren}
  const nutRef = useRef(null);
  const popupRef = useRef(null);

  const dong = () => datMo(null);

  const moPopup = () => {
    const r = nutRef.current.getBoundingClientRect();
    const caoUocLuong = Math.min(colors.length + 1, 8) * 34 + 12;
    const lenTren = window.innerHeight - r.bottom < caoUocLuong + 12;
    datMo({
      left: r.left,
      top: lenTren ? r.top - 6 : r.bottom + 6,
      width: Math.max(r.width, 180),
      lenTren,
    });
  };

  // Bấm ra ngoài hoặc cuộn trang thì đóng — toạ độ fixed đã tính lúc mở,
  // trang trôi đi là popup lệch chỗ.
  useEffect(() => {
    if (!mo) return undefined;
    const raNgoai = (e) => {
      if (nutRef.current?.contains(e.target)) return;
      if (popupRef.current?.contains(e.target)) return;
      dong();
    };
    window.addEventListener('pointerdown', raNgoai);
    window.addEventListener('scroll', dong, true);
    window.addEventListener('resize', dong);
    return () => {
      window.removeEventListener('pointerdown', raNgoai);
      window.removeEventListener('scroll', dong, true);
      window.removeEventListener('resize', dong);
    };
  }, [mo]);

  return (
    <>
      <button type="button" ref={nutRef} className={`cm-nut ${mo ? 'mo' : ''}`} onClick={() => (mo ? dong() : moPopup())}>
        {value ? (
          <span className="cm-gia-tri">
            <i className="bcm-o" style={{ background: hexCua(value, '#ccc') }} />
            {value}
          </span>
        ) : (
          <span className="bcm-goi-y">{placeholder || t('createOrderForm.embroideryColorNone', '-- Select color --')}</span>
        )}
        <ChevronDown size={14} className="cm-mui" />
      </button>

      {mo && createPortal(
        <div
          ref={popupRef}
          className="cm-popup"
          style={{
            left: mo.left,
            top: mo.lenTren ? undefined : mo.top,
            bottom: mo.lenTren ? window.innerHeight - mo.top : undefined,
            minWidth: mo.width,
          }}
        >
          <button
            type="button"
            className={`bcm-mau ${!value ? 'chon' : ''}`}
            onClick={() => { onChange(''); dong(); }}
          >
            <i className="bcm-o cm-o-trong" />
            <span className="bcm-ten">{t('createOrderForm.embroideryColorNone', '-- Select color --')}</span>
          </button>
          {colors.map((ten) => (
            <button
              type="button"
              key={ten}
              className={`bcm-mau ${ten === value ? 'chon' : ''}`}
              onClick={() => { onChange(ten); dong(); }}
            >
              <i className="bcm-o" style={{ background: hexCua(ten, '#ccc') }} />
              <span className="bcm-ten">{ten}</span>
            </button>
          ))}
        </div>,
        document.body
      )}
    </>
  );
};

export default ChonMau;
