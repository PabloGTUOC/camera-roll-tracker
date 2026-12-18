<script setup lang="ts">
import { computed, ref, watch } from 'vue'

type DashboardPreset = '3m' | '12m' | 'year' | 'all' | 'custom'
type DashboardRange = { preset: DashboardPreset; from: string; to: string }
type Stats = {
  summary: { active: number; in_development: number; finished: number; total: number }
  perCamera: Array<{ model: string; total: number }>
  perMonth: Array<{ month: string; count: number }>
  perFilm: Array<{ name: string; format: string; count: number }>
  formatSplit: Array<{ format: string; count: number }>
  perLab: Array<{ lab: string; count: number; at_lab: number; avg_days: string | number | null }>
  range: { from: string | null; to: string | null; first_load_date: string | null }
}

const props = defineProps<{
  stats: Stats | null
  range: DashboardRange
}>()

const emit = defineEmits<{
  'update:range': [range: DashboardRange]
}>()

const presets: Array<{ key: DashboardPreset; label: string }> = [
  { key: '3m', label: '3 months' },
  { key: '12m', label: '12 months' },
  { key: 'year', label: 'This year' },
  { key: 'all', label: 'All time' },
  { key: 'custom', label: 'Custom' },
]

const toLocalDateStr = (d: Date) =>
  `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`

const getPresetBounds = (preset: Exclude<DashboardPreset, 'custom'>): { from: string; to: string } => {
  const now = new Date()
  const to = toLocalDateStr(now)
  if (preset === '3m') {
    return { from: toLocalDateStr(new Date(now.getFullYear(), now.getMonth() - 2, 1)), to }
  }
  if (preset === '12m') {
    return { from: toLocalDateStr(new Date(now.getFullYear(), now.getMonth() - 11, 1)), to }
  }
  if (preset === 'year') {
    return { from: toLocalDateStr(new Date(now.getFullYear(), 0, 1)), to }
  }
  return { from: '', to: '' }
}

const customFrom = ref(props.range.from)
const customTo = ref(props.range.to)
const customError = ref('')

watch(
  () => props.range,
  (next) => {
    customFrom.value = next.from
    customTo.value = next.to
    customError.value = ''
  },
)

const selectPreset = (preset: DashboardPreset) => {
  customError.value = ''
  if (preset === 'custom') {
    emit('update:range', { preset: 'custom', from: customFrom.value, to: customTo.value })
    return
  }
  emit('update:range', { preset, ...getPresetBounds(preset) })
}

const onCustomDateChange = () => {
  if (customFrom.value && customTo.value && customFrom.value > customTo.value) {
    customError.value = 'From date must be on or before To date.'
    return
  }
  customError.value = ''
  emit('update:range', { preset: 'custom', from: customFrom.value, to: customTo.value })
}

const summary = computed(() => ({
  total: Number(props.stats?.summary.total ?? 0),
  active: Number(props.stats?.summary.active ?? 0),
  inDev: Number(props.stats?.summary.in_development ?? 0),
  finished: Number(props.stats?.summary.finished ?? 0),
}))

const formatCount = (format: string) =>
  Number(props.stats?.formatSplit.find(f => f.format === format)?.count ?? 0)

const parseYearMonth = (dateStr: string) => {
  const [y, m] = dateStr.slice(0, 7).split('-').map(Number)
  return new Date(y!, (m ?? 1) - 1, 1)
}

const monthAxis = computed(() => {
  const now = new Date()
  const currentMonthStart = new Date(now.getFullYear(), now.getMonth(), 1)
  const startStr = props.range.from || props.stats?.range?.first_load_date || ''
  const endStr = props.range.to || ''

  const start = startStr ? parseYearMonth(startStr) : currentMonthStart
  const end = endStr ? parseYearMonth(endStr) : currentMonthStart

  if (start > end) {
    return []
  }

  const multiYear = start.getFullYear() !== end.getFullYear()
  const months: Array<{ key: string; rawLabel: string; date: Date }> = []
  const cursor = new Date(start.getFullYear(), start.getMonth(), 1)

  while (cursor <= end) {
    const key = `${cursor.getFullYear()}-${String(cursor.getMonth() + 1).padStart(2, '0')}`
    const rawLabel = cursor.toLocaleDateString('en-GB', multiYear
      ? { month: 'short', year: '2-digit' }
      : { month: 'short' })
    months.push({ key, rawLabel, date: new Date(cursor) })
    cursor.setMonth(cursor.getMonth() + 1)
  }

  return months
})

