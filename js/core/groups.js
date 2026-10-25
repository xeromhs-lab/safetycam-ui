/* =========================================================
   core/groups.js — 감지 묶음 (반복 감지가 목록에 쌓이지 않게)

   큰 위험 (쓰러짐·화재·끼임)  → 한 건 = 한 카드. 경보. 따로 처리.
   반복형 (미착용·사다리·침입·차량) → 같은 카메라 + 같은 유형 + 같은 상태이고
                                      앞 감지와 windowMin(기본 30분) 이내면 하나로 묶음.
                                      묶음 카드에 "×7" 횟수, 처음~마지막 시각.
                                      처리 도킹에서 묶음 전체를 한 번에 처리.
   실제 개발: 서버가 묶어서 "incident(묶음) + occurrences(감지들)"로 주는 것을 권장
              (docs/02 · docs/06). 화면은 아래 Group 모양만 알면 됩니다.

   Group = { key, ids[], type, cameraId, status, first, last, count, lead(가장 최근 감지), severe }
   ========================================================= */
SC.groups = (function () {
  var S = SC.store, U = SC.util;

  function isSevere(type) { return S.get().alarmTypes.indexOf(type) >= 0; }
  function isRepeat(type) { return S.get().grouping.repeatTypes.indexOf(type) >= 0; }

  /** 이벤트 목록 → 묶음 목록 (시간 오름차순 기준으로 이어 붙임) */
  function build(events) {
    var win = S.get().grouping.windowMin, out = [], open = {};
    events.slice().sort(function (a, b) { return (a.date + a.time) < (b.date + b.time) ? -1 : 1; }).forEach(function (e) {
      if (!isRepeat(e.type)) { out.push(make(e.id + '', [e])); return; }
      var k = [e.date, e.cameraId, e.type, e.status].join('|'), g = open[k];
      if (g && U.minutesBetween(g.last, e.time) <= win) { add(g, e); return; }
      g = make(k + '|' + e.time, [e]); open[k] = g; out.push(g);
    });
    return out;
  }
  function make(key, evs) {
    var g = { key: key, ids: [], type: evs[0].type, cameraId: evs[0].cameraId, status: evs[0].status, first: evs[0].time, last: evs[0].time, count: 0, lead: evs[0], severe: isSevere(evs[0].type) };
    evs.forEach(function (e) { add(g, e); }); return g;
  }
  function add(g, e) { if (g.ids.indexOf(e.id) < 0) { g.ids.push(e.id); g.count++; } g.last = e.time; g.lead = e; }

  var RANK = { open: 0, doing: 1 };
  /** 오늘 아직 안 끝난 묶음들. 정렬: 큰 위험 먼저 → 확인 필요 먼저 → 오래된 것 먼저 */
  function active() {
    var st = S.get();
    return build(st.events.filter(function (e) { return e.date === st.today && (e.status === 'open' || e.status === 'doing'); }))
      .sort(function (a, b) { return (b.severe - a.severe) || (RANK[a.status] - RANK[b.status]) || (a.first < b.first ? -1 : 1); });
  }
  /** 이 카메라의 진행 중 묶음들 */
  function ofCamera(camId) { return active().filter(function (g) { return g.cameraId === camId; }); }
  /** 이 감지가 속한 묶음 (끝난 감지면 혼자) */
  function groupOf(eventId) {
    var e = S.sel.event(eventId); if (!e) return null;
    var st = S.get();
    var same = build(st.events.filter(function (x) { return x.date === e.date && x.cameraId === e.cameraId && x.type === e.type && x.status === e.status; }));
    return same.filter(function (g) { return g.ids.indexOf(eventId) >= 0; })[0];
  }
  function idsFor(eventId) { var g = groupOf(eventId); return g ? g.ids : [eventId]; }

  return { build: build, active: active, ofCamera: ofCamera, groupOf: groupOf, idsFor: idsFor, isSevere: isSevere, isRepeat: isRepeat };
})();
