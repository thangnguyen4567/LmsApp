import React, {Component} from 'react';
import {withTranslation} from 'react-i18next';
import ContentView from "./ContentView";
import Validate from '../components/Validate';
import UIHeader from '../components/UIHeader';
import {colors} from '../constants'
import {URL,URLSearchParams} from 'react-native-url-polyfill';
import {OneSignal} from 'react-native-onesignal';
import {PERMISSIONS, request} from 'react-native-permissions';
import {saveData,getData,deleteData} from '../components/AsyncStorage';
import {deriveWwwroot, toAuthEntryUrl} from '../components/amisDeepLink';
import {isAttendanceUrl} from '../components/attendanceQr';
import {getAmisReturnUrl} from '../services/amisConfig';
import {clearAmisSession, openAmisUrl} from '../services/amisAuth';
import ActionGridModal from '../components/ActionGridModal';
import {
  StyleSheet,
  View,
  Keyboard,
  Alert,
  ActivityIndicator,
  Platform,
  StatusBar
} from 'react-native';
import {
    DEFAULT_SCRIM,
    loadBrandThemes,
    mergeBrandTheme,
    parseBrandTheme,
    parseOverlay,
    resolveAppTheme,
    saveBrandThemes,
} from '../components/brandTheme';
import ScrimOverlay from '../components/ScrimOverlay';
import AndroidBottomInset from '../components/AndroidBottomInset';
import Scanner from './Scanner';
import WelcomePlaceholder from './WelcomePlaceholder';
import BottomTabBar from '../components/BottomTabBar';

const ONESIGNAL_APP_ID = '5fedb6e7-a3d6-4767-ae98-5d17e30dc778';
let oneSignalNativeInitialized = false;

// Bottom navbar mặc định (optimistic) — hiện ngay bằng label i18n trước khi web
// gửi navConfig; sau đó navConfig từ web sẽ override label/url theo từng tenant.
const TAB_DEFS = [
    {key: 'dashboard', path: '/my/', match: '/my/', icon: 'home'},
    {key: 'course', path: '/course/index.php', match: '/course/', icon: 'book'},
    {key: 'exam', path: '/examonline.php', match: '/examonline.php', icon: 'pen'},
    {key: 'library', path: '/library.php', match: '/library.php', icon: 'book-reader'},
    {key: 'forum', path: '/local/forum/view.php', match: '/local/forum/view.php', icon: 'comments'},
];
// Icon (FontAwesome5 Free) theo `key` item navConfig web gửi sang. Web chỉ cần
// gửi đúng key; key không có trong bảng sẽ hiện 'circle'.
const TAB_ICONS = {
    // Có sẵn từ đầu
    dashboard: 'home',
    course: 'book',
    exam: 'pen',
    library: 'book-reader',
    forum: 'comments',
    // Học tập
    mycourse: 'graduation-cap', // khoá học của tôi
    learningpath: 'route', // lộ trình học
    trainingplan: 'clipboard-list', // kế hoạch đào tạo
    classroom: 'chalkboard-teacher', // lớp học tập trung / offline
    elearning: 'laptop', // học trực tuyến
    video: 'play-circle',
    document: 'file-alt', // tài liệu
    quiz: 'tasks', // bài kiểm tra / câu hỏi
    assignment: 'clipboard-check', // bài tập
    survey: 'poll', // khảo sát
    competency: 'lightbulb', // năng lực / kỹ năng
    // Thành tích
    certificate: 'certificate', // chứng chỉ
    badge: 'award', // huy hiệu
    grade: 'chart-bar', // điểm / kết quả học tập
    report: 'chart-line', // báo cáo
    leaderboard: 'trophy', // bảng xếp hạng
    point: 'coins', // điểm thưởng
    // Lịch & sự kiện
    calendar: 'calendar-alt',
    event: 'calendar-check',
    attendance: 'user-check', // điểm danh
    history: 'history', // lịch sử học
    // Giao tiếp
    notification: 'bell',
    message: 'comment-dots',
    news: 'newspaper', // tin tức / thông báo chung
    // Cá nhân & khác
    profile: 'user',
    team: 'users', // nhóm / phòng ban
    favorite: 'bookmark',
    search: 'search',
    shop: 'shopping-cart',
    help: 'question-circle',
    setting: 'cog',
    more: 'ellipsis-h',
};
const QUIZ_ATTEMPT_PATH = '/mod/quiz/attempt';
// Endpoint xác thực link LMS khi người dùng nhập tay. Trả JSON {isvalid, wwwroot}.
const APPLINK_VERIFY_PATH = '/local/module/vnr/app/applink_verify.php';
const APPLINK_VERIFY_TIMEOUT_MS = 15000;

// Giải mã base64 (hỗ trợ cả base64 URL-safe) -> chuỗi text. Tự viết bằng số học
// (không dùng bitwise / atob) để chạy ổn trên mọi JS engine và tránh cảnh báo lint.
// Trả '' nếu không phải base64 hợp lệ.
const B64_CHARS =
    'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/';
