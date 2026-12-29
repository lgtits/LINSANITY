<template>
  <q-page padding>
    <q-inner-loading :showing="loading" label="載入中..." />

    <!-- ══ 第一列：柔和工具列卡片 ══ -->
    <div class="page-toolbar q-mb-md">
      <div class="toolbar-left">
        <span class="toolbar-title">訊息記錄</span>
        <span class="status-pill">
          <span class="status-dot" />
          本月已發送 {{ currentMonthCount }} 則
        </span>
      </div>
    </div>

    <!-- ══ 第二列：精簡膠囊篩選列 ══ -->
    <div class="page-filterbar q-mb-sm">
      <div class="filter-controls">
        <!-- 搜尋收件人 -->
        <div class="filter-search-box" :class="{ 'is-filled': !!nameSearch }">
          <q-icon name="search" size="16px" class="filter-search-icon" />
          <input
            v-model="nameSearch"
            type="text"
            placeholder="搜尋收件人..."
            class="filter-search-input"
          />
          <q-icon
            v-if="nameSearch"
            name="close"
            size="14px"
            class="filter-clear-icon"
            @click="nameSearch = ''"
          />
        </div>

        <!-- 類型篩選膠囊 -->
        <button
          type="button"
          class="filter-pill"
          :class="{ 'is-active': !!typeFilter }"
        >
          <q-icon name="label_outline" size="14px" class="filter-pill-icon" />
          <span>{{ currentTypeLabel }}</span>
          <q-icon
            v-if="typeFilter"
            name="close"
            size="13px"
            class="filter-pill-clear"
            @click.stop="typeFilter = null"
          />
          <q-icon v-else name="expand_more" size="15px" class="filter-pill-arrow" />
          <q-menu auto-close>
            <q-list dense style="min-width: 120px">
              <q-item clickable :active="typeFilter === null" @click="typeFilter = null">
                <q-item-section>全部類型</q-item-section>
              </q-item>
              <q-item
                v-for="opt in typeOptions"
                :key="opt.value"
                clickable
                :active="typeFilter === opt.value"
                @click="typeFilter = opt.value"
              >
                <q-item-section>{{ opt.label }}</q-item-section>
              </q-item>
            </q-list>
          </q-menu>
        </button>

        <!-- 日期從 -->
        <div class="filter-date-box" :class="{ 'is-filled': !!dateFrom }">
          <span class="filter-date-label">從</span>
          <input v-model="dateFrom" type="date" class="filter-date-input" />
          <q-icon
            v-if="dateFrom"
            name="close"
            size="13px"
            class="filter-clear-icon"
            @click="dateFrom = ''"
          />
        </div>

        <!-- 日期至 -->
        <div class="filter-date-box" :class="{ 'is-filled': !!dateTo }">
          <span class="filter-date-label">至</span>
          <input v-model="dateTo" type="date" class="filter-date-input" />
          <q-icon
            v-if="dateTo"
            name="close"
            size="13px"
            class="filter-clear-icon"
            @click="dateTo = ''"
          />
        </div>

        <!-- 排序膠囊 -->
        <button type="button" class="filter-pill">
          <q-icon name="sort" size="14px" class="filter-pill-icon" />
          <span>{{ currentSortLabel }}</span>
          <q-icon name="expand_more" size="15px" class="filter-pill-arrow" />
          <q-menu auto-close>
            <q-list dense style="min-width: 140px">
              <q-item
                v-for="opt in sortOptions"
                :key="opt.value"
                clickable
                :active="sortOrder === opt.value"
                @click="sortOrder = opt.value"
              >
                <q-item-section>{{ opt.label }}</q-item-section>
              </q-item>
            </q-list>
          </q-menu>
        </button>

        <button
          v-if="hasActiveFilter"
          type="button"
          class="filter-reset-btn"
          @click="resetFilters"
        >
          清除篩選
        </button>
      </div>

      <span class="filter-count">{{ filtered.length }} 筆</span>
    </div>

    <!-- 空狀態 -->
    <div v-if="!loading && !filtered.length" class="empty-state-box">
      <q-icon name="history" size="52px" class="q-mb-sm text-grey-5" />
      <div class="text-subtitle1 text-grey-7">
        {{ logs.length ? '無符合篩選條件的訊息記錄' : '尚無訊息記錄' }}
      </div>
    </div>

    <!-- 記錄列表 -->
    <div v-else class="expansion-list-wrap">
      <q-list separator>
        <q-expansion-item
          v-for="log in paged"
          :key="log.id"
          expand-separator
        >
          <template #header>
            <q-item-section>
              <q-item-label class="row items-center q-gutter-xs">
                <span class="text-weight-bold">{{ log.sentAt }}</span>
                <span
                  class="type-pill"
                  :class="typeClass(log.type)"
                >
                  {{ typeLabel(log.type) }}
                </span>
              </q-item-label>
              <q-item-label style="font-size: 12.5px" class="text-grey-6 q-mt-xs">
                {{ logSummaryText(log) }}
                <span v-if="log.failCount" class="text-negative q-ml-xs">
                  · 成功 {{ log.successCount }}／失敗 {{ log.failCount }}
                </span>
                <span v-else class="text-positive q-ml-xs">· 全部成功</span>
              </q-item-label>
            </q-item-section>
          </template>

          <!-- 展開：每個收件人的訊息 -->
          <div class="expansion-detail-body">
            <div
              v-for="(rec, idx) in log.records"
              :key="`${rec.restaurantId ?? rec.parentId ?? rec.studentId ?? idx}-${idx}`"
              class="log-record-card"
            >
              <div class="row items-center q-gutter-xs q-mb-xs">
                <span class="text-weight-bold text-body2">{{ rec.restaurantName ?? rec.parentName ?? rec.studentName }}</span>
                <span
                  v-if="rec.status"
                  class="status-tag"
                  :class="`status-tag--${rec.status}`"
                >
                  {{ statusLabel(rec.status) }}
                </span>
              </div>
              <div class="text-secondary-content" style="font-size: 13px; white-space: pre-line; line-height: 1.65">
                {{ rec.message }}
              </div>
              <div v-if="rec.error" class="text-negative q-mt-xs" style="font-size: 12px">
                ⚠️ {{ rec.error }}
              </div>
            </div>
          </div>
        </q-expansion-item>
      </q-list>
    </div>

    <div v-if="filtered.length" class="row items-center justify-end q-gutter-sm q-mt-md">
      <q-pagination
        v-if="pageSize !== 0 && filtered.length > pageSize"
        v-model="page"
        :max="maxPage"
        boundary-numbers
        color="primary"
      />
      <button type="button" class="filter-pill">
        <span>{{ currentPageSizeLabel }}</span>
        <q-icon name="expand_more" size="15px" class="filter-pill-arrow" />
        <q-menu auto-close>
          <q-list dense style="min-width: 112px">
            <q-item
              v-for="opt in pageSizeOptions"
              :key="opt.value"
              clickable
              :active="pageSize === opt.value"
              @click="pageSize = opt.value"
            >
              <q-item-section>{{ opt.label }}</q-item-section>
            </q-item>
          </q-list>
        </q-menu>
      </button>
    </div>
  </q-page>
