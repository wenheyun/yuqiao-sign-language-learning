<script setup>
import { reactive, ref } from 'vue';
import { useRouter } from 'vue-router';
import { ElMessage } from 'element-plus';
import { authApi } from '../api/index.js';

const router = useRouter();
const formRef = ref();
const loading = ref(false);
const formError = ref('');
const form = reactive({ username: '', nickname: '', password: '', confirmPassword: '' });
const rules = {
  username: [
    { required: true, message: '请输入账号', trigger: 'blur' },
    { pattern: /^[A-Za-z0-9_]{3,50}$/, message: '使用3至50位字母、数字或下划线', trigger: 'blur' },
  ],
  nickname: [{ max: 50, message: '昵称不能超过50个字符', trigger: 'blur' }],
  password: [
    { required: true, message: '请输入密码', trigger: 'blur' },
    { min: 6, max: 72, message: '密码长度为6至72个字符', trigger: 'blur' },
  ],
  confirmPassword: [{
    validator: (rule, value, callback) => callback(value === form.password ? undefined : new Error('两次输入的密码不一致')),
    trigger: 'blur',
  }],
};

async function submit() {
  if (loading.value) return;
  formError.value = '';
  const valid = await formRef.value.validate().catch(() => false);
  if (!valid) return;
  loading.value = true;
  try {
    await authApi.register({ username: form.username, nickname: form.nickname, password: form.password });
    ElMessage.success('注册成功，请登录');
    await router.push({ path: '/login', query: { username: form.username } });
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
    <section class="auth-card" aria-labelledby="register-title">
      <h1 id="register-title">创建学习账号</h1>
      <p class="subtitle">这里只注册普通用户，管理员由服务器独立创建。</p>
      <el-form ref="formRef" :model="form" :rules="rules" label-position="top" autocomplete="off" @submit.prevent="submit">
        <el-form-item label="账号" prop="username"><el-input v-model="form.username" autocomplete="username" size="large" /></el-form-item>
        <el-form-item label="昵称（可选）" prop="nickname"><el-input v-model="form.nickname" autocomplete="nickname" size="large" /></el-form-item>
        <el-form-item label="密码" prop="password"><el-input v-model="form.password" type="password" autocomplete="new-password" size="large" show-password /></el-form-item>
        <el-form-item label="确认密码" prop="confirmPassword"><el-input v-model="form.confirmPassword" type="password" autocomplete="off" size="large" show-password /></el-form-item>
        <el-button type="primary" native-type="submit" :loading="loading">注册</el-button>
        <p v-if="formError" class="text-danger" role="alert">{{ formError }}</p>
      </el-form>
      <p class="auth-links"><router-link to="/login">返回登录</router-link></p>
    </section>
  </main>
</template>
