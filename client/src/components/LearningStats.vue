<script setup>
import { computed, onMounted, ref } from 'vue';
import { statsApi } from '../api/index.js';

const emit = defineEmits(['go-test']);
const loading = ref(false);
const error = ref('');
const stats = ref(null);

const cards = computed(() => {
  const data = stats.value;
  return [
    { label: '已学词条', value: data?.learnedCount ?? '—', unit: '个' },
    { label: '我的收藏', value: data?.favoriteCount ?? '—', unit: '个' },
    { label: '自测正确率', value: data?.accuracy === null || data?.accuracy === undefined ? '—' : data.accuracy, unit: data?.accuracy === null || data?.accuracy === undefined ? '' : '%' },
    { label: '待复习错题', value: data?.wrongCount ?? '—', unit: '道' },
    { label: '自测次数', value: data?.attemptCount ?? '—', unit: '次' },
    { label: '实操练习', value: data?.practicalCount ?? '—', unit: '题' },
  ];
});

const TYPE_NAMES = {
  choice_word: '看词选释义',
  choice_meaning: '看释义选词',
  fill_word: '释义填词',
  fill_meaning: '补全释义',
  practical: '实操',
};

const recentAttempts = computed(() => stats.value?.recentAttempts || []);

function formatTime(value) {
  return value ? new Date(value).toLocaleString('zh-CN', { hour12: false }) : '—';
}

function typeNames(types) {
  return types.map((type) => TYPE_NAMES[type] || type).join('、');
}

const lastAttemptText = computed(() => {
  if (!stats.value?.lastAttemptTime) return '尚未完成自测';
  return `最近自测：${new Date(stats.value.lastAttemptTime).toLocaleString('zh-CN', { hour12: false })}`;
});

async function load() {
  loading.value = true;
  error.value = '';
  try {
    const response = await statsApi.overview();
    stats.value = response.data.stats;
  } catch (loadError) {
    error.value = loadError.message;
  } finally {
    loading.value = false;
  }
}

onMounted(load);
defineExpose({ load });
</script>

<template>
  <section class="learning-stats" aria-labelledby="stats-title" aria-live="polite" :aria-busy="loading">
    <div class="stats-head">
      <div>
        <h2 id="stats-title">学习统计</h2>
        <p class="muted">{{ lastAttemptText }}</p>
      </div>
      <el-button text type="primary" @click="load">刷新统计</el-button>
    </div>

    <el-alert v-if="error" type="error" :closable="false" :title="`统计加载失败：${error}`" show-icon role="alert">
      <template #default><el-button size="small" @click="load">重新加载</el-button></template>
    </el-alert>

    <div v-loading="loading" class="stats-body">
      <dl v-if="stats" class="stats-grid">
        <div v-for="card in cards" :key="card.label" class="stat-card">
          <dt>{{ card.label }}</dt>
          <dd>{{ card.value }}<small v-if="card.unit">{{ card.unit }}</small></dd>
        </div>
      </dl>
      <div v-else-if="!loading && !error" class="stats-empty">
        <p>暂时没有可展示的统计数据。</p>
      </div>
    </div>

    <div v-if="stats && stats.attemptCount === 0" class="stats-callout">
      <p>完成一次随机自测后，这里会累计记录正确率、做题记录与待复习错题。</p>
      <el-button size="small" type="primary" @click="emit('go-test')">去完成一次自测</el-button>
    </div>

    <section v-if="recentAttempts.length" class="attempts" aria-labelledby="attempts-title">
      <h3 id="attempts-title">最近做题记录</h3>
      <ol>
        <li v-for="item in recentAttempts" :key="item.id">
          <span class="attempt-time">{{ formatTime(item.createTime) }}</span>
          <span class="attempt-types">{{ typeNames(item.questionTypes) || '随机自测' }}</span>
          <span>{{ item.correctCount }} / {{ item.totalQuestions }} 题正确</span>
          <strong>{{ item.score }} 分</strong>
          <span v-if="item.practicalCount" class="muted">实操 {{ item.practicalCount }} 题</span>
        </li>
      </ol>
    </section>
    <p class="stats-note">正确率只统计自动判分题；实操练习不计入正确率。错题本与做题记录均保存在服务器，登录后可跨设备查看。</p>
  </section>
</template>

<style scoped>
.learning-stats { margin: 18px 0 24px; padding: 20px; border: 1px solid var(--border); border-radius: 16px; background: var(--surface); }
.stats-head { display: flex; flex-wrap: wrap; align-items: flex-start; justify-content: space-between; gap: 8px 16px; }
.stats-head h2 { margin: 0; font-size: 1.2rem; }
.stats-head p { margin: 5px 0 0; font-size: 0.85rem; }
.stats-body { min-height: 80px; margin-top: 16px; }
.stats-grid { display: grid; grid-template-columns: repeat(6, minmax(0, 1fr)); gap: 12px; margin: 0; }
.stat-card { min-width: 0; padding: 15px; border: 1px solid var(--border); border-radius: 12px; background: var(--surface-soft); }
.stat-card dt { color: var(--text-secondary); font-size: 0.82rem; }
.stat-card dd { margin: 8px 0 0; font-size: clamp(1.45rem, 3vw, 2rem); font-weight: 800; line-height: 1.2; overflow-wrap: anywhere; }
.stat-card small { margin-left: 3px; font-size: 0.8rem; font-weight: 600; }
.stats-empty { padding: 18px; border: 1px dashed var(--border); border-radius: 12px; color: var(--text-secondary); text-align: center; }
.stats-empty p { margin: 0; }
.stats-callout { display: flex; flex-wrap: wrap; align-items: center; justify-content: space-between; gap: 10px; margin-top: 14px; padding: 12px 14px; border: 1px solid var(--border); border-radius: 10px; }
.stats-callout p { margin: 0; }
.attempts { margin-top: 18px; padding-top: 16px; border-top: 1px solid var(--border); }
.attempts h3 { margin: 0 0 10px; font-size: 1rem; }
.attempts ol { display: grid; gap: 8px; margin: 0; padding: 0; list-style: none; }
.attempts li { display: flex; flex-wrap: wrap; align-items: center; gap: 6px 14px; padding: 10px 12px; border: 1px solid var(--border); border-radius: 9px; background: var(--surface-soft); font-size: 0.88rem; }
.attempt-time { color: var(--text-secondary); }
.attempt-types { flex: 1; min-width: 120px; }
.attempts strong { color: var(--brand, #2f8f74); }
.stats-note { margin: 12px 0 0; color: var(--text-secondary); font-size: 0.8rem; line-height: 1.7; }
@media (max-width: 1100px) {
  .stats-grid { grid-template-columns: repeat(3, minmax(0, 1fr)); }
}
@media (max-width: 700px) {
  .learning-stats { padding: 16px; }
  .stats-grid { grid-template-columns: repeat(2, minmax(0, 1fr)); }
  .stats-callout { align-items: stretch; flex-direction: column; }
  .stats-callout .el-button { width: 100%; margin-left: 0; }
  .attempts li { align-items: flex-start; flex-direction: column; gap: 3px; }
}
@media (max-width: 390px) {
  .stats-grid { grid-template-columns: 1fr; }
}
</style>
