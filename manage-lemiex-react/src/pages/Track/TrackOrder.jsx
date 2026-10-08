import { useState, useEffect, useRef, useCallback } from 'react';
import { useParams, useNavigate, useSearchParams } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { Html5Qrcode } from 'html5-qrcode';
import { AlertTriangle, Camera, Package, Palette, Check, Circle, Hourglass, ChevronDown, ChevronRight, ChevronLeft, ImageOff } from 'lucide-react';
import FallbackImage from '../../components/FallbackImage/FallbackImage';
import './TrackOrder.css';

// Google Drive "/file/d/{id}/view" links don't render as <img>. Convert any Drive
// URL to the directly-embeddable lh3.googleusercontent.com form. Non-Drive URLs pass through.
const toDisplayImageUrl = (url) => {
  if (!url || typeof url !== 'string') return url;
  if (!/drive\.google\.com|docs\.google\.com/.test(url)) return url;
  const m =
    url.match(/\/file\/d\/([-\w]+)/) ||   // .../file/d/{id}/view
    url.match(/[?&]id=([-\w]+)/) ||        // .../open?id={id}, /uc?id={id}
    url.match(/\/d\/([-\w]+)/);            // .../d/{id}
  return m ? `https://lh3.googleusercontent.com/d/${m[1]}` : url;
};

