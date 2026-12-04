# Hướng dẫn quản trị

Dành cho **chủ quản trị**. Chức năng quản trị (tài khoản, tổ chức, hệ quy chiếu, đợt xét, nhật ký) tách biệt với quyền chấm/chốt: quản trị chỉ xem **tiến độ**, không xem điểm, nội dung chấm hay minh chứng — trừ khi được giao thêm vai trò khác.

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

## 2. Cấp tài khoản (Excel hoặc thủ công)

**ID đăng nhập** = phần trước `@` của email công ty (đuôi mặc định `@tanminhnhan.com.vn`, đổi bằng biến `COMPANY_EMAIL_DOMAIN`). Vd `test@tanminhnhan.com.vn` → đăng nhập bằng `test`. Email ngoài công ty nhập đầy đủ. Không dùng mã CBNV — hệ thống tự sinh mã nội bộ, người dùng không cần biết.

**Nhập Excel** (Quản trị → Nhập Excel):

1. Tải **file mẫu**. Cột: `STT · Họ và tên* · ID đăng nhập (email)* · Chức vụ* · Cấp bậc* · Phòng ban* · Vai trò · Ghi chú · Nơi làm việc`.
   - Chức vụ / Cấp bậc / Phòng ban / Nơi làm việc: ghi **tên** (hoặc mã) như danh mục; không phân biệt hoa/thường, có/không dấu. File mẫu kèm sẵn các trang **DM …** để tra.
   - Vai trò: bỏ trống = CBNV; nhiều vai trò cách nhau dấu phẩy: `CBQL/BCH`, `BĐH chức năng`, `Người chốt`, `Xem báo cáo`. Quyền quản trị không cấp qua Excel.
   - Nơi làm việc: bỏ trống = Văn phòng; CBNV ngoài công trình ghi **tên Cụm công trình** (để vào màn hình Đánh giá Công trình).
2. Tải lên → **xem trước**: báo lỗi từng dòng (thiếu trường, email trùng/đã có, không có trong danh mục, vai trò sai…). Chưa ghi gì.
3. Hết lỗi → **Ghi dữ liệu**. Danh sách *ID đăng nhập + mật khẩu tạm* (hạn `TEMP_PASSWORD_HOURS`, mặc định 72 giờ) **hiển thị đúng một lần** → tải CSV, giao an toàn, rồi xóa file.
4. Người dùng đăng nhập bằng mật khẩu tạm → **bắt buộc đổi mật khẩu** (tối thiểu 6 ký tự, đủ chữ thường, chữ hoa, số, ký tự đặc biệt).

File mẫu cũ (cột Mã CBNV, Mã chức danh…) vẫn đọc được.

**Thêm thủ công** (Quản trị → Tài khoản → *+ Thêm tài khoản*): nhập họ tên, ID đăng nhập, chọn chức vụ, cấp bậc, phòng ban, nơi làm việc/công trình, vai trò, ghi chú → mật khẩu tạm hiện một lần.

## 3. Quản lý tài khoản

**Quản trị → Tài khoản**: bảng `STT · Họ tên (ID, ghi chú) · Chức vụ · Cấp bậc · Phòng ban · Vai trò · Mật khẩu · Lịch sử đăng nhập · Thao tác`. Lọc theo họ tên/ID, phòng ban, trạng thái mật khẩu, hoạt động/khóa.

- **Lịch sử**: 30 sự kiện gần nhất — đăng nhập, đăng nhập sai, đổi mật khẩu, được cấp mã tạm — kèm thời gian và IP.
- **Cấp lại mã tạm** (quên mật khẩu): sinh mã mới, thu hồi mọi phiên đăng nhập của người đó. Mật khẩu đã đổi không ai xem được.
- **Khóa/Mở khóa**: cần lý do; khóa sẽ đăng xuất người dùng ngay.
- **Vai trò**: **HĐQT** (cao nhất — xem toàn bộ hồ sơ, điểm, báo cáo, màn hình tổng, kết quả bình chọn của toàn công ty; chỉ xem, không chấm/chốt), CBQL/BCH, BĐH chức năng (kèm phạm vi phòng ban hoặc toàn công ty), Người chốt, Xem báo cáo (kèm phạm vi), Chủ quản trị. Một tài khoản giữ được nhiều vai trò. Đổi vai trò → người dùng phải đăng nhập lại.

## 4. Hệ quy chiếu (bộ tiêu chí)

