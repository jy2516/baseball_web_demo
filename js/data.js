/* ===== 데모용 데이터 =====
 * 모든 수치는 구성 점검용 샘플이에요. 실제 데이터로 바꿀 때는 이 파일만 교체하면 돼요.
 * 구단 코드(code)를 기준으로 화면이 그려지므로, 다른 구단은 active:true + 데이터 추가로 확장해요.
 */
const TEAMS = [
  {code:'lg',      name:'LG',  full:'LG 트윈스',     color:'#C30452', active:true},
  {code:'doosan',  name:'두산', full:'두산 베어스',    color:'#131230', active:true},
  {code:'kia',     name:'KIA', full:'KIA 타이거즈',   color:'#EA0029'},
  {code:'samsung', name:'삼성', full:'삼성 라이온즈',  color:'#074CA1'},
  {code:'lotte',   name:'롯데', full:'롯데 자이언츠',  color:'#041E42'},
  {code:'hanwha',  name:'한화', full:'한화 이글스',    color:'#FF6600'},
  {code:'ssg',     name:'SSG', full:'SSG 랜더스',     color:'#CE0E2D'},
  {code:'nc',      name:'NC',  full:'NC 다이노스',    color:'#315288'},
  {code:'kt',      name:'KT',  full:'KT 위즈',       color:'#000000'},
  {code:'kiwoom',  name:'키움', full:'키움 히어로즈',  color:'#820024'},
];

/* 리그 순위 (샘플) */
const STANDINGS = [
  ['kt',144,90,5,49],['samsung',144,83,3,58],['kia',144,79,2,63],['lg',144,78,1,65],['doosan',144,73,5,66],
  ['ssg',144,65,5,74],['lotte',144,64,3,77],['nc',144,64,2,78],['hanwha',144,57,4,83],['kiwoom',144,50,4,90]
].map(([code,g,w,d,l])=>({code,g,w,d,l,pct:w/(w+l)})).sort((a,b)=>b.pct-a.pct);

/* 구장 (홈팀 기준) */
const STADIUMS = {lg:'잠실', doosan:'잠실', kia:'광주', samsung:'대구', lotte:'사직', hanwha:'대전', ssg:'문학', nc:'창원', kt:'수원', kiwoom:'고척'};

/* 경기 일정 (샘플): 날짜마다 같은 결과가 나오도록 날짜로 섞어서 만듦. 하루 최대 5경기 */
function gamesOn(dateStr){
  const d=new Date(dateStr+'T00:00:00'); if(d.getDay()===1) return []; // 월요일은 경기 없음
  let seed=+dateStr.replace(/-/g,''); const rnd=()=>{seed=(seed*9301+49297)%233280;return seed/233280};
  const codes=TEAMS.map(t=>t.code).sort(()=>rnd()-.5);
  const n=rnd()<.2?4:5, today=new Date(); today.setHours(0,0,0,0);
  const games=[];
  for(let i=0;i<n;i++){const away=codes[i*2], home=codes[i*2+1];
    const done=d<today, a=Math.floor(rnd()*10), h=Math.floor(rnd()*10);
    games.push({away, home, stadium:STADIUMS[home], time:i===0&&d.getDay()!==0&&d.getDay()!==6?'18:30':(d.getDay()===0||d.getDay()===6?'17:00':'18:30'), score:done?`${a} : ${h}`:null});}
  return games;
}

const NEWS = [
  {title:'LG 트윈스, 2027 시즌 스프링캠프 일정 발표', tag:'뉴스'},
  {title:'통산 2000안타까지 12개 남은 선수는?', tag:'기록'},
  {title:'비시즌 FA 시장 동향 정리', tag:'뉴스'},
];

