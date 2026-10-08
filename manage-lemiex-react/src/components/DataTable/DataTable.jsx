import { Fragment, useCallback, useEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import './DataTable.css';

const DataTable = ({
  columns,
  data,
  loading = false,
  emptyMessage,
  onRowClick = null,
  className = '',
  getRowClassName = null,
  expandedRowRender = null
}) => {
  const { t } = useTranslation();

  // Use translation if emptyMessage is not provided, otherwise use the provided prop
  const emptyMessageText = emptyMessage || t('dataTable.noData', 'No data found');

  // Bảng này rộng hơn màn hình trên gần như mọi laptop, mà macOS ẩn thanh cuộn
  // cho tới lúc kéo — nên người dùng tưởng bảng bị cắt mất cột. Hai vệt mờ ở
  // mép báo còn nội dung bên đó; chỉ hiện đúng phía đang cuộn được.
  const oCuonRef = useRef(null);
  const [cuonDuoc, setCuonDuoc] = useState({ trai: false, phai: false });

  const capNhatMep = useCallback(() => {
    const o = oCuonRef.current;
    if (!o) return;
    const thua = o.scrollWidth - o.clientWidth;
    setCuonDuoc({
      trai: o.scrollLeft > 1,
      phai: thua > 1 && o.scrollLeft < thua - 1,
    });
  }, []);

  useEffect(() => {
    const o = oCuonRef.current;
    if (!o) return;
    capNhatMep();
    // Theo dõi cả ô cuộn lẫn bảng bên trong: đổi số dòng hay đổi bề rộng cột
    // đều làm thay đổi phần tràn.
    const theoDoi = new ResizeObserver(capNhatMep);
    theoDoi.observe(o);
    if (o.firstElementChild) theoDoi.observe(o.firstElementChild);
    o.addEventListener('scroll', capNhatMep, { passive: true });
    return () => {
      theoDoi.disconnect();
      o.removeEventListener('scroll', capNhatMep);
    };
  }, [capNhatMep, data, columns]);

  const lopMep = [
    cuonDuoc.trai ? 'cuon-duoc-trai' : '',
    cuonDuoc.phai ? 'cuon-duoc-phai' : '',
  ].filter(Boolean).join(' ');

  return (
    <div className={`data-table-wrapper ${className} ${lopMep}`}>
      <div className="data-table-container" ref={oCuonRef}>
        <table className="data-table">
          <thead>
            <tr>
              {columns.map((column, index) => (
                <th
                  key={index}
                  style={{
                    width: column.width || 'auto',
                    minWidth: column.minWidth || 'auto',
                    textAlign: column.align || 'left'
                  }}
                  /* Chu thich cach tinh cua cot — di chuot len tieu de la thay */
                  title={column.headerTitle || undefined}
                >
                  {column.header}
                  {column.headerTitle && <span className="data-table-hint" aria-hidden="true">?</span>}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {loading ? (
              <tr>
                <td colSpan={columns.length} className="data-table-loading">
                  <div className="spinner"></div>
                  <span>{t('dataTable.loading', 'Loading...')}</span>
                </td>
              </tr>
            ) : data.length === 0 ? (
              <tr>
                <td colSpan={columns.length} className="data-table-empty">
                  {emptyMessageText}
                </td>
              </tr>
            ) : (
              data.map((row, rowIndex) => {
                const rowClassName = getRowClassName ? getRowClassName(row) : '';
                const clickableClass = onRowClick ? 'clickable' : '';
                const combinedClass = [rowClassName, clickableClass].filter(Boolean).join(' ');

                return (
                  <Fragment key={row.id || `row-${rowIndex}`}>
                    <tr
                      onClick={() => onRowClick && onRowClick(row)}
                      className={combinedClass}
                    >
                      {columns.map((column, colIndex) => (
                        <td
                          key={colIndex}
                          style={{
                            textAlign: column.align || 'left'
                          }}
                        >
                          {column.render ? column.render(row, rowIndex) : row[column.field]}
                        </td>
                      ))}
                    </tr>
                    {expandedRowRender && expandedRowRender(row, rowIndex)}
                  </Fragment>
                );
              })
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
};

export default DataTable;