function base64ToText(input) {
    const str = String(input)
        .replace(/-/g, '+')
        .replace(/_/g, '/')
        .replace(/\s/g, '')
        .replace(/[=]+$/, '');
    let output = '';
    for (let i = 0; i < str.length; i += 4) {
        const n1 = B64_CHARS.indexOf(str.charAt(i));
        const n2 = i + 1 < str.length ? B64_CHARS.indexOf(str.charAt(i + 1)) : -1;
        const n3 = i + 2 < str.length ? B64_CHARS.indexOf(str.charAt(i + 2)) : -1;
        const n4 = i + 3 < str.length ? B64_CHARS.indexOf(str.charAt(i + 3)) : -1;
        if (n1 === -1 || n2 === -1) {
            return ''; // nhóm không đủ / ký tự ngoài bảng base64
        }
        output += String.fromCharCode((n1 * 4 + Math.floor(n2 / 16)) % 256);
        if (n3 !== -1) {
            output += String.fromCharCode(((n2 % 16) * 16 + Math.floor(n3 / 4)) % 256);
        }
        if (n3 !== -1 && n4 !== -1) {
            output += String.fromCharCode(((n3 % 4) * 64 + n4) % 256);
        }
    }
    return output;
}

class HomeView extends Component {
    constructor(props) {
        super(props);
        this.webViewRef = React.createRef();
        this.scannerRef = React.createRef();
        // tenant đang dùng + hàng đợi cho deep link tới trước khi đọc xong MMKV.
        // Để ở instance thay vì state: componentDidMount hydrate bất đồng bộ, nếu
        // dùng state thì lần setState của hydrate có thể ghi đè tenant vừa nhận.
        this._tenantId = '';
        this._tenantReady = false;
        this._pendingTenantId = '';
        this.state = {
            url: "", // url của web lms
            keyBoard: false, // bàn phím bật hay tắt
            scanQRCode: false, // bật mã QR hay ko
            scanAtt: false, // true = đang quét mã ĐIỂM DANH (chỉ nhận URL cùng site, xem attendanceQr.js)
            webTitle: "", // tiêu dề web
            session:"", // sessiong đăng nhập của web
            oneSignalId: "", // Push subscription id (dùng với include_player_ids trên backend)
            username: "",
            password: "",
            currentUrl: "",
            canGoBack: false, // WebView còn trang để quay lại hay không
            navConfig: null, // cấu hình bottom navbar do web cấp (đã dịch theo tenant)
            firstMount: false,
            isMenuOpen: false,
            storageReady: false,
            saas_userdata: "",
            welcomeInitialUrl: "",
            // Cách web báo phiên hiện tại đã đăng nhập bằng gì ('saas' = qua AMIS).
            // Chỉ sống trong phiên: mỗi lần nạp trang web sẽ gửi lại.
            authMethod: "",
            // Màu thương hiệu web gửi sang, cache theo site: {[wwwroot]: {v, mode, light, dark}}
            // (xem components/brandTheme.js). Không xoá khi đăng xuất — là màu của site, không của user.
            brandThemes: {},
            // Web đang mở bottom sheet / hộp thoại ({"overlay": {open, scrim}}) → làm tối header
            // + status bar cùng màu scrim (tab bar giữ nguyên). Chỉ sống trong trang hiện tại (onLoadStart đặt lại).
            webOverlay: {open: false, scrim: null},
        };
        this.componentDidMount = this.componentDidMount.bind(this);
        this._onOneSignalNotificationClick = this._onOneSignalNotificationClick.bind(
            this,
        );
        this._onOneSignalForegroundWillDisplay =
            this._onOneSignalForegroundWillDisplay.bind(this);
        this._onOneSignalUserOrSubscriptionChanged =
            this._onOneSignalUserOrSubscriptionChanged.bind(this);
    }

    componentWillUnmount() {
        this._keyboardShowSub?.remove();
        this._keyboardHideSub?.remove();
        OneSignal.Notifications.removeEventListener(
            'click',
            this._onOneSignalNotificationClick,
        );
        OneSignal.Notifications.removeEventListener(
            'foregroundWillDisplay',
            this._onOneSignalForegroundWillDisplay,
        );
        OneSignal.User.removeEventListener(
            'change',
            this._onOneSignalUserOrSubscriptionChanged,
        );
        OneSignal.User.pushSubscription.removeEventListener(
            'change',
            this._onOneSignalUserOrSubscriptionChanged,
        );
    }

    _onOneSignalNotificationClick(event) {
        console.log('OneSignal: notification opened:', event);
    }

    _onOneSignalForegroundWillDisplay(event) {
        event.getNotification().display();
    }

    _onOneSignalUserOrSubscriptionChanged(_event) {
        this._syncOneSignalIdToState();
    }

    async _syncOneSignalIdToState() {
        try {
            const id = await OneSignal.User.pushSubscription.getIdAsync();
            if (id) {
                this.setState({oneSignalId: id});
            }
        } catch (_e) {
            // ignore
        }
    }

