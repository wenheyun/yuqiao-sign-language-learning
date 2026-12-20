<script setup>
import { computed, onBeforeUnmount, reactive, ref, watch } from 'vue';
import { ElMessage } from 'element-plus';
import { learningApi, sign2textApi } from '../api/index.js';
import { computeFingerprints, computeFingerprintsFromVideo, loadImageFile } from '../utils/image-fingerprint.js';

const mode = ref('upload');
const fileInput = ref();
const videoRef = ref();
const cameraStream = ref(null);
const cameraLoading = ref(false);
const cameraError = ref('');
const previewUrl = ref('');
const fingerprints = ref([]);
const recognizing = ref(false);
const result = ref(null);
const errorMessage = ref('');
const selected = ref([]);
const manualKeyword = ref('');
const manualResults = ref([]);
const manualLoading = ref(false);
const manualSearched = ref(false);
const brokenMatches = reactive({});
const brokenManual = reactive({});

let releasePreview = () => {};

const recognizedText = computed(() => selected.value.map((item) => item.word).join(''));
const confidenceText = { high: '相似度很高', medium: '较为相似', low: '相似度较低' };

function stopCamera() {
  cameraStream.value?.getTracks().forEach((track) => track.stop());
  cameraStream.value = null;
  if (videoRef.value) videoRef.value.srcObject = null;
}

function resetPreviewState() {
  releasePreview();
  releasePreview = () => {};
  previewUrl.value = '';
  fingerprints.value = [];
  result.value = null;
  errorMessage.value = '';
}

function clearPreview() {
  stopCamera();
  resetPreviewState();
}

function pickFile() {
  fileInput.value?.click();
}

async function handleFile(file) {
  if (!file) return;
  clearPreview();
  recognizing.value = true;
  try {
    const loaded = await loadImageFile(file);
    previewUrl.value = loaded.dataUrl;
    releasePreview = loaded.release;
    fingerprints.value = computeFingerprints(loaded.source);
    await recognize();
  } catch (error) {
    errorMessage.value = error.message;
  } finally {
    recognizing.value = false;
  }
}

function onFileChange(event) {
  const [file] = event.target.files || [];
  handleFile(file);
  event.target.value = '';
}

function onDrop(event) {
  const [file] = event.dataTransfer?.files || [];
  if (file) handleFile(file);
}

async function recognize() {
  if (!fingerprints.value.length) {
    errorMessage.value = '请先选择或拍摄一张图片';
    return;
  }
  recognizing.value = true;
  errorMessage.value = '';
  result.value = null;
  try {
    const response = await sign2textApi.recognize(fingerprints.value);
    result.value = response.data;
  } catch (error) {
    errorMessage.value = error.message;
  } finally {
    recognizing.value = false;
  }
}

async function startCamera() {
  cameraError.value = '';
  if (!navigator.mediaDevices?.getUserMedia) {
    cameraError.value = '当前浏览器或非 HTTPS 环境不支持摄像头，请改用上传图片。';
    return;
  }
  cameraLoading.value = true;
  try {
    cameraStream.value = await navigator.mediaDevices.getUserMedia({
      video: { facingMode: { ideal: 'environment' }, width: { ideal: 1280 } },
      audio: false,
    });
    videoRef.value.srcObject = cameraStream.value;
    await videoRef.value.play();
  } catch {
    cameraError.value = '无法启动摄像头，请检查权限或设备连接；也可以直接上传图片。';
    stopCamera();
  } finally {
    cameraLoading.value = false;
  }
}

async function captureFrame() {
  const video = videoRef.value;
  if (!video || !video.videoWidth) {
    cameraError.value = '摄像头画面尚未就绪，请稍等再拍。';
    return;
  }
  cameraError.value = '';
  resetPreviewState();
  const width = Math.min(video.videoWidth, 1280);
  const height = Math.round((video.videoHeight / video.videoWidth) * width);
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const context = canvas.getContext('2d', { willReadFrequently: true });
  context.drawImage(video, 0, 0, width, height);
  stopCamera();
  previewUrl.value = canvas.toDataURL('image/jpeg', 0.85);
  try {
    fingerprints.value = computeFingerprints(canvas);
    await recognize();
  } catch (error) {
    errorMessage.value = error.message;
  }
}