**Quản trị → Hệ quy chiếu**. Mỗi bộ (cá nhân hoặc tập thể) có nhiều **phiên bản**: Nháp → Ban hành → **Khóa** (tự động khi mở đợt). Kết quả luôn gắn với phiên bản đã dùng; muốn sửa bộ đã dùng thì tạo phiên bản mới.

Mỗi tiêu chí: mã, tên, mô tả, nguồn minh chứng, điểm tối đa, trọng số, cách tính, làm tròn (0–2 chữ số, half-up), cho phép “không áp dụng” và cách xử lý, bắt buộc minh chứng.

| Cách tính | Ví dụ |
|---|---|
| Nhập điểm trực tiếp | 0 → điểm tối đa |
| Công thức tỷ lệ | Đúng hạn tối đa 20: `20 × số việc đúng hạn / số việc đến hạn` → 18/20 việc = 18 điểm. **Mẫu số = 0** (không có việc đến hạn): Không áp dụng (quy đổi) / Đủ điểm / 0 điểm |
| Mốc quy đổi | `95:20, 85:16, 70:12` — giá trị ≥ mốc lớn nhất thỏa mãn → điểm của mốc |

Không áp dụng — “loại khỏi mẫu, quy đổi”: tổng = Σ điểm áp dụng × (Σ điểm tối đa toàn bộ / Σ điểm tối đa các tiêu chí áp dụng). Phần trăm = tổng / tổng tối đa × 100. Toàn bộ tính ở máy chủ; giao diện chỉ hiển thị xem trước.

**Đối tượng áp dụng** theo chức danh/cấp bậc: một đợt có thể dùng nhiều bộ cá nhân, mỗi CBNV phải khớp **đúng một** bộ.

## 5. Đợt xét

**Quản trị → Đợt xét → Tạo đợt** rồi cấu hình:

1. **Thông tin chung, đối tượng** (phòng ban / nơi bố trí / chức danh), **bộ tiêu chí**, **ngưỡng xếp loại** (% thang điểm), **điều kiện danh hiệu** (% tối thiểu + xếp loại yêu cầu), **tỷ lệ đưa điểm cá nhân vào điểm phòng ban**.
2. **Tuyến duyệt**: mỗi quy tắc khớp theo CBNV cụ thể / công trình / nơi bố trí / phòng ban / chức danh; **quy tắc cụ thể nhất thắng** (cá nhân > công trình > nơi bố trí > phòng ban > chức danh), trùng mức thì ưu tiên cao hơn. Mỗi quy tắc có 0–5 cấp duyệt nối tiếp và 1 người chốt.
   - Nối tiếp: `BCH Công trình A → Trưởng phòng Kỹ thuật → chốt`.
   - Một người duyệt chính: `BCH → chốt`.
   - CBNV làm nhiều nơi: tạo quy tắc theo **CBNV cụ thể** để chỉ định đầu mối cho đợt.
   - Trưởng phòng/BCH: tạo quy tắc cá nhân để không rơi vào tuyến do chính mình duyệt.
3. **Phân công phiếu phòng ban**: mỗi phòng ban 1 BĐH chấm + 1 người chốt.
4. **Kiểm tra tuyến & cấu hình**: báo lỗi thiếu bộ tiêu chí, khớp nhiều bộ, thiếu tuyến, người duyệt bị khóa/không tồn tại, **tự duyệt/tự chốt**, người chấm phiếu phòng ban đồng thời là người chốt; cảnh báo BĐH ngoài phạm vi chức năng.
5. **Mở đợt**: khóa phiên bản tiêu chí và **chụp lại** đơn vị, nơi làm, chức danh, cấp bậc, tuyến của từng hồ sơ. Đổi phòng ban/nơi làm sau đó không ảnh hưởng đợt đang chạy.
6. **Đóng nộp** (hết hạn): CBNV không gửi được nữa; các cấp vẫn duyệt/chốt.
7. **Công bố**: chỉ khi mọi hồ sơ/phiếu đã chốt. CBNV chỉ thấy điểm các cấp và kết quả sau khi công bố.

**Chuyển người duyệt giữa đợt** (mục 5 trang đợt): tra theo mã CBNV/phòng ban → chọn bước chưa thực hiện → người mới + lý do. Lịch sử lưu ở Nhật ký.

## 6. Luồng nghiệp vụ

