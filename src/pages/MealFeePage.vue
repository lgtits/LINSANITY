<template>
  <q-page padding>
    <q-inner-loading :showing="loading" label="載入中..." />

    <!-- ══ 第一列：柔和工具列卡片 ══ -->
    <div class="page-toolbar q-mb-md">
      <div class="toolbar-left">
        <span class="toolbar-title">餐費記錄</span>
        <span v-if="recordTab === 'today'" class="status-pill">
          <span class="status-dot" />
          {{ todayStr }}（{{ todayWeekday }}）· {{ todayPeopleText }} · 共 ${{ todayTotal }}
        </span>
        <span v-else class="status-pill">
          <span class="status-dot" />
          共 {{ historyRecords.length }} 筆
        </span>
      </div>

      <div class="toolbar-actions">
        <q-btn
          v-if="recordTab === 'today'"
          unelevated
          no-caps
          color="primary"
          icon="content_copy"
          label="複製全班通知"
          class="toolbar-btn-primary"
          :disable="!todayStudentCount"
          @click="copyAllNotification"
        />
        <q-btn
          v-if="recordTab === 'today'"
          unelevated
          no-caps
          icon="file_download"
          label="匯出"
          class="toolbar-btn-secondary"
          :disable="!todayRecords.length"
          @click="exportTodayExcel"
        >
          <q-tooltip>匯出今日點餐為 Excel</q-tooltip>
        </q-btn>
        <q-btn
          v-else
          unelevated
          no-caps
          icon="file_download"
          label="匯出"
          class="toolbar-btn-secondary"
          :disable="!historyRecords.length"
          @click="exportHistoryExcel"
        >
          <q-tooltip>匯出篩選結果為 Excel</q-tooltip>
        </q-btn>
      </div>
    </div>

    <!-- ══ 第二列：分頁 Tab ══ -->
    <q-tabs
      v-model="recordTab"
      dense
      align="left"
      active-color="primary"
      indicator-color="primary"
      narrow-indicator
      class="page-tabs q-mb-md"
    >
      <q-tab name="today" no-caps>
        <div class="row items-center no-wrap q-gutter-xs">
          <q-icon name="today" size="17px" />
          <span>今日</span>
          <q-badge
            :color="recordTab === 'today' ? 'primary' : 'grey-5'"
            text-color="white"
            rounded
            style="font-size: 11px"
          >
            {{ todayRecords.length }}
          </q-badge>
        </div>
      </q-tab>
      <q-tab name="history" no-caps>
        <div class="row items-center no-wrap q-gutter-xs">
          <q-icon name="history" size="17px" />
          <span>歷史</span>
          <q-badge
            v-if="historyLoaded"
            :color="recordTab === 'history' ? 'primary' : 'grey-5'"
            text-color="white"
            rounded
            style="font-size: 11px"
          >
            {{ historyRecords.length }}
          </q-badge>
        </div>
      </q-tab>
    </q-tabs>

    <q-tab-panels v-model="recordTab" animated class="bg-transparent">

      <!-- ══════ 今日 tab ══════ -->
      <q-tab-panel name="today" class="q-pa-none">
        <div v-if="todayRecords.length" class="expansion-list-wrap">
          <q-list separator>
            <q-expansion-item
              v-for="record in todayRecords"
              :key="record.key"
              expand-separator
            >
              <template #header>
                <q-item-section>
                  <q-item-label class="row items-center q-gutter-xs">
                    <span class="text-weight-bold">{{ record.displayName }}</span>
                    <span v-if="record.isStaff" class="staff-pill">老師</span>
                    <span v-else class="grade-tag">{{ record.grade }}年級</span>
                  </q-item-label>
                  <q-item-label caption class="q-mt-xs">
                    {{ record.orders.length }} 筆訂單 · {{ record.orders.map(o => o.restaurantName).join('、') }}
                  </q-item-label>
                </q-item-section>
                <q-item-section side>
                  <div class="row items-center no-wrap q-gutter-xs">
                    <span class="text-subtitle2 text-primary text-weight-bold">${{ record.totalAmount }}</span>
                    <q-btn
                      v-if="!record.isStaff"
                      flat
                      round
                      dense
                      size="sm"
                      icon="content_copy"
                      class="row-icon-btn"
                      @click.stop="copyOneStudentNotification(record)"
                    >
                      <q-tooltip>複製此學生通知</q-tooltip>
                    </q-btn>
                  </div>
                </q-item-section>
              </template>

              <div class="expansion-detail-body">
                <div v-for="order in record.orders" :key="order.id" class="order-detail-block">
                  <div class="row items-center q-mb-xs">
                    <q-icon name="restaurant" color="primary" size="16px" class="q-mr-xs" />
                    <span class="text-weight-bold text-body2">{{ order.restaurantName }}</span>
                    <span class="text-caption text-grey-6 q-ml-xs">${{ order.total }}</span>
                    <q-space />
                    <q-btn
                      flat
                      dense
                      round
                      size="xs"
                      icon="delete_outline"
                      class="row-icon-btn row-icon-btn--danger"
                      @click="confirmDeleteOrder(order)"
                    >
                      <q-tooltip>刪除此餐廳訂單</q-tooltip>
                    </q-btn>
                  </div>
                  <div
                    v-for="item in order.items"
                    :key="item.itemId"
                    class="row items-center q-pl-md q-py-xs"
                  >
                    <span class="item-dot q-mr-sm" />
                    <span class="col text-body2">
                      {{ item.menuItemName }}
                      <span v-if="item.qty > 1" class="text-primary text-weight-bold"> ×{{ item.qty }}</span>
                    </span>
                    <span class="text-primary text-weight-bold q-mr-xs">${{ item.price * (item.qty || 1) }}</span>
                    <q-btn
                      flat
                      round
                      dense
                      size="xs"
                      icon="close"
                      class="row-icon-btn row-icon-btn--danger"
                      @click="confirmDeleteItem(order, item)"
                    >
                      <q-tooltip>刪除此餐點</q-tooltip>
                    </q-btn>
                  </div>
                </div>
              </div>
            </q-expansion-item>
          </q-list>
        </div>

        <div v-else-if="!loading" class="empty-state-box">
          <q-icon name="restaurant_menu" size="52px" class="q-mb-sm text-grey-5" />
          <div class="text-subtitle1 text-grey-7">今日尚無點餐記錄</div>
        </div>
      </q-tab-panel>

      <!-- ══════ 歷史 tab ══════ -->
      <q-tab-panel name="history" class="q-pa-none">
        <!-- 精簡膠囊篩選列 -->
        <div class="page-filterbar q-mb-sm">
          <div class="filter-controls">
            <!-- 搜尋姓名 -->
            <div class="filter-search-box" :class="{ 'is-filled': !!orderSearch }">
              <q-icon name="search" size="16px" class="filter-search-icon" />
              <input
                v-model="orderSearch"
                type="text"
                placeholder="搜尋姓名..."
                class="filter-search-input"
              />
              <q-icon
                v-if="orderSearch"
                name="close"
                size="14px"
                class="filter-clear-icon"
                @click="orderSearch = ''"
              />
            </div>

            <!-- 身分 / 年級膠囊 -->
            <button
              type="button"
              class="filter-pill"
              :class="{ 'is-active': orderGrade !== null }"
            >
              <q-icon name="school" size="14px" class="filter-pill-icon" />
              <span>{{ currentGradeLabel }}</span>
              <q-icon
                v-if="orderGrade !== null"
                name="close"
                size="13px"
                class="filter-pill-clear"
                @click.stop="orderGrade = null"
              />
              <q-icon v-else name="expand_more" size="15px" class="filter-pill-arrow" />
              <q-menu auto-close>
                <q-list dense style="min-width: 130px">
                  <q-item
                    v-for="opt in gradeFilterOptions"
                    :key="String(opt.value)"
                    clickable
                    :active="orderGrade === opt.value"
                    @click="orderGrade = opt.value"
                  >
                    <q-item-section>{{ opt.label }}</q-item-section>
                  </q-item>
                </q-list>
              </q-menu>
            </button>

            <!-- 日期從 -->
            <div class="filter-date-box" :class="{ 'is-filled': !!orderDateFrom }">
              <span class="filter-date-label">從</span>
              <input v-model="orderDateFrom" type="date" class="filter-date-input" />
              <q-icon
                v-if="orderDateFrom"
                name="close"
                size="13px"
                class="filter-clear-icon"
                @click="orderDateFrom = ''"
              />
            </div>

            <!-- 日期至 -->
            <div class="filter-date-box" :class="{ 'is-filled': !!orderDateTo }">
              <span class="filter-date-label">至</span>
              <input v-model="orderDateTo" type="date" class="filter-date-input" />
              <q-icon
                v-if="orderDateTo"
                name="close"
                size="13px"
                class="filter-clear-icon"
                @click="orderDateTo = ''"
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
                    :active="orderSort === opt.value"
                    @click="orderSort = opt.value"
                  >
                    <q-item-section>{{ opt.label }}</q-item-section>
                  </q-item>
                </q-list>
              </q-menu>
            </button>

            <!-- 一鍵清除 -->
            <button
              v-if="hasHistoryFilter"
              type="button"
              class="filter-reset-btn"
              @click="resetHistoryFilters"
            >
              清除篩選
            </button>
          </div>

          <span class="filter-count">{{ historyRecords.length }} 筆</span>
        </div>

        <div v-if="historyRecords.length" class="expansion-list-wrap">
          <q-list separator>
            <q-expansion-item
              v-for="record in pagedHistoryRecords"
              :key="record.key"
              expand-separator
            >
              <template #header>
                <q-item-section>
                  <q-item-label class="row items-center q-gutter-xs">
                    <span class="text-weight-bold">{{ record.displayName }}</span>
                    <span v-if="record.isStaff" class="staff-pill">老師</span>
                    <span v-else class="grade-tag">{{ record.grade }}年級</span>
                  </q-item-label>
                  <q-item-label caption class="q-mt-xs">
                    {{ record.date }} · {{ record.orders.map(o => o.restaurantName).join('、') }}
                  </q-item-label>
                </q-item-section>
                <q-item-section side>
                  <span class="text-subtitle2 text-primary text-weight-bold">${{ record.totalAmount }}</span>
                </q-item-section>
              </template>

              <div class="expansion-detail-body">
                <div v-for="order in record.orders" :key="order.id" class="order-detail-block">
                  <div class="row items-center q-mb-xs">
                    <q-icon name="restaurant" color="primary" size="16px" class="q-mr-xs" />
                    <span class="text-weight-bold text-body2">{{ order.restaurantName }}</span>
                    <span class="text-caption text-grey-6 q-ml-xs">${{ order.total }}</span>
                    <q-space />
                    <q-btn
                      flat
                      dense
                      round
                      size="xs"
                      icon="delete_outline"
                      class="row-icon-btn row-icon-btn--danger"
                      @click="confirmDeleteOrder(order)"
                    >
                      <q-tooltip>刪除此餐廳訂單</q-tooltip>
                    </q-btn>
                  </div>
                  <div
                    v-for="item in order.items"
                    :key="item.itemId"
                    class="row items-center q-pl-md q-py-xs"
                  >
                    <span class="item-dot q-mr-sm" />
                    <span class="col text-body2">
                      {{ item.menuItemName }}
                      <span v-if="item.qty > 1" class="text-primary text-weight-bold"> ×{{ item.qty }}</span>
                    </span>
                    <span class="text-primary text-weight-bold q-mr-xs">${{ item.price * (item.qty || 1) }}</span>
                    <q-btn
                      flat
                      round
                      dense
                      size="xs"
                      icon="close"
                      class="row-icon-btn row-icon-btn--danger"
                      @click="confirmDeleteItem(order, item)"
                    >
                      <q-tooltip>刪除此餐點</q-tooltip>
                    </q-btn>
                  </div>
                </div>
              </div>
            </q-expansion-item>
          </q-list>
        </div>

        <div v-if="historyRecords.length" class="row items-center justify-end q-gutter-sm q-mt-md">
          <q-pagination
            v-if="historyPageSize !== 0 && historyRecords.length > historyPageSize"
            v-model="historyPage"
            :max="historyMaxPage"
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
                  :active="historyPageSize === opt.value"
                  @click="historyPageSize = opt.value"
                >
                  <q-item-section>{{ opt.label }}</q-item-section>
                </q-item>
              </q-list>
            </q-menu>
          </button>
        </div>

        <div v-if="!historyRecords.length" class="empty-state-box">
          <q-icon name="event_note" size="52px" class="q-mb-sm text-grey-5" />
          <div class="text-subtitle1 text-grey-7">
            {{ historyLoaded ? '無符合篩選條件的記錄' : '尚無點餐記錄' }}
          </div>
        </div>
      </q-tab-panel>

    </q-tab-panels>

  </q-page>
