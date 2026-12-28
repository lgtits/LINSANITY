<template>
  <q-page padding>
    <q-inner-loading :showing="loading" label="載入中..." />

    <!-- ══ 第一列：柔和工具列卡片 ══ -->
    <div class="page-toolbar q-mb-md">
      <div class="toolbar-left">
        <span class="toolbar-title">刪除記錄</span>
        <span class="status-pill">
          <span class="status-dot" />
          學生 {{ students.length }} · 家長 {{ parents.length }}
        </span>
      </div>
    </div>

    <!-- ══ 第二列：分頁 Tab ══ -->
    <q-tabs
      v-model="tab"
      dense
      align="left"
      active-color="primary"
      indicator-color="primary"
      narrow-indicator
      class="page-tabs q-mb-md"
    >
      <q-tab name="students" no-caps>
        <div class="row items-center no-wrap q-gutter-xs">
          <q-icon name="school" size="17px" />
          <span>刪除學生</span>
          <q-badge
            :color="tab === 'students' ? 'primary' : 'grey-5'"
            text-color="white"
            rounded
            style="font-size: 11px"
          >
            {{ students.length }}
          </q-badge>
        </div>
      </q-tab>
      <q-tab name="parents" no-caps>
        <div class="row items-center no-wrap q-gutter-xs">
          <q-icon name="family_restroom" size="17px" />
          <span>刪除家長</span>
          <q-badge
            :color="tab === 'parents' ? 'primary' : 'grey-5'"
            text-color="white"
            rounded
            style="font-size: 11px"
          >
            {{ parents.length }}
          </q-badge>
        </div>
      </q-tab>
    </q-tabs>

    <!-- 提醒橫幅 -->
    <div class="soft-hint-banner soft-hint-banner--warning q-mb-md">
      <q-icon name="info" color="orange-7" size="18px" class="q-mr-sm" />
      <div class="text-body2">
        <span v-if="tab === 'students'">永久刪除學生時，歷史訂單與餐費扣款記錄的學生欄位會設為空，但金額記錄仍保留；學費與簽到記錄將一併刪除。</span>
        <span v-else>永久刪除家長時，名下所有餐費交易記錄（餘額）將一併刪除且無法復原。學生仍存在，但家長欄位會清空。</span>
      </div>
    </div>

    <!-- 搜尋膠囊列 -->
    <div class="page-filterbar q-mb-sm">
      <div class="filter-search-box" :class="{ 'is-filled': !!search }">
        <q-icon name="search" size="16px" class="filter-search-icon" />
        <input
          v-model="search"
          type="text"
          :placeholder="tab === 'students' ? '搜尋學生姓名...' : '搜尋家長姓名或電話...'"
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
      <span class="filter-count">共 {{ filtered.length }} 筆</span>
    </div>

    <q-tab-panels v-model="tab" animated keep-alive class="bg-transparent">

      <!-- ══════ 刪除學生 ══════ -->
      <q-tab-panel name="students" class="q-pa-none">
        <div v-if="!loading && !filteredStudents.length" class="empty-state-box">
          <q-icon name="delete_sweep" size="52px" class="q-mb-sm text-grey-5" />
          <div class="text-subtitle1 text-grey-7">
            {{ students.length ? '沒有符合條件的刪除學生' : '學生刪除記錄為空' }}
          </div>
        </div>

        <template v-else-if="$q.screen.lt.md">
          <div v-for="s in filteredStudents" :key="s.id" class="data-mobile-card data-mobile-card--muted q-mb-sm">
            <div class="row items-center q-gutter-xs q-mb-xs">
              <span class="text-subtitle2 text-weight-bold">{{ s.name }}</span>
              <span class="grade-tag">{{ gradeText(s.grade) }}</span>
            </div>
            <div class="text-body2 text-grey-7">
              <q-icon name="person" size="14px" class="q-mr-xs" />{{ s.parentName || '—' }}
              <q-icon name="phone" size="14px" class="q-ml-sm q-mr-xs" />{{ s.phone || '—' }}
            </div>
            <div class="data-card-footer">
              <q-space />
              <q-btn unelevated no-caps dense icon="restore" label="恢復" class="card-action-btn card-action-btn--primary" @click="confirmRestoreStudent(s)" />
              <q-btn unelevated no-caps dense icon="delete_forever" label="永久刪除" class="card-action-btn card-action-btn--danger" @click="confirmPermanentDeleteStudent(s)" />
            </div>
          </div>
        </template>

        <div v-else class="data-table-wrap">
          <q-table
            :rows="filteredStudents"
            :columns="studentColumns"
            row-key="id"
            flat
            :rows-per-page-options="[20, 50, 0]"
            rows-per-page-label="每頁筆數"
          >
            <template #body-cell-grade="props">
              <q-td :props="props">
                <span class="grade-tag">{{ gradeText(props.row.grade) }}</span>
              </q-td>
            </template>
            <template #body-cell-name="props">
              <q-td :props="props">
                <span class="text-weight-bold">{{ props.row.name }}</span>
              </q-td>
            </template>
            <template #body-cell-notes="props">
              <q-td :props="props">
                <span v-if="props.row.notes" class="text-grey-7">{{ props.row.notes }}</span>
                <span v-else class="text-grey-4">—</span>
              </q-td>
            </template>
            <template #body-cell-actions="props">
              <q-td :props="props" class="text-right">
                <div class="row items-center justify-end no-wrap q-gutter-xs">
                  <q-btn flat dense round size="sm" icon="restore" class="row-icon-btn row-icon-btn--accent" @click="confirmRestoreStudent(props.row)">
                    <q-tooltip>恢復為在籍學生</q-tooltip>
                  </q-btn>
                  <q-btn flat dense round size="sm" icon="delete_forever" class="row-icon-btn row-icon-btn--danger" @click="confirmPermanentDeleteStudent(props.row)">
                    <q-tooltip>永久刪除（無法復原）</q-tooltip>
                  </q-btn>
                </div>
              </q-td>
            </template>
          </q-table>
        </div>
      </q-tab-panel>

      <!-- ══════ 刪除家長 ══════ -->
      <q-tab-panel name="parents" class="q-pa-none">
        <div v-if="!loading && !filteredParents.length" class="empty-state-box">
          <q-icon name="delete_sweep" size="52px" class="q-mb-sm text-grey-5" />
          <div class="text-subtitle1 text-grey-7">
            {{ parents.length ? '沒有符合條件的刪除家長' : '家長刪除記錄為空' }}
          </div>
        </div>

        <template v-else-if="$q.screen.lt.md">
          <div v-for="p in filteredParents" :key="p.id" class="data-mobile-card data-mobile-card--muted q-mb-sm">
            <div class="text-subtitle2 text-weight-bold">{{ p.name }}</div>
            <div class="text-body2 text-grey-7 q-mt-xs">
              <q-icon name="phone" size="14px" class="q-mr-xs" />{{ p.phone || '—' }}
            </div>
            <div class="data-card-footer">
              <q-space />
              <q-btn unelevated no-caps dense icon="restore" label="恢復" class="card-action-btn card-action-btn--primary" @click="confirmRestoreParent(p)" />
              <q-btn unelevated no-caps dense icon="delete_forever" label="永久刪除" class="card-action-btn card-action-btn--danger" @click="confirmPermanentDeleteParent(p)" />
            </div>
          </div>
        </template>

        <div v-else class="data-table-wrap">
          <q-table
            :rows="filteredParents"
            :columns="parentColumns"
            row-key="id"
            flat
            :rows-per-page-options="[20, 50, 0]"
            rows-per-page-label="每頁筆數"
          >
            <template #body-cell-name="props">
              <q-td :props="props">
                <span class="text-weight-bold">{{ props.row.name }}</span>
              </q-td>
            </template>
            <template #body-cell-phone="props">
              <q-td :props="props">
                <span v-if="props.row.phone" class="text-grey-8">{{ props.row.phone }}</span>
                <span v-else class="text-grey-4">—</span>
              </q-td>
            </template>
            <template #body-cell-actions="props">
              <q-td :props="props" class="text-right">
                <div class="row items-center justify-end no-wrap q-gutter-xs">
                  <q-btn flat dense round size="sm" icon="restore" class="row-icon-btn row-icon-btn--accent" @click="confirmRestoreParent(props.row)">
                    <q-tooltip>恢復家長</q-tooltip>
                  </q-btn>
                  <q-btn flat dense round size="sm" icon="delete_forever" class="row-icon-btn row-icon-btn--danger" @click="confirmPermanentDeleteParent(props.row)">
                    <q-tooltip>永久刪除（無法復原）</q-tooltip>
                  </q-btn>
                </div>
              </q-td>
            </template>
          </q-table>
        </div>
      </q-tab-panel>

    </q-tab-panels>
  </q-page>
