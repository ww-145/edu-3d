import { defineStore } from 'pinia';
import request from '../api/request';

export const useUserStore = defineStore('user', {
  state: () => ({ user: null, restored: false }),
  getters: {
    displayName: (state) => state.user?.username || '',
    isTeacher: (state) => state.user?.role === 'teacher',
  },
  actions: {
    async restore() {
      if (this.restored) return;
      try {
        const { data } = await request.get('/auth/me', { silent: true });
        this.user = data;
      } finally {
        this.restored = true;
      }
    },
    async signIn(mode, credentials) {
      const { data } = await request.post(`/auth/${mode}`, credentials, { silent: true });
      this.user = data;
      this.restored = true;
    },
    async signOut() {
      await request.post('/auth/logout');
      this.user = null;
    },
  },
});
