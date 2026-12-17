/* 아주 단순한 SVG 선/막대 그래프 (외부 라이브러리 없음)
   compact: 전 시즌을 한 화면에 압축. 숫자는 최고 시즌만, 점을 누르면 그 해 값이 떠요. */
function lineChart(points,{invert=false,min,max,fmt=v=>v,bar=false,compact=false}={}){
  const W=320,H=130,P={l:20,r:20,t:18,b:22};
  if(!points.length) return '<p class="muted">기록 없음</p>';
  const vals=points.map(p=>p.v);
  let lo=min??Math.min(...vals), hi=max??Math.max(...vals);
  if(lo===hi){lo-=1;hi+=1}
  const pad=(hi-lo)*.15; if(min===undefined) lo-=pad; if(max===undefined) hi+=pad;
  const n=points.length, xs=i=>P.l+(n===1?(W-P.l-P.r)/2:i*(W-P.l-P.r)/(n-1));
  const ys=v=>{const t=(v-lo)/(hi-lo);return invert?P.t+t*(H-P.t-P.b):H-P.b-t*(H-P.t-P.b)};
  // compact: 숫자를 붙일 점(최고 시즌, 마지막 시즌)과 연도 눈금 간격
  const best=vals.indexOf(invert?Math.min(...vals):Math.max(...vals));
  const step=Math.max(1,Math.ceil(n/5));
  const showX=i=>!compact||i===0||i===n-1||((n-1-i)%step===0&&i>=step*.6);
  const showV=i=>!compact||i===best;
  let s=`<svg class="chart${compact?' compact':''}" viewBox="0 0 ${W} ${H}">`;
  [lo,(lo+hi)/2,hi].forEach(v=>{const y=ys(v);s+=`<line x1="${P.l}" x2="${W-P.r}" y1="${y}" y2="${y}" stroke="#eee"/>`});
  if(bar){const bw=Math.min(26,(W-P.l-P.r)/n*.6);points.forEach((p,i)=>{const y=ys(p.v),y0=ys(lo);s+=`<rect x="${xs(i)-bw/2}" y="${Math.min(y,y0)}" width="${bw}" height="${Math.abs(y0-y)}" fill="var(--chart,var(--team))" rx="${compact?1.5:3}"/>`})}
  else s+=`<polyline fill="none" stroke="var(--chart,var(--team))" stroke-width="${compact?2:2.5}" points="${points.map((p,i)=>xs(i)+','+ys(p.v)).join(' ')}"/>`;
  points.forEach((p,i)=>{const x=xs(i),y=ys(p.v),key=compact&&i===best;
    if(!bar) s+=`<circle cx="${x}" cy="${y}" r="${compact?(key?3.5:2.2):3.5}" fill="${key?'var(--chart,var(--team))':'#fff'}" stroke="var(--chart,var(--team))" stroke-width="${compact?1.5:2}"/>`;
    // 이웃 점보다 아래에 있으면 숫자를 점 아래에 (선과 겹치지 않게)
    const below=compact&&!bar&&[points[i-1],points[i+1]].some(q=>q&&ys(q.v)<y-2)&&y<H-P.b-16;
    if(showV(i)) s+=`<text class="val" x="${Math.min(W-6,Math.max(6,x))}" y="${below?y+15:y-7}" font-size="11" font-weight="${key?700:400}" text-anchor="${compact&&i===n-1?'end':compact&&i===0?'start':'middle'}" fill="#111">${fmt(p.v)}</text>`;
    if(showX(i)) s+=`<text x="${x}" y="${H-6}" font-size="11" text-anchor="middle" fill="#666">${p.x}</text>`});
  if(compact){ // 점을 누르는 영역(세로 띠)과 말풍선
    const cw=(W-P.l-P.r)/Math.max(1,n-1);
    points.forEach((p,i)=>{s+=`<rect class="hit" x="${xs(i)-cw/2}" y="0" width="${cw}" height="${H}" fill="transparent" data-x="${xs(i)}" data-y="${ys(p.v)}" data-t="${p.x} · ${fmt(p.v)}" onclick="chartTip(this)"/>`});
    s+=`<g class="tip" style="display:none" pointer-events="none"><line y1="${P.t-6}" y2="${H-P.b}" stroke="#999" stroke-dasharray="2 2"/><rect y="0" height="16" rx="8" fill="#111"/><text y="11.5" font-size="11" font-weight="700" fill="#fff" text-anchor="middle"></text></g>`;
  }
  return s+'</svg>';
}
function chartTip(el){
  const svg=el.ownerSVGElement,g=svg.querySelector('.tip'),x=+el.dataset.x;
  if(g.style.display!=='none'&&g.dataset.x===el.dataset.x){g.style.display='none';svg.classList.remove('tipping');return}
  svg.classList.add('tipping'); // 말풍선이 떠 있는 동안 최고 값 숫자는 잠시 숨겨요 (겹치지 않게)
  const t=g.querySelector('text'),r=g.querySelector('rect'),l=g.querySelector('line');
  g.style.display='';g.dataset.x=el.dataset.x;t.textContent=el.dataset.t;
  const w=t.getComputedTextLength()+14,cx=Math.min(320-w/2-2,Math.max(w/2+2,x));
  t.setAttribute('x',cx);r.setAttribute('x',cx-w/2);r.setAttribute('width',w);
  l.setAttribute('x1',x);l.setAttribute('x2',x);
}

