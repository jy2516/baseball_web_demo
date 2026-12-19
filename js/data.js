/* ===== 기본 틀 =====
 * [DATA-00] 가짜(샘플) 기록은 절대 화면에 보여 주지 않아요. 실제 데이터(js/real.js가 data/*.json에서 불러옴)가 오기 전이나
 * 못 불러왔을 때는 빈 칸으로 두고 '불러오는 중' / '불러오지 못함'을 그대로 알려요.
 * 여기에는 구단 이름·색·구장처럼 바뀌지 않는 정보와 플레이북 글만 둬요.
 */
const TEAMS = [
  {code:'lg',      name:'LG',  full:'LG 트윈스',     color:'#C30452'},
  {code:'doosan',  name:'두산', full:'두산 베어스',    color:'#131230'},
  {code:'kia',     name:'KIA', full:'KIA 타이거즈',   color:'#EA0029'},
  {code:'samsung', name:'삼성', full:'삼성 라이온즈',  color:'#074CA1'},
  {code:'lotte',   name:'롯데', full:'롯데 자이언츠',  color:'#041E42'},
  {code:'hanwha',  name:'한화', full:'한화 이글스',    color:'#FF6600'},
  {code:'ssg',     name:'SSG', full:'SSG 랜더스',     color:'#CE0E2D'},
  {code:'nc',      name:'NC',  full:'NC 다이노스',    color:'#315288'},
  {code:'kt',      name:'KT',  full:'KT 위즈',       color:'#000000'},
  {code:'kiwoom',  name:'키움', full:'키움 히어로즈',  color:'#820024'},
];

/* 리그 순위: 실제 데이터(league.json)로 채움. 오기 전엔 비어 있음 */
const STANDINGS = [];

/* 구장 (홈팀 기준) */
const STADIUMS = {lg:'잠실', doosan:'잠실', kia:'광주', samsung:'대구', lotte:'사직', hanwha:'대전', ssg:'문학', nc:'창원', kt:'수원', kiwoom:'고척'};

/* 경기 일정: 실제 데이터(schedule.json)가 오면 real.js가 바꿔 끼움. 오기 전엔 경기 없음 */
let gamesOn = dateStr => [];

/* 구단별 상세 데이터: 실제 데이터로만 채움 */
const TEAM_DATA = {};

/* 다가오는 기록: 실제 데이터(index.json)로만 채움 */
const UPCOMING = [];

/* [PB-09] 구장 분석: 홈구장 규격·위치. 값마다 출처를 적고, 확인하지 못한 값은 null로 비워 둬요 (지어내지 않기).
   d: 홈플레이트에서 담장까지 [좌, 좌중간, 중앙, 우중간, 우] (m) · fh: 담장 높이 · at: [위도, 경도] (scraper/weather.py와 같음)
   o: 지도에서 로고를 놓을 자리 (assets/korea-map.svg 좌표, 300×439). 수도권처럼 붙어 있으면 옆으로 빼고 선으로 이어요
   2026-12-19 출처를 열어 값 확인함. 수원은 KT 홈페이지 점검 중이라 비워 둠 (기사·블로그 값이 서로 달라 쓰지 않음) */
