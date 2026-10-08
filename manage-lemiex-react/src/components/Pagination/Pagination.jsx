import { useTranslation } from 'react-i18next';
import { ChevronLeft, ChevronRight, ChevronsLeft, ChevronsRight } from 'lucide-react';
import './Pagination.css';

const Pagination = ({
  currentPage,
  lastPage,
  perPage,
  total,
  onPageChange,
  onPerPageChange,
  itemName = 'items'
}) => {
  const { t } = useTranslation();

  const renderPageNumbers = () => {
    const pages = [];
    const maxVisible = 5;

    if (lastPage <= maxVisible) {
      // Show all pages if <= 5
      for (let i = 1; i <= lastPage; i++) {
        pages.push(
          <button
            key={i}
            className={`pagination-page-btn ${currentPage === i ? 'active' : ''}`}
            onClick={() => onPageChange(i)}
          >
            {i}
          </button>
        );
      }
    } else {
      // Show groups of 5 pages (1-5, 6-10, etc.)
      const startPage = Math.floor((currentPage - 1) / maxVisible) * maxVisible + 1;
      const endPage = Math.min(startPage + maxVisible - 1, lastPage);

      // Previous Group button
      if (startPage > 1) {
        pages.push(
          <button
            key="prev-group"
            className="pagination-page-btn"
            onClick={() => onPageChange(startPage - 1)}
            title={`${t('pagination.pages', 'Pages')} ${startPage - maxVisible}-${startPage - 1}`}
          >
            <ChevronsLeft size={18} />
          </button>
        );
      }

      // Show page numbers in current group
      for (let i = startPage; i <= endPage; i++) {
        pages.push(
          <button
            key={i}
            className={`pagination-page-btn ${currentPage === i ? 'active' : ''}`}
            onClick={() => onPageChange(i)}
          >
            {i}
          </button>
        );
      }

      // Next Group button
      if (endPage < lastPage) {
        pages.push(
          <button
            key="next-group"
            className="pagination-page-btn"
            onClick={() => onPageChange(endPage + 1)}
            title={`${t('pagination.pages', 'Pages')} ${endPage + 1}-${Math.min(endPage + maxVisible, lastPage)}`}
          >
            <ChevronsRight size={18} />
          </button>
        );
      }
    }

    return pages;
  };

  if (lastPage <= 0) return null;

  return (
    <div className="pagination">
      <div className="pagination-left">
        <div className="pagination-per-page">
          <span>{t('pagination.show', 'Show')}</span>
          <select
            value={perPage}
            onChange={(e) => onPerPageChange(parseInt(e.target.value))}
          >
            <option value="5">5</option>
            <option value="10">10</option>
            <option value="20">20</option>
            <option value="25">25</option>
            <option value="50">50</option>
            <option value="100">100</option>
          </select>
          <span>{t('pagination.entries', 'entries')}</span>
        </div>
      </div>

      <div className="pagination-center">
        {/* First page button */}
        <button
          className="pagination-btn"
          onClick={() => onPageChange(1)}
          disabled={currentPage === 1}
          title={t('pagination.firstPage', 'First Page')}
        >
          <ChevronsLeft size={18} />
        </button>

        {/* Previous button */}
        <button
          className="pagination-btn"
          onClick={() => onPageChange(currentPage - 1)}
          disabled={currentPage === 1}
        >
          <ChevronLeft size={16} />
          {t('pagination.previous', 'Previous')}
        </button>

        {renderPageNumbers()}

        {/* Next button */}
        <button
          className="pagination-btn"
          onClick={() => onPageChange(currentPage + 1)}
          disabled={currentPage === lastPage}
        >
          {t('pagination.next', 'Next')}
          <ChevronRight size={16} />
        </button>

        {/* Last page button */}
        <button
          className="pagination-btn"
          onClick={() => onPageChange(lastPage)}
          disabled={currentPage === lastPage}
          title={t('pagination.lastPage', 'Last Page')}
        >
          <ChevronsRight size={18} />
        </button>
      </div>

      <div className="pagination-right">
        <div className="pagination-info">
          {t('pagination.showing', 'Showing')} {total > 0 ? ((currentPage - 1) * perPage + 1) : 0} {t('pagination.to', 'to')} {Math.min(currentPage * perPage, total)} {t('pagination.of', 'of')} {total} {t(`pagination.${itemName}`, itemName)}
        </div>
      </div>
    </div>
  );
};

export default Pagination;
