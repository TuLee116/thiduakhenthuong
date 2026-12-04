-- Xoá danh mục tạm "Phòng / Khối Quản trị hệ thống" (QTHT) nếu đang ngừng dùng và không còn ai dùng
DELETE FROM "Department" d
WHERE d."code" = 'QTHT' AND d."active" = false
  AND NOT EXISTS (SELECT 1 FROM "User" u WHERE u."departmentId" = d."id")
  AND NOT EXISTS (SELECT 1 FROM "UserScope" s WHERE s."departmentId" = d."id")
  AND NOT EXISTS (SELECT 1 FROM "Evaluation" e WHERE e."snapDepartmentId" = d."id" OR e."subjectDeptId" = d."id")
  AND NOT EXISTS (SELECT 1 FROM "DeptAssignment" a WHERE a."departmentId" = d."id")
  AND NOT EXISTS (SELECT 1 FROM "RouteRule" r WHERE r."departmentId" = d."id");

DELETE FROM "Block" b
WHERE b."code" = 'QTHT' AND b."active" = false
  AND NOT EXISTS (SELECT 1 FROM "Department" d WHERE d."blockId" = b."id")
  AND NOT EXISTS (SELECT 1 FROM "Evaluation" e WHERE e."snapBlockId" = b."id");
