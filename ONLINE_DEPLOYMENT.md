# 手语学习网站线上部署文档（原 Express + MySQL 架构）

本文是 `LOCAL_DEPLOYMENT.md` 的线上延伸：MySQL、Express、JWT 鉴权、统一返回码（`200/400/401/500`）、CSV 事务导入和现有接口约定全部保持不变，不做数据层替换。适用于两类目标：本项目已经实际部署到的 Railway 托管环境，以及等价配置的自有 Linux 服务器。

线上实例（2026-11-19 首次部署，2026-11-21 升级，2026-11-26 新增整句翻译与识图找词并复验）：

- 前端与接口同域：`https://sign-api-production.up.railway.app`（`/` 提供 Vue 构建产物，`/api` 为原 Express 接口）
- Railway 项目 ID：`71285f6c-7125-49c0-bafa-4d45d3f59b3b`，服务：`sign-api`、`MySQL`
- 数据库：Railway MySQL 8（`mysql.railway.internal:3306`，库名 `sign_language_learning`，仅项目私有网络可达，未开放公网端口）

## 1. 上线前后的差异

| 项目 | 本地（LOCAL_DEPLOYMENT.md） | 线上 |
| --- | --- | --- |
| 架构 | Vue3 + Express + MySQL | 完全相同，未替换 ORM、数据库或鉴权 |
| 监听 | `127.0.0.1`，仅本机 | 容器内 `0.0.0.0:${PORT}`，由平台 HTTPS 网关转发 |
| 前端服务方式 | Vite dev 5173 / preview 4173 | Express 通过 `CLIENT_DIST_DIR` 同域托管 `client/dist` |
| 跨域 | `CORS_ORIGIN=http://localhost:5173` | `CORS_ORIGIN=https://<真实前端域名>`；同域托管时等于自身域名，禁止使用 `*` |
| 数据库账号 | `sign_app@localhost` | `sign_app@'%'`，只授予 `SELECT, INSERT, UPDATE, DELETE`，仍在私有网络内 |
| 数据库结构 | 新库直接执行 `schema.sql` | 旧线上库已按顺序执行 `database/add-image-url.sql`、`database/add-admin-stats-log.sql`、`database/add-multitype-quiz.sql`；新建库直接使用更新后的 `schema.sql` |
| 上传目录 | `server/uploads/` 本地磁盘 | 已挂载 Railway Volume 到 `/app/uploads`；2026-11-21 实测重新部署后上传图片仍可访问 |
| 教学内容 | 内置 240 个学习示范词条与 1,200 道题 | 已导入 240 个词条、1,200 道题、14 个分类；视频全部为空，图片按需联网检索并回退统一占位图 |

`CLIENT_DIST_DIR` 只在指向真实目录时启用静态托管和 SPA 兜底路由；不设该变量时 Express 的行为与本地完全一致，非 `/api` 路径继续返回 `400 接口不存在`。

## 2. 部署前置条件

- 平台：Railway（本项目实际使用）或任意可运行 Node.js 18.18+ 与 MySQL 8.0.16+ 的服务器。
- 依赖安装使用锁定文件：`server/package-lock.json`、`client/package-lock.json`。
- 密钥来源：本地已生成的线上密钥文件 `.deploy/online-secrets.env`（权限受限，不提交、不粘贴到文档或聊天中），包含应用数据库密码、JWT 密钥和管理员密码三项。若要换管理员密码，改完数据库后要同步该配置。
- 三个值都不与本地开发环境复用；`JWT_SECRET` 长度 64，满足“至少 32 字符随机串”的约定。

## 3. Railway 部署步骤

命令行入口为本机已安装的 Railway CLI（`D:\Codex\tools\railway-v5.74.1\railway.exe`，已登录当前账号）。

1. 建项目与数据库：

   ```powershell
   railway init --name sign-language-learning
   railway add -d mysql
   railway add -s sign-api
   ```

2. 构建前端并把产物放进后端上传目录（Railway 只上传服务根目录内的文件）：

   ```powershell
   Set-Location "D:\Codex\sign-language-learning\client"
   npm ci
   npm run build
   Remove-Item -Recurse -Force "D:\Codex\sign-language-learning\server\client-dist" -ErrorAction SilentlyContinue
   Copy-Item -Recurse "D:\Codex\sign-language-learning\client\dist" "D:\Codex\sign-language-learning\server\client-dist"
   ```

