import { writeFileSync } from "fs";
import { buildTemplate } from "../src/server/services/importExcel";

buildTemplate().then((b) => {
  writeFileSync("docs/mau-nhap-cbnv.xlsx", b);
  console.log("✓ docs/mau-nhap-cbnv.xlsx");
});
