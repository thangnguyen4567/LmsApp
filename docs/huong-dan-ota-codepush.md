# Hướng dẫn OTA update (CodePush) cho AILearning

Đẩy bản JS mới xuống app đã cài mà **không cần nộp lại store**.

- SDK: `@revopush/react-native-code-push` 2.6.3 (fork MIT của `microsoft/react-native-code-push`, hỗ trợ New Architecture, RN 0.83+).
- Server: CodePush nội bộ `https://codepush.vnresource.net:2080/` (do team app chính vận hành). Bundle tải từ `https://codepush.vnresource.net:20000`.
- Cấu hình phía app: [src/services/codePush.js](../src/services/codePush.js).

## Khi nào được OTA, khi nào phải nộp store

| Được đẩy OTA | Bắt buộc nộp store |
|---|---|
| Sửa code JS/TS trong `App.tsx`, `src/` | Thêm/nâng package có code native (có thư mục `android/` hoặc `ios/`, cần `pod install`) |
| Đổi chuỗi, màu, style, ảnh trong JS | Sửa `android/`, `ios/` (Kotlin, Swift, `build.gradle`, `Info.plist`, `Podfile`…) |
| Thêm package **thuần JS** | Đổi quyền, icon, splash, tên app, version native |
| | Nâng React Native |

Nghi ngờ thì coi là phải nộp store. Bundle JS gọi tới native module mà bản cài không có thì app sẽ crash; CodePush tự rollback, nhưng người dùng vẫn gặp crash một lần.

## Kênh Staging / Production

| App trên server | Deployment | Key | Dùng trong bản build |
|---|---|---|---|
| AILearning_Android | Staging | `4JpeAJOFMapbymjk8vgLBzL2B_4vNyIbHTW3-l` | `debug`, `staging` |
| AILearning_Android | Production | `_LPxp6p0ve2DqLcODSANRTE-ExQONyIbHTW3-l` | `release` (bản lên Play Store) |
| AILearning_IOS | Staging | `qiUweLysiXxb5Hn7AjgI6z7Bfll8NyIbHTW3-l` | cấu hình Debug |
| AILearning_IOS | Production | `SP2ApUMB4-4UMYECoLx5IG4nfE__NyIbHTW3-l` | cấu hình Release (bản lên App Store) |

Deployment key không phải bí mật: nó vốn nằm trong app. Chỉ access key/tài khoản CLI dùng để đẩy bản mới là bí mật, **không commit**.

Key được cấu hình ở:
- Android: `android/gradle.properties` (`CODEPUSH_KEY_STAGING`, `CODEPUSH_KEY_PRODUCTION`) → `resValue` trong `android/app/build.gradle`.
- iOS: build setting `CODEPUSH_DEPLOYMENT_KEY` của target LMS (Debug/Release) trong `project.pbxproj` → `Info.plist`.

### Bản build để QC thử kênh Staging

- **Android:** buildType `staging` = bản release (bundle Hermes, ký như release) nhưng nghe kênh Staging. Cùng applicationId nên cài đè lên bản store trên máy test.
  ```bash
  npm run android:staging       # chạy trên máy đang cắm
  npm run android:apk:staging   # -> android/app/build/outputs/apk/staging/
  ```
- **iOS:** chưa có cấu hình build Staging riêng. Muốn bản release nghe kênh Staging (TestFlight/Ad Hoc), đổi tạm `CODEPUSH_DEPLOYMENT_KEY` của cấu hình Release sang key Staging, hoặc truyền khi archive: `xcodebuild ... CODEPUSH_DEPLOYMENT_KEY=<key Staging>`. Nhớ trả lại key Production trước khi archive bản nộp App Store.

## App xử lý update thế nào

Logic nằm ở [src/components/UpdateManager.js](../src/components/UpdateManager.js); bản debug bỏ qua vì bundle lấy từ Metro.

- Kiểm tra update khi mở app, và khi quay lại từ nền (cách lần kiểm tra trước ≥ 15 phút).
- **Bản thường:** tải ngầm và cài ở trạng thái chờ, rồi hiện banner nổi phía trên thanh tab: "Đã có bản cập nhật mới" với hai nút **[Để sau] [Cập nhật]**.
  - "Cập nhật" khởi động lại ngay để áp dụng.
  - "Để sau" ẩn banner trong phiên đó. Bản mới vẫn tự có hiệu lực ở lần mở app kế tiếp.
  - App không bao giờ tự restart giữa phiên khi người dùng chưa đồng ý, vì app là WebView và restart sẽ mất trang/bài làm đang dở.
- **Bản bắt buộc (`-m`):** hiện màn hình chặn "Đang cập nhật ứng dụng" kèm thanh tiến độ. Tải xong app tự khởi động lại. Nút Back không thoát được màn này. Chỉ dùng cho bản sửa lỗi nghiêm trọng.
- Lỗi mạng/server (ví dụ mạng công ty chặn port 2080): im lặng, app chạy tiếp với bản đang có.
- Bản mới bị crash ngay khi khởi động (chưa kịp báo "ready") thì lần mở sau SDK tự rollback về bản trước, và không tải lại bản đó nữa (`failedInstall`).
- Chữ trên banner/màn hình nằm trong `src/i18n/resources/{vi,en}.json`, mục `update`.

## Version đích (rất quan trọng)

Mỗi bản OTA chỉ được gửi tới bản cài có **version native** khớp:

| Nền tảng | Lấy từ | Giá trị hiện tại |
|---|---|---|
| Android | `versionName` trong `android/app/build.gradle` | `3.3.2` |
| iOS | `MARKETING_VERSION` (CFBundleShortVersionString) trong `project.pbxproj` | `25.0` |

