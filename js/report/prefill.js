/* =========================================================
   report/prefill.js — 감지 이벤트로 보고서 칸을 미리 채우기 ("AI 작성")
   실제 개발: POST /api/reports/draft { templateId, eventIds } 를 부르면
   서버(VLM)가 아래와 같은 모양의 data 를 돌려주도록 합니다.
   지금은 코드로 조립합니다: 감지 기록(시각·장소·상황·확인자·한 일) + 유형별 문구 표(report/phrases.js)
   돌려주는 값: { data:{칸:값}, ai:{칸:true} }  ← ai 표시된 칸에 "AI" 칩이 붙음
   ========================================================= */
SC.report.prefill = (function () {
  var S = SC.store;

  var P = SC.report.phrases;   // 유형별 문구 표 (report/phrases.js) — 문구는 거기서만 고침

  function place(c) { return S.sel.zoneName(c.zone) + ' · ' + c.name + ' 부근'; }

  function story(e, c) {
    var st = S.get();
    var s = e.date + ' ' + e.time + '경 ' + S.sel.zoneName(c.zone) + ' ' + c.name + ' 영상에서 AI가 "' + S.sel.typeName(e.type) + '"을(를) 감지함 (확신도 ' + e.conf + '%).\n' + e.summary;
    if (e.ackAt) s += '\n' + e.ackAt + ' 확인하고 현장 조치함.';   // 사람 이름은 넣지 않음 — 담당자는 보고서에서 고름
    return s;
  }

  function run(templateId, eventIds) {
    var st = S.get();
    var evs = eventIds.map(S.sel.event).filter(Boolean);
    var e = evs[0], data = {}, ai = {};
    function set(k, v) { if (v == null || v === '') return; data[k] = v; ai[k] = true; }

    if (templateId === 'daily') {
      var day = e ? e.date : st.today;
      set('date', day); set('site', st.site.name);
      var list = st.events.filter(function (x) { return x.date === day; });
      data._dayEventIds = list.map(function (x) { return x.id; });
      data.photoBefore = list[0] ? { kind: 'snapshot', eventId: list[0].id, frame: 0 } : null;
      data.photoAfter = list[1] ? { kind: 'snapshot', eventId: list[1].id, frame: 0 } : null;
      var dn = dailyText(list);
      set('notes', dn.notes); set('plan', dn.plan);
      data.title = '위험 감지 일일 보고 (' + day.slice(5) + ')';
      return { data: data, ai: ai };
    }
    if (!e) return { data: { title: SC.report.templates[templateId].name }, ai: {} };

    var c = S.sel.camera(e.cameraId), t = P.of(e.type);
    data.title = S.sel.typeName(e.type) + ' — ' + c.name + ' (' + e.date.slice(5) + ')' + (evs.length > 1 ? ' 외 ' + (evs.length - 1) + '건' : '');
    set('date', e.date); set('time', e.time); set('place', place(c)); set('eventType', e.type);
    data.photoBefore = { kind: 'snapshot', eventId: e.id, frame: 0 };
    /* 처리 서랍에서 올린 조치 사진이 있으면 "조치 후 사진" 칸에 바로 (v63) */
    var withPhoto = evs.filter(function (x) { return x.photos && x.photos.length; })[0];
    data.photoAfter = withPhoto ? { kind: 'upload', eventId: withPhoto.id, url: withPhoto.photos[0].url } : null;
    /* 사람 칸(점검자·조치자·대책 담당 등)은 미리 채우지 않음 — 보고서 담당자가 직접 고름 */

    var stories = evs.map(function (x) { return story(x, S.sel.camera(x.cameraId)); }).join('\n\n');
    set('story', stories);
    set('finding', evs.map(function (x) { var cc = S.sel.camera(x.cameraId); return '[' + x.time + ' ' + cc.name + '] ' + x.summary; }).join('\n'));
    set('basis', t.basis);
    if (t.risk) set('risk', { l: t.risk.l, s: t.risk.s });
    if (t.cond.length) set('unsafeCond', t.cond.slice());
    if (t.act.length) data.unsafeAct = t.act.slice();   // 행동 원인은 사람이 확인하도록 AI 표시 안 함
    set('measures', P.measuresText(e.type));
    if (e.actions && e.actions.length) {
      set('result', e.actions.join(', ') + (e.memo ? '\n' + e.memo : '') + (e.doneAt ? '\n(' + e.doneAt + ' 조치 완료)' : ''));
      set('firstAid', e.actions.join(', ') + (t.immediate.length ? '\n' + t.immediate[0] : ''));
    }
    if (e.status === 'done') set('doneDate', e.date);
    data.urgency = t.urgency || '당일';
    if (templateId === 'accident') { data.injury = ''; data.reportedTo = ['현장소장']; }
    return { data: data, ai: ai };
  }

  /** 일일 보고서 특이사항 · 익일 계획 — 그날 감지 기록을 세어 문장으로 조립 (AI 없이 코드로) */
  function dailyText(list) {
    var st = S.get(), live = list.filter(function (e) { return e.status !== 'false'; });
    var cnt = function (s) { return list.filter(function (e) { return e.status === s; }).length; };
    if (!list.length) return { notes: '감지된 위험이 없었습니다.', plan: '평소대로 TBM 진행' };
    var notes = ['총 ' + list.length + '건 감지 (완료 ' + cnt('done') + ' · 조치 중 ' + cnt('doing') + ' · 확인 필요 ' + cnt('open') + ' · 오탐 ' + cnt('false') + ').'];
    /* 유형별로 묶어 많은 순 */
    var by = {};
    live.forEach(function (e) { (by[e.type] = by[e.type] || []).push(e); });
    var types = Object.keys(by).sort(function (a, b) { return by[b].length - by[a].length; });
    var plan = [];
    types.forEach(function (ty) {
      var es = by[ty], t = P.of(ty);
      var cams = top(es.map(function (e) { return S.sel.camera(e.cameraId).name; })), hrs = top(es.map(function (e) { return e.time.slice(0, 2); }));
      var where = S.sel.zoneName(S.sel.camera(es[0].cameraId).zone) + ' ' + cams.k;
      var line = t.name + ' ' + es.length + '건';
      if (es.length > 1) line += ' — ' + (cams.n === es.length ? '모두 ' + cams.k : cams.k + '에서 ' + cams.n + '건') + (hrs.n > 1 ? ', ' + +hrs.k + '시대에 ' + hrs.n + '건' : '') + '.';
      else line += ' — ' + es[0].time + ' ' + cams.k + (es[0].status === 'done' ? ', 조치 완료(' + (es[0].actions || []).join(', ') + ').' : ', ' + (es[0].status === 'open' ? '아직 미확인.' : '조치 중.'));
      if (t.daily && t.daily.note && (es.length > 1 || SC.groups.isSevere(ty))) line += ' ' + t.daily.note;
      notes.push(line);
      if (t.daily && t.daily.plan) plan.push(t.daily.plan.replace('{where}', where));
    });
    var fl = list.filter(function (e) { return e.status === 'false'; });
    if (fl.length) { var fr = top(fl.map(function (e) { return (e.falseReason || '').split(' — ')[0]; })); notes.push('오탐 ' + fl.length + '건 — 이유: ' + fr.k + (fr.n < fl.length ? ' 외' : '') + '. AI 학습 자료로 저장됨.'); }
    var left = list.filter(function (e) { return e.status === 'open' || e.status === 'doing'; });
    if (left.length) plan.unshift('남은 ' + left.length + '건(' + left.map(function (e) { return S.sel.typeName(e.type) + ' ' + e.time; }).slice(0, 3).join(', ') + (left.length > 3 ? ' 외' : '') + ') 오전 중 마무리');
    plan.push('TBM 주제: ' + (P.of(types[0]).education[0] || '오늘 감지 사례 공유'));
    return { notes: notes.join('\n'), plan: plan.slice(0, 4).map(function (x, i) { return (i + 1) + ') ' + x; }).join('\n') };
  }
  /** 가장 많이 나온 값과 횟수 */
  function top(arr) {
    var m = {}, k = '', n = 0;
    arr.forEach(function (x) { m[x] = (m[x] || 0) + 1; if (m[x] > n) { n = m[x]; k = x; } });
    return { k: k, n: n };
  }

  return run;
})();

