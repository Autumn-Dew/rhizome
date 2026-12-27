<template>
  <div class="settings-page" :class="[themeClass, { entered, 'settings-page--appearance': activeSection === 'appearance' }]">
    <div class="sp-header">
      <h2>设置</h2>
      <p class="sp-desc">系统与偏好设置</p>
    </div>

    <div class="sp-body">
      <!-- 左侧：报告与操作 -->
      <div class="sp-col">

      <div class="report-card">
        <div class="report-card-header">
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><rect x="2" y="3" width="20" height="18" rx="2"/><path d="M7 8h10M7 12h4M7 16h2"/></svg>
          <span>播放记录报告</span>
        </div>
        <div class="report-types">
          <button v-for="t in reportTypes" :key="t.key" class="report-type-btn" :class="{ active: reportType === t.key }" @click="reportType = t.key">
            <span class="report-type-icon">{{ t.icon }}</span>
            <span class="report-type-label">{{ t.label }}</span>
          </button>
        </div>
        <div class="report-info" v-if="reportStats.total > 0 || reportStats.seconds > 0">
          <span>{{ reportStats.total }} 次播放 · {{ reportStats.songs }} 首歌</span>
          <span v-if="reportStats.seconds > 0"> · 收听 {{ formatListeningTime(reportStats.seconds) }}</span>
        </div>
        <div class="report-info" v-else>
          <span class="report-empty">暂无播放数据</span>
        </div>
        <button class="report-generate-btn" @click="handleGenerateReport" :disabled="(!reportStats.total && !reportStats.seconds) || generatingReport">
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"/><polyline points="14 2 14 8 20 8"/></svg>
          {{ generatingReport ? '正在生成…' : '生成' + (reportTypes.find(t => t.key === reportType)?.label || '报告') }}
        </button>
      </div>

      <div class="report-card">
        <div class="report-card-header">
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><ellipse cx="12" cy="5" rx="9" ry="3"/><path d="M3 5v14c0 1.66 4 3 9 3s9-1.34 9-3V5"/><path d="M3 12c0 1.66 4 3 9 3s9-1.34 9-3"/></svg>
          <span>数据管理</span>
        </div>
        <div class="report-types">
          <button class="report-type-btn data-save" :disabled="dataBusy" @click="handleBackup">
            <span class="report-type-icon">存</span>
            <span class="report-type-label">保存数据</span>
          </button>
          <button class="report-type-btn data-load" :disabled="dataBusy" @click="handleRestore">
            <span class="report-type-icon">读</span>
            <span class="report-type-label">加载数据</span>
          </button>
          <button class="report-type-btn data-del" :disabled="dataBusy" @click="handleClearAll" data-charge-sound
                  title="清除曲库、歌单和听歌记录，保留应用设置">
            <span class="report-type-icon">删</span>
            <span class="report-type-label">清除数据</span>
          </button>
        </div>
      </div>


      <div class="report-card">
        <div class="report-card-header">
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><circle cx="12" cy="12" r="3"/><path d="M19.4 15a1.65 1.65 0 0 0 .33 1.82l.06.06a2 2 0 1 1-2.83 2.83l-.06-.06a1.65 1.65 0 0 0-1.82-.33 1.65 1.65 0 0 0-1 1.51V21a2 2 0 0 1-4 0v-.09A1.65 1.65 0 0 0 9 19.4a1.65 1.65 0 0 0-1.82.33l-.06.06a2 2 0 1 1-2.83-2.83l.06-.06a1.65 1.65 0 0 0 .33-1.82 1.65 1.65 0 0 0-1.51-1H3a2 2 0 0 1 0-4h.09A1.65 1.65 0 0 0 4.6 9a1.65 1.65 0 0 0-.33-1.82l-.06-.06a2 2 0 1 1 2.83-2.83l.06.06a1.65 1.65 0 0 0 1.82.33H9a1.65 1.65 0 0 0 1-1.51V3a2 2 0 0 1 4 0v.09a1.65 1.65 0 0 0 1 1.51 1.65 1.65 0 0 0 1.82-.33l.06-.06a2 2 0 1 1 2.83 2.83l-.06.06a1.65 1.65 0 0 0-.33 1.82V9a1.65 1.65 0 0 0 1.51 1H21a2 2 0 0 1 0 4h-.09a1.65 1.65 0 0 0-1.51 1z"/></svg>
          <span>系统选项</span>
        </div>
        <div class="sys-options">
          <div class="sys-option">
            <span class="sys-option-label">开机自启</span>
            <span class="sys-option-toggle">
              <button class="tab-toggle" :class="{ active: autoLaunch === false }" :disabled="autoLaunchPending" @click="setAutoLaunch(false)">关</button>
              <button class="tab-toggle" :class="{ active: autoLaunch === true }" :disabled="autoLaunchPending" @click="setAutoLaunch(true)">开</button>
            </span>
          </div>
          <div class="sys-option">
            <span class="sys-option-label">自动歌单</span>
            <span class="sys-option-toggle">
              <button class="tab-toggle" :class="{ active: !weeklyEnabled }" @click="setWeeklyOn(false)">关</button>
              <button class="tab-toggle" :class="{ active: weeklyEnabled }" @click="setWeeklyOn(true)">开</button>
            </span>
          </div>
          <div class="sys-option">
            <span class="sys-option-label">互动音效</span>
            <span class="sys-option-toggle">
              <button class="tab-toggle" :class="{ active: !soundEnabled }" @click="setSoundOn(false)">关</button>
              <button class="tab-toggle" :class="{ active: soundEnabled }" @click="setSoundOn(true)">开</button>
            </span>
          </div>
          <div class="sys-option">
            <span class="sys-option-label">屏保开关</span>
            <span class="sys-option-toggle">
              <button class="tab-toggle" :class="{ active: !screensaverEnabled }" @click="setScreensaverEnabled(false)">关</button>
              <button class="tab-toggle" :class="{ active: screensaverEnabled }" @click="setScreensaverEnabled(true)">开</button>
            </span>
          </div>
          <div class="sys-option">
            <span class="sys-option-label">自动报告</span>
            <span class="sys-option-toggle">
              <button class="tab-toggle" :class="{ active: !reportAuto }" :disabled="reportDirPending" @click="setReportAuto(false)">关</button>
              <button class="tab-toggle" :class="{ active: reportAuto }" :disabled="reportDirPending" @click="setReportAuto(true)">开</button>
            </span>
          </div>
          <div class="sys-option">
            <span class="sys-option-label">调试日志</span>
            <span class="sys-option-toggle">
              <button class="tab-toggle" :class="{ active: !logEnabled }" @click="setLogEnabled(false)">关</button>
              <button class="tab-toggle" :class="{ active: logEnabled }" @click="setLogEnabled(true)">开</button>
            </span>
          </div>
        </div>
      </div>

      <div class="sp-help-actions">
        <button class="sp-action-btn" type="button" aria-haspopup="dialog" @click="showManual = true">功能说明书</button>
        <button class="sp-action-btn" type="button" @click="showAbout = true">关于 Rhizome</button>
      </div>
      </div>

      <!-- 右侧：选项卡 + 内容 -->
      <div class="sp-col sp-options-col">

      <div class="sp-tabs">
        <div class="sp-tab" :class="{ active: activeSection === 'system' }" @click="activeSection = 'system'">
          <span>详细配置</span>
        </div>
        <div class="sp-tab" :class="{ active: activeSection === 'appearance' }" @click="activeSection = 'appearance'">
          <span>外观</span>
        </div>
        <div class="sp-tab" :class="{ active: activeSection === 'shortcuts' }" @click="activeSection = 'shortcuts'">
          <span>快捷键</span>
        </div>
        <div class="sp-tab" :class="{ active: activeSection === 'actions' }" @click="activeSection = 'actions'">
          <span>动作链</span>
        </div>
      </div>

      <div class="sp-panel-wrapper">
        <Transition name="sp-slide" mode="out-in" appear>
      <div v-if="activeSection === 'system'" class="sp-panel-card" key="system">
      <div class="ss-inline-table">
        <div class="ss-row">
          <span class="ss-cell-label">音频输出设备</span>
          <span class="ss-cell-value">
            <select class="sp-select" v-model="audioDeviceId" @change="onDeviceChange">
              <option value="">系统默认</option>
              <option v-for="d in audioDevices" :key="d.deviceId" :value="d.deviceId">{{ d.label || d.deviceId }}</option>
            </select>
          </span>
        </div>
        <div class="ss-row">
          <span class="ss-cell-label">歌词对齐</span>
          <span class="ss-cell-value">
            <button class="sp-btn" :class="{ active: lyricAlign === 'left' }" @click="setLyricAlign('left')">左</button>
            <button class="sp-btn" :class="{ active: lyricAlign === 'center' }" @click="setLyricAlign('center')">中</button>
            <button class="sp-btn" :class="{ active: lyricAlign === 'right' }" @click="setLyricAlign('right')">右</button>
          </span>
        </div>
        <div class="ss-row">
          <span class="ss-cell-label">歌词字号</span>
          <span class="ss-cell-value">
            <button class="sp-btn" @click="changeLyricSize(-1)" :disabled="lyricSize <= 10">−</button>
            <span class="sp-value">{{ lyricSize }}px</span>
            <button class="sp-btn" @click="changeLyricSize(1)" :disabled="lyricSize >= 18">+</button>
          </span>
        </div>
        <div class="ss-row">
          <span class="ss-cell-label">歌词延迟</span>
          <span class="ss-cell-value">
            <button class="sp-btn" @mousedown="startLyricOffset(-5)" @mouseup="stopLyricOffset" @mouseleave="stopLyricOffset" :disabled="lyricOffset <= -2000">−5</button>
            <span class="sp-value">{{ lyricOffset }}ms</span>
            <button class="sp-btn" @mousedown="startLyricOffset(5)" @mouseup="stopLyricOffset" @mouseleave="stopLyricOffset" :disabled="lyricOffset >= 2000">+5</button>
          </span>
        </div>
        <div class="ss-row">
          <span class="ss-cell-label">桌面歌词背景</span>
          <span class="ss-cell-value">
            <button class="sp-btn" @click="changeLyricBg(-5)" :disabled="lyricBgOpacity <= 0">−5</button>
            <span class="sp-value">{{ lyricBgOpacity }}%</span>
            <button class="sp-btn" @click="changeLyricBg(5)" :disabled="lyricBgOpacity >= 100">+5</button>
          </span>
        </div>
        <div class="ss-row">
          <label for="lyric-snap-distance" class="ss-cell-label">桌面歌词吸附距离</label>
          <span class="ss-cell-value lyric-snap-control">
            <span id="lyric-snap-help" class="lyric-control-note">0 为关闭</span>
            <span class="lyric-snap-field">
              <input id="lyric-snap-distance" class="sp-select lyric-snap-distance" type="number"
                     min="0" :max="MAX_LYRICS_SNAP_DISTANCE" step="1" :value="lyricSnapDistance"
                     aria-describedby="lyric-snap-help" title="相对屏幕中线的逻辑像素"
                     @change="setLyricSnapDistance" />
              <span class="lyric-snap-unit" aria-hidden="true">px</span>
            </span>
          </span>
        </div>
        <div class="ss-row">
          <span class="ss-cell-label">桌面歌词位置</span>
          <span class="ss-cell-value lyric-position" title="以歌词窗口中心为基准。横向对应垂直中线，纵向对应水平中线。">
            <template v-if="desktopLyricsPosition">
              <span class="lyric-position-axis">
                <span class="lyric-control-note">横向</span>
                <strong>{{ formatLyricOffset(desktopLyricsPosition.offsetX, '左', '右') }}</strong>
              </span>
              <span class="lyric-position-axis">
                <span class="lyric-control-note">纵向</span>
                <strong>{{ formatLyricOffset(desktopLyricsPosition.offsetY, '上', '下') }}</strong>
              </span>
            </template>
            <span v-else class="lyric-control-note">打开桌面歌词后显示</span>
          </span>
        </div>
        <div class="ss-row">
          <span class="ss-cell-label">屏保触发时间</span>
          <span class="ss-cell-value">
            <button class="sp-btn" @mousedown="startIdleTimeout(-1)" @mouseup="stopIdleTimeout" @mouseleave="stopIdleTimeout" :disabled="idleTimeoutMin <= 1">−1</button>
            <span class="sp-value">{{ idleTimeoutMin }}min</span>
            <button class="sp-btn" @mousedown="startIdleTimeout(1)" @mouseup="stopIdleTimeout" @mouseleave="stopIdleTimeout" :disabled="idleTimeoutMin >= 60">+1</button>
          </span>
        </div>
        <div class="ss-row">
          <span class="ss-cell-label">报告路径</span>
          <span class="ss-cell-value">
            <button class="sp-btn path-btn" :disabled="reportDirPending" @click="selectReportDir">{{ reportPath || '点击设置路径' }}</button>
          </span>
        </div>
        <div class="ss-row">
          <span class="ss-cell-label">音效音量</span>
          <span class="ss-cell-value">
            <button class="sp-btn" @click="changeSoundVolume(-0.1)" :disabled="soundVolume <= 0">−</button>
            <span class="sp-value">{{ Math.round(soundVolume * 100) }}%</span>
            <button class="sp-btn" @click="changeSoundVolume(0.1)" :disabled="soundVolume >= 1">+</button>
          </span>
        </div>
        <div class="ss-row">
          <span class="ss-cell-label">删除确认次数</span>
          <span class="ss-cell-value">
            <button v-for="n in DELETE_CONFIRM_OPTIONS" :key="n" class="sp-btn toggle-btn" :class="{ active: requiredCount === n }" @click="setRequiredCount(n)">{{ n }}</button>
          </span>
        </div>
      </div>
      </div>

          <div v-else-if="activeSection === 'appearance'" class="sp-panel-card sp-appearance-panel" key="appearance">
            <div class="appearance-options" role="region" aria-label="主题列表" tabindex="0">
              <ThemePreviewButton v-for="{ id, label, variant } in themeOptions" :key="id"
                                  :label="label" :variant="variant" :selected="themeStyle === id"
                                  :file-action="themeFileAction(id, label)" :file-busy="themeFileBusy"
                                  :remove-action="`删除「${label}」`" :can-remove="canRemoveThemeStyle(id)"
                                  :remove-remaining="confirmHint(id) ? requiredCount - clickCount : 0"
                                  @select="setTheme" @save="downloadThemePack(id)" @remove="deleteTheme(id, label)" />
            </div>
            <div class="theme-file-tools">
              <button class="rc-action-btn rc-global-btn" type="button" :disabled="themeFileBusy" @click="importTheme">
                <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M5 15v4h14v-4M12 4v11m-4-4 4 4 4-4"/></svg>
                导入主题
              </button>
              <button class="rc-action-btn rc-global-btn" type="button" :disabled="themeFileBusy" @click="downloadThemeGuide">
                <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6 3h8l4 4v14H6zM14 3v5h4M9 12h6m-6 4h6"/></svg>
                下载编写规范
              </button>
            </div>
            <div v-if="pendingThemeReplacement" class="theme-file-tools theme-replacement">
              <span class="theme-replacement__name">{{ pendingThemeReplacement.label }}</span>
              <button class="rc-action-btn rc-global-btn" type="button" :disabled="themeFileBusy"
                      @click="replaceTheme" @keydown.enter="$event.repeat && $event.preventDefault()">
                替换已安装主题（{{ replaceClicksLeft }} 次）
              </button>
              <button class="rc-action-btn rc-global-btn" type="button" @click="clearThemeConfirmation">取消</button>
            </div>
            <div v-if="hiddenThemes.length" class="theme-file-tools">
              <button v-for="{ id, label } in hiddenThemes" :key="id" class="rc-action-btn rc-global-btn"
                      type="button" :disabled="themeFileBusy" @click="restoreTheme(id, label)">
                恢复「{{ label }}」
              </button>
            </div>
          </div>


          <div v-else-if="activeSection === 'shortcuts'" class="sp-panel-card" key="shortcuts">
      <div class="ss-inline-table">
        <div class="ss-row ss-row-head">
          <span class="ss-cell-label">操作</span>
          <span class="ss-cell-key">本地</span>
          <span class="ss-cell-key">全局</span>
        </div>
        <div class="ss-row" v-for="(def, action) in shortcutDefs" :key="action" :class="{ 'ss-row-disabled': !def.local && !def.global }">
          <span class="ss-cell-label">{{ def.label }}</span>
          <span class="ss-cell-key" :class="{ 'ss-cell-na': !def.local, 'ss-cell-sel': captureTarget?.action === action && captureTarget?.scope === 'local' }" @click="pickShortcut(action, 'local')">{{ def.local ? comboLabel(shortcutConfig[action]?.local) : '—' }}</span>
          <span class="ss-cell-key" :class="{ 'ss-cell-na': !def.global, 'ss-cell-sel': captureTarget?.action === action && captureTarget?.scope === 'global' }" @click="pickShortcut(action, 'global')">{{ def.global ? comboLabel(shortcutConfig[action]?.global) : '—' }}</span>
        </div>
      </div>
      <div class="ss-capture" v-if="capturing">捕获按键：{{ captureDisplay || '等待...' }} <button class="sp-btn" style="width:auto;padding:0 8px;font-size:10px" @click="confirmCapture">确认</button></div>
      <div class="sp-panel-bar" v-if="shortcutsModified">
        <button class="sp-btn" style="width:auto;padding:0 10px;font-size:10px" @click="resetSC">重置</button>
      </div>
      </div>


          <div v-else-if="activeSection === 'actions'" class="sp-panel-card" key="actions">
      <div class="ac-list" v-if="acChains.length">
        <div class="ac-item" v-for="c in acChains" :key="c.id">
          <span class="ac-key">{{ c.shortcut ? comboLabel(c.shortcut) : '未设置' }}</span>
          <span v-if="unavailableShortcuts.includes(c.id)" class="ac-key">快捷键被占用</span>
          <span class="ac-name">{{ c.name }}</span>
          <span class="ac-count">{{ c.actions.length }} 动作</span>
          <button class="sp-btn" style="width:auto;padding:0 6px;font-size:10px" @click="editChain(c)">编辑</button>
          <button class="sp-btn" style="width:auto;padding:0 6px;font-size:10px" @click="executeChain(c)">执行</button>
          <button class="sp-btn" style="width:auto;padding:0 6px;font-size:10px" @click="removeChain(c.id)">×</button>
        </div>
      </div>
      <div class="ac-empty" v-else>暂无动作链（上限 5 个）</div>
      <button v-if="!editing && acChains.length < 5" class="report-generate-btn ac-create-btn" @click="startAddChain">+ 创建</button>
      <div class="ac-editor" v-if="editing">
        <div class="ac-edit-row"><span>名称</span><input class="ac-input" v-model="editName" /></div>
        <div class="ac-edit-row">
          <label for="ac-shortcut-modifier">全局快捷键</label>
          <select id="ac-shortcut-modifier" v-model="editShortcutModifier" class="sp-select ac-shortcut-select">
            <option value="">关闭快捷键</option>
            <option v-for="modifier in actionModifiers" :key="modifier.value" :value="modifier.value">{{ modifier.label }}</option>
          </select>
          <select v-if="editShortcutModifier" v-model="editShortcutKey" aria-label="动作链主键" class="sp-select ac-shortcut-select">
            <option v-for="code in actionShortcutKeys" :key="code" :value="code">{{ comboLabel({ code }) }}</option>
          </select>
        </div>
        <div class="ac-actions-list">
          <div class="ac-act-row" v-for="(a, ai) in editActions" :key="ai">
            <select class="sp-select" style="flex:1;max-width:none" v-model="a.type" @change="onActTypeChange(ai)">
              <option v-for="t in ACTION_TYPES" :key="t.type" :value="t.type">{{ t.label }}</option>
            </select>
            <template v-if="getActDef(a.type)?.params.length">
              <template v-for="p in getActDef(a.type).params" :key="p.key">
                <select v-if="p.options" class="sp-select" style="width:auto;max-width:none;height:24px;font-size:10px" v-model="a.params[p.key]">
                  <option v-for="o in p.options" :key="o.value || o" :value="o.value || o">{{ o.label || o }}</option>
                </select>
                <input v-else class="ac-param" v-model.number="a.params[p.key]" :placeholder="p.label" :min="p.min" :max="p.max" :step="p.step" type="number" />
              </template>
            </template>
            <button class="sp-btn" style="width:auto;padding:0 4px;font-size:10px" @click="editActions.splice(ai,1)">×</button>
          </div>
        </div>
        <button class="sp-btn" style="width:auto;padding:0 8px;font-size:10px" @click="editActions.push({type:'play',params:{}})">+ 动作</button>
        <div class="ac-edit-btns">
          <button class="sp-btn" :disabled="savingChain" style="width:auto;padding:0 10px;font-size:11px" @click="saveChain">保存</button>
          <button class="sp-btn" :disabled="savingChain" style="width:auto;padding:0 10px;font-size:11px" @click="editing=null">取消</button>
        </div>
      </div>
      </div>
        </Transition>
      </div>
      </div>

      <div class="sp-footer" v-if="msg || activeSection === 'appearance'" role="status">{{ msg }}</div>
    </div>

    <UserManual v-model:visible="showManual" />
    <AboutModal v-if="showAbout" @close="showAbout = false" />
  </div>
