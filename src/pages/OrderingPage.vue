<template>
  <q-page padding>
    <q-inner-loading :showing="loading" label="載入中..." />

    <!-- ══ 第一列：柔和工具列卡片（日期膠囊 + 餐廳選擇 + 操作鈕）══ -->
    <div class="page-toolbar q-mb-md">
      <div class="toolbar-left">
        <!-- 日期膠囊（前一天／點日期開月曆／後一天） -->
        <div class="date-pill">
          <q-btn flat round dense size="sm" icon="chevron_left" class="pill-nav-btn" @click="shiftDate(-1)" />
          <div class="date-trigger">
            <span class="date-main">{{ orderDate }}</span>
            <span v-if="weekdayText" class="date-weekday">{{ weekdayText }}</span>
            <q-popup-proxy cover transition-show="scale" transition-hide="scale">
              <q-date
                v-model="orderDate"
                mask="YYYY-MM-DD"
                @update:model-value="onDateChange"
              >
                <div class="row items-center justify-end">
                  <q-btn v-close-popup label="關閉" color="primary" flat />
                </div>
              </q-date>
            </q-popup-proxy>
          </div>
          <q-btn flat round dense size="sm" icon="chevron_right" class="pill-nav-btn" @click="shiftDate(1)" />
        </div>

        <q-btn
          v-if="orderDate !== today"
          flat
          no-caps
          dense
          label="今天"
          class="toolbar-btn-ghost"
          @click="goToToday"
        />

        <!-- 餐廳選擇膠囊 -->
        <button
          type="button"
          class="select-pill"
          :class="{ 'is-active': !!selectedRestaurantId }"
        >
          <q-icon name="restaurant" size="15px" class="select-pill-icon" />
          <span class="ellipsis" style="max-width: 150px">
            {{ selectedRestaurantName || '選擇餐廳' }}
          </span>
          <q-icon name="expand_more" size="16px" class="select-pill-arrow" />
          <q-menu auto-close>
            <q-list dense style="min-width: 180px; max-height: 280px">
              <q-item
                v-for="r in restaurantOptions"
                :key="r.value"
                clickable
                :active="selectedRestaurantId === r.value"
                @click="selectRestaurant(r.value)"
              >
                <q-item-section>{{ r.label }}</q-item-section>
              </q-item>
              <q-item v-if="!restaurantOptions.length">
                <q-item-section class="text-grey">尚無啟用中的餐廳</q-item-section>
              </q-item>
            </q-list>
          </q-menu>
        </button>

        <!-- 預計出現人數狀態膠囊 -->
        <span v-if="orderDate" class="status-pill">
          <span class="status-dot" />
          預計 {{ scheduledCount }} 位上課學生
        </span>
      </div>

      <div class="toolbar-actions">
        <q-btn
          unelevated
          no-caps
          color="primary"
          icon="group"
          label="載入學生"
          class="toolbar-btn-primary"
          :disable="!selectedRestaurantId"
          @click="loadStudents"
        />
        <q-btn
          unelevated
          no-caps
          icon="add"
          label="新增餐點"
          class="toolbar-btn-secondary"
          :disable="!selectedRestaurantId"
          @click="openAddMenuItem"
        />
      </div>
    </div>

    <!-- ══ 點餐名單卡片（或空狀態）══ -->
    <template v-if="studentOrders.length">
      <div class="row items-center justify-between q-mb-sm">
        <span class="text-subtitle2 text-weight-bold text-grey-8">
          點餐名單（{{ studentOrders.length }} 位）
        </span>
        <div class="subbar-meta">
          <span>已選餐 <strong class="text-primary">{{ orderedStudents.length }}</strong> 位</span>
        </div>
      </div>

      <!-- 點餐名單卡片 -->
      <div
        v-for="(order, idx) in studentOrders"
        :key="order.key"
        class="order-card"
      >
        <!-- 卡片標頭 -->
        <div class="order-card-head">
          <span class="order-person-name">{{ order.name }}</span>
          <span v-if="order.isStaff" class="pill-tag pill-tag--staff">老師</span>
          <template v-else>
            <span class="pill-tag pill-tag--grade">{{ order.grade }}年級</span>
            <span v-if="!order.scheduled" class="pill-tag pill-tag--extra">手動加入</span>
          </template>
          <q-space />
          <span v-if="order.items.length" class="order-subtotal">
            <span class="order-subtotal-label">小計</span>
            <strong class="text-primary">${{ getSubtotal(order) }}</strong>
          </span>
          <span v-else class="order-empty-hint">尚未點餐</span>
          <q-btn
            flat
            round
            dense
            size="xs"
            icon="close"
            class="card-close-btn"
            @click="removeStudent(idx)"
          >
            <q-tooltip>移出名單</q-tooltip>
          </q-btn>
        </div>

        <!-- 已選餐點列 -->
        <div v-if="order.items.length" class="order-items-wrap">
          <div
            v-for="(item, itemIdx) in order.items"
            :key="item.itemId"
            class="order-item-row"
          >
            <span class="order-item-name ellipsis">{{ item.menuItemName }}</span>

            <!-- 精緻數量步進膠囊 -->
            <div class="qty-stepper">
              <button
                type="button"
                class="qty-btn"
                :disabled="item.qty <= 1"
                @click="item.qty = Math.max(1, item.qty - 1)"
              >
                −
              </button>
              <input
                v-model.number="item.qty"
                type="number"
                min="1"
                class="qty-input"
                @input="e => { const n = parseInt(e.target.value, 10); if (!Number.isNaN(n) && n >= 1) item.qty = n }"
                @blur="() => { if (!item.qty || item.qty < 1) item.qty = 1 }"
              />
              <button
                type="button"
                class="qty-btn"
                @click="item.qty++"
              >
                ＋
              </button>
            </div>

            <span class="order-item-price">${{ item.price * item.qty }}</span>
            <q-btn
              flat
              round
              dense
              size="xs"
              icon="close"
              class="item-remove-btn"
              @click="removeItem(order, itemIdx)"
            />
          </div>
        </div>

        <!-- 加餐點觸發列 -->
        <div class="add-meal-trigger">
          <span>{{ order.items.length ? '＋ 再加一個餐點' : '選擇餐點...' }}</span>
          <q-icon name="expand_more" size="16px" />
          <q-menu auto-close fit>
            <q-list dense style="max-height: 260px">
              <q-item
                v-for="m in menuOptions"
                :key="m.value"
                clickable
                @click="addItemToOrder(order, m.value)"
              >
                <q-item-section>{{ m.name }}</q-item-section>
                <q-item-section side class="text-primary text-weight-bold">
                  ${{ m.price }}
                </q-item-section>
              </q-item>
              <q-item v-if="!menuOptions.length">
                <q-item-section class="text-grey">此餐廳尚無可選餐點</q-item-section>
              </q-item>
            </q-list>
          </q-menu>
        </div>
      </div>
    </template>

    <!-- 空狀態 -->
    <div v-else class="empty-state-box">
      <q-icon name="restaurant_menu" size="52px" class="q-mb-sm text-grey-5" />
      <div class="text-subtitle1 text-grey-7">
        {{ hasLoaded ? '今日無學生點餐，可下方手動加入學生或老師' : '請選擇日期與餐廳後點擊「載入學生」或下方加入老師' }}
      </div>
    </div>

    <!-- ══ 加入其他學生 / 老師（位於點餐總覽正上方）══ -->
    <div v-if="hasLoaded || selectedRestaurantId" class="ordering-subbar q-my-md">
      <div class="subbar-controls">
        <!-- 加入其他學生 -->
        <button
          v-if="hasLoaded"
          type="button"
          class="select-pill select-pill--soft"
        >
          <q-icon name="person_add" size="15px" class="select-pill-icon" />
          <span>加入其他學生</span>
          <q-icon name="expand_more" size="15px" class="select-pill-arrow" />
          <q-menu auto-close>
            <q-list dense style="min-width: 190px; max-height: 280px">
              <q-item
                v-for="opt in extraStudentOptions"
                :key="opt.value"
                clickable
                @click="addExtraStudent(opt.value)"
              >
                <q-item-section>{{ opt.label }}</q-item-section>
              </q-item>
              <q-item v-if="!extraStudentOptions.length">
                <q-item-section class="text-grey">所有學生皆已在名單中</q-item-section>
              </q-item>
            </q-list>
          </q-menu>
        </button>

        <!-- 加入老師／員工 -->
        <button
          v-if="selectedRestaurantId"
          type="button"
          class="select-pill select-pill--soft"
        >
          <q-icon name="badge" size="15px" class="select-pill-icon" />
          <span>加入老師／員工</span>
          <q-icon name="expand_more" size="15px" class="select-pill-arrow" />
          <q-menu auto-close>
            <q-list dense style="min-width: 190px; max-height: 280px">
              <q-item
                v-for="opt in extraStaffOptions"
                :key="opt.value"
                clickable
                @click="addExtraStaff(opt.value)"
              >
                <q-item-section>{{ opt.label }}</q-item-section>
              </q-item>
              <q-item v-if="!extraStaffOptions.length">
                <q-item-section class="text-grey">
                  {{ allStaff.length ? '所有老師／員工皆已在名單中' : '尚無資料，請先至「老師 / 員工」新增' }}
                </q-item-section>
              </q-item>
            </q-list>
          </q-menu>
        </button>
      </div>
    </div>

    <!-- 點餐總覽卡（位於已確認訂單正上方） -->
    <div v-if="studentOrders.length" class="summary-overview-card">
      <div class="summary-sticky-head">
        <div class="row items-center no-wrap q-gutter-xs">
          <q-icon name="receipt_long" size="18px" color="primary" />
          <span class="text-subtitle2 text-weight-bold">點餐總覽</span>
        </div>
        <span class="status-pill status-pill--sm">
          {{ orderedStudents.length }} 人 · {{ totalOrderedItems }} 項
        </span>
      </div>

      <div class="summary-overview-body">
        <template v-if="orderedStudents.length">
          <div v-for="order in orderedStudents" :key="order.key" class="summary-person">
            <div class="row items-center justify-between q-mb-xs">
              <div class="row items-center no-wrap q-gutter-xs">
                <span class="text-weight-bold">{{ order.name }}</span>
                <span v-if="order.isStaff" class="pill-tag pill-tag--staff">老師</span>
              </div>
              <span class="text-primary text-weight-bold">${{ getSubtotal(order) }}</span>
            </div>
            <div
              v-for="item in order.items"
              :key="item.itemId"
              class="row items-center justify-between text-caption text-grey-7 q-pl-xs"
            >
              <span class="ellipsis q-pr-sm">
                · {{ item.menuItemName }}
                <span v-if="item.qty > 1" class="text-primary text-weight-bold"> ×{{ item.qty }}</span>
              </span>
              <span>${{ item.price * item.qty }}</span>
            </div>
          </div>
        </template>
        <div v-else class="text-center text-caption text-grey-5 q-py-md">
          尚未選擇任何餐點
        </div>
      </div>

      <div class="summary-sticky-total">
        <span class="text-body2 text-weight-medium text-grey-7">總計金額</span>
        <span class="text-h5 text-primary text-weight-bold">${{ grandTotal }}</span>
      </div>

      <div class="summary-sticky-action row justify-end">
        <q-btn
          unelevated
          no-caps
          color="primary"
          icon="check_circle"
          label="確認點餐"
          class="toolbar-btn-primary confirm-order-btn"
          :loading="confirming"
          :disable="grandTotal === 0 || confirming"
          @click="confirmOrder"
        >
          <q-tooltip v-if="grandTotal === 0">請先選擇餐點</q-tooltip>
        </q-btn>
      </div>
    </div>

    <!-- ══════ 當日已確認訂單（以 batch 為單位） ══════ -->
    <template v-if="confirmedBatches.length">
      <div class="confirmed-heading">
        <span class="text-subtitle1 text-weight-bold">{{ orderDate }} 已確認訂單</span>
        <span class="status-pill">
          {{ confirmedBatches.length }} 筆 · {{ confirmedPeopleText }} · 共 ${{ confirmedTotal }}
        </span>
      </div>

      <div v-for="batch in confirmedBatches" :key="batch.batchId" class="batch-card q-mb-sm">
        <div class="row items-center q-mb-sm">
          <q-icon name="restaurant" color="primary" size="18px" class="q-mr-xs" />
          <span class="text-subtitle2 text-weight-bold">{{ batch.restaurantName }}</span>
          <span v-if="batch.datetime?.slice(11)" class="status-pill status-pill--sm q-ml-sm">
            下單 {{ batch.datetime.slice(11) }}
          </span>
          <q-space />
          <span class="text-primary text-weight-bold text-subtitle1">${{ batch.batchTotal }}</span>
        </div>

        <div v-for="order in batch.studentOrders" :key="order.id" class="q-pl-xs q-mb-xs">
          <div class="row items-start text-body2">
            <span class="text-weight-medium q-mr-md" style="min-width: 86px">
              {{ order.isStaff ? order.staffName : order.studentName }}
              <span v-if="order.isStaff" class="pill-tag pill-tag--staff q-ml-xs">老師</span>
            </span>
            <div class="col">
              <div v-for="item in order.items" :key="item.itemId" class="row text-grey-7">
                <span class="col">
                  {{ item.menuItemName }}<span v-if="item.qty > 1" class="text-primary"> ×{{ item.qty }}</span>
                </span>
                <span>${{ item.price * item.qty }}</span>
              </div>
            </div>
            <span class="text-primary text-weight-bold q-ml-sm">${{ order.total }}</span>
          </div>
        </div>

        <!-- 品項彙總（方便叫餐・保留拖曳排序） -->
        <div class="summary-box q-mt-sm">
          <div class="summary-header">
            <div class="row items-center text-caption text-weight-bold text-primary">
              <q-icon name="receipt" size="14px" class="q-mr-xs" />
              <span>品項彙總</span>
            </div>
            <q-btn
              v-if="batchSummaryOrder[batch.batchId]"
              flat
              dense
              no-caps
              size="xs"
              color="grey-7"
              label="恢復預設"
              @click="resetSummaryOrder(batch.batchId)"
            />
          </div>

          <div
            :ref="el => setSummaryListRef(batch.batchId, el)"
            :class="['summary-list', { 'summary-list--dragging': dragging?.batchId === batch.batchId }]"
          >
            <TransitionGroup name="summary-move">
              <div
                v-for="(s, sIdx) in batch.itemSummary"
                :key="s.key"
                data-summary-row
                :class="[
                  'summary-row text-body2',
                  {
                    'summary-row--sortable': batch.itemSummary.length > 1,
                    'summary-row--dragging': dragging?.batchId === batch.batchId && dragging?.key === s.key
                  }
                ]"
              >
                <span
                  v-if="batch.itemSummary.length > 1"
                  class="summary-drag-handle"
                  title="按住拖曳排序"
                  @pointerdown="onDragStart($event, batch, s.key)"
                >
                  <q-icon name="drag_indicator" size="16px" />
                </span>

                <span class="summary-count-badge">{{ s.count }} 份</span>

                <div class="summary-name">
                  <span>{{ s.name }}</span>
                  <span v-if="s.qty > 1" class="summary-qty-tag">×{{ s.qty }}</span>
                </div>

                <span class="summary-amount text-grey-7">${{ s.amount }}</span>

                <div v-if="batch.itemSummary.length > 1" class="summary-arrows">
                  <q-btn
                    flat
                    round
                    dense
                    size="xs"
                    icon="keyboard_arrow_up"
                    color="grey-7"
                    class="summary-move-btn"
                    :disable="sIdx === 0"
                    @click="moveSummaryItem(batch, sIdx, sIdx - 1)"
                  />
                  <q-btn
                    flat
                    round
                    dense
                    size="xs"
                    icon="keyboard_arrow_down"
                    color="grey-7"
                    class="summary-move-btn"
                    :disable="sIdx === batch.itemSummary.length - 1"
                    @click="moveSummaryItem(batch, sIdx, sIdx + 1)"
                  />
                </div>
              </div>
            </TransitionGroup>
          </div>

          <div
            :class="[
              'summary-footer text-caption text-grey-7',
              { 'summary-footer--sortable': batch.itemSummary.length > 1 }
            ]"
          >
            <span class="summary-footer-label">
              合計 <strong class="text-grey-9">{{ batch.portions }}</strong> 份
            </span>
            <span class="summary-amount text-weight-bold text-grey-9">${{ batch.batchTotal }}</span>
          </div>
        </div>
      </div>
    </template>

    <!-- ══════ 快速新增餐點 Dialog（統一分區圓角白卡風格）══════ -->
    <q-dialog v-model="showAddMenuItem" persistent>
      <q-card class="modern-dialog-card">
        <q-card-section class="modern-dialog-header">
          <div class="row items-center no-wrap q-gutter-sm">
            <span class="text-subtitle1 text-weight-bold">新增餐點</span>
            <span v-if="selectedRestaurantName" class="dialog-chip">{{ selectedRestaurantName }}</span>
          </div>
          <q-space />
          <q-btn icon="close" flat round dense size="sm" class="text-grey-6" v-close-popup />
        </q-card-section>

        <q-form @submit.prevent="saveNewMenuItem">
          <q-card-section class="modern-dialog-body">
            <div class="modern-dialog-section q-gutter-y-sm">
              <q-input
                v-model="newMenuItem.name"
                label="餐點名稱 *"
                outlined
                dense
                autofocus
                :rules="[v => !!v || '必填']"
              />
              <div class="row q-col-gutter-sm">
                <div class="col-6">
                  <q-input
                    v-model.number="newMenuItem.price"
                    label="價格 *"
                    outlined
                    dense
                    type="number"
                    prefix="$"
                    :rules="[v => v > 0 || '請輸入正確價格']"
                  />
                </div>
                <div class="col-6">
                  <q-input
                    v-model.number="newMenuItem.defaultQty"
                    label="預設數量"
                    outlined
                    dense
                    type="number"
                    min="1"
                    :rules="[v => v >= 1 || '至少為 1']"
                  />
                </div>
              </div>
            </div>
          </q-card-section>

          <q-card-actions align="right" class="modern-dialog-footer">
            <q-btn unelevated no-caps label="取消" class="toolbar-btn-secondary" v-close-popup />
            <q-btn
              type="submit"
              unelevated
              no-caps
              color="primary"
              icon="add"
              label="新增餐點"
              class="toolbar-btn-primary"
            />
          </q-card-actions>
        </q-form>
      </q-card>
    </q-dialog>
  </q-page>
