<script setup>
import { nextTick, onMounted, reactive, ref } from 'vue';
import { useRoute, useRouter } from 'vue-router';
import { ElMessage } from 'element-plus';
import { learningApi } from '../api/index.js';
import { authState } from '../stores/auth.js';
import WordCard from '../components/WordCard.vue';
import SelfTest from '../components/SelfTest.vue';
import LearningStats from '../components/LearningStats.vue';
import WrongBook from '../components/WrongBook.vue';

const router = useRouter();
const route = useRoute();
const activeTab = ref('library');
const statsRef = ref();
const wrongBookRef = ref();
const categories = ref([]);
const words = ref([]);
const loading = ref(false);
const total = ref(0);
const busyWordId = ref(null);
const filters = reactive({ page: 1, pageSize: 9, categoryId: undefined, difficulty: undefined, keyword: '' });
const personalMode = ref('favorites');
const personalWords = ref([]);
const personalTotal = ref(0);
const personalPage = ref(1);
const personalLoading = ref(false);

async function loadCategories() {
  try {
    const response = await learningApi.categories();
    categories.value = response.data.list;
  } catch (error) {
    ElMessage.error(error.message);
  }
}

async function loadWords() {
  loading.value = true;
  try {
    const response = await learningApi.words({
      ...filters,
      categoryId: filters.categoryId || undefined,
      difficulty: filters.difficulty || undefined,
      keyword: filters.keyword || undefined,
    });
    words.value = response.data.list;
    total.value = response.data.total;
  } catch (error) {
    ElMessage.error(error.message);
  } finally {
    loading.value = false;
  }
}

function search() {
  filters.page = 1;
  loadWords();
}

async function loadPersonal() {
  if (!authState.token) {
    personalWords.value = [];
    personalTotal.value = 0;
    return;
  }
  personalLoading.value = true;
  try {
    const api = personalMode.value === 'favorites' ? learningApi.favorites : learningApi.progress;
    const response = await api({ page: personalPage.value, pageSize: 6 });
    personalWords.value = response.data.list;
    personalTotal.value = response.data.total;
  } catch (error) {
    ElMessage.error(error.message);
  } finally {
    personalLoading.value = false;
  }
}

function changeTab(tab) {
  if (tab === 'personal' && authState.token) {
    personalPage.value = 1;
    loadPersonal();
    nextTick(() => {
      statsRef.value?.load();
      wrongBookRef.value?.load();
    });
  }
}

function goLogin() {
  router.push({ path: '/login', query: { redirect: '/learn' } });
}

async function updateWord(word, value, type) {
  if (!authState.token) {
    ElMessage.info('登录后可保存收藏和学习进度');
    goLogin();
    return;
  }
  busyWordId.value = word.id || word.wordId;
  try {
    if (type === 'favorite') await learningApi.setFavorite(word.id || word.wordId, value);
    else await learningApi.setLearned(word.id || word.wordId, value);
    ElMessage.success(value ? '已保存' : '已取消');
    if (activeTab.value === 'personal') await loadPersonal();
    await statsRef.value?.load();
  } catch (error) {
    ElMessage.error(error.message);
  } finally {
    busyWordId.value = null;
  }
}

function handleTestSubmitted() {
  statsRef.value?.load();
  wrongBookRef.value?.load();
}

function handleWrongChanged() {
  statsRef.value?.load();
}

onMounted(() => {
  const keyword = String(route.query.keyword || '').trim();
  if (keyword) filters.keyword = keyword.slice(0, 50);
  loadCategories();
  loadWords();
});
</script>

