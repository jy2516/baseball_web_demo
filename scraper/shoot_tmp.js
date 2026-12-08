// 임시: 관심 선수 여러 명 홈 캡처
const {chromium}=require('playwright');
(async()=>{const b=await chromium.launch();
const ctx=await b.newContext({viewport:{width:390,height:844},deviceScaleFactor:3,isMobile:true,hasTouch:true});
await ctx.addInitScript(()=>localStorage.setItem('fav',JSON.stringify({teams:['doosan','lg'],players:['76232','69102','61101','54400']})));
const p=await ctx.newPage();
require('fs').mkdirSync('shots',{recursive:true});
await p.goto('https://qrunkbo.com/#/home',{waitUntil:'networkidle'});await p.waitForTimeout(3500);
await p.screenshot({path:'shots/1_home.png'});
await p.screenshot({path:'shots/1_home_full.png',fullPage:true});
await b.close()})();