function addWord(item) {
  if (selected.value.some((word) => word.wordId === item.wordId)) {
    ElMessage.info(`“${item.word}”已在识别结果中`);
    return;
  }
  selected.value.push({ wordId: item.wordId, word: item.word });
  ElMessage.success(`已加入“${item.word}”`);
}

function removeWord(index) {
  selected.value.splice(index, 1);
}

function clearSelected() {
  selected.value = [];
}

async function copyResult() {
  if (!recognizedText.value) return;
  try {
    await navigator.clipboard.writeText(recognizedText.value);
    ElMessage.success('识别结果已复制');
  } catch {
    ElMessage.warning('浏览器未允许自动复制，请手动选择下方文字复制');
  }
}

function speakResult() {
  if (!recognizedText.value) return;
  if (!('speechSynthesis' in window)) {
    ElMessage.warning('当前浏览器不支持语音朗读');
    return;
  }
  window.speechSynthesis.cancel();
  const utterance = new SpeechSynthesisUtterance(recognizedText.value);
  utterance.lang = 'zh-CN';
  utterance.rate = 0.9;
  window.speechSynthesis.speak(utterance);
}

async function searchManual() {
  const keyword = manualKeyword.value.trim();
  if (!keyword) {
    ElMessage.warning('请输入要查找的词条');
    return;
  }
  manualLoading.value = true;
  manualSearched.value = true;
  try {
    const response = await learningApi.words({ keyword, pageSize: 8 });
    manualResults.value = response.data.list;
  } catch (error) {
    ElMessage.error(error.message);
    manualResults.value = [];
  } finally {
    manualLoading.value = false;
  }
}

watch(mode, (value) => {
  if (value !== 'camera') stopCamera();
});

onBeforeUnmount(() => {
  stopCamera();
  releasePreview();
});
</script>