</template>

<script setup>
import { ref, shallowRef, computed, watch, onMounted, onUnmounted } from 'vue'
import { usePageEnter } from '@/composables/usePageEnter'
import { useGlobalTheme } from '@/composables/useGlobalTheme'
import { availableThemeStyles, canRemoveThemeStyle, DEFAULT_THEME_STYLE_ID, exportableThemePack, getTheme,
  hiddenThemeStyles, restoreThemeStyle, themeStyleId, themeIdForStyle } from '@/constants/themes'
import { installThemePack } from '@/theme-packs/external'
import themeGuide from '../../../docs/theme-packs/authoring.md?raw'
import { useLocalMusicStore } from '@/stores/localMusicStore'
import { usePlayerStore } from '@/stores/playerStore'
import { useAudioDevice } from '@/composables/useAudioDevice'
import { isWeeklyEnabled, setWeeklyEnabled, checkAndGenerateAuto } from '@/composables/useWeeklyPlaylists'
import { enqueueReportTask, generateReportForType, isAutoReportEnabled, queueAutomaticReports, saveReportBlob } from '@/composables/useReportGenerator'
import { REPORT_TYPES, getReportPlayCounts, getPlayHistory, getReportSavePath, setReportSavePath, summarizeListening, formatListeningTime } from '@/utils/report'
import { discardPendingListeningTime, getListeningHistory } from '@/utils/listening-time'
import { clearMusicData } from '@/utils/clear-music-data'
import { getActionDefs, getShortcutConfig, comboLabel, updateShortcut, resetShortcuts } from '@/composables/useShortcuts'
import { ACTION_CHAIN_SHORTCUT_DEFAULTS, SHORTCUT_DEFAULTS } from '@/constants/defaults'
import { useActionChain, ACTION_TYPES } from '@/composables/useActionChain'
import { useDeleteConfirm } from '@/composables/useDeleteConfirm'
import { useLyricOffset } from '@/composables/useLyricOffset'
import AboutModal from '@/components/common/AboutModal.vue'
import UserManual from '@/components/common/UserManual.vue'
import ThemePreviewButton from '@/components/player/ThemePreviewButton.vue'
import { K_LYRIC_SIZE, K_LYRIC_ALIGN, K_DESKTOP_LYRICS_BG, K_DESKTOP_LYRICS_SNAP, K_REPORT_AUTO,
  K_LOCAL_MUSIC_LIST, K_LOCAL_MUSIC_FOLDERS, K_LIBRARY_RELOCATION } from '@/constants/storage-keys'