/* 홈 순위 레이스: 승패 마진(승−패) 선. R.pts=[{x, rows:[{team,rank,w,l,...}]}] (그날 KBO 공식 순위표)
   고른 구단(sel)만 구단색 + 0선 쪽으로 옅은 면, 나머지는 연한 회색, 5위 팀은 검은 점선. 오른쪽 끝에 고른 구단·5위 값 */
function raceChart(R,sel){
  const W=420,H=170,P={l:28,r:74,t:10,b:22},n=R.pts.length;
  const xs=i=>P.l+i*(W-P.l-P.r)/Math.max(1,n-1);
  const mg=(rows,t)=>{const r=rows.find(r=>r.team===t);return r?r.w-r.l:null};
  const fifth=R.pts.map(p=>{const r=[...p.rows].sort((a,b)=>a.rank-b.rank)[4];return r?r.w-r.l:0});
  const codes=R.pts.at(-1).rows.map(r=>r.team);
  const all=R.pts.flatMap(p=>p.rows.map(r=>r.w-r.l)).concat(0);
  const hi=Math.max(...all)+3,lo=Math.min(...all)-3;
  const ys=v=>P.t+(hi-v)*(H-P.t-P.b)/(hi-lo);
  const line=vals=>vals.map((v,i)=>v==null?'':`${i&&vals[i-1]!=null?'L':'M'}${xs(i).toFixed(1)},${ys(v).toFixed(1)}`).join('');
  let s=`<svg class="rc-chart" viewBox="0 0 ${W} ${H}">`;
  s+=`<line x1="${P.l}" x2="${W-P.r}" y1="${ys(0)}" y2="${ys(0)}" stroke="#bbb"/><text x="${P.l-5}" y="${ys(0)+4}" class="ax" text-anchor="end">0</text>`;
  codes.filter(t=>t!==sel).forEach(t=>{s+=`<path d="${line(R.pts.map(p=>mg(p.rows,t)))}" fill="none" stroke="#e6e6e6" stroke-width="1.2"/>`});
  s+=`<path d="${line(fifth)}" fill="none" stroke="#111" stroke-width="1.2" stroke-dasharray="3 3"/>`;
  const c=team(sel).color,v=R.pts.map(p=>mg(p.rows,sel)),xl=xs(n-1),yl=ys(v.at(-1)??0);
  s+=`<path d="${line(v)}L${xl.toFixed(1)},${ys(0).toFixed(1)}L${xs(0).toFixed(1)},${ys(0).toFixed(1)}Z" fill="${c}" opacity=".08"/>`;
  s+=`<path d="${line(v)}" fill="none" stroke="${c}" stroke-width="${n>40?2.4:3}" stroke-linejoin="round"/><circle cx="${xl}" cy="${yl}" r="4" fill="${c}"/>`;
  let yf=ys(fifth.at(-1));if(Math.abs(yf-yl)<14)yf=yf>=yl?yl+14:yl-14;
  const sg=x=>(x>0?'+':'')+x;
  s+=`<text x="${xl+8}" y="${yl+4}" class="lb" fill="${c}" font-weight="700">${team(sel).name} ${sg(v.at(-1))}</text>`;
  s+=`<text x="${xl+8}" y="${yf+4}" class="lb" fill="#111">5위 ${sg(fifth.at(-1))}</text>`;
  // 아래 눈금: 월말 순위면 달마다, 날짜별이면 각 달 첫 기록 날에 'N월'
  R.pts.forEach((p,i)=>{const m=R.daily?(i===0||p.x.slice(5,7)!==R.pts[i-1].x.slice(5,7))&&`${+p.x.slice(5,7)}월`:p.x;
    if(m)s+=`<text x="${xs(i)}" y="${H-4}" class="ax" text-anchor="middle">${m}</text>`});
  return s+'</svg>';
}
