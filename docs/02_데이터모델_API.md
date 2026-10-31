# 02. 데이터 모델 · API

화면이 쓰는 데이터 모양입니다. 서버 응답을 이 모양으로 맞추면 화면 코드는 그대로 씁니다.
(예시 값은 `js/data/mock.js`)

## 1. 데이터

### Camera 카메라
| 필드 | 형 | 설명 |
|---|---|---|
| id | number | |
| name | string | "카메라 1" |
| zone | string | 구역 "A" |
| kind | "고정형" \| "이동형" | 이동형이면 방향 조정(PTZ) 버튼 표시 |
| fav | boolean | 즐겨찾기 |
| streamUrl | string | **추가 필요** — 실시간 영상 주소 (지금은 tone 색으로 흉내) |

### Event 감지 이벤트
| 필드 | 형 | 설명 |
|---|---|---|
| id | number | |
| cameraId | number | |
| type | 코드 (8가지 고정, 이 순서) | `helmet` 안전모 미착용 · `vest` 안전조끼 미착용 · `fire` 불꽃/화재 감지 · `ladder` 사다리 규칙 위반 · `intrusion` 침입 · `fall` 쓰러짐 · `caught` 끼임 · `vehicle` 차량 감지 |
| date / time | "YYYY-MM-DD" / "HH:MM" | 감지 시각 (서버는 ISO 시각 하나로 줘도 됨) |
| status | `open` \| `doing` \| `done` \| `false` | 아래 상태 흐름 |
| conf | number | AI 확신도 % |
| box | [x%, y%, w%, h%] | 영상 기준 감지 박스 |
| summary | string | AI(VLM)가 쓴 상황 설명 |
| ackAt / doneAt | "HH:MM" | 연 시각 · 조치 완료 시각. **사람(담당자)은 감지에 두지 않음** — 보고서의 ownerId 로만 (2026-10 결정) |
| actions | string[] | 한 일 |
| memo | string | |
| ackAt / doneAt | "HH:MM" | 확인·완료 시각 → "확인까지 걸린 시간" 계산 |
| falseReason | string | 오탐 이유 (AI 재학습용) |
| snapshotUrl / clipUrl | string | **추가 필요** — 감지 순간 이미지, 전후 30초 영상 |

### Report 보고서
| 필드 | 형 | 설명 |
|---|---|---|
| id | number | |
| templateId | `nearmiss` \| `corrective` \| `accident` \| `daily` | 양식 (docs/03) |
| eventIds | number[] | 근거 감지 (여러 건 가능) |
| data | object | 양식 칸 값 (키 = templates.js의 field.key) |
| status | `draft` \| `done` | 작성 중 · 완성 (결재는 PDF 출력 후 손 서명 — 전자 결재는 안전톡 연동 때) |
| ownerId | string \| null | **보고서 담당자** — 작성 때 필수로 고름(기본값 없음). 결재란 "작성" 칸 |
| approvalLine | {role, userId, external?}[] | 결재란에 인쇄되는 직위·사람 |
| finishedAt | 'YYYY-MM-DD HH:MM' | 완성한 시각 |
| docNo | string | `SC-NM-20261021-001` |
| authorId, createdAt | | |

### 사용자·조직 → `docs/05`
Member · Company · ApprovalDefault (로그인은 고객사 공용 계정 1개, 명단의 사람은 로그인 안 함 — v84). 화면은 `SC.directory`로만 읽습니다. 자세히는 `docs/05`.

### 묶음 → `docs/06`
반복 감지는 Incident(묶음) + Event(감지) 구조 권장.

