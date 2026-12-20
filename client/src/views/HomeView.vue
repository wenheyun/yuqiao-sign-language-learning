<script setup>
import { useRouter } from 'vue-router';
import { authState } from '../stores/auth.js';

const router = useRouter();
</script>

<template>
  <div class="home-page">
    <section class="hero" aria-labelledby="home-title">
      <div class="hero-content">
        <p class="eyebrow">非商业 · 国家通用手语学习</p>
        <h1 id="home-title">让沟通多一种表达，<br>让学习多一份从容。</h1>
        <p class="hero-description">从清晰的手语词条开始，结合手势图示、文字释义与可扩展的视频播放，按照自己的节奏学习。也可以通过词典匹配，查看文字对应的手语词汇序列。</p>
        <div class="hero-actions">
          <el-button type="primary" size="large" aria-label="进入初学者学习中心" @click="router.push('/learn')">开始学习</el-button>
          <el-button size="large" aria-label="进入手语翻译中心" @click="router.push('/translate')">试用文字转手语</el-button>
        </div>
        <p v-if="!authState.token" class="guest-note">
          游客可以浏览学习内容。收藏、学习进度和历史记录需要
          <router-link to="/login" aria-label="前往登录以保存学习数据">登录</router-link>，
          没有账号也可以<router-link to="/register" aria-label="前往注册普通用户">注册</router-link>。
        </p>
      </div>
      <div class="hero-visual" role="img" aria-label="由对话线条和手形符号组成的学习示意图">
        <span class="visual-circle circle-one" aria-hidden="true"></span>
        <span class="visual-circle circle-two" aria-hidden="true"></span>
        <div class="communication-card card-left" aria-hidden="true"><span>你</span><i></i><i></i></div>
        <div class="communication-symbol" aria-hidden="true">语</div>
        <div class="communication-card card-right" aria-hidden="true"><span>好</span><i></i><i></i></div>
      </div>
    </section>

    <section class="about-project" aria-labelledby="about-title">
      <div class="about-copy">
        <p class="eyebrow">公益定位</p>
        <h2 id="about-title">为听障沟通搭一座可学习的桥</h2>
        <p>语桥是一个非商业的国家通用手语学习辅助项目，面向听障群体及其家属、公共服务窗口人员和手语初学者。我们希望把词条学习、学习记录和无障碍使用习惯放在同一个清晰、可访问的页面里，让想了解手语的人更容易开始。</p>
        <p>网站不替代专业手语课程、手语翻译服务或官方认证，也不以未经授权的内容冒充真实教学素材。视频、字幕和图示素材都在<router-link to="/credits">素材来源与授权说明</router-link>登记来源；缺少素材时会明确显示占位提示，不编造教学内容。</p>
      </div>
      <ul class="about-points" aria-label="项目原则">
        <li><strong>免费、非商业</strong><span>不设付费课程，不以学习数据做商业变现。</span></li>
        <li><strong>授权优先</strong><span>真实手语视频与释义可追溯，缺失时如实标注。</span></li>
        <li><strong>无障碍共建</strong><span>键盘、读屏、高对比度和字体放大都作为基础能力。</span></li>
      </ul>
    </section>

    <section class="learning-paths" aria-labelledby="paths-title">
      <div class="section-heading">
        <p class="eyebrow">清晰的学习路径</p>
        <h2 id="paths-title">从一个词条，到一次主动表达</h2>
      </div>
      <div class="path-grid">
        <article class="path-card" aria-label="第一步，分类浏览词条">
          <span class="step-number" aria-hidden="true">01</span>
          <h3>分类浏览</h3>
          <p>从字母、数字、日常词汇和短句入手，按分类与难度找到适合自己的内容。</p>
        </article>
        <article class="path-card" aria-label="第二步，观看视频与文字释义">
          <span class="step-number" aria-hidden="true">02</span>
          <h3>观看与理解</h3>
          <p>结合手势图示、视频和文字释义学习，不将词典序列误认为完整的语法级手语翻译。</p>
        </article>
        <article class="path-card" aria-label="第三步，收藏、记录与自测">
          <span class="step-number" aria-hidden="true">03</span>
          <h3>记录与巩固</h3>
          <p>登录后收藏词条、标记已学并通过自测巩固。学习数据只属于当前账号。</p>
        </article>
      </div>
    </section>

    <section class="principles" aria-labelledby="principles-title">
      <div>
        <p class="eyebrow">无障碍优先</p>
        <h2 id="principles-title">按你的需要调整阅读方式</h2>
      </div>
      <ul>
        <li><strong>深色与浅色模式</strong><span>柔和对比，减少视觉疲劳</span></li>
        <li><strong>高对比度</strong><span>强化文字、边框和焦点，适合低视力环境</span></li>
        <li><strong>三档全局字体</strong><span>标准、放大、特大自由切换</span></li>
        <li><strong>完整键盘操作</strong><span>清晰焦点，不依赖鼠标</span></li>
      </ul>
      <p class="settings-hint">点击页面顶部的“显示设置”，即可立即体验。系统也会尊重设备“减少动态效果”的设置。</p>
    </section>
  </div>
</template>

