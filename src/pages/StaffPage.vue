<template>
  <q-page padding>
    <q-inner-loading :showing="loading" label="載入中..." />

    <!-- ══ 第一列：柔和工具列卡片 ══ -->
    <div class="page-toolbar q-mb-md">
      <div class="toolbar-left">
        <span class="toolbar-title">老師 / 員工名單</span>
        <span class="status-pill">
          <span class="status-dot" />
          共 {{ staffList.length }} 位
        </span>
      </div>
      <div class="toolbar-actions">
        <q-btn
          unelevated
          no-caps
          color="primary"
          icon="person_add"
          label="新增員工"
          class="toolbar-btn-primary"
          @click="openAdd"
        />
      </div>
    </div>

    <!-- ══ 第二列：精簡搜尋膠囊列 ══ -->
    <div v-if="staffList.length" class="staff-filterbar q-mb-sm">
      <div class="filter-search-box" :class="{ 'is-filled': !!search }">
        <q-icon name="search" size="16px" class="filter-search-icon" />
        <input
          v-model="search"
          type="text"
          placeholder="搜尋姓名、電話或備註..."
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
      <span class="filter-count">
        {{ search ? `符合 ${filtered.length} / ${staffList.length} 位` : `共 ${filtered.length} 位` }}
      </span>
    </div>

    <!-- 空狀態 -->
    <div v-if="!loading && !filtered.length" class="empty-state-box">
      <q-icon name="badge" size="52px" class="q-mb-sm text-grey-5" />
      <div class="text-subtitle1 text-grey-7">
        {{ staffList.length ? '沒有符合條件的員工' : '尚無員工資料，點擊右上角「新增員工」' }}
      </div>
    </div>

    <!-- 手機：圓角卡片 -->
    <template v-else-if="$q.screen.lt.md">
      <div v-for="s in filtered" :key="s.id" class="staff-mobile-card q-mb-sm">
        <div class="row items-start no-wrap">
          <div class="col">
            <div class="text-subtitle2 text-weight-bold">{{ s.name }}</div>
            <div class="text-body2 text-grey-7 q-mt-xs">
              <q-icon name="phone" size="14px" class="q-mr-xs" />{{ s.phone || '—' }}
            </div>
            <div
              v-if="s.notes"
              class="text-body2 text-grey-6 q-mt-xs"
              style="white-space: pre-line"
            >
              {{ s.notes }}
            </div>
          </div>
          <div class="row items-center no-wrap q-gutter-xs q-ml-xs">
            <q-btn flat round dense size="sm" icon="history" class="row-icon-btn" @click="openOrders(s)">
              <q-tooltip>點餐記錄</q-tooltip>
            </q-btn>
            <q-btn flat round dense size="sm" icon="edit" class="row-icon-btn" @click="openEdit(s)" />
            <q-btn flat round dense size="sm" icon="delete_outline" class="row-icon-btn row-icon-btn--danger" @click="confirmDelete(s)" />
          </div>
        </div>
      </div>
    </template>

    <!-- 桌機：質感圓角表格（無頭像） -->
    <div v-else class="staff-table-wrap">
      <q-table
        :rows="filtered"
        :columns="columns"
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
        <template #body-cell-notes="props">
          <q-td :props="props" style="white-space: pre-line">
            <span v-if="props.row.notes" class="text-grey-7">{{ props.row.notes }}</span>
            <span v-else class="text-grey-4">—</span>
          </q-td>
        </template>
        <template #body-cell-actions="props">
          <q-td :props="props" class="text-right">
            <div class="row items-center justify-end no-wrap q-gutter-xs">
              <q-btn
                flat
                round
                dense
                size="sm"
                icon="history"
                class="row-icon-btn"
                @click="openOrders(props.row)"
              >
                <q-tooltip>點餐記錄</q-tooltip>
              </q-btn>
              <q-btn
                flat
                round
                dense
                size="sm"
                icon="edit"
                class="row-icon-btn"
                @click="openEdit(props.row)"
              >
                <q-tooltip>編輯</q-tooltip>
              </q-btn>
              <q-btn
                flat
                round
                dense
                size="sm"
                icon="delete_outline"
                class="row-icon-btn row-icon-btn--danger"
                @click="confirmDelete(props.row)"
              >
                <q-tooltip>刪除</q-tooltip>
              </q-btn>
            </div>
          </q-td>
        </template>
      </q-table>
    </div>

    <!-- ══════ 點餐記錄 Dialog（統一分區圓角白卡風格）══════ -->
    <q-dialog v-model="showOrdersDialog" :maximized="$q.screen.lt.sm">
      <q-card class="modern-dialog-card modern-dialog-card--wide">
        <q-card-section class="modern-dialog-header">
          <div class="row items-center no-wrap q-gutter-sm">
            <span class="text-subtitle1 text-weight-bold">{{ ordersTarget?.name }}</span>
            <span class="dialog-chip">點餐記錄</span>
          </div>
          <q-space />
          <q-btn icon="close" flat round dense size="sm" class="text-grey-6" v-close-popup />
        </q-card-section>

        <q-card-section class="modern-dialog-body relative-position">
          <q-inner-loading :showing="ordersLoading" label="載入中..." />

          <!-- 月份篩選 + 摘要卡 -->
          <div class="modern-dialog-section">
            <div v-if="orderMonthOptions.length > 1" class="month-chip-bar q-mb-sm">
              <button
                v-for="opt in orderMonthOptions"
                :key="opt.value"
                type="button"
                class="month-chip"
                :class="{ 'is-active': orderMonthFilter === opt.value }"
                @click="orderMonthFilter = opt.value"
              >
                {{ opt.label }}
              </button>
            </div>
            <div
              class="row items-center justify-between"
              :class="orderMonthOptions.length > 1 ? 'summary-top-divider q-pt-sm' : ''"
            >
              <span class="text-body2 text-grey-7">
                共 <strong>{{ filteredStaffOrders.length }}</strong> 筆訂單
              </span>
              <span class="text-subtitle1 text-primary text-weight-bold">
                合計 ${{ staffOrdersTotal }}
              </span>
            </div>
          </div>

          <!-- 訂單列表卡 -->
          <div v-if="filteredStaffOrders.length" class="modern-dialog-section">
            <div
              v-for="(order, idx) in filteredStaffOrders"
              :key="order.id"
              class="staff-order-entry"
              :class="{ 'is-last': idx === filteredStaffOrders.length - 1 }"
            >
              <div class="row items-center q-mb-xs">
                <q-icon name="restaurant" color="primary" size="16px" class="q-mr-xs" />
                <span class="text-subtitle2 text-weight-bold">{{ order.restaurantName }}</span>
                <span class="text-caption text-grey-6 q-ml-sm">{{ order.datetime || order.date }}</span>
                <q-space />
                <span class="text-subtitle2 text-primary text-weight-bold">${{ order.total }}</span>
              </div>
              <div
                v-for="item in order.items"
                :key="item.itemId"
                class="row items-center q-pl-md text-body2 text-grey-7"
              >
                <span class="col">
                  {{ item.menuItemName }}
                  <span v-if="item.qty > 1" class="text-primary text-weight-bold"> ×{{ item.qty }}</span>
                </span>
                <span>${{ item.price * (item.qty || 1) }}</span>
              </div>
            </div>
          </div>

          <div v-else-if="!ordersLoading" class="modern-dialog-section text-center text-grey q-pa-lg">
            <q-icon name="restaurant_menu" size="42px" class="q-mb-xs" /><br />
            尚無點餐記錄
          </div>
        </q-card-section>

        <q-card-actions align="right" class="modern-dialog-footer">
          <q-btn unelevated no-caps label="關閉" class="toolbar-btn-secondary" v-close-popup />
        </q-card-actions>
      </q-card>
    </q-dialog>

    <!-- ══════ 新增 / 編輯員工 Dialog（統一分區圓角白卡風格）══════ -->
    <q-dialog v-model="showDialog" persistent>
      <q-card class="modern-dialog-card">
        <q-card-section class="modern-dialog-header">
          <span class="text-subtitle1 text-weight-bold">{{ isEdit ? '編輯員工' : '新增員工' }}</span>
          <q-space />
          <q-btn icon="close" flat round dense size="sm" class="text-grey-6" v-close-popup />
        </q-card-section>

        <q-form @submit.prevent="saveStaff">
          <q-card-section class="modern-dialog-body">
            <div class="modern-dialog-section q-gutter-y-sm">
              <q-input
                v-model="form.name"
                label="姓名 *"
                outlined
                dense
                autofocus
                :rules="[v => !!(v && v.trim()) || '請填寫姓名']"
              />
              <q-input
                v-model="form.phone"
                label="聯絡電話"
                outlined
                dense
              />
              <q-input
                v-model="form.notes"
                type="textarea"
                rows="3"
                autogrow
                label="備註"
                outlined
                dense
              />
            </div>
          </q-card-section>

          <q-card-actions align="right" class="modern-dialog-footer">
            <q-btn unelevated no-caps label="取消" class="toolbar-btn-secondary" v-close-popup />
            <q-btn
              type="submit"
              unelevated
              no-caps
              color="primary"
              icon="check"
              :loading="saving"
              :label="isEdit ? '更新' : '新增'"
              class="toolbar-btn-primary"
            />
          </q-card-actions>
        </q-form>
      </q-card>
    </q-dialog>
  </q-page>
