# 语桥 · 国家通用手语学习网站接口文档

本文档对应仓库当前代码（`server/src`），适用于本地开发（`http://127.0.0.1:3000`）与线上部署（`https://sign-api-production.up.railway.app`）。所有示例只使用占位值，不包含真实账号、密码或密钥。

## 1. 基础约定

| 项目 | 说明 |
| --- | --- |
| 接口前缀 | `/api` |
| 数据格式 | 请求与响应均为 `application/json`，CSV 导出与上传除外 |
| 认证方式 | `Authorization: Bearer <token>`，登录后获得，默认有效期 2 小时 |
| 字符编码 | UTF-8 |
| 时间格式 | MySQL DATETIME，形如 `2026-11-20 22:13:18` |
| 分页参数 | `page`（1–100000，默认 1）、`pageSize`（1–50，默认 10） |
| 部署形态 | Express 同域托管前端（`CLIENT_DIST_DIR`），静态资源 `/uploads` |

### 1.1 统一响应格式

所有 JSON 接口严格返回以下结构：

```json
{
  "code": 200,
  "msg": "success",
  "data": {}
}
```

- 成功时 HTTP 状态码与 `code` 均为 `200`，`msg` 固定为 `"success"`。
- 失败时 HTTP 状态码与 `code` 一致，`msg` 为可直接展示的中文原因，`data` 通常为 `null`，部分场景携带附加信息（如 CSV 行级错误）。
- 全站仅使用 `200`、`400`、`401`、`500` 四种码：

| code | 含义 | 典型场景 |
| --- | --- | --- |
| 200 | 成功 | 查询、写入、导入成功 |
| 400 | 请求错误 | 参数校验失败、资源不存在、文件超限、业务冲突 |
| 401 | 未登录或无权限 | 缺少/过期令牌、角色权限不足 |
| 500 | 服务端错误 | 数据库异常等未预期错误，响应不含堆栈 |

失败示例：

```json
{ "code": 400, "msg": "词条已存在", "data": null }
```

CSV 行级校验失败示例：

```json
{
  "code": 400,
  "msg": "CSV数据校验失败",
  "data": {
    "errors": [
      { "row": 3, "message": "difficulty必须为1、2或3" }
    ]
  }
}
```

## 2. 角色与权限

| 角色 | 说明 | 权限 |
| --- | --- | --- |
| 游客 | 免登录访问 | 浏览词条、搜索、自测（结果不保存） |
| `user` | 普通用户 | 浏览词条、收藏/学习、自测并保存记录、翻译、查看个人统计与错题本 |
| `sub_admin` | 子管理员 | 普通用户权限 + 词条增删改、CSV 导入导出、图片上传、进入管理后台 |
| `admin` | 主管理员 | 子管理员权限 + 用户角色管理、操作日志、系统级入口 |

游客可浏览公开词条并完成自测，但错题、自测记录和学习统计只在携带有效令牌时写入数据库。

权限由服务端强制校验，并在每次请求时从数据库读取最新角色，旧令牌不会保留已被撤销的权限。

- `requireAuth`：需登录。
- `requireEditor`：允许 `admin`、`sub_admin`。
- `requireAdmin`：仅允许 `admin`。

前端路由守卫与此一致，但仅作体验优化，不能替代服务端校验。

## 3. 认证

### 3.1 注册

`POST /api/auth/register`

请求体：

| 字段 | 类型 | 必填 | 说明 |
| --- | --- | --- | --- |
| username | string | 是 | 3–50 字符，仅字母、数字、下划线 |
| password | string | 是 | 6–72 字符 |
| nickname | string | 否 | 最多 50 字符 |

成功响应 `data.user`：`{ id, username, nickname, role }`。新用户角色固定为 `user`。

### 3.2 登录

`POST /api/auth/login`

请求体：`username`、`password`，规则同上。

成功响应：

```json
{
  "token": "<JWT>",
  "tokenType": "Bearer",
  "expiresIn": "2h",
  "user": { "id": 1, "username": "demo", "nickname": "", "role": "user" }
}
```

账号不存在与密码错误统一返回 `401 账号或密码错误`。登录与注册接口限流：同一来源 15 分钟内最多 20 次。

