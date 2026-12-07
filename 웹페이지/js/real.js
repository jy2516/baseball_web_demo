/* ===== 실제 데이터 연결 =====
 * GitHub Actions가 매일 KBO 공식 사이트에서 모아 둔 ../data/*.json을 불러와
 * 샘플 데이터를 바꿔 끼워요. 불러오기에 실패하면 샘플 그대로 보여줘요.
 * 실제 데이터가 있는 구단: REAL_TEAMS (구단을 늘리면 여기에 코드만 추가)
 */
const REAL_TEAMS=['lg'];
const DATA_URL='../data/';
let REAL=null; // 불러온 실제 데이터 (일정·갱신 시각 등)

async function loadReal(){
  const get=p=>fetch(DATA_URL+p,{cache:'no-cache'}).then(r=>{if(!r.ok)throw new Error(p+' '+r.status);return r.json()});
  const [league,schedule,meta]=await Promise.all([get('league.json'),get('schedule.json'),get('meta.json').catch(()=>({}))]);
  const teams={};
  for(const code of REAL_TEAMS){
    const [t,p]=await Promise.all([get(`teams/${code}/team.json`),get(`teams/${code}/players.json`)]);
    teams[code]={t,p};
  }
  REAL={league,schedule,meta};

  // 홈 순위: KBO 공식 순위 그대로 (순서·게임차 모두 공식)
  const st=league.standings[String(league.season)]||[];
  STANDINGS.splice(0,STANDINGS.length,...st.map(s=>({code:s.team,g:s.g,w:s.w,d:s.d,l:s.l,pct:s.pct,gb:s.gb})));

  // 경기 일정: 공식 일정·결과·구장 (하루 최대 5경기)
  gamesOn=dateStr=>(schedule.games[dateStr]||[]).slice(0,5);
  schedDate=null; // 실제 일정 기준으로 '경기가 있는 첫날'을 다시 고르도록

  for(const code of REAL_TEAMS){
    const {t,p}=teams[code];
    TEAM_DATA[code]={
      season:{year:league.season,...t.season},
      monthly:t.monthly.map(m=>({m:m.m,pct:m.pct,rank:m.rank})),
      tenYears:t.tenYears.map(y=>({y:y.y,rank:y.rank})),
      players:p.players.map(x=>({...x,no:x.no??'-',pitchMix:null,
        // 추세 그래프는 1군 기록만 (퓨처스 기록은 기본 기록 표에만)
        seasons:x.seasons.map(s=>({...s,
          g:s.G,w:s.W,era:s.ERA,so:s.SO,avg:s.AVG,h:s.H,hr:s.HR,rbi:s.RBI}))})),
      real:true,
    };
    for(let i=UPCOMING.length-1;i>=0;i--) if(UPCOMING[i].player.startsWith(code+'-')) UPCOMING.splice(i,1);
    UPCOMING.unshift(...t.upcoming.map(u=>({player:u.player,title:u.title,left:u.left})));
  }
  const b=document.querySelector('.badge');
  if(b&&meta.updated_at){const d=new Date(meta.updated_at);b.textContent=`LG 실데이터 · ${d.getMonth()+1}/${d.getDate()} 갱신`;b.title='KBO 공식 사이트 기준';}
}
loadReal().then(route).catch(e=>console.warn('실제 데이터를 못 불러와 샘플로 보여줘요:',e));
