-- =========================================================
-- 안전캠 새 사이트 DB 스키마 (PostgreSQL 16)
-- - 이 파일이 테이블 정의서의 원본입니다. docs/09 의 표는 이 파일에서 만들어집니다.
--   (각 칸 줄 끝의 "-- 설명" 이 정의서 설명 칸, "-- @표" 줄이 표 설명)
-- - 화면이 쓰는 데이터 모양: docs/02 · 05 · 06 · 07
-- - 감지 유형 8가지 코드: helmet vest fire ladder intrusion fall caught vehicle
-- - 시각은 모두 timestamptz (서버 시각 기준, 화면 표시는 Asia/Seoul)
-- =========================================================

-- @표 sites | 현장 | 현장 1곳 = 한 줄. 지금은 현장 1곳이지만 여러 현장을 받을 수 있게 모든 표가 site_id 를 가짐
CREATE TABLE sites (
  id            bigserial PRIMARY KEY,
  name          text NOT NULL,                       -- 현장 이름 "건설사업장"
  site_type     text NOT NULL DEFAULT '건설 현장',     -- 현장 종류 (건설 현장·제조 공장·물류 센터)
  address       text NOT NULL DEFAULT '',            -- 주소
  work_from     time NOT NULL DEFAULT '07:00',       -- 작업 시작 (감지 규칙 '작업 시간'의 기준)
  work_to       time NOT NULL DEFAULT '18:00',       -- 작업 끝
  holiday       text NOT NULL DEFAULT '일요일',        -- 휴무일
  drawing_file_id bigint,                            -- 현장 도면 파일 (files.id)
  talk_site_id  text,                                -- 연결된 안전톡 현장 ID (연동 전 비움)
  created_at    timestamptz NOT NULL DEFAULT now(),  -- 만든 시각
  updated_at    timestamptz NOT NULL DEFAULT now()   -- 고친 시각
);

-- @표 site_settings | 현장 설정 | 현장마다 한 줄. 경보 팝업·묶음·관제 화면 기본값
CREATE TABLE site_settings (
  site_id         bigint PRIMARY KEY REFERENCES sites(id) ON DELETE CASCADE, -- 현장
  popup_rules     jsonb NOT NULL DEFAULT '{"on":false,"types":["fall","caught"],"minConf":80,"after":3,"zones":[],"hours":"always"}', -- 경보 팝업 조건 (docs/02 PopupRules)
  alarm_types     text[] NOT NULL DEFAULT '{fall,fire,caught}',               -- 큰 위험 유형 (한 건씩 처리)
  repeat_types    text[] NOT NULL DEFAULT '{helmet,vest,ladder,intrusion,vehicle}', -- 반복 위반 유형 (묶어서 처리)
  group_window_min int NOT NULL DEFAULT 30,          -- 묶음 간격(분): 같은 카메라·유형이 이 안에 또 오면 한 묶음
  new_min         int NOT NULL DEFAULT 10,           -- "새 위험" 강조 시간(분)
  flash_sec       int NOT NULL DEFAULT 5,            -- 새 감지 영상 칸 번쩍임(초)
  default_layout  int NOT NULL DEFAULT 4 CHECK (default_layout IN (1,4,9,16)), -- 관제 처음 분할
  patrol_sec      int NOT NULL DEFAULT 10,           -- 순찰 간격(초)
  escalate_min    int NOT NULL DEFAULT 3,            -- 큰 위험을 아무도 안 열면 몇 분 뒤 윗사람 연락
  cam_down_min    int NOT NULL DEFAULT 5,            -- 카메라 끊김 몇 분 넘으면 문자
  external_approver_id bigint,                       -- 외부 확인(감리) 사람 (members.id)
  link_daily_report boolean NOT NULL DEFAULT true,   -- 안전톡 연동: 일일 보고서 → 문서함
  link_risk_suggest boolean NOT NULL DEFAULT true,   -- 안전톡 연동: 감지 사례 → 위험성평가 후보
  link_tbm        boolean NOT NULL DEFAULT true,     -- 안전톡 연동: 위험 분석 → TBM 주제
  updated_at      timestamptz NOT NULL DEFAULT now() -- 고친 시각
);

