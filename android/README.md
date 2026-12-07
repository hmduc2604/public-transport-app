# HanoiGo – Ứng dụng Android cho khách hàng

App Android (Kotlin + Jetpack Compose) cho **người dùng / khách hàng** của HanoiGo. App gọi thẳng API backend đang có (`/api/v1`), nên dùng chung tài khoản, vé, đơn hàng và lịch sử với trang web. Phần quản trị vẫn dùng trên web.

## Chức năng

| Màn hình | Nội dung |
|---|---|
| Trang chủ | Ô "Bạn muốn đi đâu?", lối tắt (Chỉ đường, **Lịch trình**, Mua vé, Trợ lý AI), gợi ý **Dành cho bạn**: nhập sở thích hoặc chọn chip (lịch sử, kiến trúc Pháp, chụp ảnh, tâm linh – chùa chiền...), nút **Gần tôi** ưu tiên điểm gần vị trí GPS; AI chọn và giải thích lý do (cá nhân hóa khi đăng nhập). Địa điểm nổi bật |
| Chỉ đường | Chọn điểm đi / đến: **vị trí GPS**, địa điểm, trạm / ga (tìm không dấu), **số nhà** (OpenStreetMap) hoặc **chọn trên bản đồ** (kéo bản đồ cho ghim nằm đúng chỗ, app tự đọc tên đường gần nhất). 4 tiêu chí: nhanh nhất, rẻ nhất, ít đi bộ, ít chuyển tuyến; chọn giờ khởi hành. Kết quả: tối đa 3 phương án, **bản đồ OSM** vẽ từng chặng theo màu phương tiện, các bước kèm giờ (giờ lên xe đã cộng thời gian chờ), số trạm, chuyến tiếp theo. Lưu chuyến đi, mua vé cho lộ trình |
| Kiểm tra lịch trình | Giống trang Lịch trình trên web. Nhập **viết tự do** (AI đọc thành danh sách điểm) hoặc **chọn từng điểm** (tối đa 10: địa điểm, trạm, số nhà, điểm chọn trên bản đồ; giờ có mặt, thời gian ở lại, mục đích, ghim thứ tự), ngày đi, giờ bắt đầu, nơi xuất phát (khách sạn / nhà, có thể quay về cuối ngày), tiêu chí đi lại. Kết quả: **điểm 0–100**, **phương án sắp xếp tốt hơn** (áp dụng bằng 1 nút), **nhận xét của AI kèm nguồn**, bản đồ đánh số theo thứ tự đi, dòng thời gian từng chặng ("Xem trên bản đồ" mở chặng đó ở Chỉ đường đúng giờ), các vấn đề (tới lúc đã đóng cửa, trễ giờ hẹn, chưa nghỉ trưa...). Mở từ Trang chủ, Tài khoản, nút **Thêm vào lịch trình** ở trang địa điểm hoặc thẻ lịch trình của Trợ lý AI |
| Khám phá | 50 địa điểm, lọc theo loại, tìm không dấu. Chi tiết: bộ sưu tập ảnh (ghi nguồn), giờ mở cửa, giá vé, thông tin nhanh, mốc lịch sử, kinh nghiệm, trạm gần kèm tuyến, địa điểm lân cận, **hỏi đáp AI** về địa điểm (có số trích nguồn), nút **Thêm vào lịch trình** |
| Trạm / tuyến | Tuyến dừng tại trạm, địa điểm đi bộ tới được; tuyến: bản đồ, giờ chạy sắp tới, danh sách trạm |
| Vé | Vé của tôi (lọc theo trạng thái), **mã QR** soát vé (màn hình tự sáng tối đa), mua vé lượt / vé tháng, **tư vấn chọn vé** (AI) |
| Thanh toán | **Thẻ** quốc tế / ATM nội địa (OTP 3-D Secure, chờ ngân hàng xử lý; đang chờ OTP mà bấm Back thì hỏi "Hủy giao dịch?"), **chuyển khoản VietQR** (tự hỏi trạng thái 4 giây/lần, nút "Tôi đã chuyển khoản"), hủy đơn có hộp xác nhận, thẻ / tài khoản thử nghiệm khi backend bật sandbox |
| Trợ lý AI | Hỏi lịch trình, tìm đường, giá vé; câu trả lời có **số trích nguồn** và danh sách nguồn (bấm để mở địa điểm / mua vé); thẻ lộ trình mở thẳng trên bản đồ, thẻ **kiểm tra lịch trình** (mở kết quả chi tiết), thẻ địa điểm, thẻ tư vấn vé |
| Tài khoản | Đăng nhập (email hoặc SĐT), đăng ký có xác minh email (mã 6 số hoặc link Firebase; email / SĐT Việt Nam được kiểm tra ngay trên app), sửa thông tin, đổi mật khẩu (cần mật khẩu hiện tại), đơn hàng của tôi (tiếp tục thanh toán / hủy đơn chờ), lịch sử chuyến đi (xóa có xác nhận), kiểm tra lịch trình, **Giới thiệu HanoiGo** (đề tài, giảng viên hướng dẫn, nhóm thực hiện), **địa chỉ máy chủ** |
| Giao diện sáng / tối | Nút mặt trời / mặt trăng ở đầu Trang chủ và mục **Giao diện** trong Tài khoản: **Sáng**, **Tối**, **Theo thiết bị** (mặc định). Lựa chọn được nhớ; Android 12+ áp dụng cả màn hình khởi động. Chế độ tối dùng nền xanh mực đậm, màu vàng hoàng thành sáng hơn (giống web), bản đồ đổi sang tông tối, mã QR luôn nền trắng để quét được |

