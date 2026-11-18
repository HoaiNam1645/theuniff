import { BrowserRouter, Routes, Route, Navigate, useLocation } from 'react-router-dom';
import { lazy, Suspense } from 'react';
import { LoadingProvider } from './contexts/LoadingContext';
import { ToastProvider } from './contexts/ToastContext';
import { FulfillStatusProvider } from './contexts/FulfillStatusContext';
import { ThemeProvider } from './contexts/ThemeContext';
import LoadingSpinner from './components/LoadingSpinner/LoadingSpinner';
import FloatingChatbox from './components/FloatingChatbox/FloatingChatbox';
import ScrollNavigator from './components/ScrollNavigator/ScrollNavigator';
import './App.css';

// Eager load only essential components
import Login from './pages/Login';
import Forbidden from './pages/Forbidden';
import NotFound from './pages/NotFound';
import ProtectedRoute from './components/ProtectedRoute';
import GuestRoute from './components/GuestRoute';
import { trangDich } from './utils/trangDich';
import authService from './services/authService';

// Lazy load all other components
const TrackOrder = lazy(() => import('./pages/Track/TrackOrder'));
const AdminLayout = lazy(() => import('./layouts/AdminLayout'));
const ProtectedSellerRoute = lazy(() => import('./components/ProtectedSellerRoute'));
const ProtectedAdminRoute = lazy(() => import('./components/ProtectedAdminRoute/ProtectedAdminRoute'));
const ProtectedStaffRoute = lazy(() => import('./components/ProtectedStaffRoute/ProtectedStaffRoute'));
const ProtectedHrRoute = lazy(() => import('./components/ProtectedHrRoute/ProtectedHrRoute'));
const Dashboard = lazy(() => import('./pages/Dashboard/Dashboard'));
// Trang so sanh 5 huong thiet ke dashboard — chi dung de xem tai local
const DashboardMau = lazy(() => import('./pages/DashboardMau/DashboardMau'));
const XepChuyenTheu = lazy(() => import('./pages/XepChuyenTheu/XepChuyenTheu'));
const Welcome = lazy(() => import('./pages/Welcome/Welcome'));
const Designs = lazy(() => import('./pages/Designs'));
const Products = lazy(() => import('./pages/Products'));
const ProductVariants = lazy(() => import('./pages/Product-Variants/ProductVariants'));
const ProductVariantDetail = lazy(() => import('./pages/Product-Variants/ProductVariantDetail'));
const CreateProduct = lazy(() => import('./pages/Product-Variants/CreateProduct'));
const StockDashboard = lazy(() => import('./pages/Stock/StockDashboard'));
const ManageStock = lazy(() => import('./pages/Stock/ManageStock'));
const Productions = lazy(() => import('./pages/Stock/Productions'));
const Shortage = lazy(() => import('./pages/Stock/ShortageReport'));
const ShortageByVariant = lazy(() => import('./pages/Stock/ShortageByVariant'));
const StockAuditLogs = lazy(() => import('./pages/Stock/StockAuditLogs'));
const Stores = lazy(() => import('./pages/Stores/Stores'));
const ShortageMain = lazy(() => import('./pages/ShortageMain'));
const Trackings = lazy(() => import('./pages/Trackings'));
const Tickets = lazy(() => import('./pages/Tickets/Tickets'));
const TicketDetail = lazy(() => import('./pages/Tickets/TicketDetail'));
const Transactions = lazy(() => import('./pages/Wallets/Transactions'));
const PendingFund = lazy(() => import('./pages/Wallets/PendingFund'));
const Refunds = lazy(() => import('./pages/Wallets/Refunds'));
const Surcharge = lazy(() => import('./pages/Wallets/Surcharge'));
const Debits = lazy(() => import('./pages/Wallets/Debits'));
const History = lazy(() => import('./pages/History'));
const Tiers = lazy(() => import('./pages/Tiers'));
const SellerPanels = lazy(() => import('./pages/SellerPanels'));
const Profile = lazy(() => import('./pages/Profile'));
const Users = lazy(() => import('./pages/admin/Users'));
const CreateUser = lazy(() => import('./pages/admin/CreateUser'));
const ViewUser = lazy(() => import('./pages/admin/ViewUser'));
const EditUser = lazy(() => import('./pages/admin/EditUser'));
const CreateOrderNoDesign = lazy(() => import('./pages/orders/CreateOrderNoDesign'));
const CreateOrderLabelShip = lazy(() => import('./pages/orders/CreateOrderLabelShip'));
const CreateOrderSellerShip = lazy(() => import('./pages/orders/CreateOrderSellerShip'));
const RetailSale = lazy(() => import('./pages/orders/RetailSale'));
const CreateOrderTumblerLabelShip = lazy(() => import('./pages/orders/CreateOrderTumblerLabelShip'));
const CreateOrderTumblerSellerShip = lazy(() => import('./pages/orders/CreateOrderTumblerSellerShip'));
const OrderDetail = lazy(() => import('./pages/orders/OrderDetail'));
const Orders = lazy(() => import('./pages/orders/Orders'));
const Videos = lazy(() => import('./pages/Videos/Videos'));
const StaffReport = lazy(() => import('./pages/StaffReport/StaffReport'));
const Attendances = lazy(() => import('./pages/Attendances/Attendances'));
const PayrollReport = lazy(() => import('./pages/Payroll/PayrollReport'));
const SalaryTiers = lazy(() => import('./pages/Payroll/SalaryTiers'));
const BatchRemake = lazy(() => import('./pages/Tools/BatchRemake'));
const Permissions = lazy(() => import('./pages/permissions/Permissions'));
const Roles = lazy(() => import('./pages/Roles/Roles'));
const EmbroideryProgress = lazy(() => import('./pages/EmbroideryProgress/EmbroideryProgress'));
const Introduce = lazy(() => import('./pages/Introduce/Introduce'));
const IntroduceTinyCricket = lazy(() => import('./pages/Introduce/IntroduceTinyCricket'));
const IntroduceMasonBug = lazy(() => import('./pages/Introduce/IntroduceMasonBug'));
const PolicyPage = lazy(() => import('./pages/Policies/PolicyPage'));
const TinyPolicyPage = lazy(() => import('./pages/Policies/TinyPolicyPage'));
const MasonPolicyPage = lazy(() => import('./pages/Policies/MasonPolicyPage'));
const MasonLayout = lazy(() => import('./mason/components/MasonLayout'));
const MasonHomePage = lazy(() => import('./mason/pages/MasonHomePage'));
const MasonCatalogPage = lazy(() => import('./mason/pages/MasonCatalogPage'));
const MasonProductDetailPage = lazy(() => import('./mason/pages/MasonProductDetailPage'));
const MasonCartPage = lazy(() => import('./mason/pages/MasonCartPage'));
const MasonCartProvider = lazy(() =>
  import('./mason/context/MasonCartContext').then((module) => ({ default: module.MasonCartProvider }))
);

