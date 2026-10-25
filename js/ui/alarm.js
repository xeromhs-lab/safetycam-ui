/* =========================================================
   ui/alarm.js — 위험 경보 (화면 전체를 덮음 + 경고음)
   - 기본은 뜨지 않습니다. 새 큰 위험은 영상 벽의 그 칸 아래 빨간 띠 + 처음 몇 초 번쩍임으로 알립니다 (live.js · css/wall.css).
   - 관리 › 경보 팝업(store.popupRules)에서 켠 경우, 조건(유형·AI 확신·확인 안 된 시간·구역·시간대)에 맞을 때만 뜹니다.
       after = 0 → 들어오자마자 / after = n → 아무도 확인 안 한 채 n분 지나면 (10초마다 확인)
   - 3분 안에 아무도 처리 화면을 열지 않으면 서버가 윗사람에게 문자·전화 (에스컬레이션). 여는 순간이 확인
     → 서버 쪽 규칙. 화면은 남은 시간만 보여 줍니다.
   - 경고음: 실제 개발 시 <audio> 파일 재생 (브라우저 자동재생 정책 때문에
     관제 화면 첫 클릭 때 오디오를 한 번 "깨워" 두어야 합니다)
   ========================================================= */
SC.alarm = (function () {
  var S = SC.store, U = SC.util, UI = SC.ui;
  var timer = null, left = 180, shownId = null;

  function render(root) {
    var id = S.get().ui.alarmEventId;
    root.classList.toggle('is-on', !!id);
    if (!id) { clearInterval(timer); shownId = null; return; }
    if (shownId === id) return;                // 이미 떠 있으면 다시 그리지 않음 (카운트다운 유지)
    shownId = id; left = 180;
    var e = S.sel.event(id), c = S.sel.camera(e.cameraId), tn = S.sel.typeName(e.type);
    root.innerHTML = '<div class="alarm__box" role="alertdialog" aria-modal="true" aria-label="위험 경보">' +
      '<div class="alarm__top">⚠ 위험 감지<span>' + e.time + ' · 경고음 울리는 중</span></div>' +
      '<div class="alarm__shot">' + UI.shot(c, e, tn) + '</div>' +
      '<div class="alarm__in"><div class="alarm__what">' + tn + ' · ' + U.esc(c.name) + ' (' + U.esc(S.sel.zoneName(c.zone)) + ')</div>' +
      '<div class="alarm__desc">' + U.esc(e.summary) + '</div>' +
      '<div class="alarm__esc">⏱ <b id="alarmLeft">3:00</b> 안에 아무도 열어 보지 않으면 <b>현장소장</b>에게 문자와 전화가 갑니다</div>' +
      '<div class="alarm__btns"><button type="button" data-action="alarm.live" data-cam="' + c.id + '">영상 크게</button>' +
      '<button class="ack" type="button" data-action="alarm.ack" data-id="' + id + '">처리하기 →</button></div></div></div>';
    clearInterval(timer);
    timer = setInterval(function () {
      left = Math.max(0, left - 1);
      var el = U.$('#alarmLeft'); if (el) el.textContent = Math.floor(left / 60) + ':' + U.pad(left % 60);
      if (!left) clearInterval(timer);
    }, 1000);
  }

  /* 실시간으로 새 감지가 오면 큰 위험만 경보 */
  /** 팝업 조건 검사 (after 시간은 따로) */
  var popped = {};   // 한 감지에 팝업은 한 번만
  function matches(e) {
    var st = S.get(), r = st.popupRules, c = S.sel.camera(e.cameraId);
    if (!r.on || e.status !== 'open' || popped[e.id]) return false;
    if (r.types.indexOf(e.type) < 0 || (e.conf || 0) < r.minConf) return false;
    if (r.zones.length && r.zones.indexOf(c.zone) < 0) return false;
    if (r.hours === 'night') { var h = +st.now.split(':')[0]; if (h >= 7 && h < 18) return false; }
    return true;
  }
  function pop(e) { popped[e.id] = true; S.ui({ alarmEventId: e.id }, true); }
  /** 확인 안 된 채 n분 지난 것 찾기 */
  function checkLate() {
    var st = S.get(), r = st.popupRules;
    if (!r.on || st.ui.alarmEventId) return;
    var e = st.events.filter(function (x) { return matches(x) && U.minutesBetween(x.time, st.now) >= r.after; })[0];
    if (e) { pop(e); S.notify(); }
  }
  setInterval(checkLate, 10000);

  /* 브라우저 탭 제목도 깜빡임 — 다른 탭·창을 보고 있어도 새 위험을 알 수 있게 */
  var baseTitle = document.title, tick = false;
  setInterval(function () {
    var n = S.get().events.filter(S.sel.isNew).length;
    tick = !tick;
    document.title = n ? (tick ? '● 새 위험 ' + n + '건 — 안전캠' : baseTitle) : baseTitle;
  }, 1000);

  /* 실시간으로 새 감지가 오면: 영상 벽 띠는 다시 그리기로 나옴. 팝업은 조건이 맞고 after = 0 일 때만 */
  SC.api.onRealtime(function (msg) {
    if (msg.type !== 'event.created') return;
    var r = S.get().popupRules;
    if (matches(msg.event) && !r.after) pop(msg.event);
  });

  SC.actions.register({
    /** 경보 [처리하기 →] = 경보 사진 자리에서 처리 도킹이 커져 나옴 = 확인(자동 기록) → 윗사람 연락 멈춤 */
    'alarm.ack': function (d) {
      var shot = U.$('.alarm__shot'), r = shot && shot.getBoundingClientRect();
      var ghost = document.createElement('div');            // 경보가 사라진 뒤에도 "나온 자리"를 알 수 있게 잠깐 남기는 빈 자리
      if (r) { ghost.className = 'alarm-src'; ghost.setAttribute('data-dock-src', 'alarm'); Object.assign(ghost.style, { left: r.left + 'px', top: r.top + 'px', width: r.width + 'px', height: r.height + 'px' }); document.body.appendChild(ghost); setTimeout(function () { ghost.remove(); }, 1500); }
      S.ui({ alarmEventId: null });
      SC.dock.open(+d.id, r ? ghost : null);
      SC.ui.toast('확인으로 기록했습니다. 윗사람 연락이 멈췄습니다.');
    },
    'alarm.live': function (d) { S.ui({ alarmEventId: null }, true); SC.actions.run('cam.live', { cam: d.cam }); }
  });

  return { render: render, matches: matches, checkLate: checkLate, test: function (id) { pop(S.sel.event(id)); S.notify(); } };
})();