### 기타
- **Rule** 카메라 × 유형(8가지)마다 하나 `{ on, when:'always'|'work'|'custom', from, to, every:10|30|60(초) }`. 감지 구역(다각형)·유형 추가는 두지 않음 — 카메라 화면 전체에서 8가지 (2026-10 결정). 저장된 값이 없으면 `defaultRule` + `defaultRuleByType`.
- **Recipient** `{ userId, how, types:{ big, wear, etc } }` — 알림 받을 사람. big = 쓰러짐·끼임·화재, wear = 안전모·조끼 미착용, etc = 사다리·침입·차량.
- **StatsDay** 일별 집계 `{ d, n, done, fls, ackSum, ackN, type:{}, tf:{유형별 오탐}, hour:[24], cam:{}, zh:{구역:[24]} }` — 하루가 끝나면 서버가 만들어 둠. 위험 분석·기간별 통계는 이 줄들을 더해서 보여 줌(오늘은 화면이 감지 기록에서 바로 셈, `core/stats.js`).

## 2. 상태 흐름 (이벤트)

```
      (처리 도킹 열기)           [조치 완료]
  open ──────────────▶ doing ──────────────────▶ done
   │                     │
   └──────[오탐]─────────┴──────────────────────▶ false
```
- `open → doing` = **누군가 처리 도킹을 연 순간** (영상 칸·위험기록 줄·헤더 알약·경보) (`POST /api/events/{id}/ack` body `{ by, via:'open' }`). 별도 확인 버튼 없음.
  기록: `ackAt`(연 시각)만. 사람은 기록하지 않음 (로그인이 없어 확실하지 않음 — 담당자는 보고서에서).
  서버는 같은 건을 두 사람이 거의 동시에 열면 먼저 연 사람만 기록 (이미 doing이면 무시).
- `resolve`는 ackAt이 없으면 같이 채움 (확인 기록이 빠지지 않게). `doneBy` 기록
- `doing → done` 은 actions 1개 이상 필수
- 화면 색: open 빨강 · doing **노랑(단색)** · done 초록 · false 회색 (`tokens.css --st-*`)
- 처리 단위 = 같은 카메라 · 같은 유형의 진행 중 감지 묶음 (`docs/06`)

## 3. REST API (제안)

`api.js`의 함수와 1:1입니다.

| 함수 | 주소 | 보내는 값 | 받는 값 |
|---|---|---|---|
| listEvents | `GET /api/sites/{siteId}/events?from&to&status&type&cameraId&zoneId&q` | | Event[] — `q` = 검색어(카메라·구역·설치 위치·유형·한 일·메모·오탐 이유, v63) |
| exportEvents | `GET /api/sites/{siteId}/events.xlsx?` (listEvents 와 같은 조건) | | .xlsx — 위험기록 [엑셀 내려받기 · N건], 화면 목록과 같은 줄 |
| ackEvent | `POST /api/events/{id}/ack` | `{via:'open'}` | Event (ackAt) |
| uploadPhoto | `POST /api/photos` (multipart, 휴대폰 사진 찍기·앨범·PC 파일) | 이미지 | `{photoId, url}` — 처리 서랍에서 고르는 즉시 올림(v63) |
| resolveEvent | `POST /api/events/{id}/resolve` | `{actions[], memo, photoIds[]}` | Event (photos[]) — 보고서 "조치 후 사진" 기본값 |
| markFalse | `POST /api/events/{id}/false-alarm` | `{reason, note}` | Event — ★ 장면·30초 클립·박스·모델 버전을 학습 자료로 함께 저장 (`docs/07`) |
| requestPhoto | `POST /api/events/{id}/photo-requests` | `{userId}` | `{requestId}` → 서버가 문자 링크 발송 |
| (영상) | `GET /api/events/{id}/clip` | | 전후 30초 영상 |
| (AI 초안) | `POST /api/reports/draft` | `{templateId, eventIds[]}` | `{data, ai}` (docs/03) |
| saveReport | `POST /api/reports` · `PUT /api/reports/{id}` | `{templateId, eventIds, data, approvalLine}` | Report (`docNo` 포함) |
| finishReport | `POST /api/reports/{id}/finish` | `{approvalLine}` | Report (status=done) + 서버 PDF 생성 |
| reportPdf | `GET /api/reports/{id}/pdf` | | PDF 파일 |
| toggleRule | `PUT /api/cameras/{camId}/rules/{type}` | `{on}` | Rule |
| saveRule | `PUT /api/cameras/{camId}/rules/{type}` | `{when, from, to, every}` | Rule — [설정] 서랍 [저장] |
| (통계) | `GET /api/sites/{siteId}/stats?from=YYYY-MM-DD&to=YYYY-MM-DD` | | StatsDay[] (또는 합계 한 줄) — 일·월·분기·반기·연간 모두 from~to 로 |
| addRecipient | `POST /api/sites/{siteId}/recipients` | `{userId, how, types}` | Recipient |
| (엑셀) | `GET /api/sites/{siteId}/events.xlsx?…` | | 파일 |