/* 구단별 상세 데이터 — 지금은 LG만 있음 */
const TEAM_DATA = {
  lg: {
    season: {year:2026, rank:4, w:78, d:1, l:65},
    monthly: [ // 시즌 중 월별 승률·순위
      {m:'3월',pct:.600,rank:3},{m:'4월',pct:.560,rank:4},{m:'5월',pct:.520,rank:5},{m:'6월',pct:.580,rank:4},
      {m:'7월',pct:.540,rank:4},{m:'8월',pct:.530,rank:4},{m:'9월',pct:.550,rank:4}],
    tenYears: [ // 비시즌 최근 10년 순위
      {y:2017,rank:6},{y:2018,rank:8},{y:2019,rank:4},{y:2020,rank:4},{y:2021,rank:3},
      {y:2022,rank:2},{y:2023,rank:1},{y:2024,rank:3},{y:2025,rank:1},{y:2026,rank:4}],
    players: buildPlayers('lg'),
  },
  doosan: {
    season: {year:2026, rank:5, w:73, d:5, l:66},
    monthly: [
      {m:'3월',pct:.450,rank:7},{m:'4월',pct:.520,rank:6},{m:'5월',pct:.560,rank:4},{m:'6월',pct:.500,rank:5},
      {m:'7월',pct:.550,rank:5},{m:'8월',pct:.510,rank:5},{m:'9월',pct:.530,rank:5}],
    tenYears: [
      {y:2017,rank:2},{y:2018,rank:1},{y:2019,rank:1},{y:2020,rank:3},{y:2021,rank:4},
      {y:2022,rank:9},{y:2023,rank:5},{y:2024,rank:4},{y:2025,rank:9},{y:2026,rank:5}],
    players: buildPlayers('doosan'),
  }
};

/* 샘플 선수 생성 (이름은 자리표시) */
function buildPlayers(team){
  const list=[]; let id=1;
  const rnd=(s)=>{let x=Math.sin(s)*10000;return x-Math.floor(x)};
  const mk=(squad,pos,n)=>{for(let i=1;i<=n;i++){
    const pid=team+'-'+(id++), isP=pos==='투수', seed=id*7+team.length*101;
    const years=[2022,2023,2024,2025,2026].slice(Math.floor(rnd(seed)*3)); // 일부는 5년 미만
    const seasons=years.map((y,k)=>isP?{
      y, g:20+Math.round(rnd(seed+k)*40), era:+(2.8+rnd(seed+k*3)*2.4).toFixed(2),
      k9:+(6+rnd(seed+k*5)*4).toFixed(1), ip:+(40+rnd(seed+k*7)*120).toFixed(1), w:Math.round(rnd(seed+k)*12), so:Math.round(40+rnd(seed+k*2)*120)
    }:{
      y, g:60+Math.round(rnd(seed+k)*80), avg:+(.230+rnd(seed+k*3)*.090).toFixed(3),
      ops:+(.620+rnd(seed+k*5)*.300).toFixed(3), hr:Math.round(rnd(seed+k*7)*28), h:Math.round(60+rnd(seed+k)*110), rbi:Math.round(20+rnd(seed+k*4)*70)
    });
    list.push({id:pid, team, squad, pos, no:10+id, name:`${squad} ${pos} ${i}`, seasons,
      pitchMix: isP? [['직구',45],['슬라이더',25],['체인지업',18],['커브',12]] : null});
  }};
  mk('1군','투수',7); mk('1군','포수',2); mk('1군','내야수',5); mk('1군','외야수',4);
  mk('2군','투수',4); mk('2군','내야수',2); mk('2군','외야수',2);
  return list;
}

/* 다가오는 기록 (샘플) */
const UPCOMING = [
  {player:'lg-1', title:'통산 1000탈삼진', left:'18개'},
  {player:'lg-11', title:'통산 1500안타', left:'12개'},
  {player:'lg-12', title:'통산 200홈런', left:'4개'},
  {player:'lg-3', title:'통산 100승', left:'3승'},
  {player:'doosan-2', title:'통산 500경기 등판', left:'7경기'},
  {player:'doosan-15', title:'통산 300도루', left:'5개'},
];

