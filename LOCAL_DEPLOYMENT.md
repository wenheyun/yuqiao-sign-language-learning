# 手语学习网站本地部署与联调文档

本文适用于 Windows 10/11，项目目录为 `D:\Codex\sign-language-learning`。示例只使用本地回环地址，不注册 Windows 服务，不向局域网或公网开放端口。

> 本项目不包含真实手语视频素材。导入的 `video_url`、字幕和图片必须来自你拥有合法使用权的素材。当前“文字转手语”是基于 `sign_word` 词典的最长匹配，不是神经网络或完整的手语翻译；“识图找词”只检索 240 张站内图示的灰度指纹，不是通用真人手语照片识别。
>
> 项目内置 240 个“学习示范词条”，依据国家通用手语常用词范围自行整理，释义由项目编写，不是《国家通用手语常用词表》（GF0020-2018）官方教材释义。官方词表共 5,668 条，目前没有公开、可机器读取的完整词表；本项目没有复制受版权保护的整本词表内容。

## 1. 环境要求

- Node.js：建议 20.19+、22.12+ 或本次验证使用的 24.22.1；后端最低要求见 `server/package.json`，Vite 还需要满足其自身 Node.js 要求。
- MySQL：8.0.16+；本次使用 MySQL 8.4.13 LTS，排序规则为 `utf8mb4_0900_ai_ci`。
- Windows x64；MySQL ZIP 若提示缺少运行库，请安装 Microsoft 官方最新 Visual C++ Redistributable for Visual Studio。
- 默认端口：MySQL `3306`、Express `3000`、Vite 开发服务 `5173`、Vite 预览 `4173`。

本文约定便携工具位置：

```text
D:\Codex\tools\node-v24.22.1-win-x64
D:\Codex\tools\mysql-8.4.13-winx64
D:\Codex\.npm
```

若使用其他位置，请同步替换下文路径，不要把相对路径直接照抄到不同的终端工作目录。

## 2. 安装并初始化 MySQL 便携版

已有可用 MySQL 时可跳过下载和解压，但仍需按第 3 节初始化项目数据库。不要在已有业务数据的同名数据库上重复初始化或清空数据目录。

### 2.1 下载与校验