## 4. 실시간 (WebSocket)

`wss://{host}/ws/sites/{siteId}` — 받은 메시지를 `store`에 반영하고 `store.notify()`.

| type | 내용 | 화면 반응 |
|---|---|---|
| `event.created` | `{event}` | 목록 맨 위, 영상 칸 빨강. 큰 위험이면 "새 위험" 강조(칸 번쩍임·탭 제목). 경보 팝업은 `popupRules`에 맞을 때만 |
| `event.updated` | `{event}` | 다른 사람이 처리한 결과 반영 |
| `event.photo` | `{eventId, photoUrl}` | 조치 후 사진 도착 |
| `report.updated` | `{report}` | 다른 사람이 보고서를 고치거나 완성함 |

## 5. 서버가 해야 하는 일 (화면에 없는 것)

- **에스컬레이션**: 경보 이벤트가 N분(기본 3분) 안에 ack 안 되면 지정자에게 문자+전화. 설정 `Escalation { on, min, to(userId) }` — `GET/PUT /api/sites/{siteId}/escalation`. 관제 띠의 `✉ ○○ 연락` 꼬리표는 "확인 필요 경과 ≥ min" 일 때 (실제로는 서버가 보낸 기록 `escalatedAt` 을 이벤트에 실어 주면 그 값으로)
- **자주 한 처리 집계 (v76)**: 반복 위반 유형마다 지난 90일 완료 건의 한 일 조합을 세어 가장 많은 것 — `GET /api/sites/{siteId}/top-actions` → `{ 유형: { acts[], n, of } }` (n = 이 조합으로 끝낸 건수, of = 그 유형 완료 전체). 처리 서랍 한 번 누르기 버튼
- **현장 도면 (v76)**: `SiteMap { imageUrl, w, h, zones:[{ id, x, y, w, h, label }], cams:{ 카메라id: { x, y, dir(도) } } }` — `GET/PUT /api/sites/{siteId}/map` (+ 도면 이미지 업로드). 설정 › 현장 정보·도면에서 카메라 점 끌기·방향 돌리기. 처리 서랍 "어디인지"
- **오탐률 달별 (v76)**: 위험 분석 "AI가 배우는 중"은 `statsDays` 를 달별로 더해 셈 (`fls ÷ n`). 학습 반영(모델 버전) 날짜를 함께 주면 선 위에 표시 가능
- **카메라 끊김 알림**: N분(기본 5분) 넘게 끊기면 문자
- **일별 집계**: 매일 자정에 그날 감지를 StatsDay 한 줄로 저장 (위험 분석·기간별 통계용)
- **일일 보고서 자동 작성**: 매일 18:00, 그날 이벤트로 `daily` 초안 생성 (위험기록 › 기간별 통계 › 일별에서 열림)
- **PDF 굳히기**: 완성할 때 A4 HTML(`report/paper.js`와 같은 마크업)을 헤드리스 브라우저로 PDF 저장 → 안전톡 문서함
- **오탐 이유 수집**: `falseReason`을 모델 재학습 데이터로

## 6. 안전톡 연동

