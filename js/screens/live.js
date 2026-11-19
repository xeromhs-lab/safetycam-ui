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

  /* ---------- v98 PTZ 리모컨 — 감지 조치 창과 같은 방식 (PC·휴대폰 같음) ----------
     PTZ 를 지원하는 카메라(서버 ptzYn = Y → c.ptz) 칸마다 [PTZ] (전체화면 [⛶] 바로 왼쪽). 설치 방식(이동식·고정식)과는 상관없음. 1·4·9·16분할 모두.
     [PTZ] → 그 칸 영상이 가운데로 커지며 이동 + 리모컨이 붙음 (아래 pdOpen). 원래 칸은 비워 둠. 뒤 화면은 어둡게.
       넓은 화면: 리모컨이 오른쪽에서 미끄러져 와 영상 오른쪽에 / 휴대폰 세로: 영상 위 · 리모컨이 아래에서 / 휴대폰 가로: 영상 왼쪽 · 리모컨 오른쪽
     [닫기]·Esc·뒤 화면 누르기 = 리모컨은 빠지고 영상은 원래 칸으로. 리모컨 아래 "다른 PTZ 카메라"로 바로 바꾸기.
     조정하는 동안 화면 순찰은 멈춤. 방향(▲▼◀▶ · 가운데 = 처음 자리) · 확대(− +) · 저장한 자리(프리셋) · 순찰 · 자동 추적.
     손으로 돌리면 순찰·자동 추적은 꺼짐 (실제 PTZ 와 같음) */
  var PZ = {};   // 카메라id → { x, y, z, preset, patrol, track } (실제는 서버가 지금 자리를 알려 줌)
  var MT = { cam: null };   // 리모컨을 연 카메라 (PC·휴대폰 공통)
  function pz(id) { return PZ[id] || (PZ[id] = { x: 0, y: 0, z: 1, preset: 0, patrol: false, track: false }); }
  function canPtz(c) { return !!(c && c.ptz); }
  function ptzView(c) { var p = pz(c.id); return '--ptz:scale(' + (p.z + .3) + ') translate(' + (-p.x * 10) + '%,' + (-p.y * 10) + '%)'; }   // 시안: 그림을 옮겨 돌린 것처럼 (실제는 카메라가 움직임)
  var PTZ_IC = '<svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="3" fill="currentColor"/><path d="M12 2.5l2.5 3h-5zM12 21.5l-2.5-3h5zM2.5 12l3-2.5v5zM21.5 12l-3 2.5v-5z" fill="currentColor"/></svg>';
  /** 리모컨 안쪽 — 버튼은 가까운 [data-cam] 의 카메라를 움직임 */
  function remoteBody(c, st) {
    var p = pz(c.id), names = (st.ptzPresets && st.ptzPresets[c.id]) || ['정면', '왼쪽', '오른쪽'];
    var b = function (x, y, lbl, txt) { return '<button type="button" data-action="ptz.move" data-x="' + x + '" data-y="' + y + '" aria-label="' + lbl + '">' + txt + '</button>'; };
    var pad = '<div class="ptz__pad">' + '<i></i>' + b(0, -1, '위로', '▲') + '<i></i>' + b(-1, 0, '왼쪽으로', '◀') +
        '<button type="button" class="ptz__home" data-action="ptz.home" aria-label="처음 자리로" title="처음 자리로">⌂</button>' + b(1, 0, '오른쪽으로', '▶') + '<i></i>' + b(0, 1, '아래로', '▼') + '<i></i></div>';
    var zoom = '<div class="ptz__zoom"><button type="button" data-action="ptz.zoom" data-d="-1" aria-label="축소"' + (p.z <= 1 ? ' disabled' : '') + '>−</button><span class="num">' + p.z.toFixed(1) + '배</span><button type="button" data-action="ptz.zoom" data-d="1" aria-label="확대"' + (p.z >= 4 ? ' disabled' : '') + '>+</button></div>';
    var pre = '<div class="ptz__pre">' + names.map(function (n, i) { return '<button type="button" class="' + (p.preset === i + 1 ? 'is-on' : '') + '" data-action="ptz.preset" data-n="' + (i + 1) + '"><b class="num">' + (i + 1) + '</b>' + U.esc(n) + '</button>'; }).join('') + '</div>';
    var sw = function (k, t, sub, on) { return '<div class="ptz__sw"><span><b>' + t + '</b><small>' + sub + '</small></span><button type="button" class="sw' + (on ? ' is-on' : '') + '" data-action="ptz.' + k + '" aria-pressed="' + on + '" aria-label="' + t + '"></button></div>'; };
    var sws = sw('patrol', '순찰', '저장한 자리를 20초씩 차례로', p.patrol) + sw('track', '자동 추적', p.track ? '사람을 따라 움직이는 중' : '사람이 나타나면 따라감', p.track);
    return '<div class="ptzm__ctl">' + pad + '<div class="ptzm__side">' + zoom + '<div class="ptz__l">저장한 자리</div>' + pre + '</div></div><div class="ptzm__sws">' + sws + '</div>';
  }
  /* v96 제자리 고치기: 새로 그린 내용과 비교해 바뀐 글자·속성만 고침 (리모컨이 매번 다시 뜨거나 깜빡이지 않게, 누르던 버튼 포커스 유지) */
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
  function ptzChip(c) {
    if (!canPtz(c)) return '';
    var on = MT.cam === c.id;
    return '<button type="button" class="ptz-chip' + (on ? ' is-on' : '') + '" data-action="ptz.pick" data-cam="' + c.id + '" aria-pressed="' + on + '" aria-label="' + U.esc(c.name) + ' PTZ 리모컨 ' + (on ? '닫기' : '열기') + '" title="PTZ 조정 (방향·확대)">' + PTZ_IC + '<span>PTZ</span></button>';
  }
  /** 리모컨 상태 맞추기 — 1분할 저절로 열기 · 안 보이는 칸이면 닫기. 바뀌면 true */
  function syncMT(st) {
    var was = MT.cam;
    if (MT.cam && (st.ui.route.screen !== 'live' || SC.dock.isOpen())) MT.cam = null;   // 다른 화면 · 감지 처리 창이 열리면 닫음
    return was !== MT.cam;
  }

  var FS = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M4 9V5a1 1 0 0 1 1-1h4M15 4h4a1 1 0 0 1 1 1v4M20 15v4a1 1 0 0 1-1 1h-4M9 20H5a1 1 0 0 1-1-1v-4"/></svg>';
  var OFF = ((/[?&]off=([\d,]+)/.exec(location.search) || [])[1] || '').split(',').filter(Boolean).map(Number);   // 시안 확인용 (?off=9) — 실제는 서버 online 값
  function liveHtml(c) { if (OFF.indexOf(c.id) >= 0) c = Object.assign({}, c, { online: false });
    return c.online === false ? '<span class="tile__live is-off" title="카메라와 연결이 끊겼습니다">연결 끊김</span>' : '<span class="tile__live">LIVE</span>'; }
  function tile(c, st) {
    var s = camState(c), act = s === 'open' || s === 'doing', fl = act ? flash(c, st) : '';
    return '<div class="tile' + (s ? ' st-' + s : '') + (fl ? ' is-new' : '') + (locating(c) ? ' is-locate' : '') + (SC.dock.hiddenCam() === c.id ? ' is-docked-src' : '') + (MT.cam === c.id || PD.closing === c.id ? ' is-docked-src' : '') + '" data-cam="' + c.id + '" data-flip="c' + c.id + '" data-flip-scale' + fl +
      /* v78: 영상 부분을 누르면 감지가 있든 없든 똑같이 전체화면 보기 (처리는 띠·사진을 눌러서). 그냥 보려다 확인으로 기록되는 일이 없게 */
      ' data-action="cam.view" role="button" tabindex="0" aria-label="' + U.esc(c.name) + ' 크게 보기"' +
      '>' +
      '<div class="tile__vid"' + (PD.closing === c.id ? ' style="' + ptzView(c) + '"' : '') + '>' + UI.scene(c) + '</div>' +
      '<span class="tile__name">' + U.esc(c.name) + '<small>' + U.esc(S.sel.zoneName(c.zone)) + '</small>' + (c.fav ? '<i aria-label="즐겨찾기">★</i>' : '') + '</span>' +
      /* v99 오른쪽 위: [PTZ] ● LIVE (전체화면 [⛶] 버튼 없앰 — 칸을 누르면 크게 보기, 마우스를 올리면 "눌러서 크게 보기" 안내)
         LIVE 자리 = 연결 상태: 끊기면 빨간 "연결 끊김" (서버 online = false) */
      '<span class="tile__tr">' + ptzChip(c) + liveHtml(c) + '</span>' +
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
  function render(root) { syncMT(S.get()); wallRender(root); renderM(S.get()); }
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
      /* 오른쪽 위 [PTZ] · LIVE/연결 끊김 — 바뀐 곳만 (v96) */
      var otr = t.querySelector('.tile__tr'), ntr = nt.querySelector('.tile__tr'); if (otr && ntr) morph(otr, ntr);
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

  /* ---------- PTZ 리모컨 판 ---------- */
  function camOf(el) { var h = el.closest('[data-cam]'); return +h.dataset.cam; }
  /* ---------- v98 PC: PTZ 가운데 판 — 감지 조치(ui/dock.js)와 같은 움직임·배치 ----------
     [PTZ] → 그 칸 영상이 가운데로 커지며 이동 + 리모컨이 오른쪽 화면 밖에서 미끄러져 들어와 영상 오른쪽에 붙음. 뒤 화면은 어둡게·흐리게.
     원래 칸은 비워 둠(영상이 거기서 나왔다는 것이 보이게). [닫기]·Esc·뒤 화면 누르기 = 리모컨은 오른쪽으로 빠지고 영상은 원래 칸으로.
     리모컨 아래 "다른 PTZ 카메라"를 누르면 지금 영상은 제자리로 · 새 영상은 그 칸에서 (감지 [다음]과 같음) */
  var PD = { cam: null, f: null, d: null, busy: false };
  var MS = U.MOTION.move, EASE = U.MOTION.ease;
  function pdReduced() { return matchMedia('(prefers-reduced-motion: reduce)').matches; }
  function pdAnim(el, fr, o) { return el.animate(fr, Object.assign({ duration: pdReduced() ? 1 : MS, easing: EASE }, o)); }
  function pdPx(r) { return { left: r.x + 'px', top: r.y + 'px', width: r.w + 'px', height: r.h + 'px' }; }
  function pdSrc(id) {
    var t = document.querySelector('#screen-live .wall:not([inert]) .tile[data-cam="' + id + '"]');
    if (t) { var r = t.getBoundingClientRect(); if (r.width) return { x: r.left, y: r.top, w: r.width, h: r.height }; }
    return { x: innerWidth / 2 - 160, y: innerHeight / 2 - 90, w: 320, h: 180, fade: true };
  }
  function pdMode() { var W = innerWidth, H = innerHeight; return W < 1000 && H <= 500 && W > H ? 'side' : W < 1000 ? 'narrow' : ''; }   // ui/dock.js geo() 와 같은 기준
  function pdGeo(srcW) {   // 넓은 화면: ui/dock.js geo() 와 같은 셈 (시간 줄 없음 · 리모컨 폭 380~420). 좁은 화면은 CSS 가 자리를 정함
    var W = innerWidth, H = innerHeight, m = Math.max(32, W * .045), dw = Math.max(380, Math.min(420, W * .21)), maxW = W - dw - 2 * m;
    var vw = Math.max(Math.min(maxW, W * .54), Math.min(maxW, srcW * 1.25)), vh = vw * 9 / 16;
    var minH = Math.min(H * .86, 560);   // 리모컨이 다 들어가는 높이
    if (vh > H * .82) { vh = H * .82; vw = vh * 16 / 9; }
    var x = (W - vw - dw) / 2, hh = Math.max(vh, minH), y = (H - hh) / 2;
    return { v: { x: x, y: y + (hh - vh) / 2, w: vw, h: vh }, d: { x: x + vw, y: y, w: dw, h: hh } };
  }
  /** 자리 잡기 + 실제 자리 재기. 좁은 화면은 조치 창처럼 CSS(.is-narrow 위 영상·아래 리모컨 / .is-side 왼쪽 영상·오른쪽 리모컨) */
  function pdPlace(srcW) {
    var md = pdMode(), g = md ? null : pdGeo(srcW);
    [PD.f, PD.d].forEach(function (el, i) {
      el.classList.toggle('is-narrow', md === 'narrow'); el.classList.toggle('is-side', md === 'side');
      ['left', 'top', 'width', 'height'].forEach(function (k) { el.style[k] = ''; });
      if (g) Object.assign(el.style, pdPx(i ? g.d : g.v));
    });
    return { v: rectOf(PD.f), d: rectOf(PD.d), md: md };
  }
  function pdOff(p) { return p.md === 'narrow' ? 'translateY(100%)' : p.md === 'side' ? 'translateX(100%)' : 'translateX(' + (innerWidth - p.d.x + 40) + 'px)'; }
  function pdRad(p) { return p.md ? '0' : 'var(--dock-r) 0 0 var(--dock-r)'; }
  function pdHost() { var h = document.getElementById('ptzd'); if (!h) { h = document.createElement('div'); h.id = 'ptzd'; h.className = 'ptzd'; h.innerHTML = '<div class="ptzd__veil" data-action="ptzm.close"></div>'; document.body.appendChild(h); } return h; }
  function pdFloatHtml(c) {
    return '<div class="ptzd__scene" style="' + ptzView(c) + '">' + UI.scene(c) + '</div><span class="ptzd__tag">LIVE</span>' +
      '<span class="ptzd__cam">' + U.esc(c.name) + ' · ' + U.esc(S.sel.zoneName(c.zone)) + '</span>';
  }
  function pdDrawerHtml(c, st) {
    var others = filtered(st).filter(function (o) { return canPtz(o) && o.id !== c.id; });
    return '<div class="ptzd__band">' + PTZ_IC + '<b>PTZ 조정<small>' + U.esc(c.name) + ' · ' + U.esc(S.sel.zoneName(c.zone)) + '</small></b><button type="button" class="ptzd__x" data-action="ptzm.close">닫기</button></div>' +
      '<div class="ptzd__body ptzm" data-cam="' + c.id + '">' + remoteBody(c, st) +
      (others.length ? '<div class="ptz__l ptzd__ol">다른 PTZ 카메라</div><div class="ptzd__cams">' + others.map(function (o) { return '<button type="button" data-action="ptz.pick" data-cam="' + o.id + '">' + U.esc(o.name) + '<small>' + U.esc(S.sel.zoneName(o.zone)) + '</small></button>'; }).join('') + '</div>' : '') + '</div>';
  }
  function pdFill(el, html) { var tmp = document.createElement('div'); tmp.innerHTML = html; if (el.innerHTML !== tmp.innerHTML) morphKids(el, tmp); }
  function pdOpen(id) {
    var st = S.get(), c = S.sel.camera(id), host = pdHost(), src = pdSrc(id);
    PD.cam = id; PD.busy = true;
    PD.f = document.createElement('div'); PD.f.className = 'ptzd__float'; PD.f.innerHTML = pdFloatHtml(c);
    PD.d = document.createElement('aside'); PD.d.className = 'ptzd__drawer'; PD.d.setAttribute('role', 'dialog'); PD.d.setAttribute('aria-label', c.name + ' PTZ 조정'); PD.d.innerHTML = pdDrawerHtml(c, st);
    host.appendChild(PD.f); host.appendChild(PD.d);
    var p = pdPlace(src.w);
    document.body.classList.add('is-ptzd');
    var f = PD.f, a = pdAnim(f, [Object.assign(pdPx(src), { borderRadius: '6px', opacity: src.fade ? 0 : 1 }), Object.assign(pdPx(p.v), { borderRadius: pdRad(p), opacity: 1 })], { fill: 'backwards' });
    var off = { transform: pdOff(p) }, k = Math.min(.4, 70 / MS);
    pdAnim(PD.d, p.md === 'narrow' ? [off, { transform: 'none' }] : [off, Object.assign({ offset: k }, off), { transform: 'none' }], { fill: 'backwards' });   // 넓은 화면: 오른쪽 밖에서 조금 늦게 출발 → 영상과 같은 순간에 붙음 / 휴대폰 세로: 아래에서
    a.finished.then(function () { if (PD.f === f) { PD.busy = false; var x = PD.d.querySelector('.ptzd__x'); if (x && !p.md) x.focus({ preventScroll: true }); } });
  }
  function pdSwap(id) {   // 다른 PTZ 카메라: 지금 영상은 제자리로, 새 영상은 그 칸에서
    var st = S.get(), c = S.sel.camera(id), old = PD.f, back = pdSrc(PD.cam), src = pdSrc(id);
    PD.busy = true; old.style.zIndex = 61;
    pdAnim(old, [pdPx(rectOf(old)), Object.assign(pdPx(back), { borderRadius: '6px', opacity: back.fade ? 0 : 1 })], { fill: 'forwards' }).finished.then(function () { old.remove(); });
    PD.cam = id;
    PD.f = document.createElement('div'); PD.f.className = 'ptzd__float'; PD.f.innerHTML = pdFloatHtml(c);
    pdHost().insertBefore(PD.f, PD.d);
    var p = pdPlace(src.w), f = PD.f;
    pdAnim(f, [Object.assign(pdPx(src), { borderRadius: '6px' }), Object.assign(pdPx(p.v), { borderRadius: pdRad(p) })], { fill: 'backwards' }).finished.then(function () { if (PD.f === f) PD.busy = false; });
    pdFill(PD.d, pdDrawerHtml(c, st));
    var b = PD.d.querySelector('.ptzd__body'); if (b) { b.scrollTop = 0; b.animate([{ opacity: .15 }, { opacity: 1 }], { duration: 220 }); }
  }
  function pdClose(instant) {
    if (!PD.f) return;
    var f = PD.f, d = PD.d, cam = PD.cam, p = { v: rectOf(f), d: rectOf(d), md: f.classList.contains('is-narrow') ? 'narrow' : f.classList.contains('is-side') ? 'side' : '' };
    PD.f = PD.d = null; PD.cam = null; PD.busy = false;
    document.body.classList.remove('is-ptzd');
    if (instant) { f.remove(); d.remove(); return; }
    PD.closing = cam;   // 작아지는 영상이 돌아오는 동안 원래 칸은 계속 비워 둠
    var back = pdSrc(cam), off = { transform: pdOff(p) };
    ['left', 'top', 'width', 'height'].forEach(function (k, i) { f.style[k] = [p.v.x, p.v.y, p.v.w, p.v.h][i] + 'px'; });
    f.classList.remove('is-narrow', 'is-side');
    d.style.pointerEvents = f.style.pointerEvents = 'none';
    pdAnim(d, p.md === 'narrow' ? [{ transform: 'none' }, off] : [{ transform: 'none' }, Object.assign({ offset: .85 }, off), off], { fill: 'forwards' });
    pdAnim(f, [pdPx(p.v), Object.assign(pdPx(back), { borderRadius: '6px', opacity: back.fade ? 0 : 1 })], { fill: 'forwards' }).finished.then(function () { f.remove(); d.remove(); if (PD.closing === cam) PD.closing = null; S.notify(); });
  }
  function rectOf(el) { var r = el.getBoundingClientRect(); return { x: r.left, y: r.top, w: r.width, h: r.height }; }
  /** 상태(MT.cam)에 맞춰 PC 가운데 판 열기·바꾸기·닫기·내용 고치기 */
  function renderD(st) {
    var want = st.ui.route.screen === 'live' && MT.cam ? MT.cam : null;
    if (!want) { if (PD.f) pdClose(st.ui.route.screen !== 'live'); return; }
    if (!PD.f) { pdOpen(want); return; }
    if (PD.cam !== want) { pdSwap(want); return; }
    var c = S.sel.camera(want);
    if (!PD.busy) pdFill(PD.f, pdFloatHtml(c));
    else { var sc = PD.f.querySelector('.ptzd__scene'); if (sc) sc.setAttribute('style', ptzView(c)); }
    if (!(document.activeElement && PD.d.contains(document.activeElement) && document.activeElement.tagName === 'INPUT')) pdFill(PD.d, pdDrawerHtml(c, st));
  }
  function pdLayout() { if (!PD.f || PD.busy) return; pdPlace(pdSrc(PD.cam).w); }   // 화면 크기·방향이 바뀌면 그 화면에 맞게 (휴대폰 돌리기 포함)
  addEventListener('keydown', function (e) { if (e.key === 'Escape' && PD.f && MT.cam) { MT.cam = null; S.notify(); } });

  function renderM(st) { renderD(st); }
  S.subscribe(function () { var st = S.get(); if (syncMT(st)) { S.notify(); return; } renderM(st); });   // 다른 화면·다른 쪽으로 가면 리모컨 닫음
  addEventListener('resize', pdLayout);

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
    /* v97 PTZ 리모컨 (PC·휴대폰 같은 방식) */
    'ptz.pick': function (d, el, ev) {
      if (ev) ev.stopPropagation();
      var id = +d.cam, st = S.get();
      if (PD.busy) return;
      MT.cam = MT.cam === id ? null : id;
      if (MT.cam && st.ui.patrol) S.ui({ patrol: false }, true);   // 조정하는 동안 화면 순찰 멈춤
      S.notify();
    },
    'ptzm.close': function () { if (PD.busy) return; MT.cam = null; S.notify(); },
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
  setInterval(function () { var st = S.get(); if (st.ui.patrol && st.ui.route.screen === 'live' && !SC.dock.isOpen() && !MT.cam && pages(st) > 1) S.ui({ page: (st.ui.page + 1) % pages(st) }); }, 10000);
  setInterval(function () { if (S.get().ui.route.screen === 'live') S.notify(); }, 5000);

  return { render: render, tools: tools, isVisible: isVisible, filtered: filtered, camState: camState, visible: visible, goCam: goCam, mobile: mobile };
})();
