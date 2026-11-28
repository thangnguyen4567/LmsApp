import React, {useEffect, useRef} from 'react';
import {Animated, Pressable, StyleSheet} from 'react-native';

const FADE_MS = 200;

/**
 * Lớp tối phủ lên một thành phần native (header, bottom navbar) khi web đang mở bottom
 * sheet / hộp thoại / khung hướng dẫn (message {"overlay": {open, scrim}}), để cả màn hình
 * cùng tối như một khối. Chạm vào → onPress (app nhờ web đóng overlay).
 *
 * Luôn được gắn, chỉ đổi độ mờ: đóng thì không bắt chạm (pointerEvents none).
 */
export default function ScrimOverlay({visible, color, onPress}) {
    const opacity = useRef(new Animated.Value(visible ? 1 : 0)).current;
    useEffect(() => {
        Animated.timing(opacity, {
            toValue: visible ? 1 : 0,
            duration: FADE_MS,
            useNativeDriver: true,
        }).start();
    }, [visible, opacity]);
    return (
        <Animated.View
            pointerEvents={visible ? 'auto' : 'none'}
            style={[StyleSheet.absoluteFill, {backgroundColor: color, opacity}]}>
            <Pressable
                style={StyleSheet.absoluteFill}
                onPress={onPress}
                accessibilityRole="button"
                accessibilityLabel="close-overlay"
            />
        </Animated.View>
    );
}