const monthlyData = computed(() => {
  const map = new Map((props.stats?.perMonth ?? []).map(m => [m.month, Number(m.count)]))
  const skipLabels = monthAxis.value.length > 24
  return monthAxis.value.map((m, idx) => ({
    key: m.key,
    label: skipLabels && idx % 3 !== 0 ? '' : m.rawLabel,
    count: map.get(m.key) ?? 0,
  }))
})

const rangeSubtext = computed(() => {
  if (props.range.preset === 'all' || (!props.range.from && !props.range.to)) {
    return 'all time'
  }
  const axis = monthAxis.value
  if (!axis.length) return ''
  const fmtMonthYear = (d: Date) => d.toLocaleDateString('en-GB', { month: 'short', year: 'numeric' })
  return `${fmtMonthYear(axis[0]!.date)} – ${fmtMonthYear(axis[axis.length - 1]!.date)}`
})

const maxMonth = computed(() => Math.max(...monthlyData.value.map(m => m.count), 1))

const perCamera = computed(() =>
  (props.stats?.perCamera ?? []).map(c => ({ model: c.model, total: Number(c.total) }))
)
const maxCamera = computed(() => Math.max(...perCamera.value.map(c => c.total), 1))

const perLab = computed(() =>
  (props.stats?.perLab ?? []).map(l => ({
    lab: l.lab,
    count: Number(l.count),
    at_lab: Number(l.at_lab),
    avg_days: l.avg_days === null || l.avg_days === undefined ? null : Number(l.avg_days),
  }))
)
const maxLab = computed(() => Math.max(...perLab.value.map(l => l.count), 1))

const formatLabMeta = (lab: { at_lab: number; avg_days: number | null }) => {
  const parts: string[] = []
  if (lab.avg_days !== null) parts.push(`avg ${lab.avg_days} days`)
  if (lab.at_lab > 0) parts.push(`${lab.at_lab} at lab now`)
  return parts.join(' · ')
}

const perFilm = computed(() =>
  (props.stats?.perFilm ?? []).map(f => ({ name: f.name, format: f.format, count: Number(f.count) }))
)
const maxFilm = computed(() => Math.max(...perFilm.value.map(f => f.count), 1))
</script>

