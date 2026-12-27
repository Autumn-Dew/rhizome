<template>
  <SelectModal v-model:visible="visible" title="功能说明书" position="right" half-width
               max-height="100vh" :show-count="false">
    <template #body>
      <div class="manual-layout" @keydown="stopPlayerShortcuts">
        <nav class="manual-chapters" aria-label="说明书目录">
          <button v-for="(chapter, index) in chapters" :key="chapter.title"
                  class="rc-action-btn" type="button" aria-controls="user-manual-chapter"
                  :aria-current="index === activeChapter ? 'true' : undefined"
                  @click="selectChapter(index)">{{ chapter.title }}</button>
        </nav>
        <article id="user-manual-chapter" ref="article" class="manual-article"
                 aria-labelledby="user-manual-chapter-title" tabindex="0">
          <p class="manual-version">Rhizome {{ version }}</p>
          <h3 id="user-manual-chapter-title">{{ chapters[activeChapter].title }}</h3>
          <dl>
            <template v-for="[title, instructions] in chapters[activeChapter].topics" :key="title">
              <dt>{{ title }}</dt>
              <dd>{{ instructions }}</dd>
            </template>
          </dl>
        </article>
      </div>
    </template>
  </SelectModal>
</template>

<script setup>
import { ref, watch } from 'vue'
import SelectModal from '@/components/common/SelectModal.vue'
import { version } from '../../../package.json'

const visible = defineModel('visible', { type: Boolean, default: false })
const article = ref(null)
const activeChapter = ref(0)

const chapters = [
  {
    title: '曲库与导入',
    topics: [
      ['导入音乐', '打开「本地音乐」，用列表顶部的导入控件选择 MP3、FLAC、WAV 文件，或选择存放音乐的文件夹。导入文件夹时会扫描子文件夹。'],
      ['浏览曲库', '在文件夹、专辑和艺人视图之间切换。点击专辑或艺人卡片可以打开对应歌曲列表。'],
      ['找回移动的歌曲', '在「本地音乐」点「找回歌曲」，选择音乐的新位置。核对匹配结果后应用，原有歌单和播放记录会随路径更新。'],
    ],
  },
  {
    title: '播放与队列',
    topics: [
      ['开始播放', '在歌曲列表双击一首歌，或使用「播放全部」。底部播放栏可以暂停、切歌、调整音量和切换播放模式。'],
      ['调整播放队列', '从「本地音乐」打开「播放队列」。在歌曲操作菜单中选「下一首播放」，也可以在队列中调整顺序或移除条目。'],
      ['进度与 A/B 循环', '拖动进度条可定位。第一次右键设 A 点，第二次右键设 B 点并开始循环，第三次右键清除循环。'],
      ['选择输出设备', '到「设置 → 详细配置 → 音频输出设备」选择扬声器、耳机或系统默认设备。'],
    ],
  },
  {
    title: '沉浸模式',
    topics: [
      ['进入和退出', '在歌曲详情页点击封面进入沉浸模式，沉浸页会显示跟随音乐变化的封面外缘和同步歌词。再次点击封面可回到歌曲详情页。'],
      ['打开选曲墙', '鼠标在沉浸页封面上停留 2 秒，打开选曲墙。滚轮可连续浏览多首歌，正方形封面的行数会随窗口大小调整。'],
      ['从选曲墙返回', '点击其他歌曲会切换播放并回到沉浸页。点击正在播放的歌曲会直接回到沉浸页。'],
    ],
  },
  {
    title: '歌词与桌面定位',
    topics: [
      ['歌词来源', '把同名 .lrc 或 .txt 放在音频所在的文件夹，播放器读取曲库时会自动识别。带时间戳的 LRC 可在详情页和桌面同步显示，纯文本 TXT 仅在详情页显示。已有内嵌同步歌词时，优先使用内嵌歌词。'],
      ['校准歌词', '全局歌词延迟在「设置 → 详细配置」调整，歌曲详情页也可以单曲校准。'],
      ['打开桌面歌词', '使用播放栏的桌面歌词控件，或按默认快捷键 Ctrl + 单引号。解除锁定后可拖动歌词窗口，锁定后鼠标可点击后方窗口。'],
      ['中线与吸附', '拖动时显示屏幕中线与横纵偏移。进入设定距离时，相应中线会高亮，松手即对齐。到「设置 → 详细配置」查看位置或调整吸附距离，默认 12 px，范围 0–64 px，设为 0 即关闭。'],
    ],
  },
  {
    title: '主题与外观',
    topics: [
      ['切换风格', '打开「设置 → 外观」，用主题卡片预览页面入场动画并切换经典、白银、终末地或舱仪。使用侧边栏的配色控件切换深浅模式。'],
      ['使用主题包', '在「外观」导入或导出自定义 JSON 主题包，也可以下载白银、终末地、舱仪的预设及主题编写规范。'],
      ['管理主题', '隐藏的内置主题可在「外观」恢复。删除自定义主题会从应用移除该主题，先导出可保留副本。'],
    ],
  },
  {
    title: '歌单与听歌报告',
    topics: [
      ['整理歌单', '在歌单页新建和编辑歌单，从歌曲操作菜单或曲库多选添加歌曲。点击收藏按钮可把歌曲加入「我喜欢」。'],
      ['智能歌单', '在「设置 → 系统选项」打开「自动歌单」，播放器会按周期根据本地收听记录生成智能歌单。'],
      ['生成报告', '在设置页「播放记录报告」选择时间范围，生成 PNG 报告。也可以在「系统选项」打开自动报告，并在「详细配置」设置报告路径。'],
    ],
  },
  {
    title: '备份与系统操作',
    topics: [
      ['备份与恢复', '在设置页「数据管理」点「保存数据」导出 JSON，点「加载数据」恢复。备份记录歌曲路径、歌单、播放记录和偏好，迁移到另一台电脑时应同时保留音乐文件。'],
      ['旧数据升级', '新版第一次打开会尝试迁移可识别的旧数据。升级后若文件已换位置，使用「本地音乐 → 找回歌曲」重新关联。'],
      ['快捷键与动作链', '在「设置 → 快捷键」修改播放和窗口快捷键。在「动作链」为一组操作指定触发键和执行顺序。'],
      ['完全退出', '关闭主窗口会把播放器隐藏到托盘。要完全退出，请使用系统托盘右键菜单中的「退出」。'],
    ],
  },
]