<template>
  <div>
    <header class="page-heading"><h1>初学者学习</h1><p>按分类学习词条手势图示与释义，记录自己的学习状态，再通过选择、填空和实操题随机自测巩固。</p></header>
    <p class="demo-notice">当前词库依据国家通用手语常用词范围整理 240 个学习示范词条，释义由项目编写，非官方教材释义。240 个词条均配有手势图示或文字说明卡；组合/近义示意和字母说明卡会在图片上标明，来源与授权边界见<router-link to="/credits">素材来源与授权说明</router-link>，仅用于本次非商业比赛演示；加载失败时回退统一占位图，可由管理员随时替换。</p>
    <el-tabs v-model="activeTab" class="learning-tabs" @tab-change="changeTab">
      <el-tab-pane label="词库学习" name="library">
        <section class="soft-card filter-bar" aria-label="词条筛选">
          <el-input v-model="filters.keyword" clearable placeholder="搜索词条" aria-label="搜索词条" style="width: 260px" @keyup.enter="search" @clear="search" />
          <el-select v-model="filters.categoryId" clearable placeholder="全部分类" aria-label="词条分类" style="width: 170px" @change="search">
            <el-option v-for="item in categories" :key="item.id" :value="item.id" :label="item.categoryName" />
          </el-select>
          <el-select v-model="filters.difficulty" clearable placeholder="全部难度" aria-label="词条难度" style="width: 150px" @change="search">
            <el-option :value="1" label="入门" /><el-option :value="2" label="基础" /><el-option :value="3" label="进阶" />
          </el-select>
          <el-button type="primary" @click="search">查询</el-button>
        </section>
        <div v-loading="loading" class="word-grid" aria-live="polite" :aria-busy="loading">
          <WordCard v-for="word in words" :key="word.id" :word="word" :busy="busyWordId === word.id" @favorite="(word, value) => updateWord(word, value, 'favorite')" @learned="(word, value) => updateWord(word, value, 'learned')" />
          <el-empty v-if="!loading && !words.length" description="暂无符合条件的词条" />
        </div>
        <el-pagination v-if="total > filters.pageSize" v-model:current-page="filters.page" :page-size="filters.pageSize" :total="total" layout="prev, pager, next, total" background @current-change="loadWords" />
      </el-tab-pane>

      <el-tab-pane label="我的学习" name="personal">
        <template v-if="authState.token">
          <LearningStats ref="statsRef" @go-test="activeTab = 'test'" />
          <WrongBook ref="wrongBookRef" @changed="handleWrongChanged" />
          <div class="personal-toolbar">
            <el-radio-group v-model="personalMode" @change="personalPage = 1; loadPersonal()">
              <el-radio-button value="favorites">我的收藏</el-radio-button><el-radio-button value="progress">学习记录</el-radio-button>
            </el-radio-group>
          </div>
          <div v-loading="personalLoading" class="word-grid" aria-live="polite" :aria-busy="personalLoading">
            <WordCard v-for="word in personalWords" :key="word.wordId" :word="word" personal :busy="busyWordId === word.wordId" @favorite="(word, value) => updateWord(word, value, 'favorite')" @learned="(word, value) => updateWord(word, value, 'learned')" />
            <el-empty v-if="!personalLoading && !personalWords.length" :description="personalMode === 'favorites' ? '还没有收藏词条，去词库学习页收藏感兴趣的内容' : '还没有学习记录，标记已学后会显示在这里'" />
          </div>
          <el-pagination v-if="personalTotal > 6" v-model:current-page="personalPage" :page-size="6" :total="personalTotal" layout="prev, pager, next, total" background @current-change="loadPersonal" />
        </template>
        <el-empty v-else description="登录后可查看学习统计、收藏和学习记录">
          <el-button type="primary" @click="goLogin">去登录</el-button>
        </el-empty>
      </el-tab-pane>
      <el-tab-pane label="随机自测" name="test">
        <SelfTest :categories="categories" @submitted="handleTestSubmitted" />
      </el-tab-pane>
    </el-tabs>
  </div>
</template>

<style scoped>
.demo-notice { margin: -8px 0 20px; padding: 10px 14px; border-left: 3px solid var(--brand, #2f8f74); border-radius: 6px; background: var(--surface-soft); color: var(--text-secondary); font-size: 0.84rem; line-height: 1.7; }
.filter-bar { display: flex; gap: 12px; margin-bottom: 22px; padding: 18px; }
.word-grid { display: grid; grid-template-columns: repeat(3, minmax(0, 1fr)); gap: 20px; min-height: 180px; margin: 22px 0; }
.word-grid > .el-empty { grid-column: 1 / -1; }
.personal-toolbar { margin-top: 18px; }
.el-pagination { justify-content: center; margin-top: 24px; }
:deep(.el-tabs__item) { font-size: 16px; }
@media (max-width: 1100px) {
  .word-grid { grid-template-columns: repeat(2, minmax(0, 1fr)); }
}
@media (max-width: 700px) {
  .word-grid { grid-template-columns: 1fr; }
  .filter-bar { flex-direction: column; }
  .filter-bar :deep(.el-input), .filter-bar :deep(.el-select) { width: 100% !important; }
}
</style>
