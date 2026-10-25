/* =========================================================
   core/stats.js — 기간 계산 + 집계 (위험기록 › 위험 분석 · 기간별 통계)
   기간 = 일별 · 월별 · 분기별 · 반기별 · 연간. 화면은 이 모듈만 부름.
   지난 날 = store.statsDays(서버 일별 집계, GET /api/stats?from&to), 오늘 = 지금 감지 기록에서 바로 셈.
   ========================================================= */
SC.stats = (function () {
  var S = SC.store;
  var UNITS = [['day', '일별'], ['month', '월별'], ['quarter', '분기별'], ['half', '반기별'], ['year', '연간']];
  var WD = '일월화수목금토';
  var FIRST = '2025-01-01';   // 기록 시작일 (이보다 앞으로는 못 감)

  function parse(s) { var p = s.split('-'); return new Date(+p[0], +p[1] - 1, +p[2]); }
  function fmt(d) { return d.getFullYear() + '-' + ('0' + (d.getMonth() + 1)).slice(-2) + '-' + ('0' + d.getDate()).slice(-2); }

  /** 기준 날짜가 들어 있는 기간 { unit, from, to, label, short } */
  function range(unit, anchor) {
    var a = parse(anchor), y = a.getFullYear(), m = a.getMonth(), f, t, label, short;
    if (unit === 'month') { f = new Date(y, m, 1); t = new Date(y, m + 1, 0); label = y + '년 ' + (m + 1) + '월'; short = '지난달'; }
    else if (unit === 'quarter') { var q = Math.floor(m / 3); f = new Date(y, q * 3, 1); t = new Date(y, q * 3 + 3, 0); label = y + '년 ' + (q + 1) + '분기 (' + (q * 3 + 1) + '~' + (q * 3 + 3) + '월)'; short = '지난 분기'; }
    else if (unit === 'half') { var h = m < 6 ? 0 : 1; f = new Date(y, h * 6, 1); t = new Date(y, h * 6 + 6, 0); label = y + '년 ' + (h ? '하반기 (7~12월)' : '상반기 (1~6월)'); short = '지난 반기'; }
    else if (unit === 'year') { f = new Date(y, 0, 1); t = new Date(y, 11, 31); label = y + '년'; short = '지난해'; }
    else { unit = 'day'; f = t = a; label = fmt(a) + ' (' + WD[a.getDay()] + ')'; short = '전날'; }
    return { unit: unit, from: fmt(f), to: fmt(t), label: label, short: short };
  }
  /** 기간 하나 앞(-1)·뒤(+1)의 기준 날짜 */
  function shift(unit, anchor, dir) {
    var a = parse(anchor);
    if (unit === 'day') a.setDate(a.getDate() + dir);
    else a = new Date(a.getFullYear() + (unit === 'year' ? dir : 0), a.getMonth() + ({ month: 1, quarter: 3, half: 6 }[unit] || 0) * dir, 1);
    return fmt(a);
  }
  function canNext(unit, anchor) { return range(unit, shift(unit, anchor, 1)).from <= S.get().today; }
  function canPrev(unit, anchor) { return range(unit, shift(unit, anchor, -1)).to >= FIRST; }

  /** 오늘 = 지금 감지 기록에서 셈 (아직 열린 건 open 으로) */
  function todayAgg() {
    var st = S.get(), z = {}, out = { d: st.today, n: 0, done: 0, fls: 0, open: 0, ackSum: 0, ackN: 0, type: {}, tf: {}, hour: new Array(24).fill(0), cam: {}, zh: {} };
    st.events.filter(function (e) { return e.date === st.today; }).forEach(function (e) {
      var h = +e.time.slice(0, 2), zone = (S.sel.camera(e.cameraId) || {}).zone || 'A';
      out.n++; out.type[e.type] = (out.type[e.type] || 0) + 1; out.hour[h]++; out.cam[e.cameraId] = (out.cam[e.cameraId] || 0) + 1;
      (out.zh[zone] = out.zh[zone] || new Array(24).fill(0))[h]++;
      if (e.status === 'done') out.done++; else if (e.status === 'false') { out.fls++; out.tf[e.type] = (out.tf[e.type] || 0) + 1; } else out.open++;
      if (e.ackAt) { out.ackSum += Math.max(0, SC.util.minutesBetween(e.time, e.ackAt)); out.ackN++; }
    });
    return out;
  }
  /** 기간 안 하루하루 집계 목록 */
  function days(from, to) {
    var st = S.get(), list = st.statsDays.filter(function (d) { return d.d >= from && d.d <= to; });
    if (st.today >= from && st.today <= to) list = list.concat([todayAgg()]);
    return list;
  }
  /** 기간 합계 */
  function sum(from, to) {
    var t = { n: 0, done: 0, fls: 0, open: 0, ackSum: 0, ackN: 0, type: {}, tf: {}, hour: new Array(24).fill(0), cam: {}, zh: {}, days: 0 };
    days(from, to).forEach(function (d) {
      t.days++; ['n', 'done', 'fls', 'ackSum', 'ackN'].forEach(function (k) { t[k] += d[k]; }); t.open += d.open || 0;
      Object.keys(d.type).forEach(function (k) { t.type[k] = (t.type[k] || 0) + d.type[k]; });
      Object.keys(d.tf || {}).forEach(function (k) { t.tf[k] = (t.tf[k] || 0) + d.tf[k]; });
      Object.keys(d.cam).forEach(function (k) { t.cam[k] = (t.cam[k] || 0) + d.cam[k]; });
      d.hour.forEach(function (v, i) { t.hour[i] += v; });
      Object.keys(d.zh).forEach(function (z) { var a = t.zh[z] = t.zh[z] || new Array(24).fill(0); d.zh[z].forEach(function (v, i) { a[i] += v; }); });
    });
    t.ackAvg = t.ackN ? Math.round(t.ackSum / t.ackN * 10) / 10 : 0;
    return t;
  }
  /** 시간 흐름 막대: 일별 = 시간대(24), 월별 = 날짜, 분기·반기·연간 = 월 */
  function series(r) {
    if (r.unit === 'day') { var h = sum(r.from, r.to).hour; return h.map(function (v, i) { return { k: i + '시', v: v, tick: i % 3 === 0 ? String(i) : '' }; }); }
    var list = days(r.from, r.to);
    if (r.unit === 'month') {
      var last = +r.to.slice(8); var by = {}; list.forEach(function (d) { by[+d.d.slice(8)] = d.n; });
      var out = []; for (var i = 1; i <= last; i++) out.push({ k: i + '일', v: by[i] || 0, tick: i === 1 || i % 5 === 0 ? String(i) : '' }); return out;
    }
    var m = {}; list.forEach(function (d) { var k = +d.d.slice(5, 7); m[k] = (m[k] || 0) + d.n; });
    var f = +r.from.slice(5, 7), t = +r.to.slice(5, 7), o = [];
    for (var j = f; j <= t; j++) o.push({ k: j + '월', v: m[j] || 0, tick: j + '월' });
    return o;
  }
  function prev(r) { return range(r.unit, shift(r.unit, r.from, -1)); }

  return { UNITS: UNITS, range: range, shift: shift, canNext: canNext, canPrev: canPrev, sum: sum, series: series, prev: prev, today: todayAgg };
})();