-- @표 files | 파일 | 올린 사진·현장 도면·보고서 PDF·학습용 프레임/클립. 실제 파일은 저장 폴더에, 여기엔 위치만
CREATE TABLE files (
  id            bigserial PRIMARY KEY,
  site_id       bigint NOT NULL REFERENCES sites(id), -- 현장
  kind          text NOT NULL CHECK (kind IN ('photo','drawing','report_pdf','frame','clip','export')), -- 종류
  storage_path  text NOT NULL,                       -- 저장 위치 (예: photos/2026/10/abc.jpg)
  mime          text NOT NULL,                       -- 파일 형식 (image/jpeg 등)
  bytes         bigint NOT NULL DEFAULT 0,           -- 크기
  created_at    timestamptz NOT NULL DEFAULT now()   -- 올린 시각
);
ALTER TABLE sites ADD CONSTRAINT sites_drawing_fk FOREIGN KEY (drawing_file_id) REFERENCES files(id);

-- @표 zones | 구역 | 카메라를 묶는 구역 "A구역". 이름은 설정에서 바꿈
CREATE TABLE zones (
  id            bigserial PRIMARY KEY,
  site_id       bigint NOT NULL REFERENCES sites(id) ON DELETE CASCADE, -- 현장
  code          text NOT NULL,                       -- 구역 코드 'A' (화면 표시 순서·짧은 이름)
  name          text NOT NULL,                       -- 구역 이름 "A동 골조"
  sort_order    int NOT NULL DEFAULT 0,              -- 순서
  UNIQUE (site_id, code)
);

-- @표 cameras | 카메라 | 영상 서버(기존)의 카메라와 1:1. 이름·구역·순서는 새 사이트에서 관리
CREATE TABLE cameras (
  id            bigserial PRIMARY KEY,
  site_id       bigint NOT NULL REFERENCES sites(id) ON DELETE CASCADE, -- 현장
  src_camera_id text NOT NULL,                       -- 기존 시스템의 카메라 ID (감지 데이터 짝 맞춤용)
  zone_id       bigint NOT NULL REFERENCES zones(id), -- 구역
  name          text NOT NULL,                       -- 카메라 이름 "카메라 1"
  location      text NOT NULL DEFAULT '',            -- 설치 위치 "3층 계단 앞"
  kind          text NOT NULL DEFAULT 'fixed' CHECK (kind IN ('fixed','ptz')), -- 고정형 / 이동형(방향 조정)
  is_fav        boolean NOT NULL DEFAULT false,      -- 즐겨찾기
  sort_order    int NOT NULL DEFAULT 0,              -- 목록 순서 = 관제 영상 벽 순서
  stream_url    text NOT NULL DEFAULT '',            -- 실시간 영상 주소 (HLS .m3u8 또는 WebRTC)
  aspect        text NOT NULL DEFAULT '16:9',        -- 영상 비율 (보류 결정: 실제 영상 확인 후)
  plan_x        real,                                -- 도면 위 위치 x (0~1)
  plan_y        real,                                -- 도면 위 위치 y (0~1)
  created_at    timestamptz NOT NULL DEFAULT now(),  -- 만든 시각
  UNIQUE (site_id, src_camera_id)
);

-- @표 detection_rules | 감지 규칙 | 카메라 × 유형(8가지)마다 한 줄. 없으면 기본값 사용
CREATE TABLE detection_rules (
  camera_id     bigint NOT NULL REFERENCES cameras(id) ON DELETE CASCADE, -- 카메라
  type          text NOT NULL,                       -- 감지 유형 코드
  is_on         boolean NOT NULL DEFAULT true,       -- 켜기
  when_mode     text NOT NULL DEFAULT 'always' CHECK (when_mode IN ('always','work','custom')), -- 항상 / 작업 시간 / 직접
  from_time     time,                                -- 직접일 때 시작
  to_time       time,                                -- 직접일 때 끝
  every_sec     int NOT NULL DEFAULT 30 CHECK (every_sec IN (10,30,60)), -- 확인 주기(초)
  updated_at    timestamptz NOT NULL DEFAULT now(),  -- 고친 시각
  PRIMARY KEY (camera_id, type)
);

-- @표 companies | 업체 | 사용자 소속, 보고서 "조치 대상 업체"
CREATE TABLE companies (
  id            bigserial PRIMARY KEY,
  site_id       bigint NOT NULL REFERENCES sites(id) ON DELETE CASCADE, -- 현장
  name          text NOT NULL,                       -- 업체 이름
  kind          text NOT NULL CHECK (kind IN ('prime','sub','supervisor')), -- 원도급 / 협력사 / 감리
  deleted_at    timestamptz                          -- 지운 시각 (지난 기록 표시용으로 남김)
);

