# Hướng dẫn quản trị

Dành cho **chủ quản trị**. Quy trình **đại diện đơn vị – 3 cấp**, không có tự đánh giá:

| Cấp | Ai | Phạm vi | Việc |
|---|---|---|---|
| 1 | **Đại diện** cụm công trình / Khối-Ban (vai trò *Cấp 1*, gắn đơn vị) | Chỉ đơn vị được giao | Chấm KPI cụm; đề xuất & chấm cá nhân (KPI theo chức danh ở công trình, phiếu tự luận ở văn phòng); lập phiếu tự luận tập thể |
| 2 | **Ban Kiểm soát** (vai trò *Cấp 2*) | Mọi khu vực | Nhận sẵn số liệu cấp 1 → giữ nguyên / điều chỉnh (ghi căn cứ) → gửi Lãnh đạo; hoặc trả lại cấp 1 |
| 3 | **Ban Lãnh đạo** (vai trò *Cấp 3*) | Mọi khu vực | Xác nhận & chốt — kết quả = cấp 2; hoặc trả lại BKS |
| — | **HĐQT**, **Xem báo cáo** | Mọi khu vực | Chỉ xem tổng quan, báo cáo, xếp hạng |

Cấp 2, Cấp 3 theo **vai trò** (ai giữ vai trò đều xử lý được, không chọn theo đợt). Chỉ ~20 **tài khoản đánh giá** đăng nhập; CBNV là danh sách.

## 1. Khởi tạo production

1. Tạo chủ quản trị đầu tiên (một lần) — **qua web, không cần dòng lệnh**:
   1. Railway → Service → **Variables** → thêm `SETUP_TOKEN` = chuỗi bí mật ngẫu nhiên ≥ 24 ký tự (chỉ người khởi tạo biết). Railway tự deploy lại.
   2. Mở `https://<tên-miền>/khoi-tao` → nhập mã khởi tạo, **ID đăng nhập** (điền sẵn `bankiemsoat` → `bankiemsoat@tanminhnhan.com.vn`), họ tên, **tự đặt mật khẩu** → *Khởi tạo và đăng nhập*.
   3. Trang tự khóa vĩnh viễn khi đã có chủ quản trị. **Xóa biến `SETUP_TOKEN`** sau khi xong.
   - Sai mã khởi tạo 5 lần → khóa 15 phút theo IP; mọi lần thử đều ghi nhật ký.
   - Đăng nhập bằng **email**. Nếu email đã có (nhập Excel trước) → tài khoản đó được gán quyền chủ quản trị, giữ nguyên thông tin tổ chức.
   - Cách dòng lệnh (dự phòng): `railway run --environment production -- env BOOTSTRAP_EMAIL=ten@congty.vn BOOTSTRAP_NAME="Họ tên" npm run admin:bootstrap` — mật khẩu tạm in ra màn hình một lần, hạn 24 giờ.
2. Đăng nhập → đổi mật khẩu → **thiết lập MFA** (Quản trị → Tổng quan → Thiết lập MFA). Production đặt `ADMIN_MFA_REQUIRED=true`.
3. **Quản trị → Tổ chức**: cơ cấu chuẩn được tạo sẵn khi deploy —
   - **Văn phòng**: Ban Kiểm soát, Khối Kinh tế - Kế hoạch, Khối Tài chính - Kế toán, Khối Hành chính Nhân sự - Tổng hợp, Khối Công nghệ và Chuyển đổi số, Khối Kỹ thuật, Khối Hoàn thiện Nội thất (mỗi khối có sẵn 1 phòng ban cùng tên; thêm phòng ban con khi cần).
   - **Công trình**: Khu vực 1 (Đà Nẵng), Khu vực 2 (Sài Gòn - Vũng Tàu), Khu vực 3 (Còn lại), Khu vực 4 (Phú Quốc), Khu vực 5 (Nhà tư) → thêm **Cụm công trình** cho từng khu vực.
   - **Cấp bậc** theo *Sơ đồ tổ chức phân cấp bậc các chức danh* (cao → thấp): HĐQT (Chủ tịch, Phó Chủ tịch) · **1A** Tổng Giám đốc · **1B** Phó Tổng Giám đốc · **2A** Ban Giám đốc Điều hành – Ban Trợ lý (Chánh VP kiêm Trợ lý CT HĐQT, GĐ Tài chính - Kế toán, GĐ Nhân sự - Tổng hợp, GĐ các Khối, GĐ Điều hành) · **2B/2C/2D** Ban Điều hành · **3A/3B** Ban Chức năng · **4A** Cán bộ Quản lý · **5** Cán bộ Nhân viên. *Không có cấp 6 (bảo vệ, tạp vụ, lái xe… không tham gia đánh giá).*
   - **Chức vụ** có sẵn theo sơ đồ, mỗi chức vụ gắn **cấp mặc định** (vd Trưởng phòng → 2C, Chỉ huy phó → 3A). Chọn chức vụ khi thêm tài khoản → tự điền cấp; Excel bỏ trống Cấp bậc → lấy cấp mặc định. Sửa cấp mặc định ở tab Chức vụ.
   - Không xóa danh mục đã dùng — chuyển “Ngừng dùng”.

