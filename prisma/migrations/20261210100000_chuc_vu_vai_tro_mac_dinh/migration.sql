-- Vai trò mặc định theo Chức vụ (tự cấp khi nhập Excel / lưu chức vụ)
ALTER TABLE "Position" ADD COLUMN "defaultRoles" "Role"[] DEFAULT ARRAY[]::"Role"[];