-- @표 members | 사용자 | 로그인·등급 없음, 관리자 1명이 등록 (docs/05). 지워도 지난 기록 이름은 남게 표시만
CREATE TABLE members (
  id            bigserial PRIMARY KEY,
  site_id       bigint NOT NULL REFERENCES sites(id) ON DELETE CASCADE, -- 현장
  company_id    bigint REFERENCES companies(id),     -- 소속 업체
  name          text NOT NULL,                       -- 이름
  phone         text NOT NULL,                       -- 휴대폰 (문자 알림·나중에 안전톡 회원 짝 맞춤)
  email         text NOT NULL DEFAULT '',            -- 이메일
  position      text NOT NULL DEFAULT '',            -- 직책 "안전관리자"
  is_admin      boolean NOT NULL DEFAULT false,      -- 관리자 (현장에 1명)
  talk_user_id  text,                                -- 연결된 안전톡 회원 ID (연동 전 비움)
  created_at    timestamptz NOT NULL DEFAULT now(),  -- 등록 시각
  deleted_at    timestamptz                          -- 지운 시각
);
CREATE UNIQUE INDEX members_one_admin ON members(site_id) WHERE is_admin AND deleted_at IS NULL;
ALTER TABLE site_settings ADD CONSTRAINT settings_ext_fk FOREIGN KEY (external_approver_id) REFERENCES members(id);

-- @표 recipients | 알림 받을 사람 | 새 감지 문자 알림 대상과 받을 유형 묶음
CREATE TABLE recipients (
  site_id       bigint NOT NULL REFERENCES sites(id) ON DELETE CASCADE, -- 현장
  member_id     bigint NOT NULL REFERENCES members(id) ON DELETE CASCADE, -- 사람
  how           text NOT NULL DEFAULT 'sms' CHECK (how IN ('sms','call','sms_call')), -- 문자 / 전화 / 둘 다
  recv_big      boolean NOT NULL DEFAULT true,       -- 큰 위험 받기 (쓰러짐·끼임·화재)
  recv_wear     boolean NOT NULL DEFAULT true,       -- 보호구 받기 (안전모·조끼)
  recv_etc      boolean NOT NULL DEFAULT false,      -- 기타 받기 (사다리·침입·차량)
  PRIMARY KEY (site_id, member_id)
);

-- @표 approval_defaults | 결재란 기본값 | 보고서 양식별 결재란 칸 (출력 후 손 서명)
CREATE TABLE approval_defaults (
  site_id       bigint NOT NULL REFERENCES sites(id) ON DELETE CASCADE, -- 현장
  template_id   text NOT NULL CHECK (template_id IN ('nearmiss','corrective','accident','daily')), -- 양식
  steps         jsonb NOT NULL DEFAULT '[]',         -- [{role, pick:'fixed'|'assignee', memberId}]
  external      boolean NOT NULL DEFAULT false,      -- 외부 확인(감리) 칸 넣기
  PRIMARY KEY (site_id, template_id)
);

-- @표 incidents | 감지 묶음 | 같은 카메라·같은 유형의 반복 감지를 한 번에 처리하는 단위 (docs/06). 처리 상태는 여기에
CREATE TABLE incidents (
  id            bigserial PRIMARY KEY,
  site_id       bigint NOT NULL REFERENCES sites(id), -- 현장
  camera_id     bigint NOT NULL REFERENCES cameras(id), -- 카메라
  type          text NOT NULL,                       -- 감지 유형 코드
  status        text NOT NULL DEFAULT 'open' CHECK (status IN ('open','doing','done','false')), -- 확인 필요 / 조치 중 / 조치 완료 / 오탐
  first_at      timestamptz NOT NULL,                -- 첫 감지 시각
  last_at       timestamptz NOT NULL,                -- 마지막 감지 시각
  event_count   int NOT NULL DEFAULT 1,              -- 묶인 감지 수 (도킹 제목 ×횟수)
  lead_event_id bigint,                              -- 대표 감지 (영상·사진에 쓰는 것)
  ack_at        timestamptz,                         -- 처음 연 시각 (open→doing)
  done_at       timestamptz,                         -- 조치 완료·오탐 처리 시각
  actions       text[] NOT NULL DEFAULT '{}',        -- 한 일 (조치 칩)
  memo          text NOT NULL DEFAULT '',            -- 메모
  false_reason  text,                                -- 오탐 이유 (AI 재학습용)
  false_note    text,                                -- 오탐 메모
  rev           bigint NOT NULL DEFAULT 1,           -- 변경 번호 (바뀐 것만 화면에 다시 그림)
  updated_at    timestamptz NOT NULL DEFAULT now()   -- 고친 시각
);
CREATE INDEX incidents_site_status ON incidents(site_id, status, last_at DESC);

