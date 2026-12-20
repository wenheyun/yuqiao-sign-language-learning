<script setup>
import { computed, reactive, ref } from 'vue';
import { ElMessage } from 'element-plus';
import { learningApi } from '../api/index.js';
import { authState } from '../stores/auth.js';
import AccessibleVideo from './AccessibleVideo.vue';
import WordIllustration from './WordIllustration.vue';

const props = defineProps({ categories: { type: Array, default: () => [] } });
const emit = defineEmits(['submitted']);

const TYPE_OPTIONS = [
  { value: 'choice_word', label: '看词选释义' },
  { value: 'choice_meaning', label: '看释义选词' },
  { value: 'fill_word', label: '释义填词' },
  { value: 'fill_meaning', label: '补全释义' },
  { value: 'practical', label: '实操练习（不判分）' },
];
const DIFFICULTY_NAMES = { 1: '入门', 2: '基础', 3: '进阶' };
const loading = ref(false);
const submitting = ref(false);
const questions = ref([]);
const answers = reactive({});
const practiced = reactive({});
const result = ref(null);
const actionError = ref('');
const settings = reactive({
  count: 10,
  categoryId: undefined,
  difficulty: undefined,
  types: TYPE_OPTIONS.map((item) => item.value),
});

const gradedQuestions = computed(() => questions.value.filter((item) => item.type !== 'practical'));
const answeredCount = computed(() => gradedQuestions.value.filter((item) => String(answers[item.id] || '').trim()).length);
const practicalAnswered = computed(() => questions.value.filter((item) => item.type === 'practical' && practiced[item.id]).length);
const canSubmit = computed(() => questions.value.length > 0
  && (gradedQuestions.value.length === 0 || answeredCount.value === gradedQuestions.value.length));

function resetAnswers(list) {
  Object.keys(answers).forEach((key) => delete answers[key]);
  Object.keys(practiced).forEach((key) => delete practiced[key]);
  for (const question of list) {
    if (question.type !== 'practical') answers[question.id] = '';
  }
}

async function startTest() {
  if (!settings.types.length) {
    ElMessage.warning('请至少选择一种题型');
    return;
  }
  loading.value = true;
  actionError.value = '';
  result.value = null;
  questions.value = [];
  resetAnswers([]);
  try {
    const response = await learningApi.tests({
      count: settings.count,
      categoryId: settings.categoryId || undefined,
      difficulty: settings.difficulty || undefined,
      types: settings.types.join(','),
    });
    questions.value = response.data.list;
    resetAnswers(questions.value);
  } catch (error) {
    actionError.value = error.message;
    ElMessage.error(error.message);
  } finally {
    loading.value = false;
  }
}

async function submit() {
  if (!canSubmit.value) {
    ElMessage.warning('请完成全部计分题后再提交');
    return;
  }
  submitting.value = true;
  actionError.value = '';
  try {
    const payload = questions.value.map((question) => (question.type === 'practical'
      ? { questionId: question.id, practiced: Boolean(practiced[question.id]) }
      : { questionId: question.id, selectedAnswer: String(answers[question.id] || '').trim() }));
    const response = await learningApi.submitTest(payload);
    result.value = response.data;
    if (authState.token) emit('submitted', response.data);
  } catch (error) {
    actionError.value = error.message;
    ElMessage.error(error.message);
  } finally {
    submitting.value = false;
  }
}

function feedbackFor(questionId) {
  return result.value?.answers.find((item) => item.questionId === questionId);
}

function showMediaBeforeAnswer(question) {
  return ['practical', 'choice_word', 'fill_meaning'].includes(question.type);
}

function mediaVisible(question) {
  return showMediaBeforeAnswer(question) || Boolean(feedbackFor(question.id));
}

function feedbackText(question) {
  const feedback = feedbackFor(question.id);
  if (!feedback) return '';
  if (feedback.isPractical) return feedback.practiced ? '已标记完成对照练习。' : '未标记完成，可继续对照示意图练习。';
  return feedback.isCorrect
    ? '回答正确。'
    : `回答错误，正确答案：${feedback.correctAnswer}`;
}
</script>

