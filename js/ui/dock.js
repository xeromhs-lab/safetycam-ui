/* =========================================================
   ui/dock.js — 감지 처리 "도킹" (안전캠 UI 의 중심)

   어느 페이지에서든 감지를 누르면:
     1) 누른 자리(영상 칸 · 표의 장면 · 헤더 알약 · 경보)에서 영상이 가운데로 커지며 이동
     2) 처리 서랍이 오른쪽에서 나와 영상 오른쪽에 붙음(도킹). 영상 아래엔 "오늘 이 카메라" 시간 줄
     3) 나머지 화면은 살짝 어둡고 흐리게 아래에 깔림 (페이지는 그대로, 주소도 그대로)
   끝나면 [닫기]: 서랍은 오른쪽으로 들어가고 영상은 원래 자리로 작아짐
          [다음 →]: 서랍은 그대로, 영상만 다음 감지로 (지금 영상은 제자리로, 다음 영상은 그 자리에서)

   확인 = 여는 것. 연 순간 누가·언제 확인했는지 자동 기록 (api.ackEvent) — "확인했어요" 버튼 없음
   처리 단위 = 같은 카메라 · 같은 유형의 진행 중 감지 묶음 (예: 카메라 12 안전모 미착용 5건 → 한 번에)
   [오탐]은 이유 필수 — 고르기 전에는 닫을 수 없음 (규칙 D: 막고 · 빨간 테두리 · 흔들고 · 안내)

   상태: store.ui.dock (위 store.js 주석). 입력 중인 값은 이 파일의 draft (다시 그려도 유지)
   그리기: app.render 때마다 render() — 서랍 내용과 영상 위 표시만 바꿈. 영상·서랍 상자의 위치·움직임은 이 파일이 직접
   ========================================================= */