-- @표 events | 감지 기록 | 기존 AI 서버가 감지할 때마다 한 줄 (연동으로 받아 옴). 사람 처리 내용은 incidents 에
CREATE TABLE events (
  id            bigserial PRIMARY KEY,
  site_id       bigint NOT NULL REFERENCES sites(id), -- 현장
  camera_id     bigint NOT NULL REFERENCES cameras(id), -- 카메라
  incident_id   bigint REFERENCES incidents(id),     -- 속한 묶음
  src_event_id  text NOT NULL,                       -- 기존 시스템의 감지 ID (같은 감지 두 번 받지 않게)
  type          text NOT NULL CHECK (type IN ('helmet','vest','fire','ladder','intrusion','fall','caught','vehicle')), -- 감지 유형
  detected_at   timestamptz NOT NULL,                -- 감지 시각
  conf          smallint NOT NULL CHECK (conf BETWEEN 0 AND 100), -- AI 확신도(%)
  box           real[] NOT NULL,                     -- 감지 박스 [x, y, w, h] (영상 기준 0~1)
  summary       text NOT NULL DEFAULT '',            -- AI(VLM) 상황 설명
  snapshot_url  text,                                -- 감지 순간 이미지 주소 (기존 영상 서버)
  clip_url      text,                                -- 전후 30초 영상 주소
  model_version text,                                -- 감지한 AI 모델 버전 (학습 자료에 필요)
  received_at   timestamptz NOT NULL DEFAULT now(),  -- 새 사이트가 받은 시각
  UNIQUE (site_id, src_event_id)
);
CREATE INDEX events_site_time ON events(site_id, detected_at DESC);
CREATE INDEX events_incident ON events(incident_id);
ALTER TABLE incidents ADD CONSTRAINT incidents_lead_fk FOREIGN KEY (lead_event_id) REFERENCES events(id);

-- @표 incident_photos | 조치 사진 | 처리 창에서 찍거나 고른 조치 후 사진
CREATE TABLE incident_photos (
  incident_id   bigint NOT NULL REFERENCES incidents(id) ON DELETE CASCADE, -- 묶음
  file_id       bigint NOT NULL REFERENCES files(id), -- 사진 파일
  created_at    timestamptz NOT NULL DEFAULT now(),  -- 올린 시각
  PRIMARY KEY (incident_id, file_id)
);

-- @표 photo_requests | 사진 요청 | 현장 사람에게 문자 링크로 조치 사진을 요청한 기록
CREATE TABLE photo_requests (
  id            bigserial PRIMARY KEY,
  incident_id   bigint NOT NULL REFERENCES incidents(id) ON DELETE CASCADE, -- 묶음
  member_id     bigint NOT NULL REFERENCES members(id), -- 받는 사람
  token         text NOT NULL UNIQUE,                -- 문자 링크용 1회 열쇠
  sent_at       timestamptz NOT NULL DEFAULT now(),  -- 보낸 시각
  expires_at    timestamptz NOT NULL,                -- 링크 만료
  done_at       timestamptz                          -- 사진이 들어온 시각
);

-- @표 reports | 보고서 | 아차사고·시정조치·사고·일일 4가지 양식. 칸 값은 data 에 통째로
CREATE TABLE reports (
  id            bigserial PRIMARY KEY,
  site_id       bigint NOT NULL REFERENCES sites(id), -- 현장
  template_id   text NOT NULL CHECK (template_id IN ('nearmiss','corrective','accident','daily')), -- 양식
  doc_no        text UNIQUE,                         -- 문서번호 SC-NM-20261021-001 (완성할 때 붙음)
  status        text NOT NULL DEFAULT 'draft' CHECK (status IN ('draft','done')), -- 작성 중 / 완성
  data          jsonb NOT NULL DEFAULT '{}',         -- 양식 칸 값 (키 = templates.js field.key)
  ai_fields     text[] NOT NULL DEFAULT '{}',        -- AI가 채운 칸 (화면에 표시)
  owner_id      bigint REFERENCES members(id),       -- 보고서 담당자 (결재란 "작성")
  approval_line jsonb NOT NULL DEFAULT '[]',         -- 인쇄되는 결재란 [{role, memberId, external}]
  pdf_file_id   bigint REFERENCES files(id),         -- 완성 PDF
  talk_doc_id   text,                                -- 안전톡 문서함에 보낸 문서 ID
  created_at    timestamptz NOT NULL DEFAULT now(),  -- 만든 시각
  updated_at    timestamptz NOT NULL DEFAULT now(),  -- 고친 시각
  finished_at   timestamptz,                         -- 완성 시각
  rev           bigint NOT NULL DEFAULT 1            -- 변경 번호
);
CREATE INDEX reports_site_time ON reports(site_id, created_at DESC);