</template>

<script setup>
import { ref, computed, reactive, onMounted, onBeforeUnmount } from 'vue'
import { useQuasar } from 'quasar'

import { studentService } from '../services/studentService'
import { staffService } from '../services/staffService'
import { restaurantService } from '../services/restaurantService'
import { orderService } from '../services/orderService'
import { mealService } from '../services/mealService'
import { localDate, localDateTime } from '../lib/datetime'

const $q = useQuasar()
const loading = ref(true)

const today = localDate()
const orderDate = ref(today)
const selectedRestaurantId = ref(null)
const studentOrders = ref([])
const allStudents = ref([])
const allStaff = ref([])
const restaurants = ref([])
const menuItems = ref([])
const hasLoaded = ref(false)
const confirmedOrders = ref([])

// ── 品項彙總自訂排序（存 localStorage，以 batchId 為單位，最多保留 50 筆） ──
const SUMMARY_ORDER_KEY = 'ordering_batch_summary_order'
const SUMMARY_ORDER_MAX = 50
function loadSummaryOrder() {
  try {
    return JSON.parse(localStorage.getItem(SUMMARY_ORDER_KEY) || '{}')
  } catch {
    return {}
  }
}
const batchSummaryOrder = reactive(loadSummaryOrder())
function persistSummaryOrder() {
  try {
    const keys = Object.keys(batchSummaryOrder)
    if (keys.length > SUMMARY_ORDER_MAX) {
      for (const oldKey of keys.slice(0, keys.length - SUMMARY_ORDER_MAX)) {
        delete batchSummaryOrder[oldKey]
      }
    }
    localStorage.setItem(SUMMARY_ORDER_KEY, JSON.stringify(batchSummaryOrder))
  } catch {
    // 略過 storage 不可用情境
  }
}

