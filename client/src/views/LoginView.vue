<script setup>
import { reactive, ref } from 'vue';
import { useRoute, useRouter } from 'vue-router';
import { ElMessage } from 'element-plus';
import { login } from '../stores/auth.js';

const route = useRoute();
const router = useRouter();
const formRef = ref();
const loading = ref(false);
const formError = ref('');
const form = reactive({ username: String(route.query.username || ''), password: '' });
const rules = {
  username: [{ required: true, message: '请输入账号', trigger: 'blur' }],
  password: [{ required: true, message: '请输入密码', trigger: 'blur' }],
};

async function submit() {
  if (loading.value) return;
  formError.value = '';
  const valid = await formRef.value.validate().catch(() => false);
  if (!valid) return;
  loading.value = true;
  try {
    await login(form);
    await router.push(String(route.query.redirect || '/learn'));
  } catch (error) {
    formError.value = error.message;
    ElMessage.error(error.message);
  } finally {
    loading.value = false;
  }
}
</script>

<template>
  <main id="main-content" class="auth-page" tabindex="-1" aria-label="主要内容">
    <section class="auth-card" aria-labelledby="login-title">
      <h1 id="login-title">欢迎回到语桥</h1>
      <p class="subtitle">登录后继续学习国家通用手语，查看自己的收藏、进度与翻译记录。</p>
      <el-form ref="formRef" :model="form" :rules="rules" label-position="top" @submit.prevent="submit">
        <el-form-item label="账号" prop="username">
          <el-input v-model="form.username" autocomplete="username" placeholder="请输入账号" size="large" />
        </el-form-item>
        <el-form-item label="密码" prop="password">
          <el-input v-model="form.password" type="password" autocomplete="current-password" placeholder="请输入密码" size="large" show-password />
        </el-form-item>
        <el-button type="primary" native-type="submit" :loading="loading">登录</el-button>
        <p v-if="formError" class="text-danger" role="alert">{{ formError }}</p>
      </el-form>
      <p class="auth-links">还没有账号？<router-link to="/register">注册普通用户</router-link></p>
    </section>
  </main>
</template>
