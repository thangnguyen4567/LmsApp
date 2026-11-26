module.exports = {
  preset: 'react-native',
  // react-native-url-polyfill phát hành dưới dạng ESM và không nằm trong danh
  // sách mặc định của preset react-native -> jest không transform, gặp `import`
  // là văng "Cannot use import statement outside a module".
  // Metro nạp .svg thành chuỗi XML (metro.svgTransformer.js); jest không đi qua
  // Metro nên map sang mock trả chuỗi svg rỗng.
  moduleNameMapper: {
    '\\.svg$': '<rootDir>/__mocks__/svgMock.js',
  },
  transformIgnorePatterns: [
    'node_modules/(?!(?:@react-native|react-native|react-native-url-polyfill)/)',
  ],
};