const PARK_INFO = [
  {n:'잠실', full:'잠실야구장', t:['lg','doosan'], at:[37.5122,127.0719], o:[178,58], d:[100,120,125,120,100], fh:null,
   f:'국내에서 가장 큰 구장. 외야가 넓어 홈런이 잘 나오지 않는다.', src:{n:'연합뉴스 (2024.10)', url:'https://www.koreatimes.co.kr/sports/20241016/kbo-postseason-series-shifts-from-bandbox-to-cavernous-stadium-dominated-by-home-runs'}},
  {n:'대구', full:'삼성라이온즈파크', t:['samsung'], at:[35.8411,128.6815], o:[250,200], d:[99.5,107,122.5,107,99.5], fh:null,
   f:'외야가 각진 팔각형 구장. 좌중간·우중간이 107m로 짧아 홈런이 많이 나온다.', src:{n:'연합뉴스 (2024.10)', url:'https://www.koreatimes.co.kr/sports/20241016/kbo-postseason-series-shifts-from-bandbox-to-cavernous-stadium-dominated-by-home-runs'}},
  {n:'대전', full:'대전 한화생명볼파크', t:['hanwha'], at:[36.3166,127.4293], o:[160,170], d:[99,115,122,112,95], fh:'우측 8m (몬스터월)',
   f:'2025년 문을 연 국내 첫 좌우 비대칭 구장. 우측이 95m로 짧은 대신 높이 8m, 길이 32m 담장이 막는다.', src:{n:'OSEN (2025.03)', url:'https://osen.co.kr/article/G1112507978'}},
  {n:'창원', full:'창원NC파크', t:['nc'], at:[35.2225,128.5822], o:[205,300], d:[101,123,122,123,101], fh:'3.3m',
   f:null, src:{n:'NC 다이노스 공식 홈페이지', url:'https://www.ncdinos.com/dinos/stadium.do'}},
  {n:'사직', full:'사직야구장', t:['lotte'], at:[35.1940,129.0615], o:[272,255], d:[95.8,null,120.5,null,95.8], fh:'6m',
   f:'2022년 홈플레이트를 2.884m 뒤로 옮기고 담장을 4.8m에서 6m로 높였다.', src:{n:'부산일보 (2022.03)', url:'https://www.busan.com/view/busan/view.php?code=20220307000032'}},
  {n:'고척', full:'고척스카이돔', t:['kiwoom'], at:[37.4982,126.8673], o:[88,52], d:[99,null,122,null,99], fh:'4m',
   f:'국내 하나뿐인 돔구장. 비가 와도 경기를 한다.', src:{n:'키움 히어로즈 공식 홈페이지', url:'https://heroesbaseball.co.kr/heroes/stadium/skydome.do'}},
  {n:'문학', full:'인천SSG랜더스필드', t:['ssg'], at:[37.4370,126.6932], o:[55,102], d:[95,null,120,null,95], fh:null,
   f:null, src:{n:'SSG 랜더스 공식 홈페이지', url:'https://www.ssglanders.com/stadium/info'}},
  {n:'수원', full:'수원KT위즈파크', t:['kt'], at:[37.2997,127.0097], o:[168,118], d:[null,null,null,null,null], fh:null,
   f:null, src:null},
  {n:'광주', full:'광주-기아 챔피언스필드', t:['kia'], at:[35.1682,126.8891], o:[115,268], d:[99,null,121,null,99], fh:null,
   f:null, src:{n:'KIA 타이거즈 공식 홈페이지', url:'https://tigers.co.kr/tigers/champions-field/team-guide'}},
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
    {name:'공이 움직이는 이유 (Why Pitches Move)', head:'커브는 왜 휠까? 회전을 직접 바꿔 보며 이해하는 구종', src:'Trajectory Simulator', ic:'↷', rank:8, url:'https://skill-vis.github.io/MyTrajectorySimulator/article/why-pitches-curve-en.html', desc:'회전축 슬라이더로 직구·커브·스위퍼 등 구종별 궤적이 어떻게 바뀌는지 보는 인터랙티브 글 (영문)'},
    {name:'ESPN 투구 해부 제작기 (Anatomy of a Pitch)', head:'ESPN은 투수의 주무기를 어떻게 보여줬나, 인터랙티브 제작기', src:'Viget', ic:'⏱', rank:9, url:'https://www.viget.com/work/anatomy-of-a-pitch', desc:'애리조나 투수들의 주무기를 네 방향 영상과 투구 동작으로 풀어낸 ESPN 인터랙티브를 제작사가 소개한 글 (영문)'},
    {name:'Baseball Savant 피처 플링코 (Pitcher Plinko)', head:'투수의 한 시즌, 공을 떨어뜨리듯 결과로 갈라 보기', src:'Baseball Savant', ic:'⋮', rank:7, url:'https://baseballsavant.mlb.com/visuals/pitch-plinko', desc:'시즌을 골라 투수의 투구 결과가 갈라지는 모습을 애니메이션으로 보는 MLB 공식 시각화 (영문)'},
  ]},
  tactic: {title:'작전 분석', items:[
    {id:'bunt',     at:'bat', g:'번트 작전', name:'희생번트', body:'타자가 배트를 대 공을 굴려, 자기는 아웃되는 대신 주자를 한 베이스 보내는 작전.'},
    {id:'squeeze',  at:'bat', g:'번트 작전', name:'스퀴즈', body:'3루 주자가 홈으로 뛰고 타자가 번트를 대 점수를 내는 작전. 타자가 번트를 못 대면 주자가 홈에서 잡히기 쉬워 위험하다.'},
    {id:'buster',   at:'bat', g:'번트 작전', name:'버스터', body:'번트 자세를 잡았다가 수비가 앞으로 나오면 배트를 당겨 강하게 치는 작전. 번트를 막으러 다가온 내야수 사이로 타구를 보낸다.'},
    {id:'hitrun',   at:'run', g:'주자와 함께 뛰기', name:'히트앤런', body:'투구와 동시에 주자가 뛰고 타자는 어떤 공이든 쳐서 맞히는 작전. 땅볼이 나와도 주자가 이미 뛰고 있어 병살을 피할 수 있다.'},
    {id:'runhit',   at:'run', g:'주자와 함께 뛰기', name:'런앤히트', body:'주자는 도루하듯 뛰고, 타자는 좋은 공일 때만 치는 작전. 히트앤런과 달리 타자가 공을 고를 수 있다.'},
    {id:'steal',    at:'run', g:'주자와 함께 뛰기', name:'도루', body:'투수가 던지는 사이 다음 베이스를 훔치는 플레이. 주자 두 명이 함께 뛰면 더블 스틸이라고 한다.'},
    {id:'pickoff',  at:'def', g:'수비 작전', name:'견제', body:'투수가 타자 대신 베이스로 공을 던져 주자를 묶어두거나 잡는 플레이. 주자가 베이스에서 멀리 나가 도루를 노리는 것을 막는다.'},
    {id:'ibb',      at:'def', g:'수비 작전', name:'고의4구', body:'강타자와 승부를 피하려 일부러 볼넷으로 내보내는 작전. KBO는 공 네 개를 던지지 않고 감독이 심판에게 알리면 바로 1루로 보낸다 (자동 고의4구).'},
    {id:'pinch',    at:'bench', g:'선수 교체', name:'대타·대주자', body:'승부처에서 타자나 주자를 다른 선수로 바꾸는 작전. 한 번 빠진 선수는 그 경기에 다시 나올 수 없다.'},
    {id:'shift',    at:'def', g:'수비 작전', name:'수비 시프트', body:'타자의 타구 방향에 맞춰 수비 위치를 옮기는 전략. KBO는 2024년부터 극단적인 시프트를 제한해, 투구 때 내야수 네 명이 2루 베이스 양쪽에 두 명씩 서야 한다.'},
  ]},
  rare: {title:'예외 상황', intro:'자주 나오지 않아 헷갈리는 규칙과 장면. 이럴 땐 어떻게 되는지 정리했다.', items:[
    {id:'notout',   at:'bat', g:'타석에서', name:'낫아웃 (스트라이크 아웃 낫 아웃)', body:'세 번째 스트라이크를 포수가 땅에 닿기 전에 잡지 못하면 타자는 삼진이어도 1루로 뛸 수 있다. 수비는 타자를 태그하거나 1루에 공을 던져야 아웃시킨다. 다만 0·1아웃에 1루 주자가 있으면 뛸 수 없고 그대로 아웃이다.'},
    {id:'iff',      at:'def', g:'뜬공 규칙', name:'인필드 플라이', body:'0·1아웃, 주자 1·2루나 만루에서 내야수가 쉽게 잡을 뜬공이 뜨면 심판이 선언한다. 선언되면 잡든 놓치든 타자는 아웃이다. 수비가 일부러 공을 떨어뜨려 병살을 만드는 것을 막는 규칙이다.'},
    {id:'balk',     at:'def', g:'주루와 방해', name:'보크', body:'주자가 있을 때 투수가 던지는 척만 하거나, 세트 자세에서 멈추지 않고 던지는 등 주자를 속이는 반칙 동작. 선언되면 모든 주자가 한 베이스씩 간다.'},
    {id:'ci',       at:'bat', g:'타석에서', name:'타격방해', body:'타자가 휘두른 배트가 포수 미트에 닿는 것처럼 수비가 타격을 방해한 경우. 타자는 1루로 나간다. 그 플레이 결과가 더 좋으면 공격팀이 그 결과를 고를 수 있다.'},
    {id:'interf',   at:'run', g:'주루와 방해', name:'수비방해', body:'타자나 주자가 공을 잡거나 던지려는 수비를 방해한 경우. 방해한 선수가 아웃되고, 다른 주자는 원래 베이스로 돌아간다.'},
    {id:'threeft',  at:'bat', g:'주루와 방해', name:'3피트 라인', body:'홈에서 1루로 가는 길의 뒤쪽 절반에는 파울 라인 바깥으로 폭 3피트(약 91cm)의 통로가 그려져 있다. 타자가 이 통로 밖으로 달리다 1루 송구를 방해하면 아웃이다.'},
    {id:'appeal',   at:'run', g:'어필', name:'어필 플레이', body:'주자가 베이스를 밟지 않고 지나가거나, 뜬공 때 공이 잡히기 전에 출발한 경우. 심판이 먼저 아웃을 주지 않고, 수비가 공을 그 베이스에 대며 알려야 아웃이 된다.'},
    {id:'fourth',   at:'run', g:'어필', name:'4번째 아웃', body:'세 번째 아웃 직전에 들어온 점수가 인정된 뒤, 수비가 다른 주자의 베이스 미터치나 이른 출발을 어필해 아웃을 바꿔 그 점수를 지우는 장면. 아웃은 이미 3개지만 어필로 하나를 더 잡는다고 해서 이렇게 부른다.'},
    {id:'order',    at:'bench', g:'타석에서', name:'타순 착오', body:'타순이 아닌 타자가 타석에 선 경우. 그 타석이 끝나고 다음 공을 던지기 전에 수비가 어필하면, 원래 나와야 했던 타자가 아웃된다. 어필 없이 다음 공을 던지면 그 타석은 그대로 인정된다.'},
    {id:'dropball', at:'def', g:'뜬공 규칙', name:'고의 낙구', body:'0·1아웃에 1루 주자가 있을 때, 내야수가 뜬공이나 직선타를 일부러 떨어뜨리면 타자는 아웃이고 주자는 원래 베이스로 돌아간다. 놓친 척 병살을 노리는 것을 막는 규칙이다.'},
    {id:'triple',   at:'def', g:'드문 장면', name:'삼중살', body:'한 번의 플레이로 아웃 세 개를 잡는 것. 무사 1·2루나 만루에서 3루수 땅볼을 3루, 2루, 1루로 차례로 던지는 경우가 많다. 한 시즌에 몇 번 나오지 않는다.'},
    {id:'homesteal',at:'run', g:'주루와 방해', name:'홈스틸', body:'3루 주자가 투수가 던지는 사이 홈까지 훔치는 도루. 거리가 짧아 포수에게 공이 먼저 가기 쉬워 거의 시도하지 않는다. 투수가 주자를 등지고 크게 던질 때를 노린다.'},
    {id:'gocheok',  at:'park', g:'드문 장면', name:'고척돔 천장 타구', body:'돔구장인 고척은 천장에 맞은 타구에 따로 정한 규칙(그라운드 룰)이 있다. 떨어지는 공을 잡으면 아웃이고, 내야 페어 지역 천장에 공이 끼면 볼데드와 함께 타자·주자가 두 베이스씩 간다. 파울 지역 천장에 끼면 파울이다.'},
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
    {id:'babip',name:'BABIP (인플레이 타구 타율)', formula:'(안타 − 홈런) ÷ (타수 − 삼진 − 홈런 + 희생플라이)', tip:'그라운드 안으로 친 공이 안타가 된 비율. 보통 .300 안팎이라, 많이 벗어나면 운의 영향일 수 있다.', body:'홈런과 삼진을 빼고, 그라운드 안으로 친 공이 안타가 된 비율. 보통 .300 안팎이다. 평소보다 많이 높거나 낮으면 운이 따랐거나 안 따랐을 수 있다. 투수 쪽은 피BABIP라고 하며, 맞은 공이 안타가 된 비율이다.'},
    {id:'bbk',  name:'BB/K', formula:'볼넷 ÷ 삼진', body:'타자의 선구안을 보여준다. 1에 가까울수록 삼진만큼 볼넷을 얻어내는 타자다.'},
    {id:'kbb',  name:'K/BB', formula:'탈삼진 ÷ 볼넷', body:'투수 기록. 높을수록 볼넷 없이 삼진을 잘 잡는다. 3이 넘으면 좋은 편이다.'},
    {id:'per9', name:'BB/9 · H/9 · HR/9', formula:'볼넷(안타·홈런) × 9 ÷ 이닝', body:'9이닝 동안 내준 볼넷·안타·홈런 수. 모두 낮을수록 좋다.'},
    {id:'oavg',   name:'피안타율', formula:'피안타 ÷ 상대 타수', body:'투수를 상대한 타자들의 타율. 낮을수록 안타를 덜 맞았다는 뜻이다 (KBO 공식 기록).'},
    {id:'qs',     name:'퀄리티스타트 (QS)', body:'선발투수가 6이닝 이상 던지며 3자책점 이하로 막은 경기. 선발이 제 몫을 했는지 보는 기록이다.'},
    {id:'sbpct',  name:'도루 성공률', formula:'도루 ÷ (도루 + 도루 실패) × 100', body:'도루를 시도해 성공한 비율. 많이 뛰는 것보다 실패 없이 뛰는 것이 득점에 더 도움이 된다.'},
    {id:'ppa',    name:'타석당 투구수 (P/PA)', body:'타자가 한 타석에서 본 공의 수 (KBO 공식 기록). 많을수록 투수를 오래 괴롭혀 투구수를 늘린다.'},
    {id:'goao',   name:'땅볼/뜬공 (GO/AO)', formula:'땅볼 아웃 ÷ 뜬공 아웃', body:'아웃이 된 타구 중 땅볼과 뜬공의 비율 (KBO 공식 기록). 1보다 크면 땅볼이 많다. 투수는 땅볼이 많으면 장타를 덜 맞고, 타자는 뜬공이 많으면 장타가 나올 여지가 크다.'},
    {id:'save', name:'세이브·홀드', tip:'세이브는 리드를 지켜 경기를 끝낸 구원투수, 홀드는 리드를 지킨 채 넘긴 중간 계투의 기록. 동점·역전을 내주면 블론세이브다.', body:'세이브는 리드를 끝까지 지키고 경기를 마무리한 구원투수의 기록, 홀드는 리드를 지킨 채 다음 투수에게 넘긴 중간 계투의 기록이다. 세이브 상황에서 동점이나 역전을 허용하면 블론세이브가 된다.'},
    {id:'abs',  name:'ABS (자동 투구 판정)', body:'카메라가 공의 위치를 추적해 스트라이크·볼을 판정하는 시스템. KBO가 2024년 1군에 세계 최초로 도입했다.'},
    {id:'clock',name:'피치클락', body:'투수가 공을 던지기까지 시간을 재는 규정. 2026년 KBO는 주자가 없으면 18초, 있으면 23초 안에 던져야 하고, 어기면 볼 하나가 선언된다.'},
  ]},
  saber: {title:'세이버메트릭스', intro:'야구 기록을 통계로 분석해, 수비와 운의 영향을 덜어내고 선수의 실제 실력을 보려는 지표들이다. 전통 기록인 타율은 단타와 홈런을 똑같이 안타 하나로 세고, 타점·승리는 동료 선수에 따라 달라진다. 세이버메트릭스는 각 결과가 실제 득점과 승리에 얼마나 기여했는지에 따라 무게를 달리 매긴다.', items:[
    {id:'fip',   name:'FIP (수비 무관 평균자책점)', formula:'(13×홈런 + 3×(볼넷 + 몸에 맞는 공) − 2×삼진) ÷ 이닝 + 상수', tip:'수비·운을 빼고 홈런·볼넷·몸에 맞는 공·삼진만으로 매긴 평균자책점. ERA보다 많이 낮으면 수비·운이 따르지 않았다는 뜻이다.', body:'수비와 운을 빼고 투수가 직접 책임지는 결과(홈런·볼넷·몸에 맞는 공·삼진)만으로 평균자책점처럼 나타낸 값. 상수는 리그 평균자책점과 맞추는 값(보통 3 안팎)이라 기관마다 조금씩 다르다. ERA보다 FIP가 많이 낮으면 수비·운이 따라주지 않았다는 뜻으로 본다.'},
    {id:'kpct',  name:'K% (삼진 비율)', formula:'투수: 탈삼진 ÷ 상대 타자 수 × 100 · 타자: 삼진 ÷ 타석 × 100', tip:'투수는 상대한 타자 중 삼진으로 잡은 비율, 타자는 타석 중 삼진을 당한 비율. 투수는 높을수록, 타자는 낮을수록 좋다.', body:'투수는 상대한 타자 중 삼진으로 잡은 비율이다. 9이닝당 탈삼진(K/9)보다 공정해서 요즘 많이 쓴다. KBO에서 20%가 넘으면 삼진을 잘 잡는 편이다. 타자는 타석 중 삼진을 당한 비율이라 낮을수록 공을 잘 맞힌다.'},
    {id:'bbpct', name:'BB% (볼넷 비율)', formula:'투수: 볼넷 ÷ 상대 타자 수 × 100 · 타자: 볼넷 ÷ 타석 × 100', tip:'투수는 볼넷을 내준 비율(낮을수록 좋음), 타자는 볼넷을 얻은 비율(높을수록 좋음).', body:'투수는 상대한 타자 중 볼넷을 내준 비율이라 낮을수록 제구가 좋다. 타자는 타석 중 볼넷을 얻은 비율이라 높을수록 선구안이 좋다.'},
    {id:'kbbpct',name:'K-BB%', formula:'K% − BB%', body:'삼진은 많이, 볼넷은 적게 하는 투수일수록 높다. 투수 실력을 한 숫자로 빠르게 볼 때 쓴다.'},
    {id:'isod',  name:'순출루율 (IsoD)', formula:'출루율 − 타율', tip:'출루율에서 타율을 뺀 값. 안타 말고 볼넷·몸에 맞는 공으로 얼마나 더 나가는지 보여준다.', body:'출루율에서 타율을 뺀 값이다. 안타가 아니라 볼넷과 몸에 맞는 공으로 얼마나 더 살아 나가는지만 남긴다. 클수록 공을 잘 고르는 타자다.'},
    {id:'tto',   name:'TTO% (세 가지 결과 비율)', formula:'(홈런 + 볼넷 + 삼진) ÷ 타석 × 100', tip:'홈런·볼넷·삼진으로 끝난 타석 비율. 수비가 끼어들 틈 없이 끝난 타석이 얼마나 많은지 보여준다.', body:'홈런·볼넷·삼진은 수비가 관여하지 않는 세 가지 결과라 Three True Outcomes라고 부른다. 이 비율이 높으면 크게 치거나 고르거나 삼진당하는, 결과가 분명한 타자다. 좋고 나쁨이 아니라 타격 스타일을 보여준다.'},
    {id:'lob',   name:'LOB% (잔루 처리율)', formula:'(피안타 + 볼넷 + 몸에 맞는 공 − 실점) ÷ (피안타 + 볼넷 + 몸에 맞는 공 − 1.4 × 피홈런) × 100', tip:'내보낸 주자 중 홈에 들이지 않은 비율. 위기 관리 능력과 운이 함께 섞인 값이다.', body:'투수가 내보낸 주자 중 점수를 주지 않고 남겨 둔 비율이다. 높을수록 위기를 잘 막았다는 뜻이지만, 해마다 크게 오르내려서 운의 영향도 크다. 평균자책점이 FIP보다 많이 낮을 때 이 값이 높은 경우가 많다.'},
    {id:'xr',    name:'XR (추정 득점)', formula:'0.50×단타 + 0.72×2루타 + 1.04×3루타 + 1.44×홈런 + 0.34×(몸에 맞는 공 + 볼넷 − 고의4구) + 0.25×고의4구 + 0.18×도루 − 0.32×도루 실패 − 0.090×(타수 − 안타 − 삼진) − 0.098×삼진 − 0.37×병살 + 0.37×희생플라이 + 0.04×희생번트', tip:'타자가 한 일마다 득점 가치를 곱해 더한, 혼자 만들어 낸 점수 추정치. KBO 공식 기록실 값.', body:'안타 종류·볼넷·도루처럼 타자가 한 일 하나하나에 평균 득점 가치를 곱해 더한 값이다. 타석이 많을수록 커지는 누적 기록이라, 많이 뛴 좋은 타자일수록 높다. 큐런은 KBO 공식 기록실 값을 그대로 보여준다.'},
    {id:'gpa',   name:'GPA', formula:'(1.8 × 출루율 + 장타율) ÷ 4', tip:'출루율에 더 큰 무게를 둔 OPS. 타율과 비슷한 눈금이라 읽기 쉽다. KBO 공식 기록실 값.', body:'OPS는 출루율과 장타율을 그냥 더해서 출루의 가치를 덜 쳐준다. GPA는 출루율에 1.8배 무게를 두고 4로 나눠, 타율처럼 읽히는 눈금으로 만든 값이다. 큐런은 KBO 공식 기록실 값을 그대로 보여준다.'},
    {id:'pf',    name:'파크팩터 (Park Factor)', formula:'(이 구장 경기의 경기당 양 팀 득점) ÷ (이 구장 홈팀의 원정경기 경기당 양 팀 득점) × 100', tip:'구장이 점수를 얼마나 잘 나게 하는지. 100이 리그 평균이고, 크면 타자에게, 작으면 투수에게 유리한 구장이다.', body:'같은 팀이 홈과 원정에서 낸 점수(실점 포함)를 견줘 구장 효과만 남긴 값. 100이 평균이고, 110이면 그 구장에서 평균보다 점수가 10% 더 난다는 뜻이다. 한 시즌만 보면 크게 흔들려서 최근 3시즌을 합쳐 계산한다. 구장을 새로 짓거나 담장을 바꾼 해부터만 센다. 큐런 계산값이라 스탯티즈 등 보정식을 쓰는 곳과 조금 다를 수 있다.'},
  ], links:[ // 볼만한 외부 자료 (새 창으로 열림)
    {name:'Baseball Savant 일러스트레이터 (Savant Illustrator)', head:'MLB 공식 데이터로 나만의 야구 차트 만들기', src:'Baseball Savant', ic:'◎', rank:6, url:'https://baseballsavant.mlb.com/illustrator', desc:'30여 가지 차트 틀에 Statcast 데이터를 넣어 직접 시각화하고 무료로 내보낼 수 있는 도구 (영문)'},
    // 2026-12-18 추가: 규정 미달 선수를 어떻게 비교하나 (선수 화면 백분위 막대 기준을 정할 때 참고한 글). 링크를 열어 내용 확인함
    {name:'FanGraphs 표본 크기 (Sample Size)', head:'기록은 몇 타석부터 믿을 만할까', src:'FanGraphs', ic:'∑', rank:2, url:'https://library.fangraphs.com/principles/sample-size', desc:'삼진 비율은 60타석, 볼넷 비율은 120타석, 출루율은 460타석쯤 지나야 안정된다는 기준과, 표본이 쌓일수록 조금씩 믿을 만해진다는 설명 (영문)'},
    {name:'무작위성·안정화·회귀 (Randomness, Stabilization, & Regression)', head:'표본이 적은 선수의 기록은 리그 평균 쪽으로 보정해서 읽기', src:'FanGraphs · 2013', ic:'≈', rank:3, url:'https://blogs.fangraphs.com/randomness-stabilization-regression', desc:'기록이 안정되는 타석 수를 세 가지 방법으로 구해 비교하고, 적은 표본을 평균 쪽으로 당겨 읽는 회귀를 설명한 글 (영문)'},
    {name:'Baseball Savant 백분위 순위 (Percentile Rankings)', head:'MLB 공식 백분위 순위표와 들어가는 기준', src:'Baseball Savant', ic:'▮', rank:1, url:'https://baseballsavant.mlb.com/leaderboard/percentile-rankings', desc:'타자·투수의 주요 기록을 리그 백분위로 보여 주는 MLB 공식 순위표. 팀 경기 수 × 2.1타석(투수는 1.25타자) 이상이면 들어감 (영문)'},
    {name:'FBref 스카우팅 리포트 설명 (Scouting Reports Explained)', head:'축구는 출전 시간이 적은 선수를 어떻게 비교할까', src:'FBref', ic:'◇', rank:4, url:'https://fbref.com/en/about/scouting-reports-explained', desc:'같은 포지션끼리 비교하고, 450분 이상이면 리포트를 보여 주되 비교 대상은 1,350분 이상 선수로만 정하는 방식 (영문)'},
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
