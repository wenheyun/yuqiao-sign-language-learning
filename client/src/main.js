import { createApp } from 'vue';
import ElementPlus from 'element-plus';
import zhCn from 'element-plus/es/locale/lang/zh-cn';
import 'element-plus/dist/index.css';
import 'element-plus/theme-chalk/dark/css-vars.css';
import App from './App.vue';
import { router } from './router/index.js';
import { authState, clearAuth, refreshUser } from './stores/auth.js';
import './stores/preferences.js';
import './styles/main.css';

const app = createApp(App);
app.use(router);
app.use(ElementPlus, { locale: zhCn });

// 用服务器最新角色刷新本地缓存，避免角色被调整后菜单权限滞后。
if (authState.token) {
  refreshUser().catch(() => {
    // 网络异常时保留缓存；若令牌失效，401 拦截器会统一清理并跳转登录。
  });
}

app.mount('#app');

window.addEventListener('auth-expired', () => {
  clearAuth();
  if (router.currentRoute.value.path !== '/login') router.push('/login');
});