## 2. Danh sách CBNV và tài khoản đánh giá

**ID đăng nhập** = phần trước `@` của email công ty (đuôi mặc định `@tanminhnhan.com.vn`, đổi bằng biến `COMPANY_EMAIL_DOMAIN`).

**Nhập Excel** (Quản trị → Nhập Excel): tải file mẫu → điền Họ tên, ID (email), Chức vụ, Cấp bậc, Phòng ban, Nơi làm việc (Văn phòng hoặc **Cụm công trình**), Mã công trình, **Công trình kiêm nhiệm** (nhiều công trình trong cùng 1 cụm). Tải lên → xem trước lỗi từng dòng → Ghi dữ liệu. Email là khóa: đã có thì cập nhật.

CBNV nhập vào chỉ là **danh sách được đánh giá** (không đăng nhập). Người được giao làm đại diện / Cấp 2 / Cấp 3 / HĐQT / Xem báo cáo tự trở thành **tài khoản đánh giá**:

- **Lần đầu đăng nhập**: nhập ID, để trống mật khẩu → tự đặt mật khẩu (≥ 6 ký tự, đủ chữ thường, chữ hoa, số, ký tự đặc biệt).
- **Quên mật khẩu**: quản trị **cấp lại mã tạm** (Tài khoản → Cấp mã tạm); hoặc tự đặt lại qua email nếu đã cấu hình `MAIL_FROM` + `RESEND_API_KEY`.

## 2a. Phân công chấm cá nhân

**Quản trị → Nhập Excel → Phân công chấm cá nhân.** Tải file danh sách CBNV có cột **HỌ VÀ TÊN** và **NGƯỜI ĐÁNH GIÁ** → xem trước → **Ghi phân công**.

- Mỗi người chấm **chỉ thấy và chấm** CBNV được phân công cho mình: trang Đề xuất & đánh giá, danh sách phiếu, tổng hợp, báo cáo, xuất Excel.
- **Kiêm nhiệm cùng 1 cụm**: ô Người đánh giá ghi 2–3 người (mỗi người 1 dòng trong ô) → các người này cùng thấy và **chấm chung 1 phiếu** (ai lập phiếu trước, người kia vẫn sửa tiếp được; hai người sửa cùng lúc thì người sau được báo tải lại, không ghi đè).
- Ghi **Lãnh đạo** hoặc **Không xét** → người đó **không đánh giá**.
- Khớp theo **họ và tên** đúng như danh sách tài khoản (không phân biệt hoa thường; tên có hậu tố như “(GS)” khớp đúng hậu tố, hoặc bỏ hậu tố nếu chỉ 1 người trùng). Người đánh giá không khớp tài khoản → **lỗi, không ghi được**; CBNV không khớp → **cảnh báo, bỏ qua dòng đó**.
- Người đánh giá **tự chấm chính mình** (14 người chấm là đại diện Hội đồng chấm) → vẫn phân công, chỉ hiện cảnh báo để rà soát. Người đó chấm Cấp 1 phiếu của mình; BKS (Cấp 2) và Lãnh đạo (Cấp 3) duyệt như thường, và không ai được tự duyệt/chốt phiếu của chính mình ở Cấp 2/3.
- Ghi phân công **thay toàn bộ** phân công cũ. Phiếu **chưa chốt** của đợt đang chạy được đổi người chấm theo phân công mới (phiếu đã chốt giữ nguyên). Mọi lần ghi lưu ở Nhật ký (`assign.imported`).
- Người chấm cần là **tài khoản đánh giá** đang hoạt động để đăng nhập (bảng xem trước báo nếu chưa).
- Phiếu **tập thể** (KPI cụm, tập thể phòng ban) vẫn do **đại diện đơn vị** lập như cũ.

