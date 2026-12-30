<template>
  <q-page padding>
    <q-inner-loading :showing="loading" label="載入中..." />

    <!-- ══ 第一列：柔和工具列卡片 ══ -->
    <div class="page-toolbar q-mb-md">
      <div class="toolbar-left">
        <span class="toolbar-title">帳務明細</span>
        <span class="status-pill">
          <span class="status-dot" />
          {{ hasActiveFilter ? `符合 ${filtered.length} / ${rows.length} 筆` : `共 ${rows.length} 筆` }}
        </span>
      </div>

      <div class="toolbar-actions">
        <q-btn
          unelevated
          no-caps
          icon="file_download"
          label="匯出"
          class="toolbar-btn-secondary"
          :disable="!filtered.length"
          @click="exportExcel"
        >
          <q-tooltip>匯出帳務明細為 Excel</q-tooltip>
        </q-btn>
      </div>
    </div>

    <!-- ══ 第二列：精簡膠囊篩選列 ══ -->
    <div class="ledger-filterbar q-mb-sm">
      <div class="filter-controls">
        <!-- 關鍵字（備註） -->
        <div class="filter-search-box" :class="{ 'is-filled': !!search }">
          <q-icon name="search" size="16px" class="filter-search-icon" />
          <input
            v-model="search"
            type="text"
            placeholder="搜尋備註..."
            class="filter-search-input"
          />
          <q-icon
            v-if="search"
            name="close"
            size="14px"
            class="filter-clear-icon"
            @click="search = ''"
          />
        </div>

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

        <!-- 類型篩選膠囊 -->
        <button
          type="button"
          class="filter-pill"
          :class="{ 'is-active': !!filterType }"
        >
          <q-icon name="swap_vert" size="14px" class="filter-pill-icon" />
          <span>{{ filterType ? typeLabel(filterType) : '類型' }}</span>
          <q-icon
            v-if="filterType"
            name="close"
            size="13px"
            class="filter-pill-clear"
            @click.stop="filterType = null"
          />
          <q-icon v-else name="expand_more" size="15px" class="filter-pill-arrow" />
          <q-menu auto-close>
            <q-list dense style="min-width: 112px">
              <q-item
                clickable
                :active="filterType === null"
                @click="filterType = null"
              >
                <q-item-section>全部類型</q-item-section>
              </q-item>
              <q-item
                v-for="opt in typeOptions"
                :key="opt.value"
                clickable
                :active="filterType === opt.value"
                @click="filterType = opt.value"
              >
                <q-item-section>{{ opt.label }}</q-item-section>
              </q-item>
            </q-list>
          </q-menu>
        </button>

        <!-- 家長篩選膠囊 -->
        <button
          type="button"
          class="filter-pill"
          :class="{ 'is-active': !!filterParentId }"
        >
          <q-icon name="family_restroom" size="14px" class="filter-pill-icon" />
          <span>{{ filterParentId ? (parentMap[filterParentId] || '家長') : '家長' }}</span>
          <q-icon
            v-if="filterParentId"
            name="close"
            size="13px"
            class="filter-pill-clear"
            @click.stop="filterParentId = null"
          />
          <q-icon v-else name="expand_more" size="15px" class="filter-pill-arrow" />
          <q-menu auto-close>
            <q-list dense style="min-width: 140px; max-height: 280px">
              <q-item
                clickable
                :active="filterParentId === null"
                @click="filterParentId = null"
              >
                <q-item-section>全部家長</q-item-section>
              </q-item>
              <q-item
                v-for="opt in parentOptions"
                :key="opt.value"
                clickable
                :active="filterParentId === opt.value"
                @click="filterParentId = opt.value"
              >
                <q-item-section>{{ opt.label }}</q-item-section>
              </q-item>
            </q-list>
          </q-menu>
        </button>

        <!-- 學生篩選膠囊 -->
        <button
          type="button"
          class="filter-pill"
          :class="{ 'is-active': !!filterStudentId }"
        >
          <q-icon name="person_outline" size="14px" class="filter-pill-icon" />
          <span>{{ filterStudentId ? (studentMap[filterStudentId] || '學生') : '學生' }}</span>
          <q-icon
            v-if="filterStudentId"
            name="close"
            size="13px"
            class="filter-pill-clear"
            @click.stop="filterStudentId = null"
          />
          <q-icon v-else name="expand_more" size="15px" class="filter-pill-arrow" />
          <q-menu auto-close>
            <q-list dense style="min-width: 140px; max-height: 280px">
              <q-item
                clickable
                :active="filterStudentId === null"
                @click="filterStudentId = null"
              >
                <q-item-section>全部學生</q-item-section>
              </q-item>
              <q-item
                v-for="opt in studentOptions"
                :key="opt.value"
                clickable
                :active="filterStudentId === opt.value"
                @click="filterStudentId = opt.value"
              >
                <q-item-section>{{ opt.label }}</q-item-section>
              </q-item>
            </q-list>
          </q-menu>
        </button>

        <!-- 一鍵清除篩選 -->
        <button
          v-if="hasActiveFilter"
          type="button"
          class="filter-reset-btn"
          @click="clearFilters"
        >
          清除篩選
        </button>
      </div>
    </div>

    <!-- 空狀態 -->
    <div v-if="!loading && !filtered.length" class="empty-state-box">
      <q-icon name="receipt_long" size="52px" class="q-mb-sm text-grey-5" />
      <div class="text-subtitle1 text-grey-7">無符合條件的帳務記錄</div>
    </div>

    <!-- 桌機：質感圓角表格 -->
    <div v-else-if="!$q.screen.lt.md" class="data-table-wrap">
      <q-table
        :rows="filtered"
        :columns="columns"
        row-key="id"
        flat
        :rows-per-page-options="[20, 50, 100, 0]"
        rows-per-page-label="每頁筆數"
      >
        <template #body-cell-type="props">
          <q-td :props="props" class="text-center">
            <span class="tx-type-pill" :class="`tx-type-pill--${props.row.type}`">
              {{ typeLabel(props.row.type) }}
            </span>
          </q-td>
        </template>
        <template #body-cell-student="props">
          <q-td :props="props">
            <span v-if="props.row.studentName">{{ props.row.studentName }}</span>
            <span v-else class="text-grey-4">—</span>
          </q-td>
        </template>
        <template #body-cell-amount="props">
          <q-td :props="props">
            <span class="text-weight-bold" :class="props.row.type === 'topup' ? 'text-positive' : 'text-negative'">
              {{ props.row.type === 'topup' ? '+' : '' }}{{ props.row.amount.toLocaleString() }}
            </span>
          </q-td>
        </template>
        <template #body-cell-note="props">
          <q-td :props="props">
            <span v-if="props.row.note" class="text-grey-7">{{ props.row.note }}</span>
            <span v-else class="text-grey-4">—</span>
          </q-td>
        </template>
      </q-table>
    </div>

    <!-- 手機：卡片 -->
    <template v-else>
      <div v-for="tx in paged" :key="tx.id" class="data-mobile-card q-mb-sm">
        <div class="row items-center no-wrap">
          <q-icon
            :name="tx.type === 'topup' ? 'add_circle' : tx.type === 'refund' ? 'undo' : 'remove_circle'"
            :color="tx.type === 'topup' ? 'positive' : 'negative'"
            size="20px"
            class="q-mr-sm"
          />
          <div class="col" style="min-width: 0">
            <div class="row items-center q-gutter-xs">
              <span class="tx-type-pill" :class="`tx-type-pill--${tx.type}`">
                {{ typeLabel(tx.type) }}
              </span>
              <span class="text-caption text-grey-6">{{ tx.datetime || tx.date }}</span>
            </div>
            <div class="text-body2 q-mt-xs">{{ tx.note }}</div>
            <div class="text-caption text-grey-6">
              {{ tx.parentName }}{{ tx.studentName ? ' ・ ' + tx.studentName : '' }}
            </div>
          </div>
          <div class="text-subtitle2 text-weight-bold q-ml-sm" :class="tx.type === 'topup' ? 'text-positive' : 'text-negative'">
            {{ tx.type === 'topup' ? '+' : '-' }}${{ Math.abs(tx.amount).toLocaleString() }}
          </div>
        </div>
      </div>

      <!-- 手機分頁 -->
      <div v-if="filtered.length > mobilePageSize" class="row justify-center q-mt-md">
        <q-pagination v-model="mobilePage" :max="mobileMaxPage" boundary-numbers color="primary" />
      </div>
    </template>

  </q-page>
