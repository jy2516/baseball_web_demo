/* ===== 실제 데이터 연결 =====
 * GitHub Actions가 매일 KBO 공식 사이트에서 모아 둔 data/*.json을 불러와요. 못 불러오면 비워 두고 "불러오지 못함"을 알려요 [DATA-00].
 * 처음 접속할 때는 작은 파일만 읽어요: index(구단·선수 목록, 다가오는 기록), 순위, 일정.
 * 구단·선수 화면을 열 때 그 구단의 상세 기록(team.json, players.json)만 불러와요.
 * [DATA-00] 불러오기에 실패하면 가짜 값으로 채우지 않고 빈 칸 + '불러오지 못함'을 보여 줘요.
 */
const DATA_URL='data/';
const LOADING={};
let DATA_STATE='loading'; // loading · ok · fail (화면 빈 칸 안내에 씀)
const getJSON=p=>fetch(DATA_URL+p,{cache:'no-cache'}).then(r=>{if(!r.ok)throw new Error(p+' '+r.status);return r.json()});

/* 선수 목록용 가벼운 선수 정보 (상세 기록은 구단을 열 때) */
const stubPlayer=(id,x)=>({id,team:x.team,club:x.club,until:x.until,done:x.done,name:x.name,pos:x.pos,squad:x.squad,no:x.no??'-',photo:x.photo,pitchMix:null,
  seasons:x.last?[{y:x.last.y,era:x.last.ERA,avg:x.last.AVG}]:[]});

async function loadBase(){
  const [index,league,schedule,meta,top,fa,contracts,cap,off,fnames,ptop]=await Promise.all([getJSON('index.json'),getJSON('league.json'),getJSON('schedule.json'),getJSON('meta.json').catch(()=>({})),getJSON('top.json').catch(()=>null),getJSON('fa_market.json').catch(()=>null),getJSON('contracts.json').catch(()=>null),getJSON('salary_cap.json').catch(()=>null),getJSON('offseason.json').catch(()=>null),getJSON('foreign_names.json').catch(()=>null),getJSON('prev/top.json').catch(()=>null)]);
  INDEX=index; REAL={league,schedule,meta}; getJSON('race.json').then(d=>{RACE=d}).catch(()=>{RACE=null}).finally(()=>{if(document.getElementById('race-box'))raceDraw()}); // 홈 순위 레이스 (작은 파일, 따로 받음)
  TOP=top; // 홈 선수 순위 (없으면 숨김)
  PREV_TOP=top&&ptop&&ptop.season<top.season?ptop:null; // 직전 시즌 순위 (시즌 스위치. 새 시즌 첫 수집 때 data/prev/ 에 보관)
  H2H=league.h2h||null; // 경기 탭 상대전적 (KBO 공식 팀간 승패표)
  FA_MKT=fa; // 홈 FA 시장 카드 (없으면 숨김)
  CONTRACTS=contracts?.contracts||[]; // 선수 화면 연봉 줄의 FA·다년계약 (직접 적는 파일)
  FULL_NAMES=fnames?.names||{}; // 외국인·아시아쿼터 풀네임 (카드·선수 화면·검색에만, 직접 적는 파일)
  OFFSEASON=off; // 홈 관심 구단 카드 비시즌 칸: 스프링캠프·보상선수 등 (직접 적는 파일)
  SAL_CAP=cap; // 구단 화면 총연봉 / 샐러리캡 (KBO 발표 값, 직접 적는 파일)

  // 홈 순위: KBO 공식 순위 그대로 (순서·게임차 모두 공식). 시즌이 끝나면 KBO 최종 순위는 포스트시즌 결과를 반영해요
  // (한국시리즈 우승팀이 1위, 준우승팀이 2위…). 그래서 승률·게임차와 순서가 어긋나 보여도 다시 정렬하지 않아요.
  const st=league.standings[String(league.season)]||[];
  STANDINGS.splice(0,STANDINGS.length,...st.map(s=>({code:s.team,g:s.g,w:s.w,d:s.d,l:s.l,pct:s.pct,gb:s.gb})));

  // 경기 일정: 공식 일정·결과·구장 (하루 최대 5경기)
  // 시범경기(schedule.exhibition)는 정규시즌 일정과 따로 저장돼 있어요. 경기 탭에서는 정규 경기가 없는 날 시범경기를 보여 주고 ex 표시를 붙여요
  const ex=schedule.exhibition?.games||{};
  gamesOn=dateStr=>(schedule.games[dateStr]||(ex[dateStr]||[]).map(g=>({...g,ex:true}))).slice(0,5);
  schedDate=null; // 실제 일정 기준으로 '경기가 있는 첫날'을 다시 고르도록

  // 실제 데이터가 있는 구단: 우선 가벼운 목록만
  for(const code of index.teams){
    const t=TEAMS.find(t=>t.code===code); if(t) t.active=true;
    TEAM_DATA[code]={stub:true,players:Object.entries(index.players).filter(([,x])=>x.team===code).map(([id,x])=>stubPlayer(id,x))};
  }
  // 다가오는 기록: 공식 통산 기록으로 계산한 값만
  UPCOMING.splice(0,UPCOMING.length,...index.upcoming.map(u=>({player:u.player,title:u.title,left:u.left})));

  const b=document.querySelector('.badge'),t=asofParts(meta.checked_at||meta.updated_at);
  if(b&&t){ // 마지막으로 수집이 돈 시각(한국 시간). 데이터가 그대로여도 그때 확인한 것 (해외 접속해도 같은 시각)
    b.textContent=`${t.m}.${t.d} ${t.hm} 기준`;b.classList.add('on');b.title=b.ariaLabel=`KBO 기록 ${t.y}년 ${t.m}월 ${t.d}일 ${t.hm} 기준 · 누르면 데이터별 기준 시각`;}
}

