import React, { useMemo, useState } from 'react';
import { X } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { colorToHex, luminance } from '../../utils/apparelColors';
import './BangChonMau.css';

/**
 * Bộ chọn nhiều màu cho Embroidery Fee — cùng ngôn ngữ thị giác với dãy
 * swatch bên màn Sản phẩm (ô màu + TÊN, vì ô màu suông không phân biệt nổi
 * "Silver" với "Ash").
 *
 * Chọn từ bảng, không gõ tự do: tên màu chảy thẳng vào đơn và nhãn cho
 * xưởng, một lần gõ nhầm kiểu "Giltter" là lệch dữ liệu cả chuỗi.
 *
 * Danh sách dưới đây gộp: bảng màu chỉ thêu đội đang dùng (Aqua, Aurora
 * White, Champagne Gold…) + bảng màu vải Gildan/Bella/Comfort Colors +
 * các tên chuẩn phổ biến. Màu nào apparelColors biết thì lấy hex ở đó,
 * còn lại ghi hex tại chỗ.
 */
const DANH_SACH_MAU = [
  // Trắng / kem / be
  ['White', '#ffffff'], ['Aurora White', '#f4f6f8'], ['Ivory', '#f6f2e6'],
  ['Natural', '#f2ece1'], ['Cream', '#f3e9d2'], ['Beige', '#e3d5b8'],
  ['Sand', '#d9cbb3'], ['Tan', '#cdb891'], ['Khaki', '#b7a878'],
  // Xám / đen
  ['Silver', '#c7c9cb'], ['Ash', '#cfd2cd'], ['Grey', '#9b9b9b'],
  ['Sport Grey', '#a5a5a5'], ['Granite', '#a8a9ad'], ['Charcoal', '#4b4f54'],
  ['Black', '#141414'],
  // Vàng / cam
  ['Butter', '#f5e6a8'], ['Yellow', '#f6d155'], ['Mustard', '#d4a72c'],
  ['Gold', '#c9a227'], ['Champagne Gold', '#d8c08a'], ['Metallic Gold', '#b8860b'],
  ['Orange', '#e8712f'], ['Burnt Orange', '#bf5b28'], ['Rust', '#a34a28'],
  ['Copper', '#b06a3b'], ['Bronze', '#8c6a3f'], ['Peach', '#f5c6a5'],
  ['Coral', '#ef7562'], ['Salmon', '#f0937f'], ['Yam', '#b5714b'],
  // Hồng / đỏ
  ['Light Pink', '#f2c4d0'], ['Baby Pink', '#f4c2cd'], ['Pink', '#e79ab5'],
  ['Blossom', '#eab8c8'], ['Hot Pink', '#e5518c'], ['Fuchsia', '#c73f8e'],
  ['Magenta', '#b62b74'], ['Heliconia', '#d64388'], ['Berry', '#9d3559'],
  ['Cranberry', '#8d2f45'], ['Red', '#c8102e'], ['Crimson', '#a6192e'],
  ['Cardinal', '#8a1538'], ['Maroon', '#6b2237'], ['Wine', '#722f37'],
  ['Burgundy', '#5c2431'],
  // Tím
  ['Lavender', '#c3b3d6'], ['Lilac', '#b294c7'], ['Orchid', '#a97bb5'],
  ['Violet', '#7d5aa0'], ['Purple', '#5e3a87'], ['Plum', '#4e2a5a'],
  // Xanh dương
  ['Sky Blue', '#9ac8e8'], ['Light Blue', '#a8c8e0'], ['Baby Blue', '#b3d4ea'],
  ['Chambray', '#8ba6c1'], ['Aqua', '#5bc2c7'], ['Turquoise', '#3aa8b8'],
  ['Teal', '#2c7f8c'], ['Blue Jean', '#6b8cae'], ['Denim', '#4a6b8a'],
  ['Bay', '#5b9bb5'], ['Blue', '#2f5fa5'], ['Royal Blue', '#27488f'],
  ['Navy', '#1f2a44'], ['Midnight Blue', '#19203a'],
  // Xanh lá
  ['Mint', '#b5dec1'], ['Sage', '#a8b8a0'], ['Lime', '#a4c639'],
  ['Light Green', '#9ccc8f'], ['Kelly Green', '#2e8b57'], ['Irish Green', '#3a9e4e'],
  ['Green', '#2f7a3d'], ['Emerald', '#2e7d5b'], ['Forest Green', '#26443a'],
  ['Olive', '#6b6b3f'], ['Military Green', '#5a5f4a'], ['Moss', '#7a805f'],
  // Nâu
  ['Brown', '#5f4433'], ['Chocolate', '#4a3226'], ['Dark Chocolate', '#3c2a20'],
  ['Espresso', '#3e2f28'], ['Coffee', '#6a4e3a'],
];

