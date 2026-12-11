# Hệ thống thi đua – khen thưởng

Web app nội bộ tiếng Việt, dùng tốt trên máy tính và điện thoại. Quy trình **đại diện đơn vị – 3 cấp** (không có tự đánh giá):

- **Công trình (cụm):** đại diện cụm (Cấp 1) chấm **KPI tập thể cụm** (mẫu V8) và đề xuất & chấm từng cá nhân theo **bộ KPI của chức danh** (33 bộ, mẫu B4).
- **Văn phòng (Khối/Ban):** đại diện lập **phiếu tự luận tập thể** và đề xuất & điền **phiếu tự luận cá nhân**.
- **Cấp 2 – Ban Kiểm soát** rà soát mọi khu vực (giữ nguyên / điều chỉnh / trả lại) → **Cấp 3 – Ban Lãnh đạo** xác nhận & chốt (kết quả = cấp 2).
- **Báo cáo:** đại diện xem khu vực mình; BKS, Ban Lãnh đạo, HĐQT và người được cấp *Xem báo cáo* xem toàn bộ — có xếp hạng, xếp loại, xuất Excel.
- Chỉ ~20 **tài khoản đánh giá** đăng nhập; CBNV là danh sách được đánh giá.

> ⚠️ **Dữ liệu trong `prisma/seed.ts` là MINH HỌA** (mã `DM-…`, nhãn `[MH]`/`[MINH HỌA]`) — chỉ dùng cho máy dev/staging, tự từ chối chạy khi `APP_ENV=production`.

## Công nghệ

| Thành phần | Lựa chọn |
|---|---|
| Ứng dụng | Next.js 15 (App Router) + TypeScript, Tailwind CSS 4 |
| CSDL | PostgreSQL 16 + Prisma 6 (migrations trong `prisma/migrations`) |
| Mật khẩu | Argon2id (`@node-rs/argon2`, tham số OWASP) |
| Excel | ExcelJS (nhập CBNV, nhập/xuất phiếu KPI, xuất báo cáo) |
| Kiểm thử | Vitest (tích hợp với PostgreSQL thật), Playwright (đầu-cuối), script tải `scripts/loadtest.mjs` |

## Cấu trúc

```
prisma/schema.prisma        Mô hình dữ liệu (tổ chức, tài khoản, đại diện đơn vị, mẫu KPI/tự luận, đợt, phiếu, nhật ký)
prisma/seed.ts              Dữ liệu minh họa (chỉ dev/staging)
src/lib/                    Lõi: phiên, phân quyền, quy trình 3 cấp (levels.ts), nhật ký, logger che thông tin
src/server/kpi/             Công thức tính điểm: KPI cụm (V8), KPI chức danh (B4), phiếu tự luận
src/server/services/        Nghiệp vụ: accounts, org, periods, proposals, site-kpi*, bch-kpi*, essay, votes, reports, simulation
src/app/api/                API — MỌI API kiểm tra quyền tại máy chủ
src/app/(app)/              Giao diện theo vai trò
tests/                      Kiểm thử tích hợp (PostgreSQL thật)
scripts/                    loadtest.mjs, backup.sh, restore.sh, make-template.ts
docs/                       Hướng dẫn quản trị, bằng chứng kiểm thử, file mẫu Excel
```

## Màn hình chính

| Đường dẫn | Dành cho |
|---|---|
| `/tong-quan`, `/bao-cao` | Tổng quan, báo cáo chi tiết (xếp hạng, xếp loại, xuất Excel) — đại diện: khu vực mình; BKS / Lãnh đạo / HĐQT / Xem báo cáo: toàn bộ |
| `/de-xuat` | Đại diện đơn vị: đề xuất người & mở phiếu chấm |
| `/kpi-cum`, `/kpi-bch`, `/phieu-tu-luan` | Phiếu KPI cụm, KPI cá nhân theo chức danh, phiếu tự luận — theo lượt Cấp 1 → 2 → 3 |
| `/binh-chon` | Bình chọn phòng/ban/khối (nếu đợt có) |
| `/ban-lanh-dao` | Chủ tịch HĐQT / quản trị chọn người giữ vai trò Cấp 3 |
| `/quan-tri/…` | Tổ chức, tài khoản & vai trò, hệ quy chiếu, đợt xét, bình chọn, mô phỏng, nhật ký |

Chi tiết vận hành: [docs/HUONG_DAN_QUAN_TRI.md](docs/HUONG_DAN_QUAN_TRI.md).

## Chạy trên máy (phát triển)

Yêu cầu: Node.js ≥ 20.18, PostgreSQL 16.

```bash
cp .env.example .env    # sửa DATABASE_URL; đặt STORAGE_DRIVER=local, LOCAL_STORAGE_SECRET (≥32 ký tự), SEED_DEMO_PASSWORD
npm install
npx prisma migrate deploy
npm run db:seed          # dữ liệu minh họa (vài giây)
npm run dev              # http://localhost:3000
```

Tài khoản demo sau khi seed — đăng nhập bằng ID (phần trước `@demo.vn`), mật khẩu = `SEED_DEMO_PASSWORD`:

| ID | Vai trò demo |
|---|---|
| `qt0001` | Chủ quản trị |
| `tp01` | Cấp 1 – đại diện Cụm Hà Nội và Khối Thi công |
| `bks01` | Cấp 2 – Ban Kiểm soát |
| `gd0001` | Cấp 3 – Ban Lãnh đạo |
| `hdqt01` | HĐQT — xem báo cáo tổng thể |

CBNV (`nv…`) chỉ là danh sách được đánh giá, không đăng nhập.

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
| `STORAGE_DRIVER`, `S3_*` | Kho tệp riêng tư (giữ cho kiểm tra sức khoẻ; luồng minh chứng cũ đã gỡ) |
| `ARCHIVE_GITHUB_REPO`, `ARCHIVE_GITHUB_TOKEN` | Kho GitHub **riêng tư** lưu bản sao dữ liệu khi quản trị xoá |
| `MAIL_FROM` + `RESEND_API_KEY` | Gửi email đặt lại mật khẩu |
| `SESSION_IDLE_HOURS`, `SESSION_MAX_HOURS`, `TEMP_PASSWORD_HOURS` | Phiên và hạn mật khẩu tạm |
| `SEED_DEMO_PASSWORD`, `SEED_ALL_USERS_PASSWORD` | Chỉ dùng khi tạo dữ liệu minh họa (dev/staging) |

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
- Phạm vi xem tính tại máy chủ: đại diện chỉ thấy/chấm đơn vị được giao; Cấp 2/Cấp 3 theo vai trò; không tự đề xuất & chấm chính mình.
- Chống ghi đè/nộp trùng: transaction + ràng buộc duy nhất (một phiếu/người/đợt) + khóa lạc quan theo `version`.
- Xoá tài khoản, danh mục, đợt: lưu bản sao (kho GitHub riêng tư hoặc Nhật ký) trước khi xoá.
