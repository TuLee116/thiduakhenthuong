# Bằng chứng kiểm thử

> **Lưu ý (12/2026):** các mục dưới đây ghi bằng chứng kiểm thử của luồng cũ (tự đánh giá, tuyến duyệt, minh chứng) — luồng này đã gỡ. Kiểm thử hiện hành của quy trình đại diện – 3 cấp nằm trong `tests/` (chạy `npm test`), gồm: đề xuất & chấm 3 cấp (`proposal`, `bch-flow`, `essay`, `site-kpi-flow`), phạm vi báo cáo theo đơn vị (`report-scope`), vận hành đợt (`period-ops`, `period-delete`), mô phỏng (`simulation`).

Thực hiện ngày 03/12/2026 trên môi trường phát triển (container Linux 4 lõi, 15 GB RAM, PostgreSQL 16 cục bộ, Node 22, build production `next start`). **Chưa đo trên Railway** — cần chạy lại các mục 3 và 4 trên staging khi có tài nguyên.

## 1. Kiểm thử tự động (`npm test`) — 41/41 đạt

Chạy với PostgreSQL thật, mỗi bộ dựng lại dữ liệu riêng.

| Nhóm | Nội dung đã kiểm |
|---|---|
| Tính điểm (11) | Ví dụ đặc tả 18/20 → 18 điểm; làm tròn half-up; mẫu số 0 (NA/đủ điểm/0); chặn tử > mẫu, số âm, số lẻ, vượt tối đa; mốc quy đổi; không áp dụng loại khỏi mẫu & quy đổi; NA đủ điểm/0; thiếu dữ liệu; trọng số; xếp loại & danh hiệu; điểm tập thể có tỷ lệ cá nhân |
| Tài khoản (7) | **Đổi mật khẩu lần đầu** (Argon2id, mã tạm 1 lần, chính sách mật khẩu, nhật ký không chứa mật khẩu); mã tạm hết hạn; cấp lại mã tạm thu hồi phiên; khóa sau 5 lần sai; lỗi chung khi sai mã; khóa tài khoản thu hồi phiên; tách quyền quản trị + MFA |
| Luồng hồ sơ (16) | Tự chấm → BCH sửa điểm → TP → chốt, **khóa kết quả**, CBNV chưa thấy điểm khi chưa công bố, **mở lại** cần lý do & đúng người; **trả bổ sung** → sửa → gửi lại; tuyến một người duyệt chính; **chặn tự duyệt/tự chốt**; thiếu tuyến/người duyệt bị khóa; **phân quyền chéo đơn vị**; **nộp trùng** đồng thời; **hai thao tác duyệt đồng thời**; hai người lưu cùng phiên bản; **thay đổi tuyến** giữa đợt (lịch sử + lý do, người cũ mất quyền); ảnh chụp đơn vị lúc mở đợt; khóa phiên bản tiêu chí; **người kiêm nhiệm** (đầu mối cá nhân) |
| Phiếu phòng ban (1) | BĐH chấm, người ngoài không chấm được, BĐH không tự chốt, điểm = 0,7 × 80 + 0,3 × 90 = 83 |
| Minh chứng (2) | **Quyền tải**: chủ hồ sơ, người duyệt được; TP phòng khác, CBNV khác, quản trị → 404; liên kết ký có hạn; chặn `.exe`, chặn PDF giả (đổi đuôi); người không phải người lập không tải lên/xóa được |
| Báo cáo (3) | Phạm vi từng vai trò; quản trị chỉ xem tiến độ, không xuất được; công bố chỉ khi đã chốt hết; hết hạn nộp chặn sửa |
| Nhập Excel (3) | File mẫu; báo lỗi từng dòng (trùng trong file, đã tồn tại, sai phòng ban, công trình không thuộc cụm, thiếu tên, email sai, vai trò ADMIN bị cấm); chặn ghi khi còn lỗi; ghi hợp lệ, mã tạm trả 1 lần, không lưu trong lô nhập, không ghi lần 2 |

