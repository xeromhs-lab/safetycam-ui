/* =========================================================
   dev/demo.js — 시안 시연용 도구  ★ 운영 빌드에서는 이 파일을 빼세요 ★
   - 화면 왼쪽 아래 작은 막대: 새 감지(보이는 카메라) / 화면 밖 감지 / 경보 보기 / 시간 +5분
   - 처음 열고 10초 뒤 새 감지(카메라 4 쓰러짐)가 한 번 들어옵니다.
   ========================================================= */
SC.demo = (function () {
  var S = SC.store, U = SC.util;
  var pushed = false;

  function newEvent(cam, type) {
    var st = S.get(), id = st.events.reduce(function (m, e) { return Math.max(m, e.id); }, 0) + 1;
    SC.api.pushEvent({ id: id, cameraId: cam || 4, type: type || 'fall', date: st.today, time: st.now, status: 'open', conf: 82, box: [48, 44, 14, 30], assigneeId: null,
      summary: type === 'intrusion' ? '출입 금지 구역(크레인 아래)에 작업자 1명이 들어갔습니다. (시연용)' : '자재 적치 구역에서 작업자 1명이 넘어진 뒤 일어나지 않고 있습니다. (시연용)' });
  }

  function mount() {
    var bar = document.createElement('div');
    bar.className = 'demo';
    bar.innerHTML = '<b>시연</b><button type="button" data-action="demo.push">새 감지 들어오기</button><button type="button" data-action="demo.off">화면 밖 감지</button><button type="button" data-action="demo.alarm">경보 팝업 보기</button><button type="button" data-action="demo.time">시간 +5분</button><button type="button" data-action="pwa.guide">홈 화면 추가 안내</button><button type="button" data-action="demo.diag">화면 진단</button><button type="button" data-action="demo.hide" aria-label="시연 막대 숨기기">×</button>';
    document.body.appendChild(bar);
    setTimeout(function () { if (!pushed && !S.get().ui.wizard && !SC.dock.isOpen()) { pushed = true; newEvent(); } }, 10000);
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
