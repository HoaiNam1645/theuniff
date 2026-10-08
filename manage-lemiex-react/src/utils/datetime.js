// Backend timestamps are STORED and SERVED in UTC (ISO 8601 with a `Z`/offset). By default
// `new Date(iso).toLocaleString()` renders in the VIEWER's machine timezone, so the same record
// looks different in Vietnam vs the US. To show the exact stored time to everyone, we format in a
// FIXED display timezone.
//
// Set DISPLAY_TZ to 'UTC' to show the raw stored UTC time, or to an IANA zone such as
// 'Asia/Ho_Chi_Minh' to pin every viewer to that local time instead. Change it in ONE place here.
//
// 26/08/2026: doi sang gio My mien Trung theo yeu cau van hanh — seller/khach
// deu o My. Dang IANA nen tu chuyen CST(-6)/CDT(-5) theo mua, khong phai chinh
// tay. LUU Y: man cham cong (Attendances) van ghim UTC rieng — gio may cham
// cong phai hien nguyen ban; va ranh gioi "ngay" cua filter/ma don van theo
// UTC o backend, gan nua dem Central co the lech nhan 1 ngay.
export const DISPLAY_TZ = 'America/Chicago';

/**
 * Parse a backend timestamp. Two shapes arrive from the API:
 *  - ISO with `Z`/offset (Eloquent casted fields) — parse normally.
 *  - Bare "YYYY-MM-DD HH:MM:SS" with NO timezone (DB::raw aliases, e.g. attendance
 *    check_in/check_out) — this is the verbatim stored wall-clock time. `new Date()`
 *    would interpret it in the VIEWER's machine timezone and then DISPLAY_TZ would
 *    shift it again (a VN viewer saw check-in 09:12 rendered as 02:12). Label it as
 *    UTC instead so that formatting in DISPLAY_TZ ('UTC') shows the exact DB string
 *    for every viewer — required for the attendance screen (giờ máy chấm công).
 */
function parseBackendDate(value) {
  if (typeof value === 'string') {
    const m = /^(\d{4}-\d{2}-\d{2})[ T](\d{2}:\d{2}(?::\d{2}(?:\.\d+)?)?)$/.exec(value.trim());
    if (m) return new Date(`${m[1]}T${m[2]}Z`);
  }
  return new Date(value);
}

/**
 * Format a backend timestamp (UTC) as date + time in the fixed DISPLAY_TZ.
 * @param {string|number|Date} value  ISO timestamp from the API
 * @param {Intl.DateTimeFormatOptions} [options]  overrides merged over the defaults
 */
export function formatDateTime(value, options = {}) {
  if (!value) return 'N/A';
  const d = parseBackendDate(value);
  if (Number.isNaN(d.getTime())) return String(value);
  return d.toLocaleString('en-US', {
    timeZone: DISPLAY_TZ,
    year: 'numeric',
    month: 'short',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
    hour12: false,
    ...options,
  });
}

/** Time only (no date), in the fixed DISPLAY_TZ. */
export function formatTime(value, options = {}) {
  if (!value) return 'N/A';
  const d = parseBackendDate(value);
  if (Number.isNaN(d.getTime())) return String(value);
  return d.toLocaleTimeString('en-US', {
    timeZone: DISPLAY_TZ,
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
    hour12: false,
    ...options,
  });
}

/** Date only (no time), in the fixed DISPLAY_TZ. */
export function formatDate(value, options = {}) {
  if (!value) return 'N/A';
  const d = parseBackendDate(value);
  if (Number.isNaN(d.getTime())) return String(value);
  return d.toLocaleDateString('en-US', {
    timeZone: DISPLAY_TZ,
    year: 'numeric',
    month: 'short',
    day: '2-digit',
    ...options,
  });
}