const dragging = ref(null)
const summaryListRefs = new Map()
function setSummaryListRef(batchId, el) {
  if (el) summaryListRefs.set(batchId, el)
  else summaryListRefs.delete(batchId)
}

const weekdayNames = { 0: '週日', 1: '週一', 2: '週二', 3: '週三', 4: '週四', 5: '週五', 6: '週六' }

const currentWeekday = computed(() =>
  orderDate.value ? new Date(orderDate.value + 'T00:00:00').getDay() : null
)
const weekdayText = computed(() => weekdayNames[currentWeekday.value] ?? '')
const scheduledCount = computed(() =>
  allStudents.value.filter(s => s.scheduleDays.includes(currentWeekday.value)).length
)
const restaurantOptions = computed(() =>
  restaurants.value.filter(r => r.active).map(r => ({ label: r.name, value: r.id }))
)
const menuOptions = computed(() =>
  menuItems.value
    .filter(m => m.available)
    .map(m => ({ name: m.name, price: m.price, value: m.id }))
)
const orderedStudents = computed(() => studentOrders.value.filter(o => o.items.length > 0))
const totalOrderedItems = computed(() =>
  orderedStudents.value.reduce((sum, o) => sum + o.items.length, 0)
)
const grandTotal = computed(() => orderedStudents.value.reduce((s, o) => s + getSubtotal(o), 0))
const extraStudentOptions = computed(() => {
  const inList = new Set(studentOrders.value.filter(o => !o.isStaff).map(o => o.studentId))
  return allStudents.value
    .filter(s => !inList.has(s.id))
    .map(s => ({ label: `${s.name}（${s.grade}年級）`, value: s.id }))
})
const extraStaffOptions = computed(() => {
  const inList = new Set(studentOrders.value.filter(o => o.isStaff).map(o => o.staffId))
  return allStaff.value
    .filter(t => !inList.has(t.id))
    .map(t => ({ label: t.notes ? `${t.name}（${t.notes}）` : t.name, value: t.id }))
})

