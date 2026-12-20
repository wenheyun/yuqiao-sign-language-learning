<script setup>
import { computed, nextTick, onMounted, reactive, ref } from 'vue';
import { ElMessage, ElMessageBox } from 'element-plus';
import { adminApi, learningApi } from '../api/index.js';
import AdminNav from '../components/AdminNav.vue';
import WordIllustration from '../components/WordIllustration.vue';
import { downloadBlob, exportDateStamp } from '../utils/download.js';

const categories = ref([]);
const words = ref([]);
const total = ref(0);
const loading = ref(false);
const loadError = ref('');
const exporting = ref(false);
const autoFilling = ref(false);
const autoRowId = ref(null);
const thumbErrors = ref(new Set());
const filters = reactive({ keyword: '', categoryId: undefined, difficulty: undefined, page: 1, pageSize: 10 });

const dialogVisible = ref(false);
const dialogMode = ref('create');
const editingId = ref(null);
const formRef = ref();
const saving = ref(false);
const uploadingImage = ref(false);
const formError = ref('');
const imageInput = ref();
const dialogTitle = computed(() => (dialogMode.value === 'create' ? '新增词条' : '编辑词条'));
const difficultyNames = { 1: '入门', 2: '基础', 3: '进阶' };

function emptyForm() {
  return {
    categoryId: undefined,
    word: '',
    difficulty: 1,
    description: '',
    videoUrl: '',
    imageUrl: '',
    captionUrl: '',
  };
}
const form = reactive(emptyForm());
const rules = {
  categoryId: [{ required: true, message: '请选择词条分类', trigger: 'change' }],
  word: [
    { required: true, message: '请输入词条文字', trigger: 'blur' },
    { max: 100, message: '词条不能超过100个字符', trigger: 'blur' },
  ],
  difficulty: [{ required: true, message: '请选择难度', trigger: 'change' }],
  description: [{ max: 10000, message: '释义不能超过10000个字符', trigger: 'blur' }],
};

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
  loadError.value = '';
  try {
    const response = await adminApi.words({
      ...filters,
      categoryId: filters.categoryId || undefined,
      difficulty: filters.difficulty || undefined,
      keyword: filters.keyword.trim() || undefined,
    });
    words.value = response.data.list;
    total.value = response.data.total;
    thumbErrors.value = new Set();
  } catch (error) {
    loadError.value = error.message;
  } finally {
    loading.value = false;
  }
}

function search() {
  filters.page = 1;
  loadWords();
}

function resetFilters() {
  filters.keyword = '';
  filters.categoryId = undefined;
  filters.difficulty = undefined;
  filters.page = 1;
  loadWords();
}

async function openCreate() {
  dialogMode.value = 'create';
  editingId.value = null;
  Object.assign(form, emptyForm());
  formError.value = '';
  dialogVisible.value = true;
  await nextTick();
  formRef.value?.clearValidate();
}

async function openEdit(row) {
  dialogMode.value = 'edit';
  editingId.value = row.id;
  Object.assign(form, {
    categoryId: row.categoryId,
    word: row.word,
    difficulty: row.difficulty,
    description: row.description || '',
    videoUrl: row.videoUrl || '',
    imageUrl: row.imageUrl || '',
    captionUrl: row.captionUrl || '',
  });
  formError.value = '';
  dialogVisible.value = true;
  await nextTick();
  formRef.value?.clearValidate();
}

async function save() {
  if (saving.value) return;
  formError.value = '';
  const valid = await formRef.value.validate().catch(() => false);
  if (!valid) return;
  saving.value = true;
  try {
    const payload = {
      categoryId: form.categoryId,
      word: form.word.trim(),
      difficulty: form.difficulty,
      description: form.description,
      videoUrl: form.videoUrl.trim(),
      imageUrl: form.imageUrl.trim(),
      captionUrl: form.captionUrl.trim(),
    };
    if (dialogMode.value === 'create') await adminApi.createWord(payload);
    else await adminApi.updateWord(editingId.value, payload);
    ElMessage.success(dialogMode.value === 'create' ? '词条已新增' : '词条已保存');
    dialogVisible.value = false;
    await loadWords();
  } catch (error) {
    formError.value = error.message;
  } finally {
    saving.value = false;
  }
}

async function removeWord(row) {
  try {
    await ElMessageBox.confirm(
      `删除词条「${row.word}」后，其关联自测题也会一并删除。此操作不可撤销。`,
      '确认删除词条',
      {
        type: 'warning',
        confirmButtonText: '确认删除',
        cancelButtonText: '取消',
        confirmButtonClass: 'el-button--danger',
      },
    );
  } catch {
    return;
  }
  try {
    await adminApi.deleteWord(row.id);
    ElMessage.success('词条已删除');
    if (words.value.length === 1 && filters.page > 1) filters.page -= 1;
    await loadWords();
  } catch (error) {
    ElMessage.error(error.message);
  }
}

