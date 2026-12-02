/* =========================================================
   report/wizard.js — 보고서 작성 흐름 (화면 전체를 덮는 4단계)
     1 양식 고르기   감지 유형으로 추천 (쓰러짐 등은 "다친 사람 있나요?" 먼저 물음)
     2 내용 확인     왼쪽 입력 / 오른쪽 A4 미리보기 (AI가 미리 채운 칸에 AI 칩)
     3 결재란        결재란에 들어갈 직위·사람 확인 (+감리 확인 칸) → 완성 · PDF
     4 완성          문서번호, [인쇄 · PDF] — 출력해서 결재란에 손으로 서명
     전자 결재·서명은 하지 않음 (안전톡 연동 때 함께 — docs/03)
   상태: store.ui.wizard = { step, templateId, eventIds, injured, data, ai, errors, line, external, reportId }
   ========================================================= */
(function () {
  var S = SC.store, U = SC.util, UI = SC.ui, R = SC.report;
  var STEPS = ['양식 고르기', '내용 확인', '결재란', '완성'];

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
        '<ol class="wiz__steps">' + STEPS.map(function (s, i) { var n = i + 1; return '<li class="' + (n < w.step ? 'is-done' : n === w.step ? 'is-cur' : '') + '"><i>' + (n < w.step ? '✓' : n) + '</i>' + s + '</li>'; }).join('') + '</ol>' +
        '</div>' +
      '<div class="wiz__body">' + [step1, step2, step3, step4][w.step - 1](w) + '</div>' +
      (w.step === 2 || w.step === 3 ? '' : foot(w));   /* 2·3단계는 버튼 줄이 오른쪽 입력 기둥 맨 아래에 붙음 */
  }

  /* 버튼 줄: 누를 버튼은 전부 오른쪽 아래에 모음 (시선 한 곳) — 맨 오른쪽이 항상 "다음에 할 일"
     새로 쓰기   2단계 [나중에 하기] [← 양식 다시 고르기] [다음: 결재란 →]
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
    var back = w.step === 2 ? (edit ? '<button class="btn btn--lg" type="button" data-action="wiz.save">저장</button>' : '<button class="btn btn--lg" type="button" data-action="wiz.back">← 양식 다시 고르기</button>')
      : w.step === 3 ? '<button class="btn btn--lg" type="button" data-action="wiz.back">← 내용 수정</button>' : '';
    var next = w.step === 1 ? ''   /* 1단계: [작성] 버튼은 고른 양식 카드 안에 바로 뜸 (손이 덜 감) */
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
  function step1(w) {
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
        '<button type="button" class="btn btn--ghost btn--sm" style="margin-top:10px" data-action="wiz.showAll">다른 양식 직접 고르기</button></div>' : '') +
      /* 집중 규칙 E: "다친 사람이 있나요?"를 묻는 동안은 질문 하나만. 양식 카드는 [다른 양식 직접 고르기]를 눌러야 보임 */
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
          (on ? '<button type="button" class="btn btn--pri btn--lg tpl__go" data-action="wiz.next">이 양식으로 작성 →</button>' : '') + '</div>';
      }).join('') + '</div>') + '</div>';
  }

  /* ---------- 2단계: 입력칸 ---------- */
  /** 위험성 칩: 가능성(빈도) 1~5 · 중대성(강도) 1~4. 칩에 마우스를 올리면 기준 글 */
  function riskChips(part, name, list, cur) {
    return '<div class="risk__row"><span class="risk__l">' + U.esc(name) + '</span><div class="pills pills--sm" role="radiogroup" aria-label="' + U.esc(name) + '">' + list.map(function (o) {
      return '<button type="button" role="radio" aria-checked="' + (cur === o[0]) + '" class="' + (cur === o[0] ? 'is-on' : '') + '" data-action="wiz.riskPick" data-part="' + part + '" data-v="' + o[0] + '" title="' + U.esc(o[2]) + '">' + U.esc(o[1]) + '</button>'; }).join('') + '</div></div>';
  }
  function aiChip(w, f) { return w.ai[f.key] ? '<span class="ai">AI 작성</span>' : ''; }
  function fieldHtml(w, f) {
    var v = w.data[f.key], err = w.errors.indexOf(f.key) >= 0 ? ' is-err' : '', id = 'wf-' + f.key;
    var lab = '<span class="field__label"><label for="' + id + '">' + U.esc(f.label) + '</label>' + (f.req ? '<span class="req-tag">필수</span>' : '') + aiChip(w, f) +
      (f.ai && (f.type === 'textarea' || f.type === 'text') ? '<button type="button" class="ai-btn" data-action="wiz.aiRedo" data-key="' + f.key + '">↻ AI로 다시 쓰기</button>' : '') + '</span>';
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

  /* v100 기간 분석: 발견 고르기 + 해석 문장 (규칙 문장 / AI 문장 예시) — 보고서에 넣을 것만 체크, 문장은 바로 고침 */
  function anField(w) {
    var an = w.data._an, plain = function (h) { return String(h).replace(/<[^>]+>/g, ''); };
    if (!an) return '';
    return '<div class="field full"><span class="field__label">보고서에 넣을 발견 <span class="ai">자동 판정</span></span>' +
      '<div class="seg anmode" role="group" aria-label="해석 문장 쓰는 방식"><button type="button" class="' + (an.aiMode ? '' : 'is-on') + '" data-action="wiz.anMode" data-v="0">규칙 문장 (코드)</button><button type="button" class="' + (an.aiMode ? 'is-on' : '') + '" data-action="wiz.anMode" data-v="1">AI 문장 (예시)</button></div>' +
      '<p class="muted anmode__note">' + (an.aiMode ? 'AI는 코드가 계산한 숫자와 발견만 받아 문장을 풀어 씁니다. 문장 속 숫자가 계산값과 다르면 규칙 문장으로 되돌립니다. (지금 문장은 예시)' : '정해진 문장 틀에 계산값을 넣어 씁니다. 같은 기록이면 언제나 같은 문장입니다.') + '</p>' +
      (an.findings.length ? an.findings.map(function (f, i) {
        var tx = f.text != null ? f.text : plain(an.aiMode ? f.ai : f.rule);
        return '<div class="anf' + (f.on ? ' is-on' : '') + '"><label class="anf__h"><input type="checkbox" class="chk" data-change="wiz.anOn" data-i="' + i + '"' + (f.on ? ' checked' : '') + '><span class="ank ank--' + f.kind + '">' + U.esc(f.tag) + '</span><span>' + plain(f.title) + '</span></label>' +
          (f.on ? '<textarea class="inp" rows="3" aria-label="해석" data-input="wiz.anText" data-i="' + i + '">' + U.esc(tx) + '</textarea><label class="anf__rec"><b>권고</b><input class="inp" aria-label="권고" data-input="wiz.anRec" data-i="' + i + '" value="' + U.esc(f.rec) + '"></label>' : '') + '</div>';
      }).join('') : '<div class="boxrow">이 기간에는 평소와 크게 다른 점이 없었습니다. 기간 개요만 들어갑니다.</div>') + '</div>';
  }
  function anRetext(w) {   /* 사람이 고치지 않은 요약·할 일만 고른 발견에 맞춰 다시 씀 */
    var tx = R.analysisTexts(w.data._an); ['summary', 'plan'].forEach(function (k) { if (w.ai[k]) w.data[k] = tx[k]; });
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
        : '<div class="boxrow" style="margin-bottom:16px;background:#F5F1FE;border-color:#DDD3FA"><span class="ai">AI 작성</span><span style="font-size:.92em">' + (aiN ? '감지 기록으로 <b>' + aiN + '칸</b>을 미리 채웠습니다. 맞는지 확인하고 수정해 주세요. ' : '연결된 감지가 없어 직접 채워 주세요. ') + '<span class="req-tag">필수</span> 칸은 꼭 채워야 완성됩니다.</span></div>') +
      errBox + ownerField(w) + t.sections.map(function (s) {
        return '<div class="fsec"><div class="fsec__t">' + U.esc(s.title) + '</div><div class="fgrid">' + s.fields.map(function (f) { return fieldHtml(w, f); }).join('') + '</div></div>';
      }).join('') +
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
    if (w.step >= 2) fill(w);
    S.ui({ wizard: w });
  }
  function fill(w) {
    var p = w.templateId === 'analysis' ? R.prefillAnalysis(w.an || defaultAn()) : R.prefill(w.templateId, w.eventIds);
    w.data = p.data; w.ai = p.ai; w.errors = []; var dl = R.defaultLine(w.templateId, w.data, w.eventIds); w.line = dl.line; w.external = dl.external;
    w.owner = w.owner || ''; if (w.line[0] && w.line[0].role === '작성') w.line[0].userId = w.owner || null;   // 담당자는 사람이 직접 고름 (기본값 없음, 작성 화면 맨 위 필수 칸 — 고른 값 유지)
  }
  /** 양식 고르기에서 기간 분석을 바로 고른 경우: 지난달 · 현장 전체 · 보통 이상 발견 */
  function defaultAn() { var T = SC.stats, a = T.shift('month', S.get().today, -1); return { unit: 'month', anchor: a, scope: 'all', picks: null }; }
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
    /** v100 위험 분석 화면 [분석 보고서 만들기] — 고른 기간·범위·발견으로 바로 작성 화면 */
    'report.analysis': function () {
      var st = S.get(), p = st.ui.period, an = { unit: p.unit === 'day' ? 'week' : p.unit, anchor: p.anchor, scope: st.ui.anScope || 'all', picks: (st.ui.anPicks || {}).ids || null };
      start('analysis', [], 2, an);
    },
    'report.daily': function () {
      /* 위험기록 › 기간별 통계에서 고른 날 (일별일 때) */
      var p = S.get().ui.period, dd = p && p.unit === 'day' ? p.anchor : S.get().today;
      start('daily', S.get().events.filter(function (e) { return e.date === dd; }).map(function (e) { return e.id; }), 1);   // 양식 고르기부터 (담당자는 작성 화면에서)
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
      if ((w.step === 2 || w.step === 3) && !w.owner) {   /* 공통 확인창: 고를 길(담당자 고르기)과 그만둘 길 둘 다 */
        UI.confirm({ title: '저장하지 않고 닫을까요?', msg: '담당자가 없어 작성 중으로 저장할 수 없습니다. 담당자를 고르면 저장됩니다.', cancel: '담당자 고르기', ok: '저장 안 하고 닫기', danger: true })
          .then(function (y) { if (y) { S.ui({ wizard: null }); UI.toast('저장하지 않고 닫았습니다.'); } else needOwner(W(), '보고서 담당자를 골라 주세요. (작성 화면 맨 위 · 필수)'); });
        return;
      }
      if (w.step === 2 || w.step === 3) persist(w).then(function () { UI.toast('작성 중으로 저장했습니다. 보고서 메뉴에서 이어서 쓸 수 있습니다.'); });
      S.ui({ wizard: null });
    },
    'wiz.injured': function (d) { var inj = d.v === '1'; setW({ injured: inj, templateId: R.recommend(S.sel.event(W().eventIds[0]).type, inj) }, true); SC.actions.run('wiz.next'); },
    'wiz.tpl': function (d) { setW({ templateId: d.id }); },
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
        fill(w); setW({ step: 2 }); return;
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
    /* v100 기간 분석: 발견 넣기·빼기 · 문장 고치기 · 규칙/AI 문장 */
    'wiz.anOn': function (d, el) { var w = W(); w.data._an.findings[+d.i].on = el.checked; anRetext(w); S.notify(); },
    'wiz.anText': function (d, el) { W().data._an.findings[+d.i].text = el.value; refreshPreview(); },
    'wiz.anRec': function (d, el) { var w = W(); w.data._an.findings[+d.i].rec = el.value; refreshPreview(); },
    'wiz.anMode': function (d) {
      var w = W(), an = w.data._an, ai = d.v === '1'; if (an.aiMode === ai) return;
      var edited2 = an.findings.some(function (f) { return f.text != null; });
      var go = function () { an.aiMode = ai; an.findings.forEach(function (f) { delete f.text; }); S.notify(); };
      if (!edited2) { go(); return; }
      UI.confirm({ title: '고친 해석 문장을 버릴까요?', msg: '문장 쓰는 방식을 바꾸면 직접 고친 해석 문장이 새 문장으로 바뀝니다.', cancel: '그대로 두기', ok: '바꾸기' }).then(function (y) { if (y) go(); });
    },
    'wiz.aiRedo': function (d) {
      if (W().templateId === 'analysis') { var w0 = W(), tx = R.analysisTexts(w0.data._an); if (tx[d.key] != null) { w0.data[d.key] = tx[d.key]; w0.ai[d.key] = true; S.notify(); UI.toast('고른 발견으로 다시 썼습니다.'); } return; }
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