</template>

<script setup>
import { ref, computed, onMounted, watch } from 'vue'
import { useQuasar } from 'quasar'
import * as XLSX from 'xlsx'
import { mealService } from '../services/mealService'
import { orderService } from '../services/orderService'
import { studentService } from '../services/studentService'
import { parentService } from '../services/parentService'
import { localDate } from '../lib/datetime'
import { buildExpenseMessage } from '../lib/messageBuilder'
import { roundMoney, toPosInt } from '../lib/money'

const $q = useQuasar()
const loading = ref(true)

const gradeFilterOptions = [
  { label: '全部', value: null },
  { label: '老師 / 員工', value: 'staff' },
  ...[1, 2, 3, 4, 5, 6, 7, 8, 9].map(n => ({ label: `${n}年級`, value: n }))
]

const weekdayNames = ['週日', '週一', '週二', '週三', '週四', '週五', '週六']
const todayStr = localDate()
const todayWeekday = weekdayNames[new Date(todayStr + 'T00:00:00').getDay()]

// ── 點餐記錄 ──
const todayOrders      = ref([])
const historyOrders    = ref([])
const historyLoaded    = ref(false)
const balances         = ref({})   // { parentId: balance }
const allStudents      = ref([])
const allParents       = ref([])
const allTransactions  = ref([])
const recordTab        = ref('today')

