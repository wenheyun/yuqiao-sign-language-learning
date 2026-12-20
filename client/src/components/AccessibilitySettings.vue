<script setup>
import { nextTick, onBeforeUnmount, onMounted, ref, useId } from 'vue';
import { preferences } from '../stores/preferences.js';

const panelId = `preference-panel-${useId()}`;
const panelOpen = ref(false);
const rootRef = ref();
const panelRef = ref();
const triggerRef = ref();

async function openPanel() {
  panelOpen.value = true;
  await nextTick();
  panelRef.value?.querySelector('input:checked')?.focus();
}

function closePanel() {
  panelOpen.value = false;
  triggerRef.value?.focus();
}

function handleOutsidePointer(event) {
  if (panelOpen.value && !rootRef.value?.contains(event.target)) panelOpen.value = false;
}

onMounted(() => document.addEventListener('pointerdown', handleOutsidePointer));
onBeforeUnmount(() => document.removeEventListener('pointerdown', handleOutsidePointer));
</script>

<template>
  <div ref="rootRef" class="settings-root" @keydown.esc.stop="closePanel">
    <button ref="triggerRef" type="button" class="settings-trigger el-button" aria-label="打开显示与无障碍设置" aria-haspopup="dialog" :aria-expanded="panelOpen" :aria-controls="panelId" title="显示与无障碍设置" @click="panelOpen ? closePanel() : openPanel()">
      <span><span aria-hidden="true">Aa</span><span class="settings-text">显示设置</span></span>
    </button>
    <div v-if="panelOpen" :id="panelId" ref="panelRef" class="preference-panel" role="dialog" aria-labelledby="preference-title">
      <h2 id="preference-title">显示与无障碍</h2>
      <fieldset>
        <legend>颜色模式</legend>
        <el-radio-group v-model="preferences.theme" aria-label="颜色模式">
          <el-radio-button value="light" aria-label="切换为浅色模式">浅色</el-radio-button>
          <el-radio-button value="dark" aria-label="切换为深色模式">深色</el-radio-button>
        </el-radio-group>
      </fieldset>
      <fieldset>
        <legend>全局字体大小</legend>
        <el-radio-group v-model="preferences.fontSize" aria-label="全局字体大小" class="font-size-options">
          <el-radio-button value="standard" aria-label="使用标准字体">标准</el-radio-button>
          <el-radio-button value="large" aria-label="使用放大字体">放大</el-radio-button>
          <el-radio-button value="x-large" aria-label="使用特大字体">特大</el-radio-button>
        </el-radio-group>
      </fieldset>
      <fieldset>
        <legend>对比度</legend>
        <el-radio-group v-model="preferences.contrast" aria-label="界面对比度">
          <el-radio-button value="standard" aria-label="使用标准对比度">标准</el-radio-button>
          <el-radio-button value="high" aria-label="使用高对比度">高对比度</el-radio-button>
        </el-radio-group>
        <p class="field-hint">高对比度会强化文字、边框与键盘焦点，适合低视力或强光环境。</p>
      </fieldset>
      <p>设置会保存在当前浏览器。支持 Tab 移动焦点、Enter 确认和 Esc 关闭本面板。</p>
    </div>
  </div>
</template>

<style scoped>
.settings-root { position: relative; }
.settings-trigger { min-height: 40px; }
.preference-panel { position: absolute; top: calc(100% + 8px); right: 0; z-index: 2000; width: 330px; max-width: calc(100vw - 24px); padding: 16px; border: 1px solid var(--border); border-radius: 10px; color: var(--text); background: var(--surface); box-shadow: 0 12px 32px var(--shadow); }
.settings-trigger > span { display: inline-flex; gap: 7px; align-items: center; }
.preference-panel h2 { margin: 0 0 16px; font-size: 1.15rem; }
fieldset { padding: 0; margin: 0 0 18px; border: 0; }
legend { margin-bottom: 9px; font-weight: 700; }
p { margin: 0; color: var(--text-secondary); font-size: 0.85rem; line-height: 1.7; }
.field-hint { margin-top: 8px; }
@media (max-width: 1100px) {
  .settings-text { display: none; }
}
</style>
