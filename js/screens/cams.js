/* =========================================================
   screens/cams.js — 카메라  (#/cams/detail · #/cams/names)

   시나리오
   ① "이 카메라가 무엇을 감지하나" — 카메라별 설정: 왼쪽 목록에서 고르기 → 8가지 위험 유형 켜고 끄기 + [설정] 아래로 서랍
      (감지 구역 그리기·유형 추가는 없음 — 화면 전체에서 8가지 유형 고정)
   ② "현장에서 부르는 이름으로"    — 이름·구역 정리: 이름 · 구역(추가·삭제) · 설치 위치 · 즐겨찾기 · 보이는 순서 → [저장]
   (카메라 연결 상태 관리는 두지 않음 — 2026-10 결정)
   ========================================================= */
SC.screens.cams = (function () {
  var S = SC.store, U = SC.util, UI = SC.ui;
  var WHEN = [['always', '항상'], ['work', '작업 시간'], ['custom', '직접 정하기']];
  var EVERY = [[10, '10초'], [30, '30초'], [60, '1분']];
  var open = null;   // 열린 [설정] 서랍 { cam, type, d(초안), at }
  function whenText(r, st) { return r.when === 'work' ? '작업 시간(' + st.site.workHours.replace(/\s/g, '') + ')' : r.when === 'custom' ? (r.from || '--:--') + '~' + (r.to || '--:--') : '항상'; }
  function ruleLine(r, st) { return whenText(r, st) + ' · ' + (r.every >= 60 ? '1분' : r.every + '초') + '마다 확인'; }

  function rulesPane(st) {
    var c = S.sel.camera(st.ui.camId) || st.cameras[0], rules = S.sel.rulesOf(c.id);
    return '<div class="camx">' + camList(st, c) + '<div class="camx__main">' +
      '<div class="camx__head"><div><h2 class="h2">' + U.esc(c.name) + '</h2><div class="muted">' + U.esc(S.sel.zoneName(c.zone)) + (c.location ? ' · ' + U.esc(c.location) : ' · 설치 위치 미입력') + (c.ptz ? ' · PTZ 지원' : '') + '</div></div>' +
        '</div>' +   /* 이름·구역은 위 칩, 관제 보기는 관제 메뉴 (v74 버튼 2개 뺌) */
      '<div class="rulegrid"><div class="card card--pad">' +
        /* 감지 구역 그리기는 넣지 않음 (2026-10 결정) — 카메라 화면 전체에서 감지 */
        '<div style="display:flex;align-items:center;gap:8px;margin-bottom:10px"><b class="h3">지금 화면</b><span class="sp"></span><span class="muted" style="font-size:.86em">화면 전체에서 감지합니다</span></div>' +
        '<div class="zonebox">' + UI.scene(c) + '</div>' +
        (c.ptz ? '<div style="margin-top:10px"><button class="btn btn--sm" type="button" data-action="ui.toast" data-msg="카메라 방향·확대를 조정합니다. (PTZ)">카메라 방향 조정</button></div>' : '') + '</div>' +
      '<div><div style="display:flex;align-items:center;margin-bottom:10px"><b class="h3" data-hint="rules">이 카메라가 감지할 위험</b><span class="sp"></span><span class="muted" style="font-size:.86em">8가지 · 켜고 끄기는 바로 적용</span></div>' +
        '<div class="rules' + (open && open.cam === c.id ? ' is-locked' : '') + '">' + rules.map(function (r) { return ruleRow(c, r, st); }).join('') + '</div>' +
        '<div class="boxrow" style="margin-top:12px"><span><b>반복 감지 묶음</b><br><span class="muted" style="font-size:.9em">미착용·사다리·침입·차량은 같은 카메라에서 이 시간 안에 또 나오면 한 줄로 묶어 ×횟수로 보여 줍니다</span></span>' +
          '<select class="inp" style="width:auto" data-change="set.groupWin" aria-label="묶음 시간">' + [10, 30, 60, 120].map(function (m) { return '<option value="' + m + '"' + (st.grouping.windowMin === m ? ' selected' : '') + '>' + m + '분</option>'; }).join('') + '</select></div>' +
        '<div class="boxrow" style="margin-top:8px"><span><b>같은 규칙을 다른 카메라에도</b><br><span class="muted" style="font-size:.9em">' + U.esc(S.sel.zoneName(c.zone)) + ' 카메라에 한 번에 적용</span></span><button class="btn btn--sm" type="button" data-action="ui.toast" data-msg="규칙 복사: 적용할 카메라를 고릅니다.">복사하기</button></div></div></div></div></div>';
  }

  /** 위험 유형 한 줄: 이름 · 지금 설정 요약 · [설정 ▾] · 켜기. [설정]을 누르면 그 줄 아래로 서랍이 내려옴 */
  function ruleRow(c, r, st) {
    var isOpen = open && open.cam === c.id && open.type === r.type;
    return '<div class="rule' + (r.on ? '' : ' is-off') + (isOpen ? ' is-open' : '') + '" data-flip="rl' + r.type + '">' +
      '<div class="rule__row"><div class="rule__tx"><b>' + S.sel.typeName(r.type) + '</b><span>' + (r.on ? U.esc(ruleLine(r, st)) : '꺼짐 — 이 카메라에서 감지하지 않음') + '</span></div>' +
        '<button class="btn btn--sm' + (isOpen ? ' is-on' : '') + '" type="button" data-action="rule.open" data-cam="' + c.id + '" data-type="' + r.type + '" aria-expanded="' + !!isOpen + '">설정 <span class="rule__car">' + (isOpen ? '▴' : '▾') + '</span></button>' +
        '<button class="sw' + (r.on ? ' is-on' : '') + '" type="button" data-action="set.rule" data-cam="' + c.id + '" data-type="' + r.type + '" aria-label="' + S.sel.typeName(r.type) + ' 켜기/끄기" aria-pressed="' + r.on + '"></button></div>' +
      (isOpen ? ruleDrawer(c, r, st) : '') + '</div>';
  }
  function seg(name, list, v) {
    return '<div class="seg" role="group">' + list.map(function (o) { return '<button type="button" class="' + (String(v) === String(o[0]) ? 'is-on' : '') + '" data-action="rule.set" data-k="' + name + '" data-v="' + o[0] + '">' + o[1] + '</button>'; }).join('') + '</div>';
  }
  function ruleDrawer(c, r, st) {
    var d = open.d, err = open.err;
    return '<div class="rule__drawer flip-grow">' +
      '<div class="rule__f"><span class="rule__l">감지 시간</span>' + seg('when', WHEN, d.when) +
        (d.when === 'work' ? '<span class="muted">' + U.esc(st.site.workHours) + ' (설정 › 현장 정보)</span>' : '') +
        (d.when === 'custom' ? '<span class="rule__time' + (err ? ' req-box' + UI.shake(open.errAt) : '') + '"><input class="inp' + (err ? ' is-err' : '') + '" type="time" value="' + U.esc(d.from || '') + '" data-input="rule.time" data-k="from" aria-label="시작"> ~ <input class="inp' + (err ? ' is-err' : '') + '" type="time" value="' + U.esc(d.to || '') + '" data-input="rule.time" data-k="to" aria-label="끝">' + (err ? '<span class="req-msg">시작·끝 시각을 넣어 주세요</span>' : '') + '</span>' : '') + '</div>' +
      '<div class="rule__f"><span class="rule__l">확인 주기</span>' + seg('every', EVERY, d.every) + '<span class="muted">짧을수록 빨리 알지만 서버 부담이 커짐</span></div>' +
      '<div class="rule__foot"><span class="sp"></span><button class="btn" type="button" data-action="rule.close">취소</button><button class="btn btn--pri" type="button" data-action="rule.save">저장</button></div></div>';
  }

  /** 왼쪽: 구역별 카메라 목록 (상태 점 · 오늘 진행 중 감지 수) */
  function camList(st, cur) {
    return '<nav class="camx__list" aria-label="카메라 목록">' + st.zones.map(function (z) {
      var list = st.cameras.filter(function (c) { return c.zone === z.id; });
      if (!list.length) return '';
      return '<div class="camx__zone">' + U.esc(z.name) + ' <span class="muted">' + list.length + '대</span></div>' + list.map(function (c) {
        var n = S.sel.liveOfCamera(c.id).length, open = S.sel.liveOfCamera(c.id).some(function (e) { return e.status === 'open'; });
        return '<button type="button" class="camx__it' + (c.id === cur.id ? ' is-on' : '') + '" data-action="cam.pick" data-cam="' + c.id + '"' + (c.id === cur.id ? ' aria-current="true"' : '') + '>' +
          '<span class="camx__th">' + UI.scene(c) + '</span>' +
          '<span class="camx__nm"><b>' + U.esc(c.name) + (c.fav ? ' ★' : '') + '</b><small>' + U.esc(c.location || (c.ptz ? 'PTZ 지원' : '설치 위치 미입력')) + '</small></span>' +
          (n ? '<span class="camx__n' + (open ? ' is-open' : ' is-doing') + '" title="진행 중 감지">' + n + '</span>' : '') + '</button>';
      }).join('');
    }).join('') + '</nav>';
  }

  /* ---------- 카메라·구역 ----------
     현장 사람들이 부르는 이름으로: 카메라 이름 · 구역 · 설치 위치 · 즐겨찾기 · 보이는 순서.
     관제 화면·처리 화면·보고서·알림 문자에 그대로 쓰임. 바꾼 뒤 오른쪽 아래 [저장] (PUT cameras, zones)  */
  var camDraft = null;
  function draftNow(st) {
    return camDraft || (camDraft = { zones: U.clone(st.zones), cams: st.cameras.map(function (c) { return { id: c.id, name: c.name, zone: c.zone, location: c.location || '', fav: !!c.fav }; }), errs: [] });
  }
  function D() { return draftNow(S.get()); }   // 동작에서 초안 꺼내기 (저장 직후 등 비어 있으면 새로)
  function camsDirty(st) {
    if (!camDraft) return false;
    var now = { zones: st.zones, cams: st.cameras.map(function (c) { return { id: c.id, name: c.name, zone: c.zone, location: c.location || '', fav: !!c.fav }; }) };
    return JSON.stringify(now) !== JSON.stringify({ zones: camDraft.zones, cams: camDraft.cams });
  }
  function camsPane(st) {
    var d = draftNow(st), dirty = camsDirty(st);
    var used = function (zid) { return d.cams.filter(function (c) { return c.zone === zid; }).length; };
    var zoneOpts = d.zones.map(function (z) { return [z.id, z.name || z.id]; });
    return '<div class="camset">' +
      '<div class="card card--pad"><div class="camset__h"><b class="h3">구역</b><span class="muted">관제 헤더의 구역 버튼·위험기록 필터에 이 이름이 나옵니다</span></div>' +
        '<div class="zlist">' + d.zones.map(function (z, i) {
          var n = used(z.id);
          var bad = d.zoneErr === z.id;
          return '<div class="zrow' + (bad ? ' req-box' + UI.shake(d.zoneErrAt) : '') + '"><input class="inp" value="' + U.esc(z.name) + '" aria-label="구역 이름" data-input="set.zoneName" data-change="set.redraw" data-i="' + i + '" placeholder="예: A동 골조">' +
            '<span class="muted zrow__n">카메라 ' + n + '대</span>' +
            (d.zones.length > 1 ? '<button type="button" class="btn btn--sm btn--del" data-action="set.zoneDel" data-i="' + i + '" aria-label="' + U.esc(z.name) + ' 삭제">삭제</button>' : '') +
            (bad ? '<span class="req-msg">카메라 ' + n + '대를 다른 구역으로 옮긴 뒤 삭제할 수 있어요 (아래 표의 구역 칸)</span>' : '') + '</div>';
        }).join('') +
        '<button type="button" class="btn btn--sm" data-action="set.zoneAdd">+ 구역 추가</button></div></div>' +
      '<div class="card"><div class="camset__h" style="padding:14px 16px 6px"><b class="h3">카메라 ' + d.cams.length + '대</b><span class="muted">순서 = 관제 영상 벽에 보이는 순서 (자리는 고정 — 감지가 와도 칸이 움직이지 않음)</span></div>' +
        '<div class="tblw"><table class="tbl camtbl' + (d.errs.length ? ' errs-shake' + (Date.now() % 2) : '') + '"><thead><tr><th>순서</th><th></th><th>이름 <span class="req-tag">필수</span></th><th>구역</th><th>설치 위치</th><th>즐겨찾기</th></tr></thead><tbody>' +
        d.cams.map(function (c, i) {
          var cam = S.sel.camera(c.id), err = d.errs.indexOf(c.id) >= 0 ? ' is-err' : '';
          return '<tr><td class="camtbl__ord"><button type="button" class="btn btn--sm btn--ghost" data-action="set.camMove" data-i="' + i + '" data-dir="-1"' + (i ? '' : ' disabled') + ' aria-label="위로">▲</button>' +
              '<button type="button" class="btn btn--sm btn--ghost" data-action="set.camMove" data-i="' + i + '" data-dir="1"' + (i < d.cams.length - 1 ? '' : ' disabled') + ' aria-label="아래로">▼</button></td>' +
            '<td><div class="camtbl__thumb">' + UI.scene(cam) + '</div></td>' +
            '<td><input class="inp' + err + '" value="' + U.esc(c.name) + '" aria-label="카메라 이름" data-input="set.camField" data-change="set.redraw" data-i="' + i + '" data-k="name" placeholder="예: 2층 계단 입구"></td>' +
            '<td><select class="inp" aria-label="구역" data-change="set.camField" data-i="' + i + '" data-k="zone">' + zoneOpts.map(function (o) { return '<option value="' + U.esc(o[0]) + '"' + (o[0] === c.zone ? ' selected' : '') + '>' + U.esc(o[1]) + '</option>'; }).join('') + '</select></td>' +
            '<td><input class="inp" value="' + U.esc(c.location) + '" aria-label="설치 위치" data-input="set.camField" data-change="set.redraw" data-i="' + i + '" data-k="location" placeholder="예: 자재 야적장 북쪽 기둥"></td>' +
            '<td><button type="button" class="camtbl__fav' + (c.fav ? ' is-on' : '') + '" data-action="set.camFav" data-i="' + i + '" aria-pressed="' + c.fav + '" aria-label="즐겨찾기">' + (c.fav ? '★' : '☆') + '</button></td></tr>';
        }).join('') + '</tbody></table></div></div>' +
      '<div class="actbar"><span class="actbar__msg' + (dirty ? ' is-dirty' : '') + '">' + (dirty ? '● 바꾼 내용이 있습니다' : '저장됨') + '</span>' +
        '<button class="btn btn--lg" type="button" data-action="set.camsCancel"' + (dirty ? '' : ' disabled') + '>되돌리기</button>' +
        '<button class="btn btn--lg btn--pri" type="button" data-action="set.camsSave"' + (dirty ? '' : ' disabled') + '>저장</button></div>' +
    '</div>';
  }

  function render(root) {
    var st = S.get(), sub = st.ui.route.sub || 'detail';
    var pane = { detail: rulesPane, names: camsPane }[sub] || rulesPane;
    root.innerHTML = UI.setPage(st, 'cams/' + (sub === 'names' ? 'names' : 'detail'), pane(st));   // 설정 틀 공통 (v73) — 예전 카메라 페이지의 위 탭은 왼쪽 목록으로
  }

  function ruleDirty() {
    if (!open) return false; var r = S.sel.rulesOf(open.cam).filter(function (x) { return x.type === open.type; })[0] || {}, v = open.d;
    return v.when !== r.when || (v.from || '') !== (r.from || '') || (v.to || '') !== (r.to || '') || +v.every !== +r.every;
  }
  SC.actions.register({
    /* 카메라·구역 (값은 초안에만 → [저장] 때 api.saveCameras) */
    'set.zoneName': function (d, el) { D().zones[+d.i].name = el.value; },
    'set.redraw': function () { S.notify(); },
    'set.zoneAdd': function () {
      var used = D().zones.map(function (z) { return z.id; }), id = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ'.split('').filter(function (c) { return used.indexOf(c) < 0; })[0] || ('Z' + used.length);
      D().zones.push({ id: id, name: id + '구역' }); S.notify();
      setTimeout(function () { var l = U.$$('.zrow .inp'); if (l.length) { l[l.length - 1].focus(); l[l.length - 1].select(); } }, 0);
    },
    /** 구역 삭제 — 카메라가 남아 있으면 막고 안내(규칙 D). 지운 것도 [되돌리기] 전까지는 초안 */
    'set.zoneDel': function (d) {
      var z = D().zones[+d.i], n = D().cams.filter(function (c) { return c.zone === z.id; }).length;
      if (n) { D().zoneErr = z.id; D().zoneErrAt = Date.now(); S.notify(); return; }
      D().zones.splice(+d.i, 1); D().zoneErr = null; S.notify();
    },
    'set.camField': function (d, el) { D().cams[+d.i][d.k] = el.value; if (d.k === 'zone') D().zoneErr = null; if (d.k === 'name') D().errs = D().errs.filter(function (x) { return x !== D().cams[+d.i].id; }); if (d.k === 'zone') S.notify(); },
    'set.camFav': function (d) { var c = D().cams[+d.i]; c.fav = !c.fav; S.notify(); },
    'set.camMove': function (d) { var a = D().cams, i = +d.i, j = i + +d.dir; if (j < 0 || j >= a.length) return; var t = a[i]; a[i] = a[j]; a[j] = t; S.notify(); },
    'set.camsCancel': function () { camDraft = null; S.notify(); },
    'set.camsSave': function () {
      var empty = D().cams.filter(function (c) { return !c.name.trim(); }).map(function (c) { return c.id; });
      var noZone = D().zones.filter(function (z) { return !z.name.trim(); });
      if (empty.length || noZone.length) {   /* 규칙 D: 막고 흔들고 첫 빈 칸으로 */
        D().errs = empty; S.notify(); SC.ui.toast(empty.length ? '이름이 빈 카메라 ' + empty.length + '대가 있습니다.' : '이름이 빈 구역이 있습니다.');
        UI.toErr('#screen-cams');
        return;
      }
      SC.api.saveCameras(U.clone(camDraft)).then(function () { camDraft = null; var st = S.get(); if (st.ui.zone !== 'all' && st.ui.zone !== 'fav' && !st.zones.some(function (z) { return z.id === st.ui.zone; })) st.ui.zone = 'all'; SC.ui.toast('카메라 이름·구역을 저장했습니다. 관제 화면에 바로 적용됩니다.'); });
    },
    'set.groupWin': function (d, el) { S.get().grouping.windowMin = +el.value; S.notify(); SC.ui.toast('묶음 기준을 ' + el.value + '분으로 바꿨습니다.'); },
    'set.rule': function (d) { SC.api.toggleRule(+d.cam, d.type).then(function (r) { SC.ui.toast(S.sel.typeName(r.type) + ' 감지를 ' + (r.on ? '켰습니다.' : '껐습니다.')); }); },
    /* [설정] 서랍: 같은 줄을 다시 누르면 닫힘. 값은 초안에만 → [저장] 때 api.saveRule */
    'rule.open': function (d) {
      if (open && !(open.cam === +d.cam && open.type === d.type) && ruleDirty()) {   // 다른 줄을 열려는데 고치던 게 있으면 먼저 묻기
        UI.confirm({ title: '수정한 내용을 버릴까요?', msg: '열려 있던 감지 설정을 바꾼 것이 저장되지 않습니다.', cancel: '계속 수정', ok: '버리기', danger: true }).then(function (y) { if (y) { open = null; SC.actions.run('rule.open', d); } });
        return;
      }
      /* v61: 펼치면 아래 줄이 밀려 내려가고, 닫으면 올라옴 (SC.ui.flip — 보고서 목록과 같은 움직임) */
      if (open && open.cam === +d.cam && open.type === d.type) { UI.flip('.rules', function () { open = null; S.notify(); }); return; }
      var r = S.sel.rulesOf(+d.cam).filter(function (x) { return x.type === d.type; })[0];
      UI.flip('.rules', function () { open = { cam: +d.cam, type: d.type, d: { when: r.when, from: r.from || '', to: r.to || '', every: r.every }, at: Date.now() }; S.notify(); });
    },
    'rule.set': function (d) { if (!open) return; open.d[d.k] = d.k === 'every' ? +d.v : d.v; open.err = false; S.notify(); },
    'rule.time': function (d, el) { if (!open) return; open.d[d.k] = el.value; el.classList.remove('is-err'); },
    'rule.close': function () {
      var go = function () { UI.flip('.rules', function () { open = null; S.notify(); }); };
      if (!ruleDirty()) { go(); return; }
      UI.confirm({ title: '수정한 내용을 버릴까요?', msg: '이 위험의 감지 설정을 바꾼 것이 저장되지 않습니다.', cancel: '계속 수정', ok: '버리기', danger: true }).then(function (y) { if (y) go(); });
    },
    'rule.save': function () {
      if (!open) return; var v = open.d;
      if (!ruleDirty()) { UI.flip('.rules', function () { open = null; S.notify(); }); return; }   // 바꾼 게 없으면 서버에 보내지 않고 닫음
      if (v.when === 'custom' && (!v.from || !v.to)) { open.err = true; open.errAt = Date.now(); S.notify(); UI.toErr('.rules'); return; }   /* 규칙 D */
      var o = open; SC.api.saveRule(o.cam, o.type, v).then(function () { UI.flip('.rules', function () { open = null; S.notify(); }); UI.flash('.rule[data-flip="rl' + o.type + '"]'); SC.ui.toast(S.sel.typeName(o.type) + ' 설정을 저장했습니다.'); });
    },
    'cam.pick': function (d) { open = null; S.ui({ camId: +d.cam }, !!d.go); if (d.go) SC.router.go('cams/detail'); },
    /** 관제로 가서 그 카메라를 1칸으로 (경보 팝업 [영상 보기]에서 씀) */
    'cam.live': function (d) {
      if (SC.dock.isOpen() && !SC.dock.close(true)) return;
      var st = S.get(), list = st.cameras, i = list.findIndex(function (c) { return c.id === +d.cam; });
      S.ui({ zone: 'all', layout: 1, page: i, prevLayout: st.ui.layout === 1 ? 4 : st.ui.layout }, true); SC.router.go('live');
    }
  });

  return { render: render };
})();