SC.dock = (function () {
  var S = SC.store, U = SC.util, UI = SC.ui;
  var MS = SC.util.MOTION.move, EASE = SC.util.MOTION.ease;
  var ACTS = ['현장 확인', '작업 중지', '보호구 지급', '작업자 교육', '구급 조치', '감시자 배치', '관리자 보고', '현장 방송'];
  var FALSE_REASONS = ['사람이 아님 (물건·그림자)', '정상 작업 (용접 등)', '보호구 착용함', '기타'];

  var root = null, floatEl = null, drawerEl = null, busy = false, floatKey = '', closingCam = null, pendingClose = false;
  var draft = {};   // key = 카메라|유형 → { acts[], memo, falseReason, falseNote }

  /* ---------------- 데이터 ---------------- */
  function D() { return S.get().ui.dock; }
  function touch() { return document.documentElement.classList.contains('is-touch') || matchMedia('(pointer: coarse)').matches; }
  function isOpen() { return !!D(); }
  function live(e) { return e.status === 'open' || e.status === 'doing'; }
  /** 이 감지를 열면 같이 처리할 감지들: 진행 중이면 같은 카메라·같은 유형 오늘 진행 중 전부, 끝난 감지면 그 하나 */
  function targetIds(id) {
    var st = S.get(), e = S.sel.event(id);
    if (!live(e)) return [id];
    return st.events.filter(function (x) { return x.cameraId === e.cameraId && x.type === e.type && x.date === e.date && live(x); })
      .sort(function (a, b) { return a.time < b.time ? -1 : 1; }).map(function (x) { return x.id; });
  }
  function evs() { return (D() ? D().ids : []).map(S.sel.event).filter(Boolean); }
  function lead() { var l = evs(); return l[0]; }
  function key(d) { return d.cam + '|' + d.type + '|' + d.ids[0]; }
  function dr() {
    var d = D(), k = key(d);
    if (!draft[k]) { var e = lead(); draft[k] = { acts: (e.actions || []).slice(), memo: e.memo || '', falseReason: null, falseNote: '', photos: (e.photos || []).slice() }; }
    return draft[k];
  }
  /** 이 카메라의 다른 진행 중 유형 (서랍 위 칩) */
  function camGroups(camId) {
    var m = {}, out = [];
    S.sel.liveOfCamera(camId).forEach(function (e) {
      if (!m[e.type]) { m[e.type] = { type: e.type, ids: [], open: false, first: e.time }; out.push(m[e.type]); }
      var g = m[e.type]; g.ids.push(e.id); if (e.status === 'open') g.open = true; if (e.time < g.first) g.first = e.time;
    });
    return out.sort(function (a, b) { return a.first < b.first ? -1 : 1; });
  }
  /** 다음 처리할 감지: 같은 카메라의 남은 확인 필요 → 가장 오래된 확인 필요 */
  function nextId() {
    var st = S.get(), d = D(), mine = d ? d.ids : [];
    var open = st.events.filter(function (e) { return e.status === 'open' && e.date === st.today && mine.indexOf(e.id) < 0; })
      .sort(function (a, b) { return a.time < b.time ? -1 : 1; });
    var same = d && open.filter(function (e) { return e.cameraId === d.cam; })[0];
    return same ? same.id : open[0] ? open[0].id : null;
  }
  function openLeft() { var st = S.get(); return st.events.filter(function (e) { return e.status === 'open' && e.date === st.today; }).length; }

  /** 열기 = 확인 (아직 아무도 안 연 것만, 누가·언제 기록) */
  function ack(ids) {
    var me = S.get().me.id;
    ids.forEach(function (i) { var e = S.sel.event(i); if (e.status === 'open') SC.api.ackEvent(i, { by: me, via: 'open' }); });
  }

  /* ---------------- 자리(원래 칸) ---------------- */
  /** 누른 요소 → 나중에 다시 찾을 선택자 (화면이 다시 그려져도 찾게) */
  function srcSel(el, camId) {
    if (el && el.closest) {
      var s = el.closest('[data-dock-src]') || (el.querySelector && el.querySelector('[data-dock-src]')); if (s) return '[data-dock-src="' + s.getAttribute('data-dock-src') + '"]';
      var t = el.closest('.tile[data-cam]'); if (t) return '.tile[data-cam="' + t.dataset.cam + '"]';
      if (el.closest('#gnbAlert')) return '#gnbAlert';
      if (el.closest('.alarm')) return '.alarm__shot';
    }
    return '.tile[data-cam="' + camId + '"]';
  }
  /** 돌아갈 자리. 없으면(다른 화면 · 화면 밖 카메라) 헤더 알약, 그것도 없으면 가운데에서 작아지며 사라짐 */
  function srcRect(sel) {
    var el = sel && U.$(sel);
    if (!el || !el.getBoundingClientRect().width) el = U.$('#gnbAlert');
    if (el && el.getBoundingClientRect().width) {
      var r = el.getBoundingClientRect(), small = r.width < 200;
      if (small) { var w = 192, h = 108; return { x: r.left + r.width / 2 - w / 2, y: r.bottom + 4, w: w, h: h, fade: !el.matches('.tile,[data-dock-src]') }; }
      return { x: r.left, y: r.top, w: r.width, h: r.height, fade: false };
    }
    return { x: innerWidth / 2 - 160, y: innerHeight / 2 - 90, w: 320, h: 180, fade: true };
  }

  var safeProbe = null;
  function safeTop() {
    if (!safeProbe) { safeProbe = document.createElement('div'); safeProbe.style.cssText = 'position:fixed;top:0;left:0;width:0;height:var(--safe-t);visibility:hidden;pointer-events:none'; document.body.appendChild(safeProbe); }
    return safeProbe.offsetHeight;
  }
  function appScale() {
    var a = U.$('.app'), t = a && getComputedStyle(a).transform;
    var m = t && t !== 'none' ? /matrix\(([^,]+)/.exec(t) : null;
    return m ? (+m[1] || 1) : 1;
  }
  /** 뒤 화면이 작아진 상태(0.985배)에서 잰 자리를 원래 크기(1배) 자리로 — 닫을 때 영상이 "돌아갈 최종 자리"에 정확히 내려앉게 */
  function unscale(r, sc) {
    var a = U.$('.app'); if (!a || sc === 1 || r.fade) return r;
    var ar = a.getBoundingClientRect(), cx = ar.left + ar.width / 2, cy = ar.top + ar.height / 2;
    return { x: cx + (r.x - cx) / sc, y: cy + (r.y - cy) / sc, w: r.w / sc, h: r.h / sc, fade: r.fade };
  }
  /** 서랍 움직임 (v77 — 처음 정한 방식으로 되돌림: "서랍은 화면 오른쪽 밖에서 미끄러져 들어와 영상에 붙는다")
      넓은 화면: 열 때 = 영상이 커지기 시작하고 조금(70ms) 뒤 서랍이 오른쪽 화면 밖에서 출발, 영상이 자리 잡는 순간 정확히 맞물림(끝나는 시각 같음).
               닫을 때 = 서랍이 먼저 오른쪽으로 빠지고(85% 시점에 화면 밖), 영상은 원래 칸으로 작아짐.
      좁은 화면(휴대폰 세로 등) = 아래에서 올라옴 / 휴대폰 가로(side) = 오른쪽에서. 끝 위치는 v62 계산 그대로라 다 열린 뒤 튀지 않음 */
  var DRAWER_LAG = 70;
  function drawerFrames(g, src, out) {
    var off = { transform: offX(g) }, on = { transform: 'none' };
    if (g.narrow) return out ? [on, off] : [off, on];
    var k = Math.min(.4, DRAWER_LAG / MS);
    return out ? [on, Object.assign({ offset: .85 }, off), off] : [off, Object.assign({ offset: k }, off), on];
  }
  /* ---------------- 배치 (도킹 카드 + 시간 줄) ---------------- */
  function clamp(x, a, b) { return Math.max(a, Math.min(b, x)); }
  function geo(srcW) {
    var W = innerWidth, H = innerHeight, strip = 84;
    if (W < 1000 && H <= 500 && W > H) {   // 휴대폰 가로: 왼쪽 영상 · 오른쪽 서랍 (CSS .is-side)
      return { v: { x: 0, y: 0, w: W * .56, h: H }, d: { x: W * .56, y: 0, w: W * .44, h: H }, narrow: true, side: true };
    }
    if (W < 1000) {                       // 좁은 화면(태블릿 세로): 위 영상 · 아래 서랍
      var vh0 = W * 9 / 16, st = safeTop();   // 아이폰 홈 화면 앱: 상태 막대 아래부터 (css 의 --safe-t 와 같은 값)
      return { v: { x: 0, y: st, w: W, h: vh0 }, d: { x: 0, y: vh0 + st, w: W, h: H - vh0 - st }, narrow: true };   // 시간 줄 없음(v60)
    }
    var m = Math.max(32, W * .045), dw = clamp(W * .23, 400, 460), maxW = W - dw - 2 * m;
    var vw = clamp(srcW * 1.25, Math.min(maxW, W * .54), maxW), vh = vw * 9 / 16;   // 원래 칸보다 살짝(1.25배) 크게
    if (vh + strip > H * .82) { vh = H * .82 - strip; vw = vh * 16 / 9; }
    var x = (W - vw - dw) / 2, y = (H - vh - strip) / 2;
    return { v: { x: x, y: y, w: vw, h: vh + strip }, d: { x: x + vw, y: y, w: dw, h: vh + strip } };
  }
  /** 자리 잡기. 좁은 화면(휴대폰·태블릿 세로)은 CSS(.is-narrow)가 화면 비율로 정함 → 돌려도·아이폰이 화면 크기를 늦게 알려도 늘 맞음.
      (예전: 열 때 계산한 px 로 고정 → 가로에서 열고 세로로 돌아오면 서랍이 화면 밖·덮개만 남아 먹통) */
  var GEO = ['left', 'top', 'width', 'height', 'borderRadius'];
  function place(el, r, rad, narrow, side) {
    if (!el) return;
    el.classList.toggle('is-narrow', !!narrow && !side); el.classList.toggle('is-side', !!side);
    if (narrow) GEO.forEach(function (k) { el.style[k] = ''; }); else Object.assign(el.style, px(r), { borderRadius: rad });
  }
  function layout() {
    if (!S.get() || !floatEl || !isOpen()) return;   // 앱이 아직 준비 전이면(시작 직후 화면 크기 알림) 건너뜀
    /* 뒤 화면(.app)은 처리 중 0.985배로 살짝 작아짐 → 원래 칸 폭을 그대로 재면 열 때 계산과 달라져,
       다 커진 뒤 영상·서랍이 몇 px 튀며 어긋났음(v62 수정). 줄어든 비율만큼 되돌려서 열 때와 같은 폭으로 계산 */
    var g = geo(srcRect(D().src).w / appScale());
    place(floatEl, g.v, vRad(g), g.narrow, g.side); place(drawerEl, g.d, dRad(g), g.narrow, g.side);
  }
  function px(r) { return { left: r.x + 'px', top: r.y + 'px', width: r.w + 'px', height: r.h + 'px' }; }
  /** 넓은 화면의 "오늘 이 카메라" 시간 줄(흰 띠 84px)은 원래 영상 칸에는 없는 부분 →
      커질 때는 0에서 84px 로, 작아질 때는 84px 에서 0으로 영상과 같은 시간·곡선으로 바뀜.
      (예전: 닫힐 때 시간 줄이 그대로 남아, 영상이 원래 칸 크기에 가까워질수록 아래 흰 띠가 크게 보이며 끝났음) */
  function stripIn(el) { requestAnimationFrame(function () { requestAnimationFrame(function () { if (el.classList.contains('is-moving') && el.isConnected) el.classList.remove('is-strip0'); }); }); }
  function rectOf(el) { var r = el.getBoundingClientRect(); return { x: r.left, y: r.top, w: r.width, h: r.height }; }
  function vRad(g) { return g.narrow ? '0' : 'var(--dock-r) 0 0 var(--dock-r)'; }
  function dRad(g) { return g.narrow ? '0' : '0 var(--dock-r) var(--dock-r) 0'; }
  function offX(g) { return g.side ? 'translateX(100%)' : g.narrow ? 'translateY(100%)' : 'translateX(' + (innerWidth - g.d.x + 40) + 'px)'; }
  function reduced() { return matchMedia('(prefers-reduced-motion: reduce)').matches; }
  function anim(el, frames, opt) { return el.animate(frames, Object.assign({ duration: reduced() ? 1 : MS, easing: EASE }, opt)); }

  /* ---------------- 열기 · 바꾸기 · 닫기 ---------------- */
  /** opt.fromFull = 전체화면 [조치하기 →]에서 옴: 영상 칸은 바로 제자리(전체화면이 그 자리로 작아지며 덮개처럼 내려앉음), 서랍만 미끄러져 들어옴 */
  function open(id, el, opt) {
    if (busy) return;
    var ff = !!(opt && opt.fromFull);
    var e = S.sel.event(id); if (!e) return;
    if (isOpen()) { if (D().ids.indexOf(id) >= 0) return; if (!leaveOk()) return; swap(id, el); return; }
    busy = true; SC.actions.hold(MS + 80);
    var sel = srcSel(el, e.cameraId), src = srcRect(sel), g = geo(src.w);
    root = U.$('#dock');
    floatEl = document.createElement('div'); floatEl.className = 'dock__float is-moving is-strip0'; stripIn(floatEl);
    drawerEl = document.createElement('aside'); drawerEl.className = 'dock__drawer'; drawerEl.setAttribute('aria-label', '감지 처리');
    Object.assign(floatEl.style, px(src), { borderRadius: '6px' });
    place(drawerEl, g.d, dRad(g), g.narrow, g.side);
    root.appendChild(floatEl); root.appendChild(drawerEl);
    var ids = targetIds(id);
    S.ui({ dock: { ids: ids, cam: e.cameraId, type: e.type, mode: 'moment', result: null, falseOpen: false, needAt: 0, falseAt: 0, src: sel } }, true);
    document.body.classList.add('is-docked');
    ack(ids);      // 확인 기록 (notify → 다시 그림 → 서랍 내용 채움)
    S.notify();
    var a = anim(floatEl, [Object.assign(px(src), { borderRadius: '6px', opacity: src.fade ? 0 : 1 }), Object.assign(px(g.v), { borderRadius: vRad(g), opacity: 1 })], { fill: 'forwards', duration: ff ? 1 : (reduced() ? 1 : MS) });
    anim(drawerEl, drawerFrames(g, src), { fill: 'backwards' });   // v77: 오른쪽 밖에서 조금 늦게 출발 → 영상과 같은 순간에 도착해 붙음
    if (ff) a.finish();                             // 전체화면에서 옴: 영상 칸은 바로 최종 자리 (그 자리 좌표를 전체화면 축소가 씀)
    var mine = floatEl;
    a.finished.then(function () {
      busy = false;
      if (floatEl !== mine) return;                 // 커지는 중에 바로 닫힘(다른 메뉴로 이동 등)
      a.cancel(); floatEl.classList.remove('is-moving');
      layout();                                     // 움직이는 동안 화면을 돌렸어도 지금 화면에 맞게
      if (pendingClose) { pendingClose = false; close(); return; }
      var x = drawerEl.querySelector('.dock__x'); if (x && !touch()) x.focus({ preventScroll: true });   // 키보드 쓰는 PC 만 (손가락 화면은 포커스 안 줌 — 아이폰이 돌릴 때 포커스 쪽으로 화면을 밀어 먹통 원인)
    });
  }

  /** 다른 감지로: 같은 카메라면 영상 위 표시만, 다른 카메라면 지금 영상은 제자리로 · 새 영상은 그 자리에서 */
  function swap(id, el) {
    if (talk.cam && S.sel.event(id).cameraId !== talk.cam) talkEnd(true);   // 다른 카메라로 넘어가면 말하기 끝
    var e = S.sel.event(id), d = D(), ids = targetIds(id);
    var nd = { ids: ids, cam: e.cameraId, type: e.type, mode: 'moment', result: null, falseOpen: false, needAt: 0, falseAt: 0, src: d.src };
    if (e.cameraId === d.cam) { S.ui({ dock: nd }, true); ack(ids); S.notify(); return; }
    busy = true; SC.actions.hold(MS + 80);
    var old = floatEl, back = srcRect(d.src);
    old.classList.add('is-moving'); old.style.zIndex = 61;
    anim(old, [Object.assign(px(rectOf(old)), { opacity: 1 }), Object.assign(px(back), { borderRadius: '6px', opacity: back.fade ? 0 : 1 })], { fill: 'forwards' })
      .finished.then(function () { old.remove(); });
    nd.src = srcSel(el, e.cameraId);
    var src = srcRect(nd.src), g = geo(src.w);
    floatEl = document.createElement('div'); floatEl.className = 'dock__float is-moving is-strip0'; stripIn(floatEl); floatKey = '';
    Object.assign(floatEl.style, px(g.v), { borderRadius: vRad(g) });
    root.insertBefore(floatEl, drawerEl);
    S.ui({ dock: nd }, true); ack(ids); S.notify();
    var mine = floatEl;
    anim(floatEl, [Object.assign(px(src), { borderRadius: '6px', opacity: src.fade ? 0 : 1 }), Object.assign(px(g.v), { borderRadius: vRad(g), opacity: 1 })])
      .finished.then(function () { busy = false; if (floatEl !== mine) return; floatEl.classList.remove('is-moving'); layout(); if (pendingClose) { pendingClose = false; close(); } });
    var b = drawerEl.querySelector('.dock__body'); if (b) b.animate([{ opacity: .15 }, { opacity: 1 }], { duration: U.MOTION.expand });
  }

  /** 오탐 이유를 고르는 중이면 떠날 수 없음 (규칙 D) */
  function leaveOk() {
    var d = D();
    if (d && d.falseOpen && !d.result) {
      d.falseAt = Date.now(); S.notify();
      UI.toast('오탐 이유를 먼저 골라 주세요. (취소하려면 [오탐 취소])');
      needShake();
      return false;
    }
    return true;
  }

  /** 닫기. instant = 움직임 없이 바로 (다른 메뉴로 갈 때). 떠날 수 없으면 false */
  function close(instant) {
    if (!isOpen()) return true;
    if (!leaveOk()) return false;
    talkEnd(true);
    if (busy && !instant) { pendingClose = true; return false; }   // 커지는 중이면 다 커진 뒤 바로 닫음
    var d = D(), f = floatEl, dw = drawerEl, back = srcRect(d.src), g = geo(back.w / appScale()), sc0 = appScale();
    /* 쓸어내려 닫기(v63): 손가락을 따라 내려간 자리에서 그대로 이어서 닫힘 — 영상은 지금 보이는 자리를 출발점으로, 서랍은 지금 내려간 만큼에서 */
    var dragT = dw && dw.style.transform; if (f && f.style.transform) { var fr = rectOf(f); f.style.transform = ''; Object.assign(f.style, px(fr)); }
    floatEl = drawerEl = null; floatKey = '';
    closingCam = instant || !f ? null : d.cam;     // 작아지는 영상이 돌아오는 동안 원래 칸은 계속 비워 둠
    S.ui({ dock: null }, true);
    document.body.classList.remove('is-docked');
    S.notify();                                // 원래 칸 다시 보이게 그리기 (아래 움직임이 끝나면 덮개 제거)
    if (instant || !f) { if (f) f.remove(); if (dw) dw.remove(); pendingClose = false; return true; }
    busy = true; SC.actions.hold(MS + 80);
    back = unscale(srcRect(d.src), sc0);       // 다시 그린 뒤 자리 — 뒤 화면이 1배로 돌아온 뒤의 자리 (v62: 끝에서 몇 px 튀던 것 수정)
    f.classList.add('is-moving', 'is-strip0'); dw.classList.add('is-leaving');   // 시간 줄은 영상과 함께 0으로 줄어듦 (끝에 흰 띠가 남던 것 수정)
    var a = anim(f, [Object.assign(px(rectOf(f)), { opacity: 1 }), Object.assign(px(back), { borderRadius: '6px', opacity: back.fade ? 0 : 1 })], { fill: 'forwards' });
    var dfr = drawerFrames(g, back, true); if (dragT && g.narrow) dfr[0] = { transform: dragT };
    anim(dw, dfr, { fill: 'forwards' });   // v77: 서랍은 오른쪽으로 빠지고 영상은 원래 칸으로
    a.finished.then(function () {
      f.remove(); dw.remove(); busy = false; closingCam = null;
      S.notify();
      var t2 = U.$(d.src); if (t2 && t2.focus && !touch()) t2.focus({ preventScroll: true });
    });
    return true;
  }

  /* ---------------- 그리기 ---------------- */
  /** 관제 영상 벽: 지금 도킹 중인 카메라 칸은 비워 둠 (영상이 거기서 나왔다는 것이 보이게). 1분할은 비우지 않음 */
  function hiddenCam() { var d = D(), c = d ? d.cam : closingCam; return c && S.get().ui.layout > 1 ? c : null; }

  function render() {
    var d = D();
    if (!d || !drawerEl) return;
    var k = [d.cam, d.type, d.mode, d.ids.join(','), d.result, d.falseOpen ? 'F' : '', evs().map(function (e) { return e.status; }).join(''), S.get().now].join('|');
    if (k !== floatKey) { var fk = U.snapScroll ? U.snapScroll(floatEl) : []; floatEl.innerHTML = floatHtml(); floatKey = k; if (U.restoreScroll) U.restoreScroll(floatEl, fk); }
    /* 글자를 치는 중이면 서랍을 다시 그리지 않음 (커서 유지) */
    var a = document.activeElement;
    if (a && drawerEl.contains(a) && (a.tagName === 'TEXTAREA' || a.tagName === 'INPUT')) return;
    var keep = U.snapScroll(drawerEl);   // 서랍 안 스크롤(몸통·사진 줄 등) 그대로 — js/app.js
    drawerEl.innerHTML = drawerHtml();
    U.restoreScroll(drawerEl, keep);
  }

  /* 영상 + 감지 박스 + 보기 바꾸기 + 시간 줄 */
  function floatHtml() {
    var st = S.get(), d = D(), c = S.sel.camera(d.cam), l = evs(), e = l[0];
    var mine = d.ids;
    var boxes = d.mode === 'live' ? '' : S.sel.liveOfCamera(d.cam).concat(l.filter(function (x) { return !live(x); })).filter(function (x, i, a) { return a.indexOf(x) === i; }).map(function (x) {
      var sel = mine.indexOf(x.id) >= 0;
      return '<div class="dock__det' + (x.status === 'open' ? ' is-open' : x.status === 'doing' ? ' is-doing' : ' is-end') + (sel ? '' : ' is-dim') + '" style="left:' + x.box[0] + '%;top:' + x.box[1] + '%;width:' + x.box[2] + '%;height:' + x.box[3] + '%"><span>' + U.esc(S.sel.typeName(x.type)) + (sel && x.conf ? ' ' + x.conf + '%' : '') + '</span></div>';
    }).join('');
    var VIEWS = [['moment', '감지 순간'], ['clip', '전후 30초 ▶'], ['live', '지금 실시간']];
    var tag = d.mode === 'live' ? '<span class="dock__tag is-live">실시간 ' + st.now + '</span>'
      : d.mode === 'clip' ? '<span class="dock__tag">▶ 전후 30초 · ' + e.time + '</span>'
      : '<span class="dock__tag">❚❚ 감지 순간 ' + e.time + (l.length > 1 ? ' 외 ' + (l.length - 1) + '건' : '') + '</span>';
    return '<div class="dock__v"><div class="dock__scene">' + UI.scene(c) + '</div>' + boxes + tag +
        '<div class="dock__mode seg" role="group" aria-label="영상 보기">' + VIEWS.map(function (v) { return '<button type="button" class="' + (d.mode === v[0] ? 'is-on' : '') + '" data-action="dock.mode" data-v="' + v[0] + '">' + v[1] + '</button>'; }).join('') + '</div>' +
        /* 좁은 화면(휴대폰·태블릿 세로·휴대폰 가로): 시간 줄 대신 영상 왼쪽 아래 "오늘 이 카메라 N건" 한 칸 (v60) */
        today(c) +
        '<span class="dock__cam">' + U.esc(c.name) + ' · ' + U.esc(S.sel.zoneName(c.zone)) + (c.location ? ' · ' + U.esc(c.location) : '') + '</span>' +
        /* 휴대폰: ⛶ + "가로로 돌리면 크게" (세로), 가로 전체 화면에서는 이름·상태 띠·[↻ 세로로 돌려 처리] (css/mobile.css) */
        '<button type="button" class="dock__fs" data-action="cam.view" data-cam="' + c.id + '" aria-label="전체화면" title="전체화면">⛶</button>' +
        '<div class="dock__lhead"><b>' + U.esc(c.name) + '</b><small>' + U.esc(S.sel.zoneName(c.zone)) + ' · 감지 ' + e.time + '</small></div>' +
        '<div class="dock__lband s-' + (live(e) ? (l.some(function (x) { return x.status === 'open'; }) ? 'open' : 'doing') : 'end') + '">' + lband(d.cam) + '</div>' +
        '<span class="dock__lproc">↻ 세로로 돌려 처리</span></div>' +
        '<div class="dock__rothint">↻ 가로로 돌리면 이 영상을 크게</div>' +
      strip(c);
  }

  /** 가로 전체 화면 아래 띠: 이 카메라 진행 중 감지 유형별 건수 · 경과 */
  function lband(camId) {
    var gs = camGroups(camId); if (!gs.length) return '처리 끝남';
    var open = gs.filter(function (g) { return g.open; });
    var first = S.sel.liveOfCamera(camId).map(function (x) { return x.time; }).sort()[0];
    return (open.length ? '! ' : '▶ 조치 중 · ') + gs.map(function (g) { return U.esc(S.sel.typeName(g.type)) + ' ' + g.ids.length; }).join(' · ') + '<span class="dock__ltm">' + U.since(first) + '</span>';
  }
  /** 좁은 화면 영상 안 요약: 오늘 이 카메라 감지 N건 + 상태별 점(0건 상태는 뺌) */
  function today(c) {
    var st = S.get(), list = st.events.filter(function (x) { return x.cameraId === c.id && x.date === st.today; });
    var by = ['open', 'doing', 'done', 'false'].map(function (k) { var n = list.filter(function (x) { return x.status === k; }).length; return n ? '<i class="is-' + k + '" title="' + UI.STATUS[k].label + ' ' + n + '"></i>' + n : ''; }).join('');
    return '<span class="dock__today" aria-label="오늘 이 카메라 감지 ' + list.length + '건"><small>오늘</small><b>' + list.length + '건</b>' + (by ? '<span class="dock__today-s">' + by + '</span>' : '') + '</span>';
  }
  /** 오늘 이 카메라 — 점 = 감지 (상태 색), 고른 감지 = 파랑 테두리. 점을 누르면 그 감지로 */
  function strip(c) {
    var st = S.get(), d = D();
    var list = st.events.filter(function (x) { return x.cameraId === c.id && x.date === st.today; }).sort(function (a, b) { return a.time < b.time ? -1 : 1; });
    var pct = function (hm) { var p = hm.split(':'); return (+p[0] + p[1] / 60) / 24 * 100; };
    var last = -9, hrs = '';
    var dots = list.map(function (x) {
      var v = pct(x.time); if (v - last < 1.4) v = last + 1.4; last = v;      // 가까운 점은 옆으로 벌림
      return '<button type="button" class="dock__dot is-' + x.status + (d.ids.indexOf(x.id) >= 0 ? ' is-sel' : '') + '" style="left:' + v.toFixed(2) + '%" data-action="dock.pick" data-id="' + x.id + '" title="' + x.time + ' ' + U.esc(S.sel.typeName(x.type)) + ' · ' + UI.STATUS[x.status].label + '" aria-label="' + x.time + ' ' + U.esc(S.sel.typeName(x.type)) + ' ' + UI.STATUS[x.status].label + '"></button>';
    }).join('');
    for (var h = 0; h <= 24; h += 3) hrs += '<span style="left:' + (h / 24 * 100) + '%">' + U.pad(h) + '시</span>';
    /* 오탐 이유를 고르는 동안은 다른 감지로 못 넘어감 (집중 규칙 E) */
    var lock = d.falseOpen && !d.result;
    return '<div class="dock__strip' + (lock ? ' is-locked' : '') + '"' + (lock ? ' aria-disabled="true"' : '') + '><div class="dock__strip-h"><b>오늘 이 카메라</b><span class="dock__n">감지 ' + list.length + '건</span><span class="muted">' + (lock ? '오탐 이유를 고르는 동안은 다른 감지로 넘어갈 수 없습니다' : '점을 누르면 그 감지로') + '</span><span class="sp"></span>' +
        '<span class="dock__lg"><i class="is-open"></i>확인 필요<i class="is-doing"></i>조치 중<i class="is-done"></i>완료<i class="is-false"></i>오탐</span></div>' +
      '<div class="dock__track"><i class="dock__work" style="left:' + (7 / 24 * 100) + '%;right:' + (100 - 18 / 24 * 100) + '%"></i><i class="dock__now" style="left:' + pct(st.now).toFixed(2) + '%"></i>' + dots + '</div>' +
      '<div class="dock__hrs">' + hrs + '</div></div>';
  }

  /* 서랍: 상태 띠 / 제목 / 내용(스크롤) / 아래 버튼 줄 */
  function drawerHtml() {
    var st = S.get(), d = D(), l = evs(), e = l[0], c = S.sel.camera(d.cam), x = dr();
    var tn = S.sel.typeName(d.type), ended = !live(e) && !d.result;      // 위험기록에서 끝난 감지를 연 경우
    var result = d.result || (ended ? e.status : null);
    var band, body, foot;
    var closeX = '<button class="dock__x" type="button" data-action="dock.close" aria-label="닫기 (Esc)">✕ 닫기</button>';
    var nid = nextId(), nx = nid && S.sel.event(nid);
    var nextBtn = nx ? '<button class="btn btn--pri" type="button" data-action="dock.next">다음 → ' + U.esc(nx.cameraId === d.cam ? S.sel.typeName(nx.type) : S.sel.camera(nx.cameraId).name) + '</button>' : '';
    var reps = st.reports.filter(function (r) { return r.eventIds.some(function (i) { return d.ids.indexOf(i) >= 0; }); });

    if (result) {
      band = result === 'done'
        ? '<div class="dock__band s-done">✓ 완료' + (e.doneAt ? ' · ' + e.doneAt : '') + closeX + '</div>'
        : '<div class="dock__band s-false">× 오탐 처리' + closeX + '</div>';
      body = head(e, c, tn, l) +
        (result === 'done'
          ? '<div class="dock__sum"><b>조치 완료</b>한 일: ' + U.esc((e.actions || []).join(', ') || '-') + (e.memo ? '<br>메모: ' + U.esc(e.memo) : '') +
            '<br>감지 ' + e.time + ' → 확인 ' + (e.ackAt || '-') + ' → 완료 ' + (e.doneAt || '-') + '</div>'
          : '<div class="dock__sum is-false"><b>오탐으로 처리</b>이유: ' + U.esc(e.falseReason || '-') + '<br>장면과 전후 30초 영상이 설정 › AI 학습 데이터에 저장됐습니다.</div>') +
        (reps.length ? '<div class="sec"><div class="sec__l">이 감지로 만든 보고서</div>' + reps.map(function (r) { return '<a href="#" data-action="rep.open" data-id="' + r.id + '" class="dock__rep">' + U.esc(r.docNo) + ' ' + UI.reportBadge(r.status) + '</a>'; }).join('') + '</div>' : '') +
        '<div class="dock__left">' + (openLeft() ? '남은 확인 필요 <b>' + openLeft() + '건</b>' + (nx ? ' — [다음 →]은 서랍을 그대로 두고 영상만 바꿉니다.' : '') : '남은 확인 필요 건이 없습니다.') + '</div>';
      foot = (result === 'done' ? '<button class="btn" type="button" data-action="dock.report">' + (reps.length ? '보고서 하나 더' : '보고서 작성') + '</button>' : '') +
        '<button class="btn' + (nx ? '' : ' btn--pri') + '" type="button" data-action="dock.close">닫기</button>' + nextBtn;
    } else {
      if (d.falseOpen) {
        /* 오탐 모드 = 이유 고르기 하나만. 다른 감지 전환·담당자·알림 설정 등은 모두 숨김. 그만두기 = [오탐 취소] */
        band = '<div class="dock__band s-false">× 오탐 처리 — 이유를 골라 주세요</div>';
        body = head(e, c, tn, l) + '<div class="sec" data-flip="dai"><div class="sec__l">AI가 본 상황</div><p class="dock__ai">' + U.esc(e.summary) + '</p></div>' + '<div class="dock__swap flip-grow" data-flip="dfalse">' + falseHtml(d, x, l) + '</div>';
        foot = '<button class="btn btn--ghost" type="button" data-action="dock.false">오탐 취소</button><button class="btn btn--pri" type="button" data-action="dock.falseOk">오탐으로 처리 ✓</button>';
        return band + '<div class="dock__body">' + body + '</div><div class="dock__foot">' + foot + '</div>';
      }
      band = '<div class="dock__band s-doing"><span class="dock__ic">▶</span>조치 중<small>' + (e.ackAt ? '확인 ' + e.ackAt + ' · 연 시각 자동 기록' : '') + '</small>' + closeX + '</div>';
      var gs = camGroups(d.cam);
      body = head(e, c, tn, l) +
        (gs.length > 1 ? '<div class="sec"><div class="sec__l">이 카메라 감지 ' + gs.length + '종류</div><div class="pills dock__types">' + gs.map(function (g) {
          return '<button type="button" class="' + (g.type === d.type ? 'is-on' : '') + '" data-action="dock.pick" data-id="' + g.ids[0] + '"><i class="dock__dotmini is-' + (g.open ? 'open' : 'doing') + '"></i>' + U.esc(S.sel.typeName(g.type)) + ' ' + g.ids.length + '</button>'; }).join('') + '</div></div>' : '') +
        (l.length > 1 ? '<div class="dock__group"><b>같은 감지 ' + l.length + '건 묶음</b> <span class="muted">' + l[0].time + ' ~ ' + l[l.length - 1].time + ' · 조치·오탐이 묶음 전체에 한 번에 적용</span></div>' : '') +
        '<div class="sec" data-flip="dai"><div class="sec__l">AI가 본 상황</div><p class="dock__ai">' + U.esc(e.summary) + '</p></div>' +
        '<div class="dock__swap flip-grow" data-flip="dwork">' + quickHtml(d, l) + talkHtml(c, d) + whereHtml(c) + workHtml(d, x) + '</div>';
      /* 알림 받을 사람 없음 안내는 처리 중에 띄우지 않음 — 헤더 [설정] 빨간 점·설정 화면이 맡음 */
      foot = '<button class="btn btn--ghost" type="button" data-action="dock.false">오탐</button><button class="btn btn--pri" type="button" data-action="dock.done">조치 완료</button>';
    }
    return band + '<div class="dock__body">' + body + '</div><div class="dock__foot">' + foot + '</div>';
  }
  function head(e, c, tn, l) {
    return '<div class="dock__head"><h2 class="h1">' + U.esc(tn) + (l.length > 1 ? ' <span class="xcount">×' + l.length + '</span>' : '') + '</h2>' +
      '<div class="muted">' + U.esc(c.name) + ' · ' + U.esc(S.sel.zoneName(c.zone)) + ' · 감지 <b class="num">' + e.time + '</b>' + (e.date !== S.get().today ? ' (' + e.date.slice(5) + ')' : live(e) ? ' · ' + U.ago(e.time) : '') + ' · AI 확신 ' + e.conf + '%</div></div>';
  }
  /* v76 "어디인지" 미니 도면 — 카메라 이름만으로는 위치를 아는 사람이 담당자뿐이라, 도면 위 위치·비추는 방향을 작게.
     도면이 없으면(설정 › 현장 정보·도면에 안 올림) 이 칸 자체를 두지 않음. 누르면 설정의 큰 도면으로 */
  function whereHtml(c) {
    var m = S.get().siteMap; if (!m || !m.cams[c.id]) return '';
    return '<div class="sec dock__where"><div class="sec__l">어디인지 <span class="muted" style="font-weight:600">' + U.esc(c.name) + ' · ' + U.esc(S.sel.zoneName(c.zone)) + (c.location ? ' · ' + U.esc(c.location) : '') + '</span></div>' +
      '<button type="button" class="dock__plan" data-action="ui.toast" data-msg="설정 › 현장 정보·도면에서 큰 도면으로 봅니다. (처리를 마친 뒤)" aria-label="도면 크게 보기">' + UI.plan(c.id) + '</button></div>';
  }
  /* v76 자주 하는 처리 — 반복 위반(미착용·사다리·침입·차량)은 거의 늘 같은 조치로 끝남.
     이 현장에서 이 유형을 가장 많이 끝낸 조합(서버 집계 topActions) 을 한 번 눌러 바로 [조치 완료].
     큰 위험(쓰러짐·화재·끼임)은 상황마다 달라 두지 않음. 한 일을 이미 고르기 시작했으면 숨김(헷갈리지 않게) */
  /** 받침에 맞는 "로/으로" (ㄹ 받침·받침 없음 = 로) */
  function ro(w) { var c = w.charCodeAt(w.length - 1) - 0xAC00, j = c >= 0 && c < 11172 ? c % 28 : 0; return j === 0 || j === 8 ? '로' : '으로'; }
  function quickHtml(d, l) {
    var st = S.get(), q = st.topActions && st.topActions[d.type], x = dr();
    if (!q || st.grouping.repeatTypes.indexOf(d.type) < 0 || x.acts.length) return '';
    return '<div class="sec dock__quick"><div class="sec__l">이 현장에서 자주 한 처리 <span class="muted" style="font-weight:600">' + U.esc(S.sel.typeName(d.type)) + ' ' + q.of + '건 중 ' + q.n + '건</span></div>' +
      '<button type="button" class="btn btn--quick" data-action="dock.quick"><b>' + q.acts.map(U.esc).join(' + ') + '</b>' + ro(q.acts[q.acts.length - 1]) + ' 조치 완료' + (l.length > 1 ? ' <small>· ' + l.length + '건 묶음 전체</small>' : '') + '</button>' +
      '<div class="muted dock__quickh">다르게 처리했다면 아래 한 일에서 고르세요</div></div>';
  }
  /* ---------- v82 현장에 말하기 (양방향 음성 송출 — 기존 코드 talkPanel.js 기능) ----------
     카메라 스피커로 ① [마이크로 말하기] 누르면 시작 · 다시 누르면 끝 (누르고 있기 대신 눌러서 켜고 끄기 — 장갑 낀 손·PC 마우스 모두 쉽게)
     ② 안내 방송 한 번 누르기 — 이 유형에 맞는 말 1개 + 공통 2개 (서버 TTS 또는 미리 녹음, 2번 반복)
     말하거나 방송하면 한 일에 "현장 방송"이 자동으로 켜짐 → 보고서 조치 내용에 남음. 스피커 없는 카메라(c.speaker === false)는 이 칸을 두지 않음 */
  var SAY = { helmet: '안전모를 착용해 주세요', vest: '안전조끼를 착용해 주세요', ladder: '사다리 작업은 2인 1조로 해 주세요', intrusion: '출입 금지 구역입니다. 밖으로 나가 주세요',
    vehicle: '차량이 움직입니다. 뒤로 물러나 주세요', fall: '움직이지 마세요. 관리자가 바로 갑니다', caught: '기계를 바로 멈추세요. 관리자가 갑니다', fire: '불이 났습니다. 작업을 멈추고 대피하세요' };
  var SAY_ALL = ['작업을 잠시 멈춰 주세요', '관리자가 곧 갑니다'];
  var MIC = '<svg viewBox="0 0 24 24" aria-hidden="true"><rect x="9" y="3" width="6" height="11" rx="3" fill="currentColor"/><path d="M5.5 11a6.5 6.5 0 0 0 13 0M12 17.5V21" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"/></svg>';
  var SPK = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 9.5h3.5L12 6v12l-4.5-3.5H4z" fill="currentColor"/><path d="M15.5 9a4 4 0 0 1 0 6" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"/></svg>';
  var talk = { cam: null, sid: null, at: 0, t: 0 };
  function talkHtml(c, d) {
    if (c.speaker === false) return '';
    var on = talk.cam === c.id, list = [SAY[d.type]].concat(SAY_ALL).filter(Boolean);
    return '<div class="sec dock__talk"><div class="sec__l">현장에 말하기 <span class="muted" style="font-weight:600">' + U.esc(c.name) + ' 스피커</span></div>' +
      '<button type="button" class="talk__mic' + (on ? ' is-on' : '') + '" data-action="dock.talk" aria-pressed="' + on + '">' + MIC +
        '<span class="talk__l">' + (on ? '<span>말하는 중 <b class="num talk__t">' + talkTime() + '</b></span><small>다시 누르면 끝</small>' : '<span>마이크로 말하기</span><small>눌러서 시작 · 다시 눌러 끝</small>') + '</span>' +
        (on ? '<i class="talk__lv" aria-hidden="true"><i></i><i></i><i></i><i></i><i></i></i>' : '') + '</button>' +
      '<div class="talk__say" role="group" aria-label="안내 방송">' + list.map(function (t) { return '<button type="button" data-action="dock.say" data-v="' + U.esc(t) + '">' + SPK + '<span>' + U.esc(t) + '</span></button>'; }).join('') + '</div></div>';
  }
  function talkTime() { var s = talk.cam ? Math.floor((Date.now() - talk.at) / 1000) : 0; return Math.floor(s / 60) + ':' + ('0' + s % 60).slice(-2); }
  function addAct(a) { var x = dr(); if (x.acts.indexOf(a) < 0) x.acts.push(a); }
  /** 말하기 끝. quiet = 서랍이 닫히거나 다른 감지로 넘어가며 끝 (알림 없이) */
  function talkEnd(quiet) {
    if (!talk.cam) return;
    var c = talk.cam, tm = talkTime(); clearInterval(talk.t); SC.api.talkStop(talk.sid); talk = { cam: null, sid: null, at: 0, t: 0 };
    if (!quiet) { addAct('현장 방송'); S.notify(); UI.toast(S.sel.camera(c).name + ' 스피커로 말하기를 마쳤습니다 (' + tm + '). 한 일에 "현장 방송"을 넣었습니다.'); }
  }

  /** 한 일 순서: 이 유형에 맞는 것 먼저 (report/phrases.js acts) */
  function actsFor(type) { var rec = SC.report.phrases.of(type).acts || []; return rec.concat(ACTS.filter(function (a) { return rec.indexOf(a) < 0; })); }
  function workHtml(d, x) {
    var need = !x.acts.length && d.needAt;
    /* 담당자 고르기는 두지 않음 (로그인이 없어 남의 이름으로 기록될 수 있음 — 책임 소재). "누가"는 지금 이 화면을 쓰는 사람(헤더 [이름 ▾])으로 자동 기록. 보고서 작성 때 담당자를 고름 */
    return '<div class="sec' + (need ? ' req-box' + UI.shake(d.needAt) : '') + '" id="dockActs"><div class="sec__l">한 일 <span class="req-tag">필수</span> <span class="muted" style="font-weight:600">눌러서 고르기</span></div>' +
        (need ? '<div class="req-msg">하나 이상 골라야 조치를 마칠 수 있어요 (보고서의 조치 내용이 됩니다)</div>' : '') +
        '<div class="pills">' + actsFor(d.type).map(function (a) { return '<button type="button" class="' + (x.acts.indexOf(a) >= 0 ? 'is-on' : '') + '" data-action="dock.act" data-v="' + a + '">' + a + '</button>'; }).join('') + '</div></div>' +
      '<div class="field"><label for="dockMemo">메모 (선택)</label><textarea id="dockMemo" class="inp" data-input="dock.memo" placeholder="현장 상황을 짧게">' + U.esc(x.memo) + '</textarea></div>' +
      photoHtml(x);
  }
  /* 조치 사진 (v63)
     휴대폰·태블릿(손가락 화면) = 지금 이 기기로 바로: [📷 사진 찍기](카메라 바로 열림) [앨범에서 고르기](여러 장). 찍은 사진은 칸 아래 작은 그림 + ✕
     PC = 카메라가 없으니 [내 휴대폰으로 링크](문자로 받은 링크로 현장에서 찍어 올림) + [파일에서 고르기]
     올린 사진은 [조치 완료] 때 함께 기록 → 완료 증빙 · 보고서 "조치 후 사진"에 자동으로 들어감 */
  function photoHtml(x) {
    var touchUI = document.documentElement.classList.contains('is-touch');
    var file = function (cls, label, cap, multi) {
      return '<label class="btn btn--sm ' + cls + ' dock__pick"><input type="file" accept="image/*"' + (cap ? ' capture="environment"' : '') + (multi ? ' multiple' : '') + ' data-change="dock.photoAdd" hidden>' + label + '</label>';
    };
    var btns = touchUI
      ? file('', '📷 사진 찍기', true) + file('', '🖼 앨범에서 고르기', false, true)
      : '<button class="btn btn--sm" type="button" data-action="dock.photo">내 휴대폰으로 링크</button>' + file('', '파일에서 고르기', false, true);
    var thumbs = x.photos.length ? '<div class="dock__thumbs">' + x.photos.map(function (p, i) {
      return '<span class="dock__th"><img src="' + U.esc(p.url) + '" alt="조치 사진 ' + (i + 1) + '"><button type="button" class="dock__thx" data-action="dock.photoDel" data-i="' + i + '" aria-label="사진 ' + (i + 1) + ' 빼기">✕</button></span>';
    }).join('') + '</div>' : '';
    return '<div class="sec dock__photo"><div class="sec__l">조치 사진 <span class="muted" style="font-weight:600">(선택' + (x.photos.length ? ' · ' + x.photos.length + '장' : '') + ')</span></div>' +
      '<p class="muted dock__photo-h">' + (touchUI ? '찍거나 골라 두면 완료 증빙과 보고서 "조치 후 사진"이 됩니다' : '휴대폰으로 받은 링크로 현장에서 찍어 올리거나, 파일을 고르세요. 완료 증빙·보고서 "조치 후 사진"이 됩니다') + '</p>' +
      thumbs + '<div class="dock__photo-b">' + btns + '</div></div>';
  }
  function falseHtml(d, x, l) {
    var noReason = d.falseAt && !x.falseReason, noNote = d.falseAt && x.falseReason === '기타' && !x.falseNote.trim();
    return '<div class="sec dock__false' + (noReason || noNote ? ' req-box' + UI.shake(d.falseAt) : '') + '" role="radiogroup" aria-required="true" aria-label="오탐 이유">' +
      '<div class="sec__l">오탐 이유 <span class="req-tag">필수</span></div>' +
      (noReason ? '<div class="req-msg">이유를 하나 골라 주세요</div>' : '') +
      '<div class="muted" style="font-size:.9em;margin-bottom:8px">고른 이유와 장면·전후 30초 영상이 <b>AI 학습 자료</b>로 저장됩니다' + (l.length > 1 ? ' (묶음 ' + l.length + '건 모두)' : '') + '.</div>' +
      '<div class="pills">' + FALSE_REASONS.map(function (r) { return '<button type="button" role="radio" aria-checked="' + (x.falseReason === r) + '" class="' + (x.falseReason === r ? 'is-on' : '') + '" data-action="dock.falsePick" data-v="' + r + '">' + r + '</button>'; }).join('') + '</div>' +
      (x.falseReason === '기타' ? '<input class="inp' + (noNote ? ' is-err' : '') + '" id="dockFalseNote" style="margin-top:8px" placeholder="무엇을 잘못 봤는지 짧게" value="' + U.esc(x.falseNote) + '" data-input="dock.falseNote">' +
        (noNote ? '<div class="req-msg" style="margin-top:6px">기타는 무엇을 잘못 봤는지 적어 주세요</div>' : '') : '') + '</div>';
  }

  /* ---------------- 동작 ---------------- */
  function needShake() { UI.toErr('.dock__drawer'); }   // 규칙 D 공통: 빈 칸으로 가서 흔들기

  /** 도킹이 닫혀 있거나 닫히는 중이면 서랍 안 버튼은 아무 일도 안 함 (작아지는 동안 누른 클릭) */
  function only(fn) { return function (d, el, ev) { if (isOpen()) fn(d, el, ev); }; }
  var A = {
    'dock.open': function (d, el) { open(+d.id, el); },
    /** 헤더 [⚠ 조치 필요] — 가장 오래된 확인 필요 건 */
    'dock.oldest': function (d, el) {
      var st = S.get(), e = st.events.filter(function (x) { return x.status === 'open' && x.date === st.today; }).sort(function (a, b) { return a.time < b.time ? -1 : 1; })[0];
      if (!e) return;
      var t = SC.screens.live.isVisible(e.cameraId) && st.ui.route.screen === 'live' ? U.$('.tile[data-cam="' + e.cameraId + '"]') : el;
      open(e.id, t);
    },
    'dock.close': function () { close(); },
    'dock.next': function () { var id = nextId(); if (id) open(id, SC.screens.live.isVisible(S.sel.event(id).cameraId) ? U.$('.tile[data-cam="' + S.sel.event(id).cameraId + '"]') : null); },
    'dock.pick': function (d) { var id = +d.id; if (D().falseOpen && !D().result) return; if (D().ids.indexOf(id) >= 0) return; if (!leaveOk()) return; swap(id); },
    'dock.mode': function (d) { D().mode = d.v; S.notify(); },
    'dock.talk': function () {
      var cam = D().cam; if (talk.cam) { talkEnd(); return; }
      /* 실제: navigator.mediaDevices.getUserMedia({ audio: true }) 로 마이크 허락 → WebRTC 로 카메라 스피커에 */
      SC.api.talkStart(cam).then(function (r) {
        talk = { cam: cam, sid: r.sessionId, at: Date.now(), t: setInterval(function () { var t = document.querySelector('.talk__t'); if (t) t.textContent = talkTime(); }, 250) };
        S.notify();
      });
    },
    'dock.say': function (d) { var c = S.sel.camera(D().cam); SC.api.announce(c.id, d.v).then(function () { addAct('현장 방송'); S.notify(); UI.toast(c.name + ' 스피커로 방송했습니다 — "' + d.v + '" (2번 반복)'); }); },
    'dock.act': function (d) { var a = dr().acts, i = a.indexOf(d.v); if (i >= 0) a.splice(i, 1); else a.push(d.v); S.notify(); },
    'dock.memo': function (d, el) { dr().memo = el.value; },
    /** v76 자주 하는 처리: 그 조합을 한 일로 넣고 바로 [조치 완료]와 같은 흐름 */
    'dock.quick': function () { var q = S.get().topActions[D().type]; if (!q) return; dr().acts = q.acts.slice(); A['dock.done'](); },
    'dock.photo': function () { var me = S.get().me; SC.api.requestPhoto(lead().id, me.id).then(function () { UI.toast(me.name + '님 휴대폰(' + (SC.directory.member(me.id).phone || '') + ')으로 사진 올리기 링크를 보냈습니다.'); }); },
    'dock.photoAdd': function (d, el) {
      var x = dr(), fs = [].slice.call(el.files || []);
      fs.forEach(function (f) { if (/^image\//.test(f.type)) x.photos.push({ url: URL.createObjectURL(f), name: f.name }); });
      el.value = ''; S.notify();
      if (fs.length) UI.toast('조치 사진 ' + fs.length + '장을 넣었습니다. [조치 완료] 때 함께 기록됩니다.');
    },
    'dock.photoDel': function (d) { var x = dr(); x.photos.splice(+d.i, 1); S.notify(); },
    'dock.done': function () {
      var d = D(), x = dr();
      if (!x.acts.length) { d.needAt = Date.now(); S.notify(); needShake('#dockActs'); return; }
      Promise.all(d.ids.map(function (i) { return SC.api.resolveEvent(i, { actions: x.acts.slice(), memo: x.memo, photos: x.photos.slice() }); }))
        .then(function () { d.result = 'done'; S.notify(); UI.toast((d.ids.length > 1 ? d.ids.length + '건 묶음을 ' : '') + '조치 완료로 기록했습니다.'); });
    },
    /* v61: [오탐] → 이유 고르기가 그 자리에서 펼쳐짐 / [오탐 취소] → 처리 칸이 다시 펼쳐짐 (SC.ui.flip) */
    'dock.false': function () { UI.flip('.dock__drawer', function () { var d = D(); d.falseOpen = !d.falseOpen; d.falseAt = 0; if (!d.falseOpen) { dr().falseReason = null; dr().falseNote = ''; } S.notify(); }); },
    'dock.falsePick': function (d) { dr().falseReason = d.v; D().falseAt = 0; S.notify(); setTimeout(function () { var n = U.$('#dockFalseNote'); if (n) n.focus(); }, 0); },
    'dock.falseNote': function (d, el) { dr().falseNote = el.value; el.classList.remove('is-err'); },
    'dock.falseOk': function () {
      var d = D(), x = dr();
      if (!x.falseReason || (x.falseReason === '기타' && !x.falseNote.trim())) { d.falseAt = Date.now(); S.notify(); needShake('.dock__false'); return; }
      Promise.all(d.ids.map(function (i) { return SC.api.markFalse(i, x.falseReason, { note: x.falseReason === '기타' ? x.falseNote.trim() : '' }); }))
        .then(function () { d.result = 'false'; d.falseOpen = false; S.notify(); UI.toast('오탐으로 처리했습니다. 장면은 AI 학습 자료로 저장됩니다.'); });
    },
    /** 보고서 작성: 도킹을 닫고 보고서 작성 화면(위에 덮는 화면)으로 */
    'dock.report': function () { var id = lead().id; close(true); SC.actions.run('report.new', { event: id }); },
    'ui.escape': function () { if (S.get().ui.wizard || S.get().ui.alarmEventId) return; if (isOpen()) close(); }
  };
  Object.keys(A).forEach(function (k) { if (['dock.open', 'dock.oldest', 'ui.escape'].indexOf(k) < 0) A[k] = only(A[k]); });
  SC.actions.register(A);

  /* 창 크기가 바뀌면 다시 배치 */
  var relT = 0;
  function relayout() { clearTimeout(relT); if (!busy) layout(); relT = setTimeout(function again() { if (busy) { relT = setTimeout(again, 120); return; } layout(); }, 350); }
  addEventListener('resize', relayout);
  addEventListener('orientationchange', relayout);
  if (window.visualViewport) visualViewport.addEventListener('resize', relayout);

  /** 돌린 뒤 새로 짓기: 영상·서랍을 다시 그리고, 고정 층을 한 번 껐다 켜서 아이폰의 묵은 터치 영역을 버림 (app.js onTurn) */
  function refresh() {
    if (!S.get() || !isOpen() || !floatEl) return;
    floatKey = ''; layout(); render();
    var r = U.$('#dock'); if (r) { r.style.display = 'none'; void r.offsetHeight; r.style.display = ''; }
  }

  /* ---------------- 쓸어내려 닫기 (v63, 유튜브처럼) ----------------
     좁은 화면(휴대폰 세로·가로, 폴더블, 태블릿 세로)에서 영상이나 서랍 맨 위 상태 띠를 아래로 쓸면 영상·서랍이 손가락을 따라 내려가고,
     놓았을 때 충분히 내려갔거나(화면 높이 18%) 빠르게 쓸었으면 → 열릴 때와 반대 움직임으로 원래 칸으로 돌아가며 닫힘.
     덜 내려갔으면 제자리로 되돌아옴. 오탐 이유를 고르는 중(규칙 E)이면 닫지 않고 되돌아오며 안내.
     8px 이상 움직이고 세로가 가로보다 클 때만 시작 → 영상 위 버튼 누르기·좌우 밀기와 겹치지 않음 */
  var drag = null;
  function dragOk(t) { return floatEl && drawerEl && !busy && (floatEl.classList.contains('is-narrow') || floatEl.classList.contains('is-side')) && t && (t.closest('.dock__float') || t.closest('.dock__band')); }
  document.addEventListener('pointerdown', function (ev) {
    if (ev.pointerType === 'mouse' || !isOpen() || !dragOk(ev.target)) return;
    drag = { id: ev.pointerId, x: ev.clientX, y: ev.clientY, t: performance.now(), on: false, dy: 0, v: 0, lt: performance.now(), ly: ev.clientY };
  }, true);
  document.addEventListener('pointermove', function (ev) {
    if (!drag || ev.pointerId !== drag.id) return;
    var dx = ev.clientX - drag.x, dy = ev.clientY - drag.y;
    if (!drag.on) {
      if (Math.abs(dy) < 8 && Math.abs(dx) < 8) return;
      if (dy <= 0 || Math.abs(dx) > Math.abs(dy)) { drag = null; return; }   // 위로·옆으로는 이 몸짓이 아님
      drag.on = true; floatEl.classList.add('is-dragging'); drawerEl.classList.add('is-dragging');
      try { ev.target.setPointerCapture(ev.pointerId); } catch (e) { /* 무시 */ }
    }
    var now = performance.now(); drag.v = (ev.clientY - drag.ly) / Math.max(1, now - drag.lt); drag.lt = now; drag.ly = ev.clientY;
    drag.dy = Math.max(0, dy);
    var k = Math.min(1, drag.dy / innerHeight);
    floatEl.style.transform = 'translateY(' + drag.dy + 'px) scale(' + (1 - k * .25) + ')'; floatEl.style.transformOrigin = '50% 0';
    drawerEl.style.transform = 'translateY(' + (drag.dy * 1.15) + 'px)'; drawerEl.style.opacity = String(1 - k * .6);
    ev.preventDefault();
  }, { capture: true, passive: false });
  function dragEnd(ev) {
    if (!drag || ev.pointerId !== drag.id) return;
    var g = drag; drag = null; if (!g.on || !floatEl) return;
    /* 끌었으면 손을 뗄 때 생기는 클릭(영상 위 버튼 등)은 무시 */
    var stopLater = function (e) { e.stopPropagation(); e.preventDefault(); removeEventListener('click', stopLater, true); };
    addEventListener('click', stopLater, true);
    setTimeout(function () { removeEventListener('click', stopLater, true); }, 400);
    floatEl.classList.remove('is-dragging'); drawerEl.classList.remove('is-dragging');
    var far = g.dy > innerHeight * .18 || (g.v > .6 && g.dy > 30);
    if (far && !(D().falseOpen && !D().result)) { drawerEl.style.opacity = ''; close(); return; }
    if (far) leaveOk();   // 오탐 이유 고르는 중 → 안내 + 빈 칸 흔들기
    var f = floatEl, dw = drawerEl, o = { duration: U.MOTION.expand, easing: EASE };
    var a = f.animate([{ transform: f.style.transform, transformOrigin: '50% 0' }, { transform: 'none', transformOrigin: '50% 0' }], o);
    dw.animate([{ transform: dw.style.transform, opacity: dw.style.opacity || 1 }, { transform: 'none', opacity: 1 }], o);
    f.style.transform = ''; dw.style.transform = ''; dw.style.opacity = '';
    return a;
  }
  document.addEventListener('pointerup', dragEnd, true);
  document.addEventListener('pointercancel', dragEnd, true);

  return { open: open, close: close, isOpen: isOpen, render: render, hiddenCam: hiddenCam, targetIds: targetIds, refresh: refresh };
})();