</template>

<script setup>
import { ref, computed, onMounted } from 'vue'
import { useRoute } from 'vue-router'
import { useQuasar } from 'quasar'
import { studentService } from '../services/studentService'
import { parentService } from '../services/parentService'

const $q = useQuasar()
const route = useRoute()

const loading = ref(true)
const students = ref([])
const parents  = ref([])
const search   = ref('')
const tab      = ref(route.query.tab === 'parents' ? 'parents' : 'students')

const gradeText = g => g ? `${g}年級` : '-'

const studentColumns = [
  { name: 'grade',      label: '年級', field: 'grade',      align: 'left', sortable: true, sort: (a, b) => a - b },
  { name: 'name',       label: '姓名', field: 'name',       align: 'left', sortable: true },
  { name: 'parentName', label: '家長', field: 'parentName', align: 'left' },
  { name: 'phone',      label: '電話', field: 'phone',      align: 'left' },
  { name: 'notes',      label: '備註', field: 'notes',      align: 'left' },
  { name: 'actions',   label: '操作', field: 'actions',    align: 'right', style: 'width: 110px' }
]

const parentColumns = [
  { name: 'name',    label: '姓名', field: 'name',  align: 'left', sortable: true },
  { name: 'phone',   label: '電話', field: 'phone', align: 'left' },
  { name: 'actions', label: '操作', field: 'actions', align: 'right', style: 'width: 110px' }
]

