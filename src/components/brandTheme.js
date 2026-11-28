import {getData, saveData} from './AsyncStorage';

/**
 * Màu thương hiệu do web (bản mới, design system --rc-*) gửi sang để header, status bar
 * và bottom navbar của app cùng màu với site đang mở, theo cả chế độ sáng / tối của web.
 *
 * Web gửi (mỗi lần nạp trang và mỗi khi đổi sáng/tối):
 *   {"theme": {"v": <themerev>, "mode": "light"|"dark", "bar": "#rrggbb",
 *              "primary": "#rrggbb", "surface", "bg", "ink", "muted", "line"}}
 * `bar` là nền header + status bar (dark: nền tối pha màu thương hiệu; light: trùng primary).
 * Site chưa gửi `bar` → header dùng `primary`.
 * Màu là mã hex đã tính sẵn (#rgb, #rrggbb hoặc #rrggbbaa). Chỉ `primary` là bắt buộc.
 *
 * Cache theo gốc site (wwwroot) và theo chế độ sáng / tối: mở lại app hay quay lại site
 * cũ là có màu ngay; chỉ lần đầu vào một site mới thì thấy màu mặc định trước.
 * Site không gửi `theme` (site cũ) thì không có cache → app giữ màu mặc định.
 */
const STORAGE_KEY = 'brandTheme';
const MAX_SITES = 10;
const COLOR_KEYS = ['bar', 'primary', 'surface', 'bg', 'ink', 'muted', 'line'];
const MODES = ['light', 'dark'];

const LIGHT_TEXT = '#ffffff';
const DARK_TEXT = '#111111';

const HEX = /^#(?:[0-9a-f]{3}|[0-9a-f]{6}|[0-9a-f]{8})$/i;

// Alpha 00 = trong suốt: WebView cũ không hỗ trợ color-mix() đo ra rgba(0,0,0,0) → coi như
// web không gửi màu đó, để app dùng màu mặc định.
export const isHexColor = value =>
    typeof value === 'string' && HEX.test(value.trim()) && !/^#[0-9a-f]{6}00$/i.test(value.trim());

/** Kênh r, g, b (0..255) của mã hex; bỏ qua alpha. */
const rgbOf = hex => {
    let h = hex.trim().slice(1);
    if (h.length === 3) {
        h = h
            .split('')
            .map(c => c + c)
            .join('');
    }
    return [0, 2, 4].map(i => parseInt(h.slice(i, i + 2), 16));
};

/** Độ sáng tương đối theo WCAG 2.x. */
export const luminance = hex => {
    const [r, g, b] = rgbOf(hex).map(c => {
        const s = c / 255;
        return s <= 0.03928 ? s / 12.92 : Math.pow((s + 0.055) / 1.055, 2.4);
    });
    return 0.2126 * r + 0.7152 * g + 0.0722 * b;
};

/** Tỉ lệ tương phản WCAG giữa 2 màu (1..21). */
export const contrastRatio = (a, b) => {
    const la = luminance(a);
    const lb = luminance(b);
    return (Math.max(la, lb) + 0.05) / (Math.min(la, lb) + 0.05);
};

/** Màu chữ / icon đặt trên nền `background`: trắng hay gần đen, cái nào tương phản hơn. */
export const pickOnColor = background =>
    contrastRatio(background, LIGHT_TEXT) >= contrastRatio(background, DARK_TEXT)
        ? LIGHT_TEXT
        : DARK_TEXT;

/** Lớp tối mặc định khi web mở overlay mà không gửi `scrim` hợp lệ: rgba(0,0,0,0.4). */
export const DEFAULT_SCRIM = '#00000066';

/**
 * Payload `overlay` của web: {open: bool, scrim: "#rrggbbaa"}. Trả về {open, scrim};
 * scrim sai / thiếu → DEFAULT_SCRIM.
 */
export function parseOverlay(raw) {
    if (!raw || typeof raw !== 'object') {
        return null;
    }
    const scrim = isHexColor(raw.scrim) ? raw.scrim.trim().toLowerCase() : DEFAULT_SCRIM;
    return {open: raw.open === true, scrim};
}