Trang chủ, Khám phá, Vé, Đơn hàng, Lịch sử: **kéo xuống để tải lại**.

## Chạy app

**1. Bật backend** (Docker SQL Server + Node.js, cổng 5000) như bình thường: `run-all.bat` ở thư mục gốc.

**2a. Bằng Android Studio**: *File → Open* → chọn thư mục `android` (thư mục này, **không** tạo New Project) → đợi Gradle sync xong → chọn máy ảo → bấm **Run ▶**.

**2b. Không cần mở Android Studio**:

| File | Việc làm |
|---|---|
| `run-on-emulator.bat` | Mở máy ảo (AVD đầu tiên trong Android Studio) nếu chưa mở, đặt vị trí GPS giả lập ở Hồ Hoàn Kiếm, cài và mở app. Nhật ký: `run-on-emulator.log` |
| `build-apk.bat` | Build APK bản debug bằng JDK đi kèm Android Studio → `app\build\outputs\apk\debug\app-debug.apk` (cài thẳng lên điện thoại được). Đang có máy ảo / điện thoại kết nối thì tự cài và mở app. Nhật ký: `build-apk.log` |

Lần build đầu Gradle tải thư viện và Android SDK Platform 37.2 (vài phút, cần mạng); các lần sau khoảng 15–30 giây.

### Địa chỉ máy chủ

| Chạy trên | Địa chỉ (Tài khoản → Máy chủ) |
|---|---|
| Máy ảo Android Studio | `http://10.0.2.2:5000` (mặc định; 10.0.2.2 là máy tính đang chạy máy ảo) |
| Điện thoại thật | Điện thoại và máy tính **cùng mạng Wi-Fi**, nhập `http://<IP máy tính>:5000` (xem IP bằng lệnh `ipconfig`, mục Wi-Fi → IPv4). Cho phép cổng 5000 qua Windows Firewall (chạy một lần, quyền Administrator): `netsh advfirewall firewall add rule name="HanoiGo API 5000" dir=in action=allow protocol=TCP localport=5000` |

Bấm **Kiểm tra kết nối** trước khi lưu. Ảnh địa điểm được tải từ backend (`/images/...`), nên chỉ cần một địa chỉ.

### Dùng thử