### Kiêm nhiệm nhiều công trình / nhiều cụm

- Excel cột **Công trình kiêm nhiệm**: `Mã CT:%` cách nhau dấu chấm phẩy (vd `KV1.1-14:60; KV2.3-05:40`); cột Nơi làm việc = cụm chính. Không ghi % = **chia đều**.
- **Trọng số cung cấp sau**: nhập lại Excel (danh sách hiện có) hoặc **Tài khoản → Công trình / kiêm nhiệm** (ghi lý do). Phiếu KPI chức danh của các đợt chưa công bố tự cập nhật trọng số.
- Đánh giá: mỗi **cụm** là 1 phần phiếu (Cấp 1 → BKS → Lãnh đạo). Người chấm từng phần: người được **phân công** cho CBNV đó mà làm/đại diện ở cụm đó; không ai khớp → đại diện cụm; vẫn không có → mọi người được phân công cùng chấm. Trọng số phần = tổng % các công trình trong cụm. **Điểm chung = Σ trọng số × điểm A từng phần** (≤ 100), chỉ tính khi đủ 100% các phần; chính thức khi mọi phần đã chốt. Xét thi đua: phần nào vi phạm ĐKKC / lỗi KPI công trình / cụm “Cần cải thiện” → cả người không xét.
- Đề xuất: người được phân công bấm 1 lần → tạo đủ các phần.

## 3. Tài khoản & vai trò

**Quản trị → Tài khoản**: lọc theo họ tên/ID, phòng ban, trạng thái; chọn nhiều dòng để **xoá hàng loạt** (có lý do, bản sao lưu vào kho GitHub riêng tư hoặc Nhật ký).

Hộp **Vai trò**:

- **Cấp 1 – Đại diện chấm**: tick kèm đơn vị phụ trách (cụm công trình và/hoặc Khối/Ban). Bỏ Cấp 1 → gỡ đại diện.
- **Cấp 2 – Ban Kiểm soát**, **Cấp 3 – Ban Lãnh đạo** (Chủ tịch HĐQT cũng chọn được ở trang **Ban Lãnh đạo**).
- **Xem báo cáo**, **HĐQT**: xem toàn bộ, không chấm.
- Quyền quản trị cấp riêng ở **Phân quyền quản trị** (chỉ chủ hệ thống), không qua hộp Vai trò.

Đại diện cũng chọn được ở **Quản trị → Tổ chức** (từng cụm công trình / Khối-Ban).

## 4. Hệ quy chiếu

**Quản trị → Hệ quy chiếu**:

- **KPI cá nhân theo chức danh** (mẫu B4, 33 bộ — lấy nguyên cột B–F file KPI): mỗi chức danh 1 bộ riêng. Bấm *Gắn chức vụ / xem tất cả* → **tự gắn theo tên** hoặc **tạo chức vụ còn thiếu** (không tạo trùng). Người giữ chức vụ đã gắn mới được đề xuất chấm theo bộ của chức danh đó.
- **Mẫu phiếu tự luận**: cá nhân văn phòng / tập thể; mỗi mẫu gồm các mục và câu hỏi (Tự luận / Chấm điểm / Tự luận + điểm), ngưỡng xếp loại theo %. Mẫu đã dùng ở đợt đã mở bị khóa — sao chép để sửa.
- **KPI cụm** (mẫu V8) có sẵn từ migration; chọn trực tiếp khi cấu hình đợt.

## 5. Đợt xét

**Quản trị → Đợt xét → Tạo đợt** → 3 bước:

1. **Thông tin**: mã, tên, ngày bắt đầu, **hạn đề xuất & chấm cấp 1**, ngày kết thúc (hết hạn duyệt/chốt).
2. **Nội dung đánh giá**: chọn mẫu KPI cụm, KPI cá nhân theo chức danh, phiếu tự luận tập thể / cá nhân (ít nhất 1). Trang hiện người đang giữ Cấp 2 / Cấp 3.
3. **Kiểm tra & mở đợt**: lỗi chặn — chưa có nội dung, chưa ai giữ Cấp 2 / Cấp 3, KPI cụm mà không cụm nào có đại diện, đại diện bị khoá; cảnh báo — cụm / Khối-Ban chưa có đại diện, chức danh chưa gắn chức vụ.