const AppContent = () => {
  const location = useLocation();
  const isLoginPage = location.pathname === '/login';
  const isIntroducePage = location.pathname === '/introduce';
  const isIntroduceTinyPage = location.pathname === '/introduce-tinycricket';
  const isIntroduceMasonPage = location.pathname === '/introduce-masonbug';
  const isTrackPage = location.pathname.startsWith('/track');
  const isMasonStorePage = location.pathname.startsWith('/mason');
  const isPolicyPage =
    location.pathname.startsWith('/policies/') ||
    location.pathname.startsWith('/tiny-policies/') ||
    location.pathname.startsWith('/mason-policies/');

  // Simple spinner cho lazy loading
  const SuspenseFallback = () => <LoadingSpinner />;

  return (
    <>
      <Suspense fallback={<SuspenseFallback />}>
        <Routes>
          {/* Public routes - No authentication required */}
          <Route path="/login" element={<GuestRoute><Login /></GuestRoute>} />
          <Route path="/introduce" element={<Introduce />} />
          <Route path="/introduce-tinycricket" element={<IntroduceTinyCricket />} />
          <Route path="/introduce-masonbug" element={<IntroduceMasonBug />} />
          <Route path="/policies/:policyType" element={<PolicyPage />} />
          <Route path="/tiny-policies/:policyType" element={<TinyPolicyPage />} />
          <Route path="/mason-policies/:policyType" element={<MasonPolicyPage />} />
          <Route
            path="/mason"
            element={
              <MasonCartProvider>
                <MasonLayout />
              </MasonCartProvider>
            }
          >
            <Route index element={<MasonHomePage />} />
            <Route path="catalog" element={<MasonCatalogPage />} />
            <Route path="product/:slug" element={<MasonProductDetailPage />} />
            <Route path="cart" element={<MasonCartPage />} />
          </Route>

          {/* Error pages - Accessible without full auth check */}
          <Route path="/forbidden" element={<Forbidden />} />

          {/* QR Tracking Route - Requires Authentication */}
          {/* URL format: /track/{orderId}?stt=X&item_id=Y */}
          <Route path="/track/:orderId" element={<ProtectedRoute><TrackOrder /></ProtectedRoute>} />

          {/* Protected routes - Requires authentication and authorization */}
          <Route element={<ProtectedRoute><AdminLayout /></ProtectedRoute>}>
            <Route path="/profile" element={<Profile />} />
            <Route path="/welcome" element={<Welcome />} />
            {/* Dashboard 5 màn — mỗi màn trả lời một câu hỏi khác nhau.
                Bản cũ giữ ở /dashboard-cu vì còn vài thứ bản mới chưa có
                (chọn khoảng ngày tuỳ ý, sắp xếp bảng cửa hàng). */}
            <Route path="/dashboard" element={(() => {
              const user = authService.getUser();
              const role = user?.role?.name || user?.role;
              if (['QC', 'Packing', 'Shipout'].includes(role)) {
                return <Navigate to="/forbidden" replace />;
              }
              return <DashboardMau />;
            })()} />
            <Route path="/dashboard-cu" element={(() => {
              const user = authService.getUser();
              const role = user?.role?.name || user?.role;
              if (['QC', 'Packing', 'Shipout'].includes(role)) {
                return <Navigate to="/forbidden" replace />;
              }
              return <Dashboard />;
            })()} />
            <Route path="/orders" element={<Orders />} />
            <Route
              path="/orders/retail"
              element={
                <ProtectedSellerRoute>
                  <RetailSale />
                </ProtectedSellerRoute>
              }
            />
            <Route path="/embroidery-batches" element={<XepChuyenTheu />} />
            <Route path="/orders/:id" element={<OrderDetail />} />
            <Route
              path="/orders/create/no-design"
              element={
                <ProtectedSellerRoute>
                  <CreateOrderNoDesign />
                </ProtectedSellerRoute>
              }
            />
            <Route
              path="/orders/create/label-ship"
              element={
                <ProtectedSellerRoute>
                  <CreateOrderLabelShip />
                </ProtectedSellerRoute>
              }
            />
            <Route
              path="/orders/create/seller-ship"
              element={
                <ProtectedSellerRoute>
                  <CreateOrderSellerShip />
                </ProtectedSellerRoute>
              }
            />
            <Route
              path="/orders/create/tumbler-label-ship"
              element={
                <ProtectedSellerRoute>
                  <CreateOrderTumblerLabelShip />
                </ProtectedSellerRoute>
              }
            />
            <Route
              path="/orders/create/tumbler-seller-ship"
              element={
                <ProtectedSellerRoute>
                  <CreateOrderTumblerSellerShip />
                </ProtectedSellerRoute>
              }
            />
            <Route path="/designs" element={<ProtectedAdminRoute><Designs /></ProtectedAdminRoute>} />
            <Route path="/products" element={<Products />} />
            <Route path="/products/variants" element={<ProductVariants />} />
            <Route path="/products/create" element={<CreateProduct />} />
            <Route path="/products/variants/:id" element={<ProductVariantDetail />} />

            {/* Stock Management - Staff only (Admin, Support, Staff) */}
            <Route path="/stock/dashboard" element={<ProtectedStaffRoute><StockDashboard /></ProtectedStaffRoute>} />
            <Route path="/stock/manage" element={<ProtectedStaffRoute><ManageStock /></ProtectedStaffRoute>} />
            <Route path="/stock/productions" element={<ProtectedStaffRoute><Productions /></ProtectedStaffRoute>} />
            <Route path="/stock/shortage" element={<ProtectedStaffRoute><Shortage /></ProtectedStaffRoute>} />
            <Route path="/stock/shortage-by-variant" element={<ProtectedStaffRoute><ShortageByVariant /></ProtectedStaffRoute>} />
            <Route path="/stock/audit-logs" element={<ProtectedStaffRoute><StockAuditLogs /></ProtectedStaffRoute>} />

            <Route path="/stores" element={<Stores />} />
            <Route path="/shortage" element={<ShortageMain />} />
            <Route path="/trackings" element={<Trackings />} />
            <Route path="/videos" element={<Videos />} />
            <Route path="/tickets" element={<Tickets />} />
            <Route path="/tickets/:id" element={<TicketDetail />} />

            <Route path="/wallets/transactions" element={<Transactions />} />
            <Route path="/wallets/pending-fund" element={<ProtectedAdminRoute><PendingFund /></ProtectedAdminRoute>} />
            <Route path="/wallets/refunds" element={<Refunds />} />
            <Route path="/wallets/surcharge" element={<Surcharge />} />
            <Route path="/wallets/debits" element={<Debits />} />

            <Route path="/history" element={<History />} />
            <Route path="/tiers" element={<ProtectedAdminRoute><Tiers /></ProtectedAdminRoute>} />
            <Route path="/seller-panels" element={<ProtectedAdminRoute><SellerPanels /></ProtectedAdminRoute>} />
            <Route path="/staff-report" element={<ProtectedAdminRoute><StaffReport /></ProtectedAdminRoute>} />
            <Route path="/attendances" element={<ProtectedHrRoute><Attendances /></ProtectedHrRoute>} />
            <Route path="/payroll" element={<ProtectedHrRoute><PayrollReport /></ProtectedHrRoute>} />
            <Route path="/payroll/tiers" element={<ProtectedHrRoute><SalaryTiers /></ProtectedHrRoute>} />

            {/* Tools - Staff only */}
            <Route path="/tools/batch-remake" element={<ProtectedStaffRoute><BatchRemake /></ProtectedStaffRoute>} />

            {/* System Management - Admin only (Admin, Support) */}
            <Route path="/systems/users" element={<ProtectedAdminRoute><Users /></ProtectedAdminRoute>} />
            <Route path="/systems/users/create" element={<ProtectedAdminRoute><CreateUser /></ProtectedAdminRoute>} />
            <Route path="/systems/users/:id" element={<ProtectedAdminRoute><ViewUser /></ProtectedAdminRoute>} />
            <Route path="/systems/users/:id/edit" element={<ProtectedAdminRoute><EditUser /></ProtectedAdminRoute>} />
            <Route path="/systems/permissions" element={<ProtectedAdminRoute><Permissions /></ProtectedAdminRoute>} />
            <Route path="/systems/roles" element={<ProtectedAdminRoute><Roles /></ProtectedAdminRoute>} />
            <Route path="/embroidery-progress" element={<ProtectedStaffRoute><EmbroideryProgress /></ProtectedStaffRoute>} />
          </Route>

          {/* Root redirect */}
          {/* Gốc: đưa mỗi vai trò về đúng trang họ dùng được.
              Trước đây QC/Packing/Shipout bị đẩy sang /forbidden ngay từ đây. */}
          <Route path="/" element={<Navigate to={trangDich(authService.getUser())} replace />} />

          {/* 404 - Must be last, catches all unmatched routes */}
          <Route path="*" element={<ProtectedRoute><NotFound /></ProtectedRoute>} />
        </Routes>
      </Suspense>

      {/* Floating Chatbox - Show on all pages except login and track */}
      {!isLoginPage && !isTrackPage && !isIntroducePage && !isIntroduceTinyPage && !isIntroduceMasonPage && !isPolicyPage && !isMasonStorePage && <FloatingChatbox />}

      {/* Scroll Navigator - Show on all pages except login */}
      {!isLoginPage && !isIntroducePage && !isIntroduceTinyPage && !isIntroduceMasonPage && !isPolicyPage && !isMasonStorePage && <ScrollNavigator />}
    </>
  );
};

function App() {
  return (
    <ThemeProvider>
      <BrowserRouter>
        <LoadingProvider>
          <ToastProvider>
            <FulfillStatusProvider>
              <AppContent />
            </FulfillStatusProvider>
          </ToastProvider>
        </LoadingProvider>
      </BrowserRouter>
    </ThemeProvider>
  );
}

export default App;
