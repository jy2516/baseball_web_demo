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
    {id:'fastball',  name:'직구 (포심 패스트볼)', tip:'가장 빠르고 곧게 들어오는 공. 역회전이 많아 타자 눈에는 떠오르는 것처럼 보인다.', body:'가장 빠르고 곧게 들어오는 공. 실밥 네 줄이 회전에 걸려 역회전이 많아서, 타자 눈에는 덜 떨어지고 떠오르는 것처럼 보인다. 대부분 투수의 기본 구종이다.'},
    {id:'twoseam',   name:'투심 (싱커)', body:'직구 계열이지만 실밥 두 줄을 잡아 던져, 투수 팔 쪽으로 휘면서 살짝 가라앉는 공. 배트 아래쪽에 맞아 땅볼이 많이 나온다. 아래로 더 떨어지면 싱커라고 부른다.'},
    {id:'cutter',    name:'커터 (컷 패스트볼)', body:'직구처럼 빠르게 오다 마지막에 투수 반대쪽으로 짧게 꺾이는 공. 슬라이더보다 빠르고 덜 휘어서, 배트 중심을 살짝 비껴가게 만든다.'},
    {id:'slider',    name:'슬라이더', body:'직구보다 조금 느리게 오다 투수 반대쪽 옆으로 휘며 떨어지는 공. 같은 손 타자 바깥으로 빠져 헛스윙을 유도한다.'},
    {id:'sweeper',   name:'스위퍼', body:'슬라이더의 한 종류로, 아래로는 덜 떨어지고 옆으로 크게 쓸고 지나가는 공. MLB 기준 옆 움직임이 보통 슬라이더의 두 배가 넘는다. 최근 KBO에서도 외국인 투수를 중심으로 많이 던진다.'},
    {id:'curve',     name:'커브', body:'위에서 아래로 크게 떨어지는 느린 공. 직구와 속도 차이로 타이밍을 뺏는다.'},
    {id:'changeup',  name:'체인지업', body:'직구와 같은 팔 동작으로 던지지만 느리게 오다 가라앉는 공. 타자가 직구 타이밍에 나오게 만든다. 반대 손 타자에게 많이 쓴다.'},
    {id:'fork',      name:'포크볼 (스플리터)', body:'검지·중지를 벌려 잡아 회전을 줄인 공. 직구처럼 오다 홈플레이트 앞에서 뚝 떨어진다. 손가락을 덜 벌리고 더 빠르게 던지면 스플리터라고 부른다.'},
  ], links:[ // 볼만한 외부 자료 (새 창으로 열림)
    // 2026-12-08 링크를 열어 제목·설명이 실제 내용과 맞는지 점검함
    {name:'공이 움직이는 이유 (Why Pitches Move)', head:'커브는 왜 휠까? 회전을 직접 바꿔 보며 이해하는 구종', src:'Trajectory Simulator', ic:'↷', url:'https://skill-vis.github.io/MyTrajectorySimulator/article/why-pitches-curve-en.html', desc:'회전축 슬라이더로 직구·커브·스위퍼 등 구종별 궤적이 어떻게 바뀌는지 보는 인터랙티브 글 (영문)'},
    {name:'ESPN 투구 해부 제작기 (Anatomy of a Pitch)', head:'ESPN은 투수의 주무기를 어떻게 보여줬나, 인터랙티브 제작기', src:'Viget', ic:'⏱', url:'https://www.viget.com/work/anatomy-of-a-pitch', desc:'애리조나 투수들의 주무기를 네 방향 영상과 투구 동작으로 풀어낸 ESPN 인터랙티브를 제작사가 소개한 글 (영문)'},
    {name:'Baseball Savant 피처 플링코 (Pitcher Plinko)', head:'투수의 한 시즌, 공을 떨어뜨리듯 결과로 갈라 보기', src:'Baseball Savant', ic:'⋮', url:'https://baseballsavant.mlb.com/visuals/pitch-plinko', desc:'시즌을 골라 투수의 투구 결과가 갈라지는 모습을 애니메이션으로 보는 MLB 공식 시각화 (영문)'},
  ]},
  tactic: {title:'작전 분석', items:[
    {id:'bunt',     name:'희생번트', body:'타자가 배트를 대 공을 굴려, 자기는 아웃되는 대신 주자를 한 베이스 보내는 작전.'},
    {id:'squeeze',  name:'스퀴즈', body:'3루 주자가 홈으로 뛰고 타자가 번트를 대 점수를 내는 작전. 타자가 번트를 못 대면 주자가 홈에서 잡히기 쉬워 위험하다.'},
    {id:'buster',   name:'버스터', body:'번트 자세를 잡았다가 수비가 앞으로 나오면 배트를 당겨 강하게 치는 작전. 번트를 막으러 다가온 내야수 사이로 타구를 보낸다.'},
    {id:'hitrun',   name:'히트앤런', body:'투구와 동시에 주자가 뛰고 타자는 어떤 공이든 쳐서 맞히는 작전. 땅볼이 나와도 주자가 이미 뛰고 있어 병살을 피할 수 있다.'},
    {id:'runhit',   name:'런앤히트', body:'주자는 도루하듯 뛰고, 타자는 좋은 공일 때만 치는 작전. 히트앤런과 달리 타자가 공을 고를 수 있다.'},
    {id:'steal',    name:'도루', body:'투수가 던지는 사이 다음 베이스를 훔치는 플레이. 주자 두 명이 함께 뛰면 더블 스틸이라고 한다.'},
    {id:'pickoff',  name:'견제', body:'투수가 타자 대신 베이스로 공을 던져 주자를 묶어두거나 잡는 플레이. 주자가 베이스에서 멀리 나가 도루를 노리는 것을 막는다.'},
    {id:'ibb',      name:'고의4구', body:'강타자와 승부를 피하려 일부러 볼넷으로 내보내는 작전. KBO는 공 네 개를 던지지 않고 감독이 심판에게 알리면 바로 1루로 보낸다 (자동 고의4구).'},
    {id:'pinch',    name:'대타·대주자', body:'승부처에서 타자나 주자를 다른 선수로 바꾸는 작전. 한 번 빠진 선수는 그 경기에 다시 나올 수 없다.'},
    {id:'shift',    name:'수비 시프트', body:'타자의 타구 방향에 맞춰 수비 위치를 옮기는 전략. KBO는 2024년부터 극단적인 시프트를 제한해, 투구 때 내야수 네 명이 2루 베이스 양쪽에 두 명씩 서야 한다.'},
  ]},
  concept: {title:'야구 사전', items:[
    {id:'era',  name:'평균자책점 (ERA)', formula:'자책점 × 9 ÷ 이닝', body:'9이닝 동안 투수가 내준 평균 자책점. 낮을수록 좋다.'},
    {id:'k9',   name:'9이닝당 탈삼진 (K/9)', formula:'탈삼진 × 9 ÷ 이닝', body:'9이닝 기준 탈삼진 수. 투수가 스스로 아웃을 잡는 힘을 보여준다.'},
    {id:'ip',   name:'이닝 (IP)', body:'투수가 던진 이닝 수. 아웃 하나가 1/3이닝이라, 5 1/3은 5이닝에 아웃 하나를 더 잡았다는 뜻이다 (KBO 공식 표기).'},
    {id:'avg',  name:'타율 (AVG)', formula:'안타 ÷ 타수', body:'가장 익숙한 타격 지표.'},
    {id:'iso',  name:'순장타율 (ISO)', formula:'장타율 − 타율', body:'단타를 빼고 2루타·3루타·홈런으로 얼마나 멀리 치는지만 보여준다. 0.200이 넘으면 장타력이 좋은 편이다.'},
    {id:'ops',  name:'OPS', formula:'출루율 + 장타율', body:'출루 능력과 장타력을 한 번에 보여준다.'},
    {id:'hr',   name:'홈런 (HR)', body:'타구가 담장을 넘겨 한 번에 홈까지 들어오는 안타.'},
    {id:'war',  name:'WAR', body:'대체 선수보다 팀에 몇 승을 더 안겼는지 나타내는 종합 지표.'},
    {id:'whip', name:'WHIP', formula:'(볼넷 + 안타) ÷ 이닝', body:'이닝당 내보낸 주자 수. 낮을수록 주자를 덜 내보낸다.'},
    {id:'obp',  name:'출루율 (OBP)', formula:'(안타 + 볼넷 + 몸에 맞는 공) ÷ (타수 + 볼넷 + 몸에 맞는 공 + 희생플라이)', body:'타석에 나와 안타·볼넷·몸에 맞는 공으로 살아 나간 비율.'},
    {id:'slg',  name:'장타율 (SLG)', formula:'(단타 + 2×2루타 + 3×3루타 + 4×홈런) ÷ 타수', body:'타수당 진루한 루타 수. 멀리 치는 힘을 보여준다.'},
    {id:'babip',name:'BABIP (인플레이 타구 타율)', formula:'(안타 − 홈런) ÷ (타수 − 삼진 − 홈런 + 희생플라이)', tip:'그라운드 안으로 친 공이 안타가 된 비율. 보통 .300 안팎이라, 많이 벗어나면 운의 영향일 수 있다.', body:'홈런과 삼진을 빼고, 그라운드 안으로 친 공이 안타가 된 비율. 보통 .300 안팎이다. 평소보다 많이 높거나 낮으면 운이 따랐거나 안 따랐을 수 있다.'},
    {id:'bbk',  name:'BB/K', formula:'볼넷 ÷ 삼진', body:'타자의 선구안을 보여준다. 1에 가까울수록 삼진만큼 볼넷을 얻어내는 타자다.'},
    {id:'kbb',  name:'K/BB', formula:'탈삼진 ÷ 볼넷', body:'투수 기록. 높을수록 볼넷 없이 삼진을 잘 잡는다. 3이 넘으면 좋은 편이다.'},
    {id:'per9', name:'BB/9 · H/9 · HR/9', formula:'볼넷(안타·홈런) × 9 ÷ 이닝', body:'9이닝 동안 내준 볼넷·안타·홈런 수. 모두 낮을수록 좋다.'},
    {id:'oavg',   name:'피안타율', formula:'피안타 ÷ 상대 타수', body:'투수를 상대한 타자들의 타율. 낮을수록 안타를 덜 맞았다는 뜻이다 (KBO 공식 기록).'},
    {id:'qs',     name:'퀄리티스타트 (QS)', body:'선발투수가 6이닝 이상 던지며 3자책점 이하로 막은 경기. 선발이 제 몫을 했는지 보는 기록이다.'},
    {id:'save', name:'세이브·홀드', tip:'세이브는 리드를 지켜 경기를 끝낸 구원투수, 홀드는 리드를 지킨 채 넘긴 중간 계투의 기록. 동점·역전을 내주면 블론세이브다.', body:'세이브는 리드를 끝까지 지키고 경기를 마무리한 구원투수의 기록, 홀드는 리드를 지킨 채 다음 투수에게 넘긴 중간 계투의 기록이다. 세이브 상황에서 동점이나 역전을 허용하면 블론세이브가 된다.'},
    {id:'abs',  name:'ABS (자동 투구 판정)', body:'카메라가 공의 위치를 추적해 스트라이크·볼을 판정하는 시스템. KBO가 2024년 1군에 세계 최초로 도입했다.'},
    {id:'clock',name:'피치클락', body:'투수가 공을 던지기까지 시간을 재는 규정. 2026년 KBO는 주자가 없으면 18초, 있으면 23초 안에 던져야 하고, 어기면 볼 하나가 선언된다.'},
  ]},
  saber: {title:'세이버메트릭스', intro:'야구 기록을 통계로 분석해, 수비와 운의 영향을 덜어내고 선수의 실제 실력을 보려는 지표들이다. 전통 기록인 타율은 단타와 홈런을 똑같이 안타 하나로 세고, 타점·승리는 동료 선수에 따라 달라진다. 세이버메트릭스는 각 결과가 실제 득점과 승리에 얼마나 기여했는지에 따라 무게를 달리 매긴다.', items:[
    {id:'fip',   name:'FIP (수비 무관 평균자책점)', formula:'(13×홈런 + 3×(볼넷 + 몸에 맞는 공) − 2×삼진) ÷ 이닝 + 상수', tip:'수비·운을 빼고 홈런·볼넷·몸에 맞는 공·삼진만으로 매긴 평균자책점. ERA보다 많이 낮으면 수비·운이 따르지 않았다는 뜻이다.', body:'수비와 운을 빼고 투수가 직접 책임지는 결과(홈런·볼넷·몸에 맞는 공·삼진)만으로 평균자책점처럼 나타낸 값. 상수는 리그 평균자책점과 맞추는 값(보통 3 안팎)이라 기관마다 조금씩 다르다. ERA보다 FIP가 많이 낮으면 수비·운이 따라주지 않았다는 뜻으로 본다.'},
    {id:'kpct',  name:'K% (탈삼진 비율)', formula:'탈삼진 ÷ 상대 타자 수 × 100', tip:'상대한 타자 중 삼진으로 잡은 비율. KBO에서 20%가 넘으면 삼진을 잘 잡는 편이다.', body:'상대한 타자 중 삼진으로 잡은 비율. 9이닝당 탈삼진(K/9)보다 공정해서 요즘 많이 쓴다. KBO에서 20%가 넘으면 삼진을 잘 잡는 편이다.'},
    {id:'bbpct', name:'BB% (볼넷 비율)', formula:'볼넷 ÷ 상대 타자 수 × 100', body:'상대한 타자 중 볼넷을 내준 비율. 낮을수록 제구가 좋다.'},
    {id:'kbbpct',name:'K-BB%', formula:'K% − BB%', body:'삼진은 많이, 볼넷은 적게 하는 투수일수록 높다. 투수 실력을 한 숫자로 빠르게 볼 때 쓴다.'},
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

/* [GAME-02] 2026 구단별 레전드 경기: 기사로 날짜·점수 확인, 영상은 TVING 공식 유튜브 하이라이트 (yt = 영상 id) */
const LEGEND_GAMES = [
  {team:'samsung', date:'11/8 KS 5차전', score:'KT 1 : 12 삼성',   title:'12년 만의 우승 확정, 5회 8득점 빅이닝',        yt:'H8ydwy0nGOI'},
  {team:'kt',      date:'6/20 수원',     score:'KIA 9 : 10 KT',    title:'9회말 5점 차 뒤집기, 힐리어드 끝내기',          yt:'__NH6DQasHw'},
  {team:'lg',      date:'5/27 사직',     score:'LG 8 : 6 롯데',    title:'1:6 열세에서 대타 문정빈 역전 3루타',           yt:'XMaXYf7-0Yc'},
  {team:'kia',     date:'8/25 광주',     score:'롯데 5 : 8 KIA',   title:'9회말 2사 만루, 대타 이호연 끝내기 만루포',     yt:'SIZbcmiOQUs'},
  {team:'doosan',  date:'5/16 잠실',     score:'롯데 9 : 10 두산', title:'9회 동점포 맞고도 연장 11회 강승호 끝내기',    yt:'FaJDs51xcTU'},
  {team:'nc',      date:'9/2 창원',      score:'KIA 2 : 3 NC',     title:'9회말 2사 만루, 김형준 끝내기 밀어내기 볼넷',   yt:'G9D2f8QL8gw'},
  {team:'hanwha',  date:'8/21 대전',     score:'LG 11 : 15 한화',  title:'0:9에서 20안타로 뒤집은 대역전',               yt:'giJXwEx1Qxo'},
  {team:'ssg',     date:'5/16 인천',     score:'LG 3 : 4 SSG',     title:'9회말 최정 동점, 채현우 데뷔 첫 끝내기',        yt:'7B9W_qzaB9M'},
  {team:'lotte',   date:'8/18 사직',     score:'키움 10 : 15 롯데', title:'0:8로 지던 7회에만 13득점',                   yt:'DmiJoYqiAY8'},
  {team:'kiwoom',  date:'8/23 고척',     score:'KIA 7 : 8 키움',   title:'9회말 6득점, 김재현 끝내기 만루포',             yt:'qYjBShMMsJ4'},
];