</template>

<script setup>
import { ref, computed, onMounted, watch } from 'vue'
import { broadcastService } from '../services/broadcastService'

const loading = ref(true)
const logs = ref([])
const nameSearch = ref('')
const typeFilter = ref(null)
const dateFrom = ref('')
const dateTo = ref('')
const sortOrder = ref('date_desc')

const typeOptions = [
  { label: '一般訊息', value: 'general' },
  { label: '餐費通知', value: 'expense' },
  { label: '店家訂餐', value: 'restaurant_order' }
]

function typeLabel(type) {
  if (type === 'expense') return '餐費通知'
  if (type === 'restaurant_order') return '店家訂餐'
  return '一般訊息'
}

function typeClass(type) {
  if (type === 'expense') return 'type-pill--expense'
  if (type === 'restaurant_order') return 'type-pill--restaurant'
  return 'type-pill--general'
}

function logSummaryText(log) {
  if (log.type === 'restaurant_order') {
    const names = (log.records || []).map(r => r.restaurantName).filter(Boolean)
    return names.length ? `發送給 ${names.join('、')}` : `發送 ${log.recipientCount} 間店家`
  }
  return `發送 ${log.recipientCount} 位家長`
}

function statusLabel(s) {
  if (s === 'success') return '成功'
  if (s === 'failed') return '失敗'
  return '模擬'
}

