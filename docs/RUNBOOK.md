# 上線之後

架設請看 [DEPLOY.md](DEPLOY.md)。標了 🧪 的步驟是依官方文件寫的，還沒有在真的主機上做過。

## 更新

資料庫和網頁分開更新。**先資料庫，後網頁**：新的網頁常常要用到新的資料表，資料庫還是舊的就會出錯。

1. `bun run typecheck` 和 `bun test` 都要通過。
2. 手動做一次備份。資料表的修改會在啟動時自動執行，**不能倒退**。Coolify → **Scheduled Tasks** → 備份那一項 → **Execute Now**，確認成功。
3. `bun run push`，把印出來的新位置貼到 Coolify 的 compose 裡 `image:` 那行，儲存後重新部署，等它健康。
4. `bun run deploy`。

網頁退回舊版：Cloudflare dashboard → Workers → 這個 Worker → **Deployments** → 選舊的版本。🧪
資料庫退回舊版：如果這次更新沒有新增 `server/migrations` 的檔案，把 `image:` 換回舊的版本就好。有的話，還要從備份還原。

使用者正開著舊網頁時更新也沒關係。舊網頁少了檔案時會顯示「現在連不上」，按「再試一次」就是新版。

## 看紀錄

| 想看什麼 | 哪裡 |
|---|---|
| 登入、轉送的錯誤 | Cloudflare dashboard → Workers → 這個 Worker → Logs，或 `bunx cf observability tail --worker this-time` 🧪 |
| 資料庫和規則的錯誤 | Coolify → `trail` → Logs |
| 資料庫的內容 | 管理頁，見下面 |

這些訊息是正常的：`PK table constraint not implemented`、`Falling back to local sendmail`、`Vault not found`。

## 看資料庫

資料庫有自己的管理頁，可以看表格、下 SQL。它只在主機自己的 `127.0.0.1:4001` 上，外面連不到。要看的時候，從你的電腦開一條通道：

```bash
ssh -L 4001:127.0.0.1:4001 <主機>
```

用 PuTTY 的話，在 **Connection → SSH → Tunnels** 加上這兩條，再回到 **Session** 存檔，以後打開就有：

| Source port | Destination | 用途 |
|---|---|---|
| `4001` | `127.0.0.1:4001` | 線上的資料庫 |
| `4002` | `127.0.0.1:4002` | 還原演練 |

再打開 <http://localhost:4001/_/admin/>，帳號 `admin@localhost`。看完把那個視窗關掉，通道就關了。

不要為了方便把 4001 開到網路上，也不要幫它加 Tunnel 的網址：後面是所有人的資料，只剩一個密碼擋著，而且很容易忘記關。

這裡改的東西**不會經過 App 的規則**。能在 App 裡做的事，就在 App 裡做。

忘記密碼，在主機上執行：

```bash
docker exec <容器名稱> /app/trail --depot /app/traildepot user change-password admin@localhost '<新密碼>'
```

## 備份

要救回整個網站，需要兩樣東西：

| 什麼 | 在 `traildepot` volume 的哪裡 | 少了會怎樣 |
|---|---|---|
| 資料庫 | `backups/<時間>/` | 什麼都沒有了 |
| 照片 | `own/uploads/` | 活動照片全部不見 |

同一個 volume 裡的 `secrets/` **不要**備份。那是登入用的私鑰，少了它，啟動時會自動產生新的，也沒有人需要重新登入。

資料庫每天台灣時間凌晨 3 點自動複製到 `backups/`，保留最近 5 份。**它和正本在同一顆硬碟**，硬碟壞了會一起不見，所以還要每天搬到別的地方。

> 不要直接複製 `data/main.db`。最近的資料還在旁邊的 `main.db-wal` 裡，只複製一個檔案會少資料，而且不會有任何錯誤訊息。

### 每天搬到 Cloudflare R2

映像檔裡已經有備份指令，主機上不用裝任何東西。它會請資料庫做一份新的複製，和照片包成一個檔案，傳到 R2，再讀回來核對。任何一步不對就算失敗。

