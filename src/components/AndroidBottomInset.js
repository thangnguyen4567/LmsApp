import React, {useEffect} from 'react';
import {NativeModules, Platform, View} from 'react-native';
import {useSafeAreaInsets} from 'react-native-safe-area-context';
import {pickOnColor} from './brandTheme';

/**
 * Đáy màn hình Android khi chạy edge-to-edge (gradle.properties `edgeToEdgeEnabled`, Android 15+
 * vốn bị ép): thanh điều hướng trong suốt nên app tự lo phần dưới nó.
 *
 * - `color`: màu đang nằm dưới thanh điều hướng — nền tab bar (BottomTabBar tự đệm
 *   insets.bottom) hoặc nền site khi không có tab bar. Dùng để chọn icon / thanh vuốt
 *   sáng hay tối (SystemBarsModule.kt).
 * - `showSpacer`: không có tab bar (login, quiz, màn chào…) → vẽ dải cao insets.bottom màu
 *   `color`, vừa tô nền vừa đẩy WebView lên khỏi thanh điều hướng.
 *
 * iOS: không làm gì (giữ nguyên như trước).
 */
export default function AndroidBottomInset({color, showSpacer}) {
    const insets = useSafeAreaInsets();
    // Nền sáng → cần icon tối (pickOnColor chọn chữ tối trên nền sáng).
    const lightBackground = pickOnColor(color) !== '#ffffff';
    useEffect(() => {
        if (Platform.OS === 'android') {
            NativeModules.SystemBars?.setNavigationBarStyle(lightBackground);
        }
    }, [lightBackground]);
    if (Platform.OS !== 'android' || !showSpacer || !insets.bottom) {
        return null;
    }
    return <View style={{height: insets.bottom, backgroundColor: color}} />;
}