import { lyricsSnapDistance, MAX_LYRICS_SNAP_DISTANCE } from '../../../electron/lib/lyrics-position.mjs'
import { idleTimeoutSec, setIdleTimeout, screensaverEnabled, setScreensaverEnabled } from '@/composables/useIdleTimeout'
import { isSoundEnabled, setSoundEnabled, getSoundVolume, setSoundVolume } from '@/composables/useSound'
import { useLogging } from '@/composables/useLogging'

const { themeClass, themeId, setTheme, removeStyle } = useGlobalTheme()
// 外观项只暴露「风格」，浅色/深色由侧边栏按钮统一控制
const themeStyle = computed(() => themeStyleId(themeId.value))
const themeOptions = computed(() => availableThemeStyles().map(style => ({
  ...style,
  variant: getTheme(themeIdForStyle(style.id, themeId.value)),
})))
const themeFileBusy = ref(false)
const hiddenThemes = computed(hiddenThemeStyles)
const pendingThemeReplacement = shallowRef(null)
const { confirmDelete, confirmHardDelete, confirmHint, resetConfirm, clickCount,
  requiredCount, setRequiredCount, DELETE_CONFIRM_OPTIONS } = useDeleteConfirm()
const REPLACE_THEME_TARGET = 'replace-theme'
const replaceClicksLeft = computed(() => requiredCount.value - (confirmHint(REPLACE_THEME_TARGET) ? clickCount.value : 0))

function clearThemeConfirmation() {
  pendingThemeReplacement.value = null
  resetConfirm()
}

function themeFileAction(id, label) {
  if (id === DEFAULT_THEME_STYLE_ID) return ''
  return id.startsWith('custom-') ? `导出「${label}」` : `下载「${label}」预设`
}

async function runThemeFileAction(action) {
  if (themeFileBusy.value) return
  themeFileBusy.value = true
  try {
    await action()
  } catch (error) {
    console.warn('[theme] 文件操作失败', error)
    showStatus(error.message || '主题文件操作失败')
  } finally {
    themeFileBusy.value = false
  }
}

function deleteTheme(id, label) {
  if (themeFileBusy.value) return
  if (pendingThemeReplacement.value) clearThemeConfirmation()
  if (id.startsWith('custom-') && !confirmDelete(id)) return
  resetConfirm()
  return runThemeFileAction(() => {
    if (removeStyle(id)) showStatus(`已删除「${label}」`)
  })
}

function restoreTheme(id, label) {
  resetConfirm()
  return runThemeFileAction(() => {
    if (restoreThemeStyle(id)) showStatus(`已恢复「${label}」`)
  })
}

function importTheme() {
  return runThemeFileAction(async () => {
    clearThemeConfirmation()
    const result = await window.electron?.importThemePack?.()
    if (result?.reason === 'cancelled') return
    if (!result?.ok) throw new Error(result?.message || '无法导入主题')
    const installed = installThemePack(result.pack)
    if (installed.reason === 'duplicate') {
      if (activeSection.value === 'appearance') pendingThemeReplacement.value = result.pack
      return
    }
    applyInstalledTheme(installed, result.pack.label)
  })
}

function replaceTheme() {
  const pack = pendingThemeReplacement.value
  if (!pack || themeFileBusy.value || !confirmDelete(REPLACE_THEME_TARGET, '替换')) return
  clearThemeConfirmation()
  return runThemeFileAction(() => {
    applyInstalledTheme(installThemePack(pack, { replace: true }), pack.label)
  })
}

function applyInstalledTheme(installed, label) {
  if (!installed.ok) throw new Error('最多可安装 16 个自定义主题')
  setTheme(themeIdForStyle(installed.styleId, themeId.value))
  showStatus(`已导入并应用「${label}」`)
}

function downloadThemePack(id) {
  const pack = exportableThemePack(id)
  if (!pack) return
  return runThemeFileAction(async () => {
    const result = await window.electron?.exportThemePack?.(pack)
    if (result?.reason === 'cancelled') return
    if (!result?.ok) throw new Error('无法保存主题包')
    showStatus(`已保存「${pack.label}」主题包`)
  })
}

function downloadThemeGuide() {
  return runThemeFileAction(async () => {
    const result = await window.electron?.exportThemeGuide?.(themeGuide)
    if (result?.reason === 'cancelled') return
    if (!result?.ok) throw new Error('无法保存编写规范')
    showStatus('编写规范已保存')
  })
}
const localStore = useLocalMusicStore()
const playerStore = usePlayerStore()
const { devices: audioDevices, selectedId: audioDeviceId, select: selectDevice, applyTo } = useAudioDevice()
const { chains: acChains, unavailableShortcuts, add: acAdd, update: acUpdate, remove: acRemove, execute: acExecute } = useActionChain()

const msg = ref('')
const dataBusy = ref(false)
let statusTimer
function showStatus(text) {
  clearTimeout(statusTimer)
  msg.value = text
  statusTimer = setTimeout(() => { if (msg.value === text) msg.value = '' }, 2400)
}
const { entered, staggerStyle, triggerEnter } = usePageEnter();
const { offsetMs: lyricOffset } = useLyricOffset();
const showAbout = ref(false)
const showManual = ref(false)
const activeSection = ref('system')
watch(activeSection, section => {
  if (section !== 'appearance') clearThemeConfirmation()
})
// 调试日志开关（默认关闭）：控制 main 侧日志落盘与 renderer 性能采样
const { logEnabled, setLogEnabled } = useLogging()

const shortcutDefs = getActionDefs()
const shortcutConfig = ref(getShortcutConfig())
// 快捷键是否被修改过（与默认值不同）——未修改时不显示「重置」
const shortcutsModified = computed(() => {
  const cfg = shortcutConfig.value || {}
  for (const action of Object.keys(SHORTCUT_DEFAULTS)) {
    const def = SHORTCUT_DEFAULTS[action]
    const cur = cfg[action] || {}
    for (const scope of ['local', 'global']) {
      const d = def[scope]
      if (!d) continue
      const c = cur[scope]
      if (!c) return true
      if (d.code !== c.code || !!d.ctrl !== !!c.ctrl || !!d.shift !== !!c.shift || !!d.alt !== !!c.alt) return true
    }
  }
  return false
})
const capturing = ref(false)
const captureDisplay = ref('')
const captureTarget = ref(null)
let captureCombo = null

const editing = ref(null)
const editName = ref('')
const editActions = ref([])
const editShortcutModifier = ref('')
const editShortcutKey = ref('Digit1')
const savingChain = ref(false)
let editId = null
const actionModifiers = [
  { value: 'ctrl+shift', label: 'Ctrl + Shift' },
  { value: 'ctrl', label: 'Ctrl' },
  { value: 'alt', label: 'Alt' },
  { value: 'ctrl+alt', label: 'Ctrl + Alt' },
  { value: 'shift+alt', label: 'Shift + Alt' },
  { value: 'ctrl+shift+alt', label: 'Ctrl + Shift + Alt' },
]
const actionShortcutKeys = [
  ...Array.from('1234567890', digit => `Digit${digit}`),
  ...Array.from('ABCDEFGHIJKLMNOPQRSTUVWXYZ', key => `Key${key}`),
  ...Array.from({ length: 12 }, (_, index) => `F${index + 1}`),
]

