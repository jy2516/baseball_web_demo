/* [MET-01] 지표 목록: 큐런에 나오는 세이버·계산 지표를 모두 여기 한 곳에 적어요.
 *
 * 이 파일을 읽는 곳
 *   - scraper/calc.py    : 소수점 자리(digits)로 반올림, 공식 세부기록에서 옮겨 올 항목(src "kbo")
 *   - scripts/check_data.py : 정상 범위(range)·빠진 값·KBO 공식 값과 계산 값 대조 (이상하면 커밋을 막아요)
 *   - js/app.js          : 선수 화면의 '추가 기록' 칸과 '세부 지표' 표 (layout), 이름·자리수·용어 설명 연결
 *   - js/pct.js          : 리그 백분위 막대의 값
 *   park(구장 지표)는 data/park_factors.json에 저장되고, 플레이북 '구장 분석' 화면이 읽어요 ([PB-09])
 *
 * 규칙
 *   1. 아래 { } 안은 JSON 형식으로만 써요 (큰따옴표, 끝에 쉼표 금지, 주석 금지). 파이썬이 그대로 읽어요.
 *   2. 키 이름: KBO 공식 값은 KBO 표 머리글 그대로 대문자(XR, GPA, GO/AO …),
 *      큐런이 계산한 값은 소문자(kpct, isod …). 한 번 정한 키는 바꾸지 않아요 (저장된 데이터·순위 링크가 키로 연결돼요).
 *   3. 계산은 scraper/calc.py 한 곳에서만 해요. 화면(js)은 저장된 값을 보여 주기만 해요.
 *   4. 지표를 더하려면: 여기에 한 줄 → calc.py에 식 → (필요하면) js/data.js 용어 설명. check_data.py가 빠진 곳을 알려 줘요.
 *
 * 항목 뜻
 *   name 화면 이름 · src "calc"(공식 기록으로 계산) / "kbo"(KBO 공식 세부기록 값 그대로)
 *   formula 식(calc만) · digits 소수점 자리 · unit "%"면 백분율 숫자(14.3 = 14.3%)
 *   years "all"(모든 시즌 계산 가능) / "now"(올해 1군만: 필요한 공식 기록이 올해 것만 있음)
 *         / "recent3"(구장 지표: 최근 3시즌 정규시즌을 합쳐 계산. 구장이 바뀐 해부터만, calc.PARK_SINCE)
 *   range [최소, 최대] 이 밖이면 계산이 잘못된 것으로 봐요 (null = 검사 안 함)
 *   term 용어 설명 (js/data.js PLAYBOOK의 '구역:id')
 */
