/* ===== 야구웹 데모: 해시 라우터 + 화면 렌더링 =====
 * 화면ID는 사이트맵.xlsx와 같아요 (주석 [HOME-01] 등).
 */
const $view=document.getElementById('view'), $title=document.getElementById('title'), $back=document.getElementById('back'), $menu=document.getElementById('menu');
// 구단 명단 밖 선수(FA 미계약 등)는 데이터에서 'fa'로 따로 모아요. 구단 목록(TEAMS)에는 넣지 않아서 순위표·구단 목록엔 안 나와요
const FA_TEAM={code:'fa',name:'FA',full:'FA 미계약',color:'#ececec',fa:true}; // 연한 회색 (흰 배경과 구분)
// 상무(국군체육부대) 복무 선수는 데이터에서 'sangmu'로 따로 모아요. 선수 화면만 상무 초록색, 소속(club)은 원소속 구단
const SANGMU_TEAM={code:'sangmu',name:'상무',full:'상무(국군체육부대)',color:'#0b5a36',sangmu:true};
// 실제 데이터(real.js가 채움). app.js가 첫 화면을 그릴 때는 real.js가 아직 안 읽혀서, 여기서 먼저 선언해 둬요
let REAL=null, INDEX=null, RACE; // RACE: data/race.json 날짜별 순위 (undefined 받는 중 · null 없음)
/* 순위 시즌 스위치: 직전 시즌(PREV_TOP.season)이 보관돼 있을 때만 보임. 기본은 올해, 누른 화면만 직전 시즌으로 (화면을 옮기면 다시 올해) */
let PREV_TOP=null; const RK_PREV={}; let RANK_PREV=null; const PRANKS={};
const seasonSw=(isPrev,go)=>PREV_TOP?`<span class="ssw" role="group" aria-label="시즌 고르기"><button class="${isPrev?'':'on'}" aria-pressed="${!isPrev}" onclick="${go(false)}">${TOP.season}</button><button class="${isPrev?'on':''}" aria-pressed="${isPrev}" onclick="${go(true)}">${PREV_TOP.season}</button></span>`:'';
const team=c=>TEAMS.find(t=>t.code===c)||(c==='fa'?FA_TEAM:c==='sangmu'?SANGMU_TEAM:undefined);
// 상무 전역 예정 달 '2028-06' → '2028.6' (KBO 군보류 공시 달 + 복무 18개월)
const untilOf=p=>{const u=p&&(p.military?.until||p.until);return u?`${+u.slice(0,4)}.${+u.slice(5,7)}`:''};
// 전역 예정 달이 지났는지 (지나도 구단 명단에 다시 오르기 전까진 '군 복무' 칸에 둬요). 기사로 전역이 확인된 선수(done)는 원소속 구단 2군에
const thisYM=()=>{const d=new Date(Date.now()+9*3600e3);return d.toISOString().slice(0,7)}; // 한국 시간
const milPast=p=>{const u=p&&(p.military?.until||p.until);return !!u&&u<thisYM()};
const milDone=p=>!!(p&&(p.military?.done||p.done));
const inSangmu=p=>p&&p.team==='sangmu'&&!milDone(p);
// 그 구단의 상무 복무 선수 (기사로 전역 확인된 선수 제외), 전역 빠른 순
const milOf=code=>(TEAM_DATA.sangmu?.players||[]).filter(p=>(!code||p.club===code)&&!milDone(p))
  .sort((a,b)=>(a.military?.until||a.until||'9').localeCompare(b.military?.until||b.until||'9')||a.name.localeCompare(b.name,'ko'));
const milCell=p=>`<a class="pl" href="#/records/player/${p.id}"><div class="face">${faceHtml(p)}</div>${esc(p.name)}<small>${untilOf(p)?untilOf(p)+' 전역':'상무'}</small></a>`;
let rosterTab={code:null,tab:'1군'}; // 구단 화면 선수 탭
// 연도별 기록 줄 이름 옆 꼬리표: 다른 구단 1군이면 그 구단, 퓨처스면 '퓨처스' (상무도 퓨처스리그 팀이라 똑같이 '퓨처스')
const seasonTag=(s,t)=>s.level==='퓨처스'?' <small class="muted">퓨처스</small>':s.team&&s.team!==t.name?' <small class="muted">'+s.team+'</small>':'';
// 선수의 보여줄 소속: 명단 밖 선수(데이터는 'fa' 묶음)는 club(마지막 소속팀)이 있으면 그 구단, 없으면 공시된 FA
const clubOf=p=>p&&(p.club||p.team);
/* [DATA-00] 실제 데이터가 없을 때 빈 칸에 쓰는 안내 (가짜 값은 절대 채우지 않음). DATA_STATE는 real.js */
// [UX-11] 불러오지 못함: 문구는 가운데, 그 아래에 '다시 불러오기' · '홈으로 가기' 두 버튼 (2026-12-19 정연)
// inline = 홈 화면 안의 한 칸(순위·순위 레이스). 칸마다 같은 버튼이 되풀이되지 않게 문구만 (맨 위 배지가 '불러오기 실패'를 알려요)
const failMsg=(what,inline)=>inline?`<p class="muted data-msg inline">${what}</p>`:`<div class="data-msg fail"><p class="muted">${what}</p><div class="fail-act"><button type="button" class="btn-retry" onclick="location.reload()">다시 불러오기</button><a class="btn-home" href="#/home">홈으로 가기</a></div></div>`;
const dataMsg=(what,inline)=>typeof DATA_STATE!=='undefined'&&DATA_STATE==='fail'?failMsg(what+' 불러오지 못함',inline):`<p class="muted data-msg${inline?' inline':''}">${what} 불러오는 중…</p>`;
const dataOk=()=>typeof DATA_STATE!=='undefined'&&DATA_STATE==='ok';
const findPlayer=id=>{for(const k in TEAM_DATA){const p=TEAM_DATA[k].players.find(p=>p.id===id);if(p)return p}};
const fav={get(){try{return JSON.parse(localStorage.getItem('fav'))||{teams:[],players:[]}}catch(e){return{teams:[],players:[]}}},
  set(v){localStorage.setItem('fav',JSON.stringify(v))},
  toggle(kind,id){const f=fav.get();const a=f[kind];const i=a.indexOf(id);i<0?a.push(id):a.splice(i,1);fav.set(f)}};
const isSeason=()=>{const m=new Date().getMonth()+1;return m>=3&&m<=10};
let demoSeason=null; // 구단 화면 그래프: 최근 10년(false) / 올해 시즌(true). null이면 날짜로 자동
const fx=(v,d)=>typeof v==='number'?v.toFixed(d):'-'; // 기록이 없으면 '-'
// 사진이 없거나 못 불러오면 img를 지워서 .face/.ps-face 배경의 큐런 로고가 보이게 해요
const faceHtml=p=>p.photo?`<img src="${esc(p.photo)}" alt="" loading="lazy" onerror="this.remove()">`:'';
/* 구단 메뉴 로고: KBO 공식 엠블럼(투명 배경). 못 불러오면 저장된 로고로 */
const EMBLEM_BASE='https://6ptotvmi5753.edge.naverncp.com/KBO_IMAGE/KBOHome/resources/images/emblem/regular/';
const EMBLEM={lg:'2022/LG',doosan:'2025/OB',kia:'2022/HT',samsung:'2022/SS',lotte:'2022/LT',hanwha:'2025/HH',ssg:'2024/SK',nc:'2022/NC',kt:'2022/KT',kiwoom:'2022/WO'};
for(const k in EMBLEM) EMBLEM[k]=EMBLEM_BASE+EMBLEM[k]+'.png';
// 상무 엠블럼: KBO 퓨처스 등록 현황에 쓰는 공식 이미지 (구단 목록 EMBLEM에는 넣지 않아요). 못 불러오면 저장된 assets/logos/sangmu.png
const SANGMU_EMBLEM='https://6ptotvmi5753.edge.naverncp.com/KBO_IMAGE/emblem/regular/2026/emblemF_SM.png';
// KBO 공식 사이트는 휴대폰으로 www 주소를 열면 모바일 첫 화면으로 보내서, 휴대폰에서는 모바일 주소(murl)로 바로 열어요
const IS_PHONE=/iphone|android/i.test(navigator.userAgent)&&/mobile/i.test(navigator.userAgent);
const term=(id,label)=>`<a class="term" href="#/playbook/concept/${id}" onclick="return termTip(event,this,'concept','${id}')">${label}</a>`;
const sterm=(id,label)=>`<a class="term" href="#/playbook/saber/${id}" onclick="return termTip(event,this,'saber','${id}')">${label}</a>`; // 세이버메트릭스 용어
const pitchTerm=(id,label)=>`<a class="term" href="#/playbook/pitch/${id}" onclick="return termTip(event,this,'pitch','${id}')">${label}</a>`;
// 기록 화면의 ⓘ 용어: 플레이북으로 넘어가지 않고 그 자리에 짧은 설명을 띄워요(tip이 있으면 tip, 3줄 이내). 자세히 보기만 플레이북으로 가요.
function termTip(ev,el,sec,id){
  ev.preventDefault();ev.stopPropagation();
  const old=document.getElementById('termtip');if(old){const same=old.dataset.k===sec+id;old.remove();if(same)return false}
  const it=(PLAYBOOK[sec]?.items||[]).find(i=>i.id===id);if(!it){location.hash='#/playbook/'+sec+'/'+id;return false}
  const t=document.createElement('div');t.id='termtip';t.dataset.k=sec+id;
  t.innerHTML=`<b>${it.name}</b>${it.formula?`<span class="pb-formula">${it.formula}</span>`:''}<span>${it.tip||it.body}</span><a href="#/playbook/${sec}/${id}">플레이북에서 자세히 ›</a>`;
  document.body.appendChild(t);
  const r=el.getBoundingClientRect(),w=Math.min(300,window.innerWidth-24),app=document.getElementById('app').getBoundingClientRect();
  t.style.width=w+'px';t.style.left=Math.max(app.left+12,Math.min(r.left,app.right-w-12))+'px';
  const below=r.bottom+8+t.offsetHeight<window.innerHeight-70;
  t.style.top=(below?r.bottom+8:r.top-8-t.offsetHeight)+'px';
  return false;
}
const closeTip=e=>{const t=document.getElementById('termtip');if(t&&!(e&&t.contains(e.target)))t.remove()};
document.addEventListener('click',closeTip);window.addEventListener('scroll',()=>closeTip(),{passive:true});window.addEventListener('hashchange',()=>closeTip());

function setTheme(code){
  if(code){const t=team(code);document.body.classList.add('team');document.body.classList.toggle('fa',!!t.fa);document.body.style.setProperty('--team',t.color)}
  else{document.body.classList.remove('team','fa');document.body.style.removeProperty('--team')}
}
function page(title,html,{tab,back=false,teamCode=null,menu=false}={}){
  $title.textContent=title;$view.innerHTML=html;
  // 홈 제목은 마크와 한 덩어리로: Qrun은 굵게, 홈은 회색으로 한 단계 낮춰요
  if(title==='Qrun 홈') $title.innerHTML='<span class="th">홈</span>'; // Qrun 글자 로고(assets/qrun-wordmark.svg) 옆에 '홈'만
  // [UX-08] 맨 위 줄 규칙: 탭 첫 화면은 로고+이름, 안쪽 화면은 ‹+이름. ☰는 어느 화면이든 오른쪽 끝 같은 자리
  document.getElementById('brand').style.display=back||teamCode?'none':'flex'; // 선수·구단 화면은 KBO·구단 기록이라 큐런 로고 안 붙임
  // [UX-09] 오른쪽 위: 선수·구단·순위 같은 기록 화면에만 공유 버튼. 탭 첫 화면은 비움 (화면 이동은 아래 탭바)
  $menu.style.display=teamCode||(back&&tab==='records')?'flex':'none';
  $title.classList.remove('ts');$back.style.display=back?'block':'none';closeDrawer();
  setTheme(teamCode);
  document.querySelectorAll('#tabbar a').forEach(a=>a.classList.toggle('on',a.dataset.tab===tab));
}
// [UX-11] ‹ 버튼: 큐런 안에서 들어온 화면이면 뒤로가기, 공유 링크 등으로 바로 들어온 화면이면 한 단계 위 화면으로 (사이트 밖으로 나가지 않게)
// navD = 이 탭에서 큐런 안으로 몇 번 들어왔는지. 방문 기록(history.state)에 같이 적어 두고, 뒤로·앞으로 갈 때 그 값을 다시 읽어요
let navD=history.state?.d??0, navLen=history.length;
if(history.state?.d==null) history.replaceState({...history.state,d:0},'');
function navTrack(){
  if(history.state?.d!=null) navD=history.state.d;          // 뒤로·앞으로: 적어 둔 값
  else{ if(history.length>navLen) navD++;                     // 새 화면으로 들어옴 (location.replace는 기록 수가 그대로라 그대로 둠)
    history.replaceState({...history.state,d:navD},'') }
  navLen=history.length;
}
function upHash(){ // 한 단계 위 화면
  const [, a, b, c]=(location.hash||'#/home').split('/');
  if(a==='records') return '#/records';
  if(a==='playbook') return b&&c&&b!=='at'?'#/playbook/'+b:'#/playbook';
  if(a==='games') return '#/games';
  if(a==='more') return '#/more';
  return '#/home';
}
$back.onclick=()=>navD>0?history.back():location.replace(upHash());

/* ---------- 홈 ---------- */
/* [UX-01] 첫 화면 설정 카드: 구단 엠블럼을 바로 깔아 두고, 누르면 페이지 이동 없이 그 자리에서 관심 보드로 바뀜. 순서는 ABC → 가나다 */
function obPick(){
  const ko=t=>/^[가-힣]/.test(t.name)?1:0;
  const ts=TEAMS.filter(t=>EMBLEM[t.code]).sort((a,b)=>ko(a)-ko(b)||a.name.localeCompare(b.name,'ko'));
  return `<div class="onboard ob2"><b>내 구단 고르기</b>
    <div class="ob-g">${ts.map(t=>`<button type="button" onclick="obSet('${t.code}')"><img src="${EMBLEM[t.code]}" alt="" onerror="this.onerror=null;this.src='assets/logos/${t.code}.png'"><i>${t.name}</i></button>`).join('')}</div></div>`;
}
function obSet(code){const f=fav.get();if(!f.teams.includes(code))f.teams.push(code);fav.set(f);home();scrollTo(0,0)}
function home(){ // [HOME-01]
  const f=fav.get();
  // [HOME-02] 관심 보드: 구단별 한 줄. 왼쪽 절반은 구단(로고·순위), 오른쪽 절반은 그 구단 관심 선수
  const ps=f.players.map(findPlayer).filter(Boolean);
  const groups=[...new Set([...f.teams,...ps.map(clubOf)])].filter(c=>team(c)).sort((a,b)=>(a==='fa')-(b==='fa')); // FA 선수는 맨 아래 한 줄
  const xs=exhStandings(); // 시범경기 기간엔 시범경기 순위
  const favHtml=groups.map(c=>{const i=STANDINGS.findIndex(x=>x.code===c),st=STANDINGS[i]||{},mine=ps.filter(p=>clubOf(p)===c),xr=xs?.rows.find(r=>r.code===c);
    // 테두리·왼쪽 칸은 구단 상징색 (관심 선수만 골라도 그 선수 소속 구단색). FA 줄은 검정 그대로
    return `<div class="fb-row${team(c).fa?'':' tc'}"${team(c).fa?'':` style="--tc:${team(c).color}"`}>
      ${team(c).fa?`<div class="fb-team"><b>${team(c).full}</b><span>구단 명단에 없는 선수</span></div>`:`<a class="fb-team" href="#/records/team/${c}"><img src="${EMBLEM[c]}" alt="" onerror="this.onerror=null;this.src='assets/logos/${c}.png'"><b>${team(c).full}</b>${xr?`<span>${xs.season} 시범경기<br>${xr.rank}위 · ${xr.w}승 ${xr.l}패 ${xr.d}무</span>`:i>=0?`<span>${i+1}위 · ${st.w}승 ${st.l}패</span>`:''}${f.teams.includes(c)?'':'<em>관심 선수 소속</em>'}</a>`}
      <div class="fb-pl">${mine.map(p=>{const l=p.seasons.at(-1)||{};
        return `<a class="fb-p" href="#/records/player/${p.id}"><i class="ps-face">${p.photo?`<img src="${esc(p.photo)}" alt="" loading="lazy" onerror="this.remove()">`:''}</i><span><b>${p.name}</b><small>${p.pos==='투수'?'평균자책점 '+fx(l.era,2):'타율 '+fx(l.avg,3)}</small></span></a>`}).join('')
        ||`<a class="fb-add" href="#/more/fav">+ 관심 선수 고르기</a>`}</div>
      ${team(c).fa?'':favSlotHtml(c)}
    </div>`}).join('');
  const empty=!(f.teams.length||f.players.length);
  page('Qrun 홈',`
    ${pcQrHtml()}${a2hsHtml()}
    ${empty?obPick()
      :`<h2>내 관심 구단·선수 <a class="h-edit" href="#/more/fav">편집</a></h2><div class="fav-board">${favHtml}</div>`}
    <h2 id="sec-news">주요 뉴스</h2> <!-- [HOME-08] 네이버 검색 API 뉴스: 한 장씩 옆으로 넘기는 카드 -->
    <div class="news-sl">${newsCards()}</div>
    ${faMarketHtml()} <!-- [HOME-06] 비시즌(FA 기간)엔 주요 뉴스 바로 아래. FA 기간이 아니면 빈 칸 -->
    ${xs?`<h2 id="sec-standings">${xs.season} 시범경기 순위</h2>
    <div class="card"><table><tr><th>순위</th><th>팀</th><th>승</th><th>패</th><th>무</th><th>승률</th></tr>
      ${xs.rows.map(s=>`<tr class="st-row${f.teams.includes(s.code)?' me':''}" onclick="location.hash='#/records/team/${s.code}'"><td>${s.rank}</td><td><a class="tn" href="#/records/team/${s.code}">${tlogo(s.code)}${team(s.code).name}<i class="tn-go">›</i></a></td><td>${s.w}</td><td>${s.l}</td><td>${s.d}</td><td>${s.pct.toFixed(3)}</td></tr>`).join('')}
    </table></div>`:!STANDINGS.length?`<h2 id="sec-standings">KBO 순위</h2><div class="card">${dataMsg('순위',true)}</div>`:`<h2 id="sec-standings">KBO 순위</h2>
    <div class="card"><table><tr><th>순위</th><th>팀</th><th>승</th><th>패</th><th>승률</th><th>게임차</th></tr>
      ${STANDINGS.map((s,i)=>`<tr class="st-row${f.teams.includes(s.code)?' me':''}" onclick="location.hash='#/records/team/${s.code}'"><td>${i+1}</td><td><a class="tn" href="#/records/team/${s.code}">${tlogo(s.code)}${team(s.code).name}<i class="tn-go">›</i></a></td><td>${s.w}</td><td>${s.l}</td><td>${fx(s.pct,3)}</td><td>${s.gb!==undefined?(s.gb||'-'):i?(((STANDINGS[0].w-s.w)+(s.l-STANDINGS[0].l))/2).toFixed(1):'-'}</td></tr>`).join('')}
    </table></div>`}
    <h2 id="sec-race">순위 레이스 <span class="rc-yr" id="race-yr">${raceData()?.season||''}</span></h2>
    <div class="card" id="race-box">${raceHtml()}</div>
    ${TOP?`<h2 id="sec-top">선수 순위 ${PREV_TOP?'':`<span class="muted">${TOP.season} 정규시즌</span>`}</h2>
    <div class="card rk" id="rk-pitcher">${rankHtml('pitcher')}</div>
    <div class="card rk" id="rk-hitter">${rankHtml('hitter')}</div>`:''}
    <h2>야구 뉴스·커뮤니티</h2> <!-- [HOME-05] -->
    <div class="card list">${HOME_LINKS.map(l=>`<a class="row" href="${(IS_PHONE&&l.murl)||l.url}" target="_blank" rel="noopener"><span><b>${l.name}</b><br><span class="muted">${l.desc}</span></span></a>`).join('')}</div>
  `,{tab:'home'});
  newsSlider();
  raceDraw(); // 고른 구단 버튼이 가려져 있으면 보이게 옆으로 넘김
}
/* [HOME-08] 주요 뉴스: GitHub Actions(scraper/news.py)가 한국 시간 낮에 한 시간마다 네이버 뉴스 검색으로 받아 둔 data/news.json.
   제목·언론사·시간·원문 링크만 보여 줌. 받기 전·실패하면 회색 자리만 */
let NEWS_LIVE=null;
const newsAgo=t=>{const m=Math.max(0,Math.round((Date.now()-new Date(t))/6e4));return m<1?'방금':m<60?m+'분 전':m<1440?Math.floor(m/60)+'시간 전':Math.floor(m/1440)+'일 전'};
function newsCards(){
  const list=(NEWS_LIVE||[]).slice(0,5),n=list.length;
  const cards=list.length?list.map((x,i)=>`<a class="news-card" href="${esc(x.url)}" target="_blank" rel="noopener"><span class="news-tag">${esc(x.press)}</span><b>${esc(x.title)}</b><span class="news-time">${newsAgo(x.time)}</span><small>${i+1} / ${n}</small></a>`)
    :[`<div class="news-card ph"><span class="news-tag">${NEWS_LIVE?'뉴스 없음':'뉴스 불러오는 중…'}</span></div>`]; // [DATA-00] 비었으면 한 장만, 가짜 줄 없이
  return `<div class="news-track" aria-label="주요 뉴스">${cards.join('')}</div><div class="news-dots" aria-hidden="true">${n>1?'<b></b>'.repeat(n):''}</div>`;
}
/* 카드 넘기기: 손으로 밀어 넘기고, 가만히 두면 4초마다 다음 장. 손대면 자동 넘김 멈춤 */
function newsSlider(){
  const box=document.querySelector('.news-sl');if(!box)return;
  if(!NEWS_LIVE) fetch('data/news.json',{cache:'no-cache'}).then(r=>r.ok?r.json():{items:[]}).catch(()=>({items:[]}))
    .then(d=>{NEWS_LIVE=d.items||[];if(box.isConnected){box.innerHTML=newsCards();newsSlider()}});
  const tr=box.querySelector('.news-track');
  const dots=[...box.querySelectorAll('.news-dots b')],cards=[...tr.children];let cur=0,stop=false;
  const mark=()=>{const w=cards[0].offsetWidth+10;cur=Math.min(cards.length-1,Math.round(tr.scrollLeft/w));dots.forEach((d,i)=>d.classList.toggle('on',i===cur))};
  tr.addEventListener('scroll',mark,{passive:true});['pointerdown','touchstart','wheel'].forEach(e=>tr.addEventListener(e,()=>stop=true,{passive:true}));
  mark();if(!NEWS_LIVE||!NEWS_LIVE.length)return;
  const t=setInterval(()=>{if(!tr.isConnected)return clearInterval(t);if(stop||document.hidden)return;
    const n=(cur+1)%cards.length;tr.scrollTo({left:cards[n].offsetLeft-cards[0].offsetLeft,behavior:'smooth'})},4000);
}

/* [HOME-06] FA 시장: FA 시즌에만 (KBO FA 승인 공시일 ~ 다음 시즌 정규시즌 개막 전날, 개막일은 KBO 일정에서 자동). data/fa_market.json은 직접 적는 파일이에요.
   미계약자는 2열로 위에, 계약자는 최근 계약 순으로 아래에 한 줄 요약(잔류/이적 · 기간 · 금액)과 함께. 계약자는 3명까지 보이고 나머지는 '더 보기'
   [HOME-11] FA 등급: 이름 옆 A·B·C 배지(KBO 공시 grade, 잔류 줄은 보상이 없어 뺌), 등급별 보상 규정은 카드 아래 범례로 한 번만.
   다른 구단으로 옮긴 줄에만 실제 보상 한 줄(signed.comp: 구단 공식 발표 기준). 발표 전이면 '보상 발표 전' */
let FA_MKT=null;
function faMarketHtml(){
  const m=FA_MKT;if(!m||!m.players?.length)return'';
  const today=new Date(Date.now()+9*36e5).toISOString().slice(0,10); // 한국 날짜
  // FA 기간 끝: 그 시즌 정규시즌 개막일. 수집기가 비시즌(11~3월)마다 KBO 다음 해 일정을 확인해 schedule.json에 넣어요 → 발표되면 저절로 알아내요
  const opening=Object.keys(REAL?.schedule?.games||{}).sort().find(d=>d.startsWith(m.season+'-'));
  if(today<m.announced||(opening&&today>=opening))return'';
  const face=p=>{const x=findPlayer(String(p.id));return`<i class="ps-face">${x?.photo?`<img src="${esc(x.photo)}" alt="" loading="lazy" onerror="this.remove()">`:''}</i>`};
  const lg=c=>EMBLEM[c]?`<img class="fa-lg" src="${EMBLEM[c]}" alt="" loading="lazy" onerror="this.onerror=null;this.src='assets/logos/${c}.png'">`:'';
  const nm=c=>team(c)?.name||c;
  const un=m.players.filter(p=>!p.signed),done=m.players.filter(p=>p.signed).sort((a,b)=>b.signed.date.localeCompare(a.signed.date));
  const md=d=>d.slice(5).split('-').map(Number).join('.');
  const gr=p=>/^[ABC]$/.test(p.grade||'')?`<span class="fa-gr ${p.grade}" title="FA ${p.grade}등급">${p.grade}</span>`:'';
  const comp=p=>{const c=p.signed.comp;if(!c)return'보상 발표 전';
    return [c.name?`${esc(c.name)}${c.pos?`(${esc(c.pos)})`:''}`:'',c.money?`보상금 ${esc(c.money)}`:''].filter(Boolean).join(' + ')};
  const row=(p,i)=>{const s=p.signed,mv=s.to!==p.from;
    return`<a class="fa-r${i>=3?' fa-x':''}" href="#/records/player/${p.id}">${face(p)}<span class="tx"><b>${esc(p.name)}</b>${mv?gr(p):''}<span class="fa-tag${mv?' mv':''}">${mv?'이적':'잔류'}</span>
      <small>${lg(s.to)}${mv?nm(p.from)+' → '+nm(s.to):nm(s.to)} · ${esc(s.term)}</small>${mv&&p.grade?`<span class="fa-cp"><i>${nm(p.from)} 보상</i> ${comp(p)}</span>`:''}</span><span class="dt">${md(s.date)}</span></a>`};
  const RULE={A:'보호 20명 외 1명 + 연봉 200%<br>또는 연봉 300%',B:'보호 25명 외 1명 + 연봉 100%<br>또는 연봉 200%',C:'연봉 150% (선수 보상 없음)'};
  const legend=m.players.some(p=>p.grade)?`<div class="fa-lgd"><div class="h"><b>FA 등급별 보상</b><span>다른 구단으로 옮기면 원소속 구단이 받음</span></div>
    ${['A','B','C'].map(g=>`<div class="r"><span class="fa-gr ${g}">${g}</span><span>${RULE[g]}</span></div>`).join('')}</div>`:'';
  return`<h2 class="fa-h" id="sec-fa">FA 시장 <span class="muted">${m.season} FA 승인 ${m.players.length}명 · 계약 ${done.length}명</span></h2>
  <div class="card fa-card" id="fa-card">
    ${un.length?`<div class="fa-sec"><b>미계약 ${un.length}명</b><span>원소속 · 포지션</span></div>
    <div class="fa-grid">${un.map(p=>`<a class="fa-r" href="#/records/player/${p.id}">${face(p)}<span class="tx"><b>${esc(p.name)}</b>${gr(p)}<small>${lg(p.from)}${nm(p.from)} · ${esc(p.pos)}</small></span></a>`).join('')}</div>`:''}
    ${done.length?`${un.length?'<div class="fa-gap"></div>':''}<div class="fa-sec"><b>계약 완료 ${done.length}명</b><span>최근 계약 순</span></div>
    ${done.map(row).join('')}
    ${done.length>3?`<button class="fa-more" onclick="this.closest('.fa-card').classList.toggle('open')"><span class="o">계약 ${done.length-3}명 더 보기 ⌄</span><span class="c">접기 ⌃</span></button>`:''}`:''}
    ${legend}
    <div class="note" style="margin-bottom:0">FA 승인 명단·등급은 KBO 공시(${md(m.announced)}) 기준 · 계약·보상 내용은 구단 공식 발표 기준</div>
  </div>`;
}

/* [HOME-09] 관심 구단 카드 아래 칸: 비시즌엔 개막 D-day·스프링캠프·스토브리그, 개막일부터는 오늘(다음) 경기.
   data/offseason.json은 직접 적는 파일(캠프·보상선수·트레이드·입대·전역). FA 이적·잔류는 fa_market.json에서 가져옴.
   개막일·개막전 상대·구장은 매일 받는 schedule.json(KBO 일정)에서 계산해서 새 KBO 수집이 없어요 */
let OFFSEASON=null;
/* [HOME-10] 시범경기 기간: 시범경기 첫날 ~ 정규시즌 개막 전날. 수집기가 3월에만 schedule.json의 exhibition 칸에 받아 둠.
   이 기간엔 홈 순위표·관심 구단 칸이 시범경기 순위(받아 둔 결과로 계산, 승률이 같으면 같은 순위), 관심 구단 아래 칸이 시범경기 */
