<script setup>
import { computed } from 'vue';
import AccessibleVideo from './AccessibleVideo.vue';
import WordIllustration from './WordIllustration.vue';

const props = defineProps({
  word: { type: Object, required: true },
  personal: { type: Boolean, default: false },
  busy: { type: Boolean, default: false },
});
const emit = defineEmits(['favorite', 'learned']);
const difficultyNames = { 1: '入门', 2: '基础', 3: '进阶' };
// 从词条说明里识别图片类型，让使用者一眼看出这是整词图示、组合示意还是文字说明卡。
const illustrationLabel = computed(() => {
  if (props.word.videoUrl) return '';
  const text = props.word.description || '';
  if (text.includes('组合示意')) return '组合示意';
  if (text.includes('近义/相关示意')) return '近义/相关示意';
  if (text.includes('说明卡')) return '文字说明卡';
  return '';
});
</script>

<template>
  <article class="word-card">
    <div class="word-card__heading">
      <div>
        <span class="category-label">{{ word.categoryName }}</span>
        <span v-if="illustrationLabel" class="figure-tag">{{ illustrationLabel }}</span>
        <h3>{{ word.word }}</h3>
      </div>
      <el-tag type="success" effect="light">{{ difficultyNames[word.difficulty] || '未标注' }}</el-tag>
    </div>
    <AccessibleVideo
      v-if="word.videoUrl"
      :src="word.videoUrl"
      :caption-url="word.captionUrl"
      :label="`${word.word}手语演示视频`"
    />
    <WordIllustration
      v-else
      :src="word.imageUrl"
      :alt="`${word.word}的手势示意图`"
      :word-id="word.id || word.wordId"
      auto-lookup
      placeholder-title="暂无示意图"
      placeholder-note="该词条尚未提供授权视频或示意图片。"
    />
    <p class="word-description">{{ word.description || (personal ? '可在词库学习中查看完整词条释义。' : '暂未提供文字释义。') }}</p>
    <div class="word-actions">
      <el-button :loading="busy" :aria-label="`${personal && word.isCollect ? '取消收藏' : '收藏'}词条：${word.word}`" :aria-pressed="personal ? Boolean(word.isCollect) : undefined" @click="emit('favorite', word, personal ? !word.isCollect : true)">{{ personal && word.isCollect ? '取消收藏' : '收藏' }}</el-button>
      <el-button :type="personal ? 'default' : 'primary'" :loading="busy" :aria-label="`${personal && word.isLearned ? '取消已学' : '标为已学'}词条：${word.word}`" :aria-pressed="personal ? Boolean(word.isLearned) : undefined" @click="emit('learned', word, personal ? !word.isLearned : true)">{{ personal && word.isLearned ? '取消已学' : '标为已学' }}</el-button>
    </div>
  </article>
</template>

<style scoped>
.word-card { display: flex; flex-direction: column; min-width: 0; padding: calc(20px * var(--site-space, 1)); border: 1px solid var(--border); border-radius: var(--site-radius, 16px); background: var(--surface); }
.word-card__heading { display: flex; justify-content: space-between; align-items: flex-start; gap: 12px; margin-bottom: 14px; }
.category-label { color: var(--text-secondary); font-size: 13px; }
.figure-tag { display: inline-block; margin-left: 8px; padding: 1px 8px; border-radius: 999px; background: var(--surface-soft); color: var(--text-secondary); font-size: 12px; vertical-align: 1px; }
h3 { margin: 4px 0 0; font-size: 23px; overflow-wrap: anywhere; }
.word-description { flex: 1; min-height: 48px; line-height: 1.8; white-space: pre-wrap; overflow-wrap: anywhere; }
.word-actions { display: flex; gap: 8px; margin-top: 16px; }
.word-actions .el-button { flex: 1; margin: 0; }
</style>