<template>
  <section class="soft-card recognition-panel" aria-labelledby="recognition-title">
    <header class="recognition-heading">
      <h2 id="recognition-title">识图找词</h2>
      <el-tag type="success" effect="plain">站内图示检索</el-tag>
    </header>
    <p class="muted">
      上传站内手语图示、网页截图，或用摄像头拍摄屏幕上的图示，返回最相近的词条。结果需要你人工确认，避免把相近动作认错。
    </p>
    <el-alert class="scope-alert" type="info" :closable="false" show-icon title="识别范围与隐私">
      <template #default>
        <p>当前基于 240 张站内学习图示的灰度指纹检索，<strong>不是通用的真人手语照片识别</strong>；真人照片、复杂背景、遮挡或角度变化可能无法匹配。</p>
        <p>图片只在你的浏览器内缩放为 32×32 灰度指纹，原图不会上传或保存。</p>
      </template>
    </el-alert>

    <el-tabs v-model="mode" class="recognition-tabs">
      <el-tab-pane label="上传图片" name="upload">
        <div
          class="drop-zone"
          @dragover.prevent
          @drop.prevent="onDrop"
        >
          <input ref="fileInput" class="file-input" type="file" accept="image/*" aria-label="选择手语图示图片" @change="onFileChange" />
          <el-button type="primary" :disabled="recognizing" @click="pickFile">选择图片</el-button>
          <span>或将 JPG、PNG、WEBP 图片拖到这里（最大 10MB）</span>
        </div>
      </el-tab-pane>
      <el-tab-pane label="拍照识别" name="camera">
        <video ref="videoRef" class="camera-video" autoplay muted playsinline aria-label="摄像头实时预览" />
        <p v-if="cameraError" class="text-danger" role="alert">{{ cameraError }}</p>
        <div class="camera-actions">
          <el-button v-if="!cameraStream" type="primary" :loading="cameraLoading" @click="startCamera">启动摄像头</el-button>
          <template v-else>
            <el-button type="primary" @click="captureFrame">拍摄并识别</el-button>
            <el-button @click="stopCamera">关闭摄像头</el-button>
          </template>
        </div>
        <p class="camera-hint muted">拍摄时请让手语图示完整、清晰地占据画面中央，避免反光和倾斜。</p>
      </el-tab-pane>
    </el-tabs>

    <div v-if="previewUrl" class="preview-block">
      <img :src="previewUrl" alt="待识别图片预览" class="preview-image" />
      <div class="preview-actions">
        <el-button :loading="recognizing" @click="recognize">重新识别</el-button>
        <el-button @click="clearPreview">清除图片</el-button>
      </div>
    </div>

    <el-alert v-if="errorMessage" type="error" :closable="false" :title="errorMessage" show-icon role="alert" />
    <p v-if="recognizing" class="muted" role="status">正在比对站内图示指纹…</p>

    <div v-if="result" class="recognition-result" aria-live="polite">
      <el-alert
        v-if="!result.matched"
        type="warning"
        :closable="false"
        show-icon
        title="没有找到足够相近的站内图示"
        :description="result.notice"
      />
      <template v-else>
        <el-alert
          :type="result.ambiguous ? 'warning' : 'success'"
          :closable="false"
          show-icon
          :title="`找到 ${result.matches.length} 个相近词条，最高相似度 ${(result.bestScore * 100).toFixed(1)}%`"
          :description="result.notice"
        />
        <ul class="match-list">
          <li v-for="match in result.matches" :key="match.wordId" class="match-card">
            <img v-if="!brokenMatches[match.wordId]" :src="match.imageUrl" :alt="`${match.word}手语图示`" loading="lazy" @error="brokenMatches[match.wordId] = true" />
            <div v-else class="thumb-fallback">图示暂不可用</div>
            <div class="match-body">
              <div class="match-title">
                <strong>{{ match.word }}</strong>
                <el-tag :type="match.confidence === 'high' ? 'success' : (match.confidence === 'medium' ? 'warning' : 'info')" size="small">
                  {{ confidenceText[match.confidence] }} {{ (match.score * 100).toFixed(1) }}%
                </el-tag>
              </div>
              <div class="match-actions">
                <router-link :to="`/learn?keyword=${encodeURIComponent(match.word)}`">查看词条</router-link>
                <el-button size="small" type="primary" plain @click="addWord(match)">加入识别结果</el-button>
              </div>
            </div>
          </li>
        </ul>
      </template>
    </div>

    <div class="result-builder">
      <div class="builder-heading">
        <h3>识别结果</h3>
        <span class="muted">把确认过的词条组合成一句话，可复制或朗读。</span>
      </div>
      <div v-if="selected.length" class="selected-chips">
        <el-tag v-for="(item, index) in selected" :key="`${item.wordId}-${index}`" closable size="large" @close="removeWord(index)">
          {{ item.word }}
        </el-tag>
      </div>
      <p v-else class="muted">还没有加入词条。可点击上方匹配结果的“加入识别结果”。</p>
      <el-input
        :model-value="recognizedText"
        type="textarea"
        :rows="2"
        readonly
        aria-label="识图翻译结果文字"
        placeholder="识别结果会显示在这里"
      />
      <div class="builder-actions">
        <el-button type="primary" :disabled="!recognizedText" @click="speakResult">朗读结果</el-button>
        <el-button :disabled="!recognizedText" @click="copyResult">复制文字</el-button>
        <el-button :disabled="!selected.length" @click="clearSelected">清空结果</el-button>
      </div>
    </div>

    <div class="manual-search">
      <h3>结果不对？按关键词查找</h3>
      <div class="search-row">
        <el-input
          v-model="manualKeyword"
          clearable
          placeholder="例如：谢谢、医生、自行车"
          aria-label="按关键词查找手语词条"
          @keyup.enter="searchManual"
        />
        <el-button type="primary" :loading="manualLoading" @click="searchManual">搜索词条</el-button>
      </div>
      <ul v-if="manualResults.length" class="manual-list">
        <li v-for="word in manualResults" :key="word.id">
          <img v-if="!brokenManual[word.id]" :src="word.imageUrl" :alt="`${word.word}手语图示`" loading="lazy" @error="brokenManual[word.id] = true" />
          <div v-else class="thumb-fallback">图示暂不可用</div>
          <div>
            <strong>{{ word.word }}</strong>
            <p class="muted">{{ word.description }}</p>
            <router-link :to="`/learn?keyword=${encodeURIComponent(word.word)}`">查看词条</router-link>
          </div>
          <el-button size="small" @click="addWord({ wordId: word.id, word: word.word })">加入结果</el-button>
        </li>
      </ul>
      <p v-else-if="manualSearched && !manualLoading" class="muted">没有找到该关键词，可到学习中心按分类浏览。</p>
    </div>
  </section>
</template>