const regOpening=y=>Object.keys(REAL?.schedule?.games||{}).sort().find(d=>d.startsWith(y+'-'));
function exhPeriod(){
  const ex=REAL?.schedule?.exhibition;if(!ex?.games)return null;
  const days=Object.keys(ex.games).sort();if(!days.length)return null;
  const today=kstToday(),opening=regOpening(ex.season);
  if(today<days[0]||(opening?today>=opening:today>days.at(-1)))return null;
  return {season:ex.season,games:ex.games,days,opening};
}
function exhStandings(){
  const p=exhPeriod();if(!p)return null;
  const t={};let played=0;
  for(const d of p.days)for(const g of p.games[d]){const m=/^(\d+)\s*:\s*(\d+)$/.exec(g.score||'');if(!m)continue;played++;
    const a=+m[1],h=+m[2];for(const c of[g.away,g.home])t[c]??={code:c,w:0,l:0,d:0};
    if(a===h){t[g.away].d++;t[g.home].d++}else{t[a>h?g.away:g.home].w++;t[a>h?g.home:g.away].l++}}
  if(!played)return null; // 첫 경기 결과가 나오기 전엔 정규시즌 순위 그대로
  const rows=TEAMS.filter(x=>!x.fa&&EMBLEM[x.code]).map(x=>t[x.code]||{code:x.code,w:0,l:0,d:0});
  rows.forEach(r=>r.pct=r.w+r.l?r.w/(r.w+r.l):0);
  rows.sort((a,b)=>b.pct-a.pct||b.w-a.w);
  rows.forEach(r=>r.rank=1+rows.filter(x=>x.pct>r.pct).length);
  return {season:p.season,rows};
}
// [HOME-RACE] 순위 레이스: 승패 마진(승−패) 선 그래프. 고른 구단만 색, 나머지 9팀은 연한 바탕
// 데이터: 그 시즌 날짜별 순위(race.json daily, 2027~) → 없으면 그 시즌 월말 순위(league.json monthly) → 새 시즌 시범경기 전이면 지난 시즌 월말(race.json prev)
// 새 시즌 시범경기 첫날부터는 새 시즌 화면 (정규시즌 개막 뒤 이틀치가 쌓이기 전까지는 빈 칸)
let RACE_SEL=null;
function raceData(){
  const L=REAL?.league;if(!L)return null;
  const ex=REAL.schedule?.exhibition,exDays=Object.keys(ex?.games||{}).sort(),today=kstToday();
  const exStarted=s=>ex?.season===s&&exDays.length&&today>=exDays[0];
  const season=ex&&ex.season>L.season&&exStarted(ex.season)?ex.season:L.season;
  const rowsOf=a=>a.map(r=>Array.isArray(r)?{team:r[0],rank:r[1],w:r[2],l:r[3],d:r[4],gb:r[5]}:r);
  const months=m=>Object.entries(m||{}).filter(([k])=>!k.startsWith('_'));
  const daily=RACE?.season===season?Object.entries(RACE.daily||{}):[];
  if(daily.length>=2)return{season,daily:true,pts:daily.map(([d,a])=>({x:d,rows:rowsOf(a)}))};
  const mon=season===L.season?months(L.monthly):[];
  if(mon.length>=2)return{season,pts:mon.map(([m,a])=>({x:m,rows:rowsOf(a)}))};
  const pv=RACE?.prev;
  if(pv&&pv.season<season&&!exStarted(season)&&months(pv.monthly).length>=2)return{season:pv.season,pts:months(pv.monthly).map(([m,a])=>({x:m,rows:rowsOf(a)}))};
  return{season,pts:[]};
}
function raceHtml(){
  const R=raceData();
  if(!R||RACE===undefined)return dataMsg('순위',true);
  if(!R.pts.length)return `<p class="muted rc-empty">개막일부터 출발!</p>`;
  const last=R.pts.at(-1).rows,codes=TEAMS.filter(t=>!t.fa&&last.some(r=>r.team===t.code)).map(t=>t.code);
  const favs=fav.get().teams.filter(c=>codes.includes(c));
  const sel=codes.includes(RACE_SEL)?RACE_SEL:favs[0]||[...last].sort((a,b)=>a.rank-b.rank)[0].team;
  const me=last.find(r=>r.team===sel),c=team(sel).color,ended=me.w+me.l+me.d>=144;
  const top=last.filter(r=>r.rank===1),second=[...last].sort((a,b)=>a.rank-b.rank).find(r=>r.rank>1);
  const gap=me.gb?`1위와 ${me.gb}경기 차`:top.length>1?'공동 1위':second?`2위와 ${second.gb}경기 차`:'';
  const mg=me.w-me.l;
  return `<div class="rc-chips">${codes.map(t=>`<button class="${t===sel?'on':''}" style="--c:${team(t).color}" onclick="raceDraw('${t}')">${team(t).name}${favs.includes(t)?' ★':''}</button>`).join('')}</div>
    <div class="rc-sum"><b style="color:${c}">${team(sel).name} ${ended?'정규시즌 ':''}${me.rank}위</b><span>승패마진 ${mg>0?'+':''}${mg}${gap?' · '+gap:''}</span></div>
    ${raceChart(R,sel)}
    <div class="rc-ft"><span><u style="border-color:${c}"></u>${team(sel).name}</span><span>0 = 승률 5할</span></div>`;
}
function raceDraw(t){
  if(t)RACE_SEL=t;
  const box=document.getElementById('race-box');if(!box)return;
  const x=box.querySelector('.rc-chips')?.scrollLeft||0;
  box.innerHTML=raceHtml();
  const yr=document.getElementById('race-yr');if(yr)yr.textContent=raceData()?.season||'';
  const ch=box.querySelector('.rc-chips');if(!ch)return;
  ch.scrollLeft=x;const on=ch.querySelector('.on');
  if(on&&(on.offsetLeft<ch.scrollLeft||on.offsetLeft+on.offsetWidth>ch.scrollLeft+ch.clientWidth))ch.scrollLeft=on.offsetLeft-(ch.clientWidth-on.offsetWidth)/2;
}
const kstToday=()=>new Date(Date.now()+9*36e5).toISOString().slice(0,10);
const mdDot=d=>d.slice(5).split('-').map(Number).join('.');
const FO_TABS=[['in','들어옴'],['out','나감'],['st','잔류·미계약']];
function foTab(b,g){const box=b.closest('.fb-off');
  box.querySelectorAll('.fo-tabs button').forEach(x=>{const on=x===b;x.classList.toggle('on',on);x.setAttribute('aria-selected',on)});
  box.querySelectorAll('.fo-r').forEach(r=>r.hidden=r.dataset.g!==g);}
function favSlotHtml(c){
  const g=REAL?.schedule?.games;if(!g)return'';
  const today=kstToday(),days=Object.keys(g).sort(),O=OFFSEASON;
  const season=O?.season||(REAL.schedule.season||new Date().getFullYear())+1;
  const mine=d=>(g[d]||[]).find(x=>x.home===c||x.away===c);
  const opening=days.find(d=>d.startsWith(season+'-'));
  const lastPrev=days.filter(d=>d.startsWith((season-1)+'-')).pop();
  const lg=x=>`<img src="${EMBLEM[x]}" alt="" loading="lazy" onerror="this.onerror=null;this.src='assets/logos/${x}.png'">`;
  const nm=x=>team(x)?.name||x;
  // 시즌 중: 정규시즌 마지막 경기 날까지, 또는 다음 시즌 개막일부터
  if((opening&&today>=opening)||(lastPrev&&today<=lastPrev)){
    const d=days.find(d=>d>=today&&mine(d));if(!d)return'';
    const x=mine(d),op=x.home===c?x.away:x.home,wd='일월화수목금토'[new Date(d+'T00:00:00Z').getUTCDay()];
    return`<a class="fb-off" href="#/games/team/${c}/${d.slice(0,4)}"><span class="fo-lbl">${d===today?'오늘 경기':'다음 경기'}</span><span class="fo-all">전체 일정 ›</span>
      <div class="fo-game"><span class="t">${lg(c)}${nm(c)} <span class="muted">vs</span> ${nm(op)}${lg(op)}</span>
      <span class="r"><b>${x.score&&d===today?esc(x.score):esc(x.time||'')}</b><small>${d===today?'':mdDot(d)+' ('+wd+') · '}${esc(x.stadium||'')}</small></span></div></a>`;
  }
  const wdOf=d=>'일월화수목금토'[new Date(d+'T00:00:00Z').getUTCDay()];
  // 시범경기 기간: 오늘(다음) 시범경기 + 정규시즌 개막 D-day 한 줄. 스토브리그 목록은 숨김
  const xp=exhPeriod();
  if(xp){
    const xm=d=>(xp.games[d]||[]).find(x=>x.home===c||x.away===c),d=xp.days.find(d=>d>=today&&xm(d));
    let gm='';
    if(d){const x=xm(d),op=x.home===c?x.away:x.home;
      gm=`<a class="fo-game" href="#/games"><span class="t">${lg(c)}${nm(c)} <span class="muted">vs</span> ${nm(op)}${lg(op)}</span>
      <span class="r"><b>${x.score&&d===today?esc(x.score):esc(x.note||x.time||'')}</b><small>${esc(x.stadium||'')} · ${d===today?'오늘':mdDot(d)+' ('+wdOf(d)+')'}</small></span></a>`;}
    const op1=xp.opening&&mine(xp.opening),oop=op1&&(op1.home===c?op1.away:op1.home);
    const dd=xp.opening?`<a class="fo-box fo-wide fo-link" href="#/games/team/${c}/${xp.opening.slice(0,4)}"><span><span class="k">정규시즌 개막까지</span><span class="v">D-${Math.round((new Date(xp.opening)-new Date(today))/864e5)}</span></span>
      <span class="vs">${oop?`${lg(oop)}<b>${nm(oop)}</b>· ${esc(op1.stadium||'')} · `:''}${mdDot(xp.opening)} (${wdOf(xp.opening)}) ›</span></a>`:'';
    return`<div class="fb-off"><span class="fo-lbl">시범경기</span>${gm}${dd}</div>`;
  }
  // 비시즌: 개막 D-day + 스프링캠프
  let open;
  if(opening){const x=mine(opening)||mine(days.find(d=>d.startsWith(season+'-')&&mine(d))),op=x&&(x.home===c?x.away:x.home);
    const n=Math.round((new Date(opening)-new Date(today))/864e5);
    open=`<a class="fo-box fo-link" href="#/games/team/${c}/${season}"><span class="k">${season} 개막까지<i>전체 일정 ›</i></span><span class="v">D-${n}</span>${op?`<span class="vs">${lg(op)}<b>${nm(op)}</b>· ${esc(x.stadium||'')}</span>`:`<small>${mdDot(opening)} 개막</small>`}</a>`;
  }else open=`<div class="fo-box"><span class="k">${season} 개막</span><span class="v sm">일정 발표 전</span><small>KBO 발표 후 D-day 표시</small></div>`;
  const cp=O?.camps?.[c],place=x=>String(x).replace(/^\S+ /,''); // 1차·2차 둘 다면 나라 이름은 빼고 도시만 (칸이 좁아서)
  const camp=`<div class="fo-box"><span class="k">스프링캠프</span>${cp?`<span class="v sm">${cp.second&&cp.second!==cp.first?esc(place(cp.first))+((place(cp.first)+place(cp.second)).length>9?'<br>→ ':' → ')+esc(place(cp.second)):esc(cp.first)}</span>
    <small>${cp.depart?(today>=cp.depart&&(!cp.return||today<=cp.return)?'캠프 진행 중':mdDot(cp.depart)+' 출국')+(cp.return?' · '+mdDot(cp.return)+' 귀국':''):esc(cp.note||'')}</small>`:`<span class="v sm">발표 전</span>`}</div>`;
  // 스토브리그: 이 구단에 들어온 사람 / 나간 사람 / 남은 사람 (최근 순)
  const rows=[];const M=FA_MKT&&FA_MKT.season===season?FA_MKT.players:[];
  for(const p of M){const s=p.signed;
    if(!s){if(p.from===c)rows.push({p,t:'st',tag:'미계약',sub:`FA 미계약 · ${esc(p.pos||'')}`,d:''});continue}
    if(s.to===c&&p.from===c)rows.push({p,t:'st',tag:'잔류',sub:`FA ${esc(s.term)}`,d:s.date});
    else if(s.to===c)rows.push({p,t:'in',tag:'영입',sub:`${nm(p.from)}에서 · FA ${esc(s.term)}`,d:s.date});
    else if(p.from===c)rows.push({p,t:'out',tag:'이적',sub:`→ ${nm(s.to)} · FA ${esc(s.term)}`,d:s.date});}
  // 구단 사이를 옮긴 이동(보상선수·트레이드 등)은 FA처럼 들어오면 '영입', 나가면 '이적'. 어떤 이동인지는 설명 줄에 (입대·전역·방출은 그대로)
  const own=['입대','전역','방출'];
  for(const m of O?.moves||[]){const det=' · '+esc(m.detail||m.kind);
    if(m.to===c&&m.from===c)rows.push({p:m,t:'st',tag:'잔류',sub:esc(m.detail||m.kind),d:m.date}); // 같은 구단 재계약(외국인 등)
    else if(m.to===c)rows.push({p:m,t:'in',tag:own.includes(m.kind)?m.kind:'영입',sub:(m.from?`${nm(m.from)}에서`:esc(m.kind))+(m.from?det:''),d:m.date});
    else if(m.from===c)rows.push({p:m,t:'out',tag:own.includes(m.kind)?m.kind:'이적',sub:(m.to?`→ ${nm(m.to)}`:esc(m.kind))+(m.to?det:''),d:m.date});}
  // 외국인·아시아쿼터(모두 단년 계약): 재계약은 '잔류', 새로 데려오면 '영입', 보류 명단 제외는 '결별', 보류 명단에만 있으면 '미계약'
  for(const f of O?.foreign?.[c]||[]){const tm=f.term?' · '+esc(f.term):'';
    if(f.status==='재계약')rows.push({p:f,t:'st',tag:'잔류',sub:`${esc(f.type)} 재계약${tm}`,d:f.date||''});
    else if(f.status==='신규')rows.push({p:f,t:'in',tag:'영입',sub:`${esc(f.type)} 신규${tm}`,d:f.date||''});
    else if(f.status==='결별')rows.push({p:f,t:'out',tag:'결별',sub:esc(f.type)+(f.note?' · '+esc(f.note):''),d:f.date||''});
    else if(f.status==='미계약')rows.push({p:f,t:'st',tag:'미계약',sub:esc(f.type),d:''});}
  const ord=r=>r.tag==='미계약'?3:{in:0,out:1,st:2}[r.t];rows.sort((a,b)=>ord(a)-ord(b)||(b.d||'').localeCompare(a.d||'')); // 들어옴 → 나감 → 잔류 → 미계약, 같은 칸은 최근 순
  // 스토브리그는 들어옴 / 나감 / 잔류·미계약 탭으로 나눠 한 번에 한 칸만 보여 줌. 처음엔 선수가 있는 첫 탭을 열어 둠(고른 탭은 기억하지 않음)
  const grp=r=>r.t==='in'||r.t==='out'?r.t:'st';
  const tab=FO_TABS.map(x=>x[0]).find(g=>rows.some(r=>grp(r)===g))||'in';
  const face=p=>{const x=findPlayer(String(p.id));return`<i class="ps-face">${x?.photo?`<img src="${esc(x.photo)}" alt="" loading="lazy" onerror="this.remove()">`:''}</i>`};
  return`<div class="fb-off"><span class="fo-lbl">비시즌</span><div class="fo-top">${open}${camp}</div>
    ${rows.length?`<div class="fo-h">스토브리그 <span>${mdDot(O?.updated||today)} 기준</span></div>
    <div class="fo-tabs" role="tablist">${FO_TABS.map(([g,l])=>{const n=rows.filter(r=>grp(r)===g).length;return`<button type="button" role="tab" class="${g===tab?'on':''}" aria-selected="${g===tab}"${n?'':' disabled'} onclick="foTab(this,'${g}')">${l}<b>${n}</b></button>`}).join('')}</div>
    <div class="fo-list">${rows.map(r=>{const inner=`<span class="fo-t ${r.t}">${esc(r.tag)}</span>${face(r.p)}<span class="tx"><b>${esc(r.p.full||fullName(r.p.id,r.p.name))}</b><small>${r.sub}</small></span>`;
      const at=` data-g="${grp(r)}"${grp(r)===tab?'':' hidden'}`;
      return r.p.id&&INDEX?.players?.[r.p.id]?`<a class="fo-r"${at} href="#/records/player/${r.p.id}">${inner}</a>`:`<div class="fo-r"${at}>${inner}</div>`}).join('')}</div>`:''}
  </div>`;
}

/* [APP-01] 홈 화면에 추가 안내: 폰에서만 홈 맨 위(PC QR 안내와 같은 자리), 이미 앱으로 열었거나 닫은 적이 있으면 안 보여요.
   안드로이드 크롬은 버튼을 누르면 바로 설치 창이 뜨고, 아이폰은 사파리에서 하는 방법을 보여줘요 */
let A2HS=null; // 안드로이드 크롬의 설치 창 (beforeinstallprompt)
const IS_IOS=/iphone|ipad|ipod/i.test(navigator.userAgent);
const isApp=()=>matchMedia('(display-mode: standalone)').matches||navigator.standalone===true;
function a2hsHtml(){
  if(!IS_PHONE||isApp()||localStorage.getItem('a2hs-off'))return'';
  const how=IS_IOS?'Safari 아래쪽 <b>공유 버튼</b>(<svg class="ios-share" viewBox="0 0 20 24" aria-hidden="true"><path d="M7 8H4.5A1.5 1.5 0 0 0 3 9.5v11A1.5 1.5 0 0 0 4.5 22h11a1.5 1.5 0 0 0 1.5-1.5v-11A1.5 1.5 0 0 0 15.5 8H13M10 15V2M6 5.5 10 1.5l4 4"/></svg>, 안 보이면 ⋯ 안에 있음)을 누르고 <b>홈 화면에 추가</b> 선택'
    :'브라우저 메뉴(⋮ 또는 ≡)에서 <b>홈 화면에 추가</b> 또는 <b>앱 설치</b> 선택';
  return `<div class="a2hs" id="a2hs"><button class="a2hs-x" aria-label="닫기" onclick="a2hsOff()">×</button>
    <img src="assets/app/icon-192.png" alt="" width="52" height="52">
    <div><b>큐런을 홈 화면에 추가하기</b><span>앱처럼 아이콘을 눌러 바로 열기</span>
    ${!IS_IOS&&A2HS?`<button class="a2hs-go" onclick="a2hsGo()">홈 화면에 추가</button>`:`<small>${how}</small>`}</div></div>`;
}
/* [MORE-12] 관심 구단·선수 초기화: 누르면 바로 둘 다 비움 */
function favReset(){fav.set({teams:[],players:[]});more('fav')}
/* [HOME-07] PC 안내: 마우스로 보는 넓은 화면(PC)에서만 홈 맨 위에 휴대폰으로 여는 QR. 보이는 조건은 css .pcqr, ×로 닫으면 다시 안 나옴 */
function pcQrHtml(){
  if(IS_PHONE||isApp()||localStorage.getItem('pcqr-off'))return'';
  return `<div class="pcqr" id="pcqr"><button class="a2hs-x" aria-label="닫기" onclick="pcQrOff()">×</button>
    <img src="assets/qr-qrun.png" alt="큐런 주소 QR 코드" width="112" height="112">
    <div><b>큐런을 모바일로 편하게 보기</b><span>휴대폰 카메라로 QR 찍고 바로 열기</span><small>qrunkbo.com</small></div></div>`;
}
function pcQrOff(){localStorage.setItem('pcqr-off','1');document.getElementById('pcqr')?.remove()}
function a2hsOff(){localStorage.setItem('a2hs-off','1');document.getElementById('a2hs')?.remove()}
async function a2hsGo(){if(!A2HS)return;A2HS.prompt();const r=await A2HS.userChoice;A2HS=null;if(r.outcome==='accepted')a2hsOff();else route()}
window.addEventListener('beforeinstallprompt',e=>{e.preventDefault();A2HS=e;if(document.getElementById('a2hs'))route()});
window.addEventListener('appinstalled',a2hsOff);
if('serviceWorker' in navigator)navigator.serviceWorker.register('sw.js').catch(()=>{});

/* [HOME-04] 선수 순위: 투수·타자 표를 따로, 표 위 탭으로 항목 전환. 데이터는 KBO 공식 기록(real.js가 TOP에 채움) */
let TOP=null;
/* 순위표 팀 이름 옆 작은 로고 */
const tlogo=c=>EMBLEM[c]?`<img class="tlogo" src="${EMBLEM[c]}" alt="" loading="lazy" onerror="this.onerror=null;this.src='assets/logos/${c}.png'">`:c==='fa'?'<i class="tlogo"></i>':''; // FA는 로고 자리만 비워 줄을 맞춰요
const RK_ITEMS={pitcher:[['W','승리'],['K9','9이닝당 탈삼진'],['ERA','평균자책점']],hitter:[['OPS','OPS'],['HR','홈런'],['H','안타'],['RBI','타점'],['SB','도루']]};
const RK_NOTE={K9:'규정이닝 충족 투수',ERA:'규정이닝 충족 투수',OPS:'규정타석 충족 타자'};
const rkSel={pitcher:'W',hitter:'OPS'};
const rkFmt=(k,v)=>v==null?'-':k==='ERA'||k==='K9'?Number(v).toFixed(2):k==='OPS'?Number(v).toFixed(3):v;
function rankHtml(kind){
  const T=RK_PREV[kind]&&PREV_TOP?PREV_TOP:TOP, k=rkSel[kind], rows=(T[kind]||{})[k]||[];
  return `<div class="rk-head"><b>${kind==='pitcher'?'투수':'타자'}</b>${seasonSw(!!RK_PREV[kind],v=>`RK_PREV['${kind}']=${v};document.getElementById('rk-${kind}').innerHTML=rankHtml('${kind}')`)}</div>
    <div class="rk-tabs" role="tablist">${RK_ITEMS[kind].map(([key,lab])=>`<button role="tab" class="${key===k?'on':''}" aria-selected="${key===k}" onclick="rkSel['${kind}']='${key}';document.getElementById('rk-${kind}').innerHTML=rankHtml('${kind}')">${lab}</button>`).join('')}</div>
    <table class="rk-table">${rows.map(r=>{const go=INDEX?.players[r.id];const nm=go?`<a class="to-p" href="#/records/player/${esc(r.id)}">${esc(r.name)}<i>›</i></a>`:esc(r.name);
      return `<tr><td class="rk-n">${r.rank}</td><td class="rk-p">${nm}</td><td class="muted"><span class="tn">${tlogo(r.team)}${esc(team(r.team)?.name||r.team)}</span></td><td class="rk-v">${rkFmt(k,r.value)}</td></tr>`}).join('')||'<tr><td class="muted">아직 기록 없음</td></tr>'}</table>
    <div class="rk-note muted">${RK_NOTE[k]?RK_NOTE[k]+' 기준 · ':''}KBO 공식 기록${k==='K9'?'으로 계산':''}</div>`;
}

/* [HOME-03] 경기 일정 (경기 탭): ‹ 날짜 › + 달력. 줄 수는 그날 경기 수만큼 */
let schedDate=null;
const ymd=d=>`${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,'0')}-${String(d.getDate()).padStart(2,'0')}`;
/* 경기가 있는 날 찾기: dir=1 다음, -1 이전. from 당일 포함 여부는 incl. 1년 안에 없으면 null */
function findGameDay(from,dir,incl){
  const d=new Date(from+'T00:00:00'); if(!incl) d.setDate(d.getDate()+dir);
  for(let i=0;i<400;i++,d.setDate(d.getDate()+dir)) if(gamesOn(ymd(d)).length) return ymd(d);
  return null;
}
/* 처음 열 때: 오늘부터 경기가 있는 첫날. 비시즌에 다음 해 일정이 발표돼 있으면 그게 곧 개막일이에요.
   (수집기가 11~3월에 다음 해 일정을 schedule.json에 넣어요. FA 카드가 개막일을 찾는 방법과 같아요)
   남은 경기가 없으면(다음 시즌 일정 발표 전) 마지막 경기일 */
function defaultSchedDate(){const t=ymd(new Date());return findGameDay(t,1,true)||findGameDay(t,-1,true)||t}
const nextSeason=()=>(REAL?.schedule?.season||new Date().getFullYear())+1;
function scheduleHtml(){
  if(!schedDate) schedDate=defaultSchedDate();
  const today=ymd(new Date()), d=new Date(schedDate+'T00:00:00'), wd='일월화수목금토'[d.getDay()];
  const games=gamesOn(schedDate);
  const prev=findGameDay(schedDate,-1,false), next=findGameDay(schedDate,1,false);
  // 안내: 앞으로 남은 경기가 없으면 다음 시즌 일정 발표 전. 발표됐고 아직 개막 전이면 개막일 표시
  // 개막일은 정규시즌 일정에서만 찾아요(시범경기 제외). 시범경기 날을 보고 있으면 '시범경기 기간' 안내
  const ns=String(nextSeason()), opening=regOpening(ns), xs=games.some(g=>g.ex)&&REAL?.schedule?.exhibition, xo=xs&&regOpening(xs.season);
  const notice=!findGameDay(today,1,true)?'' /* [UX-03] 비시즌 안내는 경기 탭 맨 위 한 줄(offSeasonNote)에 */
    :xs?`<p class="sched-note">시범경기 기간${xo?` · 정규시즌 개막 ${mdDot(xo)}`:''}</p>`
    :opening&&today<opening&&schedDate===opening?`<p class="sched-note">${ns}시즌 개막일</p>`:'';
  let wxAny=false;
  const rows=games.length?games.map(g=>{const w=gameWx(g,schedDate);if(w)wxAny=true;
    return `<div class="game${w?' has-wx':''}"><span class="tm">${tlogo(g.away)}${team(g.away).name}</span><span class="mid"><b>${g.score||g.note||g.time}</b><small>${g.ex?'<em class="ex-tag">시범</em>':''}${g.stadium}</small>${w}</span><span class="tm">${tlogo(g.home)}${team(g.home).name}</span></div>`})
    :[`<div class="game empty"><span class="muted">경기 없는 날</span></div>`];
  if(wxAny) rows.push(`<p class="gwx-note">경기 시작 시각 날씨 · 기상청 단기예보</p>`);
  return `${notice}<div class="datebar"><button onclick="moveDate(-1)" aria-label="이전 경기일"${prev?'':' disabled'}>‹</button>
      <label class="date"><span>${d.getMonth()+1}월 ${d.getDate()}일 (${wd})</span><input type="date" value="${schedDate}" onchange="schedDate=findGameDay(this.value,1,true)||findGameDay(this.value,-1,true)||this.value;refreshSched()"></label>
      <button onclick="moveDate(1)" aria-label="다음 경기일"${next?'':' disabled'}>›</button></div>
    <div class="gamehead"><span>원정</span><span>구장</span><span>홈</span></div>${rows.join('')}`;
}
function moveDate(n){const g=findGameDay(schedDate,n,false);if(g){schedDate=g;refreshSched()}} // 경기 없는 날은 건너뛰고 가장 가까운 경기일로
function refreshSched(){document.getElementById('sched').innerHTML=scheduleHtml()}

/* ---------- 플레이북 ---------- */
/* [PB-05] 플레이북 맨 위 야구장 그림: 마운드 → 구종 분석, 홈플레이트 → 작전 분석 (두 항목은 아래 목록에서 뺌) */
const PB_FIELD={pitch:{x:160,y:186,lx:160,ly:156},tactic:{x:160,y:240,lx:160,ly:270}};
// [PB-07] 야구장 위치별 버튼: 마운드는 구종 화면, 나머지는 그 위치의 작전·예외 상황 화면(#/playbook/at/위치)을 엶
const PB_SPOTS=[
  {k:'bat',  t:'타석',x:160,y:240,lx:160,ly:272},
  {k:'run',  t:'주루',x:214,y:184,lx:262,ly:214},
  {k:'def',  t:'수비',lx:78, ly:140},
  {k:'bench',t:'벤치',lx:66, ly:214},
  {k:'park', t:'구장',lx:160,ly:72}];
