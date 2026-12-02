/* =========================================================
   dev/demo.js — 시안 시연용 도구  ★ 운영 빌드에서는 이 파일을 빼세요 ★
   - 화면 왼쪽 아래 작은 막대: 새 감지(보이는 카메라) / 화면 밖 감지 / 경보 보기 / 시간 +5분
   - 처음 열고 10초 뒤 새 감지(카메라 4 쓰러짐)가 한 번 들어옵니다.
   - (v94) 고객 시연판 = python3 build.py --present → dist/safetycam-present.html (window.SC_PRESENT)
       · 시연 막대 숨김, 저절로 들어오는 감지 없음 → 발표자가 키보드로 진행 (입력칸에 글자를 쓰는 중에는 안 먹음)
           1 = 지금 보이는 빈 카메라에 새 감지(쓰러짐→안전모→침입 차례)   2 = 화면 밖 카메라에 감지(헤더 알약)
           3 = 경보 팝업   4 = 시간 +5분   0 = 시연 막대 보이기/숨기기
       · 예시 데이터의 날짜·시각을 '오늘·지금'으로 옮김 (예시 기준 2026-10-22 10:31 → 연 날짜·시각). 시계도 실제 시각으로 흐름
       · 지난 '확인 필요'는 처리 끝난 것으로 바꿔 차분하게 시작(조치 중 1건만), 감지 설명에서 "(시연용)" 꼬리 없앰
   ========================================================= */
/* ---------- 고객 시연판: 예시 데이터 날짜·시각을 오늘·지금으로 (store 가 읽기 전에) ---------- */
(function () {
  var P = window.SC_PRESENT || /[?&]present\b/.test(location.search);
  if (!P || !SC.mock || SC.mock.__shifted) return;
  var m = SC.mock; m.__shifted = true;
  var pad = function (n) { return ('0' + n).slice(-2); };
  var base = new Date(m.today + 'T' + m.now + ':00'), real = new Date(); real.setSeconds(0, 0);
  var dMin = Math.round((real - base) / 6e4);
  var dDay = Math.round((new Date(real.getFullYear(), real.getMonth(), real.getDate()) - new Date(m.today + 'T00:00:00')) / 864e5);
  function ymd(d) { return d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate()); }
  function hm(d) { return pad(d.getHours()) + ':' + pad(d.getMinutes()); }
  function addDays(s) { var d = new Date(s + 'T00:00:00'); d.setDate(d.getDate() + dDay); return ymd(d); }
  function shiftDT(date, time) { var d = new Date(date + 'T' + time + ':00'); d.setMinutes(d.getMinutes() + dMin); return d; }
  /* 시작 화면을 차분하게: 지난 '확인 필요'는 모두 처리 끝난 것으로 (조치 중 1건만 남음) → 발표자가 [1]로 일으킨 감지가 주인공 */
  var ACT = { fall: '구급 조치', helmet: '보호구 지급', vest: '보호구 지급', ladder: '작업 중지', intrusion: '현장 확인', vehicle: '감시자 배치', fire: '현장 확인', caught: '작업 중지' };
  var plus = function (t, n) { var p = t.split(':'), x = +p[0] * 60 + +p[1] + n; return pad(Math.floor(x / 60) % 24) + ':' + pad(x % 60); };
  (m.events || []).forEach(function (e) {
    if (e.status !== 'open') return;
    e.status = 'done'; e.ackAt = plus(e.time, 2); e.doneAt = plus(e.time, 9); e.actions = [ACT[e.type] || '현장 확인'];
  });
  m.today = ymd(real); m.now = hm(real);
  (m.events || []).forEach(function (e) {
    var d0 = e.date;
    ['ackAt', 'doneAt'].forEach(function (k) { if (/^\d{2}:\d{2}$/.test(e[k] || '')) e[k] = hm(shiftDT(d0, e[k])); });
    var t = shiftDT(d0, e.time); e.date = ymd(t); e.time = hm(t);
  });
  (m.trainingSamples || []).forEach(function (x) {
    var t = shiftDT(x.date, x.time); x.date = ymd(t); x.time = hm(t);
    if (/^\d{4}-\d{2}-\d{2} \d{2}:\d{2}$/.test(x.at || '')) { var a = shiftDT(x.at.slice(0, 10), x.at.slice(11)); x.at = ymd(a) + ' ' + hm(a); }
  });
  (m.reports || []).forEach(function (r) { if (r.createdAt) r.createdAt = addDays(r.createdAt); });
  (m.statsDays || []).forEach(function (x) { x.d = addDays(x.d); });
  (m.modelVersions || []).forEach(function (v) { v.at = addDays(v.at); });
  (m.webhooks || []).forEach(function (w) { (w.last || []).forEach(function (l) { if (/^\d{2}:\d{2}$/.test(l.at)) l.at = hm(shiftDT(base.toISOString().slice(0, 10), l.at)); }); });
})();

