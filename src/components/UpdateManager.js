import React, {useCallback, useEffect, useRef, useState} from 'react';
import {
  AppState,
  Modal,
  Pressable,
  StyleSheet,
  Text,
  View,
  ActivityIndicator,
} from 'react-native';
import {useSafeAreaInsets} from 'react-native-safe-area-context';
import {useTranslation} from 'react-i18next';
import {codePush} from '../services/codePush';
import {colors, radius, shadow, spacing} from '../constants';
import {fontWeights} from '../constants/typography';

// Kiểm tra lại khi app quay về foreground, nhưng không dày hơn mức này.
const RESUME_CHECK_INTERVAL_MS = 15 * 60 * 1000;
// Đẩy banner lên khỏi bottom tab bar (cao ~58) khi có.
const BANNER_BOTTOM_OFFSET = 72;

/**
 * Giao diện cập nhật OTA (CodePush):
 *
 * - Bản thường: tải ngầm, cài chờ (áp dụng ở lần mở app sau), rồi hiện banner
 *   "Đã có bản cập nhật mới" với [Để sau] [Cập nhật]. "Cập nhật" khởi động lại
 *   ngay; "Để sau" ẩn banner trong phiên này, bản mới tự có hiệu lực ở lần mở
 *   app kế tiếp.
 * - Bản bắt buộc (đẩy với -m): màn hình chặn có tiến độ tải, xong tự khởi động
 *   lại. Không thoát được bằng nút Back.
 *
 * Lỗi mạng / server (vd. mạng công ty chặn port 2080) thì im lặng — app vẫn
 * chạy bình thường với bản đang có. Bỏ qua ở bản debug (bundle lấy từ Metro).
 */
export default function UpdateManager() {
  const {t} = useTranslation();
  const insets = useSafeAreaInsets();
  const [bannerVisible, setBannerVisible] = useState(false);
  // null = không có bản bắt buộc; số 0..1 = đang tải bản bắt buộc.
  const [mandatoryProgress, setMandatoryProgress] = useState(null);

  const busy = useRef(false);
  const lastCheck = useRef(0);
  const dismissed = useRef(false);

  const check = useCallback(async () => {
    if (busy.current) {
      return;
    }
    busy.current = true;
    lastCheck.current = Date.now();
    try {
      // Đã tải sẵn một bản đang chờ áp dụng (từ lần kiểm tra trước) → nhắc lại.
      const pending = await codePush.getUpdateMetadata(
        codePush.UpdateState.PENDING,
      );
      if (pending) {
        if (!dismissed.current) {
          setBannerVisible(true);
        }
        return;
      }

      const remote = await codePush.checkForUpdate();
      // failedInstall: bản này từng làm app crash và đã bị rollback — bỏ qua.
      if (!remote || remote.failedInstall) {
        return;
      }

      if (remote.isMandatory) {
        setMandatoryProgress(0);
        const local = await remote.download(({receivedBytes, totalBytes}) => {
          if (totalBytes > 0) {
            setMandatoryProgress(receivedBytes / totalBytes);
          }
        });
        // IMMEDIATE: cài xong SDK tự khởi động lại app.
        await local.install(codePush.InstallMode.IMMEDIATE);
        return;
      }

      const local = await remote.download();
      await local.install(codePush.InstallMode.ON_NEXT_RESTART);
      if (!dismissed.current) {
        setBannerVisible(true);
      }
    } catch (e) {
      // Không chặn người dùng vì lỗi cập nhật.
      setMandatoryProgress(null);
      console.log('[CodePush] update check failed', e?.message || e);
    } finally {
      busy.current = false;
    }
  }, []);

  useEffect(() => {
    if (__DEV__) {
      return undefined;
    }
    check();
    const sub = AppState.addEventListener('change', state => {
      if (
        state === 'active' &&
        Date.now() - lastCheck.current > RESUME_CHECK_INTERVAL_MS
      ) {
        check();
      }
    });
    return () => sub.remove();
  }, [check]);

  const onLater = () => {
    dismissed.current = true;
    setBannerVisible(false);
  };

  const onUpdateNow = () => {
    setBannerVisible(false);
    // Chỉ khởi động lại khi thật sự có bản đang chờ.
    codePush.restartApp(true);
  };

  return (
    <>
      {bannerVisible && (
        <View
          pointerEvents="box-none"
          style={[
            styles.bannerWrap,
            {bottom: insets.bottom + BANNER_BOTTOM_OFFSET},
          ]}>
          <View style={[styles.banner, shadow.lg]}>
            <Text style={styles.bannerText} numberOfLines={2}>
              {t('update.available')}
            </Text>
            <Pressable
              onPress={onLater}
              hitSlop={8}
              style={styles.btn}
              accessibilityRole="button">
              <Text style={styles.btnLater}>{t('update.later')}</Text>
            </Pressable>
            <Pressable
              onPress={onUpdateNow}
              hitSlop={8}
              style={[styles.btn, styles.btnPrimary]}
              accessibilityRole="button">
              <Text style={styles.btnPrimaryText}>{t('update.now')}</Text>
            </Pressable>
          </View>
        </View>
      )}

      <Modal
        visible={mandatoryProgress !== null}
        transparent
        animationType="fade"
        statusBarTranslucent
        onRequestClose={() => {}}>
        <View style={styles.backdrop}>
          <View style={[styles.card, shadow.lg]}>
            <ActivityIndicator size="small" color={colors.systemcolor} />
            <Text style={styles.cardTitle}>{t('update.mandatoryTitle')}</Text>
            <View style={styles.track}>
              <View
                style={[
                  styles.fill,
                  {width: `${Math.round((mandatoryProgress || 0) * 100)}%`},
                ]}
              />
            </View>
            <Text style={styles.percent}>
              {Math.round((mandatoryProgress || 0) * 100)}%
            </Text>
            <Text style={styles.cardNote}>{t('update.mandatoryNote')}</Text>
          </View>
        </View>
      </Modal>
    </>
  );
}