    _setupOneSignal() {
        if (!oneSignalNativeInitialized) {
            OneSignal.initialize(ONESIGNAL_APP_ID);
            oneSignalNativeInitialized = true;
        }
        OneSignal.Notifications.removeEventListener(
            'click',
            this._onOneSignalNotificationClick,
        );
        OneSignal.Notifications.addEventListener(
            'click',
            this._onOneSignalNotificationClick,
        );
        OneSignal.Notifications.removeEventListener(
            'foregroundWillDisplay',
            this._onOneSignalForegroundWillDisplay,
        );
        OneSignal.Notifications.addEventListener(
            'foregroundWillDisplay',
            this._onOneSignalForegroundWillDisplay,
        );
        OneSignal.User.addEventListener(
            'change',
            this._onOneSignalUserOrSubscriptionChanged,
        );
        OneSignal.User.pushSubscription.addEventListener(
            'change',
            this._onOneSignalUserOrSubscriptionChanged,
        );
        this._requestNotificationPermission();
        this._syncOneSignalIdToState();
    }

    /**
     * Xin quyền hiện thông báo, rồi báo lên App.tsx là đã trả lời xong — tín
     * hiệu đó mở khoá cho luồng tự mở AMIS.
     *
     * ⚠️ Chỉ báo trên iOS. Android do App.tsx hỏi bằng `PermissionsAndroid` và
     * tự báo; gọi ở đây sẽ mở khoá SỚM vì lời gọi này thường trả về ngay trong
     * lúc hộp thoại kia còn đang mở.
     */
    _reportNotifPromptSettled = () => {
        if (Platform.OS === 'ios') {
            this.props.onNotificationPromptSettled?.();
        }
    };

    _requestNotificationPermission() {
        try {
            // `finally`: từ chối cũng phải mở khoá, không thì kẹt ở màn Welcome.
            OneSignal.Notifications.requestPermission(false)
                .catch(() => {})
                .finally(this._reportNotifPromptSettled);
        } catch (_e) {
            // Ném đồng bộ (OneSignal chưa sẵn sàng) — vẫn phải mở khoá.
            this._reportNotifPromptSettled();
        }
    }
    handleGoBack = () => {
        const ref = this.webViewRef.current;
        if (!ref) {
            return;
        }
        if (this.state.canGoBack) {
            ref.goBack();
            return;
        }
        // WebView không còn trang để lùi (vd trang con là điểm vào đầu tiên) → đưa về
        // Dashboard cho khỏi kẹt, thay vì bấm nút mà không có phản hồi.
        const dashboard = this.buildTabItems().find(it => it.key === 'dashboard');
        if (dashboard && dashboard.url) {
            this.handleTabPress(dashboard.url);
        }
    };
    // Quay lại app AMIS. Chỉ gọi khi đã vào từ AMIS nên AMIS chắc chắn có trên
    // máy — không cần canOpenURL, lỗi thì bỏ qua để không chặn người dùng.
    returnToAmisApp = () => {
        const url = getAmisReturnUrl();
        if (!url) {
            return;
        }
        // openAmisUrl: trên Android khoá intent vào đúng package AMIS nên không
        // rơi ra trình duyệt; iOS dùng custom scheme nên vốn đã trỏ thẳng app.
        openAmisUrl(url);
    };
    // Web báo phiên này đăng nhập bằng cách nào. Chặn setState thừa vì web gửi
    // lại sau mỗi lần điều hướng trang.
    setAuthMethod = (auth) => {
        if (!auth || auth === this.state.authMethod) {
            return;
        }
        this.setState({authMethod: auth});
        // Ghi lại ĐIỂM VÀO cho lần mở app sau, khớp với cách vừa đăng nhập.
        // Không làm bước này thì: đăng nhập bằng AMIS (lưu `auth/saas/index.php`)
        // → đăng xuất → đăng nhập tay → mở lại app vẫn nạp điểm vào SaaS, mà chỗ
        // đó không nhận username/password nên backend đẩy sang trang đăng nhập MISA.
        const entryUrl = toAuthEntryUrl(this.resolveSiteUrl(), auth);
        if (entryUrl) {
            saveData('url', entryUrl);
        }
    };
    // Nhận cấu hình navbar từ web (label đã dịch theo tenant) + cache lại
    // Mở màn quét mã ĐIỂM DANH — giống mục "Quét mã QR" trong menu 3 chấm. Dùng cho
    // cả menu lẫn web gửi {scanAttendance: true} (xem listenFromWeb trong ContentView).
    openAttendanceScanner = () => {
        this.setState({scanQRCode: true, scanAtt: true, isMenuOpen: false});
    };

    setNavConfig = (navConfig) => {
        if (!navConfig || !Array.isArray(navConfig.items)) {
            return;
        }
        this.setState({navConfig});
        saveData('navConfig', JSON.stringify(navConfig));
    };

    // Web gửi {"theme": {...}} khi nạp trang và khi đổi sáng/tối. Chỉ nhận từ trang cùng
    // origin với site đang dùng, để trang ngoài (IdP, link ngoài) không đổi được màu app.
    // Trang gửi message có cùng origin với site đang dùng không (theme, overlay).
    _isSitePage = pageUrl => {
        const siteOrigin = this._safeOrigin(deriveWwwroot(this.resolveSiteUrl()));
        return Boolean(siteOrigin) && this._safeOrigin(pageUrl) === siteOrigin;
    };

