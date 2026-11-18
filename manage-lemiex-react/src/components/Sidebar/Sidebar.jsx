import { useState, useRef, useEffect } from 'react';
import { createPortal } from 'react-dom';
import { NavLink, useNavigate } from 'react-router-dom';
import { Html5Qrcode } from 'html5-qrcode';
import { useTranslation } from 'react-i18next';
import { BarChart3, ChevronDown, ChevronsLeft, ChevronsRight, ExternalLink, FileText, Home, Languages, Layers, LogOut, Moon, Package, Palette, Plus, QrCode, Settings, Store, Sun, Tag, Ticket, User, UserCircle, Wallet, X } from 'lucide-react';
import authService from '../../services/authService';
import { getUserAvatar } from '../../utils/imageHelper';
import { hasPermission, getUserRole } from '../../utils/permissions';
import { useTheme } from '../../contexts/ThemeContext';
import AddFundModal from '../AddFundModal/AddFundModal';
import './Sidebar.css';
import { trackUrl } from '../../utils/trackUrl';

const Sidebar = ({ collapsed, onToggle }) => {
  const [expandedMenus, setExpandedMenus] = useState({});
  const [showProfileMenu, setShowProfileMenu] = useState(false);
  const [isProfileLocked, setIsProfileLocked] = useState(false);
  const [user, setUser] = useState(authService.getUser());
  const [loading, setLoading] = useState(false);
  const [hoveredMenu, setHoveredMenu] = useState(null);
  const [menuPositions, setMenuPositions] = useState({});
  const [showAddFundModal, setShowAddFundModal] = useState(false);
  const [showLanguageMenu, setShowLanguageMenu] = useState(false);
  const profileRef = useRef(null);
  const dropdownRef = useRef(null);
  const [profileMenuPos, setProfileMenuPos] = useState({ top: 0, left: 0 });
  const hoverTimeoutRef = useRef(null);
  const tooltipTimeoutRef = useRef(null);
  const languageMenuRef = useRef(null);
  const navigate = useNavigate();
  const { isDark, toggleTheme, khoaCheDoToi } = useTheme();
  const { t, i18n } = useTranslation();

  // QR Scanner states
  const [showQrScanner, setShowQrScanner] = useState(false);
  const [qrScannerError, setQrScannerError] = useState(null);
  const qrScannerRef = useRef(null);
  const html5QrCodeRef = useRef(null);

  // Order ID input state
  const [orderIdInput, setOrderIdInput] = useState('');
  const userRole = getUserRole(user);
  const canRequestFundFromSidebar = userRole === 'Seller';

  const fetchUserInfo = async () => {
    setLoading(true);
    const result = await authService.fetchUser();
    if (result.success) setUser(result.user);
    setLoading(false);
  };

  useEffect(() => {
    fetchUserInfo();
  }, []);

  useEffect(() => {
    const handleClickOutside = (event) => {
      const isClickInsideProfile = profileRef.current?.contains(event.target);
      const isClickInsideDropdown = dropdownRef.current?.contains(event.target);

      if (!isClickInsideProfile && !isClickInsideDropdown) {
        setShowProfileMenu(false);
        setIsProfileLocked(false);
      }

      if (collapsed) {
        const isClickInsideSidebar = event.target.closest('.sidebar');
        const isClickInsideSubmenu = event.target.closest('.submenu-dropdown');
        if (!isClickInsideSidebar && !isClickInsideSubmenu) {
          setExpandedMenus({});
          setHoveredMenu(null);
        }
      }
    };

    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, [collapsed]);

  useEffect(() => {
    setExpandedMenus({});
    setHoveredMenu(null);
  }, [collapsed]);

  // Cleanup QR scanner on unmount
  useEffect(() => {
    return () => {
      stopQrScanner();
    };
  }, []);

  // Start QR Scanner
  const startQrScanner = async () => {
    setQrScannerError(null);
    setShowQrScanner(true);

    setTimeout(async () => {
      try {
        const html5QrCode = new Html5Qrcode("sidebar-qr-reader");
        html5QrCodeRef.current = html5QrCode;

        const containerWidth = document.getElementById("sidebar-qr-reader")?.offsetWidth || 300;
        const qrboxSize = Math.min(containerWidth - 40, 250);

        await html5QrCode.start(
          { facingMode: "environment" },
          {
            fps: 10,
            qrbox: { width: qrboxSize, height: qrboxSize },
            aspectRatio: 1.0
          },
          (decodedText) => {
            handleQrResult(decodedText);
          },
          () => { }
        );
      } catch (err) {
        console.error('Failed to start scanner:', err);
        setQrScannerError(t('sidebar.cameraUnavailable'));
      }
    }, 100);
  };

  // Stop QR Scanner
  const stopQrScanner = async () => {
    if (html5QrCodeRef.current) {
      try {
        await html5QrCodeRef.current.stop();
        html5QrCodeRef.current = null;
      } catch (err) {
        console.error('Error stopping scanner:', err);
      }
    }
    setShowQrScanner(false);
  };

  // Handle QR scan result
  const handleQrResult = (url) => {
    stopQrScanner();

    // Extract orderId from URL: /track/{orderId}?stt=X&item_id=Y
    const match = url.match(/\/track\/(\d+)/);

    if (match) {
      const orderId = match[1];
      let queryParams = '';
      try {
        const urlObj = new URL(url);
        const sttParam = urlObj.searchParams.get('stt');
        const itemId = urlObj.searchParams.get('item_id');
        const params = [];
        if (sttParam) params.push(`stt=${sttParam}`);
        if (itemId) params.push(`item_id=${itemId}`);
        if (params.length > 0) queryParams = `?${params.join('&')}`;
      } catch (e) { }

      navigate(`/track/${orderId}${queryParams}`);
    } else {
      alert(t('sidebar.invalidQrCode'));
    }
  };

  // Handle Order ID input submit
  const handleOrderIdSubmit = (e) => {
    e.preventDefault();
    const trimmedId = orderIdInput.trim();
    if (trimmedId && /^\d+$/.test(trimmedId)) {
      window.open(trackUrl(trimmedId), '_blank');
      setOrderIdInput('');
    }
  };

  const handleProfileClick = () => {
    positionProfileMenu();
    setIsProfileLocked(!isProfileLocked);
    setShowProfileMenu(!showProfileMenu);
  };

  // Neo menu vào đúng thẻ hồ sơ. Trước đây toạ độ cắm cứng trong CSS
  // (top: 120px, left: 310px) — hợp với sidebar bản cũ, nhưng sau khi sidebar
  // thu còn 240px thì menu rơi thẳng vào giữa vùng nội dung.
  const positionProfileMenu = () => {
    const el = profileRef.current;
    if (!el) return;
    const r = el.getBoundingClientRect();
    const W = 240;                        // bằng width khai trong CSS
    const H = 168;                        // chiều cao ước lượng của menu
    const GAP = 8;
    // Mở sang phải thẻ hồ sơ; nếu sát mép phải màn hình thì lật sang trái.
    let left = r.right + GAP;
    if (left + W > window.innerWidth - 8) left = Math.max(8, r.left - W - GAP);
    // Canh đỉnh menu theo đỉnh thẻ, kẹp lại để không tràn đáy màn hình.
    const top = Math.min(Math.max(8, r.top), window.innerHeight - H - 8);
    setProfileMenuPos({ top, left });
  };

  const handleMouseEnter = () => {
    if (hoverTimeoutRef.current) clearTimeout(hoverTimeoutRef.current);
    if (!isProfileLocked) {
      positionProfileMenu();
      setShowProfileMenu(true);
    }
  };

  const handleMouseLeave = () => {
    if (!isProfileLocked) {
      hoverTimeoutRef.current = setTimeout(() => setShowProfileMenu(false), 200);
    }
  };

  const handleLogout = async () => {
    try {
      await authService.logout();
      navigate('/introduce');
    } catch {
      navigate('/introduce');
    }
  };

  const toggleSubmenu = (menuKey, event) => {
    if (collapsed) {
      const rect = event.currentTarget.getBoundingClientRect();
      setMenuPositions(prev => ({ ...prev, [menuKey]: rect.top + rect.height / 2 }));
      setExpandedMenus(prev => {
        const newState = {};
        newState[menuKey] = !prev[menuKey];
        return newState;
      });
    } else {
      setExpandedMenus(prev => ({ ...prev, [menuKey]: !prev[menuKey] }));
    }
  };

  const handleMenuHover = (menuKey, event, hasSubmenu = false) => {
    if (!collapsed) return;

    if (tooltipTimeoutRef.current) clearTimeout(tooltipTimeoutRef.current);

    const rect = event.currentTarget.getBoundingClientRect();
    setMenuPositions(prev => ({ ...prev, [menuKey]: rect.top + rect.height / 2 }));

    if (hasSubmenu) {
      setExpandedMenus({ [menuKey]: true });
      setHoveredMenu(null);
    } else {
      setHoveredMenu(menuKey);
      setExpandedMenus({});
    }
  };

  const handleMenuLeave = (menuKey, hasSubmenu = false) => {
    if (!collapsed) return;
    if (tooltipTimeoutRef.current) clearTimeout(tooltipTimeoutRef.current);

    if (hasSubmenu) {
      tooltipTimeoutRef.current = setTimeout(() => {
        setExpandedMenus(prev => {
          if (prev[menuKey]) return {};
          return prev;
        });
      }, 200);
    } else {
      setHoveredMenu(null);
    }
  };

  const handleSubmenuEnter = (menuKey) => {
    if (!collapsed) return;
    if (tooltipTimeoutRef.current) clearTimeout(tooltipTimeoutRef.current);
    setExpandedMenus({ [menuKey]: true });
  };

  const handleSubmenuLeave = () => {
    if (!collapsed) return;
    tooltipTimeoutRef.current = setTimeout(() => {
      setExpandedMenus({});
    }, 150);
  };

  const menuItems = [
    {
      key: 'dashboard',
      label: t('sidebar.dashboard'),
      icon: <Home size={18} />,
      path: '/dashboard'
    },
    {
      key: 'orders',
      label: t('sidebar.orders'),
      icon: <FileText size={18} />,
      path: '/orders'
    },
    {
      key: 'designs',
      label: t('sidebar.designs'),
      icon: <Palette size={18} />,
      path: '/designs'
    },
    {
      key: 'products',
      label: t('sidebar.products'),
      icon: <Tag size={18} />,
      submenu: [{ label: t('sidebar.productVariants'), path: '/products/variants' }]
    },
    {
      key: 'stock',
      label: t('sidebar.stockManagement'),
      icon: <Package size={18} />,
      submenu: [
        { label: t('sidebar.stockDashboard'), path: '/stock/dashboard' },
        { label: t('sidebar.manageStock'), path: '/stock/manage' },
        { label: t('sidebar.shortageReport'), path: '/stock/shortage' },
        { label: t('sidebar.shortageByVariant'), path: '/stock/shortage-by-variant' },
        { label: t('sidebar.auditLogs'), path: '/stock/audit-logs' }
      ]
    },
    {
      key: 'stores',
      label: t('sidebar.stores'),
      icon: <Store size={18} />,
      path: '/stores'
    },
    {
      key: 'tickets',
      label: t('sidebar.tickets'),
      icon: <Ticket size={18} />,
      path: '/tickets'
    },
    {
      key: 'wallets',
      label: t('sidebar.wallets'),
      icon: <Wallet size={18} />,
      submenu: [
        { label: t('sidebar.transactions'), path: '/wallets/transactions' },
        { label: t('sidebar.pendingFund'), path: '/wallets/pending-fund' },
        // { label: 'Refunds', path: '/wallets/refunds' },
        // { label: 'Surcharge', path: '/wallets/surcharge' },
        // { label: 'Debits', path: '/wallets/debits' }
      ]
    },
    {
      key: 'systems',
      label: t('sidebar.systems'),
      icon: <Settings size={18} />,
      submenu: [
        { label: t('sidebar.users'), path: '/systems/users' },
        { label: t('sidebar.roles'), path: '/systems/roles' },
        { label: t('sidebar.permissions'), path: '/systems/permissions' }
      ]
    },
    {
      key: 'tiers',
      label: t('sidebar.tiers'),
      icon: <Layers size={18} />,
      path: '/tiers'
    },
    {
      key: 'embroidery-progress',
      label: t('sidebar.embroideryProgress'),
      icon: <BarChart3 size={18} />,
      path: '/embroidery-progress'
    }
  ];

  // Filter menu items based on user permissions
  const visibleMenuItems = menuItems.filter(item => {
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

  return (
    <aside className={`sidebar ${collapsed ? 'collapsed' : ''}`}>
      {/* Logo & Toggle */}
      <div className="sidebar-header">
        <img
          src="/images/logo/logo-theuniff.jpg"
          alt="Theuniff Logo"
          className="sidebar-logo"
        />
        <button
          className="sidebar-toggle-btn"
          onClick={onToggle}
          title={collapsed ? t('sidebar.expandSidebar') : t('sidebar.collapseSidebar')}
        >
          {collapsed ? <ChevronsRight size={18} /> : <ChevronsLeft size={18} />}
        </button>
      </div>

      {/* User Profile */}
      <div
        className="sidebar-profile-wrapper"
        ref={profileRef}
        onMouseEnter={handleMouseEnter}
        onMouseLeave={handleMouseLeave}
      >
        <div className="sidebar-profile" onClick={handleProfileClick}>
          <div className="profile-avatar">
            {getUserAvatar(user) && (
              <img
                src={getUserAvatar(user)}
                alt="Avatar"
                className="avatar-image"
                onError={(e) => {
                  e.target.style.display = 'none';
                  if (e.target.nextSibling) e.target.nextSibling.style.display = 'flex';
                }}
              />
            )}
            <User
              size={18}
              style={{ display: getUserAvatar(user) ? 'none' : 'flex' }}
            />
          </div>
          <div className="profile-info">
            <div className="profile-name">
              {loading ? t('sidebar.loading') : (user?.username || t('sidebar.adminUser'))}
            </div>
            {/* Vai trò và số dư đứng chung một dòng: cả hai đều là thông tin
                phụ, tách ra hai thẻ riêng thì tốn thêm ~70px chiều cao mà
                không thêm thông tin nào. */}
            <div className="profile-meta">
              <span className="profile-role">
                {loading ? '...' : (user?.role?.display_name?.toUpperCase() || 'ADMINISTRATOR')}
              </span>
              <span className="profile-balance" title={t('sidebar.balance', 'Balance')}>
                {loading ? '...' : (
                  user?.profile?.wallet_balance
                    ? `${parseFloat(user.profile.wallet_balance).toLocaleString('vi-VN')} ₫`
                    : '0 ₫'
                )}
              </span>
            </div>
          </div>
          {canRequestFundFromSidebar && (
            <button
              className="add-fund-btn"
              onClick={(e) => { e.stopPropagation(); setShowAddFundModal(true); }}
              title={t('sidebar.addFund', 'Add fund')}
            >
              <Plus size={14} />
            </button>
          )}
        </div>
      </div>

      {/* Profile Dropdown Menu - rendered via Portal */}
      {showProfileMenu && createPortal(
        <div
          className={`profile-dropdown ${collapsed ? 'collapsed-mode' : ''}`}
          ref={dropdownRef}
          style={{ top: profileMenuPos.top, left: profileMenuPos.left }}
          onMouseEnter={handleMouseEnter}
          onMouseLeave={handleMouseLeave}
        >
          <div className="profile-dropdown-header">
            <div className="dropdown-avatar">
              {getUserAvatar(user) && (
                <img src={getUserAvatar(user)} alt="Avatar" className="avatar-image" />
              )}
              <User
                size={18}
                style={{ display: getUserAvatar(user) ? 'none' : 'flex' }}
              />
            </div>
            <div className="dropdown-info">
              <div className="dropdown-name">
                {user?.profile ? `${user.profile.first_name} ${user.profile.last_name}` : user?.username || t('sidebar.adminUser')}
              </div>
              <div className="dropdown-role">
                {user?.role?.display_name?.toUpperCase() || 'ADMIN'}
              </div>
            </div>
          </div>
          <div className="profile-dropdown-divider"></div>
          <div className="profile-dropdown-menu">
            <button className="profile-dropdown-item" onClick={() => { setShowProfileMenu(false); navigate('/profile'); }}>
              <UserCircle className="dropdown-item-icon" size={16} />
              <span>{t('sidebar.profileDetails')}</span>
            </button>
            <div className="profile-dropdown-divider"></div>
            <button className="profile-dropdown-item" onClick={handleLogout}>
              <LogOut className="dropdown-item-icon" size={16} />
              <span>{t('sidebar.logout')}</span>
            </button>
          </div>
        </div>,
        document.body
      )}

      {/* Add Fund Modal */}
      <AddFundModal
        isOpen={showAddFundModal}
        onClose={() => setShowAddFundModal(false)}
        onSuccess={fetchUserInfo}
      />

      {/* QR Scanner Search */}
      <div className="sidebar-qr-search">
        <div className="qr-search-row">
          <form className="order-id-form" onSubmit={handleOrderIdSubmit}>
            <input
              type="text"
              className="order-id-input"
              placeholder={t('sidebar.orderCode')}
              value={orderIdInput}
              onChange={(e) => setOrderIdInput(e.target.value)}
              title={t('sidebar.orderCodeHint')}
            />
            <button type="submit" className="order-id-btn" title={t('sidebar.openTracking')}>
              <ExternalLink size={18} />
            </button>
          </form>
          <button className="qr-scan-btn" onClick={startQrScanner} title={t('sidebar.scanQr')}>
            <QrCode size={18} />
          </button>
        </div>
      </div>

      {/* Hai công tắc phụ đứng chung một hàng: mỗi cái vốn chiếm trọn chiều
          ngang cho một việc bật/tắt, gộp lại tiết kiệm ~44px mà vẫn đủ rộng. */}
      <div className="sidebar-toggles">
        <button
          className={`side-toggle theme-toggle-btn ${isDark ? 'dark' : 'light'} ${khoaCheDoToi ? 'bi-khoa' : ''}`}
          onClick={toggleTheme}
          disabled={khoaCheDoToi}
          title={khoaCheDoToi ? t('sidebar.darkModeLocked') : (isDark ? t('sidebar.lightMode') : t('sidebar.darkMode'))}
        >
          {isDark ? <Sun size={16} /> : <Moon size={16} />}
          <span className="side-toggle-label">
            {isDark ? t('sidebar.lightMode') : t('sidebar.darkMode')}
          </span>
        </button>

        <button
          className="side-toggle language-toggle-btn"
          onClick={() => i18n.changeLanguage(i18n.language?.startsWith('vi') ? 'en' : 'vi')}
          title={i18n.language?.startsWith('vi') ? t('sidebar.switchToEnglish') : t('sidebar.switchToVietnamese')}
        >
          <Languages size={16} />
          <span className="side-toggle-label">
            {i18n.language?.substring(0, 2).toUpperCase() || 'VI'}
          </span>
        </button>
      </div>

      {/* QR Scanner Modal */}
      {showQrScanner && createPortal(
        <div className="qr-scanner-overlay" onClick={stopQrScanner}>
          <div className="qr-scanner-modal" onClick={(e) => e.stopPropagation()}>
            <div className="qr-scanner-header">
              <span>{t('sidebar.scanQr')}</span>
              <button className="qr-close-btn" onClick={stopQrScanner} aria-label={t('sidebar.close')}><X size={18} /></button>
            </div>
            <div id="sidebar-qr-reader" ref={qrScannerRef}></div>
            {qrScannerError && (
              <div className="qr-scanner-error">{qrScannerError}</div>
            )}
          </div>
        </div>,
        document.body
      )}

      {/* Navigation Menu */}
      <nav className="sidebar-nav">
        {visibleMenuItems.map((item) => (
          <div key={item.key} className="nav-item-wrapper">
            {item.submenu ? (
              <>
                <button
                  className={`nav-item has-submenu ${expandedMenus[item.key] ? 'expanded' : ''}`}
                  onClick={(e) => toggleSubmenu(item.key, e)}
                  data-menu-key={item.key}
                  onMouseEnter={(e) => handleMenuHover(item.key, e, true)}
                  onMouseLeave={() => handleMenuLeave(item.key, true)}
                >
                  <span className="nav-icon">{item.icon}</span>
                  <span className="nav-label">{item.label}</span>
                  <ChevronDown className={`nav-arrow ${expandedMenus[item.key] ? 'rotated' : ''}`} size={16} />
                </button>

                {/* Submenu for expanded state */}
                {!collapsed && expandedMenus[item.key] && (
                  <div className="submenu">
                    {item.submenu.map((subItem, index) => (
                      <NavLink
                        key={index}
                        to={subItem.path}
                        className={({ isActive }) => `submenu-item ${isActive ? 'active' : ''}`}
                      >
                        {subItem.label}
                      </NavLink>
                    ))}
                  </div>
                )}
              </>
            ) : (
              <NavLink
                to={item.path}
                className={({ isActive }) => `nav-item ${isActive ? 'active' : ''}`}
                data-menu-key={item.key}
                onMouseEnter={(e) => handleMenuHover(item.key, e, false)}
                onMouseLeave={() => handleMenuLeave(item.key, false)}
              >
                <span className="nav-icon">{item.icon}</span>
                <span className="nav-label">{item.label}</span>
              </NavLink>
            )}
          </div>
        ))}
      </nav>

      {/* Portal for Tooltips and Dropdowns when collapsed */}
      {collapsed && createPortal(
        <>
          {/* Tooltip for non-submenu items */}
          {hoveredMenu && !visibleMenuItems.find(m => m.key === hoveredMenu)?.submenu && (
            <div className="menu-tooltip" style={{ top: menuPositions[hoveredMenu] }}>
              {visibleMenuItems.find(m => m.key === hoveredMenu)?.label}
            </div>
          )}

          {/* Dropdown for submenu items */}
          {visibleMenuItems.filter(item => item.submenu && expandedMenus[item.key]).map(item => (
            <div
              key={item.key}
              className="submenu-dropdown"
              style={{ top: menuPositions[item.key] }}
              onMouseEnter={() => handleSubmenuEnter(item.key)}
              onMouseLeave={handleSubmenuLeave}
            >
              <div className="submenu-title">{item.label}</div>
              {item.submenu.map((subItem, index) => (
                <NavLink
                  key={index}
                  to={subItem.path}
                  className={({ isActive }) => `submenu-item ${isActive ? 'active' : ''}`}
                  onClick={() => setExpandedMenus({})}
                >
                  {subItem.label}
                </NavLink>
              ))}
            </div>
          ))}
        </>,
        document.body
      )}
    </aside>
  );
};

export default Sidebar;