function getActDef(type) { return ACTION_TYPES.find(t => t.type === type) }
function editChainShortcut(shortcut) {
  editShortcutModifier.value = ['ctrl', 'shift', 'alt'].filter(modifier => shortcut?.[modifier]).join('+')
  editShortcutKey.value = shortcut?.code || 'Digit1'
}
function isChainShortcutUsed(shortcut, exceptId) {
  if (!shortcut) return false
  const label = comboLabel(shortcut)
  return acChains.value.some(chain => chain.id !== exceptId && comboLabel(chain.shortcut) === label)
}
function isPlaybackShortcutUsed(shortcut) {
  if (!shortcut) return false
  const label = comboLabel(shortcut)
  return Object.values(getShortcutConfig()).some(scopes =>
    Object.values(scopes).some(combo => combo?.code && comboLabel(combo) === label))
}
function startAddChain() {
  editId = null
  editName.value = ''
  editActions.value = [{ type: 'play', params: {} }]
  editChainShortcut(ACTION_CHAIN_SHORTCUT_DEFAULTS.find(combination =>
    !isChainShortcutUsed(combination) && !isPlaybackShortcutUsed(combination)))
  editing.value = true
}
function editChain(c) {
  if (savingChain.value) return
  editId = c.id
  editName.value = c.name
  editActions.value = c.actions.map(a => ({ ...a, params: { ...a.params } }))
  editChainShortcut(c.shortcut)
  editing.value = true
}
function onActTypeChange(ai) { editActions.value[ai].params = {} }
function reportChainError(reason) {
  msg.value = ({
    duplicate: '该快捷键已绑定其他动作链',
    unavailable: '该快捷键已被系统或其他应用占用',
    storage: '动作链保存失败',
    limit: '已达到 5 条动作链上限',
  })[reason] || '动作链快捷键更新失败'
}
async function saveChain() {
  if (!editName.value.trim() || savingChain.value) return
  const modifiers = editShortcutModifier.value.split('+')
  const shortcut = editShortcutModifier.value ? {
    code: editShortcutKey.value, ctrl: modifiers.includes('ctrl'), shift: modifiers.includes('shift'), alt: modifiers.includes('alt'),
  } : null
  if (isChainShortcutUsed(shortcut, editId)) { reportChainError('duplicate'); return }
  if (isPlaybackShortcutUsed(shortcut)) { msg.value = '该快捷键已绑定播放器操作'; return }
  const clean = editActions.value.map(a => ({ type: a.type, params: { ...a.params } }))
  savingChain.value = true
  const result = editId ? await acUpdate(editId, editName.value.trim(), clean, shortcut) : await acAdd(editName.value.trim(), clean, shortcut)
  savingChain.value = false
  if (!result.ok) { reportChainError(result.reason); return }
  msg.value = ''
  editing.value = null
}
async function removeChain(id) {
  if (savingChain.value) return
  const result = await acRemove(id)
  if (!result.ok) reportChainError(result.reason)
  else if (editing.value && editId === id) editing.value = null
}
function executeChain(c) { acExecute(c) }

const lyricSize = ref(Number(localStorage.getItem(K_LYRIC_SIZE) || 14))
const lyricAlign = ref(localStorage.getItem(K_LYRIC_ALIGN) || 'center')
const autoLaunch = ref(null)
const autoLaunchPending = ref(true)
const weeklyEnabled = ref(isWeeklyEnabled())
const reportPath = ref(getReportSavePath())
const reportDirPending = ref(false)
const soundEnabled = ref(isSoundEnabled())
const soundVolume = ref(getSoundVolume())
const reportAutoPreference = ref(isAutoReportEnabled())
const reportAuto = computed(() => reportAutoPreference.value && !!reportPath.value)
async function setReportAuto(v) {
  // 开启自动报告但未设置路径时，强制用户设置；取消则保持关闭
  try {
    if (v && !reportPath.value && !await pickReportDir()) return
    localStorage.setItem(K_REPORT_AUTO, String(v))
    reportAutoPreference.value = v
    if (v) void queueAutomaticReports(localStore.songList)
  } catch (error) {
    console.warn('[report] 自动报告设置失败', error)
    showStatus('无法更新自动报告设置')
  }
}
const reportType = ref('daily')
const generatingReport = ref(false)
const reportHistory = shallowRef(getPlayHistory())
const listeningHistory = shallowRef(getListeningHistory())
const reportDate = ref(new Date())
watch(() => playerStore.playHistoryRevision, () => {
  reportHistory.value = getPlayHistory()
  listeningHistory.value = getListeningHistory()
  reportDate.value = new Date()
})
const reportTypes = REPORT_TYPES.map(t => ({ key: t.key, label: t.label, icon: t.label.charAt(0) }))
const reportStats = computed(() => {
  const countMap = getReportPlayCounts(reportType.value, reportDate.value, reportHistory.value)
  const entries = Object.entries(countMap)
  const { seconds } = summarizeListening(reportType.value, reportDate.value, listeningHistory.value)
  return {
    seconds,
    total: entries.reduce((s, [, c]) => s + c, 0),
    songs: entries.length,
  }
})

function changeLyricSize(d) {
  lyricSize.value = Math.max(10, Math.min(18, lyricSize.value + d))
  localStorage.setItem(K_LYRIC_SIZE, lyricSize.value)
  document.documentElement.style.setProperty('--lyric-font-size', lyricSize.value + 'px')
  window.dispatchEvent(new Event('lyric-settings-changed'))
}
function setLyricAlign(a) {
  lyricAlign.value = a
  localStorage.setItem(K_LYRIC_ALIGN, a)
  window.dispatchEvent(new Event('lyric-settings-changed'))
}
let lyricOffsetTimer = null
function startLyricOffset(d) {
  stopLyricOffset()
  lyricOffset.value = Math.max(-2000, Math.min(2000, lyricOffset.value + d))
  lyricOffsetTimer = setInterval(() => { lyricOffset.value = Math.max(-2000, Math.min(2000, lyricOffset.value + d)) }, 200)
}
function stopLyricOffset() { clearInterval(lyricOffsetTimer) }

const lyricBgOpacity = ref(Number(localStorage.getItem(K_DESKTOP_LYRICS_BG) || 100))
const lyricSnapDistance = ref(lyricsSnapDistance(localStorage.getItem(K_DESKTOP_LYRICS_SNAP)))
const desktopLyricsPosition = shallowRef(null)
let unsubscribeLyricsPosition
let receivedLyricsPosition = false

function setLyricSnapDistance(event) {
  const input = event.currentTarget
  const distance = lyricsSnapDistance(input.valueAsNumber)
  input.value = String(distance)
  lyricSnapDistance.value = distance
  localStorage.setItem(K_DESKTOP_LYRICS_SNAP, String(distance))
  window.electron?.setDesktopLyricsSnapDistance?.(distance)
}

function formatLyricOffset(value, negative, positive) {
  return value === 0 ? '0 px' : `${value < 0 ? negative : positive} ${Math.abs(value)} px`
}

function changeLyricBg(d) {
  lyricBgOpacity.value = Math.max(0, Math.min(100, lyricBgOpacity.value + d))
  localStorage.setItem(K_DESKTOP_LYRICS_BG, lyricBgOpacity.value)
  window.dispatchEvent(new Event('lyric-settings-changed'))
}

const idleTimeoutMin = ref(Math.max(1, Math.min(60, Math.round(idleTimeoutSec.value / 60))))
function changeIdleTimeout(d) {
  idleTimeoutMin.value = Math.max(1, Math.min(60, idleTimeoutMin.value + d))
  setIdleTimeout(idleTimeoutMin.value)
}
let idleTimeoutTimer = null
function startIdleTimeout(d) {
  stopIdleTimeout()
  changeIdleTimeout(d)
  idleTimeoutTimer = setInterval(() => changeIdleTimeout(d), 200)
}
function stopIdleTimeout() { clearInterval(idleTimeoutTimer) }

async function setAutoLaunch(v) {
  if (autoLaunchPending.value) return
  autoLaunchPending.value = true
  try {
    const state = await window.electron?.setAutoLaunch?.(v)
    if (typeof state === 'boolean') autoLaunch.value = state
    if (state !== v) showStatus('系统未应用开机自启设置')
  } catch (error) {
    console.warn('[settings] 开机自启设置失败', error)
    showStatus('无法修改开机自启')
  } finally {
    autoLaunchPending.value = false
  }
}

function setWeeklyOn(v) {
  weeklyEnabled.value = v
  setWeeklyEnabled(v)
  if (v && localStore.loaded && !localStore.loading) checkAndGenerateAuto(localStore.songList, true)
}

function onDeviceChange() {
  selectDevice(audioDeviceId.value)
  const audio = playerStore.audio
  if (audio) applyTo(audio)
}

async function pickReportDir() {
  if (reportDirPending.value) return ''
  reportDirPending.value = true
  try {
    const dir = await window.electron?.selectReportDir?.()
    if (dir) {
      setReportSavePath(dir)
      reportPath.value = dir
    }
    return dir || ''
  } finally {
    reportDirPending.value = false
  }
}

async function selectReportDir() {
  const previous = reportPath.value
  try {
    const dir = await pickReportDir()
    if (dir && dir !== previous && reportAuto.value) void queueAutomaticReports(localStore.songList)
  } catch (error) {
    console.warn('[report] 保存目录选择失败', error)
    showStatus('无法设置报告保存目录')
  }
}

function setSoundOn(v) {
  soundEnabled.value = v
  setSoundEnabled(v)
}
function changeSoundVolume(d) {
  soundVolume.value = Math.max(0, Math.min(1, Math.round((soundVolume.value + d) * 100) / 100))
  setSoundVolume(soundVolume.value)
}

function resetSC() {
  resetShortcuts()
  shortcutConfig.value = getShortcutConfig()
}

function pickShortcut(action, scope) {
  capturing.value = true
  captureTarget.value = { action, scope }
  captureDisplay.value = ''
  captureCombo = null
}

function confirmCapture() {
  if (!captureTarget.value || !captureCombo) { capturing.value = false; return }
  if (isChainShortcutUsed(captureCombo)) { msg.value = '该快捷键已绑定动作链'; return }
  updateShortcut(captureTarget.value.action, captureTarget.value.scope, captureCombo)
  shortcutConfig.value = getShortcutConfig()
  capturing.value = false
  captureTarget.value = null
  captureCombo = null
}