    setBrandTheme = (raw, pageUrl) => {
        if (!this._isSitePage(pageUrl)) {
            return;
        }
        const siteKey = deriveWwwroot(this.resolveSiteUrl());
        const next = mergeBrandTheme(this.state.brandThemes, siteKey, parseBrandTheme(raw));
        if (!next) {
            return;
        }
        this.setState({brandThemes: next});
        saveBrandThemes(next);
    };

    // {"overlay": {open, scrim}} từ trang cùng origin với site.
    setWebOverlay = (raw, pageUrl) => {
        if (!this._isSitePage(pageUrl)) {
            return;
        }
        const overlay = parseOverlay(raw);
        if (overlay) {
            this.setState({webOverlay: overlay});
        }
    };

    // Trang mới bắt đầu tải: overlay của trang cũ (nếu chưa kịp báo đóng) không còn nữa.
    resetWebOverlay = () => {
        if (this.state.webOverlay.open) {
            this.setState(s => ({webOverlay: {...s.webOverlay, open: false}}));
        }
    };

    // Chạm phần tối của app / nút Back Android: nhờ web đóng overlay; web đóng xong tự gửi
    // open: false.
    closeWebOverlay = () => {
        this.webViewRef.current?.injectJavaScript(
            'window.vnrAppCloseOverlay && window.vnrAppCloseOverlay(); true;',
        );
    };
    _safeOrigin = (u) => {
        try {
            return new URL(u).origin;
        } catch (_e) {
            return null;
        }
    };
    // iconUrl web gửi: nhận URL http(s) tuyệt đối hoặc đường dẫn tương đối theo site
    // (vd '/theme/x/pix/cert.png'). Giá trị khác → bỏ, tab dùng icon FontAwesome.
    _resolveIconUrl = (iconUrl, origin) => {
        if (!iconUrl || typeof iconUrl !== 'string') {
            return null;
        }
        if (/^https?:\/\//i.test(iconUrl)) {
            return iconUrl;
        }
        if (iconUrl.charAt(0) === '/' && iconUrl.charAt(1) !== '/' && origin) {
            return origin + iconUrl;
        }
        return null;
    };
    // Danh sách tab hiển thị: ưu tiên navConfig từ web (label đã dịch), nếu chưa có
    // thì dùng label i18n mặc định (optimistic) — cùng key nên khi web về không giật.
    buildTabItems = () => {
        const {t} = this.props;
        const origin = this._safeOrigin(this.state.currentUrl || this.state.url);
        const web = this.state.navConfig && this.state.navConfig.items;
        // Chỉ dùng navConfig từ web nếu URL của nó CÙNG origin với site đang mở. Tránh
        // trường hợp: đăng xuất rồi vào site khác nhưng navConfig cache của site cũ vẫn
        // còn → bấm tab bị đẩy sang link cũ (ngoài whitelist → mở trình duyệt ngoài).
        const webUsable =
            web &&
            web.length &&
            origin &&
            web.every(it => this._safeOrigin(it.url) === origin);
        if (webUsable) {
            return web.map(it => ({
                key: it.key,
                label: it.label,
                url: it.url,
                match: it.match,
                icon: TAB_ICONS[it.key] || 'circle',
                // Ảnh icon do web cấp (đổi icon không cần ra bản app). Lỗi ảnh → dùng `icon`.
                iconUrl: this._resolveIconUrl(it.iconUrl, origin),
                iconType:
                    it.iconType === 'svg' || it.iconType === 'image' ? it.iconType : null,
                iconTint: it.iconTint !== false,
            }));
        }
        return TAB_DEFS.map(d => ({
            key: d.key,
            label: t('navbar.' + d.key),
            url: origin ? origin + d.path : null,
            match: d.match,
            icon: d.icon,
        }));
    };
    handleTabPress = (targetUrl) => {
        if (!targetUrl) {
            return;
        }
        const ref = this.webViewRef.current;
        if (ref && ref.injectJavaScript) {
            ref.injectJavaScript(`
                document.getElementsByTagName('body')[0].classList.add('loading');window.location.href=${JSON.stringify(targetUrl)};true;
            `);
        }
    };
    async componentDidMount() {
        const [storedUrl, username, password, saas_userdata, navConfigRaw, storedTenantId, brandThemes] = await Promise.all([
            getData('url'),
            getData('username'),
            getData('password'),
            getData('saas_userdata'),
            getData('navConfig'),
            getData('amis_tenantid'),
            loadBrandThemes(),
        ]);
        let cachedNavConfig = null;
        if (navConfigRaw) {
            try {
                cachedNavConfig = JSON.parse(navConfigRaw);
            } catch (_e) {
                cachedNavConfig = null;
            }
        }
        const resolvedUrl = this.props.redirectUrl
            ? this.props.redirectUrl
            : storedUrl
              ? storedUrl
              : '';
        this.setState({
            url: resolvedUrl,
            username: username ?? '',
            password: password ?? '',
            saas_userdata: saas_userdata ?? '',
            navConfig: cachedNavConfig,
            brandThemes,
            firstMount: true,
            storageReady: true,
        });

        this._tenantId = storedTenantId ?? '';
        this._tenantReady = true;
        if (this._pendingTenantId) {
            const pending = this._pendingTenantId;
            this._pendingTenantId = '';
            this.applyAmisTenant(pending);
        }

        this._keyboardShowSub = Keyboard.addListener('keyboardDidShow', () => {
            this.setState({keyBoard: true});
        });
        this._keyboardHideSub = Keyboard.addListener('keyboardDidHide', () => {
            this.setState({keyBoard: false});
        });
        try {
            this._setupOneSignal();
        } catch (_e) {
            // OneSignal hỏng thì push không chạy, nhưng KHÔNG được kéo theo luồng
            // AMIS: thiếu tín hiệu này là app đứng mãi ở màn Welcome.
            this._reportNotifPromptSettled();
        }
    }