function triggerImagePicker() {
  imageInput.value?.click();
}

function thumbSrc(row) {
  return thumbErrors.value.has(row.id) ? '/test-images/placeholder-sign.svg' : row.imageUrl;
}

function onThumbError(row) {
  thumbErrors.value = new Set(thumbErrors.value).add(row.id);
}

async function autoFillRow(row) {
  if (autoRowId.value) return;
  autoRowId.value = row.id;
  try {
    const response = await adminApi.autoImage(row.id);
    row.imageUrl = response.data.imageUrl;
    thumbErrors.value = new Set([...thumbErrors.value].filter((id) => id !== row.id));
    if (editingId.value === row.id && dialogVisible.value) form.imageUrl = response.data.imageUrl;
    if (response.data.matched) {
      ElMessage.success(`已为「${row.word}」匹配网络示意图`);
    } else {
      ElMessage.warning(`未找到可用网络图片，「${row.word}」已使用统一占位图`);
    }
  } catch (error) {
    ElMessage.error(error.message);
  } finally {
    autoRowId.value = null;
  }
}

async function autoFillMissing() {
  if (autoFilling.value) return;
  autoFilling.value = true;
  let processed = 0;
  let matched = 0;
  let fallback = 0;
  try {
    for (let round = 0; round < 10; round += 1) {
      const response = await adminApi.autoImages(5);
      const data = response.data;
      processed += data.processed;
      matched += data.matchedCount;
      fallback += data.fallbackCount;
      if (!data.processed || data.remaining <= 0) break;
    }
    if (!processed) {
      ElMessage.info('当前没有缺少图片的词条');
    } else {
      ElMessage.success(`自动配图完成：处理 ${processed} 条，命中 ${matched} 条，回退占位 ${fallback} 条`);
    }
    await loadWords();
  } catch (error) {
    ElMessage.error(error.message);
  } finally {
    autoFilling.value = false;
  }
}

function onImageSelected(event) {
  const file = event.target.files?.[0];
  event.target.value = '';
  if (!file) return;
  if (!['image/png', 'image/jpeg', 'image/webp', 'image/gif'].includes(file.type)) {
    ElMessage.error('仅支持PNG、JPEG、WebP或GIF图片');
    return;
  }
  if (file.size > 2 * 1024 * 1024) {
    ElMessage.error('图片不能超过2MB');
    return;
  }
  uploadImage(file);
}

async function uploadImage(file) {
  uploadingImage.value = true;
  try {
    const response = await adminApi.uploadImage(file);
    form.imageUrl = response.data.url;
    ElMessage.success('图片已上传，保存词条后生效');
  } catch (error) {
    ElMessage.error(error.message);
  } finally {
    uploadingImage.value = false;
  }
}

async function exportWords() {
  if (exporting.value) return;
  exporting.value = true;
  try {
    const blob = await adminApi.exportWords();
    downloadBlob(blob, `sign-words-${exportDateStamp()}.csv`);
    ElMessage.success('已导出全部词条 CSV 备份');
  } catch (error) {
    ElMessage.error(error.message);
  } finally {
    exporting.value = false;
  }
}

onMounted(() => {
  loadCategories();
  loadWords();
});
</script>

