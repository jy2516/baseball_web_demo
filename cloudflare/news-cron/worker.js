// 예약 실행기 (Cloudflare Workers 예약 기능): 주요 뉴스 [HOME-08] · KBO 기록 수집 · 구장 날씨 [GAME-04]
// GitHub 자체 예약(schedule)은 서버가 바쁘면 몇 시간씩 늦거나 건너뛰어요 (새벽 4시 기록 수집이 13시간 늦게 돈 적도 있음).
// 그래서 Cloudflare가 정해진 시각에 GitHub Actions의 실행 버튼(workflow_dispatch)을 대신 눌러요.
// 실제 수집·저장은 지금처럼 GitHub Actions가 해요.
//
// 필요한 비밀값(Cloudflare › 이 Worker › Settings › Variables and Secrets):
//   GITHUB_TOKEN : GitHub 세분화 토큰(fine-grained). 저장소 jy2516/baseball_web_demo 하나만, 권한은 Actions: Read and write 하나만.
//   ⚠ 토큰 만료일: 2027-11-08. 만료되면 뉴스·날씨·수집 실행 요청이 모두 실패하고 GitHub 실패 메일도 오지 않음 → 2027년 10월 중에 새 토큰으로 교체하기 (scripts/check_fresh.py가 만료 3주 전부터 실패 메일로 알려 줌. 교체하면 거기 날짜도 바꾸기)
// 예약 시간(Settings › Triggers › Cron Triggers, UTC 기준) — wrangler.toml에도 같은 값. 무료 요금제는 계정 전체 5개까지라 2개만 써요:
//   0 * * * *    매시 정각 → 뉴스(한국 8~23시), KBO 기록 수집(한국 4시)
//   50 * * * *   매시 50분 → 구장 날씨 (아래 wxHour 시각에만)

const REPO = 'jy2516/baseball_web_demo';

async function dispatch(env, workflow) {
  const r = await fetch(`https://api.github.com/repos/${REPO}/actions/workflows/${workflow}/dispatches`, {
    method: 'POST',
    headers: {
      'Authorization': `Bearer ${env.GITHUB_TOKEN}`,
      'Accept': 'application/vnd.github+json',
      'X-GitHub-Api-Version': '2022-11-28',
      'User-Agent': 'qrun-cron',
    },
    body: JSON.stringify({ ref: 'main' }),
  });
  // 성공하면 200 또는 204. 실패하면 Worker 로그(Observability)에 남기고 예약 실행을 '실패'로 표시해요.
  if (!r.ok) throw new Error(`${workflow} 실행 요청 실패 ${r.status}: ${await r.text()}`);
  console.log(`${workflow} 실행 요청 성공`, r.status);
}

// 한국 시간 (시, 월)
function kst(ms) {
  const d = new Date(ms + 9 * 3600e3);
  return { h: d.getUTCHours(), mon: d.getUTCMonth() + 1 };
}

// 구장 날씨: 기상청 초단기실황(40분쯤)·초단기예보(45분쯤) 공개 뒤인 50분에.
//   시즌 중(3~10월) 한국 10~23시는 매시간, 그 밖의 시간과 비시즌은 단기예보가 새로 나오는 02·05·08·11·14·17·20·23시
const WX_3H = [2, 5, 8, 11, 14, 17, 20, 23];
const wxHour = ({ h, mon }) => (mon >= 3 && mon <= 10 && h >= 10) || WX_3H.includes(h);

export default {
  async scheduled(controller, env, ctx) {
    const t = kst(controller.scheduledTime);
    const jobs = [];
    if (controller.cron === '50 * * * *') {
      if (wxHour(t)) jobs.push('weather.yml');
    } else {
      if (t.h >= 8) jobs.push('news.yml');        // 한국 8시~23시
      if (t.h === 4) jobs.push('collect.yml');    // 한국 새벽 4시: 전날 밤 경기까지 끝난 뒤 하루 1번
    }
    const res = await Promise.allSettled(jobs.map(w => dispatch(env, w)));
    const bad = res.filter(r => r.status === 'rejected');
    if (bad.length) throw new Error(bad.map(r => r.reason.message).join(' / '));
  },
  // 주소로 들어오는 요청은 받지 않아요(아무나 실행시켜 네이버·KBO·기상청 한도를 쓰지 못하게).
  async fetch() {
    return new Response('Not found', { status: 404 });
  },
};