const filteredStudents = computed(() => {
  const q = search.value?.trim().toLowerCase()
  let list = students.value
  if (q) list = list.filter(s => s.name.toLowerCase().includes(q))
  return [...list].sort((a, b) =>
    a.grade !== b.grade ? a.grade - b.grade : a.name.localeCompare(b.name, 'zh-TW')
  )
})

const filteredParents = computed(() => {
  const q = search.value?.trim().toLowerCase()
  let list = parents.value
  if (q) list = list.filter(p => p.name.toLowerCase().includes(q) || (p.phone || '').includes(q))
  return [...list].sort((a, b) => a.name.localeCompare(b.name, 'zh-TW'))
})

const filtered = computed(() =>
  tab.value === 'students' ? filteredStudents.value : filteredParents.value
)

onMounted(async () => {
  try {
    ;[students.value, parents.value] = await Promise.all([
      studentService.getDeleted(),
      parentService.getDeleted()
    ])
  } finally {
    loading.value = false
  }
})

// ── 學生操作 ──
function confirmRestoreStudent(s) {
  $q.dialog({
    title: '恢復學生',
    message: `確定要將「${s.name}」恢復為在籍學生？`,
    cancel: { flat: true, label: '取消' },
    ok: { color: 'primary', label: '恢復' },
    persistent: true
  }).onOk(async () => {
    await studentService.restore(s.id)
    students.value = students.value.filter(x => x.id !== s.id)
    $q.notify({ message: `${s.name} 已恢復為在籍學生`, color: 'positive', icon: 'restore' })
  })
}

