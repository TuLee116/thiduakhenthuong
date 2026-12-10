-- Mẫu KPI BCH B4: tên nhóm của chức danh 30 (Thủ kho) và 32 (Điện nước) bị lẫn chữ "(vi phạm ĐKKC: nhóm = 0 điểm)"
-- từ công thức hiển thị của file Excel → đưa về đúng tên nhóm gốc (AN TOÀN / CHẤT LƯỢNG / TIẾN ĐỘ / HIỆU QUẢ).
-- Áp cho mẫu và cho cấu hình đã chụp trong phiếu (chỉ đổi chữ hiển thị, không đổi điểm).
UPDATE "BchKpiTemplate" t SET "config" = jsonb_set(t."config", '{titles}', (
  SELECT jsonb_agg(
    CASE WHEN x ? 'groups' THEN jsonb_set(x, '{groups}', (
      SELECT jsonb_agg(jsonb_set(g, '{name}', to_jsonb(regexp_replace(g->>'name', '\s*\(vi phạm ĐKKC: nhóm = 0 điểm\)\s*$', ''))) ORDER BY o)
      FROM jsonb_array_elements(x->'groups') WITH ORDINALITY AS gg(g, o))) ELSE x END ORDER BY i)
  FROM jsonb_array_elements(t."config"->'titles') WITH ORDINALITY AS tt(x, i)))
WHERE t."config"::text LIKE '%vi phạm ĐKKC: nhóm = 0 điểm%';

UPDATE "BchKpiSheet" s SET "config" = jsonb_set(s."config", '{title,groups}', (
  SELECT jsonb_agg(jsonb_set(g, '{name}', to_jsonb(regexp_replace(g->>'name', '\s*\(vi phạm ĐKKC: nhóm = 0 điểm\)\s*$', ''))) ORDER BY o)
  FROM jsonb_array_elements(s."config"->'title'->'groups') WITH ORDINALITY AS gg(g, o)))
WHERE s."config"::text LIKE '%vi phạm ĐKKC: nhóm = 0 điểm%';
