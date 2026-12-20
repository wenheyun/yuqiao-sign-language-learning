<script setup>
import { computed, onMounted, ref } from 'vue';
import { ElMessage, ElMessageBox } from 'element-plus';
import { learningApi } from '../api/index.js';
import WordIllustration from './WordIllustration.vue';

const emit = defineEmits(['changed']);
const list = ref([]);
const total = ref(0);
const page = ref(1);
const pageSize = 5;
const loading = ref(false);
const error = ref('');
const busyId = ref(null);

const totalPages = computed(() => Math.max(1, Math.ceil(total.value / pageSize)));

function formatTime(value) {
  return value ? new Date(value).toLocaleString('zh-CN', { hour12: false }) : '—';
}

async function load() {
  loading.value = true;
  error.value = '';
  try {
    const response = await learningApi.wrongBook({ page: page.value, pageSize });
    list.value = response.data.list;
    total.value = response.data.total;
    if (!list.value.length && page.value > 1) {
      page.value = 1;
      await load();
    }
  } catch (loadError) {
    error.value = loadError.message;
  } finally {
    loading.value = false;
  }
}

async function remove(item) {
  try {
    await ElMessageBox.confirm(`确认从错题本中移除“${item.word || '该题'}”吗？`, '移除错题', {
      confirmButtonText: '移除',
      cancelButtonText: '取消',
      type: 'warning',
    });
  } catch {
    return;
  }
  busyId.value = item.id;
  try {
    await learningApi.removeWrong(item.id);
    ElMessage.success('已从错题本移除');
    await load();
    emit('changed');
  } catch (removeError) {
    ElMessage.error(removeError.message);
  } finally {
    busyId.value = null;
  }
}

function changePage(nextPage) {
  page.value = nextPage;
  load();
}

onMounted(load);
defineExpose({ load });
</script>

<template>
  <section class="wrong-book" aria-labelledby="wrong-book-title" aria-live="polite" :aria-busy="loading">
    <div class="wrong-book__head">
      <div>
        <h2 id="wrong-book-title">我的错题本</h2>
        <p class="muted">做错的计分题会自动收录；之后同一题答对会自动移出待复习列表。实操题不计分，不进入错题本。</p>
      </div>
      <el-button text type="primary" @click="load">刷新错题</el-button>
    </div>

    <el-alert v-if="error" type="error" :closable="false" :title="`错题加载失败：${error}`" show-icon role="alert">
      <template #default><el-button size="small" @click="load">重新加载</el-button></template>
    </el-alert>

    <div v-loading="loading" class="wrong-book__body">
      <ol v-if="list.length" class="wrong-list">
        <li v-for="item in list" :key="item.id" class="wrong-item">
          <div class="wrong-item__media">
            <WordIllustration
              :src="item.imageUrl"
              :alt="`${item.word}错题的手势示意图`"
              :word-id="item.wordId"
              auto-lookup
              placeholder-title="暂无示意图"
              placeholder-note="该错题未提供视频或示意图片。"
            />
          </div>
          <div class="wrong-item__content">
            <div class="wrong-item__meta">
              <el-tag size="small" effect="plain">{{ item.typeLabel }}</el-tag>
              <el-tag size="small" effect="plain" type="info">{{ item.categoryName }}</el-tag>
              <span class="muted">答错 {{ item.wrongCount }} 次 · {{ formatTime(item.lastWrongTime) }}</span>
            </div>
            <h3>{{ item.word }}</h3>
            <p class="wrong-item__question">{{ item.question }}</p>
            <p class="muted">你的答案：{{ item.lastAnswer || '未作答' }}；正确答案：{{ item.answer }}</p>
            <p v-if="item.explanation" class="wrong-item__explain">释义：{{ item.explanation }}</p>
          </div>
          <el-button
            :loading="busyId === item.id"
            :aria-label="`从错题本移除：${item.word}`"
            @click="remove(item)"
          >移除</el-button>
        </li>
      </ol>
      <el-empty v-else-if="!loading && !error" description="暂无待复习错题。完成一次自测后，答错的计分题会出现在这里。" />
    </div>

    <div v-if="total > pageSize" class="wrong-pagination">
      <el-pagination
        :current-page="page"
        :page-size="pageSize"
        :total="total"
        layout="prev, pager, next, total"
        background
        @current-change="changePage"
      />
    </div>
  </section>
</template>

<style scoped>
.wrong-book { margin: 20px 0 26px; padding: 20px; border: 1px solid var(--border); border-radius: 16px; background: var(--surface); }
.wrong-book__head { display: flex; flex-wrap: wrap; align-items: flex-start; justify-content: space-between; gap: 8px 16px; }
.wrong-book__head h2 { margin: 0; font-size: 1.2rem; }
.wrong-book__head p { margin: 5px 0 0; font-size: 0.85rem; line-height: 1.7; }
.wrong-book__body { min-height: 100px; margin-top: 14px; }
.wrong-list { display: grid; gap: 14px; margin: 0; padding: 0; list-style: none; }
.wrong-item { display: grid; grid-template-columns: minmax(140px, 200px) minmax(0, 1fr) auto; align-items: start; gap: 16px; padding: 14px; border: 1px solid var(--border); border-radius: 12px; background: var(--surface-soft); }
.wrong-item__media { min-width: 0; }
.wrong-item__meta { display: flex; flex-wrap: wrap; align-items: center; gap: 6px 10px; }
.wrong-item__meta .muted { font-size: 0.78rem; }
.wrong-item h3 { margin: 6px 0; font-size: 1.2rem; overflow-wrap: anywhere; }
.wrong-item__question { margin: 0 0 6px; line-height: 1.7; overflow-wrap: anywhere; }
.wrong-item__content p { line-height: 1.7; }
.wrong-item__explain { margin-bottom: 0; }
.wrong-item > .el-button { margin-left: 0; }
.wrong-pagination { display: flex; justify-content: center; margin-top: 16px; }
@media (max-width: 900px) {
  .wrong-item { grid-template-columns: minmax(120px, 180px) minmax(0, 1fr); }
  .wrong-item > .el-button { grid-column: 2; justify-self: start; }
}
@media (max-width: 600px) {
  .wrong-book { padding: 16px; }
  .wrong-item { grid-template-columns: 1fr; }
  .wrong-item > .el-button { grid-column: 1; width: 100%; }
  .wrong-item__media { max-width: 100%; }
}
</style>
