/* 아주 단순한 SVG 선/막대 그래프 (외부 라이브러리 없음) */
function lineChart(points,{invert=false,min,max,fmt=v=>v,bar=false}={}){
  const W=points.length>5?320*(points.length-1)/4:320,H=130,P={l:20,r:20,t:18,b:22};
  if(!points.length) return '<p class="muted">기록 없음</p>';
  const vals=points.map(p=>p.v);
  let lo=min??Math.min(...vals), hi=max??Math.max(...vals);
  if(lo===hi){lo-=1;hi+=1}
  const pad=(hi-lo)*.15; if(min===undefined) lo-=pad; if(max===undefined) hi+=pad;
  const n=points.length, xs=i=>P.l+(n===1?(W-P.l-P.r)/2:i*(W-P.l-P.r)/(n-1));
  const ys=v=>{const t=(v-lo)/(hi-lo);return invert?P.t+t*(H-P.t-P.b):H-P.b-t*(H-P.t-P.b)};
  let s=`<svg class="chart" viewBox="0 0 ${W} ${H}">`;
  [lo,(lo+hi)/2,hi].forEach(v=>{const y=ys(v);s+=`<line x1="${P.l}" x2="${W-P.r}" y1="${y}" y2="${y}" stroke="#eee"/>`});
  if(bar){const bw=Math.min(26,(W-P.l-P.r)/n*.6);points.forEach((p,i)=>{const y=ys(p.v),y0=ys(lo);s+=`<rect x="${xs(i)-bw/2}" y="${Math.min(y,y0)}" width="${bw}" height="${Math.abs(y0-y)}" fill="var(--team)" rx="3"/>`})}
  else s+=`<polyline fill="none" stroke="var(--team)" stroke-width="2.5" points="${points.map((p,i)=>xs(i)+','+ys(p.v)).join(' ')}"/>`;
  points.forEach((p,i)=>{const x=xs(i),y=ys(p.v);
    if(!bar) s+=`<circle cx="${x}" cy="${y}" r="3.5" fill="#fff" stroke="var(--team)" stroke-width="2"/>`;
    s+=`<text x="${x}" y="${y-7}" font-size="10" text-anchor="middle" fill="#111">${fmt(p.v)}</text><text x="${x}" y="${H-6}" font-size="10" text-anchor="middle" fill="#666">${p.x}</text>`});
  return s+'</svg>';
}