/* [DATA-01] 맨 위 기준 시각: 배지는 KBO 기록 수집 시각, 누르면 데이터 종류별 실제 갱신 시각 (파일에 적힌 값만, 없으면 '불러오지 못함')
   - KBO 기록·순위·일정: data/meta.json checked_at (하루 1번)
   - 주요 뉴스: data/news.json updated (매시간)
   - 구장 날씨: data/weather.json updated (시즌 중 낮 매시간, 그 밖엔 3시간마다) */
function asofParts(iso){const x=/^(\d{4})-(\d\d)-(\d\d)T(\d\d:\d\d)/.exec(iso||'');return x&&{y:+x[1],m:+x[2],d:+x[3],hm:x[4]}} // 파일에 적힌 한국 시간 그대로
const asofText=iso=>{const t=asofParts(iso);return t?`${t.m}.${t.d} ${t.hm}`:'불러오지 못함'};
function asofPop(){
  const b=document.getElementById('asof');let p=document.getElementById('asof-pop');
  if(p){p.remove();b.setAttribute('aria-expanded','false');return}
  if(!b.classList.contains('on'))return;
  p=document.createElement('div');p.id='asof-pop';p.setAttribute('role','dialog');p.setAttribute('aria-label','데이터 기준 시각');
  const row=(k,v,id)=>`<div class="ao-row"><span>${k}</span><span${id?` id="${id}"`:''}>${v}</span></div>`;
  p.innerHTML=`<b>데이터 기준 시각</b>${row('KBO 기록·순위·일정',asofText(REAL.meta.checked_at||REAL.meta.updated_at))}${row('주요 뉴스','불러오는 중…','ao-news')}${row('구장 날씨','불러오는 중…','ao-wx')}<div class="ao-note">한국 시간</div>`;
  document.body.appendChild(p);b.setAttribute('aria-expanded','true');
  for(const [f,id] of [['news.json','ao-news'],['weather.json','ao-wx']])
    getJSON(f).then(d=>d.updated,()=>null).then(u=>{const e=document.getElementById(id);if(e)e.textContent=asofText(u)});
}
document.getElementById('asof')?.addEventListener('click',e=>{e.stopPropagation();asofPop()});
const asofClose=()=>{if(document.getElementById('asof-pop'))asofPop()};
document.addEventListener('click',e=>{if(!e.target.closest('#asof-pop'))asofClose()});
document.addEventListener('keydown',e=>{if(e.key==='Escape')asofClose()});
addEventListener('hashchange',asofClose);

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
  }).catch(e=>{ // [DATA-00] 실패하면 비워 둠 (화면엔 '불러오지 못함')
    console.warn(code+' 기록을 못 불러왔어요:',e);
    TEAM_DATA[code]={failed:true,players:[]};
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

loadBase().then(()=>{DATA_STATE='ok';route()}).catch(e=>{ // [DATA-00] 못 불러오면 빈 칸 그대로 + 맨 위 배지로 알림
  console.warn('기록 데이터를 못 불러왔어요:',e);DATA_STATE='fail';
  const b=document.querySelector('.badge');if(b){b.textContent='불러오기 실패';b.title=b.ariaLabel='기록 데이터를 불러오지 못함 · 새로고침 해 보기';b.classList.add('fail')}
  route()});
