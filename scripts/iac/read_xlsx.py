"""xlsx -> one pickle per sheet, standard library + pandas only."""
import re, sys, zipfile
import xml.etree.ElementTree as ET
import pandas as pd

src, out = sys.argv[1], sys.argv[2]
N = '{http://schemas.openxmlformats.org/spreadsheetml/2006/main}'
R = '{http://schemas.openxmlformats.org/officeDocument/2006/relationships}'
z = zipfile.ZipFile(src)
print([(i.filename, i.file_size) for i in z.infolist()])
shared = []
if 'xl/sharedStrings.xml' in z.namelist():
    for _, e in ET.iterparse(z.open('xl/sharedStrings.xml')):
        if e.tag == N + 'si':
            shared.append(''.join(t.text or '' for t in e.iter(N + 't')))
            e.clear()
rels = {r.get('Id'): r.get('Target') for r in ET.parse(z.open('xl/_rels/workbook.xml.rels')).getroot()}

def col(ref):
    n = 0
    for ch in re.match(r'[A-Z]+', ref).group():
        n = n * 26 + ord(ch) - 64
    return n - 1

for s in ET.parse(z.open('xl/workbook.xml')).getroot().iter(N + 'sheet'):
    t = rels[s.get(R + 'id')].lstrip('/')
    t = t if t.startswith('xl/') else 'xl/' + t
    rows = []
    for _, e in ET.iterparse(z.open(t)):
        if e.tag != N + 'row':
            continue
        row = {}
        for i, c in enumerate(e):
            v = c.find(N + 'v')
            ty = c.get('t')
            if ty == 'inlineStr':
                val = ''.join(x.text or '' for x in c.iter(N + 't'))
            elif v is None:
                continue
            elif ty == 's':
                val = shared[int(v.text)]
            elif ty in ('str', 'b', 'e'):
                val = v.text
            else:
                val = float(v.text)
            row[col(c.get('r')) if c.get('r') else i] = val
        rows.append(row)
        e.clear()
    df = pd.DataFrame(rows)
    df = df.reindex(columns=range(int(max(df.columns)) + 1))
    if len(df) > 1:
        df.columns = [str(x) for x in df.iloc[0]]
        df = df.iloc[1:].reset_index(drop=True)
    df.to_pickle(f'{out}/{s.get("name")}.pkl')
    print('\n##', s.get('name'), df.shape)
    print(df.head(3).T.to_string(max_rows=90, max_colwidth=60))
