/* =========================================================
   backoffice/data.js — 시안용 예시 데이터 · 메뉴 · 기존 화면 대조
   실제: 각 화면이 지금 apps/admin 의 REST(/api/bizs, /api/pobs, /api/camera-onboarding …)를 그대로 부름.
   고객사·현장 이름과 숫자는 예시입니다.
   ========================================================= */
var BO = window.BO = {};

/* ---------- 메뉴 — 일 순서대로 6묶음. t: k=기존 p=보강 n=새로 ---------- */
BO.MENU = [
  ['홈', [['home', '오늘 할 일', 'p', 7]]],
  ['고객 · 현장', [['console', '고객·현장 한눈에', 'k'], ['bizs', '고객사', 'k'], ['sites', '현장', 'p'], ['golive', '개통 점검', 'n', 2], ['users', '계정 · 접근 권한', 'k'], ['view', '현장 화면 보기', 'n']]],
  ['카메라 · 장비', [['assets', '카메라 자산', 'k'], ['onboard', '카메라 온보딩', 'k'], ['cctv', 'CCTV 운영 현황', 'p', 3], ['ptz', 'PTZ 사용권', 'p'], ['nvr', 'NVR · 동영상서버', 'k'], ['edge', '엣지서버', 'k']]],
  ['AI 분석', [['servers', '분석서버', 'k'], ['nodes', '엣지 상태', 'k'], ['workflows', '분석 구성', 'k'], ['models', '모델 관리', 'k'], ['training', 'AI 학습 데이터', 'n', 38]]],
  ['영업 · 계약', [['inquiry', '도입 문의', 'p', 4], ['demo', '데모 현장', 'n'], ['trial', '체험판', 'n'], ['contracts', '계약 · 비용', 'k'], ['lte', 'LTE 운영', 'k'], ['usage', '사용 리포트', 'n']]],
  ['운영 설정', [['alerts', '장애 알림', 'n'], ['notice', '공지 · 점검', 'n'], ['phrases', '보고서 문구 · 양식', 'n'], ['webhooks', '이벤트 웹훅', 'k'], ['audit', '감사 로그', 'p'], ['map', '기존 화면 대조표', '']]]
];

