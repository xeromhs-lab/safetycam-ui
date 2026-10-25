/* =========================================================
   ui/pwa.js — 홈 화면에 추가 (앱처럼 쓰기)
   왜: 아이폰 사파리는 웹페이지 일부를 전체화면으로 띄우는 기능이 없음.
       홈 화면에 추가한 아이콘으로 열면 주소창·도구 막대가 없어 [⛶] 전체화면 영상이 화면을 꽉 채움
   - 아이폰 사파리(설치 전): 처음 열 때 한 번 그림 안내(아래에서 올라오는 판). [다음에] 누르면 7일 뒤 다시, [알겠어요]는 다시 안 띄움
     다시 보기: 전체화면 보기의 "홈 화면에 추가 ›" · 설정 › 관제 화면 [방법 보기]
   - 안드로이드 크롬: 브라우저가 설치 창을 허락하면(beforeinstallprompt) [바로 설치] 한 번으로 설치
   - 홈 화면으로 연 경우: <html class="is-standalone"> (안내 안 띄움)
   - 실제 서비스: manifest.webmanifest · assets/icon-*.png · index.html 의 애플 전용 설정 (docs/04)
   ========================================================= */
SC.pwa = (function () {
  var U = SC.util, UI = SC.ui;
  var deferred = null, root = null;
  var KEY = 'sc.pwaGuide';

  function iOS() { return !!window.SC_FORCE_IOS || /iP(hone|od|ad)/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1); }
  function standalone() { return navigator.standalone === true || matchMedia('(display-mode: standalone)').matches; }
  function canInstall() { return !!deferred; }

  addEventListener('beforeinstallprompt', function (e) { e.preventDefault(); deferred = e; if (SC.store) SC.store.notify(); });
  addEventListener('appinstalled', function () { deferred = null; UI.toast('홈 화면에 안전캠을 설치했습니다. 이제 아이콘으로 여세요.'); });

  /* 그림: 공유 버튼 · 홈 화면에 추가 · 추가 */
  var IC = {
    share: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M12 3v12M8 7l4-4 4 4"/><path d="M6 11H5v10h14V11h-1"/></svg>',
    more: '<svg viewBox="0 0 24 24" fill="currentColor"><circle cx="5" cy="12" r="2"/><circle cx="12" cy="12" r="2"/><circle cx="19" cy="12" r="2"/></svg>',
    add: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect x="3.5" y="3.5" width="17" height="17" rx="4"/><path d="M12 8v8M8 12h8"/></svg>',
    lock: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect x="8" y="11" width="8" height="7" rx="1.5"/><path d="M10 11V9a2 2 0 0 1 4 0v2"/><path d="M20 12a8 8 0 0 1-13.5 5.8M4 12a8 8 0 0 1 13.5-5.8"/><path d="M17.5 3v3.2h-3.2M6.5 21v-3.2h3.2"/></svg>',
    dots: '<svg viewBox="0 0 24 24" fill="currentColor"><circle cx="12" cy="5" r="2"/><circle cx="12" cy="12" r="2"/><circle cx="12" cy="19" r="2"/></svg>'
  };
  function stepsIOS() {
    return '<ol class="pg__steps">' +
      '<li><i>1</i><div><b>화면 아래 <span class="pg__k pg__k--blue">' + IC.share + '</span> 공유 버튼을 누르세요</b><small>안 보이면 아래 <span class="pg__k">' + IC.more + '</span> 를 누른 뒤 [공유]</small></div></li>' +
      '<li><i>2</i><div><b>메뉴를 위로 올려 <span class="pg__k">' + IC.add + '</span> [홈 화면에 추가]를 누르세요</b></div></li>' +
      '<li><i>3</i><div><b>오른쪽 위 <span class="pg__btn">추가</span> 를 누르세요</b><small>홈 화면에 생긴 <b>안전캠</b> 아이콘으로 여시면 됩니다</small></div></li></ol>' +
      /* 아이폰은 웹앱 세로 고정이 안 됨 → 폰의 세로 잠금을 권함. 영상은 [⛶]로 가로 전체화면이 되므로 잠가도 괜찮음 */
      '<div class="pg__tipbox"><span class="pg__k">' + IC.lock + '</span><div><b>팁 · 화면이 돌아가지 않게</b><small>화면 오른쪽 위에서 아래로 쓸어 <b>제어센터</b>를 열고 <b>세로 화면 방향 잠금</b>을 켜 두세요. 영상은 <b>[⛶]</b>를 누르면 폰을 옆으로 눕혀 꽉 찬 화면으로 봅니다.</small></div></div>';
  }
  function stepsAndroid() {
    return (canInstall() ? '<button type="button" class="btn btn--pri btn--lg pg__one" data-action="pwa.install">안전캠 바로 설치</button><p class="pg__or">또는 직접 하기</p>' : '') +
      '<ol class="pg__steps">' +
      '<li><i>1</i><div><b>오른쪽 위 <span class="pg__k">' + IC.dots + '</span> 메뉴를 누르세요</b><small>삼성 인터넷은 아래 <b>≡</b> 메뉴</small></div></li>' +
      '<li><i>2</i><div><b>[홈 화면에 추가] 또는 [앱 설치]를 누르세요</b></div></li>' +
      '<li><i>3</i><div><b>[설치] / [추가]를 누르세요</b><small>홈 화면의 <b>안전캠</b> 아이콘으로 여시면 됩니다</small></div></li></ol>';
  }
  function html() {
    var ios = iOS();
    return '<div class="pg__veil" data-action="pwa.later"></div>' +
      '<div class="pg__sheet" role="dialog" aria-modal="true" aria-label="홈 화면에 추가">' +
        '<div class="pg__head"><span class="pg__app"><img alt="" src="' + (document.querySelector('link[rel=apple-touch-icon]') || {}).href + '"></span>' +
          '<div><b class="pg__t">안전캠을 앱처럼 쓰기</b><p>홈 화면에 추가하면 <b>주소창 없이</b> 영상을 <b>꽉 찬 화면</b>으로 봅니다</p></div></div>' +
        (ios ? stepsIOS() : stepsAndroid()) +
        '<div class="pg__foot"><button type="button" class="btn btn--lg" data-action="pwa.later">다음에</button><button type="button" class="btn btn--lg btn--pri" data-action="pwa.ok">알겠어요</button></div>' +
      '</div>' +
      (ios ? '<div class="pg__arrow" aria-hidden="true">▼</div>' : '');
  }
  function show() {
    if (root) return;
    root = document.createElement('div'); root.className = 'pg' + (iOS() ? ' is-ios' : '');
    root.innerHTML = html(); document.body.appendChild(root); document.body.classList.add('is-pwaguide');
    UI.swipeDown(root.querySelector('.pg__sheet'), '.pg__head', function () { hide(7 * 864e5); });   // 쓸어내려 닫기 = [다음에]
  }
  function hide(ms) {
    if (!root) return; var el = root; root = null; document.body.classList.remove('is-pwaguide');
    var ar = el.querySelector('.pg__arrow'); if (ar) ar.remove();
    UI.slideOff(el.querySelector('.pg__sheet'), el.querySelector('.pg__veil'), function () { el.remove(); });   // 닫힘 = 아래로 0.2초 (공통)
    U.storage.set(KEY, ms ? Date.now() + ms : 'never');
  }
  /** 아이폰 사파리에서 처음 열 때 한 번 (설치 안 했고, 휴대폰이고, 미룬 기간이 지났으면) */
  function maybeShow() {
    if (standalone() || !iOS() || Math.min(screen.width, screen.height) > 600) return;
    var v = U.storage.get(KEY); if (v === 'never' || (v && +v > Date.now())) return;
    setTimeout(function () { if (!document.body.classList.contains('is-camview') && !SC.store.get().ui.wizard) show(); }, 1800);
  }
  if (standalone()) document.documentElement.classList.add('is-standalone');
  addEventListener('DOMContentLoaded', function () { setTimeout(maybeShow, 0); });

  /* 전체화면 보기 동안 안드로이드 위쪽 상태 막대를 검정으로 */
  var tc = null;
  function theme(color) { tc = tc || document.querySelector('meta[name=theme-color]'); if (tc) tc.setAttribute('content', color || '#FFFFFF'); }

  SC.actions.register({
    'pwa.guide': function () { show(); },
    'pwa.later': function () { hide(7 * 864e5); },
    'pwa.ok': function () { hide(0); },
    'pwa.install': function () {
      if (!deferred) { show(); return; }
      var d = deferred; deferred = null; hide(0);
      d.prompt(); (d.userChoice || Promise.resolve()).then(function () { SC.store.notify(); });
    }
  });

  return { show: show, standalone: standalone, iOS: iOS, canInstall: canInstall, theme: theme };
})();