const sortOptions = [
  { label: '時間（新→舊）', value: 'date_desc' },
  { label: '時間（舊→新）', value: 'date_asc' },
  { label: '人數（多→少）', value: 'count_desc' }
]

const currentTypeLabel = computed(() =>
  typeOptions.find(o => o.value === typeFilter.value)?.label || '類型'
)
const currentSortLabel = computed(() =>
  sortOptions.find(o => o.value === sortOrder.value)?.label || '排序'
)
const hasActiveFilter = computed(() =>
  Boolean(nameSearch.value?.trim() || typeFilter.value || dateFrom.value || dateTo.value)
)
function resetFilters() {
  nameSearch.value = ''
  typeFilter.value = null
  dateFrom.value = ''
  dateTo.value = ''
}

onMounted(async () => {
  try {
    logs.value = await broadcastService.getLogs()
  } finally {
    loading.value = false
  }
})

const page = ref(1)
const pageSize = ref(20)
const pageSizeOptions = [
  { label: '20 筆/頁', value: 20 },
  { label: '50 筆/頁', value: 50 },
  { label: '100 筆/頁', value: 100 },
  { label: '全部', value: 0 },
]

watch([nameSearch, typeFilter, dateFrom, dateTo, sortOrder, pageSize], () => { page.value = 1 })

const filtered = computed(() => {
  let list = logs.value
  if (typeFilter.value) list = list.filter(l => l.type === typeFilter.value)
  if (dateFrom.value) list = list.filter(l => l.sentAt.slice(0, 10) >= dateFrom.value)
  if (dateTo.value) list = list.filter(l => l.sentAt.slice(0, 10) <= dateTo.value)
  if (nameSearch.value.trim()) {
    const q = nameSearch.value.trim().toLowerCase()
    list = list.filter(l =>
      l.records.some(r => (r.restaurantName ?? r.parentName ?? r.studentName ?? '').toLowerCase().includes(q))
    )
  }
  const sorters = {
    date_desc:  (a, b) => b.sentAt.localeCompare(a.sentAt),
    date_asc:   (a, b) => a.sentAt.localeCompare(b.sentAt),
    count_desc: (a, b) => b.recipientCount - a.recipientCount
  }
  return [...list].sort(sorters[sortOrder.value])
})

const currentMonthPrefix = `${new Date().getFullYear()}-${String(new Date().getMonth() + 1).padStart(2, '0')}`
const currentMonthCount = computed(() =>
  logs.value
    .filter(l => l.sentAt.startsWith(currentMonthPrefix))
    .reduce((sum, l) => sum + (l.successCount || 0), 0)
)

const maxPage = computed(() => pageSize.value === 0 ? 1 : Math.ceil(filtered.value.length / pageSize.value))
const currentPageSizeLabel = computed(() =>
  pageSizeOptions.find(o => o.value === pageSize.value)?.label || '20 筆/頁'
)
const paged = computed(() => {
  if (pageSize.value === 0) return filtered.value
  const start = (page.value - 1) * pageSize.value
  return filtered.value.slice(start, start + pageSize.value)
})
</script>