3. 配置 `sign-api` 环境变量（值从密钥文件或 MySQL 服务变量取，不要写进仓库）：

   ```text
   DB_HOST=mysql.railway.internal        DB_PORT=3306
   DB_USER=sign_app                      DB_NAME=sign_language_learning
   DB_PASSWORD=<应用数据库密码>
   JWT_SECRET=<32 字符以上随机串>        JWT_EXPIRES_IN=2h
   CORS_ORIGIN=https://<服务域名>
   CLIENT_DIST_DIR=client-dist           NODE_ENV=production
   ```

   ```powershell
   Set-Location "D:\Codex\sign-language-learning\server"
   railway variable set DB_HOST=mysql.railway.internal DB_PORT=3306 DB_USER=sign_app DB_NAME=sign_language_learning CLIENT_DIST_DIR=client-dist NODE_ENV=production JWT_EXPIRES_IN=2h
   railway variable set DB_PASSWORD --stdin
   railway variable set JWT_SECRET --stdin
   ```

   `railway variable set KEY --stdin` 会读入整段标准输入。本项目踩过一次坑：如果同一次上线把密码重复写入两次，落库值会变成两段拼接（长度翻倍），表现为 `Access denied`。设置完成后用 `railway variable list --json` 只核对**长度**，不要在终端或文档里回显原值。

4. 初始化线上数据库（建库建表 + 应用账号 + 管理员）。一次性服务 `deploy/online-init` 与本地第 3 节等价，脚本是幂等的：已有表不会重建，已存在的管理员不会重复创建。

   ```powershell
   Set-Location "D:\Codex\sign-language-learning\deploy\online-init"
   railway link --project <项目ID>
   railway add -s online-init
   railway variable set MYSQLHOST=mysql.railway.internal MYSQLPORT=3306 MYSQLROOTUSER=root DB_NAME=sign_language_learning APP_DB_USER=sign_app ADMIN_USERNAME=admin ADMIN_NICKNAME=管理员
   railway variable set MYSQLROOTPASSWORD --stdin   # 取 MySQL 服务的 MYSQLPASSWORD
   railway variable set APP_DB_PASSWORD --stdin
   railway variable set ADMIN_PASSWORD --stdin
   railway up --service <online-init 服务ID> --detach --yes
   railway logs --service <online-init 服务ID>
   ```

   期望日志：

   ```text
   已创建 sign_language_learning 的业务表
   应用账号 sign_app 已就绪（仅 DML 权限）
   管理员已创建，ID：1
   初始化结果：{"tables_now":8,"users":1,"words":0,"categories":4}
   ```

   看到结果后立即删除该一次性服务，避免它反复重启：

   ```powershell
   railway service delete --service <online-init 服务ID> --yes
   ```

   注意：MySQL 服务变量里真正的密码字段名是 `MYSQLPASSWORD` / `MYSQL_ROOT_PASSWORD`，不是 `MYSQLROOTPASSWORD`；`railway variable list --json` 取不到键时不要写入空值或字符串 `undefined`。

5. 部署后端并发域名：

   ```powershell
   Set-Location "D:\Codex\sign-language-learning\server"
   railway up --service <sign-api 服务ID> --detach --yes
   railway domain --project <项目ID> --environment production --service <sign-api 服务ID>
   railway variable set CORS_ORIGIN=https://<域名> --service <sign-api 服务ID>
   ```

   `railway domain` 用长参数，`-p` 在该子命令里是 `--port`。`server/railway.json` 提供 `npm start`、健康检查 `/api/categories` 和失败重启策略；`server/.dockerignore` 排除 `node_modules`、`.env`、`*.log` 和 `integration`，凭据文件不会被上传。

## 4. 自有服务器等价部署

若改用自己的 Linux 服务器，保持同样的环境变量语义即可：

1. 安装 Node.js 18.18+ 与 MySQL 8.0.16+，按 `LOCAL_DEPLOYMENT.md` 第 2、3 节初始化数据库与 `sign_app` 账号。
2. `client` 目录 `npm ci && npm run build`，把 `dist` 放到后端可读目录，例如 `/srv/sign-language/client-dist`。
3. `server` 目录 `npm ci --omit=dev`，配置环境变量，其中 `CLIENT_DIST_DIR=/srv/sign-language/client-dist`。
4. 用 systemd 守护：`ExecStart=/usr/bin/node src/server.js`，`EnvironmentFile=/etc/sign-language/env`（权限 `600`），并设置 `PORT`。
5. Nginx 只负责 HTTPS 与反代到 `127.0.0.1:${PORT}`；由于前后端同域，`/api` 不需要额外跨域配置。此时 `CORS_ORIGIN` 填站点自身域名，保持“不使用通配符”的约定。
6. 备份与回滚沿用 `LOCAL_DEPLOYMENT.md` 第 10 节的 `mysqldump --single-transaction`。上线版本回滚 = 重新部署上一个构建产物 + 不执行任何 `DROP`；数据库只增列（如 `caption_url` 用 `database/add-caption-url.sql`、`image_url` 用 `database/add-image-url.sql`），不做破坏性变更。