/** Màu `base` (hex, bỏ alpha) khi phủ thêm `overlay` (hex có alpha) — dùng cho status bar. */
export function blendOver(base, overlay) {
    const h = overlay.trim().slice(1);
    const a = h.length === 8 ? parseInt(h.slice(6, 8), 16) / 255 : 1;
    const b = rgbOf(base);
    const o = rgbOf(overlay);
    return (
        '#' +
        b
            .map((c, i) =>
                Math.round(c * (1 - a) + o[i] * a)
                    .toString(16)
                    .padStart(2, '0'),
            )
            .join('')
    );
}

/**
 * Kiểm tra payload `theme` của web. Trả về {mode, v, colors} hoặc null khi không dùng được.
 * Màu sai định dạng bị bỏ (về mặc định của app), không làm hỏng cả bộ.
 */
export function parseBrandTheme(raw) {
    if (!raw || typeof raw !== 'object' || !isHexColor(raw.primary)) {
        return null;
    }
    const colors = {};
    COLOR_KEYS.forEach(key => {
        if (isHexColor(raw[key])) {
            colors[key] = raw[key].trim().toLowerCase();
        }
    });
    const v = typeof raw.v === 'number' || typeof raw.v === 'string' ? String(raw.v) : '';
    return {mode: raw.mode === 'dark' ? 'dark' : 'light', v, colors};
}

/**
 * Ghi bộ màu vừa nhận vào bảng cache {[siteKey]: {v, mode, light?, dark?}}. Trả về bảng mới,
 * hoặc null nếu không có gì thay đổi (để khỏi setState / ghi storage thừa).
 * Đổi `v` (admin đổi màu theme) thì bỏ màu của chế độ còn lại vì đã cũ.
 */
export function mergeBrandTheme(themes, siteKey, parsed) {
    if (!siteKey || !parsed) {
        return null;
    }
    const prev = (themes && themes[siteKey]) || null;
    const sameVersion = prev && prev.v === parsed.v;
    const next = sameVersion ? {...prev} : {v: parsed.v};
    next.mode = parsed.mode;
    next[parsed.mode] = parsed.colors;
    if (prev && JSON.stringify(prev) === JSON.stringify(next)) {
        return null;
    }
    // Site vừa dùng đưa lên cuối; quá MAX_SITES thì bỏ site cũ nhất.
    const rest = Object.keys(themes || {}).filter(k => k !== siteKey);
    const keep = rest.slice(Math.max(0, rest.length - (MAX_SITES - 1)));
    const out = {};
    keep.forEach(k => {
        out[k] = themes[k];
    });
    out[siteKey] = next;
    return out;
}

/**
 * Màu dùng cho các thành phần native của site `siteKey`, theo chế độ web báo gần nhất.
 * null = site chưa / không gửi màu → các thành phần dùng màu mặc định của app.
 */
export function resolveAppTheme(themes, siteKey) {
    const entry = siteKey && themes ? themes[siteKey] : null;
    if (!entry) {
        return null;
    }
    const mode = MODES.indexOf(entry.mode) !== -1 ? entry.mode : 'light';
    const c = entry[mode];
    if (!c || !c.primary) {
        return null;
    }
    // Header + status bar nền `bar`; chữ / icon trên header tính tương phản trên chính nền đó.
    // Tab đang chọn, spinner và các điểm nhấn khác vẫn dùng `primary`.
    const bar = c.bar || c.primary;
    const onBar = pickOnColor(bar);
    return {
        mode,
        primary: c.primary,
        bar,
        onBar,
        barStyle: onBar === LIGHT_TEXT ? 'light-content' : 'dark-content',
        surface: c.surface || null,
        background: c.bg || c.surface || null,
        ink: c.ink || null,
        muted: c.muted || null,
        line: c.line || null,
    };
}

export async function loadBrandThemes() {
    try {
        const raw = await getData(STORAGE_KEY);
        const parsed = raw ? JSON.parse(raw) : null;
        return parsed && typeof parsed === 'object' && !Array.isArray(parsed) ? parsed : {};
    } catch (_e) {
        return {};
    }
}

export function saveBrandThemes(themes) {
    saveData(STORAGE_KEY, JSON.stringify(themes || {}));
}
