// 임시: 아바타 화면 캡처
const {chromium}=require('playwright');
(async()=>{const b=await chromium.launch();
const ctx=await b.newContext({viewport:{width:390,height:844},deviceScaleFactor:3,isMobile:true,hasTouch:true});
const p=await ctx.newPage();
require('fs').mkdirSync('shots',{recursive:true});
await p.goto('https://qrunkbo.com/#/more/avatar',{waitUntil:'networkidle'});await p.waitForTimeout(5000);
await p.screenshot({path:'shots/5_avatar.png'});
await b.close()})();