## 5. 已有线上库升级（2026-11-21 已完成）

2026-11-20 完成的管理后台、主/子管理员、操作日志、自动配图、学习示范词库、多题型自测、游客模式和错题本已于 2026-11-21 发布到线上。执行顺序如下，可作为后续同类升级的复核清单；正式操作前仍须先备份：

1. **备份**：使用 Railway MySQL 的备份/快照，或在可访问数据库的环境执行 `mysqldump --single-transaction`。
2. **执行迁移**：`sign_app` 只有 DML 权限，迁移必须用 root 执行，顺序如下：
   - `database/add-image-url.sql`（若尚未添加 `image_url`）
   - `database/add-admin-stats-log.sql`（`sub_admin` 角色、`operation_log`、`test_attempt`）
   - `database/add-multitype-quiz.sql`（14 个分类、`sign_test.type/option_*`、`test_attempt` 新增字段、`wrong_question`）

   可直接在 Railway MySQL 查询控制台逐个执行。迁移只增列/建表并更新分类，不删除业务数据；执行前仍须备份。
3. **挂载上传目录**：为 `sign-api` 服务创建 Railway Volume 并挂载到 `/app/uploads`（与 `server` 根目录一致）。未挂载时图片仍可上传，但重新部署后会丢失。
4. **导入示范词库（可选）**：若比赛演示需要现成词条和题库，在可访问线上数据库的环境设置与线上一致的 `DB_*` 变量后运行 `database/standard-vocab/seed.mjs`；共 240 个词条、1,200 道题。释义由项目编写，不是官方教材释义；脚本不会覆盖已上传图片。若只导入授权素材，跳过此步，改用后台 CSV 导入。
5. **部署新版本**：重新构建前端并同步 `server/client-dist`，再 `railway up`。构建前确认 `client/public/qa-login.html` 之类临时文件不存在。
6. **验收**：
   - 主管理员登录后能进入“词条管理 / 批量导入 / 用户与角色 / 操作日志”；子管理员登录后只看到前两项，直接访问 `/admin/users`、`/admin/logs` 会返回 401。
   - 游客可浏览词条和完成自测，提交返回 `persisted:false`；登录后自测才写入记录和错题本。
   - 多题型抽题覆盖看词选释义、看释义选词、释义填词、补全释义、实操练习；实操题不计分。
   - 个人中心显示正确率、自测次数、实操练习数、待复习错题和最近记录；错题本可移除，重新答对会标记为已掌握。
   - 上传一张示意图后刷新页面图片仍可访问；导出 CSV 能正常打开且包含 BOM。
7. **自动配图**：需要容器可出网访问 `www.bing.com` 及图片站点，无需新增 API Key、环境变量或依赖。公开接口 `GET /api/sign-words/:id/auto-image` 会在学习页/自测页遇到占位图时按需补图，按 IP 限制每分钟 60 次、外部搜索 2 路并发，失败缓存 10 分钟；后台新增、逐条和批量补图沿用同一检索服务。若平台限制出网或目标站点拒绝请求，接口仍返回成功，但图片统一回退 `/test-images/placeholder-sign.svg`，不影响词条与页面；可在本地预先配图后再导入，或上传自有图片。自动配图不会写入 `uploads/`，因此**不改变第 3 步的持久卷要求**；网络图片地址仍可能失效，前端会回退占位图。远程图片版权归原作者所有，仅用于本次比赛演示，请核对授权后替换。

## 6. 本次线上验证结果

### 2026-11-26 整句翻译与识图找词上线复验（当前线上版本）

本次没有数据库结构变更：整句翻译沿用 `translate_history` 表，识图使用随代码发布的静态索引 `server/src/data/image-index.json`（240 条，约 988KB）；上传目录与持久卷保持不变。部署仍为 `railway up`（服务 `sign-api`），前端产物同步到 `server/client-dist` 后一起上传。