<template>
  <div class="dashboard">
    <!-- Time range bar -->
    <div class="range-bar">
      <div class="range-presets">
        <button
          v-for="p in presets"
          :key="p.key"
          type="button"
          class="range-btn"
          :class="{ active: range.preset === p.key }"
          @click="selectPreset(p.key)"
        >
          {{ p.label }}
        </button>
      </div>
      <div v-if="range.preset === 'custom'" class="custom-dates">
        <label class="date-field">
          <span>From</span>
          <input v-model="customFrom" type="date" class="date-input" @change="onCustomDateChange" />
        </label>
        <label class="date-field">
          <span>To</span>
          <input v-model="customTo" type="date" class="date-input" @change="onCustomDateChange" />
        </label>
        <span v-if="customError" class="range-error">{{ customError }}</span>
      </div>
    </div>

    <!-- Summary -->
    <section class="section">
      <h2 class="section-title">Overview</h2>
      <div class="summary-grid">
        <div class="stat-card total">
          <span class="stat-label">Total Rolls</span>
          <span class="stat-num">{{ summary.total }}</span>
        </div>
        <div class="stat-card active">
          <div class="stat-header">
            <span class="stat-label">Active</span>
            <span class="stat-sub">now</span>
          </div>
          <span class="stat-num">{{ summary.active }}</span>
        </div>
        <div class="stat-card dev">
          <div class="stat-header">
            <span class="stat-label">In Development</span>
            <span class="stat-sub">now</span>
          </div>
          <span class="stat-num">{{ summary.inDev }}</span>
        </div>
        <div class="stat-card done">
          <span class="stat-label">Finished</span>
          <span class="stat-num">{{ summary.finished }}</span>
        </div>
        <div class="stat-card fmt35">
          <span class="stat-label">35mm Shot</span>
          <span class="stat-num">{{ formatCount('35mm') }}</span>
        </div>
        <div class="stat-card fmt120">
          <span class="stat-label">120mm Shot</span>
          <span class="stat-num">{{ formatCount('120mm') }}</span>
        </div>
      </div>
    </section>

    <!-- Monthly activity -->
    <section class="section">
      <h2 class="section-title">Monthly Activity <span class="section-sub">{{ rangeSubtext }}</span></h2>
      <div class="panel">
        <div v-if="monthlyData.length" class="month-chart">
          <div class="bars-area">
            <div v-for="m in monthlyData" :key="m.key" class="month-col">
              <span class="month-count" :style="{ visibility: m.count === 0 ? 'hidden' : 'visible' }">
                {{ m.count }}
              </span>
              <div
                class="month-bar"
                :style="{ height: `${(m.count / maxMonth) * 100}%` }"
              ></div>
            </div>
          </div>
          <div class="labels-row">
            <span v-for="m in monthlyData" :key="m.key" class="month-label">{{ m.label }}</span>
          </div>
        </div>
        <p v-else class="empty-hint">No monthly activity in this range.</p>
      </div>
    </section>

    <div class="two-col">
      <!-- Rolls per camera -->
      <section class="section">
        <h2 class="section-title">Rolls per Camera</h2>
        <div class="panel">
          <div v-if="perCamera.length" class="bar-list">
            <div v-for="c in perCamera" :key="c.model" class="bar-row">
              <span class="bar-name">{{ c.model }}</span>
              <div class="bar-track">
                <div class="bar-fill" :style="{ width: `${(c.total / maxCamera) * 100}%` }"></div>
              </div>
              <span class="bar-val">{{ c.total }}</span>
            </div>
          </div>
          <p v-else class="empty-hint">No camera data in this range.</p>
        </div>
      </section>

      <!-- Rolls per lab -->
      <section class="section">
        <h2 class="section-title">Rolls per Lab</h2>
        <div class="panel">
          <div v-if="perLab.length" class="bar-list">
            <div v-for="l in perLab" :key="l.lab" class="bar-row">
              <div class="bar-name-col">
                <span class="bar-name">{{ l.lab }}</span>
                <span v-if="formatLabMeta(l)" class="bar-meta">{{ formatLabMeta(l) }}</span>
              </div>
              <div class="bar-track">
                <div class="bar-fill" :style="{ width: `${(l.count / maxLab) * 100}%` }"></div>
              </div>
              <span class="bar-val">{{ l.count }}</span>
            </div>
          </div>
          <p v-else class="empty-hint">No lab data in this range.</p>
        </div>
      </section>
    </div>

    <!-- Top film stocks -->
    <section class="section">
      <h2 class="section-title">Top Film Stocks</h2>
      <div class="panel">
        <div v-if="perFilm.length" class="bar-list">
          <div v-for="f in perFilm" :key="`${f.name}-${f.format}`" class="bar-row film-bar-row">
            <span class="bar-name">
              <span class="film-name-text">{{ f.name }}</span>
              <span class="format-pill" :class="f.format === '35mm' ? 'pill-35' : 'pill-120'">{{ f.format }}</span>
            </span>
            <div class="bar-track">
              <div class="bar-fill film-fill" :style="{ width: `${(f.count / maxFilm) * 100}%` }"></div>
            </div>
            <span class="bar-val">{{ f.count }}</span>
          </div>
        </div>
        <p v-else class="empty-hint">No film stock data in this range.</p>
      </div>
    </section>
  </div>
</template>

<style scoped>
.dashboard {
  display: flex;
  flex-direction: column;
  gap: 24px;
}

/* Range bar */
.range-bar {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
  background: #fff;
  border: 2px solid #111;
  border-radius: 12px;
  padding: 12px 16px;
  box-shadow: 4px 4px 0 #111;
}

.range-presets {
  display: flex;
  flex-wrap: wrap;
  gap: 8px;
}

.range-btn {
  background: #fff;
  color: #111;
  border: 2px solid #111;
  border-radius: 8px;
  padding: 7px 12px;
  cursor: pointer;
  font-weight: 700;
  font-size: 12px;
  text-transform: uppercase;
  letter-spacing: 0.05em;
  box-shadow: 2px 2px 0 #111;
  transition: transform 0.1s, box-shadow 0.1s;
}

.range-btn:hover {
  transform: translate(-1px, -1px);
  box-shadow: 3px 3px 0 #111;
}

.range-btn.active {
  background: #111;
  color: #fff;
}

.custom-dates {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 12px;
}

.date-field {
  display: flex;
  align-items: center;
  gap: 6px;
  font-size: 11px;
  font-weight: 800;
  text-transform: uppercase;
  letter-spacing: 0.08em;
  color: #555;
}

.date-input {
  background: #f5f5f3;
  border: 2px solid #111;
  border-radius: 8px;
  padding: 6px 10px;
  color: #111;
  font-size: 12px;
  font-weight: 700;
}

.range-error {
  font-size: 12px;
  font-weight: 700;
  color: #c0392b;
}

.stat-header {
  display: flex;
  flex-direction: column;
  gap: 2px;
}