/* 플레이북: id는 기록 탭 용어 링크의 목적지 */
const PLAYBOOK = {
  pitch: {title:'구종 분석', items:[
    {id:'fastball',  name:'직구 (포심 패스트볼)', body:'가장 빠르고 곧게 들어오는 공. 회전이 많아 덜 떨어지는 것처럼 보여요.'},
    {id:'slider',    name:'슬라이더', body:'빠르게 오다 투수 반대쪽 옆으로 휘는 공. 같은 손 타자 바깥으로 빠져 헛스윙을 유도해요.'},
    {id:'curve',     name:'커브', body:'크게 위에서 아래로 떨어지는 느린 공. 직구와 속도 차이로 타이밍을 뺏어요.'},
    {id:'changeup',  name:'체인지업', body:'직구처럼 던지지만 느리게 가라앉는 공. 반대 손 타자에게 많이 써요.'},
    {id:'fork',      name:'포크볼 (스플리터)', body:'검지·중지를 벌려 잡아 홈플레이트 앞에서 뚝 떨어지는 공.'},
  ], links:[ // 볼만한 외부 자료 (새 창으로 열림)
    // 2026-12-08 링크를 열어 제목·설명이 실제 내용과 맞는지 점검함
    {name:'공이 움직이는 이유 (Why Pitches Move)', head:'커브는 왜 휠까? 회전을 직접 바꿔 보며 이해하는 구종', src:'Trajectory Simulator', ic:'↷', url:'https://skill-vis.github.io/MyTrajectorySimulator/article/why-pitches-curve-en.html', desc:'회전축 슬라이더로 직구·커브·스위퍼 등 구종별 궤적이 어떻게 바뀌는지 보는 인터랙티브 글 (영문)'},
    {name:'ESPN 투구 해부 제작기 (Anatomy of a Pitch)', head:'ESPN은 투수의 주무기를 어떻게 보여줬나, 인터랙티브 제작기', src:'Viget', ic:'⏱', url:'https://www.viget.com/work/anatomy-of-a-pitch', desc:'애리조나 투수들의 주무기를 네 방향 영상과 투구 동작으로 풀어낸 ESPN 인터랙티브를 제작사가 소개한 글 (영문)'},
    {name:'Baseball Savant 피처 플링코 (Pitcher Plinko)', head:'투수의 한 시즌, 공을 떨어뜨리듯 결과로 갈라 보기', src:'Baseball Savant', ic:'⋮', url:'https://baseballsavant.mlb.com/visuals/pitch-plinko', desc:'시즌을 골라 투수의 투구 결과가 갈라지는 모습을 애니메이션으로 보는 MLB 공식 시각화 (영문)'},
  ]},
  tactic: {title:'작전 분석', items:[
    {id:'bunt',     name:'희생번트', body:'타자가 아웃되는 대신 주자를 한 베이스 보내는 작전.'},
    {id:'hitrun',   name:'히트앤런', body:'투구와 동시에 주자가 뛰고 타자는 무조건 쳐서 병살을 피하는 작전.'},
    {id:'steal',    name:'도루', body:'투수가 던지는 사이 다음 베이스를 훔치는 플레이.'},
    {id:'shift',    name:'수비 시프트', body:'타자의 타구 방향에 맞춰 수비 위치를 옮기는 전략.'},
  ]},
  concept: {title:'야구 사전', items:[
    {id:'era',  name:'평균자책점 (ERA)', body:'9이닝 동안 투수가 내준 평균 자책점. 낮을수록 좋아요.'},
    {id:'k9',   name:'9이닝당 탈삼진 (K/9)', body:'9이닝 기준 탈삼진 수. 투수가 스스로 아웃을 잡는 힘을 보여줘요.'},
    {id:'ip',   name:'이닝 (IP)', body:'투수가 던진 이닝 수. 아웃 하나가 1/3이닝이라, 5 1/3은 5이닝에 아웃 하나를 더 잡았다는 뜻이에요 (KBO 공식 표기).'},
    {id:'avg',  name:'타율 (AVG)', body:'안타 ÷ 타수. 가장 익숙한 타격 지표.'},
    {id:'iso',  name:'순장타율 (ISO)', body:'장타율 − 타율. 단타를 빼고 2루타·3루타·홈런으로 얼마나 멀리 치는지만 보여줘요. 0.200이 넘으면 장타력이 좋은 편이에요.'},
    {id:'ops',  name:'OPS', body:'출루율 + 장타율. 출루 능력과 장타력을 한 번에 보여줘요.'},
    {id:'hr',   name:'홈런 (HR)', body:'타구가 담장을 넘겨 한 번에 홈까지 들어오는 안타.'},
    {id:'war',  name:'WAR', body:'대체 선수보다 팀에 몇 승을 더 안겼는지 나타내는 종합 지표.'},
    {id:'whip', name:'WHIP', body:'이닝당 내준 볼넷+안타 수. 낮을수록 주자를 덜 내보내요.'},
  ]},
  saber: {title:'세이버메트릭스', items:[
    {id:'fip',   name:'FIP (수비 무관 평균자책점)', body:'수비와 운을 빼고 투수가 직접 책임지는 결과(홈런·볼넷·몸에 맞는 공·삼진)만으로 평균자책점처럼 나타낸 값. (13×홈런 + 3×(볼넷+몸에 맞는 공) − 2×삼진) ÷ 이닝에 리그 평균자책점과 맞추는 상수(보통 3 안팎)를 더해요. 상수는 기관마다 조금씩 달라요. ERA보다 FIP가 많이 낮으면 수비·운이 따라주지 않았다는 뜻으로 봐요.'},
    {id:'kpct',  name:'K% (탈삼진 비율)', body:'상대한 타자 중 삼진으로 잡은 비율. 탈삼진 ÷ 상대 타자 수. 9이닝당 탈삼진(K/9)보다 공정해서 요즘 많이 써요. KBO에서 20%가 넘으면 삼진을 잘 잡는 편이에요.'},
    {id:'bbpct', name:'BB% (볼넷 비율)', body:'상대한 타자 중 볼넷을 내준 비율. 볼넷 ÷ 상대 타자 수. 낮을수록 제구가 좋아요.'},
    {id:'kbbpct',name:'K-BB%', body:'K%에서 BB%를 뺀 값. 삼진은 많이, 볼넷은 적게 하는 투수일수록 높아요. 투수 실력을 한 숫자로 빠르게 볼 때 써요.'},
    {id:'oavg',  name:'피안타율', body:'투수를 상대한 타자들의 타율. 낮을수록 안타를 덜 맞았다는 뜻이에요 (KBO 공식 기록).'},
    {id:'qs',    name:'퀄리티스타트 (QS)', body:'선발투수가 6이닝 이상 던지며 3자책점 이하로 막은 경기. 선발이 제 몫을 했는지 보는 기록이에요.'},
  ], links:[ // 기사·자료는 정연이 추가 예정
    {name:'Baseball Savant 일러스트레이터 (Savant Illustrator)', head:'MLB 공식 데이터로 나만의 야구 차트 만들기', src:'Baseball Savant', ic:'◎', url:'https://baseballsavant.mlb.com/illustrator', desc:'30여 가지 차트 틀에 Statcast 데이터를 넣어 직접 시각화하고 무료로 내보낼 수 있는 도구 (영문)'},
  ]},
};