function shiftDate(delta) {
  const base = orderDate.value ? new Date(orderDate.value + 'T00:00:00') : new Date()
  base.setDate(base.getDate() + delta)
  const y = base.getFullYear()
  const m = String(base.getMonth() + 1).padStart(2, '0')
  const d = String(base.getDate()).padStart(2, '0')
  orderDate.value = `${y}-${m}-${d}`
  onDateChange()
}

function goToToday() {
  orderDate.value = today
  onDateChange()
}

function selectRestaurant(id) {
  if (selectedRestaurantId.value === id) return
  selectedRestaurantId.value = id
  onRestaurantChange(id)
}

// ── 已確認訂單：依 batchId 分組 ──
const confirmedBatches = computed(() => {
  const map = new Map()
  for (const order of confirmedOrders.value) {
    const key = order.batchId || order.id
    if (!map.has(key)) {
      map.set(key, {
        batchId: key,
        datetime: order.datetime || order.date,
        restaurantId: order.restaurantId,
        restaurantName: order.restaurantName,
        studentOrders: [],
        batchTotal: 0
      })
    }
    const batch = map.get(key)
    batch.studentOrders.push(order)
    batch.batchTotal += order.total
  }
  const batches = [...map.values()]
  for (const b of batches) {
    const im = new Map()
    for (const order of b.studentOrders) {
      for (const item of order.items) {
        const qty = item.qty || 1
        const k = `${item.menuItemId || item.menuItemName}__${qty}`
        if (!im.has(k)) im.set(k, { key: k, name: item.menuItemName, qty, count: 0, amount: 0 })
        const e = im.get(k)
        e.count += 1
        e.amount += item.price * qty
      }
    }
    const summary = [...im.values()].sort(
      (a, c) =>
        a.name.localeCompare(c.name, 'zh-TW') ||
        a.qty - c.qty ||
        c.count - a.count
    )
    const customOrder = batchSummaryOrder[b.batchId]
    if (customOrder?.length) {
      const orderMap = new Map(customOrder.map((k, idx) => [k, idx]))
      summary.sort((a, c) => {
        const ia = orderMap.has(a.key) ? orderMap.get(a.key) : Number.MAX_SAFE_INTEGER
        const ic = orderMap.has(c.key) ? orderMap.get(c.key) : Number.MAX_SAFE_INTEGER
        return ia - ic
      })
    }
    b.itemSummary = summary
    b.portions = b.itemSummary.reduce((s, i) => s + i.count, 0)
  }
  return batches.sort((a, b) => (a.datetime || '').localeCompare(b.datetime || ''))
})

function moveSummaryItem(batch, fromIdx, toIdx) {
  const list = batch.itemSummary
  if (toIdx < 0 || toIdx >= list.length || fromIdx === toIdx) return
  const keys = list.map(i => i.key)
  const [moved] = keys.splice(fromIdx, 1)
  keys.splice(toIdx, 0, moved)
  delete batchSummaryOrder[batch.batchId]
  batchSummaryOrder[batch.batchId] = keys
  persistSummaryOrder()
}

function resetSummaryOrder(batchId) {
  delete batchSummaryOrder[batchId]
  persistSummaryOrder()
}

