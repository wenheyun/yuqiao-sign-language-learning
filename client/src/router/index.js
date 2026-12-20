import { nextTick } from 'vue';
import { createRouter, createWebHistory } from 'vue-router';
import { authState } from '../stores/auth.js';

const homeBreadcrumb = { title: '首页', path: '/' };

export const router = createRouter({
  history: createWebHistory(),
  scrollBehavior: () => ({ top: 0 }),
  routes: [
    { path: '/login', component: () => import('../views/LoginView.vue'), meta: { title: '登录' } },
    { path: '/register', component: () => import('../views/RegisterView.vue'), meta: { title: '注册' } },
    {
      path: '/',
      component: () => import('../layouts/MainLayout.vue'),
      children: [
        {
          path: '',
          component: () => import('../views/HomeView.vue'),
          meta: { title: '首页', breadcrumbs: [{ title: '首页' }] },
        },
        {
          path: 'learn',
          component: () => import('../views/LearnView.vue'),
          meta: { title: '初学者学习中心', breadcrumbs: [homeBreadcrumb, { title: '初学者学习中心' }] },
        },
        {
          path: 'translate',
          component: () => import('../views/TranslateView.vue'),
          meta: { title: '手语翻译中心', breadcrumbs: [homeBreadcrumb, { title: '手语翻译中心' }] },
        },
        {
          path: 'credits',
          component: () => import('../views/CreditsView.vue'),
          meta: { title: '素材来源与授权', breadcrumbs: [homeBreadcrumb, { title: '素材来源与授权' }] },
        },
        {
          path: 'admin',
          redirect: '/admin/words',
        },
        {
          path: 'admin/words',
          component: () => import('../views/AdminWordsView.vue'),
          meta: { requiresAuth: true, editor: true, title: '词条管理', breadcrumbs: [homeBreadcrumb, { title: '管理后台' }, { title: '词条管理' }] },
        },
        {
          path: 'admin/import',
          component: () => import('../views/AdminImportView.vue'),
          meta: { requiresAuth: true, editor: true, title: '词条批量导入', breadcrumbs: [homeBreadcrumb, { title: '管理后台' }, { title: '词条批量导入' }] },
        },
        {
          path: 'admin/users',
          component: () => import('../views/AdminUsersView.vue'),
          meta: { requiresAuth: true, admin: true, title: '用户与角色', breadcrumbs: [homeBreadcrumb, { title: '管理后台' }, { title: '用户与角色' }] },
        },
        {
          path: 'admin/logs',
          component: () => import('../views/AdminLogsView.vue'),
          meta: { requiresAuth: true, admin: true, title: '操作日志', breadcrumbs: [homeBreadcrumb, { title: '管理后台' }, { title: '操作日志' }] },
        },
      ],
    },
    { path: '/:pathMatch(.*)*', redirect: '/' },
  ],
});

router.beforeEach((to) => {
  document.title = `${to.meta.title || '手语学习'} · 语桥`;
  if (to.meta.requiresAuth && !authState.token) {
    return { path: '/login', query: { redirect: to.fullPath } };
  }
  if (to.meta.admin && authState.user?.role !== 'admin') {
    return authState.user?.role === 'sub_admin' ? '/admin/words' : '/';
  }
  if (to.meta.editor && !['admin', 'sub_admin'].includes(authState.user?.role)) return '/';
  if (['/login', '/register'].includes(to.path) && authState.token) return '/';
  return true;
});

router.afterEach(() => {
  nextTick(() => document.getElementById('main-content')?.focus({ preventScroll: true }));
});