| 检查项 | 结果 |
| --- | --- |
| `GET /api/sign2text/meta` | `code:200`，`size:32`、`length:1024`、`count:240`、`mode:"diagram-index"` |
| 游客整句翻译 | “请慢一点，谢谢。”返回 `sign / punctuation / sign / punctuation` 四段，`saved:false`、`historyId:null`，未写历史 |
| 登录翻译历史 | 管理员账号翻译“你好，谢谢。”返回 `saved:true`、数字 `historyId`；`GET /api/translate/history` 命中该记录（4 段） |
| 识图接口 | 用索引中“谢谢”的原图指纹调用 `/api/sign2text/recognize`，`bestScore:1`，返回“谢谢” |
| 公网浏览器上传识图 | 在 `/translate` 选择“识图找词”标签，上传线上“谢谢”图示：返回 1 个候选、相似度 92.6%、标签“较为相似”，图片正常加载；“加入识别结果”后文本框显示“谢谢” |
| 配图完整性 | 分页遍历线上 240 个词条，`imageUrl` 全部非空，240/240 图片 URL 返回 200，0 个缺失或损坏 |
| 学习页类型标注 | `你好` 等组合示意词条卡片显示“组合示意”标签，图片自带词素拆分说明，释义写明“非官方整词标准打法” |
| 授权页 | `/credits` 已新增“本站生成的示意与说明卡”章节，组合示意 33、近义/相关 5、字母说明卡 26，更新日期 2026-11-26 |
| 前端产物 | 首页引用 `assets/index-Co2MEhMC.js`（本次构建） |
| 浏览器控制台 | 翻译、识图、授权页与学习页操作过程中无错误、无警告 |

摄像头通道在自动化浏览器中没有可用设备，未做真机拍摄验证；其代码路径与上传共用同一套浏览器端指纹计算和识别接口，失败时会提示改用上传图片。

### 2026-11-21 升级后复验（历史记录）

通过 Railway 临时 TCP 代理完成迁移、备份和导入，验证后已删除代理，数据库恢复为仅私有网络可达。公网实测结果（HTTP 状态码与响应体 `code` 一致）：

| 检查项 | 结果 |
| --- | --- |
| `GET /`、`GET /learn`、新构建 `assets/index-*.js` | 200，首页引用本次新构建 |
| `GET /api/categories` | `code:200`，14 个分类 |
| `GET /api/sign-words` | `total:240`；关键词“你好”命中 2 条 |
| 五题型抽题 | 5 题覆盖看词选释义、看释义选词、释义填词、补全释义、实操练习，答案字段未泄露 |
| 游客提交 | `persisted:false`、`attemptId:null`，数据库未新增记录 |
| 未登录统计 | HTTP 401；管理员统计返回 `code:200`，初始值全为 0 |
| 管理员登录与图片上传 | 登录 `code:200`；上传 1x1 PNG 返回 `/uploads/...` 并可读取，操作日志 +1 |
| 登录用户完整链路 | 临时账号提交 5 道填空题：`persisted:true`、`score:0`；统计 `attemptCount:1`、`wrongCount:5`；错题本 5 条；验证后删除账号，记录级联清零 |
| 上传持久性 | 重新部署后同一 `/uploads/...png` 仍返回 200（70 字节），持久卷挂载正确 |
| 公开自动配图接口 | `GET /api/sign-words/:id/auto-image` 返回 `code:200`，本次搜索未命中，按约定回退占位图且未写入错误图片 |
| 统一占位图、非法参数 | `/test-images/placeholder-sign.svg` 200；`count=99` 返回 `code:400` |
| 线上数据（验收清理后） | 词条 240、题目 1,200、分类 14、自测记录 0、错题 0；既有 3 个账号保留，未重置密码 |

数据库迁移前已备份到 `D:\Codex\backups\sign_language_learning-online-20261121.sql.gz`（含当时 6 张表与用户数据，已通过 gzip 完整性校验）。本次未导入任何真实手语视频或字幕，240 个词条的视频字段全部为空。

### 2026-11-21 公网浏览器复验（历史记录）

在公网地址用浏览器逐页操作（视口宽度 512px，同时作为窄屏/移动宽度的粗略检查）：

