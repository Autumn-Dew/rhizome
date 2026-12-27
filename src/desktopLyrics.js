import { createApp } from 'vue'
import DesktopLyrics from './components/lyrics/DesktopLyrics.vue'
import './assets/css/ui-geometry.css'

const app = createApp(DesktopLyrics)
app.mount('#lyrics-app')
