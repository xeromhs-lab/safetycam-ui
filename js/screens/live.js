/* =========================================================
   screens/live.js — 관제 (홈) = 영상 벽

   대형 모니터에 켜 두는 화면. 화면 전체가 영상이고, 할 일 목록 같은 기둥은 없습니다.
   - 분할: 1 · 4 · 9 · 16 (헤더 가운데 도구). 카메라 자리는 고정 — 감지가 와도 칸이 움직이지 않음
   - 감지: 그 칸 아래에 띠 하나 — "쓰러짐 1 · 안전모 미착용 2 · 49분째"
       빨강 = 확인 필요가 있음 / 노랑(단색) = 모두 조치 중(담당자 이름) / 회색 점선 = 카메라 끊김
       글자는 칸 크기를 따라 커짐 (멀리서도 읽히게, css/wall.css)
       새로 들어온 큰 위험만 처음 flashSec초(기본 5초) 번쩍 — 그 뒤엔 정지
   - 띠가 있는 칸을 누르면 = 처리 도킹 (ui/dock.js). 누른 칸에서 영상이 커져 나옴
   - 띠가 없는 칸을 두 번 누르면 = 그 카메라 1칸으로 크게 (다시 두 번 = 원래 분할)
   - 화면 밖(다른 쪽·다른 구역) 카메라의 감지는 헤더 [⚠ 조치 필요 · 화면 밖 N] 알약
   - 순찰: 10초마다 다음 쪽 (도킹 중에는 멈춤)
   다시 그리기: 카메라 칸 구성이 같으면 영상은 그대로 두고 띠·테두리만 바꿈 (깜빡임·끊김 없음)
   ========================================================= */
