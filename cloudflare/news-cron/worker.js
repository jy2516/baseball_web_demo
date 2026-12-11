// [HOME-08] 주요 뉴스 예약 실행기 (Cloudflare Workers 예약 기능)
// GitHub 자체 예약(schedule)은 서버가 바쁘면 몇 시간씩 늦거나 건너뛰어요.
// 그래서 Cloudflare가 매시 정각에 GitHub Actions의 '주요 뉴스 수집'(news.yml) 실행 버튼을 대신 눌러요.
// 실제 뉴스 수집·저장은 지금처럼 GitHub Actions(scraper/news.py)가 해요.
//
// 필요한 비밀값(Cloudflare › 이 Worker › Settings › Variables and Secrets):
//   GITHUB_TOKEN : GitHub 세분화 토큰(fine-grained). 저장소 jy2516/baseball_web_demo 하나만, 권한은 Actions: Read and write 하나만.
// 예약 시간(Settings › Triggers › Cron Triggers, UTC 기준) — wrangler.toml에도 같은 값:
//   0 23 * * *     한국 8시
//   0 0-14 * * *   한국 9시~23시

const REPO = 'jy2516/baseball_web_demo';
const WORKFLOW = 'news.yml';

async function runNews(env) {
  const r = await fetch(`https://api.github.com/repos/${REPO}/actions/workflows/${WORKFLOW}/dispatches`, {
    method: 'POST',
    headers: {
      'Authorization': `Bearer ${env.GITHUB_TOKEN}`,
      'Accept': 'application/vnd.github+json',
      'X-GitHub-Api-Version': '2022-11-28',
      'User-Agent': 'qrun-news-cron',
    },
    body: JSON.stringify({ ref: 'main' }),
  });
  // 성공하면 200 또는 204. 실패하면 Worker 로그(Observability)에 남기고 예약 실행을 '실패'로 표시해요.
  if (!r.ok) throw new Error(`GitHub 실행 요청 실패 ${r.status}: ${await r.text()}`);
  console.log('뉴스 수집 실행 요청 성공', r.status);
}

export default {
  async scheduled(controller, env, ctx) {
    await runNews(env);
  },
  // 주소로 들어오는 요청은 받지 않아요(아무나 실행시켜 네이버 한도를 쓰지 못하게).
  async fetch() {
    return new Response('Not found', { status: 404 });
  },
};
