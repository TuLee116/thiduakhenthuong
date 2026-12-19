-- Chức danh cấp 5 ghi trơn → thêm "Nhân viên" (QS, Shop Drawing, QA/QC và các biến thể).
-- Giữ nguyên tên nghề: Giám sát, Thủ kho, Điện nước, Y tế, Thư ký… Không đổi điểm, không đổi gắn chức danh KPI (bchTitleNo).
CREATE TEMP TABLE _nv(old text PRIMARY KEY, new text) ON COMMIT DROP;
INSERT INTO _nv VALUES
  ('QS','Nhân viên QS'), ('QS - TT','Nhân viên QS - TT'), ('QS - ĐT','Nhân viên QS - ĐT'), ('QS Cơ điện','Nhân viên QS Cơ điện'),
  ('Shop Drawing','Nhân viên Shop Drawing'), ('Shop Drawing Cơ điện','Nhân viên Shop Drawing Cơ điện'),
  ('QA/QC','Nhân viên QA/QC'), ('QA/QC Cơ điện','Nhân viên QA/QC Cơ điện');

UPDATE "Position" p SET "name" = n.new FROM _nv n WHERE btrim(p."name") = n.old;
UPDATE "User" u SET "titleText" = n.new FROM _nv n WHERE btrim(u."titleText") = n.old;

-- Mẫu KPI chức danh: tên chức danh trong config.titles[]
UPDATE "BchKpiTemplate" t SET "config" = jsonb_set(t."config", '{titles}', (
  SELECT jsonb_agg(CASE WHEN n.new IS NOT NULL THEN jsonb_set(x.e, '{name}', to_jsonb(n.new)) ELSE x.e END ORDER BY x.i)
  FROM jsonb_array_elements(t."config"->'titles') WITH ORDINALITY x(e, i) LEFT JOIN _nv n ON n.old = x.e->>'name'))
WHERE jsonb_typeof(t."config"->'titles') = 'array'
  AND EXISTS (SELECT 1 FROM jsonb_array_elements(t."config"->'titles') e JOIN _nv n ON n.old = e->>'name');

-- Phiếu cá nhân đã tạo: config.title.name, snapshot.title.name, snapshot.position
UPDATE "BchKpiSheet" s SET "config" = jsonb_set(s."config", '{title,name}', to_jsonb(n.new)) FROM _nv n WHERE s."config"->'title'->>'name' = n.old;
UPDATE "BchKpiSheet" s SET "snapshot" = jsonb_set(s."snapshot", '{title,name}', to_jsonb(n.new)) FROM _nv n WHERE s."snapshot"->'title'->>'name' = n.old;
UPDATE "BchKpiSheet" s SET "snapshot" = jsonb_set(s."snapshot", '{position}', to_jsonb(n.new)) FROM _nv n WHERE btrim(s."snapshot"->>'position') = n.old;

-- Ảnh chụp chức vụ trên các phiếu khác
UPDATE "EssaySheet" s SET "snapshot" = jsonb_set(s."snapshot", '{position}', to_jsonb(n.new)) FROM _nv n WHERE btrim(s."snapshot"->>'position') = n.old;
UPDATE "VoteBallot" s SET "snapshot" = jsonb_set(s."snapshot", '{position}', to_jsonb(n.new)) FROM _nv n WHERE btrim(s."snapshot"->>'position') = n.old;
UPDATE "BlockKpiSheet" s SET "snapshot" = jsonb_set(s."snapshot", '{position}', to_jsonb(n.new)) FROM _nv n WHERE btrim(s."snapshot"->>'position') = n.old;
