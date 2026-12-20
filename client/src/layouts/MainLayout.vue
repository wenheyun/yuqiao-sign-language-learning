<script setup>
import { useRouter } from 'vue-router';
import { authState, logout } from '../stores/auth.js';
import AccessibilitySettings from '../components/AccessibilitySettings.vue';
import AppBreadcrumb from '../components/AppBreadcrumb.vue';

const router = useRouter();
function signOut() {
  logout();
  router.push('/');
}
</script>

<template>
  <a class="skip-link" href="#main-content">跳到主要内容</a>
  <el-container class="app-shell">
    <el-header class="app-header">
      <router-link class="brand" to="/" aria-label="语桥首页">
        <span class="brand-mark" aria-hidden="true">语</span>
        <span><strong>语桥</strong><small>手语学习平台</small></span>
      </router-link>
      <nav class="main-nav" aria-label="主要导航">
        <router-link to="/" exact-active-class="router-link-active" aria-label="首页">首页</router-link>
        <router-link to="/learn" aria-label="初学者学习中心">初学者学习</router-link>
        <router-link to="/translate" aria-label="手语翻译中心">手语翻译</router-link>
        <router-link
          v-if="['admin', 'sub_admin'].includes(authState.user?.role)"
          to="/admin/words"
          aria-label="进入管理后台"
        >管理后台</router-link>
      </nav>
      <div class="user-actions">
        <AccessibilitySettings />
        <template v-if="authState.token">
          <span class="user-name" :aria-label="`当前用户：${authState.user?.nickname || authState.user?.username}，角色：${authState.user?.role === 'admin' ? '主管理员' : authState.user?.role === 'sub_admin' ? '子管理员' : '普通用户'}`">{{ authState.user?.nickname || authState.user?.username }}</span>
          <span v-if="['admin', 'sub_admin'].includes(authState.user?.role)" class="role-badge" aria-hidden="true">{{ authState.user?.role === 'admin' ? '主管理员' : '子管理员' }}</span>
          <el-button text aria-label="退出当前账号" @click="signOut">退出登录</el-button>
        </template>
        <template v-else>
          <router-link class="account-link" to="/login" aria-label="登录账号">登录</router-link>
          <router-link class="account-link register-link" to="/register" aria-label="注册普通用户">注册</router-link>
        </template>
      </div>
    </el-header>
    <el-main id="main-content" class="main-content" tabindex="-1" aria-label="主要内容">
      <AppBreadcrumb />
      <router-view />
    </el-main>
    <el-footer class="app-footer">
      国家通用手语学习 · 非商业学习用途 ·
      <router-link to="/credits" aria-label="查看素材来源与授权说明">素材来源与授权说明</router-link>
      <span class="footer-notice">第三方素材版权归原作者或出版方所有，仅用于本次比赛演示。</span>
    </el-footer>
  </el-container>
</template>

<style scoped>
.role-badge { flex: 0 0 auto; padding: 2px 7px; border: 1px solid var(--border); border-radius: 999px; color: var(--text-secondary); font-size: 0.72rem; white-space: nowrap; }
.footer-notice { display: block; margin-top: 6px; }
@media (max-width: 700px) {
  .role-badge { display: none; }
}
</style>