### 3.3 当前用户

`GET /api/auth/me`（需登录）

返回 `data.user`，与登录响应中的 `user` 相同。页面启动时用它刷新本地缓存的角色。

## 4. 分类

### 4.1 分类列表

`GET /api/categories`（公开）

`data.list`：`[{ id, categoryName, sort }]`，按 `sort`、`id` 升序。

## 5. 词条（公开）

### 5.1 词条列表

`GET /api/sign-words`（公开）

查询参数：

| 参数 | 类型 | 说明 |
| --- | --- | --- |
| keyword | string | 按词条模糊匹配，1–50 字符 |
| categoryId | integer | 分类 ID |
| difficulty | integer | 1 入门 / 2 基础 / 3 进阶 |
| page / pageSize | integer | 分页，见 1.1 |

`data`：`{ list, page, pageSize, total }`。

词条对象：

```json
{
  "id": 1,
  "categoryId": 1,
  "categoryName": "字母",
  "word": "字母A",
  "videoUrl": "",
  "imageUrl": "/test-images/placeholder-letter.svg",
  "captionUrl": "",
  "description": "词条释义",
  "difficulty": 1,
  "createTime": "2026-11-20 10:00:00"
}
```

### 5.2 词条详情

`GET /api/sign-words/:id`（公开）

返回 `data.word`；不存在返回 `400 词条不存在`。

### 5.3 按需补图

`GET /api/sign-words/:id/auto-image`（公开）

学习页和自测页遇到空图片或站内占位图（`/test-images/placeholder-*.svg`）时自动调用，也可由前端手动重试。

- 词条已有真实图片时直接返回，不联网、不修改数据库。
- 图片为空或占位图时，联网检索国家通用手语示意图；命中后写回 `image_url`，后续访问直接使用。
- 未命中、外网不可达或超时会返回 `matched: false`，**不写入占位图**，页面前端显示统一占位图与提示。
- 同一词条的并发请求会合并；失败结果缓存 10 分钟，避免反复请求外部搜索。
- 公开接口按 IP 限制每分钟 60 次；搜索本身最多 2 路并发。
- 远程图片仍可能失效，前端加载失败时会回退占位图。

成功响应：

```json
{
  "imageUrl": "https://img.example.com/sign.jpg",
  "matched": true,
  "cached": false,
  "sourcePage": "https://example.com/article"
}
```

未命中时 `imageUrl` 保留原值（可能为空或占位图），`matched: false`，`sourcePage: ""`；负缓存命中时 `cached: true`。

## 6. 学习进度与收藏（需登录）

### 6.1 我的学习记录

`GET /api/progress?page=&pageSize=`

`data.list[]`：`{ userId, wordId, isLearned, isCollect, lastStudyTime, word, videoUrl, imageUrl, captionUrl, difficulty, categoryName }`。

### 6.2 标记已学

`PUT /api/progress/:wordId`

请求体：`{ "isLearned": true }`（必须为布尔值）

返回 `data.state`：`{ userId, wordId, isLearned, isCollect, lastStudyTime }`。

### 6.3 我的收藏

`GET /api/favorites?page=&pageSize=`

结构与 6.1 相同，仅返回 `is_collect = 1` 的词条。

### 6.4 收藏 / 取消收藏

`PUT /api/favorites/:wordId`

请求体：`{ "isCollect": true }`

返回 `data.state`。收藏不会更新 `lastStudyTime`。

## 7. 自测（公开；登录后持久化）

游客可抽题、提交并查看本次得分；提交接口不会为游客写入自测记录或错题本。携带有效 Bearer 令牌时，自动保存 `test_attempt` 与 `wrong_question`。

### 7.1 随机抽题

`GET /api/tests?count=5&categoryId=&difficulty=&types=choice_word,choice_meaning`

| 参数 | 类型 | 说明 |
| --- | --- | --- |
| count | integer | 1–20，默认 5 |
| categoryId | integer | 可选，按分类抽题 |
| difficulty | integer | 可选，1 入门 / 2 基础 / 3 进阶 |
| types | string | 可选，逗号分隔的题型；默认全部五种 |

