<template>
  <span class="entrance-artwork" :class="'route-entrance--' + theme" aria-hidden="true">
    <template v-if="theme === 'ornate'">
      <svg class="silver-route" viewBox="0 0 1000 600" preserveAspectRatio="none">
        <g v-for="edge in ['top', 'bottom']" :key="edge"
           :transform="edge === 'bottom' ? 'translate(0 600) scale(1 -1)' : undefined">
          <g v-for="side in ['left', 'right']" :key="side"
             :transform="side === 'right' ? 'translate(1000 0) scale(-1 1)' : undefined">
            <path class="silver-route__thread" :d="silverThread" pathLength="1"/>
            <path class="silver-route__pearl" :d="silverThread" pathLength="1"/>
            <path class="silver-route__engraving" pathLength="1"
                  d="M78 85C78 72 85 66 100 66H120C132 66 139 59 137 51C134 43 124 44 123 51"/>
          </g>
          <path class="silver-route__clasp" d="M500 98L508 105 500 112 492 105ZM500 101L504 105 500 109 496 105Z"
                fill-rule="evenodd"/>
        </g>
      </svg>
      <svg class="silver-jewel" viewBox="0 0 160 180">
        <ellipse class="silver-jewel__halo" cx="80" cy="88" rx="57" ry="52" pathLength="1"/>
        <path class="silver-jewel__setting" pathLength="1"
              d="M80 32C86 49 106 49 116 62C125 73 125 81 136 88C125 95 125 103 116 114C106 127 86 127 80 144C74 127 54 127 44 114C35 103 35 95 24 88C35 81 35 73 44 62C54 49 74 49 80 32Z"/>
        <g v-for="side in ['left', 'right']" :key="side"
           :transform="side === 'right' ? 'translate(160 0) scale(-1 1)' : undefined">
          <path class="silver-jewel__engraving" pathLength="1"
                d="M78 45C72 55 56 55 49 67C43 77 48 86 56 85C64 84 67 74 61 71C56 68 52 73 55 77M52 96C47 100 51 108 59 107C68 107 73 117 78 129M38 68C31 68 26 73 21 75C14 78 10 74 12 69C14 63 21 66 18 70"/>
          <path class="silver-jewel__filigree" pathLength="1"
                d="M79 31C73 33 71 23 65 22C61 21 59 25 61 28C56 27 53 22 55 17C57 12 63 12 65 16C66 19 63 21 61 19M68 35Q74 38 80 38M45 119Q43 129 48 138M59 128Q57 140 62 149"/>
        </g>
        <path class="silver-jewel__crown" d="M80 9L84 16 80 23 76 16ZM68 18L71 21 68 24 65 21ZM92 18L95 21 92 24 89 21Z"/>
        <g class="silver-jewel__gem">
          <path class="silver-jewel__stone" d="M80 64L98 87 80 112 62 87Z"/>
          <path class="silver-jewel__facet" d="M80 64L85 85 71 93 62 87ZM80 112L85 85 98 87Z"/>
          <path class="silver-jewel__cut" d="M80 64L75 85 80 112 85 85ZM62 87L75 85H85L98 87"/>
        </g>
        <g class="silver-jewel__pearls">
          <circle v-for="port in 12" :key="port" cx="80" cy="31" :r="port % 3 === 0 ? 2 : 1.2"
                  :transform="'rotate(' + (port * 30 + 15) + ' 80 88)'"/>
          <circle cx="20" cy="88" r="2"/><circle cx="140" cy="88" r="2"/>
        </g>
        <g class="silver-jewel__drops">
          <path d="M80 141V153M48 138V144M62 149V154M98 149V154M112 138V144"/>
          <path class="silver-jewel__drop-stones"
                d="M48 144Q55 152 48 155Q41 152 48 144M62 154Q69 162 62 165Q55 162 62 154M80 153Q92 166 80 173Q68 166 80 153M98 154Q105 162 98 165Q91 162 98 154M112 144Q119 152 112 155Q105 152 112 144"/>
        </g>
        <g class="silver-jewel__glint">
          <path d="M34 39Q35 45 41 46Q35 47 34 53Q33 47 27 46Q33 45 34 39Z"/>
          <path d="M126 119Q127 124 132 125Q127 126 126 131Q125 126 120 125Q125 124 126 119Z"/>
        </g>
      </svg>
    </template>
    <template v-else>
      <svg class="route-entrance__map" viewBox="0 0 1000 600" preserveAspectRatio="none">
        <g v-for="(region, index) in regions" :key="index" class="route-entrance__region"
           :style="{ '--region-lag': index * 48 + 'ms' }">
          <path :d="region.frame" pathLength="1"/>
          <path :d="region.link" pathLength="1" class="route-entrance__link"/>
          <circle :cx="region.x" :cy="region.y" r="3"/>
        </g>
      </svg>
      <svg class="route-entrance__drawing" viewBox="0 0 1000 600" preserveAspectRatio="none">
        <g v-if="theme === 'archive'">
          <path pathLength="1" d="M22 83H222L284 136H391M978 517H778L716 464H609"/>
          <path pathLength="1" d="M22 101H212L274 154H357M978 499H788L726 446H643"/>
          <path pathLength="1" d="M22 119H202L264 172H329M978 481H798L736 428H671"/>
          <path pathLength="1" d="M29 456V544H171M971 144V56H829"/>
        </g>
        <g v-else-if="theme === 'endfield'">
          <path pathLength="1" d="M18 150V44L44 18H295M705 18H982V150M982 450V556L956 582H705M295 582H18V450"/>
          <path pathLength="1" d="M52 100V60H180M820 60H948V100M948 500V540H820M180 540H52V500M480 300H520M500 280V320"/>
          <path pathLength="1" d="M92 196H160L181 175H318M908 404H840L819 425H682"/>
        </g>
        <g v-else-if="theme === 'cockpit'">
          <path pathLength="1" d="M24 293H106L153 246H240L295 301H397M603 301H700L758 243H847L903 299H974M97 164H170L226 220H313M691 382H781L826 427H914"/>
          <path pathLength="1" d="M114 187A88 88 0 1 1 114 340M875 410A87 87 0 0 1 875 256M212 93V125L268 181H343M657 423H725L784 481V517"/>
          <path class="route-entrance__engraving" pathLength="1" d="M292 301H311M698 301H719M152 246H166M829 427H844"/>
        </g>
        <g v-else>
          <path pathLength="1" d="M32 160V32H235M768 32H968V160M968 440V568H768M235 568H32V440M32 300H188M812 300H968"/>
          <path pathLength="1" d="M500 125V230M500 370V475M292 300H428M572 300H708"/>
        </g>
      </svg>
      <ThemeFlow :theme="theme" />
      <svg class="route-entrance__core" viewBox="0 0 600 600">
        <g v-if="theme === 'archive'" class="archive-emblem">
          <g v-for="layer in 3" :key="layer" class="archive-emblem__layer"
             :style="{ '--archive-offset': (layer - 2) * 37 + 'px', '--archive-lag': (layer - 1) * 0.11 }">
            <path d="M215 251H270L288 264H385V329H215Z"/>
            <path d="M230 278H258M230 288H248M341 313H369"/>
          </g>
          <path class="archive-emblem__stamp" d="M300 275L325 300 300 325 275 300ZM300 286L314 300 300 314 286 300Z"/>
        </g>
        <g v-else-if="theme === 'endfield'" class="route-entrance__emblem">
          <path pathLength="1" d="M300 239L353 269V331L300 361L247 331V269Z"/>
          <path pathLength="1" d="M300 259L335 279V321L300 341L265 321V279ZM300 281L317 300 300 319 283 300Z"/>
          <path v-for="port in 6" :key="port" pathLength="1" d="M290 233H310M293 223H307M300 210V218"
                :transform="'rotate(' + port * 60 + ' 300 300)'"/>
        </g>
        <g v-else-if="theme === 'cockpit'" class="route-entrance__emblem">
          <path pathLength="1" d="M176 278A126 126 0 0 1 241 189M359 189A126 126 0 0 1 424 278M424 322A126 126 0 0 1 359 411M241 411A126 126 0 0 1 176 322"/>
          <path pathLength="1" d="M227 264A82 82 0 0 1 373 264M373 336A82 82 0 0 1 227 336M300 280V320M280 300H320"/>
          <path class="route-entrance__engraving" pathLength="1" d="M298 164H302V182H298ZM436 298H418V302H436ZM298 436H302V418H298ZM164 298H182V302H164Z"/>
        </g>
        <g v-else class="route-entrance__emblem">
          <circle pathLength="1" cx="300" cy="300" r="103"/>
          <circle class="route-entrance__orbit" cx="300" cy="300" r="137"/>
          <path pathLength="1" d="M300 190L395 245V355L300 410L205 355V245ZM300 159V188M300 412V441M159 300H190M410 300H441"/>
          <circle v-for="angle in 8" :key="angle" cx="300" cy="161" r="3"
                  :transform="'rotate(' + angle * 45 + ' 300 300)'"/>
        </g>
      </svg>
    </template>
  </span>
