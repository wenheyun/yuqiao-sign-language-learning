<script setup>
import { onMounted, reactive, ref } from 'vue';
import { adminApi } from '../api/index.js';
import AdminNav from '../components/AdminNav.vue';

const logs = ref([]);
const total = ref(0);
const loading = ref(false);
const loadError = ref('');
const filters = reactive({ keyword: '', action: '', page: 1, pageSize: 10 });
const actionOptions = [
  { value: '', label: '全部操作' },
  { value: 'word.create', label: '新增词条' },
  { value: 'word.update', label: '修改词条' },
  { value: 'word.delete', label: '删除词条' },
  { value: 'word.import', label: 'CSV导入' },
  { value: 'word.export', label: 'CSV导出' },
  { value: 'word.image_upload', label: '上传图片' },
  { value: 'word.auto_image', label: '自动配图' },
  { value: 'user.role_update', label: '调整用户角色' },
];
const actionNames = Object.fromEntries(actionOptions.filter((item) => item.value).map((item) => [item.value, item.label]));
const roleNames = { admin: '主管理员', sub_admin: '子管理员', user: '普通用户', unknown: '未知' };
const targetNames = { sign_word: '词条', user: '用户', upload: '图片', csv: 'CSV' };

async function loadLogs() {
  loading.value = true;
  loadError.value = '';
  try {
    const response = await adminApi.logs({
      page: filters.page,
      pageSize: filters.pageSize,
      keyword: filters.keyword.trim() || undefined,
      action: filters.action || undefined,
    });
    logs.value = response.data.list;
    total.value = response.data.total;
  } catch (error) {
    loadError.value = error.message;
  } finally {
    loading.value = false;
  }
}

function search() {
  filters.page = 1;
  loadLogs();
}

function resetFilters() {
  filters.keyword = '';
  filters.action = '';
  filters.page = 1;
  loadLogs();
}

function formatTime(value) {
  return value ? new Date(value).toLocaleString('zh-CN', { hour12: false }) : '—';
}

onMounted(loadLogs);
</script>

<template>
  <div>
    <header class="page-heading">
      <h1>操作日志</h1>
      <p>仅主管理员可查看。日志记录管理类写操作，不保存密码、令牌、CSV文件内容或用户隐私数据。</p>
    </header>
    <AdminNav />

    <section class="soft-card" aria-labelledby="log-list-title">
      <div class="log-head">
        <h2 id="log-list-title">管理操作记录</h2>
        <span class="muted">共 {{ total }} 条</span>
      </div>
      <form class="filter-bar" aria-label="日志筛选" @submit.prevent="search">
        <el-input v-model="filters.keyword" clearable placeholder="搜索账号、目标或详情" aria-label="搜索操作日志" />
        <el-select v-model="filters.action" aria-label="按操作类型筛选">
          <el-option v-for="item in actionOptions" :key="item.value" :value="item.value" :label="item.label" />
        </el-select>
        <el-button type="primary" native-type="submit">查询</el-button>
        <el-button @click="resetFilters">重置</el-button>
      </form>

      <el-alert v-if="loadError" type="error" :closable="false" :title="`日志加载失败：${loadError}`" show-icon role="alert">
        <template #default><el-button size="small" @click="loadLogs">重新加载</el-button></template>
      </el-alert>

      <div class="admin-table-wrap">
        <el-table v-loading="loading" :data="logs" row-key="id" empty-text="暂无操作日志" :aria-busy="loading" class="admin-table">
          <el-table-column label="时间" width="180">
            <template #default="{ row }">{{ formatTime(row.createTime) }}</template>
          </el-table-column>
          <el-table-column label="操作者" width="170">
            <template #default="{ row }">
              <strong>{{ row.username }}</strong>
              <div class="muted small">{{ roleNames[row.role] || row.role }}</div>
            </template>
          </el-table-column>
          <el-table-column label="操作" width="130">
            <template #default="{ row }">{{ actionNames[row.action] || row.action }}</template>
          </el-table-column>
          <el-table-column label="目标" width="140">
            <template #default="{ row }">
              <span>{{ targetNames[row.targetType] || row.targetType }}</span>
              <div class="muted small">{{ row.targetId || '—' }}</div>
            </template>
          </el-table-column>
          <el-table-column prop="detail" label="详情" min-width="280" show-overflow-tooltip />
          <el-table-column prop="ip" label="来源IP" width="150" show-overflow-tooltip>
            <template #default="{ row }">{{ row.ip || '—' }}</template>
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
        @current-change="loadLogs"
      />
    </section>
  </div>
</template>

<style scoped>
.log-head { display: flex; flex-wrap: wrap; align-items: baseline; justify-content: space-between; gap: 8px; }
.log-head h2 { margin: 0; font-size: 1.25rem; }
.filter-bar { display: flex; flex-wrap: wrap; gap: 10px; margin: 18px 0; }
.filter-bar .el-input { width: 280px; }
.filter-bar .el-select { width: 170px; }
.admin-table-wrap { width: 100%; overflow-x: auto; }
.admin-table { min-width: 1020px; }
.small { font-size: 0.78rem; line-height: 1.5; }
.el-pagination { justify-content: center; margin-top: 20px; }
@media (max-width: 700px) {
  .filter-bar .el-input, .filter-bar .el-select, .filter-bar .el-button { width: 100%; margin-left: 0; }
}
</style>