    componentDidUpdate(prevProps) {
        const tenantId = this.props.amisTenantId;
        if (!tenantId || tenantId === prevProps.amisTenantId) {
            return;
        }
        if (!this._tenantReady) {
            // Deep link tới trước khi hydrate xong -> xử lý sau, tránh so sánh
            // với tenant rỗng rồi bỏ qua bước dọn dẹp.
            this._pendingTenantId = tenantId;
            return;
        }
        this.applyAmisTenant(tenantId);
    }

    // Deep link AMIS mang tenantid khác tenant đang đăng nhập ⇒ xoá dấu vết tenant
    // cũ. Không xoá thì navConfig cũ vẫn dựng tab bar theo tenant trước (cùng
    // origin nên guard theo origin trong buildTabItems không bắt được), và
    // saas_userdata cũ có thể đăng nhập nhầm về tenant trước nếu sid lỗi.
    applyAmisTenant = tenantId => {
        if (this._tenantId === tenantId) {
            return;
        }
        if (this._tenantId) {
            deleteData('username');
            deleteData('password');
            deleteData('saas_userdata');
            deleteData('navConfig');
            this.setState({
                username: '',
                password: '',
                saas_userdata: '',
                navConfig: null,
                session: '',
                // Tenant mới thì chờ web báo lại, không giữ kết luận của tenant cũ.
                authMethod: '',
            });
        }
        this._tenantId = tenantId;
        saveData('amis_tenantid', tenantId);
    };

    // Nhập link thủ công từ màn Welcome: validate định dạng, rồi GỌI ENDPOINT XÁC
    // THỰC trên chính site người dùng nhập để chắc chắn đây là site LMS hợp lệ.
    // Endpoint trả về wwwroot (đường dẫn gốc chuẩn, đã gồm sub-path như /lms nếu có)
    // → ta dựng URL đăng nhập từ wwwroot đó. Mọi lỗi (404/500/timeout/mạng/JSON hỏng/
    // isvalid=false) đều coi là link KHÔNG hợp lệ.
    handleSubmitManualUrl = async (rawInput) => {
        const {t} = this.props;
        const raw = (rawInput || '').trim();
        // Ô nhập chấp nhận CẢ link lẫn "mã" (base64 giải ra link). Ưu tiên coi
        // là link; không phải link thì thử giải mã base64.
        let input = raw;
        if (!Validate.isUrlValid(input)) {
            const decoded = base64ToText(raw).trim();
            if (Validate.isUrlValid(decoded)) {
                input = decoded;
            }
        }
        if (!Validate.isUrlValid(input)) {
            Alert.alert(t('alert.invalidCodeTitle'), t('alert.invalidCodeMessage'));
            return false;
        }
        // Gắn endpoint xác thực vào link người dùng nhập + truyền 2 tham số endpoint
        // cần: fromapp=1 và inputlink=<link người dùng nhập>.
        const base = input.replace(/\/+$/, '');
        const verifyUrl =
            base + APPLINK_VERIFY_PATH +
            '?fromapp=1&inputlink=' + encodeURIComponent(input);

        let wwwroot = null;
        const controller = new AbortController();
        const timer = setTimeout(() => controller.abort(), APPLINK_VERIFY_TIMEOUT_MS);
        try {
            const res = await fetch(verifyUrl, {
                method: 'GET',
                headers: {Accept: 'application/json'},
                signal: controller.signal,
            });
            if (!res.ok) {
                throw new Error('status ' + res.status);
            }
            const data = await res.json();
            if (!data || data.isvalid !== true || !data.wwwroot) {
                throw new Error('invalid');
            }
            wwwroot = String(data.wwwroot);
        } catch (e) {
            Alert.alert(t('alert.invalidCodeTitle'), t('alert.invalidCodeMessage'));
            return false;
        } finally {
            clearTimeout(timer);
        }

        // wwwroot là gốc chuẩn do server trả (gồm cả sub-path nếu có) → luôn đúng.
        const loginUrl = wwwroot.replace(/\/+$/, '') + '/login/index.php?applms=true';
        this.props.onClearRedirectUrl?.();
        saveData('url', loginUrl);
        this.setState({url: loginUrl, scanQRCode: false, welcomeInitialUrl: raw});
        return true;
    }
    /**
     * URL của site LMS đang dùng cho phiên này.
     *
     * ⚠️ KHÔNG đọc thẳng `this.state.url`: luồng deep link không bao giờ ghi vào
     * nó (App.tsx chỉ set `props.redirectUrl` + lưu MMKV), nên trên máy vừa cài
     * app `state.url` là `''` suốt phiên — từng làm `new URL('')` ném
     * `Invalid URL` lúc bấm Đăng xuất.
     *
     * `currentUrl` để cuối vì nó là URL WebView đang mở, có thể đang ở domain
     * ngoài (vd trang đăng nhập MISA) — dựng URL đăng xuất từ nó sẽ trỏ sai site.
     */
    resolveSiteUrl = () =>
        this.props.redirectUrl || this.state.url || this.state.currentUrl || '';