<style scoped>
/* ── 柔和工具列卡片（統一設計稿 A）── */
.page-toolbar {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: space-between;
  gap: 10px;
  padding: 10px 14px;
  border-radius: 10px;
  background-color: #f8f9fb;
  border: 1px solid #e6e8ec;
}
.toolbar-left {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 8px;
}
.toolbar-title {
  font-size: 15px;
  font-weight: 700;
  color: #26292e;
}
.status-pill {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  height: 26px;
  padding: 0 10px;
  border-radius: 999px;
  font-size: 12px;
  font-weight: 600;
  background-color: #eceff3;
  color: #5f6672;
}
.status-dot {
  width: 7px;
  height: 7px;
  border-radius: 50%;
  background-color: var(--q-primary);
}

/* ── 精簡膠囊篩選列 ── */
.page-filterbar {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: space-between;
  gap: 8px 12px;
}
.filter-controls {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 8px;
}
.filter-search-box {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  height: 34px;
  width: 200px;
  padding: 0 10px;
  border-radius: 8px;
  background-color: #f4f6f8;
  border: 1px solid #e2e5ea;
  transition: border-color 0.15s ease, background-color 0.15s ease;
}
.filter-search-box:focus-within {
  background-color: #ffffff;
  border-color: var(--q-primary);
}
.filter-search-box.is-filled {
  background-color: #ffffff;
  border-color: color-mix(in srgb, var(--q-primary) 55%, #dfe3e8);
}
.filter-search-icon {
  color: #8c95a3;
  flex-shrink: 0;
}
.filter-search-input {
  border: none;
  outline: none;
  background: transparent;
  width: 100%;
  min-width: 0;
  font-size: 13px;
  color: #26292e;
}
.filter-search-input::placeholder {
  color: #9aa2af;
}
.filter-date-box {
  display: inline-flex;
  align-items: center;
  gap: 5px;
  height: 34px;
  padding: 0 9px;
  border-radius: 8px;
  background-color: #f4f6f8;
  border: 1px solid #e2e5ea;
  transition: border-color 0.15s ease, background-color 0.15s ease;
}
.filter-date-box:focus-within {
  background-color: #ffffff;
  border-color: var(--q-primary);
}
.filter-date-box.is-filled {
  background-color: #ffffff;
  border-color: color-mix(in srgb, var(--q-primary) 55%, #dfe3e8);
}
.filter-date-label {
  font-size: 12px;
  font-weight: 600;
  color: #7a828f;
}
.filter-date-input {
  border: none;
  outline: none;
  background: transparent;
  font-size: 12.5px;
  color: #26292e;
  font-family: inherit;
}
.filter-clear-icon {
  color: #8c95a3;
  cursor: pointer;
  flex-shrink: 0;
  border-radius: 50%;
  padding: 1px;
}
.filter-clear-icon:hover {
  color: #3c424d;
  background-color: rgba(0, 0, 0, 0.06);
}
.filter-pill {
  display: inline-flex;
  align-items: center;
  gap: 5px;
  height: 34px;
  padding: 0 10px;
  border-radius: 8px;
  border: 1px solid #e2e5ea;
  background-color: #f4f6f8;
  color: #4b525e;
  font-size: 13px;
  font-weight: 500;
  cursor: pointer;
  user-select: none;
  transition: background-color 0.15s ease, border-color 0.15s ease, color 0.15s ease;
}
.filter-pill:hover {
  background-color: #eaedf2;
  border-color: #d2d7df;
}
.filter-pill.is-active {
  background-color: color-mix(in srgb, var(--q-primary) 11%, white);
  border-color: color-mix(in srgb, var(--q-primary) 42%, white);
  color: var(--q-primary);
  font-weight: 600;
}
.filter-pill-icon {
  opacity: 0.85;
}
.filter-pill-arrow {
  opacity: 0.65;
  margin-right: -3px;
}
.filter-pill-clear {
  margin-right: -2px;
  border-radius: 50%;
  padding: 1px;
}
.filter-pill-clear:hover {
  background-color: color-mix(in srgb, var(--q-primary) 20%, transparent);
}
.filter-reset-btn {
  border: none;
  background: transparent;
  color: #7a828f;
  font-size: 12px;
  font-weight: 500;
  padding: 4px 6px;
  border-radius: 6px;
  cursor: pointer;
}
.filter-reset-btn:hover {
  color: var(--q-primary);
  background-color: rgba(0, 0, 0, 0.04);
}
.filter-count {
  font-size: 12.5px;
  font-weight: 600;
  color: #5f6672;
}
@media (max-width: 600px) {
  .filter-search-box {
    width: 100%;
  }
}

/* ── 展開列表與明細卡片 ── */
.expansion-list-wrap {
  border: 1px solid #e6e8ec;
  border-radius: 10px;
  overflow: hidden;
  background-color: #ffffff;
}
.expansion-detail-body {
  background-color: #f8f9fb;
  padding: 10px 14px;
  display: flex;
  flex-direction: column;
  gap: 8px;
}
.log-record-card {
  background-color: #ffffff;
  border: 1px solid #eaedf2;
  border-radius: 8px;
  padding: 10px 12px;
}
.type-pill {
  display: inline-flex;
  align-items: center;
  padding: 1px 8px;
  border-radius: 999px;
  font-size: 11.5px;
  font-weight: 600;
}
.type-pill--expense {
  background-color: #e0f2f1;
  color: #00695c;
}
.type-pill--general {
  background-color: color-mix(in srgb, var(--q-primary) 12%, white);
  color: var(--q-primary);
}
.type-pill--restaurant {
  background-color: #fff3e0;
  color: #c75b12;
}
.status-tag {
  display: inline-flex;
  align-items: center;
  padding: 1px 7px;
  border-radius: 999px;
  font-size: 11px;
  font-weight: 600;
}
.status-tag--success {
  background-color: #e8f5e9;
  color: #2e7d32;
}
.status-tag--failed {
  background-color: #ffebee;
  color: #c62828;
}
.status-tag--simulated {
  background-color: #eceff3;
  color: #5f6672;
}
.empty-state-box {
  text-align: center;
  padding: 48px 16px;
  border: 1px dashed #dfe3e8;
  border-radius: 10px;
  background-color: #fafbfc;
}
</style>

<style>
/* ── 訊息記錄暗黑模式 ── */
body.body--dark .expansion-list-wrap {
  background-color: #242526;
  border-color: #3a3b3c;
}
body.body--dark .expansion-detail-body {
  background-color: #1c1d1f;
}
body.body--dark .log-record-card {
  background-color: #242526;
  border-color: #3a3b3c;
}
body.body--dark .type-pill--expense {
  background-color: rgba(38, 166, 154, 0.2);
  color: #80cbc4;
}
body.body--dark .type-pill--general {
  background-color: color-mix(in srgb, var(--q-primary) 20%, #242526);
}
body.body--dark .type-pill--restaurant {
  background-color: #3b2d1f;
  color: #f5b062;
}
body.body--dark .status-tag--success {
  background-color: rgba(76, 175, 80, 0.18);
  color: #81c784;
}
body.body--dark .status-tag--failed {
  background-color: rgba(244, 67, 54, 0.2);
  color: #e57373;
}
body.body--dark .status-tag--simulated {
  background-color: #303132;
  color: #9a9da1;
}
body.body--dark .filter-date-box {
  background-color: #262729;
  border-color: #3a3b3c;
}
body.body--dark .filter-date-box:focus-within,
body.body--dark .filter-date-box.is-filled {
  background-color: #1f2022;
  border-color: var(--q-primary);
}
body.body--dark .filter-date-label {
  color: #9a9da1;
}
body.body--dark .filter-date-input {
  color: #e4e6eb;
  color-scheme: dark;
}
</style>
