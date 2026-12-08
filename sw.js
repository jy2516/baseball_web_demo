/* [APP-01] 홈 화면 앱용 서비스 워커.
   안드로이드 크롬이 '앱 설치' 안내를 띄우려면 fetch 처리기가 있어야 해요.
   기록이 늘 최신이어야 해서 아무것도 저장(캐시)하지 않고, 받은 요청을 그대로 인터넷으로 보내요.
   인터넷이 끊겼을 때만 짧은 안내 화면을 보여줘요. */
self.addEventListener('install',()=>self.skipWaiting());
self.addEventListener('activate',e=>e.waitUntil(self.clients.claim()));
self.addEventListener('fetch',e=>{
  if(e.request.mode!=='navigate')return; // 페이지 이동만 다루고, 데이터·이미지는 브라우저가 평소대로 받아요
  e.respondWith(fetch(e.request).catch(()=>new Response(
    '<!doctype html><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Qrun</title><body style="font-family:sans-serif;background:#F7F5EF;color:#12224A;text-align:center;padding:30vh 24px 0"><b>인터넷에 연결되어 있지 않아요</b><p style="color:#666">연결되면 다시 열어 주세요.</p>',
    {headers:{'Content-Type':'text/html; charset=utf-8'}})));
});