| Bước | Ai | Việc |
|---|---|---|
| Tự chấm | CBNV | Lưu nháp, nhập số liệu, đính kèm minh chứng, gửi |
| Duyệt cấp 1..n | CBQL/BCH theo tuyến | Kiểm tra số liệu, sửa nếu cần (lưu điểm riêng từng cấp), xác nhận hoặc **trả bổ sung có lý do** |
| Chốt | Người có quyền chốt | Chốt → hồ sơ **khóa**. Mở lại: chỉ người chốt, bắt buộc lý do, khi chưa công bố |
| Phiếu phòng ban | BĐH chức năng → người chốt | Chấm theo tiêu chí tập thể; điểm cuối = (1 − w) × tập thể + w × bình quân cá nhân đã chốt |

Hệ thống giữ điểm tự chấm, điểm từng cấp, điểm chốt, trạng thái công bố. Mọi sửa điểm, chuyển tuyến, trả bổ sung, chốt, mở lại đều ghi nhật ký (người, thời gian, trước/sau, lý do). Khi gửi lại sau trả bổ sung, điểm các cấp cũ được lưu vào nhật ký rồi các cấp chấm lại từ đầu.

### Trang chủ (Welcome)

`https://<tên-miền>/` → chọn **Văn phòng** (`/danhgia/vp`) hoặc **Công trình** (`/danhgia/ct`); **Đăng nhập** ở góc phải. Chưa đăng nhập → đăng nhập xong tự về đúng nhánh đã chọn. Chữ trên trang sửa ở `src/config/welcome.ts`; logo thay file trong `public/theme/` (xem README trong thư mục).

### Phân quyền quản trị (chỉ chủ hệ thống)

- **Chủ hệ thống** = tài khoản `bankiemsoat` (chủ quản trị khởi tạo đầu tiên): mở mọi mục Quản trị, kể cả **Tổng quan**, và là người duy nhất mở được **Quản trị → Phân quyền quản trị**.
- Tại trang này: thêm người → tick từng mục được mở (Tổng quan, Tài khoản, Nhập Excel, Tổ chức, Hệ quy chiếu, Đợt xét, Bình chọn, Quyền màn hình tổng, Giao diện, Nhật ký) → **Lưu** (nhập lý do). **Thu hồi** = bỏ hết quyền quản trị.
- Người được cấp chỉ thấy và mở được đúng mục đã tick (cả trang lẫn thao tác); mục khác hiện "Chưa được cấp quyền". Thay đổi áp dụng ở lần đăng nhập sau; mọi thay đổi ghi nhật ký.
- Quyền quản trị không cấp qua hộp **Vai trò** của tài khoản nữa.

### Xoá danh mục tổ chức

Quản trị → Tổ chức: nút **Xoá** chỉ hiện ở mục **Ngừng dùng**, và chỉ xoá được khi mục chưa từng gắn với tài khoản, hồ sơ, đợt xét, tuyến duyệt, bình chọn hay phân quyền nào (nếu có, hệ thống báo đang dùng ở đâu). Xoá không khôi phục được; có ghi nhật ký.

### Giao diện (Quản trị → Giao diện)

Chỉnh không cần sửa code, xem trước trực tiếp, **Lưu** áp dụng ngay cho mọi người, **Khôi phục mặc định** khi cần. Mỗi lần lưu ghi nhật ký.

- **Bố cục Welcome:** 2 thẻ nằm ngang / xếp dọc; thứ tự Văn phòng ↔ Công trình; căn giữa / trái; cỡ tiêu đề; in hoa; tấm kính mờ; bật/tắt logo TMN, logo 15 năm.
- **Nội dung Welcome:** tên công ty, tiêu đề, câu hướng dẫn, nhãn + mô tả 2 thẻ, nút Đăng nhập, tiêu đề tab trình duyệt.
- **Trang đăng nhập:** tiêu đề, phụ đề, nhãn ô ID, dòng hỗ trợ.
- **Dòng ghi nhận** (2 hàng) ở Welcome, đăng nhập, cuối mọi trang. Để trống = ẩn.

### Phân quyền theo khối

| Người dùng | Khối Văn phòng | Khối Công trình |
|---|---|---|
| CBNV làm việc tại Văn phòng | ✅ | ❌ màn hình lưu ý |
| CBNV tại Khu vực / Cụm công trình | ❌ màn hình lưu ý | ✅ |
| Người duyệt / chốt / chấm đang được phân công hồ sơ của khối kia | ✅ | ✅ (chỉ hồ sơ được giao) |
| HĐQT | ✅ | ✅ |

Khối của mỗi người xác định theo **Nơi làm việc** trong tài khoản. Màn hình lưu ý có nút **Về màn hình chính** và nút vào đúng khối. Menu chỉ hiện khối được phép vào.

