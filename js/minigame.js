/* [PB-05] 이번주 미니게임: 타이밍 타격 — 빼려면 index.html의 이 파일 줄 하나만 지우면 돼요.
 * 플레이북 첫 화면, 터치 야구장 그림 바로 아래('볼만한 자료' 위)에 카드 한 장. (예전에는 홈에 있었어요) 가운데 '게임 시작' 버튼으로 시작하고, 공이 홈까지 오는 순간에 화면을 누르면 스윙.
 * - 공이 홈까지 걸리는 시간 = 18.44m ÷ 구속(km/h → m/s). 148km/h면 약 0.45초.
 * - 판정(누른 때 − 공 도착): ±0.025초 홈런, ±0.06초 안타, ±0.14초 파울, 그 밖은 헛스윙. 안 치면 루킹 스트라이크.
 * - 스트라이크 3개면 끝. 파울은 2스트라이크까지만 스트라이크로 셈. 구종 7개(커브 104 ~ 직구 최대 160km/h)를 섞어 던짐. 안타를 칠수록 직구가 많아지고 빨라짐.
 * - 타자 그림: 아바타 설정에서 고른 그림(localStorage 'qrun-avatar-png', 아바타/js/app.js가 저장).
 *   없으면 10개 구단 유니폼 중 하나를 무작위로 고른 기본 타자(assets/minigame/batter-구단.png).
 * - 이번주 최고 기록은 이 브라우저에만 저장('mg-best-월요일날짜'). 서버 없음. */
