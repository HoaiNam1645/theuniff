/**
 * Bảng mã màu cho màu vải áo.
 *
 * Vì sao cần file này: trước đây màu được đoán bằng cách tạo một thẻ div, gán
 * `style.color = "Blue jean"` rồi đọc computed style. Cách đó chỉ hiểu được
 * 140 tên màu CSS, trong khi kho đang có 47 màu vải mà CSS chỉ biết 13. Số
 * còn lại — Ash, Athletic Heather, Chambray, Espresso, Moss, Sand, Sport grey,
 * Yam… — đều rơi về cùng một màu xám, nên nhìn bảng không phân biệt được gì.
 *
 * Không có thư viện nào giải được việc này: "Blue jean" không phải màu CSS,
 * nó là tên thương mại của nhà cung cấp. Phải tra bảng.
 *
 * Mã màu lấy theo bảng màu vải của Gildan / Bella+Canvas / Comfort Colors —
 * ba nhà cung cấp đang dùng.
 */

// Chuẩn hoá tên trước khi tra: bỏ hoa/thường, bỏ tiền tố "solid", hậu tố
// "blend", gộp khoảng trắng. "Solid Navy Blend" và "navy" cùng ra một mã.
const normalize = (name) =>
    String(name || '')
        .toLowerCase()
        .replace(/\bsolid\b|\bblend\b|\bheather\b(?=\s*$)/g, ' ')
        .replace(/[^a-z0-9]+/g, ' ')
        .trim();

const COLORS = {
    // Trung tính
    'white': '#ffffff',
    'natural': '#f2ece1',
    'ivory': '#f6f2e6',
    'butter': '#f5e6a8',
    'sand': '#d9cbb3',
    'ash': '#cfd2cd',
    'granite': '#a8a9ad',
    'sport grey': '#a5a5a5',
    'grey': '#9b9b9b',
    'gray': '#9b9b9b',
    'athletic': '#c9ccd1',
    'dark': '#4a4d52',
    'charcoal': '#4b4f54',
    'pepper': '#5c5c5a',
    'black': '#141414',

    // Xanh dương
    'light blue': '#a8c8e0',
    'chambray': '#8ba6c1',
    'blue jean': '#6b8cae',
    'denim': '#4a6b8a',
    'bay': '#5b9bb5',
    'navy': '#1f2a44',

    // Xanh lá
    'light green': '#b5d6a7',
    'irish green': '#00a04a',
    'moss': '#7a8450',
    'military green': '#5f6b4c',
    'forest green': '#22462f',

    // Đỏ / hồng
    'light pink': '#f2c9d4',
    'blossom': '#e8b4c4',
    'orchid': '#c48bbd',
    'heliconia': '#e0509a',
    'berry': '#8e4363',
    'cranberry': '#9c3353',
    'crimson': '#a4283c',
    'red': '#c8202f',
    'maroon': '#6b2233',

    // Cam / nâu
    'orange': '#e06a20',
    'burnt orange': '#b8541f',
    'yam': '#c96a3a',
    'gold': '#e0aa2c',
    'espresso': '#3d2b23',
    'dark chocolate': '#3a2a24',

    // Tím
    'violet': '#7a5aa8',
    'purple': '#5b3f8c',
};

// Lỗi chính tả có thật trong dữ liệu — ghi rõ ra đây thay vì âm thầm trả xám,
// để còn biết mà sửa ở nguồn.
const TYPOS = {
    'while': 'white',
    'crunhberry': 'cranberry',
};

/** Trả về mã hex cho một tên màu vải. null nếu không tra được. */
export const colorToHex = (name) => {
    const key = normalize(name);
    if (!key) return null;
    if (COLORS[key]) return COLORS[key];
    if (TYPOS[key] && COLORS[TYPOS[key]]) return COLORS[TYPOS[key]];

    // "Dark heather" -> normalize thành "dark"; "Athletic Heather" -> "athletic".
    // Nếu vẫn trượt, thử khớp từ cuối (thường là tên màu gốc: "heather navy").
    const words = key.split(' ');
    for (let i = 0; i < words.length; i++) {
        const tail = words.slice(i).join(' ');
        if (COLORS[tail]) return COLORS[tail];
    }
    return null;
};

/** Độ sáng cảm nhận (0–1), dùng để quyết định ô màu có cần viền đậm không. */
export const luminance = (hex) => {
    const m = /^#?([0-9a-f]{6})$/i.exec(hex || '');
    if (!m) return 0.5;
    const n = parseInt(m[1], 16);
    const [r, g, b] = [(n >> 16) & 255, (n >> 8) & 255, n & 255].map((c) => {
        const s = c / 255;
        return s <= 0.03928 ? s / 12.92 : Math.pow((s + 0.055) / 1.055, 2.4);
    });
    return 0.2126 * r + 0.7152 * g + 0.0722 * b;
};

/** Màu vải loại "heather/marl" là sợi pha hai tông, không phải màu trơn. */
export const isHeather = (name) => /heather|marl|melange/i.test(String(name || ''));
