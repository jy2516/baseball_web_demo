UA_M='Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.0 Mobile/15E148 Safari/604.1'
UA_D='Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120 Safari/537.36'
for u in https://www.koreabaseball.com/MediaNews/News/BreakingNews/List.aspx https://www.koreabaseball.com/MediaNews/News/Interview/List.aspx https://m.koreabaseball.com/ https://m.koreabaseball.com/Kbo/News/List.aspx https://m.koreabaseball.com/News/List.aspx; do
 for ua in "$UA_M" "$UA_D"; do
  echo "== $u [${ua:13:6}]"
  curl -sL -A "$ua" -o /tmp/b.html -w '%{http_code} %{url_effective}\n' "$u"
  grep -o '<title>[^<]*' /tmp/b.html | head -1
  grep -oiE 'href="[^"]*(News|news)[^"]*"' /tmp/b.html | sort -u | head -15
  grep -c 'BreakingNews\|newsList\|news_list' /tmp/b.html
  grep -oE 'location(\.href)?\s*=\s*[^;]{0,120}' /tmp/b.html | head -3
 done
done
