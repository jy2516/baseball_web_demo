/* [REC-10] 리그 백분위 막대 (선수 상세 맨 위) — 빼려면 index.html의 이 파일 줄 하나만 지우면 돼요.
 * 비교 대상: 그 시즌 규정타석·규정이닝 선수 (KBO 공식 기록실 규정 충족 목록, data/leaders.json)
 * 백분위 = (나보다 못한 선수 + 같은 값 선수의 절반) ÷ (비교 선수 − 1) × 100, 1~100
 * 투수 HR(KBO 표 'HR')은 맞은 홈런이라 '피홈런'으로 표기.
 * 낮을수록 좋은 항목은 뒤집어서 언제나 오른쪽이 좋음. 규정 미달이면 막대 대신 진행도만. */
(function(){
  let LEADERS=null, loading=null;
  const loadLeaders=()=>loading||(loading=getJSON('leaders.json').then(d=>LEADERS=d).catch(()=>null));
  const div=(a,b)=>a!=null&&b?a/b:null;
  const ipOf=r=>{const m=String(r.IP??'').match(/^\s*(\d+)?\s*(?:(\d)\/3)?\s*$/);return m&&(m[1]||m[2])?(+(m[1]||0))+(+(m[2]||0))/3:null};
  const ITEMS={
    hitter:[['종합','OPS',r=>r.OPS??r.ops,1,3],['정확성','타율',r=>r.AVG,1,3],['선구안','출루율',r=>r.OBP,1,3],
            ['선구안','볼넷 비율',r=>div(r.BB,r.PA),1,'%'],['선구안','삼진 비율',r=>div(r.SO,r.PA),-1,'%'],
            ['파워','장타율',r=>r.SLG,1,3],['파워','홈런',r=>r.HR,1,0]],
    pitcher:[['실점 억제','평균자책점',r=>r.ERA,-1,2],['실점 억제','WHIP',r=>r.WHIP??r.whip,-1,2],
             ['탈삼진·제구','9이닝당 탈삼진',r=>div(r.SO*9,ipOf(r)),1,2],['탈삼진·제구','9이닝당 볼넷',r=>div(r.BB*9,ipOf(r)),-1,2],
             ['탈삼진·제구','9이닝당 피홈런',r=>div(r.HR*9,ipOf(r)),-1,2],['이닝 소화','이닝',r=>ipOf(r),1,'ip']],
  };
  const fmt=(v,d,r)=>v==null?'-':d==='%'?(v*100).toFixed(1)+'%':d==='ip'?String(r.IP):d===3?v.toFixed(3):d===0?v:v.toFixed(d);
  function pctile(v,all,dir){
    const n=all.length; if(v==null||n<2) return null;
    let worse=0,same=-1; for(const x of all){if(x===v)same++;else if((x-v)*dir<0)worse++}
    return Math.max(1,Math.round((worse+same/2)/(n-1)*100));
  }
  const tone=p=>p>=67?'hi':p>=34?'mid':'lo';
  function html(p){
    const kind=p.pos==='투수'?'pitcher':'hitter', yr=LEADERS.season, pool=LEADERS[kind]||{};
    const head=`<h2 style="margin-top:0">리그 백분위 <span class="muted">${yr} 규정${kind==='pitcher'?'이닝':'타석'} ${Object.keys(pool).length}명 중</span></h2>`;
    const me=pool[p.id];
    if(!me){ // 규정 미달: 진행도만
      const s=(p.seasons||[]).find(x=>x.y===yr&&x.level!=='퓨처스')||{};
      const g=(REAL?.league?.standings?.[String(yr)]||[]).find(x=>x.team===p.team)?.g||144;
      const need=kind==='pitcher'?g:Math.floor(g*3.1), have=kind==='pitcher'?(ipOf(s)||0):(s.PA||0);
      const shown=kind==='pitcher'?(s.IP||'0'):have;
      return head+`<div class="pct-prog"><div class="pct-prog-t">규정${kind==='pitcher'?'이닝':'타석'} <b>${shown}</b> / ${need}${kind==='pitcher'?'이닝':'타석'}</div>
        <div class="pct-track"><i style="width:${Math.min(100,have/need*100)}%"></i></div>
        <div class="note" style="margin-top:6px">규정을 채운 선수끼리만 비교해서, 규정 미달 선수는 막대를 보여주지 않아요.</div></div>`;
    }
    const rows=ITEMS[kind].map(([grp,lab,get,dir,d])=>{
      const all=Object.values(pool).map(get).filter(v=>v!=null), v=get(me), pc=pctile(v,all,dir);
      return `<div class="pct-row"><span class="pct-l">${lab}</span>
        <span class="pct-bar"><i class="${pc==null?'':tone(pc)}" style="width:${pc??0}%"></i><b class="${pc==null?'':tone(pc)}" style="left:${pc??0}%">${pc??'-'}</b></span>
        <span class="pct-v">${fmt(v,d,me)}</span></div>`}).join('');
    return head+`<div class="pct-rows">${rows}</div><div class="note" style="margin-top:6px">오른쪽일수록 좋아요. 점선은 리그 중간(50)이에요. KBO 공식 기록으로 계산했어요.</div>`;
  }
  window.pctMount=function(p){
    const box=document.getElementById('pctbox'); if(!box||typeof REAL==='undefined'||!REAL) return;
    loadLeaders().then(()=>{const b=document.getElementById('pctbox');if(!LEADERS||!b)return;b.innerHTML=html(p);b.hidden=false});
  };
})();