- Bản debug có nút điền nhanh **tài khoản demo** ở màn hình đăng nhập (`an@example.com`, `binh@example.com`, mật khẩu `123456`) – giống trang đăng nhập web.
- Thanh toán thử nghiệm (backend bật `PAYMENT_SANDBOX`): bấm một thẻ thử nghiệm để điền sẵn (thành công ngay, cần OTP, chờ xử lý, bị từ chối); mã OTP thử nghiệm hiện ngay trên màn hình. Chuyển khoản QR có khung **Mô phỏng chuyển khoản** (chuyển đủ, chuyển thiếu, sai nội dung, hết hạn...).
- "Vị trí của tôi" trên máy ảo: `run-on-emulator.bat` đã đặt GPS ở Hồ Hoàn Kiếm; đổi trong máy ảo: *Extended controls (…) → Location*. Vị trí ngoài Hà Nội sẽ bị báo lỗi (backend chỉ phục vụ Hà Nội).

## Kiểm thử (unit test)

| Cách chạy | Ghi chú |
|---|---|
| `run-tests.bat` | Chạy unit test trên máy tính (JUnit, không cần máy ảo), tóm tắt ở `run-tests.log`. `build-apk.bat` cũng tự chạy sau khi build |
| Android Studio | Chuột phải thư mục `app/src/test/java` → *Run 'Tests in ...'* |

46 test cho phần logic đã tách khỏi giao diện (`util/`):

| File test | Kiểm tra |
|---|---|
| `FormatTest` (15) | Tiền, giờ Hà Nội, khoảng cách, thời lượng, giờ từng bước của lộ trình (cộng thời gian chờ, giờ đến khớp tổng thời gian), tên chủ thẻ không dấu |
| `CardRulesTest` (11) | Hãng thẻ theo đầu số, Luhn, nhóm số và vị trí con trỏ khi gõ, MM/YY, quy tắc thẻ quốc tế / ATM nội địa (giống backend), ô tên chủ thẻ, thông báo thẻ bị từ chối |
| `ItineraryLogicTest` (9) | Đọc điểm `attraction:ID` / `station:ID` / `geo:lat,lng\|Tên`, đọc thẻ lịch trình của trợ lý, tạo body `/itinerary/check` (bỏ dòng trống, tối đa 10 điểm), áp dụng thứ tự đề xuất |
| `InlineTextTest` (5) | Chữ đậm / nghiêng, số trích nguồn `[K1, K2]` trong câu trả lời AI |
| `TextSearchTest` (4) | Tìm không dấu, đủ mọi từ, ưu tiên khớp từ đầu |
| `ValidatorsTest` (2) | Email, số điện thoại Việt Nam |

## Mã nguồn

```
android/
├── app/build.gradle.kts            Cấu hình module app (compileSdk 37.2, targetSdk 36, minSdk 26)
├── gradle/libs.versions.toml       Phiên bản thư viện (version catalog)
└── app/src/main/java/com/hanoigo/app/
    ├── HanoiGoApplication.kt       Khởi tạo phiên đăng nhập, bản đồ osmdroid, bộ tải ảnh Coil
    ├── MainActivity.kt             Activity duy nhất, toàn bộ giao diện là Compose
    ├── data/
    │   ├── ApiClient.kt            OkHttp + kotlinx.serialization: gắn JWT, bóc { success, data, message }, lỗi → ApiException
    │   ├── HanoiGoApi.kt           Các API backend mà app khách hàng dùng
    │   ├── Models.kt               Kiểu dữ liệu khớp response (giống frontend/src/types)
    │   ├── Session.kt              Token + người dùng + địa chỉ máy chủ (SharedPreferences)
    │   └── Catalog.kt              Danh sách địa điểm / trạm giữ trong bộ nhớ, tìm không dấu
    ├── util/                       Định dạng tiền, giờ (giờ Hà Nội), khoảng cách; lấy vị trí GPS; logic thuần có unit test:
    │                               CardRules (thẻ), Validators (email, SĐT), TextSearch (tìm không dấu),
    │                               InlineText (chữ đậm, số trích nguồn), ItineraryLogic (điểm, body kiểm tra lịch trình)
    └── ui/
        ├── AppNav.kt               Điều hướng (type-safe navigation) + thanh tab dưới
        ├── theme/Theme.kt          Màu thương hiệu (xanh mực + vàng hoàng thành), sáng / tối
        ├── components/             Thành phần dùng chung (kéo để tải lại, chữ có số trích nguồn), bản đồ OsmMap
        ├── itinerary/              Kiểm tra lịch trình: ItineraryScreen (nhập), ItineraryResultView (kết quả), ItineraryViewModel
        ├── home/ directions/ explore/ transit/ tickets/ payment/ assistant/ auth/ account/
app/src/test/java/com/hanoigo/app/util/   Unit test (JUnit 4)
```

