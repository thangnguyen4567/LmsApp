import React, {useEffect, useMemo, useState} from 'react';
import {SvgCss} from 'react-native-svg/css';
import {loadSvg, peekSvg} from './navSvgCache';

/**
 * Hiển thị icon SVG (chuỗi XML) cho bottom navbar — dùng chung cho SVG có sẵn trong
 * app (src/assets/navicons) và SVG tải từ iconUrl của web.
 *
 * Dùng SvgCss (không phải SvgXml) để đọc được cả SVG xuất từ Illustrator/Figma có
 * thẻ <style> + class. SVG hỏng → render `fallback` (icon FontAwesome).
 */

const noop = () => {};

// Đổi mọi màu fill/stroke (attribute, style="", <style>) thành currentColor để app
// tô màu active/inactive như icon font. Giữ nguyên `none` và gradient `url(#...)`.
export const tintSvg = xml =>
    xml
        .replace(
            /(\s(?:fill|stroke))\s*=\s*(["'])(?!\s*none\s*\2)(?!\s*url\()[^"']*\2/gi,
            '$1="currentColor"',
        )
        .replace(
            /((?:^|[\s;{"'])(?:fill|stroke))\s*:\s*(?!none\b)(?!url\()[^;"'}<]+/gi,
            '$1:currentColor',
        );

// App ép width/height = SIZE; SVG thiếu viewBox nhưng có width/height thì thêm
// viewBox từ đó, nếu không hình sẽ bị cắt thay vì co lại.
const ensureViewBox = xml => {
    const root = xml.match(/<svg\b[^>]*>/i);
    if (!root || /\sviewBox\s*=/i.test(root[0])) {
        return xml;
    }
    const w = root[0].match(/\swidth\s*=\s*["']\s*([\d.]+)/i);
    const h = root[0].match(/\sheight\s*=\s*["']\s*([\d.]+)/i);
    if (!w || !h) {
        return xml;
    }
    const withViewBox = root[0].replace(
        /^<svg\b/i,
        `<svg viewBox="0 0 ${w[1]} ${h[1]}"`,
    );
    return xml.replace(root[0], withViewBox);
};

export function SvgIcon({xml, size, tint, iconTint, fallback}) {
    const source = useMemo(() => {
        if (typeof xml !== 'string' || xml.indexOf('<svg') === -1) {
            return null;
        }
        const fixed = ensureViewBox(xml);
        return iconTint ? tintSvg(fixed) : fixed;
    }, [xml, iconTint]);
    if (!source) {
        return fallback;
    }
    return (
        <SvgCss
            xml={source}
            width={size}
            height={size}
            color={tint}
            {...(iconTint ? {fill: tint} : null)}
            fallback={fallback}
            onError={noop}
        />
    );
}

// SVG từ iconUrl: có trong cache bộ nhớ thì vẽ ngay; chưa có thì hiện `fallback`
// trong lúc tải, tải lỗi thì giữ luôn `fallback`.
export function RemoteSvgIcon({url, size, tint, iconTint, fallback}) {
    const [xml, setXml] = useState(() => peekSvg(url));
    useEffect(() => {
        let alive = true;
        setXml(peekSvg(url));
        loadSvg(url).then(result => {
            if (alive) {
                setXml(result);
            }
        });
        return () => {
            alive = false;
        };
    }, [url]);
    if (!xml) {
        return fallback;
    }
    return (
        <SvgIcon
            xml={xml}
            size={size}
            tint={tint}
            iconTint={iconTint}
            fallback={fallback}
        />
    );
}