// studentId → parentId 對照表
const studentParentMap = computed(() => {
  const map = {}
  for (const s of allStudents.value) map[s.id] = s.parentId
  return map
})

// parentId → parentName 對照表
const parentNameMap = computed(() => {
  const map = {}
  for (const p of allParents.value) map[p.id] = p.name
  return map
})

function parentIdOf(studentId) {
  return studentParentMap.value[studentId] || null
}

function recordParentId(record) {
  return record.parentId || parentIdOf(record.studentId)
}

function groupByPerson(orderList) {
  const map = new Map()
  for (const order of orderList) {
    const isStaff = order.isStaff
    const personKey = isStaff
      ? `staff_${order.staffId || order.staffName}`
      : `student_${order.studentId || order.studentName}`
    const key = `${order.date}_${personKey}`
    if (!map.has(key)) {
      map.set(key, {
        key,
        date: order.date,
        isStaff,
        studentId: order.studentId,
        parentId: order.parentId || parentIdOf(order.studentId),
        staffId: order.staffId,
        displayName: isStaff ? order.staffName : order.studentName,
        grade: order.grade,
        orders: [],
        totalAmount: 0
      })
    }
    const rec = map.get(key)
    if (!rec.parentId && order.parentId) rec.parentId = order.parentId
    rec.orders.push(order)
    rec.totalAmount = roundMoney(rec.totalAmount + Number(order.total || 0))
  }
  return [...map.values()]
}

