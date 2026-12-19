/* [REC-10] 리그 백분위 막대 (선수 상세 맨 위) — 빼려면 index.html의 이 파일 줄 하나만 지우면 돼요.
 * 비교 대상: 올해는 Baseball Savant 기준 [REC-23·24] (타자 경기 수 × 2.1타석, 투수 경기 수 × 1.25타자 이상, 투수는 선발·불펜 따로, leaders.json의 wide).
 *   그 밖의 시즌·역할 없는 투수는 규정타석·규정이닝 선수 (KBO 공식 기록실 규정 충족 목록, data/leaders.json)
 * 백분위 = (나보다 못한 선수 + 같은 값 선수의 절반) ÷ (비교 선수 − 1) × 100, 1~100
 * 투수 HR(KBO 표 'HR')은 맞은 홈런이라 '피홈런'으로 표기.
 * 낮을수록 좋은 항목은 뒤집어서 언제나 오른쪽이 좋음. 규정 미달이면 막대 대신 진행도만.
 * [MET-01] 볼넷·삼진 비율, 9이닝당 기록은 여기서 계산하지 않고 수집 때 calc.py가 leaders.json에 저장한 값(bbpct·kpct·k9…)을 써요 */
(function(){
  let LEADERS=null, loading=null;
  const loadLeaders=()=>loading||(loading=getJSON('leaders.json').then(d=>LEADERS=d).catch(()=>null));
  let PREV=null, ploading=null; // 직전 시즌 규정 충족 목록 (data/prev/leaders.json, 규정 목록 화면의 시즌 스위치)
  const loadPrev=()=>ploading||(ploading=getJSON('prev/leaders.json').then(d=>PREV=d).catch(()=>null));
  const ipOf=r=>{const m=String(r.IP??'').match(/^\s*(\d+)?\s*(?:(\d)\/3)?\s*$/);return m&&(m[1]||m[2])?(+(m[1]||0))+(+(m[2]||0))/3:null};
  const ITEMS={
    hitter:[['종합','OPS',r=>r.OPS??r.ops,1,3],['정확성','타율',r=>r.AVG,1,3],['선구안','출루율',r=>r.OBP,1,3],
            ['선구안','볼넷 비율',r=>r.bbpct,1,'%'],['선구안','삼진 비율',r=>r.kpct,-1,'%'],
            ['파워','장타율',r=>r.SLG,1,3],['파워','홈런',r=>r.HR,1,0]],
    pitcher:[['실점 억제','평균자책점',r=>r.ERA,-1,2],['실점 억제','WHIP',r=>r.WHIP??r.whip,-1,2],
             ['탈삼진·제구','9이닝당 탈삼진',r=>r.k9,1,2],['탈삼진·제구','9이닝당 볼넷',r=>r.bb9,-1,2],
             ['탈삼진·제구','9이닝당 피홈런',r=>r.hr9,-1,2],['이닝 소화','이닝',r=>ipOf(r),1,'ip']],
  };
  const fmt=(v,d,r)=>v==null?'-':d==='%'?v.toFixed(1)+'%':d==='ip'?String(r.IP):d===3?v.toFixed(3):d===0?v:v.toFixed(d);
  function pctile(v,all,dir){
    const n=all.length; if(v==null||n<2) return null;
    let worse=0,same=-1; for(const x of all){if(x===v)same++;else if((x-v)*dir<0)worse++}
    return Math.max(1,Math.round((worse+same/2)/(n-1)*100));
  }
  const tone=p=>p>=67?'hi':p>=34?'mid':'lo';
  /* [REC-20] 강점·약점 두 줄: 백분위 막대와 같은 항목·같은 비교 대상(규정 충족 선수)으로 고름. OPS는 종합 지표라 후보에서 뺌.
   *   강점 = 백분위 67 이상 중 가장 높은 항목, 약점 = 33 이하 중 가장 낮은 항목 (67·33은 막대 색이 바뀌는 기준과 같음)
   *   기준에 드는 쪽만 보여 줌 ('보통'은 없음). 둘 다 없으면 칸째 숨김
   *   같은 백분위면 PICK 순서(익숙한 기록 먼저). '데뷔 후 최다·최고·최저'는 그 선수 1군 시즌(타자 100타석·투수 30이닝 이상)끼리 비교해 올해가 가장 좋을 때만 */
  const PICK={hitter:['홈런','타율','출루율','장타율','볼넷 비율','삼진 비율'],pitcher:['평균자책점','9이닝당 탈삼진','WHIP','이닝','9이닝당 볼넷','9이닝당 피홈런']};
  const SKEY={'홈런':'HR','타율':'AVG','출루율':'OBP','장타율':'SLG','볼넷 비율':'bbpct','삼진 비율':'kpct','평균자책점':'ERA','WHIP':'whip','9이닝당 탈삼진':'k9','9이닝당 볼넷':'bb9','9이닝당 피홈런':'hr9','이닝':'ip'};
  const COUNT=new Set(['홈런','이닝']);
  function best(p,kind,yr,lab,dir){ // 데뷔 후 최고인지
    const k=SKEY[lab], ok=s=>s.level==='1군'&&typeof s[k]==='number'&&(kind==='pitcher'?(s.ip||0)>=30:(s.PA||0)>=100);
    const S=(p.seasons||[]).filter(ok), me=S.find(s=>s.y===yr), past=S.filter(s=>s.y<yr);
    if(!me||!past.length||!past.every(s=>(me[k]-s[k])*dir>0)) return '';
    return dir<0?'데뷔 후 최저':COUNT.has(lab)?'데뷔 후 최다':'데뷔 후 최고';
  }
  function sayHtml(p,kind,yr,rows){ // rows: [{lab,v,pc,rk,dir}]
    const n=rows[0]?.n, order=PICK[kind], c=rows.filter(r=>r.pc!=null&&order.includes(r.lab)).sort((a,b)=>order.indexOf(a.lab)-order.indexOf(b.lab));
    if(c.length<2) return '';
    const hi=c.reduce((a,b)=>b.pc>a.pc?b:a), lo=c.filter(r=>r!==hi).reduce((a,b)=>b.pc<a.pc?b:a);
    const line=(cls,tag,r,more)=>`<div class="say-r"><span class="say-t ${cls}">${tag}</span><span><b>${r.lab} ${r.v}${r.lab==='홈런'?'개':''}</b><small>${n}명 중 ${r.rk}위${more?' · '+more:''}</small></span></div>`;
    const out=[];
    if(hi.pc>=67) out.push(line('s','강점',hi,best(p,kind,yr,hi.lab,hi.dir)));
    if(lo.pc<=33) out.push(line('w','약점',lo,''));
    return out.length?`<div class="card say">${out.join('')}</div>`:'';
  }
  function html(p){
    const kind=p.pos==='투수'?'pitcher':'hitter', yr=LEADERS.season;
    // [REC-23] 타자 막대는 Baseball Savant 기준(경기 수 × 2.1타석 이상, leaders.json의 wide)으로 비교. 규정타석(공식)은 카드 맨 위 한 줄로
    // [REC-24] 투수도 같은 방식: 경기 수 × 1.25타자 이상, 선발끼리 / 불펜(마무리·중간 계투)끼리. 역할(p.role)은 calc.py가 선발 경기·세이브·홀드로 나눈 값
    const W=LEADERS.wide?.season===yr?LEADERS.wide:null, grp=kind==='pitcher'&&p.role?(p.role==='선발'?'선발':'불펜'):null;
    const wide=W&&(kind==='hitter'?W.hitter:grp&&W.pitcher)?W:null;
    const pool=wide?(kind==='hitter'?wide.hitter:Object.fromEntries(Object.entries(wide.pitcher).filter(([,r])=>(r.role==='선발')===(grp==='선발')))):(LEADERS[kind]||{});
    const unit=kind==='pitcher'?'이닝':'타석', id=esc(p.id), cnt=Object.keys(pool).length;
    const min=kind==='pitcher'?`${wide?.min_tbf}타자`:`${wide?.min_pa}타석`;
    const head=wide?`<h2 style="margin-top:0">${yr} ${grp?grp+' 투수':'리그'} 백분위 <span class="muted pct-q">${min} 이상 ${cnt}명 중</span></h2>`
      :`<h2 style="margin-top:0">${yr} 리그 백분위 <a class="muted pct-q" href="#/records/qual/${kind}/${id}">규정${unit} ${cnt}명 중<i>›</i></a></h2>`;
    const me=pool[p.id];
    const s=(p.seasons||[]).find(x=>x.y===yr&&x.level!=='퓨처스')||{};
    const g=(REAL?.league?.standings?.[String(yr)]||[]).find(x=>x.team===(p.club||p.team))?.g||144;
    const need=kind==='pitcher'?g:Math.floor(g*3.1), have=kind==='pitcher'?(ipOf(s)||0):(s.PA||0), shown=kind==='pitcher'?String(s.IP||'0').replace(/\s*1\/3/,'⅓').replace(/\s*2\/3/,'⅔'):have;
    // [REC-25] 규정 진행 막대: 왼쪽 위 = 내 이닝·타석, 오른쪽 끝 = 규정 (슬래시 없이 단위로 읽힘)
    const prog=`<div class="pct-qual pct-qd"><div class="t"><b>${shown}${unit}</b><span>규정 ${need}${unit}</span></div><span class="pct-track"><i style="width:${Math.min(100,have/need*100)}%"></i></span></div>`;
    const qual=!wide?'':LEADERS[kind]?.[p.id]?`<a class="pct-qual ok" href="#/records/qual/${kind}/${id}">✓ 규정${unit} 충족<span>${shown}${unit}</span><i>›</i></a>`:prog;
    if(!me){ // 비교군에 못 듦: 진행도만 (강점·약점 줄도 없음). 막대가 없으니 '리그 백분위' 제목 줄도 빼요 (2026-12-19 정연)
      return `<div class="pct-prog">${prog}
        <div class="note" style="margin-top:6px">${wide?`${min}(경기 수 × ${kind==='pitcher'?'1.25':'2.1'})${kind==='pitcher'?'를':'을'} 넘으면 리그 백분위 막대로 비교`:'리그 백분위는 규정을 채운 선수끼리만 비교해서, 규정 미달 선수는 막대 없음'}</div></div>`;
    }
    const n=cnt, rows=ITEMS[kind].filter(([,lab])=>!(grp==='불펜'&&lab==='이닝')).map(([grp,lab,get,dir,d])=>{
      const all=Object.values(pool).map(get).filter(v=>v!=null), v=get(me), pc=pctile(v,all,dir);
      return {grp,lab,dir,n,pc,v:fmt(v,d,me),rk:v==null?null:1+all.filter(x=>(x-v)*dir>0).length}});
    const groups=[...new Set(rows.map(r=>r.grp))].map(g=>`<div class="pct-g">${rows.filter(r=>r.grp===g).map(r=>`<div class="pct-row"><span class="pct-l">${r.lab}</span>
        <span class="pct-bar"><i class="${r.pc==null?'':tone(r.pc)}" style="width:${r.pc??0}%"></i><b class="${r.pc==null?'':tone(r.pc)}" style="left:${r.pc??0}%">${r.pc??'-'}</b></span>
        <span class="pct-v">${r.v}</span></div>`).join('')}</div>`).join('');
    return sayHtml(p,kind,yr,rows)+head+`<div class="card pct-card">${qual}${groups}</div><div class="note" style="margin-top:6px">오른쪽일수록 좋음. 점선은 리그 중간(50). KBO 공식 기록으로 계산</div>`;
  }
  /* [REC-13] 규정 충족 선수 명단: 백분위 비교 대상이 누구인지 보여줘요. 머리글을 누르면 그 기록 순으로 정렬 */
  const QCOLS={
    pitcher:[['ERA','평균자책점',r=>r.ERA,-1,2],['IP','이닝',r=>ipOf(r),1,'ip'],['W','승',r=>r.W,1,0],['SO','탈삼진',r=>r.SO,1,0],['WHIP','WHIP',r=>r.WHIP??r.whip,-1,2]],
    hitter:[['AVG','타율',r=>r.AVG,1,3],['PA','타석',r=>r.PA,1,0],['HR','홈런',r=>r.HR,1,0],['OBP','출루율',r=>r.OBP,1,3],['OPS','OPS',r=>r.OPS??r.ops,1,3]],
  };
  let qSort={pitcher:'ERA',hitter:'OPS'};
  window.qualSort=function(kind,k,hl){qSort[kind]=k;window.qualPage(kind,hl)};
  window.qualPage=function(kind,hl){
    if(!QCOLS[kind]){location.hash='#/records';return}
    const name=kind==='pitcher'?'규정이닝 투수':'규정타석 타자';
    page(name,'<p class="muted">명단 불러오는 중…</p>',{tab:'records',back:true});
    const prev=window.QUAL_PREV===kind&&!!PREV_TOP;
    (prev?loadPrev():loadLeaders()).then(()=>{
      if(!location.hash.startsWith('#/records/qual/'+kind))return;
      const L=prev?PREV:LEADERS;
      if(!L){$view.innerHTML='<p class="muted">명단을 불러오지 못함</p>';return}
      const cols=QCOLS[kind], sk=cols.find(c=>c[0]===qSort[kind])||cols[0], pool=L[kind]||{};
      const rows=Object.entries(pool).map(([id,r])=>({id,...r})).sort((a,b)=>{const x=sk[2](a),y=sk[2](b);return x==null?1:y==null?-1:(y-x)*sk[3]});
      const me=hl&&pool[hl], pl=hl&&(findPlayer(hl)||INDEX?.players?.[hl]);
      const th=cols.map(c=>`<th class="${c[0]===sk[0]?'on':''}" onclick="qualSort('${kind}','${c[0]}',${hl?`'${esc(hl)}'`:'null'})">${c[1]}${c[0]===sk[0]?' ▾':''}</th>`).join('');
      const tr=rows.map((r,i)=>`<tr class="${r.id===hl?'me':''}"><td class="n">${i+1}</td><td class="qn">${INDEX?.players?.[r.id]?`<a class="to-p" href="#/records/player/${esc(r.id)}">${esc(r.name)}<i>›</i></a>`:esc(r.name)}<small>${esc(r.team||'')}</small></td>${cols.map(c=>`<td class="${c[0]===sk[0]?'on':''}">${fmt(c[2](r),c[4],r)}</td>`).join('')}</tr>`).join('');
      page(name,`
        ${pl?`<a class="from" href="#/records/player/${esc(hl)}">‹ ${esc(pl.name)} 선수 기록으로</a>`:''}
        ${PREV_TOP?`<div class="rk-top" style="justify-content:flex-end">${seasonSw(prev,v=>`QUAL_PREV=${v}?'${kind}':null;qualPage('${kind}',${hl?`'${esc(hl)}'`:'null'})`)}</div>`:''}
        <p class="rk-desc">${L.season} 정규시즌에 ${kind==='pitcher'?'규정이닝(팀 경기 수 × 1이닝)':'규정타석(팀 경기 수 × 3.1타석)'}을 채운 ${kind==='pitcher'?'투수':'타자'} ${rows.length}명. 선수 화면의 리그 백분위는 이 선수들끼리 비교한 값.${pl&&!me?` <b>${esc(pl.name)}</b> 선수는 아직 규정을 채우지 못해 명단에 없음`:''}</p>
        <div class="card scroll qual"><table><tr><th>#</th><th>선수</th>${th}</tr>${tr||`<tr><td class="muted" colspan="${cols.length+2}">아직 규정을 채운 선수 없음</td></tr>`}</table></div>
        <div class="note">KBO 공식 기록실 규정 충족 목록 · 매일 새벽 갱신.</div>`,{tab:'records',back:true});
      document.querySelector('.qual tr.me')?.scrollIntoView({block:'center'});
    });
  };
  window.pctMount=function(p){
    const box=document.getElementById('pctbox'); if(!box||!REAL) return;
    loadLeaders().then(()=>{const b=document.getElementById('pctbox');if(!LEADERS||!b)return;b.innerHTML=html(p);b.hidden=false});
  };
})();
