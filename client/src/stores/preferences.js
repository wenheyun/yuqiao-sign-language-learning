import { reactive, watch } from 'vue';

const storageKey = 'sign_preferences';
const allowedThemes = ['light', 'dark'];
const allowedFontSizes = ['standard', 'large', 'x-large'];
const allowedContrasts = ['standard', 'high'];

function readPreferences() {
  try {
    const saved = JSON.parse(localStorage.getItem(storageKey) || '{}');
    return {
      theme: allowedThemes.includes(saved.theme) ? saved.theme : 'light',
      fontSize: allowedFontSizes.includes(saved.fontSize) ? saved.fontSize : 'standard',
      contrast: allowedContrasts.includes(saved.contrast) ? saved.contrast : 'standard',
    };
  } catch {
    return { theme: 'light', fontSize: 'standard', contrast: 'standard' };
  }
}

export const preferences = reactive(readPreferences());

function applyPreferences() {
  const root = document.documentElement;
  root.dataset.theme = preferences.theme;
  root.dataset.fontSize = preferences.fontSize;
  root.dataset.contrast = preferences.contrast;
  root.classList.toggle('dark', preferences.theme === 'dark');
}

applyPreferences();
watch(preferences, () => {
  applyPreferences();
  try {
    localStorage.setItem(storageKey, JSON.stringify({
      theme: preferences.theme,
      fontSize: preferences.fontSize,
      contrast: preferences.contrast,
    }));
  } catch {
    // 禁用本地存储时仍保留当前标签页内的设置。
  }
});