    // Dọn mọi dấu vết đăng nhập ở máy. Tách riêng để chạy được cả khi không dựng
    // được URL đăng xuất trên web — đăng xuất cục bộ không được phụ thuộc điều đó.
    clearLocalSession = () => {
        deleteData('username');
        deleteData('password');
        deleteData('saas_userdata');
        deleteData('navConfig');
        clearAmisSession();
        this._tenantId = '';
    };

    handleLogout = () => {
        const sesskey = this.state.session;
        // wwwroot suy từ chính URL đang dùng ⇒ đúng cho site cài ở gốc domain lẫn
        // site nằm dưới sub-path bất kỳ (/lms, /daotao…), không hard-code.
        const wwwroot = deriveWwwroot(this.resolveSiteUrl());
        const cleared = {
            session: '',
            isMenuOpen: false,
            username: '',
            password: '',
            saas_userdata: '',
            navConfig: null,
            authMethod: '',
        };
        this.clearLocalSession();
        if (!wwwroot) {
            // Không suy được gốc site (URL rỗng/hỏng): bỏ bước gọi logout trên web
            // và về màn Welcome. Vẫn hơn là để app chết giữa lúc đăng xuất.
            this.props.onClearRedirectUrl?.();
            this.setState({
                ...cleared,
                url: '',
                currentUrl: '',
                webTitle: '',
                canGoBack: false,
            });
            return;
        }
        // Bắt buộc xoá redirectUrl: render ưu tiên `props.redirectUrl` hơn
        // `state.url`, không xoá thì URL đăng xuất không bao giờ được nạp và
        // phiên trên server vẫn sống.
        this.props.onClearRedirectUrl?.();
        this.setState({
            ...cleared,
            url: wwwroot + '/login/logout.php?sesskey=' + sesskey,
        });
    };