| 检查项 | 结果 |
| --- | --- |
| 首页 | 标题、项目简介、开始学习按钮正常；浏览器控制台无消息 |
| 学习页 | 240 条、27 页；占位图带有 alt 文本和“暂无图片/仅用于比赛演示”提示 |
| 搜索“你好” | 返回 2 条结果 |
| 游客自测 | 生成 10 道混合题型；提交后显示“本次为游客作答，结果未保存”，得分与作答统计正常 |
| 显示与无障碍面板 | 深色 + 特大字号（根字号 20px）+ 高对比度同时生效；页面无横向滚动；`sign_preferences` 正确写入 `localStorage` |
| 面板键盘关闭 | Esc 关闭面板，焦点回到“显示设置”按钮 |
| 访问 `/translate`（未登录） | 重定向到 `/login?redirect=/translate`，路由守卫与回跳参数正确；翻译页本身需登录后查看 |
| 浏览器控制台 | 全流程无错误、无警告 |

窄屏（512px）下首页、学习页、自测页和设置面板均未出现横向溢出；真机移动端与桌面大屏分辨率未用该自动化工具复测。

### 2026-11-21 授权图示导入（历史记录）

公开检索后，没有找到可确认由出版方直接授权、且能逐词对应的国家通用手语视频或字幕，因此未导入视频、字幕或教材正文。选用了一个有明确非商业使用声明的手势图示衍生数据集，导入结果如下：

| 检查项 | 结果 |
| --- | --- |
| 素材来源 | GitHub 仓库 `tuzengji/chinese-sign-language-dictionary`，上游为《国家通用手语词典（全四册）》，仓库声明仅供学习、研究、无障碍技术开发等非商业用途 |
| 授权边界 | 仅用于本次非商业比赛演示；不销售、不收费、不单独分发；不声称获得出版方正式授权；权利人可要求删除。完整说明见 `MATERIALS_LICENSE.md` 与站内 `/credits` 页面 |
| 图片上传 | 172 张不同图示上传到持久卷 `/uploads`，全部返回 200，`Content-Type: image/jpeg` |
| 词条导入 | `POST /api/admin/sign-words/import` 返回 `{totalRows:176, insertedCount:0, updatedCount:176}` |
| 线上配图数量 | `GET /api/sign-words` 分页统计：240 条中 176 条有 `imageUrl`；例如“谢谢”已返回 `/uploads/...jpg` |
| 未配图词条 | 64 条继续显示统一占位图：26 个拉丁字母、20 个日常短句、18 个无对应词目的词（父母、志愿者、做饭、洗碗等）。短句由多个手势组合表达，未用单词图冒充 |
| 视频与字幕 | 240 条 `videoUrl`、`captionUrl` 仍为空；未生成占位字幕 |
| 操作日志 | 图片上传与批量导入写入操作日志，便于审计 |
| 前端部署 | 新增 `/credits` 授权说明页与页脚入口，构建 `assets/index-DbyyfOPY.js` 已上线 |
| 公网页面复验 | `/credits` 四个章节正常渲染；学习页“谢谢”图示加载为 400×277，`alt` 为“谢谢的手势示意图”，下方有“图示来源与授权”链接；无图词条仍回退占位图；浏览器控制台无错误 |
| 图片持久性 | 重新部署后同一 `/uploads/...jpg` 仍返回 200，图示未因部署丢失 |

导入过程与词条级匹配清单保存在 `.deploy/csl-import/`（`manifest.json`、`missing.json`、`import.csv`、`uploaded.json`），授权说明见 `MATERIALS_LICENSE.md`。

### 2026-11-19 首次部署验证（历史记录）

2026-11-19 在公网实例上实测通过：

| 检查项 | 结果 |
| --- | --- |
| `GET /`、`GET /learn`（SPA 兜底）、`GET /assets/index-*.js` | 200 |
| `Content-Security-Policy` | `script-src 'self'`，样式允许内联，媒体允许 HTTPS 授权源 |
| `GET /api/categories` | `code:200`，返回 4 个固定分类 |
| `GET /api/nope` | `code:400`（接口不存在约定未变） |
| 管理员登录 | `code:200`，返回 `token/tokenType/expiresIn/user` |
| 普通用户注册 | `code:200`，注册接口无法创建管理员 |
| 未登录调用导入 | HTTP 401 |
| CSV 导入 1 行 | `code:200`，`{totalRows:1, insertedCount:1, updatedCount:0}` |
| CSV 含非法分类的行 | `code:400 分类99不存在`，词条总数不变（整批回滚有效） |
| 文字转手语 | 命中词条为 `sign` 段，词典外文字原样保留为 `unmatched` 段，`isComplete:false` |
| 翻译历史 | `code:200`，写入 MySQL 且按用户隔离 |
| 收藏 / 标为已学 | `PUT /api/favorites/:wordId`、`PUT /api/progress/:wordId` 返回 200，`captionUrl` 随词条返回 |
| 深色模式、三档字体（16/18/20px） | 在公网页面实测切换成功并持久化到 `localStorage` |
| 显示设置面板 | 可打开、`aria-expanded` 同步、Esc 与外部点击关闭 |
| 浏览器控制台 | 无错误 |

