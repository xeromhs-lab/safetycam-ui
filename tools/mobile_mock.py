#!/usr/bin/env python3
"""tools/mobile_mock.py — 휴대폰 화면 시안 한 장 만들기
dist/safetycam-prod.html(시연 도구 뺀 실제 앱)을 한 번만 넣고, 휴대폰 틀 여러 개가 같은 앱을
서로 다른 화면(#/주소)으로 띄웁니다. 시안 속 화면은 그림이 아니라 실제로 누르고 쓸 수 있는 앱입니다.
사용: python3 build.py --prod && python3 tools/mobile_mock.py [출력 파일]
"""
import html as H, pathlib, sys

ROOT = pathlib.Path(__file__).resolve().parent.parent
app = (ROOT / 'dist' / 'safetycam-prod.html').read_text(encoding='utf-8')
out = pathlib.Path(sys.argv[1]) if len(sys.argv) > 1 else ROOT / 'dist' / 'safetycam-mobile.html'

# (제목, 주소, 설명, 열린 뒤 할 일 JS)
SCREENS = [
    ('관제', 'live', '분할·쪽 없이 카메라를 세로로 한 줄씩. 띠가 있는 칸을 누르면 처리. 휴대폰은 구역 고르기 없이 늘 전체 영상(맨 위 "전체 영상 N"). 메뉴는 엄지가 닿는 아래 탭 바.', ''),
    ('처리', 'live', '위 = 영상(왼쪽 아래 "오늘 N건"), 아래 = 서랍(스크롤). [오탐] [조치 완료]는 맨 아래 고정. 닫기는 ✕ 또는 뒤로.', "setTimeout(function(){var t=document.querySelector('.tile[data-cam=\"1\"]');if(t)t.click()},500)"),
    ('위험기록', 'history/list', '상태 칸을 누르면 그것만. 표는 옆으로 밀어서 봄. 줄을 누르면 처리.', ''),
    ('기간별 통계', 'history/stats', '일별·월별·분기별·반기별·연간 + ‹ › 로 기간 이동. 숫자 칸은 두 줄.', ''),
    ('보고서', 'reports/docs', '써야 할 보고서 → 찾기 → 목록. 보고서를 누르면 그 줄이 그 자리에서 펼쳐지며 줄인 A4 윗부분 + [수정] [인쇄·PDF]. A4를 누르면 문서 보기(화면 가득). 맨 아래 미리보기 없음.', "setTimeout(function(){var b=document.querySelectorAll('.rlist .ritem')[1];if(b){b.click();setTimeout(function(){var o=document.querySelector('.ritem.is-on');if(o)o.scrollIntoView({block:'start'})},200)}},600)"),
    ('보고서 문서 보기', 'reports/docs', '목록에서 고른 뒤 아래 줄인 A4를 누르면 화면 가득. 두 손가락 벌리기 = 문서만 확대, 두 번 탭 = 2배 ↔ 폭 맞춤, [－][폭 맞춤][＋]. 아래 [닫기] [수정] [인쇄 · PDF]. 휴대폰 뒤로 가기 = 닫기.', "setTimeout(function(){SC.docview.open(1)},500)"),
    ('설정 · 감지 설정', 'cams/detail', '메뉴 4개 — 설정 안에 카메라·알림·현장·관리 묶음(위 칩 줄). 카메라는 가로로 밀어서 고름. 위험 유형 [설정 ▾]을 누르면 그 줄 아래로 서랍.', "setTimeout(function(){var b=document.querySelector('[data-action=\"rule.open\"][data-type=\"fire\"]');if(b){b.click();setTimeout(function(){var o=document.querySelector('.rule.is-open');if(o)o.scrollIntoView({block:'start'})},200)}},700)"),
]
# 전체화면 보기 · 홈 화면 추가 안내 + 폴더블 (휴대폰 화면은 늘 폴더블까지 고려): (제목, 주소, 설명, JS, 폭, 높이)
FOLD = [
    ('전체화면 보기 (세로로 든 채)', 'live', '모든 영상 칸 오른쪽 위 [⛶] (일반 칸은 눌러도). 세로로 든 채 열면 영상을 똑바로 폭에 맞춰 + "폰을 가로로 돌리면 꽉 찬 화면" 안내 → 폰을 돌리면 가로 꽉 찬 화면(화면은 한 번만 돔). ‹ › · 밀기 = 옆 카메라로 스르륵.', "setTimeout(function(){window.SC_FORCE_IOS=1;var b=document.querySelector('.tile.st-open .tile__fs');if(b)b.click()},500)", 390, 844),
    ('아이폰 · 홈 화면에 추가 안내', 'live', '아이폰 사파리에서 처음 열 때 한 번. 홈 화면 아이콘으로 열면 주소창 없이 영상을 꽉 찬 화면으로 봄. 설정 › 관제 화면 [방법 보기]로 다시.', "setTimeout(function(){window.SC_FORCE_IOS=1;SC.pwa.show()},500)", 390, 844),
    ('전체화면 보기 (가로)', 'live', '가로 꽉 찬 영상 · 감지 박스 · 아래 띠 [조치하기 →] · 좌우 ‹ › / 밀기 = 다음 카메라(끝에서 멈춤) · 3초 뒤 버튼 숨김(띠는 남김) · [✕] / 뒤로 = 목록 그 자리.', "setTimeout(function(){var b=document.querySelector('.tile.st-open .tile__fs');if(b)b.click()},500)", 844, 390),
    ('폴드 접은 화면', 'live', '폭 344(갤럭시 Z 폴드 겉화면). 휴대폰 규칙 그대로 — 세로 목록, 아래 탭 바. 280(구형 폴드)까지 헤더가 겹치지 않게 줄어듦.', '', 344, 860),
    ('폴드 펼친 화면', 'live', '폭 약 673, 거의 정사각형. 분할 영상(태블릿 배치)을 쓰되 구역 풀다운 없이 "전체 영상", 사용자는 동그라미만. 가로·세로 모두 됨.', '', 673, 841),
]
SCREENS = [s + (390, 844) for s in SCREENS] + FOLD