SC.screens = SC.screens || {};
SC.screens.live = (function () {
  var S = SC.store, U = SC.util, UI = SC.ui;
  var LAYOUTS = [1, 4, 9, 16];

  /* ---------- 어떤 카메라가 보이나 ---------- */
  /** 휴대폰은 구역 고르기 없이 늘 전체 영상 */
  function filtered(st) {
    return st.cameras.filter(function (c) { return st.ui.zone === 'all' || mobile() || (st.ui.zone === 'fav' ? c.fav : c.zone === st.ui.zone); });
  }
  /** 휴대폰(≤600px): 분할·쪽 없이 모든 카메라를 세로로 한 줄씩 (스크롤) — css/mobile.css */
  var MQ = matchMedia(SC.util.PHONE);
  function phone() { return MQ.matches; }
  /** 휴대폰 전체 = 휴대폰 폭 + 폴더블 펼친 화면(손가락, 폭 900 이하). 구역 고르기 없이 늘 전체 영상 (css/mobile.css 폴더블 부분) */
  var MQM = matchMedia('(max-width:900px)');
  function mobile() { return phone() || (MQM.matches && document.documentElement.classList.contains('is-touch')); }
  [MQ, MQM].forEach(function (q) { if (q.addEventListener) q.addEventListener('change', function () { sig = ''; S.notify(); }); });
  function per(st) { return phone() ? Math.max(1, filtered(st).length) : mobile() ? Math.min(9, st.ui.layout) : st.ui.layout; }   // 펼친 폴더블: 16분할 없음 → 9
  function pages(st) { return Math.max(1, Math.ceil(filtered(st).length / per(st))); }
  function visible(st) { var n = per(st), p = Math.min(st.ui.page, pages(st) - 1); return filtered(st).slice(p * n, p * n + n); }
  function isVisible(camId) { var st = S.get(); return st.ui.route.screen === 'live' && visible(st).some(function (c) { return c.id === camId; }); }

  /* ---------- 칸 아래 띠: 유형별 건수만 ---------- */
  function groupsOf(camId) {
    var m = {}, out = [];
    S.sel.liveOfCamera(camId).forEach(function (e) {
      if (!m[e.type]) { m[e.type] = { type: e.type, n: 0, open: 0, first: e.time, firstOpen: null, ack: null }; out.push(m[e.type]); }
      var g = m[e.type]; g.n++; if (e.time < g.first) g.first = e.time;
      if (e.status === 'open') { g.open++; if (!g.firstOpen || e.time < g.firstOpen) g.firstOpen = e.time; } else { var a = e.ackAt || e.time; if (!g.ack || a < g.ack) g.ack = a; }
    });
    return out.sort(function (a, b) { return a.first < b.first ? -1 : 1; });
  }
  function camState(c) {
    var gs = groupsOf(c.id);
    return !gs.length ? '' : gs.some(function (g) { return g.open; }) ? 'open' : 'doing';
  }
  /* v76 경과 단계: 확인 필요를 오래 둘수록 띠가 진해짐 (깜빡이지 않음 — 원칙 5).
     0~10분 기본 빨강 / 10분~ 진한 빨강 / 30분~ 가장 진한 빨강 + 흰 안쪽 선. 단계 시각은 STAGES 한 곳 */
  var STAGES = [30, 10];
  function stage(min) { return min >= STAGES[0] ? 3 : min >= STAGES[1] ? 2 : 1; }
  /** 윗사람 연락 꼬리표: 확인 필요가 escalation.min분 넘게 아무도 안 열었으면 서버가 이미 문자·전화를 보낸 상태 */
  function escTag(st, min) {
    var es = st.escalation; if (!es || !es.on || min < es.min) return '';
    var m = SC.directory.member(es.to) || {}, who = m.position || m.name || '윗사람';
    return '<span class="band__esc" title="' + es.min + '분 넘게 아무도 열지 않아 ' + U.esc(who + ' ' + (m.name || '')) + '에게 문자·전화를 보냈습니다"><i aria-hidden="true">✉</i><span>' + U.esc(who) + ' 연락</span></span>';
  }
  /** 감지 순간 사진 (v76): 칸은 지금 실시간이라 그 장면이 이미 지나갔을 수 있음 → 가장 오래된 확인 필요의 감지 순간을 띠 위에 크게.
      실제 개발: <img src="snapshotUrl"> (감지 박스는 서버가 그려 둔 그림 또는 박스 좌표로 겹쳐 그림) */
  function shotHtml(c, e, doing) {
    return '<span class="band__shot' + (doing ? ' band__shot--doing' : '') + '" aria-label="감지 순간 ' + e.time + '">' + UI.shot(c, e, '') + '<b class="band__shotc num">' + e.time + ' 감지 순간</b></span>';
  }
  /** v78 누르는 자리 나누기: 띠·감지 순간 사진 = 처리 창(= 확인 기록), 영상 = 크게 보기(전체화면, 확인 기록 없음) */
  function hit(c) { return ' data-action="live.tile" data-cam="' + c.id + '" role="button" tabindex="0" aria-label="' + U.esc(c.name) + ' 감지 처리"'; }
  function band(c, st) {
    var gs = groupsOf(c.id); if (!gs.length) return '';
    var open = gs.filter(function (g) { return g.open; }), doing = gs.filter(function (g) { return !g.open; });
    var name = function (g, n) { return '<b>' + U.esc(S.sel.typeName(g.type)) + ' ' + n + '</b>'; };
    if (open.length) {
      var first = open.map(function (g) { return g.firstOpen; }).sort()[0];
      var doingN = gs.reduce(function (k, g) { return k + g.n - g.open; }, 0);
      var min = Math.max(0, U.minutesBetween(first, st.now));
      var lead = S.sel.liveOfCamera(c.id).filter(function (e) { return e.status === 'open'; }).sort(function (a, b) { return a.time < b.time ? -1 : 1; })[0];
      return '<div class="band band--open band--l' + stage(min) + '"' + hit(c) + '>' + (lead ? shotHtml(c, lead) : '') + '<span class="band__ic">!</span><span class="band__txt">' + open.map(function (g) { return name(g, g.open); }).join(' · ') +
        (doingN ? ' <em>· 조치 중 ' + doingN + '</em>' : '') + '</span><span class="band__go">눌러서 처리 ›</span>' + escTag(st, min) + '<span class="band__tm">' + U.since(first) + '</span></div>';
    }
    /* 조치 중 띠 = 조치 시작(처음 연 시각)부터 지난 시간. 사람 이름은 넣지 않음 (로그인이 없어 "누가"는 확실하지 않음 → 위험기록·서랍에서) */
    var ack = doing.map(function (g) { return g.ack; }).filter(Boolean).sort()[0];
    /* v78: 조치 중에도 감지 순간 사진 — 경미한 건은 열어 본 뒤 그대로 두는 일이 많아 노란 띠가 오래 남음. 무엇 때문인지 열지 않고 알게 (노란 테두리, 조금 작게) */
    var dl = S.sel.liveOfCamera(c.id).slice().sort(function (a, b) { return a.time < b.time ? -1 : 1; })[0];
    return '<div class="band band--doing"' + hit(c) + '>' + (dl ? shotHtml(c, dl, true) : '') + '<span class="band__ic">▶</span><span class="band__txt">조치 중 · ' + doing.map(function (g) { return name(g, g.n); }).join(' · ') + '</span>' +
      '<span class="band__go">눌러서 보기 ›</span>' + (ack ? '<span class="band__tm" title="처음 연 ' + ack + '부터">' + U.since(ack) + '</span>' : '') + '</div>';
  }

  /* ---------- 새 감지 번쩍임: 처음 화면에 보인 뒤 flashSec초만 ---------- */
  function flash(c, st) {
    var fresh = S.sel.liveOfCamera(c.id).filter(function (e) { return e.status === 'open' && S.sel.isNew(e); });
    if (!fresh.length || !st.flashSec) return '';
    var seen = st.ui.seen, id = fresh[fresh.length - 1].id;
    if (!seen[id]) seen[id] = Date.now();
    var left = st.flashSec * 1000 - (Date.now() - seen[id]);
    if (left <= 0) return '';
    var n = Math.max(1, Math.round(left / 800));
    return ' style="--flash-n:' + n + '"';
  }

  /* ---------- 찾아가기: 헤더 [⚠ 조치 필요]를 누르면 그 카메라 칸으로 넘어가 3번 깜빡임 ---------- */
  var loc = { cam: null, at: 0 };
  var LOC_MS = 2000;
  function locating(c) { return loc.cam === c.id && Date.now() - loc.at < LOC_MS; }
  /** 확인 필요 카메라 — 가장 오래된 감지 순 */
  function openCams(st) {
    var out = [];
    st.events.filter(function (e) { return e.status === 'open' && e.date === st.today; }).sort(function (a, b) { return a.time < b.time ? -1 : 1; })
      .forEach(function (e) { if (out.indexOf(e.cameraId) < 0) out.push(e.cameraId); });
    return out;
  }
  function openOnPage(st, pg) { var n = per(st); return filtered(st).slice(pg * n, pg * n + n).filter(function (c) { return camState(c) === 'open'; }).length; }

  /* ---------- v82 PTZ 조정 (이동형 카메라 · 1분할일 때만) ----------
     기존 코드 ptz.js · 서버 PTZ 엔진 기능을 화면에 둠. 여러 칸(4·9·16분할)에서는 칸이 작아 조작이 어렵고 실수로 돌리기 쉬워 두지 않음.
     방향(▲▼◀▶ · 가운데 = 처음 자리) · 확대(− +) · 저장한 자리(프리셋) · 순찰(저장한 자리 차례로) · 자동 추적(사람 따라가기)
     손으로 돌리면 순찰·자동 추적은 꺼짐 (실제 PTZ 와 같음). [접기]로 작게 — 이 모니터가 기억 */
  var PZ = {};   // 카메라id → { x, y, z, preset, patrol, track } (실제는 서버가 지금 자리를 알려 줌)
  var ptzFold = U.storage.get('sc.ptzFold', false);
  function pz(id) { return PZ[id] || (PZ[id] = { x: 0, y: 0, z: 1, preset: 0, patrol: false, track: false }); }
  function ptzOn(c, st) { return c.kind === '이동형' && per(st) === 1 && !mobile(); }
  function ptzView(c) { var p = pz(c.id); return '--ptz:scale(' + (p.z + .3) + ') translate(' + (-p.x * 10) + '%,' + (-p.y * 10) + '%)'; }   // 시안: 그림을 옮겨 돌린 것처럼 (실제는 카메라가 움직임)
  var PTZ_IC = '<svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="3" fill="currentColor"/><path d="M12 2.5l2.5 3h-5zM12 21.5l-2.5-3h5zM2.5 12l3-2.5v5zM21.5 12l-3 2.5v-5z" fill="currentColor"/></svg>';
  /** 리모컨 안쪽 (PC 1분할 판 · 휴대폰 리모컨 공통) — 버튼은 가까운 [data-cam] 의 카메라를 움직임 */
  function remoteBody(c, st, m) {
    var p = pz(c.id), names = (st.ptzPresets && st.ptzPresets[c.id]) || ['정면', '왼쪽', '오른쪽'];
    var b = function (x, y, lbl, txt) { return '<button type="button" data-action="ptz.move" data-x="' + x + '" data-y="' + y + '" aria-label="' + lbl + '">' + txt + '</button>'; };
    var pad = '<div class="ptz__pad">' + '<i></i>' + b(0, -1, '위로', '▲') + '<i></i>' + b(-1, 0, '왼쪽으로', '◀') +
        '<button type="button" class="ptz__home" data-action="ptz.home" aria-label="처음 자리로" title="처음 자리로">⌂</button>' + b(1, 0, '오른쪽으로', '▶') + '<i></i>' + b(0, 1, '아래로', '▼') + '<i></i></div>';
    var zoom = '<div class="ptz__zoom"><button type="button" data-action="ptz.zoom" data-d="-1" aria-label="축소"' + (p.z <= 1 ? ' disabled' : '') + '>−</button><span class="num">' + p.z.toFixed(1) + '배</span><button type="button" data-action="ptz.zoom" data-d="1" aria-label="확대"' + (p.z >= 4 ? ' disabled' : '') + '>+</button></div>';
    var pre = '<div class="ptz__pre">' + names.map(function (n, i) { return '<button type="button" class="' + (p.preset === i + 1 ? 'is-on' : '') + '" data-action="ptz.preset" data-n="' + (i + 1) + '"><b class="num">' + (i + 1) + '</b>' + U.esc(n) + '</button>'; }).join('') + '</div>';
    var sw = function (k, t, sub, on) { return '<div class="ptz__sw"><span><b>' + t + '</b><small>' + sub + '</small></span><button type="button" class="sw' + (on ? ' is-on' : '') + '" data-action="ptz.' + k + '" aria-pressed="' + on + '" aria-label="' + t + '"></button></div>'; };
    var sws = sw('patrol', '순찰', '저장한 자리를 20초씩 차례로', p.patrol) + sw('track', '자동 추적', p.track ? '사람을 따라 움직이는 중' : '사람이 나타나면 따라감', p.track);
    if (m) return '<div class="ptzm__ctl">' + pad + '<div class="ptzm__side">' + zoom + '<div class="ptz__l">저장한 자리</div>' + pre + '</div></div><div class="ptzm__sws">' + sws + '</div>';
    return pad + zoom + '<div class="ptz__l">저장한 자리</div>' + pre + sws;
  }
  /* v96 제자리 고치기: 새로 그린 내용과 비교해 바뀐 글자·속성만 고침 (리모컨이 매번 다시 올라오거나 깜빡이지 않게, 누르던 버튼 포커스 유지) */
  function morph(a, b) {
    if (a.nodeType !== b.nodeType || a.nodeName !== b.nodeName) { a.parentNode.replaceChild(b, a); return; }
    if (a.nodeType === 3) { if (a.nodeValue !== b.nodeValue) a.nodeValue = b.nodeValue; return; }
    if (a.nodeType !== 1) return;
    [].slice.call(a.attributes).forEach(function (x) { if (!b.hasAttribute(x.name)) a.removeAttribute(x.name); });
    [].slice.call(b.attributes).forEach(function (x) { if (a.getAttribute(x.name) !== x.value) a.setAttribute(x.name, x.value); });
    morphKids(a, b);
  }
  function morphKids(a, b) {
    var bk = [].slice.call(b.childNodes), ak = [].slice.call(a.childNodes);
    bk.forEach(function (n, i) { if (ak[i]) morph(ak[i], n); else a.appendChild(n); });
    for (var j = ak.length - 1; j >= bk.length; j--) a.removeChild(ak[j]);
  }
  function ptzHtml(c, st) {
    if (!ptzOn(c, st)) return ptzChip(c, st);
    if (ptzFold) return '<button type="button" class="ptz-open" data-action="ptz.fold" aria-label="PTZ 조정 열기">' + PTZ_IC + 'PTZ 조정</button>';
    return '<div class="ptz" data-action="ptz.noop" role="group" aria-label="' + U.esc(c.name) + ' PTZ 조정">' +
      '<div class="ptz__h">' + PTZ_IC + '<b>PTZ 조정</b><button type="button" class="ptz__fold" data-action="ptz.fold">접기</button></div>' + remoteBody(c, st) + '</div>';
  }
  /* ---------- v95 PTZ 버튼: 여러 칸(4·9·16분할)·휴대폰에서도 이동형 카메라 칸에 [PTZ] (전체화면 [⛶] 왼쪽, 같은 줄)
     PC: 누르면 그 카메라 1칸으로 크게 + 리모컨 판 (다시 두 번 누르기 = 원래 분할 — goCam 과 같음)
     휴대폰: 시안 비교 중 — ?ptzm=A 아래에서 올라오는 리모컨 판 · B 떠 있는 리모컨 단추 하나 · C PTZ 전용 화면 */
  var PTZM = (/[?&]ptzm=([ABC])/.exec(location.search) || [])[1] || 'A';
  var MT = { cam: null };   // 휴대폰 리모컨 대상 카메라
  function ptzChip(c, st) {
    if (c.kind !== '이동형' || (mobile() && PTZM === 'B')) return '';
    return '<button type="button" class="ptz-chip' + (mobile() && MT.cam === c.id ? ' is-on' : '') + '" data-action="ptz.pick" data-cam="' + c.id + '" aria-label="' + U.esc(c.name) + ' PTZ 조정" title="PTZ 조정 (방향·확대)">' + PTZ_IC + '<span>PTZ</span></button>';
  }

  var FS = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M4 9V5a1 1 0 0 1 1-1h4M15 4h4a1 1 0 0 1 1 1v4M20 15v4a1 1 0 0 1-1 1h-4M9 20H5a1 1 0 0 1-1-1v-4"/></svg>';
  function tile(c, st) {
    var s = camState(c), act = s === 'open' || s === 'doing', fl = act ? flash(c, st) : '';
    return '<div class="tile' + (s ? ' st-' + s : '') + (fl ? ' is-new' : '') + (locating(c) ? ' is-locate' : '') + (SC.dock.hiddenCam() === c.id ? ' is-docked-src' : '') + (mobile() && MT.cam === c.id ? ' is-ptz' : '') + '" data-cam="' + c.id + '" data-flip="c' + c.id + '" data-flip-scale' + fl +
      /* v78: 영상 부분을 누르면 감지가 있든 없든 똑같이 전체화면 보기 (처리는 띠·사진을 눌러서). 그냥 보려다 확인으로 기록되는 일이 없게 */
      ' data-action="cam.view" role="button" tabindex="0" aria-label="' + U.esc(c.name) + ' 크게 보기"' +
      '>' +
      '<div class="tile__vid"' + (ptzOn(c, st) || (mobile() && MT.cam === c.id) ? ' style="' + ptzView(c) + '"' : '') + '>' + UI.scene(c) + '</div>' + ptzHtml(c, st) +
      /* 전체화면 [⛶] — 감지 칸·일반 칸 모두 같은 자리 (PC·휴대폰). 일반 칸은 칸을 눌러도 전체화면 (ui/camview.js) */
      '<button type="button" class="tile__fs" data-action="cam.view" data-cam="' + c.id + '" aria-label="' + U.esc(c.name) + ' 전체화면" title="전체화면">' + FS + '</button>' +
      '<span class="tile__name">' + U.esc(c.name) + '<small>' + U.esc(S.sel.zoneName(c.zone)) + '</small>' + (c.fav ? '<i aria-label="즐겨찾기">★</i>' : '') + '</span>' +
      '<span class="tile__live">LIVE</span>' +
      '<span class="tile__hint" aria-hidden="true">' + FS + '눌러서 크게 보기</span>' +
      band(c, st) + '</div>';
  }

  /* ---------- 헤더 가운데 도구 (shell.js 가 부름) ---------- */
  var CTRL = '<svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="8.5" fill="none" stroke="currentColor" stroke-width="2.2"/><path d="M12 3.5a8.5 8.5 0 0 1 0 17z" fill="currentColor"/></svg>';   // 반쯤 칠한 동그라미 (관제실 모드)
  function tools(st) {
    var zones = [['all', '전체']].concat(st.zones.map(function (z) { return [z.id, z.name]; })).concat([['fav', '★ 즐겨찾기']]);
    var p = Math.min(st.ui.page, pages(st) - 1);
    return (SC.camtree ? SC.camtree.switchHtml(st) : '') +   /* v87 카메라 목록 스위치 = 관제 도구 줄 맨 앞 (메뉴 자리 고정) */
      '<span class="gnb__all" title="전체 영상 ' + st.cameras.length + '대">전체 영상 <b class="num">' + st.cameras.length + '</b></span>' +   /* 휴대폰만 보임 (구역 고르기 대신) */
      '<select class="inp gnb__sel" data-change="live.zone" aria-label="구역">' + zones.map(function (z) { return '<option value="' + U.esc(z[0]) + '"' + (st.ui.zone === z[0] ? ' selected' : '') + '>' + U.esc(z[1]) + '</option>'; }).join('') + '</select>' +
      '<div class="seg" role="group" aria-label="분할">' + LAYOUTS.map(function (n) { return '<button type="button" class="' + (per(st) === n ? 'is-on' : '') + '" data-action="live.layout" data-n="' + n + '" aria-label="' + n + '분할">' + n + '</button>'; }).join('') + '</div>' +
      /* 넘기기는 늘 같은 자리에 (쪽이 1개면 흐리게) — 분할을 바꿔도 버튼들이 움직이지 않게 */
      '<div class="pager">' + pbtn(st, p, -1) + '<span class="num">' + (p + 1) + ' / ' + pages(st) + '</span>' + pbtn(st, p, 1) + '</div>' +
      '<button type="button" class="btn btn--sm' + (st.ui.patrol ? ' is-on' : '') + '" data-action="live.patrol" aria-pressed="' + st.ui.patrol + '" title="10초마다 다음 화면으로">순찰</button>' +
      /* v76 관제실 모드: 대형 모니터·야간용 어두운 고대비 (관제 화면만). 이 모니터(브라우저)가 기억 */
      '<button type="button" class="btn btn--sm gnb__ctrl' + (st.ui.ctrl ? ' is-on' : '') + '" data-action="live.ctrl" aria-pressed="' + !!st.ui.ctrl + '" title="관제실 모드 — 꽉 찬 화면 + 어두운 고대비 (대형 모니터·야간)">' + CTRL + '<span class="gnb__ctrll">관제실</span></button>' +
      /* 전체화면 돌려보기: 감지 있는 카메라부터 한 대씩 전체화면 (휴대폰은 목록 맨 위 줄에) */
      '<button type="button" class="btn btn--sm gnb__fsp" data-action="cam.patrol" title="전체화면 돌려보기 — 감지 있는 카메라부터" aria-label="전체화면 돌려보기">' + FS + '<span class="gnb__fspl">돌려보기</span></button>';
  }

  /** 넘기기 버튼 + 그쪽 화면의 확인 필요 카메라 수 (빨간 숫자, 버튼 모서리에 겹쳐 붙어 자리 안 바뀜) */
  var ARW_L = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M15 5l-7 7 7 7" fill="none" stroke="currentColor" stroke-width="2.8" stroke-linecap="round" stroke-linejoin="round"/></svg>';
  var ARW_R = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M9 5l7 7-7 7" fill="none" stroke="currentColor" stroke-width="2.8" stroke-linecap="round" stroke-linejoin="round"/></svg>';
  function pbtn(st, p, dir) {
    /* 돌아가지 않음: 첫 쪽에서 ‹, 마지막 쪽에서 › 는 흐리게 (끝까지 가면 되돌아가기만) */
    var n = pages(st), to = p + dir, can = to >= 0 && to < n, k = can ? openOnPage(st, to) : 0;
    return '<button type="button" data-action="live.page" data-d="' + dir + '" aria-label="' + (dir < 0 ? '이전' : '다음') + ' 화면' + (k ? ' (확인 필요 ' + k + '곳)' : '') + '"' + (can ? '' : ' disabled') + '>' + (dir < 0 ? ARW_L + '<span class="pager__lbl">이전</span>' : '<span class="pager__lbl">다음</span>' + ARW_R) +
      (k ? '<i class="pager__n">' + k + '</i>' : '') + '</button>';
  }

  /* ---------- 그리기 ----------
     모든 화면(쪽)을 옆으로 나란히 그려 두고, 넘길 때는 띠(track)만 옆으로 미끄러뜨림 → 다시 그리지 않으니 번쩍임 없음.
     분할·구역·카메라 구성이 바뀔 때만 새로 그림(짧게 서서히 나타남).
     실제 영상 연결 시: 지금 쪽 + 넘어가는 동안의 옆 쪽만 재생, 나머지 쪽은 마지막 정지 화면 (docs/06) */
  var sig = '', curP = -1;
  function pageHtml(st, cams, i, n, cur, total) {
    return '<main class="wall" data-n="' + n + '" data-pg="' + i + '" aria-label="영상 벽 ' + (i + 1) + '/' + total + '"' + (i === cur ? '' : ' inert aria-hidden="true"') + '>' +
      cams.map(function (c) { return tile(c, st); }).join('') +
      (cams.length < n ? new Array(n - cams.length + 1).join('<div class="tile tile--empty" aria-hidden="true"></div>') : '') + '</main>';
  }
  function render(root) { wallRender(root); renderM(S.get()); }
  function wallRender(root) {
    var st = S.get(), n = per(st), all = filtered(st), total = pages(st), p = Math.min(st.ui.page, total - 1);
    var s = n + '|' + all.map(function (c) { return c.id; }).join(',');
    var track = root.querySelector('.wallv__track');
    if (!track || s !== sig) {
      var html = '';
      for (var i = 0; i < total; i++) html += pageHtml(st, all.slice(i * n, i * n + n), i, n, p, total);
      /* 휴대폰·폭 900 이하: 돌려보기 줄 없음(v60) — 영상 칸 [⛶]로 하나 크게 본 뒤 ‹ › / 밀기로 돌려 봄. PC 는 헤더 [⛶ 돌려보기] */
      root.innerHTML = '<div class="wallv"><div class="wallv__track" style="--p:' + p + '">' + html + '</div></div>';
      var v = root.querySelector('.wallv');
      if (sig && !flipping && v.animate && !matchMedia('(prefers-reduced-motion: reduce)').matches) v.animate([{ opacity: .35 }, { opacity: 1 }], { duration: U.MOTION.fade, easing: 'ease-out' });
      sig = s; curP = p; return;
    }
    /* 쪽 넘기기: 띠만 옆으로 */
    if (p !== curP) {
      track.style.setProperty('--p', p);
      [].forEach.call(track.children, function (w, i) { if (i === p) { w.removeAttribute('inert'); w.removeAttribute('aria-hidden'); } else { w.setAttribute('inert', ''); w.setAttribute('aria-hidden', 'true'); } });
      curP = p;
    }
    /* 같은 구성: 영상은 두고 띠·테두리·상태만 바꿈 (모든 쪽) */
    all.forEach(function (c) {
      var t = track.querySelector('.tile[data-cam="' + c.id + '"]'); if (!t) return;
      var tmp = document.createElement('div'); tmp.innerHTML = tile(c, st); var nt = tmp.firstChild;
      ['class', 'style', 'data-action', 'role', 'tabindex', 'aria-label', 'data-path'].forEach(function (a) {
        if (nt.hasAttribute(a)) t.setAttribute(a, nt.getAttribute(a)); else t.removeAttribute(a);
      });
      var ob = t.querySelector('.band'), nb = nt.querySelector('.band');
      if (ob) ob.remove(); if (nb) t.appendChild(nb);
      t.querySelector('.tile__name').outerHTML = nt.querySelector('.tile__name').outerHTML;
      /* v82 PTZ 판·영상 자리 */
      var op = t.querySelector('.ptz,.ptz-open,.ptz-chip'), np = nt.querySelector('.ptz,.ptz-open,.ptz-chip');
      if (op && np && op.className.split(' ')[0] === np.className.split(' ')[0]) morph(op, np);   // v96 같은 판이면 바뀐 곳만
      else { if (op) op.remove(); if (np) t.insertBefore(np, t.querySelector('.tile__fs')); }
      var ov = t.querySelector('.tile__vid'), nv = nt.querySelector('.tile__vid'); if (ov && nv) ov.setAttribute('style', nv.getAttribute('style') || '');
    });
  }

  function setLayout(n, page) { U.storage.set('sc.layout', n); S.ui({ layout: n, page: page || 0 }); }
  /* v61: 분할·구역을 바꾸면 칸이 새 자리·크기로 미끄러짐 (SC.ui.flip). 감지가 들어와도 칸 자리는 그대로(원칙) — 사용자가 바꿀 때만 */
  var flipping = false;
  function moveTiles(fn) { flipping = true; try { UI.flip('#screen-live', fn); } finally { flipping = false; } }

  /** 카메라 찾아가기 (⚠ 알약 · v85 카메라 목록 공통)
   *  ① 관제가 아니면 관제로 ② 구역 필터에 안 보이면 "전체"로 ③ 그 칸이 있는 쪽으로 스르륵 ④ 칸이 3번 깜빡
   *  one = true 면 그 카메라 1칸으로 크게 (원래 분할은 prevLayout 에 기억 — 카메라 화면의 [크게 보기]와 같은 방식) */
  function goCam(cam, one) {
    var st = S.get();
    if (st.ui.route.screen !== 'live') { SC.actions.run('nav.go', { path: 'live' }); st = S.get(); }
    var patch = {};
    if (!filtered(st).some(function (c) { return c.id === cam; })) { patch.zone = 'all'; st.ui.zone = 'all'; }
    var idx = filtered(st).findIndex(function (c) { return c.id === cam; });
    if (idx < 0) return;
    if (one && !mobile()) { if (st.ui.layout !== 1) patch.prevLayout = st.ui.layout; patch.layout = 1; patch.page = idx; }
    else patch.page = Math.floor(idx / per(st));
    if (st.ui.patrol) patch.patrol = false;          // 찾아간 화면에 머물도록 순찰은 멈춤
    loc = { cam: cam, at: Date.now() };
    S.ui(patch);
    if (phone()) setTimeout(function () { var t = document.querySelector('.tile[data-cam="' + cam + '"]'); if (t) t.scrollIntoView({ block: 'center', behavior: 'smooth' }); }, 60);   // 휴대폰: 그 칸까지 스크롤
    setTimeout(function () { S.notify(); }, LOC_MS + 50);   // 깜빡임 표시 정리
  }

  /* ---------- v86 관제실 모드 = 어둡게 + 꽉 찬 화면 (브라우저 주소창·탭까지 가림) ----------
     - [관제실]을 켜면 문서 전체를 꽉 찬 화면으로 (머리줄·분할·알약은 그대로 보임). 끄면 원래대로
     - Esc 등으로 꽉 찬 화면에서 나오면 관제실 모드도 같이 꺼짐 — 스위치 하나 = 상태 하나
     - 새로 고침·다시 켬: 브라우저 규칙상 꽉 찬 화면은 사람이 눌러야 켜짐 → 어두운 화면으로 열고, 화면을 처음 누를 때 꽉 찬 화면
     - 아이폰(사파리)은 문서 꽉 찬 화면이 없어 어둡게만. 영상 전체화면 보기(ui/camview.js)는 이미 꽉 찬 화면이면 그대로 씀 */
  var ctrlFs = false;
  function fsEl() { return document.fullscreenElement || document.webkitFullscreenElement; }
  function fsOK() { var d = document.documentElement; return !!(document.fullscreenEnabled || document.webkitFullscreenEnabled) && !!(d.requestFullscreen || d.webkitRequestFullscreen); }
  function ctrlFsEnter() {
    if (!fsOK() || fsEl()) return;
    var d = document.documentElement, p = null; ctrlFs = true;
    try { p = d.requestFullscreen ? d.requestFullscreen({ navigationUI: 'hide' }) : d.webkitRequestFullscreen(); } catch (e) { ctrlFs = false; }
    Promise.resolve(p).catch(function () { ctrlFs = false; });
  }
  function ctrlFsExit() {
    var was = ctrlFs; ctrlFs = false;
    if (was && fsEl() === document.documentElement) { try { (document.exitFullscreen || document.webkitExitFullscreen).call(document); } catch (e) {} }
  }
  function onCtrlFs() {
    if (!ctrlFs || fsEl()) return;
    ctrlFs = false;
    if (SC.camview && SC.camview.isOpen()) SC.camview.close();   // Esc 는 브라우저가 먼저 가져감 → 열려 있던 영상 보기도 같이 닫음
    if (S.get().ui.ctrl) { U.storage.set('sc.ctrl', false); S.ui({ ctrl: false }); UI.toast('꽉 찬 화면에서 나와 관제실 모드를 껐습니다.'); }
  }
  document.addEventListener('fullscreenchange', onCtrlFs); document.addEventListener('webkitfullscreenchange', onCtrlFs);
  /* 관제실을 켜 둔 채 다시 열었으면: 처음 누를 때 꽉 찬 화면 (누른 동작은 그대로 진행) */
  document.addEventListener('pointerdown', function () { var st = S.get(); if (st && st.ui.ctrl && st.ui.route.screen === 'live' && !fsEl() && !mobile()) ctrlFsEnter(); }, true);
  setTimeout(function () { var st = S.get(); if (st && st.ui.ctrl && st.ui.route.screen === 'live' && fsOK() && !fsEl() && !mobile()) UI.toast('관제실 모드: 화면을 한 번 누르면 꽉 찬 화면이 됩니다.'); }, 1200);

  /* ---------- v95 휴대폰 PTZ 리모컨 (시안 3안) ---------- */
  function camOf(el) { var h = el.closest('[data-cam]'); return +h.dataset.cam; }
  function movable() { return filtered(S.get()).filter(function (c) { return c.kind === '이동형'; }).map(function (c) { return c.id; }); }
  function scrollTileTop(t) { var sc = t.closest('.wallv') || document.scrollingElement; sc.scrollTo({ top: sc.scrollTop + t.getBoundingClientRect().top - sc.getBoundingClientRect().top - 8, behavior: 'smooth' }); }   // 휴대폰은 영상 벽(.wallv)이 스크롤됨
  /** B안: 화면에 가장 많이 보이는 이동형 카메라 */
  function mostVisible() {
    var best = null, area = 0, vh = innerHeight;
    movable().forEach(function (id) { var t = document.querySelector('#screen-live .tile[data-cam="' + id + '"]'); if (!t) return; var r = t.getBoundingClientRect(); var a = Math.max(0, Math.min(r.bottom, vh - 260) - Math.max(r.top, 60)); if (a > area) { area = a; best = id; } });
    return best || movable()[0] || null;
  }
  function renderM(st) {
    var host = document.getElementById('ptzm');
    if (!host) { host = document.createElement('div'); host.id = 'ptzm'; document.body.appendChild(host); }
    var live = st.ui.route.screen === 'live' && mobile();
    if (!live) { if (host.firstChild) host.innerHTML = ''; if (host.className) host.className = ''; return; }
    var c = MT.cam ? S.sel.camera(MT.cam) : null, h = '';
    if (PTZM === 'B') {
      var any = movable().length;
      if (any && !(MT.open && c)) h = '<button type="button" class="ptzm-fab" data-action="ptzm.fab" aria-label="PTZ 리모컨 열기">' + PTZ_IC + '<span>PTZ</span></button>';
      if (MT.open && c) h = '<div class="ptzm ptzm--float" data-cam="' + c.id + '" role="group" aria-label="' + U.esc(c.name) + ' PTZ 리모컨">' +
        '<div class="ptzm__h"><button type="button" class="ptzm__step" data-action="ptzm.step" data-d="-1" aria-label="이전 이동형 카메라">‹</button><b>' + U.esc(c.name) + '<small>' + U.esc(S.sel.zoneName(c.zone)) + ' · 파란 테두리 칸</small></b><button type="button" class="ptzm__step" data-action="ptzm.step" data-d="1" aria-label="다음 이동형 카메라">›</button><button type="button" class="ptzm__x" data-action="ptzm.fab" aria-label="리모컨 닫기">✕</button></div>' +
        remoteBody(c, st, true) + '</div>';
    } else if (c && PTZM === 'A') {
      h = '<div class="ptzm ptzm--sheet" data-cam="' + c.id + '" role="dialog" aria-label="' + U.esc(c.name) + ' PTZ 리모컨"><div class="ptzm__grab" aria-hidden="true"></div>' +
        '<div class="ptzm__h">' + PTZ_IC + '<b>' + U.esc(c.name) + '<small>' + U.esc(S.sel.zoneName(c.zone)) + ' · 위 파란 테두리 칸이 움직입니다</small></b><button type="button" class="ptzm__x" data-action="ptzm.close">닫기</button></div>' +
        remoteBody(c, st, true) + '</div>';
    } else if (c && PTZM === 'C') {
      var others = movable().filter(function (id) { return id !== c.id; });
      h = '<div class="ptzm ptzm--full" data-cam="' + c.id + '" role="dialog" aria-label="' + U.esc(c.name) + ' PTZ 조정">' +
        '<div class="ptzm__top"><button type="button" class="ptzm__back" data-action="ptzm.close">‹ 관제</button><b>' + U.esc(c.name) + ' <small>' + U.esc(S.sel.zoneName(c.zone)) + '</small></b><span class="ptzm__live">● LIVE</span></div>' +
        '<div class="ptzm__vid"><div class="tile__vid" style="' + ptzView(c) + '">' + UI.scene(c) + '</div></div>' +
        '<div class="ptzm__body">' + remoteBody(c, st, true) +
        (others.length ? '<div class="ptz__l">다른 이동형 카메라</div><div class="ptzm__cams">' + others.map(function (id) { var o = S.sel.camera(id); return '<button type="button" data-action="ptzm.to" data-cam="' + id + '">' + U.esc(o.name) + '</button>'; }).join('') + '</div>' : '') + '</div></div>';
    }
    if (host.className !== 'ptzm-host is-' + PTZM) host.className = 'ptzm-host is-' + PTZM;
    var tmp = document.createElement('div'); tmp.innerHTML = h;
    if (host.innerHTML !== tmp.innerHTML) morphKids(host, tmp);   // v96 그대로면 손대지 않고, 바뀌면 바뀐 곳만 (올라오는 효과는 처음 열 때 한 번)
    document.documentElement.classList.toggle('ptzm-lock', !!(c && PTZM === 'C'));
    document.documentElement.classList.toggle('ptzm-sheet', !!(c && PTZM === 'A'));
    document.documentElement.classList.toggle('ptzm-float', !!(c && PTZM === 'B' && MT.open));
  }
  S.subscribe(function () { renderM(S.get()); });   // 다른 화면으로 가면 리모컨 치움
  /* B안: 리모컨이 열려 있으면 스크롤할 때 가장 많이 보이는 이동형 카메라로 대상이 바뀜 (‹ › 로 직접 고른 뒤 1.5초는 그대로) */
  var scT = null;
  document.addEventListener('scroll', function () {   // 영상 벽(.wallv) 스크롤 — 붙잡기(capture)로 받음
    if (PTZM !== 'B' || !MT.open || Date.now() - (MT.lock || 0) < 1500) return;
    clearTimeout(scT); scT = setTimeout(function () { var id = mostVisible(); if (id && id !== MT.cam) { MT.cam = id; S.notify(); } }, 120);
  }, { passive: true, capture: true });

  SC.actions.register({
    /** 헤더 [⚠ 조치 필요] — 가장 오래된 확인 필요 카메라로 찾아가기. 15초 안에 다시 누르면 다음 카메라.
     *  ① 관제가 아니면 관제로 ② 구역 필터에 안 보이면 "전체"로 ③ 그 칸이 있는 쪽으로 영상 띠가 스르륵 (render 의 track) ④ 칸이 3번 깜빡. 처리는 칸을 눌러서 */
    'live.locate': function () {
      var st = S.get(), cams = openCams(st); if (!cams.length) return;
      var i = loc.cam && Date.now() - loc.at < 15000 ? (cams.indexOf(loc.cam) + 1) % cams.length : 0;
      goCam(cams[i]);
    },
    'live.tile': function (d, el) {
      var st = S.get(), c = +d.cam, list = S.sel.liveOfCamera(c);
      /* 확인 필요가 먼저, 그 안에서 오래된 것 먼저 */
      var e = list.filter(function (x) { return x.status === 'open'; }).sort(function (a, b) { return a.time < b.time ? -1 : 1; })[0] || list[0];
      if (e) SC.dock.open(e.id, el);
    },
    'live.layout': function (d) { S.ui({ prevLayout: null }, true); moveTiles(function () { setLayout(+d.n); }); },
    'live.zone': function (d, el) { moveTiles(function () { S.ui({ zone: d.v != null ? d.v : el.value, page: 0 }); }); },
    'live.page': function (d) { var st = S.get(), n = pages(st), to = Math.min(st.ui.page, n - 1) + +d.d; if (to < 0 || to >= n) return; S.ui({ page: to }); },
    'live.ctrl': function () {
      var on = !S.get().ui.ctrl; U.storage.set('sc.ctrl', on); S.ui({ ctrl: on });
      if (on) ctrlFsEnter(); else ctrlFsExit();
      UI.toast(on ? '관제실 모드: 화면을 꽉 채우고 어둡게 바꿉니다. 끄려면 [관제실]을 다시 누르거나 Esc. 이 모니터가 기억합니다.' : '밝은 화면으로 돌아왔습니다.');
    },
    /* v82 PTZ (1분할 · 이동형) */
    'ptz.noop': function () {},
    /** v95 [PTZ] 칩: PC = 그 카메라 1칸 + 리모컨 판 / 휴대폰 = 리모컨 (A 아래 판 · C 전용 화면) */
    'ptz.pick': function (d, el, ev) {
      if (ev) ev.stopPropagation();
      var id = +d.cam;
      if (!mobile()) { if (ptzFold) { ptzFold = false; U.storage.set('sc.ptzFold', false); } goCam(id, true); return; }
      MT.cam = MT.cam === id && PTZM === 'A' ? null : id; S.notify();
      if (MT.cam && PTZM === 'A') setTimeout(function () { var t = document.querySelector('#screen-live .tile[data-cam="' + id + '"]'); if (t) scrollTileTop(t); }, 30);
    },
    'ptzm.close': function () { MT.cam = null; MT.open = false; S.notify(); },
    'ptzm.fab': function () { MT.open = !MT.open; if (MT.open) MT.cam = mostVisible() || MT.cam; else MT.cam = null; S.notify(); },
    'ptzm.step': function (d) { var l = movable(); if (!l.length) return; var i = l.indexOf(MT.cam); MT.cam = l[(i + (+d.d) + l.length) % l.length]; MT.lock = Date.now(); S.notify();
      var t = document.querySelector('#screen-live .tile[data-cam="' + MT.cam + '"]'); if (t && PTZM === 'B') scrollTileTop(t); },
    'ptzm.to': function (d) { MT.cam = +d.cam; S.notify(); },
    'ptz.fold': function () { ptzFold = !ptzFold; U.storage.set('sc.ptzFold', ptzFold); S.notify(); },
    'ptz.move': function (d, el) { var c = camOf(el), p = pz(c), was = p.patrol || p.track;
      p.x = Math.max(-1, Math.min(1, p.x + d.x * .25)); p.y = Math.max(-1, Math.min(1, p.y + d.y * .25)); p.preset = 0; p.patrol = p.track = false;
      SC.api.ptz(c, { op: 'move', pan: +d.x, tilt: +d.y }); S.notify(); if (was) UI.toast('손으로 돌려서 순찰·자동 추적을 껐습니다.'); },
    'ptz.home': function (d, el) { var c = camOf(el), p = pz(c); p.x = p.y = 0; p.z = 1; p.preset = 1; SC.api.ptz(c, { op: 'home' }); S.notify(); },
    'ptz.zoom': function (d, el) { var c = camOf(el), p = pz(c); p.z = Math.max(1, Math.min(4, p.z + d.d * .5)); SC.api.ptz(c, { op: 'zoom', d: +d.d }); S.notify(); },
    'ptz.preset': function (d, el) { var c = camOf(el), p = pz(c), n = +d.n; p.preset = n; p.x = [0, 0, -.75, .75][n] || 0; p.y = [0, 0, .25, .25][n] || 0; p.z = n === 1 ? 1 : 1.5; p.track = false; SC.api.ptz(c, { op: 'preset', n: n }); S.notify(); },
    'ptz.patrol': function (d, el) { var c = camOf(el), p = pz(c); p.patrol = !p.patrol; if (p.patrol) p.track = false; SC.api.ptz(c, { op: 'patrol', on: p.patrol }); S.notify(); UI.toast(p.patrol ? '순찰: 저장한 자리를 20초씩 차례로 돕니다.' : 'PTZ 순찰을 멈췄습니다.'); },
    'ptz.track': function (d, el) { var c = camOf(el), p = pz(c); p.track = !p.track; if (p.track) p.patrol = false; SC.api.ptz(c, { op: 'track', on: p.track }); S.notify(); UI.toast(p.track ? '자동 추적: 사람이 나타나면 카메라가 따라 움직입니다.' : '자동 추적을 껐습니다.'); },
    'live.patrol': function () { var on = !S.get().ui.patrol; S.ui({ patrol: on }); UI.toast(on ? '순찰: 10초마다 다음 화면으로 넘깁니다. (처리 중에는 멈춤)' : '순찰을 멈췄습니다.'); }
  });

  /* 순찰 · 번쩍임 끝내기 · 경과 시간 갱신 */
  setInterval(function () { var st = S.get(); if (st.ui.patrol && st.ui.route.screen === 'live' && !SC.dock.isOpen() && pages(st) > 1) S.ui({ page: (st.ui.page + 1) % pages(st) }); }, 10000);
  setInterval(function () { if (S.get().ui.route.screen === 'live') S.notify(); }, 5000);

  return { render: render, tools: tools, isVisible: isVisible, filtered: filtered, camState: camState, visible: visible, goCam: goCam, mobile: mobile };
})();
