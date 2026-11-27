/**
 * Kiểm tra URL đọc từ QR ĐIỂM DANH trước khi mở trong WebView.
 *
 * Chỉ nhận khi:
 *   1. Cùng origin (scheme + host + port) với site LMS đang dùng — QR của site
 *      khác không được kéo WebView (đang giữ phiên đăng nhập) sang domain lạ.
 *   2. Pathname bắt đầu bằng wwwroot + một đường dẫn điểm danh cho phép. Site cài
 *      dưới sub-path (vd https://host/lms) thì `/mod/attendance/` được hiểu là
 *      `/lms/mod/attendance/`.
 *
 * Danh sách đường dẫn lấy từ Firebase Remote Config `attendance_paths` (cách nhau
 * bởi dấu phẩy), không có/không hợp lệ thì dùng DEFAULT_ATTENDANCE_PATHS.
 */
import {URL} from 'react-native-url-polyfill';
import {deriveWwwroot} from './amisDeepLink';
import {getRemoteAttendancePaths} from '../services/remoteConfig';

export const DEFAULT_ATTENDANCE_PATHS = ['/mod/attendance/'];

function parseUrl(raw) {
    try {
        return new URL(String(raw || '').trim());
    } catch (_e) {
        return null;
    }
}

/**
 * Tách chuỗi `a,b,c` thành danh sách đường dẫn hợp lệ. Mỗi phần tử phải bắt đầu
 * bằng đúng một `/`, không chứa khoảng trắng, `?`, `#`, và không được là `/` trơn
 * (sẽ khớp mọi trang). Phần tử sai bị bỏ, không làm hỏng các phần tử khác.
 */
export function parseAttendancePaths(raw) {
    if (typeof raw !== 'string') {
        return [];
    }
    const seen = new Set();
    return raw
        .split(',')
        .map(p => p.trim())
        .filter(p => {
            if (!/^\/[^/\s?#]/.test(p) || /[\s?#]/.test(p) || seen.has(p)) {
                return false;
            }
            seen.add(p);
            return true;
        });
}

/** Danh sách từ Remote Config, rỗng thì về mặc định. */
export function getAttendancePaths() {
    const remote = parseAttendancePaths(getRemoteAttendancePaths());
    return remote.length > 0 ? remote : DEFAULT_ATTENDANCE_PATHS;
}

/**
 * `pathname` có thuộc `prefix` không. Kết thúc bằng `/` ⇒ khớp mọi trang bên
 * trong thư mục; không có `/` cuối ⇒ khớp đúng trang đó hoặc thư mục cùng tên,
 * tránh `/mod/attendance` khớp nhầm `/mod/attendancexyz`.
 */
function pathMatches(pathname, prefix) {
    if (prefix.endsWith('/')) {
        return pathname.startsWith(prefix);
    }
    return pathname === prefix || pathname.startsWith(prefix + '/');
}

/**
 * @param {string} scannedUrl URL đọc từ QR
 * @param {string} siteUrl    URL bất kỳ của site đang dùng (để lấy origin + wwwroot)
 * @param {string[]} [paths]  mặc định getAttendancePaths()
 */
export function isAttendanceUrl(scannedUrl, siteUrl, paths = getAttendancePaths()) {
    const scanned = parseUrl(scannedUrl);
    const site = parseUrl(siteUrl);
    if (!scanned || !site) {
        return false;
    }
    if (scanned.protocol !== 'https:' && scanned.protocol !== 'http:') {
        return false;
    }
    if (scanned.origin !== site.origin) {
        return false;
    }
    const wwwroot = parseUrl(deriveWwwroot(siteUrl));
    const basePath = wwwroot ? wwwroot.pathname.replace(/\/+$/, '') : '';
    const list = Array.isArray(paths) && paths.length > 0 ? paths : DEFAULT_ATTENDANCE_PATHS;
    return list.some(p => pathMatches(scanned.pathname, basePath + p));
}
