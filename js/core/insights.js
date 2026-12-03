/* =========================================================
   core/insights.js — 기간 분석: "이 기간 특이사항" 찾기 + 해석 문장 (v100)
   위험기록 › 위험 분석 화면의 특이사항 카드와 "기간 분석 보고서"(report/templates.js analysis)가 같이 씀.

   원칙: 숫자와 판정은 전부 코드. 같은 기록이면 언제나 같은 결과 (보고서는 결재를 거치는 공식 문서)
     · 평소 = 직전 3개 기간 평균 (진행 중인 기간은 지난 날 비율만큼 줄여 비교)
     · 증가·감소 = 포아송 검정, 추세 = 최근 6개 기간 포아송 추세 검정
     · 여러 항목을 한꺼번에 보면 우연히 걸리는 게 생기므로 검사 수만큼 기준을 높임 (Benjamini-Hochberg 5%)
     · 몰림(카메라 비중) · 시간대(2시간 창) · 확인 늦음(구역 평균) · 오탐 많음(카메라)
   AI 문장(선택): 특이사항 목록(숫자 포함)만 AI에 보내 문장으로 받고, 문장 속 숫자가 계산값과 다르면 규칙 문장으로 되돌림.
     실제: POST /api/insights/phrase { findings } → { texts } . 시안은 para(f, true) 가 그 결과 예시.
   데이터: core/stats.js sum() 의 ct(카메라×유형, 오탐 뺌) · cf(카메라별 오탐) · za(구역별 확인 시간) · zh(구역×시간)
   ========================================================= */