<template>
  <div>
    <header class="page-heading">
      <h1>词条管理</h1>
      <p>维护词条、释义、分类与授权素材。子管理员可以完成本页全部操作，但无法进入用户角色与操作日志页面。</p>
    </header>
    <AdminNav />

    <section class="soft-card admin-card" aria-labelledby="word-toolbar-title">
      <div class="toolbar-head">
        <h2 id="word-toolbar-title">词条列表</h2>
        <div class="toolbar-actions">
          <el-button :loading="autoFilling" aria-label="为所有缺少图片的词条自动配图" @click="autoFillMissing">为缺图词条自动配图</el-button>
          <el-button @click="exportWords" :loading="exporting" aria-label="一键导出全部词条CSV备份">导出CSV备份</el-button>
          <el-button type="primary" @click="openCreate">新增词条</el-button>
        </div>
      </div>
      <p class="auto-image-hint">自动配图会联网检索公开图片作为比赛演示配图。搜索失败或链接失效时回退统一占位图，可随时手动上传替换；请核对素材授权后使用。</p>

      <form class="filter-bar" aria-label="词条筛选" @submit.prevent="search">
        <el-input v-model="filters.keyword" clearable placeholder="搜索词条" aria-label="搜索词条" />
        <el-select v-model="filters.categoryId" clearable placeholder="全部分类" aria-label="按分类筛选">
          <el-option v-for="item in categories" :key="item.id" :value="item.id" :label="item.categoryName" />
        </el-select>
        <el-select v-model="filters.difficulty" clearable placeholder="全部难度" aria-label="按难度筛选">
          <el-option :value="1" label="入门" /><el-option :value="2" label="基础" /><el-option :value="3" label="进阶" />
        </el-select>
        <el-button type="primary" native-type="submit">查询</el-button>
        <el-button @click="resetFilters">重置</el-button>
      </form>

      <el-alert v-if="loadError" type="error" :closable="false" :title="`词条加载失败：${loadError}`" show-icon role="alert">
        <template #default><el-button size="small" @click="loadWords">重新加载</el-button></template>
      </el-alert>

      <div class="admin-table-wrap">
        <el-table
          v-loading="loading"
          :data="words"
          row-key="id"
          empty-text="暂无词条，可新增词条或到“批量导入”上传CSV"
          :aria-busy="loading"
          class="admin-table"
        >
          <el-table-column label="图片" width="120">
            <template #default="{ row }">
              <img v-if="row.imageUrl" class="table-image" :src="thumbSrc(row)" :alt="`${row.word}示意图缩略图`" loading="lazy" @error="onThumbError(row)">
              <span v-else class="no-media">无图</span>
            </template>
          </el-table-column>
          <el-table-column prop="word" label="词条" min-width="150" show-overflow-tooltip />
          <el-table-column prop="categoryName" label="分类" width="110" />
          <el-table-column label="难度" width="90">
            <template #default="{ row }"><el-tag type="success" effect="light">{{ difficultyNames[row.difficulty] || '未标注' }}</el-tag></template>
          </el-table-column>
          <el-table-column label="素材" min-width="150">
            <template #default="{ row }">
              <span v-if="row.videoUrl" class="media-tag">视频</span>
              <span v-if="row.imageUrl" class="media-tag">图片</span>
              <span v-if="row.captionUrl" class="media-tag">字幕</span>
              <span v-if="!row.videoUrl && !row.imageUrl && !row.captionUrl" class="no-media">仅文字</span>
            </template>
          </el-table-column>
          <el-table-column prop="description" label="释义" min-width="220" show-overflow-tooltip>
            <template #default="{ row }">{{ row.description || '暂未提供释义' }}</template>
          </el-table-column>
          <el-table-column label="操作" width="220" fixed="right">
            <template #default="{ row }">
              <el-button link type="primary" :aria-label="`编辑词条：${row.word}`" @click="openEdit(row)">编辑</el-button>
              <el-button link type="primary" :loading="autoRowId === row.id" :aria-label="`自动配图：${row.word}`" @click="autoFillRow(row)">自动配图</el-button>
              <el-button link type="danger" :aria-label="`删除词条：${row.word}`" @click="removeWord(row)">删除</el-button>
            </template>
          </el-table-column>
        </el-table>
      </div>
      <el-pagination
        v-if="total > filters.pageSize"
        v-model:current-page="filters.page"
        :page-size="filters.pageSize"
        :total="total"
        layout="prev, pager, next, total"
        background
        @current-change="loadWords"
      />
    </section>

    <el-dialog v-model="dialogVisible" :title="dialogTitle" width="760px" destroy-on-close>
      <el-alert
        type="info"
        :closable="false"
        title="素材授权提示"
        description="视频、字幕和图片必须由你提供且具备合法授权。自动配图仅用于本次比赛演示，请核对授权后替换；没有图片时可留空，前台会显示统一占位提示，不会伪造教学内容。"
        show-icon
      />
      <el-form ref="formRef" class="word-form" :model="form" :rules="rules" label-position="top" @submit.prevent="save">
        <div class="form-grid">
          <el-form-item label="分类" prop="categoryId">
            <el-select v-model="form.categoryId" placeholder="请选择分类">
              <el-option v-for="item in categories" :key="item.id" :value="item.id" :label="item.categoryName" />
            </el-select>
          </el-form-item>
          <el-form-item label="难度" prop="difficulty">
            <el-radio-group v-model="form.difficulty">
              <el-radio-button :value="1">入门</el-radio-button>
              <el-radio-button :value="2">基础</el-radio-button>
              <el-radio-button :value="3">进阶</el-radio-button>
            </el-radio-group>
          </el-form-item>
        </div>
        <el-form-item label="词条文字" prop="word">
          <el-input v-model="form.word" maxlength="100" show-word-limit placeholder="例如：你好" />
        </el-form-item>
        <el-form-item label="释义" prop="description">
          <el-input v-model="form.description" type="textarea" :rows="4" maxlength="10000" show-word-limit placeholder="提供经确认的释义，不要填写未经核实的教学内容。" />
        </el-form-item>
        <el-form-item label="视频地址（可选）" prop="videoUrl">
          <el-input v-model="form.videoUrl" placeholder="/media/hello.mp4 或 HTTPS 视频地址" />
        </el-form-item>
        <el-form-item label="图片（可选）">
          <div class="image-field">
            <WordIllustration
              :src="form.imageUrl"
              alt="词条图片预览"
              placeholder-title="尚未选择图片"
              placeholder-note="上传授权图片，或粘贴站内/HTTPS图片地址。"
            />
            <div class="image-actions">
              <input ref="imageInput" class="sr-only" type="file" accept="image/png,image/jpeg,image/webp,image/gif" @change="onImageSelected">
              <el-button :loading="uploadingImage" @click="triggerImagePicker">选择并上传图片</el-button>
              <el-button v-if="form.imageUrl" @click="form.imageUrl = ''">清除图片</el-button>
              <p class="muted">PNG、JPEG、WebP 或 GIF，单张不超过2MB。上传后仍可手动修改下方地址。</p>
            </div>
          </div>
        </el-form-item>
        <el-form-item label="图片地址" prop="imageUrl">
          <el-input v-model="form.imageUrl" placeholder="/test-images/placeholder-daily.svg 或 HTTPS 图片地址" />
        </el-form-item>
        <el-form-item label="字幕地址（可选）" prop="captionUrl">
          <el-input v-model="form.captionUrl" placeholder="必须是与视频真实配套的 .vtt 字幕地址" />
        </el-form-item>
        <p v-if="formError" class="text-danger form-error" role="alert">{{ formError }}</p>
        <div class="dialog-actions">
          <el-button @click="dialogVisible = false">取消</el-button>
          <el-button type="primary" native-type="submit" :loading="saving">保存词条</el-button>
        </div>
      </el-form>
    </el-dialog>
  </div>
