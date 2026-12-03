/* =========================================================
   report/templates.js — 보고서 양식 정의 (5종)
   양식 하나 = 이름 + 언제 쓰나 + 칸 목록(sections → fields)
   이 정의 하나로 [입력 화면]과 [A4 문서]가 함께 그려집니다.
   → 새 양식은 여기에 객체 하나만 추가하면 됩니다. (docs/03_보고서.md)

   field 속성
     key    데이터 이름            label  화면에 쓰는 이름
     type   text | textarea | date | time | select | radio | checks | photo | risk | computed
     req    필수 여부              ai     AI가 자동으로 채우는 칸
     span   A4 표에서 차지하는 폭: 1(반 줄) | 2(한 줄)  (기본 2)
     options  select/radio/checks 선택지 (배열 또는 'users' | 'eventTypes')
     hint   입력칸 아래 도움말
   ========================================================= */
SC.report = SC.report || {};

/** 위험성 = 가능성(빈도) × 중대성(강도)  —  빈도·강도법 5×4 (1~20점)
 *  「사업장 위험성평가에 관한 지침」(고용노동부 고시)의 용어 + KOSHA GUIDE X-14(4M 리스크 평가) 단계·점수.
 *  현장 서식에서 가장 많이 쓰는 표준. 회사 기준이 다르면 이 표만 고치면 화면·A4·문구표가 같이 바뀜. (docs/03 §위험성) */
SC.report.RISK = {
  L_NAME: '가능성(빈도)', S_NAME: '중대성(강도)',
  likelihood: [
    ['1', '1 거의 없음', '그 작업에서 거의 일어나지 않음 (연 1~2회 아차사고 수준)'],
    ['2', '2 낮음', '드물게 일어남 (연 3~4회 아차사고 수준)'],
    ['3', '3 보통', '가끔 일어남 (연 5~6회 아차사고 · 3년에 재해 1건 수준)'],
    ['4', '4 높음', '자주 일어남 (연 7회 이상 아차사고 · 3년에 재해 2건 수준)'],
    ['5', '5 매우 높음', '거의 매번 일어남 (3년에 재해 3건 이상 또는 중대재해 수준)']
  ],
  severity: [
    ['1', '1 경미', '응급처치 정도, 일에 지장 없음'],
    ['2', '2 보통', '병원 치료 필요, 휴업 없거나 짧음 (타박상·염좌, 손실 99일 이하 수준)'],
    ['3', '3 중대', '오래 쉬어야 하는 부상 (골절·화상 등, 손실 100~309일 수준)'],
    ['4', '4 치명', '사망 · 영구 장해 (손실 310일 이상 수준)']
  ],
  /** 점수 → 등급 (KOSHA GUIDE X-14 관리 기준을 5단계로 묶음. 15점은 '매우 높음'에 포함) */
  bands: [
    { max: 3,  label: '매우 낮음', ok: true,  todo: '허용 · 현재 안전대책 유지',            color: '#E3F5EA', ink: '#0F6B3A' },
    { max: 6,  label: '낮음',     ok: true,  todo: '허용 · 안전 정보 제공·주기적 교육',      color: '#EEF6E3', ink: '#3B5B0F' },
    { max: 8,  label: '보통',     ok: true,  todo: '허용 · 위험 표지·작업절차 등 관리적 대책', color: '#FFF3DC', ink: '#7A3E04' },
    { max: 12, label: '높음',     ok: false, todo: '허용 불가 · 감소대책 시행 후 작업',      color: '#FDECEA', ink: '#A51D12' },
    { max: 20, label: '매우 높음', ok: false, todo: '허용 불가 · 즉시 개선, 개선 전 작업 중지', color: '#D92D20', ink: '#FFFFFF' }
  ],
  grade: function (l, s) {
    var v = (+l || 0) * (+s || 0);
    if (!v) return null;
    var b = SC.report.RISK.bands.filter(function (x) { return v <= x.max; })[0];
    return { v: v, label: b.label, ok: b.ok, todo: b.todo, color: b.color, ink: b.ink };
  }
};