## 2. Kiểm thử đầu-cuối trên trình duyệt (Playwright, Chromium)

Dữ liệu: 1.000 CBNV mô phỏng, 1.007 hồ sơ/phiếu.

| Kịch bản | Kết quả |
|---|---|
| NV0001 tự chấm (18/20 đúng hạn, CL 92% → 16đ, SK “không áp dụng”), lưu nháp, tải lên + tải về minh chứng, gửi | Xem trước 87,78/100 = 79/90 quy đổi ✓ |
| CHT05 (BCH) xác nhận cấp 1 → TP01 xác nhận cấp 2 → BDH01 chốt | Đã chốt 87,78 điểm, xếp loại Tốt, đề xuất “Lao động tiên tiến” ✓ |
| NV0002 mở hồ sơ NV0001 (trang và API) | 404 ✓ |
| QT0001 mở 9 trang quản trị/báo cáo | 200 ✓; xuất Excel → 403 ✓ |
| Cấp mã tạm NV0010 → đăng nhập → vào nghiệp vụ bị chuyển tới “Đổi mật khẩu”; API trả `MUST_CHANGE_PASSWORD` → đổi xong vào trang chủ | ✓ |
| Kiểm tra đợt nháp (thiếu bộ tiêu chí, thiếu tuyến) | 995 CBNV, báo 1.513 lỗi, không cho mở ✓ |
| GD0001 xuất Excel toàn công ty | `ket-qua-DEMO-2026.xlsx` 76 KB ✓ |
| Giao diện điện thoại (iPhone 13) | Xem `docs/anh/dien-thoai.png` ✓ |
| Lỗi JavaScript trên trình duyệt | Không có (chỉ 1 lỗi 404 do ca thử truy cập trái phép) |

## 3. Kiểm thử tải (`scripts/loadtest.mjs`)

Mỗi phiên đăng nhập một lần rồi lặp: Trang tổng quan → API chi tiết hồ sơ → Trang hồ sơ (SSR) → Lưu nháp (nếu còn sửa được) → Báo cáo (1/10 phiên), nghỉ ngẫu nhiên quanh mức đặt. Máy tạo tải, PostgreSQL và ứng dụng **chạy chung 4 lõi** nên kết quả thận trọng hơn môi trường tách máy.

### 3a. 1 bản chạy, 150 phiên, nhịp dày (~0,5 giây/lượt) — CHƯA ĐẠT
Nghẽn CPU một tiến trình Node (PostgreSQL gần như rảnh).

```
| Thao tác | Số lượt | p50 (ms) | p95 (ms) | p99 (ms) | Lỗi |
|---|---:|---:|---:|---:|---:|
| Đăng nhập (Argon2id) | 150 | 1298 | 1579 | 1778 | 0.00% |
| Trang Tự đánh giá | 150 | 742 | 873 | 881 | 0.00% |
| Trang Tổng quan | 3395 | 294 | 2752 | 4548 | 0.00% |
| API chi tiết hồ sơ | 3395 | 181 | 2948 | 4780 | 0.00% |
| Trang hồ sơ (SSR) | 3395 | 273 | 2318 | 4456 | 0.00% |
| Trang Báo cáo | 271 | 428 | 2962 | 5363 | 0.00% |
| Lưu nháp điểm | 645 | 584 | 3047 | 4899 | 0.00% |

Tổng 11401 yêu cầu trong 62s (182.9 req/s), tỷ lệ lỗi 0.00%
```

Đã xử lý: gộp truy vấn phiên + người dùng; lưu nháp không đọc lại hồ sơ; chạy nhiều bản (Replicas).

### 3b. 3 bản chạy, 150 phiên, nhịp dày — ĐẠT (mọi thao tác p95 < 2 giây, 0% lỗi)

