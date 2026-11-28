jest.mock('../src/components/AsyncStorage', () => ({
    getData: jest.fn(),
    saveData: jest.fn(),
}));

const {getData, saveData} = require('../src/components/AsyncStorage');
const {
    DEFAULT_SCRIM,
    blendOver,
    parseOverlay,
    contrastRatio,
    isHexColor,
    loadBrandThemes,
    mergeBrandTheme,
    parseBrandTheme,
    pickOnColor,
    resolveAppTheme,
    saveBrandThemes,
} = require('../src/components/brandTheme');

const SITE = 'https://lms.example.com';

describe('isHexColor', () => {
    test('nhận #rgb, #rrggbb, #rrggbbaa', () => {
        expect(isHexColor('#fff')).toBe(true);
        expect(isHexColor('#076382')).toBe(true);
        expect(isHexColor('#1c2330a3')).toBe(true);
    });

    test('từ chối giá trị CSS chưa tính và chuỗi lạ', () => {
        expect(isHexColor('var(--rc-primary)')).toBe(false);
        expect(isHexColor('rgb(0, 0, 0)')).toBe(false);
        expect(isHexColor('#12345')).toBe(false);
        expect(isHexColor('#00000000')).toBe(false);
        expect(isHexColor(undefined)).toBe(false);
    });
});

describe('tương phản', () => {
    test('trắng trên đen là 21:1', () => {
        expect(contrastRatio('#ffffff', '#000000')).toBeCloseTo(21, 5);
    });

    test('nền đậm → chữ trắng, nền sáng → chữ tối', () => {
        expect(pickOnColor('#006400')).toBe('#ffffff');
        expect(pickOnColor('#076382')).toBe('#ffffff');
        expect(pickOnColor('#f2c14e')).toBe('#111111');
        expect(pickOnColor('#7b96ff')).toBe('#111111');
        // primary dark thực tế của site 503
        expect(pickOnColor('#699bff')).toBe('#111111');
    });
});

describe('parseBrandTheme', () => {
    test('thiếu primary hợp lệ → null', () => {
        expect(parseBrandTheme(null)).toBeNull();
        expect(parseBrandTheme({mode: 'dark'})).toBeNull();
        expect(parseBrandTheme({primary: 'var(--bs-primary)'})).toBeNull();
    });

    test('giữ màu hợp lệ, bỏ màu sai và key lạ', () => {
        expect(
            parseBrandTheme({
                v: 123,
                mode: 'dark',
                primary: ' #7B96FF ',
                surface: '#161e31',
                muted: 'color-mix(in srgb, red, blue)',
                evil: '#000',
            }),
        ).toEqual({mode: 'dark', v: '123', colors: {primary: '#7b96ff', surface: '#161e31'}});
    });

    test('mode lạ → light', () => {
        expect(parseBrandTheme({primary: '#076382', mode: 'x'}).mode).toBe('light');
    });
});

describe('mergeBrandTheme', () => {
    const light = parseBrandTheme({v: 1, mode: 'light', primary: '#076382'});
    const dark = parseBrandTheme({v: 1, mode: 'dark', primary: '#7b96ff'});

    test('giữ cả 2 chế độ cùng version, mode theo lần gửi mới nhất', () => {
        const a = mergeBrandTheme({}, SITE, light);
        const b = mergeBrandTheme(a, SITE, dark);
        expect(b[SITE]).toEqual({
            v: '1',
            mode: 'dark',
            light: {primary: '#076382'},
            dark: {primary: '#7b96ff'},
        });
    });

    test('không đổi gì → null', () => {
        const a = mergeBrandTheme({}, SITE, light);
        expect(mergeBrandTheme(a, SITE, light)).toBeNull();
    });

    test('đổi version → bỏ màu cũ của chế độ còn lại', () => {
        const a = mergeBrandTheme(mergeBrandTheme({}, SITE, light), SITE, dark);
        const b = mergeBrandTheme(a, SITE, parseBrandTheme({v: 2, mode: 'light', primary: '#aa0000'}));
        expect(b[SITE]).toEqual({v: '2', mode: 'light', light: {primary: '#aa0000'}});
    });

    test('giữ tối đa 10 site, bỏ site cũ nhất', () => {
        let themes = {};
        for (let i = 0; i < 12; i++) {
            themes = mergeBrandTheme(themes, 'https://s' + i + '.vn', light);
        }
        const keys = Object.keys(themes);
        expect(keys).toHaveLength(10);
        expect(keys[0]).toBe('https://s2.vn');
        expect(keys[9]).toBe('https://s11.vn');
    });

    test('thiếu site hoặc payload sai → null', () => {
        expect(mergeBrandTheme({}, '', light)).toBeNull();
        expect(mergeBrandTheme({}, SITE, null)).toBeNull();
    });
});

