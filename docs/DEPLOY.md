# 自己架一個「這次一起」

照順序做，大約需要半天，其中很多時間在等 DNS 和第一次建置。

## 它由三個部分組成

```
手機裡的 LINE ──► Cloudflare Worker（網頁，也負責用 LINE 登入）
                        │
                        ▼  https，經過 Cloudflare Tunnel
                  你的主機：Coolify ─► Trailbase（資料庫、規則、照片）
```

網頁和資料庫各有一個網址。使用者只會用到網頁那個，資料庫的網址只給 Worker 用。

## 需要準備

| 東西 | 說明 |
|---|---|
| 一個網域，DNS 放在 Cloudflare | 免費方案就可以 |
| 一台裝好 [Coolify](https://coolify.io) 的主機 | 本機量到的記憶體約 400 MB，建議主機有 2 GB 以上 |
| LINE Developers 帳號 | 用你自己的 LINE 登入 <https://developers.line.biz/console/> |
| 一個放 Docker 映像檔的地方 | GitLab、GitHub 或 Docker Hub 都可以，私人的也行 |
| 你的電腦上有 Git、Bun 1.4、Node 24 和 Docker | 資料庫的映像檔在你的電腦上建置，主機只下載成品 |

下面都用 `event.example.com`（網頁）和 `event-api.example.com`（資料庫）當例子。

## 1. 先在自己的電腦跑起來

```bash
git clone <你的 fork>
cd this-time
bun install
bun dev
```

打開 <http://localhost:5173>。本機用假的 LINE，按登入就能選一個人，不需要任何帳號。

## 2. LINE

1. 在 LINE Developers Console 建立 Provider，再建立一個 **LINE Login** channel，App type 選 **Web app**。
2. 到 **LIFF** 分頁新增一個 app：

   | 欄位 | 填什麼 |
   |---|---|
   | Size | Full |
   | Endpoint URL | `https://event.example.com`，後面不要加路徑 |
   | Scopes | `openid` 和 `profile` |
   | Share target picker | 打開。「傳到 LINE」要靠它 |

3. 記下兩個值：
   - **LIFF ID**，像 `1234567890-AbCdEfGh`。它是公開的。
   - 你自己的 **Your user ID**，`U` 開頭，在 **Basic settings** 分頁最下面。它決定誰是站長，不要放進 repo。

Channel 一開始是 **Developing**，只有 Admin 和 Tester 能登入。都測試好以後再改成 **Published**，改了就**不能改回來**。

## 3. 改兩個檔案

`site.ts`：

```ts
export const SITE = "https://event.example.com";
export const API = "https://event-api.example.com";
```

`config.ts` 最前面的兩個值：

```ts
export const LIFF_ID = "1234567890-AbCdEfGh";
export const SOURCE = "https://github.com/<你>/<你的 repo>";
```

`SOURCE` 是「使用說明和關於」裡，原始碼和使用說明打開的地方。**只要改過程式又給別人用，就要換成你那一版的公開網址**，這是授權的要求。裡面原作者的名字也要留著。

`config.ts` 其他數字（最多幾個團體、活動保留幾天）想改也可以改。Commit 之後 push 到你自己的 repo。

## 4. 產生一把密碼

Worker 和資料庫靠它認得彼此。這行會把它寫進 `.env.online`，這個檔案不會進 git：

```bash
echo "BRIDGE_SECRET=$(openssl rand -hex 32)" > .env.online
```

也存一份到密碼管理器。兩邊**必須一模一樣**。

## 5. 資料庫放上 Coolify

**先把映像檔推上去。** 新增一個檔案 `.env.image`，寫你放映像檔的位置，後面不要加版本。不要寫進 `.env.online`，那個檔案的內容會全部上傳到 Cloudflare：

```
IMAGE=registry.gitlab.com/<群組>/<專案>/this-time
```

```bash
docker login registry.gitlab.com
bun run push
```

最後一行會印出完整的位置，版本就是 git commit 的編號。它同時包含 x64 和 ARM，主機會自己選。

如果出現 `Multi-platform build is not supported`，到 Docker Desktop 的 **Settings → General** 打開 **Use containerd for pulling and storing images**。

**再到 Coolify：**

1. 映像檔是私人的話，主機要先能下載：**Servers → 你的主機 → Registries → Log in**，用一把**只能讀取**的 token。
2. **New → Docker Compose Empty**，貼上 [`compose.yml`](../compose.yml) 的內容，把 `${IMAGE:?}` 換成剛才印出來的位置。到 **Environment Variables** 填：

   | 名稱 | 值 |
   |---|---|
   | `BRIDGE_SECRET` | 第 4 步那把 |
   | `SITE_OWNERS` | 你的 LINE user ID。很多人就用逗號分開 |

   `R2_` 開頭的四個先空著，[設定備份](RUNBOOK.md#備份)時再填。

3. `trail` 這個服務的網域填 `https://event-api.example.com:4000`。`:4000` 是告訴 Coolify 容器裡的 port，對外的網址沒有它。
4. 關掉 **Redirect HTTP to HTTPS**。Tunnel 用 http 進來，開著會一直轉址（`ERR_TOO_MANY_REDIRECTS`）。舊版 Coolify 沒有這個開關，就把上面的網域改成 `http://` 開頭。
5. Deploy。
6. 馬上設定資料庫管理員的密碼。第一次啟動時的密碼只會出現在 log 裡一次。在主機上執行：

   ```bash
   docker exec <容器名稱> /app/trail --depot /app/traildepot user change-password admin@localhost '<很長的新密碼>'
   ```

   指令前面加一個空格，多數 shell 就不會把密碼留在歷史紀錄。

## 6. Cloudflare Tunnel

主機的 80 和 443 不用對外開，也不用幫資料庫加 A record。

1. Cloudflare dashboard：**Networking → Tunnels → Create a tunnel**，選 Docker，複製 `eyJ` 開頭的 token。
2. 在 Coolify 加入 **Cloudflared** 服務，填入 token。它要用 **host network**，不然 `localhost` 會是它自己。
3. 在這條 tunnel 加一條 **Published application** 路由：

   | 欄位 | 值 |
   |---|---|
   | Hostname | `event-api.example.com` |
   | Service | `http://localhost:80` |

   所有網域都指到同一個 `localhost:80`，由 Coolify 依網域分給各個服務。

4. 確認：

   ```bash
   curl -i https://event-api.example.com/api/healthcheck
   ```

   | 看到 | 意思 |
   |---|---|
   | `200` | 好了 |
   | `404 page not found`（純文字） | Tunnel 通了，是 Coolify 的網域沒對上 |
   | `502` | Tunnel 通了，但連不到 `localhost:80`，檢查 host network |
   | `530` 或 `1033` | Tunnel 沒有連線 |

## 7. 網頁放上 Cloudflare

```bash
bunx cf auth login
bun run deploy --secrets-file .env.online
```

成功後刪掉 `.env.online`。

想先看會上傳什麼，可以執行 `bun run deploy --dry-run`，它不會真的上傳。

網域會依 `site.ts` 自動設定。之後更新只要 `bun run deploy`，已經存好的密碼會沿用。這時它不會出現在輸出的清單裡，是正常的。

## 8. 只讓 Worker 連到資料庫

網頁都是透過 Worker 連資料庫，沒有別人需要直接連它的網址。但那個網址是公開的，上面還有一個用密碼登入的入口，任何人都能拿來**猜管理員的密碼**。這條規則只留下 Worker 和健康檢查。

Cloudflare dashboard → 你的網域 → **Security → WAF → Custom rules**，動作選 **Block**：

```
http.host eq "event-api.example.com"
and http.request.uri.path ne "/api/healthcheck"
and cf.worker.upstream_zone ne "example.com"
```

- **第一行不能漏**：自訂規則管整個網域，漏了會連其他子網域一起擋掉。
- 最後一行是你在 Cloudflare 上的網域，不是子網域。Worker 要和資料庫在同一個網域底下。

設好之後確認一下。第一個要看到 Cloudflare 的 `403`，第二個要看到 `200`。再到網站上登出、登入一次：

```bash
curl -i https://event-api.example.com/api/auth/v1/status
curl -i https://event-api.example.com/api/healthcheck
```

## 9. 檢查一遍

用手機，在 LINE 裡面打開 `https://liff.line.me/<LIFF ID>`：

- [ ] 能登入，看到自己的 LINE 名字和照片
- [ ] 右上角的選單有「站長」。沒有的話，`SITE_OWNERS` 不對
- [ ] 申請一個團體，到站長頁核准
- [ ] 開一個有照片的活動，傳到一個 LINE 群組
- [ ] 用另一個 LINE 帳號從連結加入、報名、退出。Channel 還是 Developing 時，要先在 LINE Developers Console 的 **Roles** 把那個帳號加成 Tester
- [ ] iPhone 和 Android 各試一次「加入日曆」
- [ ] 照 [RUNBOOK](RUNBOOK.md#備份) 設定備份，並且**真的還原一次**
- [ ] 都好了，把 LINE channel 改成 **Published**

登入失敗時先看 [RUNBOOK 的對照表](RUNBOOK.md#出事的時候)。