```
| Thao tác | Số lượt | p50 (ms) | p95 (ms) | p99 (ms) | Lỗi |
|---|---:|---:|---:|---:|---:|
| Đăng nhập (Argon2id) | 150 | 1374 | 1555 | 1988 | 0.00% |
| Trang Tự đánh giá | 150 | 400 | 773 | 860 | 0.00% |
| Trang Tổng quan | 5242 | 295 | 989 | 1822 | 0.00% |
| API chi tiết hồ sơ | 5242 | 146 | 1024 | 1851 | 0.00% |
| Trang hồ sơ (SSR) | 5242 | 300 | 918 | 1908 | 0.00% |
| Lưu nháp điểm | 948 | 697 | 1466 | 2596 | 0.00% |
| Trang Báo cáo | 417 | 430 | 1055 | 1714 | 0.00% |

Tổng 17391 yêu cầu trong 61s (283.1 req/s), tỷ lệ lỗi 0.00%
```

### 3c. 3 bản chạy, 200 phiên, nhịp thực tế (~3 giây/lượt) — ĐẠT

```
| Thao tác | Số lượt | p50 (ms) | p95 (ms) | p99 (ms) | Lỗi |
|---|---:|---:|---:|---:|---:|
| Đăng nhập (Argon2id) | 200 | 1273 | 1536 | 1550 | 0.00% |
| Trang Tự đánh giá | 200 | 343 | 756 | 902 | 0.00% |
| Trang Tổng quan | 3745 | 18 | 370 | 468 | 0.00% |
| API chi tiết hồ sơ | 3745 | 17 | 182 | 617 | 0.00% |
| Trang hồ sơ (SSR) | 3745 | 25 | 198 | 778 | 0.00% |
| Lưu nháp điểm | 882 | 46 | 259 | 866 | 0.00% |
| Trang Báo cáo | 370 | 33 | 167 | 837 | 0.00% |

Tổng 12887 yêu cầu trong 64s (200.0 req/s), tỷ lệ lỗi 0.00%
```

### 3d. 3 bản chạy, 200 phiên, nhịp dày (~280 yêu cầu/giây) — VƯỢT NGƯỠNG trên máy 4 lõi

```
| Thao tác | Số lượt | p50 (ms) | p95 (ms) | p99 (ms) | Lỗi |
|---|---:|---:|---:|---:|---:|
| Đăng nhập (Argon2id) | 200 | 1998 | 2306 | 2385 | 0.00% |
| Trang Tự đánh giá | 200 | 526 | 1116 | 1297 | 0.00% |
| Trang Tổng quan | 5150 | 355 | 1714 | 3372 | 0.00% |
| API chi tiết hồ sơ | 5150 | 177 | 2035 | 3469 | 0.00% |
| Trang hồ sơ (SSR) | 5150 | 362 | 2072 | 3744 | 0.00% |
| Lưu nháp điểm | 909 | 789 | 2633 | 4521 | 0.00% |
| Trang Báo cáo | 403 | 515 | 2569 | 3984 | 0.00% |

Tổng 17162 yêu cầu trong 62s (278.9 req/s), tỷ lệ lỗi 0.00%
```

Nhận xét: 0% lỗi ở mọi mức; tại 200 phiên nhịp dày máy thử bão hòa CPU → p95 lưu nháp/báo cáo 2,0–2,6 giây. Trên Railway cần đo lại và tăng Replicas/CPU nếu tải thực tế ở mức này. Đăng nhập chậm hơn có chủ đích (Argon2id ~19 MB RAM/lần) và chỉ xảy ra một lần mỗi phiên. **Tải minh chứng** đi thẳng tới kho S3 bằng liên kết ký, không qua máy chủ ứng dụng — cần đo riêng trên bucket Railway. **1.000 phiên đồng thời chưa thử** (chờ công ty xác nhận yêu cầu).

## 4. Sao lưu và khôi phục thử