题型：

| type | 含义 | 作答方式 |
| --- | --- | --- |
| `choice_word` | 给词语选释义 | 四选一 |
| `choice_meaning` | 给释义选词语 | 四选一 |
| `fill_word` | 给释义填写词语 | 文本填空 |
| `fill_meaning` | 挖空释义关键词 | 文本填空 |
| `practical` | 对照示意图练习动作 | 勾选已练习，不自动判分 |

- 返回 `data.list[]` 与 `data.types[]`；没有可用题目时返回 `400 当前筛选条件下没有可用题目`。
- 选中多种题型时按题型尽量平均分配再洗牌，避免抽成清一色填空题。
- 题目对象：

```json
{
  "id": 1201,
  "wordId": 240,
  "type": "choice_word",
  "typeLabel": "看词选释义",
  "word": "你好",
  "question": "“你好”的释义是？",
  "videoUrl": "",
  "imageUrl": "/test-images/placeholder-sign.svg",
  "captionUrl": "",
  "options": ["问候语……", "……", "……", "……"],
  "difficulty": 1,
  "categoryId": 3,
  "categoryName": "问候社交"
}
```

- 响应不含正确答案。`choice_meaning` 与 `fill_word` 会把 `word` 置为空字符串，防止题干泄露答案。
- 选择题 `options` 为 4 项；填空题与实操题为空数组。

### 7.2 提交自测

`POST /api/tests/submit`（可选登录）

请求体：

```json
{
  "answers": [
    { "questionId": 1201, "selectedAnswer": "正确释义文本" },
    { "questionId": 1202, "selectedAnswer": "填写的词语" },
    { "questionId": 1203, "practiced": true }
  ]
}
```

- `answers` 为 1–20 项，题目不可重复。
- 选择题的 `selectedAnswer` 必须属于该题选项；填空题 1–255 字符；实操题只需 `practiced: true` 或 `false`，不参与计分。
- 计分题为除实操题外的题目；填空题忽略空格、标点和全半角差异。

成功响应：

```json
{
  "attemptId": 12,
  "persisted": true,
  "totalQuestions": 2,
  "correctCount": 1,
  "practicalCount": 1,
  "score": 50,
  "answers": [
    {
      "questionId": 1201,
      "type": "choice_word",
      "typeLabel": "看词选释义",
      "selectedAnswer": "正确释义文本",
      "isPractical": false,
      "isCorrect": true,
      "correctAnswer": "正确释义文本",
      "word": "你好",
      "explanation": "问候语……",
      "imageUrl": "/test-images/placeholder-sign.svg"
    }
  ]
}
```

- 游客提交时 `attemptId` 为 `null`、`persisted` 为 `false`，不会写入任何学习数据。
- 登录提交时 `attemptId` 为记录 ID、`persisted` 为 `true`；答错题写入错题本，答对已有错题会标记为已掌握。
- `score` 为计分题正确率（0–100 整数）；只有实操题时 `totalQuestions` 为 0、`score` 为 0。

### 7.3 我的自测记录（需登录）

`GET /api/tests/attempts`

返回最近 10 次记录：

```json
{
  "list": [
    {
      "id": 12,
      "totalQuestions": 8,
      "correctCount": 6,
      "practicalCount": 2,
      "questionTypes": ["choice_word", "fill_word", "practical"],
      "score": 75,
      "createTime": "2026-11-20 22:13:18"
    }
  ]
}
```

### 7.4 错题本（需登录）

`GET /api/tests/wrong-book?page=&pageSize=`

只返回未掌握的错题，按最近答错时间倒序。`data.list[]`：

```json
{
  "id": 5,
  "testId": 1201,
  "type": "fill_word",
  "typeLabel": "释义填词",
  "question": "释义：“……”，请填写对应的词语。",
  "answer": "你好",
  "lastAnswer": "错误答案",
  "wrongCount": 2,
  "lastWrongTime": "2026-11-20 22:13:18",
  "wordId": 240,
  "word": "你好",
  "imageUrl": "/test-images/placeholder-sign.svg",
  "videoUrl": "",
  "captionUrl": "",
  "explanation": "问候语……",
  "categoryName": "问候社交"
}
```