window.METRICS =
{
 "hitter": {
  "ops":    {"name": "OPS", "src": "calc", "formula": "출루율 + 장타율", "digits": 3, "years": "all", "range": [0, 5], "term": "concept:ops"},
  "iso":    {"name": "ISO", "src": "calc", "formula": "장타율 − 타율", "digits": 3, "years": "all", "range": [0, 3], "term": "concept:iso"},
  "isod":   {"name": "순출루율", "src": "calc", "formula": "출루율 − 타율", "digits": 3, "years": "all", "range": [-1, 1], "term": "saber:isod"},
  "babip":  {"name": "BABIP", "src": "calc", "formula": "(안타 − 홈런) ÷ (타수 − 삼진 − 홈런 + 희생플라이)", "digits": 3, "years": "now", "range": [0, 1], "term": "concept:babip"},
  "kpct":   {"name": "K%", "src": "calc", "formula": "삼진 ÷ 타석 × 100", "digits": 1, "unit": "%", "years": "all", "range": [0, 100], "term": "saber:kpct"},
  "bbpct":  {"name": "BB%", "src": "calc", "formula": "볼넷 ÷ 타석 × 100", "digits": 1, "unit": "%", "years": "all", "range": [0, 100], "term": "saber:bbpct"},
  "bbk":    {"name": "BB/K", "src": "calc", "formula": "볼넷 ÷ 삼진", "digits": 2, "years": "all", "range": [0, 100], "term": "concept:bbk"},
  "tto":    {"name": "TTO%", "src": "calc", "formula": "(홈런 + 볼넷 + 삼진) ÷ 타석 × 100", "digits": 1, "unit": "%", "years": "all", "range": [0, 100], "term": "saber:tto"},
  "sbpct":  {"name": "도루 성공률", "src": "calc", "formula": "도루 ÷ (도루 + 도루 실패) × 100", "digits": 1, "unit": "%", "years": "all", "range": [0, 100], "term": "concept:sbpct"},
  "XR":     {"name": "XR", "src": "kbo", "digits": 1, "years": "now", "range": [-30, 300], "term": "saber:xr"},
  "GPA":    {"name": "GPA", "src": "kbo", "digits": 3, "years": "now", "range": [0, 2], "term": "saber:gpa"},
  "GW RBI": {"name": "결승타", "src": "kbo", "digits": 0, "years": "now", "range": [0, 100]},
  "P/PA":   {"name": "타석당 투구수", "src": "kbo", "digits": 2, "years": "now", "range": [1, 10], "term": "concept:ppa"},
  "GO":     {"name": "땅볼 아웃", "src": "kbo", "digits": 0, "years": "now", "range": [0, 1000]},
  "AO":     {"name": "뜬공 아웃", "src": "kbo", "digits": 0, "years": "now", "range": [0, 1000]},
  "GO/AO":  {"name": "땅볼/뜬공", "src": "kbo", "digits": 2, "years": "now", "range": [0, 100], "term": "concept:goao"}
 },
 "pitcher": {
  "whip":   {"name": "WHIP", "src": "calc", "formula": "(볼넷 + 피안타) ÷ 이닝", "digits": 2, "years": "all", "range": [0, 100], "term": "concept:whip"},
  "k9":     {"name": "K/9", "src": "calc", "formula": "탈삼진 × 9 ÷ 이닝", "digits": 2, "years": "all", "range": [0, 100], "term": "concept:k9"},
  "bb9":    {"name": "BB/9", "src": "calc", "formula": "볼넷 × 9 ÷ 이닝", "digits": 2, "years": "all", "range": [0, 300], "term": "concept:per9"},
  "h9":     {"name": "H/9", "src": "calc", "formula": "피안타 × 9 ÷ 이닝", "digits": 2, "years": "all", "range": [0, 300], "term": "concept:per9"},
  "hr9":    {"name": "HR/9", "src": "calc", "formula": "피홈런 × 9 ÷ 이닝", "digits": 2, "years": "all", "range": [0, 300], "term": "concept:per9"},
  "kbb":    {"name": "K/BB", "src": "calc", "formula": "탈삼진 ÷ 볼넷", "digits": 2, "years": "all", "range": [0, 500], "term": "concept:kbb"},
  "kpct":   {"name": "K%", "src": "calc", "formula": "탈삼진 ÷ 상대 타자 수 × 100", "digits": 1, "unit": "%", "years": "all", "range": [0, 100], "term": "saber:kpct"},
  "bbpct":  {"name": "BB%", "src": "calc", "formula": "볼넷 ÷ 상대 타자 수 × 100", "digits": 1, "unit": "%", "years": "all", "range": [0, 100], "term": "saber:bbpct"},
  "kbbpct": {"name": "K-BB%", "src": "calc", "formula": "K% − BB%", "digits": 1, "unit": "%", "years": "all", "range": [-100, 100], "term": "saber:kbbpct"},
  "lob":    {"name": "LOB%", "src": "calc", "formula": "(피안타 + 볼넷 + 몸에 맞는 공 − 실점) ÷ (피안타 + 볼넷 + 몸에 맞는 공 − 1.4 × 피홈런) × 100", "digits": 1, "unit": "%", "years": "all", "range": null, "term": "saber:lob"},
  "fip":    {"name": "FIP", "src": "calc", "formula": "(13×피홈런 + 3×(볼넷 + 몸에 맞는 공) − 2×탈삼진) ÷ 이닝 + 상수", "digits": 2, "years": "now", "range": [-10, 200], "term": "saber:fip"},
  "obabip": {"name": "피BABIP", "src": "calc", "formula": "(피안타 − 피홈런) ÷ (상대 타자 − 볼넷 − 몸에 맞는 공 − 탈삼진 − 피홈런 − 희생번트)", "digits": 3, "years": "now", "range": [0, 1], "term": "concept:babip"},
  "pip":    {"name": "이닝당 투구수", "src": "calc", "formula": "투구수 ÷ 이닝", "digits": 1, "years": "now", "range": [0, 200]},
  "ppb":    {"name": "타자당 투구수", "src": "calc", "formula": "투구수 ÷ 상대 타자 수", "digits": 1, "years": "now", "range": [1, 15]},
  "qspct":  {"name": "QS 비율", "src": "calc", "formula": "퀄리티스타트 ÷ 선발 경기 × 100", "digits": 0, "unit": "%", "years": "now", "range": [0, 100], "term": "concept:qs"},
  "GS":     {"name": "선발", "src": "kbo", "digits": 0, "years": "now", "range": [0, 60]},
  "SVO":    {"name": "세이브 기회", "src": "kbo", "digits": 0, "years": "now", "range": [0, 100]},
  "GO":     {"name": "땅볼 아웃", "src": "kbo", "digits": 0, "years": "now", "range": [0, 1000]},
  "AO":     {"name": "뜬공 아웃", "src": "kbo", "digits": 0, "years": "now", "range": [0, 1000]},
  "GO/AO":  {"name": "땅볼/뜬공", "src": "kbo", "digits": 2, "years": "now", "range": [0, 100], "term": "concept:goao"}
 },
 "park": {
  "pf_r":   {"name": "득점 파크팩터", "src": "calc", "formula": "(이 구장 경기의 경기당 양 팀 득점) ÷ (이 구장 홈팀의 원정경기 경기당 양 팀 득점) × 100", "digits": 0, "years": "recent3", "range": [50, 200], "term": "saber:pf"}
 },
 "layout": {
  "hitter": {
   "cards": ["XR", "GPA", "GW RBI", "P/PA", "GO/AO", "sbpct"],
   "tabs": [
    {"name": "장타·출루", "keys": ["ops", "iso", "isod", "babip"]},
    {"name": "선구안", "keys": ["kpct", "bbpct", "bbk", "tto"]}
   ]
  },
  "pitcher": {
   "tabs": [
    {"name": "이닝당", "keys": ["whip", "k9", "bb9", "h9", "hr9"]},
    {"name": "타자당", "keys": ["kpct", "bbpct", "kbbpct", "kbb", "lob"]}
   ]
  }
 }
}
;
