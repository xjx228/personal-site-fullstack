import { createApp } from 'vue'
import { createRouter, createWebHashHistory } from 'vue-router'
import App from './App.vue'
import HomeView from './views/HomeView.vue'
import BookmarksView from './views/BookmarksView.vue'
import GuestbookView from './views/GuestbookView.vue'
import LoginView from './views/LoginView.vue'
import ForgotPasswordView from './views/ForgotPasswordView.vue'
import AccountView from './views/AccountView.vue'
import RepoView from './views/RepoView.vue'
import { useAuth } from './composables/useAuth'
import './styles.css'

const router = createRouter({
  history: createWebHashHistory(),
  routes: [
    { path: '/', name: 'home', component: HomeView },
    { path: '/bookmarks', name: 'bookmarks', component: BookmarksView },
    { path: '/guestbook', name: 'guestbook', component: GuestbookView },
    { path: '/login', name: 'login', component: LoginView },
    { path: '/forgot', name: 'forgot', component: ForgotPasswordView },
    { path: '/account', name: 'account', component: AccountView },
    { path: '/repo', name: 'repo', component: RepoView },
    // 未知路径（比如误写成 #/docs/）兜底回首页，避免只渲染出页脚的空白页
    { path: '/:pathMatch(.*)*', redirect: '/' },
  ],
  scrollBehavior() { return { top: 0 } },
})

const app = createApp(App)
app.use(router)
// 启动时尝试恢复登录态（如果本地有 token）
useAuth().fetchMe()
app.mount('#app')