### 7.5 移除错题（需登录）

`DELETE /api/tests/wrong-book/:id`

删除本人指定错题记录，返回 `data.removed: true`；记录不存在或不属于本人时返回 `400 错题记录不存在`。

## 8. 整句翻译与识图找词

两个功能游客都能直接使用；翻译历史只对登录用户保存。

### 8.1 发起整句翻译

`POST /api/translate`（可选登录）

请求体：`{ "text": "请慢一点，谢谢。" }`（1–200 字符）

采用词典最长匹配：先匹配完整词条，再匹配字母、数字和同义说法；标点、语气词、空白分别标记，未命中内容原样保留，绝不伪造手语动作。

响应 `data`：

```json
{
  "historyId": null,
  "saved": false,
  "inputText": "请慢一点，谢谢。",
  "segments": [
    {
      "type": "sign",
      "text": "请慢一点",
      "wordId": 231,
      "imageUrl": "/uploads/xxx.jpg",
      "videoUrl": "",
      "captionUrl": "",
      "description": "词条释义",
      "difficulty": 1,
      "matchedText": "请慢一点",
      "source": "word"
    },
    { "type": "punctuation", "text": "，" },
    { "type": "sign", "text": "谢谢", "wordId": 8, "source": "word" }
  ],
  "isComplete": true,
  "hasSigns": true,
  "matchedCount": 2,
  "unmatchedCount": 0,
  "omittedCount": 0,
  "punctuationCount": 2,
  "inputLength": 8,
  "aliasesUsed": [],
  "notes": ["按最长词条优先匹配，共命中 2 个词条。", "标点保留为分句提示，实际打手语时可停顿代替。"],
  "strategy": "longest-match"
}
```

`segments[].type`：

| 取值 | 含义 |
| --- | --- |
| `sign` | 命中词条；`source` 为 `word`（完整词条）或 `alias`（字母/数字/同义说法），别名命中时带 `aliasFrom` 与 `matchedText` |
| `punctuation` | 标点，作为分句提示 |
| `omitted` | 语气词（的了吗呢吧等），按手语习惯省略 |
| `unmatched` | 词典外文字，原样保留并提示 |
| `separator` | 空白分隔 |

`aliasesUsed[]`：`{ original, word, source }`，列出实际发生的别名替换。游客调用同样返回完整结果，但 `saved:false`、`historyId:null`，不写数据库。

### 8.2 翻译历史（需登录）

`GET /api/translate/history?page=&pageSize=`

`data`：`{ list, page, pageSize, total }`，`list[]` 为 `{ id, inputText, result, createTime }`，`result` 结构与 8.1 的返回一致（不含 `saved`/`historyId`）。

### 8.3 识图索引信息

`GET /api/sign2text/meta`

返回 `data`：`{ size: 32, length: 1024, count: 240, generatedAt, mode: "diagram-index", privacy, scope }`。

### 8.4 识图找词

`POST /api/sign2text/recognize`（也接受 `POST /api/sign2text`，无需登录，60 次/分钟）

请求体：`{ "vectors": [[1024 个 0–255 整数], ...] }`，最多 5 组，对应同一张图的不同裁切。浏览器在本地把图片缩放成 32×32 灰度图，**原图不上传、不保存**。

响应 `data`（命中）：

```json
{
  "implemented": true,
  "mode": "diagram-index",
  "indexSize": 240,
  "matched": true,
  "matches": [
    { "wordId": 8, "word": "谢谢", "imageUrl": "/uploads/xxx.jpg", "score": 0.9912, "confidence": "high" }
  ],
  "bestScore": 0.9912,
  "confidence": "high",
  "ambiguous": false,
  "notice": "结果按图示相似度排序；识图只做站内图示检索，不能替代真人辨认，请点开词条核对。",
  "privacy": "仅接收灰度指纹，原图未上传。"
}
```

未命中时 `matched:false`、`matches:[]`，`confidence:"none"`。`ambiguous:true` 表示多个词条共用相同或极近的图示，需要人工确认。阈值按 Pearson 相关系数 0.7 起算，只做 240 张站内图示检索，不是通用真人手语照片识别。