<style scoped>
.recognition-panel { margin-top: 26px; }
.recognition-heading { display: flex; flex-wrap: wrap; align-items: center; gap: 10px; }
.recognition-heading h2 { margin: 0; }
.scope-alert { margin: 16px 0; }
.scope-alert p { margin: 0 0 4px; line-height: 1.7; }
.drop-zone { display: flex; flex-wrap: wrap; align-items: center; gap: 12px; padding: 22px; border: 1px dashed var(--border); border-radius: 12px; background: var(--surface-soft); }
.file-input { position: absolute; width: 1px; height: 1px; opacity: 0; overflow: hidden; }
.camera-video { display: block; width: min(640px, 100%); aspect-ratio: 16 / 9; margin: 0 auto; border-radius: 12px; background: #263832; object-fit: cover; }
.camera-actions { display: flex; flex-wrap: wrap; justify-content: center; gap: 10px; margin-top: 12px; }
.camera-hint { margin-top: 8px; text-align: center; font-size: 13px; }
.preview-block { margin-top: 16px; text-align: center; }
.preview-image { display: block; max-width: min(640px, 100%); max-height: 360px; margin: 0 auto; border: 1px solid var(--border); border-radius: 12px; object-fit: contain; }
.preview-actions { display: flex; flex-wrap: wrap; justify-content: center; gap: 10px; margin-top: 10px; }
.recognition-result { margin-top: 16px; }
.match-list { display: grid; grid-template-columns: repeat(auto-fill, minmax(320px, 1fr)); gap: 12px; padding: 0; margin: 14px 0 0; list-style: none; }
.match-card { display: flex; gap: 12px; padding: 12px; border: 1px solid var(--border); border-radius: 12px; background: var(--surface); }
.match-card > img { width: 112px; height: 63px; object-fit: cover; border-radius: 8px; background: var(--surface-soft); }
.thumb-fallback { display: grid; place-items: center; width: 112px; height: 63px; border-radius: 8px; background: var(--surface-soft); color: var(--text-secondary); font-size: 12px; text-align: center; }
.match-body { display: flex; flex: 1; flex-direction: column; justify-content: space-between; gap: 8px; min-width: 0; }
.match-title { display: flex; flex-wrap: wrap; align-items: center; gap: 8px; }
.match-title strong { font-size: 18px; }
.match-actions { display: flex; flex-wrap: wrap; align-items: center; justify-content: space-between; gap: 8px; }
.match-actions a { white-space: nowrap; }
.result-builder { margin-top: 22px; padding-top: 18px; border-top: 1px solid var(--border); }
.builder-heading { display: flex; flex-wrap: wrap; align-items: baseline; gap: 10px; }
.builder-heading h3 { margin: 0; }
.selected-chips { display: flex; flex-wrap: wrap; gap: 8px; margin: 12px 0; }
.builder-actions { display: flex; flex-wrap: wrap; gap: 10px; margin-top: 10px; }
.manual-search { margin-top: 24px; padding-top: 18px; border-top: 1px solid var(--border); }
.manual-search h3 { margin-top: 0; }
.search-row { display: flex; flex-wrap: wrap; gap: 10px; }
.manual-list { display: grid; grid-template-columns: repeat(auto-fill, minmax(240px, 1fr)); gap: 12px; padding: 0; margin: 14px 0 0; list-style: none; }
.manual-list li { display: flex; gap: 10px; padding: 10px; border: 1px solid var(--border); border-radius: 12px; background: var(--surface); }
.manual-list img { width: 88px; height: 50px; object-fit: cover; border-radius: 8px; background: var(--surface-soft); }
.manual-list .thumb-fallback { width: 88px; height: 50px; }
.manual-list div { flex: 1; min-width: 0; }
.manual-list p { margin: 4px 0; font-size: 13px; }
.manual-list a { color: var(--primary, #2f5d50); font-size: 13px; }
@media (max-width: 640px) {
  .match-card { flex-direction: column; }
  .match-card > img { width: 100%; height: auto; aspect-ratio: 16 / 9; }
  .match-card .thumb-fallback { width: 100%; height: auto; aspect-ratio: 16 / 9; }
  .manual-list li { flex-wrap: wrap; }
  .manual-list img { width: 100%; height: auto; aspect-ratio: 16 / 9; }
  .manual-list .thumb-fallback { width: 100%; height: auto; aspect-ratio: 16 / 9; }
}
</style>