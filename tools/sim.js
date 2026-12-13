const E = require('../public/engine.js');
const clone = (s) => JSON.parse(JSON.stringify(s));
function pick(arr, k, r) { const a = arr.slice(); for (let i=a.length-1;i>0;i--){const j=Math.floor(r()*(i+1));[a[i],a[j]]=[a[j],a[i]];} return a.slice(0,k); }
function randomPlace(st, role, r) {
  const hand = st.selected[role]; const [lo, hi] = E.placeRange(st, role);
  const n = lo + Math.floor(r() * (hi - lo + 1));
  for (let tries=0; tries<200; tries++) {
    const pl = {}; const used = new Set();
    // cores first
    const order = pick(hand, hand.length, r);
    const empty = pick(st.calendar.filter(s=>!s.card).map(s=>s.month), 99, r);
    for (const id of order) { if (Object.keys(pl).length>=n) break; const c=E.CARD[id];
      const ms = c.type==='core' ? [c.month] : empty; for (const m of ms) if (!pl[m] && !st.calendar[m-1].card) { pl[m]=id; break; } }
    if (Object.keys(pl).length===n) return pl;
  }
  return null;
}
function score(st) {
  if (st.phase==='gameOver') return st.outcome.result==='win'?1000: st.outcome.result==='draw'?500:-1000;
  const s=st.stats; return -(s.F*1.2+s.L*1.2) - Math.max(0,s.D-6)*1.5 - Math.abs(s.H-5.5)*0.6 - (s.F>=8?50:0)-(s.L>=8?50:0);
}
function playYear(st, r, K) {
  let best=null, bs=-Infinity;
  for (let k=0;k<K;k++){
    const t=clone(st);
    E.act(t,'both',{type:'select',role:'uk',cards:pick(t.candidates.uk,5,r)});
    E.act(t,'both',{type:'select',role:'us',cards:pick(t.candidates.us,7,r)});
    const p1=randomPlace(t,'uk',r); if(!p1) continue; if(!E.act(t,'both',{type:'place',role:'uk',placements:p1}).ok) continue;
    const p2=randomPlace(t,'us',r); if(!p2) continue; const res=E.act(t,'both',{type:'place',role:'us',placements:p2}); if(!res.ok) continue;
    E.act(t,'both',{type:'resolveAll'});
    const sc=score(t); if(sc>bs){bs=sc;best=t;}
  }
  return best;
}
function run(K, N) {
  const out={win:0,draw:0,lose:0}; const lossYear={}; let seed=1;
  const r = (()=>{let x=12345;return()=>{x=(x*1103515245+12345)&0x7fffffff;return x/0x7fffffff;}})();
  for (let g=0; g<N; g++) {
    let st=E.createGame(seed++);
    while (st.phase!=='gameOver') {
      st=playYear(st,r,K); if(!st){break;}
      if (st.phase==='yearEnd') E.act(st,'both',{type:'nextYear'});
    }
    if(!st){out.lose++;continue;}
    out[st.outcome.result]++; if(st.outcome.result==='lose'){const key=st.outcome.year+':'+st.outcome.reason.slice(0,12); lossYear[key]=(lossYear[key]||0)+1;}
  }
  console.log('K',K,out,lossYear);
}
// K = 한 해마다 시도해 보는 무작위 조합 수 (1 = 무작위 플레이, 클수록 잘 협력하는 플레이)
run(1, 300); run(30, 100);
