// 임시: 소개용 캡처 (qrunkbo.com, 모바일)
const {chromium}=require('playwright');
(async()=>{const b=await chromium.launch();
const ctx=await b.newContext({viewport:{width:390,height:844},deviceScaleFactor:3,isMobile:true,hasTouch:true});
await ctx.addInitScript(()=>localStorage.setItem('fav',JSON.stringify({teams:['doosan','lg'],players:['76232','69102','54400']})));
const p=await ctx.newPage();const U='https://qrunkbo.com/';
const go=async(h,w=3500)=>{await p.goto(U+h,{waitUntil:'networkidle'});await p.waitForTimeout(w)};
require('fs').mkdirSync('shots',{recursive:true});
await go('#/home');await p.screenshot({path:'shots/1_home.png'});
await go('#/records/player/76232');await p.screenshot({path:'shots/2_player.png'});
await go('#/records/player/76232/trend');await p.evaluate(()=>window.scrollTo(0,document.querySelector('.sticky-sub').offsetTop-60));await p.waitForTimeout(800);await p.screenshot({path:'shots/2b_trend.png'});
await go('#/records');await p.screenshot({path:'shots/3_search.png'});
await go('#/records/rank/HR/76232');await p.screenshot({path:'shots/3b_rank.png'});
await go('#/records/team/samsung');await p.screenshot({path:'shots/4_team.png'});
await b.close()})();
