/* 폴란드 침공을 막아라 — 클라이언트 */
(function () {
  'use strict';
  const E = window.PolandEngine;
  const C = E.CONFIG;
  const app = document.getElementById('app');
  const NAT = { uk: '영국', us: '미국', de: '독일' };
  const SOLO_KEY = 'poland_solo_v1';
  const ROOM_KEY = 'poland_room_v1';
  const SOLO_ONLY = !!window.POLAND_SOLO_ONLY || location.protocol === 'file:';
  const store = {
    get(k) { try { return localStorage.getItem(k); } catch (e) { return null; } },
    set(k, v) { try { localStorage.setItem(k, v); } catch (e) { /* 저장 불가 환경 */ } },
  };
  let armed = null; // 두 번 눌러 확인
  function confirmTwice(key, msg) {
    if (armed === key) { armed = null; return true; }
    armed = key; toast(msg + ' 한 번 더 누르면 실행됩니다.');
    setTimeout(() => { if (armed === key) armed = null; }, 3000);
    return false;
  }

  let mode = null; // 'solo' | 'online'
  let view = null;
  let soloState = null;
  let ws = null, wsWanted = false;
  let online = { code: null, role: null, presence: { uk: false, us: false } };
  let ui = freshUI();
  let lastKey = '';
  let hideModal = false;

  function freshUI() { return { sel: { uk: new Set(), us: new Set() }, place: { uk: {}, us: {} }, picking: null }; }
  const esc = (s) => String(s).replace(/[&<>"']/g, (ch) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[ch]));

  function toast(msg) {
    const t = document.getElementById('toast');
    t.textContent = msg; t.hidden = false;
    clearTimeout(toast._t); toast._t = setTimeout(() => { t.hidden = true; }, 2600);
  }

  // ───────────── 모드 ─────────────
  function startSolo(resume) {
    mode = 'solo';
    soloState = null;
    if (resume) { try { soloState = JSON.parse(store.get(SOLO_KEY)); } catch (e) { soloState = null; } }
    if (!soloState) soloState = E.createGame((Math.random() * 2 ** 31) >>> 0);
    ui = freshUI(); lastKey = ''; hideModal = false;
    refreshSolo();
  }
  function refreshSolo() {
    store.set(SOLO_KEY, JSON.stringify(soloState));
    setView(E.view(soloState, 'both'));
  }

  function wsURL() { return (location.protocol === 'https:' ? 'wss://' : 'ws://') + location.host + '/ws'; }
  function connect(first) {
    wsWanted = true;
    ws = new WebSocket(wsURL());
    ws.onopen = () => ws.send(JSON.stringify(first));
    ws.onmessage = (ev) => {
      const m = JSON.parse(ev.data);
      if (m.t === 'joined') {
        mode = 'online';
        online.code = m.code; online.role = m.role;
        store.set(ROOM_KEY, JSON.stringify({ code: m.code, token: m.token, role: m.role }));
        if (location.hash !== '#' + m.code) history.replaceState(null, '', '#' + m.code);
      } else if (m.t === 'state') {
        online.presence = m.presence; online.role = m.role; online.code = m.code;
        setView(m.view);
      } else if (m.t === 'error') {
        toast(m.error);
        if (mode !== 'online') renderLobby();
      }
    };
    ws.onclose = () => {
      if (!wsWanted) return;
      if (mode === 'online') {
        toast('서버 연결이 끊겼습니다. 다시 연결하는 중…');
        setTimeout(() => {
          const saved = savedRoom();
          if (wsWanted && saved) connect({ t: 'join', code: saved.code, token: saved.token });
        }, 2000);
      } else {
        toast('서버에 연결할 수 없습니다.');
      }
    };
  }
  function savedRoom() { try { return JSON.parse(store.get(ROOM_KEY)); } catch (e) { return null; } }
  function leave() {
    wsWanted = false;
    if (ws) { try { ws.close(); } catch (e) { /* noop */ } }
    ws = null; mode = null; view = null;
    history.replaceState(null, '', location.pathname);
    renderLobby();
  }

  function myRole() { return mode === 'solo' ? 'both' : online.role; }
  function doAct(action) {
    if (mode === 'solo') {
      const r = E.act(soloState, 'both', action);
      if (!r.ok) toast(r.error);
      refreshSolo();
    } else if (ws && ws.readyState === 1) {
      ws.send(JSON.stringify({ t: 'act', action }));
    } else toast('서버와 연결되어 있지 않습니다.');
  }

  function setView(v) {
    const key = `${v.year}-${v.phase}`;
    if (key !== lastKey) {
      const prevYear = lastKey.split('-')[0];
      ui.place = { uk: {}, us: {} }; ui.picking = null;
      if (String(v.year) !== prevYear || v.phase !== 'select') {
        if (v.phase !== 'select') ui.sel = { uk: new Set(), us: new Set() };
      }
      if (String(v.year) !== prevYear) ui.sel = { uk: new Set(), us: new Set() };
      hideModal = false;
      lastKey = key;
    }
    view = v;
    renderGame();
  }

  // ───────────── 로비 ─────────────
  function renderLobby() {
    const hasSolo = !!store.get(SOLO_KEY);
    const saved = savedRoom();
    const canOnline = !SOLO_ONLY;
    const hashCode = (location.hash || '').replace('#', '').toUpperCase();
    app.innerHTML = `
    <div class="lobby">
      <header>
        <h1>폴란드 침공을 막아라</h1>
        <div class="sub serif">2인 협동 보드게임 · 1933–1939 · 시제품</div>
      </header>
      <div class="intro">
        <p>1933년, 히틀러가 독일 총리에 임명된다. 영국과 미국은 해마다 같은 달력을 펼치고 각자 사건을 배치한다.
        상대가 고를 수 있었던 카드는 알지만, 어떤 카드를 골랐는지는 1월부터 차례로 공개해야 비로소 드러난다.</p>
        <p><b>목표</b> — 1939년 9월 폴란드 침공 명령이 내려질 때 독일의 <b>파시즘 지지도</b>와 <b>군부 충성도</b>가 모두 ${C.finalThreshold} 미만이면 공동 승리.</p>
      </div>
      <div class="modes">
        <div class="mode">
          <h3>혼자 테스트</h3>
          <p>한 사람이 영국과 미국을 모두 맡습니다. 숨겨진 정보 없이 규칙과 밸런스를 확인하는 용도입니다. 서버 없이도 동작합니다.</p>
          <div class="row">
            <button class="primary" data-a="solo-new">새 게임</button>
            ${hasSolo ? '<button data-a="solo-resume">이어하기</button>' : ''}
          </div>
        </div>
        ${canOnline ? '' : `<div class="mode"><h3>멀티플레이</h3><p>이 페이지는 혼자 테스트 전용입니다. 두 사람이 함께 하려면 서버(Render)에 배포한 주소로 접속하세요.</p></div>`}
        ${!canOnline ? '' : `<div class="mode">
          <h3>방 만들기</h3>
          <p>내 역할을 고르고 방을 만든 뒤, 방 코드나 초대 링크를 상대에게 보내세요.</p>
          <div class="row">
            <button class="uk" data-a="create" data-role="uk" ${canOnline ? '' : 'disabled'}>영국으로 만들기</button>
            <button class="us" data-a="create" data-role="us" ${canOnline ? '' : 'disabled'}>미국으로 만들기</button>
          </div>
        </div>
        <div class="mode">
          <h3>방 참가</h3>
          <p>받은 방 코드를 입력하세요. 남은 역할로 자동 배정됩니다.</p>
          <div class="row">
            <input type="text" id="code" maxlength="5" placeholder="코드" value="${esc(hashCode)}">
            <button class="primary" data-a="join" ${canOnline ? '' : 'disabled'}>참가</button>
          </div>
          ${saved ? `<div class="row"><button class="ghost" data-a="rejoin">이전 방 ${esc(saved.code)} (${NAT[saved.role] || ''}) 재접속</button></div>` : ''}
        </div>`}
      </div>
      ${rulesHTML()}
    </div>`;
    app.onclick = (ev) => {
      const b = ev.target.closest('[data-a]'); if (!b) return;
      const a = b.dataset.a;
      if (a === 'solo-new') startSolo(false);
      else if (a === 'solo-resume') startSolo(true);
      else if (a === 'create') connect({ t: 'create', role: b.dataset.role });
      else if (a === 'join') {
        const code = document.getElementById('code').value.trim().toUpperCase();
        if (!code) return toast('방 코드를 입력하세요.');
        const s = savedRoom();
        connect({ t: 'join', code, token: s && s.code === code ? s.token : undefined });
      } else if (a === 'rejoin') { const s = savedRoom(); connect({ t: 'join', code: s.code, token: s.token }); }
    };
  }

  function rulesHTML() {
    return `
    <details class="rules">
      <summary>규칙 요약</summary>
      <ol>
        <li><b>독일 사건</b> — 해당 연도 독일 덱 4장 중 ${C.germanDraw}장이 지정 월에 앞면으로 놓입니다. (1939년은 9월 ‘폴란드 침공 명령’ 고정 + 1~8월 중 ${C.germanDraw1939}장)</li>
        <li><b>후보 공개</b> — 영국 후보 ${C.ukCandidates}장, 미국 후보 ${C.usCandidates}장이 두 사람 모두에게 공개됩니다. 그해의 핵심 사건은 항상 후보에 포함됩니다.</li>
        <li><b>비공개 선택</b> — 영국은 ${C.ukPick}장, 미국은 ${C.usPick}장을 고릅니다. 상대가 무엇을 골랐는지는 볼 수 없습니다.</li>
        <li><b>영국 배치</b> — 빈 달 ${C.ukPlaceMin}~${C.ukPlaceMax}곳에 한 장씩 뒷면으로 놓습니다.</li>
        <li><b>미국 배치</b> — 남은 칸을 모두 채웁니다. 일반 사건은 어디에나, <b>핵심 사건은 지정 월에만</b> 놓을 수 있습니다. 합법적으로 놓을 카드가 모자라면 놓을 수 있는 만큼만 놓습니다.</li>
        <li><b>월별 해결</b> — 1월부터 차례로 공개합니다. 그 순간의 수치가 조건을 충족하면 실행, 아니면 건너뜁니다.</li>
        <li><b>연도 전환</b> — 12월이 끝나면 지지도와 충성도가 각각 +${C.yearEndRise}${C.yearEndDepression ? `, 미국 대공황 +${C.yearEndDepression}` : ''}. 1939년은 9월에 최종 판정합니다.</li>
      </ol>
      <ul>
        <li><b>즉시 패배</b>: 지지도·충성도·대공황 중 하나가 10, 또는 영국 의회 11석을 한 파가 독점.</li>
        <li><b>최종 판정</b>: 지지도와 충성도가 모두 ${C.finalThreshold} 미만이면 승리, 하나만이면 무승부, 둘 다 ${C.finalThreshold} 이상이면 패배.</li>
        <li>‘의석 균형 쪽으로’ 효과는 매파를 5~6석 범위로 되돌립니다.</li>
        <li>선택과 배치 중에는 상의하거나 신호를 주고받을 수 없습니다.</li>
      </ul>
    </details>`;
  }

  // ───────────── 카드 ─────────────
  function cardHTML(id, o) {
    o = o || {};
    const c = E.CARD[id];
    if (!c) return '';
    const t = E.cardText(c);
    const st = o.stats;
    let kind;
    if (c.nation === 'de') kind = `${c.month}월 지정`;
    else if (c.type === 'core') kind = `<span class="core">핵심 · ${c.month}월</span>`;
    else kind = '일반';
    const dom = c.tag === 'domestic' ? ' · 국내' : '';
    let condLine = '';
    if (c.cond) {
      const cls = st ? (E.check(st, c.cond) ? 'cond-ok' : 'cond-no') : '';
      condLine = `<div class="line"><span class="lk">조건</span><span class="${cls}">${esc(t.cond)}${st ? (cls === 'cond-ok' ? ' ✓' : ' ✗') : ''}</span></div>`;
    } else if (c.nation !== 'de') {
      condLine = '<div class="line"><span class="lk">조건</span><span>없음</span></div>';
    }
    let altLine = '';
    if (t.alt) {
      const on = st && E.check(st, c.alt.cond);
      altLine = `<div class="alt">${on ? '▶ ' : ''}${esc(t.alt)}</div>`;
    }
    const cls = ['card', c.nation].concat(o.cls || []).join(' ');
    return `<div class="${cls}" ${o.attrs || ''} title="${esc(c.flavor || '')}">
      <div class="k"><span class="n">${NAT[c.nation]}</span> · ${kind}${dom}</div>
      <div class="name">${esc(c.name)}</div>
      ${condLine}
      <div class="line"><span class="lk">효과</span><span>${esc(t.eff)}</span></div>
      ${altLine}
      ${c.flavor && !o.compact ? `<div class="flavor">${esc(c.flavor)}</div>` : ''}
    </div>`;
  }

  // ───────────── 게임 화면 ─────────────
  function activePlaceRole() { return view.phase === 'ukPlace' ? 'uk' : view.phase === 'usPlace' ? 'us' : null; }
  function canControl(r) { const me = myRole(); return me === 'both' || me === r; }

  function renderGame() {
    if (!view) return;
    const v = view;
    const me = myRole();
    app.innerHTML = `
    <div class="game">
      ${topbarHTML()}
      ${phasebarHTML()}
      ${instructionHTML()}
      <div class="layout">
        <div class="left">
          ${statsHTML()}
          ${historyHTML()}
        </div>
        <div class="center">
          <div class="panel">
            <h3 class="serif">${v.year}년 달력 <span class="count">${v.year === C.finalYear ? '1~9월 · 9월 최종 판정' : '1~12월'}</span></h3>
            ${calendarHTML()}
            <div class="legend" style="margin-top:8px">달 이름 옆 태그 = 공개된 후보 중 그 달이 지정 월인 핵심 사건</div>
          </div>
          ${actionAreaHTML()}
        </div>
        <div class="right">
          ${candidatesHTML()}
          <div class="panel"><h3>기록</h3><div class="log" id="log">${v.log.slice().reverse().map((e) => `<div class="e ${e.kind}">${e.year !== v.year ? `<b>${e.year}</b> ` : ''}${esc(e.text)}</div>`).join('')}</div></div>
          ${me === 'both' ? rulesHTML() : ''}
        </div>
      </div>
      ${modalHTML()}
    </div>`;
    app.onclick = onGameClick;
  }

  function topbarHTML() {
    const me = myRole();
    let room = '';
    if (mode === 'online') {
      const p = online.presence;
      room = `<span>방 <span class="code">${esc(online.code)}</span></span>
        <button class="ghost" data-a="copy">초대 링크 복사</button>
        <span class="pill ${me}">나: ${NAT[me]}</span>
        <span><span class="dot ${p.uk ? 'on' : ''}"></span> 영국</span>
        <span><span class="dot ${p.us ? 'on' : ''}"></span> 미국</span>`;
    } else {
      room = '<span class="pill de" style="color:var(--ink)">혼자 테스트 · 두 역할</span>';
    }
    return `<div class="topbar">
      <h1 class="title serif">폴란드 침공을 막아라</h1>
      <span class="year serif">${view.year}</span>
      <span class="spacer"></span>
      <div class="room">${room}
        ${mode === 'solo' ? '<button class="ghost" data-a="solo-restart">새 게임</button>' : ''}
        <button class="ghost" data-a="leave">로비로</button>
      </div>
    </div>`;
  }

  const PHASES = [['select', '후보 선택'], ['ukPlace', '영국 배치'], ['usPlace', '미국 배치'], ['resolve', '월별 해결'], ['yearEnd', '연도 전환']];
  function phasebarHTML() {
    const idx = PHASES.findIndex((p) => p[0] === view.phase);
    return `<div class="phasebar">${PHASES.map((p, i) => `<span class="step ${i === idx ? 'now' : i < idx || view.phase === 'gameOver' ? 'done' : ''}">${i + 1}. ${p[1]}</span>`).join('')}</div>`;
  }

  function instructionHTML() {
    const v = view, me = myRole();
    let cls = '', msg = '', btns = '';
    if (v.phase === 'select') {
      if (me === 'both') {
        msg = `<b>비공개 선택</b> — 영국 후보에서 ${C.ukPick}장, 미국 후보에서 ${C.usPick}장을 고르세요.`;
      } else {
        cls = me;
        const mine = v.selected[me];
        const other = me === 'uk' ? 'us' : 'uk';
        const otherDone = v.selected[other] !== null;
        if (Array.isArray(mine)) msg = `<b>선택 완료.</b> ${otherDone ? '' : `<span class="waiting">${NAT[other]}의 선택을 기다리는 중…</span>`}`;
        else msg = `<b>비공개 선택</b> — 내 후보 중 ${me === 'uk' ? C.ukPick : C.usPick}장을 고르세요. ${otherDone ? `(${NAT[other]} 선택 완료)` : ''}`;
      }
    } else if (v.phase === 'ukPlace' || v.phase === 'usPlace') {
      const r = activePlaceRole();
      cls = r;
      const [lo, hi] = v.placeRange || [0, 0];
      const n = Object.keys(ui.place[r]).length;
      if (canControl(r)) {
        const need = lo === hi ? `${lo}장` : `${lo}~${hi}장`;
        msg = `<b>${NAT[r]} 배치</b> — 손패를 누른 뒤 빈 달을 눌러 ${need}을 뒷면으로 놓으세요. <b>핵심 사건은 지정 월에만</b> 놓을 수 있습니다. (현재 ${n}장)`;
        if (r === 'uk' && v.year !== C.finalYear) msg += '<br><span class="legend">5장을 다 놓으면 미국이 쓸 칸이 4칸으로 줄어듭니다. 미국 핵심 사건의 지정 월을 막을지 고민하세요.</span>';
        const empties = v.calendar.filter((s) => !s.card && !s.hidden).length;
        const normalMin = r === 'uk' ? (v.year === C.finalYear ? C.finalYearSlots : C.ukPlaceMin) : (v.year === C.finalYear ? Math.min(C.finalYearSlots, empties) : empties);
        if (lo < normalMin) msg += '<br><span class="legend">합법적으로 놓을 카드가 부족해 놓을 수 있는 만큼만 놓습니다 (시제품 예외).</span>';
        btns = `<button class="${r} primary" data-a="confirm-place" ${n >= lo && n <= hi ? '' : 'disabled'}>배치 확정</button>`;
        if (n) btns += '<button data-a="clear-place">다시 놓기</button>';
      } else {
        msg = `<span class="waiting">${NAT[r]}이(가) 배치하는 중입니다…</span> 공개된 후보와 달력을 보고 ${r === 'uk' ? '어느 달이 남을지' : '어떻게 해결될지'} 생각해 두세요.`;
      }
    } else if (v.phase === 'resolve') {
      const next = v.resolveMonth + 1;
      msg = `<b>월별 해결</b> — ${next}월 차례입니다. 그 순간의 수치로 조건을 판정합니다.`;
      btns = '<button class="primary" data-a="step">다음 달 공개</button><button data-a="resolve-all">끝까지 공개</button>';
    } else if (v.phase === 'yearEnd') {
      msg = `<b>${v.year}년 종료</b> — 연도 전환이 적용되었습니다.`;
      btns = `<button data-a="show-modal">요약 보기</button><button class="primary" data-a="next-year">${v.year + 1}년 시작</button>`;
    } else if (v.phase === 'gameOver') {
      msg = `<b>게임 종료</b> — ${esc(v.outcome.reason)}`;
      btns = `<button data-a="show-modal">결과 보기</button>${restartBtn()}`;
    }
    return `<div class="instruction ${cls}"><div class="msg">${msg}</div>${btns}</div>`;
  }
  function restartBtn() { return mode === 'solo' ? '<button class="primary" data-a="solo-restart">새 게임</button>' : '<button class="primary" data-a="restart">같은 방에서 새 게임</button>'; }

  function gaugeHTML(key, label, val, opts) {
    const cells = [];
    for (let i = 0; i <= 10; i++) {
      const c = ['cell'];
      if (i <= val && i > 0) c.push('fill');
      if (i === val) c.push('cur');
      if (opts.danger && i >= opts.danger && i < 10) c.push('danger');
      if (i === 10) c.push('lose');
      cells.push(`<div class="${c.join(' ')}">${i}</div>`);
    }
    return `<div class="gauge ${opts.cls || ''}">
      <div class="lab"><span>${label}</span><span class="val">${val}</span></div>
      <div class="track">${cells.join('')}</div>
      <div class="note">${opts.note}</div></div>`;
  }

  function statsHTML() {
    const s = view.stats;
    const t = C.finalThreshold;
    const seats = [];
    for (let i = 0; i < C.seats; i++) seats.push(`<div class="seat ${i < s.H ? 'hawk' : 'dove'}"></div>`);
    return `<div class="panel">
      <h3 class="serif">국가 수치</h3>
      ${gaugeHTML('F', '독일 · 파시즘 지지도', s.F, { danger: 8, note: `최종 목표 ${t - 1} 이하 · 12월 말 8 이상이면 연도 전환 패배` })}
      ${gaugeHTML('L', '독일 · 군부 충성도', s.L, { danger: 8, note: `최종 목표 ${t - 1} 이하 · 12월 말 8 이상이면 연도 전환 패배` })}
      ${gaugeHTML('D', '미국 · 대공황', s.D, { cls: 'dep', note: '높을수록 경제 위기 · 10이면 패배' })}
      <div class="lab" style="font-weight:700;font-size:13px">영국 의회 (11석)</div>
      <div class="seats">${seats.join('')}</div>
      <div class="seats-lab"><span class="h">매파 ${s.H}</span><span class="d">비둘기파 ${C.seats - s.H}</span></div>
      <div class="note legend">한 파가 11석을 독점하면 패배</div>
    </div>`;
  }

  function historyHTML() {
    const h = view.history;
    if (!h.length) return '';
    return `<div class="panel"><h3>연도별 기록</h3>
      <table class="hist"><tr><th>연도</th><th>지지</th><th>충성</th><th>공황</th><th>매:비</th><th title="국내 문제에 쓴 카드 수 (영/미)">국내</th><th title="지정 월이 막혀 못 쓴 핵심 사건 (영/미)">막힘</th></tr>
      ${h.map((r) => `<tr><td>${r.year}</td><td class="${r.F >= C.finalThreshold ? 'bad' : ''}">${r.F}</td><td class="${r.L >= C.finalThreshold ? 'bad' : ''}">${r.L}</td><td>${r.D}</td><td>${r.H}:${C.seats - r.H}</td><td>${r.domestic.uk}/${r.domestic.us}</td><td>${r.blocked.uk}/${r.blocked.us}</td></tr>`).join('')}
      </table><div class="legend" style="margin-top:4px">국내 = 자국 문제에 쓴 카드 수 · 막힘 = 지정 월이 차서 못 쓴 핵심 사건</div></div>`;
  }

  function coreTagsFor(month) {
    const tags = [];
    ['uk', 'us'].forEach((n) => {
      (view.candidates[n] || []).forEach((id) => {
        const c = E.CARD[id];
        if (c.type === 'core' && c.month === month) tags.push(`<span class="tag ${n}" title="${esc(c.name)}">${n === 'uk' ? '영' : '미'} 핵심</span>`);
      });
    });
    return tags.join('');
  }

  function legalMonth(r, id, month) {
    const slot = view.calendar[month - 1];
    if (!slot || slot.card || slot.hidden) return false;
    if (Object.values(ui.place).some((p) => p[month])) return false;
    const c = E.CARD[id];
    return c.type === 'core' ? c.month === month : true;
  }

  function calendarHTML() {
    const v = view;
    const r = activePlaceRole();
    const placing = r && canControl(r) ? r : null;
    const out = v.calendar.map((slot) => {
      const m = slot.month;
      const cls = ['month'];
      let body = '';
      let attrs = '';
      const local = placing ? ui.place[placing][m] : null;
      if (slot.card) {
        cls.push('filled');
        const own = slot.owner;
        body = cardHTML(slot.card, { compact: true, stats: v.phase === 'resolve' && !slot.result ? v.stats : null });
        if (!slot.revealed && own !== 'de') body = `<div class="legend">뒷면 · ${NAT[own]}${mode === 'solo' ? '' : ' (내 카드)'}</div>` + body;
      } else if (slot.hidden) {
        cls.push('filled');
        body = `<div class="card back ${slot.owner}">${NAT[slot.owner]} 카드</div>`;
      } else if (local) {
        cls.push('filled', 'mine-local');
        attrs = `data-a="unplace" data-m="${m}"`;
        body = cardHTML(local, { compact: true, cls: ['placing'] }) + '<div class="legend">눌러서 되돌리기</div>';
      } else if (placing && ui.picking && legalMonth(placing, ui.picking, m)) {
        cls.push('target', placing);
        attrs = `data-a="place-here" data-m="${m}"`;
        body = '<div class="empty-note">여기에 놓기</div>';
      } else {
        body = '<div class="empty-note">빈 달</div>';
      }
      if (slot.result) {
        if (slot.result.ok === true) body += `<div class="result ok">실행 · ${esc(slot.result.text)}</div>`;
        else if (slot.result.ok === false) body += `<div class="result no">${esc(slot.result.text)}</div>`;
      }
      if (v.phase === 'resolve' || v.phase === 'yearEnd' || v.phase === 'gameOver') {
        if (m <= v.resolveMonth && v.phase === 'resolve') cls.push('past');
        if (v.phase === 'resolve' && m === v.resolveMonth + 1) cls.push('current');
      }
      return `<div class="${cls.join(' ')}" ${attrs}><div class="mh"><span>${m}월</span><span class="tags">${coreTagsFor(m)}</span></div>${body}</div>`;
    });
    return `<div class="calendar ${v.year === C.finalYear ? 'final' : ''}">${out.join('')}</div>`;
  }

  function actionAreaHTML() {
    const v = view, me = myRole();
    if (v.phase === 'select') {
      const roles = me === 'both' ? ['uk', 'us'] : [me];
      return `<div class="chooser" ${roles.length === 1 ? 'style="grid-template-columns:1fr"' : ''}>${roles.map((r) => chooserHTML(r)).join('')}</div>`;
    }
    const r = activePlaceRole();
    if (r) {
      const parts = [];
      const roles = me === 'both' ? [r] : [me];
      roles.forEach((rr) => {
        const hand = v.selected[rr];
        if (!Array.isArray(hand)) return;
        const active = rr === r && canControl(rr);
        const used = new Set(Object.values(ui.place[rr]));
        const cards = hand.map((id) => {
          const cls = [];
          let attrs = '';
          if (active) {
            if (used.has(id)) cls.push('dim');
            else { cls.push('selectable'); attrs = `data-a="pick" data-id="${id}"`; }
            if (ui.picking === id) cls.push('placing', 'chosen');
          }
          const c = E.CARD[id];
          if (c.type === 'core') {
            const slot = v.calendar[c.month - 1];
            if (slot && (slot.card || slot.hidden) && !used.has(id)) cls.push('dim');
          }
          return cardHTML(id, { cls, attrs, stats: v.stats });
        }).join('');
        const placed = rr === 'uk' && v.placed.uk;
        parts.push(`<div class="panel"><h3><span class="pill ${rr}">${NAT[rr]}</span> 내 손패 <span class="count">${active ? '카드를 누른 뒤 달력의 빈 달을 누르세요' : placed ? '배치 완료' : '대기 중'}</span></h3><div class="cards">${cards}</div></div>`);
      });
      return parts.join('');
    }
    // 해결/연도 종료: 내 손패(남은 카드) 보여주기
    if (me !== 'both' && Array.isArray(v.selected[me])) {
      return `<div class="panel"><h3><span class="pill ${me}">${NAT[me]}</span> 올해 고른 손패</h3><div class="cards">${v.selected[me].map((id) => cardHTML(id, { compact: true })).join('')}</div></div>`;
    }
    return '';
  }

  function chooserHTML(r) {
    const v = view;
    const need = r === 'uk' ? C.ukPick : C.usPick;
    const done = Array.isArray(v.selected[r]);
    const sel = ui.sel[r];
    const cards = v.candidates[r].map((id) => {
      const cls = [];
      let attrs = '';
      if (done) { if (v.selected[r].includes(id)) cls.push('chosen'); else cls.push('dim'); }
      else { cls.push('selectable'); attrs = `data-a="toggle" data-r="${r}" data-id="${id}"`; if (sel.has(id)) cls.push('chosen'); }
      return cardHTML(id, { cls, attrs, stats: v.stats });
    }).join('');
    const btn = done
      ? `<button class="${r}" data-a="unselect" data-r="${r}" ${v.selected.uk && v.selected.us ? 'disabled' : ''}>선택 다시 하기</button>`
      : `<button class="${r} primary" data-a="confirm-select" data-r="${r}" ${sel.size === need ? '' : 'disabled'}>${sel.size}/${need} 선택 확정</button>`;
    return `<div class="panel"><div class="handbar"><span class="pill ${r}">${NAT[r]}</span><b>후보 ${v.candidates[r].length}장 중 ${need}장</b><span class="spacer" style="flex:1"></span>${btn}</div><div class="cards">${cards}</div></div>`;
  }

  function candidatesHTML() {
    const v = view;
    const list = (n) => `<div class="cand-list ${n}">${v.candidates[n].map((id) => {
      const c = E.CARD[id];
      const t = E.cardText(c);
      return `<div class="ci" title="${esc(`${t.cond ? '조건: ' + t.cond + ' / ' : ''}효과: ${t.eff}`)}"><span class="m">${c.type === 'core' ? c.month + '월' : '일반'}</span><span>${esc(c.name)} <span class="x">${t.cond ? esc(t.cond) + ' → ' : ''}${esc(t.eff)}</span></span></div>`;
    }).join('')}</div>`;
    return `<div class="panel"><h3>공개된 후보</h3>
      <div style="margin-bottom:6px"><span class="pill uk">영국</span> <span class="legend">${C.ukPick}장 선택 · 선택은 비공개</span></div>${list('uk')}
      <div style="margin:10px 0 6px"><span class="pill us">미국</span> <span class="legend">${C.usPick}장 선택 · 선택은 비공개</span></div>${list('us')}
    </div>`;
  }

  function modalHTML() {
    const v = view;
    if (hideModal) return '';
    if (v.phase === 'yearEnd') {
      const r = v.history[v.history.length - 1];
      const unplaced = (n) => (r.unplaced[n] || []).map((id) => E.CARD[id].name).join(', ') || '없음';
      const warn = [];
      if (v.stats.F >= 8) warn.push('지지도');
      if (v.stats.L >= 8) warn.push('충성도');
      return `<div class="overlay"><div class="modal">
        <h2 class="serif">${v.year}년 결산</h2>
        <div class="big">연도 전환으로 지지도·충성도 +${C.yearEndRise}${C.yearEndDepression ? `, 대공황 +${C.yearEndDepression}` : ''}이 적용되었습니다.</div>
        <div class="statline"><span>지지도 ${v.stats.F}</span><span>충성도 ${v.stats.L}</span><span>대공황 ${v.stats.D}</span><span>매파 ${v.stats.H} : 비둘기파 ${C.seats - v.stats.H}</span></div>
        ${warn.length ? `<p class="bad">주의: ${warn.join('·')}가 8 이상입니다. 내년 12월 말까지 낮추지 못하면 연도 전환으로 패배합니다.</p>` : ''}
        <table class="hist"><tr><th></th><th>국내 문제에 쓴 카드</th><th>막힌 핵심 사건</th><th>놓지 않은 카드</th></tr>
          <tr><td><span class="pill uk">영국</span></td><td>${r.domestic.uk}</td><td>${r.blocked.uk}</td><td style="text-align:left">${esc(unplaced('uk'))}</td></tr>
          <tr><td><span class="pill us">미국</span></td><td>${r.domestic.us}</td><td>${r.blocked.us}</td><td style="text-align:left">${esc(unplaced('us'))}</td></tr>
        </table>
        <div class="row"><button data-a="hide-modal">달력 다시 보기</button><button class="primary" data-a="next-year">${v.year + 1}년 시작</button></div>
      </div></div>`;
    }
    if (v.phase === 'gameOver') {
      const o = v.outcome;
      const title = { win: '승리 — 폴란드 침공 저지', draw: '무승부', lose: '패배' }[o.result];
      return `<div class="overlay"><div class="modal ${o.result}">
        <h2 class="serif">${title}</h2>
        <div class="big">${esc(o.reason)}</div>
        <div class="statline"><span>${o.year}년 ${o.month ? o.month + '월' : ''}</span><span>지지도 ${o.stats.F}</span><span>충성도 ${o.stats.L}</span><span>대공황 ${o.stats.D}</span><span>매파 ${o.stats.H} : 비둘기파 ${C.seats - o.stats.H}</span></div>
        ${historyHTML()}
        <div class="row"><button data-a="hide-modal">달력 보기</button>${restartBtn()}</div>
      </div></div>`;
    }
    return '';
  }

  // ───────────── 클릭 처리 ─────────────
  function onGameClick(ev) {
    const b = ev.target.closest('[data-a]');
    if (!b) return;
    const a = b.dataset.a;
    const v = view;
    switch (a) {
      case 'leave':
        if (mode === 'solo') { mode = null; view = null; renderLobby(); } else leave();
        return;
      case 'copy': {
        const link = `${location.origin}${location.pathname}#${online.code}`;
        (navigator.clipboard ? navigator.clipboard.writeText(link) : Promise.reject()).then(() => toast('초대 링크를 복사했습니다.'), () => toast(link));
        return;
      }
      case 'solo-restart':
        if (v.phase !== 'gameOver' && !confirmTwice('restart', '진행 중인 게임을 버리고 새로 시작합니다.')) return;
        startSolo(false); return;
      case 'restart':
        if (v.phase !== 'gameOver' && !confirmTwice('restart', '진행 중인 게임을 버리고 새로 시작합니다.')) return;
        ws && ws.send(JSON.stringify({ t: 'restart' })); return;
      case 'toggle': {
        const r = b.dataset.r, id = b.dataset.id, s = ui.sel[r];
        const need = r === 'uk' ? C.ukPick : C.usPick;
        if (s.has(id)) s.delete(id); else if (s.size < need) s.add(id); else toast(`${need}장까지 고를 수 있습니다.`);
        renderGame(); return;
      }
      case 'confirm-select': { const r = b.dataset.r; doAct({ type: 'select', role: r, cards: Array.from(ui.sel[r]) }); return; }
      case 'unselect': { const r = b.dataset.r; doAct({ type: 'unselect', role: r }); return; }
      case 'pick': { const id = b.dataset.id; ui.picking = ui.picking === id ? null : id; renderGame(); return; }
      case 'place-here': {
        const r = activePlaceRole();
        if (!ui.picking) return;
        const [, hi] = v.placeRange;
        if (Object.keys(ui.place[r]).length >= hi) { toast(`최대 ${hi}장까지 놓을 수 있습니다.`); return; }
        ui.place[r][b.dataset.m] = ui.picking; ui.picking = null; renderGame(); return;
      }
      case 'unplace': { const r = activePlaceRole(); delete ui.place[r][b.dataset.m]; renderGame(); return; }
      case 'clear-place': { const r = activePlaceRole(); ui.place[r] = {}; ui.picking = null; renderGame(); return; }
      case 'confirm-place': { const r = activePlaceRole(); doAct({ type: 'place', role: r, placements: ui.place[r] }); return; }
      case 'step': doAct({ type: 'step' }); return;
      case 'resolve-all': doAct({ type: 'resolveAll' }); return;
      case 'next-year': doAct({ type: 'nextYear' }); return;
      case 'hide-modal': hideModal = true; renderGame(); return;
      case 'show-modal': hideModal = false; renderGame(); return;
    }
  }

  // ───────────── 시작 ─────────────
  renderLobby();
  const hash = (location.hash || '').replace('#', '').toUpperCase();
  if (hash && !SOLO_ONLY) {
    const s = savedRoom();
    if (s && s.code === hash) connect({ t: 'join', code: s.code, token: s.token });
  }
})();
