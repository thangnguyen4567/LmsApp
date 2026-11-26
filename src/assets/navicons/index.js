/**
 * Icon SVG có sẵn trong app cho bottom navbar — tra theo `key` item navConfig.
 *
 * Thêm icon:
 *   1. Bỏ file vào thư mục này, đặt tên theo key: `certificate.svg`.
 *   2. Khai báo 1 dòng bên dưới: `certificate: require('./certificate.svg'),`
 *      (React Native không require động được → bắt buộc khai báo tay).
 *
 * Metro nạp .svg thành chuỗi XML (xem metro.svgTransformer.js). Thứ tự ưu tiên
 * icon của 1 tab: iconUrl web gửi → SVG ở đây → FontAwesome (TAB_ICONS) → circle.
 * Yêu cầu file: khung vuông (viewBox), nên 1 màu; app tự tô xanh/xám theo trạng
 * thái tab (trừ khi web gửi iconTint: false).
 */
const NAV_SVG_ICONS = {
    // certificate: require('./certificate.svg'),
};

export default NAV_SVG_ICONS;
