/* Trang tiếp đất sau khi đăng nhập, theo vai trò.
   QC / Packing / Shipout bị chặn khỏi dashboard và trang quản trị, nhưng trước
   đây đăng nhập xong vẫn bị đẩy về /dashboard — nên bị đá sang /forbidden, mà
   trang đó lại có nút "về dashboard": thành vòng lặp, người dùng tưởng không
   đăng nhập được.
   Việc của ba vai trò này là quét QR trên thùng hàng rồi mở màn theo dõi đơn,
   nên cho tiếp đất ở /welcome — sidebar ở đó có sẵn ô tra mã đơn và máy quét. */
const VAI_TRO_XUONG = ['QC', 'Packing', 'Shipout'];

export const laVaiTroXuong = (nguoiDung) =>
  VAI_TRO_XUONG.includes(nguoiDung?.role?.name || nguoiDung?.role);

export const trangDich = (nguoiDung) => (laVaiTroXuong(nguoiDung) ? '/welcome' : '/dashboard');

export default trangDich;
