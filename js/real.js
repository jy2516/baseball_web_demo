/* ===== 실제 데이터 연결 =====
 * GitHub Actions가 매일 KBO 공식 사이트에서 모아 둔 data/*.json을 불러와 샘플을 바꿔 끼워요.
 * 처음 접속할 때는 작은 파일만 읽어요: index(구단·선수 목록, 다가오는 기록), 순위, 일정.
 * 구단·선수 화면을 열 때 그 구단의 상세 기록(team.json, players.json)만 불러와요.
 * 불러오기에 실패하면 샘플 그대로 보여줘요.
 */
const DATA_URL='data/';
let REAL=null, INDEX=null;
const SAMPLE={}, LOADING={};
const getJSON=p=>fetch(DATA_URL+p,{cache:'no-cache'}).then(r=>{if(!r.ok)throw new Error(p+' '+r.status);return r.json()});

/* 선수 목록용 가벼운 선수 정보 (상세 기록은 구단을 열 때) */
const stubPlayer=(id,x)=>({id,team:x.team,club:x.club,until:x.until,done:x.done,name:x.name,pos:x.pos,squad:x.squad,no:x.no??'-',photo:x.photo,pitchMix:null,
  seasons:x.last?[{y:x.last.y,era:x.last.ERA,avg:x.last.AVG}]:[]});

async function loadBase(){
  const [index,league,schedule,meta,top,fa,contracts,cap]=await Promise.all([getJSON('index.json'),getJSON('league.json'),getJSON('schedule.json'),getJSON('meta.json').catch(()=>({})),getJSON('top.json').catch(()=>null),getJSON('fa_market.json').catch(()=>null),getJSON('contracts.json').catch(()=>null),getJSON('salary_cap.json').catch(()=>null)]);
  INDEX=index; REAL={league,schedule,meta}; TOP=top; // 홈 선수 순위 (없으면 숨김)
  FA_MKT=fa; // 홈 FA 시장 카드 (없으면 숨김)
  CONTRACTS=contracts?.contracts||[]; // 선수 화면 연봉 줄의 FA·다년계약 (직접 적는 파일)
  SAL_CAP=cap; // 구단 화면 총연봉 / 샐러리캡 (KBO 발표 값, 직접 적는 파일)

  // 홈 순위: 숫자(승·패·승률·게임차)는 KBO 공식 그대로, 순서는 승률 높은 순(같으면 게임차 적은 순)으로 다시 세워요.
  // 2026-12 KBO 연도별 순위 페이지가 1·2위 줄을 바꿔 내보내(삼성 0.589가 1위, KT 0.647이 2위) 그대로 쓰면 순위가 틀려요.
  const st=(league.standings[String(league.season)]||[]).slice().sort((a,b)=>(b.pct-a.pct)||((a.gb??0)-(b.gb??0)));
  STANDINGS.splice(0,STANDINGS.length,...st.map(s=>({code:s.team,g:s.g,w:s.w,d:s.d,l:s.l,pct:s.pct,gb:s.gb})));

  // 경기 일정: 공식 일정·결과·구장 (하루 최대 5경기)
  gamesOn=dateStr=>(schedule.games[dateStr]||[]).slice(0,5);
  schedDate=null; // 실제 일정 기준으로 '경기가 있는 첫날'을 다시 고르도록

  // 실제 데이터가 있는 구단: 우선 가벼운 목록만
  for(const code of index.teams){
    if(TEAM_DATA[code]&&!SAMPLE[code]) SAMPLE[code]=TEAM_DATA[code];
    const t=TEAMS.find(t=>t.code===code); if(t) t.active=true;
    TEAM_DATA[code]={stub:true,players:Object.entries(index.players).filter(([,x])=>x.team===code).map(([id,x])=>stubPlayer(id,x))};
  }
  // 다가오는 기록: 실제 구단은 공식 통산 기록으로 계산한 값, 나머지 구단은 샘플
  const real=new Set(index.teams);
  const keep=UPCOMING.filter(u=>!real.has(u.player.split('-')[0]));
  UPCOMING.splice(0,UPCOMING.length,...index.upcoming.map(u=>({player:u.player,title:u.title,left:u.left})),...keep);

  const b=document.querySelector('.badge');
  if(b&&(meta.checked_at||meta.updated_at)){const [y,m,d]=(meta.checked_at||meta.updated_at).slice(0,10).split('-').map(Number); // 마지막으로 수집이 돈 날(한국 시간). 데이터가 그대로여도 그날 확인한 것 (해외 접속해도 같은 날짜)
    b.textContent=`${y}.${m}.${d}.`;b.title=b.ariaLabel=`데이터 갱신 ${y}년 ${m}월 ${d}일 · KBO 공식 사이트 기준`;}
}

/* 구단 상세 기록 불러오기 (한 번만) */
function loadTeam(code){
  if(LOADING[code]) return LOADING[code];
  LOADING[code]=Promise.all([getJSON(`teams/${code}/team.json`),getJSON(`teams/${code}/players.json`)]).then(([t,p])=>{
    TEAM_DATA[code]={
      season:{year:REAL.league.season,...t.season},
      monthly:t.monthly.map(m=>({m:m.m,pct:m.pct,rank:m.rank})),
      tenYears:t.tenYears.map(y=>({y:y.y,rank:y.rank})),
      players:p.players.map(x=>({...x,no:x.no??'-',pitchMix:null,
        seasons:x.seasons.map(s=>({...s,g:s.G,w:s.W,era:s.ERA,so:s.SO,avg:s.AVG,h:s.H,hr:s.HR,rbi:s.RBI}))})),
      manager:t.manager||null, // 감독 (KBO 1군 등록 현황)
      real:true,
    };
  }).catch(e=>{ // 실패하면 샘플(있으면)로
    console.warn(code+' 기록을 못 불러왔어요:',e);
    if(SAMPLE[code]) TEAM_DATA[code]=SAMPLE[code]; else delete TEAM_DATA[code];
    delete LOADING[code];
  });
  return LOADING[code];
}

/* 지금 화면에 필요한 구단: 구단 화면이면 그 구단, 선수 화면이면 그 선수의 구단 (나머지 화면은 가벼운 목록으로 충분) */
function neededTeams(){
  const [, a, b, c]=(location.hash||'#/home').split('/');
  if(a==='records'&&b==='team'&&c) return [c];
  if(a==='records'&&b==='sangmu') return INDEX?.teams.includes('sangmu')?['sangmu']:[];
  if(a==='records'&&b==='player'&&c){const x=INDEX?.players[c];return x?[x.team]:[]}
  return [];
}
const baseRoute=route;
route=function(){
  const need=neededTeams().filter(c=>TEAM_DATA[c]?.stub);
  if(!need.length) return baseRoute();
  page('불러오는 중','<p class="muted">기록 불러오는 중…</p>',{tab:'records',back:true});
  Promise.all(need.map(loadTeam)).then(()=>baseRoute());
};

loadBase().then(()=>route()).catch(e=>console.warn('실제 데이터를 못 불러와 샘플로 보여줘요:',e));