## 9. 学习统计（需登录）

`GET /api/stats/overview`

`data.stats`：

| 字段 | 类型 | 说明 |
| --- | --- | --- |
| learnedCount | number | 已学词条数 |
| favoriteCount | number | 收藏数 |
| attemptCount | number | 自测次数 |
| totalQuestions | number | 累计计分答题数（不含实操题） |
| correctCount | number | 累计答对数 |
| practicalCount | number | 累计完成实操题数 |
| wrongCount | number | 当前未掌握的错题数 |
| wrongTimes | number | 未掌握错题的累计答错次数 |
| accuracy | number \| null | 正确率（0–100 整数），未自测时为 `null` |
| lastAttemptTime | string \| null | 最近一次自测时间 |
| recentAttempts | array | 最近 5 次自测，字段同 7.3 |

无记录时各计数为 `0`，前端展示空状态提示，不显示错误。

## 10. 管理后台 · 词条（admin / sub_admin）

以下接口均需 `Authorization`，且角色为 `admin` 或 `sub_admin`。

### 10.1 管理端词条列表

`GET /api/admin/sign-words?keyword=&categoryId=&difficulty=&page=&pageSize=`

参数与 5.1 相同，返回结构一致，供后台表格与筛选使用。

### 10.2 新增词条

`POST /api/admin/sign-words`

请求体：

| 字段 | 类型 | 必填 | 说明 |
| --- | --- | --- | --- |
| categoryId | integer | 是 | 必须为已存在分类 |
| word | string | 是 | 1–100 字符，全站唯一 |
| difficulty | integer | 是 | 1 / 2 / 3 |
| videoUrl | string | 否 | 站内路径或 HTTPS，≤255 字符 |
| imageUrl | string | 否 | 站内路径或 HTTPS 图片（png/jpg/jpeg/webp/gif/svg），≤500 字符 |
| captionUrl | string | 否 | 站内路径或 HTTPS 的 `.vtt` 字幕，≤500 字符 |
| description | string | 否 | ≤10000 字符 |

返回 `data.word`。词条重复返回 `400 词条已存在`。新增词条会自动生成看词选释义、看释义选词、释义填词和实操题；分类内不足 4 个词条时跳过依赖选项的选择题。

`imageUrl` 留空时，服务端会同步尝试一次自动配图（见 10.9）：命中则写入网络图片地址，未命中或网络异常则写入统一占位图 `/test-images/placeholder-sign.svg`。因此新增无图词条的耗时会随网络状况增加约 1–8 秒；仍可在后台手动替换图片。

### 10.3 词条详情

`GET /api/admin/sign-words/:id`

返回 `data.word`，用于编辑弹窗回填。

### 10.4 编辑词条

`PUT /api/admin/sign-words/:id`

请求体与 10.2 相同（全量更新）。词条名与其他记录冲突时返回 `400 词条已存在`。释义或分类变化时会同步刷新该词条的选择题与填空题，原题 ID 保持不变；补全释义题在释义仍包含原关键词时同步更新，否则删除，避免保留泄露旧内容的题目。

### 10.5 删除词条

`DELETE /api/admin/sign-words/:id`

在事务中先删除该词条关联的自测题，再删除词条。返回 `data.deletedId`。

### 10.6 导出 CSV

`GET /api/admin/sign-words/export`

- 返回 `text/csv; charset=utf-8`，`Content-Disposition: attachment; filename="sign-words-YYYYMMDD.csv"`，`Cache-Control: no-store`。
- 内容为全部词条，带 UTF-8 BOM，字段全部加双引号、逗号分隔、CRLF 换行，可直接用 Excel 打开。
- 表头固定为：`category_id,word,video_url,image_url,caption_url,description,difficulty`。
- 导出行为会写入操作日志（`word.export`），不记录 CSV 内容。

### 10.7 导入 CSV

`POST /api/admin/sign-words/import`