/* ---------- 고객사 · 현장 ---------- */
BO.BIZS = [
  { id: 'B0101', nm: '한림건설', type: '원도급', ind: '건설', no: '214-81-3xxxx', mgr: '박성훈 안전팀장', tel: '010-2xxx-6789', users: 6 },
  { id: 'B0102', nm: '청우제약', type: '직접 고객', ind: '제조 · 제약', no: '301-86-1xxxx', mgr: '김지은 EHS 과장', tel: '010-3xxx-1120', users: 3 },
  { id: 'B0103', nm: '새솔물류', type: '직접 고객', ind: '물류', no: '126-87-5xxxx', mgr: '오세현 센터장', tel: '010-9xxx-4410', users: 2 },
  { id: 'B0104', nm: '대도건설', type: '원도급', ind: '건설', no: '305-81-7xxxx', mgr: '정유나 대리', tel: '010-5xxx-0091', users: 1 },
  { id: 'B0105', nm: '우진기공', type: '체험', ind: '제조', no: '134-86-2xxxx', mgr: '한도윤 공장장', tel: '010-7xxx-3302', users: 1 }
];
/* golive: 0~9 (9 = 개통 완료). state: run=운영 · setup=개통 중 · trial=체험판 · demo=데모 */
BO.POBS = [
  { id: 'P1011', biz: 'B0101', nm: '판교 3공구', kind: '건설 현장', state: 'run', cams: 16, off: 3, open: 9, today: 142, last: '10:28', golive: 9, since: '2026-03-02', keep: 30 },
  { id: 'P1012', biz: 'B0101', nm: '수원 물류센터 신축', kind: '건설 현장', state: 'run', cams: 24, off: 0, open: 0, today: 88, last: '10:30', golive: 9, since: '2026-05-18', keep: 30 },
  { id: 'P1013', biz: 'B0101', nm: '본사 사옥 리모델링', kind: '건설 현장', state: 'setup', cams: 6, off: 0, open: 0, today: 0, last: '-', golive: 3, since: '', keep: 30 },
  { id: 'P1021', biz: 'B0102', nm: '오송 2공장', kind: '제조 공장', state: 'run', cams: 12, off: 0, open: 11, today: 61, last: '어제 18:02', golive: 9, since: '2025-11-10', keep: 60 },
  { id: 'P1022', biz: 'B0102', nm: '제천 1공장', kind: '제조 공장', state: 'run', cams: 8, off: 1, open: 0, today: 23, last: '09:51', golive: 9, since: '2026-01-06', keep: 60 },
  { id: 'P1031', biz: 'B0103', nm: '이천 센터', kind: '물류 센터', state: 'run', cams: 9, off: 0, open: 0, today: 37, last: '10:12', golive: 9, since: '2026-02-20', keep: 30 },
  { id: 'P1041', biz: 'B0104', nm: '세종 6-3 현장', kind: '건설 현장', state: 'setup', cams: 16, off: 0, open: 0, today: 4, last: '10:02', golive: 6, since: '', keep: 30 },
  { id: 'P1042', biz: 'B0104', nm: '평택 물류 신축', kind: '건설 현장', state: 'setup', cams: 0, off: 0, open: 0, today: 0, last: '-', golive: 1, since: '', keep: 30 },
  { id: 'P1051', biz: 'B0105', nm: '안산 공장', kind: '제조 공장', state: 'trial', cams: 4, off: 0, open: 2, today: 19, last: '10:21', golive: 9, since: '2026-10-19', keep: 7, trialEnd: '2026-11-04' }
];
BO.biz = function (id) { return BO.BIZS.filter(function (b) { return b.id === id; })[0]; };
BO.pob = function (id) { return BO.POBS.filter(function (p) { return p.id === id; })[0]; };

/* ---------- 현장 개통 9단계 — 단계마다 지금 있는 화면으로 이어짐 (그 화면에서 하는 일은 그대로) ---------- */
BO.GOLIVE = [
  ['고객사 · 현장 등록', '고객사 › 현장 만들기, 주소·작업 시간', 'bizs', '고객사 · 현장'],
  ['계약 연결', '고객계약에 이 현장을 청구 현장으로', 'contracts', '계약 · 비용'],
  ['구역 만들기', '구역 트리 (끌어서 순서·상위 바꾸기)', 'sites', '현장 › 구역'],
  ['카메라 연결', '카메라마다 온보딩 6단계 (장비·연결·LTE·설치·사용자·점검)', 'onboard', '카메라 온보딩'],
  ['AI 분석 켜기', '분석서버 배정 · 카메라별 감지 항목 · 게시 버전 적용', 'cctv', 'CCTV 운영 현황 › 분석 설정'],
  ['현장 관리자 계정', '첫 관리자 1명 만들고 사업장 권한(관리 M) — 나머지는 고객이 직접', 'users', '계정 · 접근 권한'],
  ['알림 받을 사람', '최소 1명. 고객 웹에서 정하는 값이라 개통 땐 대리 설정', 'view', '현장 화면 보기'],
  ['도면 · 카메라 위치', '도면 올리고 카메라 점·비추는 방향 찍기', 'sites', '현장 › 도면'],
  ['최종 점검 → 개통', '시험 감지 1건 → 고객 화면 띠 · 문자 도착 확인 → [개통]', 'golive', '여기서']
];
/* 현장별 단계 상태: d=끝 c=하는 중 x=막힘 ''=아직 */
BO.GLSTATE = {
  P1013: ['d', 'd', 'd', 'c', '', '', '', '', ''],
  P1041: ['d', 'd', 'd', 'c', 'd', 'd', 'x', 'c', ''],
  P1042: ['d', 'c', '', '', '', '', '', '', '']
};
BO.GLNOTE = {
  P1013: { 3: '카메라 6대 중 2대 연결 · 4대 장비 정보 입력 전' },
  P1041: { 3: '16대 중 14대 연결 · 카메라 9·15 RTSP 응답 없음', 6: '알림 받을 사람 0명 — 감지가 와도 아무에게도 연락 안 감', 7: '도면 올림 · 카메라 위치 9/16' },
  P1042: { 1: '고객계약 초안 · 계약서 파일 첨부 전' }
};

