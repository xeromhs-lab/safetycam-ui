"""지금 백오피스 화면 다시 그리기 + 개편 시안과 나란히 비교 페이지 만들기.

재료 (사내 저장소 apps/admin 에서 가져옴 — 이 저장소에는 넣지 않음):
  BO_CUR/snap/*.html          실제 React 화면을 그 저장소의 테스트 데이터로 그린 결과 (vitest + renderApp, 화면 마크업 그대로)
  BO_CUR/src/main/resources/static/css   지금 백오피스 CSS · 아이콘 · 로고 · 글꼴
  BO_CUR/frontend/dist/assets/main-*.css  React 화면 CSS
결과:
  dist/bo-current.html   지금 백오피스 (화면 고르기)
  dist/bo-compare.html   지금 ↔ 개편 시안 나란히
사용: python3 tools/bo_current_build.py <BO_CUR 폴더>
"""
import sys, re, glob, base64, json, pathlib, subprocess, tempfile, os

CUR = pathlib.Path(sys.argv[1])
ROOT = pathlib.Path(__file__).resolve().parent.parent
CSSD = CUR / 'src/main/resources/static/css'

# ---------- 화면 고르기: (key, 지금 메뉴 이름, 스냅샷 파일 이름 일부, 개편 시안 key, 설명) ----------
SCREENS = [
    ('console', '고객 관리 › 고객 · 사업장 (처음 화면)', 'CustomerPages.test.tsx_::_콘솔_처음_화면_트리_자리', 'home', '지금 처음 화면 = 트리 + 지금 처리할 것 4가지 + 전체 현황. 개편: [오늘 할 일]로 넓히고 트리 화면은 [고객·현장 한눈에]로 그대로.'),
    ('biz', '고객 관리 › 고객사', 'CustomerPages.test.tsx_::_고객사_상세_계정_카드', 'bizs', '그대로 옮김.'),
    ('pobs', '고객 관리 › 사업장 목록', 'CustomerPages.test.tsx_::_사업장_목록', 'sites', '개편: 목록에 상태 · 개통 진행, 상세에 개통 점검 · 도면 · 영상 보관 탭.'),
    ('alarm', '고객 관리 › 사업장 알람', 'CustomerPages.test.tsx_::_사업장_알람_수신자는_보기만', 'sites', '개편: 현장 › 알람 탭으로 (내용 그대로).'),
    ('users', '고객 관리 › 계정 · 접근 권한', 'UserPages.test.tsx_::_계정_목록', 'users', '그대로 옮김.'),
    ('auth', '고객 관리 › 계정 › 권한 네트워킹', 'UserPages.test.tsx_::_권한_네트워킹_사업장_권한_부여', 'users', '그대로 옮김.'),
    ('assets', '영상 인프라 › 카메라 관리 (자산)', 'CameraPages.test.tsx_::_전체_카메라_자산', 'assets', '그대로 옮김.'),
    ('onboard', '영상 인프라 › 카메라 관리 (온보딩)', 'CameraPages.test.tsx_::_카메라_온보딩_준비_흐름_cameras_요약_카드_장비별', 'onboard', '그대로. 개편: 현장 개통 점검 4단계가 이 결과를 셈.'),
    ('cctv', '영상 인프라 › CCTV 운영 현황', 'CctvPages.test.tsx_::_CCTV_운영_현황_cctv_8칸_상황판_카메라_상태_필터', 'cctv', '개편: 끊긴 지 몇 분 · 담당자 문자.'),
    ('cctvd', '영상 인프라 › CCTV 운영 상세', 'CctvOpsDetail.test.tsx_::_CCTV_운영_상세_개요_핵심_상태_카드', 'cctv', '그대로 (카메라 상세).'),
    ('ptz', '영상 인프라 › PTZ 사용권', 'PtzControlPage.test.tsx_::_PTZ_사용권_화면_틀_표', 'ptz', '개편: 고객 화면 PTZ 판으로 돌리는 사람도 여기 보임.'),
    ('nvr', '영상 인프라 › NVR · 서버', 'NvrPages.test.tsx_::_NVR_화면_전역_목록', 'nvr', '그대로. 동영상서버와 한 화면 탭으로.'),
    ('edge', '영상 인프라 › 엣지서버', 'EdgePages.test.tsx_::_엣지서버_상세_역량', 'edge', '그대로 옮김.'),
    ('server', 'AI 분석 › 분석서버 상세', 'OverviewTab.test.tsx_::_개요_시스템_자원_카드_잎을_전부_채운', 'servers', '그대로 옮김 (탭 9개).'),
    ('nodes', 'AI 분석 › 엣지 상태', 'NodePages.test.tsx_::_엣지_상태_화면_목록_상태_문구', 'nodes', '그대로 옮김.'),
    ('wf', 'AI 분석 › 분석 구성', 'WorkflowListPage.test.tsx_::_분석_구성_목록_쓰기_권한', 'workflows', '그대로. 개편: 학습 데이터 → 입력 세트.'),
    ('models', 'AI 분석 › 모델 관리', 'ModelPages.test.tsx_::_모델_관리_화면_목록', 'models', '개편: 학습 근거(오탐 묶음) 칸.'),
    ('lte', '자원 · 계약 › LTE 운영', 'LteLinesPage.test.tsx_::_LTE_운영_LTE_네_메뉴', 'lte', '그대로 옮김.'),
    ('contracts', '자원 · 계약 › 계약 · 비용', 'ContractsPage.test.tsx_::_계약_관리_고객_계약', 'contracts', '그대로 옮김.'),
    ('inquiry', '시스템 › 도입 문의', 'InquiryListPage.test.tsx_::_도입_문의_목록', 'inquiry', '개편: 문의에서 바로 데모 · 체험판.'),
    ('audit', '시스템 › 감사 로그', 'AuditPages.test.tsx_::_백오피스_감사로그_필터_선택_유지', 'audit', '개편: 현장 화면 보기(대리 접속) 탭.'),
    ('webhooks', 'API 연동 › 이벤트 웹훅', 'WebhookPages.test.tsx_::_이벤트_웹훅_목록_BO_ADMIN', 'webhooks', '그대로 옮김.'),
]
# 지금은 없는 화면 (개편 시안에만)
NEW = [('golive', '개통 점검'), ('view', '현장 화면 보기'), ('training', 'AI 학습 데이터'), ('demo', '데모 현장'), ('trial', '체험판'), ('usage', '사용 리포트'), ('alerts', '장애 알림'), ('notice', '공지 · 점검'), ('phrases', '보고서 문구 · 양식')]
NAVKEY = {'/app/console': 'console', '/app/users': 'users', '/app/cameras': 'assets', '/app/cctv': 'cctv', '/app/ptz/control': 'ptz', '/app/nvr': 'nvr',
          '/app/edge/devices': 'edge', '/app/analysis/servers': 'server', '/app/analysis/nodes': 'nodes', '/app/analysis/workflows': 'wf', '/app/analysis/models': 'models',
          '/app/lte-lines': 'lte', '/app/contracts': 'contracts', '/app/inquiries': 'inquiry', '/app/audit/bo': 'audit', '/app/webhooks': 'webhooks'}