function onDragStart(e, batch, itemKey) {
  if (e.pointerType === 'mouse' && e.button !== 0) return
  e.preventDefault()
  dragging.value = { batchId: batch.batchId, key: itemKey }
  document.body.style.userSelect = 'none'
  document.body.style.cursor = 'grabbing'
  window.addEventListener('pointermove', onDragMove)
  window.addEventListener('pointerup', onDragEnd)
  window.addEventListener('pointercancel', onDragEnd)
}

function onDragMove(e) {
  if (!dragging.value) return
  const batch = confirmedBatches.value.find(b => b.batchId === dragging.value.batchId)
  if (!batch) {
    onDragEnd()
    return
  }
  const curIdx = batch.itemSummary.findIndex(i => i.key === dragging.value.key)
  if (curIdx < 0) return

  const container = summaryListRefs.get(batch.batchId)
  if (!container) return
  const rows = container.querySelectorAll('[data-summary-row]')
  if (rows.length !== batch.itemSummary.length) return

  const rects = [...rows].map(r => r.getBoundingClientRect())
  const curHeight = rects[curIdx].height
  let targetIdx = curIdx

  while (targetIdx > 0) {
    const prev = rects[targetIdx - 1]
    const threshold = prev.top + Math.min(prev.height / 2, curHeight)
    if (e.clientY < threshold) targetIdx--
    else break
  }

  if (targetIdx === curIdx) {
    while (targetIdx < rects.length - 1) {
      const next = rects[targetIdx + 1]
      const threshold = next.bottom - Math.min(next.height / 2, curHeight)
      if (e.clientY > threshold) targetIdx++
      else break
    }
  }

  if (targetIdx !== curIdx) {
    moveSummaryItem(batch, curIdx, targetIdx)
  }
}

function onDragEnd() {
  if (!dragging.value) return
  dragging.value = null
  document.body.style.userSelect = ''
  document.body.style.cursor = ''
  window.removeEventListener('pointermove', onDragMove)
  window.removeEventListener('pointerup', onDragEnd)
  window.removeEventListener('pointercancel', onDragEnd)
}

onBeforeUnmount(onDragEnd)

const confirmedTotal = computed(() => confirmedBatches.value.reduce((s, b) => s + b.batchTotal, 0))
const confirmedStudentCount = computed(() =>
  new Set(confirmedOrders.value.filter(o => !o.isStaff).map(o => o.studentId || o.studentName)).size
)
const confirmedStaffCount = computed(() =>
  new Set(confirmedOrders.value.filter(o => o.isStaff).map(o => o.staffId || o.staffName)).size
)
const confirmedPeopleText = computed(() => {
  const parts = []
  if (confirmedStudentCount.value) parts.push(`${confirmedStudentCount.value} 位學生`)
  if (confirmedStaffCount.value) parts.push(`${confirmedStaffCount.value} 位老師`)
  return parts.length ? parts.join('・') : '0 位'
})

function getSubtotal(order) {
  return order.items.reduce((s, i) => s + i.price * (i.qty || 1), 0)
}

function currentDatetime() {
  return localDateTime()
}

function batchUid() {
  return 'b_' + Date.now().toString(36) + Math.random().toString(36).slice(2, 5)
}

function makeOrder(s, scheduled = true) {
  return {
    key: `student_${s.id}`,
    isStaff: false,
    studentId: s.id,
    staffId: null,
    name: s.name,
    grade: s.grade,
    parentId: s.parentId,
    items: [],
    scheduled
  }
}

function makeStaffOrder(t) {
  return {
    key: `staff_${t.id}`,
    isStaff: true,
    studentId: null,
    staffId: t.id,
    name: t.name,
    grade: null,
    parentId: null,
    items: [],
    scheduled: false
  }
}

function addItemToOrder(order, menuItemId) {
  if (!menuItemId) return
  const item = menuItems.value.find(m => m.id === menuItemId)
  if (!item) return
  order.items.push({
    itemId: Date.now().toString(36) + Math.random().toString(36).slice(2, 5),
    menuItemId: item.id,
    menuItemName: item.name,
    price: item.price,
    qty: item.defaultQty || 1
  })
}

function removeItem(order, idx) {
  order.items.splice(idx, 1)
}

async function loadConfirmedOrders() {
  confirmedOrders.value = await orderService.getConfirmedByDate(orderDate.value)
}

onMounted(async () => {
  try {
    ;[allStudents.value, restaurants.value, allStaff.value] = await Promise.all([
      studentService.getAll(),
      restaurantService.getAll(),
      staffService.getAll().catch(() => [])
    ])
    await loadConfirmedOrders()
  } finally {
    loading.value = false
  }
})

async function onRestaurantChange(id) {
  menuItems.value = id ? await restaurantService.getMenuItems(id) : []
  studentOrders.value.forEach(o => {
    o.items = []
  })
}

async function onDateChange() {
  studentOrders.value = []
  hasLoaded.value = false
  await loadConfirmedOrders()
}

async function loadStudents() {
  if (!selectedRestaurantId.value) return
  menuItems.value = await restaurantService.getMenuItems(selectedRestaurantId.value)
  const wd = currentWeekday.value
  const scheduled = allStudents.value.filter(s => s.scheduleDays.includes(wd))
  const existingStaff = studentOrders.value.filter(o => o.isStaff)
  studentOrders.value = [...scheduled.map(s => makeOrder(s, true)), ...existingStaff]
  hasLoaded.value = true
  $q.notify({ message: `已載入 ${scheduled.length} 位學生（${weekdayText.value}）`, color: 'info', icon: 'group' })
}

function addExtraStudent(studentId) {
  if (!studentId) return
  const s = allStudents.value.find(x => x.id === studentId)
  if (s) studentOrders.value.push(makeOrder(s, false))
}

function addExtraStaff(staffId) {
  if (!staffId) return
  const t = allStaff.value.find(x => x.id === staffId)
  if (t) studentOrders.value.push(makeStaffOrder(t))
}

function removeStudent(idx) {
  studentOrders.value.splice(idx, 1)
}

// ── 快速新增餐點 ──
const showAddMenuItem = ref(false)
const newMenuItem = ref({ name: '', price: 0, defaultQty: 1 })

const selectedRestaurantName = computed(() =>
  restaurants.value.find(r => r.id === selectedRestaurantId.value)?.name || ''
)

function openAddMenuItem() {
  newMenuItem.value = { name: '', price: 0, defaultQty: 1 }
  showAddMenuItem.value = true
}