</template>

<script setup>
import { ref, computed, onMounted } from 'vue'
import { useQuasar } from 'quasar'
import { staffService } from '../services/staffService'
import { orderService } from '../services/orderService'

const $q = useQuasar()

const loading = ref(true)
const saving = ref(false)
const staffList = ref([])
const search = ref('')
const showDialog = ref(false)
const isEdit = ref(false)
const form = ref({ id: null, name: '', phone: '', notes: '' })

// ── 員工點餐記錄 Dialog ──
const showOrdersDialog = ref(false)
const ordersLoading = ref(false)
const ordersTarget = ref(null)
const staffOrders = ref([])
const orderMonthFilter = ref('all')

const orderMonthOptions = computed(() => {
  const months = [...new Set(staffOrders.value.map(o => (o.date || '').slice(0, 7)).filter(Boolean))]
    .sort((a, b) => b.localeCompare(a))
  return [
    { label: '全部', value: 'all' },
    ...months.map(m => ({ label: m, value: m }))
  ]
})

const filteredStaffOrders = computed(() => {
  if (orderMonthFilter.value === 'all') return staffOrders.value
  return staffOrders.value.filter(o => (o.date || '').startsWith(orderMonthFilter.value))
})

const staffOrdersTotal = computed(() =>
  filteredStaffOrders.value.reduce((sum, o) => sum + o.total, 0)
)

