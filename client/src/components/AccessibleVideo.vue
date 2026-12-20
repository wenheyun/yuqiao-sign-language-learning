<script setup>
import { nextTick, onBeforeUnmount, onMounted, ref, useId, watch } from 'vue';

const props = defineProps({
  src: { type: String, required: true },
  captionUrl: { type: String, default: '' },
  label: { type: String, required: true },
});

const helpId = `video-control-help-${useId()}`;
const videoRef = ref();
const trackRef = ref();
const playing = ref(false);
const rate = ref(1);
const captionsEnabled = ref(false);
const captionAvailable = ref(false);
const errorMessage = ref('');
const statusMessage = ref('');

function captionTrack() {
  if (trackRef.value?.track) return trackRef.value.track;
  const tracks = Array.from(videoRef.value?.textTracks || []);
  return tracks.find((track) => ['subtitles', 'captions'].includes(track.kind)) || null;
}

function detectCaptionTrack() {
  captionAvailable.value = Boolean(captionTrack());
  syncCaptionState();
}

function syncCaptionState() {
  const track = captionTrack();
  captionsEnabled.value = track?.mode === 'showing';
}

function applyCaptions() {
  const track = captionTrack();
  if (!track) {
    captionAvailable.value = false;
    captionsEnabled.value = false;
    return;
  }
  captionAvailable.value = true;
  track.mode = captionsEnabled.value ? 'showing' : 'hidden';
  statusMessage.value = captionsEnabled.value ? '字幕已开启' : '字幕已关闭';
}

function toggleCaptions() {
  if (!captionAvailable.value) return;
  captionsEnabled.value = !captionsEnabled.value;
  applyCaptions();
}

function applyRate() {
  if (!videoRef.value) return;
  videoRef.value.playbackRate = rate.value;
  videoRef.value.defaultPlaybackRate = rate.value;
  statusMessage.value = `播放速度已设为 ${rate.value} 倍`;
}

function syncRate() {
  if (videoRef.value) rate.value = videoRef.value.playbackRate;
}

async function togglePlayback() {
  const video = videoRef.value;
  if (!video) return;
  errorMessage.value = '';
  try {
    if (video.paused) await video.play();
    else video.pause();
  } catch {
    errorMessage.value = '视频暂时无法播放，请检查素材地址或稍后重试。';
  }
}

function handleLoadedMetadata() {
  applyRate();
  nextTick(detectCaptionTrack);
}

function handleError() {
  playing.value = false;
  errorMessage.value = '视频加载失败，请检查网络或授权素材地址。';
}

watch(() => props.captionUrl, async () => {
  captionAvailable.value = false;
  captionsEnabled.value = false;
  await nextTick();
  applyCaptions();
});

watch(() => props.src, () => {
  errorMessage.value = '';
  playing.value = false;
  captionAvailable.value = false;
  captionsEnabled.value = false;
});

onMounted(() => {
  videoRef.value?.textTracks?.addEventListener('change', syncCaptionState);
});

onBeforeUnmount(() => {
  videoRef.value?.textTracks?.removeEventListener('change', syncCaptionState);
});
</script>

<template>
  <figure class="accessible-video">
    <video
      ref="videoRef"
      class="accessible-video__media"
      :src="src"
      controls
      preload="metadata"
      playsinline
      :aria-label="label"
      :aria-describedby="helpId"
      @play="playing = true"
      @pause="playing = false"
      @ended="playing = false"
      @ratechange="syncRate"
      @loadedmetadata="handleLoadedMetadata"
      @error="handleError"
    >
      <track
        v-if="captionUrl"
        ref="trackRef"
        kind="subtitles"
        :src="captionUrl"
        srclang="zh"
        label="中文配套字幕"
        @error="captionAvailable = false; errorMessage = '字幕文件加载失败，请检查 WebVTT 地址、内容和跨域配置。'"
      >
      您的浏览器不支持视频播放。
    </video>
    <figcaption class="accessible-video__controls" aria-label="视频辅助控制">
      <el-button :aria-label="playing ? `暂停${label}` : `播放${label}`" @click="togglePlayback">
        {{ playing ? '暂停' : '播放' }}
      </el-button>
      <label class="rate-control">
        <span>倍速</span>
        <select v-model.number="rate" :aria-label="`${label}播放倍速`" @change="applyRate">
          <option :value="0.75">0.75x</option>
          <option :value="1">1x</option>
          <option :value="1.25">1.25x</option>
          <option :value="1.5">1.5x</option>
        </select>
      </label>
      <el-button
        :disabled="!captionAvailable"
        :aria-pressed="captionAvailable ? captionsEnabled : undefined"
        :aria-label="captionAvailable ? `${captionsEnabled ? '关闭' : '开启'}${label}字幕` : `${label}未提供配套字幕`"
        :title="captionAvailable ? '切换真实配套字幕' : '该词条暂未提供 WebVTT 或内嵌字幕'"
        @click="toggleCaptions"
      >
        {{ captionAvailable ? `字幕：${captionsEnabled ? '开' : '关'}` : '暂无字幕' }}
      </el-button>
    </figcaption>
    <p :id="helpId" class="sr-only">可使用 Tab 进入视频原生控制区，操作播放、进度和音量；下方可调整倍速和字幕。</p>
    <p v-if="errorMessage" class="video-error" role="alert">{{ errorMessage }}</p>
    <p class="sr-only" aria-live="polite">{{ statusMessage }}</p>
  </figure>
</template>

<style scoped>
.accessible-video { width: 100%; margin: 0; }
.accessible-video__media { display: block; width: 100%; aspect-ratio: 16 / 9; border-radius: 12px; background: #101713; object-fit: contain; }
.accessible-video__controls { display: flex; flex-wrap: wrap; align-items: center; gap: 8px; margin-top: 10px; }
.accessible-video__controls :deep(.el-button) { min-height: 38px; margin: 0; }
.rate-control { display: inline-flex; align-items: center; gap: 6px; color: var(--text-secondary); font-size: 0.88rem; }
.rate-control select { min-height: 38px; padding: 4px 26px 4px 8px; border: 1px solid var(--border); border-radius: 6px; color: var(--text); background: var(--surface); font: inherit; }
.video-error { margin: 10px 0 0; color: var(--danger); line-height: 1.6; }
</style>
