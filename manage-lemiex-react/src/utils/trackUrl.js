/**
 * Dựng URL trang tra cứu đơn.
 *
 * `VITE_TRACK_BASE_URL` mỗi môi trường một kiểu — có nơi đã kèm sẵn `/track`,
 * có nơi không:
 *
 *   .env             http://localhost:5001          (không có)
 *   .env.staging     https://lemiex.us/track        (CÓ)
 *   .env.production  http://manage.lemiex.us:5001   (không có)
 *
 * Nơi gọi lại luôn nối thêm `/track/{id}`, nên bản staging ra
 * `/track/track/8534` và trả 404. Thay vì sửa một file .env rồi lần sau lại
 * quên, hàm này cắt bỏ `/track` thừa ở đuôi — mọi biến thể đều ra đúng.
 */
export const trackUrl = (orderId, query = '') => {
    const base = (import.meta.env.VITE_TRACK_BASE_URL || window.location.origin)
        .replace(/\/+$/, '')        // bỏ dấu / ở cuối
        .replace(/\/track$/i, '');  // bỏ /track nếu biến đã kèm sẵn

    return `${base}/track/${orderId}${query}`;
};

export default trackUrl;

/* Đọc mã đơn từ nội dung mã QR.
   Mã QR trên thùng hàng chứa CẢ ĐƯỜNG DẪN đầy đủ, không phải mã trần. Đưa
   nguyên chuỗi đó vào trackUrl() thì nó bị ghép làm mã đơn, ra link kiểu
   https://lemiex.us/track/https://lemiex.us/track/370246384981?...
   Hàm này nhận cả hai dạng — đường dẫn đầy đủ hoặc mã trần — và trả về mã đơn
   kèm phần tham số cần giữ lại. Trả null nếu không đọc được. */
export const docMaDonTuQr = (chuoi) => {
    const t = String(chuoi ?? '').trim();
    if (!t) return null;

    // Mã trần: chỉ toàn chữ số
    if (/^\d+$/.test(t)) return { maDon: t, thamSo: '' };

    // Đường dẫn: lấy phần sau /track/
    const khop = t.match(/\/track\/(\d+)/);
    if (!khop) return null;

    let thamSo = '';
    try {
        const u = new URL(t, window.location.origin);
        const giu = ['stt', 'item_id', 'item_stt'];
        const cap = giu
            .map((k) => [k, u.searchParams.get(k)])
            .filter(([, v]) => v !== null && v !== '');
        if (cap.length) thamSo = '?' + cap.map(([k, v]) => `${k}=${v}`).join('&');
    } catch {
        // Không phải URL hợp lệ — vẫn dùng được mã đơn vừa tách ra
    }
    return { maDon: khop[1], thamSo };
};

