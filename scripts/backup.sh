#!/usr/bin/env bash
# Sao lưu PostgreSQL. Dùng: DATABASE_URL=... ./scripts/backup.sh [thư_mục_đích]
set -euo pipefail
OUT="${1:-backups}/$(date +%Y%m%d-%H%M%S)"
mkdir -p "$OUT"
echo "→ pg_dump"
pg_dump "$DATABASE_URL" --format=custom --no-owner --no-privileges --file "$OUT/db.dump"
SUMS=$(cd "$OUT" && find . -type f -print0 | sort -z | xargs -0 sha256sum)
printf "%s\n" "$SUMS" > "$OUT/SHA256SUMS"
echo "✓ Sao lưu tại $OUT ($(du -sh "$OUT" | cut -f1))"
