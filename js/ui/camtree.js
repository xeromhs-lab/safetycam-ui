/* =========================================================
   ui/camtree.js — 관제 왼쪽 카메라 목록 (v85, A안)

   현장은 카메라가 많지 않아 평소엔 영상 벽만 보이게 두고, 필요할 때만 여는 목록.
   - 스위치: 관제 도구 줄 맨 앞 [▤ 목록] 버튼 (v89: 회사 로고 자리 때문에 글자를 '목록'으로, 마우스를 올리면 '카메라 목록 열기') (구역 고르기 [전체 ▾] 바로 왼쪽, 순찰·관제실과 같은 모양) — v87
       v85 는 로고 앞이었으나 관제에서만 생겨 로고·메뉴가 화면마다 밀림 → 관제 전용 버튼은 관제 도구 줄에 (메뉴 자리 고정)
   - 기본 = 닫힘. 열면 0.42초(--ms)에 스르륵 나오고 영상 벽이 그만큼 줄어듦 (.app__body 가로 배치라 자동)
   - 한 번 열어 두면 이 모니터가 기억 (관제실 모드처럼 sc.tree)
   - 목록 = 전체 / 구역(접고 펴기) ▸ 카메라 / ★ 즐겨찾기 — 헤더 [구역 ▾] 고르기와 같은 이름·순서
       카메라 줄 오른쪽 ☆ = 즐겨찾기 켜고 끄기, 누르면 바로 저장 (v88, 설정 › 이름·구역의 ☆와 같은 값)
       구역 이름 누르기 = 그 구역만 보기 (구역 고르기와 같은 동작 live.zone)
       카메라 한 번 = 그 카메라가 있는 화면으로 + 칸 3번 깜빡 (⚠ 알약과 같은 live.goCam)
       카메라 두 번 = 그 카메라 1칸으로 크게
   - 지금 영상 벽에 보이는 카메라 = 파란 바탕 + 왼쪽 파란 줄 (목록과 벽이 늘 맞음)
   - 상태 점·알약 색 = 영상 띠와 같은 빨강(확인 필요)·노랑(조치 중)
   - 휴대폰·폴더블(≤900px)에는 없음: 휴대폰은 이미 모든 카메라를 세로로 보여 줌 (css/wall.css 끝)
   ========================================================= */
