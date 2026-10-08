/* Trang thử CHỈ dùng để đo layout — không nằm trong luồng ứng dụng.
   Dựng lại đúng khung của DashboardMau (PageHeader + dải tab + bộ lọc + sàn),
   rồi render màn thật bằng dữ liệu mẫu có sẵn ghép với bộ nhãn i18n. */
import React from 'react';
import { createRoot } from 'react-dom/client';
import './base.css';
import PageHeader from './components/PageHeader/PageHeader';
import './pages/DashboardMau/DashboardMau.css';
import vi from './locales/vi/translation.json';
import MauA, { layDuLieu as dlA } from './pages/DashboardMau/MauA';
import MauB, { layDuLieu as dlB } from './pages/DashboardMau/MauB';
import MauC, { layDuLieu as dlC } from './pages/DashboardMau/MauC';
import MauD, { layDuLieu as dlD } from './pages/DashboardMau/MauD';
import MauE, { layDuLieu as dlE } from './pages/DashboardMau/MauE';

const CAC = { A: [MauA, dlA], B: [MauB, dlB], C: [MauC, dlC], D: [MauD, dlD], E: [MauE, dlE] };
const ma = new URLSearchParams(location.search).get('ma') || 'E';
const [Thanh, layDl] = CAC[ma];
const duLieu = { ...layDl(), t: vi.dashboard?.labels?.[ma] || {} };
const v = vi.dashboard?.views || {};
const TAB = [['E','mine'],['D','analytics'],['B','business'],['A','operations'],['C','production']];
const KHOANG = ['1', '7', '30', '90', 'custom'];

createRoot(document.getElementById('root')).render(
  <div className="page-container dashboard-mau-page">
    <PageHeader
      title={vi.dashboard?.title || 'Dashboard'}
      subtitle={v[TAB.find((x) => x[0] === ma)[1]]?.question}
      tabs={
        <div className="category-tabs">
          {TAB.map(([m, khoa]) => (
            <button key={m} className={`category-tab ${m === ma ? 'active' : ''}`}>
              {v[khoa]?.name || m}
            </button>
          ))}
        </div>
      }
    >
      <div className="dbm-loc-thoi-gian">
        <div className="dbm-khoang">
          {KHOANG.map((k) => (
            <button key={k} className={`dbm-khoang-nut ${k === '1' ? 'active' : ''}`}>
              {vi.dashboard?.ranges?.[k] || k}
            </button>
          ))}
        </div>
      </div>
    </PageHeader>
    <div className="dbm-san" id="san">
      <Thanh duLieu={duLieu} />
    </div>
  </div>
);
