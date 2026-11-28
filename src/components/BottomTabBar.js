import React, {useState, useEffect} from 'react';
import {View, Text, Pressable, Image, StyleSheet} from 'react-native';
import {useSafeAreaInsets} from 'react-native-safe-area-context';
import Icon from 'react-native-vector-icons/FontAwesome5';
import {colors, spacing, fontSizes} from '../constants';
import NAV_SVG_ICONS from '../assets/navicons';
import {SvgIcon, RemoteSvgIcon} from './NavSvgIcon';

/**
 * Bottom navbar NATIVE — thay cho thanh điều hướng vẽ trong web (.navbar-footer-applms).
 *
 * items: [{ key, label, url, match, icon, iconUrl, iconType, iconTint }]
 *   - do web (mỗi tenant) cấp qua navConfig (label đã dịch), có fallback label i18n.
 *   - iconUrl: ảnh SVG/PNG/JPG/WebP do web cấp; iconType 'svg' | 'image' (không có thì
 *     đoán theo đuôi .svg). Lỗi / chưa tải xong → SVG local theo key → FontAwesome `icon`.
 *   - iconTint: true (mặc định) tô icon theo màu active/inactive; false giữ màu gốc.
 *   - match: chuỗi HOẶC mảng chuỗi; tab active khi currentUrl chứa ít nhất 1 chuỗi.
 * currentUrl: URL hiện tại của WebView.
 * onPress(url): điều hướng WebView tới url của tab.
 * theme: màu site do web gửi (brandTheme.resolveAppTheme) — tab chọn = primary, tab
 *   khác = muted, nền = surface, viền = line; null / thiếu màu → màu mặc định của app.
 */
// Web có thể gửi sai kiểu → kiểm tra kiểu trước; phần tử không phải chuỗi / chuỗi
// rỗng bị bỏ qua (chuỗi rỗng sẽ khớp mọi URL).
function isTabActive(match, url) {
    const list = Array.isArray(match) ? match : [match];
    return list.some(
        m => typeof m === 'string' && m.length > 0 && url.indexOf(m) !== -1,
    );
}

const ICON_SIZE = 22;

// iconUrl là SVG khi web khai báo iconType 'svg', hoặc (không khai báo) đường dẫn
// kết thúc bằng .svg. Còn lại coi là ảnh bitmap (PNG/JPG/WebP).
function isSvgUrl(iconUrl, iconType) {
    if (iconType === 'svg' || iconType === 'image') {
        return iconType === 'svg';
    }
    return /\.svg$/i.test(iconUrl.split(/[?#]/)[0]);
}

// Thứ tự: iconUrl của web → SVG có sẵn trong app theo key → FontAwesome → circle.
// Mọi lớp lỗi/chưa tải xong đều rơi xuống lớp sau, tab không bao giờ trống icon.
function TabIcon({itemKey, icon, iconUrl, iconType, iconTint, tint}) {
    const [imageFailed, setImageFailed] = useState(false);
    useEffect(() => {
        setImageFailed(false);
    }, [iconUrl]);

    const fontIcon = <Icon name={icon || 'circle'} size={20} color={tint} />;
    const localXml = NAV_SVG_ICONS[itemKey];
    const fallback = localXml ? (
        <SvgIcon
            xml={localXml}
            size={ICON_SIZE}
            tint={tint}
            iconTint={iconTint}
            fallback={fontIcon}
        />
    ) : (
        fontIcon
    );

    if (!iconUrl) {
        return fallback;
    }
    if (isSvgUrl(iconUrl, iconType)) {
        return (
            <RemoteSvgIcon
                url={iconUrl}
                size={ICON_SIZE}
                tint={tint}
                iconTint={iconTint}
                fallback={fallback}
            />
        );
    }
    if (imageFailed) {
        return fallback;
    }
    return (
        <Image
            source={{uri: iconUrl, cache: 'force-cache'}}
            style={[styles.image, iconTint && {tintColor: tint}]}
            resizeMode="contain"
            onError={() => setImageFailed(true)}
        />
    );
}

export default function BottomTabBar({items, currentUrl, onPress, theme}) {
    const insets = useSafeAreaInsets();
    if (!items || items.length === 0) {
        return null;
    }
    const url = currentUrl || '';
    const activeTint = (theme && theme.primary) || colors.systemcolor;
    const inactiveTint = (theme && theme.muted) || colors.neutral600;
    return (
        <View
            style={[
                styles.bar,
                {paddingBottom: Math.max(insets.bottom, spacing.sm)},
                theme && theme.surface && {backgroundColor: theme.surface},
                theme && theme.line && {borderTopColor: theme.line},
            ]}>
            {items.map(item => {
                const active = isTabActive(item.match, url);
                const tint = active ? activeTint : inactiveTint;
                return (
                    <Pressable
                        key={item.key}
                        style={styles.tab}
                        onPress={() => onPress(item.url)}
                        accessibilityRole="button"
                        accessibilityState={{selected: active}}
                        accessibilityLabel={item.label}>
                        <TabIcon
                            itemKey={item.key}
                            icon={item.icon}
                            iconUrl={item.iconUrl}
                            iconType={item.iconType}
                            iconTint={item.iconTint !== false}
                            tint={tint}
                        />
                        <Text
                            numberOfLines={1}
                            style={[styles.label, {color: tint}, active && styles.labelActive]}>
                            {item.label}
                        </Text>
                    </Pressable>
                );
            })}
        </View>
    );
}

const styles = StyleSheet.create({
    bar: {
        flexDirection: 'row',
        backgroundColor: colors.surface,
        borderTopWidth: StyleSheet.hairlineWidth,
        borderTopColor: colors.neutral400,
        paddingTop: spacing.sm,
        paddingHorizontal: spacing.xs,
    },
    tab: {
        flex: 1,
        alignItems: 'center',
        justifyContent: 'center',
        paddingVertical: spacing.xs,
    },
    image: {
        width: ICON_SIZE,
        height: ICON_SIZE,
    },
    label: {
        marginTop: 3,
        fontSize: fontSizes.h6, // 12
    },
    labelActive: {
        fontWeight: '600',
    },
});