-- @표 report_incidents | 보고서 근거 | 보고서 1건에 묶인 감지 묶음 (여러 건 가능)
CREATE TABLE report_incidents (
  report_id     bigint NOT NULL REFERENCES reports(id) ON DELETE CASCADE, -- 보고서
  incident_id   bigint NOT NULL REFERENCES incidents(id), -- 감지 묶음
  PRIMARY KEY (report_id, incident_id)
);

-- @표 doc_counters | 문서번호 순번 | 양식·날짜별 마지막 번호 (동시에 완성해도 번호가 겹치지 않게)
CREATE TABLE doc_counters (
  site_id       bigint NOT NULL REFERENCES sites(id), -- 현장
  template_id   text NOT NULL,                       -- 양식
  day           date NOT NULL,                       -- 날짜
  last_no       int NOT NULL DEFAULT 0,              -- 마지막 번호
  PRIMARY KEY (site_id, template_id, day)
);

-- @표 training_samples | AI 학습 자료 | 오탐 장면을 영구 보관하고 검토·라벨을 다는 곳 (docs/07)
CREATE TABLE training_samples (
  id            bigserial PRIMARY KEY,
  site_id       bigint NOT NULL REFERENCES sites(id), -- 현장
  incident_id   bigint NOT NULL REFERENCES incidents(id), -- 묶음
  event_id      bigint NOT NULL REFERENCES events(id), -- 대표 감지
  type          text NOT NULL,                       -- 감지 유형
  conf          smallint NOT NULL,                   -- AI 확신도
  box           real[] NOT NULL,                     -- 감지 박스
  model_version text,                                -- 모델 버전
  frame_file_id bigint REFERENCES files(id),         -- 원본 프레임 (영구)
  clip_file_id  bigint REFERENCES files(id),         -- 전후 30초 클립 (영구)
  reason        text NOT NULL,                       -- 오탐 이유
  note          text NOT NULL DEFAULT '',            -- 메모
  status        text NOT NULL DEFAULT 'pending' CHECK (status IN ('pending','reviewed','used')), -- 검토 대기 / 검토 완료 / 학습 반영
  label         text CHECK (label IN ('background','positive','exclude')), -- 학습 라벨
  created_at    timestamptz NOT NULL DEFAULT now(),  -- 만든 시각
  reviewed_at   timestamptz                          -- 검토 시각
);

-- @표 stats_days | 일별 집계 | 매일 자정에 그날 감지를 한 줄로. 위험 분석·기간별 통계는 이 줄을 더해서 보여 줌
CREATE TABLE stats_days (
  site_id       bigint NOT NULL REFERENCES sites(id), -- 현장
  day           date NOT NULL,                       -- 날짜
  total         int NOT NULL DEFAULT 0,              -- 감지 수
  done          int NOT NULL DEFAULT 0,              -- 조치 완료 수
  false_alarms  int NOT NULL DEFAULT 0,              -- 오탐 수
  ack_sec_sum   bigint NOT NULL DEFAULT 0,           -- 확인까지 걸린 시간 합(초)
  ack_count     int NOT NULL DEFAULT 0,              -- 확인한 건수
  detail        jsonb NOT NULL DEFAULT '{}',         -- 유형별·시간대별·카메라별·구역별 수 (docs/02 StatsDay)
  PRIMARY KEY (site_id, day)
);

-- @표 notifications | 발송 기록 | 문자·전화 알림을 보낸 기록 (같은 알림을 두 번 보내지 않게)
CREATE TABLE notifications (
  id            bigserial PRIMARY KEY,
  site_id       bigint NOT NULL REFERENCES sites(id), -- 현장
  kind          text NOT NULL CHECK (kind IN ('new_event','escalate','cam_down','photo_request')), -- 새 감지 / 윗사람 연락 / 카메라 끊김 / 사진 요청
  member_id     bigint REFERENCES members(id),       -- 받는 사람
  incident_id   bigint REFERENCES incidents(id),     -- 관련 묶음
  channel       text NOT NULL CHECK (channel IN ('sms','call')), -- 문자 / 전화
  sent_at       timestamptz NOT NULL DEFAULT now(),  -- 보낸 시각
  result        text NOT NULL DEFAULT 'sent'         -- 결과 (sent / failed:사유)
);