SC.demo = (function () {
  var S = SC.store, U = SC.util;
  var pushed = false;
  var PRESENT = !!(window.SC_PRESENT || /[?&]present\b/.test(location.search));
  var TYPES = ['fall', 'helmet', 'intrusion'], ti = 0;
  var SUM = { fall: '자재 적치 구역에서 작업자 1명이 넘어진 뒤 일어나지 않고 있습니다.', helmet: '작업 통로에서 안전모를 쓰지 않은 작업자 1명이 보입니다.', intrusion: '출입 금지 구역(크레인 아래)에 작업자 1명이 들어갔습니다.' };

  function newEvent(cam, type) {
    var st = S.get(), id = st.events.reduce(function (m, e) { return Math.max(m, e.id); }, 0) + 1;
    type = type || 'fall';
    SC.api.pushEvent({ id: id, cameraId: cam || 4, type: type, date: st.today, time: st.now, status: 'open', conf: 82 + (id % 13), box: [48, 44, 14, 30], assigneeId: null,
      summary: (SUM[type] || SUM.fall) + (PRESENT ? '' : ' (시연용)') });
  }
  /** 지금 영상 벽에 보이는 카메라 중 감지가 없는 첫 칸 (없으면 카메라 4) */
  function freeVisible() {
    var st = S.get(), c = st.cameras.filter(function (x) { return SC.screens.live.isVisible(x.id) && !S.sel.liveOfCamera(x.id).length; })[0];
    return c ? c.id : 4;
  }
  function typing() { var a = document.activeElement; return a && /^(INPUT|TEXTAREA|SELECT)$/.test(a.tagName) || (a && a.isContentEditable); }
  /* 발표자 키 (고객 시연판·일반 시안 모두): 1 새 감지 · 2 화면 밖 · 3 경보 · 4 +5분 · 0 막대 */
  document.addEventListener('keydown', function (ev) {
    if (ev.ctrlKey || ev.metaKey || ev.altKey || typing()) return;
    var k = ev.key;
    if (k === '1') { pushed = true; var t = TYPES[ti++ % TYPES.length]; if (S.get().ui.route.screen !== 'live') SC.actions.run('nav.go', { path: 'live' }); newEvent(freeVisible(), t); }
    else if (k === '2') SC.actions.run('demo.off');
    else if (k === '3') SC.actions.run('demo.alarm');
    else if (k === '4') SC.actions.run('demo.time');
    else if (k === '0') { var b = document.querySelector('.demo'); if (b) b.remove(); else mount(true); }
    else return;
    ev.preventDefault();
  });

  function mount(force) {
    if (PRESENT && !force) {   // 고객 시연판: 막대 없이 시작, 시계는 실제 시각으로 흐름
      setInterval(function () { var d = new Date(), st = S.get(); var n = ('0' + d.getHours()).slice(-2) + ':' + ('0' + d.getMinutes()).slice(-2); if (st.now !== n) { st.now = n; S.notify(); } }, 15000);
      return;
    }
    var bar = document.createElement('div');
    bar.className = 'demo';
    bar.innerHTML = '<b>시연</b><button type="button" data-action="demo.push">새 감지 들어오기</button><button type="button" data-action="demo.off">화면 밖 감지</button><button type="button" data-action="demo.alarm">경보 팝업 보기</button><button type="button" data-action="demo.time">시간 +5분</button><button type="button" data-action="pwa.guide">홈 화면 추가 안내</button><button type="button" data-action="demo.diag">화면 진단</button><button type="button" data-action="demo.hide" aria-label="시연 막대 숨기기">×</button>';
    document.body.appendChild(bar);
    if (!force) setTimeout(function () { if (!pushed && !S.get().ui.wizard && !SC.dock.isOpen()) { pushed = true; newEvent(); } }, 10000);
  }

  SC.actions.register({
    'demo.push': function () { pushed = true; newEvent(); },
    /** 지금 관제 화면에 안 보이는 카메라에 감지 → 헤더 알약 "화면 밖" */
    'demo.off': function () {
      var c = S.get().cameras.filter(function (x) { return !SC.screens.live.isVisible(x.id) && !S.sel.liveOfCamera(x.id).length; })[0];
      if (!c) { SC.ui.toast('화면 밖에 비어 있는 카메라가 없습니다.'); return; }
      newEvent(c.id, 'intrusion'); SC.ui.toast(c.name + '(화면 밖)에 감지 — 헤더 빨간 알약을 보세요.');
    },
    'demo.alarm': function () { var e = S.get().events.filter(function (x) { return x.status === 'open'; })[0]; if (e) S.ui({ alarmEventId: e.id }); },
    'demo.time': function () { var p = S.get().now.split(':'), m = +p[0] * 60 + +p[1] + 5; S.get().now = U.pad(Math.floor(m / 60)) + ':' + U.pad(m % 60); S.notify(); SC.alarm.checkLate(); },
    'demo.hide': function (d, el) { el.closest('.demo').remove(); }
  });

  return { mount: mount };
})();
