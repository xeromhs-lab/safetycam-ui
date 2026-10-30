/* =========================================================
   ui/components.js — 여러 화면이 같이 쓰는 HTML 조각
   모두 "데이터 → HTML 문자열" 함수입니다. (상태를 바꾸지 않음)
   ========================================================= */
SC.ui = (function () {
  var U = SC.util;

  /** 상태 코드 → 화면 말 / CSS 이름 (색은 tokens.css의 --st-*) */
  var STATUS = {
    open:   { label: '확인 필요', short: '미확인', cls: 'open',   icon: '!' },
    doing:  { label: '조치 중',   short: '조치중', cls: 'doing',  icon: '▶' },
    done:   { label: '완료',      short: '완료',   cls: 'done',   icon: '✓' },
    'false':{ label: '오탐',      short: '오탐',   cls: 'false',  icon: '×' },
    device: { label: '장비 이상', short: '장비',   cls: 'device', icon: '⚙' }
  };
  /* 보고서: 작성 중 → 완성(PDF 출력·손 서명). 전자 결재는 안전톡 연동 때 (docs/03) */
  var REPORT_STATUS = { draft: ['작성 중', 'draft'], done: ['완성', 'approved'] };

  function badge(status) { var s = STATUS[status]; return '<span class="badge badge--' + s.cls + '">' + s.label + '</span>'; }
  function reportBadge(status) { var s = REPORT_STATUS[status]; return '<span class="badge badge--' + s[1] + '">' + s[0] + '</span>'; }

  /** 영상 자리 표시 (실제 개발: <video> 또는 WebRTC/HLS 플레이어로 교체) */
  function scene(cam) {
    var t = cam.tone, k = cam.id;
    return '<svg viewBox="0 0 160 90" preserveAspectRatio="xMidYMid slice" aria-hidden="true">' +
      '<rect width="160" height="90" fill="' + t + '"/>' +
      '<polygon points="0,90 0,60 160,52 160,90" fill="rgba(255,255,255,.06)"/>' +
      '<rect x="' + (8 + k * 7 % 50) + '" y="30" width="36" height="26" fill="rgba(255,255,255,.07)"/>' +
      '<rect x="' + (92 - k * 5 % 30) + '" y="20" width="24" height="36" fill="rgba(255,255,255,.05)"/>' +
      '<g stroke="rgba(255,255,255,.06)" stroke-width=".6"><line x1="0" y1="12" x2="160" y2="12"/><line x1="0" y1="24" x2="160" y2="20"/></g>' +
      '<g fill="rgba(255,255,255,.14)"><rect x="' + (62 + k * 3 % 20) + '" y="42" width="5" height="14" rx="2"/><circle cx="' + (64.5 + k * 3 % 20) + '" cy="39" r="2.6"/></g>' +
      '</svg>';
  }
  /** AI 감지 박스 */
  function det(box, label, status) {
    /* 박스가 오른쪽 끝이면 이름표를 오른쪽에, 위쪽 끝이면 박스 안쪽에 (화면 밖으로 안 나가게) */
    var pos = (box[0] + box[2] > 68 ? ' is-r' : '') + (box[1] < 12 ? ' is-in' : '');
    return '<div class="tile__det tile__det--' + (status || 'open') + pos + '" style="left:' + box[0] + '%;top:' + box[1] + '%;width:' + box[2] + '%;height:' + box[3] + '%">' +
      (label ? '<span>' + U.esc(label) + '</span>' : '') + '</div>';
  }
  /** 현장 도면 (v76) — 구역 칸 + 카메라 점. camId 를 주면 그 카메라를 빨간 점 + 비추는 방향 부채꼴로 강조.
      처리 서랍 "어디인지"(작게)와 설정 › 현장 정보·도면(크게)이 같이 씀. 실제 개발: 올린 도면 이미지를 바탕에 깔고 같은 좌표로 점을 찍음 */
  function plan(camId, opt) {
    var st = SC.store.get(), m = st.siteMap; if (!m) return '';
    opt = opt || {};
    var cone = function (p) {
      var r = 34, a = p.dir * Math.PI / 180, s = 32 * Math.PI / 180;
      var x1 = p.x + r * Math.cos(a - s), y1 = p.y + r * Math.sin(a - s), x2 = p.x + r * Math.cos(a + s), y2 = p.y + r * Math.sin(a + s);
      return '<path d="M' + p.x + ' ' + p.y + 'L' + x1.toFixed(1) + ' ' + y1.toFixed(1) + 'A' + r + ' ' + r + ' 0 0 1 ' + x2.toFixed(1) + ' ' + y2.toFixed(1) + 'Z" class="plan__cone"/>';
    };
    var zones = m.zones.map(function (z) { return '<rect x="' + z.x + '" y="' + z.y + '" width="' + z.w + '" height="' + z.h + '" rx="3" class="plan__zone' + (camId && S().camera(camId) && S().camera(camId).zone === z.id ? ' is-on' : '') + '"/><text x="' + (z.x + 6) + '" y="' + (z.y + 13) + '" class="plan__zl">' + U.esc(z.label) + '</text>'; }).join('');
    var dots = Object.keys(m.cams).map(function (id) {
      var p = m.cams[id], me = +id === camId, c = S().camera(+id);
      return (me ? cone(p) : '') + '<circle cx="' + p.x + '" cy="' + p.y + '" r="' + (me ? 5.5 : 3.2) + '" class="plan__cam' + (me ? ' is-me' : '') + '"><title>' + U.esc(c ? c.name : '') + '</title></circle>' +
        (opt.labels || me ? '<text x="' + (p.x + 8) + '" y="' + (p.y + 4) + '" class="plan__cl' + (me ? ' is-me' : '') + '">' + U.esc(c ? c.name : '') + '</text>' : '');
    }).join('');
    return '<svg class="plan" viewBox="0 0 ' + m.w + ' ' + m.h + '" role="img" aria-label="현장 도면' + (camId ? ' — ' + U.esc((S().camera(camId) || {}).name || '') + ' 위치' : '') + '">' + zones + dots + '</svg>';
  }
  function S() { return SC.store.sel; }

  /** 장면 + 감지 박스 묶음 (썸네일, 보고서 사진에 사용) */
  function shot(cam, e, label) { return scene(cam) + (e ? det(e.box, label, e.status === 'doing' ? 'doing' : 'open') : ''); }

  var ICON = {
    live: '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" aria-hidden="true"><rect x="3" y="4" width="8" height="7" rx="1"/><rect x="13" y="4" width="8" height="7" rx="1"/><rect x="3" y="13" width="8" height="7" rx="1"/><rect x="13" y="13" width="8" height="7" rx="1"/></svg>',
    history: '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linejoin="round" stroke-linecap="round" aria-hidden="true"><path d="M10.2 4.6a2.1 2.1 0 0 1 3.6 0l7.3 12.6a2.1 2.1 0 0 1-1.8 3.2H4.7a2.1 2.1 0 0 1-1.8-3.2Z"/><path d="M12 9.6v3.8"/><circle cx="12" cy="16.6" r=".55" fill="currentColor"/></svg>',   /* 모서리 둥근 삼각형 */
    reports: '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" aria-hidden="true"><path d="M6 3h9l4 4v14H6z"/><path d="M9 12h7M9 16h7"/></svg>',
    settings: '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" aria-hidden="true"><circle cx="12" cy="12" r="3"/><path d="M12 2v3M12 19v3M2 12h3M19 12h3M4.9 4.9l2.1 2.1M17 17l2.1 2.1M4.9 19.1 7 17M17 7l2.1-2.1"/></svg>',
    monitor: '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" aria-hidden="true"><rect x="2" y="4" width="20" height="13" rx="1.5"/><path d="M8 21h8M12 17v4"/></svg>'
  };

  /* ---------- 토스트 ---------- */
  var toastT;
  function toast(msg) {
    var t = U.$('#toast'); t.textContent = msg; t.classList.add('is-on');
    clearTimeout(toastT); toastT = setTimeout(function () { t.classList.remove('is-on'); }, 2600);
  }

  /** 규칙 D "꼭 받아야 하는 값은 막고 흔든다" 공통: 방금(0.6초 안) 막혔을 때만 흔들림 클래스.
      at = 막힌 시각(Date.now()). 다시 그려도 계속 흔들리지 않게 시간으로 판단 */
  function shake(at) { return at && Date.now() - at < 600 ? ' shake' + (at % 2) : ''; }

  /** 펼침·접힘 공통 움직임 (v61, docs/04 §3-2 "펼치면 아래가 밀려남")
      mutate() 로 화면을 바꾸기 전·후의 [data-flip] 요소 자리를 재서, 자리가 바뀐 것은 원래 자리에서 새 자리로 미끄러지게(FLIP),
      새로 나타난 .flip-grow 는 위에서 아래로 펼쳐지게 함. 접힐 때는 아래 항목이 위로 미끄러져 올라옴.
      - 모든 펼침(보고서 줄, 카메라 규칙 서랍, 사용자 편집 칸 …)이 같은 시간·곡선: --ms-expand(0.3초) · var(--ease)
      - 움직임 줄이기 설정이면 바로 바뀜 */
  var FLIP_MS = SC.util.MOTION.expand, FLIP_EASE = SC.util.MOTION.ease;
  function inView(r) { return r.bottom > -40 && r.top < innerHeight + 40; }
  function scopeEl(scope) { return typeof scope === 'string' ? document.querySelector(scope) : scope; }
  function flip(scope, mutate) {
    var reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;
    var root = scopeEl(scope);
    if (reduce || !root || !Element.prototype.animate) { mutate(); return; }
    var before = {};
    var grown = {};
    root.querySelectorAll('[data-flip]').forEach(function (e) { before[e.getAttribute('data-flip')] = e.getBoundingClientRect(); });
    root.querySelectorAll('.flip-grow:not([data-flip])').forEach(function (g) { var k = g.closest('[data-flip]'); if (k) grown[k.getAttribute('data-flip')] = 1; });
    mutate();
    root = scopeEl(scope) || root;
    if (!root.isConnected) return;
    var o = { duration: FLIP_MS, easing: FLIP_EASE };
    root.querySelectorAll('[data-flip]').forEach(function (e) {
      var k = e.getAttribute('data-flip'), b = before[k], r = e.getBoundingClientRect();
      if (!b) {   // 새로 나타난 것
        if (e.classList.contains('flip-grow')) e.animate([{ clipPath: 'inset(0 0 100% 0)', opacity: 0 }, { clipPath: 'inset(0 0 0 0)', opacity: 1 }], o);
        else if (e.classList.contains('flip-fade') && inView(r)) e.animate([{ opacity: 0 }, { opacity: 1 }], o);
        var dir = e.getAttribute('data-flip-in');
        if (dir) e.animate([{ transform: dir === 'up' ? 'translateY(100%)' : 'translateX(100%)' }, { transform: 'none' }], o);
        return;
      }
      if (!inView(b) && !inView(r)) return;   // 화면 밖끼리는 생략 (긴 목록 성능)
      var dx = b.left - r.left, dy = b.top - r.top;
      var sc = e.hasAttribute('data-flip-scale') && r.width && r.height;
      var sx = sc ? b.width / r.width : 1, sy = sc ? b.height / r.height : 1;
      if (Math.abs(dx) < 1 && Math.abs(dy) < 1 && Math.abs(sx - 1) < .01 && Math.abs(sy - 1) < .01) return;
      e.animate([{ transformOrigin: '0 0', transform: 'translate(' + dx + 'px,' + dy + 'px) scale(' + sx + ',' + sy + ')' }, { transformOrigin: '0 0', transform: 'none' }], o);
    });
    /* data-flip 이 없는 .flip-grow (안쪽에 들어 있는 펼침 부분): 감싼 [data-flip] 이 원래 펼쳐져 있지 않았을 때만 */
    root.querySelectorAll('.flip-grow:not([data-flip])').forEach(function (g) {
      var k = g.closest('[data-flip]'); if (k && grown[k.getAttribute('data-flip')]) return;   // 원래 펼쳐져 있던 것은 그대로
      g.animate([{ clipPath: 'inset(0 0 100% 0)', opacity: 0 }, { clipPath: 'inset(0 0 0 0)', opacity: 1 }], o);
    });
  }
  /** 규칙 D 공통 (v63): 빈 필수 칸으로 "가서" 흔들기.
      예전엔 흔들림(0.4초)이 화면 밖에서 먼저 끝나고 나서야 그 칸으로 스크롤돼, 아래쪽 칸(예: 보고서 공종·작업)은 흔들리지 않는 것처럼 보였음.
      → 첫 빈 칸이 화면 안이면 그대로(CSS 흔들림이 보임), 화면 밖이면 부드럽게 옮긴 뒤 도착하면 빈 칸들을 한 번 더 흔듦.
      손가락 화면은 글자 칸에 커서를 넣지 않음(자판이 올라와 화면을 가리지 않게), PC 는 첫 글자 칸에 커서 */
  var SHAKE = [{ transform: 'translateX(0)' }, { transform: 'translateX(-6px)' }, { transform: 'translateX(5px)' }, { transform: 'translateX(-3px)' }, { transform: 'translateX(2px)' }, { transform: 'translateX(0)' }];
  function toErr(scope) {
    setTimeout(function () {
      var root = scopeEl(scope) || document; if (!root) return;
      var all = [].slice.call(root.querySelectorAll('.is-err, .req-box')); if (!all.length) return;
      var first = all[0], r = first.getBoundingClientRect(), top = (U.$('.gnb') || { getBoundingClientRect: function () { return { bottom: 0 }; } }).getBoundingClientRect().bottom;
      var reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;
      var focus = function () { if (document.documentElement.classList.contains('is-touch')) return; var i = first.matches('input,textarea') ? first : first.querySelector('input:not([type=checkbox]),textarea'); if (i) i.focus({ preventScroll: true }); };
      var vis = r.top >= top + 8 && r.bottom <= innerHeight - 90;
      if (vis) { focus(); return; }
      first.scrollIntoView({ block: 'center', behavior: reduce ? 'auto' : 'smooth' });
      var done = false;
      var go = function () {
        if (done) return; done = true; document.removeEventListener('scrollend', go, true);
        if (!reduce) [].slice.call((scopeEl(scope) || document).querySelectorAll('.is-err, .req-box')).forEach(function (e) { if (e.animate) e.animate(SHAKE, { duration: 400, easing: 'ease-out' }); });
        focus();
      };
      document.addEventListener('scrollend', go, true);
      setTimeout(go, 650);   // scrollend 를 모르는 브라우저(예전 사파리)
    }, 0);
  }

  /** 닫히는 판(편집 칸 등)을 들어온 방향으로 내보낸 뒤 then() — 열 때 data-flip-in 과 짝 */
  function flipOut(el, dir, then) {
    if (!el || !el.animate || matchMedia('(prefers-reduced-motion: reduce)').matches) { then(); return; }
    var a = el.animate([{ transform: 'none' }, { transform: dir === 'up' ? 'translateY(100%)' : 'translateX(100%)' }], { duration: U.MOTION.close, easing: 'cubic-bezier(.4,0,1,1)', fill: 'forwards' });   // 닫힘 = 0.2초 공통
    a.onfinish = then;
  }

  /* ---------- 아래에서 올라오는 판 공통 (v70 · 컴온/조가테 공통 규칙 5장) ----------
     - 닫힐 때는 늘 아래로 스르륵 0.2초 — [닫기]·✕·바깥(어두운 곳)·[N건 보기]·쓸어내리기 모두 같은 움직임 (U.MOTION.close)
     - 판 머리(손잡이 막대·제목 줄)를 아래로 쓸면 손가락을 따라 내려가고, 충분히(판 높이 25%) 또는 빠르게 쓸면 닫힘. 덜 쓸면 제자리로
     - 동작 줄이기면 바로 닫음 */
  function reduced() { return matchMedia('(prefers-reduced-motion: reduce)').matches; }
  function slideOff(panel, veil, done) {
    if (!panel || !panel.animate || reduced()) { done(); return; }
    var cur = getComputedStyle(panel).transform;
    panel.animate([{ transform: cur === 'none' ? 'none' : cur }, { transform: 'translateY(105%)' }], { duration: U.MOTION.close, easing: 'cubic-bezier(.4,0,1,1)', fill: 'forwards' }).onfinish = done;
    if (veil && veil.animate) veil.animate([{ opacity: getComputedStyle(veil).opacity }, { opacity: 0 }], { duration: U.MOTION.close, fill: 'forwards' });
  }
  function swipeDown(panel, handleSel, close) {
    var st = null;
    panel.addEventListener('pointerdown', function (e) {
      if (e.pointerType === 'mouse' || !e.target.closest(handleSel) || e.target.closest('button,input,select,textarea')) return;
      st = { id: e.pointerId, y: e.clientY, t: performance.now(), dy: 0, v: 0, ly: e.clientY, lt: performance.now(), on: false };
    });
    panel.addEventListener('pointermove', function (e) {
      if (!st || e.pointerId !== st.id) return;
      var dy = e.clientY - st.y;
      if (!st.on) { if (Math.abs(dy) < 6) return; if (dy < 0) { st = null; return; } st.on = true; try { panel.setPointerCapture(e.pointerId); } catch (x) { /* 무시 */ } }
      var now = performance.now(); st.v = (e.clientY - st.ly) / Math.max(1, now - st.lt); st.ly = e.clientY; st.lt = now;
      st.dy = Math.max(0, dy); panel.style.transition = 'none'; panel.style.transform = 'translateY(' + st.dy + 'px)'; e.preventDefault();
    });
    function end(e) {
      if (!st || e.pointerId !== st.id) return; var g = st; st = null; if (!g.on) return;
      if (g.dy > panel.offsetHeight * .25 || (g.v > .5 && g.dy > 24)) { close(); return; }
      var t = panel.style.transform; panel.style.transform = '';
      if (panel.animate) panel.animate([{ transform: t }, { transform: 'none' }], { duration: U.MOTION.close, easing: U.MOTION.ease });
    }
    panel.addEventListener('pointerup', end); panel.addEventListener('pointercancel', end);
  }

  /* ---------- 확인창 (v70 · 공통 규칙 5장 "확인창 문법") ----------
     제목 + 짧은 설명 + 두 버튼. 휴대폰은 아래에서 올라오는 큰 버튼 판, PC 는 가운데 작은 창. 버리기·지우기는 빨간 제목·빨간 버튼.
     UI.confirm({ title, msg, ok:'버리기', cancel:'계속 수정', danger:true }).then(function (yes) { … }) */
  var cfEl = null;
  function confirm(o) {
    return new Promise(function (resolve) {
      if (cfEl) cfEl.remove();
      var el = cfEl = document.createElement('div'); el.className = 'cf' + (o.danger ? ' is-danger' : ''); el.setAttribute('role', 'alertdialog'); el.setAttribute('aria-modal', 'true');
      el.innerHTML = '<div class="cf__veil"></div><div class="cf__p"><b class="cf__t">' + U.esc(o.title) + '</b>' + (o.msg ? '<p class="cf__m">' + U.esc(o.msg) + '</p>' : '') +
        '<div class="cf__b"><button type="button" class="btn btn--lg" data-cf="0">' + U.esc(o.cancel || '취소') + '</button><button type="button" class="btn btn--lg ' + (o.danger ? 'btn--danger' : 'btn--pri') + '" data-cf="1">' + U.esc(o.ok || '확인') + '</button></div></div>';
      document.body.appendChild(el);
      var p = el.querySelector('.cf__p'), v = el.querySelector('.cf__veil');
      function done(yes) { if (el.__done) return; el.__done = 1; document.removeEventListener('keydown', key, true); slideOff(p, v, function () { el.remove(); if (cfEl === el) cfEl = null; }); resolve(yes); }
      function key(e) { if (e.key === 'Escape') { e.stopPropagation(); done(false); } }
      document.addEventListener('keydown', key, true);
      el.addEventListener('click', function (e) { var b = e.target.closest('[data-cf]'); if (b) done(b.getAttribute('data-cf') === '1'); else if (e.target === v) done(false); });
      swipeDown(p, '.cf__p', function () { done(false); });
      setTimeout(function () { var b = el.querySelector('[data-cf="0"]'); if (b && !document.documentElement.classList.contains('is-touch')) b.focus(); }, 0);
    });
  }

  /* ---------- 저장한 뒤 그 줄로 가서 둘레 두 번 반짝 (v70 · 공통 규칙 8장) ----------
     화면 밖이면 부드럽게 옮긴 뒤 반짝. 동작 줄이기면 옮기기만 */
  function flash(target) {
    setTimeout(function () {
      var el = typeof target === 'string' ? document.querySelector(target) : target; if (!el) return;
      var r = el.getBoundingClientRect(), vis = r.top >= 60 && r.bottom <= innerHeight - 80;
      if (!vis) el.scrollIntoView({ block: 'center', behavior: reduced() ? 'auto' : 'smooth' });
      if (reduced() || !el.animate) return;
      setTimeout(function () {
        el.animate([{ boxShadow: '0 0 0 0 rgba(0,92,252,0)' }, { boxShadow: '0 0 0 4px rgba(0,92,252,.55)' }, { boxShadow: '0 0 0 10px rgba(0,92,252,0)' }], { duration: 650, iterations: 2, easing: 'ease-out' });
      }, vis ? 0 : 420);
    }, 60);
  }

  /* ---------- 조회 조건 (휴대폰 공통 모듈 · v71) ----------
     감지 목록·보고서 목록이 같이 씀: [깔때기 조건 N] 버튼 → 아래에서 올라오는 "조회 조건" 판 → [N건 보기].
     판은 화면과 따로 body 에 한 번만 만들고, 칩을 누르면 안쪽만 바꿈(다시 그리지 않음 · 칩 줄 위치·판 스크롤 그대로).
     닫힘은 어떻게 닫든 아래로 0.2초, 머리 줄 쓸어내리기로도 닫힘. 바꾼 조건은 목록 위 작은 태그(✕)로 */
  var FUNNEL = '<svg class="hq__ico" viewBox="0 0 24 24" aria-hidden="true"><path d="M3.5 5h17l-6.6 7.6v5.6l-3.8 1.8v-7.4z" fill="none" stroke="currentColor" stroke-width="2" stroke-linejoin="round"/></svg>';
  var cond = {
    btn: function (n, action) { return '<button type="button" class="btn hq__f' + (n ? ' is-on' : '') + '" data-action="' + action + '" aria-haspopup="dialog" aria-label="조회 조건' + (n ? ' ' + n + '개 적용 중' : '') + '">' + FUNNEL + '조건' + (n ? ' <b class="hq__n">' + n + '</b>' : '') + '</button>'; },
    /* list: [[action, value, label], …] — 누르면 그 조건만 빠짐 */
    tags: function (list, resetAction) {
      return list.length ? '<div class="htags">' + list.map(function (x) { return '<button type="button" class="htag" data-action="' + x[0] + '" data-v="' + U.esc(x[1]) + '" aria-label="' + U.esc(x[2]) + ' 조건 빼기">' + U.esc(x[2]) + ' <span aria-hidden="true">✕</span></button>'; }).join('') +
        (list.length > 1 ? '<button type="button" class="htag htag--all" data-action="' + resetAction + '">모두 지우기</button>' : '') + '</div>' : '';
    },
    els: {},
    /* id: 화면별 이름 · want: 열려 있어야 하는지 · x: { body, count, n(바꾼 조건 수), toggle(열고 닫는 동작), reset(초기화 동작) } */
    sync: function (id, want, x) {
      var el = cond.els[id];
      if (!want) {
        if (el && !el.classList.contains('is-out')) { cond.els[id] = null; el.classList.add('is-out'); slideOff(el.querySelector('.hsheet__p'), el.querySelector('.hsheet__veil'), function () { el.remove(); }); }
        return;
      }
      if (!el) {   // 처음 열 때만 만들고 올라오는 움직임
        el = cond.els[id] = document.createElement('div'); el.className = 'hsheet'; el.setAttribute('role', 'dialog'); el.setAttribute('aria-modal', 'true'); el.setAttribute('aria-label', '조회 조건');
        el.innerHTML = '<div class="hsheet__veil" data-action="' + x.toggle + '"></div><div class="hsheet__p"><div class="hsheet__h"></div><div class="hsheet__b"></div><div class="hsheet__f"><button type="button" class="btn btn--pri btn--lg" data-action="' + x.toggle + '"></button></div></div>';
        document.body.appendChild(el);
        swipeDown(el.querySelector('.hsheet__p'), '.hsheet__h', function () { SC.actions.run(x.toggle); });
      }
      var hb = el.querySelector('.hsheet__b'), y = hb.scrollTop, xs = [].map.call(hb.querySelectorAll('.pills--scroll'), function (e) { return e.scrollLeft; });
      el.querySelector('.hsheet__h').innerHTML = FUNNEL + '<b>조회 조건</b><span class="sp"></span>' + (x.n ? '<button type="button" class="btn btn--sm btn--ghost" data-action="' + x.reset + '">초기화</button>' : '') + '<button type="button" class="dock__x" data-action="' + x.toggle + '" aria-label="닫기">✕</button>';
      if (hb.__html !== x.body) { hb.innerHTML = x.body; hb.__html = x.body; hb.scrollTop = y; [].forEach.call(hb.querySelectorAll('.pills--scroll'), function (e, i) { e.scrollLeft = xs[i] || 0; }); }
      el.querySelector('.hsheet__f .btn').textContent = x.count + '건 보기';
    }
  };

  /* ---------- 문서 확대 (공통 모듈 · v72) ----------
     문서 보기(화면 가득)와 보고서 작성 미리보기(휴대폰)가 같이 씀.
     두 손가락 벌리기 = 그 손가락 사이 지점을 중심으로 확대, 두 번 탭 = 2배 ↔ 폭 맞춤, 한 손가락 = 보통 스크롤(확대했을 때는 문서 안 이동).
     sc = 스크롤 상자, box = 크기 자리 상자, pa = .paper. o.onScale(s, fit) = 배율 바뀔 때(퍼센트 표시 등) */
  function zoomer(sc, box, pa, o) {
    o = o || {}; var MAX = o.max || 3, s = 1, fit = 1, pw = 0, ph = 0, pinch = null, lastTap = 0;
    function scaleTo(ns, cx, cy) {
      ns = Math.max(fit, Math.min(fit * MAX, ns));
      if (cx == null) { cx = sc.clientWidth / 2; cy = sc.clientHeight / 2; }
      var ox = (sc.scrollLeft + cx) / s, oy = (sc.scrollTop + cy) / s;
      s = ns;
      box.style.width = Math.round(pw * s) + 'px'; box.style.height = Math.round(ph * s) + 'px';
      pa.style.transform = 'scale(' + s + ')';
      sc.scrollLeft = ox * s - cx; sc.scrollTop = oy * s - cy;
      sc.classList.toggle('is-zoomed', s > fit * 1.01);
      if (o.onScale) o.onScale(s, fit);
    }
    function measure(keepRel, keepScroll) {
      var rel = keepRel || 1; pa.style.transform = 'none';
      pw = pa.offsetWidth; ph = pa.offsetHeight;
      var pad = o.pad == null ? 16 : o.pad;
      fit = (sc.clientWidth - pad) / pw; s = fit; scaleTo(fit * rel, 0, 0);
      if (keepScroll) { sc.scrollLeft = keepScroll[0]; sc.scrollTop = keepScroll[1]; } else { sc.scrollTop = 0; sc.scrollLeft = 0; }
    }
    function dist(t) { var dx = t[0].clientX - t[1].clientX, dy = t[0].clientY - t[1].clientY; return Math.sqrt(dx * dx + dy * dy); }
    function rel(x, y) { var r = sc.getBoundingClientRect(); return [x - r.left, y - r.top]; }
    sc.addEventListener('touchstart', function (ev) {
      if (ev.touches.length === 2) {
        var m = rel((ev.touches[0].clientX + ev.touches[1].clientX) / 2, (ev.touches[0].clientY + ev.touches[1].clientY) / 2);
        pinch = { d: dist(ev.touches), s: s, cx: m[0], cy: m[1] }; ev.preventDefault();
      } else if (ev.touches.length === 1) {
        var now = Date.now(), p = rel(ev.touches[0].clientX, ev.touches[0].clientY);
        if (now - lastTap < 300) { ev.preventDefault(); scaleTo(s > fit * 1.3 ? fit : fit * 2, p[0], p[1]); lastTap = 0; } else lastTap = now;
      }
    }, { passive: false });
    sc.addEventListener('touchmove', function (ev) { if (pinch && ev.touches.length === 2) { ev.preventDefault(); scaleTo(pinch.s * dist(ev.touches) / pinch.d, pinch.cx, pinch.cy); } }, { passive: false });
    sc.addEventListener('touchend', function (ev) { if (ev.touches.length < 2) pinch = null; });
    /* PC 트랙패드 두 손가락 벌리기(ctrl+휠)도 같은 확대 */
    sc.addEventListener('wheel', function (ev) { if (!ev.ctrlKey) return; ev.preventDefault(); var p = rel(ev.clientX, ev.clientY); scaleTo(s * Math.exp(-ev.deltaY / 200), p[0], p[1]); }, { passive: false });
    return { setPaper: function (p) { pa = p; }, dims: function () { return { pw: pw, ph: ph, fit: fit, s: s }; }, measure: measure, scaleTo: scaleTo, zoom: function (d) { scaleTo(s * (d > 0 ? 1.25 : 0.8)); }, fitNow: function () { scaleTo(fit, 0, 0); sc.scrollTop = 0; },
      rel: function () { return s / fit; }, scroll: function () { return [sc.scrollLeft, sc.scrollTop]; } };
  }

  /* ---------- 설정 페이지 틀 (v73 · 메뉴 '설정' 하나 = 카메라 + 설정 + 관리) ----------
     세 화면(screens/cams · settings · admin)이 같은 틀을 씀: 제목 "설정" + 왼쪽 묶음 목록(휴대폰·폴더블 접힘은 위 칩 줄, 옆으로 밀기) + 내용.
     관리 묶음은 관리자에게만 보임. 빨간 점 = 손봐야 할 곳(알림 받을 사람 없음) */
  var SETNAV = [
    ['카메라', [['cams/detail', '감지 설정'], ['cams/names', '이름·구역']]],
    ['알림·화면', [['settings/people', '알림 받을 사람'], ['settings/screen', '관제 화면']]],
    ['현장', [['settings/site', '현장 정보·도면'], ['settings/link', '안전톡 연동']]],
    ['관리', [['admin/members', '사용자'], ['admin/companies', '업체'], ['admin/approval', '결재란'], ['admin/training', 'AI 학습 데이터'], ['admin/alerts', '경보 팝업'], ['admin/webhooks', '외부 연동']], 'admin']
  ];
  function setPage(st, cur, pane) {
    var warn = { 'settings/people': !st.recipients.length };
    var nav = SETNAV.filter(function (g) { return !g[2] || SC.directory.can(st.me.id, g[2]); }).map(function (g) {
      return '<div class="set__g" role="group" aria-label="' + g[0] + '"><span class="set__gl">' + g[0] + '</span>' + g[1].map(function (n) {
        var on = n[0] === cur;
        return '<button type="button" class="' + (on ? 'is-on' : '') + '" data-action="nav.go" data-path="' + n[0] + '"' + (on ? ' aria-current="page"' : '') + '>' + n[1] + (warn[n[0]] ? '<span class="set__warn" title="미설정"></span>' : '') + '</button>';
      }).join('') + '</div>';
    }).join('');
    return '<div class="scroll"><div class="page">' +
      '<div class="page-head"><div><h1 class="h1">설정</h1><p>카메라 감지 · 알림 받을 사람 · 관제 화면 · 현장 정보' + (SC.directory.can(st.me.id, 'admin') ? ' · 관리(관리자)' : '') + '를 정합니다. 한 번 맞춰 두면 자주 바꾸지 않는 것들입니다.</p></div></div>' +
      '<div class="set"><nav class="set__nav" aria-label="설정 메뉴">' + nav + '</nav><div class="set__pane">' + pane + '</div></div></div></div>';
  }

  return { plan: plan, setPage: setPage, zoomer: zoomer, cond: cond, confirm: confirm, flash: flash, slideOff: slideOff, swipeDown: swipeDown, toErr: toErr, flip: flip, flipOut: flipOut, shake: shake, STATUS: STATUS, badge: badge, reportBadge: reportBadge, scene: scene, det: det, shot: shot, ICON: ICON, toast: toast };
})();
