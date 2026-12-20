<script setup>
import { computed, onMounted, ref } from 'vue';
import { ElMessage } from 'element-plus';
import { translateApi } from '../api/index.js';
import { authState } from '../stores/auth.js';
import SignSequence from '../components/SignSequence.vue';
import ImageRecognition from '../components/ImageRecognition.vue';

const activeTool = ref('text');
const text = ref('');
const translating = ref(false);
const translation = ref(null);
const translateError = ref('');
const historyList = ref([]);
const historyTotal = ref(0);
const historyPage = ref(1);
const historyLoading = ref(false);
const historyError = ref('');
const selectedHistory = ref(null);
const historyDialog = ref(false);

const isLoggedIn = computed(() => Boolean(authState.token));
const examples = [
  '你好，谢谢！',
  '请问，医院怎么走？',
  '我今天很高兴。',
  '请慢一点，谢谢。',
];

const resultSummary = computed(() => {
  if (!translation.value) return [];
  return [
    { label: `匹配 ${translation.value.matchedCount} 个词条`, type: 'success' },
    { label: `省略 ${translation.value.omittedCount} 个虚词`, type: 'info' },
    { label: `标点 ${translation.value.punctuationCount} 个`, type: 'info' },
    { label: `未收录 ${translation.value.unmatchedCount} 个字符`, type: translation.value.unmatchedCount ? 'warning' : 'info' },
  ];
});

function useExample(example) {
  text.value = example;
}

async function translate() {
  translateError.value = '';
  if (!text.value.trim()) {
    translateError.value = '请输入需要翻译的整句文本';
    ElMessage.warning(translateError.value);
    return;
  }
  translating.value = true;
  try {
    const response = await translateApi.textToSign(text.value);
    translation.value = response.data;
    if (isLoggedIn.value) {
      historyPage.value = 1;
      loadHistory();
    }
  } catch (error) {
    translateError.value = error.message;
    ElMessage.error(error.message);
  } finally {
    translating.value = false;
  }
}

async function loadHistory() {
  if (!isLoggedIn.value) return;
  historyLoading.value = true;
  historyError.value = '';
  try {
    const response = await translateApi.history({ page: historyPage.value, pageSize: 5 });
    historyList.value = response.data.list;
    historyTotal.value = response.data.total;
  } catch (error) {
    historyError.value = error.message;
  } finally {
    historyLoading.value = false;
  }
}

function showHistory(item) {
  selectedHistory.value = item;
  historyDialog.value = true;
}

function formatTime(value) {
  return new Date(value).toLocaleString('zh-CN', { hour12: false });
}

onMounted(() => {
  if (isLoggedIn.value) loadHistory();
});
</script>