const todayRecords = computed(() => {
  const recs = groupByPerson(todayOrders.value)
  return recs.sort((a, b) => {
    if (a.isStaff !== b.isStaff) return a.isStaff ? 1 : -1
    if (!a.isStaff && a.grade !== b.grade) return a.grade - b.grade
    return a.displayName.localeCompare(b.displayName, 'zh-TW')
  })
})

const todayStudentCount = computed(() => todayRecords.value.filter(r => !r.isStaff).length)
const todayStaffCount = computed(() => todayRecords.value.filter(r => r.isStaff).length)
const todayPeopleText = computed(() => {
  const parts = []
  if (todayStudentCount.value) parts.push(`${todayStudentCount.value} 位學生`)
  if (todayStaffCount.value) parts.push(`${todayStaffCount.value} 位老師`)
  return parts.length ? parts.join('・') : '0 位學生'
})
const todayTotal = computed(() => roundMoney(todayRecords.value.reduce((s, r) => s + r.totalAmount, 0)))

const orderSearch   = ref('')
const orderGrade    = ref(null)
const orderDateFrom = ref('')
const orderDateTo   = ref('')
const orderSort     = ref('date_desc')

const historyPage     = ref(1)
const historyPageSize = ref(20)
const pageSizeOptions = [
  { label: '20 筆/頁', value: 20 },
  { label: '50 筆/頁', value: 50 },
  { label: '100 筆/頁', value: 100 },
  { label: '全部', value: 0 },
]

