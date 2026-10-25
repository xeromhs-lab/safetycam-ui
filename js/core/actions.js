/* =========================================================
   core/actions.js — 버튼 동작 연결 방식
   HTML에 data-action="이름" 을 달면, 눌렀을 때 SC.actions.run(이름)이 불립니다.
     <button data-action="event.open" data-id="3">처리</button>
   - 클릭: data-action
   - 값 바뀜(select, checkbox): data-change
   - 글자 입력: data-input
   요소의 data-* 값이 그대로 첫 번째 인자(d)로 넘어옵니다. (data-id → d.id)
   모든 동작 이름 목록: docs/01_화면_기능명세.md 맨 아래
   ========================================================= */
SC.actions = (function () {
  var table = {};
  /* 처리 도킹이 커지고 작아지는 동안(0.42초) 잠깐 "여는" 누름을 받지 않음.
     안 그러면 닫자마자 누른 클릭이 제자리로 돌아오는 영상 칸에 떨어져 다시 열림. (ui/dock.js 가 hold() 를 부름) */
  var holdUntil = 0;
  /* 막는 것은 "여는" 동작만. 닫기·돌아가기는 언제든 바로 됨 (빨리 누른 [✕ 닫기]가 무시되면 안 됨) */
  var HOLD = ['dock.open', 'live.tile', 'dock.next', 'dock.pick'];
  function hold(ms) { holdUntil = Date.now() + (ms || 380); }
  function held(name) { return Date.now() < holdUntil && (!name || HOLD.indexOf(name) >= 0); }

  /** 동작 등록. 화면 모듈마다 자기 동작을 등록합니다. */
  function register(map) { Object.keys(map).forEach(function (k) { table[k] = map[k]; }); }

  function run(name, d, el, ev) {
    var fn = table[name];
    if (!fn) { console.warn('[actions] 없는 동작:', name); return; }
    fn(d || {}, el, ev);
  }

  function bind(type, attr) {
    document.addEventListener(type, function (ev) {
      var el = ev.target.closest('[' + attr + ']');
      if (!el) return;
      if (type === 'click' && held(el.getAttribute(attr))) { ev.preventDefault(); return; }
      /* 표 줄 안의 체크박스·입력칸을 눌렀을 때 줄 전체 동작이 같이 불리지 않게 */
      if (type === 'click' && el !== ev.target && ev.target.closest('input,select,textarea,label')) return;
      if (type === 'click' && el.tagName === 'A') ev.preventDefault();
      run(el.getAttribute(attr), el.dataset, el, ev);
    });
  }

  function start() {
    bind('click', 'data-action');
    bind('change', 'data-change');
    bind('input', 'data-input');
    document.addEventListener('keydown', function (ev) {
      if (ev.key === 'Escape') run('ui.escape');
      /* 카드처럼 생긴 div(role=button/radio)도 Enter·Space로 누를 수 있게 */
      var el = ev.target;
      if ((ev.key === 'Enter' || ev.key === ' ') && el.getAttribute && el.getAttribute('data-action') && !/^(BUTTON|A|INPUT|SELECT|TEXTAREA)$/.test(el.tagName)) {
        ev.preventDefault(); if (!held(el.getAttribute('data-action'))) run(el.getAttribute('data-action'), el.dataset, el, ev);
      }
    });
  }

  return { register: register, run: run, start: start, hold: hold, held: held, list: function () { return Object.keys(table).sort(); } };
})();
