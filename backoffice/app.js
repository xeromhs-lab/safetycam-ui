/* =========================================================
   backoffice/app.js — 백오피스 시안 화면들
   주소: #화면이름 (예: #golive). 화면마다 머리에 [기존]/[보강]/[새로]와, 기존 화면에서 그대로 살린 것(keep 줄)을 적음.
   ========================================================= */
(function () {
  var $ = function (s, r) { return (r || document).querySelector(s); };
  var esc = function (s) { return String(s == null ? '' : s).replace(/[&<>"]/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]; }); };
  var S = { site: 'P1041', tab: {}, sample: 'S-2291', view: 'P1021', rw: false, filter: {} };   // 화면 상태 (시안)
  var TGN = { k: ['기존', 'k'], p: ['보강', 'p'], n: ['새로', 'n'] };
  function tg(t) { return t && TGN[t] ? '<span class="tg ' + TGN[t][1] + '">' + TGN[t][0] + '</span>' : ''; }
  function ph(crumb, title, t, desc, right) {
    return '<div class="ph"><div><div class="crumb">' + esc(crumb) + '</div><h1>' + esc(title) + tg(t) + '</h1>' + (desc ? '<p>' + desc + '</p>' : '') + '</div><span class="sp"></span>' + (right || '') + '</div>';
  }
  function keep(list) { return '<div class="keep"><b>그대로 살린 것</b>' + list.map(function (x) { return '<span>' + esc(x) + '</span>'; }).join('') + '</div>'; }
  function why(html, k) { return '<div class="why' + (k ? ' k' : '') + '">' + html + '</div>'; }
  function st(c, t) { return '<span class="st ' + c + '">' + esc(t) + '</span>'; }
  function pill(c, t) { return '<span class="pill ' + (c || '') + '">' + esc(t) + '</span>'; }
  function tbl(head, rows, cls) { return '<div class="tblw"><table class="t ' + (cls || '') + '"><thead><tr>' + head.map(function (h) { return '<th>' + h + '</th>'; }).join('') + '</tr></thead><tbody>' + rows.join('') + '</tbody></table></div>'; }
  function chips(key, list) {
    var cur = S.filter[key] || list[0][0];
    return '<div class="chips" role="group">' + list.map(function (c) { return '<button type="button" class="chip' + (cur === c[0] ? ' on' : '') + '" data-f="' + key + '" data-v="' + c[0] + '">' + esc(c[1]) + (c[2] != null ? ' <em class="num">' + c[2] + '</em>' : '') + '</button>'; }).join('') + '</div>';
  }
  function fv(key, def) { return S.filter[key] || def; }
  function pobName(id) { var p = BO.pob(id); if (!p) return '-'; return '<b>' + esc(BO.biz(p.biz).nm) + '</b> › ' + esc(p.nm); }
  function go(id) { return ' data-go="' + id + '"'; }
  function toast(m) { var t = document.createElement('div'); t.className = 'toast'; t.textContent = m; document.body.appendChild(t); setTimeout(function () { t.remove(); }, 2600); }
  function drawer(title, body, foot) {
    $('#layer').innerHTML = '<div class="veil" data-act="close"></div><aside class="drawer" role="dialog" aria-label="' + esc(title) + '"><div class="dh"><h2 style="font-size:17px">' + title + '</h2><span class="sp"></span><button class="btn sm" data-act="close">닫기</button></div><div class="db">' + body + '</div>' + (foot ? '<div class="df">' + foot + '</div>' : '') + '</aside>';
  }
  var stateName = { run: ['운영', 'g'], setup: ['개통 중', 'w'], trial: ['체험판', 'p'], demo: ['데모', 'n'] };

  /* =================== 홈 · 오늘 할 일 =================== */
  function home() {
    var P = BO.POBS, run = P.filter(function (p) { return p.state === 'run'; }).length, setup = P.filter(function (p) { return p.state === 'setup'; }).length;
    var cams = P.reduce(function (a, p) { return a + p.cams; }, 0), off = P.reduce(function (a, p) { return a + p.off; }, 0), today = P.reduce(function (a, p) { return a + p.today; }, 0), open = P.reduce(function (a, p) { return a + p.open; }, 0);
    return ph('홈', '오늘 할 일', 'p', '기존 콘솔의 "지금 처리할 것"(미확인 도입 문의 · 배치 안 된 카메라 · 사용 안 함 CCTV · 운영 알림)에 개통 · 끊김 · 안 연 감지 · 체험판 · 웹훅을 더해, <b>문제 있는 것부터</b> 한 줄씩 봅니다.') +
      '<div class="grid g5">' +
        '<div class="card kpi"><small>운영 중 현장</small><b class="num">' + run + '</b><em class="c-warn">개통 중 ' + setup + '</em></div>' +
        '<div class="card kpi"><small>카메라</small><b class="num">' + cams + '</b><em class="c-bad">끊김 ' + off + '</em></div>' +
        '<div class="card kpi"><small>오늘 감지</small><b class="num">' + today + '</b></div>' +
        '<div class="card kpi"><small>아무도 안 연 감지</small><b class="num">' + open + '</b><em class="c-bad">현장 3곳</em></div>' +
        '<div class="card kpi"><small>분석서버</small><b class="num">6</b><em class="c-good">모두 정상</em></div></div>' +
      '<div class="card"><div class="ch"><h3>지금 할 일</h3><small>' + BO.TODO.length + '건 · 급한 것부터 · 1분마다 새로</small><span class="sp"></span>' + chips('todo', [['all', '전체'], ['me', '내 담당'], ['b', '급함']]) + '</div>' +
        tbl(['', '무엇이', '어디', '언제부터', '담당', ''], BO.TODO.filter(function (t) { var f = fv('todo', 'all'); return f === 'all' || (f === 'b' ? t.lv === 'b' : /민이사/.test(t.who)); }).map(function (t) {
          return '<tr><td style="width:24px">' + st(t.lv, '') + '</td><td><b>' + esc(t.what) + '</b></td><td>' + (t.where ? pobName(t.where) : '<span class="muted">전체</span>') + '</td><td class="num">' + esc(t.since) + '</td><td>' + esc(t.who) + '</td><td style="text-align:right"><button class="btn sm"' + go(t.go) + (t.where ? ' data-site="' + t.where + '"' : '') + '>열기 →</button></td></tr>';
        })) + '</div>' +
      '<div class="grid g2">' +
        '<div class="card"><div class="ch"><h3>개통 중인 현장</h3><small>9단계 중</small><span class="sp"></span><button class="btn sm ghost"' + go('golive') + '>개통 점검 →</button></div>' +
          tbl(['현장', '진행', '막힌 것'], BO.POBS.filter(function (p) { return p.state === 'setup'; }).map(function (p) { var g = BO.GLSTATE[p.id] || [], x = g.indexOf('x');
            return '<tr class="click"' + go('golive') + ' data-site="' + p.id + '"><td>' + pobName(p.id) + '</td><td style="width:160px">' + stepsHtml(p.id) + '</td><td>' + (x >= 0 ? st('b', BO.GOLIVE[x][0]) : '<span class="muted">없음</span>') + '</td></tr>'; })) + '</div>' +
        '<div class="card"><div class="ch"><h3>이번 주 영업</h3><span class="sp"></span><button class="btn sm ghost"' + go('inquiry') + '>도입 문의 →</button></div>' +
          tbl(['', '건수', ''], [
            '<tr><td>새 도입 문의</td><td class="num"><b>4</b></td><td>' + pill('w', '미확인 4') + '</td></tr>',
            '<tr><td>데모 현장 보여준 곳</td><td class="num"><b>3</b></td><td>' + pill('', '평균 2.1회 접속') + '</td></tr>',
            '<tr><td>체험판 진행</td><td class="num"><b>1</b></td><td>' + pill('p', '우진기공 D-5') + '</td></tr>',
            '<tr><td>계약 만료 30일 안</td><td class="num"><b>2</b></td><td>' + pill('w', '갱신 연락') + '</td></tr>']) + '</div></div>';
  }
  function stepsHtml(id) { var g = BO.GLSTATE[id] || BO.GOLIVE.map(function () { return 'd'; }); return '<div class="steps" title="개통 ' + g.filter(function (x) { return x === 'd'; }).length + '/9">' + g.map(function (x) { return '<i class="' + x + '"></i>'; }).join('') + '</div>'; }

  /* =================== 고객 · 현장 =================== */
  function console_() {
    var tree = BO.BIZS.map(function (b) {
      return '<li style="list-style:none;margin:4px 0"><b>▾ ' + esc(b.nm) + '</b><ul style="margin:2px 0 0;padding-left:16px">' + BO.POBS.filter(function (p) { return p.biz === b.id; }).map(function (p) {
        return '<li style="list-style:none;margin:3px 0"><a href="#sites" data-site="' + p.id + '" style="text-decoration:none">' + esc(p.nm) + '</a> <span class="muted small">' + p.cams + '대</span>' + (p.off ? ' ' + pill('b', '끊김 ' + p.off) : '') + (p.state !== 'run' ? ' ' + pill(stateName[p.state][1], stateName[p.state][0]) : '') + '</li>'; }).join('') + '</ul></li>';
    }).join('');
    return ph('고객 · 현장', '고객·현장 한눈에', 'k', '지금 콘솔 화면 그대로 — 왼쪽 트리에서 고객사 · 현장 · 구역을 고르면 상세와 구역별 카메라.') +
      keep(['고객사 › 사업장 › 구역 트리', '지금 처리할 것', '전체 현황(고객사·사업장·구역·카메라 수)', '운영 알림 건수', '검색']) +
      '<div class="split left"><div class="card pad"><h3 style="margin-bottom:8px">고객사 › 현장</h3><ul style="margin:0;padding:0">' + tree + '</ul></div>' +
      '<div class="card pad"><div class="grid g4"><div class="kpi"><small>고객사</small><b>5</b></div><div class="kpi"><small>현장(사업장)</small><b>9</b></div><div class="kpi"><small>구역</small><b>41</b></div><div class="kpi"><small>카메라</small><b>103</b></div></div>' +
      '<p class="muted" style="margin:12px 0 0">홈의 [오늘 할 일]로 옮긴 "지금 처리할 것" 목록은 이 화면에서도 그대로 보입니다(두 곳 같은 데이터).</p></div></div>';
  }
  function bizs() {
    return ph('고객 · 현장', '고객사', 'k', '고객사(업체)를 등록하고 현장 · 계정 권한의 기준으로 관리합니다.', '<button class="btn pri" data-act="toast" data-m="고객사 등록 화면 (지금 /biz/new 그대로)">+ 고객사 등록</button>') +
      keep(['목록 · 통합검색', '상세(업체 정보 · 소속 사업장 · 소속 계정)', '등록 · 수정(사업자번호 · 주소 검색)']) +
      '<div class="card">' + tbl(['업체명', '유형', '업종', '사업자번호', '담당자', '연락처', '현장', '계정', '상태'], BO.BIZS.map(function (b) {
        var n = BO.POBS.filter(function (p) { return p.biz === b.id; }).length;
        return '<tr class="click" data-act="biz" data-id="' + b.id + '"><td><b>' + esc(b.nm) + '</b></td><td>' + esc(b.type) + '</td><td>' + esc(b.ind) + '</td><td class="mono">' + esc(b.no) + '</td><td>' + esc(b.mgr) + '</td><td class="num">' + esc(b.tel) + '</td><td class="num">' + n + '</td><td class="num">' + b.users + '</td><td>' + (b.type === '체험' ? pill('p', '체험판') : pill('g', '사업 진행')) + '</td></tr>'; })) + '</div>';
  }
  function sites() {
    var p = BO.pob(S.site) || BO.POBS[0], tab = S.tab.site || 'golive';
    var list = '<div class="card">' + tbl(['현장', '종류', '상태', '개통', '카메라', '끊김', '안 연 감지', '최근 접속'], BO.POBS.map(function (x) {
      return '<tr class="click' + (x.id === p.id ? ' is-sel' : '') + '" data-act="site" data-id="' + x.id + '"><td>' + pobName(x.id) + '</td><td>' + esc(x.kind) + '</td><td>' + pill(stateName[x.state][1], stateName[x.state][0]) + '</td><td style="width:110px">' + stepsHtml(x.id) + '</td><td class="num">' + x.cams + '</td><td class="num ' + (x.off ? 'c-bad' : '') + '">' + x.off + '</td><td class="num ' + (x.open > 5 ? 'c-bad' : '') + '">' + x.open + '</td><td class="num">' + esc(x.last) + '</td></tr>'; })) + '</div>';
    var TABS = [['golive', '개통 점검', 'n'], ['info', '현장 정보', ''], ['zones', '구역', ''], ['cams', '카메라', ''], ['members', '접근 계정', ''], ['alarm', '알람', ''], ['map', '도면', 'n'], ['keep', '영상 보관', 'n']];
    var body = {
      golive: function () { return glList(p.id, true); },
      info: function () { return '<div class="card pad"><dl class="kv"><dt>사업장 ID</dt><dd class="mono">' + p.id + '</dd><dt>고객사</dt><dd>' + esc(BO.biz(p.biz).nm) + '</dd><dt>현장 이름</dt><dd>' + esc(p.nm) + '</dd><dt>종류</dt><dd>' + esc(p.kind) + '</dd><dt>위치</dt><dd>주소 검색 · 지도 찍기 (지금 geo-picker 그대로)</dd><dt>운영 시작</dt><dd>' + (p.since || '개통 전') + '</dd><dt>사용</dt><dd>' + pill('g', '사업 진행') + '</dd></dl></div>'; },
      zones: function () { return '<div class="card pad"><div class="row" style="margin-bottom:8px"><b>구역 구조</b><span class="muted small">끌어서 상위 구역 · 순서 바꾸기 (그대로)</span><span class="sp"></span><button class="btn sm">+ 구역 추가</button></div><ul style="margin:0;padding-left:18px;line-height:2"><li>A구역 · 골조동<ul><li>1층 거푸집</li><li>타워크레인 아래</li></ul></li><li>B구역 · 반입·하역장</li><li>지하 1층</li></ul></div>'; },
      cams: function () { return '<div class="card">' + tbl(['카메라', '구역', '유형', '연결', '상태', 'AI'], BO.CAMS.filter(function (c) { return c.pob === p.id; }).map(function (c) { return '<tr><td><b>' + esc(c.nm) + '</b> <span class="muted mono small">' + c.id + '</span></td><td>' + esc(c.zone) + '</td><td>' + c.kind + '</td><td>' + c.net + '</td><td>' + st(c.st, c.st === 'g' ? '정상' : '끊김') + '</td><td>' + st(c.ai, c.ai === 'g' ? '분석 중' : c.ai === 'w' ? '주의' : '멈춤') + '</td></tr>'; }).concat(['<tr><td colspan="6" class="muted">CCTV 등록 · 수정 · 보드 API 키는 지금 화면 그대로 (CCTV 운영 현황에서도 열림)</td></tr>'])) + '</div>'; },
      members: function () { return '<div class="card">' + tbl(['로그인 ID', '이름', '등급', '부여일', '부여자'], ['<tr><td class="mono">sejong_mgr</td><td>정유나</td><td>' + pill('p', '관리 · M') + '</td><td class="num">2026-10-27</td><td>민홍식</td></tr>', '<tr><td colspan="5" class="muted">회수된 직접 권한 이력 그대로</td></tr>']) + '</div>'; },
      alarm: function () { return '<div class="card pad"><div class="row"><b>알림 제공</b>' + pill('g', '켜짐') + '<span class="muted small">마지막 변경 없음(기본 제공)</span><span class="sp"></span><button class="btn sm">알림 제공 끄기</button></div><p class="muted small">고객 알림 받기(수신자)는 고객 웹에서 정하는 값 — 여기서는 보기 전용 (그대로). 개통 때 대신 정하려면 [현장 화면 보기]에서 [고치기 허용].</p>' + tbl(['이름', '휴대폰', '수신'], p.id === 'P1041' ? ['<tr><td colspan="3" class="c-bad"><b>등록된 수신자가 없습니다</b> — 감지가 와도 아무에게도 연락이 가지 않습니다</td></tr>'] : ['<tr><td>박성훈</td><td class="num">010-2xxx-6789</td><td>' + pill('g', '수신 ON') + '</td></tr>']) + '<b style="display:block;margin-top:12px">최근 알람 발송 결과</b><p class="muted small">최근 7일 · 20건 (그대로)</p></div>'; },
      map: function () { return '<div class="card pad">' + why('<span><b>새로</b> — 고객 화면 설정 › 현장 정보·도면과 <b>같은 데이터</b>. 설치팀이 현장에서 대신 찍어 줄 수 있게 백오피스에도 엶. 고객 처리 서랍 "어디인지" 미니 도면이 이 그림.</span>') +
          '<div class="row" style="margin:12px 0 8px"><b>현장 도면</b><span class="muted small">카메라 9/16 위치 찍음</span><span class="sp"></span><button class="btn sm">카메라 위치 수정</button><button class="btn sm">도면 바꾸기</button></div>' + planSvg() + '</div>'; },
      keep: function () { return '<div class="card pad">' + why('<span><b>새로</b> — 녹화 영상 · 감지 장면을 며칠 둘지. 고객 문의가 많은 부분이라 현장마다 정하고, 저장 공간이 차기 전에 경고.</span>') +
          '<div class="grid g3" style="margin-top:12px"><div class="field"><label for="k1">녹화 영상 보관</label><select id="k1" class="inp"><option>7일</option><option ' + (p.keep === 30 ? 'selected' : '') + '>30일</option><option ' + (p.keep === 60 ? 'selected' : '') + '>60일</option><option>90일 (추가 요금)</option></select></div>' +
          '<div class="field"><label for="k2">감지 장면 · 전후 30초</label><select id="k2" class="inp"><option>1년</option><option selected>3년 (보고서 증빙)</option></select></div>' +
          '<div class="field"><label for="k3">오탐 장면 (AI 학습)</label><select id="k3" class="inp"><option selected>학습에 쓰고 1년 뒤 지움</option><option>쓰지 않음 (고객 동의 없음)</option></select></div></div>' +
          '<div style="margin-top:14px"><div class="row small"><b>저장 공간</b><span class="muted">NVR 4TB 중 3.1TB (78%)</span><span class="sp"></span>' + pill('w', '80% 넘으면 담당자 알림') + '</div><div class="bar" style="margin-top:6px"><i style="width:78%;background:var(--warn)"></i></div></div></div>'; }
    };
    return ph('고객 · 현장', '현장', 'p', '사업장(현장)을 등록하고 구역 · CCTV · NVR · 접근 권한의 기준으로 관리합니다. 목록에 <b>상태 · 개통 진행</b>을, 상세에 <b>개통 점검 · 도면 · 영상 보관</b> 탭을 더했습니다.', '<button class="btn pri" data-act="toast" data-m="현장 등록 (지금 /pobs/new 그대로) → 저장하면 개통 점검이 1단계 끝으로 시작">+ 현장 등록</button>') +
      keep(['목록 · 통합검색', '현장 정보 등록 · 수정', '구역 트리(끌어 옮기기)', '접근 멤버 · 회수 이력', '사업장 알람(알림 제공 · 수신자 보기 · 발송 결과)']) + list +
      '<div class="card"><div class="ch"><h3>' + pobName(p.id) + '</h3>' + pill(stateName[p.state][1], stateName[p.state][0]) + '<span class="sp"></span><button class="btn sm"' + go('view') + ' data-site="' + p.id + '">현장 화면 보기 ↗</button><button class="btn sm"' + go('usage') + '>사용 리포트</button></div>' +
        '<div class="tabs" role="tablist">' + TABS.map(function (t) { return '<button class="tab' + (tab === t[0] ? ' on' : '') + '" role="tab" aria-selected="' + (tab === t[0]) + '" data-act="tab" data-k="site" data-v="' + t[0] + '">' + t[1] + tg(t[2]) + '</button>'; }).join('') + '</div><div style="padding:14px">' + body[tab]() + '</div></div>';
  }
  function planSvg() {
    var pts = [[30, 40], [92, 30], [160, 34], [40, 104], [96, 92], [150, 128], [214, 34], [272, 80], [226, 132]];
    return '<svg viewBox="0 0 300 160" style="width:100%;max-width:720px;display:block;border:1px solid var(--line);border-radius:8px;background:var(--panel2)" role="img" aria-label="현장 도면 예시"><rect x="6" y="6" width="176" height="148" rx="4" fill="none" stroke="var(--line2)"/><rect x="188" y="6" width="106" height="148" rx="4" fill="none" stroke="var(--line2)"/><text x="12" y="18" font-size="7" fill="var(--mute)">A구역 · 골조동</text><text x="194" y="18" font-size="7" fill="var(--mute)">B구역 · 하역장</text>' +
      pts.map(function (q, i) { return '<circle cx="' + q[0] + '" cy="' + q[1] + '" r="4" fill="var(--pri)"/><text x="' + (q[0] + 6) + '" y="' + (q[1] + 3) + '" font-size="6.5" fill="var(--soft)">' + (i + 1) + '</text>'; }).join('') +
      '<text x="120" y="150" font-size="7" fill="var(--bad)">위치 안 찍은 카메라 7대 → 오른쪽 목록에서 끌어 놓기</text></svg>';
  }

  /* ---------- 개통 점검 (새로) ---------- */
  function glList(id, inSite) {
    var g = BO.GLSTATE[id] || BO.GOLIVE.map(function () { return 'd'; }), notes = BO.GLNOTE[id] || {}, done = g.filter(function (x) { return x === 'd'; }).length, can = done === 8 && g[8] !== 'd';
    return '<div class="card"><div class="ch"><h3>' + (inSite ? '개통 점검' : pobName(id)) + '</h3><small>' + done + ' / 9 끝</small><span class="sp"></span>' + (g[8] === 'd' ? pill('g', '개통됨') : '<button class="btn sm ' + (can ? 'pri' : '') + '" data-act="toast" data-m="' + (can ? '시험 감지를 보냈습니다. 고객 화면 띠 · 알림 문자가 도착하면 [개통]이 켜집니다.' : '앞 단계가 끝나야 개통할 수 있습니다 — 막힌 단계부터 열어 보세요.') + '">시험 감지 보내기</button><button class="btn sm" disabled style="opacity:.5">개통</button>') + '</div>' +
      '<ul class="gl" style="margin:0;padding:0">' + BO.GOLIVE.map(function (s, i) {
        var c = g[i] || '', ic = c === 'd' ? '✓' : c === 'x' ? '!' : c === 'c' ? '…' : (i + 1);
        return '<li><span class="ic ' + c + '">' + ic + '</span><div><b>' + esc(s[0]) + '</b><small>' + esc(notes[i] || s[1]) + '</small></div>' +
          '<button class="btn sm' + (c === 'x' ? ' pri' : '') + '"' + go(s[2]) + ' data-site="' + id + '">' + (c === 'd' ? '보기' : '하러 가기') + ' →</button><span class="where">' + (s[3] === '여기서' ? '이 화면에서' : '지금 있는 화면: ' + esc(s[3])) + '</span></li>'; }).join('') + '</ul></div>';
  }
  function golive() {
    var setup = BO.POBS.filter(function (p) { return p.state === 'setup'; });
    if (!BO.GLSTATE[S.site]) S.site = setup[0].id;
    return ph('고객 · 현장', '개통 점검', 'n', '현장 하나를 여는 데 필요한 일이 지금은 6개 메뉴에 흩어져 있어, 빠뜨린 단계가 안 보였습니다. 현장마다 9단계를 한 장에 놓고 <b>막힌 곳부터</b> 그 화면으로 바로 보냅니다. 각 단계의 실제 작업은 지금 있는 화면에서 그대로 합니다.') +
      why('<span><b>개통</b>을 누르면 그때부터 고객이 쓰는 상태(운영)가 되고, 계약 서비스 기간 · 사용 리포트 · 요금 집계가 시작됩니다. 카메라 하나하나의 준비는 기존 <b>카메라 온보딩 6단계</b>가 그대로 맡고, 여기서는 그 결과(16대 중 14대 연결)만 셉니다.</span>') +
      '<div class="split left"><div class="card">' + tbl(['개통 중인 현장', '진행'], setup.map(function (p) {
        return '<tr class="click' + (p.id === S.site ? ' is-sel' : '') + '" data-act="glsite" data-id="' + p.id + '"><td>' + pobName(p.id) + '<div class="small muted">' + (BO.GLNOTE[p.id] && Object.keys(BO.GLNOTE[p.id]).length ? esc(BO.GLNOTE[p.id][Object.keys(BO.GLNOTE[p.id])[0]]) : '') + '</div></td><td style="width:110px">' + stepsHtml(p.id) + '</td></tr>'; })) + '</div>' + glList(S.site) + '</div>';
  }

  function users() {
    var rows = [['hanrim_pg3', '한림건설', '박성훈', '010-2xxx-6789', '10:28', '활성'], ['cheongwoo_os', '청우제약', '김지은', '010-3xxx-1120', '어제 18:02', '활성'], ['sejong_mgr', '대도건설', '정유나', '010-5xxx-0091', '접속 이력 없음', '활성'], ['saesol_ic', '새솔물류', '오세현', '010-9xxx-4410', '10:12', '잠금']];
    return ph('고객 · 현장', '계정 · 접근 권한', 'k', '솔루션 사용자 계정을 만들고 상태 · 접근 권한을 관리합니다.', '<button class="btn pri" data-act="toast" data-m="계정 생성 — 임시 비밀번호는 생성 직후 1번만 보입니다 (그대로)">+ 계정 생성</button>') +
      keep(['계정 목록 · 통합검색', '상세(잠금 해제 · 임시 비밀번호 · 상태 변경 · 접속 이력)', '사업장 권한 읽기 R / 관리 M 부여 · 등급 변경 · 회수', '업체 상속 권한 회수만']) +
      why('<span><b>개편 시안과 맞출 점</b> — 고객 화면 시안은 "현장 관리자 1명이 나머지 사람을 등록"합니다. 우리는 <b>첫 관리자 1명</b>만 여기서 만들고(개통 6단계), 나머지는 고객이 직접. 지금 계정 화면의 "고객사당 1계정" 규칙은 개발팀과 다시 정해야 합니다.</span>', 1) +
      '<div class="card">' + tbl(['로그인 ID', '고객사', '담당자', '휴대전화', '최종 접속', '상태'], rows.map(function (r) { return '<tr class="click" data-act="toast" data-m="계정 상세 (그대로)"><td class="mono">' + r[0] + '</td><td>' + r[1] + '</td><td>' + r[2] + '</td><td class="num">' + r[3] + '</td><td class="num">' + r[4] + '</td><td>' + (r[5] === '잠금' ? pill('b', '잠금') : pill('g', '활성')) + '</td></tr>'; })) + '</div>';
  }

  /* ---------- 현장 화면 보기 (새로 · C안 운영 띠) ---------- */
  function view() {
    var p = BO.pob(S.view) || BO.POBS[0], b = BO.biz(p.biz);
    var cells = []; for (var i = 1; i <= 8; i++) cells.push('<div class="cell' + (i === 1 || i === 5 ? ' o' : '') + (p.off && i > 8 - p.off ? ' off' : '') + '"><span>카메라 ' + i + '</span></div>');
    return ph('고객 · 현장', '현장 화면 보기', 'n', '고객이 보는 화면을 그대로 열고 맨 위에 운영 띠 한 줄만 붙습니다. 고객 문의 전화 중에 같은 화면을 보거나, 개통 때 대신 설정할 때 씁니다.') +
      '<div class="grid g3">' +
        why('<span><b>보기 전용이 기본</b> — 눌러도 아무것도 바뀌지 않습니다. 고객 감지를 "확인"으로 바꾸지도 않습니다.</span>') +
        why('<span><b>[고치기 허용]</b>은 사유를 적어야 켜지고 30분 뒤 저절로 꺼집니다. 그동안 한 일은 "아와소프트 운영"으로 기록됩니다.</span>') +
        why('<span><b>서버에서도 막음</b> — 화면만 막지 않고 기존 권한(읽기 R / 관리 M)으로 확인. 열고 닫은 기록은 감사 로그에.</span>') + '</div>' +
      '<div class="row"><label for="vsite" class="small" style="font-weight:700">현장</label><select id="vsite" class="sel" data-act="vsite">' + BO.POBS.map(function (x) { return '<option value="' + x.id + '"' + (x.id === p.id ? ' selected' : '') + '>' + esc(BO.biz(x.biz).nm + ' › ' + x.nm) + '</option>'; }).join('') + '</select><span class="sp"></span><button class="btn pri" data-act="toast" data-m="새 탭에서 ' + esc(p.nm) + ' 고객 화면을 엽니다 (운영 띠 붙음)">새 탭으로 열기 ↗</button></div>' +
      '<div class="cus"><div class="opsbar"><b>아와소프트 운영</b><span class="tag">보는 중: ' + esc(b.nm + ' › ' + p.nm) + '</span>' + (S.rw ? '<span class="tag rw">고치기 허용 · 29분 남음</span>' : '<span class="tag ro">보기 전용</span>') +
        '<input placeholder="다른 현장 검색…" aria-label="다른 현장 검색"><span class="sp"></span><button data-act="rw">' + (S.rw ? '보기 전용으로' : '고치기 허용') + '</button><button' + go('home') + '>← 백오피스</button></div>' +
        '<div class="gnb"><span class="lg">안전캠</span><span class="m on">관제</span><span class="m">위험기록</span><span class="m">보고서</span><span class="m">설정</span>' + (p.open ? '<span class="al">⚠ 조치 필요 ' + p.open + '</span>' : '<span class="sp"></span>') + '</div>' +
        '<div class="wall">' + cells.join('') + '</div></div>' +
      '<p class="muted small">고객 화면 쪽에서 바뀌는 것은 이 띠 한 줄뿐입니다(사내 계정일 때만). 고객 화면 시안의 메뉴 4개 · 현장 1곳 구조는 그대로입니다.</p>';
  }

  /* =================== 카메라 · 장비 =================== */
  function assets() {
    return ph('카메라 · 장비', '카메라 자산', 'k', '자사 소유 · 임차 · 고객사 소유 카메라 장비를 자산번호로 관리합니다.', '<button class="btn pri" data-act="toast" data-m="카메라 등록 (자산번호 비우면 자동 발번 — 그대로)">+ 카메라 등록</button>') +
      keep(['자산 상태(보관 · 설치 · 수리 · 회수 예정 · 확인 필요 · 폐기)', '유형(고정 · 이동)', '소유 구분', '등록 · 상태 변경(사유 남기기) · 상세']) +
      chips('as', [['all', '전체', 112], ['stock', '보관중', 7], ['inst', '설치중', 98], ['fix', '수리중', 3], ['chk', '확인 필요', 4]]) +
      '<div class="card">' + tbl(['자산번호', '카메라명', '유형', '소유', '제조사 · 모델', '현장', '자산 상태'], [
        '<tr><td class="mono">CAM-2026-0418</td><td>카메라 7</td><td>이동형</td><td>자사 소유</td><td>한화비전 XNP-6400RW</td><td>' + pobName('P1011') + '</td><td>' + pill('g', '설치중') + '</td></tr>',
        '<tr><td class="mono">CAM-2026-0533</td><td>이동형 카메라 12호</td><td>이동형</td><td>자사 소유</td><td>한화비전 XNP-6400RW</td><td class="muted">배치 안 됨</td><td>' + pill('', '보관중') + '</td></tr>',
        '<tr><td class="mono">CAM-2025-0207</td><td>1라인 포장</td><td>고정형</td><td>고객사 소유</td><td>Hikvision DS-2CD2387</td><td>' + pobName('P1021') + '</td><td>' + pill('g', '설치중') + '</td></tr>',
        '<tr><td class="mono">CAM-2026-0609</td><td>카메라 9</td><td>고정형</td><td>임차</td><td>Axis P3268-LVE</td><td>' + pobName('P1041') + '</td><td>' + pill('w', '확인 필요') + '</td></tr>']) + '</div>';
  }
  function onboard() {
    var steps = ['장비 정보', '연결 설정', 'LTE 준비', '현장 설치', '사용자 확인', '최종 점검'];
    var rows = [['카메라 9', 'P1041', 1, 'RTSP 응답 없음 — 주소·포트 확인'], ['카메라 15', 'P1041', 1, 'RTSP 응답 없음'], ['본사 1층 로비', 'P1013', 0, '장비 정보 입력 전'], ['본사 주차장', 'P1013', 2, '보유 LTE 연결 필요'], ['세종 타워 북측', 'P1041', 6, '온보딩 완료']];
    return ph('카메라 · 장비', '카메라 온보딩', 'k', '장비 등록부터 연결 설정, LTE, 현장 설치, 사용자 확인, 최종 점검까지 카메라 한 대씩 한 흐름으로 관리합니다.') +
      keep(['단계별 준비 흐름 6단계', '다음 작업 · 차단 사유', '카메라 능력 판정', '접속 정보 · DDNS · NVR 설정 · LTE 관리 · 생애 이력']) +
      why('<span><b>개통 점검과 이어짐</b> — 현장 개통 4단계 "카메라 연결"은 이 화면 결과를 셉니다. 개통 점검에서 [하러 가기]를 누르면 그 현장 카메라만 걸러서 열립니다.</span>', 1) +
      chips('ob', [['all', '전체'], ['P1041', '세종 6-3 현장'], ['P1013', '본사 사옥 리모델링']]) +
      '<div class="card">' + tbl(['장비', '현장', '준비 흐름'].concat(['현재 위치', '']), rows.filter(function (r) { var f = fv('ob', 'all'); return f === 'all' || r[1] === f; }).map(function (r) {
        return '<tr><td><b>' + r[0] + '</b></td><td>' + pobName(r[1]) + '</td><td style="width:220px"><div class="steps">' + steps.map(function (s, i) { return '<i class="' + (i < r[2] ? 'd' : i === r[2] ? (/없음|필요/.test(r[3]) ? 'x' : 'c') : '') + '" title="' + s + '"></i>'; }).join('') + '</div><div class="small muted" style="margin-top:3px">' + (steps[r[2]] || '운영 중') + '</div></td><td>' + (r[2] >= 6 ? st('g', r[3]) : st('w', r[3])) + '</td><td><button class="btn sm" data-act="toast" data-m="카메라 온보딩 상세 (그대로)">상세</button></td></tr>'; })) + '</div>';
  }
  function cctv() {
    var f = fv('cc', 'all');
    return ph('카메라 · 장비', 'CCTV 운영 현황', 'p', '모든 고객의 카메라를 한 줄씩 — 카메라 상태 · AI 상태 · PTZ 상태. 끊긴 카메라는 <b>담당자에게 문자</b>가 가고(장애 알림), 몇 분째인지 보입니다.') +
      keep(['운영 알림', '이름·ID·구역·사업장·업체 통합검색', '카메라 상세: 운영 개요 · AI 분석 · 운영 이력 · 분석 설정', '분석 설정 5단계(감시 설정 → 분석 서버 → 실행계획 → 현장 시험 → 배포·복구)', 'CCTV 등록·수정 · 보드 API 키', 'LTE 운영 확인']) +
      chips('cc', [['all', '전체', 103], ['b', '끊김', 4], ['ai', 'AI 멈춤', 4], ['ptz', 'PTZ 사용 중', 2]]) +
      '<div class="card">' + tbl(['업체 / 사업장', '카메라', '구역', '연결', '카메라 상태', 'AI 상태', 'PTZ 상태', '끊긴 지', ''], BO.CAMS.filter(function (c) { return f === 'all' || (f === 'b' && c.st === 'b') || (f === 'ai' && c.ai !== 'g') || (f === 'ptz' && /중/.test(c.ptz)); }).map(function (c) {
        return '<tr><td>' + pobName(c.pob) + '</td><td><b>' + esc(c.nm) + '</b></td><td>' + esc(c.zone) + '</td><td>' + c.net + '</td><td>' + st(c.st, c.st === 'g' ? '정상' : '끊김') + '</td><td>' + st(c.ai, c.ai === 'g' ? '분석 중' : c.ai === 'w' ? '주의' : '확인 불가') + '</td><td>' + esc(c.ptz) + '</td><td class="num ' + (c.st === 'b' ? 'c-bad' : '') + '">' + (c.st === 'b' ? '39분 · 문자 보냄' : '-') + '</td><td><button class="btn sm" data-act="toast" data-m="카메라 상세 (운영 개요 · AI 분석 · 운영 이력 · 분석 설정 — 그대로)">상세</button></td></tr>'; })) + '</div>';
  }
  function ptz() {
    return ph('카메라 · 장비', 'PTZ 사용권', 'p', '이동형 카메라를 지금 누가 잡고 있는지(사람 · 분석) · 기다리는 요청 · 순위. 고객 화면 1분할 PTZ 판으로 사람이 돌리면 여기 <b>"사람 · 고객 이름"</b>으로 보입니다.') +
      keep(['사용권 요약(사람 MANUAL · 분석 WORKFLOW)', '현재 사용권 · 만료 · 마지막 이동', '대기열 · 진행 중 요청', '사용권 순위 · 선점 가능 표', '최근 이력', '강제 해제 · 대기 취소']) +
      why('<span><b>고객 화면과 맞물림</b> — 고객 PTZ 판에 "지금 ○○ 님이 조작 중 · 2분 뒤 순찰로 돌아감"을 보여 주려면 이 사용권 정보를 고객 쪽 API 로도 내줘야 합니다(읽기만).</span>') +
      '<div class="card"><div class="ch"><h3>현재 사용권</h3><small>경로(NVR 채널 · 카메라 주소)별</small></div>' + tbl(['카메라', '보유자', '의도', '만료', '마지막 이동', ''], [
        '<tr><td><b>카메라 12</b> · ' + pobName('P1011') + '</td><td>' + pill('p', '사람') + ' 박성훈(고객)</td><td>수동 조작</td><td class="num">1분 40초</td><td class="num">10:29:12</td><td><button class="btn sm del" data-act="toast" data-m="강제 해제 — 이동 정지 후 순찰로 돌아갑니다 (그대로)">강제 해제</button></td></tr>',
        '<tr><td><b>세종 타워 북측</b> · ' + pobName('P1041') + '</td><td>' + pill('', '분석') + ' 쓰러짐 재확인</td><td>확대 · 재관찰</td><td class="num">22초</td><td class="num">10:30:41</td><td><button class="btn sm del">강제 해제</button></td></tr>']) + '</div>';
  }
  function nvr() {
    var t = S.tab.nvr || 'nvr';
    return ph('카메라 · 장비', 'NVR · 동영상서버', 'k', '녹화 장비. 업체 소유(그 현장 전용)와 자사 공용(모든 업체가 고름)을 구분합니다.') +
      keep(['NVR 전체 · 현장별 목록', '업체 소유 / 자사 공용', '제조사별 RTSP 주소 템플릿 · 재생', '채널 ↔ CCTV 연결', '동영상서버 목록 · 수정']) +
      '<div class="card"><div class="tabs">' + [['nvr', 'NVR'], ['vdo', '동영상서버']].map(function (x) { return '<button class="tab' + (t === x[0] ? ' on' : '') + '" data-act="tab" data-k="nvr" data-v="' + x[0] + '">' + x[1] + '</button>'; }).join('') + '</div>' +
      (t === 'nvr' ? tbl(['업체명', '사업장', '코드', '서버명', 'IP', '소유'], ['<tr><td>한림건설</td><td>판교 3공구</td><td class="mono">NVR-1011-01</td><td>골조동 NVR</td><td class="mono">10.20.1.10</td><td>' + pill('', '업체') + '</td></tr>', '<tr><td colspan="2" class="muted">전체 고객</td><td class="mono">NVR-AW-02</td><td>판교 IDC 공용</td><td class="mono">172.16.4.2</td><td>' + pill('p', '자사 공용') + '</td></tr>'])
        : tbl(['코드', '서버명', 'IP 주소', '포트', '상태'], ['<tr><td class="mono">VDO-01</td><td>판교 동영상서버</td><td class="mono">172.16.4.20</td><td class="num">8554</td><td>' + st('g', '정상') + '</td></tr>'])) + '</div>';
  }
  function edge() {
    return ph('카메라 · 장비', '엣지서버', 'k', '현장 소형 장비 · 중앙 분석 서버의 관리 상태(준비 → 출고 → 설치 → 운영 → 중지 → 회수 → 폐기)와 분석 대상 카메라.') +
      keep(['관리 상태 · 동작 상태', '서버 정보 · 하트비트 · 앱 버전', '감지 역량(모델에서 자동 계산, 백오피스만 보임)', '분석 모델 등록 · 지원 수준(정식 · 베타 · 실험)', '분석 대상 카메라 할당 · API 키']) +
      '<div class="card">' + tbl(['서버명', '종류', '위치', '분석 대상 업체', '관리 상태', '동작', '카메라'], [
        '<tr><td><b>EDGE-SJ-01</b></td><td>현장 엣지</td><td>세종 6-3 현장 통신함</td><td>대도건설</td><td>' + pill('w', '설치') + '</td><td>' + st('g', '정상') + '</td><td class="num">16 / 제한 없음</td></tr>',
        '<tr><td><b>EDGE-OS-02</b></td><td>현장 엣지</td><td>오송 2공장 사무동 랙</td><td>청우제약</td><td>' + pill('g', '운영') + '</td><td>' + st('g', '정상') + '</td><td class="num">12 / 16</td></tr>',
        '<tr><td><b>EDGE-PT-01</b></td><td>현장 엣지</td><td>평택 창고</td><td class="muted">미지정</td><td>' + pill('', '준비') + '</td><td>' + st('o', '응답 없음') + '</td><td class="num">0</td></tr>']) + '</div>';
  }

  /* =================== AI 분석 =================== */
  function servers() {
    return ph('AI 분석', '분석서버', 'k', 'GPU 서버 · 현장 소형 장비의 시스템 상태와 자원. 상세는 지금 탭 9개 그대로.') +
      keep(['시스템 상태별 조회(정상 · 주의 · 장애 · 연결끊김)', '상세: 개요 · 실행 모델 · 카메라 분석 · 성능 · 실행 설정 · 배포 · 로그·이력 · 터미널 · 수정', '운영 정책(웹 터미널 · 원격 재시작 · 재부팅 · 배포 허용)', '3분마다 자동 갱신']) +
      '<div class="card">' + tbl(['시스템 상태', '서버', '유형', '위치', '운영 상태', 'GPU 메모리', '온도', '카메라 · 모델'], [
        '<tr><td>' + st('g', '정상') + '</td><td><b>AN-PANGYO-01</b></td><td>중앙 분석서버</td><td>판교 IDC R04</td><td>운영</td><td class="num">61%</td><td class="num">64℃</td><td class="num">48대 · 모델 5</td></tr>',
        '<tr><td>' + st('w', '주의') + '</td><td><b>AN-PANGYO-02</b></td><td>중앙 분석서버</td><td>판교 IDC R04</td><td>운영</td><td class="num">88%</td><td class="num">79℃</td><td class="num">52대 · 모델 6</td></tr>',
        '<tr><td>' + st('g', '정상') + '</td><td><b>EDGE-OS-02</b></td><td>현장 소형 장비</td><td>오송 2공장</td><td>운영</td><td class="num">42%</td><td class="num">58℃</td><td class="num">12대 · 모델 3</td></tr>']) + '</div>';
  }
  function nodes() {
    return ph('AI 분석', '엣지 상태', 'k', 'Orchestrator 기준 노드 접속 상태 · 워크로드 · 재시작 요청과 작업 이력.') +
      keep(['접속 상태별 노드 수', '노드 정보 · 마지막 통신 · 키 지문', '워크로드 목록 · 재시작(사유 필수, BO_ADMIN)', '작업 이력 · 노드 능력']) +
      '<div class="card">' + tbl(['노드', '접속', '등록 상태', '컨테이너 런타임', '워크로드', '마지막 통신'], ['<tr><td class="mono">node-pg-01</td><td>' + st('g', '접속') + '</td><td>등록</td><td>containerd 1.7</td><td class="num">7 실행</td><td class="num">10:31:02</td></tr>', '<tr><td class="mono">node-sj-01</td><td>' + st('w', '지연') + '</td><td>등록</td><td>docker 26</td><td class="num">5 실행 · 1 확인불가</td><td class="num">10:28:44</td></tr>']) + '</div>';
  }
  function workflows() {
    return ph('AI 분석', '분석 구성', 'k', '감지 단계 · 모델 · 설정 값을 워크플로로 짜고, 입력 세트로 시험해 게시본과 초안 결과를 비교합니다.') +
      keep(['워크플로 목록 · 새로 · 복제', '편집기(노드 끌어 연결)', '통합 시험 · 입력 세트 · 기준 결과', '게시 v · 초안', '카메라 온보딩으로 돌아가기']) +
      why('<span><b>학습 데이터와 이어짐</b> — AI 학습 데이터에서 "입력 세트로 보내기"를 누른 오탐 장면이 여기 통합 시험 입력 세트에 들어갑니다. 새 버전이 같은 장면을 더 이상 잘못 보지 않는지 바로 비교.</span>') +
      '<div class="card">' + tbl(['워크플로', '코드', '버전', '최근 시험', '적용 현황', '최근 수정'], ['<tr><td><b>쓰러짐 정밀</b></td><td class="mono">FALL_PRECISE</td><td>게시 v4 · 초안 v5</td><td>' + pill('g', '통과 46/48') + '</td><td class="num">카메라 31</td><td class="num">10-28</td></tr>', '<tr><td><b>보호구(안전모·조끼)</b></td><td class="mono">PPE_STD</td><td>게시 v7</td><td>' + pill('w', '재시험 필요') + '</td><td class="num">카메라 77</td><td class="num">10-22</td></tr>']) + '</div>';
  }
  function models() {
    return ph('AI 분석', '모델 관리', 'p', '모델 카탈로그 · 버전 · 매니페스트 · READY / DEPRECATED. <b>학습 데이터로 다시 학습한 버전</b>에는 어떤 오탐 묶음을 썼는지 붙습니다.') +
      keep(['카탈로그 · 버전 · 배치 가능(READY)', '모델 등록 · 버전 등록 · 기본 신뢰도', '매니페스트 올리기 · 검증', '상태 전이 이력 · 배치된 분석서버']) +
      '<div class="card">' + tbl(['모델', '버전', '상태', '런타임', '배치', '학습 근거'], ['<tr><td><b>ppe-yolo</b></td><td class="mono">v16</td><td>' + pill('g', 'READY') + '</td><td>Triton · TensorRT</td><td class="num">서버 4곳</td><td>' + pill('n', '오탐 묶음 #12 · 412장') + '</td></tr>', '<tr><td><b>ppe-yolo</b></td><td class="mono">v15</td><td>' + pill('', 'DEPRECATED') + '</td><td>Triton</td><td class="num">0</td><td class="muted">-</td></tr>', '<tr><td><b>fall-pose</b></td><td class="mono">v8</td><td>' + pill('g', 'READY') + '</td><td>Triton</td><td class="num">서버 5곳</td><td class="muted">-</td></tr>']) + '</div>';
  }

  /* ---------- AI 학습 데이터 (새로 — 고객 화면 시안 설정 › 관리에서 옮김) ---------- */
  function training() {
    var f = fv('tr', 'new'), L = BO.SAMPLES.filter(function (s) { return f === 'all' || s.st === f; }), cur = BO.SAMPLES.filter(function (s) { return s.id === S.sample; })[0] || L[0];
    var STN = { new: ['검토 전', 'w'], label: ['라벨 끝', 'p'], done: ['학습에 씀', 'g'], out: ['안 씀', ''] };
    return ph('AI 분석', 'AI 학습 데이터', 'n', '모든 현장에서 고객이 [오탐]으로 처리한 장면 · 전후 30초 · 이유가 여기 모입니다. 맞게 라벨을 붙여 묶음으로 내보내고, 다시 학습한 모델 버전에 연결합니다.') +
      why('<span><b>왜 백오피스로</b> — 고객 화면 시안에는 설정 › 관리 › AI 학습 데이터로 그려 두었지만, 실제로 검토하고 내보내는 사람은 우리입니다. 고객 쪽은 "오탐 이유 고르기"까지만 남기고 이 화면으로 옮깁니다. 현장별 <b>학습 사용 동의</b>(현장 › 영상 보관)가 꺼진 현장 장면은 오지 않습니다.</span>') +
      '<div class="row">' + chips('tr', [['new', '검토 전', 4], ['label', '라벨 끝', 2], ['done', '학습에 씀', 1], ['out', '안 씀', 1], ['all', '전체', 8]]) + '<span class="sp"></span><button class="btn" data-act="toast" data-m="라벨 끝 2장을 입력 세트(분석 구성 › 통합 시험)로 보냈습니다.">입력 세트로 보내기</button><button class="btn pri" data-act="toast" data-m="YOLO 형식 묶음 #13 (이미지 + 라벨 txt + data.yaml) 을 만들었습니다.">YOLO 묶음 내보내기</button></div>' +
      '<div class="split"><div class="thumbs">' + L.map(function (s) { var b = s.box;
        return '<div class="th' + (cur && s.id === cur.id ? ' is-sel' : '') + '" data-act="sample" data-id="' + s.id + '" tabindex="0" role="button"><div class="im"><i style="left:' + b[0] + '%;top:' + b[1] + '%;width:' + b[2] + '%;height:' + b[3] + '%"></i></div><div class="tx"><b>' + esc(s.type) + ' <span class="muted num">' + s.conf + '%</span></b><span class="muted">' + esc(BO.pob(s.pob).nm) + ' · ' + esc(s.cam) + '</span>' + pill(STN[s.st][1], STN[s.st][0]) + '</div></div>'; }).join('') + (L.length ? '' : '<div class="empty">없음</div>') + '</div>' +
      (cur ? '<div class="card pad" style="display:flex;flex-direction:column;gap:10px"><div class="row"><b>' + cur.id + '</b>' + pill(STN[cur.st][1], STN[cur.st][0]) + '<span class="sp"></span><span class="muted small num">' + cur.at + '</span></div>' +
        '<div class="th" style="cursor:default"><div class="im"><i style="left:' + cur.box[0] + '%;top:' + cur.box[1] + '%;width:' + cur.box[2] + '%;height:' + cur.box[3] + '%"></i></div></div>' +
        '<dl class="kv"><dt>현장</dt><dd>' + pobName(cur.pob) + '</dd><dt>카메라</dt><dd>' + esc(cur.cam) + '</dd><dt>AI가 본 것</dt><dd>' + esc(cur.type) + ' · 확신 ' + cur.conf + '%</dd><dt>고객이 적은 이유</dt><dd>' + esc(cur.why) + '</dd><dt>모델</dt><dd class="mono">ppe-yolo v16 · PPE_STD v7</dd></dl>' +
        '<div class="field"><label>맞는 라벨</label><div class="chips"><button class="chip on">사람 · 안전모 씀</button><button class="chip">사람 · 일반 모자</button><button class="chip">사람 아님</button><button class="chip">애매함 · 빼기</button></div></div>' +
        '<div class="row"><button class="btn" data-act="toast" data-m="전후 30초 영상을 엽니다.">전후 30초 ▶</button><span class="sp"></span><button class="btn" data-act="toast" data-m="이 장면은 학습에 쓰지 않습니다.">안 씀</button><button class="btn pri" data-act="toast" data-m="라벨을 저장했습니다. 다음 장면으로.">라벨 저장 · 다음</button></div></div>' : '') + '</div>';
  }

  /* =================== 영업 · 계약 =================== */
  function inquiry() {
    var rows = [['10-30 09:41', '동성건설 · 인천 송도 현장', '이재훈', '건설', '견적 요청', '1개월 안', '미확인'], ['10-30 08:12', '한빛식품 · 음성 공장', '최수민', '제조', '제품 시연', '3개월 안', '미확인'], ['10-29 17:30', '대도건설 · 평택 물류 신축', '정유나', '건설', '재문의', '바로', '확인'], ['10-29 11:02', '우진기공 · 안산 공장', '한도윤', '제조', '견적 요청', '1개월 안', '확인']];
    return ph('영업 · 계약', '도입 문의', 'p', '랜딩 페이지로 들어온 문의(리드). 재문의 · 견적 · 시연은 먼저 응대. 이제 문의에서 바로 <b>데모 현장 → 체험판 → 계약</b>으로 이어집니다.') +
      keep(['문의 목록 · 통합검색', '확인 여부 바꾸기', '문의 내용 툴팁', '견적 · 시연 · 재문의 신호']) +
      '<div class="card">' + tbl(['접수', '회사 · 현장', '이름', '업종', '유형', '도입 시기', '확인', '다음 단계'], rows.map(function (r) {
        return '<tr><td class="num">' + r[0] + '</td><td><b>' + r[1] + '</b></td><td>' + r[2] + '</td><td>' + r[3] + '</td><td>' + (/견적|재문의/.test(r[4]) ? pill('w', r[4]) : pill('p', r[4])) + '</td><td>' + r[5] + '</td><td>' + (r[6] === '미확인' ? pill('b', '미확인') : pill('', '확인')) + '</td><td><div class="row" style="gap:4px"><button class="btn sm"' + go('demo') + '>데모 보여주기</button><button class="btn sm"' + go('trial') + '>체험판 열기</button></div></td></tr>'; })) + '</div>';
  }
  function demo() {
    return ph('영업 · 계약', '데모 현장', 'n', '가짜 감지가 계속 들어오는 시연용 현장. 지금 고객 화면 시안의 [시연] 막대를 실제 서비스로 옮긴 것입니다. 고객에게 링크 하나로 보여 주고, 끝나면 버튼 하나로 처음 상태로.') +
      '<div class="grid g3">' + [['건설 현장 데모', '타워크레인 · 골조 · 하역장 · 카메라 16대 · 안전모 · 추락 · 차량 감지', '이번 주 3곳에 보여 줌', 'g'], ['제조 공장 데모', '프레스 · 포장 라인 · 지게차 · 카메라 9대 · 끼임 · 쓰러짐 · 화재', '이번 주 1곳', ''], ['물류 센터 데모', '하역장 · 랙 통로 · 카메라 9대 · 지게차 · 침입 · 조끼', '보여 준 곳 없음', '']].map(function (d) {
        return '<div class="card pad" style="display:flex;flex-direction:column;gap:8px"><div class="row"><h3>' + d[0] + '</h3>' + pill(d[3], d[2]) + '</div><p class="muted small" style="margin:0">' + d[1] + '</p>' +
          '<div class="field"><label>감지 들어오는 빈도</label><div class="chips"><button class="chip">조용히 (10분 1건)</button><button class="chip on">보통 (3분 1건)</button><button class="chip">바쁘게 (30초 1건)</button></div></div>' +
          '<div class="row"><button class="btn sm" data-act="toast" data-m="데모 현장을 처음 상태로 되돌렸습니다 (감지 · 보고서 · 처리 기록 지움).">처음으로</button><span class="sp"></span><button class="btn sm pri" data-act="toast" data-m="7일 동안 열리는 보기 링크를 만들었습니다: demo.safetycam.co.kr/s/K7Q2 (보기만 · 처리하기 연습 가능)">고객에게 보낼 링크</button></div></div>'; }).join('') + '</div>' +
      '<div class="card"><div class="ch"><h3>보낸 링크</h3><small>누가 몇 번 열었나 — 영업 후속 연락용</small></div>' + tbl(['받은 곳', '데모', '보낸 날', '열어 본 횟수', '마지막', '만료', ''], ['<tr><td><b>동성건설</b> · 이재훈</td><td>건설 현장</td><td class="num">10-30</td><td class="num">3</td><td class="num">10:22</td><td class="num">11-06</td><td><button class="btn sm"' + go('trial') + '>체험판 열기</button></td></tr>', '<tr><td><b>한빛식품</b> · 최수민</td><td>제조 공장</td><td class="num">10-30</td><td class="num">0</td><td class="muted">안 열어 봄</td><td class="num">11-06</td><td><button class="btn sm" data-act="toast" data-m="링크를 다시 보냈습니다.">다시 보내기</button></td></tr>']) + '</div>';
  }
  function trial() {
    return ph('영업 · 계약', '체험판', 'n', '고객 현장 카메라를 실제로 붙여 기간을 정해 써 보게 합니다. 끝나면 저절로 <b>보기 전용</b>으로 바뀌고 영상은 지워지며, [계약으로 전환]은 기록을 그대로 이어 갑니다.', '<button class="btn pri" data-act="toast" data-m="체험판 열기: 고객사 · 현장 · 기간(14일) · 카메라 최대 4대 — 개통 점검 9단계 중 계약 연결은 건너뜀">+ 체험판 열기</button>') +
      '<div class="card">' + tbl(['고객사 › 현장', '기간', '남은 날', '카메라', '써 본 정도', '담당', ''], [
        '<tr><td>' + pobName('P1051') + '</td><td class="num">10-19 ~ 11-04</td><td>' + pill('w', 'D-5') + '</td><td class="num">4 / 4</td><td>접속 11일 · 감지 212 · <b>처리 87%</b> · 보고서 3</td><td>민홍식</td><td><div class="row" style="gap:4px"><button class="btn sm" data-act="toast" data-m="7일 연장했습니다 (11-11까지).">7일 연장</button><button class="btn sm pri"' + go('contracts') + '>계약으로 전환</button></div></td></tr>']) + '</div>' +
      '<div class="grid g3">' + why('<span><b>D-7 · D-3 · D-1</b>에 담당 영업에게 문자, 고객 화면에도 "체험 기간 ○일 남음" 띠.</span>') + why('<span><b>써 본 정도</b>가 낮으면(접속 3일 미만) 홈 [오늘 할 일]에 "체험판 사용 저조 — 연락"으로 뜸.</span>') + why('<span><b>계약으로 전환</b>은 계약 · 비용에서 고객계약 초안을 만들고, 현장 상태를 운영으로 바꿈. 감지 · 보고서 기록은 그대로 이어짐.</span>') + '</div>';
  }
  function contracts() {
    return ph('영업 · 계약', '계약 · 비용', 'k', '공급계약(통신사 · LTE) · 고객계약. 계약기간 · 항목 서비스기간 · 자원 연결기간 · 실제 할당기간을 따로 봅니다.') +
      keep(['계약 상태(초안 · 유효 · 만료 · 중도종료)', '만료 7 · 30 · 90일 안 · 만료 경과', 'CSV 사전검증', '계약 초안 등록 · 자동연장', '입고 등록', '계약서 파일 첨부', '청구 사업장']) +
      '<div class="card">' + tbl(['계약', '구분', '상대방 / 고객사', '상태', '기간', '항목', '연결 자원'], ['<tr><td class="mono">SCAM-20260302-0004</td><td>고객계약</td><td>한림건설 · 판교 3공구</td><td>' + pill('g', '유효') + '</td><td class="num">2026-03-02 ~ 2027-03-01</td><td>카메라 16 · 분석</td><td class="num">LTE 6</td></tr>', '<tr><td class="mono">SCAM-20251110-0002</td><td>고객계약</td><td>청우제약</td><td>' + pill('w', '만료 12일 전') + '</td><td class="num">2025-11-10 ~ 2026-11-09</td><td>카메라 20</td><td class="num">-</td></tr>', '<tr><td class="mono">SCAM-20260115-0001</td><td>공급계약</td><td>LTE 공급사 A</td><td>' + pill('g', '유효') + '</td><td class="num">2026-01-15 ~ 2028-01-14</td><td>LTE 30</td><td class="num">사용 24</td></tr>']) + '</div>';
  }
  function lte() {
    return ph('영업 · 계약', 'LTE 운영', 'k', '우리가 구매한 보유 LTE의 매입기간, 카메라 연결, DDNS 주소와 고객 제공기간.') +
      keep(['보유 LTE 요약(전체 · 사용 중 · 사용 가능 · 기간 경고)', '보유 LTE 목록 · 상세 · DDNS · 식별정보', '요금제 카탈로그', '카메라 · 고객 제공 이력', '보유 LTE 구매 등록']) +
      '<div class="grid g4"><div class="card kpi"><small>전체 보유 LTE</small><b>30</b></div><div class="card kpi"><small>사용 중</small><b>24</b></div><div class="card kpi"><small>사용 가능</small><b>6</b></div><div class="card kpi"><small>90일 안 매입 만료</small><b class="c-warn">3</b></div></div>';
  }

  /* ---------- 사용 리포트 (새로) ---------- */
  function usage() {
    var mo = ['5월', '6월', '7월', '8월', '9월', '10월'], ev = [410, 388, 455, 402, 371, 342], fl = [18, 15, 13, 11, 9, 7], ack = [9.2, 7.1, 5.8, 4.4, 3.9, 3.1];
    var mx = Math.max.apply(null, ev);
    return ph('영업 · 계약', '사용 리포트', 'n', '고객사 · 현장별로 얼마나 잘 쓰고 있는지. <b>갱신 영업</b>과 <b>정부지원사업 실적 보고</b>에 그대로 붙입니다. PDF로 받아 고객에게 보낼 수 있습니다.', '<button class="btn" data-act="toast" data-m="월간 사용 리포트 PDF를 만들었습니다.">PDF로 받기</button>') +
      '<div class="row"><select class="sel" aria-label="고객사"><option>한림건설 · 판교 3공구</option><option>청우제약 · 전체</option></select>' + chips('us', [['6m', '최근 6개월'], ['1y', '1년'], ['ct', '계약 기간 전체']]) + '</div>' +
      '<div class="grid g4"><div class="card kpi"><small>감지</small><b class="num">2,368</b><em class="c-mute">월 평균 395</em></div><div class="card kpi"><small>처리율</small><b class="num">94%</b><em class="c-good">+6%p</em></div><div class="card kpi"><small>평균 확인 시간</small><b class="num">3.1분</b><em class="c-good">9.2분에서</em></div><div class="card kpi"><small>오탐</small><b class="num">7%</b><em class="c-good">18%에서</em></div></div>' +
      '<div class="grid g2"><div class="card pad"><h3 style="margin-bottom:8px">달마다 감지 수</h3><div class="vbar">' + ev.map(function (v, i) { return '<div><small class="num">' + v + '</small><i class="' + (v === mx ? 'hi' : '') + '" style="height:' + Math.round(v / mx * 88) + '%"></i></div>'; }).join('') + '</div><div class="axis">' + mo.map(function (m) { return '<span>' + m + '</span>'; }).join('') + '</div></div>' +
        '<div class="card pad"><h3 style="margin-bottom:8px">평균 확인 시간 (분)</h3><div class="vbar">' + ack.map(function (v, i) { return '<div><small class="num">' + v + '</small><i style="height:' + Math.round(v / 10 * 88) + '%"></i></div>'; }).join('') + '</div><div class="axis">' + mo.map(function (m) { return '<span>' + m + '</span>'; }).join('') + '</div></div></div>' +
      '<div class="card pad"><h3>리포트에 들어가는 말 (자동)</h3><p class="muted" style="margin:6px 0 0">"판교 3공구는 6개월 동안 위험 2,368건을 감지해 94%를 조치했습니다. 감지부터 확인까지 평균 9.2분 → 3.1분으로 빨라졌고, 오탐은 18% → 7%로 줄었습니다. 가장 많은 위험은 안전모 미착용(41%)이며 A구역 오후 1~3시에 몰립니다."</p></div>';
  }

  /* =================== 운영 설정 =================== */
  function alerts() {
    var R = [['카메라 끊김', '10분 넘게 영상이 안 들어오면', '설치 담당 · 그 현장 영업', true], ['분석서버 연결끊김 · 장애', '하트비트 3분 없음 또는 시스템 상태 장애', '운영 당번', true], ['아무도 안 연 감지가 많음', '30분 넘게 안 연 감지가 10건 넘는 현장', '그 현장 CS', true], ['웹훅 자동 중지', '연속 실패가 임계치에 닿으면', '운영 당번', true], ['저장 공간', 'NVR 80% 넘으면', '설치 담당', false], ['계약 만료 · 체험판 종료', '30일 · 7일 · 1일 전', '그 현장 영업', true]];
    return ph('운영 설정', '장애 알림', 'n', '지금은 화면을 열어야 문제가 보입니다. 정해 둔 조건이 되면 <b>담당자에게 문자 · 알림톡</b>을 보내고, 홈 [오늘 할 일]에도 올립니다. (고객에게 가는 알림이 아니라 우리 쪽 알림)') +
      '<div class="card">' + R.map(function (r, i) { return '<div class="row" style="padding:12px 16px;border-bottom:1px solid var(--line)"><div style="flex:1;min-width:220px"><b>' + r[0] + '</b><div class="small muted">' + r[1] + '</div></div><span class="small">받는 사람 <b>' + r[2] + '</b></span><button class="sw' + (r[3] ? ' on' : '') + '" data-act="sw" aria-label="' + r[0] + ' 켜기"></button></div>'; }).join('') + '</div>' +
      '<div class="grid g2"><div class="card pad"><h3>운영 당번</h3><p class="muted small" style="margin:4px 0 8px">퇴근 후 · 주말에 받는 사람</p>' + tbl(['요일', '당번', '연락'], ['<tr><td>평일 18~09시</td><td>이대리(CS)</td><td class="num">010-xxxx-1022</td></tr>', '<tr><td>토 · 일</td><td>김과장(설치)</td><td class="num">010-xxxx-7781</td></tr>']) + '</div>' +
        '<div class="card pad"><h3>현장 담당 정하기</h3><p class="muted small" style="margin:4px 0 0">현장마다 영업 · 설치 · CS 담당 한 명씩 — 현장 › 현장 정보에서. 비어 있으면 운영 당번에게 갑니다.</p></div></div>';
  }
  function notice() {
    return ph('운영 설정', '공지 · 점검', 'n', '서버 점검 · 새 기능 안내를 고객 화면 맨 위 띠로 띄웁니다. 대상(전체 · 고객사 · 현장)과 기간을 정합니다.', '<button class="btn pri" data-act="toast" data-m="새 공지를 만듭니다.">+ 공지 만들기</button>') +
      '<div class="split"><div class="card">' + tbl(['공지', '종류', '대상', '기간', '상태'], ['<tr class="is-sel"><td><b>11/2(일) 02~04시 서버 점검</b></td><td>' + pill('w', '점검') + '</td><td>전체</td><td class="num">10-30 ~ 11-02</td><td>' + pill('g', '보이는 중') + '</td></tr>', '<tr><td><b>PTZ 카메라를 화면에서 돌릴 수 있습니다</b></td><td>' + pill('p', '새 기능') + '</td><td>이동형 카메라 있는 현장 4곳</td><td class="num">11-03 ~ 11-17</td><td>' + pill('', '예약') + '</td></tr>']) + '</div>' +
      '<div class="card pad"><h3 style="margin-bottom:8px">고객 화면에서 이렇게 보임</h3><div class="notice-prev"><div class="nb">11월 2일(일) 새벽 2~4시 서버 점검 — 그동안 영상은 녹화되지만 감지 알림이 늦을 수 있습니다. <span class="sp"></span>✕</div><div class="gnb" style="border:0"><span class="lg">안전캠</span><span class="m on">관제</span><span class="m">위험기록</span></div></div><p class="muted small">한 번 닫으면 그 사람에게는 다시 안 보임 · 점검은 닫아도 당일 다시 보임</p></div></div>';
  }
  function phrases() {
    var R = [['안전모 미착용', '산업안전보건규칙 제32조(보호구의 지급 등)', '안전모 지급 · 착용 확인, 출입구 착용 점검', '2026-07-01'], ['추락 · 사다리', '산업안전보건규칙 제42조 · 제24조', '2인 1조, 사다리 전도 방지', '2026-07-01'], ['쓰러짐', '산업안전보건법 제54조(중대재해 발생 시 조치)', '작업 중지 · 119 · 원인 조사', '2026-07-01'], ['화재', '산업안전보건규칙 제241조(화재위험작업)', '화재감시자 배치 · 소화기', '2026-07-01']];
    return ph('운영 설정', '보고서 문구 · 양식', 'n', '고객 보고서 AI 자동 채움에 쓰는 유형별 법 조항 · 대책 문구와 양식 4종(아차사고 · 시정조치 · 사고 속보 · 일일). 법이 바뀌면 여기서 한 번 고치면 모든 현장에 반영. 지금은 고객 화면 코드(report/phrases.js)에 박혀 있음.') +
      why('<span><b>바꾼 뒤</b> 새로 쓰는 보고서부터 적용 · 이미 완성한 보고서는 그대로 · 바꾼 이력과 사람은 감사 로그에.</span>', 1) +
      '<div class="card">' + tbl(['감지 유형', '법 조항', '대책 문구', '마지막 수정', ''], R.map(function (r) { return '<tr><td><b>' + r[0] + '</b></td><td>' + r[1] + '</td><td>' + r[2] + '</td><td class="num">' + r[3] + '</td><td><button class="btn sm" data-act="toast" data-m="문구 고치기 — 미리보기에 실제 보고서 모양으로 나옵니다.">고치기</button></td></tr>'; })) + '</div>';
  }
  function webhooks() {
    return ph('운영 설정', '이벤트 웹훅', 'k', 'CCTV 이벤트를 외부 서비스로 실시간 전달하는 구독. 발송은 한 번만 보내고 다시 보내지 않으며, 연속 실패가 임계치에 닿으면 자동 중지 → 받는 쪽이 살아나면 자동 재개.') +
      keep(['구독 목록 · 통합검색', '구독 범위(전체 · 사업장 · 구역)', '이벤트 타입 필터', '스냅샷 이미지 조회 허용', '서명 시크릿 · 재발급', '자동 중지 · 자동 재개 · 수동 끄기']) +
      why('<span><b>고객 화면과 같은 데이터</b> — 고객 화면 시안 설정 › 관리 › 외부 연동에서 고객이 만든 연동도 여기 같은 목록에 "고객이 만듦"으로 보입니다. 서버는 하나, 화면만 두 곳.</span>', 1) +
      '<div class="card">' + tbl(['구독자명', '수신 URL', '구독 범위', '상태', '마지막 실패', '만든 곳'], ['<tr><td><b>본사 안전관리 시스템</b></td><td class="mono small">https://safety.hq-…/hooks/***</td><td>한림건설 전체</td><td>' + st('g', '사용') + '</td><td class="muted">-</td><td>' + pill('', '고객') + '</td></tr>', '<tr><td><b>OO통합관제</b></td><td class="mono small">https://ctl.example…/ev/***</td><td>오송 2공장</td><td>' + st('b', '자동 중지 · 실패 5회') + '</td><td class="num">07:40</td><td>' + pill('p', '백오피스') + '</td></tr>']) + '</div>';
  }
  function audit() {
    var t = S.tab.audit || 'view';
    return ph('운영 설정', '감사 로그', 'p', '읽기 전용 기록. 운영자 · 사용자 기록에 <b>현장 화면 보기(대리 접속)</b> 탭을 더했습니다.') +
      keep(['백오피스 운영자 기록(액션 · 대상 · 결과 · 기간 · 내려받기)', '사용자 접속 · 조회 · 등록 · 수정 · 삭제 · 다운로드 기록', '최대 92일']) +
      '<div class="card"><div class="tabs">' + [['view', '현장 화면 보기', 'n'], ['bo', '운영자', ''], ['sys', '사용자', '']].map(function (x) { return '<button class="tab' + (t === x[0] ? ' on' : '') + '" data-act="tab" data-k="audit" data-v="' + x[0] + '">' + x[1] + tg(x[2]) + '</button>'; }).join('') + '</div>' +
      (t === 'view' ? tbl(['일시', '운영자', '현장', '모드', '사유', '한 일'], ['<tr><td class="num">10-30 10:14 ~ 10:31</td><td>이대리(CS)</td><td>' + pobName('P1021') + '</td><td>' + pill('', '보기 전용') + '</td><td>"감지가 안 꺼진다" 문의 전화</td><td class="muted">없음</td></tr>', '<tr><td class="num">10-29 15:02 ~ 15:20</td><td>민홍식</td><td>' + pobName('P1041') + '</td><td>' + pill('b', '고치기 허용') + '</td><td>개통 — 알림 받을 사람 대신 등록</td><td>알림 받을 사람 1명 추가 · 도면 카메라 위치 4개</td></tr>'])
        : t === 'bo' ? tbl(['일시', '운영자', '액션', '대상유형', '대상ID', '결과'], ['<tr><td class="num">10-30 10:02</td><td>kim.install</td><td>CAMERA_ONBOARD_STEP</td><td>CAMERA_ASSET</td><td class="mono">CAM-2026-0609</td><td>' + pill('b', '실패') + '</td></tr>'])
        : tbl(['일시', '로그인ID', '이름', '내용', '메뉴', '사업장'], ['<tr><td class="num">10-30 10:28</td><td class="mono">hanrim_pg3</td><td>박성훈</td><td>조회</td><td>위험기록</td><td>판교 3공구</td></tr>'])) + '</div>';
  }
  function map() {
    var cnt = { k: 0, p: 0 }; BO.MAP.forEach(function (m) { cnt[m[3]]++; });
    var newOnes = []; BO.MENU.forEach(function (g) { g[1].forEach(function (m) { if (m[2] === 'n') newOnes.push(m[1]); }); });
    return ph('운영 설정', '기존 화면 대조표', '', '지금 백오피스(apps/admin/frontend — routes.tsx 기준 75개 주소)의 모든 화면이 개편 뒤 어디로 가는지. <b>없어지는 화면은 없습니다.</b>') +
      '<div class="grid g3"><div class="card kpi"><small>그대로 옮김</small><b>' + cnt.k + '묶음</b></div><div class="card kpi"><small>있는 화면에 더함</small><b>' + cnt.p + '묶음</b></div><div class="card kpi"><small>새로 만드는 화면</small><b>' + newOnes.length + '개</b><em class="c-mute">' + newOnes.join(' · ') + '</em></div></div>' +
      '<div class="card">' + tbl(['지금 메뉴', '지금 주소', '개편 뒤 자리', '', '바뀌는 것'], BO.MAP.map(function (m) {
        var to = ''; BO.MENU.forEach(function (g) { g[1].forEach(function (x) { if (x[0] === m[2]) to = g[0] + ' › ' + x[1]; }); });
        return '<tr><td>' + esc(m[0]) + '</td><td class="mono small">' + esc(m[1]) + '</td><td><a href="#' + m[2] + '"><b>' + esc(to) + '</b></a></td><td>' + tg(m[3]) + '</td><td>' + esc(m[4]) + '</td></tr>'; })) + '</div>' +
      why('<span><b>메뉴 묶음만 바뀜</b> — 지금 6묶음(영상 인프라 · AI 분석 · 고객 관리 · 자원·계약 · 시스템 · API 연동)을 일 순서(홈 · 고객·현장 · 카메라·장비 · AI 분석 · 영업·계약 · 운영 설정)로. 주소(/cameras, /pobs …)와 권한(OPS_VIEW · ASSET_MANAGE · BO_ADMIN · CONTRACT_VIEW)은 그대로라 즐겨찾기 · 기존 링크가 깨지지 않습니다.</span>', 1);
  }

  /* =================== 그리기 · 이동 =================== */
  var PAGES = { home: home, console: console_, bizs: bizs, sites: sites, golive: golive, users: users, view: view, assets: assets, onboard: onboard, cctv: cctv, ptz: ptz, nvr: nvr, edge: edge, servers: servers, nodes: nodes, workflows: workflows, models: models, training: training, inquiry: inquiry, demo: demo, trial: trial, contracts: contracts, lte: lte, usage: usage, alerts: alerts, notice: notice, phrases: phrases, webhooks: webhooks, audit: audit, map: map };
  function cur() { var h = location.hash.slice(1); return PAGES[h] ? h : 'home'; }
  function nav() {
    var c = cur();
    $('#nav').innerHTML = BO.MENU.map(function (g) {
      return '<div class="nav-g"><div class="nav-gl">' + g[0] + '</div>' + g[1].map(function (m) {
        return '<a href="#' + m[0] + '" class="' + (c === m[0] ? 'on' : '') + '"' + (c === m[0] ? ' aria-current="page"' : '') + '>' + esc(m[1]) + (m[3] ? '<span class="b num">' + m[3] + '</span>' : '') + (m[2] === 'n' ? '<span class="t n">새로</span>' : m[2] === 'p' ? '<span class="t p">보강</span>' : '') + '</a>'; }).join('') + '</div>';
    }).join('');
  }
  function render() { nav(); $('#page').innerHTML = PAGES[cur()](); document.title = '안전캠 백오피스 시안'; }
  function scope() {
    $('#scBiz').innerHTML = '<option>전체 고객</option>' + BO.BIZS.map(function (b) { return '<option>' + esc(b.nm) + '</option>'; }).join('');
    $('#scPob').innerHTML = '<option>전체 현장</option>' + BO.POBS.map(function (p) { return '<option>' + esc(p.nm) + '</option>'; }).join('');
  }
  document.addEventListener('click', function (e) {
    var el = e.target.closest('[data-go],[data-act],[data-f],a[href^="#"]'); if (!el) return;
    if (el.closest('.side') && window.innerWidth <= 900) $('#bo').classList.remove('menu');
    if (el.dataset.site) { S.site = el.dataset.site; S.view = el.dataset.site; }
    if (el.dataset.go) { e.preventDefault(); if (location.hash === '#' + el.dataset.go) render(); else location.hash = el.dataset.go; scrollTo(0, 0); return; }
    if (el.dataset.f) { S.filter[el.dataset.f] = el.dataset.v; render(); return; }
    var a = el.dataset.act; if (!a) return;
    if (a === 'toast') toast(el.dataset.m);
    else if (a === 'close') $('#layer').innerHTML = '';
    else if (a === 'tab') { S.tab[el.dataset.k] = el.dataset.v; render(); }
    else if (a === 'site') { S.site = el.dataset.id; render(); }
    else if (a === 'glsite') { S.site = el.dataset.id; render(); }
    else if (a === 'sample') { S.sample = el.dataset.id; render(); }
    else if (a === 'sw') el.classList.toggle('on');
    else if (a === 'rw') {
      if (S.rw) { S.rw = false; render(); toast('보기 전용으로 돌아왔습니다.'); return; }
      drawer('고치기 허용', '<p style="margin:0">고객 현장의 설정을 대신 바꿉니다. 그동안 한 일은 모두 <b>"아와소프트 운영"</b>으로 기록되고 고객사 관리자에게도 알림이 갑니다.</p><div class="field"><label for="rwWhy">사유 (필수)</label><textarea id="rwWhy" class="inp" placeholder="예: 개통 — 알림 받을 사람 대신 등록 (고객 요청, 정유나 대리 통화)"></textarea></div><div class="field"><label>시간</label><div class="chips"><button class="chip on">30분</button><button class="chip">1시간</button></div></div>',
        '<button class="btn" data-act="close">취소</button><button class="btn pri" data-act="rwok">허용하고 계속</button>');
    }
    else if (a === 'rwok') { var w = $('#rwWhy'); if (!w || !w.value.trim()) { toast('사유를 적어야 켤 수 있습니다.'); return; } S.rw = true; $('#layer').innerHTML = ''; render(); toast('30분 동안 고치기를 허용했습니다. 감사 로그에 남습니다.'); }
    else if (a === 'biz') { var b = BO.biz(el.dataset.id); drawer(esc(b.nm), '<dl class="kv"><dt>업체 ID</dt><dd class="mono">' + b.id + '</dd><dt>유형</dt><dd>' + esc(b.type) + '</dd><dt>업종</dt><dd>' + esc(b.ind) + '</dd><dt>사업자번호</dt><dd class="mono">' + esc(b.no) + '</dd><dt>담당</dt><dd>' + esc(b.mgr) + ' · ' + esc(b.tel) + '</dd></dl><b>현장</b>' + tbl(['현장', '상태', '카메라'], BO.POBS.filter(function (p) { return p.biz === b.id; }).map(function (p) { return '<tr><td>' + esc(p.nm) + '</td><td>' + pill(stateName[p.state][1], stateName[p.state][0]) + '</td><td class="num">' + p.cams + '</td></tr>'; })) + '<p class="muted small">소속 계정 목록 · 수정은 지금 화면 그대로</p>', '<button class="btn" data-act="close">닫기</button><button class="btn pri" data-act="toast" data-m="이 고객사에 현장을 등록합니다.">+ 현장 등록</button>'); }
  });
  document.addEventListener('change', function (e) { if (e.target.dataset.act === 'vsite') { S.view = e.target.value; render(); } });
  document.addEventListener('keydown', function (e) { if (e.key === 'Escape') $('#layer').innerHTML = ''; if ((e.key === 'Enter' || e.key === ' ') && e.target.matches('.th[role=button]')) { e.preventDefault(); e.target.click(); } });
  $('#menuBtn').addEventListener('click', function () { $('#bo').classList.toggle('menu'); });
  addEventListener('hashchange', function () { render(); scrollTo(0, 0); });
  scope(); render();
})();
