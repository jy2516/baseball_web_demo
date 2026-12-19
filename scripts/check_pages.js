// [UX-11] 화면 점검: 사이트 안 링크를 실제 브라우저(휴대폰 크기)로 하나씩 열어 막다른 길을 찾아요.
// 실패로 치는 것: 빈 화면 · 스크립트 오류 · 화면에 undefined/NaN · 사이트 안 링크가 '찾는 화면 없음'으로 감 · 맨 위 배지 '불러오기 실패'
// 그리고 없는 주소는 반드시 '찾는 화면 없음'이 떠야 해요.
// 쓰는 법: node scripts/check_pages.js [사이트 폴더, 기본은 저장소 맨 위]   (playwright 필요)
// 선수 화면은 수천 개라 모양(주소 틀)마다 몇 개씩만 열어요. 매일 데이터 수집 뒤 GitHub Actions(.github/workflows/pages-check.yml)가 돌려요.
const http = require('http'), fs = require('fs'), path = require('path');
const { chromium } = require('playwright');

const ROOT = path.resolve(process.argv[2] || path.join(__dirname, '..'));
const PER_SHAPE = 4;      // 주소 틀 하나에 열어 볼 화면 수 (예: #/records/player/:id 4개)
const MAX_PAGES = 260;    // 한 번에 여는 화면 수 상한 (시간 제한)
const LOST = '찾는 화면 없음';
const BAD_URLS = ['#/nope', '#/records/abc', '#/records/team/zzz', '#/playbook/zzz', '#/more/zzz', 'no-such-file.html'];

const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.svg': 'image/svg+xml', '.png': 'image/png', '.md': 'text/markdown', '.ico': 'image/x-icon', '.webmanifest': 'application/manifest+json' };
function serve() { // GitHub Pages처럼: 없는 파일은 404.html
  return new Promise(ok => {
    const srv = http.createServer((req, res) => {
      let p = decodeURIComponent(req.url.split('?')[0]); if (p.endsWith('/')) p += 'index.html';
      const f = path.join(ROOT, p);
      if (!f.startsWith(ROOT) || !fs.existsSync(f) || fs.statSync(f).isDirectory()) {
        const nf = path.join(ROOT, '404.html');
        res.writeHead(404, { 'content-type': 'text/html; charset=utf-8' });
        return res.end(fs.existsSync(nf) ? fs.readFileSync(nf) : 'not found');
      }
      res.writeHead(200, { 'content-type': (TYPES[path.extname(f)] || 'application/octet-stream') + '; charset=utf-8' });
      fs.createReadStream(f).pipe(res);
    }).listen(0, () => ok(srv));
  });
}
// 주소 틀: 선수 id·연도 같은 숫자, 구단 코드는 하나로 묶어요
const shape = h => h.replace(/\/\d+/g, '/:n').replace(/(#\/records\/(team|rank|qual)\/)[^/]+/, '$1:x').replace(/(#\/games\/team\/)[^/]+/, '$1:x').replace(/(#\/playbook\/[^/]+\/)[^/]+/, '$1:x');

(async () => {
  const srv = await serve(), base = `http://localhost:${srv.address().port}/`;
  const browser = await chromium.launch();
  const ctx = await browser.newContext({ viewport: { width: 390, height: 844 } });
  const fails = [], seen = new Set(), perShape = {};
  const queue = ['#/home', '#/games', '#/records', '#/playbook', '#/more'];
  async function open(u) {
    const p = await ctx.newPage(), errs = [];
    p.on('pageerror', e => errs.push(e.message));
    await p.goto(base + u, { waitUntil: 'networkidle', timeout: 30000 }).catch(e => errs.push('열기 실패 ' + e.message));
    await p.waitForTimeout(400);
    const r = await p.evaluate(() => {
      const v = document.getElementById('view');
      return {
        hash: location.hash, iframe: !!v?.querySelector('iframe'), title: document.getElementById('title')?.textContent || '',
        text: v ? v.innerText : '', badge: document.querySelector('.badge')?.textContent || '',
        links: v ? [...v.querySelectorAll('a[href^="#/"]')].map(a => a.getAttribute('href')) : [],
      };
    }).catch(e => ({ err: e.message, text: '', links: [] }));
    await p.close();
    return { ...r, errs };
  }
  // 1) 사이트 안 링크 따라가기
  while (queue.length && seen.size < MAX_PAGES) {
    const u = queue.shift(); if (seen.has(u)) continue;
    const sh = shape(u); if ((perShape[sh] = (perShape[sh] || 0) + 1) > PER_SHAPE) continue;
    seen.add(u);
    const r = await open(u), why = [];
    if (r.err) why.push('화면을 읽지 못함: ' + r.err);
    if (r.errs.length) why.push('스크립트 오류: ' + r.errs.join(' / '));
    if (!r.text.trim() && !r.iframe) why.push('빈 화면'); // 아바타 설정처럼 iframe만 있는 화면은 글자가 없어도 정상
    if (/\bundefined\b|\bNaN\b/.test(r.text)) why.push('화면에 undefined/NaN: ' + (r.text.match(/.{0,30}(undefined|NaN).{0,30}/) || [''])[0].replace(/\n/g, ' '));
    if (r.title === LOST) why.push("사이트 안 링크인데 '찾는 화면 없음'");
    if (r.badge.includes('불러오기 실패')) why.push("맨 위 배지 '불러오기 실패'");
    if (why.length) fails.push([u, why]);
    for (const l of r.links || []) if (!seen.has(l)) queue.push(l);
  }
  // 2) 없는 주소는 '찾는 화면 없음'이어야 함
  for (const u of BAD_URLS) {
    const r = await open(u);
    if (r.title !== LOST) fails.push([u, [`없는 주소인데 '${LOST}'이 아님 (제목: ${r.title || '없음'})`]]);
    if (r.errs.length) fails.push([u, ['스크립트 오류: ' + r.errs.join(' / ')]]);
  }
  await browser.close(); srv.close();
  console.log(`화면 ${seen.size}개 + 없는 주소 ${BAD_URLS.length}개 점검, 주소 틀 ${Object.keys(perShape).length}개`);
  if (fails.length) {
    console.log(`\n문제 ${fails.length}곳:`);
    for (const [u, why] of fails) console.log(`- ${u}\n    ${why.join('\n    ')}`);
    process.exit(1);
  }
  console.log('문제 없음');
})();