- Trạng thái cần giữ khi chuyển màn hình (tìm đường, thanh toán thẻ đang chờ OTP, hội thoại trợ lý) nằm trong `ViewModel`; các màn hình chỉ đọc dữ liệu dùng `rememberLoader` (tải lại khi quay lại).
- Xoay màn hình / đổi giao diện sáng tối không tạo lại Activity (`configChanges` trong `AndroidManifest.xml`).
- Giao diện sáng / tối: `ui/theme/ThemeSettings.kt` (lưu lựa chọn, báo hệ thống qua `UiModeManager.setApplicationNightMode` trên Android 12+), `ui/theme/Theme.kt` (2 bộ màu), `MainActivity.kt` (màu icon thanh trạng thái theo giao diện đã chọn). Thành phần mới nên lấy màu từ `MaterialTheme.colorScheme` / `LocalStatusColors`, không đặt mã màu cứng.
- Bản đồ dùng **OpenStreetMap** (osmdroid) như bản web (Leaflet), không cần khóa Google Maps.
- Lịch trình dùng một `ItineraryViewModel` chung cho cả app (gắn với Activity), nên nút **Thêm vào lịch trình** ở trang địa điểm, thẻ của trợ lý AI và màn Kiểm tra lịch trình cùng dùng một danh sách điểm.
- Ô số thẻ / hạn thẻ / tên chủ thẻ chỉ lưu chữ người dùng gõ; dấu cách, dấu "/" và chữ IN HOA không dấu chỉ là phần hiển thị (`VisualTransformation`), nên con trỏ và bàn phím tiếng Việt không bị lệch.

## Phiên bản công cụ

| Thành phần | Phiên bản |
|---|---|
| Android Studio | 2026.2.2 (Rabbit 2) – hỗ trợ AGP tới 9.5 |
| Android Gradle Plugin / Gradle | 9.5.3 / 9.8.1 (JDK 25 đi kèm Android Studio) |
| Kotlin | 2.4.21 (Kotlin tích hợp sẵn của AGP 9, plugin Compose + Serialization) |
| Jetpack Compose BOM | 2026.12.00 (Material 3), Navigation Compose 2.10.2, Lifecycle 2.11.1 |
| Mạng / JSON / ảnh / bản đồ | OkHttp 5.5.1, kotlinx.serialization 1.12.0, Coil 3.6.3, osmdroid 6.1.20 |
| Android | compileSdk 37.2 (thư viện mới yêu cầu), targetSdk 36, minSdk 26 (Android 8.0) |
| Kiểm thử | JUnit 4.13.2 (unit test chạy trên JVM) |
| Phiên bản app | 1.1 (versionCode 2) |

## Cập nhật 06/12/2026 – bản 1.1

**Thêm mới**: Kiểm tra & tối ưu lịch trình, chọn điểm trên bản đồ (Chỉ đường và Lịch trình), gợi ý theo sở thích / gần tôi, số trích nguồn trong câu trả lời AI, nút Thêm vào lịch trình, màn Giới thiệu, kéo xuống để tải lại, 46 unit test (`run-tests.bat`).

**Lỗi đã sửa**:

