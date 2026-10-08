import { useState, useRef, useEffect } from 'react';
import { createPortal } from 'react-dom';
import { NavLink, useNavigate, useLocation } from 'react-router-dom';
import { Html5Qrcode } from 'html5-qrcode';
import {
  ArrowRight, BarChart3, CalendarDays, ChevronLeft, ChevronRight, CircleDollarSign,
  ClipboardList, FileText, Home, Layers, LogOut, Moon, Package, Palette, QrCode, Search,
  Settings, Store, Sun, Tag, Ticket, Truck, User, UserCircle, Video, Wallet, X
} from 'lucide-react';
import authService from '../../services/authService';
import { getUserAvatar } from '../../utils/imageHelper';
import { hasPermission, getUserRole } from '../../utils/permissions';
import { useTheme } from '../../contexts/ThemeContext';
import './MobileBottomNav.css';
import { trackUrl, docMaDonTuQr } from '../../utils/trackUrl';

const MobileBottomNav = () => {
  const [activeDropdown, setActiveDropdown] = useState(null);
  const [currentPage, setCurrentPage] = useState(0);
  const [showProfileMenu, setShowProfileMenu] = useState(false);
  const [user, setUser] = useState(authService.getUser());
  const navigate = useNavigate();
  const location = useLocation();
  const dropdownRef = useRef(null);
  const navRef = useRef(null);
  const { isDark, toggleTheme, khoaCheDoToi } = useTheme();

  // QR Scanner states
  const [showQrScanner, setShowQrScanner] = useState(false);
  const [isScanning, setIsScanning] = useState(false);
  const [scannerError, setScannerError] = useState(null);
  const scannerRef = useRef(null);

  // Order ID input states
  const [showOrderInput, setShowOrderInput] = useState(false);
  const [orderIdValue, setOrderIdValue] = useState('');

  // Swipe gesture state
  const [touchStart, setTouchStart] = useState(null);
  const [touchEnd, setTouchEnd] = useState(null);
  const minSwipeDistance = 50;

  // Fetch user info
  useEffect(() => {
    const fetchUserInfo = async () => {
      const result = await authService.fetchUser();
      if (result.success) {
        setUser(result.user);
      }
    };
    fetchUserInfo();
  }, []);

  // Close dropdown when clicking outside
  useEffect(() => {
    const handleClickOutside = (event) => {
      const isInsideDropdown = dropdownRef.current && dropdownRef.current.contains(event.target);
      const isInsideNav = navRef.current && navRef.current.contains(event.target);

      if (!isInsideDropdown && !isInsideNav) {
        setActiveDropdown(null);
        setShowProfileMenu(false);
        setShowOrderInput(false);
      }
    };

    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, []);

  // QR Scanner logic
  useEffect(() => {
    let html5QrCode;

    const startScanner = async () => {
      if (!showQrScanner) return;

      setScannerError(null);

      // HTTPS Check
      if (window.location.protocol !== 'https:' && window.location.hostname !== 'localhost') {
        setScannerError('Camera requires HTTPS connection');
        return;
      }

      // Browser Support Check
      if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
        setScannerError('Camera not supported on this device/browser');
        return;
      }

      // Permission Check
      try {
        const stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: 'environment' } });
        stream.getTracks().forEach(track => track.stop());
      } catch (permErr) {
        console.error('Camera permission error:', permErr);
        setScannerError('Camera permission denied or unavailable');
        return;
      }

      // Wait for DOM
      await new Promise(resolve => setTimeout(resolve, 100));

      const elementExists = document.getElementById("mobile-qr-reader");
      if (!elementExists) {
        // Should not happen as portal renders based on showQrScanner
        return;
      }

      try {
        html5QrCode = new Html5Qrcode("mobile-qr-reader");
        scannerRef.current = html5QrCode;
        setIsScanning(true);

        const qrboxSize = 250;

        // Try Back Camera
        try {
          await html5QrCode.start(
            { facingMode: "environment" },
            {
              fps: 10,
              qrbox: { width: qrboxSize, height: qrboxSize },
              aspectRatio: 1.0
            },
            (decodedText) => {
              handleQrSuccess(decodedText);
            },
            () => { }
          );
        } catch (backCamErr) {
          console.warn("Back camera failed, trying front...", backCamErr);
          // Try Front Camera
          try {
            await html5QrCode.start(
              { facingMode: "user" },
              {
                fps: 10,
                qrbox: { width: qrboxSize, height: qrboxSize },
                aspectRatio: 1.0
              },
              (decodedText) => {
                handleQrSuccess(decodedText);
              },
              () => { }
            );
          } catch (frontCamErr) {
            console.error("All cameras failed", frontCamErr);
            setScannerError("Failed to start camera. Please ensure no other apps are using it.");
            setIsScanning(false);
          }
        }

      } catch (err) {
        console.error("Scanner init error:", err);
        setScannerError("Failed to initialize scanner");
        setIsScanning(false);
      }
    };

    if (showQrScanner) {
      startScanner();
    } else {
      // Cleanup if showQrScanner becomes false
      if (scannerRef.current) {
        scannerRef.current.stop().catch(err => console.warn("Stop failed", err)).finally(() => {
          scannerRef.current.clear().catch(() => { });
          scannerRef.current = null;
          setIsScanning(false);
        });
      }
    }

    return () => {
      // Cleanup on unmount
      if (scannerRef.current) {
        if (scannerRef.current.isScanning) {
          scannerRef.current.stop().catch(() => { }).finally(() => {
            scannerRef.current.clear().catch(() => { });
            scannerRef.current = null;
          });
        }
      }
    };
  }, [showQrScanner]);

  const handleQrSuccess = (decodedText) => {
    // Mã QR chứa cả đường dẫn, không phải mã trần — phải tách mã đơn ra trước,
    // đưa thẳng vào trackUrl() sẽ ra link lồng link.
    const doc = docMaDonTuQr(decodedText);
    if (!doc) {
      setShowQrScanner(false);
      alert('Mã QR không đọc được');
      return;
    }
    const dich = trackUrl(doc.maDon, doc.thamSo);
    // Stop scanner before opening window to release camera
    if (scannerRef.current) {
      scannerRef.current.stop().then(() => {
        scannerRef.current.clear();
        scannerRef.current = null;
        setIsScanning(false);
        setShowQrScanner(false);
        window.open(dich, '_blank');
      }).catch(err => {
        console.error("Failed to stop scanner on success", err);
        // Force navigate anyway
        setShowQrScanner(false);
        window.open(dich, '_blank');
      });
    } else {
      setShowQrScanner(false);
      window.open(dich, '_blank');
    }
  };

  const handleCloseQrScanner = async () => {
    if (scannerRef.current) {
      try {
        if (scannerRef.current.isScanning) {
          await scannerRef.current.stop();
        }
        await scannerRef.current.clear();
      } catch (e) {
        console.warn("Failed to stop/clear scanner on close", e);
      }
      scannerRef.current = null;
    }
    setIsScanning(false);
    setShowQrScanner(false);
  };

  const handleOrderIdSubmit = (e) => {
    e.preventDefault();
    if (orderIdValue.trim()) {
      window.open(trackUrl(orderIdValue.trim()), '_blank');
      setOrderIdValue('');
      setShowOrderInput(false);
    }
  };

  const handleLogout = async () => {
    try {
      await authService.logout();
      navigate('/login');
    } catch (error) {
      navigate('/login');
    }
  };

  // Check if path is active
  const isPathActive = (path, submenu) => {
    if (path) {
      return location.pathname === path || location.pathname.startsWith(path + '/');
    }
    if (submenu) {
      return submenu.some(item =>
        location.pathname === item.path || location.pathname.startsWith(item.path + '/')
      );
    }
    return false;
  };

  const menuItems = [
    {
      key: 'dashboard',
      label: 'Dashboard',
      icon: <Home size={18} />,
      path: '/dashboard'
    },
    {
      key: 'orders',
      label: 'Orders',
      icon: <FileText size={18} />,
      path: '/orders'
    },
    {
      key: 'designs',
      label: 'Designs',
      icon: <Palette size={18} />,
      path: '/designs'
    },
    {
      key: 'products',
      label: 'Products',
      icon: <Tag size={18} />,
      submenu: [{ label: 'Product Variants', path: '/products/variants' }]
    },
    {
      key: 'stock',
      label: 'Stock',
      icon: <Package size={18} />,
      submenu: [
        { label: 'Dashboard', path: '/stock/dashboard' },
        { label: 'Manage Stock', path: '/stock/manage' },
        { label: 'Shortage Report', path: '/stock/shortage' },
        { label: 'Shortage by Variant', path: '/stock/shortage-by-variant' },
        { label: 'Audit Logs', path: '/stock/audit-logs' }
      ]
    },
    {
      key: 'stores',
      label: 'Stores',
      icon: <Store size={18} />,
      path: '/stores'
    },
    {
      key: 'staff-report',
      label: 'Staff Report',
      icon: <ClipboardList size={18} />,
      path: '/staff-report'
    },
    {
      key: 'attendances',
      label: 'HR & Payroll',
      icon: <CalendarDays size={18} />,
      submenu: [
        { label: 'Attendances', path: '/attendances' },
        { label: 'Payroll Report', path: '/payroll' },
        { label: 'Salary Tiers', path: '/payroll/tiers' }
      ]
    },
    {
      key: 'trackings',
      label: 'Trackings',
      icon: <Truck size={18} />,
      path: '/trackings'
    },
    {
      key: 'videos',
      label: 'Videos',
      icon: <Video size={18} />,
      path: '/videos'
    },
    {
      key: 'tickets',
      label: 'Tickets',
      icon: <Ticket size={18} />,
      path: '/tickets'
    },
    {
      key: 'wallets',
      label: 'Wallets',
      icon: <Wallet size={18} />,
      submenu: [
        { label: 'Transactions', path: '/wallets/transactions' },
        { label: 'Pending Fund', path: '/wallets/pending-fund' }
      ]
    },
    {
      key: 'systems',
      label: 'Systems',
      icon: <Settings size={18} />,
      submenu: [
        { label: 'Users', path: '/systems/users' },
        { label: 'Permissions', path: '/systems/permissions' }
      ]
    },
    {
      key: 'tiers',
      label: 'Tiers',
      icon: <Layers size={18} />,
      path: '/tiers'
    },
    {
      key: 'embroidery-progress',
      label: 'Embroidery',
      icon: <BarChart3 size={18} />,
      path: '/embroidery-progress'
    },
    {
      key: 'profile',
      label: 'Profile',
      icon: (
        <div className="mobile-nav-avatar">
          {getUserAvatar(user) ? (
            <img src={getUserAvatar(user)} alt="Avatar" />
          ) : (
            <User size={18} />
          )}
        </div>
      ),
      isProfile: true
    }
  ];

  // Filter menu items based on user permissions (same logic as Sidebar)
  const userRole = getUserRole(user);
  const visibleMenuItems = menuItems.filter(item => {
    // Profile always visible
    if (item.isProfile) return true;

    // Check main menu item permission
    if (item.path && !hasPermission(userRole, item.path)) {
      return false;
    }

    // If has submenu, filter submenu items
    if (item.submenu) {
      const visibleSubmenu = item.submenu.filter(subItem =>
        hasPermission(userRole, subItem.path)
      );

      // Only show parent if at least one submenu item is visible
      if (visibleSubmenu.length === 0) {
        return false;
      }

      // Update submenu with filtered items
      item.submenu = visibleSubmenu;
    }

    return true;
  });

  // Create pages with 5 items each, Orders always in center (index 2)
  const itemsPerPage = 5;
  const ordersItem = visibleMenuItems.find(item => item.key === 'orders');
  const otherItems = visibleMenuItems.filter(item => item.key !== 'orders');

  const pages = [];
  let itemIndex = 0;

  while (itemIndex < otherItems.length) {
    const page = [];
    // Add 2 items before Orders
    for (let i = 0; i < 2 && itemIndex < otherItems.length; i++) {
      page.push(otherItems[itemIndex++]);
    }
    // Add Orders in center
    page.push(ordersItem);
    // Add 2 items after Orders
    for (let i = 0; i < 2 && itemIndex < otherItems.length; i++) {
      page.push(otherItems[itemIndex++]);
    }
    pages.push(page);
  }

  const currentItems = pages[currentPage] || [];
  const totalPages = pages.length;

  const handleMenuClick = (item) => {
    if (item.isProfile) {
      setShowProfileMenu(!showProfileMenu);
      setActiveDropdown(null);
    } else if (item.submenu) {
      setActiveDropdown(activeDropdown === item.key ? null : item.key);
      setShowProfileMenu(false);
    } else if (item.path) {
      navigate(item.path);
      setActiveDropdown(null);
      setShowProfileMenu(false);
    }
  };

  const handlePrevPage = () => {
    setCurrentPage((prev) => (prev > 0 ? prev - 1 : totalPages - 1));
    setActiveDropdown(null);
    setShowProfileMenu(false);
  };

  const handleNextPage = () => {
    setCurrentPage((prev) => (prev < totalPages - 1 ? prev + 1 : 0));
    setActiveDropdown(null);
    setShowProfileMenu(false);
  };

  // Swipe handlers
  const onTouchStart = (e) => {
    setTouchEnd(null);
    setTouchStart(e.targetTouches[0].clientX);
  };

  const onTouchMove = (e) => {
    setTouchEnd(e.targetTouches[0].clientX);
  };

  const onTouchEnd = () => {
    if (!touchStart || !touchEnd) return;

    const distance = touchStart - touchEnd;
    const isLeftSwipe = distance > minSwipeDistance;
    const isRightSwipe = distance < -minSwipeDistance;

    if (isLeftSwipe && totalPages > 1) {
      handleNextPage();
    }
    if (isRightSwipe && totalPages > 1) {
      handlePrevPage();
    }
  };

  return (
    <div className="mobile-bottom-nav">
      {/* Dropdown Menu */}
      {activeDropdown && (
        <div className="mobile-dropdown" ref={dropdownRef}>
          {visibleMenuItems
            .find((item) => item.key === activeDropdown)
            ?.submenu.map((subItem, index) => (
              <NavLink
                key={index}
                to={subItem.path}
                className={({ isActive }) => `mobile-dropdown-item ${isActive ? 'active' : ''}`}
                onClick={() => setActiveDropdown(null)}
              >
                {subItem.label}
              </NavLink>
            ))}
        </div>
      )}

      {/* Profile Dropdown */}
      {showProfileMenu && (
        <div className="mobile-profile-dropdown" ref={dropdownRef}>
          <div className="mobile-profile-header">
            <div className="mobile-profile-avatar">
              {getUserAvatar(user) ? (
                <img src={getUserAvatar(user)} alt="Avatar" />
              ) : (
                <User size={20} />
              )}
            </div>
            <div className="mobile-profile-info">
              <div className="mobile-profile-name">
                {user?.profile
                  ? `${user.profile.first_name} ${user.profile.last_name}`
                  : user?.username || 'Admin User'}
              </div>
              <div className="mobile-profile-role">
                {user?.role?.display_name?.toUpperCase() || 'ADMINISTRATOR'}
              </div>
            </div>
          </div>
          <div className="mobile-profile-balance">
            <CircleDollarSign size={18} />
            <span>
              {user?.profile?.wallet_balance
                ? `$${parseFloat(user.profile.wallet_balance).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`
                : '$0.00'}
            </span>
          </div>
          <button className="mobile-profile-item" onClick={() => {
            navigate('/profile');
            setShowProfileMenu(false);
          }}>
            <UserCircle size={16} />
            <span>Profile Details</span>
          </button>
          <button
            className={`mobile-profile-item ${khoaCheDoToi ? 'bi-khoa' : ''}`}
            onClick={toggleTheme}
            disabled={khoaCheDoToi}
            title={khoaCheDoToi ? 'Dark mode is temporarily disabled' : undefined}
          >
            {isDark ? <Sun size={16} /> : <Moon size={16} />}
            <span>{isDark ? 'Light Mode' : 'Dark Mode'}</span>
          </button>
          <button className="mobile-profile-item" onClick={handleLogout}>
            <LogOut size={16} />
            <span>Logout</span>
          </button>
        </div>
      )}

      {/* Navigation Bar */}
      <div
        className="mobile-nav-container"
        ref={navRef}
        onTouchStart={onTouchStart}
        onTouchMove={onTouchMove}
        onTouchEnd={onTouchEnd}
      >
        {/* Previous Arrow */}
        {totalPages > 1 && (
          <button className="mobile-nav-arrow" onClick={handlePrevPage} aria-label="Previous"><ChevronLeft size={18} /></button>
        )}

        {/* Menu Items */}
        <div className="mobile-nav-items">
          {currentItems.map((item) => {
            if (!item) return null;

            const isActive = isPathActive(item.path, item.submenu);
            const isDropdownOpen = activeDropdown === item.key || (item.isProfile && showProfileMenu);

            return (
              <button
                key={item.key}
                className={`mobile-nav-item ${isActive ? 'active' : ''} ${isDropdownOpen ? 'dropdown-open' : ''}`}
                onClick={() => handleMenuClick(item)}
                title={item.label}
              >
                <div className="mobile-nav-icon">
                  {item.icon}
                </div>
              </button>
            );
          })}
        </div>

        {/* Next Arrow */}
        {totalPages > 1 && (
          <button className="mobile-nav-arrow" onClick={handleNextPage} aria-label="Next"><ChevronRight size={18} /></button>
        )}
      </div>

      {/* Page Indicator */}
      {totalPages > 1 && (
        <div className="mobile-nav-indicator">
          {Array.from({ length: totalPages }).map((_, index) => (
            <div
              key={index}
              className={`indicator-dot ${index === currentPage ? 'active' : ''}`}
              onClick={() => {
                setCurrentPage(index);
                setActiveDropdown(null);
                setShowProfileMenu(false);
              }}
            />
          ))}
        </div>
      )}

      {/* Quick Action Buttons - QR Scan & Order ID */}
      <div className="mobile-quick-actions">
        <button
          className="mobile-quick-btn"
          onClick={() => setShowOrderInput(!showOrderInput)}
          title="Enter Order ID"
        >
          <Search size={18} />
        </button>
        <button
          className="mobile-quick-btn"
          onClick={() => setShowQrScanner(true)}
          title="Scan QR Code"
        >
          <QrCode size={18} />
        </button>
      </div>

      {/* Order ID Input Popup */}
      {showOrderInput && (
        <div className="mobile-order-input-popup" ref={dropdownRef}>
          <form onSubmit={handleOrderIdSubmit} className="mobile-order-form">
            <input
              type="text"
              className="mobile-order-input"
              placeholder="Enter Order ID..."
              value={orderIdValue}
              onChange={(e) => setOrderIdValue(e.target.value)}
              autoFocus
            />
            <button type="submit" className="mobile-order-submit">
              <ArrowRight size={18} />
            </button>
          </form>
        </div>
      )}

      {/* QR Scanner Modal - Portaled to body for fullscreen */}
      {showQrScanner && createPortal(
        <div className="mobile-qr-overlay">
          <div className="mobile-qr-modal">
            <div className="mobile-qr-header">
              <h3>Scan Order QR Code</h3>
              <button className="mobile-qr-close" onClick={handleCloseQrScanner} aria-label="Close"><X size={18} /></button>
            </div>
            <div id="mobile-qr-reader" className="mobile-qr-reader"></div>
            <p className="mobile-qr-hint">Point your camera at the QR code</p>
          </div>
        </div>,
        document.body
      )}
    </div>
  );
};

export default MobileBottomNav;