async function saveNewMenuItem() {
  const created = await restaurantService.createMenuItem({
    ...newMenuItem.value,
    restaurantId: selectedRestaurantId.value,
    available: true
  })
  menuItems.value.push(created)
  showAddMenuItem.value = false
  $q.notify({ message: `「${created.name}」已新增，可立即選用`, color: 'positive', icon: 'check' })
}

const confirming = ref(false)

async function confirmOrder() {
  const toOrder = orderedStudents.value
  if (confirming.value || !toOrder.length) return

  confirming.value = true
  try {
    const restaurant = restaurants.value.find(r => r.id === selectedRestaurantId.value)
    const batchId = batchUid()
    const datetime = currentDatetime()

    for (const o of toOrder) {
      const total = getSubtotal(o)
      await orderService.saveOrder({
        batchId,
        date: orderDate.value,
        datetime,
        restaurantId: selectedRestaurantId.value,
        restaurantName: restaurant.name,
        studentId: o.isStaff ? null : o.studentId,
        studentName: o.isStaff ? null : o.name,
        grade: o.isStaff ? null : o.grade,
        parentId: o.isStaff ? null : o.parentId,
        staffId: o.isStaff ? o.staffId : null,
        staffName: o.isStaff ? o.name : null,
        items: o.items
      })
      if (!o.isStaff) {
        const itemsText = o.items
          .map(i => (i.qty > 1 ? `${i.menuItemName}×${i.qty}` : i.menuItemName))
          .join('、')
        await mealService.deduct(
          o.parentId,
          o.studentId,
          total,
          `${restaurant.name} - ${itemsText}`,
          orderDate.value
        )
      }
    }

    $q.notify({
      message: `點餐完成！${toOrder.length} 位・$${grandTotal.value}`,
      color: 'positive',
      icon: 'check_circle',
      timeout: 3000
    })

    studentOrders.value.forEach(o => {
      o.items = []
    })
    await loadConfirmedOrders()
  } catch (err) {
    $q.notify({
      message: `點餐送出失敗：${err?.message || err}`,
      color: 'negative',
      icon: 'error'
    })
  } finally {
    confirming.value = false
  }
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
.date-pill {
  display: inline-flex;
  align-items: center;
  gap: 2px;
  height: 34px;
  padding: 0 4px;
  border-radius: 8px;
  background-color: #ffffff;
  border: 1px solid #dfe3e8;
}
.pill-nav-btn {
  color: #5f6672;
}
.date-trigger {
  display: inline-flex;
  align-items: center;
  gap: 5px;
  padding: 0 8px;
  cursor: pointer;
  user-select: none;
}
.date-main {
  font-size: 13.5px;
  font-weight: 700;
  color: #26292e;
}
.date-weekday {
  font-size: 12px;
  font-weight: 500;
  color: #6b7280;
}
.toolbar-btn-ghost {
  height: 30px;
  min-height: 30px;
  padding: 0 8px;
  border-radius: 6px;
  font-size: 12px;
  font-weight: 600;
  color: var(--q-primary);
}
.select-pill {
  display: inline-flex;
  align-items: center;
  gap: 5px;
  height: 34px;
  padding: 0 10px;
  border-radius: 8px;
  border: 1px solid #dfe3e8;
  background-color: #ffffff;
  color: #3c424d;
  font-size: 13px;
  font-weight: 500;
  cursor: pointer;
  user-select: none;
  transition: border-color 0.15s ease, background-color 0.15s ease, color 0.15s ease;
}
.select-pill:hover {
  border-color: var(--q-primary);
}
.select-pill--soft {
  background-color: #f4f6f8;
  border-color: #e2e5ea;
  color: #4b525e;
}
.select-pill--soft:hover {
  background-color: #eaedf2;
  border-color: #d2d7df;
}
.select-pill.is-active {
  background-color: color-mix(in srgb, var(--q-primary) 10%, white);
  border-color: color-mix(in srgb, var(--q-primary) 42%, white);
  color: var(--q-primary);
  font-weight: 600;
}
.select-pill-icon {
  opacity: 0.85;
}
.select-pill-arrow {
  opacity: 0.65;
  margin-right: -3px;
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
.status-pill--sm {
  height: 22px;
  padding: 0 8px;
  font-size: 11px;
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

/* ── 加入列 ── */
.ordering-subbar {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: space-between;
  gap: 8px 12px;
}
.subbar-controls {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 8px;
}
.subbar-meta {
  display: inline-flex;
  align-items: center;
  gap: 10px;
  font-size: 12.5px;
  color: #6b7280;
}
.meta-strong {
  color: #26292e;
}
.meta-divider {
  width: 1px;
  height: 12px;
  background-color: #dcdfe5;
}

/* ── 點餐名單卡片 ── */
.order-card {
  background-color: #ffffff;
  border: 1px solid #e6e8ec;
  border-radius: 10px;
  padding: 12px 14px;
  margin-bottom: 10px;
}
.order-card-head {
  display: flex;
  align-items: center;
  gap: 7px;
  margin-bottom: 10px;
}
.order-person-name {
  font-size: 14.5px;
  font-weight: 700;
  color: #26292e;
}
.pill-tag {
  display: inline-flex;
  align-items: center;
  padding: 1px 7px;
  border-radius: 999px;
  font-size: 11px;
  font-weight: 600;
}
.pill-tag--grade {
  background-color: #eceff3;
  color: #5f6672;
}
.pill-tag--staff {
  background-color: #e0f2f1;
  color: #00796b;
}
.pill-tag--extra {
  background-color: #fff3e0;
  color: #c75b12;
}
.order-subtotal {
  display: inline-flex;
  align-items: baseline;
  gap: 4px;
  font-size: 14.5px;
}
.order-subtotal-label {
  font-size: 12px;
  color: #8c95a3;
}
.order-empty-hint {
  font-size: 12px;
  color: #9aa2af;
}
.card-close-btn,
.item-remove-btn {
  color: #8c95a3;
}
.card-close-btn:hover,
.item-remove-btn:hover {
  color: #c62828;
}

.order-items-wrap {
  margin-bottom: 8px;
}
.order-item-row {
  display: flex;
  align-items: center;
  gap: 8px;
  padding: 6px 8px;
  border-radius: 7px;
  background-color: #f8f9fb;
  margin-bottom: 6px;
}
.order-item-name {
  flex: 1;
  min-width: 0;
  font-size: 13.5px;
  font-weight: 500;
}
.qty-stepper {
  display: inline-flex;
  align-items: center;
  height: 26px;
  border-radius: 7px;
  border: 1px solid #dfe3e8;
  background-color: #ffffff;
  overflow: hidden;
  flex-shrink: 0;
}
.qty-btn {
  width: 24px;
  height: 24px;
  border: none;
  background: transparent;
  color: #5f6672;
  font-size: 13px;
  font-weight: 700;
  cursor: pointer;
  display: inline-flex;
  align-items: center;
  justify-content: center;
}
.qty-btn:hover:not(:disabled) {
  background-color: #eaedf2;
  color: var(--q-primary);
}
.qty-btn:disabled {
  opacity: 0.35;
  cursor: not-allowed;
}
.qty-input {
  width: 28px;
  height: 24px;
  border: none;
  outline: none;
  background: transparent;
  text-align: center;
  font-size: 12.5px;
  font-weight: 700;
  color: #26292e;
  -moz-appearance: textfield;
}
.qty-input::-webkit-inner-spin-button,
.qty-input::-webkit-outer-spin-button {
  -webkit-appearance: none;
  margin: 0;
}
.order-item-price {
  min-width: 46px;
  text-align: right;
  font-size: 13.5px;
  font-weight: 700;
  color: var(--q-primary);
  font-variant-numeric: tabular-nums;
}

.add-meal-trigger {
  display: flex;
  align-items: center;
  justify-content: space-between;
  height: 34px;
  padding: 0 10px;
  border-radius: 8px;
  border: 1px dashed #d5dae2;
  background-color: #f4f6f8;
  color: #5f6672;
  font-size: 12.5px;
  cursor: pointer;
  user-select: none;
  transition: border-color 0.15s ease, color 0.15s ease;
}
.add-meal-trigger:hover {
  border-color: var(--q-primary);
  color: var(--q-primary);
}

/* ── 點餐總覽卡（單欄位於已確認訂單上方）── */
.summary-overview-card {
  background-color: #ffffff;
  border: 1px solid #e6e8ec;
  border-radius: 10px;
  overflow: hidden;
}
.summary-sticky-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  padding: 11px 14px;
  background-color: #f8f9fb;
  border-bottom: 1px solid #e6e8ec;
}
.summary-overview-body {
  padding: 12px 14px;
}
.summary-person {
  padding-bottom: 8px;
  margin-bottom: 8px;
  border-bottom: 1px dashed #e6e8ec;
}
.summary-person:last-child {
  padding-bottom: 0;
  margin-bottom: 0;
  border-bottom: none;
}
.summary-sticky-total {
  display: flex;
  align-items: baseline;
  justify-content: space-between;
  padding: 10px 14px;
  background-color: #f8f9fb;
  border-top: 1px solid #e6e8ec;
}
.summary-sticky-action {
  padding: 10px 14px;
  border-top: 1px solid #e6e8ec;
}
.confirm-order-btn {
  height: 36px;
  min-height: 36px;
  padding: 0 18px;
  font-size: 14px;
}

.empty-state-box {
  text-align: center;
  padding: 48px 16px;
  border: 1px dashed #dfe3e8;
  border-radius: 10px;
  background-color: #fafbfc;
}

/* ── 已確認訂單區 ── */
.confirmed-heading {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 10px;
  margin-top: 24px;
  margin-bottom: 10px;
  padding-top: 16px;
  border-top: 1px solid #e6e8ec;
}
.batch-card {
  background-color: #ffffff;
  border: 1px solid #e6e8ec;
  border-radius: 10px;
  padding: 12px 14px;
}

/* ── 統一彈窗風格 ── */
.modern-dialog-card {
  width: min(95vw, 440px);
  border-radius: 12px !important;
  overflow: hidden;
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
}
.modern-dialog-section {
  background-color: #ffffff;
  border: 1px solid #e6e8ec;
  border-radius: 10px;
  padding: 14px;
}
.modern-dialog-footer {
  padding: 10px 16px;
  gap: 8px;
  background-color: #ffffff;
  border-top: 1px solid #eaedf2;
}

@media (max-width: 600px) {
  .page-toolbar {
    padding: 8px 10px;
  }
  .toolbar-left,
  .toolbar-actions {
    width: 100%;
  }
  .toolbar-actions {
    justify-content: flex-end;
  }
}

/* ── 原有品項彙總拖曳樣式（完整保留）── */
.summary-box {
  width: 100%;
  background-color: #ffffff;
  border: 1px solid rgba(0, 0, 0, 0.09);
  border-radius: 8px;
  overflow: hidden;
}

.summary-header {
  display: flex;
  align-items: center;
  justify-content: space-between;
  padding: 6px 12px;
  background-color: #f7f8fa;
  border-bottom: 1px solid rgba(0, 0, 0, 0.06);
}

.summary-row {
  display: grid;
  grid-template-columns: 58px minmax(0, 1fr) minmax(52px, auto);
  column-gap: 10px;
  align-items: center;
  padding: 7px 12px;
  background-color: #ffffff;
  transition: background-color 0.12s ease;
}

.summary-row--sortable {
  grid-template-columns: 20px 58px minmax(0, 1fr) minmax(52px, auto) 46px;
}

.summary-row:nth-child(even) {
  background-color: #f4f5f7;
}

.summary-row:hover {
  background-color: color-mix(in srgb, var(--q-primary) 13%, #ffffff);
}

.summary-row.summary-row--dragging {
  background-color: color-mix(in srgb, var(--q-primary) 22%, #ffffff);
  box-shadow: inset 3px 0 0 var(--q-primary), 0 2px 8px rgba(0, 0, 0, 0.12);
  position: relative;
  z-index: 2;
}

.summary-drag-handle {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  width: 20px;
  height: 26px;
  color: #a0a4aa;
  cursor: grab;
  touch-action: none;
  border-radius: 4px;
  transition: color 0.12s ease, background-color 0.12s ease;
}

.summary-drag-handle:hover {
  color: var(--q-primary);
  background-color: rgba(0, 0, 0, 0.05);
}

.summary-drag-handle:active {
  cursor: grabbing;
}

.summary-count-badge {
  display: inline-block;
  width: 100%;
  padding: 2px 6px;
  border-radius: 6px;
  background-color: color-mix(in srgb, var(--q-primary) 12%, transparent);
  color: var(--q-primary);
  font-size: 13px;
  font-weight: 700;
  text-align: center;
  font-variant-numeric: tabular-nums;
  white-space: nowrap;
}

.summary-name {
  display: flex;
  align-items: center;
  flex-wrap: wrap;
  gap: 6px;
  min-width: 0;
  word-break: break-word;
  font-weight: 500;
  line-height: 1.35;
}

.summary-qty-tag {
  font-size: 11px;
  font-weight: 500;
  line-height: 1.2;
  padding: 1px 6px;
  border-radius: 4px;
  background-color: rgba(0, 0, 0, 0.06);
  color: #616161;
  font-variant-numeric: tabular-nums;
}

.summary-amount {
  text-align: right;
  font-variant-numeric: tabular-nums;
  white-space: nowrap;
}

.summary-arrows {
  display: inline-flex;
  align-items: center;
  justify-content: flex-end;
  gap: 2px;
  opacity: 0.5;
  transition: opacity 0.15s ease;
}

.summary-row:hover .summary-arrows,
.summary-row--dragging .summary-arrows {
  opacity: 1;
}

.summary-move-btn {
  width: 22px;
  height: 22px;
  min-width: 22px;
  min-height: 22px;
}

.summary-footer {
  display: grid;
  grid-template-columns: 58px minmax(0, 1fr) minmax(52px, auto);
  column-gap: 10px;
  align-items: center;
  padding: 7px 12px;
  background-color: #f7f8fa;
  border-top: 1px solid rgba(0, 0, 0, 0.07);
}

.summary-footer-label {
  grid-column: 1 / 3;
}

.summary-footer--sortable {
  grid-template-columns: 20px 58px minmax(0, 1fr) minmax(52px, auto) 46px;
}

.summary-footer--sortable .summary-footer-label {
  grid-column: 2 / 4;
}

.summary-move-move {
  transition: transform 0.15s ease;
}

.summary-list--dragging .summary-move-move {
  transition: none !important;
}

@media (max-width: 480px) {
  .summary-header,
  .summary-row,
  .summary-footer {
    padding-left: 8px;
    padding-right: 8px;
    column-gap: 6px;
  }

  .summary-row,
  .summary-footer {
    grid-template-columns: 52px minmax(0, 1fr) minmax(46px, auto);
  }

  .summary-row--sortable,
  .summary-footer--sortable {
    grid-template-columns: 18px 52px minmax(0, 1fr) minmax(46px, auto) 44px;
  }

  .summary-arrows {
    opacity: 0.75;
  }
}
</style>

<style>
/* ── 點餐頁暗黑模式 ── */
body.body--dark .page-toolbar {
  background-color: #242526;
  border-color: #3a3b3c;
}
body.body--dark .date-pill {
  background-color: #1c1d1e;
  border-color: #3a3b3c;
}
body.body--dark .pill-nav-btn {
  color: #b0b3b8;
}
body.body--dark .date-main {
  color: #e4e6eb;
}
body.body--dark .date-weekday {
  color: #9a9da1;
}
body.body--dark .select-pill {
  background-color: #2a2b2d;
  border-color: #3a3b3c;
  color: #e4e6eb;
}
body.body--dark .select-pill--soft {
  background-color: #2a2b2d;
  border-color: #3a3b3c;
  color: #c8ccd2;
}
body.body--dark .select-pill--soft:hover {
  background-color: #333538;
  border-color: #4a4c50;
}
body.body--dark .select-pill.is-active {
  background-color: color-mix(in srgb, var(--q-primary) 18%, #242526);
  border-color: color-mix(in srgb, var(--q-primary) 55%, #3a3b3c);
  color: var(--q-primary);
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
body.body--dark .subbar-meta {
  color: #9a9da1;
}
body.body--dark .meta-strong {
  color: #e4e6eb;
}
body.body--dark .meta-divider {
  background-color: #3e4042;
}
body.body--dark .order-card,
body.body--dark .summary-overview-card,
body.body--dark .batch-card {
  background-color: #242526;
  border-color: #3a3b3c;
}
body.body--dark .order-person-name {
  color: #e4e6eb;
}
body.body--dark .pill-tag--grade {
  background-color: #333538;
  color: #b0b3b8;
}
body.body--dark .pill-tag--staff {
  background-color: #1b3636;
  color: #4db6ac;
}
body.body--dark .pill-tag--extra {
  background-color: #3b2d1f;
  color: #f5b062;
}
body.body--dark .order-item-row {
  background-color: #2c2d2f;
}
body.body--dark .qty-stepper {
  background-color: #242526;
  border-color: #3e4042;
}
body.body--dark .qty-btn {
  color: #b0b3b8;
}
body.body--dark .qty-btn:hover:not(:disabled) {
  background-color: #333538;
  color: var(--q-primary);
}
body.body--dark .qty-input {
  color: #e4e6eb;
}
body.body--dark .add-meal-trigger {
  background-color: #2a2b2d;
  border-color: #424447;
  color: #b0b3b8;
}
body.body--dark .summary-sticky-head,
body.body--dark .summary-sticky-total {
  background-color: #2b2c2e;
  border-color: #3a3b3c;
}
body.body--dark .summary-person,
body.body--dark .summary-sticky-action,
body.body--dark .confirmed-heading {
  border-color: #3a3b3c;
}
body.body--dark .empty-state-box {
  background-color: #242526;
  border-color: #3a3b3c;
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

body.body--dark .summary-box {
  background-color: #242526;
  border-color: rgba(255, 255, 255, 0.1);
}
body.body--dark .summary-header,
body.body--dark .summary-footer {
  background-color: #2c2d2f;
  border-color: rgba(255, 255, 255, 0.08);
}
body.body--dark .summary-row {
  background-color: #242526;
}
body.body--dark .summary-row:nth-child(even) {
  background-color: #2d2f31;
}
body.body--dark .summary-row:hover {
  background-color: color-mix(in srgb, var(--q-primary) 16%, #242526);
}
body.body--dark .summary-row.summary-row--dragging {
  background-color: color-mix(in srgb, var(--q-primary) 26%, #242526);
  box-shadow: inset 3px 0 0 var(--q-primary), 0 2px 10px rgba(0, 0, 0, 0.45);
}
body.body--dark .summary-drag-handle {
  color: #7c8085;
}
body.body--dark .summary-drag-handle:hover {
  background-color: rgba(255, 255, 255, 0.08);
}
body.body--dark .summary-count-badge {
  background-color: color-mix(in srgb, var(--q-primary) 18%, transparent);
}
body.body--dark .summary-qty-tag {
  background-color: rgba(255, 255, 255, 0.1);
  color: #d0d2d6;
}
</style>