**Mở đợt**: tạo phiếu KPI cụm cho từng cụm có đại diện (cấp 2/3 theo vai trò). Phiếu cá nhân và phiếu tự luận tạo khi đại diện **đề xuất** trong đợt; mẫu được chụp vào từng phiếu.

**Vận hành** (trang đợt): *Đóng đề xuất* (các cấp vẫn chấm/duyệt/chốt) · *Tạm dừng* / *Tiếp tục* (chặn mọi thao tác, có lý do) · *Chốt đợt* (quản trị chốt thay mọi phiếu còn lại theo số liệu mới nhất, có lý do) · *Công bố* (khi mọi phiếu đã chốt).

## 6. Luồng nghiệp vụ

| Bước | Ai | Việc |
|---|---|---|
| Đề xuất | Đại diện | **Đề xuất & đánh giá** → chọn người trong đơn vị mình (không tự đề xuất mình); bỏ đề xuất được khi phiếu còn nháp, chưa nhập |
| Chấm cấp 1 | Đại diện | Nhập phiếu (hoặc nhập Excel mẫu B4 / V8) → **Gửi BKS** |
| Cấp 2 | Ban Kiểm soát | Số liệu cấp 1 mang sẵn sang; giữ nguyên hoặc sửa (ô sửa tô đỏ, ghi căn cứ, đánh dấu ĐKKC) → **Gửi Lãnh đạo**; hoặc trả lại có lý do |
| Cấp 3 | Ban Lãnh đạo | **Xác nhận & chốt** (không sửa số liệu); hoặc trả lại BKS |
| Mở lại | Quản trị | Phiếu đã chốt, đợt chưa công bố, bắt buộc lý do |

Mọi thao tác ghi nhật ký (người, thời gian, trước/sau, lý do).

### Trang chủ (Welcome)

`https://<tên-miền>/` → chọn **Văn phòng** hoặc **Công trình**; **Đăng nhập** ở góc phải. Chữ trên trang sửa ở **Quản trị → Giao diện**.

### Phân quyền quản trị (chỉ chủ hệ thống)

- **Chủ hệ thống** = tài khoản `bankiemsoat` (chủ quản trị khởi tạo đầu tiên): mở mọi mục Quản trị, kể cả **Tổng quan**, và là người duy nhất mở được **Quản trị → Phân quyền quản trị**.
- Tại trang này: thêm người → tick từng mục được mở (Tổng quan, Tài khoản, Nhập Excel, Tổ chức, Hệ quy chiếu, Đợt xét, Bình chọn, Giao diện, Nhật ký) → **Lưu** (nhập lý do). **Thu hồi** = bỏ hết quyền quản trị.
- Người được cấp chỉ thấy và mở được đúng mục đã tick (cả trang lẫn thao tác); mục khác hiện "Chưa được cấp quyền". Thay đổi áp dụng ở lần đăng nhập sau; mọi thay đổi ghi nhật ký.
- Quyền quản trị không cấp qua hộp **Vai trò** của tài khoản nữa.

### Xoá danh mục tổ chức

Quản trị → Tổ chức: xoá được khi không còn người thuộc mục đó (hệ thống báo số người còn lại). Khi xoá, hệ thống gỡ tham chiếu (đại diện đơn vị, phiếu KPI cụm của cụm, đối tượng bình chọn…), lưu bản sao rồi xoá. Có ghi nhật ký.

### Giao diện (Quản trị → Giao diện)

Chỉnh không cần sửa code, xem trước trực tiếp, **Lưu** áp dụng ngay cho mọi người, **Khôi phục mặc định** khi cần. Mỗi lần lưu ghi nhật ký.