const onKeydown = (e) => {
  if (!capturing.value) return
  e.preventDefault(); e.stopPropagation()
  captureCombo = { code: e.code, ctrl: e.ctrlKey, shift: e.shiftKey, alt: e.altKey }
  captureDisplay.value = comboLabel(captureCombo)
}

async function handleBackup() {
  if (dataBusy.value) return
  dataBusy.value = true
  try {
    playerStore.savePlayerState()
    const result = await window.electron?.backupData?.()
    showStatus(result?.ok ? '备份已保存' : result?.reason === 'cancelled' ? '已取消保存' : '备份保存失败')
  } catch (error) {
    console.warn('[backup] 保存失败', error)
    showStatus('备份保存失败')
  } finally {
    dataBusy.value = false
  }
}

function reloadMusicData(message) {
  localStore.loading = true
  playerStore.audio?.pause()
  playerStore.isPlaying = false
  discardPendingListeningTime()
  showStatus(message)
  setTimeout(() => location.reload(), 750)
}

async function handleRestore() {
  if (dataBusy.value) return
  dataBusy.value = true
  const resumeSaving = playerStore.suspendStateSaving()
  try {
    const result = await window.electron?.restoreData?.()
    if (result?.ok) {
      for (const key of [K_LOCAL_MUSIC_LIST, K_LOCAL_MUSIC_FOLDERS, K_LIBRARY_RELOCATION]) localStorage.removeItem(key)
      reloadMusicData('数据已恢复，即将刷新')
      return
    }
    showStatus(result?.reason === 'cancelled' ? '已取消加载' : result?.reason === 'invalid' ? '备份格式无效' : '恢复失败')
  } catch (error) {
    console.warn('[backup] 恢复失败', error)
    showStatus('恢复失败')
  }
  resumeSaving()
  dataBusy.value = false
}
async function handleGenerateReport() {
  if (generatingReport.value) return
  generatingReport.value = true
  const type = reportType.value
  const theme = themeId.value
  const date = new Date()
  try {
    const dir = reportPath.value || await pickReportDir()
    if (!dir) {
      msg.value = '未选择报告路径'
      return
    }
    const outcome = await enqueueReportTask(async () => {
      const report = await generateReportForType(type, localStore.songList, theme, 10, date)
      if (!report) return 'empty'
      return await saveReportBlob(dir, report) ? 'saved' : 'failed'
    })
    if (outcome === 'saved') {
      msg.value = '报告已保存'
      void window.electron?.openPath?.(dir)?.catch(error => console.warn('[report] 无法打开报告目录', error))
    } else {
      msg.value = outcome === 'empty' ? '无播放数据可生成' : '报告保存失败'
    }
  } catch (error) {
    console.warn('[report] 手动生成失败', error)
    msg.value = '报告生成失败'
  } finally {
    generatingReport.value = false
    setTimeout(() => msg.value = '', 2000)
  }
}
async function handleClearAll() {
  if (dataBusy.value || !confirmHardDelete()) return
  dataBusy.value = true
  const resumeSaving = playerStore.suspendStateSaving()
  try {
    if (await window.electron?.clearAllData?.() === true) {
      clearMusicData()
      reloadMusicData('音乐数据已清除，设置已保留')
      return
    }
    showStatus('清除数据失败')
  } catch (error) {
    console.warn('[backup] 清除失败', error)
    showStatus('清除数据失败')
  }
  resumeSaving()
  dataBusy.value = false
}

let reportDateTimer
onMounted(async () => {
  unsubscribeLyricsPosition = window.electron?.onDesktopLyricsPositionChanged?.(position => {
    receivedLyricsPosition = true
    desktopLyricsPosition.value = position
  })
  window.electron?.getDesktopLyricsPosition?.().then(position => {
    if (!receivedLyricsPosition) desktopLyricsPosition.value = position
  }).catch(error => console.warn('[settings] 无法读取桌面歌词位置', error))
  reportDateTimer = window.setInterval(() => {
    const now = new Date()
    if (reportDate.value.toDateString() !== now.toDateString()) reportDate.value = now
    listeningHistory.value = getListeningHistory()
  }, 10 * 1000)
  window.addEventListener('keydown', onKeydown, true)
  triggerEnter()
  try {
    const state = await window.electron?.getAutoLaunch?.()
    if (typeof state === 'boolean') autoLaunch.value = state
  } catch (error) {
    console.warn('[settings] 无法读取开机自启状态', error)
  } finally {
    autoLaunchPending.value = false
  }
})
onUnmounted(() => {
  unsubscribeLyricsPosition?.()
  clearThemeConfirmation()
  window.removeEventListener('keydown', onKeydown, true)
  window.clearInterval(reportDateTimer)
  clearTimeout(statusTimer)
  stopIdleTimeout()
  stopLyricOffset()
})
</script>

