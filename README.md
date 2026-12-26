# 這次一起

在 LINE 裡揪團：開活動、報名、排候補、對名單、記收款。打開連結就能用，不用另外裝 App。

<table>
  <tr>
    <td align="center" valign="top" width="25%"><img alt="活動列表" src="docs/shots/m05-list.webp" width="200"><br>活動列表</td>
    <td align="center" valign="top" width="25%"><img alt="活動頁" src="docs/shots/m07-event.webp" width="200"><br>活動頁</td>
    <td align="center" valign="top" width="25%"><img alt="名單和收款" src="docs/shots/h05-money.webp" width="200"><br>名單和收款</td>
    <td align="center" valign="top" width="25%"><img alt="月曆" src="docs/shots/m06-month.webp" width="200"><br>月曆</td>
  </tr>
</table>

**第一次用？直接看：** [報名活動](#-成員從連結到參加)｜[開團和收款](#-主揪開團到收款)｜[管理團體](#-小幫手和--管理員管理團體)

- **滿了會排隊。** 有人退出，候補的第一位自動補上。
- **可以帶朋友。** 朋友不用有帳號，也算人數和費用。
- **名單不用自己記。** 誰報名、誰付錢、誰到了，都在同一頁。
- **一個網站，很多團體。** 每個團體有自己的成員、管理員和規則，互相看不到。

> [!NOTE]
> 這不是一個開放註冊的服務。新團體要由站長核准。想給自己的朋友用，請[自己架一個](docs/DEPLOY.md)。

## 五種角色

```mermaid
flowchart LR
  owner["🏠 站長<br/>管整個網站"] -->|核准新團體| admin["👑 管理員<br/>每個團體一位"]
  admin -->|指定| helper["🤝 小幫手<br/>幫忙管理團體"]
  admin -->|邀請| member["🙂 成員"]
  helper -->|邀請| member
  member -->|開團後，在那個活動裡| host["📣 主揪<br/>管自己開的活動"]
```

主揪不是團體裡的職位，是**誰開團，誰就是那個活動的主揪**。管理員和小幫手也可以幫大家開，自己不參加。

| 可以做什麼 | 成員 | 主揪 | 小幫手 | 管理員 | 站長 |
|---|:-:|:-:|:-:|:-:|:-:|
| 看活動和名單 | ✅ | ✅ | ✅ | ✅ | ✅ |
| 報名、帶朋友、排候補 | ✅ | ✅ | ✅ | ✅ | 要先加入 |
| 開團 | 看團體設定 | 看團體設定 | ✅ | ✅ | 要先加入 |
| 每週重複、再開一場、加報名欄位 | — | — | ✅ | ✅ | 要先加入 |
| 修改、取消或結束活動 | — | 自己的 | 全部 | 全部 | 全部 |
| 發公告、標記收款和簽到、看活動紀錄 | — | 自己的 | 全部 | 全部 | 全部 |
| 把人移出活動、確認候補 | — | 自己的 | 全部 | 全部 | 全部 |
| 換主揪、讓後面的候補先補上 | — | — | ✅ | ✅ | ✅ |
| 審核加入和提案、邀請、黑白名單 | — | — | ✅ | ✅ | ✅ |
| 移出成員 | — | — | 一般成員 | ✅ | ✅ |
| 指定小幫手、改團體設定 | — | — | — | ✅ | ✅ |
| 移交或更換管理員 | — | — | — | ✅ | ✅ |
| 核准新團體、停用團體 | — | — | — | — | ✅ |

## 🙂 成員：從連結到參加

**加入團體**

```mermaid
flowchart LR
  link["收到連結"] --> login["用 LINE 登入"] --> check{"團體要審核？"}
  check -->|不用| list["看活動"]
  check -->|要| wait["等核准"] --> list
```

**報名**

```mermaid
flowchart LR
  free{"還有位子？"} -->|有| in["已報名"] --> come["參加 🎉"]
  free -->|滿了| queue["候補"] -->|有空位| in
  in -.->|退出期限前| out["自己退出"]
```

退出期限由主揪決定，預設是開始前 3 小時。過了期限要退出，請找主揪。

<table>
  <tr>
    <td align="center" valign="top" width="25%"><img alt="還沒加入，也看得到活動" src="docs/shots/m02-visitor.webp" width="200"><br>還沒加入，也看得到活動</td>
    <td align="center" valign="top" width="25%"><img alt="用 LINE 登入" src="docs/shots/m01-welcome.webp" width="200"><br>用 LINE 登入</td>
    <td align="center" valign="top" width="25%"><img alt="用邀請連結加入" src="docs/shots/m03-join.webp" width="200"><br>用邀請連結加入</td>
    <td align="center" valign="top" width="25%"><img alt="等管理員核准" src="docs/shots/m04-sent.webp" width="200"><br>等管理員核准</td>
  </tr>
</table>

### 報名

<table>
  <tr>
    <td align="center" valign="top" width="25%"><img alt="看活動" src="docs/shots/m07-event.webp" width="200"><br>看活動</td>
    <td align="center" valign="top" width="25%"><img alt="報名，也可以帶朋友" src="docs/shots/m08-signup.webp" width="200"><br>報名，也可以帶朋友</td>
    <td align="center" valign="top" width="25%"><img alt="已報名" src="docs/shots/m09-in.webp" width="200"><br>已報名</td>
    <td align="center" valign="top" width="25%"><img alt="看名單" src="docs/shots/m10-names.webp" width="200"><br>看名單</td>
  </tr>
  <tr>
    <td align="center" valign="top" width="25%"><img alt="滿了就排候補" src="docs/shots/m11-queued.webp" width="200"><br>滿了就排候補</td>
    <td align="center" valign="top" width="25%"><img alt="修改或退出" src="docs/shots/m17-edit.webp" width="200"><br>修改或退出</td>
    <td align="center" valign="top" width="25%"><img alt="我的活動" src="docs/shots/m12-mine.webp" width="200"><br>我的活動</td>
    <td align="center" valign="top" width="25%"><img alt="已結束的活動" src="docs/shots/m15-ended.webp" width="200"><br>已結束的活動</td>
  </tr>
</table>

### 團體和自己

<table>
  <tr>
    <td align="center" valign="top" width="25%"><img alt="切換團體" src="docs/shots/m13-groups.webp" width="200"><br>切換團體</td>
    <td align="center" valign="top" width="25%"><img alt="我的選單" src="docs/shots/m14-menu.webp" width="200"><br>我的選單</td>
    <td align="center" valign="top" width="25%"><img alt="在這個團體的稱呼" src="docs/shots/m18-rename.webp" width="200"><br>在這個團體的稱呼</td>
    <td align="center" valign="top" width="25%"><img alt="申請開新團體" src="docs/shots/m16-apply.webp" width="200"><br>申請開新團體</td>
  </tr>
</table>

## 📣 主揪：開團到收款

**開團**

```mermaid
flowchart LR
  form["填活動"] --> who{"誰開的？"}
  who -->|管理員或小幫手| live["活動公開"]
  who -->|"成員，可以直接開"| live
  who -->|"成員，要審核"| review["等核准"] -->|核准| live
  review -->|婉拒| no["7 天後刪除"]
```

**公開之後**

```mermaid
flowchart LR
  live["活動公開"] --> share["分享到 LINE"] --> names["看名單<br/>發公告"] --> pay["標記收款<br/>或簽到"] --> done["活動結束"]
  live -.->|開始前| cancel["取消活動"]
```

成員能不能開團、要不要審核，由管理員在團體設定裡決定。

App 只記錄誰付了錢，**不會收錢**。它也不會主動傳 LINE 通知，公告可以一鍵複製，再貼到群組。

### 開團

★ 只有管理員和小幫手有。

<table>
  <tr>
    <td align="center" valign="top" width="25%"><img alt="照片和名稱" src="docs/shots/h10-form.webp" width="200"><br>照片和名稱</td>
    <td align="center" valign="top" width="25%"><img alt="選日期，看得到哪天已經有活動" src="docs/shots/h11-date.webp" width="200"><br>選日期，看得到哪天已經有活動</td>
    <td align="center" valign="top" width="25%"><img alt="時間，可以每週重複 ★" src="docs/shots/h16-time.webp" width="200"><br>時間，可以每週重複 ★</td>
    <td align="center" valign="top" width="25%"><img alt="人數。可以只幫忙開，自己不參加 ★" src="docs/shots/h12-people.webp" width="200"><br>人數。可以只幫忙開，自己不參加 ★</td>
  </tr>
  <tr>
    <td align="center" valign="top" width="25%"><img alt="費用" src="docs/shots/h13-fee.webp" width="200"><br>費用</td>
    <td align="center" valign="top" width="25%"><img alt="報名規則" src="docs/shots/h14-rules.webp" width="200"><br>報名規則</td>
    <td align="center" valign="top" width="25%"><img alt="報名時要填的欄位 ★" src="docs/shots/h15-ask.webp" width="200"><br>報名時要填的欄位 ★</td>
    <td align="center" valign="top" width="25%"><img alt="成員的提案，等核准" src="docs/shots/h01-proposal.webp" width="200"><br>成員的提案，等核准</td>
  </tr>
</table>

### 管理自己的活動

<table>
  <tr>
    <td align="center" valign="top" width="25%"><img alt="分享到 LINE" src="docs/shots/h08-share.webp" width="200"><br>分享到 LINE</td>
    <td align="center" valign="top" width="25%"><img alt="管理活動" src="docs/shots/h02-host-menu.webp" width="200"><br>管理活動</td>
    <td align="center" valign="top" width="25%"><img alt="發公告" src="docs/shots/h03-notice.webp" width="200"><br>發公告</td>
    <td align="center" valign="top" width="25%"><img alt="公告會顯示在活動頁" src="docs/shots/h04-noticed.webp" width="200"><br>公告會顯示在活動頁</td>
  </tr>
  <tr>
    <td align="center" valign="top" width="25%"><img alt="標記收款" src="docs/shots/h05-money.webp" width="200"><br>標記收款</td>
    <td align="center" valign="top" width="25%"><img alt="付款方式" src="docs/shots/h06-pay-menu.webp" width="200"><br>付款方式</td>
    <td align="center" valign="top" width="25%"><img alt="誰做了什麼" src="docs/shots/h07-log.webp" width="200"><br>誰做了什麼</td>
    <td align="center" valign="top" width="25%"><img alt="取消活動" src="docs/shots/h09-cancel.webp" width="200"><br>取消活動</td>
  </tr>
</table>

### 有人退出時，誰補上？

```mermaid
flowchart LR
  gap["空出位子"] --> when{"離開始還很久？"}
  when -->|"超過 3 小時"| fits{"第一位坐得下？"}
  fits -->|可以| auto["自動補上"]
  fits -->|"帶太多朋友"| hold["位子先留著<br/>少帶朋友就能參加"]
  hold -.-> skip["小幫手或管理員<br/>可以讓後面的先補"]
  when -->|"不到 3 小時"| ask["主揪問過對方<br/>再按「補上」"]
```

3 小時是預設值，每個活動可以自己改。

## 🤝 小幫手和 👑 管理員：管理團體

```mermaid
flowchart LR
  subgraph both["小幫手和管理員"]
    invite["傳邀請連結"] --> admit["審核加入"] --> care["管理成員<br/>白名單、停止開團、黑名單"]
    propose["審核提案"] --> run["管理所有活動"]
  end
  subgraph only["只有管理員"]
    set["團體設定<br/>誰可以加入、誰可以開團"]
    pick["指定小幫手"]
    hand["移交管理員"]
  end
  both ~~~ only
```

### 小幫手也能做的

<table>
  <tr>
    <td align="center" valign="top" width="25%"><img alt="審核加入和提案" src="docs/shots/a01-review.webp" width="200"><br>審核加入和提案</td>
    <td align="center" valign="top" width="25%"><img alt="看完提案再決定" src="docs/shots/a02-decide.webp" width="200"><br>看完提案再決定</td>
    <td align="center" valign="top" width="25%"><img alt="快開始時，確認候補" src="docs/shots/a03-letin.webp" width="200"><br>快開始時，確認候補</td>
    <td align="center" valign="top" width="25%"><img alt="成員" src="docs/shots/a04-members.webp" width="200"><br>成員</td>
  </tr>
</table>

### 管理員

<table>
  <tr>
    <td align="center" valign="top" width="25%"><img alt="管理一位成員" src="docs/shots/a05-member-menu.webp" width="200"><br>管理一位成員</td>
    <td align="center" valign="top" width="25%"><img alt="設為小幫手" src="docs/shots/a06-helper.webp" width="200"><br>設為小幫手</td>
    <td align="center" valign="top" width="25%"><img alt="邀請連結" src="docs/shots/a07-invite.webp" width="200"><br>邀請連結</td>
    <td align="center" valign="top" width="25%"><img alt="誰可以加入、誰可以開團" src="docs/shots/a08-settings.webp" width="200"><br>誰可以加入、誰可以開團</td>
  </tr>
  <tr>
    <td align="center" valign="top" width="25%"><img alt="活動數量和付款方式" src="docs/shots/a09-settings-more.webp" width="200"><br>活動數量和付款方式</td>
    <td align="center" valign="top" width="25%"><img alt="團體圖案" src="docs/shots/a10-marks.webp" width="200"><br>團體圖案</td>
    <td align="center" valign="top" width="25%"><img alt="移交管理員" src="docs/shots/a11-hand.webp" width="200"><br>移交管理員</td>
    <td width="25%"></td>
  </tr>
</table>

## 🏠 站長：管理整個網站

```mermaid
flowchart LR
  ask["有人申請開新團體"] --> know{"認識嗎？"}
  know -->|核准| group["團體開好了<br/>申請的人是管理員"]
  know -->|婉拒| later["7 天後可以再申請"]
  group --> enter["進入團體幫忙"]
  group --> change["更換管理員"]
  group --> stop["停用，之後可以恢復"]
```

站長看得到每個團體的內容。申請開新團體的人，會先看到這個說明。

<table>
  <tr>
    <td align="center" valign="top" width="25%"><img alt="核准新團體" src="docs/shots/s01-apply.webp" width="200"><br>核准新團體</td>
    <td align="center" valign="top" width="25%"><img alt="所有團體" src="docs/shots/s02-groups.webp" width="200"><br>所有團體</td>
    <td align="center" valign="top" width="25%"><img alt="管理一個團體" src="docs/shots/s03-group-menu.webp" width="200"><br>管理一個團體</td>
    <td align="center" valign="top" width="25%"><img alt="更換管理員" src="docs/shots/s04-admin.webp" width="200"><br>更換管理員</td>
  </tr>
  <tr>
    <td align="center" valign="top" width="25%"><img alt="停用團體" src="docs/shots/s05-stop.webp" width="200"><br>停用團體</td>
    <td align="center" valign="top" width="25%"><img alt="停用後，成員看到的" src="docs/shots/s07-stopped.webp" width="200"><br>停用後，成員看到的</td>
    <td align="center" valign="top" width="25%"><img alt="進入別人的團體" src="docs/shots/s06-visit.webp" width="200"><br>進入別人的團體</td>
    <td width="25%"></td>
  </tr>
</table>

## 電腦也能用

<img alt="電腦上的活動列表" src="docs/shots/x01-wide-list.webp" width="800">

## 在自己的電腦跑起來

需要 [Bun](https://bun.sh) 1.4、Node 24 和 Docker。不需要 LINE 帳號，本機用假的 LINE，按登入就能選一個人。

```bash
bun install
bun dev     # http://localhost:5173
bun test
```

| 文件 | 內容 |
|---|---|
| [DEPLOY](docs/DEPLOY.md) | 從零開始，自己架一個 |
| [RUNBOOK](docs/RUNBOOK.md) | 上線之後：更新、備份、還原、出事的時候 |
| [AGENTS](AGENTS.md) | 程式怎麼組成，改的時候要注意什麼 |

## 用什麼做的

```mermaid
flowchart LR
  phone["LINE 或瀏覽器"] --> worker["Cloudflare Worker<br/>網頁、用 LINE 登入"]
  worker -->|"Cloudflare Tunnel"| db["Trailbase，在自己的主機<br/>SQLite、規則、照片"]
  db -->|"每天備份"| r2["Cloudflare R2"]
```

| 部分 | 用什麼 |
|---|---|
| 網頁 | React 19 和 React Compiler、[HeroUI](https://heroui.com) v3、[TanStack DB](https://tanstack.com/db)、Tailwind CSS v4 |
| 登入 | [LINE LIFF](https://developers.line.biz/en/docs/liff/)，不用 Channel secret |
| 資料庫 | [Trailbase](https://trailbase.io)，規則用 TypeScript 寫，編成 WebAssembly 在裡面執行 |

每一條規則都由伺服器檢查，不是只在網頁上藏起按鈕。

## 目前的限制

- 只有繁體中文，時間固定是台灣時間。
- 在 Android 的 LINE 裡實際用過，iPhone 還沒有。
- 結束的活動保留 90 天，之後自動刪除。

## 授權和出處

[AGPL-3.0](LICENSE)，© 2026 [since.joln](https://since.joln.dev)。你可以使用、修改和散布，條件是：

- **公開原始碼**：散布出去，或改過之後架起來給別人用，就要讓那些人拿得到你那一版的完整原始碼。
- **不能換授權**：你那一版也必須用 AGPL-3.0。
- **保留作者**：畫面上的「使用說明和關於」要留著「這次一起 © 2026 since.joln」，旁邊可以加上你自己的名字。
- **沒有擔保**：軟體依現況提供。在法律允許的範圍內，作者不負責使用它造成的損失，例如資料遺失或紀錄錯誤。自己架設時，請自己備份。

[NOTICE](NOTICE) 有完整的附加條款，也允許它和 LINE LIFF SDK、Trailbase 一起使用和散布，這兩個各有自己的授權。以授權原文為準。

裡面也用了別人的作品：

- 圖案：[Fluent Emoji](https://github.com/microsoft/fluentui-emoji)，Microsoft，[MIT](src/emoji/LICENSE)
- 圖示：[Gravity UI Icons](https://github.com/gravity-ui/icons)，MIT
- 外觀：改自 [1st-Pouf](https://github.com/moji2002/1st-pouf) 和 [retro-design-system](https://github.com/novusgfx/retro-design-system)，[MIT](src/theme.LICENSE)
- 字型：[Nunito](https://github.com/googlefonts/nunito)，[SIL OFL](src/fonts/LICENSE)
- 截圖裡的照片來自 Unsplash：[Wolfgang Lutz](https://unsplash.com/photos/yOujaSETXlo)、[Christian Joudrey](https://unsplash.com/photos/mWRR1xj95hg)、[Carli Jean](https://unsplash.com/photos/UWRqlJcDCXA)、[Desi Mendoza](https://unsplash.com/photos/CuSHBGBdXc0)、[Jeffrey Deng](https://unsplash.com/photos/h6t2dbYgDuc)、[Christopher Sardegna](https://unsplash.com/photos/CMOa3H1SXG0)。人物都是虛構的。
