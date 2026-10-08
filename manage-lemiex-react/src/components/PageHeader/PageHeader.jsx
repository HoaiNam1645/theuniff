
import React from 'react';
import './PageHeader.css';

// `tabs`: chỗ đặt bộ chuyển tab của trang (vd Thêu / In) ngay trên thanh
// header. Trước đây mỗi trang tự để tab thành một thẻ riêng bên dưới header,
// tốn thêm một tầng ~56px mà không mang thêm thông tin.
const PageHeader = ({ title, subtitle, tabs, children }) => {
    return (
        <div className="page-header-wrapper">
            <div className="page-header-content">
                <div className="page-header-lead">
                    <div className="page-header-titles">
                        <h1 className="page-title-gradient">{title}</h1>
                        {subtitle && <p className="page-subtitle">{subtitle}</p>}
                    </div>
                    {tabs && <div className="page-header-tabs">{tabs}</div>}
                </div>
                <div className="page-header-actions">
                    {children}
                </div>
            </div>
        </div>
    );
};

export default PageHeader;