首次部署验证完成后，临时词条、探针用户与验证期翻译历史已通过一次性清理服务删除；当时线上库为 `sign_word=0`。2026-11-21 升级时重新导入了 240 个示范词条和 1,200 道题，当前状态见上一节。

## 7. 尚未完成与注意事项

- 图示素材：176 个词条使用有非商业使用声明的数据集图示（172 张），其余 64 个词条由本站生成组合示意、近义/相关示意或字母说明卡，图上标注类型；线上 240 个词条均有配图。素材只获准用于非商业演示，不构成出版方正式授权；正式运营前需替换为自有或已书面授权的素材。完整边界见 `MATERIALS_LICENSE.md`。
- 线上库仍没有真实手语教学视频与配套字幕：240 个词条的 `video_url`、`caption_url` 全部为空。需要你提供素材文件（或 HTTPS 地址）、对应词条与授权说明后，才能通过后台“词条批量导入”补充；CSV 必填 `category_id,word,difficulty`，可选 `video_url,image_url,caption_url,description`，视频与字幕须为 HTTPS，字幕须为真实配套的 `.vtt`，单次 1–5000 行、文件不超过 5MB。
- 2026-11-20 新增的管理后台、主/子管理员、操作日志、学习统计、高对比度与移动端适配、自动配图、240 词学习示范词库、多题型自测、游客模式和错题本已于 2026-11-21 部署并完成公网复验；2026-11-26 又上线了整句翻译（游客可用、登录保存历史）与基于站内图示指纹的识图找词，并补齐全部 240 个词条的配图与类型标注。本地回归与公网烟测结果分别见 `LOCAL_DEPLOYMENT.md` 和本节。
- 识图找词只检索 240 张站内图示，索引随代码打包，不依赖外部模型或第三方视觉 API；新增/替换词条图片后需重新生成 `server/src/data/image-index.json` 才能参与识别（生成脚本见 `.deploy/csl-import/`）。
- 学习示范词库依据国家通用手语常用词范围自行整理，共 240 条；官方 GF0020-2018 共 5,668 条，目前没有公开、可机器读取的完整词表，且整本内容受版权保护。项目没有复制官方教材内容，释义由项目编写，不能表述为“官方标准释义”。
- 视频倍速（0.75/1/1.25/1.5）、WebVTT 字幕开关与“重复元数据事件不重置字幕状态”是在本地开发服务器完成的；本地跨域字幕测试文件在该自动化浏览器的 texttrack 通道上会挂起，改用同源 `.vtt` 才验证到 `mode=showing` 与 2 条 cue 加载。线上若使用跨域字幕，需要素材站点返回 `Access-Control-Allow-Origin`，否则按钮会正确地提示“字幕文件加载失败”。
- 自动化键盘工具发出的 Enter 按键不会触发原生按钮激活（同一个工具对“查询”按钮也测不出 click 事件），因此 Enter 打开面板这一项只能确认代码走的是原生 `<button type="button">` + `click` 语义，未由该工具验证；Space 打开、方向键选择、Esc 关闭均已实测通过。
- Railway 服务域名是共享的 `up.railway.app`，只适合验收和试用；正式上线建议绑定自有域名并配置证书，同时把数据库纳入定期备份（Railway MySQL 卷快照或 `mysqldump`）。
- 计费与资源：Railway 按用量计费；MySQL 卷 500MB（已用约 171MB），`sign-api` 的 uploads 卷 500MB（当前接近空）。实例空闲会被休眠，首次访问冷启动需要几秒。
- 密钥轮换：如需更换 `JWT_SECRET`，旧 Token 会立即失效，用户需重新登录；更换管理员密码后同步更新 `.deploy/online-secrets.env` 与 Railway 变量，不要把新值写进本文或任何提交文件。