| Bước | Kết quả |
|---|---|
| `backup.sh`: pg_dump + bản sao kho minh chứng + SHA256SUMS | 1,1 MB ✓ |
| `restore.sh` vào CSDL mới `tdkt_restore` | Khớp: 1.000 tài khoản, 1.007 hồ sơ, 11.422 điểm thành phần, 3.817 dòng nhật ký, tổng điểm chốt 30.020,42 ✓ |
| So khớp kho minh chứng | Khớp từng byte (SHA-256) ✓ |
| Làm hỏng bản sao lưu rồi khôi phục | Phát hiện sai lệch, **dừng**, mã thoát 1 ✓ |

Trong lúc thử đã phát hiện và sửa lỗi của chính script: tệp SHA256SUMS tự liệt kê nó nên luôn báo sai, và script vẫn khôi phục tiếp dù kiểm tra hỏng. Bản hiện tại đã sửa và kiểm lại như bảng trên.

**Chưa thực hiện trên Railway** (PostgreSQL + Bucket thật) — bắt buộc làm trước đợt thật.

## Kiểm thử trên staging Railway (03/12/2026)

**Môi trường:** Railway, vùng Singapore (asia-southeast1). Dịch vụ web 1 bản chạy (Railpack, Node 22, Next.js 15), PostgreSQL 18 (template Railway), Bucket Railway (S3-compatible, riêng tư). Dữ liệu: seed mô phỏng 1.000 CBNV, 1.007 hồ sơ/phiếu.
**Máy phát tải:** container đám mây đặt ngoài Railway, đi qua proxy HTTPS (độ trễ mạng nền ~280 ms mỗi yêu cầu đã nằm trong số đo).

### Tải: 150 phiên đồng thời, 60 giây, nghỉ ~3 giây giữa lượt

| Thao tác | Số lượt | p50 (ms) | p95 (ms) | p99 (ms) | Lỗi |
|---|---:|---:|---:|---:|---:|
| Đăng nhập (Argon2id) — 150 người cùng một giây | 150 | 1515 | 3575 | 4006 | 0% |
| Trang Tự đánh giá (lượt đầu, ngay sau đợt đăng nhập dồn) | 150 | 678 | 2772 | 3208 | 0% |
| Trang Tổng quan | 2098 | 311 | 614 | 2376 | 0% |
| API chi tiết hồ sơ | 2098 | 307 | 476 | 904 | 0% |
| Trang hồ sơ (SSR) | 2098 | 320 | 511 | 719 | 0% |
| Lưu nháp điểm | 480 | 344 | 698 | 1014 | 0% |
| Trang Báo cáo | 201 | 327 | 594 | 718 | 0% |

Tổng 7.275 yêu cầu trong 65 giây (111,9 req/s), tỷ lệ lỗi 0%.

**Đánh giá:** các thao tác nghiệp vụ chính đạt p95 < 2 giây. Riêng kịch bản 150 người bấm đăng nhập trong cùng một giây vượt 2 giây do băm Argon2id chiếm CPU của 1 bản chạy. Khi vận hành thật nên đặt 2–3 bản chạy (Replicas) cho production; phiên lưu trong CSDL nên không cần sticky session.

### Minh chứng trên Bucket thật

- Tải lên PDF: thành công (lưu vào bucket riêng tư).
- Cấp liên kết tải sau kiểm tra quyền (`/api/evidence/:id` → 302 tới URL ký 60 giây): 0,39–0,49 giây (5 lần đo).
- CBNV khác (NV0002) xin tải minh chứng của NV0001: **404** (bị chặn).
- Tải tệp trực tiếp từ bucket: **chưa đo được** — máy phát tải không được phép truy cập host bucket. Cần đo lại từ mạng công ty.

### Chưa thực hiện trên Railway
- Sao lưu/khôi phục thử (đã làm trên môi trường phát triển; cần chạy `scripts/backup.sh`/`restore.sh` với CSDL + bucket staging).
- 1.000 phiên đồng thời (chờ công ty xác nhận yêu cầu).
