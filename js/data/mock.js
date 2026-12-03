/* =========================================================
   data/mock.js — 시안용 가짜 데이터
   ※ 실제 개발에서는 이 파일 대신 core/api.js가 서버에서 받아옵니다.
     필드 이름은 docs/02_데이터모델_API.md 와 같습니다.
   ========================================================= */
SC.mock = {
  now: '10:31',           // 데모 기준 시각 (오늘 = 2026-10-22)
  today: '2026-10-22',


  site: { id: 's1', name: '건설사업장', type: '건설 현장', address: '', workHours: '07:00 ~ 18:00', holiday: '일요일' },

  /** 감지 유형 코드 → 이름 (서버와 같은 코드 사용) */
  eventTypes: {
    helmet: '안전모 미착용', vest: '안전조끼 미착용', fire: '불꽃/화재 감지', ladder: '사다리 규칙 위반',
    intrusion: '침입', fall: '쓰러짐', caught: '끼임', vehicle: '차량 감지'
  },

  /** 큰 위험 유형 — 한 건씩 따로 처리(묶지 않음), 새로 들어오면 브라우저 탭 제목이 깜빡임 (영상 벽 띠는 모든 유형 같음) */
  alarmTypes: ['fall', 'fire', 'caught'],

  /** 화면 전체 경보 팝업 조건 (관리 › 경보 팝업). 기본은 꺼짐 — 대신 영상 벽 띠 + 헤더 [⚠ 조치 필요] 알약으로 알림
   *  on: 켜기 / types: 유형 / minConf: AI 확신 이상(%) / after: 0=들어오자마자, n=확인 안 된 채 n분 지나면
   *  zones: 구역([]=전체) / hours: 'always' | 'night'(18:00~07:00만)
   *  GET/PUT /api/sites/{id}/popup-rules */
  popupRules: { on: false, types: ['fall', 'caught'], minConf: 80, after: 3, zones: [], hours: 'always' },
  /** 큰 위험 탭 제목 깜빡임 시간(분): 감지 후 이 시간 안이고 아직 확인 필요인 큰 위험 */
  newMin: 10,
  /** 새 감지 영상 칸 번쩍임 시간(초). 그 뒤엔 정지된 테두리·띠만 (0 = 번쩍이지 않음) */
  flashSec: 5,

  /** 묶음 규칙: 같은 카메라 + 같은 유형 + 간격 windowMin분 이내면 한 묶음 (반복형만)
   *  설정 › 알림 받을 사람 에서 바꿀 수 있음 */
  grouping: { repeatTypes: ['helmet', 'vest', 'ladder', 'intrusion', 'vehicle'], windowMin: 30 },

  /** 구역 (설정 › 카메라·구역에서 이름 바꾸기·추가). 카메라의 zone 은 구역 id */
  zones: [{ id: 'A', name: 'A구역' }, { id: 'B', name: 'B구역' }],

  cameras: [
    { id: 1,  name: '카메라 1',   zone: 'A', location: '', fav: true,  tone: '#1E2A22' },
    { id: 2,  name: '카메라 2',   zone: 'A', location: '', tone: '#20262E' },
    { id: 4,  name: '카메라 4',   zone: 'A', location: '', tone: '#29251F' },
    { id: 5,  name: '카메라 5',   zone: 'A', location: '', fav: true, tone: '#22281F' },
    { id: 7,  name: '카메라 7',   zone: 'A', location: '', ptz: true, tone: '#1F2629' },
    { id: 8,  name: '카메라 8',   zone: 'A', location: '', tone: '#2A2620' },
    { id: 9,  name: '카메라 9',   zone: 'A', location: '', tone: '#1D2226' },
    { id: 11, name: '카메라 11',  zone: 'A', location: '', ptz: true, tone: '#22303A' },
    { id: 12, name: '카메라 12',  zone: 'B', location: '', ptz: true, fav: true, tone: '#2A2722' },
    { id: 13, name: '카메라 13',  zone: 'B', location: '', ptz: true, tone: '#23282E' },
    { id: 14, name: '카메라 한림', zone: 'B', location: '', ptz: true, tone: '#272A24' }
  ],

  /* ======================================================
     사용자 (관리 › 사용자 = 사람 명단, 공용 계정이면 누구나 등록·고치기·삭제)
     지금 정책: 로그인 없음 · 등급 없음 · 실제 쓰는 사람 5명 안팎 (docs/05)
     ★ 화면은 이 배열을 직접 읽지 않고 반드시 SC.directory 를 거칩니다.
     ====================================================== */

  /** 업체 — 사용자 소속, 보고서 "조치 대상 업체" 고르기에 씀. kind: prime(원도급) | sub(협력사) | supervisor(감리) */
  companies: [
    { id: 'c1', name: '원도급',   kind: 'prime' },
    { id: 'c2', name: '협력사 A', kind: 'sub' },
    { id: 'c3', name: '협력사 B', kind: 'sub' },
    { id: 'c4', name: '감리단',   kind: 'supervisor' }
  ],

  /** 사용자 { id, name, phone, email, companyId, position(직책), deleted(삭제 — 지난 기록 이름 유지용) } */
  members: [
    { id: 'u1', name: '테스트01', phone: '010-1111-0001', email: 'test01@example.com', companyId: 'c1', position: '안전관리자' },
    { id: 'u4', name: '박OO',     phone: '010-1111-0004', email: '',                   companyId: 'c1', position: '현장소장' },
    { id: 'u6', name: '정OO',     phone: '010-1111-0006', email: '',                   companyId: 'c1', position: '공무 담당' },
    { id: 'u5', name: '최OO',     phone: '010-4444-0005', email: 'choi@example.com',   companyId: 'c4', position: '감리원' },
    { id: 'u2', name: '김현수',   phone: '010-2222-0002', email: '',                   companyId: 'c2', position: '골조팀장' },
    { id: 'u3', name: '이준호',   phone: '010-3333-0003', email: '',                   companyId: 'c3', position: '전기팀장', deleted: true }   // 삭제 예시: 지난 기록에만 이름이 남음
  ],

  /** 양식별 기본 결재란 (관리 › 결재란). 작성은 항상 쓰는 사람.
   *  pick: 'fixed'(정한 사람) | 'assignee'(그 감지를 처리한 사람) */
  approvalDefaults: {
    nearmiss:   { steps: [{ role: '검토', pick: 'fixed', userId: 'u6' }, { role: '승인', pick: 'fixed', userId: 'u4' }], external: false },
    corrective: { steps: [{ role: '조치 확인', pick: 'assignee', userId: 'u2' }, { role: '승인', pick: 'fixed', userId: 'u4' }], external: false },
    accident:   { steps: [{ role: '검토', pick: 'fixed', userId: 'u6' }, { role: '승인', pick: 'fixed', userId: 'u4' }], external: true },
    daily:      { steps: [{ role: '승인', pick: 'fixed', userId: 'u4' }], external: false },
    analysis:   { steps: [{ role: '검토', pick: 'fixed', userId: 'u6' }, { role: '승인', pick: 'fixed', userId: 'u4' }], external: false }
  },
  /** 외부 확인(감리) — 결재란에서 "외부 확인"을 켜면 마지막 단계 */
  externalApproverId: 'u5',

  /** AI 학습 데이터 — 오탐으로 처리된 장면·클립·이유 (백오피스 › AI 학습 데이터)
   *  오탐을 처리할 때마다 api.markFalse 가 한 건씩 쌓습니다. 절대 지우지 않는 자료.
   *  status: pending(검토 대기) → reviewed(검토 완료) → used(학습에 반영)
   *  label : 학습용 정답. 오탐은 기본 'background'(이 장면엔 그 위험이 없음)         */
  trainingSamples: [
    { id: 'TS-0008', eventId: 8,    cameraId: 5,  type: 'fire',      conf: 64, box: [26,40,18,24], date: '2026-10-21', time: '10:12', reason: '정상 작업 (용접 등)',        note: '허가된 용접 작업',           by: 'u1', at: '2026-10-21 10:13', status: 'reviewed', label: 'background' },
    { id: 'TS-0007', eventId: null, cameraId: 12, type: 'helmet',       conf: 71, box: [48,30,14,44], date: '2026-10-20', time: '14:22', reason: '보호구 착용함',              note: '',                          by: 'u2', at: '2026-10-20 14:25', status: 'pending',  label: 'background' },
    { id: 'TS-0006', eventId: null, cameraId: 12, type: 'helmet',       conf: 68, box: [60,28,12,44], date: '2026-10-20', time: '09:41', reason: '보호구 착용함',              note: '흰색 안전모를 맨머리로 봄',    by: 'u2', at: '2026-10-20 09:44', status: 'pending',  label: 'background' },
    { id: 'TS-0005', eventId: null, cameraId: 1,  type: 'fall',      conf: 59, box: [40,58,18,20], date: '2026-10-18', time: '16:03', reason: '사람이 아님 (물건·그림자)', note: '바닥에 놓인 방수포',          by: 'u1', at: '2026-10-18 16:05', status: 'used',     label: 'background' },
    { id: 'TS-0004', eventId: null, cameraId: 13, type: 'intrusion', conf: 62, box: [62,34,12,40], date: '2026-10-17', time: '22:10', reason: '기타',                      note: '야간 경비원 순찰',            by: 'u1', at: '2026-10-17 22:15', status: 'used',     label: 'background' }
  ],

  /** 감지 이벤트
   *  status: open(확인 필요) → doing(조치 중) → done(완료) | false(오탐)
   *  box: 감지 박스 [x%, y%, 폭%, 높이%] (영상 기준)                        */
  events: [
    { id: 1,  cameraId: 1,  type: 'fall',      date: '2026-10-22', time: '09:42', status: 'open',  conf: 87, box: [40,46,14,32],
      summary: '작업 통로에서 작업자 1명이 바닥에 누운 채 20초 넘게 움직이지 않습니다. 주변에 다른 작업자는 없습니다.' },
    { id: 2,  cameraId: 12, type: 'helmet',       date: '2026-10-22', time: '09:15', status: 'open',  conf: 91, box: [56,30,16,44],
      summary: '철근 반입 구역에서 안전모를 쓰지 않은 작업자 2명이 보입니다.' },
    { id: 3,  cameraId: 5,  type: 'fire',      date: '2026-10-22', time: '08:51', status: 'doing', conf: 78, box: [24,38,18,26], ackAt: '08:53',
      actions: ['현장 확인', '감시자 배치'], summary: '용접 작업 중 불꽃이 감지됐습니다. 화기작업 허가 여부를 확인하세요.' },
    /* 반복 감지 예시: 안전모 미착용은 하루에도 수십 건 → 화면에서는 "묶음"으로 보임 */
    { id: 11, cameraId: 12, type: 'helmet',    date: '2026-10-22', time: '09:21', status: 'open', conf: 88, box: [30,34,12,40], summary: '안전모 미착용 작업자 1명 (철근 반입 구역).' },
    { id: 12, cameraId: 12, type: 'helmet',    date: '2026-10-22', time: '09:33', status: 'open', conf: 90, box: [62,28,13,44], summary: '안전모 미착용 작업자 2명.' },
    { id: 13, cameraId: 12, type: 'helmet',    date: '2026-10-22', time: '09:58', status: 'open', conf: 86, box: [44,32,12,42], summary: '안전모 미착용 작업자 1명.' },
    { id: 14, cameraId: 12, type: 'helmet',    date: '2026-10-22', time: '10:12', status: 'open', conf: 92, box: [20,30,14,46], summary: '안전모 미착용 작업자 1명 (자재 하역 중).' },
    { id: 15, cameraId: 8,  type: 'vest',    date: '2026-10-22', time: '10:05', status: 'open', conf: 84, box: [52,36,12,40], summary: '안전조끼 미착용 작업자 1명.' },
    { id: 16, cameraId: 8,  type: 'vest',    date: '2026-10-22', time: '10:20', status: 'open', conf: 87, box: [36,34,12,42], summary: '안전조끼 미착용 작업자 1명.' },
    /* 한 영상에 여러 감지 예시: 카메라 1(쓰러짐 + 미착용), 카메라 12(미착용 묶음 + 사다리) */
    { id: 17, cameraId: 1,  type: 'helmet',    date: '2026-10-22', time: '09:44', status: 'open', conf: 83, box: [70,28,11,40], summary: '쓰러진 작업자 쪽으로 다가가는 작업자 1명이 안전모를 쓰지 않았습니다.' },
    { id: 18, cameraId: 12, type: 'ladder', date: '2026-10-22', time: '10:25', status: 'open', conf: 81, box: [74,18,12,56], summary: '사다리 최상부 발판에서 혼자 작업 중입니다.' },
    { id: 4,  cameraId: 13, type: 'intrusion', date: '2026-10-22', time: '07:30', status: 'done',  conf: 83, box: [62,34,12,40], ackAt: '07:32', doneAt: '07:34',
      actions: ['현장 확인'], summary: '출입 통제 구역에 1명이 들어왔습니다. 협력사 직원 출입으로 확인했습니다.' },
    { id: 5,  cameraId: 12, type: 'helmet',       date: '2026-10-21', time: '16:20', status: 'done',  conf: 90, box: [50,32,16,42], ackAt: '16:23', doneAt: '16:26',
      actions: ['보호구 지급'], summary: '안전모 미착용 작업자 1명.' },
    { id: 6,  cameraId: 12, type: 'vest',       date: '2026-10-21', time: '14:48', status: 'done',  conf: 93, box: [44,30,14,44], ackAt: '14:50', doneAt: '14:51',
      actions: ['작업자 교육'], summary: '안전조끼 미착용 작업자 2명.' },
    { id: 7,  cameraId: 1,  type: 'fall',      date: '2026-10-21', time: '11:05', status: 'done',  conf: 85, box: [38,50,16,30], ackAt: '11:06', doneAt: '11:07',
      actions: ['현장 확인'], summary: '통로에서 미끄러진 뒤 바로 일어났습니다. 부상 없음.' },
    { id: 8,  cameraId: 5,  type: 'fire',      date: '2026-10-21', time: '10:12', status: 'false', conf: 64, box: [26,40,18,24], ackAt: '10:13',
      falseReason: '정상 작업 (용접 등)', summary: '허가된 용접 작업.' },
    { id: 9,  cameraId: 1,  type: 'fall',      date: '2026-10-20', time: '15:30', status: 'done',  conf: 88, box: [42,48,14,30], ackAt: '15:31', doneAt: '15:32',
      actions: ['구급 조치', '관리자 보고'], summary: '자재 운반 중 넘어짐. 손목 타박상(경상).' },
    { id: 10, cameraId: 13, type: 'intrusion', date: '2026-10-20', time: '06:40', status: 'done',  conf: 80, box: [60,34,12,40], ackAt: '06:46', doneAt: '06:48',
      actions: ['현장 확인'], summary: '작업 시작 전 출입.' }
  ],

  /** 보고서 — data(양식 내용)는 앱 시작 때 report/prefill.js로 채웁니다. */
  reports: [
    { id: 1, templateId: 'nearmiss',   eventIds: [7],  status: 'done', authorId: 'u1', createdAt: '2026-10-21' },
    { id: 2, templateId: 'corrective', eventIds: [6],  status: 'done',   authorId: 'u2', createdAt: '2026-10-21' },
    { id: 3, templateId: 'accident',   eventIds: [9],  status: 'done', authorId: 'u3', createdAt: '2026-10-20' },
    { id: 4, templateId: 'corrective', eventIds: [10], status: 'draft',    authorId: 'u1', createdAt: '2026-10-20' }
  ],

  /** 카메라별 감지 설정 — 8가지 유형마다 하나 (유형 추가·삭제 없음, 켜고 끄기 + [설정])
   *  when: 'always' 항상 | 'work' 작업 시간(site.workHours) | 'custom' 직접(from~to)
   *  every: 확인 주기(초) 10 | 30 | 60
   *  GET /api/cameras/{id}/rules · PUT /api/cameras/{id}/rules/{type}  — 없는 유형은 defaultRule 값 */
  rules: {
    1: {
      ladder: { on: true, when: 'custom', from: '09:00', to: '18:00', every: 30 },
      helmet: { on: false, when: 'work', every: 30 }
    }
  },
  defaultRule: { on: true, when: 'always', every: 30 },
  /** 유형별 기본값 차이 (미착용은 작업 시간에만, 화재는 10초마다) */
  defaultRuleByType: { helmet: { when: 'work' }, vest: { when: 'work' }, fire: { every: 10 } },

  /** 아무도 확인 안 할 때 윗사람 연락 (설정 › 알림 받을 사람 아래) — 확인 필요가 min분 넘게 아무도 안 열면 서버가 to 에게 문자·전화.
   *  관제 띠에 "✉ 소장 연락" 꼬리표로 보임 (v76) */
  escalation: { on: true, min: 3, to: 'u4' },

  /** 현장 도면 (설정 › 현장 정보·도면). 실제는 올린 도면 이미지 위에 카메라를 찍은 좌표.
   *  w·h = 도면 좌표 크기, zones = 구역 칸(도면 위 사각형), cams = { 카메라id: { x, y, dir(비추는 방향, 도 — 0=오른쪽, 90=아래) } }
   *  처리 서랍 "어디인지" 미니 도면에 씀 (v76) */
  siteMap: {
    w: 300, h: 160,
    zones: [{ id: 'A', x: 6, y: 6, w: 176, h: 148, label: 'A구역 · 골조동' }, { id: 'B', x: 188, y: 6, w: 106, h: 148, label: 'B구역 · 반입·하역장' }],
    cams: {
      1: { x: 30, y: 40, dir: 30 }, 2: { x: 92, y: 30, dir: 90 }, 4: { x: 160, y: 34, dir: 150 }, 5: { x: 40, y: 104, dir: -20 },
      7: { x: 96, y: 92, dir: 0 }, 8: { x: 150, y: 128, dir: 230 }, 9: { x: 22, y: 140, dir: -60 }, 11: { x: 120, y: 60, dir: 200 },
      12: { x: 214, y: 34, dir: 60 }, 13: { x: 272, y: 80, dir: 180 }, 14: { x: 226, y: 132, dir: -40 }
    }
  },

  /** 이 현장에서 유형별로 가장 많이 한 처리 조합 (반복 위반 유형만). 서버가 지난 90일 조치 기록에서 셈:
   *  GET /api/sites/{id}/top-actions → { 유형: { acts[], n(이 조합으로 끝낸 건수), of(그 유형 전체 완료 건수) } }
   *  처리 서랍 맨 위 [○○ + ○○ 으로 조치 완료] 한 번 누르기 (v76) */
  topActions: {
    helmet:    { acts: ['현장 확인', '보호구 지급'], n: 41, of: 58 },
    vest:      { acts: ['현장 확인', '보호구 지급'], n: 22, of: 31 },
    ladder:    { acts: ['작업 중지', '작업자 교육'], n: 14, of: 23 },
    intrusion: { acts: ['현장 확인'],               n: 19, of: 24 },
    vehicle:   { acts: ['감시자 배치', '현장 확인'], n: 12, of: 20 }
  },

  /** v82 PTZ(이동형) 카메라 프리셋 — 기존 ptz.js · 서버 PTZ 엔진의 프리셋 번호와 이름. GET /api/cameras/{id}/ptz/presets
   *  없으면 기본 이름(정면·왼쪽·오른쪽). 1분할 관제에서만 조작 (live.js ptzHtml) */
  ptzPresets: {
    7: ['정면', '타워크레인 아래', '자재 야적장'], 11: ['정면', '계단실 입구', '비계 구간'],
    12: ['반입구', '하역장', '주차장'], 13: ['정면', '하역장 뒤', '울타리'], 14: ['정면', '정문', '세륜기']
  },

  /** v82 웹훅 — 감지가 생기거나 처리될 때 다른 시스템(본사 안전관리·사내 메신저 봇 등)에 바로 알려 줌.
   *  기존 코드 /developers(이벤트 웹훅·개발자 문서)를 설정 › 관리 › 외부 연동 화면으로. GET /api/webhooks */
  webhooks: [
    { id: 'w1', name: '본사 안전관리 시스템', url: 'https://safety.hq-example.co.kr/hooks/safetycam', events: ['event.created', 'event.resolved', 'event.false'], on: true,
      last: [{ at: '10:24', ev: 'event.created', code: 200, ms: 182 }, { at: '09:58', ev: 'event.resolved', code: 200, ms: 164 }, { at: '09:42', ev: 'event.created', code: 200, ms: 201 }] },
    { id: 'w2', name: '현장 메신저 알림 봇', url: 'https://hooks.messenger-example.com/T03/B07/xxxx', events: ['event.created'], on: false,
      last: [{ at: '어제 17:02', ev: 'event.created', code: 500, ms: 3012 }] }
  ],

  /** 알림 받을 사람 — 처음엔 비어 있음 (실제 사이트 상태와 같게) */
  recipients: [],
  recipientPool: [
    { userId: 'u4', how: '문자 · 전화', types: { big: 1, wear: 0, etc: 1 } },
    { userId: 'u1', how: '앱 · 문자',   types: { big: 1, wear: 1, etc: 1 } },
    { userId: 'u2', how: '문자',        types: { big: 1, wear: 1, etc: 0 } }
  ]
};