/* ---------- 오늘 할 일 (홈) ---------- */
BO.TODO = [
  { lv: 'b', what: '카메라 3대 끊김', where: 'P1011', since: '09:52', who: '설치팀 김과장', go: 'cctv' },
  { lv: 'b', what: '알림 받을 사람 0명 (개통 중)', where: 'P1041', since: '설치 2일째', who: '영업 민이사', go: 'golive' },
  { lv: 'w', what: '30분 넘게 아무도 안 연 감지 11건', where: 'P1021', since: '어제 18:02', who: 'CS 이대리', go: 'view' },
  { lv: 'w', what: '웹훅 자동 중지 (연속 실패 5회)', where: 'P1021', since: '07:40', who: '-', go: 'webhooks' },
  { lv: 'w', what: '체험판 종료 5일 전 — 계약 전환 연락', where: 'P1051', since: 'D-5', who: '영업 민이사', go: 'trial' },
  { lv: 'w', what: '미확인 도입 문의 4건 (견적 2 · 시연 1)', where: '', since: '오늘', who: '-', go: 'inquiry' },
  { lv: 'o', what: '현장에 배치되지 않은 카메라 7대', where: '', since: '', who: '-', go: 'assets' }
];

/* ---------- 카메라 ---------- */
BO.CAMS = [
  { id: 'C-0412', nm: '카메라 1', pob: 'P1011', zone: 'A구역 · 골조동', kind: '고정형', st: 'g', ai: 'g', ptz: '-', net: '유선', fn: 5 },
  { id: 'C-0413', nm: '카메라 2', pob: 'P1011', zone: 'A구역 · 골조동', kind: '고정형', st: 'g', ai: 'g', ptz: '-', net: '유선', fn: 4 },
  { id: 'C-0418', nm: '카메라 7', pob: 'P1011', zone: 'A구역 · 골조동', kind: '이동형', st: 'b', ai: 'o', ptz: '확인 불가', net: 'LTE', fn: 5 },
  { id: 'C-0421', nm: '카메라 11', pob: 'P1011', zone: 'A구역 · 골조동', kind: '이동형', st: 'b', ai: 'o', ptz: '확인 불가', net: 'LTE', fn: 3 },
  { id: 'C-0422', nm: '카메라 12', pob: 'P1011', zone: 'B구역 · 하역장', kind: '이동형', st: 'g', ai: 'g', ptz: '사람 조작 중', net: 'LTE', fn: 4 },
  { id: 'C-0425', nm: '카메라 한림', pob: 'P1011', zone: 'B구역 · 하역장', kind: '이동형', st: 'b', ai: 'o', ptz: '확인 불가', net: 'LTE', fn: 4 },
  { id: 'C-0510', nm: '1라인 포장', pob: 'P1021', zone: '생산동 1층', kind: '고정형', st: 'g', ai: 'w', ptz: '-', net: '유선', fn: 3 },
  { id: 'C-0602', nm: '세종 타워 북측', pob: 'P1041', zone: '타워크레인', kind: '이동형', st: 'g', ai: 'g', ptz: '순찰 중', net: 'LTE', fn: 5 },
  { id: 'C-0609', nm: '카메라 9', pob: 'P1041', zone: '지하 1층', kind: '고정형', st: 'b', ai: 'o', ptz: '-', net: 'LTE', fn: 0 }
];