(function(){
  if(typeof playbook!=='function')return;
  const TEAMS10=['lg','doosan','kia','lotte','samsung','ssg','nc','kt','kiwoom','hanwha'];
  const DIST=18.44, W_MIN=0.7, W_MAX=1.6; // 투수판~홈 거리(m), 와인드업 시간(초)
  const kst=()=>new Date(Date.now()+9*36e5);
  function weekKey(){const d=kst();d.setUTCDate(d.getUTCDate()-((d.getUTCDay()+6)%7));return d.toISOString().slice(0,10)} // 이번주 월요일(한국 날짜)
  const bestKey=()=>'mg-best-'+weekKey();
  const getBest=()=>{try{return +localStorage.getItem(bestKey())||0}catch(e){return 0}};
  const setBest=n=>{try{localStorage.setItem(bestKey(),n)}catch(e){}};
  function avatarSrc(){
    try{const s=localStorage.getItem('qrun-avatar-png');if(s&&s.startsWith('data:image/png'))return{src:s,mine:true}}catch(e){}
    const t=TEAMS10[Math.floor(Math.random()*TEAMS10.length)]; // 플레이북을 열 때마다 10개 구단 중 하나
    return{src:'assets/minigame/batter-'+t+'.png',mine:false};
  }

  const orig=playbook;
  playbook=function(sec){orig.apply(this,arguments);if(!sec)try{mount()}catch(e){console.warn('minigame',e)}}; // 첫 화면(구장 그림 있는 곳)에서만

  function mount(){
    const at=[...document.querySelectorAll('#view h2')].find(h=>h.textContent.trim().startsWith('볼만한 자료'));
    if(!at||document.getElementById('mg'))return;
    const av=avatarSrc();
    at.insertAdjacentHTML('beforebegin',`<h2>이번주 미니게임 <span class="muted">타이밍 타격</span></h2>
      <div class="card mg" id="mg"><div class="mg-stage"><canvas class="mg-cv" aria-label="타이밍 타격 게임. 공이 네모 칸에 들어올 때 누르기"></canvas><button type="button" class="mg-go">게임 시작</button></div>
      <div class="mg-bar"><span class="muted" id="mg-best">이번주 최고 ${getBest()}안타</span><a class="mg-av" href="#/more/avatar">${av.mine?'아바타 바꾸기':'내 아바타로 치기'} ›</a></div></div>`);
    start(document.querySelector('#mg canvas'),document.querySelector('#mg .mg-go'),av.src);
  }

  function start(cv,btn,src){
    const ctx=cv.getContext('2d'),dpr=Math.min(window.devicePixelRatio||1,3);
    const H=170;let Wd=0;
    const img=new Image();img.onload=()=>draw(performance.now());img.src=src;
    const S={mode:'idle',hits:0,hr:0,strikes:0,kmh:125,flight:0,release:0,swingAt:-1,msg:null,msgAt:0,raf:0};
    function size(){Wd=cv.clientWidth||330;cv.width=Wd*dpr;cv.height=H*dpr;cv.style.height=H+'px';ctx.setTransform(dpr,0,0,dpr,0,0);ctx.imageSmoothingEnabled=false}
    size();
    // 화면 배치: 타자(왼쪽), 스트라이크 존(타자 오른쪽), 마운드(오른쪽 위)
    const L=()=>{const bx=Math.round(Wd*0.16),by=H-146;return{bx,by,hx:bx+81,hy:by+94,zx:bx+104,zy:by+70,zs:44,mx:Math.round(Wd*0.78),my:40}};

    // 구종별 구속(km/h): KBO 평균을 참고한 범위. w = 처음 나올 비중. 안타를 칠수록 직구 비중과 직구 구속이 올라감.
    const PITCHES=[
      {n:'직구',lo:138,hi:152,w:40},{n:'투심',lo:136,hi:148,w:10},{n:'커터',lo:132,hi:144,w:8},
      {n:'슬라이더',lo:126,hi:140,w:16},{n:'포크',lo:124,hi:137,w:9},{n:'체인지업',lo:120,hi:134,w:9},{n:'커브',lo:104,hi:124,w:8}];
    function pickPitch(){
      const up=Math.min(S.hits,10),ws=PITCHES.map((p,i)=>i===0?p.w+up*3:p.w);
      let r=Math.random()*ws.reduce((a,b)=>a+b,0),i=0;while((r-=ws[i])>0)i++;
      const p=PITCHES[i],add=i===0?Math.min(8,S.hits):0; // 직구는 안타 1개마다 +1km/h (최대 160)
      return{n:p.n,kmh:Math.min(160,Math.round(p.lo+add+Math.random()*(p.hi-p.lo)))};
    }
    function newPitch(now){
      const pc=pickPitch();S.kind=pc.n;S.kmh=pc.kmh;
      S.flight=DIST/(S.kmh/3.6);
      S.release=now+(W_MIN+Math.random()*(W_MAX-W_MIN))*1000;
      S.swingAt=-1;S.judged=false;S.fly=0;S.mode='pitch';
    }
    function say(text,sub,good,now){S.msg={text,sub,good};S.msgAt=now}
    function strike(now,text,sub){
      S.strikes++;
      if(S.strikes>=3){S.mode='over';btn.textContent='다시 하기';btn.hidden=false;if(S.hits>getBest())setBest(S.hits);const b=document.getElementById('mg-best');if(b)b.textContent=`이번주 최고 ${getBest()}안타`;say('삼진 아웃',`${S.hits}안타${S.hr?` (홈런 ${S.hr})`:''} · ${sub}`,false,now)}
      else{say(text,sub,false,now);S.mode='wait';S.next=now+900}
    }
    function judge(now){
      if(S.judged)return;S.judged=true;
      const arrive=S.release+S.flight*1000;
      if(S.swingAt<0){strike(now,'스트라이크','루킹');return}
      const dt=(S.swingAt-arrive)/1000,a=Math.abs(dt),sub=`${a.toFixed(3)}초 ${dt<0?'빠름':'늦음'}`;
      if(S.swingAt<S.release){strike(now,'헛스윙','공 던지기 전 스윙');return}
      if(a<=0.06)S.fly=now; // 맞은 공은 오른쪽 위로 날아감
      if(a<=0.025){S.hits++;S.hr++;say('PERFECT 홈런',sub,true,now);S.mode='wait';S.next=now+1100}
      else if(a<=0.06){S.hits++;say('안타',sub,true,now);S.mode='wait';S.next=now+900}
      else if(a<=0.14){if(S.strikes<2)S.strikes++;say('파울',sub,false,now);S.mode='wait';S.next=now+900}
      else strike(now,'헛스윙',sub);
    }
    function tap(e){
      const now=e&&e.timeStamp>1e3&&Math.abs(e.timeStamp-performance.now())<1e3?e.timeStamp:performance.now();
      if(S.mode==='idle'||S.mode==='over')return; // 시작·다시 하기는 가운데 버튼으로만 (스크롤하다 눌러도 시작 안 되게)
      if(S.mode==='pitch'&&S.swingAt<0){S.swingAt=now;if(now<S.release)judge(now)}
    }
    cv.addEventListener('pointerdown',e=>{if(S.mode==='idle'||S.mode==='over')return;e.preventDefault();tap(e)});
    btn.addEventListener('click',()=>{S.hits=0;S.hr=0;S.strikes=0;S.msg=null;btn.hidden=true;newPitch(performance.now());loop()});

    function loop(){cancelAnimationFrame(S.raf);const f=now=>{if(!cv.isConnected)return;
      if(cv.clientWidth&&cv.clientWidth!==Wd)size();
      const arrive=S.release+S.flight*1000;
      if(S.mode==='pitch'){if(S.swingAt>=0&&now>=Math.max(S.swingAt,S.release)+40)judge(now);else if(now>arrive+150)judge(now)}
      if(S.mode==='wait'&&now>=S.next)newPitch(now);
      draw(now);if(S.mode!=='idle'&&S.mode!=='over'||now-S.msgAt<600)S.raf=requestAnimationFrame(f)};S.raf=requestAnimationFrame(f)}

    function txt(t,x,y,{size=12,w=600,c='#fff',al='left',sh=true}={}){ctx.font=`${w} ${size}px "Pretendard Variable",Pretendard,sans-serif`;ctx.textAlign=al;ctx.textBaseline='alphabetic';if(sh){ctx.fillStyle='rgba(0,0,0,.35)';ctx.fillText(t,x,y+1)}ctx.fillStyle=c;ctx.fillText(t,x,y)}
    // 야구공: 흰 공 + 양쪽 빨간 실밥 곡선(회전 없음). 작을 때는 실밥만 간단히
    function ball(x,y,r){
      ctx.fillStyle='#fbfaf5';ctx.beginPath();ctx.arc(x,y,r,0,7);ctx.fill();
      if(r>=2.5){ctx.save();ctx.beginPath();ctx.arc(x,y,r,0,7);ctx.clip();ctx.strokeStyle='#d6312b';
        for(const d of[-1,1]){const cx=x+d*r*1.5,rr=r*1.08,a0=d<0?0:Math.PI;
          ctx.lineWidth=Math.max(.7,r*.08);ctx.beginPath();ctx.arc(cx,y,rr,a0-0.75,a0+0.75);ctx.stroke();
          if(r>=4){ctx.lineWidth=Math.max(.6,r*.06);for(const k of[-1.5,-.5,.5,1.5]){const t=a0+k*0.3,ux=Math.cos(t),uy=Math.sin(t),L=r*.13;
            ctx.beginPath();ctx.moveTo(cx+ux*(rr-L),y+uy*(rr-L));ctx.lineTo(cx+ux*(rr+L),y+uy*(rr+L));ctx.stroke()}}}
        ctx.restore()}
      ctx.strokeStyle='rgba(0,0,0,.25)';ctx.lineWidth=.8;ctx.beginPath();ctx.arc(x,y,r,0,7);ctx.stroke();
    }
    // 픽셀로 대충 그린 졸라맨 투수(7×9칸, 1칸=2px). 0 = 서 있기, 1 = 와인드업(팔 위로), 2 = 던진 직후(팔 앞으로)
    const STICK=[
      ['..###..','..###..','...#...','.#####.','#..#..#','...#...','..#.#..','.#...#.','#.....#'],
      ['#.###..','#.###..','.#.#...','..####.','...#..#','...#...','..#.#..','.#...#.','#.....#'],
      ['..###..','..###..','...#...','####...','...##..','...#.#.','..#.#..','.#...#.','#.....#']];
    function pitcher(x,y,c,pose){
      ctx.fillStyle=c;const ox=Math.round(x-7),oy=Math.round(y-10);
      STICK[pose].forEach((row,j)=>{for(let i=0;i<7;i++)if(row[i]==='#')ctx.fillRect(ox+i*2,oy+j*2,2,2)});
    }
    function draw(now){
      const l=L();ctx.clearRect(0,0,Wd,H);
      ctx.fillStyle='#4a8a59';ctx.fillRect(0,0,Wd,H*0.55);ctx.fillStyle='#c49766';ctx.fillRect(0,H*0.55,Wd,H*0.45);
      ctx.fillStyle='rgba(255,255,255,.06)';for(let x=0;x<Wd;x+=36)ctx.fillRect(x,0,18,H*0.55); // 잔디 줄무늬
      ctx.fillStyle='#c49766';ctx.beginPath();ctx.ellipse(l.mx,l.my+8,22,6,0,0,7);ctx.fill();
      // 투수(졸라맨): 와인드업 중에는 팔을 들고 깜빡임, 던진 직후에는 팔을 앞으로
      const winding=S.mode==='pitch'&&now<S.release;
      pitcher(l.mx,l.my,winding?(Math.floor(now/120)%2?'#ffd54a':'#f4f4f4'):'#f4f4f4',winding?1:(S.mode==='pitch'&&now-S.release<350?2:0));
      // 스트라이크 존
      ctx.strokeStyle='rgba(255,255,255,.9)';ctx.lineWidth=2;ctx.strokeRect(l.zx,l.zy,l.zs,l.zs);
      // 타자
      // 아바타 그림: 26x36칸(24x34 + 둘레 여백)을 4배로. 예전에 저장된 48x72 그림이면 2배로
      const old=img.naturalHeight===72,hand=old?{x:l.hx,y:l.hy}:{x:l.bx+86,y:l.by+112};
      if(img.complete&&img.naturalWidth){if(old)ctx.drawImage(img,l.bx,l.by,96,144);else ctx.drawImage(img,l.bx-4,l.by,104,144)}
      // 배트: 오른손에서. 스윙하면 160ms 동안 돌아감
      let ang=-1.0;const sw=S.swingAt>=0?now-S.swingAt:-1;
      if(sw>=0&&sw<160)ang=-1.0+(sw/160)*2.2;else if(sw>=160&&sw<420)ang=1.2-((sw-160)/260)*2.2;
      ctx.save();ctx.translate(hand.x,hand.y);ctx.rotate(ang);ctx.fillStyle='#6b3d12';ctx.fillRect(-2,-5,60,10);ctx.fillStyle='#c7843f';ctx.fillRect(0,-3,56,6);ctx.fillRect(40,-4,16,8);ctx.restore();
      // 공
      if(S.mode==='pitch'&&now>=S.release){
        const t=(now-S.release)/(S.flight*1000);
        if(t<=1.25){const e=t*t*0.35+t*0.65,cx=l.zx+l.zs/2,cy=l.zy+l.zs/2,x=l.mx+(cx-l.mx)*e,y=l.my+(cy-l.my)*e,r=2+5*Math.min(t,1.2);
          ball(x,y,r)}
      }
      if(S.fly&&S.mode==='wait'){const t=(now-S.fly)/700;if(t<1){const x=l.zx+l.zs/2+(Wd-l.zx)*t,y=l.zy+l.zs/2-(l.zy+30)*Math.sin(t*1.6),r=Math.max(1.5,6-4*t);
        ball(x,y,r)}}
      // 위 글자: 구속·시간 / 안타·스트라이크
      if(S.mode!=='idle'){txt(`${S.kind} ${S.kmh}km/h · 홈까지 ${S.flight.toFixed(2)}초`,10,20);txt(`${S.hits}안타  `+'●'.repeat(Math.min(S.strikes,3))+'○'.repeat(Math.max(0,3-S.strikes)),Wd-10,20,{al:'right'})}
      if(S.msg&&S.mode==='wait'){txt(S.msg.text,Wd-12,H*0.47,{size:20,w:800,c:S.msg.good?'#ffe082':'#fff',al:'right'});txt(S.msg.sub,Wd-12,H*0.47+18,{size:11.5,al:'right'})}
      if(S.mode==='idle'||S.mode==='over'){ctx.fillStyle='rgba(0,0,0,.45)';ctx.fillRect(0,0,Wd,H);
        if(S.mode==='idle'){txt('공이 네모 칸에 들어올 때 화면 누르기',Wd/2,H/2-30,{size:14,w:700,al:'center'});txt('스트라이크 3개면 끝',Wd/2,H/2-11,{size:12,al:'center'})}
        else{txt(S.msg.text,Wd/2,H/2-28,{size:20,w:800,al:'center'});txt(S.msg.sub,Wd/2,H/2-9,{size:12,al:'center'})}}
    }
    draw(performance.now());
    if(document.fonts&&document.fonts.ready)document.fonts.ready.then(()=>{if(S.mode==='idle'||S.mode==='over')draw(performance.now())});
  }
  if(document.getElementById('view')&&/^#\/playbook\/?$/.test(location.hash))try{mount()}catch(e){}
})();