const columns = [
  { name: 'name', label: '姓名', field: 'name', align: 'left', sortable: true },
  { name: 'phone', label: '電話', field: 'phone', align: 'left' },
  { name: 'notes', label: '備註', field: 'notes', align: 'left' },
  { name: 'actions', label: '操作', field: 'id', align: 'right', style: 'width: 130px' }
]

const filtered = computed(() => {
  const q = (search.value || '').trim().toLowerCase()
  if (!q) return staffList.value
  return staffList.value.filter(
    s =>
      s.name.toLowerCase().includes(q) ||
      s.phone.toLowerCase().includes(q) ||
      s.notes.toLowerCase().includes(q)
  )
})

onMounted(async () => {
  try {
    staffList.value = await staffService.getAll()
  } catch (err) {
    $q.notify({ message: `載入員工失敗：${err.message}`, color: 'negative', icon: 'error' })
  } finally {
    loading.value = false
  }
})

function openAdd() {
  isEdit.value = false
  form.value = { id: null, name: '', phone: '', notes: '' }
  showDialog.value = true
}

function openEdit(s) {
  isEdit.value = true
  form.value = { id: s.id, name: s.name, phone: s.phone, notes: s.notes }
  showDialog.value = true
}

async function openOrders(s) {
  ordersTarget.value = s
  staffOrders.value = []
  orderMonthFilter.value = 'all'
  showOrdersDialog.value = true
  ordersLoading.value = true
  try {
    staffOrders.value = await orderService.getByStaff(s.id)
  } catch (err) {
    $q.notify({ message: `載入點餐記錄失敗：${err.message}`, color: 'negative', icon: 'error' })
  } finally {
    ordersLoading.value = false
  }
}