SC.camtree = (function () {
  var S = SC.store, U = SC.util;
  var on = !!U.storage.get('sc.tree', false), fold = {}, q = '', last = '', tap = null;
  var IC = '<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="3" y="4" width="18" height="16" rx="2"/><path d="M9 4v16"/><path d="M5.5 8h1.5M5.5 11.5h1.5M5.5 15h1.5"/></svg>';
  var BACK = '<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" aria-hidden="true"><path d="M15 6l-6 6 6 6"/></svg>';
  var CAR = '<svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round" aria-hidden="true"><path d="M6 9l6 6 6-6"/></svg>';
  var STAR = '<span class="ctree__star" aria-label="즐겨찾기">★</span>';

  function L() { return SC.screens.live; }
  function label() { return on ? '카메라 목록 닫기' : '카메라 목록 열기'; }

  /** 관제 도구 줄 맨 앞 스위치 (screens/live.js tools 가 넣음). 좁은 PC(≤1366)는 아이콘만 — 관제실·돌려보기와 같음 */
  function switchHtml() {
    return '<button type="button" class="btn btn--sm gnb__tree' + (on ? ' is-on' : '') + '" data-action="tree.toggle" aria-pressed="' + on + '" aria-controls="ctree" title="' + label() + '">' + IC + '<span class="gnb__treel">목록</span></button>';
  }

  function match(c) { return !q || (c.name + ' ' + S.sel.zoneName(c.zone)).toLowerCase().indexOf(q.toLowerCase()) >= 0; }
  function pill(s) { return s === 'open' ? '<span class="ctree__pill st-open">확인 필요</span>' : s === 'doing' ? '<span class="ctree__pill st-doing">조치 중</span>' : ''; }
  function camRow(c, see) {
    var s = L().camState(c);
    /* 줄 = [카메라 버튼(찾아가기)] + [☆ 버튼(즐겨찾기)] — 버튼 안에 버튼을 넣을 수 없어 나란히 (v88) */
    return '<div class="ctree__row' + (see.indexOf(c.id) >= 0 ? ' is-see' : '') + '">' +
      '<button type="button" class="ctree__cam" data-action="tree.cam" data-cam="' + c.id + '" title="누르면 이 카메라로 · 두 번 누르면 1칸으로 크게">' +
      '<span class="ctree__dot' + (s ? ' st-' + s : '') + '" aria-hidden="true"></span><span class="ctree__nm">' + U.esc(c.name) + '</span>' +
      (s ? pill(s) : c.kind === '이동형' ? '<span class="ctree__kind" title="방향을 움직일 수 있는 카메라">이동형</span>' : '') + '</button>' +
      '<button type="button" class="ctree__fav' + (c.fav ? ' is-on' : '') + '" data-action="tree.fav" data-cam="' + c.id + '" aria-pressed="' + !!c.fav + '" aria-label="' + U.esc(c.name) + (c.fav ? ' 즐겨찾기 빼기' : ' 즐겨찾기에 넣기') + '" title="' + (c.fav ? '즐겨찾기 빼기' : '즐겨찾기에 넣기') + '">' + (c.fav ? '★' : '☆') + '</button></div>';
  }
  function zoneRow(id, name, n, red, st, caret) {
    var cur = st.ui.zone === id, f = fold[id] && !q;
    return '<button type="button" class="ctree__zone' + (cur ? ' is-cur' : '') + (f ? ' is-fold' : '') + (caret ? '' : ' no-car') + '" data-action="tree.zone" data-z="' + U.esc(id) + '"' + (caret ? ' aria-expanded="' + !f + '"' : '') + '>' +
      (caret ? '<span class="ctree__car" data-action="tree.fold" data-z="' + U.esc(id) + '" title="' + (f ? '펼치기' : '접기') + '">' + CAR + '</span>' : '') +
      name + ' <span class="ctree__n">' + n + '</span>' +
      (red ? '<span class="ctree__red" title="확인 필요">' + red + '</span>' : '') + (cur ? '<span class="ctree__flt">보는 중</span>' : '') + '</button>';
  }

  function html(st) {
    var see = L().visible(st).map(function (c) { return c.id; }), open = function (c) { return L().camState(c) === 'open'; };
    var h = zoneRow('all', '전체', st.cameras.length, 0, st, false);
    st.zones.forEach(function (z) {
      var cams = st.cameras.filter(function (c) { return c.zone === z.id; }), list = cams.filter(match);
      if (q && !list.length) return;
      h += zoneRow(z.id, U.esc(z.name), cams.length, cams.filter(open).length, st, true);
      if (!fold[z.id] || q) h += list.map(function (c) { return camRow(c, see); }).join('');
    });
    var favN = st.cameras.filter(function (c) { return c.fav; }).length;
    h += zoneRow('fav', STAR + ' 즐겨찾기', favN, 0, st, false);
    if (!favN) h += '<p class="ctree__hint">카메라 줄 오른쪽 ☆을 누르면 즐겨찾기에 들어갑니다</p>';
    return '<div class="ctree__in">' +
      '<div class="ctree__hd">' + IC + '<b>카메라 목록</b><small>' + st.cameras.length + '대</small><button type="button" class="ctree__x" data-action="tree.toggle" aria-label="카메라 목록 닫기" title="닫기">' + BACK + '</button></div>' +
      '<input class="ctree__q" type="search" data-input="tree.q" placeholder="카메라 이름 찾기" aria-label="카메라 이름 찾기" value="' + U.esc(q) + '">' +
      '<div class="ctree__body">' + h + '</div>' +
      '<div class="ctree__ft"><span><i class="ctree__lg-see"></i>지금 화면에 보이는 카메라</span><span><i class="ctree__lg st-open"></i>확인 필요</span><span><i class="ctree__lg st-doing"></i>조치 중</span></div></div>';
  }

  /** app.js render 마다 불림. 같은 내용이면 손대지 않음 (스크롤·찾기 칸 글자 유지) */
  function render(force) {
    var el = U.$('#ctree'); if (!el) return;
    var st = S.get(), live = st.ui.route.screen === 'live' && !L().mobile(), show = on && live;
    el.classList.toggle('is-on', show);
    if (show) { el.removeAttribute('inert'); el.removeAttribute('aria-hidden'); } else { el.setAttribute('inert', ''); el.setAttribute('aria-hidden', 'true'); }
    if (el.classList.contains('no-anim')) requestAnimationFrame(function () { requestAnimationFrame(function () { el.classList.remove('no-anim'); }); });
    if (!live) return;
    var h = html(st); if (!force && h === last) return; last = h;
    var body = el.querySelector('.ctree__body'), top = body ? body.scrollTop : 0, qi = el.querySelector('.ctree__q'), typing = qi && document.activeElement === qi;
    el.innerHTML = h;
    var nb = el.querySelector('.ctree__body'); if (nb) nb.scrollTop = top;
    if (typing) { var nq = el.querySelector('.ctree__q'); nq.focus(); nq.setSelectionRange(q.length, q.length); }
  }

  SC.actions.register({
    'tree.toggle': function () { on = !on; U.storage.set('sc.tree', on); S.notify(); },
    'tree.fold': function (d, el, ev) { if (ev) ev.stopPropagation(); fold[d.z] = !fold[d.z]; render(true); },
    'tree.zone': function (d, el, ev) { if (ev && ev.target.closest('.ctree__car')) return; SC.actions.run('live.zone', { v: d.z }); },
    'tree.cam': function (d) { clearTimeout(tap); var id = +d.cam; tap = setTimeout(function () { L().goCam(id); }, 220); },   // 두 번 누르기와 구분
    'tree.q': function (d, el) { q = el.value; render(true); },
    /** ☆ 누르기 = 바로 저장 (이름·구역 화면의 ☆와 같은 값). 실패하면 되돌리고 알림 */
    'tree.fav': function (d) {
      var c = S.sel.camera(+d.cam) || S.sel.camera(d.cam); if (!c) return;
      var to = !c.fav; c.fav = to; S.notify();
      SC.api.setFav(c.id, to).then(function () { SC.ui.toast(to ? c.name + '을(를) 즐겨찾기에 넣었습니다.' : c.name + '을(를) 즐겨찾기에서 뺐습니다.'); },
        function () { c.fav = !to; S.notify(); SC.ui.toast('즐겨찾기를 저장하지 못했습니다. 다시 눌러 주세요.'); });
    }
  });
  document.addEventListener('dblclick', function (ev) {
    var el = ev.target.closest && ev.target.closest('.ctree__cam'); if (!el) return;
    clearTimeout(tap); L().goCam(+el.dataset.cam, true);
  });

  return { switchHtml: switchHtml, render: render, isOpen: function () { return on; } };
})();
