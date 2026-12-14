"""Sinh bộ tiêu chí KPI 7 Khối văn phòng v04 từ file Excel gốc → src/server/kpi/block-kpi-pb7-v04.ts
Chạy: python3 scripts/gen-block-kpi-v04.py <đường dẫn KPI_Phong_ban_7_Khoi_v04.xlsx>"""
import json, re, sys
import openpyxl

wb = openpyxl.load_workbook(sys.argv[1])
g = wb['3. Thông tin hướng dẫn']
v = lambda r, c: g.cell(r, c).value
SHEETS = ['4.01 Ban Kiểm soát', '4.02 Kinh tế - Kế hoạch', '4.03 Tài chính - Kế toán', '4.04 Hành chính Nhân sự - TH',
          '4.05 Kỹ thuật', '4.06 Hoàn thiện - Nội thất', '4.07 Công nghệ và Chuyển đổi số']
CODES = ['BKS', 'KTKH', 'TCKT', 'HCNS', 'KYTH', 'HTNT', 'CNCDS']
NAMES = ['Ban Kiểm soát', 'Khối Kinh tế - Kế hoạch', 'Khối Tài chính - Kế toán', 'Khối Hành chính Nhân sự - TH', 'Khối Kỹ thuật', 'Khối Hoàn thiện - Nội thất', 'Khối Công nghệ và Chuyển đổi số']
PLAN_ROW = {'4.02': 18, '4.06': 22}
EXAMPLE = {'4.02': 1200, '4.06': 150}

params = {"version": 4, "threshold": v(34, 7), "khSan": v(39, 7), "khBuoc": v(40, 7), "gtHet": v(41, 7), "gangSo": v(42, 7), "gangTru": v(43, 7),
          "bcSan": v(44, 7), "bcTot": v(45, 7),
          # tham số v03 (không dùng ở v04, giữ cho đúng lược đồ)
          "stepDeduct": 5, "bac1": 0.7, "bac2": 0.4, "khDu": 1}
labels = {"self": v(27, 7), "bks": v(28, 7), "lead": v(29, 7), "pending": v(31, 7), "pass": v(32, 7), "fail": v(33, 7), "dkkc": "Không xét thi đua tập thể"}
parts = [{"no": i + 1, "name": f"Tiêu chí {i + 1} – {v(35 + i, 4)}", "weight": v(35 + i, 7)} for i in range(3)]
assert sum(p["weight"] for p in parts) == 100

def body(cmt):
    t = cmt.text.strip().split('\n')
    return '\n'.join(x.strip() for x in t[1:] if x.strip())

def line(text, key):
    for x in text.split('\n'):
        if x.startswith(key): return x[len(key):].strip()
    return None

def pct(x): return f"{round(x * 100, 2):g}%"

dic = {}
for r in range(76, g.max_row + 1):
    b = v(r, 2)
    if isinstance(b, str) and '\n' in b and b[:2] == '4.':
        k, code = [s.strip() for s in b.split('\n')]
        dic[(k, code)] = r

units = []
for i, title in enumerate(SHEETS):
    ws = wb[title]; key = title[:4]
    crit = []
    for r in range(14, 40):
        m = ws.cell(r, 24).value; code = ws.cell(r, 2).value
        if not m or ws.cell(r, 26).value not in ('IN', 'CALC'): continue
        code = str(code).strip()
        dr = dic[(key, code)]
        name, unit, norm, w, how, doc, m2 = v(dr, 3), v(dr, 5), v(dr, 6), v(dr, 7), v(dr, 8), v(dr, 9), v(dr, 10)
        assert m2 == m, (key, code, m, m2)
        group = ws.cell(r, 23).value
        cm = ws.cell(r, 7).comment
        hint = body(cm) if cm else None
        rule = line(hint, 'Cách tính điểm:') if hint else how
        if isinstance(norm, str) and norm.startswith('='): norm = None  # KH: lấy theo kế hoạch năm của đợt / BC_SAN
        if m == 'BC': norm = None
        u = (unit or '').lower()
        nt = {'D2': f"0 {u}/năm", 'BT': f"Tối đa {norm} {u}/năm", 'TMIN': f"≥ {norm} {u}", 'TT': f"≥ {pct(norm)}" if norm is not None else None,
              'KT1': f"≥ {pct(norm)}" if norm is not None else None, 'TN': f"≤ {pct(norm)}" if norm is not None else None, 'KH': None,
              'KHT': "100% đúng cam kết", 'BC': f"≥ {pct(params['bcSan'])}"}[m]
        if doc: hint = (hint + '\n' if hint else '') + 'Chứng từ: ' + doc.replace('\n', ' · ')
        c = {"code": code, "part": 1 if code == '1' else 3 if code == '3' else 2, "group": group, "name": name, "unit": unit, "normText": nt,
             "norm": None if m in ('KH', 'BC') else (1 if m == 'KHT' else norm), "weight": w, "method": m,
             "pct": unit == '%' or m in ('BC', 'KHT'), "rule": rule, "hint": hint}
        if m == 'KT1':
            sc = ws.cell(r + 1, 7).comment
            c["gang"] = {"name": ws.cell(r + 1, 3).value, "unit": ws.cell(r + 1, 4).value, "hint": body(sc) if sc else None}
        if m == 'KHT':
            ca, cb = ws.cell(r + 1, 7).comment, ws.cell(r + 2, 7).comment
            c["kht"] = {"a": {"name": ws.cell(r + 1, 3).value, "unit": ws.cell(r + 1, 4).value, "hint": body(ca) if ca else None},
                        "b": {"name": ws.cell(r + 2, 3).value, "unit": ws.cell(r + 2, 4).value, "hint": body(cb) if cb else None}}
        crit.append(c)
    assert sum(c["weight"] for c in crit) == 100, key
    un = {"key": key, "blockCode": CODES[i], "name": NAMES[i], "criteria": crit, "dkkc": []}
    if key in PLAN_ROW: un["plan"] = {"label": v(PLAN_ROW[key], 8), "example": EXAMPLE[key]}
    if key == '4.01': un["skipBks"] = True
    units.append(un)

cfg = {"code": "PB7-V04", "name": "KPI 7 Khối văn phòng (v04 – Final)", "params": params, "labels": labels, "parts": parts, "units": units}
out = '''/**
 * Bộ tiêu chí KPI 7 Khối văn phòng — v04 (Final), trích NGUYÊN VĂN file "KPI_Phong_ban_7_Khoi_v04.xlsx" (sheet 3 mục 3, 7 và 4.01–4.07):
 * câu chữ, đơn vị, hạn mức, điểm chuẩn, cách tính, chứng từ, ghi chú ô nhập. Sinh bằng scripts/gen-block-kpi-v04.py — không sửa tay.
 */
import type { BlockKpiConfig } from "./block-kpi";

export const BLOCK_KPI_PB7_V04: BlockKpiConfig = ''' + json.dumps(cfg, ensure_ascii=False, indent=2) + ';\n'
open('src/server/kpi/block-kpi-pb7-v04.ts', 'w').write(out)
json.dump(cfg, open(sys.argv[2], 'w'), ensure_ascii=False) if len(sys.argv) > 2 else None
print('ok', [(u['key'], len(u['criteria'])) for u in units])
