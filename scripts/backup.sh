#!/usr/bin/env bash
# Sao lưu PostgreSQL + kho minh chứng. Dùng: DATABASE_URL=... ./scripts/backup.sh [thư_mục_đích]
# Kho S3: cần aws CLI và S3_BUCKET, S3_ENDPOINT, AWS_ACCESS_KEY_ID, AWS_SECRET_ACCESS_KEY.
set -euo pipefail
OUT="${1:-backups}/$(date +%Y%m%d-%H%M%S)"
mkdir -p "$OUT"
echo "→ pg_dump"
pg_dump "$DATABASE_URL" --format=custom --no-owner --no-privileges --file "$OUT/db.dump"
if [ "${STORAGE_DRIVER:-s3}" = "s3" ]; then
  echo "→ Sao chép bucket $S3_BUCKET"
  aws s3 sync "s3://$S3_BUCKET" "$OUT/evidence" --endpoint-url "$S3_ENDPOINT" --only-show-errors
else
  echo "→ Sao chép kho cục bộ ${LOCAL_STORAGE_DIR:-.storage}"
  mkdir -p "$OUT/evidence" && cp -a "${LOCAL_STORAGE_DIR:-.storage}/." "$OUT/evidence/" 2>/dev/null || true
fi
SUMS=$(cd "$OUT" && find . -type f -print0 | sort -z | xargs -0 sha256sum)
printf "%s\n" "$SUMS" > "$OUT/SHA256SUMS"
echo "✓ Sao lưu tại $OUT ($(du -sh "$OUT" | cut -f1))"
