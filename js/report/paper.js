/* =========================================================
   report/paper.js — 양식 정의 + 데이터 → A4 문서 HTML
   화면 미리보기, 보고서 목록, 인쇄·PDF가 모두 이 함수 하나를 씁니다.
   서버 PDF: 같은 HTML을 헤드리스 브라우저로 인쇄하면 화면과 똑같이 나옵니다.
   ========================================================= */
(function () {
  var S = SC.store, U = SC.util, UI = SC.ui, R = SC.report;
  var EMPTY = '<span class="empty-v">—</span>';

  /* ---------- 선택지 풀기 ---------- */
  function options(f) {
    var st = S.get();
    if (f.options === 'users') return SC.directory.members({ activeOnly: true }).map(function (u) { return [u.id, u.name + ' (' + u.org + ' · ' + u.role + ')']; });
    if (f.options === 'eventTypes') return Object.keys(st.eventTypes).map(function (k) { return [k, st.eventTypes[k]]; });
    if (f.options === 'orgs') return SC.directory.companyNames(['prime', 'sub']).map(function (k) { return [k, k]; });
    return (f.options || []).map(function (x) { return [x, x]; });
  }
  R.options = options;
  function label(f, v) { var o = options(f).filter(function (x) { return x[0] === v; })[0]; return o ? o[1] : v; }

  /* ---------- 사진 ---------- */
  function photoHtml(p, cap) {
    var inner;
    if (!p) inner = '<em>사진 없음</em>';
    else if (p.kind === 'pending') inner = '<em>현장 사진 기다리는 중…</em>';
    else {
      var e = S.sel.event(p.eventId), c = S.sel.camera(e.cameraId);
      if (p.kind === 'snapshot') {
        var b = e.box.slice(); b[0] += (p.frame || 0) * 2;  // 프레임 바꾸면 박스가 살짝 움직이는 흉내
        inner = UI.scene(c) + UI.det(b, '');
      } else {
        inner = (p.url ? '<img class="pimg__real" src="' + U.esc(p.url) + '" alt="">' : UI.scene(Object.assign({}, c, { tone: '#2D3A2E' }))) +
          '<em style="background:rgba(20,135,75,.25);color:#fff;font-weight:800">조치 후 · ' + (p.kind === 'request' ? '현장에서 받은 사진' : '올린 사진') + '</em>';
      }
    }
    return '<div class="pimg">' + inner + '</div><div class="pcap">' + U.esc(cap) + (p && p.kind === 'snapshot' ? ' (' + (p.frame ? (p.frame > 0 ? '+' : '') + p.frame * 5 + '초' : '감지 순간') + ')' : '') + '</div>';
  }

  /* ---------- 칸 하나의 값 ---------- */
  function value(f, data, rep) {
    var v = data[f.key];
    switch (f.type) {
      case 'select': return v ? U.esc(label(f, v)) : EMPTY;
      case 'radio': return '<span class="chkl">' + options(f).map(function (o) { return '<span>' + (v === o[0] ? '●' : '○') + ' ' + U.esc(o[1]) + '</span>'; }).join('') + '</span>';
      case 'checks': return '<span class="chkl">' + options(f).map(function (o) { return '<span>' + ((v || []).indexOf(o[0]) >= 0 ? '☑' : '☐') + ' ' + U.esc(o[1]) + '</span>'; }).join('') + '</span>';
      case 'textarea': return v ? '<div class="pre">' + U.esc(v) + '</div>' : '<div class="pre">' + EMPTY + '</div>';
      case 'risk':
        var g = v ? R.RISK.grade(v.l, v.s) : null;
        return g ? R.RISK.L_NAME + ' <b>' + v.l + '</b> × ' + R.RISK.S_NAME + ' <b>' + v.s + '</b> = <b>' + g.v + '</b> &nbsp;<span style="background:' + g.color + ';color:' + g.ink + ';padding:1px 8px;font-weight:900">' + g.label + '</span> &nbsp;' + U.esc(g.todo) : EMPTY;
      case 'computed': return computed(f.calc, data, rep);
      case 'findings': return anFindings(data);
      default: return v ? U.esc(v) : EMPTY;
    }
  }

  /* ---------- v100 기간 분석 보고서 칸 (data._an = 작성 시점에 굳힌 분석) ---------- */
  function anText(f, an) { return f.text != null ? U.esc(f.text) : (an.aiMode ? f.ai : f.rule); }   // 문장은 코드가 만든 HTML(계산값 밑줄) · 사람이 고친 글은 글자 그대로
  function anFindings(data) {
    var an = data._an; if (!an) return EMPTY;
    var on = an.findings.filter(function (f) { return f.on; });
    if (!on.length) return '<div class="pre">이 기간에는 평소와 크게 다른 점이 없었습니다.</div>';
    return on.map(function (f, i) {
      return '<div class="anp"><div class="anp__t">3-' + (i + 1) + '. ' + f.title + ' <span class="anp__k">' + U.esc(f.tag) + '</span></div><div class="anp__b"><div><div>' + anText(f, an) + '</div>' +
        '<div class="anp__rec"><b>권고</b> ' + U.esc(f.rec) + '</div></div>' + (f.spark || '') + '</div></div>';
    }).join('') + '<div class="anp__note">' + (an.aiMode ? '해석 문장: AI가 다듬음 (숫자는 계산값과 대조함)' : '해석 문장: 정해진 규칙으로 작성') + ' · 밑줄 숫자 = 감지 기록에서 계산한 값</div>';
  }
  function anComputed(kind, an) {
    if (!an) return EMPTY; var k = an.kpi;
    if (kind === 'anKpi') {
      var d = k.n - k.prev;
      return '<span class="chkl"><span>감지(오탐 뺌) <b>' + k.n + '</b>건</span><span>' + U.esc(k.prevName) + ' <b>' + k.prev + '</b>건' + (k.prev ? ' (' + (d > 0 ? '+' : '') + d + ')' : '') + '</span><span>오탐 <b>' + k.fls + '</b>건</span><span>평균 확인 <b>' + k.ack + '</b>분</span>' + (an.open ? '<span>남은 미조치 <b>' + an.open + '</b>건</span>' : '') + '</span>';
    }
    if (kind === 'anTables') {
      var t1 = '<table class="pt auto" style="margin:0 0 2mm"><tr><th style="width:auto">유형</th><th style="width:auto">건수</th><th style="width:auto">비중</th><th style="width:auto">평소 대비</th></tr>' +
        an.types.map(function (x) { return '<tr><td>' + U.esc(x.name) + '</td><td class="c">' + x.n + '건</td><td class="c">' + x.share + '%</td><td class="c">' + (x.vs == null ? '-' : (x.vs > 0 ? '+' : '') + x.vs + '%') + '</td></tr>'; }).join('') + '</table>';
      var t2 = an.cams.length ? '<table class="pt auto" style="margin:0"><tr><th style="width:auto">카메라</th><th style="width:auto">구역</th><th style="width:auto">건수</th><th style="width:auto">가장 많은 유형</th></tr>' +
        an.cams.map(function (x) { return '<tr><td>' + U.esc(x.name) + '</td><td>' + U.esc(x.zone) + '</td><td class="c">' + x.n + '건</td><td>' + U.esc(x.top) + '</td></tr>'; }).join('') + '</table>' : '';
      return t1 + t2;
    }
    if (kind === 'anBasis') return '<div class="pre" style="font-size:8.5pt">모든 숫자는 감지 기록에서 코드가 계산한 값입니다. "평소" = 직전 ' + SC.insights.per(an.K, an.unit) + ' 평균' + (an.run ? '(진행 중인 기간은 지난 날 비율만큼 줄여 비교)' : '') + '. 발견은 우연일 확률 5% 미만이고, 이번에 함께 살핀 ' + an.m + '개 항목만큼 기준을 높여 고른 것입니다. 같은 기록이면 언제나 같은 결과가 나옵니다.</div>';
    return EMPTY;
  }

  /* ---------- 계산 칸 (일일 보고서) ---------- */
  function computed(kind, data) {
    if (/^an/.test(kind)) return anComputed(kind, data._an);
    var ids = data._dayEventIds || [];
    var evs = ids.map(S.sel.event).filter(Boolean);
    if (kind === 'kpi') {
      var cnt = function (f) { return evs.filter(f).length; };
      return '<span class="chkl"><span>총 감지 <b>' + evs.length + '</b>건</span><span>완료 <b>' + cnt(function (e) { return e.status === 'done'; }) + '</b></span><span>조치 중 <b>' + cnt(function (e) { return e.status === 'doing'; }) + '</b></span><span>미조치 <b>' + cnt(function (e) { return e.status === 'open'; }) + '</b></span><span>오탐 <b>' + cnt(function (e) { return e.status === 'false'; }) + '</b></span></span>';
    }
    if (kind === 'eventList') {
      if (!evs.length) return EMPTY;
      return '<table class="pt auto" style="margin:0"><tr><th style="width:auto">시각</th><th style="width:auto">유형</th><th style="width:auto">위치</th><th style="width:auto">처리</th><th style="width:auto">담당</th></tr>' +
        evs.map(function (e) { var c = S.sel.camera(e.cameraId), u = e.assigneeId ? S.sel.user(e.assigneeId).name : '-';
          return '<tr><td class="c">' + e.time + '</td><td>' + S.sel.typeName(e.type) + '</td><td>' + U.esc(S.sel.zoneName(c.zone)) + ' ' + U.esc(c.name) + '</td><td>' + UI.STATUS[e.status].label + (e.actions ? ' · ' + U.esc(e.actions.join(', ')) : e.falseReason ? ' · ' + U.esc(e.falseReason) : '') + '</td><td>' + U.esc(u) + '</td></tr>'; }).join('') + '</table>';
    }
    return EMPTY;
  }

  /* ---------- 결재란 ----------
     출력해서 손으로 서명하는 칸: 위 = 직위(단계), 가운데 = 빈 서명 자리, 아래 = 이름.
     전자 서명은 안전톡 연동 때 (그때 이 칸에 서명 이미지·시각을 넣으면 됨) */
  function signBox(rep, line) {
    return '<table class="paper__sign"><tr><td class="vt" rowspan="3">결재</td>' + line.map(function (l) { return '<th>' + U.esc(l.role) + (l.external ? '<br><small>(외부)</small>' : '') + '</th>'; }).join('') + '</tr><tr>' +
      line.map(function () { return '<td class="paper__signsp"></td>'; }).join('') + '</tr><tr>' +
      line.map(function (l) { var u = S.sel.user(l.userId); return '<td class="paper__signnm">' + U.esc(u ? u.name : '') + '</td>'; }).join('') + '</tr></table>';
  }


  /* ---------- 표 줄 만들기 ---------- */
  function rows(sec, data, rep) {
    var h = '<tr><td class="sect" colspan="4">' + U.esc(sec.title) + '</td></tr>', i = 0, fs = sec.fields;
    while (i < fs.length) {
      var f = fs[i], n = fs[i + 1];
      if (f.type === 'photo' && n && n.type === 'photo') {
        h += '<tr><td colspan="2" style="padding:4px">' + photoHtml(data[f.key], f.label) + '</td><td colspan="2" style="padding:4px">' + photoHtml(data[n.key], n.label) + '</td></tr>'; i += 2; continue;
      }
      if (f.type === 'photo') { h += '<tr><td colspan="4" style="padding:4px">' + photoHtml(data[f.key], f.label) + '</td></tr>'; i++; continue; }
      if (f.wide) { h += '<tr><td colspan="4">' + value(f, data, rep) + '</td></tr>'; i++; continue; }   // v100 칸 이름 없이 한 줄 전체 (분석 보고서 발견·표)
      if (f.span === 1 && n && n.span === 1 && n.type !== 'photo') {
        h += '<tr><th>' + U.esc(f.label) + '</th><td>' + value(f, data, rep) + '</td><th>' + U.esc(n.label) + '</th><td>' + value(n, data, rep) + '</td></tr>'; i += 2; continue;
      }
      h += '<tr><th>' + U.esc(f.label) + '</th><td colspan="3">' + value(f, data, rep) + '</td></tr>'; i++;
    }
    return h;
  }

  /** 보고서 객체 → A4 HTML. rep = { templateId, data, status, approvalLine, docNo, … } */
  R.paper = function (rep) {
    var t = R.templates[rep.templateId], data = rep.data || {}, st = S.get();
    var line = rep.approvalLine || R.defaultLine(rep.templateId, data, rep.eventIds).line;
    return '<div class="paper">' +
      '<div class="paper__head"><div class="paper__title"' + (t.approvalTitle.replace(/\s/g, '').length > 12 ? ' style="letter-spacing:.04em;font-size:16pt"' : '') + '>' + t.approvalTitle + '</div>' + signBox(rep, line) + '</div>' +
      '<div class="paper__no"><span>문서번호 : ' + U.esc(rep.docNo || '(저장하면 생성)') + '</span><span>현장 : ' + U.esc(st.site.name) + '</span></div>' +
      '<table class="pt"><colgroup><col style="width:15%"><col style="width:35%"><col style="width:15%"><col style="width:35%"></colgroup>' + t.sections.map(function (s) { return rows(s, data, rep); }).join('') + '</table>' +
      (t.notice ? '<div style="margin-top:3mm;border:1px solid #000;padding:2mm 3mm;font-size:8.5pt">※ ' + U.esc(t.notice) + '</div>' : '') +
      '<div class="paper__foot"><span class="paper__brand">' + SC.brand.logo(18) + '<span>AI CCTV · 감지 기록 기반 자동 작성</span></span><span>작성일 ' + U.esc(rep.createdAt || st.today) + '</span></div>' +
    '</div>';
  };

  /** 인쇄 · PDF 저장 (브라우저 인쇄 창 → "PDF로 저장") */
  R.print = function (rep) {
    var box = document.createElement('div'); box.className = 'print-root'; box.style.display = 'none';
    box.innerHTML = R.paper(rep); document.body.appendChild(box);
    setTimeout(function () { window.print(); document.body.removeChild(box); }, 50);
  };
})();
