<script setup>
import { ref } from 'vue';
import { ElMessage } from 'element-plus';
import { adminApi } from '../api/index.js';
import AdminNav from '../components/AdminNav.vue';
import { downloadBlob, exportDateStamp } from '../utils/download.js';

const fileList = ref([]);
const uploading = ref(false);
const exporting = ref(false);
const result = ref(null);
const rowErrors = ref([]);

function handleFileChange(uploadFile) {
  const file = uploadFile.raw;
  if (!file?.name.toLowerCase().endsWith('.csv')) {
    ElMessage.error('请选择CSV文件');
    fileList.value = [];
    return;
  }
  if (file.size > 5 * 1024 * 1024) {
    ElMessage.error('文件不能超过5MB');
    fileList.value = [];
    return;
  }
  fileList.value = [uploadFile];
  result.value = null;
  rowErrors.value = [];
}

async function submit() {
  const file = fileList.value[0]?.raw;
  if (!file) {
    ElMessage.warning('请先选择CSV文件');
    return;
  }
  uploading.value = true;
  result.value = null;
  rowErrors.value = [];
  try {
    const response = await adminApi.importWords(file);
    result.value = response.data;
    ElMessage.success('词条导入完成');
    fileList.value = [];
  } catch (error) {
    rowErrors.value = Array.isArray(error.data?.errors) ? error.data.errors : [];
    ElMessage.error(error.message);
  } finally {
    uploading.value = false;
  }
}

async function exportWords() {
  if (exporting.value) return;
  exporting.value = true;
  try {
    const blob = await adminApi.exportWords();
    downloadBlob(blob, `sign-words-${exportDateStamp()}.csv`);
    ElMessage.success('词条CSV备份已下载');
  } catch (error) {
    ElMessage.error(error.message);
  } finally {
    exporting.value = false;
  }
}
</script>

<template>
  <div>
    <header class="page-heading"><h1>词条批量导入</h1><p>通过UTF-8编码的CSV批量新增或更新词条；任一行校验失败都会回滚整次导入。主管理员和子管理员均可使用本页。</p></header>
    <AdminNav />
    <section class="soft-card import-card" aria-labelledby="import-title">
      <div class="import-head">
        <h2 id="import-title">上传CSV文件</h2>
        <el-button @click="exportWords" :loading="exporting" aria-label="导出全部词条CSV备份">导出CSV备份</el-button>
      </div>
      <el-alert type="info" :closable="false" title="必填表头：category_id、word、difficulty；可选：video_url、image_url、caption_url、description。媒体可留空，页面会显示占位提示；字幕必须是真实配套的 .vtt 文件。单次1至5000行，文件不超过5MB。" show-icon />
      <pre class="csv-example" aria-label="CSV内容示例">category_id,word,video_url,image_url,caption_url,description,difficulty
3,示例词,,/test-images/placeholder-daily.svg,,请替换为经授权的真实素材、字幕与释义,1</pre>
      <p class="muted">“示例词”只是格式说明，不是手语教学内容，请勿作为真实词条导入。</p>
      <el-upload v-model:file-list="fileList" drag accept=".csv,text/csv" :limit="1" :auto-upload="false" :on-change="handleFileChange" aria-label="选择一个CSV词条文件，也可将文件拖到此处">
        <div class="upload-text"><strong>将CSV拖到此处，或点击选择文件</strong><p>仅选择一个文件；已有同名词条会更新。按 Enter 或空格也可打开文件选择器。</p></div>
      </el-upload>
      <el-button class="submit-button" type="primary" :loading="uploading" :disabled="!fileList.length" @click="submit">开始导入</el-button>
      <div v-if="rowErrors.length" role="alert" aria-label="CSV导入校验错误">
      <el-table :data="rowErrors" class="import-errors" max-height="360">
        <el-table-column prop="row" label="CSV行号" width="120" /><el-table-column prop="message" label="错误原因" />
      </el-table>
      </div>
      <div v-if="result" role="status"><el-result icon="success" title="导入完成" :sub-title="`共 ${result.totalRows} 行，新增 ${result.insertedCount} 条，更新 ${result.updatedCount} 条`" /></div>
    </section>
  </div>
</template>

<style scoped>
.import-card { max-width: 850px; }
.import-head { display: flex; flex-wrap: wrap; align-items: center; justify-content: space-between; gap: 12px; }
.import-head h2 { margin: 0 0 16px; }
.import-head .el-button { margin-bottom: 16px; }
h2 { margin-top: 0; }
@media (max-width: 600px) {
  .import-head { align-items: flex-start; }
  .import-head .el-button { width: 100%; margin: 0 0 16px; }
}
.csv-example { padding: 16px; overflow-x: auto; border-radius: 10px; background: var(--surface-soft); line-height: 1.7; }
.el-upload { margin: 24px 0; }
:deep(.el-upload-dragger) { padding: 36px 20px; }
.upload-text p { color: var(--text-secondary); }
.submit-button { min-width: 140px; }
</style>
