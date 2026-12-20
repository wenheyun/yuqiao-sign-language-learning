<script setup>
import { onMounted, reactive, ref } from 'vue';
import { ElMessage, ElMessageBox } from 'element-plus';
import { adminApi } from '../api/index.js';
import AdminNav from '../components/AdminNav.vue';
import { authState } from '../stores/auth.js';

const users = ref([]);
const total = ref(0);
const loading = ref(false);
const loadError = ref('');
const savingId = ref(null);
const filters = reactive({ keyword: '', role: '', page: 1, pageSize: 10 });
const roleNames = { admin: '主管理员', sub_admin: '子管理员', user: '普通用户' };
const roleTagTypes = { admin: 'danger', sub_admin: 'warning', user: 'info' };

async function loadUsers() {
  loading.value = true;
  loadError.value = '';
  try {
    const response = await adminApi.users({
      page: filters.page,
      pageSize: filters.pageSize,
      keyword: filters.keyword.trim() || undefined,
      role: filters.role || undefined,
    });
    users.value = response.data.list;
    total.value = response.data.total;
  } catch (error) {
    loadError.value = error.message;
  } finally {
    loading.value = false;
  }
}

function search() {
  filters.page = 1;
  loadUsers();
}

function resetFilters() {
  filters.keyword = '';
  filters.role = '';
  filters.page = 1;
  loadUsers();
}

async function changeRole(row, role) {
  const roleName = roleNames[role];
  try {
    await ElMessageBox.confirm(
      `将账号「${row.username}」调整为${roleName}？${role === 'sub_admin' ? '子管理员可维护词条、导入导出和上传图片，但不能管理用户或查看日志。' : '该账号将失去管理后台权限。'}`,
      '确认调整角色',
      { type: 'warning', confirmButtonText: '确认调整', cancelButtonText: '取消' },
    );
  } catch {
    return;
  }
  savingId.value = row.id;
  try {
    await adminApi.updateUserRole(row.id, role);
    ElMessage.success(`已将 ${row.username} 调整为${roleName}`);
    await loadUsers();
  } catch (error) {
    ElMessage.error(error.message);
  } finally {
    savingId.value = null;
  }
}

function formatTime(value) {
  return value ? new Date(value).toLocaleString('zh-CN', { hour12: false }) : '—';
}

onMounted(loadUsers);
</script>

<template>
  <div>
    <header class="page-heading">
      <h1>用户与角色</h1>
      <p>仅主管理员可进入。子管理员拥有词条维护、CSV导入导出和图片上传权限，不能修改系统配置、调整角色或查看操作日志。</p>
    </header>
    <AdminNav />

    <el-alert
      type="info"
      :closable="false"
      title="角色边界"
      description="主管理员角色不能通过后台授予或修改；本页只能在“普通用户”和“子管理员”之间调整。角色变更会立即在服务器生效。"
      show-icon
    />

    <section class="soft-card user-card" aria-labelledby="user-list-title">
      <div class="user-head">
        <h2 id="user-list-title">账号列表</h2>
        <span class="muted">共 {{ total }} 个账号</span>
      </div>
      <form class="filter-bar" aria-label="用户筛选" @submit.prevent="search">
        <el-input v-model="filters.keyword" clearable placeholder="搜索账号或昵称" aria-label="搜索账号或昵称" />
        <el-select v-model="filters.role" aria-label="按角色筛选">
          <el-option value="" label="全部角色" />
          <el-option value="user" label="普通用户" />
          <el-option value="sub_admin" label="子管理员" />
          <el-option value="admin" label="主管理员" />
        </el-select>
        <el-button type="primary" native-type="submit">查询</el-button>
        <el-button @click="resetFilters">重置</el-button>
      </form>

      <el-alert v-if="loadError" type="error" :closable="false" :title="`账号加载失败：${loadError}`" show-icon role="alert">
        <template #default><el-button size="small" @click="loadUsers">重新加载</el-button></template>
      </el-alert>

      <div class="admin-table-wrap">
        <el-table v-loading="loading" :data="users" row-key="id" empty-text="暂无匹配账号" :aria-busy="loading" class="admin-table">
          <el-table-column prop="username" label="账号" min-width="160">
            <template #default="{ row }">
              <strong>{{ row.username }}</strong>
              <span v-if="row.id === authState.user?.id" class="self-label">当前账号</span>
            </template>
          </el-table-column>
          <el-table-column prop="nickname" label="昵称" min-width="140">
            <template #default="{ row }">{{ row.nickname || '—' }}</template>
          </el-table-column>
          <el-table-column label="角色" width="130">
            <template #default="{ row }">
              <el-tag :type="roleTagTypes[row.role] || 'info'">{{ roleNames[row.role] || row.role }}</el-tag>
            </template>
          </el-table-column>
          <el-table-column label="创建时间" width="190">
            <template #default="{ row }">{{ formatTime(row.createTime) }}</template>
          </el-table-column>
          <el-table-column label="角色操作" width="190" fixed="right">
            <template #default="{ row }">
              <span v-if="row.role === 'admin'" class="muted">角色固定，不可修改</span>
              <el-button
                v-else-if="row.role === 'user'"
                link
                type="primary"
                :loading="savingId === row.id"
                :aria-label="`将${row.username}设为子管理员`"
                @click="changeRole(row, 'sub_admin')"
              >设为子管理员</el-button>
              <el-button
                v-else
                link
                type="danger"
                :loading="savingId === row.id"
                :aria-label="`将${row.username}恢复为普通用户`"
                @click="changeRole(row, 'user')"
              >恢复为普通用户</el-button>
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
        @current-change="loadUsers"
      />
    </section>
  </div>
</template>

<style scoped>
.user-card { margin-top: 18px; }
.user-head { display: flex; flex-wrap: wrap; align-items: baseline; justify-content: space-between; gap: 8px; }
.user-head h2 { margin: 0; font-size: 1.25rem; }
.filter-bar { display: flex; flex-wrap: wrap; gap: 10px; margin: 18px 0; }
.filter-bar .el-input { width: 280px; }
.filter-bar .el-select { width: 160px; }
.admin-table-wrap { width: 100%; overflow-x: auto; }
.admin-table { min-width: 880px; }
.self-label { display: inline-block; margin-left: 8px; padding: 1px 7px; border: 1px solid var(--border); border-radius: 999px; color: var(--text-secondary); font-size: 0.75rem; }
.el-pagination { justify-content: center; margin-top: 20px; }
@media (max-width: 700px) {
  .filter-bar .el-input, .filter-bar .el-select, .filter-bar .el-button { width: 100%; margin-left: 0; }
}
</style>