.stat-sub {
  font-size: 9px;
  font-weight: 700;
  text-transform: lowercase;
  color: #888;
  line-height: 1;
}

.section-title {
  font-size: 13px;
  font-weight: 900;
  text-transform: uppercase;
  letter-spacing: 0.1em;
  color: #111;
  margin: 0 0 14px;
  display: flex;
  align-items: baseline;
  gap: 8px;
}

.section-sub {
  font-size: 11px;
  font-weight: 600;
  color: #888;
  text-transform: none;
  letter-spacing: 0;
}

.panel {
  background: #fff;
  border: 2px solid #111;
  border-radius: 12px;
  padding: 20px;
  box-shadow: 4px 4px 0 #111;
}

/* Summary */
.summary-grid {
  display: grid;
  grid-template-columns: repeat(auto-fill, minmax(140px, 1fr));
  gap: 12px;
}

.stat-card {
  background: #fff;
  border: 2px solid #111;
  border-radius: 12px;
  padding: 16px 18px;
  display: flex;
  flex-direction: column;
  gap: 6px;
  box-shadow: 4px 4px 0 #111;
}

.stat-label {
  font-size: 10px;
  font-weight: 800;
  text-transform: uppercase;
  letter-spacing: 0.08em;
  color: #777;
}

.stat-num {
  margin-top: auto;
  font-size: 36px;
  font-weight: 900;
  color: #111;
  line-height: 1;
}

.stat-card.total  { background: #111; }
.stat-card.total .stat-label { color: #aaa; }
.stat-card.total .stat-num   { color: #fff; }

.stat-card.active { background: #fef9ec; }
.stat-card.dev    { background: #e0f2fe; }
.stat-card.done   { background: #dcfce7; }
.stat-card.fmt35  { background: #f3f4f6; }
.stat-card.fmt120 { background: #fef3c7; }

/* Monthly chart */
.month-chart {
  display: flex;
  flex-direction: column;
  gap: 8px;
}

.bars-area {
  display: flex;
  align-items: flex-end;
  height: 130px;
  gap: 6px;
}

.month-col {
  flex: 1;
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: flex-end;
  height: 100%;
  gap: 4px;
}

.month-bar {
  width: 100%;
  background: #111;
  border-radius: 3px 3px 0 0;
  min-height: 2px;
  transition: height 0.3s ease;
}

.month-count {
  font-size: 10px;
  font-weight: 900;
  color: #111;
}

.labels-row {
  display: flex;
  gap: 6px;
}

.month-label {
  flex: 1;
  text-align: center;
  font-size: 9px;
  font-weight: 700;
  text-transform: uppercase;
  letter-spacing: 0.04em;
  color: #888;
}

/* Two-column layout */
.two-col {
  display: grid;
  grid-template-columns: 1fr 1fr;
  gap: 24px;
}

@media (max-width: 700px) {
  .two-col { grid-template-columns: 1fr; }
}

/* Bar lists */
.bar-list {
  display: flex;
  flex-direction: column;
  gap: 12px;
}

.bar-row {
  display: flex;
  align-items: center;
  gap: 10px;
}

.bar-name {
  width: 140px;
  flex-shrink: 0;
  font-size: 12px;
  font-weight: 700;
  color: #111;
  display: flex;
  align-items: center;
  gap: 6px;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.film-bar-row .bar-name {
  width: 260px;
}

.film-name-text {
  min-width: 0;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.bar-name-col {
  width: 140px;
  flex-shrink: 0;
  display: flex;
  flex-direction: column;
  gap: 2px;
}

.bar-meta {
  font-size: 10px;
  font-weight: 600;
  color: #777;
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}

.bar-track {
  flex: 1;
  height: 14px;
  background: #f0efeb;
  border-radius: 3px;
  overflow: hidden;
  border: 1.5px solid #ddd;
}

.bar-fill {
  height: 100%;
  background: #111;
  border-radius: 3px;
  transition: width 0.3s ease;
}

.film-fill { background: #555; }

.bar-val {
  width: 24px;
  text-align: right;
  font-size: 12px;
  font-weight: 900;
  color: #111;
  flex-shrink: 0;
}

.format-pill {
  flex-shrink: 0;
  font-size: 9px;
  font-weight: 800;
  padding: 2px 5px;
  border-radius: 4px;
  border: 1.5px solid #111;
  text-transform: uppercase;
}

.pill-35  { background: #e0f2fe; color: #0369a1; }
.pill-120 { background: #fef3c7; color: #d97706; }

.empty-hint {
  color: #999;
  font-size: 13px;
  text-align: center;
  padding: 24px 0;
}
</style>