<style scoped>
.hero { display: grid; grid-template-columns: 1.25fr 0.75fr; align-items: center; gap: 56px; min-height: 510px; padding: 48px 54px; overflow: hidden; border: 1px solid var(--border); border-radius: 26px; background: var(--hero-background); }
.eyebrow { margin: 0 0 14px; color: var(--brand); font-size: 0.86rem; font-weight: 700; letter-spacing: 0.12em; }
h1 { margin: 0; font-size: calc(clamp(2.25rem, 4.2vw, 3.7rem) * var(--site-type, 1)); line-height: 1.3; letter-spacing: -0.035em; }
.hero-description { max-width: 680px; margin: 26px 0; color: var(--text-secondary); font-size: 1.05rem; line-height: 1.95; }
.hero-actions { display: flex; flex-wrap: wrap; gap: 12px; }
.hero-actions .el-button { min-width: 150px; min-height: 48px; margin: 0; }
.guest-note { margin: 22px 0 0; color: var(--text-secondary); font-size: 0.9rem; line-height: 1.8; }
.guest-note a { font-weight: 700; text-decoration: underline; text-underline-offset: 3px; }
.hero-visual { position: relative; min-height: 330px; }
.visual-circle { position: absolute; border-radius: 50%; }
.circle-one { inset: 10px 0 0 30px; background: var(--visual-primary); }
.circle-two { right: -45px; bottom: -60px; width: 190px; height: 190px; background: var(--visual-secondary); }
.communication-symbol { position: absolute; top: 100px; left: 50%; z-index: 2; display: grid; place-items: center; width: 116px; height: 116px; transform: translateX(-50%) rotate(-5deg); border: 1px solid var(--border); border-radius: 34px; color: var(--button-text); background: var(--button-bg); box-shadow: 0 18px 45px var(--shadow); font-size: 3rem; font-weight: 700; }
.communication-card { position: absolute; z-index: 3; display: grid; gap: 8px; width: 112px; padding: 18px; border: 1px solid var(--border); border-radius: 18px; background: var(--surface); box-shadow: 0 12px 30px var(--shadow); }
.communication-card span { font-size: 1.6rem; font-weight: 700; }
.communication-card i { display: block; width: 100%; height: 6px; border-radius: 6px; background: var(--border); }
.communication-card i:last-child { width: 65%; }
.card-left { top: 36px; left: 0; transform: rotate(-7deg); }
.card-right { right: -8px; bottom: 32px; transform: rotate(7deg); }
.about-project { display: grid; grid-template-columns: 1.3fr 0.7fr; gap: 34px; margin-top: 30px; padding: 34px; border: 1px solid var(--border); border-radius: 22px; background: var(--surface); }
.about-copy h2 { margin-bottom: 18px; }
.about-copy p:not(.eyebrow) { margin: 0 0 14px; color: var(--text-secondary); line-height: 1.95; }
.about-copy p:last-child { margin-bottom: 0; }
.about-points { display: grid; gap: 12px; align-content: start; padding: 0; margin: 0; list-style: none; }
.about-points li { display: grid; gap: 5px; padding: 15px 16px; border-left: 3px solid var(--brand); background: var(--surface-soft); }
.about-points strong { line-height: 1.5; }
.about-points span { color: var(--text-secondary); font-size: 0.9rem; line-height: 1.7; }
.learning-paths { padding: 64px 0 42px; }
.section-heading { margin-bottom: 26px; }
h2 { margin: 0; font-size: 1.8rem; line-height: 1.45; }
.path-grid { display: grid; grid-template-columns: repeat(3, minmax(0, 1fr)); gap: 20px; }
.path-card { position: relative; min-height: 225px; padding: 28px; border: 1px solid var(--border); border-radius: 20px; background: var(--surface); }
.step-number { color: var(--brand); font-size: 0.82rem; font-weight: 800; letter-spacing: 0.12em; }
h3 { margin: 24px 0 12px; font-size: 1.25rem; }
.path-card p { margin: 0; color: var(--text-secondary); line-height: 1.85; }
.principles { padding: 34px; border-radius: 22px; color: var(--text); background: var(--surface-soft); }
.principles ul { display: grid; grid-template-columns: repeat(auto-fit, minmax(190px, 1fr)); gap: 22px; padding: 0; margin: 26px 0 20px; list-style: none; }
.principles li { display: grid; gap: 7px; padding-left: 16px; border-left: 3px solid var(--brand); }
.principles li span, .settings-hint { color: var(--text-secondary); line-height: 1.7; }
.settings-hint { margin: 0; font-size: 0.9rem; }
@media (max-width: 1000px) {
  .hero { grid-template-columns: 1fr; padding: 38px; }
  .hero-visual { display: none; }
  .about-project { grid-template-columns: 1fr; }
  .path-grid { grid-template-columns: 1fr; }
  .path-card { min-height: auto; }
  .principles ul { grid-template-columns: 1fr; }
}
@media (max-width: 600px) {
  .hero { min-height: auto; padding: 28px 22px; border-radius: 20px; }
  h1 { font-size: 2.15rem; }
  .hero-actions { flex-direction: column; }
  .hero-actions .el-button { width: 100%; }
  .about-project { margin-top: 20px; padding: 24px 20px; border-radius: 18px; }
  .learning-paths { padding-top: 42px; }
  .principles { padding: 24px; }
}
</style>