1. **建立 bucket。** Cloudflare dashboard → **R2 → Create bucket**，名稱例如 `this-time-backup`。**不能公開**：裡面有大家的名字、報名資料和登入狀態。
2. **7 天後自動刪除。** 每一份都是完整的，包含所有照片，不用留很久。但是刪除不管新舊：備份停了超過 7 天，R2 就會是空的，所以要看排程的執行紀錄。Bucket → **Settings → Object Lifecycle Rules → Add rule**。
3. **建立 token。** R2 → **Overview → API Tokens → Manage → Create Account API token**。權限選 **Object Read & Write**，並限定**只有這個 bucket**。Secret 只會顯示一次。
4. **Coolify → Environment Variables**，填完重新部署：

   | 名稱 | 值 |
   |---|---|
   | `R2_BUCKET` | bucket 的名稱 |
   | `R2_ENDPOINT` | `https://<帳號 ID>.r2.cloudflarestorage.com` |
   | `R2_KEY_ID` | Access Key ID |
   | `R2_SECRET` | Secret Access Key |

5. **Coolify → Scheduled Tasks → Add**：

   | 欄位 | 值 |
   |---|---|
   | Command | `sh /app/own/backup.sh` |
   | Frequency | `30 19 * * *`（主機時區是 UTC 時，等於台灣凌晨 3:30） |
   | Container name | `trail` |

6. 按一次 **Execute Now**，看到檔名、大小和照片張數才算成功，再到 R2 確認檔案真的在。

### 還原演練

**沒有還原過的備份，不算是備份。** 上線時做一次，之後每幾個月做一次。這段用 R2 裡最新的備份，在主機上另外開一個資料庫，**不會碰到線上的資料**：

```bash
c=$(sudo docker ps --format '{{.Names}}' | grep '^trail-')
i=$(sudo docker inspect -f '{{.Config.Image}}' "$c")
e() { sudo docker inspect -f '{{range .Config.Env}}{{println .}}{{end}}' "$c"; }
v=thistime-drill:/app/traildepot
e | sudo docker run --rm -i --env-file /dev/stdin -v $v "$i" \
  sh /app/own/restore.sh
e | sudo docker run -d -i --name thistime-drill --env-file /dev/stdin \
  -v $v -p 127.0.0.1:4002:4001 "$i"
```

等一分鐘，從你的電腦執行 `ssh -L 4002:127.0.0.1:4002 <主機>`（或用上面的 PuTTY 設定），打開 <http://localhost:4002/_/admin/>，用平常的管理員密碼登入，看 `grp`、`event` 和 `person` 裡的資料對不對。看完就清掉：

```bash
sudo docker rm -f thistime-drill && sudo docker volume rm thistime-drill
```

### 真的要還原的時候

最後一次備份之後的資料會不見。全新的主機先照 DEPLOY 第 5 步部署一次。在主機上執行：

```bash
c=$(sudo docker ps --format '{{.Names}}' | grep '^trail-')
i=$(sudo docker inspect -f '{{.Config.Image}}' "$c")
sudo docker stop "$c"
sudo docker inspect -f '{{range .Config.Env}}{{println .}}{{end}}' "$c" |
  sudo docker run --rm -i --env-file /dev/stdin --volumes-from "$c" "$i" \
  sh /app/own/restore.sh
sudo docker start "$c"
```

看到 `is back` 才算成功。想用較早的一份，就在 `restore.sh` 後面加上 R2 裡的檔名。備份檔不完整時，它不會動到現有的資料。

管理頁的密碼會變回備份當時的那一個。

## 密碼和金鑰

| 名稱 | 哪裡產生 | 放在哪裡 | 之後還看得到嗎 |
|---|---|---|---|
| `BRIDGE_SECRET` | 自己產生 | Cloudflare Worker 和 Coolify | Cloudflare 看不到，Coolify 看得到 |
| `SITE_OWNERS` | LINE console，Your user ID | Coolify | 看得到。不是密碼，但是個人資料 |
| 資料庫管理員密碼 | 自己設定 | 密碼管理器 | 看不到，可以重設 |
| Tunnel token | Cloudflare | Coolify 的 Cloudflared | 可以重新產生 |
| 登入用的私鑰 | Trailbase 第一次啟動時自動產生 | volume 的 `secrets/` | 不用管它，少了會自動產生 |
| `R2_KEY_ID`、`R2_SECRET` | Cloudflare R2 | Coolify | Cloudflare 看不到，可以重新產生 |

LIFF ID 和兩個網址都是公開的，不用保密。這個 App 用不到 LINE 的 channel secret：LIFF 直接給網頁一張身分證明（ID token），Worker 拿去問 LINE 是不是真的，只需要公開的 channel ID。

