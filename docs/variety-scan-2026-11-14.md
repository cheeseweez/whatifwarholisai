# Variety scan, Nov 8–14, 2026
*YouTube Data API, top 50 videos by views per day, 7 days. Feeds: #mukbang (Global, US, Korea region codes) and 먹방 (Korean language). 647 unique videos, about 2,800 quota units of the 10,000 daily free quota. Scripts and raw data: session scratchpad (not saved).*

## Findings
1. **Region codes don't separate feeds.** Global, US and Korea under #mukbang returned almost the same videos. YouTube's region code limits results to videos viewable in a country, not popular there. A Korean-language 먹방 search found 276 of 341 videos the #mukbang search never saw. Use two feeds: #mukbang and 먹방.
2. **Food hashtags are too sparse to rank a day.** Over 7 days, the most-used specific food hashtag (#buldak) appeared on 11 videos. Per day that's 1–3 videos. Generic tags (#asmr, #shorts, #food) dominate.
3. **Counting videos repeats.** By number of videos, Ramen was #1 almost every day. That ranking alone would make the series mostly ramen in new colorways.
4. **Ranking by views varies.** The daily #1 by views in the #mukbang feed was a different food 7 days out of 7: fried chicken, sour fruit gummies, snacks, rainbow desserts, seblak, a viral short, noodle soup (mie kuah). But it reflects one viral video, not what everyone ate.
5. **Keyword matching makes mistakes.** "malah" (Indonesian) matched "mala", sour fruit gummies counted as fruit, 짜계치 counted as dessert. Claude should read each title and name the food.
6. **The feed is global.** Many top #mukbang videos are Indonesian. The Korean feed is more traditional: ramen, pork belly, kimchi, seafood, tteokbokki, jjajangmyeon.

## Top 10 foods, 7 days (title, tags and hashtags)
| # | #mukbang by views | #mukbang by videos | 먹방 by views | 먹방 by videos |
|---|---|---|---|---|
| 1 | Buldak 10.8M | Ramen 28 | Ramen 9.8M | Ramen 47 |
| 2 | Ramen 9.6M | Cake/dessert 26 | Pork belly/BBQ 7.6M | Cake/dessert 37 |
| 3 | Cake/dessert 8.9M | Fried chicken 24 | Buldak 6.9M | Seafood 35 |
| 4 | Ice cream 7.4M | Buldak 21 | Cheese 6.7M | Kimchi 32 |
| 5 | Mala/hot pot* 6.9M | Ice cream 20 | Cake/dessert 6.6M | Pork belly/BBQ 30 |
| 6 | Fried chicken 6.7M | Chocolate 17 | Kimchi 5.9M | Buldak 30 |
| 7 | Candy/jelly 6.3M | Candy/jelly 15 | Seafood 5.6M | Fried chicken 28 |
| 8 | Corn dog 6.3M | Seafood 15 | Fried chicken 5.3M | Cheese 24 |
| 9 | Chocolate 6.2M | Curry 15 | Tteokbokki 4.5M | Tteokbokki 23 |
| 10 | Fruit 5.3M | Fruit 12 | Jjajangmyeon 4.0M | Sushi/sashimi 17 |

*Inflated by the "malah" mismatch; the top video was seblak.