</template>

<script setup>
import { ref, computed, watch, onMounted } from 'vue'
import { useQuasar } from 'quasar'
import * as XLSX from 'xlsx'
import { mealService } from '../services/mealService'
import { studentService } from '../services/studentService'
import { parentService } from '../services/parentService'
import { localDate } from '../lib/datetime'

const $q = useQuasar()
const loading = ref(true)

const transactions = ref([])
const students = ref([])
const parents = ref([])

const search = ref('')
const dateFrom = ref('')
const dateTo = ref('')
const filterType = ref(null)
const filterParentId = ref(null)
const filterStudentId = ref(null)

const mobilePage = ref(1)
const mobilePageSize = 20

const typeOptions = [
  { label: '儲值', value: 'topup' },
  { label: '消費', value: 'deduct' },
  { label: '退費', value: 'refund' }
]

const TYPE_LABEL = { topup: '儲值', deduct: '消費', refund: '退費' }
const typeLabel = t => TYPE_LABEL[t] ?? t

const columns = [
  { name: 'datetime', label: '時間',   field: 'datetime', align: 'left',  sortable: true },
  { name: 'type',     label: '類型',   field: 'type',     align: 'center' },
  { name: 'parent',   label: '家長',   field: 'parentName', align: 'left' },
  { name: 'student',  label: '學生',   field: 'studentName', align: 'left' },
  { name: 'amount',   label: '金額',   field: 'amount',   align: 'right', sortable: true },
  { name: 'note',     label: '備註',   field: 'note',     align: 'left'  },
]