    /**
     * Nút quay về màn Welcome ở header — hiện khi đã mở site nhưng CHƯA đăng nhập (thường là ngay sau khi đăng xuất, đang đứng ở trang login).
     */
    backToWelcome = () => {
        this.props.onClearRedirectUrl?.();
        this.clearLocalSession();
        deleteData('url');
        this.setState({
            url: '',
            welcomeInitialUrl: '',
            webTitle: '',
            currentUrl: '',
            canGoBack: false,
            session: '',
            isMenuOpen: false,
            username: '',
            password: '',
            saas_userdata: '',
            navConfig: null,
            authMethod: '',
        });
    }
    render() {
        const {t} = this.props;
        // Hiện nút "Quay về AMIS" khi phiên này gắn với AMIS. Web đã báo `auth`
        // thì TIN WEB — đó là sự thật về phiên đang chạy; `props.fromAmis` (suy
        // từ tham số deep link) chỉ là phỏng đoán dùng khi chưa có tin từ web.
        // Vào bằng deep link mà `sid` hỏng rồi đăng nhập tay thì phiên là
        // 'manual', không phải AMIS — lấy `||` là nút hiện sai.
        const cameFromAmis = this.state.authMethod
            ? this.state.authMethod === 'saas'
            : Boolean(this.props.fromAmis);
        const canReturnToAmis = Boolean(cameFromAmis && getAmisReturnUrl());
        const dataMenu = [
            ...(canReturnToAmis ? [{
                icon: require('../assets/amislogo.png'),
                isImage: true,
                title: t('menu.backToAmis'),
                onPress: () => {
                    this.setState({isMenuOpen:false});
                    this.returnToAmisApp();
                },
            }] : []),
            { icon: 'qrcode', title: t('menu.scanQr'), onPress: this.openAttendanceScanner },
            { icon: 'sign-out-alt', title: t('menu.logout'), onPress: () => Alert.alert(
                t('logout.confirmTitle'),
                t('logout.confirmMessage'),
                [
                    { text: t('common.cancel'), style: 'cancel' },
                    { text: t('common.agree'), onPress: this.handleLogout },
                ]
            )
            },
        ];
        const webUrl = (this.props.redirectUrl || this.state.url || '').trim();
        const hasWebUrl = webUrl.length > 0;
        let leftIconName = null;
        if (this.state.session) {
            if (!this.state.scanQRCode && this.state.currentUrl.indexOf('/my/') === -1) {
                leftIconName = 'angle-left';
            }
        } else if (!this.state.scanQRCode && hasWebUrl) {
            leftIconName = 'home';
        }
        const isLoggedIn =
            Boolean(this.state.session) ||
            Boolean(this.state.saas_userdata) ||
            (Boolean(this.state.username) && Boolean(this.state.password));
        const onAuthPage =
            this.state.currentUrl.indexOf('/login/') > -1 ||
            this.state.currentUrl.indexOf('/auth/saas/') > -1;
        const showTabBar =
            !this.state.scanQRCode &&
            this.state.storageReady &&
            hasWebUrl &&
            isLoggedIn &&
            !onAuthPage &&
            !this.state.keyBoard &&
            this.state.currentUrl.indexOf(QUIZ_ATTEMPT_PATH) === -1;
        // Màu của site đang mở (web bản mới gửi sang); null → giữ màu mặc định của app.
        const appTheme = hasWebUrl
            ? resolveAppTheme(this.state.brandThemes, deriveWwwroot(this.resolveSiteUrl()))
            : null;
        // Màn quét QR phủ lên web → không làm tối header của màn quét.
        const overlayOpen = Boolean(
            hasWebUrl && this.state.webOverlay.open && !this.state.scanQRCode,
        );
        const scrimColor = this.state.webOverlay.scrim || DEFAULT_SCRIM;
        return (
            <View
                style={[
                    styles.container,
                    appTheme && appTheme.background && {backgroundColor: appTheme.background},
                ]}>
                {/* Status bar: icon sáng/tối theo nền header. Nền thì header tự tô (đệm insets.top):
                    iOS vốn vậy, Android chạy edge-to-edge (RN bỏ qua backgroundColor của StatusBar).
                    Không có màu site: Android để icon sáng trên header xanh #006400; iOS giữ như cũ. */}
                {(appTheme || Platform.OS === 'android') && (
                    <StatusBar
                        barStyle={appTheme ? appTheme.barStyle : 'light-content'}
                        animated
                    />
                )}
                {/* header (+ lớp tối khi web mở overlay) */}
                <View>
                    <UIHeader
                        theme={appTheme}
                        title={this.state.scanQRCode ? (this.state.scanAtt ? t('header.scanAtt') : t('header.scanQr')) : this.state.webTitle}
                        rightIconName={(this.state.session && !this.state.scanQRCode) ? 'ellipsis-v' : undefined}
                        leftIconName={leftIconName ? leftIconName : undefined}
                        onPressRightIcon={() => {
                            this.setState(s => ({ isMenuOpen: !s.isMenuOpen }));
                        }}
                        onPressLeftIcon={() => {
                            if(this.state.session) {
                                this.handleGoBack()
                            } else {
                                this.backToWelcome()
                            }
                        }}
                    />
                    <ScrimOverlay
                        visible={overlayOpen}
                        color={scrimColor}
                        onPress={this.closeWebOverlay}
                    />
                </View>
                <ActionGridModal
                    visible={
                        Boolean(
                            this.state.isMenuOpen &&
                                this.state.session &&
                                hasWebUrl &&
                                this.state.storageReady &&
                                !this.state.scanQRCode,
                        )
                    }
                    onRequestClose={() => this.setState({ isMenuOpen: false })}
                    actions={dataMenu}
                    accentColor={appTheme ? appTheme.primary : undefined}
                />
                <View style={styles.body}>
                    {!this.state.storageReady ? (
                        <View style={styles.contentLoading}>
                            <ActivityIndicator size="large" />
                        </View>
                    ) : !hasWebUrl ? (
                        <WelcomePlaceholder
                            setScanQRCode={(data) => this.setState({scanQRCode:data})}
                            onSubmitUrl={this.handleSubmitManualUrl}
                            initialUrl={this.state.welcomeInitialUrl}
                            amisShowRetry={this.props.amisShowRetry}
                            amisShowLoginButton={this.props.amisShowLoginButton}
                            amisBusy={this.props.amisBusy}
                            amisPhase={this.props.amisPhase}
                            amisError={this.props.amisError}
                            amisCanCancel={this.props.amisCanCancel}
                            onAmisLogin={this.props.onAmisLogin}
                            onCancelAmisLogin={this.props.onCancelAmisLogin}
                            onDismissAmisError={this.props.onDismissAmisError}
                        />
                    ) : (
                        <ContentView
                            oneSignalId={this.state.oneSignalId}
                            url={this.props.redirectUrl || this.state.url}
                            setTitle={(data) => this.setState({webTitle:data})}
                            setSession={(data) => this.setState({session:data})}
                            username={this.state.username}
                            password={this.state.password}
                            saas_userdata={this.state.saas_userdata}
                            webViewRef={this.webViewRef}
                            setCurrentUrl={(data) => this.setState({currentUrl:data})}
                            setCanGoBack={(data) => this.setState({canGoBack:data})}
                            setNavConfig={this.setNavConfig}
                            setBrandTheme={this.setBrandTheme}
                            setWebOverlay={this.setWebOverlay}
                            resetWebOverlay={this.resetWebOverlay}
                            overlayOpen={overlayOpen}
                            onCloseOverlay={this.closeWebOverlay}
                            accentColor={appTheme ? appTheme.primary : undefined}
                            onScanAttendance={this.openAttendanceScanner}
                            setAuthMethod={this.setAuthMethod}
                            sessKey={this.state.session}
                            setUrl={(data) => this.setState({url:data})}
                        />
                    )}
                    {this.state.scanQRCode && (
                        <View style={styles.scannerOverlay}>
                            <Scanner
                                ref={this.scannerRef}
                                isAttendance={this.state.scanAtt}
                                onPress={() => {
                                    request(PERMISSIONS.IOS.CAMERA).then(cameraStatus => {});
                                }}
                                onBack={() => {
                                    this.setState({scanQRCode:false, scanAtt:false})
                                }}
                                onScanner={e => {
                                    if (this.state.scanAtt) {
                                        // Cùng origin + pathname thuộc danh sách đường dẫn điểm danh
                                        // (Remote Config `attendance_paths`, mặc định /mod/attendance/).
                                        if (isAttendanceUrl(e.data, this.resolveSiteUrl())) {
                                            this.setState({scanQRCode:false, scanAtt:false})
                                            this.handleTabPress(e.data)
                                        } else {
                                            Alert.alert(t('alert.invalidAttTitle'), t('alert.invalidAttMessage'),[
                                                {text: t('common.tryAgain'), onPress: () =>
                                                    {
                                                        this.scannerRef.current?.reset()
                                                    }
                                                },
                                            ]);
                                        }
                                        return;
                                    }
                                    let newurl = new URL(e.data);
                                    let searchParams  = new URLSearchParams(newurl.search);
                                    if(Validate.isUrlValid(e.data) && this.state.session) {
                                        this.props.onClearRedirectUrl?.();
                                        this.setState({url:e.data,scanQRCode:false})
                                    } else if(Validate.isUrlValid(e.data) && (searchParams.get('applms') === 'true')) {
                                        this.props.onClearRedirectUrl?.();
                                        this.setState({url:e.data,scanQRCode:false})
                                        saveData('url',e.data)
                                    } else {
                                        Alert.alert(t('alert.invalidUrlTitle'), t('alert.invalidUrlMessage'),[
                                            {text: 'Trở về',onPress: () =>
                                                {
                                                    this.setState({scanQRCode:false})
                                                }
                                            },
                                        ]);
                                    }
                                }}
                            />
                        </View>
                    )}
                </View>
                {/* Tab bar KHÔNG bị làm tối khi web mở overlay (chỉ header + status bar). */}
                {showTabBar && (
                    <BottomTabBar
                        items={this.buildTabItems()}
                        currentUrl={this.state.currentUrl}
                        onPress={this.handleTabPress}
                        theme={appTheme}
                    />
                )}
                {/* Android edge-to-edge: nền + icon dưới thanh điều hướng. Có tab bar thì tab bar đã
                    tự đệm insets.bottom; bàn phím mở thì thanh điều hướng nằm dưới bàn phím. */}
                <AndroidBottomInset
                    color={
                        showTabBar
                            ? (appTheme && appTheme.surface) || colors.surface
                            : (appTheme && appTheme.background) || colors.surface
                    }
                    showSpacer={!showTabBar && !this.state.keyBoard}
                />
            </View>
        )
    }
};

