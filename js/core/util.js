/* =========================================================
   core/util.js — 작은 도우미 함수
   모든 모듈은 window.SC 아래에 붙습니다. (빌드 도구 없이 바로 열리게)
   ========================================================= */
window.SC = window.SC || {};

SC.util = (function () {
  /** HTML 특수문자 바꾸기. 사용자가 입력한 글자는 반드시 esc()를 거쳐서 화면에 넣습니다. */
  function esc(s) {
    return String(s == null ? '' : s)
      .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;').replace(/'/g, '&#39;');
  }
  function $(sel, root) { return (root || document).querySelector(sel); }
  function $$(sel, root) { return Array.prototype.slice.call((root || document).querySelectorAll(sel)); }
  function pad(n) { return String(n).padStart(2, '0'); }

  /** 'HH:MM' 두 개 사이의 분 차이 */
  function minutesBetween(from, to) {
    var a = from.split(':'), b = to.split(':');
    return (+b[0] * 60 + +b[1]) - (+a[0] * 60 + +a[1]);
  }
  /** 데모용 '지금' 시각 (store.now 사용) */
  function nowHM() { return SC.store.get().now; }

  /** 경과 시간 글자 — 60분 넘으면 '1시간 16분' */
  function elapsed(fromHM) {
    var m = Math.max(0, minutesBetween(fromHM, nowHM()));
    if (m < 1) return '방금';
    if (m < 60) return m + '분';
    return Math.floor(m / 60) + '시간' + (m % 60 ? ' ' + (m % 60) + '분' : '');
  }
  /** 경과 표시용 — "방금" / "12분째" / "1시간 5분째" (방금 뒤에는 째를 붙이지 않음) */
  function since(fromHM) { var t = elapsed(fromHM); return t === '방금' ? t : t + '째'; }
  /** 지난 시간 — "방금" / "12분 전" */
  function ago(fromHM) { var t = elapsed(fromHM); return t === '방금' ? t : t + ' 전'; }

  /** localStorage — 막혀 있어도 오류 없이 동작 */
  /** 휴대폰 화면 규칙이 쓰이는 조건 (css 와 같음): 폭 600 이하, 또는 손가락 화면을 가로로 돌린 휴대폰(높이 500 이하).
      돌려도 PC형 화면으로 바뀌지 않고 휴대폰 화면 그대로 (세로 안내 덮개 없음) */
  var PHONE = '(max-width:600px), (orientation:landscape) and (max-height:500px) and (pointer:coarse)';
  var storage = {
    get: function (k, d) { try { var v = localStorage.getItem(k); return v == null ? d : JSON.parse(v); } catch (e) { return d; } },
    set: function (k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch (e) { /* 무시 */ } }
  };

  function clone(o) { return JSON.parse(JSON.stringify(o)); }
  var seq = 1000;
  function uid(prefix) { seq += 1; return (prefix || 'id') + seq; }

  /** 움직임 4단 — css/tokens.css 의 --ms · --ms-expand · --ms-fade 와 같은 값 (docs/04 §3-3) */
  var MOTION = { move: 420, expand: 300, fade: 200, close: 200, ease: 'cubic-bezier(.4,.1,.3,1)' };   // close = 판이 아래로 닫히는 시간(어떻게 닫든 같음)   // v65: 끝이 늘어지지 않게 (90% 도달 = 시간의 66%)
  return { MOTION: MOTION, PHONE: PHONE, esc: esc, $: $, $$: $$, pad: pad, minutesBetween: minutesBetween, elapsed: elapsed, since: since, ago: ago, storage: storage, clone: clone, uid: uid };
})();