/** 문서 번호: SC-양식코드-날짜-번호  예) SC-NM-20261021-001 */
SC.report.docNo = function (rep) {
  var t = SC.report.templates[rep.templateId];
  return 'SC-' + t.code + '-' + String(rep.createdAt || SC.store.get().today).replace(/-/g, '') + '-' + String(rep.id).padStart(3, '0');
};

/** 기본 결재란 = 작성(나) + 관리 › 결재란에 정한 단계
 *  pick: fixed(정한 사람) | assignee(감지 처리한 사람)
 *  돌려줌: { line:[{role,userId,fixed?}], external:boolean } */
SC.report.defaultLine = function (templateId, data, eventIds) {
  var st = SC.store.get(), def = st.approvalDefaults[templateId] || { steps: [], external: false };
  var e = eventIds && eventIds.length ? SC.store.sel.event(eventIds[0]) : null;
  var assignee = (data && data.doneBy) || null;   // 보고서에서 고른 조치자만 (처리 화면에는 담당자 없음)
  var line = [{ role: '작성', userId: st.me.id, fixed: true }].concat(def.steps.map(function (s) {
    var id = s.userId;
    if (s.pick === 'assignee' && assignee) id = assignee;
    if (id === st.me.id && s.pick !== 'fixed') id = s.userId;   // 내가 나를 검토하지 않게
    return { role: s.role, userId: id };
  }));
  return { line: line, external: !!def.external };
};

