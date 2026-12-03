# Hệ thống thi đua – khen thưởng

Web app nội bộ tiếng Việt cho khoảng 1.000 CBNV, dùng tốt trên máy tính và điện thoại: tự đánh giá, duyệt nhiều cấp, chốt kết quả, phiếu đánh giá phòng ban, báo cáo và đề xuất khen thưởng.

> ⚠️ **Dữ liệu trong `prisma/seed.ts` là MÔ PHỎNG** (gắn nhãn `[MINH HỌA]`). Bộ tiêu chí, trọng số, ngưỡng xếp loại, điều kiện danh hiệu, tuyến duyệt và người chốt **phải được xác nhận theo quy chế** trước khi mở đợt thật. Xem [Nội dung chờ xác nhận](#nội-dung-chờ-xác-nhận).

## Công nghệ

| Thành phần | Lựa chọn |
|---|---|
| Ứng dụng | Next.js 15 (App Router) + TypeScript, Tailwind CSS 4 |
| CSDL | PostgreSQL 16 + Prisma 6 (migrations trong `prisma/migrations`) |
| Mật khẩu | Argon2id (`@node-rs/argon2`, tham số OWASP) |
| Minh chứng | Kho S3-compatible riêng tư (Railway Bucket / R2 / MinIO / AWS S3), liên kết tải ký ngắn hạn |
| Excel | ExcelJS (nhập CBNV, xuất kết quả) |
| Kiểm thử | Vitest (tích hợp với PostgreSQL thật), Playwright (đầu-cuối), script tải `scripts/loadtest.mjs` |

## Cấu trúc

```
prisma/schema.prisma        Mô hình dữ liệu (tổ chức, tài khoản, hệ quy chiếu, đợt, hồ sơ, nhật ký)
prisma/seed.ts              Dữ liệu mô phỏng 1.000 CBNV (chỉ staging)
src/lib/                    Lõi: phiên, phân quyền, tính điểm, lưu trữ, nhật ký, logger che thông tin
src/server/services/        Nghiệp vụ: accounts, importExcel, periods, evaluations, evidence, reports
src/app/api/                API — MỌI API kiểm tra quyền tại máy chủ
src/app/(app)/              Giao diện theo vai trò
tests/                      Kiểm thử nghiệm thu (52 ca)
scripts/                    loadtest.mjs, backup.sh, restore.sh, make-template.ts
docs/                       Hướng dẫn quản trị, bằng chứng kiểm thử, file mẫu Excel
```

## Màn hình chính

| Đường dẫn | Dành cho |
|---|---|
| `/bks` | Màn hình tổng hệ thống — chỉ cấp bậc/chức vụ được phân quyền (Quản trị → Quyền màn hình tổng) |
| `/danhgia/bch` | Cấp đánh giá ngoài công trình (Cụm công trình / Công trình) |
| `/danhgia/vp` | Cấp đánh giá trong văn phòng + bình chọn phòng/ban/khối cho cấp BĐH – BTGĐ |

Chi tiết cấu hình bình chọn: [docs/HUONG_DAN_QUAN_TRI.md](docs/HUONG_DAN_QUAN_TRI.md) mục 6a, 6b.

## Chạy trên máy (phát triển)

Yêu cầu: Node.js ≥ 20.18, PostgreSQL 16.

```bash
cp .env.example .env    # sửa DATABASE_URL; đặt STORAGE_DRIVER=local, LOCAL_STORAGE_SECRET (≥32 ký tự), SEED_DEMO_PASSWORD
npm install
npx prisma migrate deploy
npm run db:seed          # dữ liệu mô phỏng 1.000 CBNV (~45 giây)
npm run dev              # http://localhost:3000
```

Tài khoản demo sau khi seed — đăng nhập bằng email `<mã chữ thường>@demo.vn`, vd `qt0001@demo.vn` (mật khẩu = `SEED_DEMO_PASSWORD`):

| Mã | Vai trò demo |
|---|---|
| `QT0001` | Chủ quản trị |
| `GD0001` | Giám đốc — chốt phiếu phòng ban, xem báo cáo toàn công ty |
| `BDH01` | BĐH Khối Thi công — chấm phiếu phòng ban, chốt hồ sơ cá nhân của khối |
| `TP01` | Trưởng phòng Kỹ thuật (CBQL) |
| `TP08` | Trưởng phòng Nhân sự — xem báo cáo toàn công ty |
| `CHT05` | Chỉ huy trưởng (BCH) Công trình A |
| `NV0001` | Kỹ sư Phòng Kỹ thuật làm tại Cụm miền Trung → Công trình A (tuyến BCH → TP → chốt) |
| `NV0002` | Chuyên viên văn phòng (tuyến TP → chốt) |
| `NV0003` | Kỹ sư kiêm nhiệm 2 công trình (đầu mối theo đợt) |

Các tài khoản khác ở trạng thái “chưa cấp” — quản trị cấp mã tạm trong **Quản trị → Tài khoản**.

## Kiểm tra chất lượng

```bash
npm run lint
npm run typecheck
npm test                 # cần PostgreSQL; mặc định dùng CSDL tdkt_test (TEST_DATABASE_URL)
npm run build
```

CI (`.github/workflows/ci.yml`) chạy lint → kiểm tra kiểu → test (kèm PostgreSQL) → build cho mọi push/PR.

Bằng chứng kiểm thử chi tiết: [docs/KIEM_THU.md](docs/KIEM_THU.md).

## Biến môi trường

Xem đầy đủ trong [`.env.example`](.env.example). Quan trọng:

| Biến | Ý nghĩa |
|---|---|
| `DATABASE_URL` | Chuỗi kết nối PostgreSQL. Có thể thêm `?connection_limit=10` cho mỗi bản chạy |
| `APP_URL` | URL công khai (dùng kiểm tra Origin chống CSRF) |
| `APP_ENV` | `staging` (hiện băng rôn “dữ liệu minh họa”) hoặc `production` |
| `ADMIN_MFA_REQUIRED` | `true` khi vận hành thật — bắt buộc TOTP cho chức năng quản trị |
| `STORAGE_DRIVER` | `s3` trên staging/production |
| `S3_ENDPOINT`, `S3_REGION`, `S3_BUCKET`, `S3_ACCESS_KEY_ID`, `S3_SECRET_ACCESS_KEY` | Kho minh chứng riêng tư |
| `EVIDENCE_MAX_MB`, `EVIDENCE_URL_TTL_SECONDS` | Giới hạn dung lượng tệp, thời hạn liên kết tải (mặc định 10 MB, 60 giây) |
| `SESSION_IDLE_HOURS`, `SESSION_MAX_HOURS`, `TEMP_PASSWORD_HOURS` | Phiên và hạn mật khẩu tạm |
| `SEED_DEMO_PASSWORD`, `SEED_ALL_USERS_PASSWORD` | Chỉ dùng khi tạo dữ liệu mô phỏng (staging) |

Không commit `.env` hay bất kỳ bí mật nào. GitHub chỉ lưu mã nguồn và dữ liệu mẫu.

## Triển khai Railway

Tạo **2 môi trường tách biệt** trong cùng project Railway: `staging` và `production`. Mỗi môi trường gồm:

1. **Dịch vụ web** từ repo GitHub (nhánh `main`; staging có thể dùng nhánh riêng). `railway.json` đã khai báo: build `npm run build`, chạy migration trước khi triển khai (`preDeployCommand`), start `npm run start`, health check `/api/health`.
2. **PostgreSQL** (plugin Railway) → đặt `DATABASE_URL=${{Postgres.DATABASE_URL}}`.
3. **Bucket** (S3-compatible, riêng tư) → điền `S3_*` từ thông tin bucket.
4. Biến môi trường theo `.env.example`. Production: `APP_ENV=production`, `ADMIN_MFA_REQUIRED=true`.
5. Chỉ **staging**: chạy dữ liệu mô phỏng một lần — `railway run --environment staging npm run db:seed` (đặt `SEED_DEMO_PASSWORD`). Seed tự từ chối chạy khi `APP_ENV=production`.

Mở rộng tải: phiên lưu trong CSDL nên có thể tăng số bản chạy (Replicas) mà không cần sticky session. Kết quả đo: 3 bản chạy đạt p95 < 2 giây với 150 phiên đồng thời nhịp dày (xem docs/KIEM_THU.md).

Khởi tạo production lần đầu (không seed demo): tạo chủ quản trị đầu tiên **qua web** — đặt biến `SETUP_TOKEN` (≥ 24 ký tự) trên Railway rồi mở `/khoi-tao` (tự khóa khi đã có quản trị; xem docs/HUONG_DAN_QUAN_TRI.md mục 1). Sau đó tạo danh mục trong **Quản trị → Tổ chức** và nhập CBNV bằng Excel. Cách dòng lệnh dự phòng:

```bash
railway run --environment production -- env BOOTSTRAP_EMAIL=ten@congty.vn BOOTSTRAP_NAME="Họ tên" npm run admin:bootstrap
```

Script từ chối chạy nếu đã có chủ quản trị; mật khẩu tạm in ra màn hình người chạy đúng một lần. Chi tiết: [docs/HUONG_DAN_QUAN_TRI.md](docs/HUONG_DAN_QUAN_TRI.md).

## Sao lưu và khôi phục

```bash
DATABASE_URL=... STORAGE_DRIVER=s3 S3_BUCKET=... S3_ENDPOINT=... AWS_ACCESS_KEY_ID=... AWS_SECRET_ACCESS_KEY=... ./scripts/backup.sh backups
TARGET_DATABASE_URL=<CSDL rỗng để thử> TARGET_S3_BUCKET=<bucket thử> ... ./scripts/restore.sh backups/<thời_điểm>
```

`backup.sh` tạo `pg_dump` + bản sao kho minh chứng + `SHA256SUMS`; `restore.sh` kiểm tra toàn vẹn và **dừng nếu sai lệch**. Đã thử khôi phục toàn phần trên môi trường phát triển (docs/KIEM_THU.md). **Bắt buộc thử lại trên staging Railway trước đợt thật.**

## Bảo mật đã áp dụng

- Mật khẩu tự đặt: tối thiểu 6 ký tự, có đủ chữ thường, chữ hoa, số, ký tự đặc biệt, không chứa ID đăng nhập.
- Mật khẩu băm Argon2id; mật khẩu đã đổi không thể xem/xuất, kể cả quản trị. Mật khẩu tạm ngẫu nhiên 12 ký tự, có hạn, hiển thị đúng 1 lần, bắt buộc đổi trước khi vào nghiệp vụ (chặn cả ở API).
- Cấp lại mã tạm, khóa tài khoản, đổi vai trò → thu hồi mọi phiên liên quan.
- Giới hạn đăng nhập: 5 lần sai/tài khoản/15 phút, 30 lần/IP/15 phút; thông báo lỗi chung.
- Cookie phiên `HttpOnly`, `SameSite=Lax`, `Secure` khi production; token lưu dạng băm SHA-256; hết hạn theo thời gian không hoạt động và tuyệt đối.
- Kiểm tra Origin cho mọi yêu cầu thay đổi dữ liệu (chống CSRF); header bảo mật (`X-Frame-Options`, `nosniff`…).
- MFA (TOTP) cho chức năng quản trị khi `ADMIN_MFA_REQUIRED=true`.
- Logger và nhật ký tự che các trường mật khẩu/token/secret.
- Tách quyền quản trị tài khoản và quyền chấm/chốt: quản trị **không** xem nội dung chấm, điểm hay minh chứng (chỉ xem tiến độ) trừ khi được giao thêm vai trò chấm/xem.
- Chặn tự duyệt, tự chốt (kiểm tra khi mở đợt và khi chuyển người duyệt).
- Minh chứng: giới hạn loại (PDF, JPG, PNG, XLSX, DOCX) + kiểm tra chữ ký tệp chống đổi đuôi, tối đa 10 MB, lưu riêng tư, chỉ cấp liên kết 60 giây sau kiểm tra quyền.
- Chống ghi đè/nộp trùng: transaction + ràng buộc duy nhất `(đợt, CBNV)` + khóa lạc quan theo `version`.

## Nội dung chờ xác nhận

Bản demo hỗ trợ cấu hình cả hai phương án; cần lãnh đạo/Hội đồng TĐKT chốt trước đợt thật:

1. **Tuyến duyệt CBNV công trường thuộc phòng ban**: BCH và Trưởng phòng duyệt **nối tiếp** (demo: Cụm miền Trung) hay chỉ định **một người duyệt chính** (demo: Cụm miền Bắc/Nam).
2. **Ai chốt phiếu cá nhân, ai chốt phiếu tập thể** (demo: BĐH khối chốt cá nhân; Giám đốc chốt phòng ban).
3. **Phạm vi từng BĐH chức năng**, bộ tiêu chí chính thức, trọng số, ngưỡng xếp loại, điều kiện danh hiệu, tỷ lệ đưa điểm cá nhân vào điểm tập thể (demo 30%).
4. Quy tắc khi **không có đầu việc đến hạn** (demo: “không áp dụng”, quy đổi thang điểm; có thể đổi sang đủ điểm hoặc 0 điểm).
5. Có cần kiểm thử **1.000 phiên đồng thời** hay không (hiện đã đo 150–200).
