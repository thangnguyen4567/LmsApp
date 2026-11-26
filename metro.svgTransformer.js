/**
 * Babel transformer cho Metro: file `.svg` được nạp thành CHUỖI XML thô
 * (`require('./x.svg')` → '<svg ...>...</svg>').
 *
 * Không dùng react-native-svg-transformer (biến svg thành component) vì app cần
 * xử lý icon local và icon tải từ web theo CÙNG một đường: chuỗi XML → đổi màu
 * (tint) → <SvgCss xml>. Xem src/components/NavSvgIcon.js.
 *
 * File khác `.svg` đi qua transformer mặc định của React Native như cũ.
 */
const upstream = require('@react-native/metro-babel-transformer');

module.exports = {
  ...upstream,
  transform(props) {
    if (props.filename.endsWith('.svg')) {
      return upstream.transform({
        ...props,
        src: 'module.exports = ' + JSON.stringify(props.src) + ';',
      });
    }
    return upstream.transform(props);
  },
};
