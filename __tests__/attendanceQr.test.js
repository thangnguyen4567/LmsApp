const mockRemote = {value: ''};
jest.mock('../src/services/remoteConfig', () => ({
    getRemoteAttendancePaths: jest.fn(() => mockRemote.value),
}));

const {
    DEFAULT_ATTENDANCE_PATHS,
    getAttendancePaths,
    isAttendanceUrl,
    parseAttendancePaths,
} = require('../src/components/attendanceQr');

const SITE = 'https://lms.example.com/login/index.php?applms=true';
const SUB_SITE = 'https://host.example.com/lms/my/';

beforeEach(() => {
    mockRemote.value = '';
});

describe('parseAttendancePaths', () => {
    test('tách theo dấu phẩy, bỏ khoảng trắng và phần tử trùng', () => {
        expect(parseAttendancePaths(' /mod/attendance/ , /local/x/qr.php,/mod/attendance/')).toEqual([
            '/mod/attendance/',
            '/local/x/qr.php',
        ]);
    });

    test('bỏ phần tử sai', () => {
        expect(parseAttendancePaths('/,//evil.com/,mod/x/,/a b/,/a?x=1,,/ok/')).toEqual(['/ok/']);
    });

    test('không phải chuỗi → rỗng', () => {
        expect(parseAttendancePaths(undefined)).toEqual([]);
        expect(parseAttendancePaths(null)).toEqual([]);
    });
});

describe('getAttendancePaths', () => {
    test('Remote Config rỗng → mặc định', () => {
        expect(getAttendancePaths()).toEqual(DEFAULT_ATTENDANCE_PATHS);
    });

    test('Remote Config toàn giá trị sai → mặc định', () => {
        mockRemote.value = '/, ,abc';
        expect(getAttendancePaths()).toEqual(DEFAULT_ATTENDANCE_PATHS);
    });

    test('Remote Config hợp lệ → dùng giá trị đó', () => {
        mockRemote.value = '/mod/attendance/,/local/vnrattendance/';
        expect(getAttendancePaths()).toEqual(['/mod/attendance/', '/local/vnrattendance/']);
    });
});

describe('isAttendanceUrl', () => {
    test('cùng origin + đúng đường dẫn mặc định', () => {
        expect(isAttendanceUrl('https://lms.example.com/mod/attendance/attendance.php?qrpass=1&sessid=2', SITE)).toBe(true);
    });

    test('khác origin → từ chối', () => {
        expect(isAttendanceUrl('https://evil.com/mod/attendance/attendance.php', SITE)).toBe(false);
        expect(isAttendanceUrl('http://lms.example.com/mod/attendance/attendance.php', SITE)).toBe(false);
        expect(isAttendanceUrl('https://lms.example.com:8443/mod/attendance/attendance.php', SITE)).toBe(false);
    });

    test('chuỗi điểm danh chỉ nằm trong query → từ chối', () => {
        expect(isAttendanceUrl('https://lms.example.com/my/?r=/mod/attendance/', SITE)).toBe(false);
    });

    test('site cài dưới sub-path', () => {
        expect(isAttendanceUrl('https://host.example.com/lms/mod/attendance/view.php?id=1', SUB_SITE)).toBe(true);
        expect(isAttendanceUrl('https://host.example.com/mod/attendance/view.php?id=1', SUB_SITE)).toBe(false);
    });

    test('đường dẫn không có / cuối không khớp nhầm thư mục khác', () => {
        const paths = ['/local/qr.php', '/mod/attendance'];
        expect(isAttendanceUrl('https://lms.example.com/local/qr.php?x=1', SITE, paths)).toBe(true);
        expect(isAttendanceUrl('https://lms.example.com/mod/attendance/view.php', SITE, paths)).toBe(true);
        expect(isAttendanceUrl('https://lms.example.com/mod/attendancexyz/view.php', SITE, paths)).toBe(false);
        expect(isAttendanceUrl('https://lms.example.com/local/qr.php.bak', SITE, paths)).toBe(false);
    });

    test('dùng danh sách từ Remote Config', () => {
        mockRemote.value = '/local/vnrattendance/';
        expect(isAttendanceUrl('https://lms.example.com/local/vnrattendance/scan.php', SITE)).toBe(true);
        expect(isAttendanceUrl('https://lms.example.com/mod/attendance/attendance.php', SITE)).toBe(false);
    });

    test('đầu vào hỏng → từ chối', () => {
        expect(isAttendanceUrl('không phải url', SITE)).toBe(false);
        expect(isAttendanceUrl('https://lms.example.com/mod/attendance/', '')).toBe(false);
        expect(isAttendanceUrl('ftp://lms.example.com/mod/attendance/', 'ftp://lms.example.com/')).toBe(false);
    });
});
