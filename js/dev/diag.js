/* =========================================================
   dev/diag.js — 화면 진단 (시안 전용 · 운영 빌드에서 빠짐)
   아이폰처럼 이 작업 환경에서 재현할 수 없는 문제를 실제 폰에서 잡기 위한 작은 표시판.
   시연 막대 [화면 진단] 으로 켜고 끔 (폰에 기억됨). 켜 두면 화면 왼쪽 위에 작게:
     화면 크기 · 확대 배율 · 문서/화면 밀림 · 방향 · 세로 안내 · 처리 창 · 포커스
     마지막 터치: 손가락이 닿은 요소 / 그 자리에 실제로 있는 요소 / 클릭이 왔는지
   먹통일 때 이 표시판을 캡처해 주면 무엇이 터치를 가로채는지 바로 보임. 표시판은 터치를 막지 않음.
   ========================================================= */
SC.diag = (function () {
  var U = SC.util, box = null, last = '', clickOk = null, t0 = 0;
  function nm(el) { if (!el || !el.tagName) return '-'; var c = typeof el.className === 'string' ? el.className.trim().split(/\s+/).slice(0, 2).join('.') : ''; return el.tagName.toLowerCase() + (el.id ? '#' + el.id : '') + (c ? '.' + c : ''); }
  function draw() {
    if (!box) return;
    var vv = window.visualViewport, se = document.scrollingElement, rl = document.getElementById('rotlock');
    box.textContent = [
      '화면 ' + innerWidth + '×' + innerHeight + (vv ? ' · 보이는 ' + Math.round(vv.width) + '×' + Math.round(vv.height) + ' · 배율 ' + vv.scale.toFixed(2) + ' · 밀림 ' + Math.round(vv.offsetLeft) + ',' + Math.round(vv.offsetTop) : ''),
      '문서 스크롤 ' + Math.round(scrollX) + ',' + Math.round(scrollY) + ' / ' + (se ? se.scrollTop : 0) + ' · ' + (matchMedia('(orientation: portrait)').matches ? '세로' : '가로') + ' · 세로안내 ' + (rl ? getComputedStyle(rl).display : '-'),
      '처리창 ' + document.body.classList.contains('is-docked') + ' · 전체화면 ' + document.body.classList.contains('is-camview') + ' · 홈앱 ' + document.documentElement.classList.contains('is-standalone'),
      '포커스 ' + nm(document.activeElement),
      last ? '마지막 터치 ' + last + ' · 클릭 ' + (clickOk == null ? '…' : clickOk ? '옴' : '안 옴') : '마지막 터치 -'
    ].join('\n');
  }
  function onTouch(ev) {
    var t = ev.touches[0]; if (!t) return;
    var at = document.elementFromPoint(t.clientX, t.clientY);
    last = Math.round(t.clientX) + ',' + Math.round(t.clientY) + ' 손가락:' + nm(ev.target) + ' 그자리:' + nm(at);
    clickOk = null; t0 = Date.now(); draw();
    setTimeout(function () { if (clickOk == null) { clickOk = false; draw(); } }, 700);
  }
  function onClick() { if (Date.now() - t0 < 700) { clickOk = true; draw(); } }
  function on(v) {
    if (v && !box) {
      box = document.createElement('pre'); box.className = 'diag';
      box.style.cssText = 'position:fixed;left:4px;top:calc(env(safe-area-inset-top) + 4px);z-index:9999;margin:0;max-width:calc(100vw - 8px);white-space:pre-wrap;font:600 10px/1.35 ui-monospace,monospace;background:rgba(0,0,0,.72);color:#7CFC9A;padding:5px 7px;border-radius:6px;pointer-events:none';
      document.body.appendChild(box);
      addEventListener('touchstart', onTouch, { capture: true, passive: true }); addEventListener('click', onClick, true);
      ['resize', 'orientationchange', 'scroll'].forEach(function (k) { addEventListener(k, draw, true); });
      if (window.visualViewport) { visualViewport.addEventListener('resize', draw); visualViewport.addEventListener('scroll', draw); }
      box.__t = setInterval(draw, 1000); draw();
    } else if (!v && box) { clearInterval(box.__t); box.remove(); box = null; removeEventListener('touchstart', onTouch, true); removeEventListener('click', onClick, true); }
    U.storage.set('sc.diag', !!v);
  }
  addEventListener('DOMContentLoaded', function () { if (U.storage.get('sc.diag')) on(true); });
  SC.actions.register({ 'demo.diag': function () { on(!box); SC.ui.toast(box ? '화면 진단 표시를 켰습니다 (왼쪽 위). 먹통이 되면 이 화면을 캡처해 주세요.' : '화면 진단 표시를 껐습니다.'); } });
  return { on: on };
})();
