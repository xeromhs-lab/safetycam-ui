/* =========================================================
   report/wizard.js — 보고서 작성 흐름 (화면 전체를 덮는 4단계)
     1 양식 선택   감지 유형으로 추천 (쓰러짐 등은 "다친 사람 있나요?" 먼저 물음)
     2 내용 확인     왼쪽 입력 / 오른쪽 A4 미리보기 (AI가 미리 채운 칸에 AI 칩)
     3 결재란        결재란에 들어갈 직위·사람 확인 (+감리 확인 칸) → 완성 · PDF
     4 완성          문서번호, [인쇄 · PDF] — 출력해서 결재란에 손으로 서명
     전자 결재·서명은 하지 않음 (안전톡 연동 때 함께 — docs/03)
   상태: store.ui.wizard = { step, templateId, eventIds, injured, data, ai, errors, line, external, reportId }
   ========================================================= */
(function () {
  var S = SC.store, U = SC.util, UI = SC.ui, R = SC.report;
  var STEPS = ['양식 선택', '내용 확인', '결재란', '완성'];

  function W() { return S.get().ui.wizard; }
  function setW(patch, silent) { var w = W(); Object.keys(patch).forEach(function (k) { w[k] = patch[k]; }); if (!silent) S.notify(); }

  /* =============== 그리기 =============== */
  function render(root) {
    var w = W();
    root.classList.toggle('is-on', !!w);
    document.body.classList.toggle('is-wiz', !!w);   // 휴대폰: 보고서 작성 중에는 처리 창 위라도 세로 고정 (css/mobile.css #rotlock)
    if (!w) { root.innerHTML = ''; return; }
    var t = w.templateId ? R.templates[w.templateId] : null;
    root.innerHTML =
      '<div class="wiz__top"><b class="h2">' + (t ? t.name : '보고서 작성') + '</b>' +
        '<ol class="wiz__steps">' + (w.templateId === 'analysis' ? ['기간·특이사항 선택'].concat(STEPS.slice(1)) : STEPS).map(function (s, i) { var n = i + 1; return '<li class="' + (n < w.step ? 'is-done' : n === w.step ? 'is-cur' : '') + '"><i>' + (n < w.step ? '✓' : n) + '</i>' + s + '</li>'; }).join('') + '</ol>' +
        '</div>' +
      '<div class="wiz__body">' + [step1, step2, step3, step4][w.step - 1](w) + '</div>' +
      (w.step === 2 || w.step === 3 ? '' : foot(w));   /* 2·3단계는 버튼 줄이 오른쪽 입력 기둥 맨 아래에 붙음 */
  }

  /* 버튼 줄: 누를 버튼은 전부 오른쪽 아래에 모음 (시선 한 곳) — 맨 오른쪽이 항상 "다음에 할 일"
     새로 쓰기   2단계 [나중에 하기] [← 양식 다시 선택] [다음: 결재란 →]
                3단계 [나중에 하기] [← 내용 수정]       [완성 · PDF 만들기 →]
     수정   2단계 [취소] [저장]                    [다음: 결재란 →]       (목록의 [수정]·[이어서 작성]으로 연 경우)
                3단계 [취소] [← 내용 수정]              [완성 · PDF 만들기 →]
       취소 = 수정한 것을 버리고 닫기 (수정한 게 있으면 한 번 더 눌러야 버림) · 저장 = 수정한 그대로 저장하고 닫기
     2·3단계는 오른쪽 입력 기둥 바로 아래(손 기둥), 1·4단계는 화면 아래 */
  function dirty(w) { return w.orig && JSON.stringify({ d: w.data, l: w.line, x: w.external }) !== w.orig; }
  function foot(w) {
    var edit = w.mode === 'edit', r = w.reportId ? S.sel.report(w.reportId) : null;
    var later = edit
      ? '<button class="btn btn--lg btn--ghost" type="button" data-action="wiz.cancel">취소</button>'
      : '<button class="btn btn--lg btn--ghost" type="button" data-action="wiz.close">' + (w.step === 1 ? '닫기' : '나중에 하기') + '</button>';
    var back = w.step === 2 ? (edit ? '<button class="btn btn--lg" type="button" data-action="wiz.save">저장</button>' : '<button class="btn btn--lg" type="button" data-action="wiz.back">' + (w.templateId === 'analysis' ? '← 기간·특이사항 다시 선택' : '← 양식 다시 선택') + '</button>')
      : w.step === 1 && anOn1(w) && w.fromPicker ? '<button class="btn btn--lg" type="button" data-action="wiz.anBackTpl">← 다른 양식 선택</button>'
      : w.step === 3 ? '<button class="btn btn--lg" type="button" data-action="wiz.back">← 내용 수정</button>' : '';
    var next = w.step === 1 ? (anOn1(w) ? '<button class="btn btn--pri btn--lg wiz__go" type="button" data-action="wiz.next">이 내용으로 보고서 만들기 →</button>' : '')   /* 1단계: [작성] 버튼은 고른 양식 카드 안에 바로 뜸 (손이 덜 감). 기간 분석만 아래 버튼 */
      : w.step === 2 ? '<button class="btn btn--pri btn--lg wiz__go" type="button" data-action="wiz.next">다음: 결재란 →</button>'
      : w.step === 3 ? '<button class="btn btn--pri btn--lg wiz__go" type="button" data-action="wiz.submit">' + (r && r.status === 'done' ? '다시 완성 · PDF 만들기 →' : '완성 · PDF 만들기 →') + '</button>'
      : '<button class="btn btn--pri btn--lg wiz__go" type="button" data-action="wiz.print">인쇄 · PDF</button>';
    var info = w.step === 4 ? '<button class="btn btn--lg" type="button" data-action="wiz.gotoReport">보고서 목록에서 보기</button><button class="btn btn--lg btn--ghost" type="button" data-action="wiz.close">닫기</button>'
      : '<span class="muted wiz__saved">' + (edit ? (dirty(w) ? '● 수정한 내용이 있습니다 — [저장]을 눌러야 바뀝니다' : '수정 중 · 아직 바꾼 것 없음')
        : w.reportId ? '✓ 자동 저장됨 — 닫아도 이어서 쓸 수 있어요' : w.step === 1 ? '' : '닫으면 작성 중으로 저장됩니다') + '</span>';
    return '<div class="wiz__foot">' + '<span class="sp"></span>' + info + (w.step < 4 ? later : '') + back + next + '</div>';
  }

  /* ---------- 1단계 ---------- */
  function sourceCard(w) {
    if (!w.eventIds.length) return '<div class="tpl-src"><span class="muted">감지 기록 없이 빈 양식으로 작성합니다. 감지 기록에서 시작하면 대부분의 칸이 자동으로 채워집니다.</span></div>';
    var e = S.sel.event(w.eventIds[0]), c = S.sel.camera(e.cameraId);
    return '<div class="tpl-src"><div class="thumb">' + UI.shot(c, e) + '</div><div><b>' + S.sel.typeName(e.type) + '</b> ' + UI.badge(e.status) +
      '<div class="muted">' + U.esc(c.name) + ' · ' + U.esc(S.sel.zoneName(c.zone)) + ' · ' + e.date + ' ' + e.time + (w.eventIds.length > 1 ? ' · 외 ' + (w.eventIds.length - 1) + '건 함께' : '') + '</div></div></div>';
  }
  function anOn1(w) { return w.templateId === 'analysis' && !!w.an; }
  function step1(w) {
    if (anOn1(w)) return anStart(w);
    var e = w.eventIds.length ? S.sel.event(w.eventIds[0]) : null;
    var ask = e && R.ASK_INJURY.indexOf(e.type) >= 0;
    var rec = e ? R.recommend(e.type, w.injured) : null;
    var list = ['nearmiss', 'corrective', 'accident', 'daily', 'analysis'];
    return '<div class="tpl-q"><h1 class="h1" style="margin-bottom:6px">어떤 보고서를 쓸까요?</h1><p class="muted" style="margin-bottom:16px">감지 내용을 보고 맞는 양식을 추천했습니다. 다른 양식을 골라도 됩니다.</p>' +
      sourceCard(w) +   /* 담당자는 여기서 묻지 않음 — 작성 화면 맨 위 필수 칸 (먼저 고르라고 막지 않음) */
      (ask ? '<div class="tpl-ask"><b>다친 사람이 있나요?</b><div class="tpl-ask__btns">' +
        /* 답하면 맞는 양식으로 바로 작성 시작 (고르기 단계 건너뜀) */
        '<button type="button" class="btn btn--lg" data-action="wiz.injured" data-v="0">아니요, 다칠 뻔함 → <b>아차사고 보고서</b> 작성</button>' +
        '<button type="button" class="btn btn--lg btn--danger" data-action="wiz.injured" data-v="1">예, 다쳤어요 → <b>사고 속보</b> 작성</button></div>' +
        '<button type="button" class="btn btn--ghost btn--sm" style="margin-top:10px" data-action="wiz.showAll">다른 양식 직접 선택</button></div>' : '') +
      /* 집중 규칙 E: "다친 사람이 있나요?"를 묻는 동안은 질문 하나만. 양식 카드는 [다른 양식 직접 선택]를 눌러야 보임 */
      (ask && !w.showAll ? '' : '<div class="tpl-grid' + (ask ? ' flip-grow' : '') + '" data-flip="tplg">' + list.map(function (id) {
        var t = R.templates[id];
        var fields = [].concat.apply([], t.sections.map(function (s) { return s.fields; }));
        var aiN = fields.filter(function (f) { return f.ai; }).length;
        var on = w.templateId === id;
        /* 카드를 고르면 그 카드 안에 [작성] 버튼이 바로 뜸. 추천 카드는 처음부터 떠 있음 */
        return '<div role="radio" tabindex="0" aria-checked="' + on + '" class="tpl' + (on ? ' is-on' : '') + '" data-action="wiz.tpl" data-id="' + id + '">' +
          (rec === id ? '<span class="tpl__rec">추천</span>' : '') +
          '<span class="tpl__name">' + t.name + '</span><span class="tpl__use">' + t.use + '</span>' +
          '<span class="tpl__fields">' + t.sections.map(function (s) { return s.title.replace(/^\d+\.\s*/, ''); }).join(' · ') + ' — <b>' + aiN + '칸 자동 작성</b></span>' +
          (on ? '<button type="button" class="btn btn--pri btn--lg tpl__go" data-action="' + (id === 'analysis' ? 'wiz.anPickTpl' : 'wiz.next') + '">' + (id === 'analysis' ? '기간·특이사항 선택 →' : '이 양식으로 작성 →') + '</button>' : '') + '</div>';
      }).join('') + '</div>') + '</div>';
  }

  /* ---------- 2단계: 입력칸 ---------- */
  /** 위험성 칩: 가능성(빈도) 1~5 · 중대성(강도) 1~4. 칩에 마우스를 올리면 기준 글 */
  function riskChips(part, name, list, cur) {
    return '<div class="risk__row"><span class="risk__l">' + U.esc(name) + '</span><div class="pills pills--sm" role="radiogroup" aria-label="' + U.esc(name) + '">' + list.map(function (o) {
      return '<button type="button" role="radio" aria-checked="' + (cur === o[0]) + '" class="' + (cur === o[0] ? 'is-on' : '') + '" data-action="wiz.riskPick" data-part="' + part + '" data-v="' + o[0] + '" title="' + U.esc(o[2]) + '">' + U.esc(o[1]) + '</button>'; }).join('') + '</div></div>';
  }
  function aiChip(w, f) { return w.ai[f.key] ? '<span class="ai">' + (w.templateId === 'analysis' ? '자동 작성' : 'AI 작성') + '</span>' : ''; }   // 기간 분석은 계산으로 채우므로 AI라고 쓰지 않음
  function fieldHtml(w, f) {
    var v = w.data[f.key], err = w.errors.indexOf(f.key) >= 0 ? ' is-err' : '', id = 'wf-' + f.key;
    var lab = '<span class="field__label"><label for="' + id + '">' + U.esc(f.label) + '</label>' + (f.req ? '<span class="req-tag">필수</span>' : '') + aiChip(w, f) +
      (f.ai && (f.type === 'textarea' || f.type === 'text') ? '<button type="button" class="ai-btn" data-action="wiz.aiRedo" data-key="' + f.key + '">' + (w.templateId === 'analysis' ? '↻ 다시 쓰기' : '↻ AI로 다시 쓰기') + '</button>' : '') + '</span>';
    var gmsg = err ? '<div class="req-msg">골라 주세요</div>' : '';
    var hint = f.hint ? '<span class="muted" style="font-size:.82em">' + U.esc(f.hint) + '</span>' : '';
    var cls = 'field' + (f.span === 1 ? '' : ' full') + (err && ['radio', 'checks', 'risk', 'select'].indexOf(f.type) >= 0 ? ' req-box' : '');
    switch (f.type) {
      case 'text': case 'date': case 'time':
        return '<div class="' + cls + '">' + lab + '<input id="' + id + '" class="inp' + err + '" type="' + f.type + '" value="' + U.esc(v || '') + '" data-input="wiz.input" data-key="' + f.key + '">' + (err ? '<span class="req-msg">채워 주세요</span>' : '') + hint + '</div>';
      case 'textarea':
        return '<div class="' + cls + '">' + lab + '<textarea id="' + id + '" class="inp' + err + '" data-input="wiz.input" data-key="' + f.key + '" rows="4">' + U.esc(v || '') + '</textarea>' + (err ? '<span class="req-msg">채워 주세요</span>' : '') + hint + '</div>';
      /* 고르는 칸은 모두 칩 (풀다운 없음): 누르면 그것, 같은 칩을 다시 누르면 풀림 */
      case 'select':
        return '<div class="' + cls + '">' + lab.replace('<label for="' + id + '">', '<span>').replace('</label>', '</span>') + gmsg + '<div class="pills" role="radiogroup" id="' + id + '" tabindex="-1">' + R.options(f).map(function (o) {
          return '<button type="button" role="radio" aria-checked="' + (v === o[0]) + '" class="' + (v === o[0] ? 'is-on' : '') + '" data-action="wiz.pick" data-key="' + f.key + '" data-v="' + U.esc(o[0]) + '">' + U.esc(o[1]) + '</button>'; }).join('') + '</div>' + hint + '</div>';
      case 'radio':
        return '<div class="' + cls + '">' + lab.replace('<label for="' + id + '">', '<span>').replace('</label>', '</span>') + gmsg + '<div class="pills" role="radiogroup">' + R.options(f).map(function (o) {
          return '<button type="button" role="radio" aria-checked="' + (v === o[0]) + '" class="' + (v === o[0] ? 'is-on' : '') + '" data-action="wiz.radio" data-key="' + f.key + '" data-v="' + U.esc(o[0]) + '">' + U.esc(o[1]) + '</button>'; }).join('') + '</div>' + hint + '</div>';
      case 'checks':
        return '<div class="' + cls + '">' + lab.replace('<label for="' + id + '">', '<span>').replace('</label>', '</span>') + gmsg + '<div class="checks">' + R.options(f).map(function (o) {
          return '<label><input type="checkbox" class="chk" data-change="wiz.check" data-key="' + f.key + '" data-v="' + U.esc(o[0]) + '"' + ((v || []).indexOf(o[0]) >= 0 ? ' checked' : '') + '>' + U.esc(o[1]) + '</label>'; }).join('') + '</div></div>';
      case 'risk':
        var g = v ? R.RISK.grade(v.l, v.s) : null;
        return '<div class="' + cls + '">' + lab.replace('<label for="' + id + '">', '<span>').replace('</label>', '</span>') + gmsg + '<div class="risk">' +
          riskChips('l', R.RISK.L_NAME, R.RISK.likelihood, v && v.l) + riskChips('s', R.RISK.S_NAME, R.RISK.severity, v && v.s) +
          '<div class="risk__out" style="background:' + (g ? g.color : 'var(--panel2)') + ';color:' + (g ? g.ink : 'var(--mute)') + '">' + (g ? g.v + '점 · ' + g.label : '등급') + '</div></div>' +
          '<div class="risk__help">' + (g ? U.esc(g.todo) : '1~20점 · 8점 이하 허용') + (v && (v.l || v.s) ? '<br>' + [v.l && R.RISK.likelihood[+v.l - 1], v.s && R.RISK.severity[+v.s - 1]].filter(Boolean).map(function (o) { return U.esc(o[1].slice(2) + ': ' + o[2]); }).join(' / ') : '') + '</div></div>';
      case 'photo': return photoSlot(w, f);
      case 'findings': return anField(w);
      case 'computed':
        if (/^an/.test(f.calc)) return '<div class="' + cls + '"><span class="field__label">' + U.esc(f.label) + ' <span class="ai">자동 집계</span></span><div class="boxrow">' + (f.calc === 'anKpi' ? '기간 감지·오탐·확인 시간을 자동으로 셉니다' : f.calc === 'anTables' ? '유형별·카메라별 상위 5개 표가 들어갑니다' : '판정 기준 설명이 자동으로 들어갑니다') + '</div></div>';
        var n = (w.data._dayEventIds || []).length;
        return '<div class="' + cls + '"><span class="field__label">' + U.esc(f.label) + ' <span class="ai">자동 집계</span></span><div class="boxrow">' + (f.calc === 'kpi' ? '감지 ' + n + '건의 처리 상태를 자동으로 셉니다' : '그날 감지 ' + n + '건이 표로 들어갑니다') + '</div></div>';
    }
    return '';
  }

  /* ====================== v102 기간 분석 보고서 ======================
     1단계 anStart = 기간·범위·넣을 특이사항 선택 — 어디서 시작하든(위험 분석 · 기간별 통계 · 보고서 메뉴 · 정기 보고서 줄) 이 화면을 거침
     2단계 anForm  = 사람이 정하는 것만: 넣을 특이사항(접힘, 누르면 문장·권고 고치기) → 결론 → 지난 기간 결과 → 다음 기간 중점 관리 표 → 건의
                     기간·범위·핵심 숫자·추이·상위 표·부록은 계산값이라 입력칸 없이 종이에만 */
  var ANC = { key: '', A: null };
  function anA(q) {
    var st = S.get(), key = q.unit + '|' + q.anchor + '|' + q.scope + '|' + st.today + '|' + st.events.length + '|' + st.reports.length;
    if (ANC.key !== key) { ANC.key = key; ANC.A = SC.insights.analyze(q.unit, q.anchor, q.scope); }
    return ANC.A;
  }
  var AN_UNITS = [['week', '주간'], ['month', '월간'], ['quarter', '분기'], ['half', '반기'], ['year', '연간']];
  var plain = function (h) { return String(h).replace(/<[^>]+>/g, ''); };
  function anStart(w) {
    var I = SC.insights, T = SC.stats, st = S.get(), q = w.an, A = anA(q), r = A.r;
    if (!q.picks) q.picks = A.list.filter(function (f) { return f.s >= 2; }).map(function (f) { return f.id; });
    var ex = R.analysisFind(r.unit, r.from, q.scope), pv = R.analysisPrev(A), bad = A.list.filter(function (f) { return f.kind !== 'down'; }), good = A.list.filter(function (f) { return f.kind === 'down'; });
    var row = function (f) {
      var on = q.picks.indexOf(f.id) >= 0;
      return '<label class="anc anc--sm' + (on ? ' is-on' : '') + '"><input type="checkbox" class="chk" data-change="wiz.anPick" data-id="' + U.esc(f.id) + '"' + (on ? ' checked' : '') + ' aria-label="보고서에 넣기">' +
        '<span class="anc__b"><span class="anc__tag"><span class="ank ank--' + f.kind + '">' + I.KIND[f.kind] + '</span><span class="anstr" title="판정 세기"><i>' + [1, 2, 3].map(function (i) { return '<b class="' + (i <= f.s ? 'on' : '') + '"></b>'; }).join('') + '</i>' + I.STR[f.s] + '</span></span>' +
        '<span class="anc__t">' + I.title(f, A) + '</span><span class="anc__n">' + I.nums(f, A).map(function (x) { return '<span>' + U.esc(x[0]) + ' <b>' + U.esc(x[1]) + '</b></span>'; }).join('') + '</span></span>' + (I.spark(f, 120, 56) || '<span></span>') + '</label>';
    };
    return '<div class="tpl-q anst"><h1 class="h1" style="margin-bottom:6px">어느 기간을 보고할까요?</h1><p class="muted" style="margin-bottom:16px">기간과 범위를 고르면 평소와 다른 특이사항을 찾아 드립니다. 보고서에 넣을 것만 체크하세요. 문장은 다음 화면에서 고칠 수 있습니다.</p>' +
      '<div class="anst__bar"><div class="seg" role="group" aria-label="기간 단위">' + AN_UNITS.map(function (u) { return '<button type="button" class="' + (q.unit === u[0] ? 'is-on' : '') + '" data-action="wiz.anUnit" data-v="' + u[0] + '">' + u[1] + '</button>'; }).join('') + '</div>' +
        '<div class="pager"><button type="button" data-action="wiz.anMove" data-d="-1" aria-label="이전 기간"' + (T.canPrev(q.unit, q.anchor) ? '' : ' disabled') + '>‹</button><b class="anst__lbl">' + U.esc(r.label) + '</b><button type="button" data-action="wiz.anMove" data-d="1" aria-label="다음 기간"' + (T.canNext(q.unit, q.anchor) ? '' : ' disabled') + '>›</button></div>' +
        (r.run ? '<span class="badge badge--draft">진행 중 — 오늘까지</span>' : '') + '<span class="sp"></span>' +
        '<select class="inp inp--sm an-scope" aria-label="범위" data-change="wiz.anScope"><option value="all">현장 전체</option>' +
          st.zones.map(function (z) { return '<option value="z:' + z.id + '"' + (q.scope === 'z:' + z.id ? ' selected' : '') + '>' + U.esc(z.name) + ' 전체</option>'; }).join('') +
          st.cameras.map(function (c) { return '<option value="c:' + c.id + '"' + (q.scope === 'c:' + c.id ? ' selected' : '') + '>' + U.esc(c.name) + ' (' + U.esc(S.sel.zoneName(c.zone)) + ')</option>'; }).join('') + '</select></div>' +
      (ex ? '<div class="notice anst__ex"><span><b>이 기간 보고서가 이미 있습니다</b> — ' + U.esc(ex.data.title || '') + ' · ' + (ex.status === 'done' ? '완성' : '작성 중') + (ex.docNo ? ' · ' + U.esc(ex.docNo) : '') + '</span><button class="btn btn--sm" type="button" data-action="wiz.anOpenEx" data-id="' + ex.id + '">' + (ex.status === 'done' ? '열어 보기' : '이어서 작성') + '</button></div>' : '') +
      '<div class="anst__sum"><span>감지 <b class="num">' + A.C.real + '</b>건 <small class="muted">오탐 ' + A.C.fls + '건 뺌</small></span><span>특이사항 <b class="num">' + A.list.length + '</b>건</span><span>보고서에 넣을 것 <b class="num">' + q.picks.length + '</b>건</span>' +
        '<span class="muted">' + (pv ? '지난 보고서(' + U.esc(pv.label) + ')의 중점 관리 ' + pv.rows.length + '건 결과가 함께 들어갑니다' : '바로 앞 기간 보고서가 없어 지난 결과 비교는 빠집니다') + '</span></div>' +
      (!A.K ? '<div class="empty">비교할 지난 기간 기록이 없어 증가·감소는 찾지 않았습니다.</div>' : '') +
      (bad.length ? '<div class="anst__h">위험 · 살펴볼 점 <span class="muted">강한 순</span></div>' + bad.map(row).join('') : (A.K ? '<div class="empty">이 기간·범위에서는 평소와 크게 다른 위험이 없습니다. 보고서는 기간 개요만으로도 만들 수 있습니다.</div>' : '')) +
      (good.length ? '<div class="anst__h">개선된 점</div>' + good.map(row).join('') : '') + '</div>';
  }
  /** 고른 특이사항이 바뀌면: 사람이 고치지 않은 결론·중점 관리 표만 따라 바뀜 */
  function anRetext(w) {
    if (w.ai.summary) w.data.summary = R.analysisSummary(w.data);
    if (w.ai.planRows) w.data.planRows = R.analysisPlan(w.data);
  }
  function anForm(w) {
    var an = w.data._an, d = w.data, mem = SC.directory.members(), open = w.anOpen || {};
    var polished = an.aiMode, nOn = an.findings.filter(function (f) { return f.on; }).length;
    var aiBox = '<div class="anai' + (polished ? ' is-done' : '') + '">' + (w.anBusy
        ? '<span class="anai__t"><b>AI가 해석을 다듬는 중…</b><small>숫자는 그대로 두고 문장만 바꿉니다</small></span>'
        : polished ? '<span class="anai__t"><b>✓ AI가 해석 ' + nOn + '개를 다듬었습니다</b><small>숫자는 계산값과 대조해 모두 같습니다 · 아래에서 더 고칠 수 있습니다</small></span><button type="button" class="btn btn--sm btn--ghost" data-action="wiz.anPolish" data-v="0">기본 문장으로</button>'
        : '<span class="anai__t"><b>AI로 해석 다듬기</b><small>숫자는 그대로 두고, 왜 중요한지·무엇을 봐야 하는지 읽기 좋게 풀어 씁니다</small></span><button type="button" class="btn btn--sm btn--pri" data-action="wiz.anPolish" data-v="1"' + (nOn ? '' : ' disabled') + '>✨ AI로 다듬기</button>') + '</div>';
    var order = an.findings.map(function (f, i) { return i; }).sort(function (a, b) { return (an.findings[a].kind === 'down') - (an.findings[b].kind === 'down') || a - b; });   // 위험 먼저, 개선된 점은 뒤에 (종이 순서와 같게)
    var firstGood = order.filter(function (i) { return an.findings[i].kind === 'down'; })[0];
    var finds = an.findings.length ? order.map(function (i) {
      var f = an.findings[i], tx = f.text != null ? f.text : plain(an.aiMode ? f.ai : f.rule), op = f.on && open[f.id];
      return (i === firstGood ? '<div class="anf__sep">개선된 점</div>' : '') + '<div class="anf' + (f.on ? ' is-on' : '') + '"><div class="anf__h"><label class="anf__lab"><input type="checkbox" class="chk" data-change="wiz.anOn" data-i="' + i + '"' + (f.on ? ' checked' : '') + '><span class="ank ank--' + f.kind + '">' + U.esc(f.tag) + '</span><span>' + plain(f.title) + '</span></label>' +
        (f.on ? '<button type="button" class="btn btn--sm btn--ghost anf__ed" data-action="wiz.anOpen" data-id="' + U.esc(f.id) + '" aria-expanded="' + !!op + '">' + (op ? '접기 ▴' : '고치기 ▾') + '</button>' : '') + '</div>' +
        (op ? '<label class="anf__l">해석' + (f.text != null ? ' <small class="muted">직접 고침</small>' : an.aiMode ? ' <small class="muted">AI가 다듬음</small>' : '') + '</label><textarea class="inp" rows="4" aria-label="해석" data-input="wiz.anText" data-i="' + i + '">' + U.esc(tx) + '</textarea>' +
          '<label class="anf__l">' + (f.kind === 'down' ? '유지할 일' : '권고') + '</label><input class="inp" aria-label="권고" data-input="wiz.anRec" data-i="' + i + '" value="' + U.esc(f.rec) + '">' +
          (f.photo ? '<label class="anf__ph"><input type="checkbox" class="chk" data-change="wiz.anPhoto" data-i="' + i + '"' + (f.noPhoto ? '' : ' checked') + '><span>대표 장면 사진 넣기 <small class="muted">' + U.esc(f.photo.cap) + '</small></span></label>' : '') : '') + '</div>';
    }).join('') : '<div class="boxrow">이 기간에는 평소와 크게 다른 점이 없었습니다. 기간 개요만 들어갑니다.</div>';
    var pr = d.prevResult, VER = ['완료', '진행 중', '못 함'];
    var prev = pr ? '<p class="muted anform__hint">' + U.esc(pr.label) + ' 보고서에서 정한 일입니다. 숫자로 비교되는 항목은 결과가 자동으로 나오고, 나머지는 골라 주세요.</p>' + pr.rows.map(function (r, i) {
        return '<div class="anpv"><span class="anpv__t">' + U.esc(r.text) + '</span>' + (r.auto
          ? '<span class="anpv__n">' + U.esc(r.base) + ' → <b>' + U.esc(r.now) + '</b></span><span class="anv anv--' + ({ '개선': 'good', '유지': 'good', '악화': 'bad', '다시 늘어남': 'bad' }[r.verdict] || 'mid') + '">' + U.esc(r.verdict) + '</span>'
          : '<span class="pills pills--sm" role="radiogroup" aria-label="결과">' + VER.map(function (v) { return '<button type="button" role="radio" aria-checked="' + (r.verdict === v) + '" class="' + (r.verdict === v ? 'is-on' : '') + '" data-action="wiz.anVerdict" data-i="' + i + '" data-v="' + v + '">' + v + '</button>'; }).join('') + '</span>') + '</div>';
      }).join('')
      : '<p class="muted anform__hint">바로 앞 기간의 분석 보고서가 없어 비교할 것이 없습니다. 아래 중점 관리 표를 채워 두면 다음 보고서에서 결과가 자동으로 나옵니다.</p>';
    var plan = (d.planRows || []).map(function (r, i) {
      return '<div class="anpl"><span class="anpl__no">' + (i + 1) + '</span><input class="inp anpl__t" aria-label="할 일" placeholder="할 일" data-input="wiz.planText" data-i="' + i + '" value="' + U.esc(r.text || '') + '">' +
        '<select class="inp anpl__o" aria-label="담당" data-change="wiz.planOwner" data-i="' + i + '"><option value="">담당</option>' + mem.map(function (m) { return '<option value="' + m.id + '"' + (r.ownerId === m.id ? ' selected' : '') + '>' + U.esc(m.name) + '</option>'; }).join('') + '</select>' +
        '<input class="inp anpl__d" type="date" aria-label="기한" data-change="wiz.planDue" data-i="' + i + '" value="' + U.esc(r.due || '') + '">' +
        '<button type="button" class="btn btn--sm btn--ghost anpl__x" data-action="wiz.planDel" data-i="' + i + '" aria-label="' + (i + 1) + '번째 줄 지우기">✕</button></div>';
    }).join('');
    var sum = fieldHtml(w, { key: 'summary', label: '결론 (윗분이 가장 먼저 읽는 곳)', type: 'textarea', req: 1, ai: 1 }).replace('rows="4"', 'rows="6"');
    var ask = fieldHtml(w, { key: 'ask', label: '건의 사항', type: 'textarea', hint: '인원·예산·설비처럼 윗선의 결정이 필요한 것. 없으면 비워 두세요' });
    return '<div class="fsec"><div class="fsec__t">보고서에 넣을 특이사항 <span class="ai">자동 판정</span></div>' + aiBox + finds + '</div>' +
      '<div class="fsec"><div class="fsec__t">결론</div><div class="fgrid">' + sum + '</div></div>' +
      '<div class="fsec"><div class="fsec__t">지난 기간 중점 관리 결과' + (pr ? ' <span class="ai">자동 비교</span>' : '') + '</div>' + prev + '</div>' +
      '<div class="fsec"><div class="fsec__t">다음 기간 중점 관리' + (w.ai.planRows ? ' <span class="ai">자동 작성</span>' : '') + '</div><p class="muted anform__hint">할 일마다 담당과 기한을 정하세요. 다음 보고서에서 결과가 숫자로 비교됩니다.</p>' + plan +
        '<button type="button" class="btn btn--sm anpl__add" data-action="wiz.planAdd">+ 줄 추가</button></div>' +
      '<div class="fsec"><div class="fsec__t">건의 사항</div><div class="fgrid">' + ask + '</div></div>';
  }

  /* 사진 칸: 조치 전 = 감지 스냅샷(프레임 고르기) / 조치 후 = 올리기 또는 현장에 요청 */
  function photoSlot(w, f) {
    var p = w.data[f.key];
    var img = !p ? '사진 없음' : p.kind === 'pending' ? '⏳ 현장 담당자 사진 기다리는 중…<br><small>문자 링크 발송됨</small>' : '';
    var pv = '';
    if (p && (p.kind === 'snapshot' || p.kind === 'upload' || p.kind === 'request')) {
      var e = S.sel.event(p.eventId), c = S.sel.camera(e.cameraId);
      pv = p.kind === 'snapshot' ? UI.scene(c) + UI.det([e.box[0] + (p.frame || 0) * 2, e.box[1], e.box[2], e.box[3]], '') : p.url ? '<img class="pimg__real" src="' + U.esc(p.url) + '" alt="">' : UI.scene(Object.assign({}, c, { tone: '#2D3A2E' }));
      if (p.kind !== 'snapshot') img = '<span style="position:relative;background:rgba(20,135,75,.6);color:#fff;padding:2px 8px;border-radius:4px">✓ ' + (p.kind === 'request' ? '현장에서 받은 사진' : '올린 사진') + '</span>';
    }
    var tools = '';
    if (f.source === 'snapshot' || f.source === 'snapshot2') {
      tools = p ? '<div class="frames">' + [[-1, '-5초'], [0, '감지 순간'], [1, '+5초']].map(function (x) { return '<button type="button" class="' + ((p.frame || 0) === x[0] ? 'is-on' : '') + '" data-action="wiz.frame" data-key="' + f.key + '" data-f="' + x[0] + '">' + x[1] + '</button>'; }).join('') + '</div>' : '';
    } else {
      tools = '<div class="frames"><button type="button" data-action="wiz.upload" data-key="' + f.key + '">사진 올리기</button><button type="button" data-action="wiz.request" data-key="' + f.key + '"' + (w.eventIds.length ? '' : ' disabled') + '>현장에 요청 (문자)</button></div>';
    }
    return '<div class="field"><span class="field__label">' + U.esc(f.label) + (f.req ? '<span class="req-tag">필수</span>' : '') + (f.source !== 'upload' && p ? '<span class="ai">감지 영상에서</span>' : '') + '</span>' +
      '<div class="photo"><div class="photo__img">' + pv + '<span style="position:relative">' + img + '</span></div>' + tools + '</div>' +
      (f.hint ? '<span class="muted" style="font-size:.82em">' + U.esc(f.hint) + '</span>' : '') + '</div>';
  }

  /** 보고서 담당자 — 이 보고서를 책임지는 사람. 처음엔 비어 있음(기본값 없음), 필수 (규칙 D).
   *  고른 사람이 A4 결재란 "작성" 칸에 들어감. 처리 화면에서는 담당자를 고르지 않음(로그인이 없어 남의 이름으로 기록될 수 있으므로) */
  function ownerField(w) {
    var err = w.errors.indexOf('_owner') >= 0;
    return '<div class="fsec"><div class="fsec__t">보고서 담당자</div>' +
      '<div class="field' + (err ? ' req-box' + UI.shake(w.shakeAt) : '') + '"><span class="field__label"><label for="wf-owner">담당자</label><span class="req-tag">필수</span></span>' +
        (err ? '<div class="req-msg">담당자를 골라 주세요</div>' : '') +
        '<div class="pills" id="wf-owner" role="radiogroup" aria-label="보고서 담당자" tabindex="-1">' + SC.directory.members().map(function (m) {
          return '<button type="button" role="radio" aria-checked="' + (w.owner === m.id) + '" class="' + (w.owner === m.id ? 'is-on' : '') + '" data-action="wiz.owner" data-v="' + m.id + '">' + U.esc(m.name) + (m.position ? ' · ' + U.esc(m.position) : '') + '</button>'; }).join('') + '</div>' +
        '<span class="muted" style="font-size:.82em">이 보고서를 책임지는 사람 — A4 결재란 "작성" 칸에 이름이 들어갑니다</span></div></div>';
  }

  /** 담당자가 비었을 때: 막고 · 빨강 · 흔들림 · 안내 · 그 칸으로 (규칙 D) */
  function needOwner(w, msg) {
    setW({ errors: ['_owner'].concat(w.errors.filter(function (k) { return k !== '_owner'; })), shakeAt: Date.now() });
    UI.toast(msg || '보고서 담당자를 골라 주세요. (작성 화면 맨 위 · 필수)');
    UI.toErr('.compose__form');
  }

  function step2(w) {
    var t = R.templates[w.templateId];
    var errBox = w.errors.length ? '<div class="notice notice--warn' + UI.shake(w.shakeAt) + '" style="margin-bottom:14px">필수 칸 ' + w.errors.length + '개가 비었습니다: ' +
      w.errors.map(function (k) { return k === '_owner' ? '보고서 담당자' : fieldOf(t, k).label; }).join(', ') + '</div>' : '';
    var aiN = Object.keys(w.ai).length;
    /* 왼쪽 = 보는 곳(A4 미리보기), 오른쪽 = 하는 곳(입력 + 버튼) — 화면 공통 "오른쪽 기둥" 규칙 */
    return '<div class="compose"><div class="compose__prev"><div class="prev-tool"><span class="muted">미리보기 (실제 출력 모양) · <span class="t-pc">오른쪽</span><span class="t-m">위</span>에 쓰면 바로 바뀝니다. 인쇄·PDF는 완성한 뒤에</span><span class="pz t-m" role="group" aria-label="미리보기 확대"><button type="button" data-action="wiz.pz" data-d="-1" aria-label="축소">－</button><button type="button" class="pz__pct" data-action="wiz.pz" data-d="0" aria-label="폭 맞춤">100%</button><button type="button" data-action="wiz.pz" data-d="1" aria-label="확대">＋</button></span></div><div class="zv" id="wizPrev"><div class="zv__box">' + R.paper(draftRep(w)) + '</div></div></div>' +
      '<div class="compose__side"><div class="compose__form' + (UI.shake(w.shakeAt) ? ' errs-' + UI.shake(w.shakeAt).trim() : '') + '">' +
      (w.mode === 'edit'
        ? '<div class="boxrow" style="margin-bottom:16px"><span style="font-size:.92em"><b>수정</b> — 바꾼 뒤 아래 <b>[저장]</b>을 누르면 반영됩니다. <b>[취소]</b>는 바꾼 것을 버립니다.</span></div>'
        : w.templateId === 'analysis' ? '<div class="boxrow" style="margin-bottom:16px;background:#F5F1FE;border-color:#DDD3FA"><span class="ai">자동 작성</span><span style="font-size:.92em">감지 기록에서 계산해 초안을 썼습니다. 숫자·그래프·표는 왼쪽 종이에 자동으로 들어가고, 여기서는 <b>넣을 특이사항과 결론, 할 일</b>만 확인하면 됩니다.</span></div>'
        : '<div class="boxrow" style="margin-bottom:16px;background:#F5F1FE;border-color:#DDD3FA"><span class="ai">AI 작성</span><span style="font-size:.92em">' + (aiN ? '감지 기록으로 <b>' + aiN + '칸</b>을 미리 채웠습니다. 맞는지 확인하고 수정해 주세요. ' : '연결된 감지가 없어 직접 채워 주세요. ') + '<span class="req-tag">필수</span> 칸은 꼭 채워야 완성됩니다.</span></div>') +
      errBox + ownerField(w) + (w.templateId === 'analysis' ? anForm(w) : t.sections.map(function (s) {
        return '<div class="fsec"><div class="fsec__t">' + U.esc(s.title) + '</div><div class="fgrid">' + s.fields.map(function (f) { return fieldHtml(w, f); }).join('') + '</div></div>';
      }).join('')) +
      (t.notice ? '<div class="notice" style="font-weight:600">※ ' + U.esc(t.notice) + '</div>' : '') +
      '</div>' + foot(w) + '</div></div>';
  }

  /* ---------- 3단계: 결재란 (출력해서 손으로 서명) ---------- */
  function step3(w) {
    var line = w.line.concat(w.external ? [{ role: '감리 확인', userId: SC.directory.externalApprover().id, external: true }] : []);
    var paper = '<div class="compose__prev"><div class="prev-tool"><span class="muted">완성할 문서 · 결재란은 출력해서 손으로 서명</span><span class="pz t-m" role="group" aria-label="미리보기 확대"><button type="button" data-action="wiz.pz" data-d="-1" aria-label="축소">－</button><button type="button" class="pz__pct" data-action="wiz.pz" data-d="0" aria-label="폭 맞춤">100%</button><button type="button" data-action="wiz.pz" data-d="1" aria-label="확대">＋</button></span></div><div class="zv" id="wizPrev"><div class="zv__box">' + R.paper(draftRep(w)) + '</div></div></div>';
    return '<div class="compose">' + paper + '<div class="compose__side"><div class="compose__form">' +
      '<h1 class="h1" style="margin-bottom:6px">결재란 확인</h1><p class="muted" style="margin-bottom:14px">결재란에 들어갈 직위와 이름입니다. 설정 › 결재란 기본값에서 왔고, 이번 문서만 바꿀 수 있습니다.</p>' +
      '<div class="aline">' + line.map(function (l, i) {
        return (i ? '<div class="aline__arrow">→</div>' : '') + '<div class="aline__row' + (l.external ? ' is-ext' : '') + '"><span class="aline__no">' + (i + 1) + '</span><b style="width:70px">' + U.esc(l.role) + '</b>' +
          (l.fixed || l.external ? '<span>' + (l.userId ? U.esc(S.sel.user(l.userId).name) + ' · ' + U.esc(S.sel.user(l.userId).role) : '<span class="muted">담당자를 먼저 고르세요</span>') + (l.external ? ' <span class="badge badge--draft">외부 · ' + U.esc(S.sel.user(l.userId).org) + '</span>' : '') + '</span>'
            : '<div class="pills pills--sm aline__pick" role="radiogroup" aria-label="' + U.esc(l.role) + ' 담당">' + SC.directory.approvers().map(function (u) { return '<button type="button" role="radio" aria-checked="' + (u.id === l.userId) + '" class="' + (u.id === l.userId ? 'is-on' : '') + '" data-action="wiz.linePick" data-i="' + i + '" data-v="' + u.id + '">' + U.esc(u.name) + ' · ' + U.esc(u.role) + '</button>'; }).join('') + '</div>') +
        '</div>';
      }).join('') + '</div>' +
      '<label class="boxrow" style="margin-top:14px;cursor:pointer"><input type="checkbox" class="chk" data-change="wiz.external"' + (w.external ? ' checked' : '') + '><span><b>감리 확인 칸 추가</b><br><span class="muted" style="font-size:.9em">결재란 맨 끝에 외부(감리) 칸이 생깁니다</span></span></label>' +
      '<div class="boxrow" style="margin-top:10px"><span><b>완성하면</b><br><span class="muted" style="font-size:.9em">이 모양 그대로 PDF가 만들어집니다. 출력해서 결재란에 서명하세요. 전자 결재는 안전톡 연동 때 함께 붙입니다</span></span></div>' +
      '</div>' + foot(w) + '</div></div>';
  }

  /* ---------- 4단계: 완성 ---------- */
  function step4(w) {
    var r = S.sel.report(w.reportId), line = r.approvalLine;
    return '<div class="done"><div class="done__ic">✓</div><h1 class="h1">보고서를 완성했습니다</h1>' +
      '<p class="muted" style="margin-top:6px">[인쇄 · PDF]로 출력해서 결재란에 서명하세요.</p>' +
      '<dl class="done__meta"><dt>문서번호</dt><dd>' + U.esc(r.docNo) + '</dd><dt>양식</dt><dd>' + R.templates[r.templateId].name + '</dd><dt>상태</dt><dd>' + UI.reportBadge(r.status) + '</dd>' +
        '<dt>결재란</dt><dd>' + line.map(function (l) { return U.esc(l.role) + ' ' + U.esc(S.sel.user(l.userId).name); }).join(' → ') + '</dd></dl>' +
      '<p class="muted">보고서 메뉴에서 언제든 다시 출력하거나 수정할 수 있습니다.</p></div>';
  }

  /* =============== 도우미 =============== */
  function fieldOf(t, key) { var f = null; t.sections.forEach(function (s) { s.fields.forEach(function (x) { if (x.key === key) f = x; }); }); return f; }
  function draftRep(w) {
    var r = w.reportId ? S.sel.report(w.reportId) : null;
    return { id: w.reportId, templateId: w.templateId, data: w.data, eventIds: w.eventIds, status: r ? r.status : 'draft', docNo: r ? r.docNo : null,
      approvalLine: w.line.concat(w.external ? [{ role: '감리 확인', userId: SC.directory.externalApprover().id, external: true }] : []), createdAt: r ? r.createdAt : S.get().today };
  }
  function refreshPreview() { var p = U.$('#wizPrev .zv__box'); if (p) { p.innerHTML = R.paper(draftRep(W())); SC.app.fitPapers(); } }   // 글자 칠 때: 문서만 바꾸고 확대·위치는 그대로
  function edited(key) { delete W().ai[key]; W().errors = W().errors.filter(function (k) { return k !== key; }); }
  function validate(w) {
    var t = R.templates[w.templateId], miss = w.owner ? [] : ['_owner'];
    t.sections.forEach(function (s) { s.fields.forEach(function (f) {
      if (!f.req) return; var v = w.data[f.key];
      var empty = v == null || v === '' || (Array.isArray(v) && !v.length) || (f.type === 'risk' && !(v.l && v.s)) || (f.type === 'photo' && (!v || v.kind === 'pending'));
      if (empty) miss.push(f.key);
    }); });
    return miss;
  }
  function start(templateId, eventIds, step, an) {
    var w = { step: step || 1, templateId: templateId || null, eventIds: eventIds || [], injured: null, data: {}, ai: {}, errors: [], line: [], external: false, reportId: null, an: an || null };
    if (!templateId && w.eventIds.length) {
      var e = S.sel.event(w.eventIds[0]);
      if (R.ASK_INJURY.indexOf(e.type) < 0) w.templateId = R.recommend(e.type);
    }
    if (w.templateId === 'analysis' && !w.an) w.an = defaultAn();
    if (w.step >= 2) fill(w);
    S.ui({ wizard: w });
  }
  function fill(w) {
    var p = w.templateId === 'analysis' ? R.prefillAnalysis(w.an || defaultAn()) : R.prefill(w.templateId, w.eventIds);
    w.data = p.data; w.ai = p.ai; w.errors = []; var dl = R.defaultLine(w.templateId, w.data, w.eventIds); w.line = dl.line; w.external = dl.external;
    w.owner = w.owner || ''; if (w.line[0] && w.line[0].role === '작성') w.line[0].userId = w.owner || null;   // 담당자는 사람이 직접 고름 (기본값 없음, 작성 화면 맨 위 필수 칸 — 고른 값 유지)
  }
  /** 기간을 정하지 않고 시작한 경우: 지난달 · 현장 전체 · 보통 이상 특이사항 (1단계에서 바꿈) */
  function defaultAn() { var T = SC.stats, a = T.shift('month', S.get().today, -1); return { unit: 'month', anchor: a, scope: 'all', picks: null }; }
  /** 1단계 → 2단계. 같은 기간·범위로 돌아왔으면 고친 글은 그대로 두고 고른 특이사항만 맞춤, 바뀌었으면 새로 채움 */
  function anFill(w) {
    var q = w.an, an = w.data && w.data._an;
    if (an && an.q.unit === q.unit && an.q.anchor === q.anchor && an.q.scope === q.scope) { an.findings.forEach(function (f) { f.on = q.picks.indexOf(f.id) >= 0; }); anRetext(w); return; }
    fill(w);
  }
  function persist(w) {
    var rep = w.reportId ? S.sel.report(w.reportId) : { templateId: w.templateId, eventIds: w.eventIds };
    rep.templateId = w.templateId; rep.data = w.data; rep.eventIds = w.eventIds; rep.ownerId = w.owner || null;
    rep.approvalLine = w.line.concat(w.external ? [{ role: '감리 확인', userId: SC.directory.externalApprover().id, external: true }] : []);
    return SC.api.saveReport(rep).then(function (r) { w.reportId = r.id; return r; });
  }

  /* =============== 동작 =============== */
  SC.actions.register({
    'report.new': function (d) { start(null, d.event ? [+d.event] : []); },
    'report.fromSelected': function () {
      var sel = S.get().ui.histSelected;
      if (!sel.length) { UI.toast('표에서 이벤트를 먼저 골라 주세요.'); return; }
      start(null, sel.slice());
    },
    /** v102 [기간 분석 보고서 만들기] — 어디서 누르든 1단계 "기간·특이사항 선택"부터.
     *  d.from: 'analysis' = 위험 분석(보던 기간·범위·고른 특이사항 그대로) / 'stats' = 기간별 통계(보던 기간) / d.unit+d.anchor = 정기 보고서 줄 · 그 밖 = 지난달 */
    'report.analysis': function (d) {
      var st = S.get(), p = st.ui.period, T = SC.stats, an = defaultAn();
      if (d && d.unit) an = { unit: d.unit, anchor: d.anchor, scope: 'all', picks: null };
      else if (d && (d.from === 'analysis' || d.from === 'stats') && p.unit !== 'day') {
        an = { unit: p.unit, anchor: p.anchor, scope: d.from === 'analysis' ? (st.ui.anScope || 'all') : 'all', picks: null };
        var pk = st.ui.anPicks; if (d.from === 'analysis' && pk && pk.key === p.unit + '|' + p.anchor + '|' + an.scope) an.picks = pk.ids.slice();
      }
      start('analysis', [], 1, an);
    },
    'report.daily': function () {
      /* 위험기록 › 기간별 통계에서 고른 날 (일별일 때) */
      var p = S.get().ui.period, dd = p && p.unit === 'day' ? p.anchor : S.get().today;
      start('daily', S.get().events.filter(function (e) { return e.date === dd; }).map(function (e) { return e.id; }), 1);   // 양식 선택부터 (담당자는 작성 화면에서)
    },
    'report.edit': function (d) {
      var r = S.sel.report(+d.id);
      /* 이 보고서의 담당자 — 그려지기 전에 넣어야 칩에 보임. 지금 목록에 없는 사람(삭제됨)이면 비움 → 다시 골라야 저장 */
      var own = r.ownerId !== undefined ? (r.ownerId || '') : (r.authorId || '');
      if (own && !SC.directory.members().some(function (m) { return m.id === own; })) own = '';
      var line = (r.approvalLine || R.defaultLine(r.templateId, r.data, r.eventIds).line).filter(function (l) { return !l.external; }).map(function (l) { return Object.assign({}, l); });
      if (line[0] && line[0].role === '작성') line[0].userId = own || null;
      var w = { step: 2, templateId: r.templateId, eventIds: r.eventIds.slice(), injured: null, data: U.clone(r.data), ai: {}, errors: [], line: line,
        external: (r.approvalLine || []).some(function (l) { return l.external; }), reportId: r.id, mode: 'edit', owner: own };
      w.orig = JSON.stringify({ d: w.data, l: w.line, x: w.external });   // 취소할 때 비교할 처음 내용
      S.ui({ wizard: w });
    },
    'report.print': function (d) { R.print(S.sel.report(+d.id)); },

    'wiz.close': function () {
      var w = W();
      /* 담당자 없이 [나중에 하기]: 저장은 못 함 → 1번째 = 담당 칸 흔들기·안내, 한 번 더 = 저장하지 않고 닫기 */
      if ((w.step === 2 || w.step === 3) && !w.owner) {   /* 공통 확인창: 고를 길(담당자 선택)과 그만둘 길 둘 다 */
        UI.confirm({ title: '저장하지 않고 닫을까요?', msg: '담당자가 없어 작성 중으로 저장할 수 없습니다. 담당자를 고르면 저장됩니다.', cancel: '담당자 선택', ok: '저장 안 하고 닫기', danger: true })
          .then(function (y) { if (y) { S.ui({ wizard: null }); UI.toast('저장하지 않고 닫았습니다.'); } else needOwner(W(), '보고서 담당자를 골라 주세요. (작성 화면 맨 위 · 필수)'); });
        return;
      }
      if (w.step === 2 || w.step === 3) persist(w).then(function () { UI.toast('작성 중으로 저장했습니다. 보고서 메뉴에서 이어서 쓸 수 있습니다.'); });
      S.ui({ wizard: null });
    },
    'wiz.injured': function (d) { var inj = d.v === '1'; setW({ injured: inj, templateId: R.recommend(S.sel.event(W().eventIds[0]).type, inj) }, true); SC.actions.run('wiz.next'); },
    'wiz.tpl': function (d) { setW({ templateId: d.id, an: null }); },
    /* v102 기간 분석 1단계 */
    'wiz.anPickTpl': function () { setW({ an: defaultAn(), fromPicker: true }); },
    'wiz.anBackTpl': function () { setW({ an: null }); },
    'wiz.anUnit': function (d) { var w = W(); w.an = { unit: d.v, anchor: SC.stats.shift(d.v, S.get().today, -1), scope: w.an.scope, picks: null }; S.notify(); },   // 단위를 바꾸면 "지난 주·달·분기…"(다 끝난 기간)부터
    'wiz.anMove': function (d) { var q = W().an; q.anchor = SC.stats.shift(q.unit, q.anchor, +d.d); q.picks = null; S.notify(); },
    'wiz.anScope': function (d, el) { var q = W().an; q.scope = el.value; q.picks = null; S.notify(); },
    'wiz.anPick': function (d, el) { var p = W().an.picks, i = p.indexOf(d.id); if (el.checked && i < 0) p.push(d.id); if (!el.checked && i >= 0) p.splice(i, 1); S.notify(); },
    'wiz.anOpenEx': function (d) { var r = S.sel.report(+d.id); S.ui({ wizard: null }, true); if (r.status === 'done') { S.ui({ reportId: r.id, repOpen: r.id }, true); SC.router.go('reports/docs'); UI.flash('#screen-reports .ritem[data-flip="r' + r.id + '"]'); } else SC.actions.run('report.edit', { id: r.id }); },
    'wiz.showAll': function () { SC.ui.flip('.wiz', function () { setW({ showAll: true }); }); },
    'wiz.back': function () { setW({ step: W().step - 1, errors: [] }); },
    /** 수정: 취소 = 바꾼 게 없으면 바로 닫고, 있으면 공통 확인창 "수정한 내용을 버릴까요?" */
    'wiz.cancel': function () {
      var w = W();
      if (!dirty(w)) { S.ui({ wizard: null }); return; }
      UI.confirm({ title: '수정한 내용을 버릴까요?', msg: '보고서는 수정하기 전 그대로 남습니다.', cancel: '계속 수정', ok: '버리기', danger: true })
        .then(function (y) { if (y) { S.ui({ wizard: null }); UI.toast('수정한 내용을 버렸습니다.'); } });
    },
    /** 수정: 저장 = 수정한 그대로 저장하고 닫기. 완성된 보고서는 필수 칸이 비면 막음(규칙 D) */
    'wiz.save': function () {
      var w = W(), r = S.sel.report(w.reportId);
      if (!w.owner) { needOwner(w, '보고서는 담당자가 있어야 저장할 수 있습니다.'); return; }
      if (r && r.status === 'done') {
        var miss = validate(w);
        if (miss.length) { setW({ errors: miss, shakeAt: Date.now() }); UI.toast('완성된 보고서라 필수 칸 ' + miss.length + '개를 채워야 저장할 수 있습니다.'); UI.toErr('.compose__form'); return; }
      }
      if (!dirty(w)) { S.ui({ wizard: null }); return; }
      var id = w.reportId;
      persist(w).then(function () { S.ui({ wizard: null, reportId: id }); UI.flash('#screen-reports .ritem[data-flip="r' + id + '"]'); UI.toast(r && r.status === 'done' ? '수정한 내용을 저장했습니다. PDF도 새 내용으로 바뀝니다.' : '작성 중으로 저장했습니다.'); });
    },
    'wiz.next': function () {
      var w = W();
      if (w.step === 1) {
        if (w.templateId === 'analysis') anFill(w); else fill(w);
        setW({ step: 2 }); return;
      }
      if (w.step === 2) {
        var miss = validate(w);
        if (miss.length) {   /* 규칙 D: 막고, 빈 칸들을 흔들고, 첫 빈 칸으로 */
          setW({ errors: miss, shakeAt: Date.now() }); UI.toast('필수 칸 ' + miss.length + '개를 채워 주세요.');
          UI.toErr('.compose__form'); return;
        }
        persist(w).then(function () { setW({ step: 3, errors: [] }); });
      }
    },
    'wiz.input': function (d, el) { W().data[d.key] = el.value; edited(d.key); var w = W(), sv = U.$('.wiz__saved'); if (w.mode === 'edit' && sv) sv.textContent = dirty(w) ? '● 수정한 내용이 있습니다 — [저장]을 눌러야 바뀝니다' : '수정 중 · 아직 바꾼 것 없음'; el.classList.remove('is-err'); refreshPreview(); },
    /* 휴대폰 미리보기 확대 [－][100%][＋] (두 손가락 벌리기·두 번 탭과 같은 확대 · 공통 모듈 SC.ui.zoomer) */
    'wiz.pz': function (d) { SC.app.prevZoom(+d.d); },
    'wiz.radio': function (d) { W().data[d.key] = d.v; edited(d.key); S.notify(); },
    'wiz.pick': function (d) { var w = W(); w.data[d.key] = w.data[d.key] === d.v ? '' : d.v; edited(d.key); w.errors = w.errors.filter(function (k) { return k !== d.key; }); S.notify(); },
    'wiz.riskPick': function (d) { var w = W(), r = w.data.risk = Object.assign({}, w.data.risk || {}); r[d.part] = r[d.part] === d.v ? '' : d.v; edited('risk'); w.errors = w.errors.filter(function (k) { return k !== 'risk'; }); S.notify(); },
    'wiz.check': function (d, el) {
      var a = W().data[d.key] = (W().data[d.key] || []).slice(), i = a.indexOf(d.v);
      if (el.checked && i < 0) a.push(d.v); if (!el.checked && i >= 0) a.splice(i, 1);
      edited(d.key); S.notify();
    },
    'wiz.risk': function (d, el) { var r = W().data.risk = Object.assign({}, W().data.risk || {}); r[d.part] = el.value; edited('risk'); S.notify(); },
    /* v102 기간 분석 2단계: 특이사항 넣기·빼기 · 펼쳐 고치기 · AI로 다듬기 · 지난 결과 · 중점 관리 표 */
    'wiz.anOn': function (d, el) { var w = W(); w.data._an.findings[+d.i].on = el.checked; anRetext(w); S.notify(); },
    'wiz.anOpen': function (d) { var w = W(); w.anOpen = w.anOpen || {}; w.anOpen[d.id] = !w.anOpen[d.id]; S.notify(); },
    'wiz.anText': function (d, el) { W().data._an.findings[+d.i].text = el.value; refreshPreview(); },
    'wiz.anRec': function (d, el) {
      var w = W(), f = w.data._an.findings[+d.i]; f.rec = el.value;
      if (w.ai.planRows) (w.data.planRows || []).forEach(function (r) { if (r.fid === f.id) r.text = el.value; });   // 표를 직접 고치기 전이면 권고와 표가 같이 바뀜
      refreshPreview();
    },
    'wiz.anPhoto': function (d, el) { W().data._an.findings[+d.i].noPhoto = !el.checked; refreshPreview(); },
    /** AI로 해석 다듬기 — 실제: POST /api/insights/phrase { findings:[{id, kind, title, rule, 숫자들}] } → { texts:{id:문장} }.
     *  받은 문장 속 숫자가 계산값과 하나라도 다르면 그 특이사항은 기본 문장 그대로 둠. 시안: 미리 써 둔 예시 문장(insights.para(f, A, true)). 직접 고친 문장은 건드리지 않음 */
    'wiz.anPolish': function (d) {
      var w = W(), an = w.data._an;
      if (d.v === '0') { an.aiMode = false; S.notify(); return; }
      w.anBusy = true; S.notify();
      setTimeout(function () { var x = W(); if (!x || x !== w) return; w.anBusy = false; an.aiMode = true; S.notify(); UI.toast('AI가 해석을 다듬었습니다. 숫자는 계산값과 같습니다.'); }, 900);
    },
    'wiz.anVerdict': function (d) { var w = W(), r = w.data.prevResult.rows[+d.i]; r.verdict = r.verdict === d.v ? '' : d.v; if (w.ai.summary) w.data.summary = R.analysisSummary(w.data); S.notify(); },
    'wiz.planText': function (d, el) { var w = W(); w.data.planRows[+d.i].text = el.value; delete w.ai.planRows; refreshPreview(); },
    'wiz.planOwner': function (d, el) { W().data.planRows[+d.i].ownerId = el.value; refreshPreview(); },
    'wiz.planDue': function (d, el) { W().data.planRows[+d.i].due = el.value; refreshPreview(); },
    'wiz.planDel': function (d) { var w = W(); w.data.planRows.splice(+d.i, 1); delete w.ai.planRows; S.notify(); },
    'wiz.planAdd': function () { var w = W(); w.data.planRows.push({ text: '', ownerId: '', due: '' }); delete w.ai.planRows; S.notify(); setTimeout(function () { var l = U.$$('.anpl__t'); if (l.length) l[l.length - 1].focus(); }, 30); },
    'wiz.aiRedo': function (d) {
      if (W().templateId === 'analysis') { var w0 = W(); if (d.key === 'summary') { w0.data.summary = R.analysisSummary(w0.data); w0.ai.summary = true; S.notify(); UI.toast('고른 특이사항으로 다시 썼습니다.'); } return; }
      var p = R.prefill(W().templateId, W().eventIds);
      if (p.data[d.key] != null) { W().data[d.key] = p.data[d.key]; W().ai[d.key] = true; S.notify(); UI.toast('AI가 다시 썼습니다.'); }
    },
    'wiz.frame': function (d) { W().data[d.key] = Object.assign({}, W().data[d.key], { frame: +d.f }); S.notify(); },
    'wiz.upload': function (d) { W().data[d.key] = { kind: 'upload', eventId: W().eventIds[0] || S.get().events[0].id }; edited(d.key); S.notify(); UI.toast('사진을 올렸습니다. (예시)'); },
    'wiz.request': function (d) {
      var w = W(), e = S.sel.event(w.eventIds[0]), who = S.sel.user(e.assigneeId || 'u2');
      w.data[d.key] = { kind: 'pending' }; S.notify();
      SC.api.requestPhoto(e.id, who.id).then(function () { UI.toast(who.name + '님에게 사진 요청 문자를 보냈습니다.'); });
      setTimeout(function () { if (W() && W().data[d.key] && W().data[d.key].kind === 'pending') { W().data[d.key] = { kind: 'request', eventId: e.id }; edited(d.key); S.notify(); UI.toast(who.name + '님이 조치 후 사진을 보냈습니다.'); } }, 3000);
    },
    'wiz.linePick': function (d) { W().line[+d.i].userId = d.v; S.notify(); },
    /** 담당자 칩: 누르면 그 사람, 같은 칩을 다시 누르면 풀림 (비면 다시 필수 안내) */
    'wiz.owner': function (d) {
      var w = W(), v = w.owner === d.v ? '' : d.v; w.owner = v; if (w.line[0] && w.line[0].role === '작성') w.line[0].userId = v || null;
      w.errors = w.errors.filter(function (k) { return k !== '_owner'; }); S.notify();
    },
    'wiz.external': function (d, el) { setW({ external: el.checked }); },
        'wiz.print': function () { var w = W(); R.print(w.step === 4 ? S.sel.report(w.reportId) : draftRep(w)); },
    /** 완성 — 저장 + 상태 '완성' + PDF (출력해서 손 서명) */
    'wiz.submit': function () {
      var w = W();
      persist(w).then(function (r) { return SC.api.finishReport(r.id, r.approvalLine); }).then(function () { setW({ step: 4 }); UI.toast('보고서를 완성했습니다. [인쇄 · PDF]로 출력하세요.'); });
    },
    'wiz.gotoReport': function () { var id = W().reportId; S.ui({ wizard: null, reportId: id, repOpen: id }, true); SC.router.go('reports/docs'); UI.flash('#screen-reports .ritem[data-flip="r' + id + '"]'); }
  });

  R.wizard = { render: render, start: start };
})();
