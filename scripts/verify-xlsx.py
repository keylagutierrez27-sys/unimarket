"""python scripts/verify-xlsx.py report.xlsx (requires openpyxl; tooling only)."""
import argparse,zipfile,xml.etree.ElementTree as ET
from openpyxl import load_workbook
p=argparse.ArgumentParser();p.add_argument('file');a=p.parse_args()
with zipfile.ZipFile(a.file) as z:
 names=set(z.namelist());assert {'[Content_Types].xml','_rels/.rels','xl/workbook.xml','xl/_rels/workbook.xml.rels'}<=names
 assert not any('vbaProject' in n or 'externalLink' in n for n in names)
 for n in names:
  if n.endswith(('.xml','.rels')):ET.fromstring(z.read(n))
w=load_workbook(a.file,data_only=False);assert w.sheetnames in [['Datos','Resumen','Criterios'],['Datos','Resumen','Criterios','Reembolsos']]
rows=cells=0
for s in w:
 assert s.sheet_state=='visible' and s.auto_filter.ref
 for row in s:
  occupied=[c for c in row if c.value is not None];cells+=len(occupied);rows+=bool(occupied)
  assert all(c.data_type!='f' and not c.hyperlink for c in row)
assert rows<=5000 and cells<=100000
print(f'XLSX válido: {len(w.sheetnames)} hojas, {rows} filas, {cells} celdas; sin fórmulas/macros/enlaces.')