从 [MySQL 官方下载页](https://dev.mysql.com/downloads/mysql/?version=8.4.13) 选择 **Windows (x86, 64-bit), ZIP Archive**，不要选择 Debug Binaries & Test Suite。

- 文件：`mysql-8.4.13-winx64.zip`
- 官方公布 MD5：`7b94489d5524dea9b27097068bea25a8`
- 解压后的目录：`D:\Codex\tools\mysql-8.4.13-winx64`

PowerShell 校验：

```powershell
Get-FileHash "D:\Codex\tools\mysql-8.4.13-winx64.zip" -Algorithm MD5
Expand-Archive "D:\Codex\tools\mysql-8.4.13-winx64.zip" -DestinationPath "D:\Codex\tools"
```

只有输出的 Hash 与官方值一致（忽略大小写）才继续。校验值用于核对文件完整性，不替代官方发布渠道和版本更新策略。

### 2.2 创建配置文件

创建目录：

```powershell
New-Item -ItemType Directory -Force "D:\Codex\tools\mysql-8.4.13-winx64\logs"
New-Item -ItemType Directory -Force "D:\Codex\tools\mysql-8.4.13-winx64\tmp"
$env:TEMP = "D:\Codex\tools\mysql-8.4.13-winx64\tmp"
$env:TMP = $env:TEMP
```

创建 `D:\Codex\tools\mysql-8.4.13-winx64\my.ini`：

```ini
[mysqld]
basedir=D:/Codex/tools/mysql-8.4.13-winx64
datadir=D:/Codex/tools/mysql-8.4.13-winx64/data
port=3306
bind-address=127.0.0.1
mysqlx=OFF
character-set-server=utf8mb4
collation-server=utf8mb4_0900_ai_ci
log-error=D:/Codex/tools/mysql-8.4.13-winx64/logs/error.log
pid-file=D:/Codex/tools/mysql-8.4.13-winx64/mysqld.pid
tmpdir=D:/Codex/tools/mysql-8.4.13-winx64/tmp

[client]
port=3306
default-character-set=utf8mb4
```

首次且仅在 `data` 目录不存在时初始化：

```powershell
& "D:\Codex\tools\mysql-8.4.13-winx64\bin\mysqld.exe" `
  --defaults-file="D:\Codex\tools\mysql-8.4.13-winx64\my.ini" `
  --initialize-insecure --console
```

`--initialize-insecure` 会创建初始无密码的本地 root 账号，因此启动后必须立即按下一步设置密码。不要对已有 `data` 目录再次执行初始化。

### 2.3 启动 MySQL

开发时可保留一个独立 PowerShell 窗口运行：

```powershell
$env:TEMP = "D:\Codex\tools\mysql-8.4.13-winx64\tmp"
$env:TMP = $env:TEMP
& "D:\Codex\tools\mysql-8.4.13-winx64\bin\mysqld.exe" `
  --defaults-file="D:\Codex\tools\mysql-8.4.13-winx64\my.ini" --console
```

也可在当前 PowerShell 后台启动：

```powershell
Start-Process -WindowStyle Hidden `
  -FilePath "D:\Codex\tools\mysql-8.4.13-winx64\bin\mysqld.exe" `
  -ArgumentList '--defaults-file=D:/Codex/tools/mysql-8.4.13-winx64/my.ini','--console'
```

看到 `ready for connections` 表示启动成功。错误详情查看 `logs\error.log`。`--console` 与 `log-error` 同时配置时，具体输出位置以 MySQL 版本行为为准，排查时以 `logs\error.log` 为主。

## 3. 初始化数据库和应用账号

首次启动后，root 尚无密码：

```powershell
& "D:\Codex\tools\mysql-8.4.13-winx64\bin\mysql.exe" `
  --defaults-file="D:\Codex\tools\mysql-8.4.13-winx64\my.ini" -u root
```

在 MySQL 提示符中逐条执行，替换两个高强度密码；密码仅保存在你自己的密码管理器中，不要提交到项目或截图公开：

```sql
ALTER USER 'root'@'localhost' IDENTIFIED BY '替换为独立root密码';
source D:/Codex/sign-language-learning/database/schema.sql;
CREATE USER 'sign_app'@'localhost' IDENTIFIED BY '替换为独立应用数据库密码';
GRANT SELECT, INSERT, UPDATE, DELETE ON sign_language_learning.* TO 'sign_app'@'localhost';
exit;
```

说明：

- `schema.sql` 创建业务表与 14 个固定分类，不执行 `DROP TABLE`，也不包含真实教学视频。当前表包括 `user`、`sign_category`、`sign_word`、`user_progress`、`sign_test`、`wrong_question`、`test_attempt`、`translate_history`、`operation_log`。
- `sign_word` 含可选字段 `caption_url`（真实配套 WebVTT 字幕地址）和 `image_url`（示意图地址，占位图可用于未授权素材的联调）。若数据库是在加入这些字段之前初始化的，先备份，再对已有库执行 `database/add-caption-url.sql` 和 `database/add-image-url.sql`；新建库直接执行 `schema.sql` 即可，不要重复执行迁移。
- 主/子管理员、操作日志与自测成绩记录需要额外的表结构变更。旧库先备份，再执行 `database/add-admin-stats-log.sql`；它会扩展 `user.role` 枚举（新增 `sub_admin`）并创建 `operation_log`、`test_attempt` 两张表。新建库直接执行 `schema.sql` 即包含上述结构。
- 多题型题库需要执行 `database/add-multitype-quiz.sql`。旧库先备份，再由具备 ALTER/CREATE 权限的账号执行；它会更新 14 个分类、扩展 `sign_test.type/option_*`、为 `test_attempt` 增加实操题与题型统计字段，并创建 `wrong_question` 错题表。新建库直接执行 `schema.sql` 已包含这些结构。
- 推荐在空数据库初始化。若表已存在，该脚本不是增量迁移工具，不能直接当作升级脚本使用。
- 后端日常使用 `sign_app`，不需要 root。授予的权限覆盖 CRUD、事务、CSV upsert、管理员创建和学习数据，不含建库建表权限。
- 后续登录 root 时，将 `-u root` 改为 `-u root -p`，按提示输入密码，不要把密码直接写进命令行。

验证：

```powershell
& "D:\Codex\tools\mysql-8.4.13-winx64\bin\mysql.exe" `
  --defaults-file="D:\Codex\tools\mysql-8.4.13-winx64\my.ini" `
  -u sign_app -p -D sign_language_learning -e "SHOW TABLES; SELECT id, category_name, sort FROM sign_category ORDER BY sort;"
```

应看到 `user`、`sign_category`、`sign_word`、`user_progress`、`sign_test`、`wrong_question`、`test_attempt`、`translate_history`、`operation_log` 及 14 个分类。

## 4. 安装 Node.js 依赖

每次打开新 PowerShell 后设置便携 Node.js 和 D 盘 npm 缓存：

```powershell
$env:Path = "D:\Codex\tools\node-v24.22.1-win-x64;$env:Path"
$env:npm_config_cache = "D:\Codex\.npm"
node --version
npm --version
```

分别安装锁定版本依赖：

```powershell
Set-Location "D:\Codex\sign-language-learning\server"
npm ci

Set-Location "D:\Codex\sign-language-learning\client"
npm ci
```

如果使用全局 Node.js，只需省略 PATH 设置。`node_modules` 不应手动复制到其他项目，也不要提交到版本库。

## 5. 配置后端并创建管理员

复制 `server\.env.example` 为 `server\.env`，然后填写真实本地配置：

```powershell
Copy-Item "D:\Codex\sign-language-learning\server\.env.example" `
  "D:\Codex\sign-language-learning\server\.env"
```

示例结构如下，所有 `replace_...` 都必须替换：

```dotenv
PORT=3000
CORS_ORIGIN=http://localhost:5173

DB_HOST=127.0.0.1
DB_PORT=3306
DB_USER=sign_app
DB_PASSWORD=replace_with_sign_app_password
DB_NAME=sign_language_learning

JWT_SECRET=replace_with_at_least_32_random_characters
JWT_EXPIRES_IN=2h

ADMIN_USERNAME=admin
ADMIN_PASSWORD=replace_with_12_to_72_character_admin_password
ADMIN_NICKNAME=管理员
```

注意：

- `JWT_SECRET` 至少 32 个字符，使用密码管理器或密码学随机数生成，不能与管理员密码相同。
- `ADMIN_PASSWORD` 为 12–72 字符；`ADMIN_USERNAME` 只能含字母、数字和下划线，长度 3–50。
- 避免在 dotenv 未加引号的值中使用 ` #`，因为可能被解释为注释。改密后同步修改 `.env`。
- `.env` 已被 `server/.gitignore` 排除，不要提交、发送或写入文档。管理员创建脚本只在本次创建账号时读取管理员配置，此后 Token 密钥和数据库配置仍需保留。

创建管理员：

```powershell
$env:Path = "D:\Codex\tools\node-v24.22.1-win-x64;$env:Path"
Set-Location "D:\Codex\sign-language-learning\server"
npm run create:admin
```

成功会输出管理员 ID。该命令不是幂等更新工具；若账号已存在，不要反复执行，改用一个新的 `ADMIN_USERNAME`，或直接在登录页使用已创建账号。开放注册接口只能创建普通用户，不能创建管理员。

## 6. 启动开发环境

确认 MySQL 已运行，再打开两个 PowerShell 窗口。

后端窗口：

```powershell
$env:Path = "D:\Codex\tools\node-v24.22.1-win-x64;$env:Path"
Set-Location "D:\Codex\sign-language-learning\server"
npm run dev
```

成功信息为 `手语学习后端已启动：http://localhost:3000`。生产式启动使用 `npm start`，调试热重载使用 `npm run dev`。

前端窗口：

```powershell
$env:Path = "D:\Codex\tools\node-v24.22.1-win-x64;$env:Path"
Set-Location "D:\Codex\sign-language-learning\client"
npm run dev
```

访问 <http://localhost:5173>。Vite 将 `/api` 代理到 `http://127.0.0.1:3000`，浏览器不需要直接访问 3000 端口。

登录主管理员或子管理员后可进入“管理后台”。主管理员拥有“词条管理、批量导入、用户与角色、操作日志”四个页面；子管理员只有前两个页面，服务端也会拒绝其访问用户与日志接口。如果修改了端口，必须同步修改 `server/.env` 的 `PORT`、`client/vite.config.js` 的代理目标及 `CORS_ORIGIN`。

## 7. CSV 词条导入

页面：管理员登录 → 词条导入。接口：`POST /api/admin/sign-words/import`，multipart 字段名为 `file`。

规则：

- UTF-8 CSV，可带 UTF-8 BOM；不超过 5MB，1–5000 个数据行。
- 必填表头：`category_id,word,difficulty`；可选：`video_url`、`image_url`、`description`、`caption_url`。
- `video_url`、`image_url` 可留空；留空或图片地址失效时，页面显示“暂无示意图 / 尚未提供授权视频”的占位提示，不会出现空白区域。导入后可到“词条管理”使用“为缺图词条自动配图”（见 7.2）。
- `image_url` 只能是安全的站内 `/...` 路径或 HTTPS 地址，最长 500 字符，扩展名须为 png/jpg/jpeg/webp/gif/svg。站内路径需要由 Web 服务器实际提供；构建时放在 `client/public/` 下的文件会随前端产物一起发布。
- `caption_url` 只能是安全的站内 `/...` 路径或 HTTPS 地址，最长 500 字符，且文件名必须以 `.vtt` 结尾；留空表示该词条没有配套字幕。字幕必须是与视频真实配套的 WebVTT 文件，不能用说明文字或测试文本冒充手语教学字幕。
- `category_id`：`1` 字母、`2` 数字、`3` 问候社交、`4` 短句、`5` 人物称谓、`6` 家庭生活、`7` 饮食起居、`8` 学习工作、`9` 身体健康、`10` 情绪感受、`11` 时间方位、`12` 交通出行、`13` 动作行为、`14` 公共服务。
- `word` 全局唯一且最长 100 个 Unicode 字符；同名词条更新分类、媒体、释义和难度。
- `difficulty` 只能为 `1`、`2`、`3`。
- `video_url` 允许安全的站内 `/...` 路径、HTTPS URL，以及本地开发用 `http://localhost` 或 `http://127.0.0.1`。站内媒体目录还需由 Web 服务器实际提供，后端不会从 CSV 上传视频。
- 任一行校验失败，整次导入回滚；页面最多展示 50 条行级错误。
- CSV 查重遵循当前 MySQL 不区分大小写和重音的排序规则，文件内也不能有冲突词条。

格式示例（不是教学内容，不要作为真实词条导入）：

```csv
category_id,word,video_url,image_url,caption_url,description,difficulty
3,示例词,,/test-images/placeholder-daily.svg,,请替换为经授权的真实素材、字幕与释义,1
```

若文字、逗号、双引号或换行出现在字段内，使用标准 CSV 引号转义；Excel 导出时选择“CSV UTF-8”。

### 7.1 早期非教学测试数据（历史可选，当前库已由 7.3 示范词库替换）

`database/test-data/` 提供一套明确标注“测试数据（非教学）”的 20 条词条，只用于验证数据链路和页面状态；它们不是真实教学内容，不应替代授权素材。

- `words.csv`：20 条词条，覆盖四个分类和三个难度；16 条引用 `client/public/test-images/` 下的分类占位图，4 条故意留空图片以验证兜底提示。
- `import-words.mjs`：读取 `server/.env` 中的管理员账号，通过真实 CSV 导入接口写入，不打印密码或令牌。
- `seed-tests.mjs`：为这些测试词条生成 20 道带“【测试数据】”前缀的自测题，只重建该前缀的题目。
- `verify.mjs`：用一次性 `demo_check` 账号核对分类、数量、搜索、筛选、收藏、学习记录和自测判分；只在本机使用。

顺序执行（需先启动 MySQL 和 Express）：

```powershell
$env:Path = "D:\Codex\tools\node-v24.22.1-win-x64;$env:Path"
node "D:\Codex\sign-language-learning\database\test-data\import-words.mjs"
node "D:\Codex\sign-language-learning\database\test-data\seed-tests.mjs"
node "D:\Codex\sign-language-learning\database\test-data\verify.mjs"
```

本地测试数据不会自动同步到线上；2026-11-21 已单独把 240 个学习示范词条和 1,200 道题导入线上（不覆盖已有图片），线上仍未导入任何真实手语视频素材。

### 7.2 管理后台、角色与图片上传

管理后台入口仅对 `admin`（主管理员）和 `sub_admin`（子管理员）显示：

- 词条管理（`/admin/words`）：筛选、分页、新增、编辑、删除词条，上传示意图，一键导出全部词条 CSV。删除词条会在事务中同时清理关联自测题。
- 批量导入（`/admin/import`）：CSV 导入，规则见第 7 节。
- 用户与角色（`/admin/users`，仅主管理员）：把普通用户提升为子管理员，或把子管理员降回普通用户。不能授予主管理员，不能修改自己或主管理员。
- 操作日志（`/admin/logs`，仅主管理员）：记录词条增删改、导入导出、图片上传和角色调整，含操作者、角色、目标、详情、IP 与时间；不记录密码、令牌或 CSV 内容。

图片上传：`POST /api/admin/uploads/image`，字段名 `image`，支持 PNG/JPEG/WebP/GIF，最大 2MB，服务端会校验文件魔数。文件保存在 `server/uploads/`，通过 `/uploads/<随机文件名>` 访问；`server/.gitignore` 已排除该目录。上传成功后把返回的 `url` 填入词条的“图片地址”即可。

自动配图：

- 页面按需补图：学习页、我的学习和自测页遇到空图片或 `/test-images/placeholder-*.svg` 占位图时，自动调用公开接口 `GET /api/sign-words/:id/auto-image`，命中后直接展示并写回数据库；失败才回退统一占位图并显示说明。收藏、标为已学按钮不受影响。
- 后台触发方式：新增词条时不填图片会自动尝试一次；“词条管理”每行的“自动配图”；工具栏“为缺图词条自动配图”（处理空图片和旧版分类占位图，已回退为统一占位图的词条会跳过，每轮最多 5 条，最多 10 轮）。
- 页面补图为公开接口，按 IP 限制每分钟 60 次，外部搜索最多 2 路并发；同一词条并发请求合并，失败结果缓存 10 分钟。失败不会写入占位图，便于以后重试。
- 服务端通过 Bing 图片搜索抓取公开结果，按“词条 + 手语 图解/动作/国家通用手语”检索，只保留标题含完整词条且明确与手语相关的结果，排除字体字帖、图标、APP、视频封面和图库站。
- 入库前校验 HTTPS、公网 IP、端口、重定向、站点 Referer 与图片魔数；403 防盗链、超时或非图片内容会被丢弃。同时读取图片头部尺寸，排除整页书扫描等极端竖图，优先保证卡片可见。
- 命中写网络图片地址；未命中、外网不可达或图片失效时统一写 `/test-images/placeholder-sign.svg`，前端加载失败也会回退该占位图。
- 需要服务器能够访问外网（Bing 与图片站点）。离线或被墙时功能仍可用，但只会得到占位图；不安装新的 API Key 或第三方依赖。
- 自动配图不改变存储方式：网络图片仍是远程 URL，后续可能失效；上传的图片仍保存在 `server/uploads/`，线上需持久卷。
- 远程图片有版权风险，仅用于本次比赛演示；请核对授权后替换为自有素材。页面页脚、学习页和管理后台均有相应提示。
- CSV 批量导入不会自动联网配图，避免一次导入触发大量外部请求；导入后在“词条管理”点击“为缺图词条自动配图”即可。

许可证与素材边界不变：占位图只能用于界面联调，真实手语视频、字幕和释义必须由你提供并具备合法授权。

### 7.3 学习示范词库与多题型题库

项目内置一套可重复导入的“学习示范词库”：

- 数据源说明：《国家通用手语常用词表》（GF0020-2018）共 5,668 条，目前没有公开、可机器读取的完整官方词表，整本词表内容受版权保护。本项目没有复制整本词表，而是依据其常用词范围自行整理 240 个学习示范词条（204 个常用词 + 26 个手指字母 + 10 个数字），释义由项目编写，**不是官方教材释义**。
- 分类共 14 个：字母、数字、问候社交、短句、人物称谓、家庭生活、饮食起居、学习工作、身体健康、情绪感受、时间方位、交通出行、动作行为、公共服务。
- 每个词条自动生成 5 道题：看词选释义、看释义选词、释义填词、补全释义、实操练习；共 1,200 道题。实操题只展示参考示意图，不自动判分。
- 词条默认不写网络图片，由学习页/自测页按需检索，失败回退统一占位图；脚本重跑不会覆盖管理员已上传的 `image_url`。
- `words.csv` 会同步生成到 `database/standard-vocab/words.csv`，可直接用于后台 CSV 导入或导出备份。

先执行多题型迁移，再运行脚本（需要 MySQL 已启动、`server/.env` 可读）：

```powershell
& "D:\Codex\tools\mysql-8.4.13-winx64\bin\mysql.exe" `
  --defaults-file="D:\Codex\tools\mysql-8.4.13-winx64\my.ini" `
  -u root -p -D sign_language_learning `
  --execute="source D:/Codex/sign-language-learning/database/add-multitype-quiz.sql"

$env:Path = "D:\Codex\tools\node-v24.22.1-win-x64;$env:Path"
node "D:\Codex\sign-language-learning\database\standard-vocab\seed.mjs"
```

脚本在事务中更新分类、按 `word` upsert 词条、按 `(word_id,type)` upsert 题目；可重复执行。不要把脚本输出的连接信息或 `.env` 内容发给他人。

## 8. 构建与本地生产预览

后端无需打包，保留 `src`、`.env` 和生产依赖即可。前端构建：

```powershell
$env:Path = "D:\Codex\tools\node-v24.22.1-win-x64;$env:Path"
Set-Location "D:\Codex\sign-language-learning\client"
npm run build
```

产物位于 `client\dist`。构建后的静态文件不能直接用 `file://` 双击打开，需要 HTTP 服务。保持后端运行后，本地预览：
```powershell
Set-Location "D:\Codex\sign-language-learning\client"
npm run preview
```

访问 <http://localhost:4173>。本项目 `vite.config.js` 为 preview 配置了同样的 `/api` 代理；该预览仅用于本机验收，不是公网生产服务器。

部署到其他 HTTP 服务器时，将 `dist` 作为站点根目录，并配置：

```nginx
location / {
    try_files $uri $uri/ /index.html;
}

location /api/ {
    proxy_pass http://127.0.0.1:3000;
    proxy_set_header Host $host;
    proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for;
}
```

也可以不引入 Nginx，改由 Express 同域托管静态文件：设置 `CLIENT_DIST_DIR` 指向构建产物目录（例如把 `client/dist` 复制为 `server/client-dist` 后填 `client-dist`）。未设置该变量时，Express 仍只对外提供 `/api`，非接口路径继续返回统一的 `400 接口不存在`，本地开发行为不变。线上完整步骤见 `ONLINE_DEPLOYMENT.md`。

同一域名反向代理可避免额外跨域。若前后端分域部署，应在 `CORS_ORIGIN` 中填写精确前端 Origin，多个值用英文逗号分隔；不要使用通配符代替精确配置。公网部署还需 HTTPS、进程守护、数据库备份和系统级安全维护，不能直接把本文的本地实例暴露到公网。

## 9. 测试与真实 MySQL 联调

### 9.1 后端单元测试

单元测试不要求 MySQL：

```powershell
Set-Location "D:\Codex\sign-language-learning\server"
npm test
```

当前共 27 项，覆盖统一响应与错误 JSON、整句翻译的最长匹配/语气词/标点/别名、识图指纹索引与相似度阈值、分页边界、CSV 排序规则查重，以及 Bing 图片结果解析、公网 HTTPS 校验、占位图识别、图片魔数与尺寸识别。

### 9.2 可重复的真实 MySQL 联调

确保 `.env` 指向已初始化数据库、管理员已创建且账号密码正确，然后运行：

```powershell
Set-Location "D:\Codex\sign-language-learning\server"
npm run test:mysql
```

脚本 `server/integration/mysql-check.mjs` 会在随机本地端口启动真实 Express 应用，通过 HTTP 和真实 MySQL 验证：

1. 管理员与普通用户注册登录、角色权限和统一 `code/msg/data`。
2. 普通用户导入和未登录翻译返回 401。
3. CSV 首次导入 3 条、再次导入更新 3 条，及词条列表、搜索、详情。
4. 收藏、收藏列表；只收藏不产生学习记录。
5. 标记已学、学习进度、取消收藏，且收藏状态与学习状态互不覆盖。
6. 最长词条优先、未命中内容原样保留、完整度和命中数。
7. 翻译历史实际写入 MySQL、当前用户查询、不同用户历史隔离。

脚本使用带时间戳的“联调”词条和 `it_` 测试账号，视频地址仅为占位，不是真实素材。无论成功或失败，`finally` 都会尝试删除本次用户、进度、历史和词条；连接池与临时 HTTP 服务随后关闭。管理员和既有业务数据不删除。

如果脚本在数据库初始化前运行而失败，应先修复数据库配置再重试，不要把单元测试通过当作 MySQL 联调通过。

### 9.3 手动验收清单

- 使用管理员账号登录，上传授权素材对应的 UTF-8 CSV，确认新增/更新数量。
- 在学习中心按分类、难度或关键词找到导入词条，打开详情并检查真实视频 URL 是否可访问。
- 退出登录后进入自测，确认游客可以抽题、作答和查看本次分数，但提示“结果未保存”；刷新后个人中心没有该次记录。
- 登录后选择多种题型、分类和难度组卷，确认每类题型均有出现；提交后核对正确率、实操题数、错题本新增记录。
- 重新做对同一道错题，确认错题本对应记录自动标记为已掌握；手工移除错题后刷新不再出现。
- 普通用户收藏、取消收藏、标记已学，刷新页面后在收藏夹和学习记录中核对。
- 输入包含长短词条和词典外文字的文本，检查长词优先、未命中段保留和历史记录。
- 使用另一账号检查收藏、进度和历史不串号。
- 退出登录后访问收藏、进度、翻译历史等受保护功能，应提示登录。

## 10. 数据备份、停止与恢复

备份数据库（在 PowerShell 执行，密码交互输入）：

```powershell
& "D:\Codex\tools\mysql-8.4.13-winx64\bin\mysqldump.exe" `
  --defaults-file="D:\Codex\tools\mysql-8.4.13-winx64\my.ini" `
  -u root -p --single-transaction --routines --triggers `
  --default-character-set=utf8mb4 `
  --result-file="D:\Codex\sign-language-learning-backup.sql" sign_language_learning
```

`--result-file` 避免 PowerShell 重定向可能改变 SQL 文件编码。备份文件含用户和学习数据，应限制访问，不要公开分享。

停止前后端：在各自终端按 `Ctrl+C`。停止 MySQL：

```powershell
& "D:\Codex\tools\mysql-8.4.13-winx64\bin\mysqladmin.exe" `
  --defaults-file="D:\Codex\tools\mysql-8.4.13-winx64\my.ini" -u root -p shutdown
```

不要用强制结束进程或删除 `data` 代替正常停机。恢复备份前先确认目标库和恢复策略；不要无确认覆盖现有数据。

## 11. 常见故障

- **`node`/`npm` 不是命令**：当前终端没有 Node.js PATH，重新执行第 4 节的 `$env:Path = ...`。
- **npm 缓存写到 C 盘**：设置 `$env:npm_config_cache = "D:\Codex\.npm"` 后重开安装命令。
- **MySQL 启动即退出**：检查 `logs\error.log`、VC++ 运行库、my.ini 路径和 3306 是否被占用；可用 `Get-NetTCPConnection -LocalPort 3306 -ErrorAction SilentlyContinue` 检查。
- **`Access denied`**：核对 `DB_USER`/`DB_PASSWORD`，以及 `sign_app@localhost` 是否已创建和授权。不要把管理员网页密码误填成数据库密码。
- **`Unknown database` 或表不存在**：用 root 执行 `source .../schema.sql`，确认 `DB_NAME=sign_language_learning`。
- **管理员创建失败**：检查密码是否 12–72 字符、账号格式及是否重名；数据库唯一冲突不能通过重复运行修复。
- **登录后仍 401**：核对后端 `JWT_SECRET` 是否修改导致旧 Token 失效，退出后重新登录；不要通过关闭鉴权解决。
- **CSV 导入 400**：根据页面行号和原因修正；检查 UTF-8 编码、表头、分类、URL、难度和重复词条。
- **页面 500**：查看 Express 终端错误；通常与数据库连接、SQL 约束或数据状态有关，前端不会把 500 当成功。
- **前端能打开但接口失败**：确认 Express 在 3000，且 Vite 是通过 `npm run dev` 或 `npm run preview` 启动；不要直接打开 dist 的 HTML。
- **视频无法播放**：词条导入成功不代表媒体 URL 有效；检查授权文件的 HTTP 可访问性、格式、浏览器编解码支持和跨域配置。
- **中文乱码**：保持数据库、连接和 CSV 均为 UTF-8；MySQL 表使用 utf8mb4，不要用系统默认 ANSI 保存 CSV。

## 12. 本次验证记录

2026-11-18 已在本机完成以下验证：

- MySQL 8.4.13 官方 ZIP 的 MD5 与官方值一致；数据库仅监听 `127.0.0.1:3306`，六张表和四个分类初始化成功。
- `node integration/mysql-check.mjs` 真实联调全部通过，包括管理员/普通用户权限、CSV 新增与更新、词条查询、收藏/取消收藏、已学/学习记录、最长匹配、未命中保留、历史写入及用户隔离。
- 浏览器通过 Vue 页面和 Vite 代理完成普通用户注册、管理员登录、CSV 页面上传（2 行新增 2 条）、普通用户登录、关键词查询、收藏、标为已学、收藏/学习记录展示、取消收藏、文字转手语及刷新后的历史查询。
- 浏览器联调结束后，测试用户、测试词条、学习进度和翻译历史均清理为 0；自动联调数据也已清理。保留本地管理员账号，不保留任何“联调”教学词条。
- 后端 `node --test` 最终复跑 12 项全部通过。
- 前端 `vite build` 成功，生成 `client/dist`；主入口包约 1,129.92kB（gzip 375.23kB），存在大 chunk 警告，但不影响本次构建和联调结果。
- 生产预览首页返回 HTTP 200，`/api/categories` 经 preview 代理访问真实后端返回 HTTP 200、业务 `code:200` 和 4 个分类。
- 最终页面刷新检查无控制台错误。启动早期曾在后端尚未就绪时出现两条 500 资源错误，服务就绪后全部功能通过，最终检查无错误。

本次没有真实授权手语视频，因此只使用明确标注的占位 URL 验证数据链路，没有声称验证真实视频播放、字幕或教学正确性。真实素材导入后仍需按第 9.3 节检查媒体可访问性和内容授权。

2026-11-20 补充的非教学测试数据验证：

- 执行 `database/add-image-url.sql` 后，`sign_word.image_url` 存在；`schema.sql` 新建库同样包含该字段。
- 通过管理员 CSV 接口导入 20 条“测试数据（非教学）”词条（新增 20、更新 0），分类分布为字母 3、数字 3、日常词汇 10、短句 4；16 条有占位图，4 条故意无图。
- 生成 20 道带“【测试数据】”前缀的自测题；接口核对分类、总数、关键词、分类/难度筛选、收藏、收藏不计入学习记录、学习记录、自测出题与判分全部通过。
- 浏览器核对：列表显示 20 条和分页，关键词“谢谢”命中 1 条；默认占位图正常显示，无图词条显示“暂无示意图 / 该词条尚未提供授权视频或示意图片”；“我的学习”分别显示 3 条收藏和 2 条学习记录；随机自测显示 5 道题（含占位图/占位提示），提交后显示 0 分和 5 条“我的错题”，刷新后错题仍在；页面无控制台错误。
- 后端单元测试 12 项全部通过；前端生产构建成功，`dist/test-images/` 包含四张占位图。

2026-11-20 补充的管理、统计与无障碍验证：

- 执行 `database/add-admin-stats-log.sql` 后，`user.role` 已包含 `sub_admin`，`operation_log` 与 `test_attempt` 建表成功。
- `node integration/admin-check.mjs` 全部通过：主/子管理员登录与权限边界、子管理员词条增删改、图片上传与读取、CSV 导出（含 BOM）与导入、子管理员被拒绝访问日志/用户/角色接口、日志记录不含密码、用户列表不含密码哈希、不能授予主管理员或修改自己、删除词条同时删除题目、降级后权限立即失效。
- 学习统计接口按收藏、已学与自测成绩返回正确计数与正确率；新用户各项为 0。
- 浏览器核对：管理后台导航与角色徽章、词条列表 20 条与筛选、批量导入页、用户与角色页、操作日志页；“我的学习”显示统计卡片与空状态；“高对比度”切换即时生效并可切回标准；首页公益简介与“不替代专业课程/翻译/官方认证”说明。

2026-11-20 补充的自动配图验证：

- 后端 `node --test` 18 项全部通过，包含 Bing 结果解析、损坏 JSON 容错、公网 HTTPS 校验、占位图识别、图片魔数与尺寸识别。
- `node integration/mysql-check.mjs` 与 `node integration/admin-check.mjs` 复跑全部通过，新增词条的自动配图逻辑未影响既有接口与权限断言。
- 新增无图片词条实测：服务端在 1.5 秒内完成检索并回退 `/test-images/placeholder-sign.svg`，操作日志包含 `word.auto_image`；测试词条与日志已清理。
- 页面补图实测：公开接口无需登录；“你好”在约 2.6 秒内命中单幅手语示意图并写回数据库，“字母C”未命中时返回 `matched:false` 且不改写占位图，重复请求命中 10 分钟负缓存并立即返回。
- 浏览器核对：学习页占位卡片自动补图，成功卡片直接显示网络图片，失败卡片显示统一占位图与“未找到可用示意图”提示；收藏、标为已学按钮仍在；页面无控制台错误。
- 前端生产构建成功，`client/dist` 与 `server/client-dist` 均包含 `test-images/placeholder-sign.svg`，且未包含临时登录页或凭据。


- 临时用于浏览器登录的自动登录页已删除，`dist` 重新构建后不包含任何临时登录页或内嵌凭据。

2026-11-20 补充的学习示范词库与多题型自测验证：

- 执行 `database/add-multitype-quiz.sql` 后，`sign_category` 为 14 个分类，`sign_test` 含 `type` 与四个选项字段，`test_attempt` 含 `practical_count`、`question_types`，`wrong_question` 建表成功。
- 执行 `database/standard-vocab/seed.mjs` 后，数据库共 240 个词条、1,200 道题，五种题型各 240 道；`words.csv` 同步生成 240 行，图片字段留空。
- 公开自测：未登录请求 `GET /api/tests` 可返回题目；游客提交 `POST /api/tests/submit` 返回 `persisted:false`、`attemptId:null`，数据库不新增 `test_attempt` 或 `wrong_question`。
- 登录自测：提交后写入自测记录；答错题进入错题本，重新答对后对应记录标记为已掌握；个人中心显示正确率、自测次数、实操练习数、待复习错题与最近记录。
- 组卷均衡：连续抽题均覆盖所选题型；提交答案隐藏逻辑生效，`choice_meaning`/`fill_word` 不提前返回词语。
- 浏览器核对：游客自测横幅、选择题/填空题/实操题混排、无图回退、结果区“未保存”提示；登录后个人中心 50% 正确率、2 次记录和错题本移除按钮正常。
- 后端单元测试 18 项全部通过；MySQL 联调与管理员联调全部通过；测试账号清理后数据库保留 240 个词条、1,200 道题、0 个 QA 用户。
- 本轮本地联调完成后，已于 2026-11-21 将迁移、240 词示范词库、最新前端后端和 `/app/uploads` 持久卷部署到线上，并完成公网复验；实测结果见 `ONLINE_DEPLOYMENT.md` 第 6 节。

2026-11-26 补充的整句翻译与识图验证：

- 后端单元测试 27 项全部通过，新增覆盖最长匹配、语气词省略、标点分句、字母/数字/同义词别名、未命中保留、识图索引元信息、原图指纹回匹配、空白指纹不误报和相近图示提示人工确认。
- 本地 `POST /api/translate` 游客调用返回 `saved:false`、`historyId:null`；“请慢一点，谢谢。”拆为词条、标点和词条，未写历史。登录用户调用写入 `translate_history` 并可在历史接口取回。
- 本地 `POST /api/sign2text/recognize` 用索引中的原图指纹能匹配回对应词条；空白向量返回 `matched:false`，不误报。
- 浏览器上传线上“谢谢”图示，92.6% 相似度命中并加入识别结果；图片识别失败时显示统一占位。
- 学习页 240 个词条均有配图：组合示意 33、近义/相关 5、字母说明卡 26、数据集图示 176；卡片标题旁与图片内均标注类型。

官方参考：[MySQL 8.4 Windows ZIP 手动配置](https://dev.mysql.com/doc/refman/8.4/en/windows-install-archive.html)、[MySQL 8.4 数据目录初始化](https://dev.mysql.com/doc/refman/8.4/en/data-directory-initialization.html)、[Express 路由与静态文件](https://expressjs.com/)。