def snap(part):
    m = [f for f in glob.glob(str(CUR / 'snap' / '*.html')) if part in os.path.basename(f)]
    if not m: raise SystemExit('스냅샷 없음: ' + part)
    s = open(sorted(m, key=len)[0], encoding='utf-8').read()
    s = re.sub(r'^<!--.*?-->\n', '', s, flags=re.S)
    s = re.sub(r'<script\b.*?</script>', '', s, flags=re.S)
    s = s.replace('<b>테스터</b>', '<b>민홍식</b>')
    s = re.sub(r'<span class="bo-clock">[^<]*</span>', '<span class="bo-clock">오후 5:44:00</span>', s)
    # 메뉴 링크 → 이 문서 안 화면 바꾸기, 나머지 링크는 막음
    s = re.sub(r'href="(/app/[^"?#]*)[^"]*"', lambda m: 'href="#' + NAVKEY.get(m.group(1), '') + '"' if NAVKEY.get(m.group(1)) else 'href="#" data-dead="1"', s)
    s = re.sub(r'href="/(?!/)[^"]*"', 'href="#" data-dead="1"', s)
    s = re.sub(r'<form ', '<form onsubmit="return false" ', s)
    return s

# ---------- CSS ----------
order = ['assets/colors_and_type.css', 'bo.css', 'edge-device-list.css', 'camera-assets.css', 'camera-onboarding.css', 'lte-lines.css', 'contracts.css']
rest = sorted(p.name for p in CSSD.glob('*.css') if p.name not in order)
css = ''
for n in order + rest:
    t = (CSSD / n).read_text(encoding='utf-8')
    if n.startswith('assets/'): t = t.replace('url("fonts/', 'url("assets/fonts/')
    css += '\n/* ---- ' + n + ' ---- */\n' + t
css += '\n/* ---- React main ---- */\n' + next((CUR / 'frontend/dist/assets').glob('main-*.css')).read_text(encoding='utf-8')