const styles = StyleSheet.create({
    body: {
        flex: 1,
    },
    scannerOverlay: {
        position: 'absolute',
        top: 0,
        left: 0,
        right: 0,
        bottom: 0,
        backgroundColor: colors.surface,
    },
    contentLoading: {
        flex: 1,
        alignItems: 'center',
        justifyContent: 'center',
        backgroundColor: colors.surface,
    },
    container : {
        flex:1,
        backgroundColor: colors.surface,
        color: colors.black,
    },
    header : {
        flex:0.15,
        padding: 10,
        backgroundColor:colors.systemcolor,
        flexDirection: 'row',
        flexWrap: 'wrap',
        justifyContent:'space-between',
    },
    logo: {
        width: '100%',
        height: 150,
        resizeMode: 'contain',
    },
    input : {
        height: 40, 
        borderColor: "blue", 
        borderBottomWidth: 1,
        marginBottom: 10,
        padding: 10,
        color: 'black'
    },
    loading: {
        position: 'absolute',
        left: 0,
        right: 0,
        top: 0,
        bottom: 0,
        alignItems: 'center',
        justifyContent: 'center'
    },
    baseText: {
        fontFamily: 'Cochin',
        color: 'black'
    },
    headerText: {
        fontFamily: 'Cochin',
        color:'white',
        fontWeight: 'bold',
        fontSize: 20
    },
    button: {
        borderRadius: 5,
        padding:15,
        zIndex:100,
        backgroundColor:colors.systemcolor
    },
    buttonText: {
        color: '#fff',
        textAlign: 'center'
    }
});

export default withTranslation()(HomeView);