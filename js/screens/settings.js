/* =========================================================
   screens/settings.js — 설정  (#/settings/people · screen · site · link)
   people(알림 받을 사람·아무도 안 볼 때) · screen(관제 화면 기본값) · site(현장 정보·도면) · link(안전톡 연동)
   카메라·감지 규칙은 [카메라] 메뉴, 사용자·권한·경보 팝업은 [관리] 메뉴
   ========================================================= */
SC.screens.settings = (function () {
  var S = SC.store, U = SC.util, UI = SC.ui;


  /** 알림 받을 사람: 설정 › 사용자에 등록된 사람 중에서 고름 */
  function peoplePane(st) {
    var rest = SC.directory.members().filter(function (m) { return !st.recipients.some(function (r) { return r.userId === m.id; }); });
    var add = rest.length ? '<div class="toolrow" style="margin:0"><select class="inp" id="addWho" style="width:auto" aria-label="추가할 사람">' + rest.map(function (m) { return '<option value="' + m.id + '">' + U.esc(m.name) + (m.position ? ' · ' + U.esc(m.position) : '') + '</option>'; }).join('') + '</select>' +
      '<button class="btn btn--sm btn--pri" type="button" data-action="set.addPerson">+ 추가</button></div>' : '<span class="muted" style="font-size:.9em">사용자 모두 추가됨 · 새 사람은 설정 › 사용자에서 등록</span>';
    if (!st.recipients.length) {
      return '<div class="empty"><b>⚠ 아직 알림 받을 사람이 없습니다</b><span class="muted">위험을 감지해도 아무에게도 연락이 가지 않습니다. 최소 1명은 지정하세요.</span><div style="margin-top:12px;display:flex;justify-content:center">' + add + '</div></div>';
    }
    /* 받을 위험: 8가지 유형을 세 묶음으로 */
    var cols = [['big', '쓰러짐·끼임·화재'], ['wear', '안전모·조끼 미착용'], ['etc', '사다리·침입·차량']];
    return '<div style="display:flex;align-items:center;gap:10px;margin-bottom:10px;flex-wrap:wrap"><b class="h3">알림 받을 사람 ' + st.recipients.length + '명</b><span class="muted" style="font-size:.9em">설정 › 사용자에 등록된 사람 중에서 고릅니다</span><span class="sp"></span>' + add + '</div>' +
      '<div class="card tblw" style="margin-bottom:14px"><table class="mtx"><thead><tr><th>이름</th><th>받는 방법</th>' + cols.map(function (c) { return '<th>' + c[1] + '</th>'; }).join('') + '<th></th></tr></thead><tbody>' +
      st.recipients.map(function (p) { var u = S.sel.user(p.userId);
        return '<tr><td><b>' + U.esc(u.name) + '</b> <span class="muted">' + U.esc(u.role) + '</span></td><td>' + p.how + '</td>' + cols.map(function (c) { return '<td><input type="checkbox" class="chk"' + (p.types[c[0]] ? ' checked' : '') + ' aria-label="' + c[1] + ' 받기"></td>'; }).join('') +
          '<td><button class="btn btn--sm btn--del" type="button" data-action="set.delPerson" data-id="' + p.userId + '">빼기</button></td></tr>'; }).join('') +
      '</tbody></table></div>' +
      '<b class="h3" style="display:block;margin-bottom:8px">아무도 확인 안 할 때</b>' +
      '<div class="esc"><button class="sw is-on" type="button" data-action="ui.switch" aria-label="켜기"></button>위험 알림을 <select class="inp"><option>3분</option><option>5분</option><option>10분</option></select> 안에 아무도 확인하지 않으면 → <select class="inp">' +
        SC.directory.members().map(function (m) { return '<option' + (/소장/.test(m.position || '') ? ' selected' : '') + '>' + U.esc((m.position ? m.position + ' ' : '') + m.name) + '</option>'; }).join('') + '</select> 에게 <b>문자 + 전화</b></div>' +
      '<div class="esc" style="margin-top:8px"><button class="sw" type="button" data-action="ui.switch" aria-label="켜기"></button>퇴근 후(18:00~07:00)에는 쓰러짐·화재·침입만 알림</div>';
  }


  /* ---------- 관제 화면 기본값 (이 브라우저 · 대형 모니터마다) ---------- */
  function screenPane(st) {
    var P = SC.pwa, inst = P && P.standalone();
    return '<div class="card card--pad" style="display:flex;flex-direction:column;gap:12px">' +
      /* 휴대폰 홈 화면에 추가 (ui/pwa.js) */
      '<div class="boxrow"><span><b>휴대폰 홈 화면에 추가</b><br><span class="muted" style="font-size:.9em">' + (inst ? '✓ 지금 홈 화면 아이콘으로 열려 있습니다 (주소창 없음)' : '앱처럼 아이콘으로 열고, 영상을 주소창 없이 꽉 찬 화면으로 봅니다') + '</span></span>' +
        (inst ? '' : (P && P.canInstall() ? '<button type="button" class="btn btn--pri" data-action="pwa.install">바로 설치</button>' : '<button type="button" class="btn" data-action="pwa.guide">방법 보기</button>')) + '</div>' +
      '<div class="boxrow"><span><b>처음 켤 때 분할</b><br><span class="muted" style="font-size:.9em">대형 모니터는 4분할(멀리서도 읽힘), 사무실 PC는 9분할을 권장</span></span>' +
        '<div class="seg">' + [1, 4, 9, 16].map(function (n) { return '<button type="button" class="' + (st.ui.layout === n ? 'is-on' : '') + '" data-action="set.layout" data-n="' + n + '">' + n + '분할</button>'; }).join('') + '</div></div>' +
      '<div class="boxrow"><span><b>관제실 모드</b><br><span class="muted" style="font-size:.9em">대형 모니터·야간용. 브라우저 주소창까지 가린 꽉 찬 화면 + 어두운 고대비 (영상 사이 틈·머리줄 검게, 띠 글자 더 크게, 관제 화면만). Esc로 나오면 함께 꺼짐. 관제 머리줄 [관제실] 버튼으로도 켜고 끔</span></span>' +
        '<button class="sw' + (st.ui.ctrl ? ' is-on' : '') + '" type="button" data-action="live.ctrl" aria-pressed="' + !!st.ui.ctrl + '" aria-label="관제실 모드 켜기"></button></div>' +
      '<div class="boxrow"><span><b>순찰 간격</b><br><span class="muted" style="font-size:.9em">관제 헤더 [순찰]을 켜면 이 간격으로 다음 화면</span></span><select class="inp" style="width:auto"><option>10초</option><option>20초</option><option>30초</option></select></div>' +
      '<div class="boxrow"><span><b>새 감지 표시</b><br><span class="muted" style="font-size:.9em">처음 ' + st.flashSec + '초 번쩍 → 이후 띠만. 시간·경보 팝업 조건은 설정 › 경보 팝업 (관리자)</span></span><button class="btn btn--sm" type="button" data-action="nav.go" data-path="admin/alerts">경보 팝업 →</button></div>' +
      '<div class="boxrow"><span><b>영상 띠에 보이는 것</b><br><span class="muted" style="font-size:.9em">유형별 건수 + 경과 시간 (확인 필요: 감지부터 / 조치 중: 처음 연 때부터). 감지 박스는 처리 도킹에서만 — 벽은 깨끗하게</span></span></div>' +
    '</div>';
  }

  function sitePane(st) {
    return '<div class="card card--pad"><div class="formgrid">' +
      '<div class="field"><label for="s-n">현장 이름</label><input id="s-n" class="inp" value="' + U.esc(st.site.name) + '"></div>' +
      '<div class="field"><label for="s-t">현장 종류</label><select id="s-t" class="inp"><option>건설 현장</option><option>제조 공장</option><option>물류 센터</option></select></div>' +
      '<div class="field" style="grid-column:1/-1"><label for="s-a">주소</label><input id="s-a" class="inp" placeholder="주소 검색"></div>' +
      '<div class="field"><label for="s-h">작업 시간 (감지 기본값)</label><input id="s-h" class="inp" value="' + st.site.workHours + '"></div>' +
      '<div class="field"><label for="s-o">휴무일</label><input id="s-o" class="inp" value="' + st.site.holiday + '"></div></div>' +
      /* v76: 도면이 있으면 카메라 위치·방향을 그린 도면 (처리 서랍 "어디인지"와 같은 그림), 없으면 올리기 안내 */
      (st.siteMap ? '<div style="margin-top:18px"><div class="toolrow" style="margin-bottom:8px"><b class="h3">현장 도면</b><span class="muted" style="font-size:.9em">카메라 ' + Object.keys(st.siteMap.cams).length + '대 위치 · 처리 서랍 "어디인지"에 이 그림이 작게 나옵니다</span><span class="sp"></span>' +
          '<button class="btn btn--sm" type="button" data-action="ui.toast" data-msg="도면 위에서 카메라 점을 끌어 위치를, 점 옆 손잡이를 돌려 비추는 방향을 정합니다.">카메라 위치 수정</button><button class="btn btn--sm" type="button" data-action="ui.toast" data-msg="새 도면 파일(이미지·PDF)을 고릅니다.">도면 바꾸기</button></div>' +
          '<div class="site__plan">' + UI.plan(null, { labels: true }) + '</div></div>'
        : '<div class="empty" style="margin-top:16px"><b>현장 도면 올리기</b><span class="muted">도면(이미지·PDF)을 올리고 카메라 위치를 찍으면 처리 도킹에서 "어디인지" 도면으로 볼 수 있습니다.</span><br><button class="btn btn--sm" style="margin-top:10px" type="button" data-action="ui.toast" data-msg="도면 파일을 고릅니다.">파일 선택</button></div>') +
      '</div><div class="actbar" style="margin:16px -24px -48px"><span class="actbar__msg">바꾼 뒤 저장을 누르세요</span><button class="btn btn--lg btn--pri" type="button" data-action="ui.toast" data-msg="저장했습니다. (PATCH /api/sites/{id})">저장</button></div>';
  }

  function linkPane() {
    var rows = [['일일 보고서 → 안전톡 문서함', '매일 18:00 자동 저장', true], ['감지 사례 → 위험성평가 위험요인', '같은 유형이 3번 넘으면 위험요인 후보로 제안', true], ['위험 분석 → TBM 주제', '다음 날 TBM 일지에 오늘의 위험 장면 첨부', false], ['보고서 결재 → 안전톡 결재선', '안전톡에 설정된 결재선(내부 + 외부) 사용', true]];
    return '<div class="card card--pad" style="display:flex;flex-direction:column;gap:12px"><b class="h2">안전톡과 연결</b><p class="muted">안전캠에서 감지·조치한 기록을 안전톡 법정 문서에 그대로 씁니다. 따로 옮겨 적을 필요가 없습니다.</p>' +
      rows.map(function (r, i) { return '<div class="rule"><div class="rule__ic" style="background:var(--pri-wash);color:var(--pri-dk)">' + (i + 1) + '</div><div class="rule__tx"><b>' + r[0] + '</b><span>' + r[1] + '</span></div><button class="sw' + (r[2] ? ' is-on' : '') + '" type="button" data-action="ui.switch" aria-label="켜기"></button></div>'; }).join('') + '</div>';
  }

  function render(root) {
    var st = S.get(), sub = st.ui.route.sub || 'people';
    var pane = { people: peoplePane, screen: screenPane, site: sitePane, link: linkPane }[sub] || peoplePane;
    root.innerHTML = UI.setPage(st, 'settings/' + (pane === peoplePane ? 'people' : sub), pane(st));   // 설정 틀 공통 (v73)
  }

  SC.actions.register({
    'set.layout': function (d) { U.storage.set('sc.layout', +d.n); S.ui({ layout: +d.n, page: 0 }); UI.toast('관제 화면을 ' + d.n + '분할로 엽니다.'); },
    'set.addPerson': function () { var w = U.$('#addWho'); SC.api.addRecipient(w ? w.value : null).then(function () { UI.toast('알림 받을 사람을 추가했습니다.'); }); },
    'set.delPerson': function (d) { var n = S.sel.user(d.id).name; UI.confirm({ title: n + '님을 알림 받을 사람에서 뺄까요?', msg: '새 감지 알림을 더 받지 않습니다.', ok: '빼기', danger: true }).then(function (y) { if (y) SC.api.removeRecipient(d.id).then(function () { UI.toast('알림 받을 사람에서 뺐습니다.'); }); }); }
  });

  return { render: render };
})();