iOS đang để marketing version `25.0` và build `3.3.2` (ngược với Android), nên khi đẩy bản cho iOS phải nhắm `25.0`, không phải `3.3.2`. Có thể nhắm nhiều bản bằng khoảng semver, ví dụ `-t "~3.3.0"`.

## Cài CLI (một lần mỗi máy)

CLI là `code-push-standalone`, build từ source `microsoft/code-push-server` (theo tài liệu Confluence "Setup CodePush Server và CodePush CLI", space SED). Dùng Node 22 (yêu cầu của project).

```bash
git clone https://github.com/microsoft/code-push-server.git D:\CodePush   # nếu chưa có
cd D:\CodePush\cli
npm install && npm run build && npm install -g
code-push-standalone login https://codepush.vnresource.net:2080/          # dán access key khi được hỏi
code-push-standalone app ls                                                # phải thấy AILearning_Android / AILearning_IOS
```

Báo "already logged in" mà `whoami` báo phiên hết hạn thì chạy `code-push-standalone logout` rồi login lại.

⚠ Tài khoản CLI hiện là tài khoản chung `vnr.developer.hrm`, thấy và đẩy được vào app của **mọi** dự án HRM. **Không** gõ tay `code-push-standalone release…`; luôn dùng script bên dưới, vì script đã khoá cứng tên app AILearning.

## Đẩy bản: dùng `npm run codepush`

Script [scripts/codepush-release.js](../scripts/codepush-release.js) không dùng `release-react` của CLI vì hai lý do. Thứ nhất, CLI không nhận ra Hermes ở RN 0.84 nên sẽ đẩy JS thường. Thứ hai, có thêm `--useHermes` thì CLI lại tìm hermesc ở chỗ cũ. Script tự bundle, biên dịch bằng đúng `node_modules/hermes-compiler` như gradle, kiểm tra ra Hermes bytecode, rồi gọi `code-push-standalone release`. Version đích tự đọc từ project (Android `versionName`, iOS `MARKETING_VERSION`), mô tả tự gắn commit git.

```bash
# Build thử, không đẩy (xem kích thước / bytecode version)
npm run codepush -- android --dry-run

# 1. Đẩy lên Staging (mặc định)
npm run codepush -- android --description "Sửa chữ nút Đăng nhập"
npm run codepush -- ios     --description "Sửa chữ nút Đăng nhập"

# 2. QC cài bản build staging, mở app 2 lần (lần 1 tải, lần 2 áp dụng), xác nhận

# 3. Promote NGUYÊN bản đã QC sang Production (hỏi gõ "yes")
npm run codepush -- promote android --rollout 20
npm run codepush -- promote ios

# Xem lịch sử / quay lại bản trước
npm run codepush -- history android -d Production
npm run codepush -- rollback android -d Production
```

Tuỳ chọn: `-d Staging|Production`, `-m` (bắt buộc), `--rollout 1-100`, `-t <version|range>` (đè version đích), `-y` (bỏ hỏi xác nhận), `--dry-run`.

Tắt một bản lỗi mà không rollback: `code-push-standalone patch AILearning_Android Production --label vN --disabled true`.

Lưu ý khi dùng (rút ra từ lần test đầu ngày 28/11/2026):
- `rollback` (và các lệnh xoá) được CLI hỏi thêm `Are you sure? (y/N)`: gõ `y`. Với Production, script đã hỏi `yes` trước đó.
- **Bản do rollback tạo ra luôn là bản thường**, kể cả khi bản bị thay là bản bắt buộc. Người dùng chỉ thấy banner, không bị ép cập nhật. Rollback vì lỗi nghiêm trọng thì biến bản đó thành bắt buộc: `code-push-standalone patch AILearning_Android Production --label <label bản rollback> -m true`.
- **`rollback` chép nguyên bản liền trước, kể cả version đích của bản đó.** Nếu bản trước nhắm version native cũ (ví dụ 25.0) mà máy đang chạy 25.1, máy sẽ không nhận bản rollback. Khi đó không dùng `rollback`: sửa code về như cũ rồi đẩy bản mới nhắm đúng version (`-t 25.1.0`). Lệnh `rollback` cũng báo lỗi khi deployment mới có đúng một bản.
- CLI bắt version đích đủ 3 số (iOS `25.0` → `25.0.0`). Script tự bù `.0`; khi tự gõ `-t` cũng phải ghi đủ, ví dụ `-t 25.1.0`.
- Cột "Install Metrics" trên server hiện không ghi nhận lượt cài, dù app đã báo `update success`. Nhiều khả năng server chưa bật phần thống kê (bản Microsoft cần Redis). Việc phát bản không bị ảnh hưởng.
- Build bản staging trong Git Bash: `npm run android:staging` báo không tìm thấy `gradlew.bat`, dùng `cd android && ./gradlew.bat installStaging`. Trong cmd/PowerShell thì chạy bình thường.
- Bản `staging` ký bằng upload key, khác bản debug. Máy đang cài bản debug phải `adb uninstall com.vnresourceelmspro` trước, và mất dữ liệu app.

## Lưu ý vận hành

- Server dùng port 2080/20000. Mạng công ty khách chỉ mở 80/443 thì máy trong mạng đó không nhận được update, nhưng app vẫn chạy bình thường với bản đang có.
- Đẩy bản Production nên dùng rollout dần (`-r 20`, rồi tăng) nếu CLI/server hỗ trợ.
- Mỗi lần nộp store bản native mới, đẩy OTA cho version mới đó. Bản OTA của version cũ không tự áp lên version mới.
- Tối thiểu iOS 15.5 (pod CodePush yêu cầu), trước đây là 15.1.