- `multipart/form-data`，文件字段名 `file`，扩展名 `.csv`，最大 5MB，单次最多 5000 行。
- 必须是 UTF-8；表头必须包含 `category_id`、`word`、`difficulty`，可选 `video_url`、`image_url`、`caption_url`、`description`，不接受其他列。
- 任一行校验失败则整批不写入，并在 `data.errors` 中返回前 50 条错误（`row` 从 2 开始，对应文件行号）。
- 全部通过后整批事务写入；`word` 已存在时更新（`ON DUPLICATE KEY UPDATE`），不会重复插入。
- 导入完成后按词条自动同步题库：新增词条立即生成看词选释义、看释义选词、释义填词与实操题；分类内不足 4 个词条时跳过依赖选项的选择题。
- 文件内 `word` 不允许重复（不区分大小写和重音）。

成功响应：

```json
{ "totalRows": 20, "insertedCount": 18, "updatedCount": 2 }
```

### 10.8 上传词条图片

`POST /api/admin/uploads/image`

- `multipart/form-data`，字段名 `image`，最大 2MB。
- 支持 PNG / JPEG / WebP / GIF，除扩展名与 MIME 外还会校验文件魔数。
- 文件以随机名保存在服务端 `uploads/` 目录，返回：

```json
{ "url": "/uploads/1720000000000-xxxxxxxx.png", "fileName": "1720000000000-xxxxxxxx.png", "size": 12345 }
```

- 将返回的 `url` 填入词条 `imageUrl` 即可。上传行为写入日志（`word.image_upload`）。
- 线上部署需为 `uploads/` 挂载持久卷，否则重启后图片丢失。

### 10.9 单个词条自动配图

`POST /api/admin/sign-words/:id/auto-image`

为指定词条联网检索国家通用手语示意图片，并直接写入该词条的 `image_url`。适用于编辑页或列表里逐条补图。

- 检索词依次为“<词条> 手语 图解”“<词条> 手语 动作”“<词条> 国家通用手语”。
- 只接受 HTTPS 公网图片：拒绝私有/回环地址、非 443 端口、带账号密码的地址；每一跳重定向都会重新校验；最多 3 次跳转。
- 入库前用站点 Referer 发起 Range GET，校验状态码与 PNG/JPEG/GIF/WebP 魔数；403（防盗链）、超时、非图片内容都会被拒绝。
- 读取 PNG/JPEG/GIF 头部尺寸，排除高宽比大于 1.6 的整页书扫描或宽高比小于 1/3 的极端长图，避免卡片中只显示图片局部。
- 只保留标题包含完整词条且明确与手语相关的结果，并排除字体字帖、图标、APP 下载、视频封面、图库站等无关图片。
- 命中与未命中都会写入词条：命中写网络图片地址，未命中统一写 `/test-images/placeholder-sign.svg`。

成功响应：

```json
{
  "word": { "id": 12, "word": "学习", "imageUrl": "https://example.com/sign.jpg", "..." : "..." },
  "matched": true,
  "imageUrl": "https://example.com/sign.jpg",
  "sourcePage": "https://example.com/article",
  "query": "学习 手语 图解"
}
```

未命中时 `matched` 为 `false`，`imageUrl` 为占位图路径，`sourcePage` 与 `query` 为空字符串。词条不存在返回 `400 词条不存在`。操作写入日志（`word.auto_image`）。

### 10.10 批量自动配图

`POST /api/admin/sign-words/auto-images`

为缺少真实图片的词条批量自动配图：`image_url` 为空，或仍是旧版分类占位图（`/test-images/placeholder-*.svg` 但不是统一占位图）。已有真实图片或已回退为统一占位图的词条不会被覆盖，避免重复搜索。

请求体：`{ "limit": 5 }`，可选，默认 5，必须为 1–10 的整数。

- 每次最多处理 `limit` 条，两条并发；前端可循环调用直到 `remaining` 为 0。
- 每条词条独立处理：命中写网络图片地址，失败写统一占位图；单条失败不影响整批。
- 耗时取决于外网搜索与图片校验，一般每条 1–8 秒。

成功响应：

```json
{
  "processed": 5,
  "matchedCount": 3,
  "fallbackCount": 2,
  "remaining": 0,
  "items": [
    { "id": 1, "word": "你好", "imageUrl": "https://...", "matched": true, "sourcePage": "https://..." }
  ]
}
```

