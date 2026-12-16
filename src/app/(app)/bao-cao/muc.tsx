/** Danh sách mục kết quả đánh giá (Tổng quan & Báo cáo) — mỗi mục 1 file */
import type { SecDef } from "./sections";
import { CA_NHAN_CONG_TRINH } from "./muc-ca-nhan-cong-trinh";
import { CA_NHAN_VAN_PHONG } from "./muc-ca-nhan-van-phong";
import { CUM_CONG_TRINH } from "./muc-cum-cong-trinh";
import { PHONG_BAN } from "./muc-phong-ban";

export const MUC: SecDef[] = [CA_NHAN_CONG_TRINH, CA_NHAN_VAN_PHONG, CUM_CONG_TRINH, PHONG_BAN];