const sortOptions = [
  { label: '日期（新→舊）', value: 'date_desc' },
  { label: '日期（舊→新）', value: 'date_asc' },
  { label: '姓名',           value: 'name' },
  { label: '年級',           value: 'grade' },
  { label: '金額（高→低）',  value: 'total_desc' }
]

const currentGradeLabel = computed(() => {
  if (orderGrade.value === null) return '身分 / 年級'
  return gradeFilterOptions.find(o => o.value === orderGrade.value)?.label || '身分 / 年級'
})
const currentSortLabel = computed(() =>
  sortOptions.find(o => o.value === orderSort.value)?.label || '排序'
)
const currentPageSizeLabel = computed(() =>
  pageSizeOptions.find(o => o.value === historyPageSize.value)?.label || '20 筆/頁'
)
const hasHistoryFilter = computed(() =>
  Boolean(orderSearch.value?.trim() || orderGrade.value !== null || orderDateFrom.value || orderDateTo.value)
)
function resetHistoryFilters() {
  orderSearch.value = ''
  orderGrade.value = null
  orderDateFrom.value = ''
  orderDateTo.value = ''
}

const historyRecords = computed(() => {
  let recs = groupByPerson(historyOrders.value)
  const q = orderSearch.value?.trim().toLowerCase()
  if (q) recs = recs.filter(r => r.displayName.toLowerCase().includes(q))
  if (orderGrade.value === 'staff') recs = recs.filter(r => r.isStaff)
  else if (orderGrade.value !== null) recs = recs.filter(r => !r.isStaff && r.grade === orderGrade.value)
  if (orderDateFrom.value) recs = recs.filter(r => r.date >= orderDateFrom.value)
  if (orderDateTo.value)   recs = recs.filter(r => r.date <= orderDateTo.value)
  const sorters = {
    date_desc:  (a, b) => b.date.localeCompare(a.date)  || a.displayName.localeCompare(b.displayName, 'zh-TW'),
    date_asc:   (a, b) => a.date.localeCompare(b.date)  || a.displayName.localeCompare(b.displayName, 'zh-TW'),
    name:       (a, b) => a.displayName.localeCompare(b.displayName, 'zh-TW') || b.date.localeCompare(a.date),
    grade:      (a, b) => (a.isStaff ? 99 : a.grade) - (b.isStaff ? 99 : b.grade) || b.date.localeCompare(a.date),
    total_desc: (a, b) => b.totalAmount - a.totalAmount
  }
  return [...recs].sort(sorters[orderSort.value])
})

const historyMaxPage = computed(() => historyPageSize.value === 0 ? 1 : Math.ceil(historyRecords.value.length / historyPageSize.value))
const pagedHistoryRecords = computed(() => {
  if (historyPageSize.value === 0) return historyRecords.value
  const start = (historyPage.value - 1) * historyPageSize.value
  return historyRecords.value.slice(start, start + historyPageSize.value)
})

async function loadHistory() {
  if (historyLoaded.value) return
  const all = await orderService.getAll()
  historyOrders.value = all.filter(o => o.date !== todayStr)
  historyLoaded.value = true
}