/* ---------------------------------------------------------
   지난 기록 일별 집계 (위험 분석 · 기간별 통계용) — 2025-01-01 ~ 어제
   실제 서버: 하루가 끝나면 그날 감지를 한 줄로 집계해 두고(일별 집계 표),
   GET /api/stats?from=YYYY-MM-DD&to=YYYY-MM-DD 는 그 줄들을 더해 돌려줌 (docs/02 §통계).
   시안에서는 정해진 씨앗(seed)으로 매번 같은 값을 만듭니다.
   하루 = { d, n, done, fls, ackSum, ackN, type:{유형:건수}, tf:{유형:오탐 건수}, hour:[24], cam:{카메라id:건수}, zh:{구역:[24]},
          ct:{'카메라id:유형':건수(오탐 뺌)}, cf:{카메라id:오탐 건수}, za:{구역:[확인 분 합, 확인 건수]} }   ← v100 기간 분석용으로 추가
   --------------------------------------------------------- */
/* v101 학습 반영 기록 (모델 버전) — 실제: 백오피스 › 모델 관리에서 새 버전을 이 현장 카메라에 올릴 때 남김
   GET /api/sites/{siteId}/model-versions → [{ ver, at:'YYYY-MM-DD', samples:학습에 쓴 오탐 장면 수 }]
   지금은 반영한 적이 없으므로 빈 배열. 시안 주소 끝에 ?mv=1 을 붙이면 반영한 뒤 모습을 미리 봄 */