</template>

<style scoped>
.admin-card { padding-top: 20px; }
.toolbar-head { display: flex; flex-wrap: wrap; align-items: center; justify-content: space-between; gap: 12px; margin-bottom: 18px; }
.toolbar-head h2 { margin: 0; font-size: 1.25rem; }
.toolbar-actions { display: flex; flex-wrap: wrap; gap: 8px; }
.toolbar-actions .el-button { margin: 0; }
.filter-bar { display: flex; flex-wrap: wrap; gap: 10px; margin-bottom: 18px; }
.auto-image-hint { margin: -6px 0 16px; color: var(--text-secondary); font-size: 0.82rem; line-height: 1.7; }
.filter-bar .el-input { width: 240px; }
.filter-bar .el-select { width: 160px; }
.admin-table-wrap { width: 100%; overflow-x: auto; }
.admin-table { min-width: 920px; }
.table-image { display: block; width: 84px; height: 52px; border-radius: 8px; object-fit: cover; background: var(--surface-soft); }
.no-media { color: var(--text-secondary); font-size: 0.82rem; }
.media-tag { display: inline-block; margin: 2px 5px 2px 0; padding: 2px 7px; border: 1px solid var(--border); border-radius: 999px; color: var(--text-secondary); font-size: 0.78rem; }
.el-pagination { justify-content: center; margin-top: 20px; }
.word-form { margin-top: 20px; }
.form-grid { display: grid; grid-template-columns: 1fr 1fr; gap: 16px; }
.form-grid .el-select { width: 100%; }
.image-field { display: grid; grid-template-columns: 260px minmax(0, 1fr); gap: 16px; width: 100%; align-items: start; }
.image-actions { display: flex; flex-wrap: wrap; gap: 8px; align-items: flex-start; }
.image-actions .el-button { margin: 0; }
.image-actions p { flex-basis: 100%; margin: 0; font-size: 0.82rem; line-height: 1.7; }
.form-error { margin: 0 0 14px; }
.dialog-actions { display: flex; justify-content: flex-end; gap: 10px; }
@media (max-width: 700px) {
  .filter-bar .el-input, .filter-bar .el-select { width: 100%; }
  .filter-bar .el-button { width: 100%; margin-left: 0; }
  .form-grid, .image-field { grid-template-columns: 1fr; }
  .image-field :deep(.word-illustration) { max-width: 320px; }
  .toolbar-actions { width: 100%; }
  .toolbar-actions .el-button { flex: 1; }
  .dialog-actions { flex-direction: column-reverse; }
  .dialog-actions .el-button { width: 100%; margin-left: 0; }
}
</style>
