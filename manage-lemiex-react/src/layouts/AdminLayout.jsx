import { useState } from 'react';
import { Outlet, Navigate } from 'react-router-dom';
import Sidebar from '../components/Sidebar/Sidebar';
import MobileBottomNav from '../components/MobileBottomNav/MobileBottomNav';
import authService from '../services/authService';
import './AdminLayout.css';

const AdminLayout = () => {
  const [sidebarCollapsed, setSidebarCollapsed] = useState(false);
  const user = authService.getUser() || {};
  const role = user?.role?.name || user?.role;

  // Restrict access for scanner roles
  if (['QC', 'Packing', 'Shipout'].includes(role)) {
    return <Navigate to="/forbidden" replace />;
  }

  const handleToggleSidebar = () => {
    setSidebarCollapsed(prev => !prev);
  };

  return (
    <div className="admin-layout">
      <Sidebar collapsed={sidebarCollapsed} onToggle={handleToggleSidebar} />
      <main className={`admin-content ${sidebarCollapsed ? 'expanded' : ''}`}>
        <Outlet />
      </main>
      <MobileBottomNav />
    </div>
  );
};

export default AdminLayout;
