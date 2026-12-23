# 下一場

打片名，看它在全台戲院的場次，再依你的位置和時間挑。

**網站：<https://next-show-tw.github.io/next-show/>**

南臺科技大學「使用者介面設計」期末作業。

## 場次怎麼更新

不用手動更新。GitHub 會照時間自己跑 `scripts/update.py`，讀[開眼電影網](https://www.atmovies.com.tw/showtime/)公開的時刻表，整理成 `site/data.json`，再放上網站。

| 台灣時間 | 做什麼 |
|---|---|
| 每天 05:37 | 所有日期重讀一次 |
| 每天 07:11 | 備用，清晨那次沒跑到才讀 |
| 每天 20:17 | 補明天和新公布的日期 |
| 每週三 18:47 | 影城剛公布下一週，多讀一次 |

GitHub 的排程常會晚幾分鐘到幾十分鐘，是正常的。

**想馬上更新：** 上方 Actions →「更新場次並放上網站」→ Run workflow，大約十幾分鐘後網站就是新的。報告前可以先按一次。

**更新失敗時：** 讀不到、被拒絕，或場次突然少很多，程式會停下來，網站留在上一次的資料，不會變空白。

## 檔案

- `site/`：網站本身。`index.html` 是畫面和樣式，`app.js` 是功能，`map.json` 是地圖。
- `site/data.json`：場次，由程式產生，不要手動改。
- `scripts/update.py`：抓場次的程式。
- `scripts/known.json`：人工核對過的分級、別名和座標。想讓搜尋多認得一個叫法，就加在 `alias` 裡。

## 資料來源

- 場次、戲院：[開眼電影網](https://www.atmovies.com.tw/)，版權屬於原網站，這裡只用於課堂作業。
- 分級：威秀、國賓、秀泰官網。
- 鄉鎮市區界線：[內政部開放資料](https://data.gov.tw/dataset/7441)，由 [taiwan-atlas](https://github.com/dkaoster/taiwan-atlas) 整理（MIT）。
- 字型：LXGW Marker Gothic、Noto Sans TC、Sofia Sans Condensed，來自 Google Fonts。