<template>
  <div>
    <header class="page-heading">
      <h1>手语翻译</h1>
      <p>整句文字按词典最长匹配拆成手语词条，并展示每个词条的手势图示；也可以上传或拍摄站内图示反向找词。未收录内容会保留原文，不会编造手势。</p>
    </header>

    <el-tabs v-model="activeTool" class="tool-tabs">
      <el-tab-pane label="整句翻译" name="text">
        <section class="soft-card translate-panel" aria-labelledby="translate-title">
          <div class="panel-heading">
            <h2 id="translate-title">文字转手语序列</h2>
            <span class="muted">支持标点分句、虚词省略、字母/数字和常见同义词</span>
          </div>
          <el-form label-position="top" @submit.prevent="translate">
            <el-form-item label="中文整句（1 至 200 个字符）" required>
              <el-input
                v-model="text"
                type="textarea"
                :rows="4"
                maxlength="200"
                show-word-limit
                placeholder="例如：你好，谢谢！请问医院怎么走？"
                @keyup.ctrl.enter="translate"
              />
            </el-form-item>
            <div class="example-row">
              <span class="muted">试试：</span>
              <el-button v-for="example in examples" :key="example" size="small" @click="useExample(example)">{{ example }}</el-button>
            </div>
            <div class="submit-row">
              <el-button type="primary" native-type="submit" :loading="translating">生成手语序列</el-button>
              <span class="shortcut-hint">也可按 Ctrl + Enter</span>
            </div>
          </el-form>
          <el-alert v-if="translateError" type="error" :closable="false" :title="translateError" show-icon role="alert" />

          <div v-if="translation" class="translation-result" aria-live="polite">
            <div class="summary-tags">
              <el-tag v-for="item in resultSummary" :key="item.label" :type="item.type" effect="plain">{{ item.label }}</el-tag>
            </div>
            <el-alert
              v-if="!translation.hasSigns"
              type="error"
              :closable="false"
              show-icon
              title="没有匹配到词条"
              description="请换用学习中心已收录的词语；标点、空格和虚词不会单独生成手势。"
            />
            <el-alert
              v-else-if="!translation.isComplete"
              type="warning"
              :closable="false"
              show-icon
              title="部分内容未收录，已原样保留"
              description="未收录内容不会生成手势；可点下方“未收录”卡片到学习中心搜索相近词条。"
            />
            <el-alert
              v-else
              type="success"
              :closable="false"
              show-icon
              :title="`整句已完成词典匹配，共 ${translation.matchedCount} 个手语词条`"
            />
            <details v-if="translation.notes?.length" class="strategy-notes">
              <summary>本次处理说明（{{ translation.notes.length }} 条）</summary>
              <ul>
                <li v-for="note in translation.notes" :key="note">{{ note }}</li>
              </ul>
            </details>
            <SignSequence :segments="translation.segments" />
            <p v-if="!translation.saved" class="muted guest-note">
              当前是游客翻译，结果不会保存。<router-link :to="{ path: '/login', query: { redirect: '/translate' } }">登录</router-link>后可自动保存翻译历史。
            </p>
          </div>
        </section>

        <section v-if="isLoggedIn" class="soft-card history-panel" aria-labelledby="history-title">
          <h2 id="history-title">我的翻译历史</h2>
          <el-alert v-if="historyError" type="error" :closable="false" :title="`历史记录加载失败：${historyError}`" show-icon role="alert">
            <template #default><el-button size="small" @click="loadHistory">重新加载</el-button></template>
          </el-alert>
          <el-table v-loading="historyLoading" :data="historyList" empty-text="暂无翻译历史" :aria-busy="historyLoading">
            <el-table-column prop="inputText" label="原始文本" min-width="240" show-overflow-tooltip />
            <el-table-column label="匹配词条" width="120"><template #default="{ row }">{{ row.result.matchedCount }}</template></el-table-column>
            <el-table-column label="结果" width="140">
              <template #default="{ row }">
                <el-tag :type="row.result.isComplete ? 'success' : 'warning'">{{ row.result.isComplete ? '完整匹配' : '含未收录' }}</el-tag>
              </template>
            </el-table-column>
            <el-table-column label="时间" width="190"><template #default="{ row }">{{ formatTime(row.createTime) }}</template></el-table-column>
            <el-table-column label="操作" width="100" fixed="right">
              <template #default="{ row }">
                <el-button link type="primary" :aria-label="`查看翻译历史：${row.inputText}`" @click="showHistory(row)">查看</el-button>
              </template>
            </el-table-column>
          </el-table>
          <el-pagination
            v-if="historyTotal > 5"
            v-model:current-page="historyPage"
            :page-size="5"
            :total="historyTotal"
            layout="prev, pager, next, total"
            background
            @current-change="loadHistory"
          />
        </section>
        <section v-else class="soft-card login-prompt" aria-label="翻译历史提示">
          <h2>翻译历史</h2>
          <p class="muted">游客可以直接翻译。登录后，每次整句翻译会自动保存在“翻译历史”里，方便复习和对照。</p>
          <router-link :to="{ path: '/login', query: { redirect: '/translate' } }">
            <el-button type="primary" plain>登录并保存历史</el-button>
          </router-link>
        </section>
      </el-tab-pane>

      <el-tab-pane label="识图找词" name="image">
        <ImageRecognition />
      </el-tab-pane>
    </el-tabs>

    <el-dialog v-model="historyDialog" title="历史翻译详情" width="900px">
      <template v-if="selectedHistory">
        <p><strong>原始文本：</strong>{{ selectedHistory.inputText }}</p>
        <el-alert v-if="!selectedHistory.result.isComplete" type="warning" :closable="false" title="该记录包含未收录内容" show-icon />
        <SignSequence :segments="selectedHistory.result.segments" />
      </template>
    </el-dialog>
  </div>
</template>

<style scoped>
h2 { margin-top: 0; }
.page-heading h1 { display: flex; flex-wrap: wrap; align-items: center; gap: 10px; }
.tool-tabs { margin-top: 6px; }
.translate-panel :deep(.el-form-item__label) { font-weight: 600; }
.translate-panel :deep(.el-alert) { margin-top: 16px; }
.panel-heading { display: flex; flex-wrap: wrap; align-items: baseline; gap: 10px; }
.panel-heading h2 { margin: 0; }
.example-row { display: flex; flex-wrap: wrap; align-items: center; gap: 8px; margin-bottom: 14px; }
.submit-row { display: flex; flex-wrap: wrap; align-items: center; }
.shortcut-hint { margin-left: 12px; color: var(--text-secondary); font-size: 13px; }
.translation-result { margin-top: 24px; padding-top: 22px; border-top: 1px solid var(--border); }
.summary-tags { display: flex; flex-wrap: wrap; gap: 8px; margin-bottom: 12px; }
.strategy-notes { margin-top: 14px; padding: 12px 14px; border: 1px solid var(--border); border-radius: 10px; background: var(--surface-soft); }
.strategy-notes summary { cursor: pointer; font-weight: 600; }
.strategy-notes ul { margin: 10px 0 0; padding-left: 20px; line-height: 1.8; }
.guest-note { margin-top: 16px; }
.guest-note a { color: var(--primary, #2f5d50); }
.history-panel { margin-top: 26px; }
.login-prompt { margin-top: 26px; }
.el-pagination { justify-content: center; margin-top: 20px; }
@media (max-width: 640px) {
  .shortcut-hint { display: none; }
}
</style>