function pbField(){
  const tag=(x,y,t)=>`<g class="pbf-tag"><rect x="${x-34}" y="${y-12}" width="68" height="24" rx="12"/><text x="${x}" y="${y+4.5}">${t} ›</text></g>`;
  const f=PB_FIELD.pitch;
  const spot=o=>`<a class="pbf-spot" href="#/playbook/at/${o.k}" aria-label="${o.t}">
    ${o.x?`<circle class="pbf-ring" cx="${o.x}" cy="${o.y}" r="16"/><circle cx="${o.x}" cy="${o.y}" r="28" fill="transparent"/>`:''}${tag(o.lx,o.ly,o.t)}</a>`; // 위치 표시가 필요 없는 수비·벤치·구장은 동그라미 없이 이름표만
  return `<div class="pbf"><svg viewBox="0 32 320 254" role="img" aria-label="야구장 그림">
    <path class="pbf-grass" d="M160 240 L19 99 A200 200 0 0 1 301 99 Z"/>
    <path class="pbf-warn" d="M19 99 A200 200 0 0 1 301 99" fill="none"/>
    <path class="pbf-dirt" d="M160 240 L71.6 151.6 A125 125 0 0 1 248.4 151.6 Z"/>
    <rect class="pbf-grass" x="131" y="156" width="58" height="58" transform="rotate(45 160 185)"/>
    <path class="pbf-line" d="M160 240 L19 99 M160 240 L301 99"/>
    <path class="pbf-base" d="M160 240 L215 185 L160 130 L105 185 Z" fill="none"/>
    <rect class="pbf-bag" x="209" y="179" width="10" height="10" transform="rotate(45 214 184)"/>
    <rect class="pbf-bag" x="155" y="125" width="10" height="10" transform="rotate(45 160 130)"/>
    <rect class="pbf-bag" x="101" y="179" width="10" height="10" transform="rotate(45 106 184)"/>
    <circle class="pbf-dirt" cx="160" cy="240" r="13"/><path class="pbf-bag" d="M155 236 h10 v4 l-5 5 l-5 -5 z"/>
    
    <a class="pbf-spot" href="#/playbook/pitch" aria-label="${PLAYBOOK.pitch.title}">
      <circle class="pbf-ring" cx="${f.x}" cy="${f.y}" r="16"/><circle class="pbf-dirt" cx="160" cy="186" r="11"/><rect class="pbf-bag" x="155" y="184" width="10" height="3"/>
      <circle cx="${f.x}" cy="${f.y}" r="28" fill="transparent"/>${tag(f.lx,f.ly,'구종')}</a>
    ${PB_SPOTS.map(spot).join('')}
  </svg></div>`;
}
/* [PB-06] 구종 분석: 구종마다 궤적 애니메이션 (오른손 투수 기준, 회색 점선 = 직구)
   왼쪽 = 포수 시점(옆 움직임), 오른쪽 = 옆에서 본 모습(위아래 움직임), 아래 = 실밥 있는 공의 회전 방향.
   처음엔 던지기 전 모습, 누르면 한 번 던짐.
   아이폰 '동작 줄이기'를 켜도 누를 때는 움직임 (직접 누른 동작이라서. 켜 두면 도착 모습으로 바로 넘어가 버려 애니메이션이 안 보였음) */
// c: 포수 시점 곡선(릴리스 64,22 → 홈플레이트), t: 날아가는 시간(초, 느린 공일수록 길게)
// d: 공 앞면(포수 쪽)이 도는 방향 = 공이 휘는 방향 [가로, 세로(아래 +)], g: 총알처럼 도는 정도(자이로), r: 화면에 보이는 회전 속도
const PITCH_MOVE={
  fastball:{c:[68,42,74,64,80,86],t:.7, d:[-.35,-1],g:.1,r:1,  spin:'역회전 · 덜 떨어져 떠오르는 느낌'},
  twoseam: {c:[72,48,79,84,67,106],t:.76,d:[-.9,-.45],g:.15,r:.95,spin:'비스듬한 역회전 · 팔 쪽으로 휘며 가라앉음'},
  cutter:  {c:[68,46,77,80,93,98],t:.74,d:[.6,-.45],g:.5,r:.9,spin:'살짝 기운 회전 · 끝에서 짧게 꺾임'},
  slider:  {c:[66,50,81,92,104,117],t:.84,d:[.75,.3],g:.8,r:.9,spin:'총알처럼 도는 회전(자이로) · 옆으로 휘며 떨어짐'},
  sweeper: {c:[64,50,86,90,123,104],t:.9, d:[1,.05],g:.2,r:.9,spin:'옆회전 · 옆으로 크게 쓸고 감'},
  curve:   {c:[60,-4,84,56,90,132],t:1.12,d:[.3,1],g:.15,r:1,spin:'앞으로 구르는 회전(탑스핀) · 위에서 크게 떨어짐'},
  changeup:{c:[70,52,78,90,69,121],t:.95,d:[-.8,-.4],g:.2,r:.55,spin:'느린 역회전 · 직구처럼 오다 가라앉음'},
  fork:    {c:[69,26,79,36,80,133],t:.86,d:[0,-1],g:.3,r:.12,spin:'회전 거의 없음 · 앞에서 뚝 떨어짐'}};
const PA_HOLD=1.4, PA_N=60;
function paPt(c,u){const v=1-u,a=v*v*v,b=3*v*v*u,d=3*v*u*u,e=u*u*u;return [a*64+b*c[0]+d*c[2]+e*c[4],a*22+b*c[1]+d*c[3]+e*c[5]]}
const PA_SIDE_DROP=30; // 옆 그림의 릴리스 높이를 낮추는 값 (가로를 압축해서 그대로 두면 너무 높아 보임)
const paSide=(u,y)=>[16+u*128,y+(1-u)*PA_SIDE_DROP]; // 옆 그림: 왼쪽 마운드 → 오른쪽 홈플레이트, 도착 높이는 포수 시점과 같은 값
// 실밥: 테니스공 곡선(구면 위 8자), 회전축 둘레로 돌려 앞면만 그림
const PA_SEAM=Array.from({length:96},(_,i)=>{const t=i/96*2*Math.PI,a=.7,b=.3;return [a*Math.cos(t)+b*Math.cos(3*t),a*Math.sin(t)-b*Math.sin(3*t),2*Math.sqrt(a*b)*Math.sin(2*t)]});
function paSeam(m,ang,R,side){
  const d=Math.hypot(...m.d)||1, w=[-m.d[1]/d*(1-m.g),m.d[0]/d*(1-m.g),m.g], n=Math.hypot(...w)||1, k=w.map(x=>x/n);
  const C=Math.cos(ang),S=Math.sin(ang);
  const rot=p0=>{const p=[p0[0]*.8-p0[2]*.6,p0[1],p0[0]*.6+p0[2]*.8]; // 보기 좋게 살짝 비튼 기본 자세
    const kp=k[0]*p[0]+k[1]*p[1]+k[2]*p[2],x=[k[1]*p[2]-k[2]*p[1],k[2]*p[0]-k[0]*p[2],k[0]*p[1]-k[1]*p[0]];
    const q=p.map((v,i)=>v*C+x[i]*S+k[i]*kp*(1-C));
    return side?[q[2],q[1],q[0]]:q}; // 옆 그림: 1루 쪽에서 본 모습 (포수 쪽 = 오른쪽)
  let path='',on=false;
  PA_SEAM.concat([PA_SEAM[0]]).forEach(p=>{const [x,y,z]=rot(p);if(z>0){path+=(on?'L':'M')+(x*R).toFixed(2)+' '+(y*R).toFixed(2);on=true}else on=false});
  return path;
}
const paBall=r=>`<g class="pa-b"><circle class="pa-ball" r="${r}"/><path class="pa-seam"/><path class="pa-stitch"/></g>`;
function pitchAnim(id,name){
  const m=PITCH_MOVE[id]; if(!m) return '';
  const nm=(name||id).split(' (')[0], F=Array.from({length:PA_N+1},(_,i)=>paPt(PITCH_MOVE.fastball.c,i/PA_N));
  const line=pts=>'M'+pts.map(p=>p.map(v=>v.toFixed(1)).join(' ')).join('L');
  const ghost=g=>id!=='fastball'?`<path class="pa-ghost" d="${line(g)}"/>`:'';
  return `<figure class="pb-anim" data-pitch="${id}" role="button" tabindex="0" aria-label="${nm} 던지기">
    <svg class="pa-v" viewBox="0 0 160 150" role="img" aria-label="${nm} 포수 시점 궤적">
      <text class="pa-h" x="6" y="12">포수 시점</text>
      <path class="pa-plate" d="M62 141 h36 v4 l-18 5 l-18 -5 z"/>
      <rect class="pa-zone" x="58" y="78" width="44" height="54" rx="2"/><path class="pa-grid" d="M72.7 78 v54 M87.3 78 v54 M58 96 h44 M58 114 h44"/>
      <circle class="pa-rel" cx="64" cy="22" r="3"/>${ghost(F)}<path class="pa-trail"/>${paBall(3)}
      <text class="pa-side" x="6" y="146">3루 쪽</text><text class="pa-side" x="154" y="146" text-anchor="end">1루 쪽</text>
    </svg>
    <svg class="pa-s" viewBox="0 0 160 150" role="img" aria-label="${nm} 옆에서 본 궤적">
      <text class="pa-h" x="6" y="12">옆에서 본 모습</text>
      <path class="pa-ground" d="M0 141 H160"/><path class="pa-mound" d="M0 141 Q14 133 30 141 Z"/>
      <rect class="pa-zone" x="141" y="78" width="9" height="54" rx="1.5"/><path class="pa-plate" d="M138 141 h15 v3 h-15 z"/>
      <circle class="pa-rel" cx="16" cy="${22+PA_SIDE_DROP}" r="3"/>${ghost(F.map((p,i)=>paSide(i/PA_N,p[1])))}<path class="pa-trail"/>${paBall(4.6)}
      <text class="pa-side" x="6" y="132">투수</text><text class="pa-side" x="154" y="72" text-anchor="end">타자 앞</text>
    </svg>
    <figcaption><svg class="pa-spin" viewBox="-12 -12 24 24" aria-hidden="true">${paBall(10.5)}</svg><span>${m.spin}</span><span class="pa-hint" aria-hidden="true"><svg class="pa-play" viewBox="0 0 24 24"><path d="M8 5.5v13l10.5-6.5z"/></svg><svg class="pa-again" viewBox="0 0 24 24"><path d="M19 12a7 7 0 1 1-2.05-4.95" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round"/><path d="M19.5 3.5v5.5h-5.5z"/></svg></span></figcaption>
  </figure>`;
}
// 처음엔 던지기 전 모습으로 멈춰 있고, 크림색 상자를 누르면 한 번 던짐 (다시 누르면 처음부터). 다른 화면으로 가면 저절로 멈춤
let paRaf=0;
function pitchAnimStart(){
  const figs=[...document.querySelectorAll('.pb-anim')]; if(!figs.length) return;
  const SPIN_END=PA_HOLD; // 도착 뒤 SPIN_END초 더 돌다 멈춤
  const st=figs.map(f=>{const m=PITCH_MOVE[f.dataset.pitch],P=Array.from({length:PA_N+1},(_,i)=>paPt(m.c,i/PA_N));
    return {f,m,P,S:P.map((p,i)=>paSide(i/PA_N,p[1])),v:f.querySelector('.pa-v'),s:f.querySelector('.pa-s'),b:f.querySelector('.pa-spin'),t0:null}});
  const ball=(svg,x,y,R,ang,m,side)=>{const g=svg.querySelector('.pa-b'),d=paSeam(m,ang,R*.98,side);
    g.setAttribute('transform',`translate(${x.toFixed(2)} ${y.toFixed(2)})`);g.querySelector('.pa-ball').setAttribute('r',R.toFixed(2));
    g.querySelector('.pa-seam').setAttribute('d',d);const s=g.querySelector('.pa-stitch');s.setAttribute('d',d);s.style.strokeWidth=(R*.32).toFixed(2)};
  const draw=(o,ph)=>{const {m,P,S}=o,u=Math.min(Math.max(ph,0)/m.t,1),i=Math.round(u*PA_N),ang=.6+Math.min(ph,m.t+SPIN_END)*m.r*2*Math.PI*1.1;
    const tr=pts=>u>0?'M'+pts.slice(0,i+1).map(p=>p[0].toFixed(1)+' '+p[1].toFixed(1)).join('L'):'';
    const pv=paPt(m.c,u);
    o.v.querySelector('.pa-trail').setAttribute('d',tr(P));o.s.querySelector('.pa-trail').setAttribute('d',tr(S));
    ball(o.v,pv[0],pv[1],3+6*u,ang,m,false);ball(o.s,...paSide(u,pv[1]),4.6,ang,m,true);ball(o.b,0,0,10.5,ang,m,false)};
  const tick=()=>{const now=performance.now();paRaf=0;if(!document.body.contains(st[0].f)) return;
    let more=false;
    st.forEach(o=>{if(o.t0==null) return;const ph=(now-o.t0)/1000;draw(o,ph);
      if(ph>=o.m.t+SPIN_END){o.t0=null;o.f.classList.remove('on');o.f.classList.add('done')}else more=true});
    if(more) paRaf=requestAnimationFrame(tick)};
  const play=o=>{o.f.classList.add('on');
    o.t0=performance.now();if(!paRaf) paRaf=requestAnimationFrame(tick)};
  cancelAnimationFrame(paRaf);paRaf=0;
  st.forEach(o=>{draw(o,0);
    o.f.addEventListener('click',()=>play(o));
    o.f.addEventListener('keydown',e=>{if(e.key==='Enter'||e.key===' '){e.preventDefault();play(o)}})});
}
const pbCard=(i,item)=>`<div class="card pbitem${i.id===item?' hl':''}" id="pb-${i.id}"><b>${i.name}</b><p style="margin:6px 0 0">${i.body}</p></div>`;
function pbGroups(items,card,item){
  if(!items.some(i=>i.g)) return items.map(card).join('');
  const gs=[];items.forEach(i=>{let g=gs.find(x=>x.n===i.g);if(!g)gs.push(g={n:i.g,a:[]});g.a.push(i)});
  return gs.map(g=>`<h2 class="pb-gh">${g.n}</h2>`+g.a.map(i=>pbCard(i,item)).join('')).join('');
}
// 위치 화면: 작전과 예외 상황을 바로 펼쳐서 보여 줌
function pbSpotPage(k){
  const o=PB_SPOTS.find(x=>x.k===k);if(!o){location.hash='#/playbook';return}
  const part=(sec,lab)=>{const a=PLAYBOOK[sec].items.filter(i=>i.at===k);return a.length?`<h2 class="pb-gh">${lab}</h2>`+a.map(i=>pbCard(i)).join(''):''};
  if(k==='park'){loadPF();page('구장 분석',parkHtml()+part('tactic','작전')+part('rare','이럴 땐 어떻게? 예외 상황'),{tab:'playbook',back:true});return}
  page(o.t,part('tactic','작전')+part('rare','이럴 땐 어떻게? 예외 상황'),{tab:'playbook',back:true});
}
/* [PB-09] 구장 분석 (플레이북 야구장 그림의 '구장' 이름표 → #/playbook/at/park)
   - 홈구장 지도: assets/korea-map.svg 위에 구장 위치(점)와 구단 로고. 로고를 누르면 아래에서 규격 창이 올라옴
   - 담장 거리 겹쳐 보기: 구장을 골라 [좌, 좌중간, 중앙, 우중간, 우] 거리를 겹쳐 그림. 좌·중·우만 공개된 구장은 점선
   - 득점 파크팩터: data/park_factors.json (scraper/calc.py park_factors, 식은 js/metrics.js park.pf_r). 화면은 저장된 값만 보여 줌
   규격 값은 js/data.js PARK_INFO (출처 포함, 모르는 값은 null → '–' / '확인 중') */
let PF=null; // null: 불러오는 중, false: 불러오지 못함
function loadPF(){
  if(loadPF.p)return;
  loadPF.p=getJSON('park_factors.json').then(d=>{PF=d&&d.parks&&Object.keys(d.parks).length?d:false}).catch(()=>{PF=false})
    .finally(()=>{if(location.hash.startsWith('#/playbook/at/park')){const y=scrollY;route();scrollTo(0,y)}});
}
const PK_MAP={w:300,h:439,lon0:125,lat1:38.65,k:Math.cos(36.2*Math.PI/180)}; // assets/korea-map.svg와 같은 투영
PK_MAP.s=PK_MAP.w/((129.7-PK_MAP.lon0)*PK_MAP.k);
const pkXY=([la,lo])=>[(lo-PK_MAP.lon0)*PK_MAP.k*PK_MAP.s,(PK_MAP.lat1-la)*PK_MAP.s];
const PK_DIR=['좌','좌중','중','우중','우'];
const pkColor=p=>(TEAMS.find(t=>t.code===p.t[0])||{}).color||'#111';
const pkCan=p=>!!(p.d[0]&&p.d[2]&&p.d[4]); // 겹쳐 보기: 좌·중·우 거리는 있어야 그림
let PK_SEL=['잠실','대구'];
function pkBar(v,c){
  const w=v==null?0:Math.min(50,Math.abs(v-100)); // 막대 반쪽 = 50점 차이
  return `<span class="pk-bar"><i class="pk-mid"></i>${v==null?'':`<i class="pk-v" style="${v>=100?'left':'right'}:50%;width:${w}%;background:${c}"></i>`}</span>`;
}
function pkMapHtml(){
  let g='';
  for(const p of PARK_INFO){const [x,y]=pkXY(p.at),[ox,oy]=p.o;
    g+=`<line x1="${x.toFixed(1)}" y1="${y.toFixed(1)}" x2="${ox}" y2="${oy}"/><circle cx="${x.toFixed(1)}" cy="${y.toFixed(1)}" r="2.6"/>`}
  const btn=p=>`<button type="button" class="pk-mb" style="left:${p.o[0]/PK_MAP.w*100}%;top:${p.o[1]/PK_MAP.h*100}%" onclick="pkOpen('${p.n}')" aria-label="${p.n} ${p.full} 규격 보기">${p.t.map(tlogo).join('')}<span>${p.n}</span></button>`;
  return `<div class="pk-map"><img src="assets/korea-map.svg" alt="" width="${PK_MAP.w}" height="${PK_MAP.h}"><svg class="pk-pins" viewBox="0 0 ${PK_MAP.w} ${PK_MAP.h}" aria-hidden="true">${g}</svg>${PARK_INFO.map(btn).join('')}</div>`;
}
function pkFanHtml(){
  const ox=160,oy=236,s=1.55,ang=[-45,-22.5,0,22.5,45].map(a=>a*Math.PI/180),pt=(m,a)=>[ox+Math.sin(a)*m*s,oy-Math.cos(a)*m*s];
  const P=xy=>xy.map(v=>v.toFixed(1)).join(',');
  let g=`<path class="pk-fl" d="M${P(pt(130,ang[0]))} L${ox},${oy} L${P(pt(130,ang[4]))}"/>`;
  for(const r of [100,120]){const a=pt(r,ang[0]),b=pt(r,ang[4]);g+=`<path class="pk-arc" d="M${P(a)} A${r*s},${r*s} 0 0 1 ${P(b)}"/><text class="pk-rl" x="${(ox-r*s*.707-4).toFixed(1)}" y="${(oy-r*s*.707-4).toFixed(1)}">${r}m</text>`}
  const bb=27.43*s*.707;g+=`<path class="pk-dia" d="M${ox},${oy} l${bb.toFixed(1)},${-bb.toFixed(1)} l${-bb.toFixed(1)},${-bb.toFixed(1)} l${-bb.toFixed(1)},${bb.toFixed(1)}z"/>`;
  for(const n of PK_SEL){const p=PARK_INFO.find(x=>x.n===n);if(!p||!pkCan(p))continue;
    const idx=p.d.map((m,i)=>m?i:-1).filter(i=>i>=0),pts=idx.map(i=>P(pt(p.d[i],ang[i]))),all=idx.length===5,c=pkColor(p);
    g+=`<polyline points="${pts.join(' ')}" stroke="${c}" class="pk-line${all?'':' part'}"/>`+(all?'':pts.map(q=>`<circle cx="${q.split(',')[0]}" cy="${q.split(',')[1]}" r="3.2" fill="${c}"/>`).join(''))}
  const chip=p=>{const on=PK_SEL.includes(p.n),c=pkColor(p);
    return pkCan(p)?`<button type="button" class="pk-chip${on?' on':''}" aria-pressed="${on}" style="${on?`background:${c};border-color:${c}`:''}" onclick="pkToggle('${p.n}')">${p.n}</button>`
      :`<button type="button" class="pk-chip off" disabled title="담장 거리 확인 중">${p.n}</button>`};
  return `<div class="card" id="pk-fan"><div class="pk-chips">${PARK_INFO.map(chip).join('')}</div>
    <svg class="pk-fan" viewBox="0 0 320 250" role="img" aria-label="고른 구장의 담장 거리 겹쳐 보기">${g}</svg>
    <p class="muted pk-cap">실선: 다섯 곳 거리 공개 · 점선: 좌·중·우만 공개 (좌중간·우중간 거리 모름) · 흐린 버튼: 담장 거리 확인 중 · 다섯 곳을 곧게 이은 그림이라 실제 담장 곡선과 조금 다름</p></div>`;
}
function pkToggle(n){
  PK_SEL=PK_SEL.includes(n)?PK_SEL.filter(x=>x!==n):[...PK_SEL,n];
  const el=document.getElementById('pk-fan');if(el)el.outerHTML=pkFanHtml();
}
function pkPfHtml(){
  if(PF===null) return '<p class="muted">파크팩터 불러오는 중…</p>';
  if(PF===false) return '<p class="muted">파크팩터 불러오지 못함</p>';
  const rows=PARK_INFO.filter(p=>PF.parks[p.n]).sort((a,b)=>PF.parks[b.n].pf_r-PF.parks[a.n].pf_r);
  const short=rows.filter(p=>PF.parks[p.n].years.length<PF.years.length);
  return `<div class="card">${rows.map(p=>{const v=PF.parks[p.n];return `<button type="button" class="pk-rk" onclick="pkOpen('${p.n}')"><span class="pk-rn">${p.n}${v.years.length<PF.years.length?'<sup>*</sup>':''}</span>${pkBar(v.pf_r,pkColor(p))}<b>${v.pf_r}</b></button>`}).join('')}
    <p class="muted pk-cap">100 = 리그 평균 · 크면 점수가 많이 나는 구장, 작으면 적게 나는 구장${short.map(p=>{const y=PF.parks[p.n].years;return ` · * ${p.n}: ${y[0]}년부터 ${y.length}시즌 (구장이 바뀐 해부터)`}).join('')}</p></div>`;
}
function parkHtml(){
  const yrs=PF&&PF.years?` <span class="pk-sub">${PF.years[0]}~${PF.years.at(-1)} 정규시즌</span>`:'';
  return `<p class="pb-intro">구장마다 담장 거리와 높이가 달라, 같은 타구도 어떤 구장에서는 홈런이 되고 어떤 구장에서는 뜬공으로 잡힌다. 지도에서 구단 로고를 누르면 그 구장 규격과 기록이 나온다.</p>
    <h2 class="pb-gh">홈구장 지도</h2><div class="card">${pkMapHtml()}<p class="muted pk-cap">로고 누르면 구장 규격 보기 · 수도권 4곳은 선으로 위치 표시</p></div>
    <h2 class="pb-gh">담장 거리 겹쳐 보기</h2>${pkFanHtml()}
    <h2 class="pb-gh">${sterm('pf','득점 파크팩터')}${yrs}</h2>${pkPfHtml()}`;
}
function pkOpen(n){
  const p=PARK_INFO.find(x=>x.n===n);if(!p)return;pkClose();
  const v=PF&&PF.parks?PF.parks[n]:null,c=pkColor(p);
  const pf=v?`${pkBar(v.pf_r,c)}<b>${v.pf_r}</b></div><p class="muted pk-n">${v.years[0]}~${v.years.at(-1)} 정규시즌 ${v.years.length}시즌 · 이 구장 경기당 양 팀 ${v.home_rpg}점 ÷ 원정경기 ${v.road_rpg}점<br>시즌별 ${Object.entries(v.per).map(([y,x])=>y+' '+x).join(' · ')}</p>`
    :`${pkBar(null)}<b class="muted">${PF===null?'불러오는 중…':'없음'}</b></div>`;
  document.body.insertAdjacentHTML('beforeend',`<div class="pk-dim" onclick="pkClose()"></div><div class="pk-sheet" role="dialog" aria-modal="true" aria-label="${p.n} 구장 규격">
    <div class="pk-grip"></div><button type="button" class="pk-x" onclick="pkClose()" aria-label="닫기">×</button>
    <div class="pk-h"><b>${p.n}</b> <span class="muted">${p.full}</span><span class="pk-tm">${p.t.map(tlogo).join('')}</span></div>
    <div class="pk-dim5">${p.d.map((x,i)=>`<span><i>${PK_DIR[i]}</i><b>${x??'–'}</b></span>`).join('')}</div>
    <div class="pk-fh"><span class="muted">담장 높이</span> <b>${p.fh??'확인 중'}</b> <span class="muted">· 단위 m</span></div>
    ${p.f?`<p class="pk-f">${p.f}</p>`:''}
    <div class="pk-pf"><span class="pk-l">득점 파크팩터</span>${pf}
    <p class="muted pk-src">${p.src?`규격 출처 <a href="${p.src.url}" target="_blank" rel="noopener">${p.src.n}</a> · `:'규격: 구단 공식 값 확인 중 · '}파크팩터는 큐런 계산값 (100 = 리그 평균)</p></div>`);
  document.querySelector('.pk-sheet .pk-x').focus();
}
function pkClose(){document.querySelectorAll('.pk-dim,.pk-sheet').forEach(e=>e.remove())}
addEventListener('keydown',e=>{if(e.key==='Escape')pkClose()});
addEventListener('hashchange',pkClose);
// [PB-08] 내 키로 보는 스트라이크존: KBO ABS는 타자 키에 비례해 존 위·아래를 정함 (좌우는 키와 상관없이 같음)
// 2026 시즌 값(2025년과 같음): 위 = 키의 55.75%, 아래 = 키의 27.04%, 좌우 폭 47.18cm(홈플레이트 43.18cm + 양쪽 2cm)
// 판정: 홈플레이트 중간면과 끝면 두 곳에서 모두 존을 지나야 스트라이크
const ABS_ZONE={top:.5575,bot:.2704,w:47.18,base:'2026 시즌 KBO 기준'};
function pbZone(){
  return `<h2>내 키로 보는 스트라이크존 <span class="muted">ABS</span></h2>
  <div class="card pbz"><svg class="pbz-svg" viewBox="0 0 320 240" role="img" aria-label="키에 따른 스트라이크존 그림"><g id="pbz-g"></g></svg>
    <label class="pbz-row"><span>내 키</span><input id="pbz-h" type="range" min="150" max="200" step="1" value="175" oninput="pbZoneDraw()" aria-label="키 고르기"><b id="pbz-v"></b></label>
    <p id="pbz-t" class="pbz-t"></p>
    <p class="muted pbz-src">${ABS_ZONE.base} · 위 키의 ${(ABS_ZONE.top*100).toFixed(2)}%, 아래 ${(ABS_ZONE.bot*100).toFixed(2)}% · 좌우 ${ABS_ZONE.w}cm</p></div>`;
}
function pbZoneDraw(){
  const inp=document.getElementById('pbz-h');if(!inp)return;
  // 포수 뒤 왼쪽 위에서 비스듬히 본 입체 그림(우타자 기준). 1cm = 1칸, 투수 쪽(깊이)은 오른쪽 위로 비스듬히
  const h=+inp.value, Z=ABS_ZONE, CX=178, G=232;
  const pr=(X,Y,Zd)=>[CX+X+Zd*.62, G-Y-Zd*.38];      // Zd: 홈플레이트 뒤 끝에서 투수 쪽으로 cm
  const pt=(X,Y,Zd)=>pr(X,Y,Zd).map(v=>v.toFixed(1)).join(' ');
  const top=h*Z.top, bot=h*Z.bot, hw=Z.w/2;
  const plane=(Zd,cls)=>`<path class="${cls}" d="M${pt(-hw,bot,Zd)} L${pt(hw,bot,Zd)} L${pt(hw,top,Zd)} L${pt(-hw,top,Zd)} Z"/>`;
  const edge=(X,Y)=>`M${pt(X,Y,43.18)} L${pt(X,Y,0)}`;
  const plate=`<path class="pbz-plate3" d="M${pt(-21.59,0,43.18)} L${pt(21.59,0,43.18)} L${pt(21.59,0,21.59)} L${pt(0,0,0)} L${pt(-21.59,0,21.59)} Z"/>`;
  // 타자 픽토그램: 관절을 실제 3차원 위치(cm)로 잡고 존과 같은 시점으로 투영 → 몸·팔·배트의 앞뒤가 맞음
  // 우타자: 홈플레이트 왼쪽 타석에서 플레이트(오른쪽)를 보고 섬. 오른쪽 어깨·뒷발이 포수 쪽(보는 사람 쪽), 왼발이 투수 쪽
  const sc=h/175, J=(x,yy,z)=>pt(-80+x*sc, yy*h, 20+z*sc);  // x: 플레이트 쪽 +, yy: 키 비율, z: 투수 쪽 +
  const seg=(w,...q)=>`<path class="pbz-limb" style="stroke-width:${(w*sc).toFixed(1)}" d="M${q.map(v=>J(...v)).join(' L')}"/>`;
  const hd=pr(-80+7*sc,.885*h,20-1*sc);
  // 팔: 먼 쪽(왼)팔은 가슴 앞을 지나 팔꿈치가 플레이트 쪽으로, 가까운 쪽(오른)팔은 팔꿈치를 포수 쪽 뒤로 듦. 두 손은 오른쪽 어깨 위에서 배트를 잡음
  const man=`<g class="pbz-man">
    ${seg(14,[-2,.47,9],[10,.265,22],[2,.035,27])}
    ${seg(8.5,[5,.735,12],[20,.645,-2],[-3,.81,-20])}
    ${seg(26,[-4,.48,1],[4,.735,0])}
    <circle cx="${hd[0].toFixed(1)}" cy="${hd[1].toFixed(1)}" r="${(10.5*sc).toFixed(1)}"/>
    ${(()=>{const r=10.5*sc,cx=hd[0],cy=hd[1],R=r*1.08,yb=cy-r*.25; // 타자 헬멧: 머리를 덮는 둥근 윗부분 + 투수 쪽 챙, 경계는 흰 선
      return `<path d="M${(cx-R).toFixed(1)} ${yb.toFixed(1)} A${R.toFixed(1)} ${R.toFixed(1)} 0 0 1 ${(cx+R).toFixed(1)} ${yb.toFixed(1)} L${(cx+R+r*.75).toFixed(1)} ${(yb+r*.05).toFixed(1)} Q${(cx+R+r*.85).toFixed(1)} ${(yb+r*.32).toFixed(1)} ${(cx+R).toFixed(1)} ${(yb+r*.3).toFixed(1)} L${(cx-R).toFixed(1)} ${(yb+r*.3).toFixed(1)} Z"/>
      <path class="pbz-helm-line" d="M${(cx-R).toFixed(1)} ${(yb+r*.32).toFixed(1)} L${(cx+R+r*.6).toFixed(1)} ${(yb+r*.32).toFixed(1)}"/>`})()}
    ${seg(14,[-4,.47,-6],[8,.265,-20],[-2,.035,-26])}
    ${seg(8.5,[2,.735,-12],[-8,.77,-40],[-3,.81,-20])}
    <path class="pbz-bat" style="stroke-width:${(4*sc).toFixed(1)}" d="M${J(-3,.81,-20)} L${J(-15,1.19,-42)}"/>
  </g>`;
  // 비교용 물건: 실제 크기의 보통 의자(좌판 높이 약 45cm, 등받이 위 약 85cm), 홈플레이트 오른쪽
  const cp=(X,Y,Zd)=>pt(X,Y,Zd), c0=50;
  const chair=`<g class="pbz-obj">
    <path d="M${cp(c0,0,18)} L${cp(c0,45,18)} M${cp(c0+40,0,18)} L${cp(c0+40,45,18)} M${cp(c0,0,50)} L${cp(c0,45,50)} M${cp(c0+40,0,50)} L${cp(c0+40,85,50)} M${cp(c0,45,50)} L${cp(c0,85,50)}"/>
    <path class="pbz-seat" d="M${cp(c0,45,18)} L${cp(c0+40,45,18)} L${cp(c0+40,45,50)} L${cp(c0,45,50)} Z"/>
    <path class="pbz-seat" d="M${cp(c0,62,50)} L${cp(c0+40,62,50)} L${cp(c0+40,85,50)} L${cp(c0,85,50)} Z"/>
    <text class="pbz-gt off" x="${pr(c0+20,85,50)[0]}" y="${(pr(0,85,50)[1]-20).toFixed(1)}" text-anchor="middle"><tspan>보통 의자</tspan><tspan x="${pr(c0+20,85,50)[0]}" dy="12">앉는 높이 45cm</tspan></text>
  </g>`;
  // 존 위·아래 높이를 타자 쪽으로 잇는 점선
  const [zlx,zty]=pr(-hw,top,21.59), zby=pr(-hw,bot,21.59)[1]; // 타자와 같은 깊이인 중간면에 맞춤
  const guide=`<path class="pbz-guide" d="M4 ${zty.toFixed(1)} H${zlx.toFixed(1)} M4 ${zby.toFixed(1)} H${zlx.toFixed(1)}"/>
    <text class="pbz-gt" x="4" y="${(zty-4).toFixed(1)}">키의 ${(Z.top*100).toFixed(2)}%</text>
    <text class="pbz-gt" x="4" y="${(zby-4).toFixed(1)}">키의 ${(Z.bot*100).toFixed(2)}%</text>`;
  document.getElementById('pbz-g').innerHTML=`
    <ellipse class="pbz-dirt" cx="${pr(-20,0,22)[0]}" cy="${pr(0,0,22)[1]}" rx="150" ry="16"/>
    ${plate}${guide}${chair}${man}
    ${plane(43.18,'pbz-pl off')}
    <path class="pbz-edge" d="${edge(-hw,bot)} ${edge(hw,bot)} ${edge(hw,top)} ${edge(-hw,top)}"/>
    ${plane(21.59,'pbz-pl on')}${plane(0,'pbz-pl on')}
    <rect class="pbz-pl on" x="222" y="10" width="12" height="10"/><text class="pbz-tag3" x="239" y="19">중간면·끝면 판정</text>
    <rect class="pbz-pl off" x="222" y="26" width="12" height="10"/><text class="pbz-tag3 off" x="239" y="35">앞면 판정 안 함</text>`;
  document.getElementById('pbz-v').textContent=h+'cm';
  const d=(top-bot);
  document.getElementById('pbz-t').innerHTML=`땅에서 <b>${bot.toFixed(1)}~${top.toFixed(1)}cm</b> 높이, 존 높이 <b>${(top-bot).toFixed(1)}cm</b>. 공이 <b>중간면과 끝면 두 곳 모두</b>에서 이 높이 안을 지나야 스트라이크`;
}
function playbook(sec,item){
  if(sec==='at') return pbSpotPage(item);
  if(!sec){ // [PB-01] 볼만한 자료를 기사처럼 맨 위에, 용어 정리(구종·작전 등)는 아래로
    const feed=Object.entries(PLAYBOOK).flatMap(([k,v])=>(v.links||[]).map(l=>({...l,cat:v.title}))).sort((a,b)=>(a.rank??99)-(b.rank??99)); // [PB-05] rank: 큐런을 만들 때 참고한 중요도 순 (1이 맨 위 큰 글)
    const art=(l,big)=>`<a class="pb-art${big?' big':''}" href="${l.url}" target="_blank" rel="noopener">
      <span class="pb-th" aria-hidden="true">${l.ic||'⚾'}</span>
      <span class="pb-tx"><span class="pb-cat">${l.cat}</span><b>${l.head||l.name}</b>${big?`<span class="pb-desc">${l.desc.replace(/\s*\(영문\)/,'')}</span>`:''}<span class="pb-src">${l.src||''}${/영문/.test(l.desc)?' · 영문':''} · 새 창</span></span></a>`;
    // [UX-04] 준비 중인 칸은 숨김 (자료가 없으면 제목째 빼고, 항목이 없는 분류도 목록에서 뺌)
    page('플레이북',pbField()+pbZone()+(feed.length?`<h2>볼만한 자료</h2>${art(feed[0],true)}<div class="pb-feed">${feed.slice(1).map(l=>art(l)).join('')}</div>`:'')+`
      <h2>용어·개념 정리</h2>
      <div class="list card">${Object.entries(PLAYBOOK).filter(([k,v])=>!PB_FIELD[k]&&k!=='rare'&&v.items.length).map(([k,v])=>`<a class="row" href="#/playbook/${k}"><span><b>${v.title}</b><br><span class="muted">${v.items.map(i=>i.name.split(' ')[0]).slice(0,4).join(' · ')} …</span></span></a>`).join('')}</div>`,{tab:'playbook'});pbZoneDraw();
    return;
  }
  const s=PLAYBOOK[sec]; // [PB-02] [PB-03] [PB-04]
  page(s.title,(s.intro?`<p class="pb-intro">${s.intro}</p>`:'')+(sec==='pitch'?`<div class="pb-legend">오른손 투수 기준 · <i class="lg-trail"></i>공의 길 · <i class="lg-ghost"></i>직구와 비교</div>`:'')+(s.items.length?'':'<p class="muted">아직 올라온 자료 없음. 기사와 자료를 모아 곧 채울 예정</p>')+pbGroups(s.items,i=>`<div class="card pbitem" id="pb-${i.id}"><b>${i.name}</b>${i.formula?`<div class="pb-formula">${i.formula}</div>`:''}${sec==='pitch'?pitchAnim(i.id,i.name):''}<p style="margin:6px 0 0">${i.body}</p></div>`,item)+(sec==='tactic'?`<div class="list card"><a class="row" href="#/playbook/rare"><span><b>이럴 땐 어떻게? 예외 상황</b><br><span class="muted">낫아웃 · 인필드 플라이 · 보크 · 4번째 아웃 …</span></span></a></div>`:'')+
    '',{tab:'playbook',back:true});
  if(sec==='pitch') pitchAnimStart();
  if(item){const el=document.getElementById('pb-'+item);if(el){el.classList.add('hl');el.scrollIntoView({block:'center'})}}
}