const parentMap = computed(() => Object.fromEntries(parents.value.map(p => [p.id, p.name])))
const studentMap = computed(() => Object.fromEntries(students.value.map(s => [s.id, s.name])))

const parentOptions = computed(() =>
  parents.value.map(p => ({ label: p.name, value: p.id }))
    .sort((a, b) => a.label.localeCompare(b.label, 'zh-TW'))
)
const studentOptions = computed(() =>
  students.value.map(s => ({ label: s.name, value: s.id }))
    .sort((a, b) => a.label.localeCompare(b.label, 'zh-TW'))
)

const rows = computed(() =>
  transactions.value.map(tx => ({
    ...tx,
    parentName: parentMap.value[tx.parentId] ?? '—',
    studentName: tx.studentId ? (studentMap.value[tx.studentId] ?? '—') : '',
    datetime: tx.datetime || tx.date,
  }))
)

const filtered = computed(() => {
  let list = rows.value
  if (filterType.value) list = list.filter(t => t.type === filterType.value)
  if (filterParentId.value) list = list.filter(t => t.parentId === filterParentId.value)
  if (filterStudentId.value) list = list.filter(t => t.studentId === filterStudentId.value)
  if (dateFrom.value) list = list.filter(t => t.date >= dateFrom.value)
  if (dateTo.value) list = list.filter(t => t.date <= dateTo.value)
  if (search.value.trim()) {
    const q = search.value.trim().toLowerCase()
    list = list.filter(t => (t.note || '').toLowerCase().includes(q))
  }
  return list
})

