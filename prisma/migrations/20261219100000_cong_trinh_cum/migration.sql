-- Công trình (BCH) thuộc từng cụm công trình — nhập từ file "Thông tin cụm công trình"
-- CreateTable
CREATE TABLE "SiteProject" (
    "id" TEXT NOT NULL,
    "siteId" TEXT NOT NULL,
    "code" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "parts" TEXT,
    "order" INTEGER NOT NULL DEFAULT 0,

    CONSTRAINT "SiteProject_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "SiteProject_code_key" ON "SiteProject"("code");

-- CreateIndex
CREATE INDEX "SiteProject_siteId_idx" ON "SiteProject"("siteId");

-- AddForeignKey
ALTER TABLE "SiteProject" ADD CONSTRAINT "SiteProject_siteId_fkey" FOREIGN KEY ("siteId") REFERENCES "Site"("id") ON DELETE CASCADE ON UPDATE CASCADE;