const styles = StyleSheet.create({
  bannerWrap: {
    position: 'absolute',
    left: spacing.md,
    right: spacing.md,
  },
  banner: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: colors.neutral900,
    borderRadius: radius.md,
    paddingVertical: spacing.sm,
    paddingLeft: spacing.base,
    paddingRight: spacing.sm,
  },
  bannerText: {
    flex: 1,
    color: colors.white,
    fontSize: 14,
    marginRight: spacing.sm,
  },
  btn: {
    paddingVertical: spacing.sm,
    paddingHorizontal: spacing.md,
    borderRadius: radius.sm,
  },
  btnLater: {
    color: colors.neutral400,
    fontSize: 14,
  },
  btnPrimary: {
    backgroundColor: colors.white,
    marginLeft: spacing.xs,
  },
  btnPrimaryText: {
    color: colors.neutral900,
    fontSize: 14,
    fontWeight: fontWeights.semibold,
  },
  backdrop: {
    flex: 1,
    backgroundColor: colors.overlay,
    alignItems: 'center',
    justifyContent: 'center',
    padding: spacing.xl,
  },
  card: {
    width: '100%',
    maxWidth: 360,
    backgroundColor: colors.surface,
    borderRadius: radius.lg,
    padding: spacing.xl,
    alignItems: 'center',
  },
  cardTitle: {
    marginTop: spacing.md,
    fontSize: 16,
    fontWeight: fontWeights.semibold,
    color: colors.text,
  },
  track: {
    width: '100%',
    height: 6,
    borderRadius: radius.pill,
    backgroundColor: colors.neutral100,
    marginTop: spacing.base,
    overflow: 'hidden',
  },
  fill: {
    height: '100%',
    backgroundColor: colors.systemcolor,
  },
  percent: {
    marginTop: spacing.sm,
    fontSize: 13,
    color: colors.textMuted,
  },
  cardNote: {
    marginTop: spacing.xs,
    fontSize: 13,
    color: colors.textMuted,
    textAlign: 'center',
  },
});
