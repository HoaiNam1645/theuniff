import { useEffect, useState } from 'react';
import api from '../config/api';

/**
 * Công tắc hệ thống do backend quyết định (GET /metadata/features).
 *   emb_flow = true: chỉ dùng file EMB — ẩn mọi ô nhập / nút PES, DST.
 * Gọi API một lần cho cả app; lỗi mạng thì coi như tắt (giữ giao diện cũ).
 */
let dangTai = null;
let daBiet = null;

export function loadFeatures() {
  if (!dangTai) {
    dangTai = api
      .get('/metadata/features')
      .then((res) => {
        daBiet = res.data?.data || {};
        return daBiet;
      })
      .catch(() => {
        dangTai = null; // cho thử lại lần sau
        return {};
      });
  }
  return dangTai;
}

/**
 * true khi chạy luồng EMB (không dùng PES/DST).
 * Truyền `order` (từ API đơn hàng, có `emb_flow` theo từng đơn): đơn cũ tạo trước mốc deploy
 * luồng EMB, hoặc có sẵn PES/DST, vẫn theo luồng PES — hiện và sửa được ô PES/DST.
 */
export function useEmbFlow(order) {
  const [embFlow, setEmbFlow] = useState(() => !!daBiet?.emb_flow);

  useEffect(() => {
    let conSong = true;
    loadFeatures().then((f) => {
      if (conSong) setEmbFlow(!!f.emb_flow);
    });
    return () => {
      conSong = false;
    };
  }, []);

  if (order && typeof order.emb_flow === 'boolean') return embFlow && order.emb_flow;
  return embFlow;
}

// Remake Des theo mặt: đơn cũ (PES) gửi id dòng PES; đơn luồng EMB gửi id dòng EMB (đọc lại file EMB).
export const remakeMetaId = (order, design) => {
  if (design.pes_url) return design.meta_id || null;
  return order?.emb_flow === true && design.emb_meta_id ? design.emb_meta_id : null;
};