watch(recordTab, tab => { if (tab === 'history') loadHistory() })
watch([orderSearch, orderGrade, orderDateFrom, orderDateTo, orderSort, historyPageSize], () => { historyPage.value = 1 })

onMounted(async () => {
  try {
    ;[todayOrders.value, balances.value, allStudents.value, allParents.value, allTransactions.value] = await Promise.all([
      orderService.getToday(),
      mealService.getAllBalances(),
      studentService.getAll(),
      parentService.getAll(),
      mealService.getAllTransactions()
    ])
  } finally {
    loading.value = false
  }
})

async function refreshOrders() {
  ;[todayOrders.value, balances.value, allTransactions.value] = await Promise.all([
    orderService.getToday(),
    mealService.getAllBalances(),
    mealService.getAllTransactions()
  ])
  if (historyLoaded.value) {
    const all = await orderService.getAll()
    historyOrders.value = all.filter(o => o.date !== todayStr)
  }
}

// ── 刪除訂單（防連點與重複退款）──
const deletingOrder = ref(false)

function confirmDeleteOrder(order) {
  if (deletingOrder.value) return
  const personName = order.isStaff ? order.staffName : order.studentName
  const orderTotal = roundMoney(order.total)
  $q.dialog({
    title: '刪除訂單',
    message: order.isStaff
      ? `刪除 ${personName}「${order.restaurantName}」的訂單（$${orderTotal}）？`
      : `刪除 ${personName}「${order.restaurantName}」的訂單，並退款 $${orderTotal}？`,
    cancel: { flat: true, label: '取消' },
    ok: { color: 'negative', label: order.isStaff ? '刪除' : '刪除並退款' },
    persistent: true
  }).onOk(async () => {
    if (deletingOrder.value) return
    deletingOrder.value = true
    try {
      const deleted = await orderService.deleteOrder(order.id)
      if (!deleted) {
        await refreshOrders()
        $q.notify({ message: '此訂單已被刪除，未重複退款', color: 'warning', icon: 'info' })
        return
      }
      const actualRefund = roundMoney(deleted.total ?? orderTotal)
      if (!order.isStaff) {
        const pid = order.parentId || parentIdOf(order.studentId)
        if (pid) {
          await mealService.topup(pid, actualRefund, `退款：${order.restaurantName} ${order.date}`)
        }
      }
      await refreshOrders()
      $q.notify({
        message: order.isStaff
          ? `已刪除 ${personName} 的訂單`
          : `已退款 $${actualRefund} 給 ${personName}`,
        color: 'positive',
        icon: order.isStaff ? 'delete' : 'savings'
      })
    } catch (err) {
      $q.notify({ message: `刪除失敗：${err?.message || err}`, color: 'negative', icon: 'error' })
    } finally {
      deletingOrder.value = false
    }
  })
}

function confirmDeleteItem(order, item) {
  if (deletingOrder.value) return
  const qty = toPosInt(item.qty, 1)
  const refund = roundMoney(roundMoney(item.price) * qty)
  $q.dialog({
    title: '刪除餐點',
    message: order.isStaff
      ? `刪除「${item.menuItemName}」（$${refund}）？`
      : `刪除「${item.menuItemName}」並退款 $${refund}？`,
    cancel: { flat: true, label: '取消' },
    ok: { color: 'negative', label: order.isStaff ? '刪除' : '刪除並退款' },
    persistent: true
  }).onOk(async () => {
    if (deletingOrder.value) return
    deletingOrder.value = true
    try {
      const deleted = await orderService.deleteOrderItem(order.id, item.itemId)
      if (!deleted) {
        await refreshOrders()
        $q.notify({ message: '此餐點已被刪除，未重複退款', color: 'warning', icon: 'info' })
        return
      }
      const actualRefund = roundMoney(roundMoney(deleted.price) * toPosInt(deleted.qty, 1))
      if (!order.isStaff) {
        const pid = order.parentId || parentIdOf(order.studentId)
        if (pid) {
          await mealService.topup(pid, actualRefund, `退款：${order.restaurantName} - ${item.menuItemName}${qty > 1 ? '×' + qty : ''}`)
        }
      }
      await refreshOrders()
      $q.notify({
        message: order.isStaff
          ? `已刪除「${item.menuItemName}${qty > 1 ? '×' + qty : ''}」`
          : `已退款 $${actualRefund}（${item.menuItemName}${qty > 1 ? '×' + qty : ''}）`,
        color: 'positive',
        icon: order.isStaff ? 'delete' : 'savings'
      })
    } catch (err) {
      $q.notify({ message: `刪除失敗：${err?.message || err}`, color: 'negative', icon: 'error' })
    } finally {
      deletingOrder.value = false
    }
  })
}