/* ---------- AI 학습 데이터 (오탐 장면 — 고객이 [오탐] 처리할 때 이유와 함께 저장) ---------- */
BO.SAMPLES = [
  { id: 'S-2291', pob: 'P1011', cam: '카메라 4', type: '안전모 미착용', why: '모자를 썼는데 안 쓴 것으로 봄', at: '10-30 09:12', conf: 71, box: [52, 30, 14, 34], st: 'new' },
  { id: 'S-2290', pob: 'P1021', cam: '1라인 포장', type: '쓰러짐', why: '바닥 청소 중 앉은 자세', at: '10-30 08:47', conf: 64, box: [38, 50, 26, 30], st: 'new' },
  { id: 'S-2287', pob: 'P1011', cam: '카메라 2', type: '안전모 미착용', why: '모자를 썼는데 안 쓴 것으로 봄', at: '10-29 16:20', conf: 68, box: [60, 26, 12, 32], st: 'new' },
  { id: 'S-2281', pob: 'P1031', cam: '하역 3번', type: '침입', why: '등록된 작업자', at: '10-29 14:05', conf: 77, box: [20, 34, 16, 40], st: 'label' },
  { id: 'S-2276', pob: 'P1012', cam: '카메라 18', type: '화재', why: '용접 불꽃 (정상 작업)', at: '10-29 11:31', conf: 82, box: [44, 40, 18, 22], st: 'label' },
  { id: 'S-2270', pob: 'P1051', cam: '프레스 2', type: '끼임', why: '사람이 아닌 마네킹', at: '10-28 17:02', conf: 59, box: [30, 36, 22, 34], st: 'done' },
  { id: 'S-2266', pob: 'P1022', cam: '창고 입구', type: '조끼 미착용', why: '조끼를 입었는데 반사띠가 가려짐', at: '10-28 13:44', conf: 66, box: [56, 28, 14, 40], st: 'new' },
  { id: 'S-2259', pob: 'P1011', cam: '카메라 12', type: '사다리', why: '사다리가 아닌 비계', at: '10-28 09:20', conf: 73, box: [36, 18, 20, 56], st: 'out' }
];

