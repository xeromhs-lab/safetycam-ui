/* tools/phrases_doc.js — js/report/phrases.js → docs/08_유형별_문구표.md
   문구 표를 고친 뒤 python3 build.py 를 돌리면 자동으로 다시 만들어집니다 (손으로 고치지 마세요).
   직접 실행: node tools/phrases_doc.js */
var fs = require('fs'), path = require('path');
global.SC = {};
eval(fs.readFileSync(path.join(__dirname, '../js/report/phrases.js'), 'utf8'));
eval(fs.readFileSync(path.join(__dirname, '../js/report/templates.js'), 'utf8'));
var P = SC.report.phrases, RK = SC.report.RISK, L = [];
var SEV = {}; RK.severity.forEach(function (o) { SEV[o[0]] = o[1].slice(2); });
function gr(t) { var g = RK.grade(t.risk.l, t.risk.s); return g.v + '점 ' + g.label; }
L.push('# 08. 감지 유형별 문구 표', '');
L.push('> 이 문서는 `js/report/phrases.js` 에서 자동으로 만들어집니다 (`python3 build.py`). 문구를 고칠 때는 그 파일을 고치세요.', '');
L.push('보고서의 **AI 작성** 칸(관련 기준 · 대책 · 불안전한 상태 · 위험성), 처리 서랍의 **한 일 추천 순서**, 일일 보고서의 **특이사항 · 익일 계획**이 이 표로 만들어집니다.');
L.push('감지 기록에서 바로 나오는 값(일시 · 장소 · 경위 · 지적 사항 · 조치 내용 · 조치자)은 표가 아니라 기록 자체로 채웁니다 (`report/prefill.js`).', '');
L.push('**운영 전 확인할 것**', '- 현장 안전관리자가 문구를 한 번 검토 (회사·현장 기준과 다르면 고치기)', '- 법 조항은 2026년 기준 조문 이름. 개정되면 이 표만 고치면 됨 (보고서 화면에 "확인 후 사용" 안내가 붙음)', '- 위험성 기준은 아래 표 (`templates.js` `RISK`). 회사 기준이 다르면 그것만 고치기', '');
L.push('## 위험성 기준 — 빈도·강도법 5×4 (1~20점)', '', '용어는 「사업장 위험성평가에 관한 지침」(고용노동부 고시)의 **가능성(빈도) × 중대성(강도)**, 단계·점수는 KOSHA GUIDE X-14(4M 리스크 평가). 현장 위험성평가표에서 가장 많이 쓰는 방식입니다.', '', '| 가능성(빈도) | 기준 |', '|---|---|');
RK.likelihood.forEach(function (o) { L.push('| ' + o[1] + ' | ' + o[2] + ' |'); });
L.push('', '| 중대성(강도) | 기준 |', '|---|---|');
RK.severity.forEach(function (o) { L.push('| ' + o[1] + ' | ' + o[2] + ' |'); });
L.push('', '| 점수 | 등급 | 관리 기준 |', '|---|---|---|');
var PS = [1,2,3,4,5,6,8,9,10,12,15,16,20], lo = 0; RK.bands.forEach(function (b) { var xs = PS.filter(function (v) { return v > lo && v <= b.max; }); L.push('| ' + (xs.length > 1 ? xs[0] + '~' + xs[xs.length - 1] : xs[0]) + ' | ' + b.label + ' | ' + b.todo + ' |'); lo = b.max; });
L.push('', '> 5×4 곱으로 나올 수 있는 점수: 1·2·3·4·5·6·8·9·10·12·15·16·20. KOSHA GUIDE는 15점(중대)·16~20점(매우 중대)을 나누지만 화면에서는 둘 다 "매우 높음 · 즉시 개선"으로 묶었습니다.', '');
L.push('## 보고서 체크 선택지', '', '- **불안전한 행동** (사람이 확인, AI 표시 없음): ' + P.UNSAFE_ACT.join(' · '), '- **불안전한 상태**: ' + P.UNSAFE_COND.join(' · '), '');
L.push('## 한눈에', '', '| 유형 | 위험성 (빈도×강도) | 시정 기한 | 한 일 추천 | 관련 기준 |', '|---|---|---|---|---|');
Object.keys(P.types).forEach(function (k) { var t = P.types[k];
  L.push('| ' + t.name + ' `' + k + '` | ' + t.risk.l + ' × ' + t.risk.s + ' = ' + gr(t) + ' | ' + t.urgency + ' | ' + t.acts.join(', ') + ' | ' + t.basis + ' |'); });
L.push('');
Object.keys(P.types).forEach(function (k) {
  var t = P.types[k];
  L.push('## ' + t.name + ' (`' + k + '`)', '');
  L.push('**AI 상황 설명 기본 문장** (영상 설명 AI 연결 전·실패 시)');
  t.summary.forEach(function (x) { L.push('- ' + x.replace('{n}', 'N')); });
  L.push('', '**위험성** 가능성(빈도) ' + t.risk.l + ' × 중대성(강도) ' + t.risk.s + '(' + SEV[t.risk.s] + ') = ' + gr(t) + ' — ' + t.risk.why);
  L.push('', '**불안전한 상태** ' + (t.cond.join(' · ') || '-') + '  ', '**불안전한 행동** ' + (t.act.join(' · ') || '-'));
  L.push('', '**관련 기준** ' + t.basis, '');
  L.push('**보고서 "대책" 칸에 들어가는 글**', '```', P.measuresText(k), '```');
  L.push('**일일 보고서** 특이사항 꼬리: ' + (t.daily.note || '-') + '  ', '익일 계획: ' + (t.daily.plan || '-').replace('{where}', '(구역 카메라)'), '');
});
fs.writeFileSync(path.join(__dirname, '../docs/08_유형별_문구표.md'), L.join('\n') + '\n');
console.log('docs/08_유형별_문구표.md written');