<style scoped>
/* ═══ 主题变量 ═══ */
.theme-white { --bg: #fff; --text: #000; --border: #000; --btn: #f8f8f8; --btn-hover: #000; --btn-text: #fff; --light: #f5f5f5; }
.theme-dark  { --bg: #2c2c2c; --text: #fff; --border: #fff; --btn: #292929; --btn-hover: #fff; --btn-text: #000; --light: #333; }
.theme-endfield-light, .theme-endfield-dark {
  --bg: var(--ef-paper); --text: var(--text-primary); --border: var(--ef-rule);
  --btn: var(--ef-panel); --btn-hover: var(--ef-signal); --btn-text: var(--ef-on-signal); --light: var(--ef-chip);
}

.settings-page { width: 100%; height: 100%; overflow-y: auto; background: var(--bg-primary); color: var(--text-primary); }
.settings-page::-webkit-scrollbar { display: none; }

/* ═══ 页头 ═══ */
.sp-header { padding: 16px; border-bottom: 2px solid transparent; position: relative; }
.sp-header::after { content: ''; position: absolute; bottom: 0; left: 0; width: 100%; height: 2px; background: var(--border-color); transform: scaleX(0); transition: transform var(--motion-duration-slow) var(--motion-easing-enter); }
.entered .sp-header::after { transform: scaleX(1); }
.sp-header h2 { font-size: 20px; margin: 0 0 4px; }
.sp-desc { font-size: 12px; opacity: 0.7; }

/* ═══ 精密组装入场 ═══ */
.sp-header h2 { opacity: 0; transform: translateY(-10px); letter-spacing: 3px; transition: opacity var(--motion-duration-medium) var(--motion-easing-standard), transform var(--motion-duration-medium) var(--motion-easing-standard), letter-spacing var(--motion-duration-slow) var(--motion-easing-standard); }
.entered .sp-header h2 { opacity: 1; transform: translateY(0); letter-spacing: 0; }
.sp-desc { opacity: 0; transform: translateY(-6px); transition: opacity var(--motion-duration-fast) var(--motion-easing-ease) 0.04s, transform var(--motion-duration-fast) var(--motion-easing-ease) 0.04s; }
.entered .sp-desc { opacity: 0.7; transform: translateY(0); }

.sp-body { padding: 8px 16px 40px; display: grid; grid-template-columns: 1fr 1fr; gap: 0 32px; align-items: start; width: 100%; }
.sp-col { min-width: 0; }
.sp-footer { grid-column: 1 / -1; padding: 10px 0; font-size: 12px; text-align: center; opacity: 0; transition: opacity var(--motion-duration-fast) var(--motion-easing-ease); }
.entered .sp-footer { opacity: 0.6; }

/* ═══ 设置行（保留兼容） ═══ */
.sp-row { display: flex; align-items: center; justify-content: space-between; padding: 8px 0; border-bottom: 1px solid var(--border-color); }
.sp-label { font-size: 12px; font-family: monospace; }
.sp-stepper { display: flex; align-items: center; gap: 6px; }
.sp-btn { width: 36px; height: 28px; border: 2px solid var(--border-color); background: var(--bg-secondary); color: var(--text-primary); cursor: pointer; font-size: 14px; display: flex; align-items: center; justify-content: center; transition: all var(--motion-duration-normal); }
.sp-btn:hover:not(:disabled) { background: var(--btn-hover-bg); color: var(--btn-hover-text); }
.sp-btn:disabled { opacity: 0.3; cursor: not-allowed; }
.sp-btn.active { background: var(--btn-hover-bg); color: var(--btn-hover-text); }
.toggle-btn { width: auto; min-width: 44px; padding: 0 10px; font-size: 11px; font-weight: 700; }
.path-btn { width: auto; padding: 0 8px; font-size: 10px; }
.sp-value { font-size: 13px; font-family: monospace; min-width: 36px; text-align: center; }
.sp-select { height: 28px; padding: 0 8px; border: 2px solid var(--border-color); background: var(--bg-secondary); color: var(--text-primary); font-size: 11px; font-family: monospace; cursor: pointer; outline: none; max-width: 180px; }
.sp-select option { background: var(--bg-primary); color: var(--text-primary); }

/* ═══ 列布局 ═══ */
.sp-body { gap: 24px; }
.sp-col { padding-top: 8px; }

/* ═══ 水平选项卡 ═══ */
.sp-tabs {
  display: flex; gap: 0;
  border: 2px solid var(--border-color);
  border-bottom: 2px solid var(--border-color); margin-bottom: 0;
}
.sp-tab {
  flex: 1; height: 34px; padding: 0 16px;
  display: flex; align-items: center; justify-content: center;
  font-size: 12px; font-family: monospace;
  cursor: pointer; user-select: none;
  border-right: 1px solid var(--border-color);
  opacity: 0; transform: scaleX(0);
  transition: opacity var(--motion-duration-micro) var(--motion-easing-ease), transform var(--motion-duration-btn-transform) var(--motion-easing-enter), background var(--motion-duration-normal), color var(--motion-duration-normal);
}
.entered .sp-tab { opacity: 1; transform: scaleX(1); }
.sp-tab:nth-child(1) { transition-delay: 0.24s; }
.sp-tab:nth-child(2) { transition-delay: 0.27s; }
.sp-tab:nth-child(3) { transition-delay: 0.30s; }
.sp-tab:nth-child(4) { transition-delay: 0.33s; }
.sp-tab:last-child { border-right: none; }
.sp-tab:hover { background: var(--bg-secondary); }
.sp-tab.active { background: var(--btn-hover-bg); color: var(--btn-hover-text); transition-delay: 0s !important; }

/* ═══ 面板卡片 ═══ */
.sp-panel-card {
  border: 2px solid var(--border-color);
  border-top: 2px solid var(--border-color); margin-top: -2px;
}
/* 面板切换动效 — 淡入 + 微上移，边框保持原位 */
.sp-panel-wrapper { position: relative; }
.sp-slide-enter-active { transition: opacity var(--motion-duration-fast) var(--motion-easing-standard) 0.16s, transform var(--motion-duration-fast) var(--motion-easing-enter) 0.16s; }
.sp-slide-leave-active { transition: opacity var(--motion-duration-micro) var(--motion-easing-ease), transform 0.12s var(--motion-easing-leave); position: absolute; top: 0; left: 0; width: 100%; }
.sp-slide-enter-from { opacity: 0; transform: translateY(6px); }
.sp-slide-leave-to   { opacity: 0; transform: translateY(-4px); }

.sp-panel-card .ss-inline-table,
.sp-panel-card .ac-list { padding: 8px 12px; }
.sp-panel-card .ac-empty { padding: 20px 12px; text-align: center; font-size: 11px; font-family: monospace; opacity: 0.4; }
.sp-panel-card .ac-editor { margin: 8px 12px 12px; }
.sp-panel-card .ss-capture { margin: 6px 12px 10px; }
.sp-panel-bar {
  display: flex; justify-content: flex-end; gap: 4px;
  padding: 6px 12px; border-bottom: 1px solid var(--border-color);
  height: 34px; align-items: center;
}
/* 统一面板行高 */
.sp-panel-card .ss-row { height: 40px; }
.sp-panel-card .ac-item { height: 36px; }
.sp-panel-card .ss-row-head { height: 28px; }

/* ═══ 报告卡片 ═══ */
.report-card {
  margin: 0 0 20px; padding: 16px;
  border: 2px solid var(--border-color);
  opacity: 0; transform: translateX(-20px);
  transition: opacity var(--motion-duration-fast) var(--motion-easing-standard), transform var(--motion-duration-fast) var(--motion-easing-standard);
}
.entered .report-card { opacity: 1; transform: translateX(0); }
.report-card-header {
  display: flex; align-items: center; gap: 8px;
  font-size: 13px; font-weight: 600; margin-bottom: 12px;
}
.report-card-header svg { width: 18px; height: 18px; opacity: 0.7; }
.report-types {
  display: flex; gap: 4px; margin-bottom: 10px;
}
.report-type-btn {
  flex: 1; height: 36px; border: 2px solid var(--border-color);
  background: var(--bg-secondary); color: var(--text-primary);
  cursor: pointer; font-size: 11px; font-family: monospace;
  display: flex; align-items: center; gap: 6px; padding: 0 10px;
  transition: all var(--motion-duration-normal);
}
.report-type-btn:hover { background: var(--btn-hover-bg); color: var(--btn-hover-text); }
.report-type-btn.active { background: var(--btn-hover-bg); color: var(--btn-hover-text); }

/* 数据管理三按钮：动效颜色区分（保存=绿 / 加载=蓝 / 清除=红） */
.report-type-btn.data-save:hover, .report-type-btn.data-save:active { background: #2e7d32; border-color: #2e7d32; color: #fff; }
.report-type-btn.data-load:hover, .report-type-btn.data-load:active { background: #1976d2; border-color: #1976d2; color: #fff; }
.report-type-btn.data-del:hover, .report-type-btn.data-del:active { background: #c62828; border-color: #c62828; color: #fff; }

/* 选项卡式单选开关（关 | 开） */
.tab-toggle {
  height: 28px; padding: 0 16px;
  border: 2px solid var(--border-color);
  background: var(--bg-secondary); color: var(--text-primary);
  font-size: 12px; font-family: monospace; cursor: pointer;
}
.tab-toggle:not(:first-child) { border-left: none; }
/* 抵消 .ss-cell-value 的 gap，使「关 | 开」连为一个整体 */
.ss-cell-value .tab-toggle + .tab-toggle { margin-left: -4px; }
.tab-toggle:hover { background: var(--btn-hover-bg); color: var(--btn-hover-text); }
.tab-toggle.active { background: var(--btn-hover-bg); color: var(--btn-hover-text); }

/* 系统选项：横向排列的四组开关 */
.sys-options { display: flex; flex-wrap: wrap; gap: 12px 22px; }
.settings-page--appearance {
  display: flex;
  flex-direction: column;
  overflow: hidden;
}
.settings-page--appearance .sp-header { flex: none; }
.settings-page--appearance .sp-body {
  flex: 1;
  min-height: 0;
  grid-template-rows: minmax(0, 1fr) auto;
  align-items: stretch;
  row-gap: 0;
  padding-bottom: 8px;
}
.settings-page--appearance .sp-col:not(.sp-options-col) {
  overflow-y: auto;
  overscroll-behavior-y: contain;
  scrollbar-width: none;
}
.settings-page--appearance .sp-footer { min-height: 35px; }
.settings-page--appearance .sp-options-col,
.settings-page--appearance .sp-panel-wrapper,
.sp-appearance-panel {
  display: flex;
  flex-direction: column;
  min-height: 0;
}
.settings-page--appearance .sp-tabs { flex: none; }
.settings-page--appearance .sp-panel-wrapper { flex: 1; }
.sp-appearance-panel { max-height: 100%; }
.appearance-options {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  grid-auto-rows: max-content;
  align-content: start;
  gap: 10px;
  padding: 12px 16px;
  min-height: 0;
  max-height: 28rem;
  overflow-y: auto;
  overscroll-behavior-y: contain;
  scrollbar-width: none;
}
.appearance-options::-webkit-scrollbar { display: none; }
.appearance-options:focus-visible {
  outline: 1px solid var(--skin-focus, var(--border-color));
  outline-offset: -2px;
}
.theme-file-tools {
  flex: none;
  display: flex;
  justify-content: space-between;
  align-items: center;
  flex-wrap: wrap;
  gap: 8px;
  margin: 0 16px;
  padding: 8px 0 12px;
  border-top: 1px solid var(--skin-line, var(--border-color));
}
.theme-replacement { justify-content: flex-start; }
.theme-replacement__name {
  flex: 1;
  min-width: 0;
  font-size: 12px;
  overflow-wrap: anywhere;
}
.sys-option { display: flex; align-items: center; gap: 8px; }
.sys-option-label { font-size: 12px; opacity: 0.8; white-space: nowrap; }
.sys-option-toggle { display: flex; }
.report-type-icon {
  font-size: 14px; font-weight: 700; width: 20px; text-align: center;
}
.report-info {
  font-size: 11px; opacity: 0.6; margin-bottom: 10px;
  font-family: monospace;
}
.report-empty { color: #e74c3c; }
.report-generate-btn {
  width: 100%; height: 36px; border: 2px solid var(--border-color);
  background: var(--btn-hover-bg); color: var(--btn-hover-text);
  font-size: 13px; font-family: monospace; cursor: pointer;
  display: flex; align-items: center; justify-content: center; gap: 8px;
  transition: all var(--motion-duration-normal);
}
.report-generate-btn:hover { opacity: 0.85; }
.report-generate-btn:disabled { opacity: 0.3; cursor: not-allowed; }
.report-generate-btn svg { width: 16px; height: 16px; }

/* ═══ 操作按钮 ═══ */
.sp-actions { display: flex; flex-direction: column; gap: 6px; }
.sp-help-actions { display: flex; gap: 8px; }
.sp-action-btn { width: 100%; height: 34px; border: 2px solid var(--border-color); background: var(--btn); color: var(--text); font-size: 12px; font-family: monospace; cursor: pointer; text-align: left; padding: 0 14px; opacity: 0; transform: scaleX(0); transition: opacity var(--motion-duration-micro) var(--motion-easing-ease), transform var(--motion-duration-btn-transform) var(--motion-easing-enter); }
.entered .sp-action-btn { opacity: 1; transform: scaleX(1); }
.sp-action-btn:hover { background: var(--btn-hover-bg); color: var(--btn-hover-text); transition: background var(--motion-duration-normal), color var(--motion-duration-normal); }
.sp-danger:hover { background: #f44336; color: #fff; border-color: #f44336; }

/* ═══ 快捷键表格 ═══ */
.ss-inline-table { padding: 4px 0; }
.ss-inline-table .ss-row { display: flex; align-items: center; border-bottom: 1px solid var(--border-color); }
.ss-inline-table .ss-row:last-child { border-bottom: none; }
.ss-row-head { font-size: 10px; opacity: 0.5; padding: 3px 0; }
.ss-row-disabled { opacity: 0.4; }
.ss-cell-label { flex: 1; font-size: 11px; font-family: monospace; padding: 5px 4px; min-width: 0; }
.ss-cell-key { min-width: 100px; text-align: center; font-family: monospace; font-size: 10px; cursor: pointer; padding: 5px 4px; border: 2px solid transparent; transition: background 0.15s; white-space: nowrap; }
.ss-cell-key:hover { background: var(--bg-secondary); }
.ss-cell-sel { background: var(--btn-hover-bg); color: var(--btn-hover-text); }
.ss-cell-na { opacity: 0.3; cursor: default; }
.ss-cell-na:hover { background: transparent; }
.ss-cell-value { flex: 1; display: flex; align-items: center; justify-content: flex-end; gap: 4px; padding: 5px 0; }
.ss-cell-value .sp-select { max-width: 180px; }
.lyric-snap-control, .lyric-position { gap: 8px; font-variant-numeric: tabular-nums; white-space: nowrap; }
.lyric-control-note { font-size: 10px; color: var(--text-primary); opacity: 0.72; }
.lyric-snap-field { position: relative; display: inline-flex; }
.lyric-snap-field .lyric-snap-distance { box-sizing: border-box; width: 72px; padding: 0 23px 0 7px; font-size: 12px; cursor: text; }
.lyric-snap-distance:focus-visible { outline: 1px solid currentColor; outline-offset: 2px; }
.lyric-snap-unit {
  position: absolute; inset-inline-end: 7px; top: 50%; transform: translateY(-50%);
  font-size: 10px; opacity: 0.72; pointer-events: none;
}
.lyric-position-axis {
  display: grid; grid-template-columns: auto minmax(7ch, max-content); align-items: baseline;
  gap: 4px; padding-inline: 6px; border-inline-start: 1px solid var(--border-color);
  font-size: 11px; line-height: 1.4;
}
.lyric-position-axis strong { font-weight: 500; text-align: end; }
.ss-cell-value .path-btn { width: auto; padding: 0 8px; font-size: 11px; min-width: 100px; }
.ss-capture { margin-top: 6px; padding: 5px 8px; border: 2px solid var(--btn-hover-bg); background: var(--bg-secondary); font-size: 11px; font-family: monospace; display: flex; align-items: center; gap: 8px; opacity: 0; transform: translateX(-12px); transition: opacity var(--motion-duration-fast) var(--motion-easing-standard), transform var(--motion-duration-fast) var(--motion-easing-standard); }
.entered .ss-capture { opacity: 1; transform: translateX(0); }

/* ═══ 动作链 ═══ */
.ac-list { padding: 4px 0; }
.ac-item { display: flex; align-items: center; gap: 6px; padding: 5px 0; border-bottom: 1px solid var(--border-color); font-size: 11px; }
.ac-item:last-child { border-bottom: none; }
.ac-name { flex: 1; font-family: monospace; }
.ac-key { font-size: 10px; font-family: monospace; opacity: 0.5; min-width: 40px; }
.ac-count { font-size: 10px; opacity: 0.5; font-family: monospace; }
.ac-empty { font-size: 11px; font-family: monospace; padding: 8px 0; }

.ac-editor { margin-top: 8px; padding: 8px; border: 2px solid var(--border-color); background: var(--bg-secondary); }
/* 动作链创建入口：与项目等宽、主题反色（复用报告生成按钮样式），直接位于内容区 */
.ac-create-btn { margin-top: 8px; border-style: dashed; }
.ac-edit-row { display: flex; align-items: center; gap: 8px; margin-bottom: 6px; font-size: 11px; font-family: monospace; }
.ac-input { flex: 1; height: 24px; padding: 0 6px; border: 2px solid var(--border-color); background: var(--bg-primary); color: var(--text-primary); font-size: 11px; font-family: monospace; outline: none; min-width: 100px; }
.ac-shortcut-select { width: auto; height: 26px; }
.ac-actions-list { display: flex; flex-direction: column; gap: 4px; margin-bottom: 6px; }
.ac-act-row { display: flex; align-items: center; gap: 4px; }
.ac-param { width: 56px; height: 24px; padding: 0 4px; border: 2px solid var(--border-color); background: var(--bg-primary); color: var(--text-primary); font-size: 10px; font-family: monospace; outline: none; text-align: center; }
.ac-edit-btns { display: flex; gap: 6px; margin-top: 8px; }

/* 华丽主题装饰。 */

/* ═══ Ornate Theme：设置页装饰与局部响应═══
   只加伪元素，不改既有样式；绝对定位 + background-* + pointer-events: none（不改布局、不影响功能）。 */

/* 报告卡片：蕾丝边（四边短线），缓慢流动（Lolita 装帧） */
html[data-theme^="ornate-"] .report-card { position: relative; }
html[data-theme^="ornate-"] .report-card::before {
  content: '';
  position: absolute; inset: 3px;
  pointer-events: none;
  background-image:
    repeating-linear-gradient(90deg, var(--border-color) 0 1px, transparent 1px 7px),
    repeating-linear-gradient(90deg, var(--border-color) 0 1px, transparent 1px 7px),
    repeating-linear-gradient(0deg, var(--border-color) 0 1px, transparent 1px 7px),
    repeating-linear-gradient(0deg, var(--border-color) 0 1px, transparent 1px 7px);
  background-repeat: no-repeat;
  background-size: 100% 3px, 100% 3px, 3px 100%, 3px 100%;
  background-position: 0 0, 0 100%, 0 0, 100% 0;
  opacity: 0.5;
}
@keyframes sp-lace {
  0%   { background-position: 0 0, 0 100%, 0 0, 100% 0; }
  100% { background-position: 7px 0, -7px 100%, 0 -7px, 100% 7px; }
}
/* 页头蕾丝 + 框内两侧鸢尾（10 层）：只让前 4 层蕾丝流动，后 6 层鸢尾静止 */
@keyframes sp-lace-full {
  0%   { background-position: 0 0, 0 100%, 0 0, 100% 0, 12px 20%, 12px 50%, 12px 80%, calc(100% - 12px) 20%, calc(100% - 12px) 50%, calc(100% - 12px) 80%; }
  100% { background-position: 7px 0, -7px 100%, 0 -7px, 100% 7px, 12px 20%, 12px 50%, 12px 80%, calc(100% - 12px) 20%, calc(100% - 12px) 50%, calc(100% - 12px) 80%; }
}
/* 框内两侧鸢尾：闪烁 */
@keyframes sp-side-flicker {
  0%, 100% { opacity: 0.55; filter: none; }
  24%      { opacity: 0.9;  filter: none; }
  50%      { opacity: 0.3;  filter: none; }
  70%      { opacity: 0.85; filter: none; }
  88%      { opacity: 0.62; filter: none; }
}

/* 选项卡：hover / 激活时四条边从角向中点延展（反色 currentColor，仿 SongDetail 控制按钮） */
html[data-theme^="ornate-"] .sp-tab { position: relative; }
html[data-theme^="ornate-"] .sp-tab::before {
  content: '';
  position: absolute; inset: 1px;
  pointer-events: none;
  background:
    linear-gradient(currentColor, currentColor) left top no-repeat,
    linear-gradient(currentColor, currentColor) right top no-repeat,
    linear-gradient(currentColor, currentColor) left bottom no-repeat,
    linear-gradient(currentColor, currentColor) right bottom no-repeat,
    linear-gradient(currentColor, currentColor) left top no-repeat,
    linear-gradient(currentColor, currentColor) left bottom no-repeat,
    linear-gradient(currentColor, currentColor) right top no-repeat,
    linear-gradient(currentColor, currentColor) right bottom no-repeat;
  background-size: 0 2px, 0 2px, 0 2px, 0 2px, 2px 0, 2px 0, 2px 0, 2px 0;
  transition: background-size var(--motion-time-interaction) var(--motion-easing-standard);
}
html[data-theme^="ornate-"] .sp-tab:hover::before,
html[data-theme^="ornate-"] .sp-tab.active::before {
  background-size: 45% 2px, 45% 2px, 45% 2px, 45% 2px, 2px 45%, 2px 45%, 2px 45%, 2px 45%;
}

/* 卡片 —— 四角蝙蝠剪影（闪烁明暗） */
html[data-theme^="ornate-"] .report-card::after,
html[data-theme^="ornate-"] .sp-panel-card::after {
  content: '';
  position: absolute; inset: 0;
  pointer-events: none;
  background: var(--border-color);
  -webkit-mask:
    url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 24 24'%3E%3Cpath transform='rotate(315 12 12)' d='M12 3C11 5 9 6 7 6 5 6 3 5 2 4 3 7 4 10 7 11 5 12 3 12 1 11 3 14 6 16 10 16L11 10 12 10 13 10 14 16C18 16 21 14 23 11 21 12 19 12 17 11 20 10 21 7 22 4 21 5 19 6 17 6 15 6 13 5 12 3Z'/%3E%3C/svg%3E") left top / 20px 20px no-repeat,
    url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 24 24'%3E%3Cpath transform='rotate(45 12 12)' d='M12 3C11 5 9 6 7 6 5 6 3 5 2 4 3 7 4 10 7 11 5 12 3 12 1 11 3 14 6 16 10 16L11 10 12 10 13 10 14 16C18 16 21 14 23 11 21 12 19 12 17 11 20 10 21 7 22 4 21 5 19 6 17 6 15 6 13 5 12 3Z'/%3E%3C/svg%3E") right top / 20px 20px no-repeat,
    url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 24 24'%3E%3Cpath transform='rotate(225 12 12)' d='M12 3C11 5 9 6 7 6 5 6 3 5 2 4 3 7 4 10 7 11 5 12 3 12 1 11 3 14 6 16 10 16L11 10 12 10 13 10 14 16C18 16 21 14 23 11 21 12 19 12 17 11 20 10 21 7 22 4 21 5 19 6 17 6 15 6 13 5 12 3Z'/%3E%3C/svg%3E") left bottom / 20px 20px no-repeat,
    url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 24 24'%3E%3Cpath transform='rotate(135 12 12)' d='M12 3C11 5 9 6 7 6 5 6 3 5 2 4 3 7 4 10 7 11 5 12 3 12 1 11 3 14 6 16 10 16L11 10 12 10 13 10 14 16C18 16 21 14 23 11 21 12 19 12 17 11 20 10 21 7 22 4 21 5 19 6 17 6 15 6 13 5 12 3Z'/%3E%3C/svg%3E") right bottom / 20px 20px no-repeat;
  mask:
    url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 24 24'%3E%3Cpath transform='rotate(315 12 12)' d='M12 3C11 5 9 6 7 6 5 6 3 5 2 4 3 7 4 10 7 11 5 12 3 12 1 11 3 14 6 16 10 16L11 10 12 10 13 10 14 16C18 16 21 14 23 11 21 12 19 12 17 11 20 10 21 7 22 4 21 5 19 6 17 6 15 6 13 5 12 3Z'/%3E%3C/svg%3E") left top / 20px 20px no-repeat,
    url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 24 24'%3E%3Cpath transform='rotate(45 12 12)' d='M12 3C11 5 9 6 7 6 5 6 3 5 2 4 3 7 4 10 7 11 5 12 3 12 1 11 3 14 6 16 10 16L11 10 12 10 13 10 14 16C18 16 21 14 23 11 21 12 19 12 17 11 20 10 21 7 22 4 21 5 19 6 17 6 15 6 13 5 12 3Z'/%3E%3C/svg%3E") right top / 20px 20px no-repeat,
    url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 24 24'%3E%3Cpath transform='rotate(225 12 12)' d='M12 3C11 5 9 6 7 6 5 6 3 5 2 4 3 7 4 10 7 11 5 12 3 12 1 11 3 14 6 16 10 16L11 10 12 10 13 10 14 16C18 16 21 14 23 11 21 12 19 12 17 11 20 10 21 7 22 4 21 5 19 6 17 6 15 6 13 5 12 3Z'/%3E%3C/svg%3E") left bottom / 20px 20px no-repeat,
    url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 24 24'%3E%3Cpath transform='rotate(135 12 12)' d='M12 3C11 5 9 6 7 6 5 6 3 5 2 4 3 7 4 10 7 11 5 12 3 12 1 11 3 14 6 16 10 16L11 10 12 10 13 10 14 16C18 16 21 14 23 11 21 12 19 12 17 11 20 10 21 7 22 4 21 5 19 6 17 6 15 6 13 5 12 3Z'/%3E%3C/svg%3E") right bottom / 20px 20px no-repeat;
  opacity: 0.65;
}
@keyframes sp-bat {
  0%, 100% { opacity: 0.7;  background-color: var(--border-color); }
  20%      { opacity: 0.18; background-color: var(--border-color); }
  40%      { opacity: 0.85; background-color: var(--ornate-gilt); }
  62%      { opacity: 0.25; background-color: var(--border-color); }
  82%      { opacity: 0.9;  background-color: var(--ornate-gilt); }
}
html[data-theme^="ornate-"] .sp-panel-card { position: relative; }

/* ═══ 所有按钮：四边从角向中点延展（反色，参考右侧选项卡）═══ */
html[data-theme^="ornate-"] .sp-btn,
html[data-theme^="ornate-"] .tab-toggle,
html[data-theme^="ornate-"] .report-type-btn,
html[data-theme^="ornate-"] .report-generate-btn { position: relative; }
html[data-theme^="ornate-"] .sp-btn::before,
html[data-theme^="ornate-"] .tab-toggle::before,
html[data-theme^="ornate-"] .report-type-btn::before,
html[data-theme^="ornate-"] .report-generate-btn::before {
  content: '';
  position: absolute; inset: 1px;
  pointer-events: none;
  background:
    linear-gradient(currentColor, currentColor) left top no-repeat,
    linear-gradient(currentColor, currentColor) right top no-repeat,
    linear-gradient(currentColor, currentColor) left bottom no-repeat,
    linear-gradient(currentColor, currentColor) right bottom no-repeat,
    linear-gradient(currentColor, currentColor) left top no-repeat,
    linear-gradient(currentColor, currentColor) left bottom no-repeat,
    linear-gradient(currentColor, currentColor) right top no-repeat,
    linear-gradient(currentColor, currentColor) right bottom no-repeat;
  background-size: 0 2px, 0 2px, 0 2px, 0 2px, 2px 0, 2px 0, 2px 0, 2px 0;
  transition: background-size var(--motion-time-interaction) var(--motion-easing-standard);
}
html[data-theme^="ornate-"] .sp-btn:hover::before,
html[data-theme^="ornate-"] .tab-toggle:hover::before,
html[data-theme^="ornate-"] .report-type-btn:hover::before,
html[data-theme^="ornate-"] .report-generate-btn:hover::before {
  background-size: 45% 2px, 45% 2px, 45% 2px, 45% 2px, 2px 45%, 2px 45%, 2px 45%, 2px 45%;
}

/* 按钮 hover 反色（对齐左侧按钮，替代 sp-tab 原浅色底） */
html[data-theme^="ornate-"] .sp-tab:hover { background: var(--btn-hover-bg); color: var(--btn-hover-text); }

/* 按钮选中态：四边延展（对齐右侧选项卡 active） */
html[data-theme^="ornate-"] .sp-btn.active::before,
html[data-theme^="ornate-"] .tab-toggle.active::before,
html[data-theme^="ornate-"] .report-type-btn.active::before {
  background-size: 45% 2px, 45% 2px, 45% 2px, 45% 2px, 2px 45%, 2px 45%, 2px 45%, 2px 45%;
}

/* 右侧内容区：蕾丝边内衬框（与左侧 report-card 一致） */
html[data-theme^="ornate-"] .sp-panel-card::before {
  content: '';
  position: absolute; inset: 3px;
  pointer-events: none;
  background-image:
    repeating-linear-gradient(90deg, var(--border-color) 0 1px, transparent 1px 7px),
    repeating-linear-gradient(90deg, var(--border-color) 0 1px, transparent 1px 7px),
    repeating-linear-gradient(0deg, var(--border-color) 0 1px, transparent 1px 7px),
    repeating-linear-gradient(0deg, var(--border-color) 0 1px, transparent 1px 7px);
  background-repeat: no-repeat;
  background-size: 100% 3px, 100% 3px, 3px 100%, 3px 100%;
  background-position: 0 0, 0 100%, 0 0, 100% 0;
  opacity: 0.4;
}

/* ═══ 页面头：双内衬框（外蕾丝 + 内细线），比普通卡片华丽；inset 留足边距、不外溢 ═══ */
html[data-theme^="ornate-"] .sp-header {
  position: relative;
  --sp-deco: url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 100 100'%3E%3Cg fill='%23000'%3E%3Cpath d='M50 4 C45 20 37 28 26 32 C17 36 13 45 16 53 C19 61 28 64 34 61 C27 57 25 50 29 45 C33 40 42 43 46 52 C48 57 49 63 50 70 C51 63 52 57 54 52 C58 43 67 40 71 45 C75 50 73 57 66 61 C72 64 81 61 84 53 C87 45 83 36 74 32 C63 28 55 20 50 4 Z'/%3E%3Crect x='26' y='74' width='48' height='9'/%3E%3C/g%3E%3C/svg%3E");
}
html[data-theme^="ornate-"] .theme-dark .sp-header {
  --sp-deco: url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 100 100'%3E%3Cg fill='%23fff'%3E%3Cpath d='M50 4 C45 20 37 28 26 32 C17 36 13 45 16 53 C19 61 28 64 34 61 C27 57 25 50 29 45 C33 40 42 43 46 52 C48 57 49 63 50 70 C51 63 52 57 54 52 C58 43 67 40 71 45 C75 50 73 57 66 61 C72 64 81 61 84 53 C87 45 83 36 74 32 C63 28 55 20 50 4 Z'/%3E%3Crect x='26' y='74' width='48' height='9'/%3E%3C/g%3E%3C/svg%3E");
}
/* 外层：蕾丝边（四边短线） */
html[data-theme^="ornate-"] .sp-header::before {
  content: '';
  position: absolute; inset: 6px;
  pointer-events: none;
  background-image:
    repeating-linear-gradient(90deg, var(--border-color) 0 1px, transparent 1px 5px),
    repeating-linear-gradient(90deg, var(--border-color) 0 1px, transparent 1px 5px),
    repeating-linear-gradient(0deg, var(--border-color) 0 1px, transparent 1px 5px),
    repeating-linear-gradient(0deg, var(--border-color) 0 1px, transparent 1px 5px),
    var(--sp-deco), var(--sp-deco), var(--sp-deco),
    var(--sp-deco), var(--sp-deco), var(--sp-deco);
  background-repeat: no-repeat;
  background-size: 100% 3px, 100% 3px, 3px 100%, 3px 100%, 14px 14px, 14px 14px, 14px 14px, 14px 14px, 14px 14px, 14px 14px;
  background-position: 0 0, 0 100%, 0 0, 100% 0, 12px 20%, 12px 50%, 12px 80%, calc(100% - 12px) 20%, calc(100% - 12px) 50%, calc(100% - 12px) 80%;
  opacity: 0;
  transition: opacity 0.9s var(--motion-easing-standard) 0.3s;
}
html[data-theme^="ornate-"] .entered .sp-header::before {
  opacity: 0.55;
}
/* 页头下分割线：恢复 classic 的 ::after 下划线（bottom:0，位置固定不变）；ornate 下略加下内边距 */
html[data-theme^="ornate-"] .sp-header { padding-bottom: 16px; }

/* 标题/副标题：居中 + 字距 + 两侧繁多对称点缀（3 圆点 + 双短线 + 双小弧） */
html[data-theme^="ornate-"] .sp-header h2 { letter-spacing: 2px; text-align: center; }
html[data-theme^="ornate-"] .sp-header .sp-desc { text-align: center; }
html[data-theme^="ornate-"] .sp-header h2::before,
html[data-theme^="ornate-"] .sp-header h2::after {
  content: '';
  display: inline-block;
  width: 92px; height: 14px;
  vertical-align: middle;
  margin: 0 14px;
  opacity: 0;
  transform: scaleX(0);
  transform-origin: center;
  background:
    radial-gradient(circle, var(--border-color) 2px, transparent 2.5px) left center / 6px 6px no-repeat,
    radial-gradient(circle, var(--border-color) 2px, transparent 2.5px) center center / 6px 6px no-repeat,
    radial-gradient(circle, var(--border-color) 2px, transparent 2.5px) right center / 6px 6px no-repeat,
    linear-gradient(90deg, var(--border-color), var(--border-color)) left 3px / 28px 1px no-repeat,
    linear-gradient(90deg, var(--border-color), var(--border-color)) right 4px / 28px 1px no-repeat,
    conic-gradient(from 200deg, var(--border-color) 0 50deg, transparent 50deg 360deg) 30px center / 12px 12px no-repeat,
    conic-gradient(from 110deg, var(--border-color) 0 50deg, transparent 50deg 360deg) calc(100% - 30px) center / 12px 12px no-repeat;
  transition: opacity 0.8s var(--motion-easing-standard) 0.4s,
              transform 0.8s var(--motion-easing-enter) 0.4s;
}
html[data-theme^="ornate-"] .entered .sp-header h2::before,
html[data-theme^="ornate-"] .entered .sp-header h2::after {
  opacity: 0.75;
  transform: scaleX(1);
}

/* ═══ 加载动画（华丽 / 夸张 / 优雅，仅 ornate）═══ */
html[data-theme^="ornate-"] .report-card {
  transition: opacity 0.5s var(--motion-easing-standard);
}
/* 蕾丝边：沿四边生长 + 淡入 */
html[data-theme^="ornate-"] .report-card::before {
  opacity: 0;
  background-size: 0 3px, 0 3px, 3px 0, 3px 0;
  transition: opacity 0.9s var(--motion-easing-standard) 0.3s,
              background-size 1.15s var(--motion-easing-enter);
}
html[data-theme^="ornate-"] .entered .report-card::before {
  opacity: 0.5;
  background-size: 100% 3px, 100% 3px, 3px 100%, 3px 100%;
}
/* 蝙蝠点亮与蕾丝同步，保持装饰尺寸。 */
html[data-theme^="ornate-"] .report-card::after,
html[data-theme^="ornate-"] .sp-panel-card::after {
  opacity: 0;
  transition: opacity 0.8s var(--motion-easing-standard) 0.4s;
}
html[data-theme^="ornate-"] .entered .report-card::after,
html[data-theme^="ornate-"] .entered .sp-panel-card::after {
  opacity: 0.65;
  animation: mt-flicker 1.1s var(--motion-easing-standard) 0.4s both;
}
</style>

