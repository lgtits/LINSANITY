<template>
  <q-page padding>
    <q-inner-loading :showing="loading" label="載入中..." />
    <!-- 設定列 -->
    <q-card flat bordered class="q-mb-md">
      <q-card-section>
        <div class="row q-col-gutter-sm items-end">
          <div class="col-12 col-sm-4">
            <q-input v-model="orderDate" type="date" label="點餐日期" outlined dense
              @update:model-value="onDateChange" />
          </div>
          <div class="col-12 col-sm-4">
            <q-select v-model="selectedRestaurantId" :options="restaurantOptions"
              label="選擇餐廳" outlined dense emit-value map-options
              @update:model-value="onRestaurantChange" />
          </div>
          <div class="col-12 col-sm-4">
            <div class="row q-gutter-xs no-wrap">
              <q-btn class="col" color="primary" label="載入學生" icon="group"
                :disable="!selectedRestaurantId" @click="loadStudents" />
              <q-btn class="col" outline icon="add" label="新增餐點" color="secondary"
                :disable="!selectedRestaurantId" @click="openAddMenuItem" />
            </div>
          </div>
        </div>
        <div v-if="orderDate" class="text-caption text-grey-6 q-mt-xs">
          {{ weekdayText }} ・ 預計出現 {{ scheduledCount }} 位學生
        </div>
      </q-card-section>
    </q-card>

    <!-- 點餐名單（學生與老師） -->
    <template v-if="studentOrders.length">
      <div class="text-subtitle2 text-grey-8 q-mb-sm">點餐名單（{{ studentOrders.length }} 位）</div>

      <q-card v-for="(order, idx) in studentOrders" :key="order.key" class="q-mb-sm" flat bordered>
        <q-card-section class="q-py-sm">
          <!-- header -->
          <div class="row items-center q-mb-sm">
            <div class="col">
              <span class="text-weight-bold">{{ order.name }}</span>
              <q-badge v-if="order.isStaff" color="teal" class="q-ml-sm">老師</q-badge>
              <template v-else>
                <span class="text-caption text-grey-6 q-ml-sm">{{ order.grade }}年級</span>
                <q-badge v-if="!order.scheduled" color="grey" class="q-ml-xs">加入</q-badge>
              </template>
            </div>
            <q-btn flat round dense icon="close" color="negative" size="sm" @click="removeStudent(idx)" />
          </div>

          <!-- 已選餐點（含數量控制） -->
          <div v-if="order.items.length" class="q-mb-sm">
            <div v-for="(item, itemIdx) in order.items" :key="item.itemId"
              class="row items-center q-mb-xs no-wrap">
              <q-icon name="fiber_manual_record" size="8px" color="primary" class="q-mr-sm q-mt-xs" style="flex-shrink:0" />
              <span class="col text-body2 ellipsis">{{ item.menuItemName }}</span>

              <!-- 數量控制 -->
              <div class="row items-center no-wrap q-mx-xs" style="gap:2px">
                <q-btn
                  flat round dense icon="remove" size="xs" color="grey-6"
                  :disable="item.qty <= 1"
                  @click="item.qty = Math.max(1, item.qty - 1)"
                />
                <q-input
                  v-model.number="item.qty"
                  type="number"
                  min="1"
                  dense borderless
                  style="width: 36px"
                  input-class="text-center q-pa-none"
                  @update:model-value="v => { const n = parseInt(v); item.qty = n >= 1 ? n : 1 }"
                />
                <q-btn
                  flat round dense icon="add" size="xs" color="primary"
                  @click="item.qty++"
                />
              </div>

              <span class="text-primary text-weight-bold q-mr-xs" style="min-width:44px;text-align:right">
                ${{ item.price * item.qty }}
              </span>
              <q-btn flat round dense icon="close" size="xs" color="grey-6"
                @click="removeItem(order, itemIdx)" />
            </div>
          </div>

          <!-- 加餐點 -->
          <q-select
            v-model="addingSelection[order.key]"
            :options="menuOptions"
            :label="order.items.length ? '＋ 再加一個餐點' : '選擇餐點'"
            outlined dense emit-value map-options clearable
            @update:model-value="(val) => addItemToOrder(order, val)"
          />

          <!-- 小計 -->
          <div v-if="order.items.length" class="row justify-end q-mt-xs">
            <span class="text-caption text-grey-6 q-mr-xs">小計</span>
            <span class="text-subtitle2 text-primary text-weight-bold">${{ getSubtotal(order) }}</span>
          </div>
        </q-card-section>
      </q-card>

    </template>

    <!-- 空狀態 -->
    <div v-else class="text-center text-grey q-pa-xl">
      <q-icon name="restaurant_menu" size="64px" class="q-mb-md" /><br>
      <div class="text-h6">
        {{ hasLoaded ? '今日無學生點餐，可下方手動加入學生或老師' : '請選擇日期與餐廳後點擊「載入學生」或下方加入老師' }}
      </div>
    </div>

    <!-- 加入其他學生 / 老師 -->
    <div v-if="hasLoaded || selectedRestaurantId" class="row q-col-gutter-sm q-mb-lg">
      <div v-if="hasLoaded" class="col-12 col-sm-6">
        <q-select
          v-model="extraStudentId"
          :options="extraStudentOptions"
          label="＋ 加入其他學生"
          outlined dense emit-value map-options clearable
          @update:model-value="addExtraStudent"
        />
      </div>
      <div v-if="selectedRestaurantId" :class="hasLoaded ? 'col-12 col-sm-6' : 'col-12'">
        <q-select
          v-model="extraStaffId"
          :options="extraStaffOptions"
          label="＋ 加入老師／員工"
          outlined dense emit-value map-options clearable
          @update:model-value="addExtraStaff"
        >
          <template #no-option>
            <q-item>
              <q-item-section class="text-grey">
                {{ allStaff.length ? '所有老師／員工皆已在名單中' : '尚無資料，請先至「老師 / 員工」新增' }}
              </q-item-section>
            </q-item>
          </template>
        </q-select>
      </div>
    </div>

    <!-- 點餐總覽 -->
    <q-card v-if="studentOrders.length" class="bg-subtle" flat bordered>
      <q-card-section>
        <div class="text-subtitle1 text-weight-bold q-mb-md">
          <q-icon name="receipt_long" class="q-mr-xs" />點餐總覽
        </div>
        <div v-for="order in orderedStudents" :key="order.key" class="q-mb-sm">
          <div class="row items-center justify-between">
            <div>
              <span class="text-weight-bold">{{ order.name }}</span>
              <q-badge v-if="order.isStaff" color="teal" outline class="q-ml-xs" style="font-size:11px">老師</q-badge>
            </div>
            <span class="text-primary text-weight-bold">${{ getSubtotal(order) }}</span>
          </div>
          <div v-for="item in order.items" :key="item.itemId"
            class="row items-center q-pl-sm text-body2 text-grey-7">
            <q-icon name="fiber_manual_record" size="6px" color="grey-5" class="q-mr-xs" />
            <span class="col">
              {{ item.menuItemName }}
              <span v-if="item.qty > 1" class="text-primary"> ×{{ item.qty }}</span>
            </span>
            <span>${{ item.price * item.qty }}</span>
          </div>
        </div>
        <q-separator class="q-my-sm" />
        <div class="row justify-between">
          <span class="text-subtitle1 text-weight-bold">總計</span>
          <span class="text-h5 text-primary text-weight-bold">${{ grandTotal }}</span>
        </div>
      </q-card-section>
      <q-card-actions align="right" class="q-pa-md">
        <q-btn color="primary" icon="check_circle" label="確認點餐" size="md"
          :disable="grandTotal === 0" @click="confirmOrder">
          <q-tooltip v-if="grandTotal === 0">請先選擇餐點</q-tooltip>
        </q-btn>
      </q-card-actions>
    </q-card>

    <!-- ══════ 當日已確認訂單（以 batch 為單位） ══════ -->
    <template v-if="confirmedBatches.length">
      <q-separator class="q-my-lg" />
      <div class="row items-center q-mb-sm">
        <div>
          <div class="text-subtitle1 text-weight-bold">{{ orderDate }} 已確認訂單</div>
          <div class="text-caption text-grey-6">
            {{ confirmedBatches.length }} 筆・{{ confirmedPeopleText }}・共 ${{ confirmedTotal }}
          </div>
        </div>
      </div>

      <q-card v-for="batch in confirmedBatches" :key="batch.batchId" class="q-mb-sm" flat bordered>
        <q-card-section class="q-py-sm">
          <div class="row items-center q-mb-sm">
            <q-icon name="restaurant" color="primary" class="q-mr-sm" />
            <div class="col">
              <span class="text-subtitle2 text-weight-bold">{{ batch.restaurantName }}</span>
              <span class="text-body2 text-grey-6 q-ml-sm">下單 {{ batch.datetime?.slice(11) }}</span>
            </div>
            <span class="text-primary text-weight-bold text-subtitle2">${{ batch.batchTotal }}</span>
          </div>

          <div v-for="order in batch.studentOrders" :key="order.id" class="q-pl-sm q-mb-xs">
            <div class="row items-start text-body2">
              <span class="text-weight-medium q-mr-md" style="min-width:84px">
                {{ order.isStaff ? order.staffName : order.studentName }}
                <q-badge v-if="order.isStaff" color="teal" outline class="q-ml-xs" style="font-size:10px">老師</q-badge>
              </span>
              <div class="col">
                <div v-for="item in order.items" :key="item.itemId" class="row text-grey-7">
                  <span class="col">{{ item.menuItemName }}<span v-if="item.qty > 1" class="text-primary"> ×{{ item.qty }}</span></span>
                  <span>${{ item.price * item.qty }}</span>
                </div>
              </div>
              <span class="text-primary text-weight-bold q-ml-sm">${{ order.total }}</span>
            </div>
          </div>

          <!-- 品項彙總（方便叫餐） -->
          <q-separator class="q-my-sm" />
          <div class="summary-box">
            <div class="summary-header">
              <div class="row items-center text-caption text-weight-bold text-primary">
                <q-icon name="receipt" size="14px" class="q-mr-xs" />
                <span>品項彙總</span>
              </div>
              <q-btn
                v-if="batchSummaryOrder[batch.batchId]"
                flat dense no-caps size="xs" color="grey-7" label="恢復預設"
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
                      flat round dense size="xs" icon="keyboard_arrow_up" color="grey-7"
                      class="summary-move-btn"
                      :disable="sIdx === 0"
                      @click="moveSummaryItem(batch, sIdx, sIdx - 1)"
                    />
                    <q-btn
                      flat round dense size="xs" icon="keyboard_arrow_down" color="grey-7"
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
        </q-card-section>
      </q-card>
    </template>

    <!-- ══════ 快速新增餐點 Dialog ══════ -->
    <q-dialog v-model="showAddMenuItem" persistent>
      <q-card style="width: min(95vw, 420px)">
        <q-card-section class="row items-center q-pb-none">
          <div class="text-h6">新增餐點</div>
          <q-space />
          <q-btn icon="close" flat round dense v-close-popup />
        </q-card-section>
        <q-card-section>
          <q-form @submit.prevent="saveNewMenuItem" class="q-gutter-sm">
            <q-input
              :model-value="selectedRestaurantName"
              label="所屬餐廳" outlined dense readonly
              bg-color="grey-2"
            />
            <q-input v-model="newMenuItem.name" label="餐點名稱 *" outlined dense autofocus
              :rules="[v => !!v || '必填']" />
            <q-input v-model.number="newMenuItem.price" label="價格 *" outlined dense type="number" prefix="$"
              :rules="[v => v > 0 || '請輸入正確價格']" />
            <q-input v-model.number="newMenuItem.defaultQty" label="預設數量" outlined dense type="number" min="1"
              :rules="[v => v >= 1 || '至少為 1']" />
            <div class="row justify-end q-mt-md q-gutter-sm">
              <q-btn flat label="取消" v-close-popup />
              <q-btn type="submit" color="primary" label="新增" icon="add" />
            </div>
          </q-form>
        </q-card-section>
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
const extraStudentId = ref(null)
const extraStaffId = ref(null)
const hasLoaded = ref(false)
const addingSelection = reactive({})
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
  menuItems.value.filter(m => m.available).map(m => ({ label: `${m.name}  $${m.price}`, value: m.id }))
)
const orderedStudents = computed(() => studentOrders.value.filter(o => o.items.length > 0))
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
  // 每筆 batch 的品項彙總：依「品項＋每份數量」分組，算份數，方便叫餐
  // 例：兩位都點水餃×10 → 豬肉水餃 ×10 ×2份；三位都點便當 → 排骨便當 ×3份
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
      (a, c) => c.count - a.count || a.name.localeCompare(c.name, 'zh-TW')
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
  const key = `student_${s.id}`
  addingSelection[key] = null
  return {
    key,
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
  const key = `staff_${t.id}`
  addingSelection[key] = null
  return {
    key,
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
  addingSelection[order.key] = null
}

function removeItem(order, idx) { order.items.splice(idx, 1) }

async function loadConfirmedOrders() {
  // 讀 saveOrder 寫入的同一份訂單（demo: todayOrders；supabase: orders），依日期過濾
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
  studentOrders.value.forEach(o => { o.items = [] })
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
  extraStudentId.value = null
}

function addExtraStaff(staffId) {
  if (!staffId) return
  const t = allStaff.value.find(x => x.id === staffId)
  if (t) studentOrders.value.push(makeStaffOrder(t))
  extraStaffId.value = null
}

function removeStudent(idx) { studentOrders.value.splice(idx, 1) }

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
    available: true,
  })
  menuItems.value.push(created)
  showAddMenuItem.value = false
  $q.notify({ message: `「${created.name}」已新增，可立即選用`, color: 'positive', icon: 'check' })
}

async function confirmOrder() {
  const toOrder = orderedStudents.value
  if (!toOrder.length) return

  const restaurant = restaurants.value.find(r => r.id === selectedRestaurantId.value)
  const batchId = batchUid()
  const datetime = currentDatetime()

  for (const o of toOrder) {
    const total = getSubtotal(o)
    await orderService.saveOrder({
      batchId, date: orderDate.value, datetime,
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
      const itemsText = o.items.map(i => i.qty > 1 ? `${i.menuItemName}×${i.qty}` : i.menuItemName).join('、')
      await mealService.deduct(o.parentId, o.studentId, total, `${restaurant.name} - ${itemsText}`, orderDate.value)
    }
  }

  $q.notify({
    message: `點餐完成！${toOrder.length} 位・$${grandTotal.value}`,
    color: 'positive', icon: 'check_circle', timeout: 3000
  })

  studentOrders.value.forEach(o => { o.items = [] })
  await loadConfirmedOrders()
}
</script>

<style scoped>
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