def data_uri(path):
    b = path.read_bytes(); ext = path.suffix[1:]
    mime = {'svg': 'image/svg+xml', 'png': 'image/png', 'woff2': 'font/woff2', 'woff': 'font/woff'}[ext]
    return 'data:%s;base64,%s' % (mime, base64.b64encode(b).decode())

def icon(m):
    p = m.group(1).strip('\'"').replace('/css/', '')
    f = CSSD / p
    return 'url("%s")' % data_uri(f) if f.exists() and f.suffix != '.woff2' and f.suffix != '.woff' else m.group(0)
# 글꼴: 화면에 쓰인 글자만 남겨(서브셋) 넣음
bodies = {k: snap(p) for k, _, p, _, _ in SCREENS}
text = ''.join(re.sub(r'<[^>]+>', ' ', b) for b in bodies.values()) + ''.join(x[1] + x[4] for x in SCREENS) + '0123456789abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ·›→←…%()[]{}.,:;!?-_/+*#@&=~ '
tmp = pathlib.Path(tempfile.mkdtemp())
(tmp / 't.txt').write_text(text, encoding='utf-8')
def font(m):
    rel = m.group(1)
    f = CSSD / rel
    if not f.exists(): return m.group(0)
    out = tmp / (f.stem + '.woff2')
    if not out.exists():
        subprocess.run(['pyftsubset', str(f), '--text-file=' + str(tmp / 't.txt'), '--flavor=woff2', '--output-file=' + str(out), '--layout-features=*'], check=True, capture_output=True)
    return 'url("%s")' % data_uri(out)
css = re.sub(r'url\("(assets/fonts/[^"]+)"\)', font, css)
css = re.sub(r'url\(([^)]*\.(?:svg|png)[\'"]?)\)', icon, css)
css = re.sub(r'format\("woff"\)', 'format("woff2")', css)

# ---------- 지금 백오피스 문서 ----------
cur_html = '<!doctype html><html lang="ko"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>지금 안전캠 백오피스</title><style>' + css + \
    '\n[data-s][hidden]{display:none!important}\n.cur-none{display:flex;align-items:center;justify-content:center;min-height:100vh;padding:24px;text-align:center;font-family:Pretendard,sans-serif;color:#5B6676;background:#F4F6F9}\n.cur-none b{display:block;font-size:20px;color:#111827;margin-bottom:6px}' + \
    '</style></head><body>' + ''.join('<section data-s="%s" hidden>%s</section>' % (k, bodies[k]) for k, _, _, _, _ in SCREENS) + \
    ''.join('<section data-s="%s" hidden><div class="cur-none"><div><b>지금 백오피스에는 이 화면이 없습니다</b>개편 시안의 [%s]은 새로 만드는 화면입니다.</div></div></section>' % (k, n) for k, n in NEW) + \
    '<script>(function(){function show(){var h=location.hash.slice(1)||"console",any=0;document.querySelectorAll("[data-s]").forEach(function(s){var on=s.dataset.s===h;s.hidden=!on;if(on)any=1});if(!any)document.querySelector("[data-s]").hidden=false;scrollTo(0,0)}' + \
    'addEventListener("hashchange",show);document.addEventListener("click",function(e){var a=e.target.closest("a[data-dead],button[type=submit]");if(a){e.preventDefault()}});show()})()</script></body></html>'
(ROOT / 'dist').mkdir(exist_ok=True)
(ROOT / 'dist/bo-current.html').write_text(cur_html, encoding='utf-8')

# ---------- 나란히 비교 ----------
new_html = '<!doctype html><html lang="ko"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"></head><body>' + (ROOT / 'dist/safetycam-backoffice.html').read_text(encoding='utf-8') + '</body></html>'
pairs = [{'k': k, 'n': n, 'to': t, 'd': d} for k, n, _, t, d in SCREENS] + [{'k': k, 'n': '(지금 없음) → ' + n, 'to': k, 'd': '새로 만드는 화면 — 지금 백오피스에는 없습니다.', 'new': 1} for k, n in NEW]
tpl = (ROOT / 'backoffice/compare.html').read_text(encoding='utf-8')
J = lambda v: json.dumps(v, ensure_ascii=False).replace('</', '<\\/')   # 스크립트 안에 넣을 때 </script> 가 끊지 않게
out = tpl.replace('/*PAIRS*/[]', J(pairs)).replace('/*CUR*/""', J(cur_html)).replace('/*NEW*/""', J(new_html))
(ROOT / 'dist/bo-compare.html').write_text(out, encoding='utf-8')
print('bo-current.html', len(cur_html) // 1024, 'KB · bo-compare.html', len(out) // 1024, 'KB')
