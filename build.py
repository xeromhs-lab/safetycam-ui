"""
build.py — 소스를 HTML 한 파일로 묶기 (시안 공유·미리보기용)

  python3 build.py            → dist/safetycam-preview.html
  python3 build.py --prod     → dist/safetycam-prod.html (시연 도구 js/dev/ 제외)
  python3 build.py --present  → dist/safetycam-present.html (고객 시연판: 시연 막대 숨김 · 발표자 키 1~4,0 · 날짜를 오늘로, js/dev/demo.js)

index.html 의 <link href="css/..."> 와 <script src="js/..."> 를 찾아
파일 내용을 그 자리에 그대로 넣습니다. 외부 주소(https://)는 그대로 둡니다.
실제 서비스는 이 파일 대신 각 팀의 빌드 도구(Vite 등)를 쓰면 됩니다.
"""
import base64
import pathlib
import re
import sys

ROOT = pathlib.Path(__file__).parent

# 유형별 문구 표 문서 다시 만들기 (node 가 있으면)
import shutil, subprocess
if shutil.which('node'):
    subprocess.run(['node', str(ROOT / 'tools' / 'phrases_doc.js')], check=False)
prod = '--prod' in sys.argv
present = '--present' in sys.argv
html = (ROOT / 'index.html').read_text(encoding='utf-8')


def css(m):
    return '<style>\n/* ' + m.group(1) + ' */\n' + (ROOT / m.group(1)).read_text(encoding='utf-8') + '</style>'


def js(m):
    path = m.group(1)
    if prod and path.startswith('js/dev/'):
        return ''
    return '<script>\n/* ' + path + ' */\n' + (ROOT / path).read_text(encoding='utf-8') + '</script>'


html = re.sub(r'<link rel="stylesheet" href="(css/[^"]+)">', css, html)
html = re.sub(r'<script src="(js/[^"]+)"></script>(\s*<!--[^>]*-->)?', js, html)
icon = base64.b64encode((ROOT / 'assets/symbol_safetycam.svg').read_bytes()).decode()
html = html.replace('href="assets/symbol_safetycam.svg"', 'href="data:image/svg+xml;base64,' + icon + '"')

# 홈 화면 아이콘·웹앱 설정도 한 파일 안에 (data: 주소). 실제 서비스는 manifest.webmanifest · assets/icon-*.png 를 그대로 올림
import json
def png(name): return 'data:image/png;base64,' + base64.b64encode((ROOT / 'assets' / name).read_bytes()).decode()
mf = json.loads((ROOT / 'manifest.webmanifest').read_text(encoding='utf-8'))
for ic in mf['icons']: ic['src'] = png(ic['src'].split('/')[-1])
mf.pop('start_url', None); mf.pop('scope', None)   # data: 설정 파일에서는 상대 주소를 못 씀 → 지금 연 주소가 시작 주소
html = html.replace('href="manifest.webmanifest"', 'href="data:application/manifest+json;base64,' + base64.b64encode(json.dumps(mf, ensure_ascii=False).encode()).decode() + '"')
html = html.replace('href="assets/icon-180.png"', 'href="' + png('icon-180.png') + '"')

if present:   # 고객 시연판 표시 — 다른 스크립트보다 먼저
    html = html.replace('<head>', '<head>\n<script>window.SC_PRESENT = true;</script>', 1)
out = ROOT / 'dist' / ('safetycam-prod.html' if prod else 'safetycam-present.html' if present else 'safetycam-preview.html')
out.parent.mkdir(exist_ok=True)
out.write_text(html, encoding='utf-8')
print('built', out, round(out.stat().st_size / 1024), 'KB')
