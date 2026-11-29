<script setup lang="ts">
import { computed } from 'vue'

type Stats = {
  summary: { active: number; in_development: number; finished: number }
  perCamera: Array<{ model: string; total: number }>
  perMonth: Array<{ month: string; count: number }>
  perFilm: Array<{ name: string; format: string; count: number }>
  formatSplit: Array<{ format: string; count: number }>
}

const props = defineProps<{ stats: Stats | null }>()

const summary = computed(() => ({
  active: Number(props.stats?.summary.active ?? 0),
  inDev: Number(props.stats?.summary.in_development ?? 0),
  finished: Number(props.stats?.summary.finished ?? 0),
}))

const totalShot = computed(() => summary.value.active + summary.value.inDev + summary.value.finished)

const formatCount = (format: string) =>
  Number(props.stats?.formatSplit.find(f => f.format === format)?.count ?? 0)

// Generate last 12 months labels (including current month)
const last12Months = computed(() => {
  const months = []
  const now = new Date()
  for (let i = 11; i >= 0; i--) {
    const d = new Date(now.getFullYear(), now.getMonth() - i, 1)
    const key = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`
    months.push({
      key,
      label: d.toLocaleDateString('en-GB', { month: 'short' }),
    })
  }
  return months
})

const monthlyData = computed(() => {
  const map = new Map((props.stats?.perMonth ?? []).map(m => [m.month, Number(m.count)]))
  return last12Months.value.map(m => ({ label: m.label, count: map.get(m.key) ?? 0 }))
})

const maxMonth = computed(() => Math.max(...monthlyData.value.map(m => m.count), 1))

const perCamera = computed(() =>
  (props.stats?.perCamera ?? []).map(c => ({ model: c.model, total: Number(c.total) }))
)
const maxCamera = computed(() => Math.max(...perCamera.value.map(c => c.total), 1))

const perFilm = computed(() =>
  (props.stats?.perFilm ?? []).map(f => ({ name: f.name, format: f.format, count: Number(f.count) }))
)
const maxFilm = computed(() => Math.max(...perFilm.value.map(f => f.count), 1))
</script>

<template>
  <div class="dashboard">
    <!-- Summary -->
    <section class="section">
      <h2 class="section-title">Overview</h2>
      <div class="summary-grid">
        <div class="stat-card total">
          <span class="stat-label">Total Rolls</span>
          <span class="stat-num">{{ totalShot }}</span>
        </div>
        <div class="stat-card active">
          <span class="stat-label">Active</span>
          <span class="stat-num">{{ summary.active }}</span>
        </div>
        <div class="stat-card dev">
          <span class="stat-label">In Development</span>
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
      <h2 class="section-title">Monthly Activity <span class="section-sub">last 12 months</span></h2>
      <div class="panel">
        <div class="month-chart">
          <div class="bars-area">
            <div v-for="m in monthlyData" :key="m.label" class="month-col">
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
            <span v-for="m in monthlyData" :key="m.label" class="month-label">{{ m.label }}</span>
          </div>
        </div>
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
          <p v-else class="empty-hint">No camera data yet.</p>
        </div>
      </section>

      <!-- Top film stocks -->
      <section class="section">
        <h2 class="section-title">Top Film Stocks</h2>
        <div class="panel">
          <div v-if="perFilm.length" class="bar-list">
            <div v-for="f in perFilm" :key="f.name" class="bar-row">
              <span class="bar-name">
                {{ f.name }}
                <span class="format-pill" :class="f.format === '35mm' ? 'pill-35' : 'pill-120'">{{ f.format }}</span>
              </span>
              <div class="bar-track">
                <div class="bar-fill film-fill" :style="{ width: `${(f.count / maxFilm) * 100}%` }"></div>
              </div>
              <span class="bar-val">{{ f.count }}</span>
            </div>
          </div>
          <p v-else class="empty-hint">No film stock data yet.</p>
        </div>
      </section>
    </div>
  </div>
</template>

<style scoped>
.dashboard {
  display: flex;
  flex-direction: column;
  gap: 24px;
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
