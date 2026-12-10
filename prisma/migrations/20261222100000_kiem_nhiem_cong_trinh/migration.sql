-- Nhân sự gắn 1 hoặc NHIỀU công trình (kiêm nhiệm nhiều công trình trong cùng 1 cụm → cụm đánh giá).
-- Chuyển User.projectId (1 công trình) sang bảng nối nhiều–nhiều, giữ nguyên dữ liệu đã có.
CREATE TABLE "_UserProjects" (
    "A" TEXT NOT NULL,
    "B" TEXT NOT NULL,

    CONSTRAINT "_UserProjects_AB_pkey" PRIMARY KEY ("A","B")
);
CREATE INDEX "_UserProjects_B_index" ON "_UserProjects"("B");
ALTER TABLE "_UserProjects" ADD CONSTRAINT "_UserProjects_A_fkey" FOREIGN KEY ("A") REFERENCES "SiteProject"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "_UserProjects" ADD CONSTRAINT "_UserProjects_B_fkey" FOREIGN KEY ("B") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

INSERT INTO "_UserProjects" ("A", "B") SELECT "projectId", "id" FROM "User" WHERE "projectId" IS NOT NULL;

ALTER TABLE "User" DROP CONSTRAINT "User_projectId_fkey";
ALTER TABLE "User" DROP COLUMN "projectId";
