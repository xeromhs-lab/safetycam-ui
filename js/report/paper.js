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

  /* ---------- v100 · v102 기간 분석 보고서 칸 (data._an = 작성 시점에 굳힌 분석) ---------- */
  function anText(f, an) { return f.text != null ? U.esc(f.text) : (an.aiMode ? f.ai : f.rule); }   // 문장은 코드가 만든 HTML(계산값 밑줄) · 사람이 고친 글은 글자 그대로
  /** 대표 장면 — 실제: 그 감지의 snapshotUrl. 시안: 카메라 장면 + 감지 박스 */
  function anPhoto(ph) {
    var c = S.sel.camera(ph.cameraId); if (!c) return '';
    return '<figure class="anp__ph"><div class="anp__img">' + UI.scene(c) + UI.det(ph.box, '') + '</div><figcaption>' + U.esc(ph.cap) + '</figcaption></figure>';
  }
  function anBlock(f, an, no) {
    var ph = f.photo && !f.noPhoto ? anPhoto(f.photo) : '';
    return '<div class="anp"><div class="anp__t">' + no + ' ' + f.title + ' <span class="anp__k">' + U.esc(f.tag) + '</span></div>' +
      '<div class="anp__b' + (ph ? ' has-ph' : '') + (f.spark ? ' has-sp' : '') + '">' + ph + '<div><div>' + anText(f, an) + '</div><div class="anp__rec"><b>' + (f.kind === 'down' ? '유지' : '권고') + '</b> ' + U.esc(f.rec) + '</div></div>' + (f.spark || '') + '</div></div>';
  }
  function anFindings(data) {
    var an = data._an; if (!an) return EMPTY;
    var on = an.findings.filter(function (f) { return f.on && f.kind !== 'down'; });
    if (!on.length) return '<div class="pre" style="min-height:0">이 기간에는 평소와 크게 다른 위험이 없었습니다.</div>';
    return on.map(function (f, i) { return anBlock(f, an, '3-' + (i + 1) + '.'); }).concat(['<div class="anp__note" style="border:0;padding:0">' + (an.aiMode ? '해석 문장: AI가 다듬음 (숫자는 계산값과 대조함)' : '해석 문장: 감지 기록에서 자동 작성') + ' · 밑줄 숫자 = 감지 기록에서 계산한 값 · 판정 근거는 부록</div>']);   // 배열 = 줄 여러 개 (rows 의 wide 칸)
  }
  /** 감지 추이 막대 (오탐 뺌) + 평소 평균 점선 */
  function anTrend(an) {
    var t = an.trend; if (!t || !t.bars.length) return EMPTY;
    var W = 680, H = 118, B = t.bars, n = B.length, mx = Math.max.apply(null, B.map(function (x) { return x.v || 0; }).concat([t.avg, 1])), top = 14, base = H - 16, bw = (W - 8) / n;
    var y = function (v) { return base - v / mx * (base - top); }, peak = Math.max.apply(null, B.map(function (x) { return x.v || 0; }));
    var every = n > 16 ? 5 : 1;
    return '<svg class="antr" viewBox="0 0 ' + W + ' ' + H + '" role="img" aria-label="' + U.esc(an.label) + ' 감지 추이">' +
      B.map(function (x, i) {
        var X = 4 + i * bw, lab = every === 1 || i === 0 || (+x.l % every === 0) ? '<text x="' + (X + bw / 2).toFixed(1) + '" y="' + (H - 4) + '" text-anchor="middle" class="antr__ax">' + U.esc(x.l) + '</text>' : '';
        if (x.v == null) return '<rect x="' + (X + 1).toFixed(1) + '" y="' + (base - 2) + '" width="' + (bw - 2).toFixed(1) + '" height="2" fill="#DDD"/>' + lab;
        return '<rect x="' + (X + 1).toFixed(1) + '" y="' + y(x.v).toFixed(1) + '" width="' + (bw - 2).toFixed(1) + '" height="' + (base - y(x.v)).toFixed(1) + '" fill="' + (x.v === peak && peak ? '#111' : '#9AA3AE') + '"/>' +
          (n <= 16 && x.v ? '<text x="' + (X + bw / 2).toFixed(1) + '" y="' + (y(x.v) - 2).toFixed(1) + '" text-anchor="middle" class="antr__v">' + x.v + '</text>' : '') + lab;
      }).join('') +
      '<line x1="0" y1="' + base + '" x2="' + W + '" y2="' + base + '" stroke="#000" stroke-width="1"/>' +
      (t.avg ? '<line x1="0" y1="' + y(t.avg).toFixed(1) + '" x2="' + W + '" y2="' + y(t.avg).toFixed(1) + '" stroke="#000" stroke-width="1" stroke-dasharray="4 3"/><text x="' + (W - 2) + '" y="' + (y(t.avg) - 3).toFixed(1) + '" text-anchor="end" class="antr__ax antr__avg">평소 ' + t.per + ' 평균 ' + (Math.round(t.avg * 10) / 10) + '건</text>' : '') +
      '</svg><div class="anp__note" style="border:0;padding:0">검은 막대 = 가장 많은 때 · 점선 = 직전 ' + SC.insights.per(an.K, an.unit) + ' 평균' + (an.run ? ' · 진행 중인 기간(오늘까지)' : '') + '</div>';
  }
  function anComputed(kind, data) {
    var an = data._an; if (!an) return EMPTY; var k = an.kpi, P = SC.insights.pct;
    if (kind === 'anPeriod') return U.esc(an.label) + ' <span style="font-size:8.5pt">(' + an.from + ' ~ ' + an.end + (an.run ? ', 진행 중' : '') + ')</span>';
    if (kind === 'anScope') return U.esc(an.scopeName);
    if (kind === 'anKpi') {
      var d = k.n - k.prev, box = function (l, v, u, sub) { return '<div class="ankpi__c"><small>' + l + '</small><b>' + v + '<em>' + u + '</em></b><span>' + sub + '</span></div>'; };
      return '<div class="ankpi">' + box('감지 (오탐 뺌)', k.n, '건', U.esc(k.prevName) + ' ' + k.prev + '건' + (k.prev ? ' (' + (d > 0 ? '+' : '') + d + ')' : '')) +
        (k.done != null ? box('조치 완료율', P(k.done, k.n), '%', '완료 ' + k.done + '건') : '') +
        (k.ack != null ? box('평균 확인 시간', k.ack, '분', '목표 5분 이내') : '') +
        (k.open != null ? box('남은 미조치', k.open, '건', '오탐 ' + k.fls + '건 별도') : box('오탐', k.fls, '건', '감지에서 뺌')) + '</div>';
    }
    if (kind === 'anTrend') return anTrend(an);
    if (kind === 'anPrev') {
      var pr = data.prevResult;
      if (!pr) return '<div class="pre" style="min-height:0;font-size:9pt">바로 앞 기간의 분석 보고서가 없어 비교하지 않았습니다. 이번 「6. 다음 기간 중점 관리」 항목은 다음 보고서에서 결과가 자동으로 나옵니다.</div>';
      return '<div class="anp__note" style="border:0;padding:0 0 1mm">지난 보고서: ' + U.esc(pr.label) + (pr.docNo ? ' (' + U.esc(pr.docNo) + ')' : '') + '</div>' +
        '<table class="pt auto" style="margin:0"><tr><th style="width:auto">지난 기간에 정한 일</th><th style="width:22mm">담당</th><th style="width:18mm">그때</th><th style="width:24mm">이번</th><th style="width:20mm">결과</th></tr>' +
        pr.rows.map(function (r) { var u = r.ownerId ? S.sel.user(r.ownerId) : null; return '<tr><td>' + U.esc(r.text) + '</td><td class="c">' + U.esc(u ? u.name : '') + '</td><td class="c">' + U.esc(r.base || '-') + '</td><td class="c">' + U.esc(r.now || '-') + '</td><td class="c"><b>' + U.esc(r.verdict || '') + '</b></td></tr>'; }).join('') + '</table>';
    }
    if (kind === 'anGood') {
      var g = an.findings.filter(function (f) { return f.on && f.kind === 'down'; });
      return g.length ? g.map(function (f, i) { return anBlock(f, an, '4-' + (i + 1) + '.'); }) : '<div class="pre" style="min-height:0;font-size:9pt">이번 기간에 뚜렷하게 줄어든 항목은 없습니다.</div>';
    }
    if (kind === 'anTables') {
      var t1 = '<table class="pt auto" style="margin:0 0 2mm"><tr><th style="width:auto">유형</th><th style="width:auto">건수</th><th style="width:auto">비중</th><th style="width:auto">평소 대비</th></tr>' +
        an.types.map(function (x) { return '<tr><td>' + U.esc(x.name) + '</td><td class="c">' + x.n + '건</td><td class="c">' + x.share + '%</td><td class="c">' + (x.vs == null ? '-' : (x.vs > 0 ? '+' : '') + x.vs + '%') + '</td></tr>'; }).join('') + '</table>';
      var t2 = an.cams.length ? '<table class="pt auto" style="margin:0"><tr><th style="width:auto">카메라</th><th style="width:auto">구역</th><th style="width:auto">건수</th><th style="width:auto">가장 많은 유형</th></tr>' +
        an.cams.map(function (x) { return '<tr><td>' + U.esc(x.name) + '</td><td>' + U.esc(x.zone) + '</td><td class="c">' + x.n + '건</td><td>' + U.esc(x.top) + '</td></tr>'; }).join('') + '</table>' : '';
      return t1 + t2;
    }
    if (kind === 'anPlan') {
      var rows = (data.planRows || []).filter(function (r) { return (r.text || '').trim(); });
      if (!rows.length) return EMPTY;
      return '<table class="pt auto" style="margin:0"><tr><th style="width:8mm">#</th><th style="width:auto">할 일</th><th style="width:24mm">담당</th><th style="width:24mm">기한</th></tr>' +
        rows.map(function (r, i) { var u = r.ownerId ? S.sel.user(r.ownerId) : null; return '<tr><td class="c">' + (i + 1) + '</td><td>' + U.esc(r.text) + '</td><td class="c">' + U.esc(u ? u.name : '') + '</td><td class="c">' + U.esc(r.due || '') + '</td></tr>'; }).join('') + '</table>' +
        '<div class="anp__note" style="border:0;padding:1mm 0 0">이 표의 항목은 다음 기간 보고서 「지난 기간 중점 관리 결과」에 숫자로 비교되어 나옵니다.</div>';
    }
    if (kind === 'anBasis') {
      var on = an.findings.filter(function (f) { return f.on; });
      return '<div class="pre" style="min-height:0;font-size:8.5pt">모든 숫자는 감지 기록에서 계산한 값이며 감지 건수는 오탐을 뺀 것입니다. "평소" = 직전 ' + SC.insights.per(an.K, an.unit) + ' 평균' + (an.run ? '(진행 중인 기간은 지난 날 비율만큼 줄여 비교)' : '') + '. 특이사항은 우연일 확률 5% 미만이고, 이번에 함께 살핀 ' + an.m + '개 항목만큼 기준을 높여 고른 것입니다. 같은 기록이면 언제나 같은 결과가 나옵니다.</div>' +
        (on.length ? '<table class="pt auto" style="margin:1mm 0 0;font-size:8.5pt"><tr><th style="width:auto">특이사항</th><th style="width:auto">근거</th></tr>' + on.map(function (f) { return '<tr><td style="font-size:8.5pt">' + f.title.replace(/<[^>]+>/g, '') + '</td><td style="font-size:8.5pt">' + U.esc(f.basis || '') + '</td></tr>'; }).join('') + '</table>' : '');
    }
    return EMPTY;
  }

  /* ---------- 계산 칸 (일일 보고서) ---------- */
  function computed(kind, data) {
    if (/^an/.test(kind)) return anComputed(kind, data);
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
      if (f.wide) { [].concat(value(f, data, rep)).forEach(function (x) { h += '<tr><td colspan="4">' + x + '</td></tr>'; }); i++; continue; }   // v100 칸 이름 없이 한 줄 전체 (분석 보고서 특이사항·표)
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

  /** 인쇄 · PDF 저장 (브라우저 인쇄 창 → "PDF로 저장")
   *  v104 — 숨은 인쇄 틀(iframe)에서 인쇄
   *  · 사파리는 화면이 서버와 연결을 열어 둔 동안(실시간 알림 EventSource · 읽는 중인 요청) window.print() 를 미룸 → 인쇄 창이 안 뜸.
   *    틀은 자기 문서라 그 영향을 받지 않음 (크롬 · 엣지 · 사파리 같은 결과)
   *  · 인쇄할 내용은 인쇄가 끝난 뒤 사용자가 화면을 다시 만질 때 지움 — 휴대폰은 print() 가 바로 돌아와, 곧바로 지우면 빈 종이
   *  · 글꼴 · 사진이 다 온 뒤에 인쇄 (최대 3초)
   *  · 틀이 아니라 이 화면이 찍히는 브라우저에서도 보고서가 나오게 이 화면에도 같은 내용을 둠(.print-root) */
  function cleanPrint() {
    [].forEach.call(document.querySelectorAll('body > .print-root, body > .print-frame'), function (n) { n.parentNode.removeChild(n); });
  }
  R.print = function (rep) {
    if (!rep) return;
    var esc = function (x) { return String(x || '').replace(/[\\"\n\r<>]/g, ' '); }, t = R.templates[rep.templateId];
    var name = (rep.data && rep.data.title) || (t && t.name) || '보고서';
    /* v103 여러 쪽일 때 쪽마다 아래 왼쪽에 문서번호 · 제목 (쪽 번호는 css/report.css @page) */
    var foot = '<style>@media print{@page{@bottom-left{content:"' + esc(rep.docNo) + (rep.docNo ? ' · ' : '') + esc(name) + '";font:8pt "Pretendard","Malgun Gothic",sans-serif;color:#333}}}</style>';
    var paper = R.paper(rep);
    var css = [].map.call(document.querySelectorAll('link[rel="stylesheet"],style'), function (n) {
      return n.tagName === 'LINK' ? '<link rel="stylesheet" href="' + U.esc(n.href) + '">' : '<style>' + n.textContent + '</style>';
    }).join('');
    cleanPrint();

    var box = document.createElement('div'); box.className = 'print-root'; box.style.display = 'none';
    box.innerHTML = foot + paper;
    document.body.appendChild(box);

    var f = document.createElement('iframe'); f.className = 'print-frame'; f.title = '인쇄'; f.tabIndex = -1; f.setAttribute('aria-hidden', 'true');
    f.style.cssText = 'position:fixed;left:-10000px;top:0;width:794px;height:1123px;border:0;pointer-events:none';
    document.body.appendChild(f);

    var fired = false, w = null, d = null;
    function fire() {
      if (fired) return; fired = true;
      try { w.focus(); w.print(); }
      catch (e) { try { window.print(); } catch (x) { UI.toast('이 브라우저에서는 인쇄 창을 열 수 없습니다.', 'err'); } }
      /* 인쇄 창이 닫힌 뒤 화면을 다시 만질 때 치움 (afterprint 는 휴대폰에서 너무 일찍 오기도 함) */
      setTimeout(function () {
        var off = function () { document.removeEventListener('pointerdown', off, true); document.removeEventListener('keydown', off, true); cleanPrint(); };
        document.addEventListener('pointerdown', off, true); document.addEventListener('keydown', off, true);
      }, 1000);
    }
    try {
      w = f.contentWindow; d = w.document;
      d.open();
      d.write('<!doctype html><html lang="ko"><head><meta charset="utf-8"><base href="' + U.esc(document.baseURI) + '"><title>' + U.esc((rep.docNo ? rep.docNo + ' ' : '') + name) + '</title>' + css + foot + '</head><body><div class="print-root">' + paper + '</div></body></html>');
      d.close();
    } catch (e) { w = window; fire(); return; }

    var waited = false;
    function ready() {
      if (waited) return; waited = true;
      var ps = [].filter.call(d.images, function (i) { return !i.complete; }).map(function (i) { return new Promise(function (r) { i.addEventListener('load', r); i.addEventListener('error', r); }); });
      if (d.fonts && d.fonts.ready) ps.push(d.fonts.ready);
      Promise.race([Promise.all(ps), new Promise(function (r) { setTimeout(r, 3000); })]).then(function () { setTimeout(fire, 50); }, fire);
    }
    if (d.readyState === 'complete') ready(); else w.addEventListener('load', ready);
    setTimeout(ready, 4000);   // 글꼴 CDN 이 늦어 load 가 안 와도 인쇄는 됨
  };
})();
