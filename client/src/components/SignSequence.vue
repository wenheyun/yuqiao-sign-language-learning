<script setup>
import { computed, reactive } from 'vue';
import AccessibleVideo from './AccessibleVideo.vue';

const props = defineProps({ segments: { type: Array, default: () => [] } });
const brokenImages = reactive({});

const signCount = computed(() => props.segments.filter((segment) => segment.type === 'sign').length);

function signNumber(index) {
  let count = 0;
  for (let i = 0; i <= index; i += 1) {
    if (props.segments[i]?.type === 'sign') count += 1;
  }
  return count;
}

function imageKind(segment) {
  if (/组合示意|近义示意/u.test(segment.description || '')) return '组合/近义示意';
  if (/文字说明卡/u.test(segment.description || '')) return '文字说明卡';
  return '手势图示';
}

function markBroken(index) {
  brokenImages[index] = true;
}
</script>

<template>
  <div class="sequence-wrap">
    <p class="sequence-summary">
      <strong>{{ signCount }}</strong> 个手语词条，按原文顺序展示；图示用于认识手势，<router-link to="/credits">素材与授权</router-link>见说明页。
    </p>
    <ol class="sign-sequence" :aria-label="`手语词汇序列，共 ${signCount} 个词条`">
      <template v-for="(segment, index) in segments" :key="`${segment.type}-${index}`">
        <li v-if="segment.type === 'sign'" class="sign-item">
          <span class="sequence-number">第 {{ signNumber(index) }} 个</span>
          <h3>{{ segment.text }}</h3>
          <p v-if="segment.source === 'alias'" class="alias-note">
            原文“{{ segment.matchedText }}”按“{{ segment.text }}”检索
          </p>
          <AccessibleVideo v-if="segment.videoUrl" :src="segment.videoUrl" :caption-url="segment.captionUrl" :label="`${segment.text}手语演示视频`" />
          <template v-else-if="segment.imageUrl && !brokenImages[index]">
            <div class="image-box">
              <img
                :src="segment.imageUrl"
                :alt="`${segment.text}手语${imageKind(segment)}，点击查看词条详情`"
                loading="lazy"
                @error="markBroken(index)"
              />
              <span class="image-badge">{{ imageKind(segment) }}</span>
            </div>
            <router-link class="word-link" :to="`/learn?keyword=${encodeURIComponent(segment.text)}`">
              查看“{{ segment.text }}”词条与完整说明
            </router-link>
          </template>
          <div v-else class="sequence-empty">
            <span>图示暂不可用</span>
            <router-link :to="`/learn?keyword=${encodeURIComponent(segment.text)}`">查看词条</router-link>
          </div>
          <p class="sign-description">{{ segment.description || '暂未提供文字释义。' }}</p>
        </li>
        <li v-else-if="segment.type === 'unmatched'" class="unmatched-item">
          <strong>未收录，已保留原文</strong>
          <span>{{ segment.text }}</span>
          <router-link :to="`/learn?keyword=${encodeURIComponent(segment.text)}`">去学习中心搜索</router-link>
        </li>
        <li v-else-if="segment.type === 'omitted'" class="omitted-item">
          <strong>已省略</strong>
          <span>{{ segment.text }}</span>
          <small>虚词/语气词，手语中通常用表情和语境表达</small>
        </li>
        <li v-else-if="segment.type === 'punctuation'" class="punctuation-item" :aria-label="`标点 ${segment.text}，仅作分句提示`">
          {{ segment.text }}
        </li>
        <li v-else class="separator-item" aria-label="文本空白分隔">停顿</li>
      </template>
    </ol>
  </div>
</template>

<style scoped>
.sequence-summary { margin: 14px 0 0; color: var(--text-secondary); font-size: 14px; }
.sequence-summary a, .word-link, .unmatched-item a, .sequence-empty a { color: var(--primary, #2f5d50); }
.sign-sequence { display: flex; flex-wrap: wrap; align-items: stretch; gap: 14px; padding: 0; margin: 14px 0 0; list-style: none; }
.sign-item { position: relative; width: 270px; padding: 18px; border: 1px solid var(--border); border-radius: 14px; background: var(--surface); }
.sequence-number { position: absolute; top: 12px; right: 14px; color: var(--text-secondary); font-size: 12px; }
h3 { margin: 0 0 10px; padding-right: 48px; font-size: 21px; }
.alias-note { margin: 0 0 10px; color: #72501e; font-size: 12px; line-height: 1.6; }
.image-box { position: relative; width: 100%; aspect-ratio: 16 / 9; overflow: hidden; border-radius: 10px; background: var(--surface-soft); }
.image-box img { display: block; width: 100%; height: 100%; object-fit: contain; }
.image-badge { position: absolute; top: 8px; left: 8px; padding: 2px 8px; border-radius: 999px; background: rgba(255, 255, 255, 0.9); color: #2f5d50; font-size: 11px; }
.word-link { display: inline-block; margin-top: 8px; font-size: 13px; }
.sequence-empty { display: grid; place-items: center; gap: 6px; width: 100%; aspect-ratio: 16 / 9; border-radius: 10px; background: var(--surface-soft); color: var(--text-secondary); font-size: 13px; }
.sign-description { margin: 10px 0 0; color: var(--text-secondary); line-height: 1.7; white-space: pre-wrap; overflow-wrap: anywhere; }
.unmatched-item { display: flex; flex-direction: column; justify-content: center; min-width: 150px; max-width: 260px; padding: 18px; border: 1px dashed #ad792d; border-radius: 14px; color: #72501e; background: #fff9ee; }
.unmatched-item span { margin-top: 10px; font-size: 20px; overflow-wrap: anywhere; }
.unmatched-item a { margin-top: 8px; font-size: 13px; }
.omitted-item { display: flex; flex-direction: column; justify-content: center; min-width: 130px; max-width: 230px; padding: 16px; border: 1px dashed #8a9a94; border-radius: 14px; color: #4d5f58; background: #f4f8f6; }
.omitted-item span { margin: 8px 0 4px; font-size: 20px; }
.omitted-item small { line-height: 1.6; }
.punctuation-item { align-self: center; min-width: 28px; color: var(--text-secondary); font-size: 24px; text-align: center; }
.separator-item { align-self: center; padding: 6px 8px; border-radius: 6px; color: var(--text-secondary); background: var(--surface-soft); font-size: 12px; }
</style>