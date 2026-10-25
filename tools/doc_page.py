"""docs/09 마크다운 → 공유용 HTML 페이지 (아티팩트용, 문서 틀 없이 본문만)
   python3 tools/doc_page.py <출력 경로>"""
import re, sys, pathlib, markdown
ROOT = pathlib.Path(__file__).resolve().parent.parent
md = (ROOT / 'docs/09_서버개설요청_테이블정의.md').read_text(encoding='utf-8')
md = md.replace('<!-- TABLES -->', '').replace('<!-- /TABLES -->', '')
md = re.sub(r'^# 09\. ', '# ', md, count=1)
# mermaid 블록은 그대로 그림이 되게
mer = []
def keep(m):
    mer.append(m.group(1)); return f'\n\nMERMAID{len(mer)-1}\n\n'
md = re.sub(r'```mermaid\n(.*?)```', keep, md, flags=re.S)
html = markdown.markdown(md, extensions=['tables', 'fenced_code', 'toc'], extension_configs={'toc': {'toc_depth': '2-2'}})
import subprocess, tempfile
for i, m in enumerate(mer):   # mermaid → SVG 그림으로 굳혀 넣음 (어디서 열어도 같은 그림)
    d = tempfile.mkdtemp(); src = pathlib.Path(d, 'a.mmd'); out = pathlib.Path(d, 'a.svg')
    src.write_text(m, encoding='utf-8')
    subprocess.run(['mmdc', '-i', str(src), '-o', str(out), '-b', 'white', '-t', 'neutral'], check=True, capture_output=True)
    svg = out.read_text(encoding='utf-8')
    svg = re.sub(r'<svg ', '<svg role="img" aria-label="구성도" ', svg, count=1)
    html = html.replace(f'<p>MERMAID{i}</p>', f'<div class="wide fig">{svg}</div>')
html = re.sub(r'<table>', '<div class="wide"><table>', html).replace('</table>', '</table></div>')
html = re.sub(r'<pre><code', '<div class="wide"><pre><code', html).replace('</code></pre>', '</code></pre></div>')
# 목차 (2단계 제목)
toc = re.findall(r'<h2 id="([^"]+)">(.*?)</h2>', html)
nav = ''.join(f'<a href="#{i}">{t}</a>' for i, t in toc)
title = re.search(r'<h1[^>]*>(.*?)</h1>', html).group(1)
html = re.sub(r'<h1[^>]*>.*?</h1>', '', html, count=1)
page = f'''<title>안전캠 서버 개설 요청서</title>
<meta name="claude:viewport-fit-sides" content="cover">
<link rel="preconnect" href="https://fonts.googleapis.com"><link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
<link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=Noto+Sans+KR:wght@400;500;700;800&family=JetBrains+Mono:wght@400;600&display=swap">
<style>
/* 문서형: 왼쪽 목차 + 본문 한 줄 (넓으면), 좁으면 목차가 위로 */
:root{{--bg:#F5F7FA;--paper:#FFFFFF;--ink:#16202B;--soft:#4A5866;--line:#DCE3EA;--accent:#005CFC;--accent-wash:#E8F0FF;--code-bg:#F1F4F8;--orange:#C46A00;
  --f-body:"Noto Sans KR","Apple SD Gothic Neo","Malgun Gothic",system-ui,sans-serif;--f-mono:"JetBrains Mono",ui-monospace,Menlo,Consolas,monospace}}
@media (prefers-color-scheme:dark){{:root:not([data-theme="light"]){{--bg:#0F141A;--paper:#161D25;--ink:#E6ECF2;--soft:#A3B1BF;--line:#2A3541;--accent:#6EA2FF;--accent-wash:#1B2A44;--code-bg:#1D2631;--orange:#F0A64A;color-scheme:dark}}}}
:root[data-theme="dark"]{{--bg:#0F141A;--paper:#161D25;--ink:#E6ECF2;--soft:#A3B1BF;--line:#2A3541;--accent:#6EA2FF;--accent-wash:#1B2A44;--code-bg:#1D2631;--orange:#F0A64A;color-scheme:dark}}
*{{box-sizing:border-box}}
body{{background:var(--bg);color:var(--ink);font:15px/1.7 var(--f-body);padding-left:max(16px,env(safe-area-inset-left,0px));padding-right:max(16px,env(safe-area-inset-right,0px));padding-block:28px 64px}}
.top{{max-width:1180px;margin:0 auto 18px}}
.eyebrow{{font-size:12px;font-weight:800;letter-spacing:.08em;color:var(--accent)}}
h1{{margin:4px 0 0;font-size:clamp(24px,3.2vw,32px);line-height:1.3;font-weight:800;text-wrap:balance}}
.shell{{max-width:1180px;margin:0 auto;display:grid;grid-template-columns:220px minmax(0,1fr);gap:28px;align-items:start}}
nav{{position:sticky;top:max(16px,env(safe-area-inset-top,0px));display:flex;flex-direction:column;gap:2px;font-size:13.5px}}
nav a{{color:var(--soft);text-decoration:none;padding:6px 10px;border-radius:7px;border-left:2px solid transparent}}
nav a:hover,nav a:focus-visible{{color:var(--accent);background:var(--accent-wash);outline:none}}
main{{background:var(--paper);border:1px solid var(--line);border-radius:12px;padding:8px clamp(18px,3vw,40px) 32px;min-width:0}}
h2{{font-size:21px;margin:38px 0 10px;padding-top:18px;border-top:1px solid var(--line);scroll-margin-top:16px;text-wrap:balance}}
main>h2:first-of-type{{border-top:0;margin-top:16px}}
h3{{font-size:17px;margin:26px 0 8px}} h4{{font-size:15.5px;margin:22px 0 4px}} h4 code{{font-size:14px;color:var(--accent)}}
p,li{{max-width:72ch}} ul,ol{{padding-left:1.3em}} li{{margin:3px 0}}
strong{{font-weight:800}}
code{{font-family:var(--f-mono);font-size:.88em;background:var(--code-bg);padding:1px 5px;border-radius:4px}}
.wide{{overflow-x:auto;margin:10px 0 14px;max-width:100%}}
table{{border-collapse:collapse;width:100%;font-size:13.5px;line-height:1.55}}
th{{text-align:left;font-weight:800;color:var(--soft);font-size:12.5px;background:var(--code-bg);padding:8px 10px;border-bottom:1px solid var(--line);white-space:nowrap}}
td{{padding:7px 10px;border-bottom:1px solid var(--line);vertical-align:top}}
td:first-child code{{white-space:nowrap}}
pre{{background:var(--code-bg);border:1px solid var(--line);border-radius:8px;padding:14px 16px;margin:0;font:12.5px/1.6 var(--f-mono)}}
pre code{{background:none;padding:0;font-size:inherit}}
.fig{{background:#fff;border:1px solid var(--line);border-radius:8px;padding:12px;text-align:center}} .fig svg{{max-width:100%;height:auto}}
@media (max-width:860px){{.shell{{grid-template-columns:minmax(0,1fr)}} nav{{position:static;flex-direction:row;flex-wrap:wrap;gap:4px}} nav a{{background:var(--paper);border:1px solid var(--line)}}}}
@media (prefers-reduced-motion:reduce){{*{{scroll-behavior:auto}}}}
</style>
<div class="top"><div class="eyebrow">안전캠 · 서버 개설 요청 · 테이블 정의서 포함</div><h1>{title}</h1></div>
<div class="shell"><nav aria-label="목차">{nav}</nav><main>{html}</main></div>
'''
pathlib.Path(sys.argv[1]).write_text(page, encoding='utf-8')
print('ok', len(page))