| Lỗi | Sửa |
|---|---|
| Giờ từng bước của lộ trình chưa cộng thời gian chờ xe (giờ lên xe sớm hơn thực tế) | Giờ lên xe = giờ tới trạm + thời gian chờ; giờ đến khớp tổng thời gian |
| Ô số thẻ: dấu cách chèn thẳng vào ô nên con trỏ nhảy, sửa giữa chừng bị đảo chữ số | Ô chỉ giữ chữ số, dấu cách / dấu "/" chỉ để hiển thị |
| Ô tên chủ thẻ: in hoa ngay lúc bàn phím đang ghép chữ làm mất chữ ("nguyen van an" thành "NYNA A") | Giữ nguyên chữ đã gõ, chỉ hiển thị IN HOA không dấu; Enter chuyển sang ô hạn thẻ |
| Đang chờ OTP mà bấm Back là bỏ dở giao dịch; hủy đơn, xóa chuyến đi không hỏi lại | Có hộp xác nhận |
| Thông báo thẻ bị từ chối lặp dấu chấm và lời khuyên ("...thẻ khác.. Vui lòng thử lại.") | Ghép câu gọn |
| Câu trả lời AI hiện nguyên ký hiệu nguồn `[K1]` | Thành số trích nguồn nhỏ + danh sách nguồn bấm được |
| Đăng ký chỉ báo email / SĐT sai sau khi gửi lên máy chủ; Back ở bước nhập mã thoát hẳn | Kiểm tra ngay trên app; Back quay về bước 1. Mật khẩu chỉ giữ trong bộ nhớ, không lưu vào trạng thái khôi phục của Android |
| Đổi mật khẩu không cần mật khẩu hiện tại | Bắt buộc mật khẩu hiện tại, mật khẩu mới phải khác mật khẩu cũ; sửa thông tin kiểm tra họ tên / SĐT |
| Đăng xuất lúc mất mạng bị treo | Tối đa 3 giây rồi đăng xuất trên máy |
| Tìm tên đường theo tọa độ gửi số thập phân theo ngôn ngữ máy (dấu phẩy) | Luôn dùng dấu chấm |
| Phương án lịch trình đề xuất báo sai số điểm tăng (61 → 77 nhưng ghi +8; lỗi ở backend, web cũng bị) | Backend tính lại sau khi trừ điểm "Có cách sắp xếp tốt hơn" → +16 |

**Đã kiểm tra trên máy ảo** (backend thật): trợ lý AI → thẻ lịch trình → kết quả 61 điểm, phương án đề xuất 77 điểm (+16), áp dụng phương án; AI đọc lịch trình viết tự do; chọn nơi xuất phát trên bản đồ + quay về cuối ngày; xem chặng trên bản đồ Chỉ đường đúng giờ; Thêm vào lịch trình từ trang địa điểm; gõ tên chủ thẻ chữ thường, thẻ thử nghiệm bị từ chối, Back khi chờ OTP, hủy đơn; gợi ý theo sở thích và Gần tôi (từ chối / cho phép quyền vị trí); đăng ký báo lỗi email / SĐT; đổi mật khẩu sai mật khẩu hiện tại; màn Giới thiệu; kéo để tải lại; hỏi đáp địa điểm có nguồn.

## Đã kiểm tra (05/12/2026)

Build thành công bằng `build-apk.bat`; chạy trên máy ảo Android 17 (API 37) với backend thật: đăng nhập tài khoản demo, tìm đường từ vị trí GPS và từ địa điểm (tìm không dấu "van mieu"), xem lộ trình trên bản đồ, lưu chuyến đi, mua vé + thanh toán thẻ có OTP, thanh toán chuyển khoản (mô phỏng sandbox), xem vé QR, trợ lý AI trả lời kèm thẻ lộ trình, chi tiết địa điểm / trạm / tuyến, lịch sử chuyến đi; đổi giao diện Sáng / Tối / Theo thiết bị và xem lại Trang chủ, Tài khoản, Chỉ đường (bản đồ tối), vé QR ở chế độ tối.
