npm i playwright@1 >/dev/null 2>&1 && npx playwright install --with-deps chromium >/dev/null 2>&1
(fc-list | grep -qi noto) || sudo apt-get install -y fonts-noto-cjk >/dev/null 2>&1
cat > /tmp/s.js <<'J'
const {chromium,devices}=require('playwright');(async()=>{const b=await chromium.launch();
const m=await b.newContext({...devices['iPhone 13']});const p=await m.newPage();
for(const [n,u] of [['m_bn','https://m.koreabaseball.com/News/BreakingNews/List.aspx'],['w_bn_on_phone','https://www.koreabaseball.com/MediaNews/News/BreakingNews/List.aspx']]){await p.goto(u,{waitUntil:'networkidle'}).catch(e=>console.log(e.message));await p.waitForTimeout(2500);console.log(n,'->',p.url());await p.screenshot({path:'probe_'+n+'.png'})}
const d=await b.newContext({viewport:{width:1280,height:900}});const q=await d.newPage();await q.goto('https://m.koreabaseball.com/News/BreakingNews/List.aspx',{waitUntil:'networkidle'});await q.waitForTimeout(2500);console.log('desktop m ->',q.url());
await b.close()})();
J
cp /tmp/s.js ./s_tmp.js; node s_tmp.js
