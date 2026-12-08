UA_M='Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.0 Mobile/15E148 Safari/604.1'
curl -sL -A "$UA_M" -o /tmp/a.html https://www.koreabaseball.com/MediaNews/News/BreakingNews/List.aspx
echo "== redirect context"; grep -n -B8 -A3 'm.koreabaseball.com"' /tmp/a.html | head -40
echo "== list area"; grep -n -i 'bdSe\|boardList\|tbody\|txt-tit\|ajax\|\.aspx/' /tmp/a.html | head -30
curl -sL -A "$UA_M" -o /tmp/m.html https://m.koreabaseball.com/
echo "== m hrefs"; grep -oE 'href="[^"#]*"' /tmp/m.html | sort -u | head -80
for u in /News/BreakingNews/List.aspx /News/News/List.aspx /News/BreakingNews.aspx /News/Interview/List.aspx /News/Press/Press.aspx; do curl -sL -A "$UA_M" -o /tmp/x.html -w "$u %{http_code} %{url_effective}\n" "https://m.koreabaseball.com$u"; grep -o '<title>[^<]*' /tmp/x.html|head -1; grep -oE 'href="[^"]*View[^"]*"' /tmp/x.html | head -3; done
