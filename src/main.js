import { createApp } from 'vue'
import App from './App.vue'
import { createPinia } from 'pinia'
import router from './router'
import { useGlobalTheme } from '@/composables/useGlobalTheme'
import { syncLogEnabledToMain } from '@/composables/useLogging'
import { migrateProfileData } from '@/utils/migrate-profile'
import './assets/css/motion-tokens.css'
import './assets/css/global-theme.css'
import './assets/css/theme-surfaces.css'
import './theme-packs/styles.css'
import './assets/css/ui-geometry.css'

// 启动时恢复主题，主题同时提供视觉样式与动效。
useGlobalTheme()

// main 进程读不到 localStorage：启动即把「调试日志」开关同步过去，
// 否则「开启日志后重启」会失效
syncLogEnabledToMain()

const pinia = createPinia()

const app = createApp(App)
app.use(pinia)
app.use(router)

try {
  migrateProfileData()
} catch (error) {
  console.warn('[profile] 旧数据迁移未完成，下次启动将重试', error)
}

app.mount('#app')
