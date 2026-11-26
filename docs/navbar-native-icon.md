# Bottom navbar native — Icon & cấu hình từ web

Tài liệu cho phía **web LMS**: cách gửi cấu hình bottom navbar (`navConfig`) sang app
AILearning, các icon app hỗ trợ sẵn và cách tự truyền icon bằng hình ảnh.

> Áp dụng cho **bản app có hỗ trợ `iconUrl` (ảnh + SVG) và `match` dạng mảng**. Bản app cũ chỉ hiểu
> `key` / `label` / `url` / `match` dạng chuỗi — xem [Tương thích bản app cũ](#6-tương-thích-bản-app-cũ).

Code liên quan: [src/components/BottomTabBar.js](../src/components/BottomTabBar.js),
`TAB_ICONS` / `buildTabItems` trong [src/screens/HomeView.js](../src/screens/HomeView.js).

---

## 1. Cách web gửi navConfig

Gửi qua `postMessage`. `navConfig` phải là **object**, không phải chuỗi JSON lồng bên trong.

```js
window.ReactNativeWebView.postMessage(JSON.stringify({
  navConfig: {
    items: [
      {
        key: 'dashboard',
        label: 'Trang chủ',
        url: 'https://<site>/my/',
        match: '/my/',
      },
      {
        key: 'course',
        label: 'Khóa học',
        url: 'https://<site>/local/vnrcourse/index.php',
        match: ['/course/', '/local/vnrcourse/'],
      },
      {
        key: 'certificate',
        label: 'Chứng chỉ',
        url: 'https://<site>/local/cert/index.php',
        match: '/local/cert/',
        iconUrl: '/theme/vnr/pix/nav/certificate.png?v=1',
      },
    ],
  },
}));
```

### Các trường của item

| Trường | Bắt buộc | Kiểu | Ý nghĩa |
|---|---|---|---|
| `key` | ✅ | string | Định danh tab, **không trùng nhau**. Dùng để chọn icon có sẵn (mục 2). |
| `label` | ✅ | string | Chữ hiển thị dưới icon (web dịch sẵn theo ngôn ngữ). |
| `url` | ✅ | string | Trang mở khi bấm tab. **Phải cùng origin** với site đang mở. |
| `match` | nên có | string \| string[] | Tab sáng khi URL hiện tại **chứa** ít nhất 1 chuỗi (mục 4). |
| `iconUrl` | không | string | Icon do web cấp — SVG/PNG/JPG/WebP (mục 3). Có thì ưu tiên hơn icon trong app. |
| `iconType` | không | `'svg'` \| `'image'` | Loại file của `iconUrl`. Không gửi → app đoán theo đuôi `.svg`. |
| `iconTint` | không | boolean | Mặc định `true`: app tô màu icon. `false`: giữ màu gốc. |

### Quy tắc chung

- Số tab hiển thị = số item web gửi, các tab chia đều chiều ngang. Thứ tự tab = thứ tự mảng.
- Mỗi lần gửi, app **thay toàn bộ** danh sách cũ và lưu cache cho lần mở app sau.
  Nên gửi `navConfig` trên mọi trang.
- App **bỏ qua cả danh sách và quay về 5 tab mặc định** nếu:
  - `items` rỗng (`[]`), hoặc
  - có ít nhất 1 item có `url` khác origin site đang mở.
- App **bỏ qua bản mới, giữ bản cũ** nếu `items` không phải mảng (thường do gửi
  `navConfig` dạng chuỗi JSON).
- Không ẩn được hẳn navbar bằng cách gửi danh sách rỗng.

---

## 2. Icon có sẵn theo `key`

Bộ icon: **Font Awesome 5 Free — kiểu Solid** (thư viện `react-native-vector-icons`).
Tra hình icon tại <https://fontawesome.com/v5/search?m=free&s=solid> theo cột "Icon FA5".

Web chỉ cần gửi đúng `key` (chữ thường, đúng chính tả). `key` không có trong bảng →
icon hình tròn (`circle`).

### Mặc định (5 tab gốc)

| key | Icon FA5 | Gợi ý dùng cho |
|---|---|---|
| `dashboard` | `home` | Trang chủ / Dashboard |
| `course` | `book` | Khóa học |
| `exam` | `pen` | Thi trực tuyến |
| `library` | `book-reader` | Thư viện |
| `forum` | `comments` | Diễn đàn |

### Học tập

| key | Icon FA5 | Gợi ý dùng cho |
|---|---|---|
| `mycourse` | `graduation-cap` | Khóa học của tôi |
| `learningpath` | `route` | Lộ trình học |
| `trainingplan` | `clipboard-list` | Kế hoạch đào tạo |
| `classroom` | `chalkboard-teacher` | Lớp học tập trung / offline |
| `elearning` | `laptop` | Học trực tuyến |
| `video` | `play-circle` | Video bài giảng |
| `document` | `file-alt` | Tài liệu |
| `quiz` | `tasks` | Bài kiểm tra / câu hỏi |
| `assignment` | `clipboard-check` | Bài tập |
| `survey` | `poll` | Khảo sát |
| `competency` | `lightbulb` | Năng lực / kỹ năng |

### Thành tích

| key | Icon FA5 | Gợi ý dùng cho |
|---|---|---|
| `certificate` | `certificate` | Chứng chỉ |
| `badge` | `award` | Huy hiệu |
| `grade` | `chart-bar` | Điểm / kết quả học tập |
| `report` | `chart-line` | Báo cáo |
| `leaderboard` | `trophy` | Bảng xếp hạng |
| `point` | `coins` | Điểm thưởng |

### Lịch & sự kiện

| key | Icon FA5 | Gợi ý dùng cho |
|---|---|---|
| `calendar` | `calendar-alt` | Lịch |
| `event` | `calendar-check` | Sự kiện |
| `attendance` | `user-check` | Điểm danh |
| `history` | `history` | Lịch sử học |

### Giao tiếp

| key | Icon FA5 | Gợi ý dùng cho |
|---|---|---|
| `notification` | `bell` | Thông báo |
| `message` | `comment-dots` | Tin nhắn |
| `news` | `newspaper` | Tin tức / thông báo chung |

### Cá nhân & khác

| key | Icon FA5 | Gợi ý dùng cho |
|---|---|---|
| `profile` | `user` | Hồ sơ cá nhân |
| `team` | `users` | Nhóm / phòng ban |
| `favorite` | `bookmark` | Yêu thích / đã lưu |
| `search` | `search` | Tìm kiếm |
| `shop` | `shopping-cart` | Cửa hàng |
| `help` | `question-circle` | Trợ giúp |
| `setting` | `cog` | Cài đặt |
| `more` | `ellipsis-h` | Xem thêm |

> Muốn thêm key mới vào bảng này thì phải sửa app (`TAB_ICONS`) và phát hành bản mới.
> Nếu cần đổi linh hoạt, dùng `iconUrl` (mục 3).

### Icon SVG có sẵn trong app (cho dev app)

Ngoài Font Awesome, app có thể đóng gói sẵn icon SVG riêng theo `key` — **ưu tiên hơn
Font Awesome** cùng key. Thêm icon:

1. Bỏ file vào `src/assets/navicons/`, đặt tên theo key, vd `certificate.svg`.
2. Khai báo trong [src/assets/navicons/index.js](../src/assets/navicons/index.js):
   `certificate: require('./certificate.svg'),`
3. Phát hành bản app mới.

Yêu cầu file giống SVG từ web (mục 3). Web chỉ cần gửi đúng `key`, không cần `iconUrl`.

---

## 3. Truyền icon từ web (`iconUrl`)

Dùng khi icon cần không có trong app, hoặc khách hàng hay đổi icon. **Đổi icon chỉ
cần sửa web, không cần ra bản app mới.** Hỗ trợ **SVG** và ảnh **PNG / JPG / WebP**.

```js
// SVG (khuyên dùng — nét ở mọi kích thước)
{ key: 'certificate', label: 'Chứng chỉ', url: '...', match: '...',
  iconUrl: '/theme/vnr/pix/nav/certificate.svg?v=2' }

// SVG nhưng URL không có đuôi .svg (vd Moodle image.php) → khai báo iconType
{ key: 'certificate', label: 'Chứng chỉ', url: '...', match: '...',
  iconUrl: '/theme/image.php/vnr/core/1/nav/certificate', iconType: 'svg' }

// PNG
{ key: 'certificate', label: 'Chứng chỉ', url: '...', match: '...',
  iconUrl: '/theme/vnr/pix/nav/certificate.png?v=2' }
```

### App nhận biết SVG hay ảnh

| `iconType` | Cách hiểu |
|---|---|
| `'svg'` | SVG |
| `'image'` | Ảnh PNG/JPG/WebP |
| không gửi / giá trị khác | Đường dẫn (bỏ `?…`, `#…`) kết thúc bằng `.svg` → SVG; còn lại → ảnh |

Khai báo sai loại (vd gửi SVG nhưng `iconType: 'image'`) → icon không hiện được, app
dùng icon dự phòng.

### Giá trị `iconUrl` được chấp nhận

| Dạng | Ví dụ | Kết quả |
|---|---|---|
| URL tuyệt đối http(s) | `https://cdn.example.com/icons/cert.png` | Dùng nguyên |
| Đường dẫn bắt đầu bằng `/` | `/theme/vnr/pix/nav/cert.png` | App ghép với origin site đang mở |
| Khác (`cert.png`, `//cdn...`, `data:...`, không phải chuỗi) | — | Bỏ qua, dùng icon theo `key` |

### Yêu cầu file SVG

- Thẻ gốc `<svg>` có **`viewBox` vuông**, vd `viewBox="0 0 24 24"`. Thiếu `viewBox` nhưng
  có `width`/`height` thì app tự suy ra.
- Dung lượng **≤ 100 KB**; nên tối ưu bằng SVGO / "Export SVG" của Figma.
- Hỗ trợ `fill`/`stroke` dạng attribute, `style="..."` và thẻ `<style>` + class
  (file xuất từ Illustrator/Figma). Không chạy script, không nhúng font/ảnh ngoài.
- Gradient (`url(#…)`) được giữ nguyên, không bị tô màu.

### Yêu cầu file ảnh (PNG / JPG / WebP)

- Ảnh **vuông**, **nền trong suốt**, kích thước **66×66 → 96×96 px**
  (app hiển thị 22×22, cần gấp 3 để nét trên màn hình độ phân giải cao).
- Hạn chế khoảng trắng thừa quanh hình.

### Màu icon — `iconTint`

| `iconTint` | Hành vi | Icon nên là |
|---|---|---|
| `true` (mặc định) | App tô icon: **xanh `#006400`** khi tab đang chọn, **xám** khi không | **Một màu** |
| `false` | Giữ nguyên màu gốc. Trạng thái chọn chỉ thể hiện qua màu chữ | Nhiều màu / logo |

Cách tô: ảnh PNG/JPG/WebP — mọi điểm ảnh không trong suốt bị thay bằng 1 màu. SVG — mọi
màu `fill`/`stroke` (trừ `none` và gradient) bị thay bằng màu tab; phần không khai báo
`fill` cũng lấy màu tab.

### Đổi icon & cache

- App cache icon **theo URL** (SVG lưu trong bộ nhớ app, tối đa 20 URL gần nhất; ảnh
  dùng cache ảnh của hệ điều hành). **Mỗi lần đổi icon phải đổi URL**, ví dụ tăng
  `?v=1` → `?v=2`. Giữ nguyên URL mà thay file thì máy đã tải trước đó vẫn thấy icon cũ.

### Khi icon không hiển thị được

Lỗi / không tải được (404, timeout 10 giây, mất mạng lần đầu, sai định dạng, SVG hỏng,
SVG > 100 KB…) → app dùng icon dự phòng (thứ tự dưới). **Trong lúc SVG đang tải** app cũng
hiện icon dự phòng, tải xong mới đổi. Tab không bao giờ bị trống icon.
Sau khi icon đã vào cache thì offline vẫn hiển thị được.

### Thứ tự app chọn icon

1. `iconUrl` hợp lệ và tải được → icon của web.
2. SVG có sẵn trong app theo `key` (`src/assets/navicons`).
3. Icon Font Awesome theo `key` (mục 2).
4. `key` không có trong bảng → `circle`.

---

## 4. `match` — khi nào tab sáng

App so khớp kiểu **"URL hiện tại có chứa chuỗi"** (không phải regex, không so khớp
chính xác). `match` chỉ quyết định tab sáng, không cần giống `url`.

| `match` web gửi | Kết quả |
|---|---|
| Chuỗi `'/course/'` | Sáng khi URL chứa `/course/` |
| Mảng `['/course/', '/local/vnrcourse/']` | Sáng khi URL chứa **ít nhất 1** chuỗi |
| Mảng có phần tử sai kiểu `['/course/', null, 5]` | Bỏ phần tử sai, chỉ dùng `'/course/'` |
| `''` hoặc phần tử `''` | Bỏ qua (chuỗi rỗng sẽ khớp mọi URL) |
| Thiếu / `null` / số / object | Tab không bao giờ sáng (không lỗi) |

Lưu ý:
- Chuỗi càng ngắn càng dễ khớp nhầm (vd `course/` khớp cả `/local/mycourse/...`).
- Tránh để `match` các tab trùng nhau — nhiều tab có thể sáng cùng lúc.
- Khi đổi trang của 1 tab (vd `/course/index.php` → `/local/vnrcourse/index.php`), dùng
  mảng để giữ cả trang cũ lẫn trang mới.

---

## 5. Ví dụ đầy đủ

```js
window.ReactNativeWebView.postMessage(JSON.stringify({
  navConfig: {
    items: [
      { key: 'dashboard', label: 'Trang chủ',
        url: 'https://lms.example.com/my/', match: '/my/' },
      { key: 'course', label: 'Khóa học',
        url: 'https://lms.example.com/local/vnrcourse/index.php',
        match: ['/course/', '/local/vnrcourse/'] },
      { key: 'learningpath', label: 'Lộ trình',
        url: 'https://lms.example.com/local/path/index.php',
        match: '/local/path/' },
      { key: 'certificate', label: 'Chứng chỉ',
        url: 'https://lms.example.com/local/cert/index.php',
        match: '/local/cert/',
        iconUrl: '/theme/vnr/pix/nav/certificate.svg?v=1' },
      { key: 'partner', label: 'Đối tác',
        url: 'https://lms.example.com/local/partner/index.php',
        match: '/local/partner/',
        iconUrl: 'https://lms.example.com/theme/vnr/pix/nav/partner-logo.png?v=3',
        iconTint: false },
    ],
  },
}));
```

---

## 6. Tương thích bản app cũ

Người dùng chưa cập nhật app sẽ xử lý như sau:

| Tính năng | Bản app cũ |
|---|---|
| Key mới ở mục 2 (ngoài 5 key gốc) | Hiện hình tròn `circle`, tab vẫn hoạt động |
| `iconUrl`, `iconType`, `iconTint` | Bị bỏ qua, dùng icon theo `key` |
| `match` dạng mảng | **Tab không bao giờ sáng** (mảng bị nối thành 1 chuỗi) |

Khuyến nghị: khi bản app cũ còn nhiều người dùng, có thể dùng `match` là chuỗi chung
an toàn (vd `'course/'` khớp cả `/course/` và `/local/vnrcourse/`) thay cho mảng.