SC.insights = (function () {
  var S = SC.store, T = SC.stats;
  var UN = { week: '주', month: '달', quarter: '분기', half: '반기', year: '해' };
  var PREV = { week: '지난주', month: '지난달', quarter: '지난 분기', half: '지난 반기', year: '지난해' };
  var KIND = { rise: '늘어나는 추세', up: '증가', down: '감소', hot: '몰림', time: '시간대', slow: '확인 늦음', fls: '오탐 많음' };
  var STR = ['', '참고', '보통', '뚜렷함'];

  function per(n, u) { return u === 'month' ? n + '개월' : u === 'week' ? n + '주' : u === 'year' ? n + '년' : n + '개 ' + UN[u]; }
  function pct(a, b) { return b ? Math.round(a / b * 100) : 0; }
  function cam(id) { var l = S.get().cameras; for (var i = 0; i < l.length; i++) if (String(l[i].id) === String(id)) return l[i]; return { id: id, name: '카메라 ' + id, zone: 'A' }; }   // id 가 숫자든 글자(CAM_000001)든
  function zn(z) { return S.sel.zoneName(z); }
  function tn(t) { return S.sel.typeName(t); }
  /** 받침에 맞는 조사 (숫자로 끝나면 읽는 소리로) */
  function josa(w, a, b) {
    var ch = w.slice(-1), c = ch.charCodeAt(0), j;
    if (c >= 0xac00 && c <= 0xd7a3) j = (c - 0xac00) % 28 > 0; else if (/\d/.test(ch)) j = '0136781'.indexOf(ch) >= 0; else return w + a + '(' + b + ')';
    return w + (j ? a : b);
  }

  /* ---------- 기간 ---------- */
  function rangeOf(unit, anchor) {
    var r = T.range(unit, anchor), today = S.get().today, end = r.to > today ? today : r.to;
    var days = (T.parse(r.to) - T.parse(r.from)) / 864e5 + 1, done = (T.parse(end) - T.parse(r.from)) / 864e5 + 1;
    r.end = end; r.frac = Math.max(.05, done / days); r.run = r.to > today; return r;
  }
  function back(r, k) { return rangeOf(r.unit, T.shift(r.unit, r.from, -k)); }

  /* ---------- 집계 → 항목별 건수 ---------- */
  function inScope(c, sc) { return sc === 'all' || (sc[0] === 'z' ? c.zone === sc.slice(2) : String(c.id) === sc.slice(2)); }
  function counts(r, sc) {
    var t = T.sum(r.from, r.end), m = {}, real = 0, fl = 0, all = 0;
    Object.keys(t.ct).forEach(function (k) {
      var p = k.split(':'), c = cam(p[0]); if (!inScope(c, sc)) return; var v = t.ct[k]; real += v;
      ['t:' + p[1], 'c:' + p[0], 'z:' + c.zone, 'ct:' + p[0] + ':' + p[1], 'zt:' + c.zone + ':' + p[1]].forEach(function (x) { m[x] = (m[x] || 0) + v; });
    });
    Object.keys(t.cf).forEach(function (id) { if (inScope(cam(id), sc)) fl += t.cf[id]; });
    return { m: m, real: real, fls: fl, sum: t };
  }
  function keyName(k) {
    var p = k.split(':');
    return p[0] === 't' ? tn(p[1]) : p[0] === 'c' ? cam(p[1]).name : p[0] === 'z' ? zn(p[1]) : p[0] === 'ct' ? cam(p[1]).name + '(' + zn(cam(p[1]).zone) + ') ' + tn(p[2]) : zn(p[1]) + ' ' + tn(p[2]);
  }
  function keyWhere(k) { var p = k.split(':'); return p[0] === 'c' || p[0] === 'ct' ? cam(p[1]).name + '(' + zn(cam(p[1]).zone) + ')' : p[0] === 'z' || p[0] === 'zt' ? zn(p[1]) : '현장 전체'; }
  function keyType(k) { var p = k.split(':'); return p[0] === 't' ? p[1] : p[0] === 'ct' || p[0] === 'zt' ? p[2] : null; }

  /* ---------- 통계 도구 ---------- */
  function pUp(x, l) { var p = Math.exp(-l), s = 0; for (var i = 0; i < x; i++) { s += p; p *= l / (i + 1); } return Math.max(0, 1 - s); }
  function pDown(x, l) { var p = Math.exp(-l), s = 0; for (var i = 0; i <= x; i++) { s += p; p *= l / (i + 1); } return Math.min(1, s); }
  function phi(z) { var t = 1 / (1 + .2316419 * Math.abs(z)), d = .3989423 * Math.exp(-z * z / 2), p = d * t * (.3193815 + t * (-.3565638 + t * (1.781478 + t * (-1.821256 + t * 1.330274)))); return z > 0 ? 1 - p : p; }
  function pWord(p) { return p < .001 ? '0.1% 미만' : p < .01 ? '1% 미만' : '5% 미만'; }

  /** 찾기. unit: week|month|quarter|half|year, sc: 'all' | 'z:A' | 'c:12' */
  function analyze(unit, anchor, sc) {
    sc = sc || 'all';
    var r = rangeOf(unit, anchor), C = counts(r, sc), cm = C.m, out = [], tests = [];
    var hist = []; for (var k = 1; k <= 6; k++) { var b = back(r, k); if (b.to < T.FIRST) break; hist.push(counts(b, sc).m); }
    var base = hist.slice(0, 3), K = base.length;
    function lam(key) { return K ? base.reduce(function (s, m) { return s + (m[key] || 0); }, 0) / K * r.frac : 0; }
    var keys = {}; Object.keys(cm).forEach(function (x) { keys[x] = 1; }); base.forEach(function (m) { Object.keys(m).forEach(function (x) { keys[x] = 1; }); });
    var skip = function (x) { return (sc !== 'all' && x[0] === 'z') || (sc[0] === 'c' && x[0] === 'c'); };
    if (unit !== 'day') Object.keys(keys).forEach(function (key) {
      if (skip(key)) return; var x = cm[key] || 0, l0 = lam(key), l = Math.max(l0, .5);
      if (K && x >= 5 && x >= 1.5 * l) tests.push({ kind: 'up', k: key, x: x, l: l, p: pUp(x, l) });
      if (K && l0 >= 6 && x <= .6 * l && /^(t|z|zt):/.test(key)) tests.push({ kind: 'down', k: key, x: x, l: l, p: pDown(x, l) });   // 감소는 유형·구역 단위만 (카메라별 감소는 손쓸 일이 적음)
      if (hist.length >= 5 && x >= 6) {   /* 추세: 최근 6개 기간 (진행 중이면 날 비율로 늘려 맞춤) */
        var xs = hist.slice(0, 5).reverse().map(function (m) { return m[key] || 0; }).concat([x / r.frac]), n = xs.length, tb = (n - 1) / 2;
        var xb = xs.reduce(function (a, v) { return a + v; }, 0) / n, ss = xs.reduce(function (a, v, i) { return a + (i - tb) * (i - tb); }, 0);
        var z = xs.reduce(function (a, v, i) { return a + (i - tb) * v; }, 0) / Math.sqrt(Math.max(xb, .5) * ss), f3 = (xs[0] + xs[1] + xs[2]) / 3;
        var mid = (xs[3] + xs[4]) / 2;   // 이번 기간만 튄 것(용접 기간 같은)은 추세가 아니라 증가로 — 그 전 두 기간도 이미 늘고 있어야 추세
        if (z > 0 && xs[n - 1] >= 1.8 * Math.max(f3, 1) && xs[n - 1] >= xb && mid > f3 && mid > 0) tests.push({ kind: 'rise', k: key, x: x, xs: xs, show: xs.slice(0, -1).map(Math.round).concat([x]), first: f3, p: 1 - phi(z) });
      }
    });
    /* 검사 수만큼 기준 높이기 (BH 5%) */
    tests.sort(function (a, c) { return a.p - c.p; }); var cut = -1;
    tests.forEach(function (t, i) { if (t.p <= (i + 1) / tests.length * .05 && t.p < .05) cut = i; });
    tests.slice(0, cut + 1).forEach(function (t) { t.score = -Math.log10(Math.max(t.p, 1e-12)) * (t.kind === 'down' ? .9 : 1); out.push(t); });
    /* 같은 항목의 증가 + 추세 → 추세 하나로 */
    out.filter(function (f) { return f.kind === 'rise'; }).forEach(function (f) { out.forEach(function (g) { if (g.kind === 'up' && g.k === f.k) { g.drop = 1; f.l = g.l; f.score = Math.max(f.score, g.score); } }); });
    /* 넓은 쪽 / 좁은 쪽 정리 */
    var inc = function (f) { return f.kind === 'up' || f.kind === 'rise'; }, gain = function (f) { return f.kind === 'rise' ? f.x - f.first * r.frac : f.x - f.l; };
    var zoneOf = function (p) { return p[0] === 'zt' ? p[1] : cam(p[1]).zone; };
    var narrower = function (kp, gp) {
      return (kp[0] === 't' && (gp[0] === 'ct' || gp[0] === 'zt') && gp[gp.length - 1] === kp[1]) || (kp[0] === 'c' && gp[0] === 'ct' && gp[1] === kp[1]) ||
        (kp[0] === 'z' && (gp[0] === 'zt' || gp[0] === 'c' || gp[0] === 'ct') && zoneOf(gp) === kp[1]) || (kp[0] === 'zt' && gp[0] === 'ct' && cam(gp[1]).zone === kp[1] && gp[2] === kp[2]);
    };
    var ups = out.filter(function (f) { return inc(f) && !f.drop; });
    ups.forEach(function (f) { var kp = f.k.split(':'); ups.forEach(function (g) { if (g === f) return; if (narrower(kp, g.k.split(':')) && gain(g) >= .6 * gain(f)) { f.drop = 1; if (kp[0] === 't' || kp[0] === 'zt') g.share = { of: keyName(f.k), p: Math.min(100, pct(gain(g), gain(f))) }; } }); });
    var ups2 = out.filter(function (f) { return inc(f) && !f.drop; });   /* 넓은 쪽이 남으면 함께 걸린 좁은 쪽은 "어디서"로 붙임 */
    ups2.forEach(function (f) { var kp = f.k.split(':'); ups2.forEach(function (g) { if (g === f || g.drop) return; if (narrower(kp, g.k.split(':'))) { g.drop = 1; var gp = g.k.split(':'); (f.parts = f.parts || []).push(gp[0][0] === 'c' ? cam(gp[1]).name : keyName(g.k)); } }); });
    var downs = out.filter(function (f) { return f.kind === 'down'; });
    downs.forEach(function (g) { var gp = g.k.split(':'); if (downs.some(function (f) { return f !== g && narrower(f.k.split(':'), gp); })) g.drop = 1; });
    /* 몰림: 범위 안 카메라 중 평소 비중보다 크게 몰린 곳 */
    var cams = S.get().cameras.filter(function (c) { return sc === 'all' || (sc[0] === 'z' && c.zone === sc.slice(2)); });
    if (cams.length >= 3 && C.real >= 20) {
      var N = C.real, bt = K ? cams.reduce(function (s, c) { return s + lam('c:' + c.id); }, 0) : 0;
      cams.forEach(function (c) {
        var x = cm['c:' + c.id] || 0, e = bt ? lam('c:' + c.id) / bt : 1 / cams.length; if (!e) return; var z = (x - N * e) / Math.sqrt(N * e * (1 - e));
        var dup = out.some(function (f) { return inc(f) && !f.drop && (f.k === 'c:' + c.id || f.k.indexOf('ct:' + c.id + ':') === 0); });
        if (x >= 8 && x >= 1.8 * N * e && z >= 3.5 && !dup) out.push({ kind: 'hot', k: 'c:' + c.id, x: x, N: N, e: e, score: z * .9 });
      });
    }
    /* 시간대: 구역별 7~18시 2시간 창 */
    var zl = sc === 'all' ? S.get().zones.map(function (z) { return z.id; }) : sc[0] === 'z' ? [sc.slice(2)] : [];
    zl.forEach(function (z) {
      var H = C.sum.zh[z]; if (!H) return; var N = 0; for (var h = 7; h <= 18; h++) N += H[h]; if (N < 15) return;
      var bh = null; for (h = 7; h < 18; h++) { var v = H[h] + H[h + 1]; if (!bh || v > bh.v) bh = { h: h, v: v }; }
      var e = 2 / 12, sh = bh.v / N, z2 = (bh.v - N * e) / Math.sqrt(N * e * (1 - e));
      if (sh >= .3 && z2 >= 3.5) out.push({ kind: 'time', k: 'z:' + z, x: bh.v, N: N, h: bh.h, score: z2 * .8 });
    });
    /* 확인 늦음: 구역 평균 확인 시간 */
    var za = C.sum.za, oa = C.sum.ackN ? C.sum.ackSum / C.sum.ackN : 0;
    if (zl.length > 1) zl.forEach(function (z) {   /* 다른 구역 평균과 비교 (한 구역이 건수 대부분이면 현장 평균에 묻히므로) */
      var a = za[z]; if (!a || a[1] < 10) return; var av = a[0] / a[1], on = C.sum.ackN - a[1], ov = on ? (C.sum.ackSum - a[0]) / on : 0;
      if (on >= 10 && av >= 1.6 * ov && av >= 8) out.push({ kind: 'slow', k: 'z:' + z, a: av, oa: ov, n: a[1], score: Math.min(6, av / ov * 1.6) });
    });
    /* 오탐 많은 카메라 */
    var tf = C.sum, orate = tf.n ? tf.fls / tf.n : 0;
    cams.forEach(function (c) { var n = tf.cam[c.id] || 0, f = tf.cf[c.id] || 0; if (n >= 10 && f / n >= .25 && f / n >= 2 * orate) out.push({ kind: 'fls', k: 'c:' + c.id, f: f, n: n, orate: orate, score: 3.2 }); });

    var nd = 0, list = out.filter(function (f) { return !f.drop; }).sort(function (a, c) { return c.score - a.score; }).filter(function (f) { return f.kind !== 'down' || ++nd <= 2; }).slice(0, 8);   // 감소는 최대 2개
    var A = { r: r, sc: sc, K: K, m: tests.length, C: C, lam: lam, list: list };
    list.forEach(function (f) { f.id = f.kind + '-' + f.k; f.s = f.score >= 5 ? 3 : f.score >= 3 ? 2 : 1; f.series = series(r, sc, f); });
    return A;
  }
  function series(r, sc, f) {
    if (f.kind === 'slow' || f.kind === 'fls' || f.kind === 'time' || f.kind === 'hot') return [];
    var o = [];
    for (var k = 7; k >= 0; k--) { var b = k ? back(r, k) : r; if (b.to < T.FIRST) continue; var v = counts(b, sc).m[f.k] || 0;
      o.push({ v: v, l: r.unit === 'month' ? +b.from.slice(5, 7) + '월' : r.unit === 'year' ? b.from.slice(2, 4) + '년' : r.unit === 'week' ? +b.from.slice(5, 7) + '.' + +b.from.slice(8) : b.from.slice(2, 4) + '.' + +b.from.slice(5, 7) }); }
    return o;
  }

  /* ---------- 문장 (규칙 문장 = 코드 · AI 문장 = 예시) ----------
     n(v) = 계산값 표시. 화면·종이에서 밑줄 숫자로 보임 */
  function n(v, u) { return '<b class="calc" title="코드가 계산한 값">' + v + (u || '') + '</b>'; }
  function scopeName(sc) { return sc === 'all' ? '현장 전체' : sc[0] === 'z' ? zn(sc.slice(2)) : cam(sc.slice(2)).name + ' (' + zn(cam(sc.slice(2)).zone) + ')'; }
  function title(f, A) {
    var T2 = keyName(f.k), u = A.r.unit;
    if (f.kind === 'rise') return josa(T2, '이', '가') + ' ' + n(per(f.xs.length, u)) + ' 동안 꾸준히 늘고 있습니다';
    if (f.kind === 'up') return josa(T2, '이', '가') + ' 평소보다 ' + n((f.x / f.l).toFixed(1), '배') + ' 늘었습니다';
    if (f.kind === 'down') return josa(T2, '이', '가') + ' 평소보다 ' + n(pct(f.l - f.x, f.l), '%') + ' 줄었습니다';
    if (f.kind === 'hot') return T2 + '에 감지가 몰렸습니다 — 전체의 ' + n(pct(f.x, f.N), '%');
    if (f.kind === 'time') return zn(f.k.slice(2)) + ' ' + n(f.h + '~' + (f.h + 2) + '시') + '에 감지의 ' + n(pct(f.x, f.N), '%') + '가 몰립니다';
    if (f.kind === 'slow') return zn(f.k.slice(2)) + ' 확인이 늦습니다 — 평균 ' + n(Math.round(f.a), '분');
    if (f.kind === 'fls') return T2 + ' 오탐이 많습니다 — ' + n(pct(f.f, f.n), '%');
  }
  function nums(f, A) {
    var u = A.r.unit, at = f.parts ? [['어디서', f.parts.join('·')]] : [];
    if (f.kind === 'rise') return [['처음 ' + per(3, u) + ' 평균', f.first.toFixed(1) + '건'], ['이번', f.x + '건']].concat(at);
    if (f.kind === 'up' || f.kind === 'down') return [['이번', f.x + '건'], ['평소(직전 ' + per(A.K, u) + ' 평균)', f.l.toFixed(1) + '건']].concat(at);
    if (f.kind === 'hot') return [['이 카메라', f.x + '건'], ['범위 전체', f.N + '건'], ['평소 비중', Math.round(f.e * 100) + '%']];
    if (f.kind === 'time') return [['이 시간대', f.x + '건'], ['구역 7~19시', f.N + '건'], ['고르게 나오면', '17%']];
    if (f.kind === 'slow') return [['이 구역 평균', Math.round(f.a) + '분'], ['다른 구역 평균', f.oa.toFixed(1) + '분'], ['확인 건수', f.n + '건']];
    if (f.kind === 'fls') return [['오탐', f.f + ' / ' + f.n + '건'], ['현장 오탐률', Math.round(f.orate * 100) + '%']];
  }
  function why(f, A) {
    var u = A.r.unit, mt = ' 이번에 ' + A.m + '개 항목을 함께 살펴서, 우연히 걸리는 것을 막도록 그만큼 기준을 높였습니다.', run = A.r.run ? ' 진행 중인 기간이라 평소 값을 지난 날 비율(' + Math.round(A.r.frac * 100) + '%)만큼 줄여 비교했습니다.' : '';
    if (f.kind === 'rise') return '최근 ' + per(f.xs.length, u) + ' 건수(' + f.show.join(' → ') + '건' + (A.r.run ? ', 마지막은 진행 중 — 날 비율로 늘려 비교' : '') + ')가 한 방향으로 늘었는지 추세 검정. 마지막이 처음 ' + per(3, u) + ' 평균의 1.8배 이상이고, 그 전 두 기간도 이미 늘어 있을 때만 올립니다. 우연일 확률 ' + pWord(f.p) + '.' + mt;
    if (f.kind === 'up' || f.kind === 'down') return '직전 ' + per(A.K, u) + ' 같은 항목 평균(' + f.l.toFixed(1) + '건)을 "평소"로 놓고, 이번 ' + f.x + '건이 우연히 나올 확률을 셈(포아송). ' + (f.kind === 'up' ? '1.5배 이상 · 5건 이상' : '40% 이상 감소 · 평소 6건 이상') + '일 때만 올립니다. 우연일 확률 ' + pWord(f.p) + '.' + run + mt;
    if (f.kind === 'hot') return '범위 안 카메라별 평소 비중으로 기대 건수(' + Math.round(f.N * f.e) + '건)를 셈. 이번 ' + f.x + '건이 기대의 1.8배 이상이고 통계적으로 뚜렷할 때만 올립니다.';
    if (f.kind === 'time') return '7~19시를 2시간씩 밀며 가장 몰린 창을 찾음. 고르게 나오면 17%여야 하는데 ' + pct(f.x, f.N) + '%가 몰림(30% 이상이고 뚜렷할 때만 올림).';
    if (f.kind === 'slow') return '감지부터 확인까지 걸린 시간을 구역별로 평균해 다른 구역 평균과 비교. 1.6배 이상이고 8분을 넘을 때만 올립니다.';
    if (f.kind === 'fls') return '카메라별 오탐 ÷ 감지. 25% 이상이면서 현장 평균의 2배 이상일 때만 올립니다.';
  }
  function share(f) { return f.share ? f.share.of + ' 증가분의 ' + n(f.share.p >= 95 ? '거의 전부' : f.share.p + '%') : ''; }
  function para(f, A, ai) {
    var T2 = keyName(f.k), u = A.r.unit, w = keyWhere(f.k), ty = keyType(f.k), L = A.r.label, seq = f.show ? f.show.join(' → ') + (A.r.run ? '(진행 중)' : '') : '';
    if (!ai) {
      if (f.kind === 'rise') return T2 + ' 건수는 최근 ' + n(per(f.xs.length, u)) + ' 동안 ' + n(seq, '건') + '으로 꾸준히 늘었습니다. 처음 ' + per(3, u) + ' 평균 ' + n(f.first.toFixed(1), '건') + '에서 이번 ' + n(f.x, '건') + '이 되었습니다. 일시적인 변동으로 보기 어렵습니다.' + (f.share ? ' ' + share(f) + '가 여기서 나왔습니다.' : '') + (f.parts ? ' ' + f.parts.join('·') + '에서 고루 늘었습니다.' : '');
      if (f.kind === 'up') return L + ' ' + josa(T2, '은', '는') + ' ' + n(f.x, '건') + '으로, 직전 ' + per(A.K, u) + ' 평균 ' + n(f.l.toFixed(1), '건') + '의 ' + n((f.x / f.l).toFixed(1), '배') + '입니다. 일시적인 변동으로 보기 어려운 수준입니다.' + (f.share ? ' ' + share(f) + '가 이 카메라에서 나왔습니다.' : '') + (f.parts ? ' ' + f.parts.join('·') + '에서 고루 늘었습니다.' : '');
      if (f.kind === 'down') return L + ' ' + josa(T2, '은', '는') + ' ' + n(f.x, '건') + '으로 직전 평균 ' + n(f.l.toFixed(1), '건') + '보다 ' + n(pct(f.l - f.x, f.l), '%') + ' 줄었습니다.';
      if (f.kind === 'hot') return T2 + '(' + zn(cam(f.k.slice(2)).zone) + ')에서 ' + n(f.x, '건') + '이 감지되어 범위 전체의 ' + n(pct(f.x, f.N), '%') + '를 차지했습니다. 평소 비중 ' + n(Math.round(f.e * 100), '%') + '보다 크게 높습니다.';
      if (f.kind === 'time') return zn(f.k.slice(2)) + ' 감지 ' + n(f.N, '건') + ' 가운데 ' + n(f.x, '건') + '(' + n(pct(f.x, f.N), '%') + ')이 ' + n(f.h + '~' + (f.h + 2) + '시') + '에 나왔습니다.';
      if (f.kind === 'slow') return zn(f.k.slice(2)) + '의 평균 확인 시간은 ' + n(Math.round(f.a), '분') + '으로 다른 구역 평균 ' + n(f.oa.toFixed(1), '분') + '의 ' + n((f.a / f.oa).toFixed(1), '배') + '입니다.';
      if (f.kind === 'fls') return T2 + '는 감지 ' + n(f.n, '건') + ' 중 ' + n(f.f, '건') + '(' + n(pct(f.f, f.n), '%') + ')이 오탐으로 처리되어 현장 평균 ' + n(Math.round(f.orate * 100), '%') + '보다 높습니다.';
    }
    /* AI 문장 예시 — 같은 숫자를 받아 문장만 풀어 씀 */
    if (f.kind === 'rise') return w + '의 ' + josa(ty ? tn(ty) : '감지', '이', '가') + ' 한두 번 튄 것이 아니라 ' + n(per(f.xs.length, u)) + ' 내내 늘어 왔습니다(' + n(seq, '건') + '). 일시적인 일보다는 이 위치의 작업 방식이나 관리 상태가 바뀐 것으로 보이며, ' + (f.share ? share(f) + '가 이곳에서 나온 만큼 ' : f.parts ? f.parts.join('·') + ' 모두에서 늘어난 만큼 구역 전체의 공통 원인을 보고 ' : '') + '원인을 현장에서 직접 확인할 필요가 있습니다.';
    if (f.kind === 'up') return L + ' ' + n(f.x, '건') + '이 감지되어 직전 ' + per(A.K, u) + ' 평균 ' + n(f.l.toFixed(1), '건') + '의 ' + n((f.x / f.l).toFixed(1), '배') + '에 이릅니다. 우연한 변동으로 보기는 어렵고, ' + (f.share ? share(f) + '가 이곳에서 나온 만큼 이 위치의 작업 환경이나 출입 동선에 바뀐 점이 있는지 확인이 필요합니다.' : '같은 기간 작업 공정이나 투입 인원 변화와 함께 살펴볼 필요가 있습니다.');
    if (f.kind === 'down') return T2 + '는 ' + n(f.x, '건') + '으로 직전 평균 ' + n(f.l.toFixed(1), '건') + '보다 ' + n(pct(f.l - f.x, f.l), '%') + ' 줄었습니다. 이 기간 앞뒤로 시행한 교육이나 작업 방식 변경이 있었다면 그 효과로 볼 수 있어, 그 조치를 계속 유지하는 것이 좋겠습니다.';
    if (f.kind === 'hot') return '범위 안 감지의 ' + n(pct(f.x, f.N), '%') + '(' + n(f.x, '건') + ')가 ' + T2 + ' 한 곳에서 나왔습니다. 평소 이 카메라의 비중은 ' + n(Math.round(f.e * 100), '%') + ' 정도여서, 이 위치에 위험이 몰리는 원인을 따로 점검할 만합니다.';
    if (f.kind === 'time') return zn(f.k.slice(2)) + '에서는 ' + n(f.h + '~' + (f.h + 2) + '시') + '에 감지의 ' + n(pct(f.x, f.N), '%') + '가 몰립니다. 점심 뒤 작업을 다시 시작하는 때처럼 통제가 느슨해지는 시간대인지 살펴볼 필요가 있습니다.';
    if (f.kind === 'slow') return zn(f.k.slice(2)) + '은 감지를 확인하기까지 평균 ' + n(Math.round(f.a), '분') + '이 걸려 다른 구역 평균(' + n(f.oa.toFixed(1), '분') + ')보다 ' + n((f.a / f.oa).toFixed(1), '배') + ' 늦습니다. 알림을 받는 사람이나 연락 체계에 빈틈이 없는지 점검이 필요합니다.';
    if (f.kind === 'fls') return T2 + '는 오탐 비율이 ' + n(pct(f.f, f.n), '%') + '로 높습니다. 화각·조명·반사광 같은 설치 환경을 확인하면 불필요한 알림을 줄일 수 있습니다.';
  }
  /** 권고 — 유형별 문구 표(report/phrases.js daily.plan) 그대로 */
  function rec(f) {
    var ty = keyType(f.k), P = SC.report.phrases, w = keyWhere(f.k);
    if ((f.kind === 'up' || f.kind === 'rise' || f.kind === 'hot') && ty) return (P.of(ty).daily.plan || '').replace('{where}', w);
    if (f.kind === 'up' || f.kind === 'rise' || f.kind === 'hot') return w + ' 작업 환경·출입 동선 점검';
    if (f.kind === 'down') return '효과가 있었던 교육·작업 방식을 계속 유지';
    if (f.kind === 'time') return f.h + '~' + (f.h + 2) + '시 ' + zn(f.k.slice(2)) + ' 관리감독자 순회';
    if (f.kind === 'slow') return zn(f.k.slice(2)) + ' 알림 받는 사람·대리자 지정, 확인 5분 목표 공유';
    if (f.kind === 'fls') return keyName(f.k) + ' 화각·반사광 점검, 오탐 이유 입력으로 AI 학습에 반영';
  }
  /** 작은 추세선 SVG */
  function spark(f, w, h) {
    var s = f.series; if (!s || s.length < 2) return '';
    var mx = Math.max.apply(null, s.map(function (x) { return x.v; }).concat([1])), N = s.length, col = f.kind === 'down' ? '#14874B' : '#005CFC';
    var X = function (i) { return 8 + i * (w - 16) / (N - 1); }, Y = function (v) { return h - 16 - v / mx * (h - 24); };
    return '<svg class="spark" viewBox="0 0 ' + w + ' ' + h + '" width="' + w + '" height="' + h + '" role="img" aria-label="최근 ' + N + '개 기간 추세">' +
      '<polyline points="' + s.map(function (p, i) { return X(i).toFixed(1) + ',' + Y(p.v).toFixed(1); }).join(' ') + '" fill="none" stroke="' + col + '" stroke-width="2"/>' +
      s.map(function (p, i) { return '<circle cx="' + X(i).toFixed(1) + '" cy="' + Y(p.v).toFixed(1) + '" r="' + (i === N - 1 ? 3.5 : 2) + '" fill="' + (i === N - 1 ? col : '#AEB8C7') + '"/>'; }).join('') +
      '<text x="' + X(0) + '" y="' + (h - 2) + '">' + s[0].l + '</text><text x="' + X(N - 1) + '" y="' + (h - 2) + '" text-anchor="end">' + s[N - 1].l + '</text></svg>';
  }
  /* ---------- v102 보고서용: 비교값 · 대표 장면 · 추이 · 판정 근거 ---------- */
  /** 특이사항을 한 숫자로 (다음 보고서의 "지난 기간 중점 관리 결과"에서 전·후 비교). row = { kind, k, h } */
  function measure(A, row) {
    var C = A.C, p = String(row.k || '').split(':'), h;
    if (!row.k) return null;
    if (row.kind === 'time') { var H = C.sum.zh[p[1]], N = 0; if (!H) return null; for (h = 7; h <= 18; h++) N += H[h]; return N ? { v: Math.round((H[row.h] + H[row.h + 1]) / N * 100), u: '%' } : null; }
    if (row.kind === 'slow') { var a = C.sum.za[p[1]]; return a && a[1] ? { v: Math.round(a[0] / a[1]), u: '분' } : null; }
    if (row.kind === 'fls') { var n2 = C.sum.cam[p[1]] || 0, f2 = C.sum.cf[p[1]] || 0; return n2 ? { v: Math.round(f2 / n2 * 100), u: '%' } : null; }
    return { v: Math.round((C.m[row.k] || 0) / (A.r.run ? A.r.frac : 1)), u: '건', est: !!A.r.run };   // 진행 중이면 기간 끝까지 같은 속도로 본 값
  }
  /** 지난 보고서의 중점 관리 항목 → 이번 기간 결과. 줄어야 좋은 항목: 15% 이상 줄면 개선 · 늘면 악화 / 감소(유지) 항목: 다시 늘지 않으면 유지 */
  function followUp(A, rows) {
    return rows.map(function (r) {
      var o = { text: r.text, ownerId: r.ownerId || '', base: '', now: '', verdict: '', auto: false };
      var now = r.base ? measure(A, r) : null;
      if (!now) return o;
      o.auto = true; o.base = r.base.v + r.base.u; o.now = now.v + now.u + (now.est ? '(예상)' : '');
      var lo = r.base.v * .85, hi = r.base.v * 1.15;
      o.verdict = r.kind === 'down' ? (now.v <= hi ? '유지' : '다시 늘어남') : now.v <= lo ? '개선' : now.v >= hi ? '악화' : '비슷';
      return o;
    });
  }
  /** 대표 장면: 특이사항이 가리키는 카메라·유형. 실제: 그 기간 그 카메라·유형의 가장 최근 감지 장면(snapshotUrl) */
  function photoOf(f, A) {
    if (f.kind === 'time' || f.kind === 'slow' || f.kind === 'fls' || f.kind === 'down') return null;
    var p = f.k.split(':'), type = keyType(f.k), C = A.C, c = null, best = 0, types = Object.keys(S.get().eventTypes);
    if (p[0] === 'c' || p[0] === 'ct') c = cam(p[1]);
    else S.get().cameras.forEach(function (x) {
      if (!inScope(x, A.sc) || ((p[0] === 'z' || p[0] === 'zt') && x.zone !== p[1])) return;
      var v = type ? (C.m['ct:' + x.id + ':' + type] || 0) : (C.m['c:' + x.id] || 0); if (v > best) { best = v; c = x; }
    });
    if (!c) return null;
    if (!type) type = types.sort(function (a, b) { return (C.m['ct:' + c.id + ':' + b] || 0) - (C.m['ct:' + c.id + ':' + a] || 0); })[0];
    var ev = S.get().events.filter(function (e) { return String(e.cameraId) === String(c.id) && e.type === type && e.status !== 'false' && e.date >= A.r.from && e.date <= A.r.end; })[0];
    return { cameraId: c.id, type: type, eventId: ev ? ev.id : null, box: ev ? ev.box : [40, 30, 15, 36], cap: c.name + ' · ' + tn(type) };
  }
  /** 기간 안 감지 추이 (오탐 뺌). 주·월 = 날, 분기 = 주, 반기·년 = 달. 아직 오지 않은 칸은 v:null */
  function trend(A) {
    var r = A.r, out = [], to = T.parse(r.to), end = T.parse(r.end), cur = T.parse(r.from), step = r.unit === 'week' || r.unit === 'month' ? 'd' : r.unit === 'quarter' ? 'w' : 'm';
    while (cur <= to) {
      var a = new Date(cur), b = step === 'd' ? new Date(a) : step === 'w' ? new Date(a.getFullYear(), a.getMonth(), a.getDate() + 6) : new Date(a.getFullYear(), a.getMonth() + 1, 0);
      if (b > to) b = to;
      out.push({ l: step === 'd' ? (r.unit === 'week' ? '월화수목금토일'[out.length] : String(a.getDate())) : step === 'w' ? (a.getMonth() + 1) + '.' + a.getDate() : (a.getMonth() + 1) + '월',
        v: a > end ? null : counts({ from: T.fmt(a), end: T.fmt(b > end ? end : b) }, A.sc).real });
      cur = new Date(b.getFullYear(), b.getMonth(), b.getDate() + 1);
    }
    var pb = 0; for (var k = 1; k <= A.K; k++) pb += counts(back(r, k), A.sc).real;
    return { bars: out, avg: A.K ? pb / A.K / out.length : 0, per: step === 'd' ? '하루' : step === 'w' ? '한 주' : '한 달' };
  }
  /** 부록에 넣을 판정 근거 한 줄 */
  function basis(f, A) {
    if (f.kind === 'rise') return f.show.join(' → ') + '건 · 우연일 확률 ' + pWord(f.p);
    if (f.kind === 'up' || f.kind === 'down') return '이번 ' + f.x + '건 · 평소 ' + f.l.toFixed(1) + '건 · 우연일 확률 ' + pWord(f.p);
    if (f.kind === 'hot') return f.x + '건 / 전체 ' + f.N + '건 · 평소 비중 ' + Math.round(f.e * 100) + '%';
    if (f.kind === 'time') return f.x + '건 / 7~19시 ' + f.N + '건 · 고르게 나오면 17%';
    if (f.kind === 'slow') return '평균 ' + Math.round(f.a) + '분 · 다른 구역 ' + f.oa.toFixed(1) + '분 · ' + f.n + '건';
    if (f.kind === 'fls') return '오탐 ' + f.f + ' / 감지 ' + f.n + '건 · 현장 오탐률 ' + Math.round(f.orate * 100) + '%';
  }
  /** 보고서에 넣을 모양으로 굳힘 (나중에 기록이 늘어도 보고서는 그대로) */
  function snapshot(A, picks) {
    var r = A.r, C = A.C, s = C.sum, all = A.sc === 'all', zs = A.sc[0] === 'z' ? s.za[A.sc.slice(2)] : null;
    var types = Object.keys(S.get().eventTypes).map(function (k) { return [k, C.m['t:' + k] || 0]; }).filter(function (x) { return x[1]; }).sort(function (a, b) { return b[1] - a[1]; });
    var cams = A.sc[0] === 'c' ? [] : S.get().cameras.filter(function (c) { return inScope(c, A.sc); }).map(function (c) {
      var top = Object.keys(S.get().eventTypes).sort(function (a, b) { return (C.m['ct:' + c.id + ':' + b] || 0) - (C.m['ct:' + c.id + ':' + a] || 0); })[0];
      return { name: c.name, zone: zn(c.zone), n: C.m['c:' + c.id] || 0, top: tn(top) };
    }).filter(function (x) { return x.n; }).sort(function (a, b) { return b.n - a.n; }).slice(0, 5);
    var pv = counts(back(r, 1), A.sc).real * (r.run ? r.frac : 1);
    return {
      unit: r.unit, label: r.label, from: r.from, to: r.to, end: r.end, run: r.run, scope: A.sc, scopeName: scopeName(A.sc), K: A.K, m: A.m,
      /* 핵심 숫자 — 감지는 어디서나 "오탐 뺀 건수". 조치 완료율·미조치는 현장 전체일 때만 (구역·카메라별 값은 서버 집계에 없음) */
      kpi: { n: C.real, prev: Math.round(pv), prevName: PREV[r.unit] + (r.run ? ' 같은 기간' : ''), fls: C.fls,
        ack: all ? (s.ackN ? Math.round(s.ackSum / s.ackN * 10) / 10 : 0) : zs && zs[1] ? Math.round(zs[0] / zs[1] * 10) / 10 : null,
        done: all ? Math.min(s.done, C.real) : null, open: all ? (s.open || 0) : null },
      trend: trend(A),
      types: types.slice(0, 5).map(function (x) { var l = A.lam('t:' + x[0]); return { name: tn(x[0]), n: x[1], share: pct(x[1], C.real), vs: A.K && l ? Math.round((x[1] - l) / l * 100) : null }; }),
      cams: cams,
      findings: A.list.map(function (f) {
        return { id: f.id, kind: f.kind, k: f.k, h: f.h, tag: KIND[f.kind], s: f.s, src: '감지 통계',   // src: 나중에 '현장 상황 판단(VLM)' 특이사항도 같은 모양으로 이 목록에
          title: title(f, A), rule: para(f, A, false), ai: para(f, A, true), rec: rec(f), spark: spark(f, 170, 66),
          base: measure(A, { kind: f.kind, k: f.k, h: f.h }), photo: photoOf(f, A), basis: basis(f, A), on: picks.indexOf(f.id) >= 0 };
      })
    };
  }

  return { analyze: analyze, title: title, nums: nums, why: why, para: para, rec: rec, spark: spark, snapshot: snapshot, followUp: followUp, rangeOf: rangeOf, scopeName: scopeName, KIND: KIND, STR: STR, PREV: PREV, per: per, pct: pct };
})();