async function saveStaff() {
  saving.value = true
  try {
    if (isEdit.value) {
      const updated = await staffService.update(form.value.id, form.value)
      const idx = staffList.value.findIndex(s => s.id === form.value.id)
      if (idx !== -1) staffList.value[idx] = updated
      $q.notify({ message: '員工資料已更新', color: 'positive', icon: 'check' })
    } else {
      const created = await staffService.create(form.value)
      staffList.value.push(created)
      $q.notify({ message: '員工已新增', color: 'positive', icon: 'check' })
    }
    showDialog.value = false
  } catch (err) {
    $q.notify({ message: `儲存失敗：${err.message}`, color: 'negative', icon: 'error' })
  } finally {
    saving.value = false
  }
}

function confirmDelete(s) {
  $q.dialog({
    title: '刪除員工',
    message: `確定要刪除「${s.name}」？`,
    cancel: { flat: true, label: '取消' },
    ok: { color: 'negative', label: '刪除' },
    persistent: true
  }).onOk(async () => {
    try {
      await staffService.remove(s.id)
      staffList.value = staffList.value.filter(item => item.id !== s.id)
      $q.notify({ message: '員工已刪除', color: 'grey-7', icon: 'delete' })
    } catch (err) {
      $q.notify({ message: `刪除失敗：${err.message}`, color: 'negative', icon: 'error' })
    }
  })
}
</script>

<style scoped>
/* ── 柔和工具列卡片（對齊簽到系統）── */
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
.toolbar-btn-primary {
  height: 34px;
  min-height: 34px;
  padding: 0 14px;
  border-radius: 8px;
  font-size: 13px;
  font-weight: 600;
}
.toolbar-btn-primary :deep(.q-icon) {
  font-size: 16px;
  margin-right: 4px;
}