const mobileMaxPage = computed(() => Math.ceil(filtered.value.length / mobilePageSize))
const paged = computed(() => {
  const start = (mobilePage.value - 1) * mobilePageSize
  return filtered.value.slice(start, start + mobilePageSize)
})

const hasActiveFilter = computed(() =>
  Boolean(
    search.value?.trim() ||
    dateFrom.value ||
    dateTo.value ||
    filterType.value ||
    filterParentId.value ||
    filterStudentId.value
  )
)

watch([search, dateFrom, dateTo, filterType, filterParentId, filterStudentId], () => {
  mobilePage.value = 1
})

function clearFilters() {
  search.value = ''
  dateFrom.value = ''
  dateTo.value = ''
  filterType.value = null
  filterParentId.value = null
  filterStudentId.value = null
}

onMounted(async () => {
  try {
    ;[transactions.value, students.value, parents.value] = await Promise.all([
      mealService.getAllTransactions(),
      studentService.getAll(),
      parentService.getAll()
    ])
  } finally {
    loading.value = false
  }
})

function exportExcel() {
  const data = filtered.value.map(t => ({
    '時間': t.datetime,
    '類型': typeLabel(t.type),
    '家長': t.parentName,
    '學生': t.studentName || '—',
    '金額': t.amount,
    '備註': t.note || '',
  }))
  const ws = XLSX.utils.json_to_sheet(data)
  ws['!cols'] = [16, 6, 8, 8, 10, 30].map(w => ({ wch: w }))
  const wb = XLSX.utils.book_new()
  XLSX.utils.book_append_sheet(wb, ws, '帳務明細')
  XLSX.writeFile(wb, `帳務明細_${localDate()}.xlsx`)
}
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
.toolbar-left,
.toolbar-actions {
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
.toolbar-btn-secondary {
  height: 34px;
  min-height: 34px;
  padding: 0 12px;
  border-radius: 8px;
  font-size: 13px;
  font-weight: 500;
  background-color: #eaedf2;
  color: #3c424d;
  transition: background-color 0.15s ease;
}
.toolbar-btn-secondary:hover {
  background-color: #dfe4ec;
}
.toolbar-btn-secondary :deep(.q-icon) {
  font-size: 16px;
  margin-right: 4px;
}

/* ── 精簡膠囊篩選列 ── */
.ledger-filterbar {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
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
@media (max-width: 600px) {
  .filter-search-box {
    width: 100%;
  }
}

/* ── 表格、類型標籤與手機卡片 ── */
.data-table-wrap {
  border: 1px solid #e6e8ec;
  border-radius: 10px;
  overflow: hidden;
  background-color: #ffffff;
}
.data-table-wrap :deep(thead th) {
  background-color: #f8f9fb;
  color: #5f6672;
  font-weight: 600;
  font-size: 12.5px;
}
.data-mobile-card {
  background-color: #ffffff;
  border: 1px solid #e6e8ec;
  border-radius: 10px;
  padding: 12px 14px;
}
.tx-type-pill {
  display: inline-flex;
  align-items: center;
  padding: 2px 9px;
  border-radius: 999px;
  font-size: 11.5px;
  font-weight: 600;
  white-space: nowrap;
}
.tx-type-pill--topup {
  background-color: #e8f5e9;
  color: #2e7d32;
}
.tx-type-pill--deduct {
  background-color: #eceff3;
  color: #4b525e;
}
.tx-type-pill--refund {
  background-color: #fff3e0;
  color: #c75b12;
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
/* ── 帳務明細暗黑模式 ── */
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
body.body--dark .tx-type-pill--topup {
  background-color: rgba(76, 175, 80, 0.18);
  color: #81c784;
}
body.body--dark .tx-type-pill--deduct {
  background-color: #303132;
  color: #c5c8ce;
}
body.body--dark .tx-type-pill--refund {
  background-color: rgba(255, 152, 0, 0.2);
  color: #ffb74d;
}
</style>
