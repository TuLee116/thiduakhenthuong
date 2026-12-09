-- AlterTable
ALTER TABLE "Period" ADD COLUMN     "siteKpiTemplateId" TEXT;

-- CreateTable
CREATE TABLE "SiteKpiTemplate" (
    "id" TEXT NOT NULL,
    "code" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "config" JSONB NOT NULL,
    "active" BOOLEAN NOT NULL DEFAULT true,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "SiteKpiTemplate_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "SiteKpiAssignment" (
    "id" TEXT NOT NULL,
    "periodId" TEXT NOT NULL,
    "siteId" TEXT NOT NULL,
    "preparerId" TEXT NOT NULL,
    "checkerId" TEXT NOT NULL,
    "finalizerId" TEXT NOT NULL,

    CONSTRAINT "SiteKpiAssignment_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "SiteKpiSheet" (
    "id" TEXT NOT NULL,
    "periodId" TEXT NOT NULL,
    "siteId" TEXT NOT NULL,
    "config" JSONB NOT NULL,
    "snapshot" JSONB NOT NULL DEFAULT '{}',
    "status" "EvalStatus" NOT NULL DEFAULT 'DRAFT',
    "stage" INTEGER NOT NULL DEFAULT 0,
    "preparerId" TEXT NOT NULL,
    "checkerId" TEXT NOT NULL,
    "finalizerId" TEXT NOT NULL,
    "returnReason" TEXT,
    "submittedAt" TIMESTAMP(3),
    "finalizedAt" TIMESTAMP(3),
    "version" INTEGER NOT NULL DEFAULT 1,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "SiteKpiSheet_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "SiteKpiEntry" (
    "id" TEXT NOT NULL,
    "sheetId" TEXT NOT NULL,
    "stage" INTEGER NOT NULL,
    "input" JSONB NOT NULL,
    "byUserId" TEXT,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "SiteKpiEntry_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "SiteKpiTemplate_code_key" ON "SiteKpiTemplate"("code");

-- CreateIndex
CREATE UNIQUE INDEX "SiteKpiAssignment_periodId_siteId_key" ON "SiteKpiAssignment"("periodId", "siteId");

-- CreateIndex
CREATE INDEX "SiteKpiSheet_preparerId_idx" ON "SiteKpiSheet"("preparerId");

-- CreateIndex
CREATE INDEX "SiteKpiSheet_checkerId_idx" ON "SiteKpiSheet"("checkerId");

-- CreateIndex
CREATE INDEX "SiteKpiSheet_finalizerId_idx" ON "SiteKpiSheet"("finalizerId");

-- CreateIndex
CREATE UNIQUE INDEX "SiteKpiSheet_periodId_siteId_key" ON "SiteKpiSheet"("periodId", "siteId");

-- CreateIndex
CREATE UNIQUE INDEX "SiteKpiEntry_sheetId_stage_key" ON "SiteKpiEntry"("sheetId", "stage");

-- AddForeignKey
ALTER TABLE "Period" ADD CONSTRAINT "Period_siteKpiTemplateId_fkey" FOREIGN KEY ("siteKpiTemplateId") REFERENCES "SiteKpiTemplate"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "SiteKpiAssignment" ADD CONSTRAINT "SiteKpiAssignment_periodId_fkey" FOREIGN KEY ("periodId") REFERENCES "Period"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "SiteKpiSheet" ADD CONSTRAINT "SiteKpiSheet_periodId_fkey" FOREIGN KEY ("periodId") REFERENCES "Period"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "SiteKpiSheet" ADD CONSTRAINT "SiteKpiSheet_siteId_fkey" FOREIGN KEY ("siteId") REFERENCES "Site"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "SiteKpiEntry" ADD CONSTRAINT "SiteKpiEntry_sheetId_fkey" FOREIGN KEY ("sheetId") REFERENCES "SiteKpiSheet"("id") ON DELETE CASCADE ON UPDATE CASCADE;


-- Mẫu KPI cụm công trình V8 (nạp từ file KPI_15_cum_CT_BCH_V8) — không ghi đè nếu đã có
INSERT INTO "SiteKpiTemplate" ("id", "code", "name", "config", "active", "updatedAt") VALUES (gen_random_uuid()::text, 'V8', 'KPI tập thể Cụm công trình – V8', '{"weights":{"tc1":35,"tc2":10,"tc3":55},"groups":[{"code":"I","name":"AN TOÀN","max":30},{"code":"II","name":"CHẤT LƯỢNG","max":25},{"code":"III","name":"TIẾN ĐỘ","max":25},{"code":"IV","name":"HIỆU QUẢ","max":20}],"criteria":[{"code":"I.1","group":"I","name":"Số vụ tai nạn lao động nghiêm trọng (tử vong hoặc bị thương nặng theo phân loại của pháp luật) trên công trường","short":"TNLĐ nghiêm trọng","unit":"Vụ","method":"CL","target":0,"maxScore":8,"allowNa":false,"resetK":true,"naWhen":"","hint":"Đếm số vụ trong năm; không phát sinh nhập 0. Phát sinh từ 1 vụ: 0 điểm và gắn cờ lỗi nghiêm trọng. Nguồn: Báo cáo sự cố BCH; biên bản làm việc của BKS. Xác nhận: Ban AT – BKS.","source":""},{"code":"I.2","group":"I","name":"Số vụ tai nạn lao động nhẹ gây ảnh hưởng sức khỏe người lao động, uy tín, hình ảnh hoặc tài chính Công ty","short":"TNLĐ nhẹ","unit":"Vụ","method":"HM","target":3,"maxScore":6,"allowNa":false,"resetK":false,"naWhen":"","hint":"Đếm số lần trong năm; không phát sinh nhập 0. Hạn mức 3 lần: mỗi lần trừ đều, vượt hạn mức = 0; vượt 6 lần gắn cờ. Nguồn: Báo cáo sự cố; phiếu báo cáo tuần an toàn. Xác nhận: Ban AT – BKS.","source":""},{"code":"I.3","group":"I","name":"Tỷ lệ hoàn thành huấn luyện ATLĐ, khám sức khỏe định kỳ, cấp phát bảo hộ và hồ sơ pháp lý an toàn (người lao động, thiết bị)","short":"Huấn luyện, khám SK, BHLĐ, hồ sơ AT","unit":"%","method":"TL","target":1,"maxScore":5,"allowNa":false,"resetK":false,"naWhen":"","hint":"Nhập tỷ lệ % (ví dụ 95%). Mục tiêu 100%: điểm = điểm chuẩn × thực tế ÷ mục tiêu. Nguồn: File theo dõi hồ sơ nhân sự (TB 48); sổ thẻ an toàn: số người đạt Mức 1–2 và có thẻ ÷ tổng số người đang làm việc.","source":""},{"code":"I.4","group":"I","name":"Số lần không giải quyết triệt để cảnh báo của BLĐ/BKS về ATLĐ – VSMT – PCCC – ANTT hoặc vi phạm quy định, quy chế Công ty","short":"Không giải quyết cảnh báo AT","unit":"Lần","method":"HM","target":3,"maxScore":6,"allowNa":false,"resetK":false,"naWhen":"","hint":"Đếm số lần trong năm; không phát sinh nhập 0. Hạn mức 3 lần: mỗi lần trừ đều, vượt hạn mức = 0; vượt 6 lần gắn cờ. Nguồn: TBCV, BCPH theo QĐ 1567; sổ theo dõi BKS. Không đếm lại nội dung đã tính ở II.2, IV.4.","source":""},{"code":"I.5","group":"I","name":"Số lần bị CĐT, cơ quan chức năng, chính quyền địa phương, dân cư lập biên bản phạt hoặc phàn nàn về ATLĐ – VSMT – PCCC – ANTT","short":"BBP, phàn nàn về AT","unit":"Lần","method":"HM","target":3,"maxScore":5,"allowNa":false,"resetK":false,"naWhen":"","hint":"Đếm số lần trong năm; không phát sinh nhập 0. Hạn mức 3 lần: mỗi lần trừ đều, vượt hạn mức = 0; vượt 6 lần gắn cờ. Nguồn: Bảng tổng hợp BBP (BKSNB-THBBP-01/2023).","source":""},{"code":"II.1","group":"II","name":"Số sự cố chất lượng nghiêm trọng ảnh hưởng an toàn kết cấu, phải phá dỡ toàn bộ hoặc một phần hạng mục","short":"Sự cố chất lượng nghiêm trọng","unit":"Vụ","method":"CL","target":0,"maxScore":7,"allowNa":false,"resetK":true,"naWhen":"","hint":"Đếm số vụ trong năm; không phát sinh nhập 0. Phát sinh từ 1 vụ: 0 điểm và gắn cờ lỗi nghiêm trọng. Nguồn: Biên bản làm việc của BKS; kết luận kiểm định (vi phạm cấp độ 3–4, QĐ 1567).","source":""},{"code":"II.2","group":"II","name":"Số lần không giải quyết triệt để quy định, quy trình quản lý chất lượng hoặc cảnh báo của BLĐ/BKS","short":"Không giải quyết cảnh báo CL","unit":"Lần","method":"HM","target":3,"maxScore":5,"allowNa":false,"resetK":false,"naWhen":"","hint":"Đếm số lần trong năm; không phát sinh nhập 0. Hạn mức 3 lần: mỗi lần trừ đều, vượt hạn mức = 0; vượt 6 lần gắn cờ. Nguồn: TBCV về chất lượng không khắc phục, phản hồi đúng hạn (QĐ 1567).","source":""},{"code":"II.3","group":"II","name":"Số lần bị CĐT/TVGS từ chối nghiệm thu về chất lượng sản phẩm (có văn bản)","short":"CĐT/TVGS từ chối nghiệm thu","unit":"Lần","method":"HM","target":3,"maxScore":4,"allowNa":false,"resetK":false,"naWhen":"","hint":"Đếm số lần trong năm; không phát sinh nhập 0. Hạn mức 3 lần: mỗi lần trừ đều, vượt hạn mức = 0; vượt 6 lần gắn cờ. Nguồn: Biên bản, thư của CĐT/TVGS.","source":""},{"code":"II.4","group":"II","name":"Tỷ lệ nghiệm thu, bàn giao hạng mục/công trình đạt ngay lần đầu","short":"Nghiệm thu đạt lần đầu","unit":"%","method":"TL","target":0.9,"maxScore":5,"allowNa":true,"resetK":false,"naWhen":"Trong năm không có đợt nghiệm thu, bàn giao nào.","hint":"Nhập tỷ lệ % (ví dụ 95%). Mục tiêu 90%: điểm = điểm chuẩn × thực tế ÷ mục tiêu. Nguồn: Danh mục nghiệm thu QA/QC: số lần đạt ngay lần đầu ÷ tổng số lần nghiệm thu. Được nhập N/A khi: Trong năm không có đợt nghiệm thu, bàn giao nào.","source":""},{"code":"II.5","group":"II","name":"Số lần bị CĐT lập biên bản phạt hoặc phàn nàn về chất lượng thi công","short":"BBP, phàn nàn về CL","unit":"Lần","method":"HM","target":5,"maxScore":4,"allowNa":false,"resetK":false,"naWhen":"","hint":"Đếm số lần trong năm; không phát sinh nhập 0. Hạn mức 5 lần: mỗi lần trừ đều, vượt hạn mức = 0; vượt 10 lần gắn cờ. Nguồn: Bảng tổng hợp BBP.","source":""},{"code":"III.1","group":"III","name":"Tỷ lệ mốc tiến độ hoàn thành đúng hạn","short":"Mốc tiến độ đúng hạn","unit":"%","method":"TL","target":1,"maxScore":9,"allowNa":true,"resetK":false,"naWhen":"Trong năm không có mốc tiến độ đến hạn.","hint":"Nhập tỷ lệ % (ví dụ 95%). Mục tiêu 100%: điểm = điểm chuẩn × thực tế ÷ mục tiêu. Nguồn: Tracking tiến độ (mẫu HT-BCT-01/2026): số mốc đúng hạn ÷ tổng số mốc đến hạn. Được nhập N/A khi: Trong năm không có mốc tiến độ đến hạn.","source":""},{"code":"III.2","group":"III","name":"Tỷ lệ kỳ báo cáo tracking đúng hạn (trước 11h00 thứ 7), đúng form theo TB 35","short":"Tracking đúng hạn, đúng form","unit":"%","method":"TL","target":0.8,"maxScore":6,"allowNa":false,"resetK":false,"naWhen":"","hint":"Nhập tỷ lệ % (ví dụ 95%). Mục tiêu 80%: điểm = điểm chuẩn × thực tế ÷ mục tiêu. Nguồn: Bảng tổng hợp BCH gởi tracking muộn của BKS: số kỳ đạt ÷ tổng số kỳ.","source":""},{"code":"III.3","group":"III","name":"Số lần bị CĐT phạt hoặc nhắc nhở về tiến độ mà không giải trình, bảo vệ được","short":"CĐT phạt, nhắc tiến độ","unit":"Lần","method":"HM","target":3,"maxScore":6,"allowNa":false,"resetK":false,"naWhen":"","hint":"Đếm số lần trong năm; không phát sinh nhập 0. Hạn mức 3 lần: mỗi lần trừ đều, vượt hạn mức = 0; vượt 6 lần gắn cờ. Nguồn: Bảng tổng hợp BBP; thông báo của CĐT.","source":""},{"code":"III.4","group":"III","name":"Số lần NTP/tổ đội không đáp ứng nhân lực theo cam kết, ảnh hưởng tiến độ","short":"NTP/tổ đội thiếu nhân lực","unit":"Lần","method":"HM","target":3,"maxScore":4,"allowNa":false,"resetK":false,"naWhen":"","hint":"Đếm số lần trong năm; không phát sinh nhập 0. Hạn mức 3 lần: mỗi lần trừ đều, vượt hạn mức = 0; vượt 6 lần gắn cờ. Nguồn: TBCV, biên bản của BKS; biểu đồ nhân lực cam kết.","source":""},{"code":"IV.1","group":"IV","name":"Doanh thu - chi phí (DT-CP) thực tế hoặc DT-CP TĐ3 so với DT-CP TĐ2 được duyệt (Thực tế hoặc TĐ3/TĐ2, yêu cầu ≤ 100%) {Bắt buộc phải đủ số liệu tất cả các công trình trong cụm; Thiếu là không đủ cơ sở đánh giá tiêu chí}","short":"DT–CP thực tế hoặc TĐ3 / TĐ2","unit":"%","method":"LZ","target":1,"maxScore":7,"allowNa":true,"resetK":false,"naWhen":"Cả cụm chưa HĐ nào có DT–CP TĐ2 được duyệt.","hint":"Nhập tỷ lệ DT–CP thực tế (hoặc TĐ3) ÷ TĐ2 được duyệt, gộp tất cả HĐ trong cụm (ví dụ 99%). ≤ 100% đủ điểm; vượt thì giảm, về 0 ở 110%. Thiếu số liệu HĐ nào (dòng IV.1a) thì 0 điểm. Nguồn: DT–CP TĐ2, TĐ3, thực tế (Khối KT-KH; BKS). Được nhập N/A khi: Cả cụm chưa HĐ nào có DT–CP TĐ2 được duyệt.","source":""},{"code":"IV.3","group":"IV","name":"Số vụ vi phạm liêm chính, bảo mật: tham ô, nhận hối lộ, tiết lộ đơn giá/hợp đồng, che giấu biên bản phạt, báo cáo sai sự thật (ảnh cũ, ký khống, khai khống), tự ý thanh lý phế liệu…","short":"Vi phạm liêm chính, bảo mật","unit":"Vụ","method":"CL","target":0,"maxScore":4,"allowNa":false,"resetK":true,"naWhen":"","hint":"Đếm số vụ trong năm; không phát sinh nhập 0. Phát sinh từ 1 vụ: 0 điểm và gắn cờ lỗi nghiêm trọng. Nguồn: Kết luận kiểm tra của BKS; QĐ kỷ luật (HCNS-TH).","source":""},{"code":"IV.4","group":"IV","name":"Số lần không chủ động báo cáo, không thực hiện triệt để báo cáo, cảnh báo, yêu cầu của BLĐ/BKS/phòng ban; báo cáo chậm hoặc sai","short":"Không thực hiện báo cáo, yêu cầu","unit":"Lần","method":"HM","target":4,"maxScore":4,"allowNa":false,"resetK":false,"naWhen":"","hint":"Đếm số lần trong năm; không phát sinh nhập 0. Hạn mức 4 lần: mỗi lần trừ đều, vượt hạn mức = 0; vượt 8 lần gắn cờ. Nguồn: Sổ theo dõi BKS. Không đếm TBCV (I.4, II.2) và tracking (III.2).","source":""},{"code":"IV.5","group":"IV","name":"Số vụ chi trả tổ đội, người lao động không đủ hoặc quá 48 giờ sau khi Công ty chuyển tiền","short":"Chi trả tổ đội quá 48 giờ","unit":"Vụ","method":"CL","target":0,"maxScore":2,"allowNa":false,"resetK":false,"naWhen":"","hint":"Đếm số vụ trong năm; không phát sinh nhập 0. Phát sinh từ 1 vụ: 0 điểm và gắn cờ lỗi nghiêm trọng. Nguồn: Báo cáo chi trả có ký nhận (Phòng TC-KT; BKS).","source":""},{"code":"IV.6","group":"IV","name":"Tỷ lệ giá trị hồ sơ thanh toán được CĐT xác nhận so với sản lượng thực hiện","short":"Hồ sơ TT được CĐT xác nhận","unit":"%","method":"TL","target":0.9,"maxScore":3,"allowNa":true,"resetK":false,"naWhen":"Trong năm chưa đến đợt thanh toán theo hợp đồng.","hint":"Nhập tỷ lệ % (ví dụ 95%). Mục tiêu 90%: điểm = điểm chuẩn × thực tế ÷ mục tiêu. Nguồn: Theo dõi hồ sơ thanh toán (Khối KT-KH). Được nhập N/A khi: Trong năm chưa đến đợt thanh toán theo hợp đồng.","source":""}],"grading":[{"label":"Xuất sắc","min":95},{"label":"Tốt","min":85},{"label":"Đạt","min":75}],"fallback":"Cần cải thiện","excellentGate":85,"kTiers":[{"label":"Chuẩn","min":0,"k":1,"exclusive":false},{"label":"Lớn","min":1500,"k":1.05,"exclusive":false},{"label":"Đặc biệt","min":3500,"k":1.1,"exclusive":true}],"hmFlagMultiplier":2,"tc2":{"max41":60,"max42":40,"thresholdCoef":2}}'::jsonb, true, CURRENT_TIMESTAMP)
ON CONFLICT ("code") DO NOTHING;