/* ---------------------------------------------------------
   v100 · v102 기간 분석 보고서 채우기 — core/insights.js 결과를 굳혀 data._an 에 넣음
   q = { unit, anchor, scope, picks:[특이사항 id] | null(보통 이상 자동) }
   data = { _an(굳힌 분석), title, summary(결론), planRows[{text, ownerId, due, kind, k, h, base}], ask(건의), prevResult }
   --------------------------------------------------------- */
SC.report.prefillAnalysis = function (q) {
  var I = SC.insights, A = I.analyze(q.unit, q.anchor, q.scope);
  var picks = q.picks || A.list.filter(function (f) { return f.s >= 2; }).map(function (f) { return f.id; });
  var an = I.snapshot(A, picks); an.q = { unit: q.unit, anchor: q.anchor, scope: q.scope }; an.aiMode = false;
  var data = { _an: an, summary: '', planRows: [], ask: '', prevResult: SC.report.analysisPrev(A) };
  data.summary = SC.report.analysisSummary(data); data.planRows = SC.report.analysisPlan(data);
  data.title = (q.scope === 'all' ? '' : an.scopeName + ' ') + an.label + ' 위험 감지 분석';
  return { data: data, ai: { summary: true, planRows: true } };
};
/** 같은 단위·같은 범위의 보고서 찾기 (from = 기간 첫날) */
SC.report.analysisFind = function (unit, from, scope, exceptId) {
  return SC.store.get().reports.filter(function (r) { var a = r.templateId === 'analysis' && r.data && r.data._an; return a && r.id !== exceptId && a.unit === unit && a.from === from && a.scope === scope; })[0] || null;
};
/** 지난 기간 중점 관리 결과 — 바로 앞 기간의 완성한 분석 보고서(같은 단위·범위)가 있으면 그 표의 항목을 이번 기간 숫자와 비교 */
SC.report.analysisPrev = function (A) {
  var pr = SC.insights.rangeOf(A.r.unit, SC.stats.shift(A.r.unit, A.r.from, -1)), rep = SC.report.analysisFind(A.r.unit, pr.from, A.sc);
  if (!rep || rep.status !== 'done' || !(rep.data.planRows || []).length) return null;
  return { label: rep.data._an.label, docNo: rep.docNo || '', rows: SC.insights.followUp(A, rep.data.planRows) };
};
/** 결론 — 첫 줄 = 전체 숫자, 다음 = 고른 특이사항(나쁜 것 먼저, 개선은 한 줄), 지난 기간 결과 한 줄 */
SC.report.analysisSummary = function (data) {
  var an = data._an, k = an.kpi, plain = function (h) { return String(h).replace(/<[^>]+>/g, ''); }, on = an.findings.filter(function (f) { return f.on; });
  var chg = k.prev ? Math.round((k.n - k.prev) / k.prev * 100) : 0;
  var out = [an.label + ' ' + an.scopeName + ' 감지는 ' + k.n + '건(오탐 뺌)' + (k.prev ? '으로 ' + k.prevName + '보다 ' + Math.abs(chg) + '% ' + (chg >= 0 ? '늘었습니다' : '줄었습니다') : '입니다') + '.' +
    (k.done != null ? ' 조치 완료율 ' + SC.insights.pct(k.done, k.n) + '%' + (k.open ? ', 남은 미조치 ' + k.open + '건' : '') + '.' : '')];
  on.filter(function (f) { return f.kind !== 'down'; }).slice(0, 3).forEach(function (f) { out.push(plain(f.title) + '.'); });
  on.filter(function (f) { return f.kind === 'down'; }).slice(0, 1).forEach(function (f) { out.push('개선: ' + plain(f.title) + '.'); });
  if (!on.length) out.push('평소와 크게 다른 점은 없었습니다.');
  var pr = data.prevResult; if (pr) { var g = pr.rows.filter(function (r) { return r.verdict === '개선' || r.verdict === '유지' || r.verdict === '완료'; }).length; out.push('지난 기간 중점 관리 ' + pr.rows.length + '건 중 ' + g + '건 개선·유지.'); }
  return out.map(function (x) { return '· ' + x; }).join('\n');
};
/** 다음 기간 중점 관리 표 — 고른 특이사항의 권고가 한 줄씩 (담당·기한은 사람이). 다음 보고서가 kind·k·base 로 결과를 자동 비교 */
SC.report.analysisPlan = function (data) {
  var an = data._an, on = an.findings.filter(function (f) { return f.on; }), due = an.to ? SC.insights.rangeOf(an.unit, SC.stats.shift(an.unit, an.from, 1)).to : '';
  var rows = on.filter(function (f) { return f.kind !== 'down'; }).slice(0, 5).concat(on.filter(function (f) { return f.kind === 'down'; }).slice(0, 1))
    .map(function (f) { return { text: f.rec, ownerId: '', due: due, kind: f.kind, k: f.k, h: f.h, base: f.base, fid: f.id }; });
  if (an.kpi.open) rows.push({ text: '남은 미조치 ' + an.kpi.open + '건 마무리', ownerId: '', due: '' });
  return rows;
};
