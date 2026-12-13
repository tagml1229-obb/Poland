/* 폴란드 침공을 막아라 — 게임 엔진 (브라우저/서버 공용) */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.PolandEngine = factory();
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  // ───────────────────────── 기본 설정 ─────────────────────────
  const CONFIG = {
    startYear: 1933,
    finalYear: 1939,
    finalMonth: 9,
    start: { F: 3, L: 2, D: 6, H: 6 }, // H = 매파 의석 (총 11석)
    seats: 11,
    yearEndRise: 2,
    yearEndDepression: 1, // 시제품 조정값: 연도 전환마다 대공황 +1 (0이면 기획서 원안)
    finalThreshold: 6, // 이 값 미만이면 목표 달성
    ukCandidates: 7,
    usCandidates: 9,
    ukPick: 5,
    usPick: 7,
    germanDraw: 3,
    germanDraw1939: 2,
    ukPlaceMin: 4,
    ukPlaceMax: 5,
    finalYearSlots: 3,
  };

  const STAT_NAMES = { F: '파시즘 지지도', L: '군부 충성도', D: '미국 대공황', H: '매파', V: '비둘기파' };
  const STAT_SHORT = { F: '지지도', L: '충성도', D: '대공황', H: '매파', V: '비둘기파' };

  // ───────────────────────── 카드 데이터 ─────────────────────────
  // cond: [[stat, op, value], ...] 모두 충족해야 실행
  // eff: {F,L,D,H} 증감, center: n → 의석을 5:6 쪽으로 최대 n석 이동
  // alt: {cond, eff} 조건 충족 시 eff 대신 alt.eff
  // tag: 'domestic' = 자국 문제에 쓰는 카드
  const CARDS = [
    // ── 영국 일반 ──
    { id: 'uk_debt', nation: 'uk', type: 'normal', name: '전쟁채무 재협상', tag: 'domestic', eff: { D: -1, H: -1 }, flavor: '대서양 양쪽의 재정 숨통을 틔운다.' },
    { id: 'uk_question', nation: 'uk', type: 'normal', name: '대륙 정세에 관한 하원 질의', eff: { F: -1, H: 1 }, flavor: '독일의 행보가 하원 속기록에 남는다.' },
    { id: 'uk_bipartisan', nation: 'uk', type: 'normal', name: '초당파 협의', tag: 'domestic', center: 2, flavor: '양당 지도부가 같은 탁자에 앉는다.' },
    { id: 'uk_airforce', nation: 'uk', type: 'normal', name: '공군 증강 예산', cond: [['H', '>=', 6]], eff: { L: -2, H: 1 }, flavor: '독일 장군들이 영국 폭격기 숫자를 세기 시작한다.' },
    { id: 'uk_league', nation: 'uk', type: 'normal', name: '국제연맹 제재 결의', cond: [['H', '>=', 6]], eff: { F: -1, L: -1, H: 1 }, flavor: '제네바에서 집단안보가 숨을 쉰다.' },
    { id: 'uk_rally', nation: 'uk', type: 'normal', name: '평화 서약 연합 집회', tag: 'domestic', eff: { H: -2 }, flavor: '“다시는 전쟁은 없다.”' },
    { id: 'uk_contact', nation: 'uk', type: 'normal', name: '독일 온건파 비밀 접촉', cond: [['V', '>=', 5]], eff: { L: -1, H: -1 }, flavor: '베를린의 장교 몇 명이 런던의 신호를 기다린다.' },
    { id: 'uk_refugee', nation: 'uk', type: 'normal', name: '독일 망명자 수용', eff: { F: -1, H: -1 }, flavor: '망명자들의 증언이 신문 1면에 실린다.' },
    { id: 'uk_bbc', nation: 'uk', type: 'normal', name: 'BBC 독일어 방송', eff: { F: -1 }, flavor: '단파 라디오 너머로 다른 목소리가 들린다.' },
    { id: 'uk_staff', nation: 'uk', type: 'normal', name: '프랑스와 참모 회담', cond: [['H', '>=', 7]], eff: { L: -2, F: -1, H: 1 }, flavor: '양국 참모본부가 지도를 맞대어 본다.' },
    { id: 'uk_navy', nation: 'uk', type: 'normal', name: '본국 함대 시위', cond: [['H', '>=', 6]], eff: { L: -1, H: 1 }, alt: { cond: [['H', '>=', 8]], eff: { L: -2, H: 1 } }, flavor: '북해에 전함들의 연기가 피어오른다.' },
    { id: 'uk_joint', nation: 'uk', type: 'normal', name: '미국과 공동 성명', cond: [['D', '<=', 6]], eff: { F: -1, L: -1 }, flavor: '여력이 있는 미국만이 같은 목소리를 낼 수 있다.' },
    { id: 'uk_budget', nation: 'uk', type: 'normal', name: '긴축 예산 타협', tag: 'domestic', cond: [['H', '>=', 7]], eff: { H: -2, D: -1 }, flavor: '재무부가 군비와 복지 사이에서 줄을 긋는다.' },

    // ── 영국 핵심 ──
    { id: 'uk_c33_disarm', nation: 'uk', type: 'core', year: 1933, month: 3, name: '맥도널드 군축안', eff: { L: -2, H: -1 }, flavor: '제네바 군축회의에 영국안이 상정된다.' },
    { id: 'uk_c33_oxford', nation: 'uk', type: 'core', year: 1933, month: 11, name: '하원 국방 논쟁', tag: 'domestic', center: 3, eff: { F: -1 }, flavor: '독일의 연맹 탈퇴 이후 첫 국방 토론.' },
    { id: 'uk_c34_air', nation: 'uk', type: 'core', year: 1934, month: 7, name: '공군 확장 A안', cond: [['H', '>=', 5]], eff: { L: -2, F: -1, H: 1 }, flavor: '75개 비행대대 창설이 의결된다.' },
    { id: 'uk_c34_debt', nation: 'uk', type: 'core', year: 1934, month: 12, name: '대미 채무 동결 합의', tag: 'domestic', eff: { D: -2, H: -1 }, flavor: '런던과 워싱턴이 오래된 빚을 서랍에 넣는다.' },
    { id: 'uk_c35_stresa', nation: 'uk', type: 'core', year: 1935, month: 4, name: '스트레사 전선', eff: { F: -2, L: -2 }, flavor: '영국·프랑스·이탈리아가 독일 재무장에 함께 반대한다.' },
    { id: 'uk_c35_ballot', nation: 'uk', type: 'core', year: 1935, month: 6, name: '평화투표 결과 발표', tag: 'domestic', eff: { F: -2, H: -2 }, flavor: '천백만 명이 집단안보에 표를 던졌다.' },
    { id: 'uk_c36_white', nation: 'uk', type: 'core', year: 1936, month: 3, name: '국방 백서', cond: [['H', '>=', 6]], eff: { L: -3, H: 1 }, flavor: '재무장이 정부 공식 방침이 된다.' },
    { id: 'uk_c36_abdic', nation: 'uk', type: 'core', year: 1936, month: 12, name: '퇴위 위기 수습', tag: 'domestic', center: 3, flavor: '왕관의 위기가 의회를 하나로 묶는다.' },
    { id: 'uk_c37_cham', nation: 'uk', type: 'core', year: 1937, month: 5, name: '새 내각 출범', tag: 'domestic', center: 2, eff: { D: -1, F: -1 }, flavor: '신임 총리가 통상과 재무장을 함께 약속한다.' },
    { id: 'uk_c37_loan', nation: 'uk', type: 'core', year: 1937, month: 2, name: '국방차관법', cond: [['H', '>=', 6]], eff: { L: -2, F: -1, H: 1 }, flavor: '4억 파운드의 국방 차입이 승인된다.' },
    { id: 'uk_c38_eden', nation: 'uk', type: 'core', year: 1938, month: 2, name: '외무장관 사임 파문', eff: { H: 2, F: -1, L: -1 }, flavor: '유화정책에 대한 반발이 의회를 흔든다.' },
    { id: 'uk_c38_czech', nation: 'uk', type: 'core', year: 1938, month: 9, name: '체코슬로바키아 지지 각서', cond: [['H', '>=', 6]], eff: { L: -3, F: -1, H: 1 }, flavor: '베를린의 장군들이 쿠데타 계획을 다시 꺼낸다.' },
    { id: 'uk_c39_poland', nation: 'uk', type: 'core', year: 1939, month: 3, name: '폴란드 독립 보장', cond: [['H', '>=', 6]], eff: { L: -3, F: -1, H: 1 }, flavor: '영국이 처음으로 동유럽에 선을 긋는다.' },
    { id: 'uk_c39_draft', nation: 'uk', type: 'core', year: 1939, month: 4, name: '군사훈련법', cond: [['H', '>=', 5]], eff: { L: -2, F: -1, H: 1 }, flavor: '평시 징병이 도입된다.' },

    // ── 미국 일반 ──
    { id: 'us_works', nation: 'us', type: 'normal', name: '공공사업 발주', tag: 'domestic', eff: { D: -1 }, flavor: '댐과 다리, 그리고 일자리.' },
    { id: 'us_press', nation: 'us', type: 'normal', name: '유럽 주재 특파원 보도', eff: { F: -1 }, flavor: '베를린발 기사가 전 세계로 타전된다.' },
    { id: 'us_protest', nation: 'us', type: 'normal', name: '공동 항의각서 제안', cond: [['H', '>=', 6]], eff: { F: -1, L: -1 }, flavor: '런던이 강경할 때만 의미가 있다.' },
    { id: 'us_farm', nation: 'us', type: 'normal', name: '농업 조정 보조금', tag: 'domestic', cond: [['D', '>=', 5]], eff: { D: -2 }, flavor: '위기가 깊을수록 효과가 크다.' },
    { id: 'us_gold', nation: 'us', type: 'normal', name: '금 매입 정책', tag: 'domestic', eff: { D: -2, H: -1 }, flavor: '달러 가치가 내려가고 런던이 불평한다.' },
    { id: 'us_boycott', nation: 'us', type: 'normal', name: '독일 상품 불매 운동', cond: [['D', '<=', 7]], eff: { F: -2, D: 1 }, flavor: '매디슨 스퀘어 가든의 집회.' },
    { id: 'us_loan', nation: 'us', type: 'normal', name: '대영 차관 제공', cond: [['D', '<=', 5]], eff: { L: -1, H: 1, D: 1 }, flavor: '경제적 여력이 있어야 빌려줄 수 있다.' },
    { id: 'us_scientists', nation: 'us', type: 'normal', name: '망명 과학자 수용', eff: { F: -1 }, flavor: '프린스턴에 낯선 억양의 교수들이 도착한다.' },
    { id: 'us_fireside', nation: 'us', type: 'normal', name: '노변담화', tag: 'domestic', eff: { D: -1 }, alt: { cond: [['D', '>=', 7]], eff: { D: -2 } }, flavor: '대통령의 목소리가 거실로 들어온다.' },
    { id: 'us_navy', nation: 'us', type: 'normal', name: '해군 증강 법안', cond: [['D', '<=', 6]], eff: { L: -2, D: 1 }, flavor: '대서양 너머에서도 함대를 본다.' },
    { id: 'us_export', nation: 'us', type: 'normal', name: '대독 수출 통제', cond: [['D', '<=', 6]], eff: { F: -1, L: -1, D: 1 }, flavor: '석유와 고철의 선적이 멈춘다.' },
    { id: 'us_ccc', nation: 'us', type: 'normal', name: '민간 보전단 확대', tag: 'domestic', cond: [['D', '>=', 4]], eff: { D: -1 }, flavor: '젊은이들이 숲으로 간다.' },
    { id: 'us_delegation', nation: 'us', type: 'normal', name: '영국 의회 대표단 초청', center: 2, flavor: '워싱턴에서 양당 의원들이 같은 만찬에 앉는다.' },

    // ── 미국 핵심 ──
    { id: 'us_c33_bank', nation: 'us', type: 'core', year: 1933, month: 3, name: '은행 휴업령', tag: 'domestic', eff: { D: -3 }, flavor: '전국의 은행 문이 나흘간 닫힌다.' },
    { id: 'us_c33_london', nation: 'us', type: 'core', year: 1933, month: 6, name: '런던 세계경제회의', eff: { D: -1, F: -2 }, flavor: '세계 경제를 함께 살리자는 마지막 시도.' },
    { id: 'us_c34_rtaa', nation: 'us', type: 'core', year: 1934, month: 6, name: '상호무역협정법', eff: { D: -2, F: -1 }, flavor: '관세 장벽이 낮아진다.' },
    { id: 'us_c34_sec', nation: 'us', type: 'core', year: 1934, month: 9, name: '증권거래위원회 출범', tag: 'domestic', eff: { D: -2 }, flavor: '월스트리트에 감시인이 생긴다.' },
    { id: 'us_c35_ss', nation: 'us', type: 'core', year: 1935, month: 8, name: '사회보장법', tag: 'domestic', eff: { D: -3 }, flavor: '노령연금과 실업보험이 시작된다.' },
    { id: 'us_c35_olymp', nation: 'us', type: 'core', year: 1935, month: 12, name: '베를린 올림픽 보이콧 표결', cond: [['D', '<=', 7]], eff: { F: -2, L: -1 }, flavor: '아마추어 체육연맹이 표결에 들어간다.' },
    { id: 'us_c36_reelect', nation: 'us', type: 'core', year: 1936, month: 11, name: '대통령 재선', eff: { D: -1, F: -1, L: -1 }, flavor: '압도적 승리가 뉴딜에 힘을 싣는다.' },
    { id: 'us_c36_housing', nation: 'us', type: 'core', year: 1936, month: 5, name: '농촌 전력화법', tag: 'domestic', eff: { D: -2 }, flavor: '시골 마을에 전깃불이 들어온다.' },
    { id: 'us_c37_quar', nation: 'us', type: 'core', year: 1937, month: 10, name: '격리 연설', cond: [['D', '<=', 7]], eff: { F: -2, L: -2, D: 1 }, flavor: '“침략이라는 전염병은 격리해야 한다.”' },
    { id: 'us_c37_wagner', nation: 'us', type: 'core', year: 1937, month: 4, name: '와그너법 합헌 판결', tag: 'domestic', eff: { D: -2 }, flavor: '대법원이 뉴딜의 편에 선다.' },
    { id: 'us_c38_evian', nation: 'us', type: 'core', year: 1938, month: 7, name: '에비앙 회의', eff: { F: -2, H: 1 }, flavor: '32개국이 난민 문제를 논의한다.' },
    { id: 'us_c38_spend', nation: 'us', type: 'core', year: 1938, month: 4, name: '경기 부양 지출 법안', tag: 'domestic', eff: { D: -3 }, flavor: '경기 후퇴에 맞서 다시 돈을 푼다.' },
    { id: 'us_c39_letter', nation: 'us', type: 'core', year: 1939, month: 4, name: '평화 호소 서한', eff: { F: -1, L: -2 }, flavor: '31개국을 공격하지 않겠다고 약속하라.' },
    { id: 'us_c39_neutral', nation: 'us', type: 'core', year: 1939, month: 7, name: '중립법 개정안', cond: [['D', '<=', 6]], eff: { L: -2, F: -1, D: 1 }, flavor: '현금 구매·자국 운송 조항이 논의된다.' },

    // ── 독일 ──
    { id: 'de_33_fire', nation: 'de', year: 1933, month: 2, name: '국회의사당 화재 긴급명령', eff: { F: 2, L: 1 } },
    { id: 'de_33_enabling', nation: 'de', year: 1933, month: 3, name: '수권법 표결', eff: { F: 2, L: 1 } },
    { id: 'de_33_onepartty', nation: 'de', year: 1933, month: 7, name: '나치 일당체제 확립', eff: { F: 2 }, alt: { cond: [['H', '>=', 7]], eff: { F: 1, H: 1 } } },
    { id: 'de_33_league', nation: 'de', year: 1933, month: 10, name: '국제연맹 탈퇴', eff: { F: 2 }, alt: { cond: [['H', '>=', 6]], eff: { F: 1, H: 1 } } },
    { id: 'de_34_poland', nation: 'de', year: 1934, month: 1, name: '독일·폴란드 불가침 선언', eff: { F: 1, L: 1, H: -1 } },
    { id: 'de_34_knives', nation: 'de', year: 1934, month: 6, name: '장검의 밤', eff: { L: 3 } },
    { id: 'de_34_vienna', nation: 'de', year: 1934, month: 7, name: '빈 쿠데타', eff: { F: 1, H: 1 }, alt: { cond: [['H', '>=', 6]], eff: { L: -1, H: 1 } } },
    { id: 'de_34_oath', nation: 'de', year: 1934, month: 8, name: '총통 개인에 대한 충성 선서', eff: { L: 3 } },
    { id: 'de_35_saar', nation: 'de', year: 1935, month: 1, name: '자르 주민투표', eff: { F: 3 } },
    { id: 'de_35_draft', nation: 'de', year: 1935, month: 3, name: '징병제 부활 선언', eff: { L: 2, H: 1 } },
    { id: 'de_35_speech', nation: 'de', year: 1935, month: 5, name: '히틀러의 “평화 연설”', eff: { F: 1, H: -2 } },
    { id: 'de_35_nuremberg', nation: 'de', year: 1935, month: 9, name: '뉘른베르크법', eff: { F: 2 } },
    { id: 'de_36_rhine', nation: 'de', year: 1936, month: 3, name: '라인란트 재무장', eff: { F: 2, L: 1 }, alt: { cond: [['H', '>=', 7]], eff: { F: 1, L: -2, H: 1 } } },
    { id: 'de_36_olympics', nation: 'de', year: 1936, month: 8, name: '베를린 올림픽', eff: { F: 2, H: -1 } },
    { id: 'de_36_axis', nation: 'de', year: 1936, month: 10, name: '독일·이탈리아 협력 협정', eff: { F: 1, L: 1 } },
    { id: 'de_36_comintern', nation: 'de', year: 1936, month: 11, name: '독일·일본 방공협정', eff: { F: 1, L: 1 } },
    { id: 'de_37_enabling', nation: 'de', year: 1937, month: 1, name: '수권법 연장', eff: { F: 2 } },
    { id: 'de_37_guernica', nation: 'de', year: 1937, month: 4, name: '게르니카 폭격', eff: { L: 1, H: 1 } },
    { id: 'de_37_degenerate', nation: 'de', year: 1937, month: 7, name: '‘퇴폐 미술’ 전시회', eff: { F: 2 } },
    { id: 'de_37_hossbach', nation: 'de', year: 1937, month: 11, name: '호스바흐 회의', eff: { L: 2 }, alt: { cond: [['H', '>=', 7]], eff: { L: -1 } } },
    { id: 'de_38_command', nation: 'de', year: 1938, month: 2, name: '군 지휘부 개편', eff: { L: 3 } },
    { id: 'de_38_anschluss', nation: 'de', year: 1938, month: 3, name: '오스트리아 합병', eff: { F: 2, H: 1 }, alt: { cond: [['H', '>=', 7]], eff: { F: 1, L: -1, H: 1 } } },
    { id: 'de_38_sudeten', nation: 'de', year: 1938, month: 9, name: '주데텐 위기', eff: { F: 2, L: 1 }, alt: { cond: [['H', '>=', 7]], eff: { L: -2, H: 1 } } },
    { id: 'de_38_kristall', nation: 'de', year: 1938, month: 11, name: '수정의 밤', eff: { F: 2, H: 1 } },
    { id: 'de_39_prague', nation: 'de', year: 1939, month: 3, name: '프라하 점령', eff: { F: 2, H: 2 } },
    { id: 'de_39_pactbreak', nation: 'de', year: 1939, month: 4, name: '대폴란드 불가침조약 파기', eff: { L: 2, H: 1 } },
    { id: 'de_39_steel', nation: 'de', year: 1939, month: 5, name: '강철조약', eff: { L: 2 } },
    { id: 'de_39_molotov', nation: 'de', year: 1939, month: 8, name: '독소 불가침조약', eff: { F: 2, L: 1 } },
    { id: 'de_39_invasion', nation: 'de', year: 1939, month: 9, name: '폴란드 침공 명령', final: true, fixed: true },
  ];

  const CARD = {};
  CARDS.forEach((c) => { CARD[c.id] = c; if (c.nation === 'de') c.type = 'german'; });

  // ───────────────────────── 텍스트 ─────────────────────────
  const OPS = { '>=': '≥', '<=': '≤', '>': '>', '<': '<', '==': '=' };
  function condText(cond) {
    if (!cond || !cond.length) return '';
    return cond.map(([s, op, v]) => `${STAT_SHORT[s]} ${OPS[op]} ${v}`).join(', ');
  }
  function effText(eff, center) {
    const parts = [];
    if (eff) {
      ['F', 'L', 'D', 'H'].forEach((k) => {
        if (eff[k]) {
          const v = eff[k];
          if (k === 'H') parts.push(v > 0 ? `매파 +${v}석` : `비둘기파 +${-v}석`);
          else parts.push(`${STAT_SHORT[k]} ${v > 0 ? '+' : ''}${v}`);
        }
      });
    }
    if (center) parts.push(`의석 균형 쪽으로 최대 ${center}석`);
    return parts.join(', ') || '효과 없음';
  }
  function cardText(card) {
    const t = { cond: condText(card.cond), eff: effText(card.eff, card.center) };
    if (card.alt) t.alt = `${condText(card.alt.cond)}이면 대신: ${effText(card.alt.eff, card.alt.center)}`;
    if (card.final) t.eff = '최종 판정';
    return t;
  }

  // ───────────────────────── 난수 ─────────────────────────
  function rand(state) {
    // mulberry32
    let t = (state.rng = (state.rng + 0x6d2b79f5) >>> 0);
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  }
  function shuffle(state, arr) {
    const a = arr.slice();
    for (let i = a.length - 1; i > 0; i--) {
      const j = Math.floor(rand(state) * (i + 1));
      [a[i], a[j]] = [a[j], a[i]];
    }
    return a;
  }

  // ───────────────────────── 상태 ─────────────────────────
  function getStat(stats, k) { return k === 'V' ? CONFIG.seats - stats.H : stats[k]; }
  function check(stats, cond) {
    if (!cond) return true;
    return cond.every(([s, op, v]) => {
      const x = getStat(stats, s);
      switch (op) {
        case '>=': return x >= v; case '<=': return x <= v;
        case '>': return x > v; case '<': return x < v; case '==': return x === v;
      }
      return false;
    });
  }
  function clamp(v, lo, hi) { return Math.max(lo, Math.min(hi, v)); }

  function monthsInYear(year) { return year === CONFIG.finalYear ? CONFIG.finalMonth : 12; }

  function createGame(seed) {
    const state = {
      v: 1,
      rng: (seed >>> 0) || ((Math.random() * 2 ** 32) >>> 0),
      year: CONFIG.startYear,
      phase: 'select',
      stats: Object.assign({}, CONFIG.start),
      calendar: [],
      candidates: { uk: [], us: [] },
      selected: { uk: null, us: null },
      placed: { uk: false, us: false },
      resolveMonth: 0,
      log: [],
      history: [],
      yearRecord: null,
      outcome: null,
      seq: 0,
    };
    setupYear(state);
    return state;
  }

  function addLog(state, text, kind) {
    state.log.push({ year: state.year, text, kind: kind || 'info' });
    if (state.log.length > 400) state.log.splice(0, state.log.length - 400);
  }

  function setupYear(state) {
    const y = state.year;
    const n = monthsInYear(y);
    state.calendar = [];
    for (let m = 1; m <= n; m++) state.calendar.push({ month: m, card: null, owner: null, revealed: false, result: null });

    // 1. 독일 사건
    const deck = CARDS.filter((c) => c.nation === 'de' && c.year === y);
    let drawn;
    if (y === CONFIG.finalYear) {
      const fixed = deck.filter((c) => c.fixed);
      const rest = shuffle(state, deck.filter((c) => !c.fixed)).slice(0, CONFIG.germanDraw1939);
      drawn = rest.concat(fixed);
    } else {
      drawn = shuffle(state, deck).slice(0, CONFIG.germanDraw);
    }
    drawn.forEach((c) => {
      const slot = state.calendar[c.month - 1];
      slot.card = c.id; slot.owner = 'de'; slot.revealed = true;
    });
    drawn.sort((a, b) => a.month - b.month);
    addLog(state, `${y}년 독일 사건: ${drawn.map((c) => `${c.month}월 ${c.name}`).join(' / ')}`, 'de');

    // 2. 후보 공개
    state.candidates.uk = drawCandidates(state, 'uk', y, CONFIG.ukCandidates);
    state.candidates.us = drawCandidates(state, 'us', y, CONFIG.usCandidates);
    state.selected = { uk: null, us: null };
    state.placed = { uk: false, us: false };
    state.resolveMonth = 0;
    state.yearRecord = { year: y, blocked: { uk: 0, us: 0 }, domestic: { uk: 0, us: 0 }, unplaced: { uk: [], us: [] } };
    state.phase = 'select';
  }

  function drawCandidates(state, nation, year, size) {
    const cores = CARDS.filter((c) => c.nation === nation && c.type === 'core' && c.year === year);
    const normals = shuffle(state, CARDS.filter((c) => c.nation === nation && c.type === 'normal'));
    const ids = cores.map((c) => c.id).concat(normals.slice(0, Math.max(0, size - cores.length)).map((c) => c.id));
    return ids;
  }

  // ───────────────────────── 배치 규칙 ─────────────────────────
  function emptyMonths(state) { return state.calendar.filter((s) => !s.card).map((s) => s.month); }

  function canPlaceOn(state, cardId, month) {
    const slot = state.calendar[month - 1];
    if (!slot || slot.card) return false;
    const c = CARD[cardId];
    if (c.type === 'core') return c.month === month;
    return true;
  }

  // 손패로 채울 수 있는 최대 칸 수 (일반 카드는 어디에나, 핵심은 지정 월만)
  function maxPlaceable(state, hand) {
    const empty = new Set(emptyMonths(state));
    const coreMonths = new Set();
    let normals = 0;
    hand.forEach((id) => {
      const c = CARD[id];
      if (c.type === 'core') { if (empty.has(c.month)) coreMonths.add(c.month); }
      else normals++;
    });
    return Math.min(empty.size, coreMonths.size + normals);
  }

  function placeRange(state, role) {
    const hand = state.selected[role] || [];
    const max = maxPlaceable(state, hand);
    const isFinal = state.year === CONFIG.finalYear;
    if (role === 'uk') {
      if (isFinal) { const k = Math.min(CONFIG.finalYearSlots, max); return [k, k]; }
      return [Math.min(CONFIG.ukPlaceMin, max), Math.min(CONFIG.ukPlaceMax, max)];
    }
    const empties = emptyMonths(state).length;
    const cap = isFinal ? Math.min(CONFIG.finalYearSlots, empties) : empties;
    const k = Math.min(cap, max);
    return [k, k];
  }

  // ───────────────────────── 해결 ─────────────────────────
  function applyCard(state, card) {
    let eff = card.eff, center = card.center, usedAlt = false;
    if (card.alt && check(state.stats, card.alt.cond)) { eff = card.alt.eff; center = card.alt.center; usedAlt = true; }
    const before = Object.assign({}, state.stats);
    const s = state.stats;
    if (eff) {
      ['F', 'L', 'D'].forEach((k) => { if (eff[k]) s[k] = clamp(s[k] + eff[k], 0, 10); });
      if (eff.H) s.H = clamp(s.H + eff.H, 0, CONFIG.seats);
    }
    if (center) {
      for (let i = 0; i < center; i++) {
        if (s.H > 6) s.H--; else if (s.H < 5) s.H++;
      }
    }
    return { before, after: Object.assign({}, s), usedAlt };
  }

  function diffText(before, after) {
    const parts = [];
    ['F', 'L', 'D'].forEach((k) => {
      const d = after[k] - before[k];
      if (d) parts.push(`${STAT_SHORT[k]} ${before[k]}→${after[k]}`);
    });
    if (after.H !== before.H) parts.push(`의석 매${before.H}:비${11 - before.H}→매${after.H}:비${11 - after.H}`);
    return parts.join(', ') || '변화 없음';
  }

  function instantLoss(state) {
    const s = state.stats;
    if (s.F >= 10) return '파시즘 지지도가 10에 도달했다. 독일 국민이 히틀러를 전폭적으로 지지한다.';
    if (s.L >= 10) return '군부 충성도가 10에 도달했다. 국방군이 총통의 도구가 되었다.';
    if (s.D >= 10) return '미국 대공황이 10에 도달했다. 미국은 유럽에서 손을 뗀다.';
    if (s.H >= CONFIG.seats) return '매파가 의회를 독점했다. 영국 정국이 마비된다.';
    if (s.H <= 0) return '비둘기파가 의회를 독점했다. 영국 정국이 마비된다.';
    return null;
  }

  function endGame(state, result, reason) {
    state.phase = 'gameOver';
    state.outcome = { result, reason, year: state.year, month: state.resolveMonth, stats: Object.assign({}, state.stats) };
    addLog(state, `게임 종료 — ${{ win: '승리', draw: '무승부', lose: '패배' }[result]}: ${reason}`, result);
  }

  function resolveStep(state) {
    if (state.phase !== 'resolve') return;
    const m = state.resolveMonth + 1;
    const slot = state.calendar[m - 1];
    state.resolveMonth = m;
    if (slot && slot.card) {
      const card = CARD[slot.card];
      slot.revealed = true;
      const who = { uk: '영국', us: '미국', de: '독일' }[slot.owner];
      if (card.final) {
        slot.result = { ok: true, text: '최종 판정' };
        finalJudgement(state);
        return;
      }
      if (check(state.stats, card.cond)) {
        const r = applyCard(state, card);
        slot.result = { ok: true, alt: r.usedAlt, text: diffText(r.before, r.after) };
        addLog(state, `${m}월 [${who}] ${card.name} — 실행${r.usedAlt ? '(조건 효과)' : ''}: ${slot.result.text}`, slot.owner);
      } else {
        slot.result = { ok: false, text: `조건 불충족 (${condText(card.cond)})` };
        addLog(state, `${m}월 [${who}] ${card.name} — 건너뜀: ${slot.result.text}`, 'skip');
      }
      const loss = instantLoss(state);
      if (loss) { endGame(state, 'lose', loss); return; }
    } else if (slot) {
      slot.result = { ok: null, text: '빈 달' };
    }
    if (m >= state.calendar.length) yearEnd(state);
  }

  function yearEnd(state) {
    const rec = state.yearRecord;
    const before = Object.assign({}, state.stats);
    state.stats.F = clamp(state.stats.F + CONFIG.yearEndRise, 0, 10);
    state.stats.L = clamp(state.stats.L + CONFIG.yearEndRise, 0, 10);
    state.stats.D = clamp(state.stats.D + CONFIG.yearEndDepression, 0, 10);
    addLog(state, `${state.year}년 말 연도 전환: ${diffText(before, state.stats)}`, 'de');
    Object.assign(rec, { F: state.stats.F, L: state.stats.L, D: state.stats.D, H: state.stats.H });
    state.history.push(rec);
    const loss = instantLoss(state);
    if (loss) { endGame(state, 'lose', `연도 전환 — ${loss}`); return; }
    state.phase = 'yearEnd';
  }

  function finalJudgement(state) {
    const s = state.stats, t = CONFIG.finalThreshold;
    const rec = state.yearRecord;
    Object.assign(rec, { F: s.F, L: s.L, D: s.D, H: s.H });
    state.history.push(rec);
    const ok = (s.F < t ? 1 : 0) + (s.L < t ? 1 : 0);
    if (ok === 2) endGame(state, 'win', '폴란드 침공 명령이 내려졌지만 국민도 군부도 따르지 않는다. 침공은 저지되었다.');
    else if (ok === 1) endGame(state, 'draw', '독일의 기반 한쪽만 흔들렸다. 침공은 미뤄졌지만 위기는 끝나지 않았다.');
    else endGame(state, 'lose', '1939년 9월 1일, 독일군이 국경을 넘는다.');
  }

  // ───────────────────────── 행동 ─────────────────────────
  function act(state, role, action) {
    const roles = role === 'both' ? ['uk', 'us'] : [role];
    const actor = action.role || (role === 'both' ? null : role);
    if (actor && !roles.includes(actor)) return err('권한이 없습니다.');
    switch (action.type) {
      case 'select': {
        if (state.phase !== 'select') return err('지금은 카드 선택 단계가 아닙니다.');
        if (!actor) return err('역할을 지정하세요.');
        const need = actor === 'uk' ? CONFIG.ukPick : CONFIG.usPick;
        const ids = Array.from(new Set(action.cards || []));
        if (ids.length !== need) return err(`${need}장을 골라야 합니다.`);
        if (!ids.every((id) => state.candidates[actor].includes(id))) return err('후보에 없는 카드입니다.');
        state.selected[actor] = ids;
        addLog(state, `${actor === 'uk' ? '영국' : '미국'}이 손패 선택을 마쳤다.`);
        if (state.selected.uk && state.selected.us) state.phase = 'ukPlace';
        break;
      }
      case 'unselect': {
        if (state.phase !== 'select' || !actor) return err('되돌릴 수 없습니다.');
        state.selected[actor] = null;
        break;
      }
      case 'place': {
        const ph = actor === 'uk' ? 'ukPlace' : 'usPlace';
        if (state.phase !== ph) return err('지금은 배치할 차례가 아닙니다.');
        const placements = action.placements || {};
        const hand = state.selected[actor];
        const entries = Object.entries(placements).map(([m, id]) => [Number(m), id]);
        const used = new Set();
        for (const [m, id] of entries) {
          if (!hand.includes(id)) return err('손패에 없는 카드입니다.');
          if (used.has(id)) return err('같은 카드를 두 번 놓을 수 없습니다.');
          used.add(id);
          if (!canPlaceOn(state, id, m)) return err(`${CARD[id].name}은(는) ${m}월에 놓을 수 없습니다.`);
        }
        const [lo, hi] = placeRange(state, actor);
        if (entries.length < lo || entries.length > hi) return err(lo === hi ? `${lo}장을 놓아야 합니다.` : `${lo}~${hi}장을 놓아야 합니다.`);
        // 막힌 핵심 사건 기록
        const rec = state.yearRecord;
        hand.forEach((id) => {
          const c = CARD[id];
          if (!used.has(id)) {
            rec.unplaced[actor].push(id);
            if (c.type === 'core' && state.calendar[c.month - 1] && state.calendar[c.month - 1].card) rec.blocked[actor]++;
          } else if (c.tag === 'domestic') rec.domestic[actor]++;
        });
        entries.forEach(([m, id]) => {
          const slot = state.calendar[m - 1];
          slot.card = id; slot.owner = actor; slot.revealed = false;
        });
        state.placed[actor] = true;
        addLog(state, `${actor === 'uk' ? '영국' : '미국'}이 ${entries.length}장을 뒷면으로 배치했다.`);
        state.phase = actor === 'uk' ? 'usPlace' : 'resolve';
        if (state.phase === 'resolve') addLog(state, `${state.year}년 월별 해결을 시작한다.`);
        break;
      }
      case 'step': {
        if (state.phase !== 'resolve') return err('해결 단계가 아닙니다.');
        resolveStep(state);
        break;
      }
      case 'resolveAll': {
        if (state.phase !== 'resolve') return err('해결 단계가 아닙니다.');
        while (state.phase === 'resolve') resolveStep(state);
        break;
      }
      case 'nextYear': {
        if (state.phase !== 'yearEnd') return err('아직 연도가 끝나지 않았습니다.');
        state.year++;
        setupYear(state);
        break;
      }
      default: return err('알 수 없는 행동');
    }
    state.seq++;
    return { ok: true };
  }
  function err(msg) { return { ok: false, error: msg }; }

  // ───────────────────────── 시점별 보기 ─────────────────────────
  function view(state, role) {
    const full = role === 'both' || state.phase === 'gameOver' || state.phase === 'yearEnd';
    const v = JSON.parse(JSON.stringify(state));
    delete v.rng;
    v.role = role;
    if (!full) {
      const other = role === 'uk' ? 'us' : role === 'us' ? 'uk' : null;
      if (other) {
        v.selected[other] = state.selected[other] ? state.selected[other].length : null;
        v.yearRecord = null;
      } else {
        v.selected = { uk: state.selected.uk ? state.selected.uk.length : null, us: state.selected.us ? state.selected.us.length : null };
      }
      v.calendar.forEach((s) => {
        if (s.card && !s.revealed && s.owner !== role) s.card = null, s.hidden = true;
      });
    }
    if (state.phase === 'ukPlace' || state.phase === 'usPlace') {
      const r = state.phase === 'ukPlace' ? 'uk' : 'us';
      v.placeRange = placeRange(state, r);
    }
    return v;
  }

  return { CONFIG, CARDS, CARD, STAT_NAMES, STAT_SHORT, cardText, condText, effText, createGame, act, view, placeRange, canPlaceOn, maxPlaceable, check, monthsInYear };
});