SC.report.templates = {

  /* ---------------------------------------------------------- */
  nearmiss: {
    id: 'nearmiss', code: 'NM', name: '아차사고 보고서',
    use: '다칠 뻔했지만 다치지 않은 일. 넘어짐·미끄러짐, 낙하물 근접, 장비 근접 등',
    approvalTitle: '아 차 사 고   보 고 서',
    sections: [
      { title: '1. 발생 개요', fields: [
        { key: 'date', label: '발생 일자', type: 'date', req: 1, span: 1, ai: 1 },
        { key: 'time', label: '발생 시각', type: 'time', req: 1, span: 1, ai: 1 },
        { key: 'place', label: '발생 장소', type: 'text', req: 1, span: 1, ai: 1 },
        { key: 'work', label: '공종 · 작업', type: 'text', req: 1, span: 1, hint: '예: 골조 / 철근 운반' },
        { key: 'related', label: '관련 작업자', type: 'text', span: 2, hint: '소속 · 성명 (모르면 "확인 중")' },
        { key: 'eventType', label: '유형', type: 'select', options: 'eventTypes', req: 1, span: 2, ai: 1 }
      ]},
      { title: '2. 발생 경위', fields: [
        { key: 'story', label: '경위', type: 'textarea', req: 1, ai: 1, hint: '언제·어디서·누가·무엇을 하다가·어떻게 될 뻔했는지' },
        { key: 'photoBefore', label: '감지 장면', type: 'photo', source: 'snapshot', span: 1 },
        { key: 'photoAfter', label: '개선 후 사진', type: 'photo', source: 'upload', span: 1 }
      ]},
      { title: '3. 원인', fields: [
        { key: 'unsafeAct', label: '불안전한 행동', type: 'checks', options: SC.report.phrases.UNSAFE_ACT },      // 선택지는 report/phrases.js
        { key: 'unsafeCond', label: '불안전한 상태', type: 'checks', ai: 1, options: SC.report.phrases.UNSAFE_COND },
        { key: 'causeNote', label: '원인 설명', type: 'textarea' }
      ]},
      { title: '4. 위험성', fields: [
        { key: 'risk', label: '위험성', type: 'risk', req: 1, ai: 1 }
      ]},
      { title: '5. 재발 방지 대책', fields: [
        { key: 'measures', label: '대책', type: 'textarea', req: 1, ai: 1 },
        { key: 'measureOwner', label: '대책 담당', type: 'select', options: 'users', span: 1 },
        { key: 'measureDue', label: '완료 예정일', type: 'date', span: 1 }
      ]}
    ]
  },

  /* ---------------------------------------------------------- */
  corrective: {
    id: 'corrective', code: 'CA', name: '안전 시정조치 요구서 · 결과서',
    use: '불안전한 행동·상태를 고치라고 요구하고, 고친 결과를 사진으로 남김. 보호구 미착용, 사다리 규칙 위반, 화기 작업 등',
    approvalTitle: '안전 시정조치 요구서 및 결과서',
    sections: [
      { title: '1. 지적 내용', fields: [
        { key: 'date', label: '지적 일자', type: 'date', req: 1, span: 1, ai: 1 },
        { key: 'time', label: '지적 시각', type: 'time', req: 1, span: 1, ai: 1 },
        { key: 'place', label: '장소', type: 'text', req: 1, span: 1, ai: 1 },
        { key: 'target', label: '조치 대상', type: 'select', options: 'orgs', req: 1, span: 1, hint: '업체 · 팀' },
        { key: 'eventType', label: '유형', type: 'select', options: 'eventTypes', req: 1, span: 1, ai: 1 },
        { key: 'inspector', label: '지적자', type: 'text', span: 1 },
        { key: 'finding', label: '지적 사항', type: 'textarea', req: 1, ai: 1 },
        { key: 'basis', label: '관련 기준', type: 'text', ai: 1, hint: 'AI가 제안한 조항은 확인 후 사용하세요' },
        { key: 'urgency', label: '조치 기한', type: 'radio', options: ['즉시', '당일', '3일 이내', '7일 이내'], req: 1 }
      ]},
      { title: '2. 사진', fields: [
        { key: 'photoBefore', label: '조치 전', type: 'photo', source: 'snapshot', span: 1 },
        { key: 'photoAfter', label: '조치 후', type: 'photo', source: 'upload', span: 1, hint: '없으면 요구서로 먼저 올리고, 조치 후 사진은 나중에 붙여도 됩니다' }
      ]},
      { title: '3. 조치 결과', fields: [
        { key: 'result', label: '조치 내용', type: 'textarea', req: 1, ai: 1 },
        { key: 'doneDate', label: '조치 완료일', type: 'date', span: 1, ai: 1 },
        { key: 'doneBy', label: '조치자', type: 'select', options: 'users', span: 1, ai: 1 },
        { key: 'verdict', label: '확인 결과', type: 'radio', options: ['적합', '부적합 (재조치)'], req: 1 }
      ]}
    ]
  },

  /* ---------------------------------------------------------- */
  accident: {
    id: 'accident', code: 'AC', name: '사고 발생 보고 (속보)',
    use: '사람이 다쳤을 때 바로 올리는 첫 보고. 이후 법정 서류(산업재해조사표)의 바탕이 됨',
    approvalTitle: '사 고 발 생 보 고 (속 보)',
    notice: '사망 또는 3일 이상 휴업이 필요한 재해는 발생일로부터 1개월 안에 산업재해조사표를 관할 지방고용노동관서에 내야 합니다. 중대재해는 지체 없이 보고해야 합니다.',
    sections: [
      { title: '1. 발생 개요', fields: [
        { key: 'date', label: '발생 일자', type: 'date', req: 1, span: 1, ai: 1 },
        { key: 'time', label: '발생 시각', type: 'time', req: 1, span: 1, ai: 1 },
        { key: 'place', label: '발생 장소', type: 'text', req: 1, span: 1, ai: 1 },
        { key: 'eventType', label: '사고 유형', type: 'select', options: 'eventTypes', req: 1, span: 1, ai: 1 },
        { key: 'work', label: '작업 내용', type: 'text', span: 2 }
      ]},
      { title: '2. 다친 사람', fields: [
        { key: 'victimName', label: '성명', type: 'text', req: 1, span: 1 },
        { key: 'victimOrg', label: '소속', type: 'select', options: 'orgs', req: 1, span: 1 },
        { key: 'victimJob', label: '직종', type: 'text', span: 1 },
        { key: 'victimCareer', label: '경력', type: 'text', span: 1, hint: '예: 3년' },
        { key: 'injury', label: '다친 곳 · 정도', type: 'text', req: 1 },
        { key: 'injuryClass', label: '재해 정도', type: 'radio', options: ['치료 불필요', '경상 (치료)', '휴업 필요', '중상', '사망'], req: 1 }
      ]},
      { title: '3. 경위와 응급 조치', fields: [
        { key: 'story', label: '발생 경위', type: 'textarea', req: 1, ai: 1 },
        { key: 'firstAid', label: '응급 조치', type: 'textarea', ai: 1 },
        { key: 'hospital', label: '후송 병원', type: 'text', span: 1 },
        { key: 'reportedTo', label: '보고한 곳', type: 'checks', span: 1, options: ['현장소장', '본사 안전팀', '발주처 · 감리', '관할 노동관서'] },
        { key: 'photoBefore', label: '감지 장면', type: 'photo', source: 'snapshot', span: 1 },
        { key: 'photoAfter', label: '현장 사진', type: 'photo', source: 'upload', span: 1 }
      ]},
      { title: '4. 재발 방지 대책', fields: [
        { key: 'measures', label: '대책', type: 'textarea', ai: 1 }
      ]}
    ]
  },

  /* ---------------------------------------------------------- */
  daily: {
    id: 'daily', code: 'DR', name: '위험 감지 일일 보고서',
    use: '하루 동안 AI가 감지한 위험과 처리 결과 요약. 매일 18:00 자동 작성',
    approvalTitle: '위 험 감 지  일 일 보 고 서',
    sections: [
      { title: '1. 개요', fields: [
        { key: 'date', label: '보고 일자', type: 'date', req: 1, span: 1, ai: 1 },
        { key: 'site', label: '현장', type: 'text', span: 1, ai: 1 },
        { key: 'kpi', label: '집계', type: 'computed', calc: 'kpi' }
      ]},
      { title: '2. 감지 목록', fields: [
        { key: 'list', label: '목록', type: 'computed', calc: 'eventList' }
      ]},
      { title: '3. 주요 장면', fields: [
        { key: 'photoBefore', label: '주요 장면 1', type: 'photo', source: 'snapshot', span: 1 },
        { key: 'photoAfter', label: '주요 장면 2', type: 'photo', source: 'snapshot2', span: 1 }
      ]},
      { title: '4. 특이사항과 계획', fields: [
        { key: 'notes', label: '특이사항', type: 'textarea', ai: 1 },
        { key: 'plan', label: '익일 조치 계획', type: 'textarea', ai: 1 }
      ]}
    ]
  },

  /* ---------------------------------------------------------- v100 · v102
     기간 분석 보고서 — 한 주·한 달·분기·반기·한 해의 감지를 묶어 해석하고 다음 기간 관리로 잇는 보고서.
     어디서 시작하든(위험 분석 · 기간별 통계 · 보고서 메뉴) 작성 화면 1단계 "기간·특이사항 선택"(wizard.js anStart)를 거침.
     숫자·판정은 코드(core/insights.js), 특이사항·추이·핵심 숫자는 작성 시점 값으로 굳혀 data._an 에 저장.
     A4 순서 = 윗사람이 읽는 순서: 요약(결론·핵심 숫자·추이) → 지난 기간 중점 관리 결과 → 특이사항(대표 장면) → 개선된 점 → 상위 표 → 다음 기간 중점 관리(담당·기한) → 건의 사항 → 부록(판정 근거)
     작성 화면 입력칸은 이 정의가 아니라 wizard.js anForm (사람이 정하는 것만: 특이사항 · 결론 · 지난 결과 · 중점 관리 표 · 건의) */
  analysis: {
    id: 'analysis', code: 'AN', name: '기간 분석 보고서',
    use: '한 주·한 달·분기·반기·한 해의 감지를 묶어 추세와 문제 구역을 해석하고 다음 기간 중점 관리까지 정리. 기간과 범위만 고르면 초안이 써집니다',
    approvalTitle: '위 험 감 지  분 석 보 고 서',
    sections: [
      { title: '1. 요약', fields: [
        { key: 'period', label: '기간', type: 'computed', calc: 'anPeriod', span: 1, ai: 1 },
        { key: 'scope', label: '범위', type: 'computed', calc: 'anScope', span: 1 },
        { key: 'summary', label: '결론', type: 'textarea', req: 1, ai: 1 },
        { key: 'kpi', label: '핵심 숫자', type: 'computed', calc: 'anKpi', wide: 1, ai: 1 },
        { key: 'trend', label: '감지 추이', type: 'computed', calc: 'anTrend', wide: 1, ai: 1 }
      ]},
      { title: '2. 지난 기간 중점 관리 결과', fields: [
        { key: 'prevResult', label: '지난 기간 결과', type: 'computed', calc: 'anPrev', wide: 1, ai: 1 }
      ]},
      { title: '3. 주요 특이사항과 해석', fields: [
        { key: 'findings', label: '특이사항', type: 'findings', wide: 1, ai: 1 }
      ]},
      { title: '4. 개선된 점', fields: [
        { key: 'good', label: '개선', type: 'computed', calc: 'anGood', wide: 1 }
      ]},
      { title: '5. 유형·카메라별 상위', fields: [
        { key: 'tables', label: '상위', type: 'computed', calc: 'anTables', wide: 1 }
      ]},
      { title: '6. 다음 기간 중점 관리', fields: [
        { key: 'planRows', label: '중점 관리', type: 'computed', calc: 'anPlan', wide: 1, ai: 1 }
      ]},
      { title: '7. 건의 사항', fields: [
        { key: 'ask', label: '건의', type: 'textarea' }
      ]},
      { title: '부록. 판정 근거', fields: [
        { key: 'basis', label: '근거', type: 'computed', calc: 'anBasis', wide: 1 }
      ]}
    ]
  }
};

SC.report.ASK_INJURY = ['fall', 'caught', 'vehicle'];