// Tra hex: uu tien bang cua chinh component (day du 84 ten), roi moi toi
// apparelColors (bang mau vai — thieu Silver, Royal Blue, Baby Pink...).
const HEX_THEO_TEN = new Map(DANH_SACH_MAU.map(([ten, hex]) => [ten.toLowerCase(), hex]));
export const hexCua = (ten, hex) => HEX_THEO_TEN.get(String(ten).toLowerCase()) || colorToHex(ten) || hex;

const BangChonMau = ({ value = [], onChange }) => {
  const { t } = useTranslation();
  const [mo, datMo] = useState(false);
  const [loc, datLoc] = useState('');

  const daChon = useMemo(() => new Set(value.map((v) => v.toLowerCase())), [value]);
  const hien = useMemo(() => {
    const q = loc.trim().toLowerCase();
    return q ? DANH_SACH_MAU.filter(([ten]) => ten.toLowerCase().includes(q)) : DANH_SACH_MAU;
  }, [loc]);

  const dao = (ten) => {
    if (daChon.has(ten.toLowerCase())) {
      onChange(value.filter((v) => v.toLowerCase() !== ten.toLowerCase()));
    } else {
      onChange([...value, ten]);
    }
  };

  return (
    <div className="bcm">
      {/* Hàng màu đã chọn — bấm × để bỏ */}
      <div
        className={`bcm-chon ${mo ? 'mo' : ''}`}
        role="button"
        tabIndex={0}
        onClick={() => datMo((m) => !m)}
        onKeyDown={(e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); datMo((m) => !m); } }}
      >
        {value.length === 0 ? (
          <span className="bcm-goi-y">{t('tiers.modals.embroideryFee.pickColors', 'Click to pick colors…')}</span>
        ) : (
          value.map((ten) => (
            <span className="bcm-chip" key={ten}>
              <i className="bcm-o" style={{ background: hexCua(ten, '#ccc') }} />
              {ten}
              <button
                type="button"
                className="bcm-bo"
                aria-label={`remove ${ten}`}
                onClick={(e) => { e.stopPropagation(); dao(ten); }}
              >
                <X size={11} />
              </button>
            </span>
          ))
        )}
        <span className="bcm-dem">{value.length > 0 ? value.length : ''}</span>
      </div>

      {mo && (
        <div className="bcm-bang">
          <input
            className="bcm-loc"
            value={loc}
            onChange={(e) => datLoc(e.target.value)}
            placeholder={t('tiers.modals.embroideryFee.searchColor', 'Search color…')}
            autoFocus
          />
          <div className="bcm-luoi">
            {hien.map(([ten, hex]) => {
              const mau = hexCua(ten, hex);
              const chon = daChon.has(ten.toLowerCase());
              return (
                <button
                  type="button"
                  key={ten}
                  className={`bcm-mau ${chon ? 'chon' : ''}`}
                  onClick={() => dao(ten)}
                  title={ten}
                >
                  <i
                    className="bcm-o"
                    style={{ background: mau }}
                    data-sang={luminance(mau) > 0.82 ? '1' : undefined}
                  />
                  <span className="bcm-ten">{ten}</span>
                </button>
              );
            })}
            {hien.length === 0 && (
              <span className="bcm-trong">{t('tiers.modals.embroideryFee.noColorMatch', 'No color matches')}</span>
            )}
          </div>
        </div>
      )}
    </div>
  );
};

export default BangChonMau;