// 今日儲值，依 parentId 分組
const todayTopupsByParent = computed(() => {
  const map = {}
  for (const tx of allTransactions.value) {
    if (tx.type !== 'topup') continue
    const txDate = (tx.date || tx.datetime || '').slice(0, 10)
    if (txDate !== todayStr) continue
    if (!map[tx.parentId]) map[tx.parentId] = []
    map[tx.parentId].push({ amount: tx.amount, note: tx.note || '' })
  }
  return map
})

// 今日現金退費，依 parentId 分組
const todayRefundsByParent = computed(() => {
  const map = {}
  for (const tx of allTransactions.value) {
    if (tx.type !== 'refund') continue
    const txDate = (tx.date || tx.datetime || '').slice(0, 10)
    if (txDate !== todayStr) continue
    if (!map[tx.parentId]) map[tx.parentId] = []
    map[tx.parentId].push({ amount: tx.amount, note: tx.note || '' })
  }
  return map
})

// ── 通知文字（以家長為單位，含當日所有孩子訂單 + 今日儲值 + 退費）──
function buildParentDayNotification(record) {
  const parentId = recordParentId(record)
  const familyRecords = parentId
    ? todayRecords.value.filter(r => !r.isStaff && recordParentId(r) === parentId)
    : [record]
  const kids = familyRecords.map(rec => ({ name: rec.displayName, total: rec.totalAmount, orders: rec.orders }))
  const topups = parentId ? (todayTopupsByParent.value[parentId] || []) : []
  const refunds = parentId ? (todayRefundsByParent.value[parentId] || []) : []
  return buildExpenseMessage({
    parentName: parentId ? (parentNameMap.value[parentId] ?? '') : '',
    date: record.date,
    kids,
    balance: parentId ? (balances.value[parentId] ?? 0) : 0,
    topups,
    refunds
  })
}

async function copyOneStudentNotification(record) {
  try {
    await navigator.clipboard.writeText(buildParentDayNotification(record))
    $q.notify({ message: `${record.displayName} 通知已複製！`, color: 'positive', icon: 'content_copy' })
  } catch {
    $q.notify({ message: '複製失敗', color: 'warning' })
  }
}

async function copyAllNotification() {
  const studentRecords = todayRecords.value.filter(r => !r.isStaff)
  const studentTotal = roundMoney(studentRecords.reduce((s, r) => s + r.totalAmount, 0))
  const divider = '─'.repeat(22)
  const lines = [`📢 今日點餐通知 ${todayStr}（${todayWeekday}）`, divider]

  const seenKeys = new Set()
  for (const record of studentRecords) {
    const pid = recordParentId(record)
    const groupKey = pid || `student_${record.studentId || record.displayName}`
    if (seenKeys.has(groupKey)) continue
    seenKeys.add(groupKey)

    const familyRecords = pid
      ? studentRecords.filter(r => recordParentId(r) === pid)
      : [record]
    const balance = pid ? (balances.value[pid] ?? 0) : 0
    const warning = balance < 100 ? ' ⚠️' : ''
    const familyTotal = roundMoney(familyRecords.reduce((s, r) => s + r.totalAmount, 0))

    if (familyRecords.length === 1) {
      const rec = familyRecords[0]
      const allItems = rec.orders.flatMap(o =>
        o.items.map(i => i.qty > 1 ? `${i.menuItemName}×${i.qty}` : i.menuItemName)
      ).join('、')
      lines.push(`${rec.displayName}：${allItems} $${familyTotal}｜餘額 $${balance}${warning}`)
    } else {
      for (const rec of familyRecords) {
        const allItems = rec.orders.flatMap(o =>
          o.items.map(i => i.qty > 1 ? `${i.menuItemName}×${i.qty}` : i.menuItemName)
        ).join('、')
        lines.push(`${rec.displayName}：${allItems} $${rec.totalAmount}`)
      }
      lines.push(`  家長共 $${familyTotal}｜餘額 $${balance}${warning}`)
    }
  }

  lines.push(divider)
  lines.push(`共 ${studentRecords.length} 位・總計 $${studentTotal}`)
  try {
    await navigator.clipboard.writeText(lines.join('\n'))
    $q.notify({ message: '全班通知已複製！', color: 'positive', icon: 'content_copy' })
  } catch {
    $q.notify({ message: '複製失敗', color: 'warning' })
  }
}