const TrackOrder = () => {
  const { t } = useTranslation();
  const API_BASE_URL = import.meta.env.VITE_API_BASE_URL || 'http://localhost:8000/api';

  const { orderId } = useParams();
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  // stt = quantity index, item_id = database ID, item_stt = page index
  const stt = searchParams.get('stt');
  const itemIdFromUrl = searchParams.get('item_id');
  const itemSttFromUrl = searchParams.get('item_stt');

  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [orderData, setOrderData] = useState(null);
  const [expandedItems, setExpandedItems] = useState({});
  // Per-item note editing (keyed by item id) + which item is currently saving
  const [itemNotes, setItemNotes] = useState({});
  const [savingNote, setSavingNote] = useState(null);

  // Loading state for checkbox updates
  const [updatingDesign, setUpdatingDesign] = useState(null);

  // Confirmation modal state
  const [showConfirmModal, setShowConfirmModal] = useState(false);
  const [confirmData, setConfirmData] = useState(null);

  // Store needle assignments for each design (for drag and drop)
  const [needleAssignments, setNeedleAssignments] = useState({});
  const [draggedNeedle, setDraggedNeedle] = useState(null);
  const [selectedNeedle, setSelectedNeedle] = useState(null);

  // Store validated color image URLs per item (to reuse for backgrounds)
  const [validatedColorImages, setValidatedColorImages] = useState({});

  // Pagination state - 1 item per page
  const [currentPage, setCurrentPage] = useState(1);
  const itemsPerPage = 1;

  // QR Scanner states
  const [showScanner, setShowScanner] = useState(false);
  const [scannerError, setScannerError] = useState(null);
  const scannerRef = useRef(null);
  const html5QrCodeRef = useRef(null);

  useEffect(() => {
    fetchOrderTracking();
  }, [orderId, stt, itemIdFromUrl, itemSttFromUrl]);

  // Cleanup scanner on unmount
  useEffect(() => {
    return () => {
      stopScanner();
    };
  }, []);

  // Start QR Scanner
  const startScanner = async () => {
    setScannerError(null);

    // Check if running on HTTPS (required for camera on mobile)
    if (window.location.protocol !== 'https:' && window.location.hostname !== 'localhost') {
      setScannerError(t('trackOrder.scanner.httpsRequired'));
      return;
    }

    // Check if camera is supported
    if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
      setScannerError(t('trackOrder.scanner.notSupported'));
      return;
    }

    // Request camera permission first
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: 'environment' } });
      // Permission granted, stop the test stream
      stream.getTracks().forEach(track => track.stop());
    } catch (permErr) {
      console.error('Camera permission error:', permErr);
      if (permErr.name === 'NotAllowedError') {
        setScannerError(t('trackOrder.scanner.permissionDenied'));
      } else if (permErr.name === 'NotFoundError') {
        setScannerError(t('trackOrder.scanner.notFound'));
      } else if (permErr.name === 'NotReadableError') {
        setScannerError(t('trackOrder.scanner.inUse'));
      } else {
        setScannerError(t('trackOrder.scanner.error', { error: permErr.message }));
      }
      return;
    }

    setShowScanner(true);

    // Wait for DOM to render
    setTimeout(async () => {
      try {
        const html5QrCode = new Html5Qrcode("qr-reader");
        html5QrCodeRef.current = html5QrCode;

        // Get container width for responsive qrbox
        const containerWidth = document.getElementById("qr-reader")?.offsetWidth || 350;
        const qrboxSize = Math.min(containerWidth - 40, 280);

        // Try back camera first, fallback to front camera
        let cameraConfig = { facingMode: "environment" };

        try {
          await html5QrCode.start(
            cameraConfig,
            {
              fps: 10,
              qrbox: { width: qrboxSize, height: qrboxSize },
              aspectRatio: 1.0
            },
            (decodedText) => {
              handleQrResult(decodedText);
            },
            (errorMessage) => {
              // Ignore scan errors (no QR found in frame)
            }
          );
        } catch (backCamErr) {
          console.warn('Back camera failed, trying front camera:', backCamErr);
          // Fallback to front camera
          try {
            await html5QrCode.start(
              { facingMode: "user" },
              {
                fps: 10,
                qrbox: { width: qrboxSize, height: qrboxSize },
                aspectRatio: 1.0
              },
              (decodedText) => {
                handleQrResult(decodedText);
              },
              (errorMessage) => { }
            );
          } catch (frontCamErr) {
            throw frontCamErr;
          }
        }
      } catch (err) {
        console.error('Failed to start scanner:', err);
        setScannerError(t('trackOrder.scanner.startFailed', { error: err.message || 'Unknown error' }));
        setShowScanner(false);
      }
    }, 200);
  };

  // Stop QR Scanner
  const stopScanner = async () => {
    if (html5QrCodeRef.current) {
      try {
        await html5QrCodeRef.current.stop();
        html5QrCodeRef.current = null;
      } catch (err) {
        console.error('Error stopping scanner:', err);
      }
    }
    setShowScanner(false);
  };

  // Handle QR scan result
  const handleQrResult = (url) => {
    stopScanner();

    // Extract orderId from URL
    // Expected format: http://domain/track/{orderId}?stt=X&item_id=Y
    const match = url.match(/\/track\/(\d+)/);

    if (match) {
      const newOrderId = match[1];

      // Extract query params if present
      let queryParams = '';
      try {
        const urlObj = new URL(url);
        const sttParam = urlObj.searchParams.get('stt');
        const itemId = urlObj.searchParams.get('item_id');
        const itemStt = urlObj.searchParams.get('item_stt');
        const params = [];
        if (sttParam) params.push(`stt=${sttParam}`);
        if (itemId) params.push(`item_id=${itemId}`);
        if (itemStt) params.push(`item_stt=${itemStt}`);
        if (params.length > 0) queryParams = `?${params.join('&')}`;
      } catch (e) {
        // URL parsing failed, continue without params
      }

      // Navigate to new track page
      navigate(`/track/${newOrderId}${queryParams}`);
    } else {
      alert(t('trackOrder.scanner.invalidQr'));
    }
  };

  const fetchOrderTracking = async (preservePage = false) => {
    try {
      setLoading(true);
      setError(null);

      // Build API URL with query params
      // stt = quantity index, item_id = database ID
      let apiUrl = `${API_BASE_URL}/orders/track/${orderId}`;
      const params = [];
      if (stt) params.push(`stt=${stt}`);
      if (itemIdFromUrl) params.push(`item_id=${itemIdFromUrl}`);
      if (params.length > 0) apiUrl += `?${params.join('&')}`;

      const response = await fetch(apiUrl, {
        headers: {
          'Accept': 'application/json',
          'Content-Type': 'application/json',
          'ngrok-skip-browser-warning': 'true'
        },
        credentials: 'include'
      });

      if (!response.ok) throw new Error(`HTTP error! status: ${response.status}`);
      const data = await response.json();

      if (data.success) {
        setOrderData(data.data);

        // If preservePage is true, keep current page (for status updates)
        if (preservePage) {
          setExpandedItems({ [0]: true });
          return;
        }

        // Auto expand and navigate to correct page based on URL params
        if (data.data.items?.length > 0) {
          if (itemSttFromUrl) {
            // item_stt is the sequential index (1, 2, 3, ...)
            const pageNum = parseInt(itemSttFromUrl);
            if (pageNum >= 1 && pageNum <= data.data.items.length) {
              setExpandedItems({ [0]: true }); // Always expand first item on current page
              setCurrentPage(pageNum); // Set page from item_stt
            } else {
              setExpandedItems({ [0]: true });
              setCurrentPage(1);
            }
          } else if (itemIdFromUrl) {
            // If only item_id (database ID) is provided, find the item index
            const itemIndex = data.data.items.findIndex(item => item.id === parseInt(itemIdFromUrl));
            if (itemIndex >= 0) {
              setExpandedItems({ [0]: true });
              setCurrentPage(itemIndex + 1); // Convert to 1-based page number
            } else {
              setExpandedItems({ [0]: true });
              setCurrentPage(1);
            }
          } else {
            setExpandedItems({ [0]: true });
            setCurrentPage(1);
          }
        }
      } else {
        setError(data.message || t('trackOrder.notFound'));
      }
    } catch (err) {
      console.error('Error fetching order tracking:', err);
      setError(t('trackOrder.failedLoad')); // Assuming you might have this key or fallback
    } finally {
      setLoading(false);
    }
  };

  const toggleItemExpand = (index) => {
    setExpandedItems(prev => ({ ...prev, [index]: !prev[index] }));
  };

  // Pagination helpers
  const totalItems = orderData?.items?.length || 0;
  const totalPages = Math.ceil(totalItems / itemsPerPage);

  const getCurrentPageItem = () => {
    if (!orderData?.items) return [];
    const startIndex = (currentPage - 1) * itemsPerPage;
    return orderData.items.slice(startIndex, startIndex + itemsPerPage);
  };

  const goToPage = (page) => {
    if (page >= 1 && page <= totalPages) {
      setCurrentPage(page);
      setExpandedItems({ [0]: true }); // Auto expand item on new page
      // Scroll to top of items section
      window.scrollTo({ top: 0, behavior: 'smooth' });
    }
  };

  // Drag and drop handlers for needles
  const swapNeedles = (designKey, fromIndex, toIndex) => {
    const currentAssignment = needleAssignments[designKey] || [];
    const newAssignment = [...currentAssignment];
    const temp = newAssignment[fromIndex];
    newAssignment[fromIndex] = newAssignment[toIndex];
    newAssignment[toIndex] = temp;

    setNeedleAssignments(prev => ({
      ...prev,
      [designKey]: newAssignment
    }));
  };

  const handleNeedleDragStart = (e, designKey, index, needle) => {
    if (!needle) {
      e.preventDefault();
      return;
    }
    setDraggedNeedle({ designKey, index, needle });
    e.dataTransfer.effectAllowed = 'move';
    e.currentTarget.classList.add('dragging');
  };

  const handleNeedleDragEnd = (e) => {
    e.currentTarget.classList.remove('dragging');
    setDraggedNeedle(null);
    document.querySelectorAll('.needle-box.drop-target').forEach(el => {
      el.classList.remove('drop-target');
    });
  };

  const handleNeedleDragOver = (e, designKey, index) => {
    e.preventDefault();
    if (draggedNeedle && draggedNeedle.designKey === designKey && draggedNeedle.index !== index) {
      e.currentTarget.classList.add('drop-target');
    }
  };

  const handleNeedleDragLeave = (e) => {
    e.currentTarget.classList.remove('drop-target');
  };

  const handleNeedleDrop = (e, designKey, index) => {
    e.preventDefault();
    e.currentTarget.classList.remove('drop-target');

    if (draggedNeedle && draggedNeedle.designKey === designKey && draggedNeedle.index !== index) {
      swapNeedles(designKey, draggedNeedle.index, index);
    }
    setDraggedNeedle(null);
  };

  // Touch/Tap handlers for mobile - tap to select, tap again to swap
  const handleNeedleTap = (e, designKey, index, needle) => {
    e.preventDefault();

    // If no needle is selected yet
    if (!selectedNeedle) {
      if (needle) {
        // Select this needle
        setSelectedNeedle({ designKey, index, needle });
      }
      return;
    }

    // If tapping the same needle, deselect
    if (selectedNeedle.designKey === designKey && selectedNeedle.index === index) {
      setSelectedNeedle(null);
      return;
    }

    // If tapping different needle in same design, swap them
    if (selectedNeedle.designKey === designKey) {
      swapNeedles(designKey, selectedNeedle.index, index);
      setSelectedNeedle(null);
      return;
    }

    // If tapping needle in different design, select the new one
    if (needle) {
      setSelectedNeedle({ designKey, index, needle });
    } else {
      setSelectedNeedle(null);
    }
  };

  const handleNeedleTouchStart = (e, designKey, index, needle) => {
    // Prevent default to avoid scroll issues
    e.stopPropagation();
  };

  const handleNeedleTouchEnd = (e, designKey, index, needle) => {
    e.preventDefault();
    handleNeedleTap(e, designKey, index, needle);
  };

  // Get needle assignment for a design
  const getNeedleAssignment = (itemId, designPosition, originalAssignment) => {
    const key = `${itemId}_${designPosition}`;
    if (!needleAssignments[key]) {
      // Initialize from original data
      const assignment = new Array(12).fill(null);
      if (originalAssignment) {
        Object.entries(originalAssignment).forEach(([needleNum, needle]) => {
          const index = parseInt(needleNum) - 1;
          if (index >= 0 && index < 12 && needle) {
            assignment[index] = needle;
          }
        });
      }
      setNeedleAssignments(prev => ({ ...prev, [key]: assignment }));
      return assignment;
    }
    return needleAssignments[key];
  };

  // Get updated colors with current needle numbers
  const getUpdatedColors = (colors, itemId, designPosition, originalAssignment) => {
    const assignment = getNeedleAssignment(itemId, designPosition, originalAssignment);

    const normalize = (value) => String(value ?? '').trim().toLowerCase();
    const sameThread = (needle, color) => {
      if (!needle) return false;

      const needleRgb = normalize(needle.rgb_hex);
      const colorRgb = normalize(color.rgb_hex);
      if (needleRgb && colorRgb && needleRgb !== colorRgb) {
        return false;
      }

      const needleCode = normalize(needle.code);
      const colorCode = normalize(color.code);
      const colorOriginalCode = normalize(color.original_code);
      const hasNeedleCode = needleCode && needleCode !== '-';
      const hasColorCode = (colorCode && colorCode !== '-') || (colorOriginalCode && colorOriginalCode !== '-');
      if (hasNeedleCode && hasColorCode && needleCode !== colorCode && needleCode !== colorOriginalCode) {
        return false;
      }

      const needleName = normalize(needle.name);
      const colorName = normalize(color.name);
      if (needleName && colorName && needleName !== colorName) {
        return false;
      }

      return Boolean(needleRgb || hasNeedleCode || needleName);
    };

    return colors.map(color => {
      let needleNumber = color.needle_number ?? null;
      assignment.forEach((needle, index) => {
        if (sameThread(needle, color)) {
          needleNumber = index + 1;
        }
      });
      return { ...color, needle_number: needleNumber };
    });
  };

  const handleDesignStatusChange = async (itemId, metaKey, newStatus, e) => {
    // Prevent unchecking already checked items
    if (!newStatus) {
      alert(t('trackOrder.status.uncheckError'));
      e.target.checked = true;
      return;
    }

    // Prevent multiple clicks
    const designKey = `${itemId}_${metaKey}`;
    if (updatingDesign === designKey) {
      return;
    }

    // Show custom confirmation modal
    setConfirmData({
      itemId,
      metaKey,
      newStatus,
      event: e
    });
    setShowConfirmModal(true);
  };

  const handleConfirmYes = async () => {
    if (!confirmData) return;

    const { itemId, metaKey, newStatus, event } = confirmData;
    const designKey = `${itemId}_${metaKey}`;

    setShowConfirmModal(false);
    setUpdatingDesign(designKey);

    try {
      const response = await fetch(`${API_BASE_URL}/orders/change-status-items`, {
        method: 'PUT',
        headers: {
          'Content-Type': 'application/json',
          'Authorization': `Bearer ${localStorage.getItem('token')}`,
          'ngrok-skip-browser-warning': 'true'
        },
        body: JSON.stringify({ item_id: itemId, meta_key: metaKey, status: newStatus })
      });

      const data = await response.json();

      if (data.status) {
        // Success - reload data while preserving current page
        await fetchOrderTracking(true);
        alert(t('trackOrder.status.readySuccess'));
      } else {
        // Failed - show error and revert checkbox
        alert(data.message || t('trackOrder.status.updateFailed'));
        event.target.checked = false;
      }
    } catch (error) {
      console.error('Error updating design status:', error);
      alert(t('trackOrder.status.updateFailed'));
      event.target.checked = false;
    } finally {
      setUpdatingDesign(null);
      setConfirmData(null);
    }
  };

  // Save the note for a single item
  const handleSaveNote = async (itemId) => {
    setSavingNote(itemId);
    try {
      const response = await fetch(`${API_BASE_URL}/orders/item-note`, {
        method: 'PUT',
        headers: {
          'Content-Type': 'application/json',
          'Authorization': `Bearer ${localStorage.getItem('token')}`,
          'ngrok-skip-browser-warning': 'true'
        },
        body: JSON.stringify({ item_id: itemId, note: itemNotes[itemId] ?? '' })
      });
      const data = await response.json();
      if (data.status) {
        // Reflect the saved note back into orderData so the input stays in sync
        setOrderData(prev => prev ? {
          ...prev,
          items: prev.items.map(it => it.id === itemId ? { ...it, note: data.data?.note ?? (itemNotes[itemId] ?? '') } : it)
        } : prev);
        setItemNotes(prev => {
          const next = { ...prev };
          delete next[itemId];
          return next;
        });
        alert(t('trackOrder.note.saveSuccess', 'Đã lưu ghi chú'));
      } else {
        alert(data.message || t('trackOrder.note.saveFailed', 'Lưu ghi chú thất bại'));
      }
    } catch (error) {
      console.error('Error saving item note:', error);
      alert(t('trackOrder.note.saveFailed', 'Lưu ghi chú thất bại'));
    } finally {
      setSavingNote(null);
    }
  };

  const handleConfirmNo = () => {
    if (confirmData && confirmData.event) {
      confirmData.event.target.checked = false;
    }
    setShowConfirmModal(false);
    setConfirmData(null);
  };

  // QC Reject handler
  const handleQCReject = async (itemId, position, event) => {
    if (!window.confirm(t('trackOrder.status.rejectConfirm'))) {
      return;
    }

    const designKey = `${itemId}_${position}`;
    setUpdatingDesign(designKey);

    try {
      const response = await fetch(`${API_BASE_URL}/orders/change-status-items`, {
        method: 'PUT',
        headers: {
          'Content-Type': 'application/json',
          'Authorization': `Bearer ${localStorage.getItem('token')}`,
          'ngrok-skip-browser-warning': 'true'
        },
        body: JSON.stringify({ item_id: itemId, meta_key: position, status: false })
      });

      const data = await response.json();

      if (data.status) {
        await fetchOrderTracking(true);
        alert(t('trackOrder.status.rejectSuccess'));
      } else {
        alert(data.message || t('trackOrder.status.rejectFailed'));
      }
    } catch (error) {
      console.error('Error rejecting design:', error);
      alert(t('trackOrder.status.rejectFailed'));
    } finally {
      setUpdatingDesign(null);
    }
  };

  const getStatusColor = (status) => {
    const colors = {
      'new_order': '#3b82f6',
      'producing': '#f59e0b',
      'shipped': '#10b981',
      'delivered': '#059669',
      'cancelled': '#6b7280',
      'closed': '#475569',
      'return_to_support': '#ef4444',
    };
    return colors[status] || '#6b7280';
  };

  const getStatusText = (status) => {
    const keys = {
      'new_order': 'newOrder',
      'producing': 'inProduction',
      'shipped': 'shipped',
      'delivered': 'delivered',
      'cancelled': 'cancelled',
      'closed': 'closed',
      'return_to_support': 'returnToSupport',
    };
    const key = keys[status];
    return key ? t(`trackOrder.status.${key}`) : status || 'Unknown';
    // Fallback logic was 'New Order', 'In Production' etc. replaced by translations
  };

  const isPrintOrder = orderData?.order?.order_type === 'Tumbler';

  const getDesignDisplayName = (item, design) => {
    const positionLabel = design.position?.toUpperCase() || 'DESIGN';

    if (isPrintOrder) {
      return `${positionLabel} IMAGE`;
    }

    return `${positionLabel}: ${design.pes_filename || `${orderId}_${item.id}_${design.position}.pes`}`;
  };

  // Calculate contrast color (black or white) based on background
  const getContrastColor = (hexColor) => {
    if (!hexColor) return '#64748b';
    const hex = hexColor.replace('#', '');
    const r = parseInt(hex.substr(0, 2), 16);
    const g = parseInt(hex.substr(2, 2), 16);
    const b = parseInt(hex.substr(4, 2), 16);
    // Calculate luminance
    const luminance = (0.299 * r + 0.587 * g + 0.114 * b) / 255;
    return luminance > 0.5 ? '#1e293b' : '#ffffff';
  };

  if (loading) {
    return (
      <div className="track-page">
        <div className="track-loading">
          <div className="spinner"></div>
          <p>{t('trackOrder.loading')}</p>
        </div>
      </div>
    );
  }

  if (error) {
    return (
      <div className="track-page">
        <div className="track-error">
          <div className="error-icon"><AlertTriangle size={24} /></div>
          <h2>{t('trackOrder.notFound')}</h2>
          <p>{error}</p>
          <button onClick={fetchOrderTracking} className="btn-retry">{t('trackOrder.tryAgain')}</button>
        </div>
      </div>
    );
  }

  return (
    <div className="track-page">
      {/* QR Scanner Modal */}
      {showScanner && (
        <div className="qr-scanner-overlay" onClick={stopScanner}>
          <div className="qr-scanner-modal" onClick={(e) => e.stopPropagation()}>
            <div id="qr-reader" ref={scannerRef}></div>
            {scannerError && (
              <div className="qr-scanner-error">{scannerError}</div>
            )}
          </div>
        </div>
      )}

      {/* Confirmation Modal */}
      {showConfirmModal && confirmData && (
        <div className="confirm-overlay" onClick={handleConfirmNo}>
          <div className="confirm-modal" onClick={(e) => e.stopPropagation()}>
            <h3 className="confirm-title">{t('trackOrder.confirmModal.markAsReady', { position: confirmData.metaKey.toUpperCase() })}</h3>
            <div className="confirm-buttons">
              <button className="confirm-btn confirm-no" onClick={handleConfirmNo}>
                {t('trackOrder.confirmModal.cancel')}
              </button>
              <button className="confirm-btn confirm-yes" onClick={handleConfirmYes}>
                {t('trackOrder.confirmModal.confirm')}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Search Bar with QR Scanner */}
      <div className="track-search">
        <div className="search-wrapper" onClick={startScanner}>
          <input
            type="text"
            placeholder={t('trackOrder.scanner.tapToScan')}
            className="search-input"
            readOnly
          />
          <span className="qr-scan-btn" title="Scan QR Code">
            <Camera size={18} />
          </span>
        </div>
      </div>

      {/* Order Header */}
      <div className="track-order-header">
        <div className="order-info-row">
          <span className="order-label">{t('trackOrder.labels.order')}:</span>
          <span className="order-value">{orderData.order?.id}</span>
        </div>
        <div className="order-info-row">
          <span className="order-label">{t('trackOrder.labels.user')}:</span>
          <span className="order-value">{orderData.order?.customer?.name || 'QC'}</span>
        </div>
        <div className="order-info-row">
          <span className="order-label">{t('trackOrder.labels.orderStatus')}:</span>
          <span
            className="status-badge"
            style={{ backgroundColor: getStatusColor(orderData.order?.fulfill_status) }}
          >
            {getStatusText(orderData.order?.fulfill_status)}
          </span>
        </div>
      </div>

      {/* Order Items Section */}
      <div className="track-section">
        <div className="section-header">
          <span className="section-icon"><Package size={18} /></span>
          <span className="section-title-track">{t('trackOrder.labels.orderItems')}</span>
          <span className="section-count">{currentPage}/{totalItems}</span>
        </div>

        <div className="items-container">
          {getCurrentPageItem().map((item, index) => (
            <div key={item.id} className="item-block">
              {/* Item Header */}
              <div className="item-header" onClick={() => toggleItemExpand(index)}>
                <div className="item-title">
                  <span>{t('trackOrder.labels.item')} #{(currentPage - 1) * itemsPerPage + index + 1}</span>
                  <span className="variant-badge">{t('trackOrder.labels.variantId')}: {item.product?.variant_id || item.variant_id}</span>
                </div>
                <div className="item-toggle">
                  {expandedItems[index] ? <ChevronDown size={16} /> : <ChevronRight size={16} />}
                </div>
              </div>

              {expandedItems[index] && (
                <div className="item-content">
                  {/* Product Info */}
                  <div className="product-info-grid">
                    <div className="info-cell">
                      <span className="info-label">{t('trackOrder.labels.styleSizeStock')}</span>
                      <span className="info-value highlight">
                        {item.product?.style || 'N/A'} - {item.product?.size || 'N/A'} - {item.product?.stock || 0}
                      </span>
                    </div>
                    <div className="info-cell">
                      <span className="info-label">{t('trackOrder.labels.color')}</span>
                      <span className="info-value color-value">{item.product?.color || 'N/A'}</span>
                    </div>
                  </div>

                  {/* Item Note */}
                  <div className="item-note-section">
                    <label className="info-label">{t('trackOrder.note.label', 'Ghi chú item')}</label>
                    <textarea
                      className="item-note-input"
                      rows={2}
                      placeholder={t('trackOrder.note.placeholder', 'Nhập ghi chú cho item này...')}
                      value={itemNotes[item.id] ?? item.note ?? ''}
                      onChange={(e) => setItemNotes(prev => ({ ...prev, [item.id]: e.target.value }))}
                    />
                    <div className="item-note-actions">
                      <button
                        type="button"
                        className="item-note-save-btn"
                        onClick={() => handleSaveNote(item.id)}
                        disabled={savingNote === item.id || (itemNotes[item.id] ?? item.note ?? '') === (item.note ?? '')}
                      >
                        {savingNote === item.id
                          ? t('common.processing', 'Đang lưu...')
                          : t('trackOrder.note.save', 'Lưu ghi chú')}
                      </button>
                    </div>
                  </div>

                  {/* Ảnh biến thể.
                      Thứ tự ưu tiên: ảnh riêng của biến thể (product_variants.
                      url_mockup) → ảnh suy từ style+màu (color_image, cả chục
                      biến thể dùng chung một tấm). Không có tấm nào thì vẫn
                      dựng khung để hàng không bị thiếu ô. */}
                  <div className="mockup-section">
                    <div className="mockup-grid">
                      {/* Nap NGAM anh lam NEN cho preview thiet ke ben duoi —
                          thu lan luot cho toi khi mot tam tai duoc:
                            1. url_mockup cua bien the (anh ao tron, chac song nhat);
                            2. color_image / color_images — cac URL DOAN theo
                               style+mau tren B2, nhieu style khong co that (404).
                          Truoc day chi doan theo color_image nen style nao thieu
                          anh B2 la preview mat nen du bien the co san mockup. */}
                      {item.product?.url_mockup
                        && !validatedColorImages[item.id] && (
                        <span style={{ display: 'none' }} aria-hidden="true">
                          <FallbackImage
                            src={toDisplayImageUrl(item.product.url_mockup)}
                            fallbackUrls={[item.product.color_image, ...(item.product.color_images || [])].filter(Boolean)}
                            alt=""
                            onValidUrl={(url) => {
                              setValidatedColorImages(prev => ({
                                ...prev,
                                [item.id]: url
                              }));
                            }}
                          />
                        </span>
                      )}
                      {item.product?.url_mockup ? (
                        <div className="mockup-card">
                          <img
                            src={toDisplayImageUrl(item.product.url_mockup)}
                            alt={`${item.product?.style || ''} - ${item.product?.color || ''}`}
                            loading="lazy"
                            decoding="async"
                            onError={(e) => {
                              e.target.style.display = 'none';
                              e.target.nextSibling.style.display = 'flex';
                            }}
                          />
                          <span className="mockup-empty" style={{ display: 'none' }}>
                            <ImageOff size={22} />
                            <em>{t('trackOrder.labels.noImage', 'Chưa có ảnh')}</em>
                          </span>
                        </div>
                      ) : (item.product?.color_image || item.product?.color_images?.length > 0) ? (
                        <div className="mockup-card">
                          <FallbackImage
                            src={item.product.color_image}
                            fallbackUrls={item.product.color_images || []}
                            alt={`${item.product?.style} - ${item.product?.color}`}
                            loading="lazy"
                            decoding="async"
                            onValidUrl={(url) => {
                              // Store validated URL for this item to reuse for backgrounds
                              setValidatedColorImages(prev => ({
                                ...prev,
                                [item.id]: url
                              }));
                            }}
                          />
                        </div>
                      ) : (
                        <div className="mockup-card mockup-card-empty">
                          <span className="mockup-empty">
                            <ImageOff size={22} />
                            <em>{t('trackOrder.labels.noImage', 'Chưa có ảnh')}</em>
                          </span>
                        </div>
                      )}
                    </div>
                  </div>

                  {/* Order Item Mockups (from order_items table) */}
                  {(item.mockup || item.mockup_back) && (
                    <div className="mockup-section">
                      <div className="mockup-grid">
                        {item.mockup && (
                          <div className="mockup-card">
                            <img
                              src={toDisplayImageUrl(item.mockup)}
                              alt="Front Mockup"
                              loading="lazy"
                              decoding="async"
                            />
                          </div>
                        )}
                        {item.mockup_back && (
                          <div className="mockup-card">
                            <img
                              src={toDisplayImageUrl(item.mockup_back)}
                              alt="Back Mockup"
                              loading="lazy"
                              decoding="async"
                            />
                          </div>
                        )}
                      </div>
                    </div>
                  )}

                  {/* Design Positions */}
                  {item.designs?.length > 0 && (
                    <div className="designs-section">
                      <div className="designs-header">
                        <span className="designs-icon"><Palette size={16} /></span>
                        <span className="designs-title">{t('trackOrder.labels.designPositions')}</span>
                      </div>

                      {item.designs.map((design, dIndex) => (
                        <div key={dIndex} className="design-block">
                          {/* Design Header with Position Name */}
                          <div className="design-header">
                            <span className="design-filename">
                              {getDesignDisplayName(item, design)}
                              {updatingDesign === `${item.id}_${design.position}` && <span style={{ marginLeft: '8px', color: '#6366f1' }}><Hourglass size={16} /> {t('trackOrder.labels.updating')}</span>}
                            </span>
                          </div>

                          {/* Workflow Status Bar */}
                          <div className="workflow-status-bar">
                            <div className={`workflow-step ${design.status ? 'completed' : 'pending'}`}>
                              <span className="step-icon">{design.status ? <Check size={16} /> : <Circle size={16} />}</span>
                              <span className="step-label">{t('trackOrder.labels.staff')}</span>
                            </div>
                            <div className="workflow-connector"></div>
                            <div className={`workflow-step ${design.qc_status ? 'completed' : 'pending'}`}>
                              <span className="step-icon">{design.qc_status ? <Check size={16} /> : <Circle size={16} />}</span>
                              <span className="step-label">{t('trackOrder.labels.qc')}</span>
                            </div>
                            <div className="workflow-connector"></div>
                            <div className={`workflow-step ${design.packing_status ? 'completed' : 'pending'}`}>
                              <span className="step-icon">{design.packing_status ? <Check size={16} /> : <Circle size={16} />}</span>
                              <span className="step-label">{t('trackOrder.labels.pack')}</span>
                            </div>
                            <div className="workflow-connector"></div>
                            <div className={`workflow-step ${design.shipout_status ? 'completed' : 'pending'}`}>
                              <span className="step-icon">{design.shipout_status ? <Check size={16} /> : <Circle size={16} />}</span>
                              <span className="step-label">{t('trackOrder.labels.ship')}</span>
                            </div>
                          </div>

                          {/* Role-based Action Buttons */}
                          <div className="workflow-actions">
                            {(() => {
                              const user = JSON.parse(localStorage.getItem('user') || '{}');
                              const roleId = user.role_id;
                              const isUpdating = updatingDesign === `${item.id}_${design.position}`;
                              const orderStatus = orderData.order?.fulfill_status;

                              // Check if order is cancelled or closed - show status badge instead of actions
                              if (orderStatus === 'cancelled') {
                                return <span className="workflow-cancelled">{t('trackOrder.status.cancelledOrder')}</span>;
                              }
                              if (orderStatus === 'closed') {
                                return <span className="workflow-closed">{t('trackOrder.status.closedOrder')}</span>;
                              }

                              // Role IDs: 1=Admin, 3=Staff, 5=Support, 8=QC, 9=Packing, 10=Shipout
                              const isStaffRole = [1, 3, 5].includes(roleId);
                              const isQCRole = roleId === 8 || roleId === 1; // QC or Admin
                              const isPackingRole = roleId === 9 || roleId === 1;
                              const isShipoutRole = roleId === 10 || roleId === 1;

                              // Staff Action
                              if (isStaffRole && !design.status) {
                                return (
                                  <button
                                    className="workflow-btn btn-staff"
                                    disabled={isUpdating}
                                    onClick={(e) => handleDesignStatusChange(item.id, design.position, true, e)}
                                  >
                                    {isUpdating ? <Hourglass size={16} /> : <Check size={16} />} {t('trackOrder.status.markStaffReady')}
                                  </button>
                                );
                              }

                              // Show completion status (no interaction for QC/Packing/Shipout on web)
                              if (design.shipout_status) {
                                return <span className="workflow-complete">{t('trackOrder.status.complete')}</span>;
                              }

                              // Show current stage waiting status
                              if (design.status && !design.qc_status) {
                                return <span className="workflow-waiting">{t('trackOrder.status.waitingQC')}</span>;
                              }
                              if (design.qc_status && !design.packing_status) {
                                return <span className="workflow-waiting">{t('trackOrder.status.waitingPacking')}</span>;
                              }
                              if (design.packing_status && !design.shipout_status) {
                                return <span className="workflow-waiting">{t('trackOrder.status.waitingShipout')}</span>;
                              }

                              return null;
                            })()}
                          </div>

                          {/* PDF Preview Image with Mockup Background */}
                          {design.pdf_url && (
                            <div
                              className="design-preview-with-mockup"
                              style={{
                                backgroundImage: validatedColorImages[item.id]
                                  ? `url('${validatedColorImages[item.id]}')`
                                  : 'none',
                                backgroundPosition: 'center',
                                backgroundRepeat: 'no-repeat',
                                backgroundSize: '280%',
                                backgroundColor: validatedColorImages[item.id] ? 'transparent' : '#f1f5f9',
                              }}
                            >
                              <div className="design-preview-inner">
                                <img
                                  src={design.pdf_url}
                                  alt={`${design.position} design`}
                                  loading="lazy"
                                  decoding="async"
                                  className="design-preview-img"
                                />
                              </div>
                            </div>
                          )}

                          {/* Embroidery-only details */}
                          {!isPrintOrder && (
                            <div className="pes-info">
                              <div className="pes-stats">
                                <div className="stat">
                                  <span className="stat-label">{t('trackOrder.pes.stitches')}</span>
                                  <span className="stat-value">{design.stitch_count?.toLocaleString() || 'N/A'}</span>
                                </div>
                                <div className="stat">
                                  <span className="stat-label">{t('trackOrder.pes.width')}</span>
                                  <span className="stat-value">{design.width_mm || 'N/A'} mm</span>
                                </div>
                                <div className="stat">
                                  <span className="stat-label">{t('trackOrder.pes.height')}</span>
                                  <span className="stat-value">{design.height_mm || 'N/A'} mm</span>
                                </div>
                                <div className="stat">
                                  <span className="stat-label">{t('trackOrder.pes.colors')}</span>
                                  <span className="stat-value">{design.color_count || 'N/A'}</span>
                                </div>
                              </div>
                            </div>
                          )}

                          {/* Needle Assignment with Drag & Drop / Tap to Swap */}
                          {!isPrintOrder && design.needle_assignment && (
                            <div className="needle-section">
                              <div className="needle-title">
                                {t('trackOrder.needle.title', { action: selectedNeedle ? t('trackOrder.needle.tapToSwap') : t('trackOrder.needle.dragOrTap') })}
                              </div>
                              <div className="needle-grid">
                                {getNeedleAssignment(item.id, design.position, design.needle_assignment).map((needle, i) => {
                                  const bgColor = needle?.rgb_hex || '#e2e8f0';
                                  const textColor = needle ? getContrastColor(bgColor) : '#94a3b8';
                                  const designKey = `${item.id}_${design.position}`;
                                  const isSelected = selectedNeedle?.designKey === designKey && selectedNeedle?.index === i;
                                  const isDraggable = needle !== null;

                                  return (
                                    <div
                                      key={i}
                                      className={`needle-box ${needle ? 'assigned' : ''} ${isSelected ? 'selected' : ''} ${isDraggable ? 'draggable' : ''}`}
                                      draggable={isDraggable}
                                      style={{
                                        backgroundColor: bgColor,
                                        color: textColor
                                      }}
                                      title={needle ? `${needle.code} - ${needle.name}` : `Needle ${i + 1}`}
                                      // Drag events for desktop
                                      onDragStart={(e) => handleNeedleDragStart(e, designKey, i, needle)}
                                      onDragEnd={handleNeedleDragEnd}
                                      onDragOver={(e) => handleNeedleDragOver(e, designKey, i)}
                                      onDragLeave={handleNeedleDragLeave}
                                      onDrop={(e) => handleNeedleDrop(e, designKey, i)}
                                      // Click/Tap for both desktop and mobile
                                      onClick={(e) => handleNeedleTap(e, designKey, i, needle)}
                                    >
                                      <span className="needle-number">{i + 1}</span>
                                      {needle && <span className="needle-code">{needle.code}</span>}
                                    </div>
                                  );
                                })}
                              </div>
                              {selectedNeedle && (
                                <div className="needle-hint" style={{ marginTop: '8px', fontSize: '12px', color: '#6366f1', textAlign: 'center' }}>
                                  {t('trackOrder.needle.hint', { needle: selectedNeedle.index + 1 })}
                                </div>
                              )}
                            </div>
                          )}

                          {/* Color Stop Sequence */}
                          {!isPrintOrder && design.colors?.length > 0 && (
                            <div className="color-sequence-section">
                              <div className="color-sequence-title">{t('trackOrder.colorSequence.title')}</div>
                              <div className="color-table-wrapper">
                                <table className="color-table">
                                  <thead>
                                    <tr>
                                      <th>{t('trackOrder.colorSequence.sequence')}</th>
                                      <th>{t('trackOrder.colorSequence.needle')}</th>
                                      <th>{t('trackOrder.colorSequence.color')}</th>
                                      <th>{t('trackOrder.colorSequence.code')}</th>
                                      <th>{t('trackOrder.colorSequence.name')}</th>
                                      <th>{t('trackOrder.colorSequence.chart')}</th>
                                    </tr>
                                  </thead>
                                  <tbody>
                                    {getUpdatedColors(design.colors, item.id, design.position, design.needle_assignment).map((color, cIndex) => (
                                      <tr key={cIndex}>
                                        <td>{color.sequence || cIndex + 1}</td>
                                        <td>{color.needle_number || '-'}</td>
                                        <td>
                                          <div
                                            className="color-swatch"
                                            style={{ backgroundColor: color.rgb_hex || '#ccc' }}
                                          ></div>
                                        </td>
                                        <td>{color.code || '-'}</td>
                                        <td>{color.name || '-'}</td>
                                        <td>{color.chart || '-'}</td>
                                      </tr>
                                    ))}
                                  </tbody>
                                </table>
                              </div>
                            </div>
                          )}


                        </div>
                      ))}
                    </div>
                  )}
                </div>
              )}
            </div>
          ))}
        </div>
      </div>

      {/* Pagination */}
      {totalItems > 0 && (
        <div className="track-pagination">
          <button
            className="page-btn"
            onClick={() => goToPage(currentPage - 1)}
            disabled={currentPage === 1}
          >
            <ChevronLeft size={18} />
          </button>

          {[...Array(totalPages)].map((_, i) => (
            <button
              key={i + 1}
              className={`page-btn ${currentPage === i + 1 ? 'active' : ''}`}
              onClick={() => goToPage(i + 1)}
            >
              {i + 1}
            </button>
          ))}

          <button
            className="page-btn"
            onClick={() => goToPage(currentPage + 1)}
            disabled={currentPage === totalPages}
          >
            <ChevronRight size={18} />
          </button>
        </div>
      )}
    </div>
  );
};

export default TrackOrder;