/* ---------- 기록 ---------- */
/* [REC-01] 기록 탭 첫 화면: 구단 선택 (2개씩 5줄, 한글 가나다 → 영문 abc 순). 다른 구단 이동은 왼쪽 상단 ☰ 메뉴에서도 돼요 */
const teamOrder=()=>[...TEAMS].sort((a,b)=>{const h=t=>/^[가-힣]/.test(t.name)?0:1;return h(a)-h(b)||a.name.localeCompare(b.name,'ko')});
/* [SEARCH-01] 검색 탭: 검색창 하나로 팀·선수·기록을 찾아요. 비어 있으면 기록 바로 보기·팀·다가오는 기록 */
// [키, 이름, 투수/타자, 검색 별칭, 자릿수, 한 줄 설명]
const RANK_META=[
  ['AVG','타율','h','타율 avg 안타',3,'안타 ÷ 타수. 얼마나 자주 안타를 치는지.'],
  ['HR','홈런','h','홈런 hr',0,''],
  ['OPS','OPS','h','ops 오피에스 출루율 장타율',3,'출루율 + 장타율. 얼마나 자주 나가고 얼마나 멀리 치는지를 한 숫자로.'],
  ['RBI','타점','h','타점 rbi',0,''],
  ['SB','도루','h','도루 sb',0,''],
  ['OBP','출루율','h','출루율 obp',3,'안타·볼넷·몸에 맞는 공으로 나간 비율.'],
  ['ERA','평균자책점','p','평균자책점 방어율 era',2,'9이닝 동안 내준 자책점. 낮을수록 좋음'],
  ['W','승리','p','승리 다승 w',0,''],
  ['SO','탈삼진','p','탈삼진 삼진 k so',0,''],
  ['SV','세이브','p','세이브 sv',0,''],
  ['HLD','홀드','p','홀드 hld',0,''],
  ['WHIP','WHIP','p','whip 이닝당 출루',2,'이닝마다 내보낸 주자(안타+볼넷) 수. 낮을수록 좋음'],
  // [SEARCH-05] 통산 순위: 지금 등록된 현역 선수만, KBO 1군 통산 누적. 7번째 칸 'c' = 통산
  ['C_W','통산 승리','p','통산 승리 다승',0,'',  'c'],
  ['C_HLD','통산 홀드','p','통산 홀드',0,'','c'],
  ['C_SV','통산 세이브','p','통산 세이브',0,'','c'],
  ['C_HR','통산 홈런','h','통산 홈런',0,'','c'],
  ['C_SB','통산 도루','h','통산 도루',0,'','c']];
const SEASON_META=RANK_META.filter(m=>!m[6]), CAREER_META=RANK_META.filter(m=>m[6]==='c');
const rkChip=m=>`<a class="chip" href="#/records/rank/${m[0]}">${m[6]?m[1].replace('통산 ',''):m[1]}</a>`;
const rmeta=k=>RANK_META.find(m=>m[0]===k);
const recIc=m=>`<span class="rec-ic" aria-hidden="true">${m[0].replace('C_','').slice(0,3)}</span>`;
const SEARCH_IC='<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" aria-hidden="true"><circle cx="10.5" cy="10.5" r="6.5"/><path d="M15.5 15.5L20 20"/></svg>';
let searchQ='';
// [UX-11] 추천 검색어: 누르면 바로 결과가 나오는 말만 (데이터가 있어야 걸리는 말은 그 데이터가 있을 때만)
function suggestQ(){
  return ['홈런','타율','평균자책점',...(milOf().length?['상무']:[]),...(capYear()?['연봉']:[]),'일정','플레이북'];
}
const suggestHtml=()=>`<div class="s-sug"><div class="sub-h">추천 검색어</div><div class="qchips">${suggestQ().map(q=>`<button type="button" class="chip" onclick="searchGo('${q}')">${q}</button>`).join('')}</div></div>`;
function searchGo(q){searchQ=q;const i=document.getElementById('sq');if(i){i.value=q;searchAll()}else location.hash='#/records'}
// SEARCH_NOTE: 다른 화면에서 못 찾고 검색 화면으로 넘어올 때 한 번만 띄우는 말 (예: 이 선수의 기록을 찾지 못함)
let SEARCH_NOTE=null;
function toSearch(note){SEARCH_NOTE=note;searchQ='';location.replace('#/records')}
function recordsHome(){
  const note=SEARCH_NOTE;SEARCH_NOTE=null;
  page('검색',`<div class="sbox"><div class="in">${SEARCH_IC}<input id="sq" type="search" placeholder="선수·구단·기록·용어·등번호 검색" autocomplete="off" aria-label="팀, 선수, 기록, 화면 검색" value="${esc(searchQ)}" oninput="searchQ=this.value;searchAll()"></div></div>
    ${note?`<div id="s-note"><p class="muted s-note">${esc(note)}</p>${suggestHtml()}</div>`:''}
    <div id="sresults"></div>`,{tab:'records',menu:true});
  searchAll();
}
function searchAll(){
  const box=document.getElementById('sresults'), raw=searchQ.trim(), q=raw.replace(/\s+/g,'').toLowerCase();
  if(q) document.getElementById('s-note')?.remove(); // 다시 검색하면 안내는 치움
  if(!q){ // 검색 전 화면
    // [SEARCH-05] 왼쪽 메뉴(☰)와 같은 항목·순서: 구단 선택 → 시즌 → 통산 → 다가오는 기록
    box.innerHTML=`<div class="s-br">둘러보기</div><div class="sub-h">구단 선택</div>
      <div class="tgrid">${teamOrder().map(t=>`<a href="#/records/team/${t.code}"><img src="${EMBLEM[t.code]}" alt="" onerror="this.onerror=null;this.src='assets/logos/${t.code}.png'"><span>${t.name}${fav.get().teams.includes(t.code)?' ★':''}</span></a>`).join('')}${milOf().length?`<a href="#/records/sangmu" aria-label="상무 복무 선수"><img src="${SANGMU_EMBLEM}" alt="" onerror="this.onerror=null;this.src='assets/logos/sangmu.png'"><span>상무</span></a>`:''}</div> <!-- 상무 복무 선수 (원소속 구단별) -->
      <div class="sub-h">${TOP?.season||''} 시즌</div>
      <div class="qchips"><b class="qh">타자</b>${SEASON_META.filter(m=>m[2]==='h').map(rkChip).join('')}</div>
      <div class="qchips"><b class="qh">투수</b>${SEASON_META.filter(m=>m[2]==='p').map(rkChip).join('')}</div>
      <div class="sub-h sub-gap">통산 <span class="muted">현역 선수만</span></div>
      <div class="qchips">${CAREER_META.map(rkChip).join('')}</div>
      <a class="up-btn" style="margin-top:16px" href="#/records/upcoming"><i class="up-ic" aria-hidden="true"><svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M5 21V4"/><path d="M5 4h11l-2 4 2 4H5"/></svg></i><span><b>다가오는 기록 모아보기</b><small>${UPCOMING.length?`달성이 코앞인 통산 기록 ${UPCOMING.length}개`:dataOk()?'지금 코앞인 기록 없음':DATA_STATE==='fail'?'불러오지 못함':'불러오는 중…'}</small></span><em aria-hidden="true">›</em></a>`;
    return;
  }
  if(/^\d{1,3}$/.test(q)){ // [SEARCH-04] 등번호 검색: 숫자만 넣으면 전 구단에서 그 번호 선수 (경기 중 이름이 안 보일 때)
    const order=teamOrder().map(t=>t.code), n=String(+q);
    const hits=searchList().filter(p=>p.no!=null&&String(+p.no)===n&&String(p.no).trim()!=='')
      .sort((a,b)=>(a.squad==='1군'?0:1)-(b.squad==='1군'?0:1)||order.indexOf(a.team)-order.indexOf(b.team));
    box.innerHTML=`<div class="grp"><div class="grp-h">등번호 ${esc(n)}번 <span>${hits.length}명 · 1군 먼저</span></div>${hits.map(p=>`<a class="rrow" href="#/records/player/${esc(p.id)}"><i class="ps-face">${p.photo?`<img src="${esc(p.photo)}" alt="" loading="lazy" onerror="this.remove()">`:''}</i><span><span class="nm"><b>${esc(p.name)}</b><i>›</i></span><small>${esc(p.pos)} · ${esc(p.squad)}</small></span><span class="rv no-team">${tlogo(clubOf(p))}${esc(team(clubOf(p))?.name||'')}</span></a>`).join('')||'<p class="muted">그 번호를 단 선수 없음</p>'}</div>`;
    return;
  }
  const jamo=/^[ㄱ-ㅎ]+$/.test(q), has=t=>jamo?initials(t).includes(q):t.toLowerCase().replace(/\s+/g,'').includes(q);
  // [SEARCH-08] '두산 연봉', '양의지 기록'처럼 이름 뒤에 붙은 말은 떼고 이름으로도 찾음
  const rest=n=>{n=nrm(n);return n&&q.startsWith(n)&&q.length>n.length?q.slice(n.length):null};
  const teamNames=t=>[t.name,t.full,...(TEAM_ALIAS[t.code]||'').split(' ')];
  const teams=teamOrder().filter(t=>has(t.name)||has(t.full)||(!jamo&&teamNames(t).some(n=>nrm(n).length>=2&&(nrm(n).includes(q)||rest(n)!=null))));
  const qs=q.replace(/(순위|랭킹|1위|top\d*|리더|왕|킹)$/,'')||q; // '홈런 순위', '다승왕' → 홈런, 다승
  const screens=jamo?[]:[...teams.flatMap(t=>teamNames(t).some(n=>{const r=rest(n);return r&&kwHit(r,PAY_KW)})&&capYear()&&SAL_CAP.total[capYear()][t.code]
      ?[{t:`${t.name} 연봉`,s:'선수 연봉 순위 · 총연봉 / 샐러리캡',h:`#/records/team/${t.code}/pay`}]:[]),
    ...screenList().filter(x=>kwHit(q,x.k)||kwHit(qs,x.k))];
  const pbItems=jamo?[]:Object.entries(PLAYBOOK).flatMap(([k,v])=>v.items.filter(i=>has(i.name)).map(i=>({...i,sec:k,secT:v.title}))).slice(0,8);
  const awards=jamo?[]:awardHits(q);
  const players=searchList().filter(p=>has(p.name)||(!jamo&&p.name.length>=2&&rest(p.name)!=null&&kwHit(rest(p.name),PAY_KW+' 기록 성적 수상 프로필 정보 연봉')))
    .sort((a,b)=>(a.name.startsWith(raw)?0:1)-(b.name.startsWith(raw)?0:1)||(a.squad==='1군'?0:1)-(b.squad==='1군'?0:1)||a.name.localeCompare(b.name,'ko'));
  const stats=RANK_META.filter(m=>[m[1],...m[3].split(' ')].some(w=>jamo?has(w):nrm(w).includes(qs)));
  const grp=(h,n,body)=>`<div class="grp"><div class="grp-h">${h} <span>${n}</span></div>${body}</div>`;
  const srow=x=>`<a class="rrow" href="${esc(x.h)}"${x.ext?' target="_blank" rel="noopener"':x.j?` onclick="JUMP='${x.j}'"`:''}><span><span class="nm"><b>${esc(x.t)}</b><i>›</i></span><small>${esc(x.s)}</small></span></a>`;
  box.innerHTML=(screens.length?grp('화면',screens.length,screens.map(srow).join('')):'')
    +(teams.length?grp('팀',teams.length,teams.map(t=>`<a class="rrow" href="#/records/team/${t.code}"><img class="fav-logo" src="${EMBLEM[t.code]}" alt="" onerror="this.onerror=null;this.src='assets/logos/${t.code}.png'"><span class="nm"><b>${t.full}</b><i>›</i></span></a>`).join('')):'')
    +(stats.length?grp('기록','',stats.map(m=>`<a class="rrow" href="#/records/rank/${m[0]}">${recIc(m)}<span><span class="nm"><b>${m[1]}</b><i>›</i></span><small>${m[2]==='h'?'타자':'투수'} · ${m[6]?'현역 통산':TOP?.season||''} 순위 보기</small></span></a>`).join('')):'')
    +(players.length?grp('선수',players.length,players.slice(0,10).map(p=>{const l=p.last||{};
      return `<a class="rrow" href="#/records/player/${esc(p.id)}"><i class="ps-face">${p.photo?`<img src="${esc(p.photo)}" alt="" loading="lazy" onerror="this.remove()">`:''}</i><span><span class="nm"><b>${esc(p.name)}</b><i>›</i></span><small>${esc(team(clubOf(p))?.name||'')} · ${esc(p.pos)} · ${esc(p.squad)}</small></span><span class="rv">${p.pos==='투수'?(l.ERA!=null?'평균자책점 '+fx(l.ERA,2):''):(l.AVG!=null?'타율 '+fx(l.AVG,3):'')}</span></a>`}).join('')
      +(players.length>10?`<div class="ps-more">${players.length-10}명 더 · 더 입력해서 좁히기</div>`:'')):'')
    +awards.map(a=>grp(`${a.name} 수상`,`현역 ${a.list.length}명`,a.list.slice(0,8).map(({p,ys})=>`<a class="rrow" href="#/records/player/${esc(p.id)}/honors"><i class="ps-face">${p.photo?`<img src="${esc(p.photo)}" alt="" loading="lazy" onerror="this.remove()">`:''}</i><span><span class="nm"><b>${esc(p.name)}</b><i>›</i></span><small>${esc(team(clubOf(p))?.name||'')} · ${esc(p.pos)}</small></span><span class="rv">${ys.length}회 · ${ys.slice(-3).join(', ')}</span></a>`).join('')
      +(a.list.length>8?`<div class="ps-more">${a.list.length-8}명 더</div>`:''))).join('')
    +(pbItems.length?grp('플레이북','용어 설명',pbItems.map(i=>srow({t:i.name,s:i.secT,h:`#/playbook/${i.sec}/${i.id}`})).join('')):'')
    ||`<p class="muted s-note">'${esc(raw)}' 찾는 결과 없음</p>${suggestHtml()}`;
}
/* [SEARCH-08] 화면 검색: 사이트에 있는 화면·데이터를 '연봉', '샐러리캡', 'FA', '일정', '골든글러브', '상무' 같은 말로 찾기.
   k = 찾는 말(띄어쓰기로 나눔). 찾는 말이 검색어를 품거나(샐러리캡 ⊃ 샐러), 검색어가 두 글자 이상 한글 낱말을 품으면(연봉순위 ⊃ 연봉) 걸림.
   j = 그 화면에서 바로 내려갈 자리(id) */
const nrm=s=>String(s??'').toLowerCase().replace(/\s+/g,'');
const KW_LOOSE=new Set(['순위','선수','기록','설정','구단','공식','사이트','모아보기','복무','시장','관련']); // 검색어 안에 들어 있다고 걸리게 하기엔 너무 흔한 말
const kwHit=(q,k)=>!!q&&k.split(' ').some(w=>{w=nrm(w);return w&&(w.includes(q)||(w.length>=2&&/[가-힣]/.test(w)&&!KW_LOOSE.has(w)&&q.includes(w)))});
const TEAM_ALIAS={lg:'엘지 트윈스',doosan:'베어스',kia:'기아 타이거즈 해태',samsung:'라이온즈',lotte:'자이언츠',hanwha:'이글스',ssg:'에스에스지 랜더스',nc:'엔씨 다이노스',kt:'케이티 위즈',kiwoom:'히어로즈 넥센'};
const PAY_KW='연봉 총연봉 연봉순위 샐러리캡 샐캡 페이롤 몸값 보수 연봉총액 경쟁균형세 사치세 연봉킹';
let JUMP=null;
function payTeam(){ // 10개 구단 총연봉 표가 있는 화면: 관심 구단, 없으면 총연봉 1위 구단
  const y=capYear(),f=fav.get().teams.find(c=>y&&SAL_CAP.total[y][c]);
  return f||(y?Object.entries(SAL_CAP.total[y]).sort((a,b)=>b[1]-a[1])[0][0]:null);
}
function screenList(){
  const L=[],add=(t,s,h,k,j)=>L.push({t,s,h,k:nrm(t)+' '+t+' '+k,j});
  add('KBO 순위','홈 · 팀 승·패·승률·게임차','#/home','팀순위 구단순위 승률 승패 게임차 등수 정규시즌 리그','sec-standings');
  add('순위 레이스','홈 · 구단별 승패 마진 흐름 그래프','#/home','순위변화 순위추이 순위그래프 승패마진 5할 레이스 그래프','sec-race');
  if(TOP) add('선수 순위',`홈 · ${TOP.season} 타자·투수 TOP`,'#/home','개인순위 리더 타이틀','sec-top');
  if(faMarketHtml()) add('FA 시장',`홈 · ${FA_MKT.season} FA 승인·계약 현황`,'#/home','fa 에프에이 자유계약 이적 잔류 계약 스토브리그 미계약','sec-fa');
  if(payTeam()) add('10개 구단 총연봉 순위',`${capYear()} KBO 발표 · 샐러리캡 · 선수 연봉 순위`,`#/records/team/${payTeam()}/pay`,PAY_KW,'pay-teams');
  add('경기 일정','경기 탭 · 날짜별 경기·결과','#/games','일정 경기일정 스케줄 오늘경기 내일경기 경기결과 결과 스코어 시합 개막 경기');
  add('다가오는 기록 모아보기',`달성이 코앞인 통산 기록 ${UPCOMING.length}개`,'#/records/upcoming','다가오는기록 대기록 달성 임박 마일스톤 기록달성');
  if(milOf().length) add('상무 복무 선수','원소속 구단별 · 전역 빠른 순','#/records/sangmu','상무 군대 군복무 전역 입대 국군체육부대 군인');
  add('플레이북','볼만한 자료 · 용어·개념 정리','#/playbook','용어 야구용어 사전 규칙 자료 영상 공부');
  add('구장 분석','플레이북 · 홈구장 지도 · 담장 거리 · 파크팩터','#/playbook/at/park','구장 야구장 경기장 파크팩터 담장 펜스 규격 홈구장 지도 잠실 고척 문학 수원 대전 대구 광주 창원 사직');
  for(const [k,v] of Object.entries(PLAYBOOK)) add(v.title,'플레이북','#/playbook/'+k,'');
  add('관심 구단·선수 설정','더보기','#/more/fav','관심 즐겨찾기 응원팀 내팀 관심구단 관심선수');
  add('아바타 설정','더보기','#/more/avatar','아바타 캐릭터');
  add('구단별 공식 홈페이지','더보기 · 관련 사이트','#/more/homepages','홈페이지 공식 사이트 링크 예매 티켓');
  for(const l of LINKS) L.push({t:l.name,s:'관련 사이트 · 새 창',h:l.url,k:nrm(l.name),ext:true});
  add('서비스 소개','더보기','#/more/about','서비스 소개 큐런 소개 공지 알림 소식 about');
  add('개발 기록','더보기','#/more/log','업데이트 변경 패치');
  return L;
}
// 수상: KBO 수상 현황(awards.json)에서 지금 등록된 선수만, 많이 받은 순
const AWARD_KW={'MVP':'mvp 엠브이피 최우수선수 정규시즌mvp','골든글러브':'골든글러브 골글','신인상':'신인상 신인왕','KBO 수비상':'수비상 kbo수비상'};
function awardHits(q){
  const names=Object.keys(AWARD_KW).filter(a=>kwHit(q,AWARD_KW[a]+' 수상 시상'));
  if(!names.length)return[];
  if(!AWARDS){loadAwards();return[]}
  return names.map(name=>({name,list:Object.entries(AWARDS).map(([id,l])=>({p:findPlayer(id),ys:l.filter(x=>x.a===name).map(x=>x.y).sort((a,b)=>a-b)}))
    .filter(x=>x.p&&x.ys.length).sort((a,b)=>b.ys.length-a.ys.length||b.ys.at(-1)-a.ys.at(-1))})).filter(a=>a.list.length);
}