// ── Excel 匯出 ──
function flattenRecord(record) {
  return record.orders.flatMap(o =>
    o.items.map(i => ({
      '日期': record.date,
      '姓名': record.displayName,
      '身分/年級': record.isStaff ? '老師' : `${record.grade}年級`,
      '餐廳': o.restaurantName,
      '餐點': i.menuItemName,
      '數量': toPosInt(i.qty, 1),
      '單價': roundMoney(i.price),
      '小計': roundMoney(roundMoney(i.price) * toPosInt(i.qty, 1))
    }))
  )
}

function exportTodayExcel() {
  const data = todayRecords.value.flatMap(flattenRecord)
  writeExcel(data, [12, 8, 7, 12, 15, 5, 7, 8], '今日點餐', `今日點餐_${todayStr}.xlsx`)
}

function exportHistoryExcel() {
  const data = historyRecords.value.flatMap(flattenRecord)
  writeExcel(data, [12, 8, 7, 12, 15, 5, 7, 8], '點餐記錄', `點餐記錄_${today()}.xlsx`)
}


function writeExcel(data, colWidths, sheetName, fileName) {
  const ws = XLSX.utils.json_to_sheet(data)
  ws['!cols'] = colWidths.map(w => ({ wch: w }))
  const wb = XLSX.utils.book_new()
  XLSX.utils.book_append_sheet(wb, ws, sheetName)
  XLSX.writeFile(wb, fileName)
}

function today() { return localDate() }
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
.toolbar-btn-primary {
  height: 34px;
  min-height: 34px;
  padding: 0 14px;
  border-radius: 8px;
  font-size: 13px;
  font-weight: 600;
}
.toolbar-btn-secondary :deep(.q-icon),
.toolbar-btn-primary :deep(.q-icon) {
  font-size: 16px;
  margin-right: 4px;
}
.page-tabs {
  border-bottom: 1px solid #e6e8ec;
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
  width: 190px;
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

/* ── 展開列表與明細 ── */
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
.order-detail-block {
  background-color: #ffffff;
  border: 1px solid #eaedf2;
  border-radius: 8px;
  padding: 8px 12px;
}
.item-dot {
  width: 6px;
  height: 6px;
  border-radius: 50%;
  background-color: #c5cbd4;
  flex-shrink: 0;
}
.grade-tag {
  display: inline-flex;
  align-items: center;
  padding: 1px 7px;
  border-radius: 6px;
  font-size: 11.5px;
  font-weight: 600;
  background-color: #f0f2f5;
  color: #4b525e;
}
.staff-pill {
  display: inline-flex;
  align-items: center;
  padding: 1px 7px;
  border-radius: 6px;
  font-size: 11.5px;
  font-weight: 600;
  background-color: #e0f2f1;
  color: #00695c;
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
</style>

<style>
/* ── 餐費記錄暗黑模式 ── */
body.body--dark .expansion-list-wrap {
  background-color: #242526;
  border-color: #3a3b3c;
}
body.body--dark .expansion-detail-body {
  background-color: #1c1d1f;
}
body.body--dark .order-detail-block {
  background-color: #242526;
  border-color: #3a3b3c;
}
body.body--dark .staff-pill {
  background-color: rgba(38, 166, 154, 0.2);
  color: #80cbc4;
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
