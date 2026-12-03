#!/bin/sh
# Chạy trước mỗi lần triển khai trên Railway.
# 1) Áp dụng migration.  2) Chỉ khi SEED_ON_DEPLOY=true (staging): tạo dữ liệu mô phỏng.
#    Seed tự bỏ qua nếu CSDL đã có dữ liệu và tự từ chối khi APP_ENV=production.
set -e
npx prisma migrate deploy
if [ "$SEED_ON_DEPLOY" = "true" ]; then
  npm run db:seed
fi
