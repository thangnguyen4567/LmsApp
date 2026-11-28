/**
 * OTA update (CodePush) — tải bundle JS mới từ server CodePush nội bộ
 * (https://codepush.vnresource.net:2080) mà không cần nộp lại store.
 *
 * Kênh (Staging / Production) KHÔNG chọn ở đây: deployment key được gắn vào
 * bản build native —
 *   - Android: buildType `debug`/`staging` -> key Staging, `release` -> key
 *     Production (resValue trong android/app/build.gradle).
 *   - iOS: build setting CODEPUSH_DEPLOYMENT_KEY (Debug -> Staging, Release ->
 *     Production), đọc qua Info.plist.
 *
 * HOC để chế độ MANUAL: nó chỉ báo `notifyAppReady` (bundle mới chạy được,
 * không cần rollback). Việc kiểm tra / tải / cài và UI do
 * src/components/UpdateManager.js đảm nhận.
 *
 * Chỉ được đẩy OTA thay đổi JS/asset — xem docs/huong-dan-ota-codepush.md.
 */
import codePush from '@revopush/react-native-code-push';

export {codePush};

/** Bọc component gốc: báo bundle đang chạy ổn để SDK không rollback. */
export function withCodePush(RootComponent) {
  return codePush({checkFrequency: codePush.CheckFrequency.MANUAL})(
    RootComponent,
  );
}
