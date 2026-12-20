import { http } from './http.js';

export const authApi = {
  login: (data) => http.post('/auth/login', data),
  register: (data) => http.post('/auth/register', data),
  me: () => http.get('/auth/me'),
};

export const learningApi = {
  categories: () => http.get('/categories'),
  words: (params) => http.get('/sign-words', { params }),
  autoImage: (wordId) => http.get(`/sign-words/${wordId}/auto-image`, { timeout: 30000 }),
  favorites: (params) => http.get('/favorites', { params }),
  progress: (params) => http.get('/progress', { params }),
  setFavorite: (wordId, isCollect) => http.put(`/favorites/${wordId}`, { isCollect }),
  setLearned: (wordId, isLearned) => http.put(`/progress/${wordId}`, { isLearned }),
  tests: (params) => http.get('/tests', { params }),
  submitTest: (answers) => http.post('/tests/submit', { answers }),
  wrongBook: (params) => http.get('/tests/wrong-book', { params }),
  removeWrong: (id) => http.delete(`/tests/wrong-book/${id}`),
  attempts: () => http.get('/tests/attempts'),
};

export const translateApi = {
  textToSign: (text) => http.post('/translate', { text }),
  history: (params) => http.get('/translate/history', { params }),
};

export const sign2textApi = {
  recognize: (vectors) => http.post('/sign2text/recognize', { vectors }, { timeout: 30000 }),
  meta: () => http.get('/sign2text/meta'),
};

export const statsApi = {
  overview: () => http.get('/stats/overview'),
};

export const adminApi = {
  words: (params) => http.get('/admin/sign-words', { params }),
  word: (id) => http.get(`/admin/sign-words/${id}`),
  createWord: (data) => http.post('/admin/sign-words', data),
  updateWord: (id, data) => http.put(`/admin/sign-words/${id}`, data),
  deleteWord: (id) => http.delete(`/admin/sign-words/${id}`),
  autoImage: (id) => http.post(`/admin/sign-words/${id}/auto-image`),
  autoImages: (limit = 5) => http.post('/admin/sign-words/auto-images', { limit }),
  exportWords: () => http.get('/admin/sign-words/export', { responseType: 'blob' }),
  importWords: (file) => {
    const form = new FormData();
    form.append('file', file);
    return http.post('/admin/sign-words/import', form);
  },
  uploadImage: (file) => {
    const form = new FormData();
    form.append('image', file);
    return http.post('/admin/uploads/image', form);
  },
  logs: (params) => http.get('/admin/logs', { params }),
  users: (params) => http.get('/admin/users', { params }),
  updateUserRole: (id, role) => http.put(`/admin/users/${id}/role`, { role }),
};