<template>
  <section class="soft-card" aria-labelledby="test-title">
    <h2 id="test-title">随机自测</h2>
    <p class="muted">
      选择词量和题型后随机组卷；选择题与填空题由服务器判分，实操题只提供参考示意图，不自动判分。
      <template v-if="authState.token">成绩、错题和学习记录会保存到个人中心。</template>
      <template v-else>游客可以完整做题，但本次成绩、错题和学习记录不会保存；登录后才会持久化。</template>
    </p>
    <el-alert
      v-if="!authState.token"
      class="guest-alert"
      type="info"
      :closable="false"
      show-icon
      title="游客模式"
      description="本次作答仅在本页显示，刷新或离开后不保留；错题本与学习统计需要登录后使用。"
    />

    <div class="test-settings" role="group" aria-label="自测设置">
      <label class="setting-field">
        <span>题目数量</span>
        <el-select v-model="settings.count" aria-label="题目数量">
          <el-option :value="5" label="5 道题" /><el-option :value="10" label="10 道题" />
          <el-option :value="15" label="15 道题" /><el-option :value="20" label="20 道题" />
        </el-select>
      </label>
      <label class="setting-field">
        <span>分类</span>
        <el-select v-model="settings.categoryId" clearable placeholder="全部分类" aria-label="自测分类">
          <el-option v-for="item in props.categories" :key="item.id" :value="item.id" :label="item.categoryName" />
        </el-select>
      </label>
      <label class="setting-field">
        <span>难度</span>
        <el-select v-model="settings.difficulty" clearable placeholder="全部难度" aria-label="自测难度">
          <el-option :value="1" label="入门" /><el-option :value="2" label="基础" /><el-option :value="3" label="进阶" />
        </el-select>
      </label>
      <el-button type="primary" :loading="loading" @click="startTest">{{ questions.length ? '重新组卷' : '开始自测' }}</el-button>
    </div>

    <fieldset class="type-picker">
      <legend>题型</legend>
      <el-checkbox-group v-model="settings.types" aria-label="选择自测题型">
        <el-checkbox v-for="item in TYPE_OPTIONS" :key="item.value" :value="item.value">{{ item.label }}</el-checkbox>
      </el-checkbox-group>
    </fieldset>

    <el-alert v-if="actionError" type="error" :closable="false" :title="actionError" show-icon role="alert" />

    <section v-if="result" class="result-panel" aria-label="自测成绩" role="status">
      <el-result
        :icon="result.totalQuestions === 0 || result.score >= 60 ? 'success' : 'warning'"
        :title="result.totalQuestions ? `${result.score} 分` : '已完成实操练习'"
        :sub-title="result.totalQuestions
          ? `计分题答对 ${result.correctCount} / ${result.totalQuestions} 题；实操练习 ${result.practicalCount} 题`
          : `本次只有实操题 ${result.practicalCount} 题，不产生分数`"
      />
      <p v-if="!result.persisted" class="guest-result-note">本次为游客作答，结果未保存。登录后可积累正确率并自动收录错题。</p>
      <p v-else class="guest-result-note">成绩已保存，“我的学习”统计和错题本已更新。</p>
    </section>

    <div v-if="questions.length" v-loading="loading" class="question-list">
      <fieldset
        v-for="(question, index) in questions"
        :key="question.id"
        class="question-card"
        :class="{
          correct: feedbackFor(question.id)?.isCorrect === true,
          incorrect: feedbackFor(question.id)?.isCorrect === false,
          practical: question.type === 'practical',
        }"
      >
        <legend>第 {{ index + 1 }} 题 · {{ question.typeLabel }}</legend>
        <div class="question-meta">
          <el-tag size="small" effect="plain">{{ question.categoryName }}</el-tag>
          <el-tag size="small" effect="plain" type="info">{{ DIFFICULTY_NAMES[question.difficulty] }}</el-tag>
        </div>
        <p v-if="question.type === 'choice_word' && question.word" class="question-word">{{ question.word }}</p>
        <p class="question-text">{{ question.question }}</p>

        <template v-if="mediaVisible(question)">
          <AccessibleVideo
            v-if="question.videoUrl"
            class="test-video"
            :src="question.videoUrl"
            :caption-url="question.captionUrl"
            :label="`第${index + 1}题手语视频`"
          />
          <WordIllustration
            v-else
            class="test-video"
            :src="question.imageUrl"
            :alt="`第${index + 1}题的手势示意图`"
            :word-id="question.wordId"
            auto-lookup
            placeholder-title="暂无示意图"
            placeholder-note="该题未提供视频或示意图片，可先按文字提示练习。"
          />
        </template>

        <el-radio-group
          v-if="question.type === 'choice_word' || question.type === 'choice_meaning'"
          v-model="answers[question.id]"
          :disabled="Boolean(result)"
          :aria-label="`第${index + 1}题选项`"
          class="option-group"
        >
          <el-radio v-for="(option, optionIndex) in question.options" :key="option" :value="option" border class="option-item">
            <span class="option-letter">{{ String.fromCharCode(65 + optionIndex) }}</span>{{ option }}
          </el-radio>
        </el-radio-group>

        <label v-else-if="question.type === 'fill_word' || question.type === 'fill_meaning'" class="fill-field">
          <span>{{ question.type === 'fill_word' ? '填写词语' : '填写缺失的释义关键词' }}</span>
          <el-input
            v-model="answers[question.id]"
            :disabled="Boolean(result)"
            maxlength="100"
            clearable
            autocomplete="off"
            :placeholder="question.type === 'fill_word' ? '请输入对应的词语' : '请输入横线处缺失的内容'"
            :aria-label="`第${index + 1}题填空答案`"
          />
        </label>

        <label v-else-if="question.type === 'practical'" class="practice-check">
          <el-checkbox v-model="practiced[question.id]" :disabled="Boolean(result)">
            我已对照参考示意图完成练习
          </el-checkbox>
          <span class="muted">实操题不计入正确率，提交后仅记录是否练习。</span>
        </label>

        <div v-if="feedbackFor(question.id)" class="answer-feedback" role="status">
          <p :class="{ 'is-wrong': feedbackFor(question.id).isCorrect === false }">{{ feedbackText(question) }}</p>
          <p v-if="feedbackFor(question.id).word && !question.word" class="muted">本题词条：{{ feedbackFor(question.id).word }}</p>
          <p v-if="feedbackFor(question.id).explanation" class="muted">释义：{{ feedbackFor(question.id).explanation }}</p>
        </div>
      </fieldset>

      <div class="submit-bar">
        <p class="submit-progress" aria-live="polite">
          计分题已答 {{ answeredCount }} / {{ gradedQuestions.length }}<template v-if="questions.some((item) => item.type === 'practical')">；实操已标记 {{ practicalAnswered }} 题（不计分）</template>
        </p>
        <el-button v-if="!result" type="primary" size="large" :loading="submitting" :disabled="!canSubmit" @click="submit">
          提交答案
        </el-button>
        <el-button v-else size="large" @click="startTest">再练一组</el-button>
      </div>
    </div>
    <el-empty v-else-if="!loading" description="选择题量、分类、难度和题型后开始随机组卷" />
  </section>