操作写入日志（`word.auto_image`，目标为 `batch`）。CSV 批量导入不会自动联网配图，以免一次性触发大量外部请求；导入后可在“词条管理”点击“为缺图词条自动配图”。

> 自动配图仅用于本次比赛演示。网络图片版权归原作者所有，请核对授权后替换为自有素材；服务器无法访问外网时全部回退统一占位图，不影响词条与页面使用。

## 11. 管理后台 · 系统（仅 admin）

### 11.1 操作日志

`GET /api/admin/logs?keyword=&action=&page=&pageSize=`

- `keyword`：模糊匹配操作者账号、目标 ID、详情。
- `action`：精确匹配动作名。

`data.list[]`：

```json
{
  "id": 1,
  "userId": 1,
  "username": "admin",
  "role": "admin",
  "action": "word.update",
  "targetType": "sign_word",
  "targetId": "3",
  "detail": "修改词条「你好」",
  "ip": "127.0.0.1",
  "createTime": "2026-11-20 22:13:18"
}
```

记录的动作为：

| action | 触发操作 |
| --- | --- |
| `word.create` | 新增词条 |
| `word.update` | 编辑词条 |
| `word.delete` | 删除词条及关联题目 |
| `word.import` | CSV 导入 |
| `word.export` | CSV 导出 |
| `word.image_upload` | 上传词条图片 |
| `word.auto_image` | 自动配图（单条、新增词条或批量） |
| `user.role_update` | 调整用户角色 |

日志不会记录密码、令牌或 CSV 文件内容。审计写入失败只输出服务端错误，不影响主业务结果。

### 11.2 用户列表

`GET /api/admin/users?keyword=&role=&page=&pageSize=`

- `role` 可选 `user` / `sub_admin` / `admin`。
- 按主管理员、子管理员、普通用户排序。
- `data.list[]`：`{ id, username, nickname, role, createTime }`，绝不返回密码哈希。

### 11.3 调整用户角色

`PUT /api/admin/users/:id/role`

请求体：`{ "role": "sub_admin" }` 或 `{ "role": "user" }`。

限制：

- 只能调整为 `user` 或 `sub_admin`，不能授予 `admin`。
- 不能修改自己的角色。
- 主管理员账号不能被修改。
- 角色未变化时直接返回当前用户信息，不写日志。

成功返回 `data.user`（公开字段）。

## 12. 常见错误速查

| 场景 | 响应 |
| --- | --- |
| 未携带令牌 | `401 请先登录` |
| 令牌过期或伪造 | `401 登录状态无效或已过期` |
| 普通用户访问管理接口 | `401 需要词条管理权限` |
| 子管理员访问日志/用户接口 | `401 需要主管理员权限` |
| 参数长度/类型不符 | `400 <字段名>长度必须为...` / `400 <字段名>必须为整数` |
| 图片超过 2MB | `400 图片不能超过2MB` |
| CSV 超过 5MB | `400 CSV文件不能超过5MB` |
| 识图指纹缺失或长度不是 1024 | `400 请提供图像指纹 vectors` / `400 第 1 组图像指纹长度必须为 1024` |
| 识图请求超过每分钟 60 次 | `400 识图请求过于频繁，请稍后再试` |
| 接口不存在 | `400 接口不存在` |
| 未预期异常 | `500 服务器内部错误`（不返回堆栈） |

## 13. 调用示例

```bash
# 登录
curl -X POST http://127.0.0.1:3000/api/auth/login \
  -H "Content-Type: application/json" \
  -d "{\"username\":\"your_account\",\"password\":\"your_password\"}"

# 查询词条
curl "http://127.0.0.1:3000/api/sign-words?keyword=你&page=1&pageSize=10"

# 导出 CSV（需主/子管理员令牌）
curl -H "Authorization: Bearer <token>" \
  -o sign-words.csv \
  http://127.0.0.1:3000/api/admin/sign-words/export

# 上传图片
curl -X POST http://127.0.0.1:3000/api/admin/uploads/image \
  -H "Authorization: Bearer <token>" \
  -F "image=@./example.png"
```

以上示例中的账号、密码和令牌均为占位符，请勿把真实凭据写入脚本或提交到仓库。
