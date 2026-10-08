# Quy ước icon

Dự án dùng **lucide-react**. Không viết SVG thủ công nữa, không dùng emoji làm icon.

## Vì sao chọn Lucide

| | |
|---|---|
| Khớp sẵn với code cũ | 188 SVG viết tay trong dự án đều là `viewBox="0 0 24 24"`, `stroke-width="2"`, `fill="none"` — đúng chuẩn Lucide, nên thay vào là khớp ngay, không lệch nét |
| Đủ dùng | ~1.600 icon (Heroicons chỉ ~300), đủ cho các khái niệm riêng của nghề: kho, thêu, in, vận đơn, khổ thêu |
| Nhẹ | Mỗi icon là một component riêng, Vite tree-shake nên chỉ icon nào dùng mới vào bundle |
| Giấy phép ISC | Dùng thương mại thoải mái |

## Cách dùng

```jsx
import { Package, Truck } from 'lucide-react';

<Package size={16} />                       // trong nút, trong ô bảng
<Truck size={18} />                         // nút chỉ có icon
<Package size={20} strokeWidth={1.75} />    // tiêu đề, thẻ thống kê
```

## Kích thước

| Chỗ dùng | size |
|---|---|
| Trong dòng chữ, trong ô bảng, trong nút có chữ | **16** |
| Nút chỉ có icon, sidebar | **18** |
| Tiêu đề mục, thẻ thống kê, trạng thái rỗng | **20–24** |

Không đặt `width`/`height` bằng CSS — dùng `size` để nét vẽ giữ đúng tỉ lệ.

## Màu

Icon **kế thừa `currentColor`**. Muốn đổi màu thì đổi `color` của phần tử chứa nó,
đừng đặt `stroke`/`fill` trực tiếp — làm vậy sẽ hỏng khi chuyển dark mode.

```jsx
<span className="stat-icon"><Package size={20} /></span>   /* .stat-icon { color: var(--color-accent-primary) } */
```

## Đừng làm

- ❌ Emoji làm icon (`📦`, `✅`) — mỗi hệ điều hành vẽ một kiểu, không đổi được màu,
  không canh được kích thước, và trình đọc màn hình đọc thành "gói hàng"
- ❌ Dán thẳng `<svg><path d="..."/></svg>` — không ai sửa lại được, không tái dùng
- ❌ Đặt `stroke="#..."` cứng trên icon
