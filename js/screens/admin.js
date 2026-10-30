/* =========================================================
   screens/admin.js — 관리 (관리자 1명만 보는 메뉴)
   members(사용자) · companies(업체) · approval(결재란 기본값) · training(AI 학습 데이터) · alerts(경보 팝업)

   지금 정책: 로그인 없음 · 사용자 등급 없음 (docs/05)
   - 관리자 1명이 사용자을 등록 · 고치기 · 삭제. 문자 초대·가입 절차 없음 — 등록하면 바로 목록에 나옴
   - 관리자는 늘 한 명. [이 사람을 관리자로]로 넘김
   - 삭제해도 지난 기록·보고서·서명의 이름은 남음 (api.deleteMember)
   ★ 사용자은 SC.directory 로만 읽고, SC.api 로만 바꿉니다.
   ========================================================= */
SC.screens.admin = (function () {
  var S = SC.store, U = SC.util, UI = SC.ui, D = SC.directory;

  var KIND = { prime: '원도급', sub: '협력사', supervisor: '감리' };

  function A() { return S.get().ui.admin; }
  function sel(name, opts, val, attrs) {
    return '<select class="inp" ' + (attrs || '') + '>' + opts.map(function (o) { return '<option value="' + U.esc(o[0]) + '"' + (String(val) === String(o[0]) ? ' selected' : '') + '>' + U.esc(o[1]) + '</option>'; }).join('') + '</select>';
  }

  /* ================= 사용자 ================= */
  function membersPane(st) {
    var f = A(), list = D.members(f), all = D.members(), adm = D.admin();
    var editing = f.editId ? memberForm(st) : '';
    return '<div class="adm-head"><div class="adm-stats"><b>사용자 ' + all.length + '명</b><span>관리자 ' + U.esc(adm ? adm.name : '-') + '</span></div>' +
        '<span class="sp"></span>' + (editing ? '' : '<button class="btn btn--pri" type="button" data-action="adm.new">+ 사용자 등록</button>') + '</div>' +
      '<div class="notice" style="margin-bottom:14px"><span>등록하면 바로 담당자 · 결재자 · 알림 받을 사람 목록에 나옵니다. 로그인·초대 문자는 없습니다. 이 화면을 쓰는 사람은 헤더 오른쪽 <span class="t-pc"><b>[이름 ▾]</b></span><span class="t-m"><b>이름 동그라미</b></span>에서 고릅니다.</span></div>' +
      (all.length > 8 ? '<div class="filters"><div class="field" style="flex:1;min-width:200px"><label for="am-q">검색</label><input id="am-q" class="inp" placeholder="이름 · 전화 · 직책 (입력 후 Enter)" value="' + U.esc(f.q) + '" data-change="adm.filter" data-k="q"></div></div>' : '') +
      /* 집중 규칙 E: 편집 칸이 열려 있으면 표는 잠금(다른 사람으로 바꾸려면 [취소]/[저장] 먼저) */
      '<div class="adm' + (editing ? ' adm--edit' : '') + '"><div class="card tblw' + (editing ? ' is-locked' : '') + '"' + (editing ? ' title="편집을 마치거나 취소한 뒤 다른 사용자을 고를 수 있습니다"' : '') + '><table class="tbl"><thead><tr><th>이름</th><th>직책</th><th>소속</th><th>휴대폰</th><th>이메일</th><th></th></tr></thead><tbody>' +
        (list.length ? list.map(function (m) {
          return '<tr class="' + (f.editId === m.id ? 'is-sel' : '') + '"' + (editing ? '' : ' data-action="adm.edit" data-id="' + m.id + '" tabindex="0"') + '><td><b>' + U.esc(m.name) + '</b>' + (m.id === st.me.id ? ' <span class="muted">(지금 사용 중)</span>' : '') + '</td>' +
            '<td>' + U.esc(m.position || '-') + '</td><td>' + U.esc(m.companyName || '-') + '</td><td class="num">' + U.esc(m.phone) + '</td><td>' + U.esc(m.email || '-') + '</td>' +
            '<td>' + (m.admin ? '<span class="perm perm--admin">관리자</span>' : '') + '</td></tr>';
        }).join('') : '<tr><td colspan="6" class="muted" style="text-align:center;padding:30px">사용자이 없습니다.</td></tr>') +
      '</tbody></table></div>' + editing + '</div>';
  }

  /** 사용자 등록·고치기 칸 (오른쪽 끝, 버튼은 오른쪽 아래) */
  function memberForm(st) {
    var f = A(), m = f.draft, isNew = f.editId === 'new', err = f.errs || [];
    var bad = function (k) { return err.indexOf(k) >= 0 ? ' is-err' : ''; };
    return '<aside class="adm-panel" data-flip="admp" data-flip-in="' + pDir() + '" aria-label="사용자 편집"><div class="adm-panel__h"><b class="h2">' + (isNew ? '사용자 등록' : U.esc(m.name)) + '</b>' + (m.admin ? ' <span class="perm perm--admin">관리자</span>' : '') +
        '<button class="x" type="button" data-action="adm.cancel" aria-label="닫기">×</button></div>' +
      '<div class="adm-panel__b' + (err.length ? ' errs-shake' + (f.errAt % 2) : '') + '">' +
        '<div class="field"><label for="mf-name">이름 <span class="req-tag">필수</span></label><input id="mf-name" class="inp' + bad('name') + '" value="' + U.esc(m.name || '') + '" data-input="adm.field" data-k="name"></div>' +
        '<div class="formgrid"><div class="field"><label for="mf-phone">휴대폰 <span class="req-tag">필수</span></label><input id="mf-phone" class="inp' + bad('phone') + '" value="' + U.esc(m.phone || '') + '" data-input="adm.field" data-k="phone" placeholder="010-0000-0000" inputmode="tel"></div>' +
        '<div class="field"><label for="mf-email">이메일</label><input id="mf-email" class="inp" value="' + U.esc(m.email || '') + '" data-input="adm.field" data-k="email"></div>' +
        '<div class="field"><label for="mf-co">소속</label>' + sel('', [['', '선택']].concat(D.companies().map(function (c) { return [c.id, c.name]; })), m.companyId, 'id="mf-co" data-change="adm.fieldSel" data-k="companyId"') + '</div>' +
        '<div class="field"><label for="mf-position">직책</label><input id="mf-position" class="inp" value="' + U.esc(m.position || '') + '" data-input="adm.field" data-k="position" placeholder="예: 현장소장"></div></div>' +
        (err.length ? '<div class="req-msg">이름과 휴대폰은 꼭 넣어 주세요 (알림 문자를 받는 번호)</div>' : '') +
        '<p class="muted" style="font-size:.88em;margin:0">직책은 보고서 결재란·위험기록에 이름과 함께 보입니다.</p>' +
        (isNew ? '' : (m.admin ? '<div class="boxrow"><span><b>관리자</b><br><span class="muted" style="font-size:.88em">설정의 관리 묶음(사용자·업체·결재란 등)은 이 사람만 봅니다. 다른 사람에게 넘기려면 그 사람을 열고 [관리자로]를 누르세요</span></span></div>'
          : '<div class="boxrow"><span><b>이 사람을 관리자로</b><br><span class="muted" style="font-size:.88em">관리자는 한 명입니다. 넘기면 ' + U.esc((D.admin() || {}).name || '') + '님은 일반 사용자이 됩니다</span></span><button class="btn btn--sm" type="button" data-action="adm.makeAdmin" data-id="' + m.id + '">관리자로</button></div>' +
            '<div class="boxrow"><span><b>삭제</b><br><span class="muted" style="font-size:.88em">목록에서 빠지고 알림도 멈춥니다. 지난 위험기록·보고서의 이름은 남습니다</span></span>' +
              '<button class="btn btn--sm btn--del" type="button" data-action="adm.deleteAsk" data-id="' + m.id + '">삭제</button></div>')) +
      '</div>' +
      '<div class="adm-panel__f"><span class="sp"></span><button class="btn btn--lg btn--ghost" type="button" data-action="adm.cancel">취소</button>' +
        '<button class="btn btn--lg btn--pri" type="button" data-action="adm.save">' + (isNew ? '등록' : '저장') + '</button></div></aside>';
  }

  /* ================= 업체 ================= */
  function companiesPane(st) {
    var used = function (id) { return D.members().filter(function (m) { return m.companyId === id; }).length; };
    return '<div class="adm-head"><b class="h2">업체</b><span class="muted">사용자 소속, 보고서 "조치 대상 업체"에 나오는 이름 · 바꾸면 바로 저장</span><span class="sp"></span><button class="btn btn--pri" type="button" data-action="adm.addCompany">+ 업체 추가</button></div>' +
      '<div class="card tblw"><table class="tbl"><thead><tr><th>이름</th><th>구분</th><th>사용자</th><th></th></tr></thead><tbody>' +
      D.companies().map(function (c) {
        var n = used(c.id);
        return '<tr><td><input class="inp" value="' + U.esc(c.name) + '" data-change="adm.coName" data-id="' + c.id + '" aria-label="업체 이름"></td>' +
          '<td>' + sel('', Object.keys(KIND).map(function (k) { return [k, KIND[k]]; }), c.kind, 'data-change="adm.coKind" data-id="' + c.id + '" aria-label="구분" style="width:auto"') + '</td>' +
          '<td class="num">' + n + '명</td><td>' + (n ? '<span class="muted" style="font-size:.86em">소속 사용자이 있어 삭제 불가</span>' : '<button class="btn btn--sm btn--del" type="button" data-action="adm.coDel" data-id="' + c.id + '">삭제</button>') + '</td></tr>';
      }).join('') + '</tbody></table></div>';
  }

  /* ================= 결재란 ================= */
  function approvalPane(st) {
    var PICK = [['fixed', '정한 사람'], ['assignee', '감지 처리한 사람']];
    var people = [['', '선택']].concat(D.approvers().map(function (m) { return [m.id, m.name + ' · ' + (m.position || '')]; }));
    var ext = D.externalApprover();
    return '<div class="adm-head"><b class="h2">결재란 기본값</b><span class="muted">보고서 결재란에 미리 들어가는 직위·사람 (출력해서 손으로 서명) · 문서마다 바꿀 수 있음 · 바꾸면 바로 저장</span></div>' +
      '<div class="boxrow" style="margin-bottom:12px"><span><b>외부 확인 (감리)</b><br><span class="muted" style="font-size:.88em">양식에서 "외부 확인"을 켜면 결재란 맨 끝 칸에 들어가는 사람</span></span>' +
        sel('', people, ext ? ext.id : '', 'data-change="adm.extUser" aria-label="외부 확인자" style="width:auto"') + '</div>' +
      '<div class="aplist">' + Object.keys(SC.report.templates).map(function (tid) {
        var t = SC.report.templates[tid], def = st.approvalDefaults[tid];
        return '<section class="card card--pad ap"><div class="ap__h"><b class="h3">' + t.name + '</b><span class="sp"></span>' +
          '<label class="ap__ext"><input type="checkbox" class="chk" data-change="adm.apExt" data-t="' + tid + '"' + (def.external ? ' checked' : '') + '>외부 확인 (' + U.esc(ext ? ext.name : '감리') + ')</label></div>' +
          '<div class="ap__line"><span class="ap__step is-fixed"><i>1</i>작성<small>쓰는 사람</small></span>' +
          def.steps.map(function (s, i) {
            return '<span class="ap__arrow">→</span><span class="ap__step"><i>' + (i + 2) + '</i><input class="inp" value="' + U.esc(s.role) + '" data-change="adm.apStep" data-t="' + tid + '" data-i="' + i + '" data-k="role" aria-label="단계 이름" style="width:90px">' +
              sel('', PICK, s.pick, 'data-change="adm.apStep" data-t="' + tid + '" data-i="' + i + '" data-k="pick" aria-label="누가"') +
              (s.pick === 'fixed' ? sel('', people, s.userId, 'data-change="adm.apStep" data-t="' + tid + '" data-i="' + i + '" data-k="userId" aria-label="사람"') : '<small>그 감지 담당자</small>') +
              '<button type="button" class="ap__del" data-action="adm.apDel" data-t="' + tid + '" data-i="' + i + '" aria-label="단계 빼기">×</button></span>';
          }).join('') +
          (def.external ? '<span class="ap__arrow">→</span><span class="ap__step is-ext"><i>' + (def.steps.length + 2) + '</i>외부 확인<small>' + U.esc(ext ? ext.name : '') + '</small></span>' : '') +
          '<button type="button" class="btn btn--sm" data-action="adm.apAdd" data-t="' + tid + '">+ 단계</button></div></section>';
      }).join('') + '</div>';
  }

  /* ================= AI 학습 데이터 ================= */
  /* ================= AI 학습 데이터 (오탐) ================= */
  var TS = { pending: ['검토 대기', 'review'], reviewed: ['검토 완료', 'done'], used: ['학습 반영', 'approved'] };
  var LABELS = [['background', '오탐 맞음 → 배경으로 학습'], ['positive', '실제 위험이었음 → 정답으로 학습'], ['exclude', '학습에서 빼기 (흐림·가림)']];
  function trainingPane(st) {
    var f = A().tr || (A().tr = { reason: '', type: '', status: '', sel: [] });
    var all = st.trainingSamples;
    var list = all.filter(function (x) { return (!f.reason || x.reason === f.reason) && (!f.type || x.type === f.type) && (!f.status || x.status === f.status); });
    var reasons = {}; all.forEach(function (x) { reasons[x.reason] = (reasons[x.reason] || 0) + 1; });
    var types = {}; all.forEach(function (x) { types[x.type] = 1; });
    var cnt = function (k) { return all.filter(function (x) { return x.status === k; }).length; };
    return '<div class="adm-head"><b class="h2">AI 학습 데이터</b><span class="muted">오탐으로 처리된 장면 · 전후 30초 영상 · 이유</span><span class="sp"></span>' +
        '<div class="adm-stats"><b>' + all.length + '건</b><span>검토 대기 ' + cnt('pending') + '</span><span>검토 완료 ' + cnt('reviewed') + '</span><span>학습 반영 ' + cnt('used') + '</span></div></div>' +
      '<div class="boxrow" style="margin-bottom:14px;background:var(--pri-wash);border-color:transparent"><span><b>지우지 않는 자료입니다.</b> 처리 칸에서 오탐을 고르면 원본 프레임·클립·감지 박스·이유가 자동으로 여기 쌓입니다. ' +
        '검토하고 라벨을 확인한 뒤 YOLO 형식으로 내보내 모델 재학습에 씁니다.</span></div>' +
      '<div class="filters">' +
        '<div class="field"><label for="tr-r">이유</label>' + sel('', [['', '전체']].concat(Object.keys(reasons).map(function (r) { return [r, r + ' (' + reasons[r] + ')']; })), f.reason, 'id="tr-r" data-change="adm.trFilter" data-k="reason"') + '</div>' +
        '<div class="field"><label for="tr-t">감지 유형</label>' + sel('', [['', '전체']].concat(Object.keys(types).map(function (t) { return [t, S.sel.typeName(t)]; })), f.type, 'id="tr-t" data-change="adm.trFilter" data-k="type"') + '</div>' +
        '<div class="field"><label for="tr-s">상태</label>' + sel('', [['', '전체'], ['pending', '검토 대기'], ['reviewed', '검토 완료'], ['used', '학습 반영']], f.status, 'id="tr-s" data-change="adm.trFilter" data-k="status"') + '</div>' +
      '</div>' +
      '<div class="tsgrid">' + (list.length ? list.map(function (x) {
        var c = S.sel.camera(x.cameraId), on = f.sel.indexOf(x.id) >= 0, t = TS[x.status];
        return '<article class="tscard' + (on ? ' is-sel' : '') + '">' +
          '<div class="tscard__shot">' + UI.scene(c) + UI.det(x.box, S.sel.typeName(x.type) + ' ' + x.conf + '%', 'open') +
            '<label class="tscard__chk"><input type="checkbox" class="chk" data-change="adm.trSel" data-id="' + x.id + '"' + (on ? ' checked' : '') + ' aria-label="선택"></label>' +
            '<button type="button" class="tscard__clip" data-action="ui.toast" data-msg="' + x.id + ' 전후 30초 영상 재생 (GET /api/training-samples/' + x.id + '/clip)">▶ 30초 영상</button></div>' +
          '<div class="tscard__b"><div class="tscard__r1"><span class="badge badge--false">' + U.esc(x.reason) + '</span><span class="badge badge--' + t[1] + '">' + t[0] + '</span></div>' +
            (x.note ? '<p class="tscard__note">“' + U.esc(x.note) + '”</p>' : '') +
            '<div class="muted tscard__m">' + S.sel.typeName(x.type) + ' · ' + U.esc(c.name) + ' · ' + x.date.slice(5) + ' ' + x.time + ' · 처리 ' + U.esc((S.sel.user(x.by) || {}).name || '') + ' · <span class="num">' + x.id + '</span></div>' +
            '<div class="tscard__f">' + sel('', LABELS, x.label, 'data-change="adm.trLabel" data-id="' + x.id + '" aria-label="학습 라벨"') +
              (x.status === 'pending' ? '<button type="button" class="btn btn--sm btn--pri" data-action="adm.trReview" data-id="' + x.id + '">✓ 검토 완료</button>' : '') + '</div></div></article>';
      }).join('') : '<div class="empty" style="grid-column:1/-1"><b>조건에 맞는 자료가 없습니다</b></div>') + '</div>' +
      (f.sel.length ? '<div class="selbar" style="border-radius:var(--r);margin-top:12px"><b>' + f.sel.length + '건 선택</b><span class="sp"></span>' +
        '<button class="btn btn--ghost" type="button" data-action="adm.trClear">선택 해제</button>' +
        '<button class="btn" type="button" data-action="adm.trReviewSel">검토 완료로</button>' +
        '<button class="btn btn--pri btn--lg" type="button" data-action="adm.trExport">YOLO 형식으로 내보내기 →</button></div>'
        : '<p class="muted" style="margin-top:12px;font-size:.9em">카드 왼쪽 위를 체크하면 여러 건을 한 번에 검토하거나 내보낼 수 있습니다.</p>');
  }

  /* ================= 경보 팝업 조건 =================
     기본은 꺼짐: 새 감지는 영상 벽 띠 + 헤더 알약으로 알림(팝업 없음).
     꼭 놓치면 안 되는 조건만 화면 전체 경보창으로. 저장 = api.savePopupRules            */
  var AFTER = [[0, '들어오자마자'], [3, '3분 안에 아무도 확인 안 하면'], [5, '5분 안에 아무도 확인 안 하면'], [10, '10분 안에 아무도 확인 안 하면']];
  var CONF = [[0, '상관없음'], [70, '70% 이상'], [80, '80% 이상'], [90, '90% 이상']];
  function popupSummary(r, st) {
    if (!r.on) return '경보 팝업을 쓰지 않습니다. 새 감지는 <b>관제 영상 칸 아래 빨간 띠</b>(처음 몇 초 번쩍)와 헤더 <b>[⚠ 조치 필요]</b> 알약으로 알립니다.';
    if (!r.types.length) return '유형을 하나 이상 골라야 팝업이 뜹니다.';
    var names = r.types.map(function (t) { return S.sel.typeName(t); }).join('·');
    var last = names.charCodeAt(names.length - 1) - 0xAC00, ga = last >= 0 && last <= 11171 && last % 28 ? '이' : '가';   // 받침 따라 이/가
    return '<b>' + names + '</b>' + ga + ' ' + (r.minConf ? 'AI 확신 <b>' + r.minConf + '% 이상</b>으로 ' : '') + '감지되고' +
      (r.zones.length ? ' (<b>' + r.zones.map(function (z) { return U.esc(S.sel.zoneName(z)); }).join('·') + '</b>)' : '') + (r.hours === 'night' ? ' <b>근무 외 시간(18:00~07:00)</b>이며' : '') +
      ', ' + (r.after ? '<b>' + r.after + '분 안에 아무도 확인하지 않으면</b>' : '<b>들어오자마자</b>') + ' 화면 전체 경보창을 띄웁니다.';
  }
  function alertsPane(st) {
    var r = A().pr || (A().pr = Object.assign(U.clone(st.popupRules), { newMin: st.newMin, flashSec: st.flashSec }));
    var dirty = JSON.stringify(Object.assign(U.clone(st.popupRules), { newMin: st.newMin, flashSec: st.flashSec })) !== JSON.stringify(r);
    var off = r.on ? '' : ' disabled';
    var zones = st.zones.map(function (z) { return z.id; });
    return '<div class="adm-head"><b class="h2">경보 팝업</b><span class="muted">화면 전체를 덮는 경보창을 어떤 경우에만 띄울지</span></div>' +
      '<div class="notice" style="margin-bottom:14px"><span>팝업은 일을 끊기 때문에 <b>기본은 꺼 둡니다.</b> 새 감지는 관제 영상 칸 아래 빨간 띠(처음 몇 초만 번쩍)와 헤더 [⚠ 조치 필요] 알약으로 알리고, 큰 위험이면 브라우저 탭 제목도 깜빡입니다. 누가 열어 보면(처리 도킹) 바로 "조치 중"으로 바뀝니다.</span></div>' +
      '<div class="card card--pad pr">' +
        '<div class="pr__row"><button class="sw' + (r.on ? ' is-on' : '') + '" type="button" data-action="adm.prOn" aria-pressed="' + r.on + '" aria-label="경보 팝업 쓰기"></button><b>경보 팝업 쓰기</b><span class="muted">켜면 아래 조건에 모두 맞을 때만 뜹니다</span></div>' +
        '<fieldset class="pr__set"' + off + '>' +
          '<div class="field"><label>어떤 위험일 때 <span class="req-tag">필수</span></label><div class="pills">' + Object.keys(st.eventTypes).map(function (t) {
            return '<button type="button" class="' + (r.types.indexOf(t) >= 0 ? 'is-on' : '') + '" data-action="adm.prType" data-v="' + t + '"' + off + '>' + U.esc(st.eventTypes[t]) + '</button>'; }).join('') + '</div></div>' +
          '<div class="formgrid">' +
            '<div class="field"><label for="pr-after">언제</label>' + sel('', AFTER, r.after, 'id="pr-after" data-change="adm.prSet" data-k="after"' + off) + '</div>' +
            '<div class="field"><label for="pr-conf">AI 확신</label>' + sel('', CONF, r.minConf, 'id="pr-conf" data-change="adm.prSet" data-k="minConf"' + off) + '</div>' +
            '<div class="field"><label>구역 (안 고르면 전체)</label><div class="pills">' + zones.map(function (z) {
              return '<button type="button" class="' + (r.zones.indexOf(z) >= 0 ? 'is-on' : '') + '" data-action="adm.prZone" data-v="' + z + '"' + off + '>' + z + '구역</button>'; }).join('') + '</div></div>' +
            '<div class="field"><label for="pr-hours">시간대</label>' + sel('', [['always', '항상'], ['night', '근무 외 시간만 (18:00~07:00)']], r.hours, 'id="pr-hours" data-change="adm.prSet" data-k="hours"' + off) + '</div>' +
          '</div>' +
        '</fieldset>' +
        '<div class="pr__sum">' + popupSummary(r, st) + '</div>' +
        '<div class="formgrid" style="margin-top:14px">' +
          '<div class="field"><label for="pr-flash">처음 번쩍임 (새 감지 영상 칸)</label>' + sel('', [[0, '번쩍이지 않음'], [3, '3초'], [5, '5초'], [10, '10초']], r.flashSec, 'id="pr-flash" data-change="adm.prSet" data-k="flashSec"') + '<span class="muted" style="font-size:.86em">움직이는 것은 한 화면에 한 곳, 처음 잠깐만</span></div>' +
          '<div class="field"><label for="pr-new">큰 위험 탭 제목 깜빡임 유지</label>' + sel('', [[5, '감지 후 5분'], [10, '감지 후 10분'], [15, '감지 후 15분'], [30, '감지 후 30분']], r.newMin, 'id="pr-new" data-change="adm.prSet" data-k="newMin"') + '</div>' +
        '</div>' +
      '</div>' +
      '<div class="actbar" style="margin:16px -24px -48px"><span class="actbar__msg' + (dirty ? ' is-dirty' : '') + '">' + (dirty ? '● 바꾼 내용이 있습니다' : '저장됨') + '</span>' +
        '<button class="btn btn--lg btn--ghost" type="button" data-action="adm.prTest"' + (r.on ? '' : ' disabled') + '>시험 팝업 보기</button>' +
        '<button class="btn btn--lg" type="button" data-action="adm.prCancel"' + (dirty ? '' : ' disabled') + '>되돌리기</button>' +
        '<button class="btn btn--lg btn--pri" type="button" data-action="adm.prSave"' + (dirty ? '' : ' disabled') + '>저장</button></div>';
  }

  /* ---------- v82 외부 연동 (웹훅) — 기존 코드 /developers 이벤트 웹훅을 설정 화면으로 ----------
     감지가 생기거나·조치 완료·오탐 처리될 때 다른 시스템 주소로 바로 알려 줌 (본사 안전관리 시스템, 사내 메신저 봇 등).
     주소마다: 보낼 일 고르기 · 켜고 끄기 · [시험 보내기] · 최근 보낸 기록(성공/실패). 보내는 모양은 core/api.js 웹훅 주석 */
  var WH_EV = [['event.created', '새 감지'], ['event.resolved', '조치 완료'], ['event.false', '오탐 처리']];
  function whEvName(k) { return k === 'test' ? '시험' : (WH_EV.filter(function (e) { return e[0] === k; })[0] || [k, k])[1]; }
  function webhooksPane(st) {
    var f = A().wh, L = st.webhooks || [];
    var form = f ? '<div class="card card--pad wh-form"><b class="h3">' + (f.id ? '연동 고치기' : '새 연동 추가') + '</b>' +
        '<div class="formgrid" style="margin-top:10px"><div class="field"><label for="wh-n">이름</label><input id="wh-n" class="inp" data-input="adm.whSet" data-k="name" value="' + U.esc(f.name) + '" placeholder="예: 본사 안전관리 시스템"></div>' +
        '<div class="field"><label for="wh-u">받을 주소 (https)</label><input id="wh-u" class="inp mono" data-input="adm.whSet" data-k="url" value="' + U.esc(f.url) + '" placeholder="https://"></div></div>' +
        '<div class="field" style="margin-top:10px"><label>보낼 일</label><div class="pills">' + WH_EV.map(function (e) { return '<button type="button" class="' + (f.events.indexOf(e[0]) >= 0 ? 'is-on' : '') + '" data-action="adm.whEv" data-v="' + e[0] + '">' + e[1] + '</button>'; }).join('') + '</div></div>' +
        '<p class="muted" style="font-size:.9em;margin:10px 0 0">저장하면 서명용 비밀키가 한 번 보입니다 — 받는 쪽 개발자에게 전해 주세요. 받는 쪽은 이 키로 "안전캠이 보낸 것"인지 확인합니다.</p>' +
        '<div style="display:flex;gap:8px;justify-content:flex-end;margin-top:12px"><button class="btn" type="button" data-action="adm.whCancel">취소</button><button class="btn btn--pri" type="button" data-action="adm.whSave">저장</button></div></div>' : '';
    return '<div class="adm-head"><b class="h2">외부 연동 (웹훅)</b><span class="muted">감지·조치를 다른 시스템에 바로 알려 줍니다 · 바꾸면 바로 저장</span><span class="sp"></span>' +
        (f ? '' : '<button class="btn btn--pri" type="button" data-action="adm.whNew">+ 연동 추가</button>') + '</div>' +
      '<div class="notice" style="margin-bottom:14px"><span>본사 안전관리 시스템이나 사내 메신저 봇처럼 <b>다른 프로그램이 안전캠 감지를 받아 써야 할 때</b> 씁니다. 받는 쪽 개발자가 알려 준 주소를 넣으면 됩니다. 사람에게 가는 문자·전화 알림은 설정 › 알림 받을 사람에서 정합니다.</span></div>' +
      form +
      (L.length ? '<div class="wh-list">' + L.map(function (w) {
        var bad = w.last[0] && w.last[0].code >= 300;
        return '<div class="rule wh' + (w.on ? '' : ' is-off') + '"><div class="rule__row"><div class="rule__tx"><b>' + U.esc(w.name) + (bad ? ' <span class="wh__bad">최근 전송 실패</span>' : '') + '</b><span class="mono wh__url">' + U.esc(w.url) + '</span>' +
            '<span class="wh__ev">' + w.events.map(function (e) { return '<i>' + whEvName(e) + '</i>'; }).join('') + '</span></div>' +
            '<button class="btn btn--sm" type="button" data-action="adm.whTest" data-id="' + w.id + '"' + (w.on ? '' : ' disabled') + '>시험 보내기</button>' +
            '<button class="btn btn--sm" type="button" data-action="adm.whEdit" data-id="' + w.id + '">고치기</button>' +
            '<button class="btn btn--sm btn--del" type="button" data-action="adm.whDel" data-id="' + w.id + '">삭제</button>' +
            '<button class="sw' + (w.on ? ' is-on' : '') + '" type="button" data-action="adm.whOn" data-id="' + w.id + '" aria-pressed="' + w.on + '" aria-label="' + U.esc(w.name) + ' 켜기"></button></div>' +
          (w.last.length ? '<div class="wh__log"><span class="wh__logl">최근 보낸 기록</span>' + w.last.slice(0, 3).map(function (r) {
            var okk = r.code < 300;
            return '<span class="wh__r' + (okk ? '' : ' is-bad') + '"><b class="num">' + U.esc(r.at) + '</b>' + whEvName(r.ev) + '<em>' + (okk ? '✓ 받음' : '✗ 실패 ' + r.code) + ' · ' + r.ms + 'ms</em></span>'; }).join('') +
            (bad ? '<span class="wh__hint">실패한 감지는 다시 보내지 않습니다. 연속으로 실패하면 자동으로 멈추고, 받는 쪽이 살아나면 저절로 다시 보냅니다. 받는 쪽 주소·서버를 확인하세요.</span>' : '') + '</div>' : '') + '</div>';
      }).join('') + '</div>' : (f ? '' : '<div class="empty"><b>아직 연동이 없습니다</b><span class="muted">다른 시스템이 감지를 받아야 할 때 [+ 연동 추가]</span></div>'));
  }

  function render(root) {
    var st = S.get(), sub = st.ui.route.sub || 'members';
    if (!D.can(st.me.id, 'admin')) { root.innerHTML = UI.setPage(st, '', '<div class="empty"><b>관리자만 볼 수 있습니다</b><span class="muted">왼쪽 설정 메뉴에서 다른 항목을 고르세요.</span></div>'); return; }
    var pane = { members: membersPane, companies: companiesPane, approval: approvalPane, training: trainingPane, alerts: alertsPane, webhooks: webhooksPane }[sub] || membersPane;
    root.innerHTML = UI.setPage(st, 'admin/' + ({ members: 1, companies: 1, approval: 1, training: 1, alerts: 1, webhooks: 1 }[sub] ? sub : 'members'), pane(st));   // 설정 틀 공통 (v73)
  }

  /* ================= 동작 ================= */
  function saved(msg) { UI.toast(msg || '저장했습니다.'); }
  function PR() { return A().pr; }
  var PMQ = matchMedia(SC.util.PHONE);
  function pDir() { return PMQ.matches ? 'up' : 'right'; }
  function admDirty() {
    var d = A().draft; if (!d) return false;
    if (A().editId === 'new') return ['name', 'phone', 'email', 'companyId', 'position'].some(function (k) { return (d[k] || '').trim && (d[k] || '').trim(); });
    var m = S.get().members.filter(function (x) { return x.id === A().editId; })[0] || {};
    return ['name', 'phone', 'email', 'companyId', 'position'].some(function (k) { return (d[k] || '') !== (m[k] || ''); });
  }
  function closePanel(then) { UI.flipOut(document.querySelector('#screen-admin .adm-panel'), pDir(), then); }
  function doCoDel(d) { SC.api.deleteCompany(d.id).then(function () { saved('업체를 삭제했습니다.'); }, function () { UI.toast('소속 사용자가 있어 삭제할 수 없습니다.'); }); }
  SC.actions.register({
    /* v82 외부 연동 (웹훅) */
    'adm.whNew': function () { A().wh = { name: '', url: '', events: ['event.created'] }; S.notify(); setTimeout(function () { var i = U.$('#wh-n'); if (i) i.focus(); }, 30); },
    'adm.whEdit': function (d) { var w = S.get().webhooks.filter(function (x) { return x.id === d.id; })[0]; A().wh = { id: w.id, name: w.name, url: w.url, events: w.events.slice() }; S.notify(); },
    'adm.whSet': function (d, el) { if (A().wh) A().wh[d.k] = el.value; },   // 글자 입력은 다시 그리지 않음 (커서 유지)
    'adm.whCancel': function () { A().wh = null; S.notify(); },
    'adm.whEv': function (d) { var a = A().wh.events, i = a.indexOf(d.v); if (i >= 0) a.splice(i, 1); else a.push(d.v); S.notify(); },
    'adm.whSave': function () {
      var f = A().wh; f.name = (U.$('#wh-n') || {}).value || f.name; f.url = ((U.$('#wh-u') || {}).value || f.url).trim();
      if (!f.name.trim() || !/^https:\/\/\S+\.\S+/.test(f.url)) { UI.toast('이름과 https:// 로 시작하는 주소를 넣어 주세요.'); return; }
      if (!f.events.length) { UI.toast('보낼 일을 하나 이상 고르세요.'); return; }
      var isNew = !f.id; SC.api.saveWebhook(f).then(function () { A().wh = null; S.notify(); UI.toast(isNew ? '연동을 추가했습니다. 서명 비밀키: whsec_7Kq…(한 번만 보임) — 받는 쪽에 전해 주세요.' : '연동을 고쳤습니다.'); });
    },
    'adm.whOn': function (d) { SC.api.toggleWebhook(d.id).then(function (w) { UI.toast(w.on ? w.name + ' — 다시 보냅니다.' : w.name + ' — 보내지 않습니다.'); }); },
    'adm.whTest': function (d) { SC.api.testWebhook(d.id).then(function (r) { UI.toast(r.code < 300 ? '시험 감지를 보냈고 받는 쪽이 받았습니다 (' + r.ms + 'ms).' : '시험 전송 실패 (응답 ' + r.code + '). 받는 쪽 주소·서버를 확인하세요.'); }); },
    'adm.whDel': function (d) { var w = S.get().webhooks.filter(function (x) { return x.id === d.id; })[0];
      UI.confirm({ title: w.name + ' 연동을 삭제할까요?', msg: '이 주소로 더 이상 보내지 않습니다. 다시 쓰려면 새로 추가해야 합니다.', ok: '삭제', danger: true }).then(function (y) { if (y) SC.api.deleteWebhook(d.id).then(function () { UI.toast('연동을 삭제했습니다.'); }); }); },
    'adm.prOn': function () { PR().on = !PR().on; S.notify(); },
    'adm.prType': function (d) { var a = PR().types, i = a.indexOf(d.v); if (i >= 0) a.splice(i, 1); else a.push(d.v); S.notify(); },
    'adm.prZone': function (d) { var a = PR().zones, i = a.indexOf(d.v); if (i >= 0) a.splice(i, 1); else a.push(d.v); S.notify(); },
    'adm.prSet': function (d, el) { PR()[d.k] = /^(after|minConf|newMin|flashSec)$/.test(d.k) ? +el.value : el.value; S.notify(); },
    'adm.prCancel': function () { A().pr = null; S.notify(); },
    'adm.prSave': function () {
      var r = PR();
      if (r.on && !r.types.length) { UI.toast('경보를 띄울 위험 유형을 하나 이상 골라 주세요.'); return; }
      SC.api.savePopupRules(U.clone(r)).then(function () { A().pr = null; saved(r.on ? '경보 팝업 조건을 저장했습니다.' : '경보 팝업을 껐습니다. 새 위험은 영상 칸 깜빡임으로 알립니다.'); });
    },
    /** 지금 조건 그대로 경보창 미리 보기 (실제로 저장되지는 않음) */
    'adm.prTest': function () {
      var e = S.get().events.filter(function (x) { return x.status === 'open' && PR().types.indexOf(x.type) >= 0; })[0] || S.get().events.filter(function (x) { return x.status === 'open'; })[0];
      if (e) SC.alarm.test(e.id);
    },
    'adm.filter': function (d, el) { A()[d.k] = el.value; S.notify(); },
    /* v61: 편집 칸은 PC 오른쪽에서 · 휴대폰 아래에서 밀려 들어오고, 닫을 때 같은 쪽으로 나감 (처리 서랍과 같은 느낌) */
    'adm.edit': function (d) { var m = S.get().members.filter(function (x) { return x.id === d.id; })[0]; UI.flip('#screen-admin', function () { A().editId = d.id; A().draft = U.clone(m); A().errs = []; A().delAsk = null; S.notify(); }); },
    'adm.new': function () { UI.flip('#screen-admin', function () { A().editId = 'new'; A().draft = { name: '', phone: '', email: '', companyId: '', position: '' }; A().errs = []; A().delAsk = null; S.notify(); }); setTimeout(function () { var n = U.$('#mf-name'); if (n) n.focus(); }, 0); },
    /* [취소]·✕: 바꾼 게 있을 때만 "수정한 내용을 버릴까요?" — 없으면 바로 닫음 (공통 확인창 규칙) */
    'adm.cancel': function () {
      var close = function () { closePanel(function () { A().editId = null; A().draft = null; A().errs = []; S.notify(); }); };
      if (!admDirty()) { close(); return; }
      UI.confirm({ title: '수정한 내용을 버릴까요?', msg: A().editId === 'new' ? '입력한 사용자 정보가 저장되지 않습니다.' : '바꾼 내용이 저장되지 않습니다.', cancel: '계속 수정', ok: '버리기', danger: true }).then(function (y) { if (y) close(); });
    },
    'adm.field': function (d, el) { A().draft[d.k] = el.value; el.classList.remove('is-err'); },
    'adm.fieldSel': function (d, el) { A().draft[d.k] = el.value; S.notify(); },
    /** 저장 — 이름·휴대폰 필수 (규칙 D: 막고 · 빨간 테두리 · 흔들고 · 첫 빈 칸으로) */
    'adm.save': function () {
      var m = A().draft, isNew = A().editId === 'new', errs = [];
      if (!isNew && !admDirty()) { closePanel(function () { A().editId = null; A().draft = null; A().errs = []; S.notify(); }); return; }   // 바꾼 게 없으면 서버에 보내지 않고 닫음
      if (!(m.name || '').trim()) errs.push('name'); if (!(m.phone || '').trim()) errs.push('phone');
      if (errs.length) { A().errs = errs; A().errAt = Date.now(); S.notify(); UI.toErr('.adm-panel'); return; }
      m.name = m.name.trim(); m.phone = m.phone.trim();
      SC.api.saveMember(m).then(function (r) { closePanel(function () { A().editId = null; A().draft = null; A().errs = []; S.notify(); UI.flash('#screen-admin tr[data-id="' + r.id + '"]'); }); saved(isNew ? r.name + '님을 등록했습니다. 담당자·결재자 목록에 바로 나옵니다.' : '저장했습니다.'); });
    },
    'adm.makeAdmin': function (d) { SC.api.setAdmin(d.id).then(function () { A().draft.admin = true; S.notify(); saved(S.sel.user(d.id).name + '님이 관리자가 되었습니다.'); }); },
    /* 삭제: 공통 확인창(빨간 제목·빨간 버튼) — 예전 줄 안 [정말 삭제] 두 번 누르기 대신 */
    'adm.deleteAsk': function (d) {
      var n = S.sel.user(d.id).name;
      UI.confirm({ title: n + '님을 삭제할까요?', msg: '사용자 목록·담당자 고르기에서 빠집니다. 지난 기록의 이름은 남습니다.', ok: '삭제', danger: true }).then(function (y) { if (y) SC.actions.run('adm.delete', d); });
    },
    'adm.delete': function (d) {
      var n = S.sel.user(d.id).name;
      SC.api.deleteMember(d.id).then(function () { closePanel(function () { A().editId = null; A().draft = null; A().delAsk = null; S.notify(); }); saved(n + '님을 삭제했습니다. 지난 기록의 이름은 남습니다.'); });
    },
    'adm.addCompany': function () { SC.api.saveCompany({ name: '새 업체', kind: 'sub' }).then(function () { saved('업체를 추가했습니다. 이름을 바꿔 주세요.'); setTimeout(function () { var l = U.$$('[data-change="adm.coName"]'); if (l.length) { l[l.length - 1].focus(); l[l.length - 1].select(); } }, 0); }); },
    'adm.coName': function (d, el) { if (!el.value.trim()) { el.classList.add('is-err'); UI.toast('업체 이름을 넣어 주세요.'); return; } SC.api.saveCompany({ id: d.id, name: el.value.trim() }).then(function () { saved(); }); },
    'adm.coKind': function (d, el) { SC.api.saveCompany({ id: d.id, kind: el.value }).then(function () { saved(); }); },
    'adm.coDel': function (d) { var co = (S.get().companies || []).filter(function (c) { return c.id === d.id; })[0]; UI.confirm({ title: (co ? co.name : '업체') + '를 삭제할까요?', msg: '업체 목록에서 빠집니다.', ok: '삭제', danger: true }).then(function (y) { if (y) doCoDel(d); }); },
    'adm.extUser': function (d, el) { SC.api.setExternalApprover(el.value || null).then(function () { saved('외부 확인자를 바꿨습니다.'); }); },
    'adm.apStep': function (d, el) { var def = S.get().approvalDefaults[d.t]; def.steps[+d.i][d.k] = el.value; SC.api.saveApprovalDefault(d.t, def).then(function () { saved('결재선을 저장했습니다.'); }); },
    'adm.apAdd': function (d) { var def = S.get().approvalDefaults[d.t]; def.steps.push({ role: '확인', pick: 'fixed', userId: (D.admin() || {}).id }); SC.api.saveApprovalDefault(d.t, def); },
    'adm.apDel': function (d) { var def = S.get().approvalDefaults[d.t]; def.steps.splice(+d.i, 1); SC.api.saveApprovalDefault(d.t, def); },
    'adm.apExt': function (d, el) { var def = S.get().approvalDefaults[d.t]; def.external = el.checked; SC.api.saveApprovalDefault(d.t, def).then(function () { saved(); }); },
    'adm.trFilter': function (d, el) { A().tr[d.k] = el.value; S.notify(); },
    'adm.trSel': function (d, el) { var a = A().tr.sel, i = a.indexOf(d.id); if (el.checked && i < 0) a.push(d.id); if (!el.checked && i >= 0) a.splice(i, 1); S.notify(); },
    'adm.trClear': function () { A().tr.sel = []; S.notify(); },
    'adm.trLabel': function (d, el) { SC.api.updateSample(d.id, { label: el.value }).then(function () { saved('학습 라벨을 바꿨습니다.'); }); },
    'adm.trReview': function (d) { SC.api.updateSample(d.id, { status: 'reviewed' }).then(function () { saved('검토 완료로 표시했습니다.'); }); },
    'adm.trReviewSel': function () { var ids = A().tr.sel.slice(); Promise.all(ids.map(function (id) { return SC.api.updateSample(id, { status: 'reviewed' }); })).then(function () { A().tr.sel = []; saved(ids.length + '건을 검토 완료로 표시했습니다.'); S.notify(); }); },
    'adm.trExport': function () { var ids = A().tr.sel.slice(); SC.api.exportSamples(ids).then(function (r) { UI.toast(r.count + '건을 YOLO 형식(zip: 이미지·라벨·클립·meta.csv)으로 내보냅니다. (예시)'); }); }
  });

  return { render: render };
})();