</template>

<script setup>
import ThemeFlow from './ThemeFlow.vue'

defineProps({
  theme: { type: String, required: true },
  regions: { type: Array, default: () => [] },
})

const silverThread = 'M78 85C119 85 129 49 183 49H316C399 49 432 105 492 105'
</script>

<style scoped>
.entrance-artwork {
  position: absolute;
  inset: 0;
  pointer-events: none;
  --flow-time: var(--entrance-time);
  --entrance-ink: var(--text-primary);
  --entrance-accent: var(--entrance-ink);
  animation: route-entrance-life var(--entrance-time) linear both;
}
@keyframes route-entrance-life {
  0%, 72% { opacity: 1; }
  100% { opacity: 0; }
}
.route-entrance--ornate {
  --entrance-ink: var(--ornate-gilt, var(--border-color));
  --entrance-accent: var(--text-primary);
}
.route-entrance--endfield {
  --entrance-ink: var(--ef-trace, #161616);
  --entrance-accent: var(--text-primary);
}
.route-entrance--cockpit {
  --entrance-ink: var(--hud-trace, #51c6ba);
  --entrance-accent: var(--hud-hot, #f7cc58);
}
.route-entrance--archive {
  --entrance-ink: var(--skin-accent, var(--text-primary));
  --entrance-accent: var(--text-primary);
}
.archive-emblem__layer {
  stroke-width: 1.6;
  animation: archive-layer calc(var(--entrance-time) * (1 - var(--archive-lag))) var(--motion-easing-enter)
    calc(var(--entrance-time) * var(--archive-lag)) both;
}
.archive-emblem__stamp {
  stroke-width: 0;
  fill: var(--entrance-accent);
  fill-rule: evenodd;
  transform-origin: 300px 300px;
  animation: archive-stamp var(--entrance-time) ease-out both;
}
@keyframes archive-layer {
  0% { opacity: 0; transform: translate(calc(var(--archive-offset) * -2), calc(var(--archive-offset) * 2.4)); }
  55% { opacity: 0.86; transform: translate(calc(var(--archive-offset) * -0.48), var(--archive-offset)); }
  77% { opacity: 0.68; transform: translate(0, calc(var(--archive-offset) * 0.31)); }
  100% { opacity: 0; transform: translate(0, 0); }
}
@keyframes archive-stamp {
  0%, 48% { opacity: 0; transform: scale(1.7); }
  62%, 73% { opacity: 0.9; transform: scale(1); }
  100% { opacity: 0; transform: scale(0.75); }
}
.route-entrance__map,
.route-entrance__drawing,
.route-entrance__core,
.silver-route { position: absolute; inset: 0; width: 100%; height: 100%; }
.silver-route { fill: none; stroke: var(--entrance-ink); }
.silver-route path { vector-effect: non-scaling-stroke; }
.silver-route__thread,
.silver-route__engraving {
  stroke-width: 1px;
  stroke-dasharray: 1;
  animation: silver-thread var(--entrance-time) cubic-bezier(0.22, 0.75, 0.4, 1) both;
}
.silver-route__engraving { --silver-thread-strength: 0.58; stroke-width: 0.75px; }
.silver-route__pearl {
  stroke: var(--entrance-accent);
  stroke-width: 2.5px;
  stroke-linecap: round;
  stroke-dasharray: 0.005 1;
  animation: silver-pearl var(--entrance-time) linear both;
}
.silver-route__clasp {
  fill: var(--entrance-ink);
  stroke: none;
  animation: silver-clasp var(--entrance-time) ease-out both;
}
.silver-jewel {
  position: absolute;
  top: 50%;
  left: 50%;
  translate: -50% -50%;
  width: var(--entrance-jewel-size, clamp(108px, 19vmin, 168px));
  aspect-ratio: 8 / 9;
  fill: none;
  stroke: var(--entrance-ink);
  animation: silver-jewel var(--entrance-time) var(--motion-easing-enter) both;
}
.silver-jewel :is(path, ellipse) { vector-effect: non-scaling-stroke; }
.silver-jewel__halo {
  opacity: 0.58;
  stroke-width: 0.7px;
  stroke-dasharray: 0.006 0.014;
  animation: silver-halo var(--entrance-time) ease-out both;
}
.silver-jewel__setting,
.silver-jewel__engraving,
.silver-jewel__filigree {
  stroke-width: 1.15px;
  stroke-dasharray: 1;
  animation: silver-setting var(--entrance-time) var(--motion-easing-enter) both;
}
.silver-jewel__engraving { stroke-width: 0.75px; }
.silver-jewel__filigree { stroke-width: 0.85px; animation-name: silver-filigree; }
.silver-jewel__crown, .silver-jewel__pearls {
  fill: var(--entrance-ink);
  stroke: none;
  animation: silver-clasp var(--entrance-time) ease-out both;
}
.silver-jewel__gem {
  animation: silver-gem var(--entrance-time) ease-out both;
}
.silver-jewel__stone { fill: var(--ornate-patina); stroke-width: 1px; }
.silver-jewel__facet { fill: color-mix(in srgb, var(--ornate-patina) 40%, white); stroke: none; }
.silver-jewel__cut { stroke: color-mix(in srgb, var(--entrance-ink) 65%, white); stroke-width: 0.7px; }
.silver-jewel__drops {
  stroke-width: 0.85px;
  animation: silver-drops var(--entrance-time) var(--motion-easing-enter) both;
}
.silver-jewel__drop-stones { fill: var(--ornate-patina); }
.silver-jewel__glint {
  fill: color-mix(in srgb, var(--entrance-ink) 55%, white);
  stroke: var(--entrance-ink);
  stroke-width: 0.6px;
  animation: silver-glint var(--entrance-time) ease-out both;
}
@keyframes silver-thread {
  0% { opacity: 0; stroke-dashoffset: 1; }
  20% { opacity: calc(0.42 * var(--silver-thread-strength, 1)); }
  63% { opacity: calc(0.58 * var(--silver-thread-strength, 1)); stroke-dashoffset: 0; }
  100% { opacity: 0; stroke-dashoffset: 0; }
}
@keyframes silver-pearl {
  0%, 12% { opacity: 0; stroke-dashoffset: 0; }
  28% { opacity: 0.69; }
  63% { opacity: 0.75; stroke-dashoffset: -0.985; }
  72%, 100% { opacity: 0; stroke-dashoffset: -0.995; }
}
@keyframes silver-clasp {
  0%, 58% { opacity: 0; }
  73% { opacity: 0.72; }
  100% { opacity: 0; }
}
@keyframes silver-jewel {
  0%, 18% { opacity: 0; }
  61%, 78% { opacity: 0.94; }
  100% { opacity: 0; }
}
@keyframes silver-setting {
  0%, 18% { stroke-dashoffset: 1; }
  70%, 100% { stroke-dashoffset: 0; }
}
@keyframes silver-halo {
  0%, 24% { opacity: 0; stroke-dashoffset: 0.08; }
  70%, 100% { opacity: 0.58; stroke-dashoffset: 0; }
}
@keyframes silver-filigree {
  0%, 28% { opacity: 0; stroke-dashoffset: 1; }
  69%, 100% { opacity: 0.9; stroke-dashoffset: 0; }
}
@keyframes silver-gem {
  0%, 36% { opacity: 0; }
  68%, 100% { opacity: 0.94; }
}
@keyframes silver-drops {
  0%, 46% { opacity: 0; translate: 0 -5px; }
  71%, 100% { opacity: 0.82; translate: 0 0; }
}
@keyframes silver-glint {
  0%, 54%, 87%, 100% { opacity: 0; }
  65%, 71% { opacity: 0.8; }
}
.route-entrance__drawing {
  fill: none;
  stroke: var(--entrance-ink);
  stroke-width: 1;
  animation: route-entrance-drawing var(--entrance-time) ease-out both;
}
.route-entrance__map, .route-entrance__core {
  fill: none;
  stroke: var(--entrance-ink);
  stroke-width: 1;
}
.route-entrance__region {
  animation: route-entrance-region calc(var(--entrance-time) - var(--region-lag))
      var(--motion-easing-enter) var(--region-lag) both;
}
.route-entrance__region path {
  vector-effect: non-scaling-stroke;
  stroke-dasharray: 1;
  animation: route-entrance-map-trace var(--entrance-time) var(--motion-easing-enter) both;
}
.route-entrance__link, .route-entrance__region circle { stroke: var(--entrance-accent); }
.route-entrance__region circle, .route-entrance__emblem circle[transform] { fill: var(--entrance-accent); }
.route-entrance__emblem {
  transform-origin: center;
  transform-box: fill-box;
  animation: route-entrance-emblem var(--entrance-time) cubic-bezier(0.22, 1, 0.36, 1) both;
}
.route-entrance__emblem :is(path, circle, ellipse)[pathLength] {
  vector-effect: non-scaling-stroke;
  stroke-dasharray: 1;
  animation: route-entrance-core-trace var(--entrance-time) var(--motion-easing-enter) both;
}
.route-entrance__orbit { stroke: var(--entrance-accent); stroke-dasharray: 4 8; }
.route-entrance__drawing :is(path, circle) {
  vector-effect: non-scaling-stroke;
  stroke-dasharray: 1;
  animation: route-entrance-trace var(--entrance-time) cubic-bezier(0.22, 1, 0.36, 1) both;
}
.route-entrance__engraving { stroke: var(--entrance-accent); }
.route-entrance--endfield .route-entrance__emblem { animation-name: route-entrance-lock; }
.route-entrance--cockpit .route-entrance__emblem { animation-name: route-entrance-cockpit-mark; }
@keyframes route-entrance-cockpit-mark {
  0%, 22% { opacity: 0; rotate: -12deg; }
  58% { opacity: 0.84; rotate: 0deg; }
  72% { opacity: 0.76; rotate: 0deg; }
  to { opacity: 0; rotate: 0deg; }
}
.route-entrance--endfield .route-entrance__map { opacity: 0.55; }
@keyframes route-entrance-drawing {
  0%, 12% { opacity: 0; }
  37%, 68% { opacity: 0.7; }
  100% { opacity: 0; }
}
@keyframes route-entrance-trace {
  from { stroke-dashoffset: 1; }
  62%, to { stroke-dashoffset: 0; }
}
@keyframes route-entrance-region {
  0%, 10% { opacity: 0; }
  25% { opacity: 0.86; }
  52% { opacity: 0.38; }
  72%, 100% { opacity: 0; }
}
@keyframes route-entrance-map-trace {
  0%, 10% { stroke-dashoffset: 1; }
  44%, 100% { stroke-dashoffset: 0; }
}
@keyframes route-entrance-core-trace {
  0%, 27% { stroke-dashoffset: 1; }
  69%, 100% { stroke-dashoffset: 0; }
}
@keyframes route-entrance-emblem {
  0%, 28% { opacity: 0; rotate: -26deg; scale: 1.22; }
  54% { opacity: 0.82; }
  74% { opacity: 0.78; rotate: 0deg; scale: 1; }
  100% { opacity: 0; rotate: 0deg; scale: 0.82; }
}
@keyframes route-entrance-lock {
  0%, 26% { opacity: 0; scale: 1.48; }
  51% { opacity: 0.9; scale: 1.12; }
  56%, 74% { opacity: 1; scale: 1; }
  100% { opacity: 0; scale: 1; }
}
</style>
