#!/usr/bin/env bash
# Khôi phục vào CSDL ĐÍCH (nên là CSDL mới/rỗng để thử). Dùng: TARGET_DATABASE_URL=... ./scripts/restore.sh backups/<thời_điểm>
set -euo pipefail
SRC="$1"
if ! ( cd "$SRC" && sha256sum --quiet -c SHA256SUMS ); then echo "✖ Bản sao lưu bị sai lệch — DỪNG khôi phục" >&2; exit 1; fi
echo "✓ Kiểm tra toàn vẹn SHA256"
pg_restore --dbname "$TARGET_DATABASE_URL" --no-owner --no-privileges --exit-on-error "$SRC/db.dump"
echo "✓ Khôi phục xong"
