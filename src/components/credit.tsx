import { getUiSettings } from "@/server/services/ui-settings";

/** Dòng ghi nhận 2 hàng — nội dung chỉnh tại Quản trị → Giao diện */
export async function Credit() {
  const { credit } = await getUiSettings();
  return (
    <>
      {credit.line1 && <span className="block">{credit.line1}</span>}
      {credit.line2 && <span className="block">{credit.line2}</span>}
    </>
  );
}
