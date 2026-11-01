/* =========================================================
   core/api.js — 서버와 주고받는 곳 (지금은 가짜)
   ★ 개발자가 기능을 붙일 곳은 이 파일입니다.
     각 함수 위에 실제로 부를 주소(REST)를 적어 두었습니다.
     함수 모양(이름·인자·돌려주는 값)은 그대로 두고 안쪽만 fetch로 바꾸면
     화면 코드는 고칠 필요가 없습니다.
   모든 함수는 Promise를 돌려줍니다.
   ========================================================= */
SC.api = (function () {
  var S = SC.store, U = SC.util;
  function ok(v) { S.notify(); return Promise.resolve(v); }

  /* ---------------- 이벤트 ---------------- */

  /** GET /api/sites/{siteId}/events?from&to&status&type&cameraId */
  function listEvents() { return Promise.resolve(S.get().events); }

  /** POST /api/events/{id}/ack   body: { via: 'open' }
   *  확인 = 누군가 처리 화면을 "연" 순간 (따로 누르는 버튼 없음). open → doing
   *  기록: ackAt(연 시각)만. 사람(담당자)은 처리·위험기록에서 다루지 않음 — 보고서 작성 때 필수로 고름 (docs/03).
   *  에스컬레이션(윗사람 연락)도 여기서 멈춤 */
  function ackEvent(id, body) {
    var e = S.sel.event(id);
    e.status = 'doing'; e.ackAt = S.get().now;   // 시각만 기록. 사람(담당자)은 처리에서 다루지 않음 — 보고서 작성 때 고름
    if (body.actions && body.actions.length) e.actions = body.actions;
    return ok(e);
  }

  /** POST /api/events/{id}/resolve   body: { actions[], memo, photoIds[] }
   *  "조치 끝났어요" — doing → done */
  function resolveEvent(id, body) {
    var e = S.sel.event(id);
    if (!e.ackAt) e.ackAt = S.get().now;   // 카드에서 바로 [조치함] 해도 확인 기록은 남김
    e.status = 'done'; e.doneAt = S.get().now;
    if (body.actions && body.actions.length) e.actions = body.actions;
    if (body.memo) e.memo = body.memo;
    if (body.photos && body.photos.length) e.photos = body.photos;   // 실제: 먼저 POST /api/photos 로 올려 받은 photoIds 를 보냄
    return ok(e);
  }

  /** POST /api/events/{id}/false-alarm   body: { reason, note }
   *  오탐 처리 + ★ 학습 자료 저장 (서버가 반드시 같이 해야 함)
   *   - 감지 순간 원본 프레임(무손실), 전후 15초씩 30초 클립, 감지 박스·확신도·모델 버전
   *   - 이유·메모·처리자·시각
   *   → training_samples 에 1건 (docs/07). 오탐 처리는 이 저장이 성공해야 완료 */
  function markFalse(id, reason, meta) {
    meta = meta || {};
    var st = S.get(), e = S.sel.event(id);
    e.status = 'false'; e.falseReason = reason + (meta.note ? ' — ' + meta.note : ''); e.ackAt = e.ackAt || st.now;
    var n = st.trainingSamples.length + 1;
    st.trainingSamples.unshift({
      id: 'TS-' + String(n + 3).padStart(4, '0'), eventId: e.id, cameraId: e.cameraId, type: e.type, conf: e.conf, box: e.box.slice(),
      date: e.date, time: e.time, reason: reason, note: meta.note || '', by: meta.by || st.me.id, at: st.today + ' ' + st.now,
      status: 'pending', label: 'background', clip: { from: -15, to: 15 }, modelVersion: 'v2026.10'
    });
    return ok(e);
  }

  /** PATCH /api/training-samples/{id}   { status, label, reason, note } — 검토·라벨 고치기 */
  function updateSample(id, patch) {
    var s = S.get().trainingSamples.filter(function (x) { return x.id === id; })[0];
    Object.keys(patch).forEach(function (k) { s[k] = patch[k]; });
    return ok(s);
  }
  /** POST /api/training-samples/export { ids[], format:'yolo' } → zip 다운로드 주소
   *  zip: images/*.jpg, labels/*.txt(오탐=빈 파일: 배경), clips/*.mp4, meta.csv, data.yaml */
  function exportSamples(ids) { return Promise.resolve({ url: '#', count: ids.length }); }


  /** POST /api/events/{id}/photo-requests   body: { userId }
   *  → 서버가 문자로 업로드 링크 발송, 업로드되면 실시간 'event.photo' 도착 */
  function requestPhoto(eventId, userId) { return Promise.resolve({ requestId: U.uid('pr'), to: userId }); }

  /* ---------------- 보고서 ---------------- */

  /** POST /api/reports   body: { templateId, eventIds[], data }  → { id, docNo } (임시저장) */
  function saveReport(rep) {
    var st = S.get();
    if (!rep.id) {
      rep.id = st.reports.reduce(function (m, r) { return Math.max(m, r.id); }, 0) + 1;
      rep.createdAt = st.today; rep.authorId = st.me.id; rep.status = 'draft';
      st.reports.unshift(rep);
    } else {
      var i = st.reports.findIndex(function (r) { return r.id === rep.id; });
      if (i >= 0) st.reports[i] = rep; else st.reports.unshift(rep);
    }
    rep.docNo = rep.docNo || SC.report.docNo(rep);
    return ok(rep);
  }

  /** POST /api/reports/{id}/finish   body: { approvalLine:[{role,userId,external}] }
   *  완성 — draft → done. 서버는 이때 A4 그대로 PDF를 만들어 보관 (GET /api/reports/{id}/pdf)
   *  결재는 PDF를 출력해 결재란에 손으로 서명 (전자 결재·서명은 안전톡 연동 때 — docs/03) */
  function finishReport(id, line) {
    var r = S.sel.report(id);
    r.status = 'done'; r.approvalLine = line; r.finishedAt = S.get().today + ' ' + S.get().now;
    return ok(r);
  }

  /** GET /api/reports/{id}/pdf  → PDF 파일 (서버에서 같은 A4 마크업을 PDF로 굳힘) */
  function reportPdf(id) { return Promise.resolve({ url: '#' }); }

  /* ---------------- 설정 ---------------- */

  /** PATCH /api/cameras/{camId}/rules/{ruleId}   body: { on } */
  /* ---------- 카메라·구역 (설정 › 카메라·구역) ----------
     PUT /api/sites/{siteId}/zones    [{ id, name }]
     PUT /api/sites/{siteId}/cameras  [{ id, name, zone, location, fav, order }]  (order = 배열 순서) */
  function saveCameras(d) {
    var st = S.get();
    st.zones = d.zones;
    st.cameras = d.cams.map(function (x) { var c = S.sel.camera(x.id); c.name = x.name.trim(); c.zone = x.zone; c.location = x.location; c.fav = x.fav; return c; });
    return ok(st.cameras);
  }

  /** v88 카메라 하나 즐겨찾기 켜고 끄기 (관제 카메라 목록의 ☆) — 이름·구역 [저장]을 거치지 않고 바로
      PUT /api/sites/{siteId}/cameras/{camId}/fav  { fav }  → 서버가 그 카메라의 즐겨찾기 값만 바꿈 (이름·구역 저장과 같은 칸) */
  function setFav(camId, fav) { var c = S.sel.camera(camId); if (c) c.fav = !!fav; return ok({ id: camId, fav: !!fav }); }

  /* ---------- 경보 팝업 조건 (관리 › 경보 팝업) ----------
     PUT /api/sites/{siteId}/popup-rules  { on, types[], minConf, after, zones[], hours, newMin, flashSec } */
  function savePopupRules(r) { var st = S.get(); st.newMin = r.newMin; st.flashSec = r.flashSec; delete r.newMin; delete r.flashSec; st.popupRules = r; return ok(r); }

  /** PUT /api/cameras/{camId}/rules/{type}  body: { on } — 켜고 끄기 */
  function toggleRule(camId, type) {
    S.sel.rulesOf(camId); var r = S.get().rules[camId][type];
    r.on = !r.on; return ok(Object.assign({ type: type }, r));
  }
  /** PUT /api/cameras/{camId}/rules/{type}  body: { when, from, to, every } — [설정] 서랍에서 저장 */
  function saveRule(camId, type, v) {
    S.sel.rulesOf(camId); var r = S.get().rules[camId][type];
    Object.assign(r, v); return ok(Object.assign({ type: type }, r));
  }

  /** POST /api/site/recipients   body: { userId, how, types } — 사용자 중에서 고름 (없으면 예시 인원) */
  function addRecipient(userId) {
    var st = S.get();
    if (userId) { if (!st.recipients.some(function (r) { return r.userId === userId; })) st.recipients.push({ userId: userId, how: '문자', types: { big: 1, wear: 1, etc: 1 } }); return ok(userId); }
    var next = st.recipientPool.filter(function (p) { return !st.recipients.some(function (r) { return r.userId === p.userId; }) && SC.directory.member(p.userId) && !SC.directory.member(p.userId).deleted; })[0];
    if (next) st.recipients.push(U.clone(next));
    return ok(next);
  }
  /** DELETE /api/site/recipients/{userId} */
  function removeRecipient(userId) { var st = S.get(); st.recipients = st.recipients.filter(function (r) { return r.userId !== userId; }); return ok(); }


  /* ---------------- 관리: 사용자 = 사업장 멤버 명단 (로그인은 고객사 공용 계정 1개, 명단의 사람은 로그인 안 함) ----------------
     실제: POST /api/biz/info/selectMemberList · saveMember · deleteMember (기존 서버 그대로, 계정에 사업장 관리 M 권한 필요) */

  /** POST /api/members (새로) · PUT /api/members/{id}
   *  body: { name, phone, email, companyId, position } */
  function saveMember(m) {
    var st = S.get();
    if (!m.id) { m.id = U.uid('u'); st.members.push(m); }
    else { var i = st.members.findIndex(function (x) { return x.id === m.id; }); st.members[i] = Object.assign(st.members[i], m); }
    if (st.me.id === m.id) S.setMe(m.id);
    return ok(m);
  }
  /** DELETE /api/members/{id}
   *  목록·고르기에서 빠짐. 지난 감지 기록·보고서·서명의 이름은 남김(서버는 deleted 표시만 — 지우지 않음).
   *  알림 받을 사람에서도 빠짐 (기존 서버는 명단에서 완전 삭제 — 지난 기록은 그때 이름을 함께 저장해 두어 남음) */
  function deleteMember(id) {
    var st = S.get(), m = st.members.filter(function (x) { return x.id === id; })[0];
    if (!m) return Promise.reject(new Error('none'));
    m.deleted = true;
    st.recipients = st.recipients.filter(function (r) { return r.userId !== id; });
    if (st.me.id === id) S.setMe(null);
    return ok(m);
  }
  /** POST /api/companies · PUT /api/companies/{id} · DELETE /api/companies/{id}   { name, kind } */
  function saveCompany(c) { var st = S.get(); if (!c.id) { c.id = U.uid('c'); st.companies.push(c); } else Object.assign(st.companies.filter(function (x) { return x.id === c.id; })[0], c); return ok(c); }
  function deleteCompany(id) {
    var st = S.get();
    if (st.members.some(function (m) { return !m.deleted && m.companyId === id; })) return Promise.reject(new Error('used'));
    st.companies = st.companies.filter(function (c) { return c.id !== id; }); return ok();
  }
  /** PUT /api/approval-defaults/{templateId}   { steps[], external } · PUT /api/site/external-approver { memberId } */
  function saveApprovalDefault(tid, def) { S.get().approvalDefaults[tid] = def; return ok(def); }
  function setExternalApprover(id) { S.get().externalApproverId = id; return ok(); }

  /* ---------------- 카메라 스피커 · PTZ (v82) — 기존 코드 talkPanel.js · ptz.js 의 서버 기능을 그대로 부름 ---------------- */
  /** POST /api/cameras/{id}/talk/start → { sessionId, offer }   브라우저 마이크(getUserMedia)를 WebRTC 로 카메라 스피커에 (양방향 음성)
   *  POST /api/cameras/{id}/talk/stop  { sessionId }            말하기 끝 */
  function talkStart(camId) { return Promise.resolve({ sessionId: 't' + camId + '-' + Date.now() }); }
  function talkStop(sessionId) { return Promise.resolve({ sessionId: sessionId }); }
  /** POST /api/cameras/{id}/announce  { text, repeat }   정해 둔 안내 방송(서버 TTS 또는 미리 녹음) — 마이크 없이 한 번 누르기 */
  function announce(camId, text) { return Promise.resolve({ camId: camId, text: text }); }
  /** POST /api/cameras/{id}/ptz  { op:'move', pan, tilt } · { op:'zoom', d } · { op:'home' } · { op:'preset', n }
   *  PUT  /api/cameras/{id}/ptz/patrol { on }  프리셋 차례로 돌기 · PUT /api/cameras/{id}/ptz/track { on }  사람 자동 추적 (서버 PTZ 엔진) */
  function ptz(camId, cmd) { return Promise.resolve(cmd); }

  /* ---------------- 웹훅 (v82, 설정 › 관리 › 외부 연동) ----------------
     보내는 것: POST {url}  헤더 X-SafetyCam-Signature: sha256=HMAC(비밀키, 본문)
       본문 { type:'event.created'|'event.resolved'|'event.false', site, event:{ id, type, camera, zone, time, conf, snapshotUrl } }
     한 번만 보내고 다시 보내지 않음(기존 백오피스 이벤트 웹훅과 같음). 연속 실패가 임계치에 닿으면 자동 중지 → 받는 쪽이 살아나면 자동 재개.
     같은 데이터를 백오피스 › 운영 설정 › 이벤트 웹훅에서도 봄 (고객이 만든 구독은 "고객"으로 표시) */
  /** PUT /api/webhooks/{id}  { on } */
  function toggleWebhook(id) { var w = S.get().webhooks.filter(function (x) { return x.id === id; })[0]; if (w) w.on = !w.on; return ok(w); }
  /** POST /api/webhooks  { name, url, events[] } → { id, secret } · PUT /api/webhooks/{id} */
  function saveWebhook(w) {
    var L = S.get().webhooks, o = w.id && L.filter(function (x) { return x.id === w.id; })[0];
    if (o) Object.assign(o, w); else { w.id = 'w' + Date.now(); w.on = true; w.last = []; L.push(w); }
    return ok(o || w);
  }
  /** DELETE /api/webhooks/{id} */
  function deleteWebhook(id) { var L = S.get().webhooks, i = L.findIndex(function (x) { return x.id === id; }); if (i >= 0) L.splice(i, 1); return ok(); }
  /** POST /api/webhooks/{id}/test → { code, ms }   시험용 감지 1건을 보냄 */
  function testWebhook(id) {
    var w = S.get().webhooks.filter(function (x) { return x.id === id; })[0], r = { at: S.get().now, ev: 'test', code: /example\.co\.kr/.test(w.url) ? 200 : 500, ms: 150 + Math.round(Math.random() * 80) };
    w.last.unshift(r); if (w.last.length > 5) w.last.length = 5; return ok(r);
  }

  /* ---------------- 실시간 ----------------
     WebSocket  wss://{host}/ws/sites/{siteId}
     받는 메시지:
       { type:'event.created', event:{…} }   새 감지
       { type:'event.updated', event:{…} }   다른 사람이 처리
       { type:'camera.status', cameraId, online }
     지금은 데모: dev/demo.js가 pushEvent()를 부릅니다.                     */
  var listeners = [];
  function onRealtime(fn) { listeners.push(fn); }
  function pushEvent(e) {
    S.get().events.unshift(e);
    listeners.forEach(function (fn) { fn({ type: 'event.created', event: e }); });
    S.notify();
  }

  return {
    listEvents: listEvents, ackEvent: ackEvent, resolveEvent: resolveEvent, markFalse: markFalse, requestPhoto: requestPhoto,
    saveReport: saveReport, finishReport: finishReport, reportPdf: reportPdf,
    toggleRule: toggleRule, saveRule: saveRule, addRecipient: addRecipient, removeRecipient: removeRecipient, savePopupRules: savePopupRules, saveCameras: saveCameras, setFav: setFav,
    updateSample: updateSample, exportSamples: exportSamples,
    saveMember: saveMember, deleteMember: deleteMember, saveCompany: saveCompany, deleteCompany: deleteCompany,
    saveApprovalDefault: saveApprovalDefault, setExternalApprover: setExternalApprover,
    talkStart: talkStart, talkStop: talkStop, announce: announce, ptz: ptz,
    toggleWebhook: toggleWebhook, saveWebhook: saveWebhook, deleteWebhook: deleteWebhook, testWebhook: testWebhook,
    onRealtime: onRealtime, pushEvent: pushEvent
  };
})();