/* 구단 공식 홈페이지 (KBO 공식 홈페이지에 걸린 주소 그대로) */
const HOMEPAGES = {lg:'http://www.lgtwins.com/', doosan:'http://www.doosanbears.com/', kia:'http://www.tigers.co.kr/', samsung:'http://www.samsunglions.com/',
  lotte:'http://www.giantsclub.com/html/', hanwha:'http://www.hanwhaeagles.co.kr/', ssg:'http://www.ssglanders.com/', nc:'https://www.ncdinos.com/',
  kt:'http://www.ktwiz.co.kr/sports/site/baseball/main.do', kiwoom:'http://www.heroesbaseball.co.kr/index.do'};
/* 홈 '야구 뉴스·커뮤니티' 링크 (새 창): KBO 공식 → 네이버 → 다음 → 야구공작소 → 엠팍 */
const HOME_LINKS = [
  {name:'KBO 공식 최신 뉴스', url:'https://www.koreabaseball.com/MediaNews/News/BreakingNews/List.aspx', murl:'https://m.koreabaseball.com/News/BreakingNews/List.aspx', desc:'KBO 공식 홈페이지 뉴스'},
  {name:'네이버 스포츠 야구', url:'https://sports.news.naver.com/kbaseball/index', desc:'KBO 뉴스·중계·기록'},
  {name:'다음 스포츠 야구', url:'https://sports.daum.net/baseball', desc:'KBO 뉴스·일정'},
  {name:'야구공작소', url:'https://yagongso.com/', desc:'세이버메트릭스·분석 칼럼'},
  {name:'MLB파크 한국야구 게시판', url:'https://mlbpark.donga.com/mp/b.php?b=kbotown', desc:'엠팍 · 국내 야구 커뮤니티'},
];
const LINKS = [
  {name:'KBO 공식 홈페이지', url:'https://www.koreabaseball.com/'},
];