function selectChapter(index) {
  activeChapter.value = index
  article.value.scrollTop = 0
}

function stopPlayerShortcuts(event) {
  if (event.key !== 'Escape') event.stopPropagation()
}

watch(visible, open => {
  if (open) activeChapter.value = 0
})
</script>

<style scoped>
.manual-layout {
  display: grid;
  grid-template-columns: 128px minmax(0, 1fr);
  grid-template-rows: minmax(0, 1fr);
  height: 100%;
}
.manual-chapters {
  display: flex;
  flex-direction: column;
  gap: 6px;
  padding: 14px 10px;
  overflow: auto;
  border-inline-end: 1px solid var(--skin-line, var(--border-color));
  scrollbar-width: none;
}
.manual-chapters button { justify-content: flex-start; padding: 6px 9px; }
.manual-chapters button[aria-current] {
  box-shadow: inset 2px 0 var(--skin-accent, var(--progress-fill));
  background: var(--skin-tint, var(--bg-primary));
}
.manual-article {
  overflow: auto;
  overscroll-behavior: contain;
  scrollbar-width: none;
  padding: 18px 20px 22px;
}
.manual-article:focus-visible {
  outline: 2px solid var(--skin-focus, var(--btn-hover-bg));
  outline-offset: -2px;
}
.manual-version { margin: 0 0 7px; font-size: 11px; opacity: 0.72; }
.manual-article h3 { margin: 0 0 14px; font-size: 16px; }
.manual-article dl { margin: 0; }
.manual-article dt { margin-top: 12px; font-size: 13px; font-weight: 600; }
.manual-article dd {
  margin: 4px 0 0;
  font-size: 13px;
  line-height: 1.65;
  overflow-wrap: anywhere;
}
@media (max-width: 800px) {
  .manual-layout { grid-template-columns: minmax(0, 1fr); grid-template-rows: auto minmax(0, 1fr); }
  .manual-chapters {
    flex-direction: row;
    padding: 8px 12px;
    border-inline-end: 0;
    border-bottom: 1px solid var(--skin-line, var(--border-color));
  }
  .manual-chapters button { flex: none; }
}
</style>
