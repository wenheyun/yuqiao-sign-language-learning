<script setup>
import { computed } from 'vue';
import { authState } from '../stores/auth.js';

const isMainAdmin = computed(() => authState.user?.role === 'admin');
</script>

<template>
  <nav class="admin-nav" aria-label="管理后台导航">
    <div class="admin-links">
      <router-link to="/admin/words">词条管理</router-link>
      <router-link to="/admin/import">批量导入</router-link>
      <router-link v-if="isMainAdmin" to="/admin/users">用户与角色</router-link>
      <router-link v-if="isMainAdmin" to="/admin/logs">操作日志</router-link>
    </div>
    <span class="admin-role">{{ isMainAdmin ? '主管理员' : '子管理员' }}</span>
  </nav>
</template>

<style scoped>
.admin-nav { display: flex; flex-wrap: wrap; align-items: center; justify-content: space-between; gap: 10px 18px; margin-bottom: 24px; padding: 8px; border: 1px solid var(--border); border-radius: 14px; background: var(--surface); }
.admin-links { display: flex; flex-wrap: wrap; gap: 4px; }
.admin-links a { display: inline-flex; align-items: center; min-height: 42px; padding: 0 16px; border-radius: 9px; color: var(--text-secondary); font-weight: 600; }
.admin-links a:hover { background: var(--surface-soft); }
.admin-links a.router-link-active { color: var(--button-text); background: var(--button-bg); }
.admin-role { padding: 0 12px; color: var(--text-secondary); font-size: 0.82rem; }
@media (max-width: 600px) {
  .admin-nav { align-items: stretch; }
  .admin-links { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); width: 100%; }
  .admin-links a { justify-content: center; padding: 0 8px; }
  .admin-role { padding: 0 6px 4px; text-align: right; }
}
</style>
