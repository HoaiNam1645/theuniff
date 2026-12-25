import React, { useState, useEffect } from 'react';
import { createPortal } from 'react-dom';
import { useTranslation } from 'react-i18next';
import { useToast } from '../../contexts/ToastContext';
import orderService from '../../services/orderService';
import { remakeMetaId } from '../../utils/features';
import './TableOrderItems.css';

const TableOrderItems = ({ order, userRole }) => {
    const { t } = useTranslation();
    const toast = useToast();
    const [selectedMetaIds, setSelectedMetaIds] = useState([]);
    const [selectedItemIds, setSelectedItemIds] = useState([]);
    const [isRemaking, setIsRemaking] = useState(false);
    const [isRemakingQr, setIsRemakingQr] = useState(false);
    // Ảnh đang xem phóng to: { url, label }
    const [preview, setPreview] = useState(null);

    // Đóng khung xem ảnh bằng phím Esc
    useEffect(() => {
        if (!preview) return;
        const onKey = (e) => { if (e.key === 'Escape') setPreview(null); };
        window.addEventListener('keydown', onKey);
        return () => window.removeEventListener('keydown', onKey);
    }, [preview]);

    // Bấm vào mockup -> mở khung xem ngay trong trang, không nhảy tab mới
    const openPreview = (e, rawUrl, label) => {
        e.stopPropagation();
        const id = getGoogleDriveId(rawUrl);
        setPreview({ url: id ? `https://lh3.googleusercontent.com/d/${id}` : rawUrl, label });
    };

    if (!order.items || order.items.length === 0) {
        return <span className="table-items-empty">{t('orders.items.noItems')}</span>;
    }

    // Toggle meta selection for remake design
    const handleToggleMeta = (metaId, e) => {
        e.stopPropagation();
        setSelectedMetaIds((prev) =>
            prev.includes(metaId) ? prev.filter((id) => id !== metaId) : [...prev, metaId]
        );
    };

    // Toggle item selection for QR remake
    const handleToggleItem = (itemId, e) => {
        e.stopPropagation();
        setSelectedItemIds((prev) =>
            prev.includes(itemId) ? prev.filter((id) => id !== itemId) : [...prev, itemId]
        );
    };

    // Remake selected designs
    const handleRemakeSelected = async (e) => {
        e.stopPropagation();
        if (selectedMetaIds.length === 0) return;
        if (!window.confirm(`Remake ${selectedMetaIds.length} selected design(s)?`)) return;

        setIsRemaking(true);
        try {
            const response = await orderService.remakeFile(selectedMetaIds);
            if (response.status) {
                toast.success(`Successfully remade ${response.data.processed_metas?.length || 0} design(s)!`);
                setSelectedMetaIds([]);
            } else {
                toast.error(response.message || 'Remake failed');
            }
        } catch (error) {
            toast.error(error.response?.data?.message || 'An error occurred');
        } finally {
            setIsRemaking(false);
        }
    };

    // Remake selected QR codes
    const handleRemakeQr = async (e) => {
        e.stopPropagation();
        if (selectedItemIds.length === 0) return;
        if (!window.confirm(`Remake QR for ${selectedItemIds.length} selected item(s)?`)) return;

        setIsRemakingQr(true);
        try {
            const response = await orderService.remakeQr(selectedItemIds);
            if (response.status) {
                toast.success(response.message || 'QR codes remade successfully');
                setSelectedItemIds([]);
            } else {
                toast.error(response.message || 'Remake QR failed');
            }
        } catch (error) {
            toast.error(error.response?.data?.message || 'An error occurred');
        } finally {
            setIsRemakingQr(false);
        }
    };

    // Helper to extract Google Drive ID
    const getGoogleDriveId = (url) => {
        if (!url) return null;
        const match = url.match(/\/d\/([a-zA-Z0-9_-]+)/) || url.match(/id=([a-zA-Z0-9_-]+)/);
        return match ? match[1] : null;
    };

    const showControls = userRole === 'Admin' || userRole === 'Staff';

    return (
        <div className="table-items-container">
            {/* Actions Header - Only show if items selected */}
            {showControls && (selectedItemIds.length > 0 || selectedMetaIds.length > 0) && (
                <div className="table-items-actions">
                    {selectedMetaIds.length > 0 && (
                        <button
                            className="table-action-btn remake-des-btn"
                            onClick={handleRemakeSelected}
                            disabled={isRemaking}
                        >
                            {isRemaking ? '...' : `Remake Des (${selectedMetaIds.length})`}
                        </button>
                    )}
                    {selectedItemIds.length > 0 && (
                        <button
                            className="table-action-btn remake-qr-btn"
                            onClick={handleRemakeQr}
                            disabled={isRemakingQr}
                        >
                            {isRemakingQr ? '...' : `Remake QR (${selectedItemIds.length})`}
                        </button>
                    )}
                </div>
            )}

            <div className="table-items-list">
                {order.items.map((item, idx) => (
                    <div key={idx} className="table-item-full-card">
                        {/* Header Row: Checkbox, Index, Name, Qty */}
                        <div className="item-header-row">
                            <div className="item-main-info">
                                {showControls && (
                                    <input
                                        type="checkbox"
                                        className="item-checkbox"
                                        checked={selectedItemIds.includes(item.id)}
                                        onChange={(e) => handleToggleItem(item.id, e)}
                                        onClick={(e) => e.stopPropagation()}
                                        title="Select to Remake QR"
                                    />
                                )}
                                <span className="item-index">{idx + 1}</span>
                                <div className="item-titles">
                                    <div className="item-name" title={item.product_name}>{item.product_name}</div>
                                    <div className="item-sub-info">
                                        {(item.sku || item.variant?.sku) && <span>SKU: {item.sku || item.variant.sku}</span>}
                                        {item.variant_id && <span>VarID: {item.variant_id}</span>}
                                        {/* Size/màu nằm ở bảng biến thể chứ không ở order_items, nên API
                                            trả chúng trong `item.variant`. Vẫn đọc cả `item.size`/`item.color`
                                            phẳng vì vài endpoint khác (track order) trả theo dạng đó. */}
                                        {(item.size || item.variant?.size) && <span>Size: {item.size || item.variant.size}</span>}
                                        {(item.color || item.variant?.color) && <span>Color: {item.color || item.variant.color}</span>}
                                    </div>
                                </div>
                            </div>
                            <div className="item-qty">Qty: {item.quantity}</div>
                        </div>

                        {/* Attributes */}
                        <div className="item-attributes-grid">
                            {item.color && (
                                <div className="attr-col">
                                    <span className="attr-label">Màu</span>
                                    <span className="attr-val-color">
                                        <span style={{ backgroundColor: item.color.toLowerCase() }} className="color-dot"></span>
                                        {item.color}
                                    </span>
                                </div>
                            )}
                            {item.size && (
                                <div className="attr-col">
                                    <span className="attr-label">Kích thước</span>
                                    <span className="attr-val">{item.size}</span>
                                </div>
                            )}
                            {item.style && (
                                <div className="attr-col">
                                    <span className="attr-label">Kiểu dáng</span>
                                    <span className="attr-val">{item.style}</span>
                                </div>
                            )}
                            {item.stitch_count > 0 && (
                                <div className="attr-col">
                                    <span className="attr-label">Số mũi</span>
                                    <span className="attr-val">{item.stitch_count.toLocaleString()}</span>
                                </div>
                            )}
                        </div>

                        {/* Mockups + Merge Images (inline) */}
                        <div className="item-mockups-row">
                            {item.mockup && (
                                <div
                                    className="mockup-wrap"
                                    onClick={(e) => openPreview(e, item.mockup, 'Front')}
                                >
                                    <img
                                        src={(() => {
                                            const id = getGoogleDriveId(item.mockup);
                                            return id ? `https://lh3.googleusercontent.com/d/${id}=s220` : item.mockup;
                                        })()}
                                        alt="Front"
                                    />
                                    <span className="mockup-label">Mặt trước</span>
                                </div>
                            )}
                            {item.mockup_back && (
                                <div
                                    className="mockup-wrap"
                                    onClick={(e) => openPreview(e, item.mockup_back, 'Back')}
                                >
                                    <img
                                        src={(() => {
                                            const id = getGoogleDriveId(item.mockup_back);
                                            return id ? `https://lh3.googleusercontent.com/d/${id}=s220` : item.mockup_back;
                                        })()}
                                        alt="Back"
                                    />
                                    <span className="mockup-label">Mặt sau</span>
                                </div>
                            )}
                            {/* Merge Images (for Tumbler/Print orders) */}
                            {item.merge_images && item.merge_images.map((imgUrl, mIdx) => (
                                <div
                                    key={`merge-${mIdx}`}
                                    className="mockup-wrap merge-image"
                                    onClick={(e) => openPreview(e, imgUrl, `Merge ${mIdx + 1}`)}
                                >
                                    <img
                                        src={(() => {
                                            const id = getGoogleDriveId(imgUrl);
                                            return id ? `https://lh3.googleusercontent.com/d/${id}=s220` : imgUrl;
                                        })()}
                                        alt={`Merged ${mIdx + 1}`}
                                    />
                                    <span className="mockup-label">Merge {mIdx + 1}</span>
                                </div>
                            ))}
                            {item.designs?.filter((design) => design.print_url && /\.(png|jpe?g|webp|gif)(\?.*)?$/i.test(design.print_url)).map((design, dIdx) => (
                                <div
                                    key={`print-${design.position}-${dIdx}`}
                                    className="mockup-wrap print-design-image"
                                    onClick={(e) => openPreview(e, design.print_url, `File in - ${design.position}`)}
                                >
                                    <img src={design.print_url} alt={`File in ${design.position}`} />
                                    <span className="mockup-label">File in · {design.position}</span>
                                </div>
                            ))}
                        </div>

                        {/* Design Files */}
                        {item.designs && item.designs.length > 0 && (
                            <div className="item-designs-list">
                                {item.designs.map((design, dIdx) => (
                                    <div key={dIdx} className="design-row">
                                        <div className="design-info">
                                            {/* Checkbox for Remake Design */}
                                            {showControls && remakeMetaId(order, design) && (
                                                <input
                                                    type="checkbox"
                                                    checked={selectedMetaIds.includes(remakeMetaId(order, design))}
                                                    onChange={(e) => handleToggleMeta(remakeMetaId(order, design), e)}
                                                    onClick={(e) => e.stopPropagation()}
                                                    className="design-checkbox"
                                                    title="Select to Remake Design"
                                                />
                                            )}
                                            <span className="design-pos">{design.position?.toUpperCase()}</span>
                                        </div>
                                        <div className="design-files">
                                            {design.dst_url && (
                                                <a href={design.dst_url} target="_blank" rel="noopener noreferrer" onClick={(e) => e.stopPropagation()} className="file-btn file-dst">
                                                    DST {design.stitch_source !== 'emb' && design.stitch_count > 0 ? `(${design.stitch_count.toLocaleString()})` : ''}
                                                </a>
                                            )}
                                            {design.emb_url && (
                                                <a href={design.emb_url} target="_blank" rel="noopener noreferrer" onClick={(e) => e.stopPropagation()} className="file-btn file-emb">
                                                    EMB {design.stitch_source === 'emb' && design.stitch_count > 0 ? `(${design.stitch_count.toLocaleString()})` : ''}
                                                </a>
                                            )}
                                            {design.color_count != null && (
                                                <span className="file-btn file-colors" title={t('orders.items.threadColors', 'Thread colors')}>
                                                    {design.color_count} {t('orders.items.colorsShort', 'colors')}
                                                </span>
                                            )}
                                            {design.emb_preview_url && (
                                                <a href={design.emb_preview_url} target="_blank" rel="noopener noreferrer" onClick={(e) => e.stopPropagation()} className="file-btn file-preview">
                                                    {t('orders.items.previewFile', 'Preview')}
                                                </a>
                                            )}
                                            {design.pes_url && <a href={design.pes_url} target="_blank" rel="noopener noreferrer" onClick={(e) => e.stopPropagation()} className="file-btn file-pes">PES</a>}
                                            {design.pdf_url && <a href={design.pdf_url} target="_blank" rel="noopener noreferrer" onClick={(e) => e.stopPropagation()} className="file-btn file-pdf">PDF</a>}
                                            {design.print_url && <a href={design.print_url} target="_blank" rel="noopener noreferrer" onClick={(e) => e.stopPropagation()} className="file-btn file-print">FILE IN</a>}
                                        </div>
                                    </div>
                                ))}
                            </div>
                        )}
                    </div>
                ))}
            </div>

            {/* Khung xem ảnh — dựng qua portal để không bị ô bảng cắt mất */}
            {preview && createPortal(
                <div className="mockup-preview-backdrop" onClick={() => setPreview(null)}>
                    <div className="mockup-preview-box" onClick={(e) => e.stopPropagation()}>
                        <div className="mockup-preview-bar">
                            <span>{preview.label}</span>
                            <div className="mockup-preview-tools">
                                <a
                                    href={preview.url}
                                    target="_blank"
                                    rel="noopener noreferrer"
                                    className="mockup-preview-open"
                                >
                                    {t('orders.items.preview.openNewTab')}
                                </a>
                                <button
                                    type="button"
                                    className="mockup-preview-close"
                                    onClick={() => setPreview(null)}
                                    aria-label={t('orders.items.preview.close')}
                                >
                                    ×
                                </button>
                            </div>
                        </div>
                        <img src={preview.url} alt={preview.label} />
                    </div>
                </div>,
                document.body
            )}
        </div>
    );
};

export default TableOrderItems;
