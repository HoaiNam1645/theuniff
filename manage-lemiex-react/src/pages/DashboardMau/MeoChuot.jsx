import { useEffect, useRef, useState } from 'react';

/* Chú giải khi rê chuột, dùng chung cho mọi biểu đồ trong 5 màn.
   Cách làm: bản thiết kế chỉ cần gắn `data-tip="..."` lên phần tử nào muốn có
   chú giải. Một bộ nghe duy nhất ở gốc lo phần còn lại — không phải viết state
   cho từng biểu đồ, và các file .dc.html sinh lại vẫn giữ nguyên tác dụng.

   Dùng `pointerover` chứ không phải `mouseover` để chạy được cả trên máy cảm
   ứng, và bám theo con trỏ nên chú giải không che mất cột đang xem. */
export default function MeoChuot({ trong }) {
  const [meo, datMeo] = useState(null);
  const khungRef = useRef(null);

  useEffect(() => {
    const goc = trong?.current;
    if (!goc) return undefined;

    const vao = (e) => {
      const dich = e.target.closest?.('[data-tip]');
      if (!dich || !goc.contains(dich)) return;
      datMeo({ chu: dich.getAttribute('data-tip'), x: e.clientX, y: e.clientY });
    };
    const di = (e) => datMeo((m) => (m ? { ...m, x: e.clientX, y: e.clientY } : m));
    const ra = (e) => {
      const dich = e.target.closest?.('[data-tip]');
      if (dich && !dich.contains(e.relatedTarget)) datMeo(null);
    };
    const cuon = () => datMeo(null);

    goc.addEventListener('pointerover', vao);
    goc.addEventListener('pointermove', di);
    goc.addEventListener('pointerout', ra);
    // Cuộn trang thì toạ độ cũ thành sai — bỏ chú giải đi cho gọn
    window.addEventListener('scroll', cuon, { passive: true });
    return () => {
      goc.removeEventListener('pointerover', vao);
      goc.removeEventListener('pointermove', di);
      goc.removeEventListener('pointerout', ra);
      window.removeEventListener('scroll', cuon);
    };
  }, [trong]);

  useEffect(() => {
    const k = khungRef.current;
    if (!k || !meo) return;
    // Giữ chú giải trong màn hình: gần mép phải thì lật sang trái
    const r = k.getBoundingClientRect();
    const traiToiDa = window.innerWidth - r.width - 12;
    k.style.left = `${Math.max(12, Math.min(meo.x + 14, traiToiDa))}px`;
    k.style.top = `${Math.max(12, meo.y - r.height - 12)}px`;
  }, [meo]);

  if (!meo) return null;
  return (
    <div ref={khungRef} className="dbm-meo" role="tooltip">
      {meo.chu.split('\n').map((d, i) => (
        <span key={i}>{d}</span>
      ))}
    </div>
  );
}