frames = ''.join(
    f'''<figure class="ph" style="--w:{w}px;--h:{hh}px{';grid-column:1/-1' if w > 500 else ''}"><figcaption><b>{i+1}. {t}</b><span>{d}</span></figcaption>
<div class="ph__dev"><div class="ph__notch"></div><iframe title="{t}" data-hash="{h}" data-after="{H.escape(js, quote=True)}"></iframe></div></figure>'''
    for i, (t, h, d, js, w, hh) in enumerate(SCREENS))

page = f'''<!doctype html>
<html lang="ko"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>안전캠 휴대폰 시안</title>
<style>
:root{{--bg:#EEF1F5;--ink:#111827;--mute:#5B6474;--pri:#005CFC;--line:#D7DDE6}}
*{{box-sizing:border-box}}
body{{margin:0;background:var(--bg);color:var(--ink);font-family:"Pretendard",-apple-system,"Apple SD Gothic Neo","Malgun Gothic",sans-serif}}
header{{max-width:1500px;margin:0 auto;padding:28px 20px 6px}}
h1{{margin:0;font-size:26px;letter-spacing:-.02em}}
header p{{margin:6px 0 0;color:var(--mute);line-height:1.6}}
.rules{{display:flex;gap:8px;flex-wrap:wrap;margin-top:12px}}
.rules span{{background:#fff;border:1px solid var(--line);border-radius:999px;padding:4px 12px;font-size:13px;font-weight:700}}
.grid{{max-width:1500px;margin:0 auto;padding:18px 20px 48px;display:grid;grid-template-columns:repeat(auto-fill,minmax(410px,1fr));gap:28px 20px}}
.ph{{margin:0;display:flex;flex-direction:column;align-items:center;gap:12px}}
.ph figcaption{{width:var(--w);max-width:100%;display:flex;flex-direction:column;gap:3px}}
.ph figcaption b{{font-size:17px}}
.ph figcaption span{{color:var(--mute);font-size:13px;line-height:1.55;min-height:40px}}
.ph__dev{{position:relative;width:calc(var(--w) + 20px);height:calc(var(--h) + 54px);border-radius:52px;background:#0B0F16;padding:44px 10px 10px;box-shadow:0 18px 40px rgba(15,23,42,.22)}}
.ph__notch{{position:absolute;top:12px;left:50%;transform:translateX(-50%);width:110px;height:28px;border-radius:16px;background:#0B0F16;z-index:2}}
.ph iframe{{width:var(--w);height:var(--h);border:0;border-radius:6px 6px 42px 42px;background:#fff;display:block}}
@media (max-width:460px){{.grid{{grid-template-columns:1fr;padding:12px}} .ph__dev{{transform:scale(.86);transform-origin:top center;margin-bottom:-120px}}}}
</style></head><body>
<header><h1>안전캠 · 휴대폰 화면 시안</h1>
<p>폭 390px(일반 휴대폰) 기준. 아래 화면은 그림이 아니라 실제 앱이 휴대폰 폭으로 돌아가는 모습입니다 — 눌러 보세요.<br>
같은 코드가 600px 이하에서 자동으로 이렇게 바뀝니다 (<code>css/mobile.css</code>, 관제 세로 목록은 <code>screens/live.js</code>).</p>
<div class="rules"><span>메뉴 = 아래 탭 바 (엄지)</span><span>영상 크게 = [⛶] 전체화면</span><span>아이폰 = 홈 화면에 추가 안내</span><span>헤더 한 줄: 로고 · 전체 영상 N · ⚠ 조치 필요 · 나</span><span>관제 = 세로 목록 (분할·쪽 없음)</span><span>2단 → 1단</span><span>버튼 줄은 맨 아래</span><span>보고서 = 문서 보기 + 핀치줌</span><span>폴더블: 접은 화면 280~374 · 펼친 화면 ~900</span></div></header>
<section class="grid">{frames}</section>
<script type="text/plain" id="app">{app.replace('</script', '<\\/script')}</script>
<script>
(function(){{
  var src = document.getElementById('app').textContent.replace(/<\\\\\\/script/g, '</' + 'script');
  /* 같은 앱을 틀마다 srcdoc 으로 띄움 (부모와 같은 출처 → 열린 뒤 할 일을 실행할 수 있음). 주소(#/…)는 앱이 읽기 전에 넣어 둠 */
  document.querySelectorAll('.ph iframe').forEach(function (f) {{
    var h = f.getAttribute('data-hash');
    f.addEventListener('load', function () {{
      if (f.__done) return; f.__done = true;
      var js = f.getAttribute('data-after');
      if (js) try {{ f.contentWindow.eval(js); }} catch (e) {{ console.warn(e); }}
    }});
    f.srcdoc = src.replace('<head>', '<head><script>window.SC_FORCE_TOUCH=1;try{{location.hash="#/' + h + '"}}catch(e){{}}<' + '/script>');
  }});
}})();
</script>
</body></html>'''
out.write_text(page, encoding='utf-8')
print('built', out, round(len(page) / 1024), 'KB')