SC.mock.MV_DEMO = /[?&]mv=1/.test(location.search) ? '2026-07-01' : null;
SC.mock.modelVersions = SC.mock.MV_DEMO ? [{ ver: 'v2', at: SC.mock.MV_DEMO, samples: 412 }] : [];

SC.mock.statsDays = (function (m) {
  var seed = 20261022; function rnd() { seed = (seed * 1103515245 + 12345) % 2147483648; return seed / 2147483648; }
  var TYPES = { helmet: 30, vest: 15, ladder: 10, intrusion: 9, vehicle: 12, fire: 9, fall: 9, caught: 6 };
  var FALSE = { helmet: .12, vest: .14, ladder: .1, intrusion: .05, vehicle: .1, fire: .29, fall: .08, caught: .06 };
  var CAMS = { helmet: [12, 12, 8, 14, 1], vest: [8, 8, 12, 14], ladder: [12, 11, 7], intrusion: [13, 13, 9], vehicle: [12, 14, 14, 13], fire: [5, 5, 4], fall: [1, 1, 2, 7], caught: [11, 4] };
  var HOUR = [0, 0, 0, 0, 0, 0, .2, 1, 1.4, 2.2, 2, 1.4, .5, 1.1, 2.4, 2.6, 1.9, 1.1, .4, .1, 0, 0, 0, 0];
  var zoneOf = {}; m.cameras.forEach(function (c) { zoneOf[c.id] = c.zone; });
  function pick(w) { var t = 0, k; for (k in w) t += w[k]; var r = rnd() * t; for (k in w) { r -= w[k]; if (r <= 0) return k; } return k; }
  function pickArr(a) { return a[Math.floor(rnd() * a.length)]; }
  var out = [], d = new Date('2025-01-01T00:00:00'), end = new Date(m.today + 'T00:00:00');
  while (d < end) {
    var wd = d.getDay(), mo = d.getMonth();
    var base = wd === 0 ? .4 : wd === 6 ? 3 : 6.5;
    base *= (wd === 1 ? 1.5 : 1) * (mo >= 5 && mo <= 7 ? 1.25 : mo === 0 || mo === 1 ? .8 : 1);   // 월요일·여름 많음, 한겨울 적음
    base *= 1 - Math.min(.35, (d - new Date('2025-01-01')) / 864e5 / 650 * .35);                // 교육 효과로 조금씩 줄어듦
    var n = Math.max(0, Math.round(base + (rnd() - .5) * base));
    /* v101: 예전에는 "달마다 재학습"을 흉내 내려 오탐률을 일부러 줄였음 → 없앰 (재학습이 실제로 없으므로).
       시안 확인용 ?mv=1 일 때만 학습 반영(아래 modelVersions) 뒤 오탐률이 0.7배가 되는 모습을 보여 줌 */
    var ds = d.getFullYear() + '-' + ('0' + (d.getMonth() + 1)).slice(-2) + '-' + ('0' + d.getDate()).slice(-2);
    var learn = SC.mock.MV_DEMO && ds >= SC.mock.MV_DEMO ? .7 : 1;
    var day = { d: ds, n: 0, done: 0, fls: 0, ackSum: 0, ackN: 0, type: {}, tf: {}, hour: new Array(24).fill(0), cam: {}, zh: {}, ct: {}, cf: {}, za: {} };
    /* v100 기간 분석 시안용으로 심어 둔 패턴 (오늘 기준 며칠 전 ago) — 위험 분석 "이 기간 특이사항"이 찾아내는지 확인용
       ① 카메라 12 안전모 미착용: 최근 6개월 꾸준히 늘어남  ② A구역 카메라 9 침입: 최근 5개월 13~14시에 몰림
       ③ 쓰러짐: 4개월 전 교육 뒤 줄어듦  ④ 카메라 13 불꽃: 2~3주 전 용접 기간에 잠깐 늘어남  ⑤ B구역: 최근 40일 확인이 늦음 */
    var ago = Math.round((end - d) / 864e5), work = wd !== 0, list = [];
    var hp = HOUR.reduce(function (o, v, j) { if (v) o[j] = v; return o; }, {});
    for (var i = 0; i < n; i++) { var t0 = pick(TYPES); if (t0 === 'fall' && ago < 120 && rnd() < .7) continue; list.push([t0, pickArr(CAMS[t0]), +pick(hp)]); }
    if (work && ago < 185) { var k1 = (185 - ago) / 185 * 2.6 * (wd === 6 ? .5 : 1), e1 = Math.floor(k1) + (rnd() < k1 % 1 ? 1 : 0); for (var a1 = 0; a1 < e1; a1++) list.push(['helmet', 12, +pick(hp)]); }
    if (work && wd !== 6 && ago < 150 && rnd() < .85) list.push(['intrusion', 9, rnd() < .5 ? 13 : 14]);
    if (work && ago >= 14 && ago <= 20) { var e4 = 1 + (rnd() < .5 ? 1 : 0); for (var a4 = 0; a4 < e4; a4++) list.push(['fire', 13, +pick(hp)]); }
    list.forEach(function (x) {
      var t = x[0], cam = x[1], h = x[2], z = zoneOf[cam] || 'A';
      day.n++; day.type[t] = (day.type[t] || 0) + 1; day.hour[h]++; day.cam[cam] = (day.cam[cam] || 0) + 1;
      (day.zh[z] = day.zh[z] || new Array(24).fill(0))[h]++;
      if (rnd() < FALSE[t] * learn) { day.fls++; day.tf[t] = (day.tf[t] || 0) + 1; day.cf[cam] = (day.cf[cam] || 0) + 1; }
      else { day.done++; day.ct[cam + ':' + t] = (day.ct[cam + ':' + t] || 0) + 1; }
      var am = Math.max(1, Math.round((t === 'fire' || t === 'fall' ? 2 : 4) + rnd() * 5) + (z === 'B' && ago < 40 ? 7 + Math.round(rnd() * 6) : 0));
      day.ackSum += am; day.ackN++; var za = day.za[z] = day.za[z] || [0, 0]; za[0] += am; za[1]++;
    });
    out.push(day); d.setDate(d.getDate() + 1);
  }
  return out;
})(SC.mock);