/* ---------- 기존 화면 → 개편 뒤 자리 (apps/admin/frontend/src/pages 의 routes.tsx 기준, 75개) ---------- */
BO.MAP = [
  ['고객 관리 › 고객 · 사업장', '/console', 'console', 'k', '트리 + 지금 처리할 것 + 전체 현황'],
  ['고객 관리 › 고객 · 사업장', '/biz · /biz/new · /biz/:id · /biz/:id/edit', 'bizs', 'k', '고객사 목록 · 상세(사업장·계정) · 등록 · 수정'],
  ['고객 관리 › 고객 · 사업장', '/pobs · /pobs/new · /pobs/:id · /pobs/:id/edit', 'sites', 'p', '현장 목록에 개통 상태 · 상세에 개통 점검 · 도면 · 영상 보관 탭 추가'],
  ['고객 관리 › 고객 · 사업장', '/pobs/:id/places · /pobs/:id/places/:placeId/edit', 'sites', 'k', '현장 › 구역 탭 (트리 끌어 옮기기 그대로)'],
  ['고객 관리 › 고객 · 사업장', '/pobs/:id/recipients', 'sites', 'k', '현장 › 알람 탭 (알림 제공 켜고 끄기 · 수신자 보기 · 최근 발송 결과)'],
  ['고객 관리 › 고객 · 사업장', '/bizs/:bizId/pobs/:pobId/members', 'sites', 'k', '현장 › 접근 계정 탭'],
  ['고객 관리 › 계정 · 접근 권한', '/users · /users/new · /users/:id · /users/:id/edit', 'users', 'k', '계정 목록 · 상세(잠금 해제 · 임시 비밀번호 · 상태) · 생성'],
  ['고객 관리 › 계정 · 접근 권한', '/users/:id/auth', 'users', 'k', '사업장 권한 읽기 R / 관리 M 부여 · 회수, 업체 상속 권한 회수'],
  ['영상 인프라 › 카메라 관리', '/cameras (카메라 자산)', 'assets', 'k', '자산 상태 · 유형 · 소유 · 등록 · 상태 변경 · 상세'],
  ['영상 인프라 › 카메라 관리', '/cameras (카메라 온보딩) · /cameras/:assetId', 'onboard', 'k', '장비 정보 → 연결 설정 → LTE → 현장 설치 → 사용자 확인 → 최종 점검'],
  ['영상 인프라 › CCTV 운영 현황', '/cctv · /cctv/:pobId/:cctvCd', 'cctv', 'p', '운영 개요 · AI 분석 · 운영 이력 · 분석 설정 탭 그대로 + 끊김 담당자 알림'],
  ['영상 인프라 › CCTV 운영 현황', '/pobs/:id/cctv · new · edit · analysis', 'cctv', 'k', 'CCTV 등록·수정(접속 정보 · 보드 API 키) · 카메라 분석 연동'],
  ['영상 인프라 › CCTV 운영 현황', '분석 설정 5단계 (감시 설정 → 분석 서버 → 실행계획 → 현장 시험 → 배포·복구)', 'cctv', 'k', '카메라 상세 › 분석 설정 탭'],
  ['영상 인프라 › PTZ 사용권', '/ptz/control', 'ptz', 'p', '활성 사용권 · 대기열 · 순위표 · 선점표 · 이력 · 강제 해제 + 고객 화면 PTZ 판 사용자 표시'],
  ['영상 인프라 › NVR · 서버', '/nvr · /pobs/:id/nvr · new · edit · /company-nvr/*', 'nvr', 'k', 'NVR 탭 (업체 소유 · 자사 공용, RTSP 템플릿, 채널 연결)'],
  ['영상 인프라 › NVR · 서버', '/pobs/:id/vdo · /pobs/:id/vdo/:cd/edit', 'nvr', 'k', '동영상서버 탭'],
  ['영상 인프라 › 엣지서버', '/edge/devices · new · :id · edit · models/*', 'edge', 'k', '엣지서버 목록 · 상세 · 분석 모델(지원 수준 정식/베타/실험)'],
  ['영상 인프라 › 엣지서버', '/edge/assignments/new · :id · edit', 'edge', 'k', '분석 대상 카메라 할당 · API 키'],
  ['AI 분석 › 분석서버', '/analysis/servers · new · :id (개요 · 실행 모델 · 카메라 분석 · 성능 · 배포 · 로그 · 실행 설정 · 터미널 · 수정)', 'servers', 'k', '그대로'],
  ['AI 분석 › 엣지 상태', '/analysis/nodes · /analysis/nodes/:ref', 'nodes', 'k', 'Orchestrator 노드 · 워크로드 재시작 · 작업 이력'],
  ['AI 분석 › 분석 구성', '/analysis/workflows · :wfId · :wfId/composition', 'workflows', 'k', '워크플로 편집기 · 통합 시험 · 게시'],
  ['AI 분석 › 모델 관리', '/analysis/models · new · :id/versions/new · versions/:verId', 'models', 'p', '카탈로그 · 버전 · 매니페스트 + 학습 데이터에서 만든 버전 표시'],
  ['자원 · 계약 › LTE 운영', '/lte-lines · /lte-lines/:id · /lte-lines/contracts · :id', 'lte', 'k', '보유 LTE · 요금제 카탈로그 · 제공 이력 · 구매 등록'],
  ['자원 · 계약 › 계약 · 비용', '/contracts · /contracts/:id', 'contracts', 'k', '공급·고객 계약, 만료 경고, CSV 사전검증, 입고 등록, 계약서 첨부'],
  ['시스템 › 도입 문의', '/inquiries', 'inquiry', 'p', '문의 목록 + [데모 현장 만들기] [체험판 열기] 다음 단계'],
  ['시스템 › 감사 로그', '/audit/bo · /audit/sys', 'audit', 'p', '운영자 · 사용자 탭 + 현장 화면 보기(대리 접속) 기록 탭'],
  ['API 연동 › 이벤트 웹훅', '/webhooks · /webhooks/new · /webhooks/:subsId', 'webhooks', 'k', '구독 범위 · 이벤트 타입 · 스냅샷 허용 · 시크릿 · 자동 중지/재개']
];
