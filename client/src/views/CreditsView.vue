<template>
  <div class="credits-page">
    <header class="credits-hero">
      <p class="eyebrow">素材来源与授权</p>
      <h1>每一张图、每一段视频，都写清它从哪里来</h1>
      <p class="lede">语桥是非商业比赛演示项目，不销售课程，也不以学习数据变现。本站使用的第三方素材均在此登记来源、授权依据和使用范围；无法确认授权的素材不会上传，缺失时显示统一占位图。</p>
    </header>

    <el-alert
      type="warning"
      :closable="false"
      show-icon
      title="本站不声称获得出版方或原作者的正式商业授权。若你是权利人并认为某处使用不当，请通过项目仓库提出，我们会立即核实并下架。"
    />

    <section aria-labelledby="dict-title">
      <h2 id="dict-title">一、国家通用手语手势图示</h2>
      <dl class="fact-list">
        <div>
          <dt>来源仓库</dt>
          <dd>
            <a href="https://github.com/tuzengji/chinese-sign-language-dictionary" target="_blank" rel="noopener noreferrer">tuzengji/chinese-sign-language-dictionary</a>
            （GitHub，公开仓库）
          </dd>
        </div>
        <div>
          <dt>上游作品</dt>
          <dd>《国家通用手语词典（全四册）》。该仓库声明其数据与图片是从上述词典经程序抽取并结构化的衍生内容，原书及图文版权归原出版方、编制单位及相关权利人所有。</dd>
        </div>
        <div>
          <dt>授权依据</dt>
          <dd>该仓库明确声明“仅供学习、研究与无障碍技术开发等非商业用途使用”，禁止商业用途、付费 App、商业培训和再销售。本站据此在<strong>非商业</strong>范围内使用，并保留署名与来源链接。</dd>
        </div>
        <div>
          <dt>本站使用范围</dt>
          <dd>仅用于本次非商业比赛演示与手语学习展示。该数据集为 176 个词条提供了配图（172 张不同图示）；另有 64 个词条由本站生成说明性图片，来源见下一节。不销售、不投放广告、不提供付费培训，也不将素材单独打包分发。</dd>
        </div>
        <div>
          <dt>处理说明</dt>
          <dd>图片仅做尺寸与格式适配，未改动手势内容。部分词条使用词典中语义最接近的词目配图（例如“男人”对应“男”、“电脑”对应“计算机”），页面仍以本站词条名称为准。</dd>
        </div>
        <div>
          <dt>授权局限</dt>
          <dd>仓库维护者并非原出版方，其声明不能替代出版方的正式授权。因此这些图示仅限本次非商业演示，不构成商用授权；如需正式出版、商业课程或对外收费使用，请另行取得原出版方许可。</dd>
        </div>
      </dl>
    </section>

    <section aria-labelledby="generated-title">
      <h2 id="generated-title">二、本站生成的示意与说明卡（64 个词条）</h2>
      <p>词典数据集中找不到逐词对应图示的词条，由本站用可追溯的组件拼合或文字说明生成，图片上会直接标注类型，避免被误认为官方整词打法：</p>
      <ul>
        <li><strong>组合示意 33 个</strong>：用词典中该词各词素的图示拼成一张对照图，标注“组合示意：词素 A + 词素 B”。它展示的是词素拆分，不是官方认证的整词手势。</li>
        <li><strong>近义/相关示意 5 个</strong>：借用词典中语义最接近的词目图示，并在图上注明“近义/相关示意”及原词目名称。</li>
        <li><strong>字母说明卡 26 个</strong>：依据 1963 年《汉语手指字母方案》的文字描述绘制说明卡，写明指法要点；本站没有授权手形照片，因此不展示可能误导的手形图片。</li>
      </ul>
      <p>这三类图片均由本项目绘制，不含第三方照片；其中引用的词典组件图仍受上文非商业使用范围约束。学习页和识图结果会同时显示词条释义与上述标注。</p>
    </section>

    <section aria-labelledby="auto-title">
      <h2 id="auto-title">三、自动配图检索</h2>
      <p>部分词条没有本地授权图示时，系统会按词条名联网检索示意图，并在页面标注“仅用于本次比赛演示”。检索失败、链接失效或图片加载失败时，统一回退到站内占位图，不伪造手势内容。网络图片版权归原作者所有，若需长期使用，请替换为已授权素材。</p>
    </section>

    <section aria-labelledby="own-title">
      <h2 id="own-title">四、本站原创内容</h2>
      <p>站点界面、交互代码和词条释义由本项目自行编写，用于非商业学习演示。释义不是官方教材原文，也不应被表述为“官方标准释义”。国家通用手语规范 GF0020-2018 收录约 5,668 个词条，完整内容受版权保护，本站未复制其正文。</p>
    </section>

    <section aria-labelledby="scope-title">
      <h2 id="scope-title">五、使用边界与免责声明</h2>
      <ul>
        <li>本站不替代专业手语课程、手语翻译服务或官方认证，词典序列也不等同于完整的语法级手语翻译。</li>
        <li>第三方素材仅用于非商业比赛演示，本站不因展示素材而获得任何商业利益。</li>
        <li>权利人提出异议时，本站将立即停止使用并删除相关内容；联系方式以来源仓库的公开 issue 为准。</li>
        <li>本页是素材登记与授权说明，不构成法律意见。</li>
      </ul>
    </section>

    <p class="updated">最后更新：2026-11-26</p>
  </div>
</template>

<style scoped>
.credits-page { display: grid; gap: 26px; max-width: 980px; padding-bottom: 40px; }
.credits-hero { padding: 42px 44px; border: 1px solid var(--border); border-radius: 24px; background: var(--hero-background); }
.eyebrow { margin: 0 0 14px; color: var(--brand); font-size: 0.86rem; font-weight: 700; letter-spacing: 0.12em; }
h1 { margin: 0; font-size: clamp(1.8rem, 3vw, 2.5rem); line-height: 1.4; }
.lede { margin: 20px 0 0; color: var(--text-secondary); font-size: 1.02rem; line-height: 1.95; }
section { padding: 30px 34px; border: 1px solid var(--border); border-radius: 20px; background: var(--surface); }
h2 { margin: 0 0 16px; font-size: 1.35rem; line-height: 1.5; }
section p, section li { color: var(--text-secondary); line-height: 1.9; }
section p { margin: 0 0 10px; }
section ul { display: grid; gap: 10px; padding-left: 22px; margin: 0; }
.fact-list { display: grid; gap: 16px; margin: 0; }
.fact-list div { display: grid; grid-template-columns: 120px 1fr; gap: 16px; padding-bottom: 14px; border-bottom: 1px dashed var(--border); }
.fact-list div:last-child { padding-bottom: 0; border-bottom: 0; }
dt { color: var(--text); font-weight: 700; line-height: 1.8; }
dd { margin: 0; color: var(--text-secondary); line-height: 1.9; }
a { color: var(--brand); text-decoration: underline; text-underline-offset: 3px; word-break: break-all; }
.updated { margin: 0; color: var(--text-secondary); font-size: 0.86rem; text-align: right; }
@media (max-width: 700px) {
  .credits-hero { padding: 28px 22px; }
  section { padding: 24px 20px; }
  .fact-list div { grid-template-columns: 1fr; gap: 4px; }
}
</style>