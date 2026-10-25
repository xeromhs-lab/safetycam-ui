"""db/schema.sql → 테이블 정의서(마크다운) 만들기
   python3 tools/schema_doc.py  → docs/09 의 <!-- TABLES --> ~ <!-- /TABLES --> 사이를 새로 채움
   schema.sql 이 원본이라 정의서와 실제 DB가 어긋나지 않음."""
import re, pathlib
ROOT = pathlib.Path(__file__).resolve().parent.parent
sql = (ROOT / 'db/schema.sql').read_text(encoding='utf-8')
doc = ROOT / 'docs/09_서버개설요청_테이블정의.md'

GROUPS = [('현장·설정', ['sites', 'site_settings', 'zones', 'files']),
          ('카메라', ['cameras', 'detection_rules']),
          ('사람', ['companies', 'members', 'recipients', 'approval_defaults']),
          ('감지·처리', ['events', 'incidents', 'incident_photos', 'photo_requests']),
          ('보고서', ['reports', 'report_incidents', 'doc_counters']),
          ('AI 학습·통계·발송', ['training_samples', 'stats_days', 'notifications'])]

def short(t):
    t = re.sub(r'\s+DEFAULT\s+.*$', '', t)
    return t.replace('bigserial', '번호(자동)').replace('timestamptz', '시각').replace('bigint', '정수').replace('smallint', '정수').replace('int', '정수') \
            .replace('text[]', '글자 목록').replace('real[]', '숫자 목록').replace('jsonb', 'JSON').replace('boolean', '예/아니오') \
            .replace('text', '글자').replace('real', '숫자').replace('time', '시각(시:분)').replace('date', '날짜')

tables = {}
for m in re.finditer(r'-- @표 (\w+) \| ([^|]+) \| (.+?)\nCREATE TABLE \1 \((.*?)\n\);', sql, re.S):
    name, kname, desc, body = m.group(1), m.group(2).strip(), m.group(3).strip(), m.group(4)
    cols = []
    for line in body.split('\n'):
        line = line.strip()
        cm = re.match(r'(\w+)\s+([\w\[\]]+(?:\s*\([^)]*\))?)(.*?),?\s*(?:--\s*(.*))?$', line)
        if not cm or cm.group(1).upper() in ('PRIMARY', 'UNIQUE', 'CHECK'):
            if line.upper().startswith('PRIMARY KEY ('):
                cols.append(('__pk', line.split('(', 1)[1].rstrip('),'), '', ''))
            continue
        col, typ, rest, note = cm.group(1), cm.group(2), cm.group(3) or '', (cm.group(4) or '').strip()
        flags = []
        if 'PRIMARY KEY' in rest or typ == 'bigserial': flags.append('기본키')
        ref = re.search(r'REFERENCES (\w+)', rest)
        if ref: flags.append('→ ' + ref.group(1))
        if 'NOT NULL' in rest or 'PRIMARY KEY' in rest or typ == 'bigserial': flags.append('필수')
        chk = re.search(r"CHECK \((?:\w+ IN \(([^)]*)\)|([^)]*))\)", rest)
        if chk and chk.group(1): note += ' · 값: ' + chk.group(1).replace("'", '')
        cols.append((col, short(typ), ' · '.join(flags), note))
    tables[name] = (kname, desc, cols)

out = []
for g, names in GROUPS:
    out.append(f'### {g}\n')
    for n in names:
        k, d, cols = tables.pop(n)
        out.append(f'#### `{n}` {k}\n\n{d}\n\n| 칸 | 형식 | 조건 | 설명 |\n|---|---|---|---|')
        pk = [c for c in cols if c[0] == '__pk']
        for c in cols:
            if c[0] == '__pk': continue
            out.append(f'| `{c[0]}` | {c[1]} | {c[2]} | {c[3]} |')
        if pk: out.append(f'\n기본키: `{pk[0][1]}` (묶어서 하나)')
        out.append('')
assert not tables, f'묶음에 안 들어간 표: {list(tables)}'
txt = doc.read_text(encoding='utf-8')
txt = re.sub(r'<!-- TABLES -->.*<!-- /TABLES -->', '<!-- TABLES -->\n' + '\n'.join(out) + '\n<!-- /TABLES -->', txt, flags=re.S)
doc.write_text(txt, encoding='utf-8')
print('tables:', sum(len(n) for _, n in GROUPS))