| 연결 | 방향 | 내용 |
|---|---|---|
| 결재선 (연동 때) | 안전톡 → 안전캠 | 전자 결재를 붙일 때 회사 내부 결재선 + 외부(원도급·감리) 결재 순서를 그대로 사용. 반려 시 바로 앞 단계로 |
| 문서함 | 안전캠 → 안전톡 | 완성한 보고서 PDF, 일일 보고서 |
| 위험성평가 | 안전캠 → 안전톡 | 같은 유형 3회 이상이면 위험요인 후보 제안 |
| TBM | 안전캠 → 안전톡 | 전날 위험 장면·분석 문구를 TBM 주제로 |


## 경보 팝업 조건 (설정 › 경보 팝업)

```
PopupRules {            // 현장마다 하나. 기본 on:false
  on, types:[유형코드], minConf:0~100, after:분(0=바로), zones:['A',…](빈 배열=전체),
  hours:'always'|'night', newMin:분   // newMin = "새 위험" 강조 시간 (팝업과 무관)
}
GET  /api/sites/{siteId}/popup-rules
PUT  /api/sites/{siteId}/popup-rules   { …PopupRules }
```
- 화면: `core/api.js` `savePopupRules()` ← 이 함수만 실제 호출로 바꾸면 됨.
- 판단: `ui/alarm.js` `matches(e)` (유형·확신·구역·시간대) + `after`(실시간 도착 시 0이면 바로, 아니면 10초마다 `checkLate`).
- 서버에서도 같은 규칙으로 문자·전화 에스컬레이션을 정하면 화면과 어긋나지 않음.


## 카메라·구역 (설정 › 카메라·구역)

```
Zone   { id: 'A', name: 'A동 골조' }            // 화면은 S.sel.zoneName(id) 로만 이름을 읽음
Camera { id, name, zone(구역 id), location(설치 위치), fav(즐겨찾기), kind }   // 연결 상태 필드 없음 (2026-10 결정)
PUT /api/sites/{siteId}/zones    [{ id, name }]
PUT /api/sites/{siteId}/cameras  [{ id, name, zone, location, fav, order }]   // order = 목록 순서 = 관제 영상 벽 순서
```
- 화면: `core/api.js` `saveCameras()`. 카메라 이름·구역은 관제·처리 도킹·보고서 장소·알림 문자에 그대로 쓰임.
- 구역 삭제는 그 구역에 카메라가 없을 때만(있으면 화면이 막고 안내). 구역은 최소 1개. 지운 구역을 관제 구역 필터로 보고 있었으면 "전체"로.


## 응답 처리 규칙 (v70 · 컴온·조가테 공통 규칙 11장을 안전캠 서버 연결에 적용)
- **화면 먼저, 저장은 뒤에서**: [조치 완료]·[오탐으로 처리]·칩 고르기·보고서 저장은 화면을 먼저 바꾸고 서버에 보냄. 실패하면 원래대로 되돌리고 빨간 토스트("저장하지 못했어요. 다시 눌러 주세요")
- **진행 표시**: 1초 넘게 걸릴 수 있는 일(보고서 완성·PDF 만들기, 사용자 삭제, 엑셀 내려받기, 사진 올리기)은 버튼 자리에 "○○하는 중…" → 끝나면 "○○했어요" 토스트
- **순번 관리**: 요청마다 번호를 붙여, 늦게 온 옛 응답이 최신 화면을 덮지 않게. 저장 중에는 전체 새로고침 응답을 무시
- **같은 데이터면 다시 그리지 않음**: 5초 갱신·실시간 알림은 바뀐 것(변경번호 rev)만. 같으면 화면을 건드리지 않음 — 열린 판·스크롤·입력 중 글자가 그대로
- **넘기는 중·편집 중·움직이는 중에는 새로고침을 미룸** (처리 창 커지는 중, 조건 판 열린 중, 보고서 글자 입력 중)
- **바꾼 게 없으면 보내지 않음**: 수정 화면의 [저장]은 바꾼 게 없으면 서버 호출 없이 닫음
- **시각 기준**: 알림 중복·경과 시간은 서버 시각 기준(폰 시계와 다를 수 있음)