/* [SEARCH-02] 기록별 순위: 수집 때 미리 계산한 data/ranks/<기록>.json. 선수 페이지에서 오면 그 선수 줄을 강조 */
const RANKS={};
async function rankPage(key,hl,mode){
  const m=rmeta(key); if(!m){recordsHome();return}
  page(m[1]+' 순위','<p class="muted">순위 불러오는 중…</p>',{tab:'records',back:true});
  const prev=RANK_PREV===key&&!!PREV_TOP, C=prev?PRANKS:RANKS;
  let d=C[key];
  if(!d){try{d=C[key]=await getJSON((prev?'prev/':'')+'ranks/'+key+'.json')}catch(e){$view.innerHTML=(prev?'<p class="muted">지난 시즌 순위 파일 없음</p>':'<p class="muted">순위 파일이 아직 없음. 다음 수집 때 생성</p>')+'<a class="more-link" href="#/records">기록 검색으로 ›</a>';return}}
  if(!location.hash.startsWith('#/records/rank/'+key))return; // 불러오는 사이 다른 화면으로 갔으면 그만
  const inQ=d.rate&&hl&&d.qualified.some(r=>r.id===hl);
  if(!mode) mode=d.rate&&(!hl||inQ)?'q':'a';
  const rows=mode==='q'&&d.rate?d.qualified:d.all, me=hl?rows.findIndex(r=>r.id===hl):-1;
  const p=hl&&(findPlayer(hl)||INDEX?.players?.[hl]);
  const row=r=>`<tr class="${r.id===hl?'me':''}"><td class="n">${r.r}</td><td>${INDEX?.players?.[r.id]?`<a class="to-p" href="#/records/player/${esc(r.id)}">${esc(r.name)}<i>›</i></a>`:esc(r.name)}</td><td class="muted"><span class="tn">${tlogo(r.team)}${esc(team(r.team)?.name||r.team)}</span></td><td class="v">${fx(r.v,m[4])}</td></tr>`;
  const top=me>=10?5:20; // 강조할 선수가 아래쪽이면 위 5명만 보이고 ⋯ 다음에 그 선수 줄
  let body=rows.slice(0,top).map(row).join('')||`<tr><td class="muted" colspan="4">아직 기록 없음</td></tr>`;
  if(me>=top) body+=`<tr class="gap"><td colspan="4">⋯</td></tr>`+rows.slice(me-1,me+2).map(row).join('');
  C[key].__all=rows.map(row).join('');
  const more=rows.length>top?`<button class="chip more-rk" onclick="document.getElementById('rkb').innerHTML=${prev?'PRANKS':'RANKS'}['${key}'].__all;this.remove();document.querySelector('.rl tr.me')?.scrollIntoView({block:'center'})">전체 ${rows.length}명 보기</button>`:'';
  const href=md=>`#/records/rank/${key}/${hl||'-'}/${md}`;
  page(m[1]+' 순위',`
    ${p?`<a class="from" href="#/records/player/${esc(hl)}">‹ ${esc(p.name)} 선수 기록으로 ${me>=0?' · '+rows[me].r+'위':''}</a>`:''}
    <div class="rk-top">${recIc(m)}<b>${m[1]}</b><span class="muted">${d.career?'1군 통산 · 현역':d.season+' 정규시즌'} · ${m[2]==='h'?'타자':'투수'}</span>${d.career?'':seasonSw(prev,v=>`RANK_PREV=${v}?'${key}':null;rankPage('${key}',${hl?`'${esc(hl)}'`:'null'},'${mode}')`)}</div>
    ${m[5]?`<p class="rk-desc">${m[5]}</p>`:''}
    ${d.rate?`<div class="seg2"><a class="${mode==='q'?'on':''}" href="${href('q')}" onclick="event.preventDefault();location.replace(this.href)">${m[2]==='h'?'규정타석':'규정이닝'} 충족 ${d.qualified.length}명</a><a class="${mode==='a'?'on':''}" href="${href('a')}" onclick="event.preventDefault();location.replace(this.href)">전체 (${d.min}${m[2]==='h'?'타석':'이닝'} 이상) ${d.all.length}명</a></div>`
      :`<div class="rk-desc">${d.career?`지금 등록된 현역 ${m[2]==='h'?'타자':'투수'} ${d.all.length}명 · KBO 1군 통산 기록. 은퇴한 선수는 제외`:`${m[2]==='h'?'타자':'투수'} ${d.all.length}명 · 누적 기록이라 규정과 상관없이 모두 줄 세움`}</div>`}
    ${p&&me<0?`<p class="note">${esc(p.name)} 선수는 ${mode==='q'?'규정'+(m[2]==='h'?'타석':'이닝')+'을 채우지 못해 이 목록에 없음. 전체 탭에서 확인':'이 기록으로 순위에 들지 않음'}</p>`:''}
    <div class="card rk-card"><table class="rl"><tbody id="rkb">${body}</tbody></table>${more}</div>
    <div class="note">KBO 공식 기록 · 매일 새벽 수집 때 순위를 새로 계산</div>`,{tab:'records',back:true});
}