### 弄丟或外洩的時候

| 哪一個 | 怎麼辦 | 影響 |
|---|---|---|
| `BRIDGE_SECRET` | 產生新的，Coolify 和 Worker 都換（`bunx cf workers secrets update BRIDGE_SECRET --worker this-time --text <新的>`），再重新部署 Coolify | 兩邊不一樣的那幾分鐘不能登入，已經登入的人不受影響 |
| 管理員密碼 | 用上面的指令重設 | 無 |
| 備份或主機的檔案外洩 | 見下面，讓所有人登出。`BRIDGE_SECRET` 和管理員密碼也一起換 | 所有人要重新登入 |
| Tunnel token | 在 Cloudflare 重新產生，更新 Coolify | 換好之前資料庫連不到 |
| 整台主機 | 新主機照 DEPLOY 第 5、6 步，再還原 | 少掉最後一次備份之後的資料 |

**讓所有人登出**：先停掉服務，在主機上執行下面這行，再啟動。它會刪掉登入狀態和私鑰，其他資料不受影響。

```bash
docker run --rm -v <volume 的名字>:/d alpine sh -c 'cd /d && rm -r secrets/keys data/session.db*'
```

## 常做的事

**增加或移除站長**：改 Coolify 的 `SITE_OWNERS` 再重新部署，一小時內生效。本人重新登入就馬上生效。

**刪除一個人的所有資料**：順序不能反。在管理頁的 SQL 編輯器先找到這個人：

```sql
SELECT hex(p.id), p.line, u.provider_user_id FROM person AS p JOIN _user AS u ON u.id = p.id WHERE p.line LIKE '%名字%';
```

如果他是團體的管理員，先到站長頁換一位。再用查到的 id 刪除：

```sql
DELETE FROM person WHERE id = x'<上面的 hex>';
DELETE FROM _user WHERE id = x'<上面的 hex>';
```

他開的活動會留下來，由管理員代管。備份裡還會有他的資料，直到那些備份被刪掉。

資料庫會拒絕只刪第二行。這是故意的：不然被封鎖的人刪掉帳號就能重新加入。

**暫時關掉一個團體**：站長頁 → 停用團體。資料都會留著。

## 出事的時候

| 看到什麼 | 先查什麼 |
|---|---|
| 登入失敗，Worker 的紀錄有 `BRIDGE_SECRET is missing` | Worker 沒有密碼。部署時不會提醒，見 DEPLOY 第 7 步 |
| 登入失敗，Worker 的紀錄有 `Trailbase callback answered` | 兩邊的 `BRIDGE_SECRET` 不一樣，或 `site.ts` 的網址不對。還是不行的話，看 Cloudflare 的 **Security → Events** 有沒有擋掉 `/line/token`：資料庫會回頭連你的網站 |
| 只有你能登入，別人不行 | LINE channel 還在 Developing |
| 在 LINE 裡打開是空白，或網址不對 | LIFF 的 Endpoint URL 要剛好是 `SITE`，沒有路徑 |
| 「傳到 LINE」沒反應 | LIFF 的 Share target picker 沒有打開 |
| 「現在連不上」 | `curl -i https://<資料庫網址>/api/healthcheck`，再對照 DEPLOY 第 6 步的表 |
| `ERR_TOO_MANY_REDIRECTS` | Coolify 的 Redirect HTTP to HTTPS 還開著 |
| 照片傳不上去 | 每人每天最多 100 張。也檢查硬碟有沒有滿 |

## 會安靜壞掉的東西

這些壞了不會有人告訴你，要自己看。

- **備份。** 每週看一次 R2 裡最新的檔案是哪一天。只留 7 天，所以停了一週就什麼都沒有。
- **Tunnel 顯示 Healthy** 只代表它連得上 Cloudflare，不代表資料庫是好的。用外部的監測服務看 `/api/healthcheck`，不是只看 Tunnel。
- **硬碟。** 舊的 Docker image 會一直累積。打開 Coolify 的自動清理和通知。
- **每小時的整理工作。** 它會刪掉 90 天前的活動、過期的申請和沒人用的照片。管理頁的 Jobs 可以看到 `tidy` 上次有沒有成功。
- **網域到期。** 打開自動續約。