describe('resolveAppTheme', () => {
    test('site chưa có màu → null (giữ mặc định)', () => {
        expect(resolveAppTheme({}, SITE)).toBeNull();
        expect(resolveAppTheme({}, '')).toBeNull();
    });

    test('lấy màu theo chế độ gần nhất + tự tính màu chữ', () => {
        const themes = mergeBrandTheme(
            {},
            SITE,
            parseBrandTheme({
                v: 1,
                mode: 'dark',
                primary: '#7b96ff',
                surface: '#161e31',
                bg: '#0f1524',
                muted: '#e6eaf3b8',
                line: '#e6eaf31c',
            }),
        );
        expect(resolveAppTheme(themes, SITE)).toEqual({
            mode: 'dark',
            primary: '#7b96ff',
            bar: '#7b96ff',
            onBar: '#111111',
            barStyle: 'dark-content',
            surface: '#161e31',
            background: '#0f1524',
            ink: null,
            muted: '#e6eaf3b8',
            line: '#e6eaf31c',
        });
    });

    test('có bar: header dùng bar + chữ tính trên bar, điểm nhấn vẫn là primary', () => {
        const themes = mergeBrandTheme(
            {},
            SITE,
            parseBrandTheme({v: 1795787215, mode: 'dark', bar: '#293c63', primary: '#699bff'}),
        );
        const theme = resolveAppTheme(themes, SITE);
        expect(theme.bar).toBe('#293c63');
        expect(theme.onBar).toBe('#ffffff');
        expect(theme.barStyle).toBe('light-content');
        expect(theme.primary).toBe('#699bff');
    });

    test('bar sai định dạng → dùng primary', () => {
        const themes = mergeBrandTheme(
            {},
            SITE,
            parseBrandTheme({mode: 'light', bar: 'var(--x)', primary: '#076382'}),
        );
        expect(resolveAppTheme(themes, SITE).bar).toBe('#076382');
    });

    test('chế độ hiện tại chưa có màu → null', () => {
        const themes = {[SITE]: {v: '1', mode: 'dark', light: {primary: '#076382'}}};
        expect(resolveAppTheme(themes, SITE)).toBeNull();
    });
});

describe('storage', () => {
    test('đọc cache hỏng → {}', async () => {
        getData.mockResolvedValueOnce('{hỏng');
        await expect(loadBrandThemes()).resolves.toEqual({});
        getData.mockResolvedValueOnce(null);
        await expect(loadBrandThemes()).resolves.toEqual({});
    });

    test('ghi JSON', () => {
        saveBrandThemes({[SITE]: {v: '1'}});
        expect(saveData).toHaveBeenCalledWith('brandTheme', JSON.stringify({[SITE]: {v: '1'}}));
    });
});

describe('overlay', () => {
    test('payload hợp lệ', () => {
        expect(parseOverlay({open: true, scrim: '#0B102099'})).toEqual({open: true, scrim: '#0b102099'});
        expect(parseOverlay({open: false, scrim: '#0b102099'})).toEqual({open: false, scrim: '#0b102099'});
    });

    test('scrim thiếu / sai → rgba(0,0,0,0.4); open không phải true → đóng', () => {
        expect(parseOverlay({open: true})).toEqual({open: true, scrim: DEFAULT_SCRIM});
        expect(parseOverlay({open: 'yes', scrim: 'rgba(0,0,0,.4)'})).toEqual({open: false, scrim: DEFAULT_SCRIM});
        expect(parseOverlay(null)).toBeNull();
        expect(parseOverlay(true)).toBeNull();
    });

    test('blendOver: pha màu status bar dưới lớp tối', () => {
        expect(blendOver('#ffffff', '#00000080')).toBe('#7f7f7f');
        expect(blendOver('#293c63', '#00000000')).toBe('#293c63');
        expect(blendOver('#293c63', '#000000')).toBe('#000000');
        expect(blendOver('#076382', DEFAULT_SCRIM)).toBe('#043b4e');
    });
});