let drawerTeam=null;
function openDrawer(){
  const cur=drawerTeam, favs=fav.get().teams;
  document.getElementById('drawer').innerHTML=`<div class="dr-search"><input id="psearch" type="search" placeholder="선수 이름·초성·등번호로 검색" autocomplete="off" aria-label="선수 이름 검색" oninput="searchPlayers(this.value)"><div id="presults" role="listbox"></div></div>
    <div class="dr-h">구단 선택</div>
    <div class="dr-tgrid">${teamOrder().map(t=>{const inner=`<img src="${EMBLEM[t.code]}" alt="" onerror="this.onerror=null;this.src='assets/logos/${t.code}.png'"><span>${t.name}${favs.includes(t.code)?' ★':''}</span>`;
      return t.active?`<a class="${t.code===cur?'on':''}" href="#/records/team/${t.code}">${inner}</a>`:`<div class="off">${inner}</div>`}).join('')}</div>
    <div class="dr-h">${TOP?.season||''} 시즌</div>
    <div class="dr-chips"><b>타자</b>${SEASON_META.filter(m=>m[2]==='h').map(rkChip).join('')}</div>
    <div class="dr-chips"><b>투수</b>${SEASON_META.filter(m=>m[2]==='p').map(rkChip).join('')}</div>
    <div class="dr-h">통산 <span>현역 선수만</span></div>
    <div class="dr-chips">${CAREER_META.map(rkChip).join('')}</div>
    <a class="dr-item dr-up" href="#/records/upcoming"><span>다가오는 기록 모아보기</span></a>`;
  document.body.classList.add('drawer-open');document.getElementById('drawer-bg').hidden=false;
}
/* 선수 검색: 이름 일부 또는 초성(ㅇㅅㅌ). index.json 목록 + 불러온 구단 기록만 (가짜 없음) */
const CHO='ㄱㄲㄴㄷㄸㄹㅁㅂㅃㅅㅆㅇㅈㅉㅊㅋㅌㅍㅎ';
const initials=t=>[...t].map(c=>{const n=c.charCodeAt(0)-0xAC00;return n>=0&&n<11172?CHO[Math.floor(n/588)]:c}).join('');
const esc=t=>String(t??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
function searchList(){
  const list=[]; const seen=new Set();
  if(INDEX) for(const [id,x] of Object.entries(INDEX.players)){list.push({id,...x});seen.add(id)}
  for(const code in TEAM_DATA) for(const p of TEAM_DATA[code].players||[]) if(!seen.has(p.id)&&!(INDEX&&INDEX.teams.includes(code))) list.push(p);
  return list;
}
function searchPlayers(q,boxId='presults'){
  const box=document.getElementById(boxId); q=q.trim().replace(/\s+/g,'');
  if(!q){box.innerHTML='';return}
  const jamoOnly=/^[ㄱ-ㅎ]+$/.test(q), num=/^\d{1,3}$/.test(q); // 숫자만 넣으면 등번호 검색 (1군 먼저, 구단 순)
  const order=teamOrder().map(t=>t.code);
  const hits=num?searchList().filter(p=>p.no!=null&&String(p.no).trim()!==''&&String(+p.no)===String(+q))
      .sort((a,b)=>(a.squad==='1군'?0:1)-(b.squad==='1군'?0:1)||order.indexOf(a.team)-order.indexOf(b.team))
    :searchList().filter(p=>{const n=fullName(p.id,p.name);return jamoOnly?initials(p.name).includes(q)||initials(n).includes(q):[p.name,n].some(x=>x.replace(/\s+/g,'').toLowerCase().includes(q.toLowerCase()))})
    .sort((a,b)=>{const s=x=>(jamoOnly?initials(x.name):x.name).startsWith(q)?0:1;return s(a)-s(b)||(a.squad==='1군'?0:1)-(b.squad==='1군'?0:1)||a.name.localeCompare(b.name,'ko')});
  box.innerHTML=hits.length?hits.slice(0,10).map(p=>`<a class="ps-item" href="#/records/player/${esc(p.id)}"><i class="ps-face">${p.photo?`<img src="${esc(p.photo)}" alt="" loading="lazy" onerror="this.remove()">`:''}</i><div><b>${esc(fullName(p.id,p.name))}</b><span>${esc(team(clubOf(p))?.name||'')} · ${esc(p.squad)} · ${esc(p.pos)} · No.${esc(p.no??'-')}</span></div></a>`).join('')+(hits.length>10?`<div class="ps-more">${hits.length-10}명 더 · 더 입력해서 좁히기</div>`:'')
    :'<div class="ps-more">찾는 선수 없음</div>';
}
function closeDrawer(){document.body.classList.remove('drawer-open');document.getElementById('drawer-bg').hidden=true}
$menu.onclick=shareHere;
function shareHere(){
  // 선수·구단은 미리보기 페이지 주소로 공유 (카톡에 이름·핵심 기록이 뜨게, scripts/share_pages.py)
  const m=location.hash.match(/^#\/records\/(player|team)\/([\w-]+)$/);
  const url=m?`${location.origin}/s/${m[1]==='player'?'p':'t'}/${m[2]}.html`:location.href, title=document.title;
  if(navigator.share){navigator.share({title,url}).catch(()=>{});return} // 휴대폰: 카톡·문자 등 공유 창
  (navigator.clipboard?navigator.clipboard.writeText(url):Promise.reject()).then(()=>shareToast('링크 복사됨'),()=>shareToast('복사 실패 · 주소창에서 복사하기'));
}
function shareToast(t){let el=document.getElementById('share-toast');if(!el){el=document.createElement('div');el.id='share-toast';document.body.appendChild(el)}
  el.textContent=t;el.classList.add('on');clearTimeout(shareToast.t);shareToast.t=setTimeout(()=>el.classList.remove('on'),1800)}
function titleOnScroll(){if(!$title.classList.contains('ts'))return;const h=document.querySelector('#view .hero');$title.classList.toggle('show',!!h&&h.getBoundingClientRect().bottom<60)}
window.addEventListener('scroll',titleOnScroll,{passive:true});
// [SEARCH-06] 아래 검색 탭을 누르면 이전 검색어 없이 항상 기본 검색 화면
document.querySelector('#tabbar [data-tab="records"]')?.addEventListener('click',()=>{searchQ='';if(location.hash==='#/records')route()});
document.getElementById('drawer-bg').onclick=closeDrawer;

function teamDetail(code){
  const t=team(code), d=TEAM_DATA[code];
  if(!d||d.failed){page(t.full,dataMsg('구단 기록'),{tab:'records',menu:true});return}
  drawerTeam=code;
  const season=demoSeason??isSeason(), s=d.season, pct=s.pct??s.w/(s.w+s.l);
  const graph=season?
    `<h3 style="margin:0;font-size:14px">월별 승률</h3>${lineChart(d.monthly.map(m=>({x:m.m,v:m.pct})),{fmt:v=>v.toFixed(3)})}
     <h3 style="margin:4px 0 0;font-size:14px">월별 순위</h3>${lineChart(d.monthly.map(m=>({x:m.m,v:m.rank})),{invert:true,min:1,max:10,fmt:v=>v+'위'})}`:
    `<h3 style="margin:0;font-size:14px">최근 10년 순위</h3>${lineChart(d.tenYears.map(y=>({x:String(y.y).slice(2),v:y.rank})),{invert:true,min:1,max:10,fmt:v=>v+'위'})}`;
  /* 선수 정렬: 이번 시즌 해당 군(1군/퓨처스) 출장량 많은 순. 투수는 이닝, 야수는 타석(퓨처스는 공식에 타석이 없어 경기 수→타수) */
  const lv=sq=>sq==='1군'?'1군':'퓨처스';
  const cur=(p,sq)=>(p.seasons||[]).find(x=>x.y===s.year&&(x.level?x.level===lv(sq):true))||{};
  const isP=p=>p.pos==='투수';
  const load=(p,sq)=>{const c=cur(p,sq);return isP(p)?[c.ip||0,c.G||0]:sq==='1군'?[c.PA||0,c.G||0]:[c.G||0,c.AB||0]};
  const order=sq=>(a,b)=>{const x=load(a,sq),y=load(b,sq);return y[0]-x[0]||y[1]-x[1]||a.name.localeCompare(b.name,'ko')};
  const cell=(p,sq)=>{ // 사진 아래 이름과 등번호만 (정렬은 출장량 순 그대로)
    return `<a class="pl" href="#/records/player/${p.id}"><div class="face">${faceHtml(p)}</div>${p.name.replace(sq+' ','')}<small>No.${p.no}</small></a>`};
  const grid=sq=>{const ps=[...d.players.filter(p=>p.squad===sq),...(sq==='2군'?(TEAM_DATA.sangmu?.players||[]).filter(p=>p.club===code&&milDone(p)):[])]; // 기사로 전역이 확인된 상무 선수는 구단 명단에 오르기 전까지 2군에
    const part=(lab,list)=>list.length?`<h3 class="plsub">${lab}</h3><div class="players">${list.sort(order(sq)).map(p=>cell(p,sq)).join('')}</div>`:'';
    return part(`투수 <span class="muted">이닝 많은 순</span>`,ps.filter(isP))+part(`야수 <span class="muted">${sq==='1군'?'타석':'경기'} 많은 순</span>`,ps.filter(p=>!isP(p)))};
  const favOn=fav.get().teams.includes(code);
  page(t.full,` <!-- [UX-02] 맨 위 제목은 구단 이름. 구단 이름은 로고 옆 (선수 화면의 사진·이름과 같은 배치) -->
    <section class="teamtop"> <!-- [REC-02] 모바일 한 화면 안 -->
      <div class="hero hx"> <!-- [REC-18] 선수 화면과 같은 틀: 이름 줄 → 한 줄 요약 → 핵심 숫자 → 연봉은 흰 줄로 -->
        <div class="hx-top"><div class="hx-ph lg"><img src="${EMBLEM[code]}" alt="" onerror="this.onerror=null;this.src='assets/logos/${code}.png'"></div>
          <div class="hx-id"><div class="hx-nm">${t.full}</div><div class="hx-sub">${s.year} 시즌${d.manager?` · 감독 ${esc(d.manager)}`:''}</div></div>
          <button class="hx-fav${favOn?' on':''}" aria-label="${favOn?'관심 구단 해제':'관심 구단으로'}" onclick="fav.toggle('teams','${code}');route()">${favOn?'✓ 관심':'+ 관심'}</button></div>
        ${(()=>{const ty=(d.tenYears||[]).filter(y=>y.y<s.year), best=ty.length?Math.min(...ty.map(y=>y.rank)):null; // 한 줄 요약: 최근 10년과 비교
          const tail=best==null?'':s.rank<best?(s.rank===1?` · 최근 ${ty.length+1}년 중 첫 1위`:` · 최근 ${ty.length+1}년 중 최고 순위`):'';
          return `<div class="hx-say"><i>${s.year}</i><span>최종 순위 ${s.rank}위${tail}</span></div>`})()}
        <div class="hx-strip c3"><div><b>${s.rank}위</b><small>순위</small></div><div><b>${pct.toFixed(3)}</b><small>승률</small></div><div><b>${s.w}-${s.l}-${s.d}</b><small>승-패-무</small></div></div>${teamLeaders(code,d,s)}</div>
      ${teamPayLine(code)}
      <div class="chips" style="margin-bottom:8px"> <!-- 그래프 전환. 처음엔 시즌 중이면 올해, 비시즌이면 최근 10년 -->
        <button class="chip ${!season?'on':''}" onclick="demoSeason=false;route()">최근 10년</button>
        <button class="chip ${season?'on':''}" onclick="demoSeason=true;route()">${s.year} 시즌</button></div>
      <div class="card">${graph}</div>
    </section>
    ${(()=>{const ups=upSorted().filter(u=>findPlayer(u.player)?.team===code).slice(0,3); // [REC-11] 팀별 다가오는 기록 3개
      return ups.length?`<h2>다가오는 기록</h2><div class="card list up-tint">${ups.map(u=>{const p=findPlayer(u.player);
        return `<a class="row" href="#/records/player/${p.id}/honors" onclick="event.preventDefault();honorFocus('up',this.href)"><span><b>${u.title}</b><br><span class="muted">${p.name}</span></span><span class="up-left">${u.left}</span></a>`}).join('')}</div>
        <a class="more-link" href="#/records/upcoming">전체 구단 다가오는 기록 보기 ›</a>`:''})()}
    ${(()=>{ // [REC-03·04] 선수 명단: 1군 · 2군 · 군 복무(상무) 탭. 처음엔 1군, 구단을 바꾸면 다시 1군
      const mil=milOf(code), n={'1군':d.players.filter(p=>p.squad==='1군').length,'2군':d.players.filter(p=>p.squad==='2군').length+(TEAM_DATA.sangmu?.players||[]).filter(p=>p.club===code&&milDone(p)).length,mil:mil.length};
      if(rosterTab.code!==code) rosterTab={code,tab:'1군'};
      const tab=rosterTab.tab==='mil'&&!mil.length?'1군':rosterTab.tab;
      const tabs=[['1군','1군'],['2군','2군'],...(mil.length?[['mil','군 복무']]:[])];
      const body=tab==='1군'?`<p class="note" style="margin:0 0 8px">${s.year} 시즌</p>${grid('1군')}`:tab==='2군'?`<p class="note" style="margin:0 0 8px">${s.year} 퓨처스</p>${grid('2군')}`
        :`<p class="note" style="margin:0 0 8px">상무(국군체육부대)에서 복무 중인 선수. 전역 빠른 순</p><div class="players mil">${mil.map(milCell).join('')}</div><a class="more-link" href="#/records/sangmu">전체 구단 상무 선수 보기 ›</a>`;
      return `<h2 id="roster">선수</h2><div class="seg2 roster-seg">${tabs.map(([k,l])=>`<a class="${k===tab?'on':''}" href="javascript:void 0" onclick="rosterTab={code:'${code}',tab:'${k}'};const y=window.scrollY;route();window.scrollTo(0,y)">${l} <small>${n[k]}</small></a>`).join('')}</div>${body}`})()}
  `,{tab:'records',menu:true,teamCode:code});
}

/* [REC-20] 구단 화면 요약판 안 '팀 내 1위': 그 시즌 1군 기록으로 타율(규정타석)·홈런·탈삼진·세이브(세이브가 없으면 승) 1위 선수.
   같은 값이 여럿이면 '공동'. 누르면 그 선수 화면 */
function teamLeaders(code,d,s){
  const cur=p=>(p.seasons||[]).find(x=>x.y===s.year&&x.level==='1군');
  const H=[],P=[];(d.players||[]).forEach(p=>{const c=cur(p);if(c)(p.pos==='투수'?P:H).push([p,c])});
  const qPA=Math.round((s.g||144)*3.1);
  const pick=(list,key,{min=0,low=false,ok=()=>true}={})=>{const L=list.filter(([p,c])=>typeof c[key]==='number'&&c[key]>min&&ok(c));if(!L.length)return null;
    L.sort((a,b)=>low?a[1][key]-b[1][key]:b[1][key]-a[1][key]);const v=L[0][1][key];return {p:L[0][0],v,tie:L.filter(x=>x[1][key]===v).length>1}};
  const sv=pick(P,'SV');
  const items=[['타율',pick(H,'AVG',{ok:c=>(c.PA||0)>=qPA}),v=>fx(v,3)],['홈런',pick(H,'HR'),v=>v],['탈삼진',pick(P,'SO'),v=>v],sv?['세이브',sv,v=>v]:['승',pick(P,'W'),v=>v]].filter(x=>x[1]);
  if(!items.length)return'';
  return `<div class="ldr"><div class="ldr-h"><b>팀 내 1위</b><a href="#roster" onclick="event.preventDefault();document.getElementById('roster')?.scrollIntoView({behavior:'smooth'})">선수 명단 ›</a></div>
    <div class="ldr-g">${items.map(([l,r,f])=>`<a href="#/records/player/${r.p.id}"><i>${faceHtml(r.p)}</i><small>${l} ${r.tie?'공동 ':''}1위</small><b>${esc(r.p.name)}</b><span>${f(r.v)}</span></a>`).join('')}</div></div>`;
}
/* [REC-05] 선수 특징 3칸. → 최근 흐름 카드. features 없으면 숨김 */
function featureHtml(p,isP){
  const f=p.features;
  if(!f) return ''; // [UX-04] 실제 기록(features)이 없으면 칸째 숨김 (예전엔 샘플 숫자를 보여 줘서 진짜처럼 보였음)
  // [REC-19] 최근 흐름 한 장: 최근 10경기를 시즌 성적과 나란히 + 다음 기록. 리그 상위 기록·특이사항은 맨 위 요약 줄에 있어서 여기선 뺌
  const r=f.recent, ss=(p.seasons||[]).filter(x=>r&&x.level===r.level).sort((a,b)=>a.y-b.y).at(-1);
  const rows=[], fut=r&&r.level==='퓨처스'?' <small>퓨처스</small>':'';
  if(r){
    const cur=isP?r.era:r.avg, sea=ss?(isP?ss.ERA??ss.era:ss.AVG??ss.avg):null;
    const d=typeof cur==='number'&&typeof sea==='number'?(isP?sea-cur:cur-sea):null, cut=isP?0.75:0.03; // 투수는 평균자책점이 낮을수록 좋음
    const tag=d==null?'':d>=cut?'<span class="fx-tag up">▲ 시즌보다 좋음</span>':d<=-cut?'<span class="fx-tag dn">▼ 시즌보다 주춤</span>':'<span class="fx-tag">시즌과 비슷</span>';
    rows.push(`<div class="fx-row"><span class="l">최근 ${r.games<10?r.games:10}경기</span><span class="v"><span class="fx-big">${isP?fx(cur,2):fx(cur,3)}</span><small>${isP?'평균자책점':'타율'}${sea!=null?` · 시즌 ${isP?fx(sea,2):fx(sea,3)}`:''}</small></span>${tag}</div>`);
    rows.push(`<div class="fx-row"><span class="l">${isP?'이닝·탈삼진':'홈런·타점'}</span><span class="v">${isP?`${(()=>{const w=Math.floor(r.ip+1e-6),t=Math.round((r.ip-w)*3);return t?`${w} ${t}/3`:w})()}이닝 · ${r.so}탈삼진` /* 14.667 → 14 2/3 (KBO 이닝 표기) */:`${r.hr}홈런 · ${r.rbi}타점`}${fut}<small>${r.from}~${r.to}</small></span></div>`);
  } else rows.push(`<div class="fx-row"><span class="l">최근 경기</span><span class="v">기록 없음</span></div>`);
  if(f.top?.scope==='팀') rows.push(`<div class="fx-row"><span class="l">팀 내 상위</span><span class="v">${esc(f.top.text)}<small>${esc(String(f.top.value))}</small></span></div>`);
  const u=[...UPCOMING].filter(x=>x.player===String(p.id)).sort((a,b)=>(parseInt(a.left)||0)-(parseInt(b.left)||0))[0];
  if(u) rows.push(`<a class="fx-row fx-next" href="#/records/player/${p.id}/honors" onclick="event.preventDefault();honorFocus('up',this.href)"><span class="l">다음 기록</span><span class="v">${esc(u.title)}까지 <em>${esc(u.left)}</em></span><i aria-hidden="true">›</i></a>`);
  return `<div class="fx-card">${rows.join('')}</div>
      <details class="fx-info"><summary>KBO 공식 기록 기준 ⓘ</summary>${r?`최근 경기 ${r.from}~${r.to}. `:''}시즌 비교는 같은 군(1군·퓨처스) 시즌 기록과. 타율 ±0.030, 평균자책점 ±0.75 넘게 차이 나면 좋음·주춤으로 표시</details>`;
}
/* [SEARCH-03] 선수 페이지의 올해 1군 기록 숫자 → 그 기록 순위 (그 선수 줄 강조) */
const RANK_OF={avg:'AVG',hr:'HR',rbi:'RBI',era:'ERA',w:'W',so:'SO',ops:'OPS',whip:'WHIP'};
function rkLink(s,col,v,id){
  const k=RANK_OF[col];
  if(!k||v==='-'||s.level!=='1군'||s.y!==(TOP?.season||new Date().getFullYear())) return v;
  return `<a class="rk-num" href="#/records/rank/${k}/${id}">${v}<i>›</i></a>`;
}
/* [MET-01] 지표 표시: 이름·소수점·용어 설명은 js/metrics.js 에서만 가져와요 (여기서 계산하지 않음) */
const detTab={hitter:0,pitcher:0}; // 세부 지표 표에서 고른 탭
function mFmt(kind,key,v,unit){const m=METRICS[kind][key];if(typeof v!=='number'||!m)return '-';return v.toFixed(m.digits)+(unit&&m.unit?m.unit:'')}
function mLabel(kind,key){const m=METRICS[kind][key];if(!m)return key;if(!m.term)return m.name;const [sec,tid]=m.term.split(':');return sec==='saber'?sterm(tid,m.name):term(tid,m.name)}
let trendAll=false; // 연도별 추세: 최근 5년 / 전체
/* [REC-12] 수상·달성 기록. 수상은 data/awards.json(KBO 공식 수상 페이지), 달성은 1군 통산 기록으로 계산 (다가오는 기록과 같은 기준) */
const GOALS={h:[['H','안타','개',[500,1000,1500,2000,2500,3000]],['HR','홈런','개',[100,150,200,250,300,350,400,450,500]],['RBI','타점','개',[500,1000,1500]],['SB','도루','개',[100,200,300,400,500]],['G','경기 출장','경기',[500,1000,1500,2000,2500]]],
  p:[['W','승','승',[50,100,150,200]],['SO','탈삼진','개',[500,1000,1500,2000]],['SV','세이브','세이브',[100,200,300,400]],['HLD','홀드','홀드',[100,150,200,250,300]],['G','경기 등판','경기',[300,400,500,600,700,800,900,1000]]]};
function achieved(p){ // [{y, title}] 시즌별로 누적해서 처음 넘은 해
  const out=[], S=p.seasons.filter(s=>s.level==='1군').sort((a,b)=>a.y-b.y);
  for(const [k,name,unit,steps] of GOALS[p.pos==='투수'?'p':'h']){let sum=0;const hit=new Set();
    for(const s of S){sum+=+s[k]||0;for(const t of steps) if(sum>=t&&!hit.has(t)){hit.add(t);out.push({y:s.y,title:`통산 ${t}${name}`,k,t})}}}
  return out.sort((a,b)=>b.y-a.y||b.t-a.t); // 최근 달성부터
}
let AWARDS=null; // data/awards.json 의 byPlayer (수집이 KBO 수상 현황에서 만들어요)
const AWARD_ORDER=['MVP','신인상','골든글러브','KBO 수비상'];
const awardsOf=id=>(AWARDS?.[id]||[]).slice().sort((a,b)=>a.y-b.y);
function loadAwards(){if(AWARDS||loadAwards.p||typeof getJSON==='undefined')return;loadAwards.p=getJSON('awards.json').then(d=>{AWARDS=d.byPlayer||{};if(location.hash.includes('/records/player/')){const y=scrollY;route();scrollTo(0,y)}else if(document.getElementById('sresults'))searchAll()}).catch(()=>{AWARDS={}})}
function honorBadges(p){
  const aw=awardsOf(p.id), ac=achieved(p), cnt={};
  aw.forEach(a=>cnt[a.a]=(cnt[a.a]||0)+1);
  // [REC-13] 배지를 누르면 수상·달성 탭으로 가서 그 항목까지 내려가고 잠깐 강조해요
  const go=(key,inner)=>`<a class="hb" href="#/records/player/${p.id}/honors" onclick="event.preventDefault();honorFocus('${key}',this.href)">${inner}</a>`;
  const chips=Object.entries(cnt).sort((a,b)=>AWARD_ORDER.indexOf(a[0])-AWARD_ORDER.indexOf(b[0])).map(([a,n])=>go('aw-'+AWARD_ORDER.indexOf(a),`<i class="hb-ic">${HONOR_IC}</i>${a}${n>1?` <b>${n}</b>`:''}<em>›</em>`));
  if(ac.length) chips.push(go('mile',`<i class="hb-ic">${MILE_IC}</i>달성 기록 <b>${ac.length}</b><em>›</em>`));
  return chips.length?`<div class="hbs">${chips.join('')}</div>`:'';
}
const HONOR_IC='<svg viewBox="0 0 24 24" width="13" height="13" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linejoin="round"><path d="M7 4h10v5a5 5 0 0 1-10 0z"/><path d="M12 14v4M8 20h8M17 6h3v1a3 3 0 0 1-3 3M7 6H4v1a3 3 0 0 0 3 3"/></svg>';
const MILE_IC='<svg viewBox="0 0 24 24" width="13" height="13" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M5 21V4"/><path d="M5 4h11l-2 4 2 4H5"/></svg>';
/* [REC-14] 입단·이적: 입단년도는 KBO 선수 프로필(예: 16LG), 이적은 연도별 소속팀이 바뀐 해. 구단 이름만 바뀐 경우(SK→SSG, 넥센→키움 등)는 이적이 아니에요 */
const SAME_CLUB={SK:'SSG',넥센:'키움',히어로즈:'키움',우리:'키움',고양:'키움',해태:'KIA',OB:'두산',MBC:'LG',빙그레:'한화'};
const NOT_CLUB=/상무|국군|경찰/;
function careerPath(p){
  const club=n=>SAME_CLUB[n]||n, steps=[];
  const j=/^(\d{2})\s*(.+)$/.exec(p.joined||'');
  if(j){const yy=+j[1],y=(yy<=new Date().getFullYear()%100?2000:1900)+yy;steps.push({y,t:club(j[2].trim()),k:'입단'})}
  // 이적은 1군 기록의 소속팀으로 (퓨처스만 뛴 선수는 입단만)
  const seq=(p.seasons||[]).filter(s=>s.level==='1군'&&s.team&&!NOT_CLUB.test(s.team)).map(s=>({y:s.y,t:club(s.team)})).sort((a,b)=>a.y-b.y);
  for(const s of seq){const last=steps[steps.length-1];
    if(!last){steps.push({y:s.y,t:s.t,k:'1군 데뷔'});continue}
    if(s.t!==last.t&&s.y>=last.y) steps.push({y:s.y,t:s.t,k:'이적'})}
  const tt=team(clubOf(p)), now=tt&&!tt.fa?tt.name:null, last=steps[steps.length-1]; // FA 미계약이면 '이적'으로 잇지 않아요
  if(now&&last&&club(now)!==last.t) steps.push({y:p.fa&&FA_MKT?.season||null,t:now,k:'이적'}); // FA 이적은 새 팀에서 뛰는 시즌(예: 2027 SSG 이적)
  if(!steps.length) return '';
  return `<div class="p-path">${steps.map(x=>`${x.y?x.y+' ':''}${esc(x.t)} ${x.k}`).join(' → ')}</div>`;
}
/* [REC-15] 연봉 한 줄 (입단·이적 아래). FA·다년계약은 data/contracts.json(직접 적는 파일, 기사 기준) → 'FA 4년 최대 50억', '다년계약 5년 107억'.
   그 밖의 선수는 KBO 선수 프로필의 등록 연봉 → '연봉 2.5억', '연봉 4천'. 새 연봉이 나오기 전엔 지난해 값 그대로. 누르면 출처(기사·KBO 선수 페이지)로 */
let CONTRACTS=[];
let FULL_NAMES={}; // 외국인·아시아쿼터 풀네임: id → {full}. 기록표·라인업은 KBO 등록명 그대로
const fullName=(id,name)=>FULL_NAMES[String(id)]?.full||name;
function payMoney(raw){ // '50000만원' → '5억', '22500만원' → '2.25억', '4000만원' → '4천', '100000달러' → '10만 달러'
  const n=+String(raw||'').replace(/[^\d]/g,''); if(!n)return'';
  if(/달러|\$|USD/i.test(raw)) return n>=10000?`${+(n/10000).toFixed(2)}만 달러`:`${n.toLocaleString()} 달러`;
  if(n>=10000) return `${+(n/10000).toFixed(4)}억`;
  return n%1000===0?`${n/1000}천`:`${n}만`;
}
function payLine(p){
  const y=REAL?.league?.season||new Date().getFullYear();
  const c=CONTRACTS.filter(c=>c.id===String(p.id)&&c.to>=y).sort((a,b)=>b.from-a.from)[0];
  const [txt,href]=c?[`${c.type} ${c.term}`,c.source]:[p.salary&&payMoney(p.salary)?'연봉 '+payMoney(p.salary):'',p.source];
  if(!txt)return'';
  return href?`<a class="p-pay" href="${esc(href)}" target="_blank" rel="noopener">${esc(txt)} <i aria-hidden="true">›</i></a>`:`<div class="p-pay">${esc(txt)}</div>`;
}
/* [REC-16] 구단 총연봉 / 샐러리캡. 총연봉은 KBO가 해마다 12월에 발표하는 구단별 상위 40명 보수 합계(외국인·신인 제외, 계약금 연평균·옵션 포함)를
   data/salary_cap.json에 적어 둔 값. 누르면 그 구단 선수 연봉 순위(KBO 등록 연봉)와 10개 구단 총연봉 순위 */
let SAL_CAP=null;
const eok=n=>`${+(n/10000).toFixed(1)}억`;
function capYear(){const ys=Object.keys(SAL_CAP?.total||{}).sort();return ys[ys.length-1]}
function teamPayLine(code){
  const y=capYear(),tot=y&&SAL_CAP.total[y][code],cap=y&&SAL_CAP.cap[y];
  if(!tot||!cap)return'';
  const r=Math.min(100,tot/cap*100);
  return `<a class="hx-meta hx-pay" href="#/records/team/${code}/pay"><div class="r"><span class="k">${y} 연봉</span><div class="v"><b>${eok(tot)}</b><span class="m"> / 캡 ${eok(cap)}</span><span class="hx-bar"><i style="width:${r.toFixed(1)}%"></i></span><span class="m">${Math.round(tot/cap*100)}%</span><i class="go" aria-hidden="true">›</i></div></div></a>`;
}
const payWon=raw=>{const n=+String(raw||'').replace(/[^\d]/g,'');return /달러|\$|USD/i.test(raw||'')?null:n||null}; // 원화 연봉(만원), 달러는 따로
function teamPay(code){
  const t=team(code),d=TEAM_DATA[code];
  if(!d||d.failed){page(t.full,dataMsg('구단 기록'),{tab:'records',back:true});return}
  const y=capYear(),tot=y&&SAL_CAP.total[y][code],cap=y&&SAL_CAP.cap[y],fl=SAL_CAP?.floor?.[+y+2]||Object.values(SAL_CAP?.floor||{})[0];
  const ps=d.players.filter(p=>p.salary),won=ps.filter(p=>payWon(p.salary)).sort((a,b)=>payWon(b.salary)-payWon(a.salary)),usd=ps.filter(p=>!payWon(p.salary));
  const tag=p=>{const c=CONTRACTS.filter(c=>c.id===String(p.id)&&c.to>=(REAL?.league?.season||0)).sort((a,b)=>b.from-a.from)[0];return c?`<em class="pay-tag">${esc(c.type)}</em>`:''};
  const row=(p,i)=>`<a class="row pay-row" href="#/records/player/${esc(p.id)}"><span class="pay-n">${i+1}</span><span class="pay-p"><b>${esc(p.name)}</b>${tag(p)}<small>${esc(p.pos)} · ${esc(p.squad)}</small></span><b class="pay-v">${esc(payMoney(p.salary))}</b></a>`;
  const teams=y?Object.entries(SAL_CAP.total[y]).sort((a,b)=>b[1]-a[1]):[];
  page(`${t.full} 연봉`,`
    ${tot?`<div class="card pay-sum"><div class="pay-big"><span>${y} 총연봉</span><b>${eok(tot)}</b></div>
      <div class="pay-bar"><i style="width:${Math.min(100,tot/cap*100).toFixed(1)}%"></i></div>
      <div class="pay-cap"><span>샐러리캡 ${eok(cap)}</span><span>${tot<=cap?`여유 ${eok(cap-tot)}`:`초과 ${eok(tot-cap)}`}</span></div>
      ${fl&&tot<fl?`<p class="muted" style="margin:6px 0 0">2027년부터 하한 ${eok(fl)}. 지금 기준 ${eok(fl-tot)} 미달</p>`:''}
      <p class="muted" style="margin:8px 0 0">KBO 발표 · 외국인·신인 제외 상위 40명 · 계약금 연평균·옵션 포함</p></div>`:''}
    <h2>선수 연봉 순위</h2>
    <p class="muted" style="margin:-4px 0 8px">KBO 등록 연봉 · 계약금·옵션 제외<br>선수별 계약금 분할액·옵션 지급액은 비공개라, 연봉을 더해도 위 총연봉(KBO 발표)과 다름</p>
    <div class="card list">${won.slice(0,20).map(row).join('')||'<p class="muted">연봉 정보 없음</p>'}${won.length>20?`<details class="pay-more"><summary>${won.length-20}명 더 보기</summary>${won.slice(20).map((p,i)=>row(p,i+20)).join('')}</details>`:''}</div>
    ${usd.length?`<h2>외국인 선수</h2><p class="muted" style="margin:-4px 0 8px">샐러리캡 계산에서 제외</p><div class="card list">${usd.map(row).join('')}</div>`:''}
    ${teams.length?`<h2 id="pay-teams">10개 구단 총연봉</h2><div class="card list">${teams.map(([c,v],i)=>`<a class="row pay-row${c===code?' me':''}" href="#/records/team/${c}/pay"><span class="pay-n">${i+1}</span><span class="pay-p"><b>${esc(team(c).name)}</b></span><b class="pay-v">${eok(v)}</b></a>`).join('')}</div>`:''}
  `,{tab:'records',back:true});
}
let HONOR_FOCUS=null;
function honorFocus(key,href){HONOR_FOCUS=key;if(location.href.endsWith(href.slice(href.indexOf('#'))))route();else location.replace(href)}
function showHonorFocus(){ // 수상·달성 탭이 그려진 뒤 그 항목으로 스크롤
  if(!HONOR_FOCUS)return;const el=document.getElementById('hn-'+HONOR_FOCUS);HONOR_FOCUS=null;if(!el)return;
  const y=el.getBoundingClientRect().top+window.scrollY-70;window.scrollTo({top:y,behavior:'smooth'});
  el.classList.add('hn-flash');setTimeout(()=>el.classList.remove('hn-flash'),1600)}
function honorsHtml(p){
  const aw=awardsOf(p.id), ac=achieved(p), by={}, isP=p.pos==='투수';
  // [REC-08] 다가오는 기록: 수상 아래, 달성 기록 위 (예전 '다가오는 기록' 탭을 합침)
  const u=UPCOMING.filter(x=>x.player===p.id), goals=UP_GOALS[isP?'p':'h'], n=v=>v.toLocaleString('ko-KR');
  // 안내는 달성 기록 안내와 같은 회색 상자(.note)로, 기록이 있든 없든 항상 아래에
  const rule=`<div class="note">다음 목표까지 ${goals.map(([nm,un,,near])=>nm===un?`${n(near)}${un}`:`${nm.replace('경기 ','')} ${n(near)}${un}`).join(' · ')} 남았을 때부터 표시</div>`;
  AWARD_ORDER.forEach(k=>aw.some(a=>a.a===k)&&(by[k]=[]));aw.forEach(a=>(by[a.a]=by[a.a]||[]).push(a));
  return `<h3 class="hn-h">수상 <span class="muted">MVP · 신인상 · 골든글러브 · KBO 수비상</span></h3>
    ${aw.length?`<div class="card">${Object.entries(by).map(([a,l])=>`<div class="hn-row" id="hn-aw-${AWARD_ORDER.indexOf(a)}"><span class="hn-ic">${HONOR_IC}</span><span><b>${a}</b> <span class="muted">${l.length}회</span><small>${l.slice().reverse().map(x=>x.y+(x.team?' '+esc(x.team):'')+(x.pos?' '+x.pos:'')).join(' · ')}</small></span></div>`).join('')}</div>`:'<p class="muted">KBO 공식 수상 기록 없음</p>'}
    <h3 class="hn-h" id="hn-up">다가오는 기록 <span class="muted">1군 통산 · 다음 목표까지</span></h3>
    ${u.length?`<div class="card">${u.map(x=>`<div class="row"><span>${x.title}</span><b>${x.left} 남음</b></div>`).join('')}</div>`:'<p class="muted">가까운 다음 목표 없음</p>'}${rule}
    <h3 class="hn-h" id="hn-mile">달성 기록 <span class="muted">1군 통산 · 달성한 해</span></h3>
    ${ac.length?`<div class="card hn-tl">${ac.map(x=>`<div class="hn-t"><span class="hn-y">${x.y}</span><i></i><b>${x.title}</b></div>`).join('')}</div>`:'<p class="muted">아직 달성한 통산 기록 없음</p>'}
    <div class="note">달성 기록은 다가오는 기록과 같은 기준(안타 500개 단위, 홈런 50개 단위 등)</div>`;
}
/* [REC-14] 지금 KBO 구단 등록 명단에 없는 선수 (FA 미계약·방출·재계약 안 된 외국인 등).
   순위·규정 명단에는 나오지만 선수 기록을 따로 모으지 않아서, KBO 규정 충족 목록(leaders.json)의 올해 기록만 보여줘요 */
let LEADERS_ALL=null;
async function offRosterPlayer(id){
  page('선수','<p class="muted">선수 정보 불러오는 중…</p>',{tab:'records',back:true});
  try{LEADERS_ALL=LEADERS_ALL||await getJSON('leaders.json')}catch(e){}
  if(!location.hash.startsWith('#/records/player/'+id))return;
  const kind=LEADERS_ALL?.pitcher?.[id]?'pitcher':LEADERS_ALL?.hitter?.[id]?'hitter':null, r=kind&&LEADERS_ALL[kind][id];
  if(!r){toSearch('이 선수의 기록을 찾지 못함');return} // [UX-11] 따로 화면을 두지 않고 검색 화면 + 추천 검색어로
  const isP=kind==='pitcher', f3=v=>typeof v==='number'?v.toFixed(3):'-';
  const cols=isP?[['경기',r.G],['승',r.W],['패',r.L],['세이브',r.SV],['홀드',r.HLD],['이닝',r.IP],['평균자책점',fx(r.ERA,2)],['탈삼진',r.SO],['볼넷',r.BB],['WHIP',fx(r.WHIP,2)]]
    :[['경기',r.G],['타석',r.PA],['타율',f3(r.AVG)],['안타',r.H],['홈런',r.HR],['타점',r.RBI],['득점',r.R],['볼넷',r.BB],['출루율',f3(r.OBP)],['OPS',f3(r.OPS)]];
  const url=`https://www.koreabaseball.com/Record/Player/${isP?'Pitcher':'Hitter'}Detail/Basic.aspx?playerId=${encodeURIComponent(id)}`;
  page(r.name,`
    <div class="card"><b style="font-size:20px">${esc(r.name)}</b><div class="muted" style="margin-top:4px">${LEADERS_ALL.season} ${esc(r.team||'')} · ${isP?'투수':'타자'}</div></div>
    <p class="rk-desc">지금 KBO 구단 등록 명단에 없는 선수. FA 계약 전이거나 팀을 떠난 선수라서 큐런에 선수 기록을 따로 모으지 않음. 대신 ${LEADERS_ALL.season} 시즌 규정${isP?'이닝':'타석'} 기록만 표시</p>
    <h2>${LEADERS_ALL.season} 정규시즌</h2>
    <div class="card p-extra">${cols.map(([n,v])=>`<div class="pe"><small>${n}</small><b>${v??'-'}</b></div>`).join('')}</div>
    <a class="more-link" href="${url}" target="_blank" rel="noopener">KBO 공식 홈페이지에서 전체 기록 보기 ›</a>
    <div class="note">KBO 공식 기록 · 구단과 계약해 명단에 다시 오르면 다음 수집 때 전체 기록이 채워짐</div>`,{tab:'records',back:true});
}

/* [REC-17] 구장별 기록: data/parks/{선수 id}.json. KBO 선수 '경기별기록' 페이지의 구장별·홈/방문 표(정규시즌)를 연도별로 모은 것.
   탭을 열 때만 불러와요. 가장 최근 시즌 / 통산(모은 시즌 합계) 두 가지로 봐요 */
const PARKS={}; let parkAll=false;
const PARK_NAME={잠실:'잠실',문학:'인천 SSG랜더스필드',고척:'고척스카이돔',수원:'수원 KT위즈파크',대구:'대구 라이온즈파크',시민:'대구 시민야구장',포항:'포항',
  광주:'광주 챔피언스필드',무등:'광주 무등',군산:'군산 월명',사직:'부산 사직',울산:'울산 문수',창원:'창원 NC파크',마산:'마산',대전:'대전 한화생명볼파크',
  한밭:'대전 한밭',청주:'청주',목동:'목동',숭의:'인천 숭의',도원:'인천 도원'};
const PARK_HOME={lg:['잠실'],doosan:['잠실'],ssg:['문학'],kiwoom:['고척','목동'],kt:['수원'],samsung:['대구','시민','포항'],kia:['광주','무등','군산'],
  lotte:['사직','울산'],nc:['창원','마산'],hanwha:['대전','한밭','청주']};
function loadParks(id){
  if(id in PARKS)return;
  if(typeof getJSON==='undefined'){PARKS[id]=false;return}
  PARKS[id]=null;
  getJSON(`parks/${id}.json`).then(d=>{PARKS[id]=d}).catch(()=>{PARKS[id]=false})
    .finally(()=>{if(location.hash.startsWith(`#/records/player/${id}/parks`)){const y=scrollY;route();scrollTo(0,y)}});
}
function parksHtml(p,isP){
  const d=PARKS[p.id];
  if(d==null) return '<p class="muted">구장별 기록 불러오는 중…</p>';
  const ys=d?Object.keys(d.years||{}).filter(y=>d.years[y]?.park).sort():[];
  if(!ys.length) return '<p class="muted">구장별 기록 없음 · 1군 기록이 있는 선수만 표시</p>';
  const last=ys[ys.length-1], all=parkAll&&ys.length>1;
  const sum=(into,b)=>{for(const k in b) if(typeof b[k]==='number') into[k]=(into[k]||0)+b[k]; return into};
  const park={},ha={};
  for(const y of all?ys:[last]){const v=d.years[y];
    for(const [n,r] of Object.entries(v.park||{})) park[n]=sum(park[n]||{},r);
    for(const [n,r] of Object.entries(v.ha||{})) ha[n]=sum(ha[n]||{},r)}
  // 통산은 피안타율(AVG)을 더할 수 없어서 다시 계산해요 (희생타를 뺄 수 없어 근사값)
  const f3=v=>typeof v==='number'&&isFinite(v)?v.toFixed(3).replace(/^0/,''):'-';
  const ipTxt=o=>`${Math.floor(o/3)}${['','⅓','⅔'][o%3]}`;
  const avg=r=>r.AB?r.H/r.AB:null, slg=r=>r.AB?(r.H+(r['2B']||0)+2*(r['3B']||0)+3*(r.HR||0))/r.AB:null;
  const era=r=>r.OUT?r.ER*27/r.OUT:null, hr9=r=>r.OUT?r.HR*27/r.OUT:null;
  const oavg=r=>!all&&typeof r.AVG==='number'?r.AVG:(r.TBF-r.BB-r.HBP>0?r.H/(r.TBF-r.BB-r.HBP):null);
  const tot=Object.values(park).reduce((a,r)=>sum(a,r),{});
  // 홈 구장: 그 시즌(통산이면 고른 시즌들) 1군 소속팀의 홈. 예: 삼성에서 뛴 해는 대구가 홈
  const picked=new Set((all?ys:[last]).map(Number)), codeOf=n=>TEAMS.find(t=>t.name===(SAME_CLUB[n]||n))?.code;
  const clubs=new Set((p.seasons||[]).filter(s=>s.level==='1군'&&picked.has(s.y)).map(s=>codeOf(s.team)).filter(Boolean));
  if(!clubs.size&&clubOf(p)) clubs.add(clubOf(p));
  const home=[...clubs].flatMap(c=>PARK_HOME[c]||[]), rows=Object.entries(park).sort((a,b)=>isP?b[1].OUT-a[1].OUT:b[1].PA-a[1].PA);
  const enough=r=>isP?r.OUT>=30:r.PA>=30; // 타자 30타석, 투수 10이닝 미만은 흐리게
  const val=isP?era:avg, ref=val(tot), fmt=v=>isP?fx(v,2):f3(v);
  const sc=isP?Math.max(6,ref*2):Math.max(.5,...rows.map(([,r])=>avg(r)||0));
  const ok=rows.filter(([,r])=>enough(r));
  const pick=isP?ok.filter(([,r])=>hr9(r)!=null).sort((a,b)=>hr9(a[1])-hr9(b[1]))[0]:ok.sort((a,b)=>avg(b[1])-avg(a[1]))[0];
  const box=(t,r)=>`<div class="pe"><small>${t}</small><b>${r?fmt(val(r)):'-'}</b><i>${r?`${r.G}경기 ${isP?ipTxt(r.OUT)+'이닝':r.PA+'타석'}`:''}</i></div>`;
  const seg=ys.length>1?`<div class="seg2 trend-seg"><a class="${all?'':'on'}" href="javascript:void 0" onclick="parkAll=false;const y=window.scrollY;route();window.scrollTo(0,y)">${last}</a><a class="${all?'on':''}" href="javascript:void 0" onclick="parkAll=true;const y=window.scrollY;route();window.scrollTo(0,y)">통산 ${ys.length}시즌</a></div>`:'';
  const rowHtml=([n,r])=>{const v=val(r);return `<div class="row pk-row${enough(r)?'':' dim'}">
    <span class="pk-n"><b>${esc(PARK_NAME[n]||n)}</b>${home.includes(n)?'<em class="pk-home">홈</em>':''}
      <small>${r.G}경기 · ${isP?`${ipTxt(r.OUT)}이닝 · 피안타율 ${f3(oavg(r))} · 피홈런 ${r.HR}`:`${r.PA}타석 · 홈런 ${r.HR} · 장타율 ${f3(slg(r))}`}</small>
      <span class="pk-bar"><i class="${v!=null&&(isP?v<=ref:v>=ref)?'up':'dn'}" style="width:${v!=null?Math.min(100,v/sc*100).toFixed(1):0}%"></i>${ref!=null?`<u style="left:${Math.min(100,ref/sc*100).toFixed(1)}%"></u>`:''}</span></span>
    <b class="pk-v">${fmt(v)}</b></div>`};
  const notes=[`KBO 공식 경기별 기록(구장별·정규시즌)${all?` · ${ys[0]}~${last} 중 1군 기록이 있는 시즌 합계`:''}`,isP?'10이닝 미만은 흐리게':'30타석 미만은 흐리게',
    isP?(all?'통산 피안타율은 희생타를 뺄 수 없어 근사값':''):'장타율은 공식 기록으로 계산 · 출루율은 구장별 희생플라이 기록이 없어서 뺌',
    park['잠실']&&home.includes('잠실')?'잠실은 두산·LG가 함께 써서 원정 경기도 섞임':''].filter(Boolean);
  return `${seg}
    <div class="card p-extra">${box('홈 경기',ha['홈'])}${box('원정 경기',ha['방문'])}
      <div class="pe"><small>${isP?'피홈런 적은 구장':'가장 강한 구장'}</small><b>${pick?(isP?esc(pick[0]):fmt(val(pick[1]))):'-'}</b><i>${pick?(isP?`9이닝당 ${hr9(pick[1]).toFixed(2)}개`:esc(PARK_NAME[pick[0]]||pick[0])):(isP?'10이닝 이상 던진 구장 없음':'30타석 이상 들어선 구장 없음')}</i></div></div>
    <h2>구장별 ${isP?'평균자책점':'타율'} <small class="muted" style="font-weight:400;font-size:.6em">세로선 = 전체 구장 평균${isP?' · 짧을수록 좋음':''}</small></h2>
    <div class="card list">${rows.map(rowHtml).join('')}</div>
    <div class="note">${notes.join(' · ')}</div>
    ${d.source?`<a class="more-link" href="${esc(d.source)}" target="_blank" rel="noopener">KBO 공식 홈페이지에서 보기 ›</a>`:''}`;
}

function playerDetail(id,sub='basic'){
  loadAwards();
  const p=findPlayer(id);
  if(!p){
    if(INDEX&&!INDEX.players?.[id]){offRosterPlayer(id);return} // 지금 구단 명단에 없는 선수 (FA·방출 등)
    page('선수',dataMsg('선수 기록'),{tab:'records',back:true});return}
  const t=team(clubOf(p))||team(p.team), isP=p.pos==='투수', f=fav.get(), on=f.players.includes(id);
  if(sub==='upcoming'){HONOR_FOCUS='up';location.replace(`#/records/player/${id}/honors`);return} // 예전 '다가오는 기록' 탭 주소는 수상·달성 탭의 그 칸으로
  const tabs=[['basic','기본 기록'],['trend','연도별 추세'],['honors','수상·달성'],['parks','구장별 기록']];
  let body='';
  if(sub==='basic'){ // [REC-06]
    const cols=isP?[['g','경기'],['w','승'],['era',term('era','ERA')],['ip',term('ip','이닝')],['so','탈삼진']]:[['g','경기'],['avg',term('avg','타율')],['h','안타'],['hr',term('hr','홈런')],['rbi','타점']];
    body=`<div class="card"><table><tr><th>연도</th>${cols.map(c=>`<th>${c[1]}</th>`).join('')}</tr>
      ${careerRow(p,cols)}
      ${[...p.seasons].reverse().map(s=>`<tr><td>${s.y}${seasonTag(s,t)}</td>${cols.map(c=>{const v=c[0]==='avg'?fx(s.avg,3):c[0]==='era'?fx(s.era,2):c[0]==='ip'&&s.IP?s.IP:(s[c[0]]??'-');return `<td>${rkLink(s,c[0],v,id)}</td>`}).join('')}</tr>`).join('')||`<tr><td colspan="${cols.length+1}" class="muted">아직 기록 없음</td></tr>`}
</table></div>`;
    // [MET-01] 계산 값은 수집 때 scraper/calc.py가 저장해요. 화면은 js/metrics.js 목록대로 보여 주기만 해요
    const kind=isP?'pitcher':'hitter', M=METRICS[kind], L=METRICS.layout[kind];
    const tabs=L.tabs, ti=Math.min(detTab[kind]||0,tabs.length-1), keys=tabs[ti].keys;
    let detail=''; // 세부 지표는 올해 추가 기록 아래에 붙여요
    if(p.seasons.some(s=>tabs.some(t=>t.keys.some(k=>k in s)))){
      const seg=`<div class="seg2 trend-seg">${tabs.map((t,i)=>`<a class="${i===ti?'on':''}" href="javascript:void 0" onclick="detTab.${kind}=${i};const y=window.scrollY;route();window.scrollTo(0,y)">${t.name}</a>`).join('')}</div>`;
      const note=isP?(ti===0?'9이닝 기준으로 맞춘 값':'K%·BB%는 상대한 타자 중 삼진·볼넷 비율(%), LOB%는 내보낸 주자를 홈에 들이지 않은 비율(%). 퓨처스는 상대 타자 수 공식 기록이 없어서 K%·BB% 비어 있음')
                    :(ti===0?'순출루율 = 출루율 − 타율. BABIP는 희생플라이 공식 기록이 올해 것만 있어서 올해만 표시':'K%·BB%는 타석 중 삼진·볼넷 비율(%), TTO%는 홈런·볼넷·삼진으로 끝난 타석 비율(%)');
      detail=`<h2>세부 지표</h2>${seg}<div class="card"><table><tr><th>연도</th>${keys.map(k=>`<th>${mLabel(kind,k)}</th>`).join('')}</tr>
      ${[...p.seasons].reverse().map(s=>`<tr><td>${s.y}${seasonTag(s,t)}</td>${keys.map(k=>`<td>${rkLink(s,k,mFmt(kind,k,s[k]),id)}</td>`).join('')}</tr>`).join('')}</table></div>
      <div class="note">KBO 공식 기록으로 계산한 값. ${note}</div>`}
    // [REC-11] 올해 추가 기록: 올해 1군 기록이 있는 선수만 (지난해 기록만 있으면 칸이 전부 '-'라 숨김)
    //   투수: KBO 기본기록(피안타율·QS·블론세이브·투구수) + 세부기록(선발·세이브 기회·땅볼/뜬공) + 계산 값(FIP 등)
    //   타자: KBO 세부기록(XR·GPA·결승타·타석당 투구수·땅볼/뜬공) + 도루 성공률
    const nowY=REAL?.league?.season;
    const cur=nowY&&p.seasons.filter(s=>s.level==='1군'&&s.y===nowY).at(-1);
    if(cur){
      const v=k=>mFmt(kind,k,cur[k],true), has=k=>cur[k]!=null;
      const kboDone=kbo=>kbo.some(has); // 세부기록을 옮겨 왔는지
      let items, src;
      if(isP){
        const F=REAL?.league?.fip, gap=has('fip')&&typeof cur.ERA==='number'?cur.ERA-cur.fip:null;
        items=[[mLabel(kind,'fip'),v('fip'),has('fip')?(Math.abs(gap)<0.005?'평균자책점과 같음':`평균자책점이 ${Math.abs(gap).toFixed(2)} ${gap<0?'낮음':'높음'}`)+(F?` · 리그 평균 ${F.lgERA.toFixed(2)}`:''):'올해 기록이 있을 때만 계산'],
          [term('oavg','피안타율'),fx(cur.AVG,3)],[mLabel(kind,'obabip'),v('obabip'),has('obabip')?'인플레이 타구 피안타율':''],
          [term('qs','퀄리티스타트'),cur.QS??'-',has('qspct')&&cur.GS?`선발 ${cur.GS}경기 중 ${v('qspct')}`:''],
          [term('save','블론세이브'),cur.BSV??'-',cur.SVO?`세이브 기회 ${cur.SVO}번 중 ${cur.SV??0}세이브`:''],
          [mLabel(kind,'GO/AO'),v('GO/AO'),has('GO')&&has('AO')?`땅볼 ${cur.GO} · 뜬공 ${cur.AO}`:''],
          ['투구수',cur.NP!=null?cur.NP.toLocaleString('ko-KR'):'-'],[mLabel(kind,'pip'),v('pip')],[mLabel(kind,'ppb'),v('ppb')]];
        src=('QS' in cur?'피안타율·퀄리티스타트·블론세이브·투구수는 KBO 공식 기본기록 값':'피안타율부터는 다음 데이터 갱신(매일 새벽) 때 채워짐')+
          (kboDone(['GS','SVO','GO/AO'])?', 선발·세이브 기회·땅볼/뜬공은 KBO 공식 세부기록 값.':'. 땅볼/뜬공·선발 경기는 KBO 세부기록을 받는 대로 채워짐.')+
          ` FIP·피BABIP·투구수 비율은 공식 기록으로 계산. FIP 상수(${F?F.const.toFixed(2):'-'})는 올해 리그 전체 합계로 구해서 다른 사이트와 조금 다를 수 있음`;
      }else{
        const sub={XR:'추정 득점',GPA:'출루·장타 종합','GO/AO':has('GO')&&has('AO')?`땅볼 ${cur.GO} · 뜬공 ${cur.AO}`:'',sbpct:has('sbpct')?`도루 ${cur.SB} · 실패 ${cur.CS}`:''};
        items=L.cards.map(k=>[mLabel(kind,k),v(k),sub[k]||'']);
        src=kboDone(['XR','GPA','P/PA'])?'도루 성공률만 공식 기록으로 계산, 나머지는 KBO 공식 세부기록 값':'XR·GPA·결승타·타석당 투구수·땅볼/뜬공은 KBO 세부기록을 받는 대로 채워짐. 도루 성공률은 공식 기록으로 계산';
      }
      body+=`<h2>${cur.y} 추가 기록 <small class="muted" style="font-weight:400;font-size:.6em">1군 기록</small></h2><div class="card p-extra">${items.map(([n,val,d])=>`<div class="pe"><small>${n}</small><b>${val}</b>${d?`<i>${d}</i>`:''}</div>`).join('')}</div>
      <div class="note">${src}</div>`}
    body+=detail;
    if(isP&&p.pitchMix) body+=`<h2>구종 비율</h2><div class="card">${p.pitchMix.map(([n,v])=>{const pid={직구:'fastball',슬라이더:'slider',체인지업:'changeup',커브:'curve'}[n];
      return `<div style="margin:6px 0">${pitchTerm(pid,n)} <span class="muted">${v}%</span><div class="bar"><i style="width:${v}%"></i></div></div>`}).join('')}</div>`;
  }else if(sub==='trend'){ // [REC-07] 최근 5년, 포지션별 3개
    const all=p.seasons.filter(s=>s.level!=='퓨처스'), S=(trendAll?all:all.slice(-5)).map(s=>({...s,x:String(s.y)}));
    const charts=isP?[['era','평균자책점 (ERA)',{invert:true,fmt:v=>v.toFixed(2)}],['k9','9이닝당 탈삼진 (K/9)',{fmt:v=>v.toFixed(1)}],['ip','이닝',{bar:true,min:0,fmt:v=>Math.round(v)}]]
                    :[['avg','타율',{fmt:v=>v.toFixed(3)}],['ops','OPS',{fmt:v=>v.toFixed(3)}],['hr','홈런',{bar:true,min:0,fmt:v=>v}]];
    // [REC-07] 전체: 데뷔 이후 1군 전 시즌을 한 화면에 압축 (숫자는 최고 시즌만, 점을 누르면 그 해 값)
    body=(all.length>5?`<div class="seg2 trend-seg"><a class="${trendAll?'':'on'}" href="javascript:void 0" onclick="trendAll=false;const y=window.scrollY;route();window.scrollTo(0,y)">최근 5년</a><a class="${trendAll?'on':''}" href="javascript:void 0" onclick="trendAll=true;const y=window.scrollY;route();window.scrollTo(0,y)">전체 ${all.length}시즌</a></div>`:'')+
      (trendAll&&all.length>5?`<div class="note" style="margin-top:0">${all[0].y}~${all.at(-1).y} · 숫자는 최고 시즌만</div>`:'')+
      charts.map(([k,label,o])=>{const pts=S.filter(s=>typeof s[k]==='number').map(s=>({x:s.x,v:s[k]}));
        return `<div class="chartbox"><h3>${term(k,label)}</h3>${pts.length?lineChart(pts,{...o,compact:trendAll&&pts.length>5}):'<p class="muted">1군 기록 없음</p>'}</div>`}).join('')+
      (isP?'<div class="note">평균자책점은 낮을수록 좋아서, 위로 갈수록 좋게 보이도록 뒤집어 그림</div>':'');
  }else if(sub==='honors'){ // [REC-12]
    body=honorsHtml(p);
  }else{ // [REC-17]
    loadParks(id);
    body=parksHtml(p,isP);
  }
  page(fullName(id,p.name),`
    ${playerHero(p,t,isP,id,on)}
    <section class="feature" id="pctbox" hidden></section> <!-- [REC-10] 강점·약점 두 줄 + 리그 백분위 막대 (pct.js가 채움, 없으면 숨김) -->
    ${playerMeta(p)}
    ${(()=>{const fh=featureHtml(p,isP);return fh?`<section class="feature"> <!-- [REC-05] 최근 흐름: KBO 공식 기록으로 자동 작성 -->
      <h2 style="margin-top:0">최근 흐름</h2>
      ${fh}
    </section>`:''})()}
    <i id="subtop"></i><div class="sticky-sub"><div class="seg" style="margin:0">${tabs.map(([k,l])=>`<a class="${k===sub?'on':''}" href="#/records/player/${id}/${k}" onclick="event.preventDefault();keepSubY();location.replace(this.href)">${l}</a>`).join('')}</div></div> <!-- 탭 이동은 방문 기록에 남기지 않아서, 뒤로가기는 선수 화면에 들어오기 전 화면(구단 홈 등)으로 가요 -->
    <div class="sub-body">${body}</div>
  `,{tab:'records',back:true,teamCode:inSangmu(p)?'sangmu':clubOf(p)});
  $title.classList.add('ts');titleOnScroll(); // 이름은 사진 옆에 있으니 맨 위 제목은 내려서 사진이 가려질 때만
  if(window.pctMount) pctMount(p);
  heroRanks(p,isP);
  showHonorFocus();
}

/* [REC-18] 선수 화면 첫 화면: 이름 줄 → 올해 핵심 숫자 표(리그 순위) → 강점·약점 두 줄과 백분위 막대(pct.js) → 수상·이력·신체. 통산은 기본 기록 표 맨 아래.
   숫자는 올해 1군 기록(없으면 가장 최근 1군 시즌), 순위는 data/ranks/<기록>.json (비율 기록은 규정 충족 선수 중 순위) */
function heroSeason(p){
  const S=(p.seasons||[]).filter(s=>s.level==='1군').sort((a,b)=>a.y-b.y);
  return S.at(-1)||[...(p.seasons||[])].sort((a,b)=>a.y-b.y).at(-1)||null;
}
function heroCols(p,isP,s){ // [순위 파일 키, 이름, 값]
  if(!s) return [];
  // [REC-24] 투수: 둘째 칸은 역할(p.role: 선발→승, 마무리→세이브, 중간 계투→홀드)에 맞는 기록, 구단 색. 역할이 없는 시즌은 셋 중 많은 것
  if(isP){const sv=s.SV||0,hd=s.HLD||0,w=s.W||0, cur=s.level==='1군'&&s.y===(TOP?.season||REAL?.league?.season), role=cur?p.role:null;
    const by={'선발':['W','승',w],'마무리':['SV','세이브',sv],'중간 계투':['HLD','홀드',hd]};
    const mid=role?[...by[role],true]:sv+hd>w?(sv>=hd?['SV','세이브',sv]:['HLD','홀드',hd]):['W','승',w];
    return [['ERA','평균자책점',fx(s.ERA??s.era,2)],mid,['SO','탈삼진',s.SO??s.so??'-'],['WHIP','WHIP',fx(s.whip,2)]]}
  // [REC-21] 타자: 타율·OPS는 고정, 가운데 2칸은 홈런·도루·안타·타점 중 올해 리그 순위가 높은 2개 (구단 색). 순위 파일을 못 읽으면 홈런·타점
  const val={HR:s.HR??s.hr,SB:s.SB,H:s.H,RBI:s.RBI??s.rbi}, name={HR:'홈런',SB:'도루',H:'안타',RBI:'타점'}, id=String(p.id);
  const rk=k=>{const d=RANKS[k];if(!d||d.season!==s.y)return null;const r=d.all.find(x=>x.id===id);return r?r.r:null};
  const ks=['HR','SB','H','RBI'], got=ks.map(k=>[k,rk(k)]).filter(([,r])=>r!=null);
  const pick=got.length===ks.length?got.sort((a,b)=>a[1]-b[1]||ks.indexOf(a[0])-ks.indexOf(b[0])).slice(0,2).map(([k])=>k).sort((a,b)=>ks.indexOf(a)-ks.indexOf(b)):null;
  return [['AVG','타율',fx(s.AVG??s.avg,3)],...(pick||['HR','RBI']).map(k=>[k,name[k],val[k]??'-',!!pick]),['OPS','OPS',fx(s.ops,3)]];
}
const HERO_SPEC=['HR','SB','H','RBI']; // [REC-21] 타자 가운데 2칸을 고를 때 읽는 순위 파일
function heroTable(p,isP,s,id){ // 맨 위 표 (기록 이름 줄 + 연도 | 숫자·순위). 순위가 높은 기록 칸(c)은 구단 색
  const cols=heroCols(p,isP,s), now=s&&s.level==='1군'&&s.y===(TOP?.season||REAL?.league?.season);
  if(!cols.length) return '';
  const lab=`${s.y}${s.level!=='1군'?`<small>${esc(s.level)}</small>`:''}`;
  return `<div class="hx-tbl" id="hx-tbl"><div class="h"><span></span>${cols.map(([,l,,c])=>`<span class="${c?'c':''}">${l}</span>`).join('')}</div>
    <div class="d"><span class="y">${lab}</span>${cols.map(([k,l,v,c])=>{const inner=`<b>${v}</b><em data-rk="${k}">&nbsp;</em>`;
      return now&&v!=='-'?`<a class="${c?'c':''}" href="#/records/rank/${k}/${esc(id)}" aria-label="${l} ${v}">${inner}</a>`:`<div class="${c?'c':''}">${inner}</div>`}).join('')}</div></div>`;
}
function playerHero(p,t,isP,id,on){
  const s=heroSeason(p), cols=heroCols(p,isP,s), now=s&&s.level==='1군'&&s.y===(TOP?.season||REAL?.league?.season);
  const sub=p.team==='fa'||(p.fa&&(p.no==null||p.no==='-'))?`${t.full} · ${p.pos}`:inSangmu(p)?`${SANGMU_TEAM.full} · 퓨처스 · ${p.pos} · No.${p.no}`:milDone(p)?`${t.full} · 2군 · ${p.pos}`:`${t.full} · ${p.squad} · ${p.pos} · No.${p.no}`;
  const mil=(milDone(p)?`<div class="mil-badges"><span class="mil-until">${untilOf(p)?untilOf(p)+' ':''}상무 전역</span></div>`:'')
    +(inSangmu(p)?`<div class="mil-badges"><span class="mil-on">${milPast(p)?'상무 전역':'상무 복무 중'}</span>${untilOf(p)?`<span class="mil-until">${untilOf(p)}${milPast(p)?' · 구단 복귀 전':' 전역 예정'}</span>`:''}</div>${team(p.club)?`<a class="mil-club" href="#/records/team/${p.club}">원소속 <b>${esc(team(p.club).full)}</b> ›</a>`:''}`:'');
  const tbl=heroTable(p,isP,s,id);
  // [REC-22] 타자 이름 옆 수비 포지션: KBO 수비 기록에서 올해 가장 많이 맡은 포지션 (없으면 내야수·외야수 같은 등록 포지션을 흐리게)
  const fp=!isP&&p.fpos?.[0]?.[0], posChip=isP?(p.role&&now?`<span class="hx-pos">${esc(p.role)}</span>`:''):fp?`<span class="hx-pos">${esc(fp)}</span>`:p.pos?`<span class="hx-pos na">${esc(p.pos)}</span>`:'';
  const sub2=isP?sub:sub.replace(' · '+p.pos,'');
  return `<div class="hero hx">
      <div class="hx-top"><div class="hx-ph">${faceHtml(p)}</div>
        <div class="hx-id"><div class="hx-nm">${esc(fullName(p.id,p.name))}${posChip}</div><div class="hx-sub">${sub2}${p.hand?' · '+esc(p.hand):''}</div>${mil}</div>
        <button class="hx-fav${on?' on':''}" aria-label="${on?'관심 선수 해제':'관심 선수로'}" onclick="fav.toggle('players','${id}');route()">${on?'✓ 관심':'+ 관심'}</button></div>
      ${tbl}
    </div>`;
}
function playerMeta(p){ // 수상·이력·신체 (라벨과 값은 같은 글자 크기 기준선에 맞춤)
  const b=p.birthday?p.birthday.split('-').map(Number):null;
  const body=[b&&b.length===3?`${b[0]}.${b[1]}.${b[2]}`:'',...(p.body?p.body.split(/,\s*/):[])].filter(Boolean).join(' · ');
  const path=careerPath(p).replace(/^<div class="p-path">|<\/div>$/g,''), pay=payLine(p), hb=honorBadges(p);
  const row=(k,v)=>v?`<div class="r"><span class="k">${k}</span><div class="v">${v}</div></div>`:'';
  return `<div class="hx-meta">${row('수상',hb)}${row('이력',[path,pay].filter(Boolean).join(' · '))}${row('신체',body?esc(body):'')}</div>`;
}
function careerRow(p,cols){ // [REC-06] 기본 기록 표 맨 위(머리글 바로 아래) 통산 (KBO 공식 통산 기록, 1군)
  const c=p.career; if(!c||c.G==null) return '';
  const val={g:c.G,w:c.W,era:fx(c.ERA,2),ip:c.IP,so:c.SO,avg:fx(c.AVG,3),h:c.H,hr:c.HR,rbi:c.RBI};
  return `<tr class="tot"><td>통산</td>${cols.map(([k])=>`<td>${val[k]??'-'}</td>`).join('')}</tr>`;
}
async function heroRanks(p,isP){ // 맨 위 표 숫자 아래 리그 순위 (비율 기록은 규정 충족 선수 중, 못 채우면 '규정 미달')
  const s=heroSeason(p); if(!s||s.level!=='1군'||s.y!==(TOP?.season||REAL?.league?.season)) return;
  const id=String(p.id), load=async k=>{try{return RANKS[k]||(RANKS[k]=await getJSON('ranks/'+k+'.json'))}catch(e){return null}};
  if(!isP){await Promise.all(HERO_SPEC.map(load)); // 가운데 2칸을 순위로 다시 고른 표로 바꿔 끼움
    const old=document.getElementById('hx-tbl');if(!old?.isConnected)return;
    const tmp=document.createElement('div');tmp.innerHTML=heroTable(p,isP,s,id);if(tmp.firstElementChild)old.replaceWith(tmp.firstElementChild)}
  const box=document.getElementById('hx-tbl'); // 불러오는 사이 화면이 다시 그려지면 그 화면 것만 손대요
  await Promise.all(heroCols(p,isP,s).map(async([k])=>{
    const d=await load(k); if(!d||d.season!==s.y) return;
    const r=(d.rate?d.qualified:d.all).find(x=>x.id===id);
    const el=box?.isConnected&&box.querySelector(`[data-rk="${k}"]`);if(!el)return;
    if(r) el.textContent=`${r.r}위`; else if(d.rate){el.textContent='규정 미달';el.classList.add('no')}}));
}

// 다가오는 기록 기준: scraper/calc.py의 HITTER_GOALS·PITCHER_GOALS와 같아야 해요 (이름, 단위, 목표, 얼마나 남았을 때 보여줄지)
const UP_GOALS={h:[['안타','개',[500,1000,1500,2000,2500,3000],50],['홈런','개',[100,150,200,250,300,350,400,450,500],10],['타점','개',[500,1000,1500],30],['도루','개',[100,200,300,400,500],10],['경기 출장','경기',[500,1000,1500,2000,2500],30]],
  p:[['승','승',[50,100,150,200],5],['탈삼진','개',[500,1000,1500,2000],50],['세이브','세이브',[100,200,300,400],10],['홀드','홀드',[100,150,200,250,300],10],['경기 등판','경기',[300,400,500,600,700,800,900,1000],20]]};
const upSorted=()=>[...UPCOMING].sort((a,b)=>(parseInt(a.left)||0)-(parseInt(b.left)||0));
function upcomingAll(){ // [REC-09] 남은 수가 적은 순 (같으면 목표 대비 남은 비율이 작은 순: index.json 순서)
  const list=upSorted();
  page('다가오는 기록',`<div class="card list">${list.map(u=>{const p=findPlayer(u.player);if(!p)return'';
    return `<a class="row" href="#/records/player/${p.id}/honors" onclick="event.preventDefault();honorFocus('up',this.href)"><span><b>${u.title}</b><br><span class="muted">${team(clubOf(p)).name} · ${p.name}</span></span><span class="up-left">${u.left}</span></a>`}).join('')}</div>
    <div class="note">남은 수가 적은 순. 남은 수가 같으면 목표에 더 가까운(남은 비율이 작은) 기록 먼저</div>`,{tab:'records',back:true});
}

/* ---------- 더보기 ---------- */
// [MORE-09] 누적 조회수: 가입 없는 무료 카운터(Abacus)에 사이트를 열 때마다 1씩 더해요.
// 같은 탭에서 새로고침하거나 화면을 옮겨 다니는 건 다시 세지 않아요(탭을 새로 열면 1회). 초기화 없이 계속 쌓여요.
const VIEWS_API='https://abacus.jasoncameron.dev';
let viewCount=null;
function countView(){
  const counted=sessionStorage.getItem('qrun-viewed');
  fetch(`${VIEWS_API}/${counted?'get':'hit'}/qrunkbo.com/views`).then(r=>r.ok?r.json():null).then(j=>{
    if(!j||typeof j.value!=='number')return;
    viewCount=j.value;sessionStorage.setItem('qrun-viewed','1');
    const el=document.getElementById('view-count');if(el)el.textContent=`누적 조회수 ${viewCount.toLocaleString('ko-KR')}`;
  }).catch(()=>{});
}
const FEEDBACK_URL='https://docs.google.com/forms/d/e/1FAIpQLSfYm_xrNigNep0qAMrRDUETcgGU7ZVrwpG3kn6EMAa0UFPtIw/viewform?usp=header';
// 간단한 마크다운 → HTML (제목 ##·###, 목록 -, 들여쓴 목록, **굵게**, `코드`, [링크](주소), 한 줄 그림 ![설명](assets/…))
function mdHtml(t){
  const inl=x=>esc(x).replace(/\*\*(.+?)\*\*/g,'<b>$1</b>').replace(/`(.+?)`/g,'<code>$1</code>')
    .replace(/\[(.+?)\]\((https?:[^)\s]+)\)/g,'<a href="$2" target="_blank" rel="noopener">$1</a>');
  let out='',lv=0;const close=n=>{while(lv>n){out+='</ul>';lv--}};
  let tb=null;const endTb=()=>{if(tb){out+=`<div class="card scroll md-tb"><table>${tb.join('')}</table></div>`;tb=null}};
  let sl=null; // [MORE-15] '::: 넘기기' ~ ':::' 사이: 그림 한 줄마다 카드 한 장, 옆으로 넘기기 (큐런 소개 주요 기능)
  for(const line of t.split('\n')){
    if(sl){if(line.trim()===':::'){out+=sl.fold!=null?`<details class="md-fold"><summary>${inl(sl.fold)}</summary>${mdHtml(sl.join('\n'))}</details>`:mdSlides(sl,mdHtml);sl=null}else sl.push(line);continue}
    if(line.trim()==='::: 넘기기'){close(0);endTb();sl=[];continue}
    if(/^::: 접기 /.test(line.trim())){close(0);endTb();sl=[];sl.fold=line.trim().slice(7);continue} // '::: 접기 제목' ~ ':::': 눌러야 펼쳐지는 칸
    if(/^\|.*\|\s*$/.test(line)){ // 표: | 칸 | 칸 | (둘째 줄 |---| 는 구분선)
      const c=line.trim().slice(1,-1).split('|').map(x=>x.trim());
      if(c.every(x=>/^:?-+:?$/.test(x)))continue;
      const tag=tb?'td':'th';(tb=tb||[]).push(`<tr>${c.map(x=>`<${tag}>${inl(x)}</${tag}>`).join('')}</tr>`);continue}
    endTb();
    const m=line.match(/^(\s*)- (.*)$/);
    if(m){const d=Math.floor(m[1].length/2)+1;while(lv<d){out+='<ul>';lv++}close(d);out+=`<li>${inl(m[2])}</li>`;continue}
    close(0);
    const IMG=/!\[(.*?)\]\(((?:assets\/)[^)\s]+|https:[^)\s]+)\)/g; // [MORE-14] 그림만 있는 줄: ![설명](assets/…). 한 줄에 여러 개면 나란히
    if(line.trim()&&!line.replace(IMG,'').trim()){const ims=[...line.matchAll(IMG)].map(m=>`<img class="md-img${/wordmark/.test(m[2])?' md-wm':''}" src="${esc(m[2])}" alt="${esc(m[1])}" loading="lazy">`);
      out+=ims.length>1?`<div class="md-imgs">${ims.join('')}</div>`:ims[0];continue}
    if(/^-{3,}\s*$/.test(line.trim())){out+='<hr class="md-hr">';continue} // 구분선: ---
    if(/^### /.test(line)) out+=`<h3>${inl(line.slice(4))}</h3>`;
    else if(/^## /.test(line)) out+=`<h2>${inl(line.slice(3))}</h2>`;
    else if(/^※ /.test(line)) out+=`<p class="md-sm">${inl(line)}</p>`; // ※ 로 시작하면 작은 글씨 안내
    else if(line.trim()) out+=`<p>${inl(line)}</p>`;
  }
  close(0);endTb();return out;
}
function mdSlides(lines,md){
  const cards=[];for(const l of lines){const m=l.trim().match(/^!\[(.*?)\]\((assets\/[^)\s]+)\)$/);if(m)cards.push({src:m[2],alt:m[1],tx:[]});else if(cards.length)cards.at(-1).tx.push(l)}
  if(!cards.length)return'';
  return `<div class="ab-sl"><div class="ab-track">${cards.map(c=>`<div class="ab-card"><div class="ab-shot"><img src="${esc(c.src)}" alt="${esc(c.alt)}" loading="lazy"></div><div class="ab-tx">${md(c.tx.join('\n'))}</div></div>`).join('')}</div><div class="news-dots" aria-hidden="true">${'<b></b>'.repeat(cards.length)}</div></div>`;
}
function abSlider(root){ // 넘기기 카드 아래 점: 지금 보이는 카드 표시
  root.querySelectorAll('.ab-sl').forEach(box=>{const tr=box.querySelector('.ab-track'),dots=[...box.querySelectorAll('.news-dots b')],cards=[...tr.children];
    const mark=()=>{const w=cards[0].offsetWidth+10,cur=Math.min(cards.length-1,Math.round(tr.scrollLeft/w));dots.forEach((d,i)=>d.classList.toggle('on',i===cur))};
    tr.addEventListener('scroll',mark,{passive:true});mark()});
}
// [MORE-10] ## 제목마다 접었다 펼치는 묶음으로 보여줘요. 날짜(YYYY-MM-DD)로 시작하는 제목은 최신이 위로 오고, 맨 위 하나만 펼쳐 둬요.
function mdFold(t,unit){
  const parts=t.replace(/<!--[\s\S]*?-->/g,'').replace(/^# .*\n/,'').split(/^## /m), intro=parts.shift().trim();
  const secs=[],seen={}; // 같은 제목(날짜) 칸이 두 번 나오면 하나로 합침
  for(const x of parts){const i=x.indexOf('\n'),h=(i<0?x:x.slice(0,i)).trim(),body=i<0?'':x.slice(i+1);
    if(seen[h])seen[h].body=seen[h].body.trimEnd()+'\n'+body;else secs.push(seen[h]={h,body})}
  const day=h=>(h.match(/^\d{4}-\d\d-\d\d/)||[''])[0];
  secs.sort((a,b)=>day(b.h).localeCompare(day(a.h)));
  const cnt=b=>(b.match(/^- /gm)||[]).length;
  return (intro?mdHtml(intro):'')+secs.map((x,i)=>`<details class="fold"${i?'':' open'}><summary><b>${esc(x.h)}</b>${typeof unit==='function'?(unit(x.h)?`<span>${unit(x.h)}</span>`:''):unit&&cnt(x.body)?`<span>${cnt(x.body)}${unit}</span>`:''}</summary><div class="fold-b">${mdHtml(x.body)}</div></details>`).join('');
}
// [MORE-12] 개발 기록 맨 위: 날짜별 PR 머지 횟수 막대그래프 (최근 14일, 왼쪽이 오래된 날)
function prChart(t){
  const days=[];let cur=null;
  for(const l of t.split('\n')){const m=l.match(/^## (\d{4}-\d\d-\d\d)/);if(m){cur={d:m[1],n:0};days.push(cur)}else if(cur&&/^- \*\*PR /.test(l))cur.n++}
  days.sort((a,b)=>a.d.localeCompare(b.d));
  const show=days.slice(-14),max=Math.max(1,...show.map(x=>x.n)),total=days.reduce((a,x)=>a+x.n,0);
  if(!show.length)return'';
  return `<div class="prc"><div class="prc-h"><b>날짜별 PR 머지 횟수</b><span>지금까지 ${total}회</span></div>
    <div class="prc-bars">${show.map(x=>`<div class="prc-c"><i>${x.n}</i><div class="prc-b" style="height:${Math.round(x.n/max*100)}%"></div><em>${+x.d.slice(5,7)}/${+x.d.slice(8)}</em></div>`).join('')}</div></div>`;
}
// 마크다운 파일을 불러와 접는 목록으로 그려요 (개발 기록·공지사항)
function mdPage(title,file,unit,empty,chart){
  page(title,'<div class="md muted">불러오는 중…</div>',{tab:'more',back:true});
  fetch(file,{cache:'no-cache'}).then(r=>{if(!r.ok)throw 0;return r.text()}).then(t=>{
    const box=$view.querySelector('.md');if(!box)return;box.classList.remove('muted');
    box.innerHTML=/^## /m.test(t)?(chart?prChart(t):'')+mdFold(t,unit):`<p class="muted">${empty}</p>`;
  }).catch(()=>{const box=$view.querySelector('.md');if(box)box.innerHTML=failMsg('불러오지 못함')});
}
// [MORE-07] 개발 기록 화면: 맨 위 그래프는 CHANGELOG.md(PR마다 자동으로 붙는 줄)로 날짜별 업데이트 수를 세고,
// 아래 목록은 UPDATE.md(날짜별 주요 업데이트만 직접 적는 파일)를 보여줘요
// 개발 기록 맨 아래: README.md의 '데이터 수집'·'연결된 서비스' 두 묶음을 그대로 (README를 고치면 여기도 같이 바뀜)
function readmeInfo(t){
  return ['데이터 수집','연결된 서비스'].map(h=>{const m=t.match(new RegExp('^## '+h+'\\s*\\n([\\s\\S]*?)(?=^#{1,2} |$(?![\\s\\S]))','m'));
    return m?`<h2 class="log-info">${h}</h2>${mdHtml(m[1].trim())}`:''}).join('');
}
function logPage(){
  page('개발 기록','<div class="md muted">불러오는 중…</div>',{tab:'more',back:true});
  const get=f=>fetch(f,{cache:'no-cache'}).then(r=>{if(!r.ok)throw 0;return r.text()});
  Promise.all([get('CHANGELOG.md'),get('UPDATE.md'),get('README.md').catch(()=>'')]).then(([log,up,rd])=>{
    const box=$view.querySelector('.md');if(!box)return;box.classList.remove('muted');
    box.innerHTML=prChart(log)+'<h2 class="log-info">주요 업데이트 내용</h2>'+(/^## /m.test(up)?mdFold(up):'<p class="muted">아직 기록 없음</p>')+readmeInfo(rd);
  }).catch(()=>{const box=$view.querySelector('.md');if(box)box.innerHTML=failMsg('불러오지 못함')});
}
// [MORE-13] 서비스 소개: NOTICES.md 한 글을 그대로 보여줘요 (예전 공지사항 목록 대신). 저장소에서 파일을 고치면 바로 반영돼요
function aboutPage(){
  page('서비스 소개','<div class="md muted">불러오는 중…</div>',{tab:'more',back:true});
  fetch('NOTICES.md',{cache:'no-cache'}).then(r=>{if(!r.ok)throw 0;return r.text()}).then(t=>{
    const box=$view.querySelector('.md');if(!box)return;box.classList.remove('muted');
    const body=t.replace(/<!--[\s\S]*?-->/g,'').replace(/^# .*\n/,'').trim();
    box.innerHTML=body?mdHtml(body):'<p class="muted">소개 글 없음</p>';
    abSlider(box);
  }).catch(()=>{const box=$view.querySelector('.md');if(box)box.innerHTML=failMsg('불러오지 못함')});
}
/* [GAME-01] 경기 탭: 경기 일정(홈에서 옮겨 옴) + 상대전적 + 레전드 경기 */
/* [UX-03] 비시즌: 앞으로 7일 안에 경기가 없으면 (일정 발표 전이거나 개막이 멀었으면) 맨 위에 한 줄 안내(개막 D-day 또는 일정 발표 전)만.
   경기 일정은 그대로 보여 줘서 지난 시즌 마지막 경기(한국시리즈)가 첫 화면에 나와요. 구장 날씨는 숨김.
   스프링캠프는 관심 구단만 의미가 있어서 홈 관심 구단 카드에만 둬요 */
function isOffSeason(){
  const t=kstToday(), n=findGameDay(t,1,true); // 오늘 포함 다음 경기일
  return !n||(new Date(n)-new Date(t))/864e5>7;
}
function offSeasonNote(){
  const g=REAL?.schedule?.games||{}, today=kstToday(), ns=OFFSEASON?.season||nextSeason();
  const opening=Object.keys(g).sort().find(d=>d.startsWith(ns+'-')&&d>=today&&(g[d]||[]).some(x=>!x.ex));
  return `<p class="off-note">${ns-1} 시즌 종료 · ${opening?`${ns} 개막 <b>D-${Math.round((new Date(opening)-new Date(today))/864e5)}</b> (${mdDot(opening)})`:`${ns} 개막 일정 발표 전`}</p>`;
}
function games(){
  loadWx();
  if(!dataOk()){page('경기',dataMsg('경기 일정'),{tab:'games'});return} // [DATA-00] 일정이 오기 전엔 '경기 없는 날'·'비시즌'이라고 단정하지 않음
  const off=isOffSeason();
  page('경기',`${off?offSeasonNote():''}<h2>${off?'지난 시즌 경기':'경기 일정'}</h2> <!-- [HOME-03] -->
    <div class="card" id="sched">${scheduleHtml()}</div>
    ${h2hHtml()}
    ${legendHtml()}`,{tab:'games'});
}
/* [GAME-05] 관심 구단 한 시즌 일정 (달력): 홈 관심 구단 카드(개막 D-day·다음 경기 칸)를 누르면 열려요. 경기 탭·구단 기록 화면에는 입구 없음.
   schedule.json(KBO 일정)에서 그 구단 경기만 골라 한 달씩 달력으로. 색칠한 칸은 홈, 흰 칸은 원정. 날짜를 누르면 아래에 그날 경기 자세히.
   끝난 경기는 이 구단 기준 승·패·무, 취소는 KBO 표기 그대로(경기 수에서는 뺌). 올스타전은 뺌.
   정규시즌은 구단마다 144경기라서, 취소 빼고 145번째 경기부터는 포스트시즌으로 표시.
   KBO는 잔여 경기를 시즌 중에 따로 발표해서, 공개된 정규시즌 경기가 144경기보다 적으면 그 사실만 알려요 */
const TS={};
function tsData(c,y){
  const g=REAL.schedule.games||{};let n=0;
  return Object.keys(g).sort().filter(d=>d.startsWith(y+'-')).flatMap(d=>(g[d]||[]).filter(x=>x.home===c||x.away===c).map(x=>{
    const o={d,x,h:x.home===c,op:x.home===c?x.away:x.home,cx:!!x.note&&!x.score};
    if(!o.cx){n++;o.ps=n>144}
    const m=/^(\d+)\s*:\s*(\d+)$/.exec(x.score||'');
    if(m){const [a,h]=[+m[1],+m[2]];o.me=o.h?h:a;o.ot=o.h?a:h;o.r=o.me>o.ot?'승':o.me<o.ot?'패':'무'}
    return o}));
}
function teamSched(c,y){
  const t=team(c);if(!t||t.fa){location.hash='#/home';return}
  y=y||String(nextSeason());
  if(!dataOk()){page(`${t.name} ${y} 일정`,dataMsg('경기 일정'),{tab:'home',back:true,teamCode:c});return}
  const list=tsData(c,y),today=kstToday();
  if(!list.length){page(`${t.name} ${y} 일정`,`<div class="card"><p class="muted" style="margin:0">${y} 일정 발표 전</p></div>`,{tab:'home',back:true,teamCode:c});return}
  const reg=list.filter(o=>!o.cx&&!o.ps),nx=list.find(o=>o.d>=today&&!o.x.score&&!o.cx);
  if(TS.c!==c||TS.y!==y){TS.c=c;TS.y=y;TS.sel=(nx||list[0]).d;TS.m=TS.sel.slice(0,7)}
  const home=reg.filter(o=>o.h).length,done=reg.filter(o=>o.r),wl=['승','패','무'].map(k=>done.filter(o=>o.r===k).length);
  page(`${t.name} ${y} 일정`,`<div class="card ts-cal" id="ts-cal"></div>
    <div class="card ts-sum${done.length?'':' n3'}"><div><b>${reg.length}</b><span>정규시즌</span></div><div><b class="h">${home}</b><span>홈</span></div><div><b>${reg.length-home}</b><span>원정</span></div>
      ${done.length?`<div><b>${wl[0]}-${wl[1]}${wl[2]?'-'+wl[2]:''}</b><span>승-패${wl[2]?'-무':''}</span></div>`:''}</div>
    ${reg.length<144?`<p class="note">KBO 발표 일정 기준 · 남은 ${144-reg.length}경기는 KBO가 시즌 중 따로 발표</p>`:''}
`,{tab:'home',back:true,teamCode:c});
  tsDraw();
}
function tsMove(n){const ms=[...new Set(tsData(TS.c,TS.y).map(o=>o.d.slice(0,7)))],i=ms.indexOf(TS.m)+n;if(ms[i]){TS.m=ms[i];tsDraw()}}
function tsPick(d){TS.sel=d;tsDraw()}
function tsDraw(){
  const box=document.getElementById('ts-cal');if(!box)return;
  const c=TS.c,list=tsData(c,TS.y),today=kstToday(),ms=[...new Set(list.map(o=>o.d.slice(0,7)))],i=ms.indexOf(TS.m);
  const [Y,M]=TS.m.split('-').map(Number),first=new Date(Date.UTC(Y,M-1,1)).getUTCDay(),last=new Date(Date.UTC(Y,M,0)).getUTCDate();
  const on=d=>list.filter(o=>o.d===d),nx=list.find(o=>o.d>=today&&!o.x.score&&!o.cx);
  const cell=n=>{const d=`${TS.m}-${String(n).padStart(2,'0')}`,os=on(d),o=os.find(o=>!o.cx)||os[0];
    const cls=['ts-c',o?(o.h?'h':'a'):'',o?.cx?'cx':'',d===today?'td':'',d===TS.sel?'sel':'',nx&&nx.d===d?'nx':''].filter(Boolean).join(' ');
    if(!o)return`<div class="${cls}"><i>${n}</i></div>`;
    const bot=o.cx?'<small>취소</small>':o.r?`<small class="r ${o.r==='승'?'w':o.r==='패'?'l':'d'}"><u>${o.r}</u>${o.me}:${o.ot}</small>`:`<small>${esc(o.x.time||'')}</small>`;
    return`<button type="button" class="${cls}" onclick="tsPick('${d}')"><i>${n}</i>${o.ps?'<em class="ps">PS</em>':''}${tlogo(o.op)}${bot}</button>`};
  const gs=list.filter(o=>o.d.startsWith(TS.m)&&!o.cx),hm=gs.filter(o=>o.h).length;
  const sel=on(TS.sel),wd=d=>'일월화수목금토'[new Date(d+'T00:00:00Z').getUTCDay()];
  box.innerHTML=`<div class="ts-nav"><button onclick="tsMove(-1)" aria-label="이전 달"${i>0?'':' disabled'}>‹</button><b>${Y}년 ${M}월</b><button onclick="tsMove(1)" aria-label="다음 달"${i<ms.length-1?'':' disabled'}>›</button></div>
    <div class="ts-ms">${gs.length}경기 · 홈 ${hm} · 원정 ${gs.length-hm}</div>
    <div class="ts-g">${[...'일월화수목금토'].map((w,k)=>`<span class="w${k===0?' su':k===6?' sa':''}">${w}</span>`).join('')}${'<div class="ts-c e"></div>'.repeat(first)}${Array.from({length:last},(_,k)=>cell(k+1)).join('')}</div>
    <div class="ts-lg"><span><u class="h"></u>홈</span><span><u></u>원정</span><span><u class="nx"></u>다음 경기</span></div>
    ${sel.length&&TS.sel.startsWith(TS.m)?`<div class="ts-dt">${sel.map(o=>`<div><b>${mdDot(o.d)} (${wd(o.d)})</b> <i class="ts-ha ${o.h?'h':'a'}">${o.h?'홈':'원정'}</i>${o.ps?'<i class="ts-ha">포스트시즌</i>':''}
      <span class="op">vs ${tlogo(o.op)}<b>${esc(team(o.op)?.name||o.op)}</b></span>
      <span class="rt">${o.r?`<em class="ts-w ${o.r==='승'?'w':o.r==='패'?'l':'d'}">${o.r}</em> ${o.me}:${o.ot}`:o.cx?esc(o.x.note):esc(o.x.time||'')} · ${esc(o.x.stadium||'')}</span></div>`).join('')}</div>`:''}`;
}
/* [GAME-04] 구장 날씨: GitHub Actions(scraper/weather.py)가 기상청 단기예보 조회서비스로 받아 둔 data/weather.json.
   시즌 중 낮에는 매시간, 그 밖에는 3시간마다 갱신. 경기 탭을 열 때만 불러와요.
   - 구장 날씨 카드: 홈 구장 9곳의 지금 날씨 (기온·바람은 초단기실황, 하늘·강수확률은 이번 시간 예보)
   - 경기 줄: 아직 안 끝난 경기의 시작 시각 예보 (3일 뒤까지). 고척은 돔이라 '돔 구장' */
let WX=null; // null: 아직 안 불러옴, false: 못 불러옴
function loadWx(){
  if(WX!==null||loadWx.p)return;
  loadWx.p=fetch('data/weather.json',{cache:'no-cache'}).then(r=>r.ok?r.json():false).catch(()=>false)
    .then(d=>{WX=d&&d.parks?d:false;if(location.hash.startsWith('#/games')){const y=scrollY;route();scrollTo(0,y)}});
}
const WX_PARKS=[['잠실',['lg','doosan']],['문학',['ssg']],['고척',['kiwoom']],['수원',['kt']],['대전',['hanwha']],['대구',['samsung']],['광주',['kia']],['창원',['nc']],['사직',['lotte']]];
const kstNow=()=>new Date(Date.now()+9*3600e3); // 보는 사람이 해외에 있어도 한국 시간 기준
const wxKey=d=>d.toISOString().slice(0,13).replace(/[-T]/g,''); // 'YYYYMMDDHH' (kstNow 값 기준)
function wxIcon(sky,pty,hour){
  if(pty==1||pty==5)return'🌧️'; if(pty==2||pty==6)return'🌨️'; if(pty==3||pty==7)return'❄️'; if(pty==4)return'🌦️';
  const night=hour<6||hour>=19;
  return sky==1?(night?'🌙':'☀️'):sky==3?(night?'☁️':'🌥️'):'☁️';
}
const WX_SKY={1:'맑음',3:'구름 많음',4:'흐림'},WX_PTY={1:'비',2:'비 또는 눈',3:'눈',4:'소나기',5:'빗방울',6:'빗방울 눈날림',7:'눈날림'};
const wxDir=v=>v==null?'':['북','북동','동','남동','남','남서','서','북서'][Math.round(v/45)%8];
function gameWx(g,date){
  if(!WX||g.score||g.note||!g.time)return'';
  const p=WX.parks[g.stadium];if(!p)return'';
  if(p.dome)return'<span class="gwx dome">돔 구장</span>';
  const h=p.h?.[date.replace(/-/g,'')+g.time.slice(0,2)];if(!h)return'';
  const [tmp,sky,pty,pop]=h;
  return `<span class="gwx${pop>=60?' hi':''}" title="${WX_PTY[pty]||WX_SKY[sky]||''}">${wxIcon(sky,pty,+g.time.slice(0,2))} ${Math.round(tmp)}° · 강수 ${pop??'-'}%</span>`;
}
function wxCardHtml(){
  if(WX===false)return'';
  const head=`<h2>구장 날씨</h2>`;
  if(!WX)return`${head}<div class="card"><p class="muted" style="margin:4px 0">날씨 불러오는 중…</p></div>`;
  const t=kstNow(),key=wxKey(t),hour=t.getUTCHours();
  let any=false;
  const rows=WX_PARKS.map(([name,clubs])=>{
    const p=WX.parks[name]||{},logo=clubs.map(tlogo).join('');
    if(p.dome)return`<div class="wx-row"><span class="pk">${logo}${name}</span><span class="wx-dome">돔 구장 · 날씨 영향 없음</span></div>`;
    const h=p.h?.[key];if(!h)return'';
    any=true;
    const n=p.now&&p.now.tmp!=null&&key-p.now.at<=2?p.now:null; // 실황은 2시간 안의 것만
    const [ht,sky,hp,pop,hw,hv]=h, tmp=n?n.tmp:ht, pty=n&&n.pty!=null?n.pty:hp, wsd=n&&n.wsd!=null?n.wsd:hw, vec=n&&n.vec!=null?n.vec:hv;
    return`<div class="wx-row"><span class="pk">${logo}${name}</span><span class="ic" title="${WX_PTY[pty]||WX_SKY[sky]||''}">${wxIcon(sky,pty,hour)}</span><span class="t">${Math.round(tmp)}°</span><span class="r${pop>=60?' hi':''}">${pop??'-'}%</span><span class="w">${wxDir(vec)} ${wsd!=null?Math.round(wsd):'-'}</span></div>`;
  }).join('');
  if(!any)return''; // 받아 둔 예보가 너무 오래됐으면 숨김
  const u=WX.updated?.match(/\d{4}-(\d\d)-(\d\d)T(\d\d:\d\d)/);
  return`${head}<div class="card wx-card"><div class="wx-head"><span>구장</span><span></span><span>기온</span><span>강수확률</span><span>바람(m/s)</span></div>${rows}</div>
    <div class="note">기상청 단기예보${u?` · ${+u[1]}월 ${+u[2]}일 ${u[3]} 갱신`:''}</div>`;
}
/* [GAME-03] 상대전적: KBO 공식 팀간 승패표(정규시즌)를 10×10 히트맵으로. 가로줄 구단 기준 승-패, 공식 순위 순.
   우세는 빨강, 열세는 파랑(타석 핫·콜드 존처럼), 승률이 5할에서 멀수록 진하게. 관심 구단 줄은 테두리로 강조 (줄을 옮기면 대각선 빈칸이 깨져서 순서는 그대로) */
let H2H=null; // real.js가 league.json의 h2h를 넣어요. 없으면 칸을 숨겨요
function h2hColor(w,l){const n=w+l;if(!n)return'';const p=w/n,a=(.10+.55*Math.min(1,Math.abs(p-.5)/.35)).toFixed(2);
  return p>.5?`rgba(220,38,38,${a})`:p<.5?`rgba(37,99,235,${a})`:'#f1f1f1'}
function h2hHtml(){
  if(!H2H?.order?.length) return '';
  const o=H2H.order, me=new Set(fav.get().teams||[]);
  const head=`<tr><th class="hh-c"></th>${o.map(c=>`<th class="hh-col${me.has(c)?' me':''}">${tlogo(c)}<span>${team(c).name}</span></th>`).join('')}</tr>`;
  const body=o.map(a=>`<tr class="${me.has(a)?'me':''}"><th class="hh-row">${tlogo(a)}<span>${team(a).name}</span></th>${o.map(b=>{
    const v=H2H.vs[a]?.[b]; if(a===b||!v) return '<td class="hh-x"></td>';
    const [w,l,d]=v;
    return `<td style="background:${h2hColor(w,l)}" title="${team(a).name} 상대 ${team(b).name} ${w}승 ${l}패${d?` ${d}무`:''}"><b>${w}-${l}</b>${d?`<small>${d}무</small>`:''}</td>`}).join('')}</tr>`).join('');
  return `<h2>상대전적</h2><div class="card hh-card"><div class="hh-legend"><span><i class="up"></i>우세</span><span><i class="eq"></i>동률</span><span><i class="dn"></i>열세</span></div>
    <table class="hh">${head}${body}</table></div>
    <div class="note">${H2H.season} 정규시즌 · 가로줄 구단 기준 승-패 · 순위 순 · KBO 공식 팀간 승패표</div>`;
}
/* [GAME-02] 2026 구단별 레전드 경기: 정규시즌 순위 순, 누르면 TVING 하이라이트(유튜브) 새 탭 */
function legendHtml(){
  const rank=c=>{const i=STANDINGS.findIndex(x=>x.code===c);return i<0?99:i};
  const rows=[...LEGEND_GAMES].sort((a,b)=>rank(a.team)-rank(b.team)).map(g=>
    `<a class="lg-row" href="https://www.youtube.com/watch?v=${g.yt}" target="_blank" rel="noopener"><img src="${EMBLEM[g.team]}" alt="" loading="lazy" onerror="this.onerror=null;this.src='assets/logos/${g.team}.png'"><span class="lg-tx"><b>${esc(g.title)}</b><small>${team(g.team).name} · ${g.date} · ${g.score}</small></span><span class="lg-play" aria-label="하이라이트 보기"><svg viewBox="0 0 10 10" aria-hidden="true"><path d="M2 1l7 4-7 4z" fill="#fff"/></svg></span></a>`).join('');
  return `<h2>2026 구단별 레전드 경기</h2><div class="card">${rows}</div><div class="note">영상: TVING 공식 유튜브 · 정규시즌 순위 순</div>`;
}
let favPick=null;
function more(sub,arg){
  if(!sub){ // [MORE-01] 하위메뉴를 펼쳐서 보여줌. 하위메뉴가 있는 상위메뉴는 굵은 구분선(클릭 안 됨)
    page('더보기',`<div class="card list">
      <a class="row" href="#/more/avatar"><span>아바타 설정</span></a>
      <a class="row" href="#/more/fav"><span>관심 구단·선수 설정</span></a></div>
      <div class="section-h">관련 사이트</div> <!-- [MORE-04] -->
      <div class="card list"><a class="row" href="#/more/homepages"><span>구단별 공식 홈페이지</span></a>${LINKS.map(l=>`<a class="row" href="${l.url}" target="_blank" rel="noopener"><span>${l.name}</span></a>`).join('')}</div>
      <div class="section-h">기타</div> <!-- [MORE-07] -->
      <div class="card list"><a class="row" href="#/more/about"><span>서비스 소개</span></a><a class="row" href="#/more/log"><span>개발 기록</span></a></div>
      <footer class="site-foot"> <!-- [MORE-06] -->
        <p>이 웹페이지는 상업적인 활용 목적이 없습니다.</p>
        <p>기록 출처: KBO 공식 홈페이지</p>
        <p>문의 <a href="mailto:qrunkbo@gmail.com">qrunkbo@gmail.com</a></p>
        <a class="fb-btn" href="${FEEDBACK_URL}" target="_blank" rel="noopener"><b>피드백 구글폼(익명)</b></a> <!-- [MORE-08] -->
        <p id="view-count" class="view-count">${viewCount!=null?`누적 조회수 ${viewCount.toLocaleString('ko-KR')}`:''}</p>
      </footer>`,{tab:'more'});
  }else if(sub==='avatar'){ // [MORE-02] 아바타 사이트를 데모 화면 안에 띄움(하단 탭바 유지)
    page('아바타 설정',`<iframe class="avatar-frame" src="아바타/index.html" title="아바타 만들기" allow="clipboard-write"></iframe>`,{tab:'more',back:true});
  }else if(sub==='fav'){ // [MORE-03] 누르면 구단 상징색으로. 관심 선수는 구단을 먼저 고르면 그 구단 1군 선수만 보여줌
    const f=fav.get(), codes=teamOrder().map(t=>t.code).filter(c=>TEAM_DATA[c]?.players?.length);
    if(!codes.includes(favPick)) favPick=f.teams.find(c=>codes.includes(c))||codes[0];
    const cnt=c=>f.players.filter(id=>findPlayer(id)?.team===c).length;
    const ps=(TEAM_DATA[favPick]?.players||[]).filter(p=>p.squad==='1군'), col=team(favPick)?.color;
    const chip=p=>`<button class="chip tc ${f.players.includes(p.id)?'on':''}" style="--c:${col}" onclick="fav.toggle('players','${p.id}');more('fav')">${p.name.replace('1군 ','')}</button>`;
    page('관심 구단·선수',`<h2>관심 구단</h2><div class="chips">${teamOrder().map(t=>`<button class="chip tc ${f.teams.includes(t.code)?'on':''}" style="--c:${t.color}" onclick="fav.toggle('teams','${t.code}');more('fav')">${t.name}</button>`).join('')}</div>
      <h2>관심 선수</h2>
      <div class="fav-tabs">${codes.map(c=>`<button class="${c===favPick?'on':''}" style="--c:${team(c).color}" onclick="favPick='${c}';more('fav')">${team(c).name}${cnt(c)?` <i>${cnt(c)}</i>`:''}</button>`).join('')}</div>
      <div class="fav-pl"><div class="plsub">투수</div><div class="chips">${ps.filter(p=>p.pos==='투수').map(chip).join('')}</div>
      <div class="plsub">야수</div><div class="chips">${ps.filter(p=>p.pos!=='투수').map(chip).join('')}</div></div>
      <div class="fav-act"><button class="btn-reset" ${f.teams.length||f.players.length?'':'disabled'} onclick="favReset()">초기화</button><a class="btn-ok" href="#/home">확인</a></div>
      <div class="note">이 브라우저에만 저장(로그인 없음). 홈 화면 맨 위에 표시</div>`,{tab:'more',back:true});
  }else if(sub==='homepages'){ // [MORE-05] 로고를 누르면 그 구단 공식 홈페이지 (새 창)
    page('구단별 공식 홈페이지',`<div class="tp-grid">${teamOrder().map(t=>`<a class="tp-item" href="${HOMEPAGES[t.code]}" target="_blank" rel="noopener"><img src="${EMBLEM[t.code]}" alt="" onerror="this.onerror=null;this.src='assets/logos/${t.code}.png'"><b>${t.full}</b></a>`).join('')}</div>`,{tab:'more',back:true});
  }else if(sub==='about'||sub==='notice'){ // [MORE-11] 서비스 소개(NOTICES.md). 예전 공지사항 주소(#/more/notice/…)도 여기로
    aboutPage();
  }else if(sub==='log'){ // [MORE-07] 개발 기록: 그래프는 CHANGELOG.md(PR마다 자동), 목록은 UPDATE.md(주요 업데이트, 직접 적음), 맨 아래는 README의 데이터 수집·연결된 서비스 [MORE-10]
    logPage();
  }else notFound(); // 예전 '관련 사이트' 단독 화면은 더보기에 바로 펼쳐 보여서 뺐어요
}

/* [REC-15] 상무 복무 선수 전체: 원소속 구단별 (기록검색 → 상무 바로가기) */
function sangmuAll(){
  const all=milOf(), groups=teamOrder().map(t=>[t,all.filter(p=>p.club===t.code)]).filter(([,ps])=>ps.length), none=all.filter(p=>!team(p.club));
  page('상무 복무 선수',`<p class="rk-desc">상무(국군체육부대)에서 복무 중인 선수 ${all.length}명. 원소속 구단별로, 전역 빠른 순. 전역은 KBO 군보류 공시 달 + 18개월로 계산해 달까지만 표시</p>
    ${groups.map(([t,ps])=>`<a class="mil-team" href="#/records/team/${t.code}"><img src="${EMBLEM[t.code]}" alt="" onerror="this.onerror=null;this.src='assets/logos/${t.code}.png'"><b>${t.full}</b><span>${ps.length}명 ›</span></a><div class="players mil">${ps.map(milCell).join('')}</div>`).join('')}
    ${none.length?`<div class="mil-team"><b>원소속 구단 확인 중</b><span>${none.length}명</span></div><div class="players mil">${none.map(milCell).join('')}</div>`:''}
    ${all.length?'':'<p class="muted">지금 상무 복무 선수 정보 없음</p>'}`,{tab:'records',back:true,teamCode:'sangmu'});
}

/* [UX-11] 찾는 화면 없음: 없는 주소, 화면 오류, 사이트 밖 없는 파일(404.html이 이리로 보냄) 모두 이 화면 하나.
   큐런 로고 + 검색창 + 홈으로 가기만. 검색창은 검색 탭과 같은 모양이고, 검색하면 검색 탭으로 넘어가요 */
function notFound(){
  page('찾는 화면 없음',`<div class="lost"><img class="lost-logo" src="assets/qrun-wordmark.svg" alt="Qrun">
    <form class="sbox" onsubmit="event.preventDefault();searchQ=this.q.value;location.hash='#/records'"><div class="in">${SEARCH_IC}<input name="q" type="search" placeholder="선수·구단·기록·용어·등번호 검색" autocomplete="off" aria-label="팀, 선수, 기록, 화면 검색" enterkeyhint="search"></div></form>
    <a class="btn-ok" href="#/home">홈으로 가기</a></div>`,{back:true});
}
/* ---------- 라우터 ---------- */
function route(){
  const [, a='home', b, c, d, e]=(location.hash||'#/home').split('/');
  const y=subY;subY=null;
  window.scrollTo(0,0);
  try{ // [UX-11] 없는 주소·화면 오류는 빈 화면 대신 '찾는 화면 없음'으로 (오류가 바깥까지 번지면 맨 위 배지가 '불러오기 실패'로 잘못 바뀌어요)
  if(a==='home') home();
  else if(a==='games') b==='team'?teamSched(c,d):games();
  else if(a==='playbook') b&&b!=='at'&&!PLAYBOOK[b]?notFound():playbook(b,c);
  else if(a==='records'){
    if(!b) recordsHome();
    else if(b==='team'){
      if(!team(c)) notFound();
      else if(team(c).fa) location.replace('#/home'); // FA 미계약은 구단 화면이 없어요 (선수만 따로 모은 묶음)
      else d==='pay'?teamPay(c):teamDetail(c);
    }
    else if(b==='player') playerDetail(c,d);
    else if(b==='upcoming') upcomingAll();
    else if(b==='sangmu') sangmuAll();
    else if(b==='rank') rankPage(c,d&&d!=='-'?d:null,e);
    else if(b==='qual'&&window.qualPage) qualPage(c,d||null);
    else notFound();
  }
  else if(a==='more') more(b,c);
  else notFound();
  }catch(err){console.error(err);notFound()}
  if(y!=null) window.scrollTo(0,y==='tab'?(subTopY()??0):y);
  if(JUMP){const el=document.getElementById(JUMP);JUMP=null;if(el)window.scrollTo(0,el.getBoundingClientRect().top+window.scrollY-60)} // [SEARCH-08] 검색 결과에서 고른 자리로
}
// 선수 화면 탭을 바꿀 때는 맨 위로 올라가지 않고 탭 줄 위치를 그대로 둬요.
// 탭 줄 아래까지 내려와 있었으면 탭 줄이 화면 위에 붙은 자리에서 새 탭 내용이 시작돼요.
let subY=null;
const subTopY=()=>{const m=document.getElementById('subtop');return m?Math.max(0,m.getBoundingClientRect().top+window.scrollY-52):null};
function keepSubY(){const t=subTopY();subY=t==null?null:window.scrollY>=t?'tab':window.scrollY}
// [UX-10] 탭·페이지를 옮기면 항상 맨 위부터. 브라우저가 예전 스크롤을 되살리거나, 휴대폰 관성 스크롤이 남는 경우까지 그린 뒤 한 번 더 맨 위로
if('scrollRestoration' in history) history.scrollRestoration='manual';
window.addEventListener('hashchange',()=>{navTrack();if(!location.hash.startsWith('#/records/team'))demoSeason=null;
  for(const k in RK_PREV)delete RK_PREV[k]; // 시즌 스위치는 그 화면에서만: 다른 화면으로 가면 다시 올해
  if(RANK_PREV&&!location.hash.startsWith('#/records/rank/'+RANK_PREV+'/')&&location.hash!=='#/records/rank/'+RANK_PREV)RANK_PREV=null;
  if(window.QUAL_PREV&&!location.hash.startsWith('#/records/qual/'+window.QUAL_PREV))window.QUAL_PREV=null;
  const keep=subY!=null||!!JUMP;route();if(!keep) requestAnimationFrame(()=>window.scrollTo({top:0,left:0,behavior:'instant'}))});
route();
countView();