</template>

<style scoped>
h2 { margin-top: 0; }
.guest-alert { margin: 16px 0; }
.test-settings { display: flex; flex-wrap: wrap; align-items: flex-end; gap: 12px; margin: 22px 0 14px; }
.setting-field { display: grid; gap: 6px; min-width: 140px; }
.setting-field > span { color: var(--text-secondary); font-size: 0.82rem; }
.test-settings :deep(.el-select) { width: 160px; }
.test-settings .el-button { margin-left: 0; }
.type-picker { margin: 0 0 20px; padding: 12px 16px; border: 1px solid var(--border); border-radius: 12px; }
.type-picker legend { padding: 0 6px; font-weight: 600; }
.type-picker :deep(.el-checkbox) { margin-right: 18px; }
:deep(.el-alert) { margin-bottom: 18px; }
.result-panel { margin: 10px 0 20px; padding: 4px 12px; border: 1px solid var(--border); border-radius: 14px; background: var(--surface-soft); }
.guest-result-note { margin: 0 0 14px; text-align: center; color: var(--text-secondary); line-height: 1.7; }
.question-list { display: grid; gap: 18px; }
.question-card { padding: 22px; border: 1px solid var(--border); border-radius: 14px; }
.question-card.correct { border-color: #5d9b79; }
.question-card.incorrect { border-color: #bd6b6b; }
.question-card.practical { background: var(--surface-soft); }
legend { padding: 0 8px; font-weight: 700; }
.question-meta { display: flex; flex-wrap: wrap; gap: 6px; margin-bottom: 8px; }
.question-word { margin: 4px 0; font-size: clamp(1.8rem, 5vw, 2.8rem); font-weight: 800; overflow-wrap: anywhere; }
.question-text { font-size: 18px; line-height: 1.7; overflow-wrap: anywhere; }
.test-video { display: block; width: min(480px, 100%); margin: 12px 0 18px; }
.option-group { display: grid; gap: 10px; width: 100%; }
.option-group :deep(.el-radio) { height: auto; min-height: 46px; margin-right: 0; padding: 10px 14px; white-space: normal; line-height: 1.6; }
.option-letter { margin-right: 8px; font-weight: 700; }
.fill-field { display: grid; gap: 8px; max-width: 560px; }
.fill-field > span { color: var(--text-secondary); font-size: 0.86rem; }
.practice-check { display: flex; flex-wrap: wrap; align-items: center; gap: 8px 14px; }
.answer-feedback { margin-top: 14px; padding-top: 12px; border-top: 1px dashed var(--border); }
.answer-feedback p { margin: 4px 0; font-weight: 600; line-height: 1.7; }
.answer-feedback p.is-wrong { color: #a33d3d; }
.answer-feedback p.muted { font-weight: 400; }
.submit-bar { display: flex; flex-wrap: wrap; align-items: center; justify-content: space-between; gap: 12px; padding: 4px 2px 8px; }
.submit-progress { margin: 0; color: var(--text-secondary); }
@media (max-width: 700px) {
  .test-settings { align-items: stretch; flex-direction: column; }
  .setting-field :deep(.el-select), .test-settings .el-button { width: 100% !important; }
  .type-picker :deep(.el-checkbox) { display: flex; margin: 4px 0; }
  .question-card { padding: 16px; }
  .submit-bar { align-items: stretch; flex-direction: column; }
  .submit-bar .el-button { width: 100%; margin-left: 0; }
}
</style>