### Màn hình theo nơi làm việc

| Đường dẫn | Nội dung |
|---|---|
| `/danhgia/ct` | Cấp đánh giá **Công trình**: hồ sơ của CBNV tại các Khu vực / Cụm công trình — tự đánh giá, BCH duyệt, chốt (đường dẫn cũ `/danhgia/bch` tự chuyển) |
| `/danhgia/vp` | Cấp đánh giá **trong văn phòng**: hồ sơ CBNV tại Văn phòng, phiếu phòng ban, **bình chọn phòng/ban/khối** |
| `/bks` | **Màn hình tổng hệ thống** (chỉ xem, toàn công ty) — chỉ mở theo cấp bậc/chức vụ được phân quyền |

Menu tự hiện theo người dùng: CBNV thường chỉ thấy màn hình đúng nơi làm việc; người duyệt/chốt/BĐH thấy cả hai.

## 6a. Bình chọn phòng/ban/khối (cấp BĐH – BTGĐ)

**Quản trị → Bình chọn** → *Tạo bình chọn* cho đợt xét (mỗi đợt tối đa 1 cuộc) → *Cấu hình*:

- **Thể lệ** (văn bản hiện cho người bầu), **thang điểm** (tối thiểu, tối đa, số chữ số thập phân).
- **Đơn vị được bình chọn**: Khối và/hoặc Phòng/ban, có thể giới hạn danh sách; tùy chọn *không chấm đơn vị của chính mình*.
- **Số lượng**: bắt buộc chấm đủ mọi đơn vị, hoặc chấm tối thiểu N đơn vị.
- **Đối tượng bình chọn**: người có **cấp bậc HOẶC chức vụ** được chọn (vd các bậc 2C → 1A). Không chọn = chưa ai được bầu.

*Mở bình chọn* → cấu hình bị khóa. Mỗi người gửi **một phiếu duy nhất**, không sửa. Quản trị chỉ thấy ai đã/chưa bầu, **không thấy điểm**.
*Đóng bình chọn* → xếp hạng (điểm trung bình giảm dần, bằng điểm thì đồng hạng 1, 2, 2, 4) công bố trên `/bks`. Khi đang mở, `/bks` chỉ hiện số phiếu để không ảnh hưởng người chưa bầu.
*Mở lại* (bắt buộc lý do) / *Quay về cấu hình* (chỉ khi chưa có phiếu). Mọi thao tác ghi nhật ký.

Kết quả bình chọn hiện **chỉ để xếp hạng, chưa cộng vào điểm tập thể** — cách tính sẽ bổ sung khi có quy định.

## 6b. Quyền Màn hình tổng (/bks)

**Quản trị → Quyền màn hình tổng**: tick cấp bậc và/hoặc chức vụ được mở `/bks` (khớp một trong hai là mở). Người khác — kể cả chủ quản trị — nhận thông báo *Không có quyền truy cập*. Thay đổi bắt buộc nhập lý do và ghi nhật ký.

## 7. Báo cáo

**Báo cáo**: tiến độ theo trạng thái, theo phòng ban; lọc đợt, loại, trạng thái, khối, phòng ban, văn phòng/cụm, công trình, mã/tên. **Xuất Excel** gồm sheet Kết quả, Đề xuất khen thưởng, Thông tin — chỉ dữ liệu trong phạm vi của người xuất:

- Mọi người: hồ sơ của mình + hồ sơ mình nằm trong tuyến.
- BĐH chức năng, Xem báo cáo: phòng ban trong phạm vi được cấp (hoặc toàn công ty).
- Chủ quản trị thuần: chỉ xem tiến độ, không xuất điểm.

## 8. Nhật ký

**Quản trị → Nhật ký**: lọc theo nhóm thao tác (`auth`, `account`, `import`, `period`, `criteria`, `evaluation`, `evidence`, `report`, `org`), mã người thao tác, ID đối tượng. Thông tin xác thực luôn được che.

## 9. Vận hành

- Health check: `GET /api/health` (kiểm tra CSDL + cấu hình kho).
- Sao lưu: `scripts/backup.sh`; khôi phục thử: `scripts/restore.sh` vào CSDL/bucket **riêng**. Thực hiện và ghi biên bản trước mỗi đợt thật.
- Tăng tải: tăng Replicas của dịch vụ web trên Railway (phiên lưu ở CSDL, không cần sticky session); giữ `connection_limit` × số bản chạy < giới hạn kết nối PostgreSQL.