- **Bố cục Welcome:** 2 thẻ nằm ngang / xếp dọc; thứ tự Văn phòng ↔ Công trình; căn giữa / trái; cỡ tiêu đề; in hoa; tấm kính mờ; bật/tắt logo TMN, logo 15 năm.
- **Nội dung Welcome:** tên công ty, tiêu đề, câu hướng dẫn, nhãn + mô tả 2 thẻ, nút Đăng nhập, tiêu đề tab trình duyệt.
- **Trang đăng nhập:** tiêu đề, phụ đề, nhãn ô ID, dòng hỗ trợ.
- **Dòng ghi nhận** (2 hàng) ở Welcome, đăng nhập, cuối mọi trang. Để trống = ẩn.

## 6a. Bình chọn phòng/ban/khối (cấp BĐH – BTGĐ)

**Quản trị → Bình chọn** → *Tạo bình chọn* cho đợt xét (mỗi đợt tối đa 1 cuộc) → *Cấu hình*:

- **Thể lệ** (văn bản hiện cho người bầu), **thang điểm** (tối thiểu, tối đa, số chữ số thập phân).
- **Đơn vị được bình chọn**: Khối và/hoặc Phòng/ban, có thể giới hạn danh sách; tùy chọn *không chấm đơn vị của chính mình*.
- **Số lượng**: bắt buộc chấm đủ mọi đơn vị, hoặc chấm tối thiểu N đơn vị.
- **Người bình chọn**: tick **chọn đích danh** từng tài khoản đánh giá (vd lãnh đạo các cụm). Chỉ tài khoản đánh giá được chọn — CBNV không có tài khoản hoặc người cùng cấp bậc/chức vụ nhưng không được tick đều **không** bình chọn được. Không chọn ai = chưa mở được bình chọn.

*Mở bình chọn* → cấu hình bị khóa. Người bầu vào menu **Bình chọn** (`/binh-chon`), gửi **một phiếu duy nhất**, không sửa. Quản trị chỉ thấy ai đã/chưa bầu, **không thấy điểm**.
*Đóng bình chọn* → xếp hạng (điểm trung bình giảm dần, bằng điểm thì đồng hạng 1, 2, 2, 4); chỉ BKS, Ban Lãnh đạo, HĐQT, Xem báo cáo xem kết quả.
*Mở lại* (bắt buộc lý do) / *Quay về cấu hình* (chỉ khi chưa có phiếu). Mọi thao tác ghi nhật ký.

Kết quả bình chọn hiện **chỉ để xếp hạng, chưa cộng vào điểm tập thể** — cách tính sẽ bổ sung khi có quy định.

## 7. Tổng quan & báo cáo

- **Tổng quan**: việc đang chờ mình, tiến độ từng loại phiếu, top xếp hạng.
- **Báo cáo**: KPI cụm (xếp hạng theo điểm A), KPI cá nhân theo chức danh (xếp hạng trong từng chức danh, xét thi đua), phiếu tự luận tập thể / cá nhân; lọc trạng thái, tên; **Xuất Excel**.
- **Phạm vi**: đại diện chỉ thấy đơn vị được giao (thứ hạng vẫn tính trên toàn công ty); BKS, Ban Lãnh đạo, HĐQT, *Xem báo cáo*, chủ hệ thống thấy toàn bộ. Người khác không có Tổng quan / Báo cáo.

## 8. Nhật ký

**Quản trị → Nhật ký**: lọc theo nhóm thao tác (`auth`, `account`, `import`, `period`, `org`, `sitekpi`, `bch`, `essay`, `proposal`, `vote`, `legacy`), mã người thao tác, ID đối tượng. Thông tin xác thực luôn được che.

## 9. Vận hành

- Health check: `GET /api/health` (kiểm tra CSDL + cấu hình kho).
- Sao lưu: `scripts/backup.sh`; khôi phục thử: `scripts/restore.sh` vào CSDL/bucket **riêng**. Thực hiện và ghi biên bản trước mỗi đợt thật.
- Tăng tải: tăng Replicas của dịch vụ web trên Railway (phiên lưu ở CSDL, không cần sticky session); giữ `connection_limit` × số bản chạy < giới hạn kết nối PostgreSQL.

## 10. Gỡ luồng cũ (migration `20261226100000_go_luong_cu`)

Luồng tự đánh giá / tuyến duyệt / bộ tiêu chí cũ đã gỡ hẳn. Trước khi xoá bảng, migration chép toàn bộ dữ liệu cũ vào **Nhật ký** (thao tác `legacy.archived`) để tra cứu. Tệp minh chứng cũ trong kho lưu trữ (nếu có) không bị xoá tự động.