function confirmPermanentDeleteStudent(s) {
  $q.dialog({
    title: '永久刪除',
    message: `確定要永久刪除「${s.name}」？此操作無法復原，但歷史點餐與餐費記錄仍會保留。`,
    cancel: { flat: true, label: '取消' },
    ok: { color: 'negative', label: '永久刪除' },
    persistent: true
  }).onOk(async () => {
    await studentService.permanentDelete(s.id)
    students.value = students.value.filter(x => x.id !== s.id)
    $q.notify({ message: `${s.name} 已永久刪除`, color: 'negative', icon: 'delete_forever' })
  })
}

// ── 家長操作 ──
function confirmRestoreParent(p) {
  $q.dialog({
    title: '恢復家長',
    message: `確定要將「${p.name}」恢復？恢復後可在學生表單中重新選擇此家長。`,
    cancel: { flat: true, label: '取消' },
    ok: { color: 'primary', label: '恢復' },
    persistent: true
  }).onOk(async () => {
    await parentService.restore(p.id)
    parents.value = parents.value.filter(x => x.id !== p.id)
    $q.notify({ message: `${p.name} 已恢復`, color: 'positive', icon: 'restore' })
  })
}

function confirmPermanentDeleteParent(p) {
  $q.dialog({
    title: '永久刪除',
    message: `確定要永久刪除「${p.name}」？名下所有餐費交易記錄（含餘額）將一併刪除，此操作無法復原。`,
    cancel: { flat: true, label: '取消' },
    ok: { color: 'negative', label: '永久刪除' },
    persistent: true
  }).onOk(async () => {
    await parentService.permanentDelete(p.id)
    parents.value = parents.value.filter(x => x.id !== p.id)
    $q.notify({ message: `${p.name} 已永久刪除`, color: 'negative', icon: 'delete_forever' })
  })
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
.page-tabs {
  border-bottom: 1px solid #e6e8ec;
}
.soft-hint-banner {
  display: flex;
  align-items: center;
  padding: 10px 14px;
  border-radius: 10px;
  border: 1px solid transparent;
}
.soft-hint-banner--warning {
  background-color: #fff8e1;
  border-color: #ffe0b2;
  color: #7c4a03;
}

/* ── 精簡搜尋膠囊列 ── */
.page-filterbar {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: space-between;
  gap: 8px 12px;
}
.filter-search-box {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  height: 34px;
  width: 240px;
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

/* ── 表格與手機卡片 ── */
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
.data-mobile-card--muted {
  opacity: 0.88;
}
.data-card-footer {
  display: flex;
  align-items: center;
  gap: 8px;
  margin-top: 10px;
  padding-top: 8px;
  border-top: 1px dashed #e6e8ec;
}
.grade-tag {
  display: inline-flex;
  align-items: center;
  padding: 2px 8px;
  border-radius: 6px;
  font-size: 12px;
  font-weight: 600;
  background-color: #f0f2f5;
  color: #4b525e;
  white-space: nowrap;
}
.card-action-btn {
  height: 28px;
  min-height: 28px;
  padding: 0 10px;
  border-radius: 7px;
  font-size: 12px;
  font-weight: 600;
  background-color: #eaedf2;
  color: #3c424d;
}
.card-action-btn :deep(.q-icon) {
  font-size: 14px;
  margin-right: 3px;
}
.card-action-btn--primary {
  background-color: color-mix(in srgb, var(--q-primary) 12%, white);
  color: var(--q-primary);
}
.card-action-btn--danger {
  background-color: #ffebee;
  color: #c62828;
}
.row-icon-btn {
  color: #6b7280;
}
.row-icon-btn:hover {
  color: var(--q-primary);
  background-color: #eaedf2;
}
.row-icon-btn--accent {
  color: var(--q-primary);
}
.row-icon-btn--accent:hover {
  background-color: color-mix(in srgb, var(--q-primary) 12%, transparent);
}
.row-icon-btn--danger:hover {
  color: #c62828;
  background-color: rgba(198, 40, 40, 0.1);
}
.empty-state-box {
  text-align: center;
  padding: 48px 16px;
  border: 1px dashed #dfe3e8;
  border-radius: 10px;
  background-color: #fafbfc;
}
</style>