/* ── 精簡搜尋膠囊列 ── */
.staff-filterbar {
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
  width: 260px;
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

/* ── 列表與卡片 ── */
.staff-table-wrap {
  border: 1px solid #e6e8ec;
  border-radius: 10px;
  overflow: hidden;
  background-color: #ffffff;
}
.staff-table-wrap :deep(thead th) {
  background-color: #f8f9fb;
  color: #5f6672;
  font-weight: 600;
  font-size: 12.5px;
}
.staff-mobile-card {
  background-color: #ffffff;
  border: 1px solid #e6e8ec;
  border-radius: 10px;
  padding: 12px 14px;
}
.row-icon-btn {
  color: #6b7280;
}
.row-icon-btn:hover {
  color: var(--q-primary);
  background-color: #eaedf2;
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

/* ── 統一彈窗風格 ── */
.modern-dialog-card {
  width: min(95vw, 440px);
  border-radius: 12px !important;
  overflow: hidden;
}
.modern-dialog-card--wide {
  width: min(95vw, 520px);
}
.modern-dialog-header {
  display: flex;
  align-items: center;
  padding: 12px 16px;
  background-color: #ffffff;
  border-bottom: 1px solid #eaedf2;
}
.dialog-chip {
  font-size: 12px;
  font-weight: 600;
  padding: 2px 9px;
  border-radius: 999px;
  background-color: #f0f2f5;
  color: #5f6672;
}
.modern-dialog-body {
  padding: 14px 16px;
  background-color: #f5f7fa;
  max-height: 70vh;
  overflow-y: auto;
  display: flex;
  flex-direction: column;
  gap: 12px;
}
.modern-dialog-section {
  background-color: #ffffff;
  border: 1px solid #e6e8ec;
  border-radius: 10px;
  padding: 12px 14px;
}
.modern-dialog-footer {
  padding: 10px 16px;
  gap: 8px;
  background-color: #ffffff;
  border-top: 1px solid #eaedf2;
}
.month-chip-bar {
  display: flex;
  flex-wrap: wrap;
  gap: 6px;
}
.month-chip {
  padding: 4px 11px;
  border-radius: 999px;
  font-size: 12px;
  font-weight: 600;
  border: 1px solid #dfe3e8;
  background-color: #ffffff;
  color: #5f6672;
  cursor: pointer;
}
.month-chip.is-active {
  background-color: var(--q-primary);
  border-color: var(--q-primary);
  color: #ffffff;
}
.summary-top-divider {
  border-top: 1px dashed #e6e8ec;
}
.staff-order-entry {
  padding-bottom: 10px;
  margin-bottom: 10px;
  border-bottom: 1px solid #eaedf2;
}
.staff-order-entry.is-last {
  padding-bottom: 0;
  margin-bottom: 0;
  border-bottom: none;
}
</style>

<style>
/* ── 老師 / 員工管理暗黑模式 ── */
body.body--dark .page-toolbar {
  background-color: #242526;
  border-color: #3a3b3c;
}
body.body--dark .toolbar-title {
  color: #e4e6eb;
}
body.body--dark .status-pill {
  background-color: #303132;
  color: #b0b3b8;
}
body.body--dark .toolbar-btn-secondary {
  background-color: #333538;
  color: #e4e6eb;
}
body.body--dark .toolbar-btn-secondary:hover {
  background-color: #3e4044;
}
body.body--dark .filter-search-box {
  background-color: #262729;
  border-color: #3a3b3c;
}
body.body--dark .filter-search-box:focus-within,
body.body--dark .filter-search-box.is-filled {
  background-color: #1f2022;
  border-color: var(--q-primary);
}
body.body--dark .filter-search-input {
  color: #e4e6eb;
}
body.body--dark .filter-search-input::placeholder {
  color: #7c8085;
}
body.body--dark .filter-count {
  color: #b0b3b8;
}
body.body--dark .staff-table-wrap,
body.body--dark .staff-mobile-card,
body.body--dark .empty-state-box {
  background-color: #242526;
  border-color: #3a3b3c;
}
body.body--dark .staff-table-wrap thead th {
  background-color: #2b2c2e;
  color: #b0b3b8;
}
body.body--dark .row-icon-btn {
  color: #9a9da1;
}
body.body--dark .row-icon-btn:hover {
  background-color: #333538;
  color: var(--q-primary);
}
body.body--dark .row-icon-btn--danger:hover {
  background-color: rgba(229, 115, 115, 0.14);
  color: #e57373;
}
body.body--dark .modern-dialog-header,
body.body--dark .modern-dialog-footer {
  background-color: #242526;
  border-color: #3a3b3c;
}
body.body--dark .dialog-chip {
  background-color: #333538;
  color: #b0b3b8;
}
body.body--dark .modern-dialog-body {
  background-color: #18191a;
}
body.body--dark .modern-dialog-section {
  background-color: #242526;
  border-color: #3a3b3c;
}
body.body--dark .month-chip {
  background-color: #2b2c2e;
  border-color: #3e4042;
  color: #b0b3b8;
}
body.body--dark .month-chip.is-active {
  background-color: var(--q-primary);
  border-color: var(--q-primary);
  color: #18191a;
}
body.body--dark .summary-top-divider,
body.body--dark .staff-order-entry {
  border-color: #3a3b3c;
}
</style>
