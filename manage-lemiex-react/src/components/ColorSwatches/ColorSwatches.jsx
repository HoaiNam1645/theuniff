import React, { useState } from 'react';
import { createPortal } from 'react-dom';
import { colorToHex, luminance, isHeather } from '../../utils/apparelColors';
import './ColorSwatches.css';

/**
 * Dãy ô màu cho một sản phẩm.
 *
 * Có sản phẩm mang hàng chục màu, xếp hết ra thì cột phình và dòng cao gấp
 * đôi. Nên hiển thị tối đa `max` ô, phần dư gom vào một chip "+N"; rê chuột
 * lên chip thì mở bảng đầy đủ có kèm TÊN màu — vì ô màu suông không đọc được
 * "Bay" khác "Chambray" ở chỗ nào.
 */
const ColorSwatches = ({ colors = [], max = 6 }) => {
    const [popover, setPopover] = useState(null); // { x, y }

    if (!colors.length) {
        return <span className="swatches-empty">—</span>;
    }

    const shown = colors.slice(0, max);
    const hidden = colors.length - shown.length;

    const openPopover = (e) => {
        const r = e.currentTarget.getBoundingClientRect();
        setPopover({ x: r.left + r.width / 2, y: r.bottom + 6 });
    };

    return (
        <div className="swatches" onMouseLeave={() => setPopover(null)}>
            {shown.map((c, i) => (
                <Swatch key={`${c}-${i}`} name={c} />
            ))}

            {hidden > 0 && (
                <button
                    type="button"
                    className="swatch-more"
                    onMouseEnter={openPopover}
                    onClick={(e) => { e.stopPropagation(); openPopover(e); }}
                >
                    +{hidden}
                </button>
            )}

            {popover && createPortal(
                <div
                    className="swatch-popover"
                    style={{ left: popover.x, top: popover.y }}
                    onMouseLeave={() => setPopover(null)}
                >
                    {colors.map((c, i) => (
                        <span className="swatch-popover-row" key={`${c}-${i}`}>
                            <Swatch name={c} />
                            <span className="swatch-popover-name">{c}</span>
                        </span>
                    ))}
                </div>,
                document.body
            )}
        </div>
    );
};

const Swatch = ({ name }) => {
    const hex = colorToHex(name);
    // Không tra được thì hiện ô gạch chéo thay vì tô xám — xám là một màu vải
    // có thật (Grey, Granite), lẫn vào thì không biết đâu là màu đâu là lỗi.
    if (!hex) {
        return <span className="swatch swatch-unknown" title={`${name} (chưa có mã màu)`} />;
    }
    return (
        <span
            className={`swatch${luminance(hex) > 0.82 ? ' swatch-pale' : ''}${isHeather(name) ? ' swatch-heather' : ''}`}
            style={{ '--swatch': hex }}
            title={name}
        />
    );
};

export default ColorSwatches;
