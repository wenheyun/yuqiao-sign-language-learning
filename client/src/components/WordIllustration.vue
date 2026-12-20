<script setup>
import { computed, onBeforeUnmount, ref, watch } from 'vue';
import { learningApi } from '../api/index.js';

const props = defineProps({
  src: { type: String, default: '' },
  alt: { type: String, required: true },
  fallbackSrc: { type: String, default: '/test-images/placeholder-sign.svg' },
  placeholderTitle: { type: String, default: '暂无示意图' },
  placeholderNote: { type: String, default: '该词条尚未提供授权视频或示意图片。' },
  wordId: { type: [Number, String], default: null },
  autoLookup: { type: Boolean, default: false },
});

const remoteSrc = ref('');
const lookupState = ref('idle');
const imageFailed = ref(false);
let lookupToken = 0;

function isPlaceholder(value) {
  const url = String(value || '').trim();
  return !url || /^\/test-images\/placeholder-[a-z0-9-]+\.svg$/i.test(url);
}

const lookupLoading = computed(() => lookupState.value === 'loading');
const currentSrc = computed(() => remoteSrc.value || props.src);
const useFallback = computed(() => imageFailed.value
  || lookupState.value === 'failed'
  || !currentSrc.value
  || (lookupLoading.value && isPlaceholder(currentSrc.value)));
const displaySrc = computed(() => (useFallback.value ? props.fallbackSrc : currentSrc.value));
const displayAlt = computed(() => (useFallback.value ? `${props.alt}（统一占位示意图）` : props.alt));
const noteText = computed(() => {
  if (imageFailed.value) return '网络示意图暂时无法加载，已回退到统一占位图。';
  if (lookupState.value === 'failed') return '未找到可用的国家通用手语示意图，已显示统一占位图。';
  if (lookupLoading.value) return '正在联网检索国家通用手语示意图…';
  if (!props.src) return props.placeholderNote;
  return '';
});
const captionTitle = computed(() => {
  if (lookupLoading.value) return '正在检索示意图';
  return useFallback.value ? props.placeholderTitle : '';
});

// 遇到空图片或站内占位图时按需联网补图；命中后直接显示，失败才回退占位图与提示。
async function lookupImage() {
  if (!props.autoLookup || !props.wordId || !isPlaceholder(props.src)) return;
  const token = lookupToken + 1;
  lookupToken = token;
  lookupState.value = 'loading';
  try {
    const response = await learningApi.autoImage(props.wordId);
    if (token !== lookupToken) return;
    const data = response.data || {};
    if (data.matched && data.imageUrl && !isPlaceholder(data.imageUrl)) {
      remoteSrc.value = data.imageUrl;
      lookupState.value = 'ready';
    } else {
      lookupState.value = 'failed';
    }
  } catch {
    if (token === lookupToken) lookupState.value = 'failed';
  }
}

watch(() => [props.src, props.wordId], () => {
  lookupToken += 1;
  remoteSrc.value = '';
  imageFailed.value = false;
  lookupState.value = 'idle';
  lookupImage();
}, { immediate: true });

onBeforeUnmount(() => {
  lookupToken += 1;
});

function onError() {
  if (!displaySrc.value || imageFailed.value) return;
  imageFailed.value = true;
}
</script>

<template>
  <figure class="word-illustration">
    <img
      class="word-illustration__image"
      :src="displaySrc"
      :alt="displayAlt"
      loading="lazy"
      decoding="async"
      @error="onError"
    >
    <figcaption
      v-if="noteText"
      class="word-illustration__caption"
      :role="lookupState === 'failed' || imageFailed ? 'status' : undefined"
    >
      <span class="word-illustration__title">{{ captionTitle }}</span>
      <span>{{ noteText }}</span>
    </figcaption>
    <p v-if="!useFallback && currentSrc" class="word-illustration__source">
      <RouterLink to="/credits" aria-label="查看图示来源与授权说明">图示来源与授权</RouterLink>
    </p>
  </figure>
</template>

<style scoped>
.word-illustration { width: 100%; margin: 0; }
.word-illustration__image { display: block; width: 100%; aspect-ratio: 16 / 9; border-radius: 12px; background: var(--surface-soft); object-fit: contain; }
.word-illustration__caption { display: flex; flex-wrap: wrap; gap: 4px 8px; margin-top: 8px; color: var(--text-secondary); font-size: 0.82rem; line-height: 1.6; }
.word-illustration__title { font-weight: 600; }
.word-illustration__source { margin: 6px 0 0; font-size: 0.78rem; text-align: right; }
.word-illustration__source a { color: var(--text-secondary); text-decoration: underline; text-underline-offset: 3px; }
.word-illustration__source a:hover, .word-illustration__source a:focus-visible { color: var(--brand); }
</style>
