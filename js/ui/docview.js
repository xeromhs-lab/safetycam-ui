/* =========================================================
   ui/docview.js — 문서 보기 (휴대폰에서 보고서 A4 를 화면 가득)
   - 휴대폰(≤600px) 보고서 페이지: 목록에서 보고서를 누르거나, 줄인 A4 를 누르면 열림
   - 헤더·탭 바를 가리고 A4 만. 처음은 폭 맞춤
   - 두 손가락 벌리기/모으기 = 문서만 확대·축소 (화면 전체가 커지지 않음), 두 번 탭 = 2배 ↔ 폭 맞춤
   - 위 오른쪽 [－] [폭 맞춤] [＋] (한 손·장갑일 때)
   - 아래 고정 버튼 줄: [닫기] [수정 / 이어서 작성] [인쇄 · PDF]
   - 닫기 = [닫기] · 위 ✕ · Esc · 휴대폰 뒤로 가기
   ========================================================= */
SC.docview = (function () {
  var S = SC.store, U = SC.util;
  var root = null, rid = null;

  var zm = null;   // 확대는 공통 모듈 SC.ui.zoomer (보고서 작성 미리보기와 같음)
  function measure() { if (zm) zm.measure(); }
  function onKey(ev) { if (ev.key === 'Escape' && root) { ev.stopPropagation(); close(); } }
  function onPop() { if (root) close(true); }

  function open(id) {
    var r = S.sel.report(+id); if (!r) return;
    rid = r.id; close(true);
    root = document.createElement('div'); root.className = 'dv'; root.setAttribute('role', 'dialog'); root.setAttribute('aria-label', '문서 보기');
    var t = SC.report.templates[r.templateId], title = r.data.title || t.name;
    root.innerHTML =
      '<div class="dv__top"><button class="dv__x" type="button" data-action="dv.close" aria-label="닫기">✕</button>' +
        '<div class="dv__t"><b>' + U.esc(title) + '</b><small>' + U.esc(r.docNo || t.name) + ' · ' + (r.status === 'done' ? '완성' : '작성 중') + '</small></div>' +
        '<div class="dv__zoom"><button type="button" data-action="dv.zoom" data-d="-1" aria-label="축소">－</button><button type="button" class="dv__pct" data-action="dv.fit" aria-label="폭 맞춤">100%</button><button type="button" data-action="dv.zoom" data-d="1" aria-label="확대">＋</button></div></div>' +
      '<div class="dv__scroll"><div class="dv__box">' + SC.report.paper(r) + '</div></div>' +
      '<div class="dv__hint">두 손가락으로 벌리면 확대 · 두 번 탭하면 2배</div>' +
      '<div class="dv__foot"><button class="btn" type="button" data-action="dv.close">닫기</button><span class="sp"></span>' +
        (r.status === 'draft'
          ? '<button class="btn" type="button" data-action="dv.print">인쇄 · PDF</button><button class="btn btn--pri" type="button" data-action="dv.edit">이어서 작성 →</button>'
          : '<button class="btn" type="button" data-action="dv.edit">수정</button><button class="btn btn--pri" type="button" data-action="dv.print">인쇄 · PDF</button>') + '</div>';
    document.body.appendChild(root);
    document.body.classList.add('is-docview');
    var pct = root.querySelector('.dv__pct');
    zm = SC.ui.zoomer(root.querySelector('.dv__scroll'), root.querySelector('.dv__box'), root.querySelector('.dv__box .paper'), { max: 3, onScale: function (s, fit) { pct.textContent = Math.round(s / fit * 100) + '%'; } });
    addEventListener('keydown', onKey, true);
    try { history.pushState({ dv: 1 }, ''); addEventListener('popstate', onPop); } catch (e) {}
    requestAnimationFrame(measure); setTimeout(function () { if (root && zm && zm.rel() < 1.01) measure(); }, 300);   // 글꼴·사진이 늦게 들어와 높이가 바뀌어도 맞춤
    setTimeout(function () { var h = root && root.querySelector('.dv__hint'); if (h) h.classList.add('is-gone'); }, 2600);
  }
  /** fromBack = 뒤로 가기로 닫힘 (기록을 또 지우지 않음) */
  function close(fromBack) {
    if (!root) return;
    removeEventListener('keydown', onKey, true); removeEventListener('popstate', onPop);
    root.remove(); root = null; zm = null; document.body.classList.remove('is-docview');
    if (!fromBack) try { if (history.state && history.state.dv) history.back(); } catch (e) {}
  }

  SC.actions.register({
    'dv.close': function () { close(); },
    'dv.zoom': function (d) { if (zm) zm.zoom(+d.d); },
    'dv.fit': function () { if (zm) zm.fitNow(); },
    'dv.print': function () { SC.report.print(S.sel.report(rid)); },
    'dv.edit': function () { var id = rid; close(); SC.actions.run('report.edit', { id: String(id) }); },
    /** 보고서 페이지에서 문서 보기 열기 */
    'rep.view': function (d) { open(d.id); }
  });
  addEventListener('resize', function () { if (root) measure(); });

  return { open: open, close: close, isOpen: function () { return !!root; } };
})();
