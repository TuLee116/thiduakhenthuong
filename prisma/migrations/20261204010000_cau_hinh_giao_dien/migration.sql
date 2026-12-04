-- Cấu hình giao diện do quản trị chỉnh (nội dung văn bản, bố cục)
CREATE TABLE "SiteSetting" (
    "key" TEXT NOT NULL,
    "value" JSONB NOT NULL,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    "updatedById" TEXT,
    CONSTRAINT "SiteSetting_pkey" PRIMARY KEY ("key")
);
