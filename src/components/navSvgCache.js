import {getData, saveData} from './AsyncStorage';

/**
 * Tải + cache SVG icon navbar do web cấp (iconUrl). Cache theo URL, giữ vĩnh viễn
 * (web đổi icon thì đổi URL, vd ?v=2) → mở app offline vẫn có icon.
 *
 * Lưu 1 key duy nhất trong storage: {order: [url...], map: {url: xml}}, tối đa
 * MAX_ENTRIES URL (bỏ URL cũ nhất) để không phình theo số lần web đổi icon.
 */
const STORAGE_KEY = 'navIconSvgCache';
const MAX_ENTRIES = 20;
const MAX_BYTES = 100 * 1024;
const FETCH_TIMEOUT_MS = 10000;

let store = null; // {order, map} đã nạp từ storage
let storeLoading = null;
const inflight = new Map(); // url -> Promise<string|null>

const loadStore = () => {
    if (store) {
        return Promise.resolve(store);
    }
    if (!storeLoading) {
        storeLoading = getData(STORAGE_KEY)
            .then(raw => {
                const parsed = raw ? JSON.parse(raw) : null;
                store =
                    parsed && Array.isArray(parsed.order) && parsed.map
                        ? parsed
                        : {order: [], map: {}};
                return store;
            })
            .catch(() => {
                store = {order: [], map: {}};
                return store;
            });
    }
    return storeLoading;
};

const remember = (s, url, xml) => {
    s.order = s.order.filter(u => u !== url).concat(url);
    s.map[url] = xml;
    while (s.order.length > MAX_ENTRIES) {
        delete s.map[s.order.shift()];
    }
    saveData(STORAGE_KEY, JSON.stringify(s));
};

const fetchSvg = async url => {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), FETCH_TIMEOUT_MS);
    try {
        const res = await fetch(url, {signal: controller.signal});
        if (!res.ok) {
            return null;
        }
        const text = await res.text();
        if (text.length > MAX_BYTES || text.indexOf('<svg') === -1) {
            return null;
        }
        return text;
    } catch (_e) {
        return null;
    } finally {
        clearTimeout(timer);
    }
};

/** Đồng bộ: XML đã có trong bộ nhớ (để render ngay không nháy), chưa có → null. */
export const peekSvg = url => (store && store.map[url]) || null;

/** XML của url (cache trước, không có mới tải). Lỗi / không phải SVG → null. */
export const loadSvg = url => {
    if (inflight.has(url)) {
        return inflight.get(url);
    }
    const p = loadStore()
        .then(async s => {
            if (s.map[url]) {
                return s.map[url];
            }
            const xml = await fetchSvg(url);
            if (xml) {
                remember(s, url, xml);
            }
            return xml;
        })
        .finally(() => inflight.delete(url));
    inflight.set(url, p);
    return p;
};
