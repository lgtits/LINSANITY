<template>
  <q-page padding>
    <q-inner-loading :showing="loading" label="載入中..." />

    <!-- ══ 第一列：柔和工具列卡片 ══ -->
    <div class="page-toolbar q-mb-md">
      <div class="toolbar-left">
        <span class="toolbar-title">發送訊息</span>
        <div class="mode-segment">
          <button
            type="button"
            class="mode-segment-btn"
            :class="{ 'is-active': broadcastType === 'expense' }"
            @click="broadcastType = 'expense'"
          >
            <q-icon name="receipt_long" size="15px" />
            <span>帳務通知</span>
          </button>
          <button
            type="button"
            class="mode-segment-btn"
            :class="{ 'is-active': broadcastType === 'general' }"
            @click="broadcastType = 'general'"
          >
            <q-icon name="campaign" size="15px" />
            <span>一般訊息</span>
          </button>
        </div>
        <span class="status-pill">
          <span class="status-dot" />
          已選 {{ selectedIds.length }} 位家長
          <template v-if="selectedSecIds.length"> ＋{{ selectedSecIds.length }} 次要</template>
        </span>
      </div>

      <!-- 帳務通知日期膠囊（前一天／點日期開月曆／後一天） -->
      <div v-if="broadcastType === 'expense'" class="toolbar-actions">
        <div class="date-pill">
          <q-btn flat round dense size="sm" icon="chevron_left" class="pill-nav-btn" @click="shiftDate(-1)" />
          <div class="date-trigger">
            <span class="date-main">{{ expenseDate }}</span>
            <span v-if="weekdayText" class="date-weekday">{{ weekdayText }}</span>
            <q-popup-proxy ref="datePopupRef" cover transition-show="scale" transition-hide="scale">
              <q-date
                :model-value="expenseDate"
                mask="YYYY-MM-DD"
                :options="dateOptions"
                @update:model-value="onDatePick"
              >
                <div class="row items-center justify-end">
                  <q-btn v-close-popup label="關閉" color="primary" flat />
                </div>
              </q-date>
            </q-popup-proxy>
          </div>
          <q-btn
            flat
            round
            dense
            size="sm"
            icon="chevron_right"
            class="pill-nav-btn"
            :disable="expenseDate >= today"
            @click="shiftDate(1)"
          />
        </div>

        <q-btn
          v-if="expenseDate !== today"
          flat
          no-caps
          dense
          label="今天"
          class="toolbar-btn-ghost"
          @click="goToToday"
        />
      </div>
    </div>

    <div class="row q-col-gutter-md">
      <!-- ══ 左欄：收件家長 ══ -->
      <div class="col-12 col-md-5">
        <div class="panel-card" style="height: 100%">
          <div class="panel-card-head">
            <div class="row items-center justify-between q-mb-sm">
              <div class="row items-center q-gutter-xs">
                <span class="text-subtitle2 text-weight-bold">收件家長</span>
                <span class="text-caption text-grey-6">({{ filteredParents.length }})</span>
              </div>
              <div class="row items-center q-gutter-xs">
                <button type="button" class="mini-pill-btn mini-pill-btn--primary" @click="selectAll">全選</button>
                <button type="button" class="mini-pill-btn" @click="clearAll">清除</button>
              </div>
            </div>

            <!-- 搜尋 + 篩選膠囊 -->
            <div class="filter-search-box filter-search-box--full q-mb-xs" :class="{ 'is-filled': !!parentSearch }">
              <q-icon name="search" size="16px" class="filter-search-icon" />
              <input
                v-model="parentSearch"
                type="text"
                placeholder="搜尋家長或學生..."
                class="filter-search-input"
              />
              <q-icon
                v-if="parentSearch"
                name="close"
                size="14px"
                class="filter-clear-icon"
                @click="parentSearch = ''"
              />
            </div>

            <div class="row items-center q-gutter-xs">
              <!-- 年級膠囊 -->
              <button
                type="button"
                class="filter-pill"
                :class="{ 'is-active': gradeFilter !== null }"
              >
                <q-icon name="school" size="14px" class="filter-pill-icon" />
                <span>{{ gradeFilter !== null ? `${gradeFilter}年級` : '年級' }}</span>
                <q-icon
                  v-if="gradeFilter !== null"
                  name="close"
                  size="13px"
                  class="filter-pill-clear"
                  @click.stop="gradeFilter = null"
                />
                <q-icon v-else name="expand_more" size="15px" class="filter-pill-arrow" />
                <q-menu auto-close>
                  <q-list dense style="min-width: 118px">
                    <q-item clickable :active="gradeFilter === null" @click="gradeFilter = null">
                      <q-item-section>全部年級</q-item-section>
                    </q-item>
                    <q-item
                      v-for="opt in gradeFilterOptions"
                      :key="opt.value"
                      clickable
                      :active="gradeFilter === opt.value"
                      @click="gradeFilter = opt.value"
                    >
                      <q-item-section>{{ opt.label }}</q-item-section>
                    </q-item>
                  </q-list>
                </q-menu>
              </button>

              <!-- 當日有異動切換膠囊 -->
              <button
                type="button"
                class="filter-pill"
                :class="{ 'is-active': onlyTodayActivity }"
                @click="onlyTodayActivity = !onlyTodayActivity"
              >
                <q-icon
                  :name="onlyTodayActivity ? 'check_circle' : 'radio_button_unchecked'"
                  size="14px"
                  class="filter-pill-icon"
                />
                <span>當日有異動</span>
              </button>

              <!-- 包含未通知記錄切換膠囊（僅帳務通知且為今日時顯示） -->
              <button
                v-if="broadcastType === 'expense' && isViewingToday"
                type="button"
                class="filter-pill"
                :class="{ 'is-active': includeUnnotified }"
                @click="includeUnnotified = !includeUnnotified"
              >
                <q-icon
                  :name="includeUnnotified ? 'check_circle' : 'radio_button_unchecked'"
                  size="14px"
                  class="filter-pill-icon"
                />
                <span>包含未通知記錄</span>
                <span v-if="prevUnnotifiedParentCount > 0" class="pill-count-badge">
                  {{ prevUnnotifiedParentCount }}
                </span>
              </button>

              <!-- 隱藏未綁定 LINE 家長切換膠囊 -->
              <button
                type="button"
                class="filter-pill"
                :class="{ 'is-active': hideUnboundLine }"
                @click="hideUnboundLine = !hideUnboundLine"
              >
                <q-icon
                  :name="hideUnboundLine ? 'check_circle' : 'radio_button_unchecked'"
                  size="14px"
                  class="filter-pill-icon"
                />
                <span>隱藏未綁定 LINE</span>
              </button>
            </div>
          </div>

          <q-scroll-area style="height: 390px">
            <q-list separator>
              <q-item
                v-for="p in filteredParents"
                :key="p.id"
                clickable
                @click="toggleParent(p.id)"
              >
                <q-item-section avatar>
                  <q-checkbox
                    :model-value="selectedIds.includes(p.id)"
                    color="primary"
                    dense
                    @update:model-value="toggleParent(p.id)"
                    @click.stop
                  />
                </q-item-section>
                <q-item-section>
                  <q-item-label class="row items-center q-gutter-xs">
                    <span class="text-weight-medium">{{ p.name }}</span>
                    <span v-if="!p.lineUserId" class="warn-pill">未填 LINE</span>
                    <span
                      v-if="unnotifiedActive && prevUnnotifiedByParent[p.id]?.length"
                      class="unnotified-pill"
                    >
                      含先前未通知
                      <q-tooltip>未通知日期：{{ prevUnnotifiedDatesText(p.id) }}</q-tooltip>
                    </span>
                  </q-item-label>
                  <q-item-label style="font-size: 12px" class="text-grey-6">
                    {{ p.children.map(c => c.name).join('、') || '無在籍學生' }}
                  </q-item-label>
                  <q-item-label v-if="p.secondaryName || p.secondaryLineUserId" class="q-mt-xs row items-center q-gutter-xs" @click.stop>
                    <q-checkbox
                      :model-value="selectedSecIds.includes(p.id)"
                      color="teal"
                      dense
                      size="sm"
                      @update:model-value="toggleSecondary(p.id)"
                    >
                      <span class="secondary-label">
                        <q-icon name="group_add" size="12px" class="q-mr-xs" />次要：{{ p.secondaryName || '(未命名)' }}
                      </span>
                    </q-checkbox>
                    <span v-if="!p.secondaryLineUserId" class="warn-pill">未填 LINE</span>
                  </q-item-label>
                </q-item-section>
                <q-item-section side>
                  <span
                    v-if="broadcastType === 'expense'"
                    class="balance-pill"
                    :class="`balance-pill--${balanceColor(balances[p.id])}`"
                  >
                    ${{ balances[p.id] ?? 0 }}
                  </span>
                </q-item-section>
              </q-item>
              <q-item v-if="!filteredParents.length">
                <q-item-section class="text-grey text-center q-pa-lg">無符合家長</q-item-section>
              </q-item>
            </q-list>
          </q-scroll-area>

          <div class="panel-card-foot">
            <span class="text-caption text-grey-7">
              已選 <strong>{{ selectedIds.length }}</strong> 位家長
            </span>
            <span v-if="selectedSecIds.length > 0" class="text-caption text-teal q-ml-xs">
              ＋{{ selectedSecIds.length }} 位次要
            </span>
            <span v-if="selectedNoLineCount > 0" class="text-caption text-negative q-ml-xs">
              （{{ selectedNoLineCount }} 位未填 LINE，無法送出）
            </span>
          </div>
        </div>
      </div>

      <!-- ══ 右欄：訊息撰寫 / 預覽 ══ -->
      <div class="col-12 col-md-7">

        <!-- 一般訊息 -->
        <div v-if="broadcastType === 'general'" class="panel-card">
          <div class="panel-card-head row items-center justify-between">
            <span class="text-subtitle2 text-weight-bold">訊息內容</span>
            <button v-if="templateOptions.length" type="button" class="filter-pill">
              <q-icon name="description" size="14px" class="filter-pill-icon" />
              <span>{{ currentTemplateLabel }}</span>
              <q-icon name="expand_more" size="15px" class="filter-pill-arrow" />
              <q-menu auto-close>
                <q-list dense style="min-width: 160px; max-height: 260px">
                  <q-item
                    v-for="opt in templateOptions"
                    :key="opt.value"
                    clickable
                    :active="selectedTemplateId === opt.value"
                    @click="selectedTemplateId = opt.value; applyTemplate(opt.value)"
                  >
                    <q-item-section>{{ opt.label }}</q-item-section>
                  </q-item>
                </q-list>
              </q-menu>
            </button>
          </div>

          <div class="panel-card-body">
            <q-input
              v-model="customMessage"
              type="textarea"
              rows="8"
              outlined
              label="訊息內容 *"
              placeholder="輸入要發送給家長的訊息..."
              counter
              maxlength="500"
            />

            <!-- 預覽：實際送出的樣子 -->
            <div class="preview-box q-mt-md">
              <div class="text-caption text-weight-bold text-grey-7 q-mb-xs">發送預覽</div>
              <div v-if="!selectedTargets.length" class="text-center text-grey q-pa-md text-body2">
                請先從左側選擇收件家長
              </div>
              <div v-else-if="!customMessage.trim()" class="text-center text-grey q-pa-md text-body2">
                輸入訊息內容後即可預覽
              </div>
              <div v-else>
                <div class="text-caption text-grey-7 q-mb-xs">
                  以下 {{ selectedTargets.length }} 位對象都會收到相同內容：
                </div>
                <div class="row items-center q-gutter-xs q-mb-sm">
                  <span
                    v-for="t in selectedTargets"
                    :key="t.key"
                    class="target-chip"
                    :class="t.isSecondary ? 'target-chip--secondary' : 'target-chip--primary'"
                  >
                    <q-icon v-if="!t.lineUserId" name="warning" size="12px" class="text-negative" />
                    {{ t.name }}
                  </span>
                </div>
                <div class="bubble-preview">{{ customMessage }}</div>
              </div>
            </div>
          </div>

          <div class="panel-card-foot row items-center">
            <div class="text-caption text-grey-6 col">
              所有收件對象將收到相同訊息
              <span v-if="selectedSecIds.length" class="text-teal">（含 {{ selectedSecIds.length }} 位次要家長）</span>
              <span v-if="selectedNoLineCount" class="text-negative">（{{ selectedNoLineCount }} 位未填 LINE 不會送出）</span>
            </div>
            <q-btn
              unelevated
              no-caps
              color="primary"
              icon="send"
              label="發送訊息"
              class="toolbar-btn-primary"
              :disable="!selectedTargets.length || !customMessage.trim()"
              :loading="sending"
              @click="sendGeneral"
            />
          </div>
        </div>

        <!-- 帳務通知 -->
        <div v-else class="panel-card">
          <div class="panel-card-head row items-center justify-between">
            <span class="text-subtitle2 text-weight-bold">帳務通知預覽</span>
            <span class="text-caption text-grey-6">
              {{ expenseDate }}<template v-if="weekdayText">（{{ weekdayText }}）</template>
            </span>
          </div>

          <div class="panel-card-body">
            <div v-if="!selectedTargets.length" class="empty-state-box empty-state-box--compact">
              <q-icon name="people_outline" size="42px" class="q-mb-xs text-grey-5" />
              <div class="text-body2 text-grey-6">請先從左側選擇收件家長</div>
            </div>

            <div v-else class="q-gutter-y-md">
              <div v-for="t in selectedTargets" :key="t.key" class="expense-target-block">
                <div class="row items-center q-gutter-xs q-mb-xs">
                  <q-icon v-if="t.isSecondary" name="group_add" size="15px" class="text-teal" />
                  <span class="text-weight-bold text-body2" :class="{ 'text-teal': t.isSecondary }">{{ t.name }}</span>
                  <span v-if="!t.lineUserId" class="warn-pill">
                    <q-icon name="warning" size="11px" />未填 LINE ID，無法送出
                  </span>
                </div>
                <q-input
                  v-model="expenseMsgs[t.key]"
                  type="textarea"
                  outlined
                  dense
                  autogrow
                />
              </div>
            </div>
          </div>

          <div class="panel-card-foot row items-center" style="gap: 8px">
            <div class="text-caption text-grey-6 col">
              每位家長收到名下孩子合併的費用明細，可逐筆編輯
            </div>
            <q-btn
              unelevated
              no-caps
              icon="refresh"
              label="重新產生"
              class="toolbar-btn-secondary"
              :loading="refreshing"
              :disable="!selectedTargets.length || refreshing"
              @click="reloadAndRefreshExpenseMsgs"
            >
              <q-tooltip>重新抓取最新餘額與訂單並更新訊息內容</q-tooltip>
            </q-btn>
            <q-btn
              unelevated
              no-caps
              color="primary"
              icon="send"
              label="發送通知"
              class="toolbar-btn-primary"
              :disable="!selectedTargets.length"
              :loading="sending"
              @click="sendExpense"
            />
          </div>
        </div>

      </div>
    </div>
  </q-page>
</template>

<script setup>
import { ref, computed, watch, onMounted } from 'vue'
import { useQuasar } from 'quasar'
import { studentService } from '../services/studentService'
import { parentService } from '../services/parentService'
import { mealService } from '../services/mealService'
import { orderService } from '../services/orderService'
import { broadcastService } from '../services/broadcastService'
import { localDate } from '../lib/datetime'
import { buildExpenseMessage } from '../lib/messageBuilder'
import { roundMoney } from '../lib/money'

const $q = useQuasar()

const loading = ref(true)
const sending = ref(false)
const parents = ref([])
const students = ref([])
const balances = ref({})
const dateOrders = ref([])
const prevUnnotifiedOrders = ref([])
const allTransactions = ref([])
const templates = ref([])

const broadcastType = ref('expense')
const parentSearch = ref('')
const gradeFilter = ref(null)
const onlyTodayActivity = ref(true)
const includeUnnotified = ref(true)
const hideUnboundLine = ref(false)
const selectedIds = ref([])           // 選定的主要家長 parentId
const selectedSecIds = ref([])        // 選定要一併發送次要家長的 parentId
const selectedTemplateId = ref(null)
const customMessage = ref('')
const today = localDate()
const todaySlash = today.replaceAll('-', '/')
const expenseDate = ref(today)
const datePopupRef = ref(null)
const expenseMsgs = ref({})

const isViewingToday = computed(() => expenseDate.value === today)
const unnotifiedActive = computed(() =>
  broadcastType.value === 'expense' && isViewingToday.value && includeUnnotified.value
)

function txDateOf(tx) {
  return (tx.date || tx.datetime || '').slice(0, 10)
}

const weekdayNames = { 0: '週日', 1: '週一', 2: '週二', 3: '週三', 4: '週四', 5: '週五', 6: '週六' }
const weekdayText = computed(() =>
  expenseDate.value ? (weekdayNames[new Date(expenseDate.value + 'T00:00:00').getDay()] ?? '') : ''
)

function dateOptions(d) {
  return d <= todaySlash
}

function onDatePick(val) {
  datePopupRef.value?.hide()
  if (!val || val === expenseDate.value) return
  expenseDate.value = val
  onDateChange()
}

function shiftDate(delta) {
  const base = expenseDate.value ? new Date(expenseDate.value + 'T00:00:00') : new Date()
  base.setDate(base.getDate() + delta)
  const y = base.getFullYear()
  const m = String(base.getMonth() + 1).padStart(2, '0')
  const d = String(base.getDate()).padStart(2, '0')
  const next = `${y}-${m}-${d}`
  if (next > today) return
  expenseDate.value = next
  onDateChange()
}

function goToToday() {
  if (expenseDate.value === today) return
  expenseDate.value = today
  onDateChange()
}

async function fetchDateData(date) {
  ;[balances.value, dateOrders.value, allTransactions.value] = await Promise.all([
    mealService.getBalancesAsOfDate(date),
    orderService.getByDate(date),
    mealService.getAllTransactions()
  ])
  if (date === today) {
    const prevDeductDates = [...new Set(
      allTransactions.value
        .filter(tx => !tx.notifiedAt && tx.type === 'deduct' && txDateOf(tx) < date)
        .map(txDateOf)
        .filter(Boolean)
    )]
    prevUnnotifiedOrders.value = prevDeductDates.length
      ? await orderService.getByDates(prevDeductDates)
      : []
  } else {
    prevUnnotifiedOrders.value = []
  }
}

async function onDateChange() {
  selectedIds.value = []
  selectedSecIds.value = []
  expenseMsgs.value = {}
  loading.value = true
  try {
    await fetchDateData(expenseDate.value)
  } finally {
    loading.value = false
  }
}

onMounted(async () => {
  try {
    ;[parents.value, students.value, templates.value] = await Promise.all([
      parentService.getAll(),
      studentService.getAll(),
      broadcastService.getTemplates()
    ])
    await fetchDateData(expenseDate.value)
  } finally {
    loading.value = false
  }
})

const gradeFilterOptions = [1, 2, 3, 4, 5, 6, 7, 8, 9].map(n => ({ label: `${n}年級`, value: n }))

const studentById = computed(() => {
  const map = {}
  for (const s of students.value) map[s.id] = s
  return map
})

// 每位家長名下在籍學生
const childrenByParent = computed(() => {
  const map = {}
  for (const s of students.value) {
    if (!map[s.parentId]) map[s.parentId] = []
    map[s.parentId].push(s)
  }
  return map
})

// 家長 + 名下學生
const parentRows = computed(() =>
  parents.value.map(p => ({ ...p, children: childrenByParent.value[p.id] || [] }))
)

// 選定日期有點餐消費、儲值或退費的家長 id 集合
const parentsWithDateActivity = computed(() => {
  const ids = new Set()
  for (const o of dateOrders.value) {
    if (o.isStaff) continue
    const pid = o.parentId || (o.studentId ? studentById.value[o.studentId]?.parentId : null)
    if (pid) ids.add(pid)
  }
  for (const tx of allTransactions.value) {
    if (txDateOf(tx) === expenseDate.value) ids.add(tx.parentId)
  }
  return ids
})

// 今日之前（date < today）尚未通知的交易，依 parentId 分組（時間升冪）
const prevUnnotifiedByParent = computed(() => {
  if (!isViewingToday.value) return {}
  const map = {}
  for (const tx of allTransactions.value) {
    if (tx.notifiedAt) continue
    const txDate = txDateOf(tx)
    if (!txDate || txDate >= expenseDate.value) continue
    if (!map[tx.parentId]) map[tx.parentId] = []
    map[tx.parentId].push(tx)
  }
  for (const list of Object.values(map)) {
    list.sort((a, b) => (a.datetime || a.date || '').localeCompare(b.datetime || b.date || ''))
  }
  return map
})

function hasAnyLine(p) {
  return Boolean(p.lineUserId || p.secondaryLineUserId)
}

// 在籍家長中有「今日之前未通知紀錄」的人數（隨「隱藏未綁定 LINE」連動）
const prevUnnotifiedParentCount = computed(() =>
  parents.value.filter(p =>
    (!hideUnboundLine.value || hasAnyLine(p)) &&
    Boolean(prevUnnotifiedByParent.value[p.id]?.length)
  ).length
)

function prevUnnotifiedDatesText(parentId) {
  const txs = prevUnnotifiedByParent.value[parentId] || []
  const dates = [...new Set(txs.map(txDateOf))].sort()
  return dates.map(d => d.slice(5).replace('-', '/')).join('、')
}

const filteredParents = computed(() => {
  let list = parentRows.value
  if (hideUnboundLine.value) {
    list = list.filter(hasAnyLine)
  }
  if (onlyTodayActivity.value) {
    list = list.filter(p =>
      parentsWithDateActivity.value.has(p.id) ||
      (unnotifiedActive.value && Boolean(prevUnnotifiedByParent.value[p.id]?.length))
    )
  }
  if (gradeFilter.value !== null) list = list.filter(p => p.children.some(c => c.grade === gradeFilter.value))
  const q = parentSearch.value.trim().toLowerCase()
  if (q) list = list.filter(p =>
    p.name.toLowerCase().includes(q) || p.children.some(c => c.name.toLowerCase().includes(q))
  )
  return [...list].sort((a, b) => a.name.localeCompare(b.name, 'zh-TW'))
})

// 收件對象清單：每位家長的「主要」與被勾選的「次要」各自成為一個 target。
// key 唯一（主要用 parentId，次要用 sec:parentId），供預覽訊息獨立編輯。
const selectedTargets = computed(() => {
  const out = []
  for (const p of parentRows.value) {
    if (selectedIds.value.includes(p.id)) {
      out.push({ key: p.id, parentId: p.id, parent: p, name: p.name, lineUserId: p.lineUserId, isSecondary: false })
    }
    if (selectedSecIds.value.includes(p.id) && (p.secondaryName || p.secondaryLineUserId)) {
      out.push({
        key: `sec:${p.id}`, parentId: p.id, parent: p,
        name: `${p.secondaryName || p.name}（次要）`, lineUserId: p.secondaryLineUserId, isSecondary: true
      })
    }
  }
  return out
})

// 已選對象中沒填 LINE ID 的數量（無法實際送出，只供預覽）
const selectedNoLineCount = computed(() => selectedTargets.value.filter(t => !t.lineUserId).length)

const templateOptions = computed(() => templates.value.map(t => ({ label: t.name, value: t.id })))
const currentTemplateLabel = computed(() =>
  templateOptions.value.find(o => o.value === selectedTemplateId.value)?.label || '套用模板'
)

function balanceColor(b) {
  const v = b ?? 0
  if (v >= 300) return 'positive'
  if (v >= 100) return 'warning'
  return 'negative'
}

function notifyResult(res) {
  if (res.simulated) {
    $q.notify({
      message: `模擬發送完成：${res.successCount} 位（尚未接 LINE token，未真正送出）`,
      color: 'grey-8', icon: 'science', timeout: 4000
    })
  } else {
    $q.notify({
      message: `發送完成：成功 ${res.successCount}、失敗 ${res.failCount}`,
      color: res.failCount ? 'warning' : 'positive', icon: res.failCount ? 'warning' : 'check'
    })
  }
}

function toggleParent(id) {
  const idx = selectedIds.value.indexOf(id)
  if (idx === -1) selectedIds.value.push(id)
  else selectedIds.value.splice(idx, 1)
}

function toggleSecondary(id) {
  const idx = selectedSecIds.value.indexOf(id)
  if (idx === -1) selectedSecIds.value.push(id)
  else selectedSecIds.value.splice(idx, 1)
}

function selectAll() {
  if (hideUnboundLine.value) {
    // 隱藏未綁定模式：只全選實際填有 LINE 的主要／次要對象
    selectedIds.value = filteredParents.value.filter(p => p.lineUserId).map(p => p.id)
    selectedSecIds.value = filteredParents.value.filter(p => p.secondaryLineUserId).map(p => p.id)
  } else {
    // 顯示全部模式：全選目前篩選出的家長（含未填 LINE，可預覽；送出時系統會標未填者失敗）
    selectedIds.value = filteredParents.value.map(p => p.id)
    selectedSecIds.value = filteredParents.value.filter(p => p.secondaryName || p.secondaryLineUserId).map(p => p.id)
  }
}

function clearAll() {
  selectedIds.value = []
  selectedSecIds.value = []
}

function applyTemplate(id) {
  if (!id) return
  const tpl = templates.value.find(t => t.id === id)
  if (tpl) customMessage.value = tpl.content
}

// 選定日期儲值，依 parentId 分組
const dateTopupsByParent = computed(() => {
  const map = {}
  for (const tx of allTransactions.value) {
    if (tx.type !== 'topup') continue
    if (txDateOf(tx) !== expenseDate.value) continue
    if (!map[tx.parentId]) map[tx.parentId] = []
    map[tx.parentId].push({ amount: tx.amount, note: tx.note || '' })
  }
  return map
})

// 選定日期退費，依 parentId 分組
const dateRefundsByParent = computed(() => {
  const map = {}
  for (const tx of allTransactions.value) {
    if (tx.type !== 'refund') continue
    if (txDateOf(tx) !== expenseDate.value) continue
    if (!map[tx.parentId]) map[tx.parentId] = []
    map[tx.parentId].push({ amount: tx.amount, note: tx.note || '' })
  }
  return map
})

// 選定日期扣款（deduct），依 parentId 分組
const dateDeductsByParent = computed(() => {
  const map = {}
  for (const tx of allTransactions.value) {
    if (tx.type !== 'deduct') continue
    if (txDateOf(tx) !== expenseDate.value) continue
    if (!map[tx.parentId]) map[tx.parentId] = []
    map[tx.parentId].push(tx)
  }
  return map
})

// 將扣款交易與現存訂單 1 對 1 配對：
// - matchedOrders: 對應到本次扣款的訂單（避免同日補登第二筆時把已通知的第一筆重算）
// - extraDeducts: 無對應訂單的扣款，或部分刪品項後「原扣款大於現存訂單金額」的差額
function matchDeductsWithOrders(deductTxs, ordersList) {
  const remainingOrders = [...ordersList]
  const matchedOrders = []
  const extraDeducts = []
  for (const dtx of deductTxs) {
    const note = dtx.note || ''
    const absAmt = roundMoney(Math.abs(dtx.amount))
    const sameStudent = o => (o.studentId || null) === (dtx.studentId || null)

    let idx = remainingOrders.findIndex(
      o => sameStudent(o) && o.restaurantName && note.startsWith(`${o.restaurantName} -`) && roundMoney(o.total) === absAmt
    )
    if (idx === -1) {
      idx = remainingOrders.findIndex(
        o => sameStudent(o) && o.restaurantName && note.startsWith(`${o.restaurantName} -`)
      )
    }
    if (idx === -1) {
      idx = remainingOrders.findIndex(o => sameStudent(o) && roundMoney(o.total) === absAmt)
    }

    if (idx !== -1) {
      const [order] = remainingOrders.splice(idx, 1)
      matchedOrders.push(order)
      const diff = roundMoney(absAmt - roundMoney(order.total))
      if (diff > 0) {
        extraDeducts.push({
          amount: -diff,
          note: order.restaurantName ? `${order.restaurantName} - 已刪品項原扣款` : '已刪品項原扣款',
          studentName: dtx.studentId ? (studentById.value[dtx.studentId]?.name || '') : ''
        })
      }
    } else {
      extraDeducts.push({
        amount: dtx.amount,
        note,
        studentName: dtx.studentId ? (studentById.value[dtx.studentId]?.name || '') : ''
      })
    }
  }
  return { matchedOrders, extraDeducts }
}

// 依訂單清單整理家長名下孩子（含已封存／已刪除學生）的餐點彙總
function buildKidsFromOrders(parentId, ordersList) {
  const seenStudentIds = new Set()
  const kids = []
  for (const kid of childrenByParent.value[parentId] || []) {
    seenStudentIds.add(kid.id)
    const kidOrders = ordersList.filter(o => o.studentId === kid.id)
    if (kidOrders.length) {
      kids.push({ name: kid.name, total: roundMoney(kidOrders.reduce((s, o) => s + Number(o.total || 0), 0)), orders: kidOrders })
    }
  }
  // 補齊已封存或已刪除學生的歷史訂單
  const extraByKey = new Map()
  for (const o of ordersList) {
    if (o.isStaff || o.parentId !== parentId) continue
    if (o.studentId && seenStudentIds.has(o.studentId)) continue
    const k = o.studentId || o.studentName || 'unknown'
    if (!extraByKey.has(k)) extraByKey.set(k, { name: o.studentName || '(已刪除學生)', total: 0, orders: [] })
    const entry = extraByKey.get(k)
    entry.orders.push(o)
    entry.total = roundMoney(entry.total + Number(o.total || 0))
  }
  kids.push(...extraByKey.values())
  return kids
}

// 彙整家長在今日之前尚未通知的明細（依日期升冪）
function buildPreviousDays(parentId) {
  if (!unnotifiedActive.value) return []
  const txs = prevUnnotifiedByParent.value[parentId] || []
  if (!txs.length) return []

  const byDate = new Map()
  for (const tx of txs) {
    const d = txDateOf(tx)
    if (!byDate.has(d)) byDate.set(d, [])
    byDate.get(d).push(tx)
  }

  const days = []
  for (const [date, dayTxs] of [...byDate.entries()].sort(([a], [b]) => a.localeCompare(b))) {
    const deductTxs = dayTxs.filter(t => t.type === 'deduct')
    const topups = dayTxs.filter(t => t.type === 'topup').map(t => ({ amount: t.amount, note: t.note || '' }))
    const refunds = dayTxs.filter(t => t.type === 'refund').map(t => ({ amount: t.amount, note: t.note || '' }))

    let kids = []
    let extraDeducts = []
    if (deductTxs.length) {
      const candidateOrders = prevUnnotifiedOrders.value.filter(o => {
        if (o.isStaff || o.date !== date) return false
        const pid = o.parentId || (o.studentId ? studentById.value[o.studentId]?.parentId : null)
        return pid === parentId
      })
      const matched = matchDeductsWithOrders(deductTxs, candidateOrders)
      kids = buildKidsFromOrders(parentId, matched.matchedOrders)
      extraDeducts = matched.extraDeducts
    }

    days.push({ date, kids, extraDeducts, topups, refunds })
  }
  return days
}

// 取得本次帳務通知涵蓋到的未通知交易 ID（發送成功後寫入 notified_at）
function getCoveredTransactionIds(parentId) {
  const ids = []
  for (const tx of allTransactions.value) {
    if (tx.parentId !== parentId || tx.notifiedAt) continue
    const txDate = txDateOf(tx)
    if (txDate === expenseDate.value) {
      ids.push(tx.id)
    } else if (unnotifiedActive.value && txDate && txDate < expenseDate.value) {
      ids.push(tx.id)
    }
  }
  return ids
}

// 家長層級的餐費通知：合併名下孩子當日「餐點明細 + 金額」+ 無對應訂單之扣款 + 儲值 + 退費 +（視開關）先前未通知 + 餘額
// displayName：訊息開頭的稱呼；次要家長帶入自己的名字，其餘帳單內容仍是同一家庭
function buildExpenseMsg(parent, displayName = parent.name) {
  const parentDateOrders = dateOrders.value.filter(o => {
    if (o.isStaff) return false
    const pid = o.parentId || (o.studentId ? studentById.value[o.studentId]?.parentId : null)
    return pid === parent.id
  })
  const kids = buildKidsFromOrders(parent.id, parentDateOrders)
  const { extraDeducts } = matchDeductsWithOrders(dateDeductsByParent.value[parent.id] || [], parentDateOrders)
  const topups = dateTopupsByParent.value[parent.id] || []
  const refunds = dateRefundsByParent.value[parent.id] || []
  const previousDays = buildPreviousDays(parent.id)
  return buildExpenseMessage({
    parentName: displayName, date: expenseDate.value, kids, extraDeducts,
    balance: balances.value[parent.id] ?? 0, topups, refunds, previousDays,
    isToday: isViewingToday.value
  })
}

// 帳務訊息預設內容：同一家庭的帳單，但稱呼帶入該對象自己的名字
function buildTargetMsg(t) {
  const displayName = t.isSecondary ? (t.parent.secondaryName || t.parent.name) : t.parent.name
  return buildExpenseMsg(t.parent, displayName)
}

const refreshing = ref(false)

function refreshExpenseMsgs() {
  const msgs = {}
  for (const t of selectedTargets.value) {
    msgs[t.key] = buildTargetMsg(t)
  }
  expenseMsgs.value = msgs
}

async function reloadAndRefreshExpenseMsgs() {
  if (refreshing.value) return
  refreshing.value = true
  try {
    await fetchDateData(expenseDate.value)
    refreshExpenseMsgs()
    $q.notify({ message: '已同步最新餘額並更新通知內容', color: 'info', icon: 'refresh' })
  } catch (err) {
    $q.notify({ message: `更新失敗：${err?.message || err}`, color: 'negative', icon: 'error' })
  } finally {
    refreshing.value = false
  }
}

// 勾選變動時保留既有編輯，只補新增對象的預設訊息
watch([selectedIds, selectedSecIds], () => {
  const updated = {}
  for (const t of selectedTargets.value) {
    updated[t.key] = expenseMsgs.value[t.key] ?? buildTargetMsg(t)
  }
  expenseMsgs.value = updated
}, { deep: true })

// 切換「包含未通知記錄」或從一般訊息切回今日帳務模式時，立即重產已選對象的帳務預覽
watch(unnotifiedActive, () => {
  if (broadcastType.value === 'expense' && isViewingToday.value && selectedTargets.value.length) {
    refreshExpenseMsgs()
  }
})

// 開啟「隱藏未綁定 LINE」時，一併移除已勾選但未綁定 LINE 的對象
watch(hideUnboundLine, hide => {
  if (!hide) return
  const boundIds = new Set(parents.value.filter(hasAnyLine).map(p => p.id))
  selectedIds.value = selectedIds.value.filter(id => boundIds.has(id))
  selectedSecIds.value = selectedSecIds.value.filter(id => boundIds.has(id))
})

async function sendGeneral() {
  if (!selectedTargets.value.length || !customMessage.value.trim()) return
  sending.value = true
  try {
    const msg = customMessage.value.trim()
    const records = selectedTargets.value.map(t => ({
      parentId: t.parentId,
      parentName: t.name,
      lineUserId: t.lineUserId,
      message: msg
    }))
    const res = await broadcastService.send({ type: 'general', records })
    notifyResult(res)
    selectedIds.value = []
    selectedSecIds.value = []
    customMessage.value = ''
    selectedTemplateId.value = null
  } finally {
    sending.value = false
  }
}

async function sendExpense() {
  if (!selectedTargets.value.length) return
  sending.value = true
  try {
    const records = selectedTargets.value.map(t => ({
      parentId: t.parentId,
      parentName: t.name,
      lineUserId: t.lineUserId,
      message: expenseMsgs.value[t.key] || buildTargetMsg(t),
      transactionIds: getCoveredTransactionIds(t.parentId)
    }))
    const res = await broadcastService.send({ type: 'expense', records })
    notifyResult(res)
    selectedIds.value = []
    selectedSecIds.value = []
    expenseMsgs.value = {}
    if (res.successCount > 0) {
      await fetchDateData(expenseDate.value)
    }
  } finally {
    sending.value = false
  }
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
.mode-segment {
  display: inline-flex;
  align-items: center;
  gap: 2px;
  padding: 3px;
  height: 34px;
  border-radius: 8px;
  background-color: #eaedf2;
  border: 1px solid #e2e5ea;
}
.mode-segment-btn {
  display: inline-flex;
  align-items: center;
  gap: 5px;
  height: 26px;
  padding: 0 11px;
  border: none;
  border-radius: 6px;
  background: transparent;
  color: #5f6672;
  font-size: 12.5px;
  font-weight: 500;
  cursor: pointer;
  transition: background-color 0.15s ease, color 0.15s ease, box-shadow 0.15s ease;
}
.mode-segment-btn.is-active {
  background-color: #ffffff;
  color: var(--q-primary);
  font-weight: 600;
  box-shadow: 0 1px 2px rgba(0, 0, 0, 0.08);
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

/* ── 面板卡片 ── */
.panel-card {
  display: flex;
  flex-direction: column;
  border: 1px solid #e6e8ec;
  border-radius: 10px;
  overflow: hidden;
  background-color: #ffffff;
}
.panel-card-head {
  padding: 12px 14px;
  background-color: #f8f9fb;
  border-bottom: 1px solid #eaedf2;
}
.panel-card-body {
  padding: 14px;
  flex: 1 1 auto;
}
.panel-card-foot {
  padding: 10px 14px;
  background-color: #f8f9fb;
  border-top: 1px solid #eaedf2;
}
.mini-pill-btn {
  border: none;
  border-radius: 6px;
  padding: 3px 9px;
  font-size: 12px;
  font-weight: 600;
  background-color: #eaedf2;
  color: #4b525e;
  cursor: pointer;
}
.mini-pill-btn:hover {
  background-color: #dfe4ec;
}
.mini-pill-btn--primary {
  background-color: color-mix(in srgb, var(--q-primary) 12%, white);
  color: var(--q-primary);
}
.mini-pill-btn--primary:hover {
  background-color: color-mix(in srgb, var(--q-primary) 20%, white);
}

/* ── 篩選膠囊 ── */
.filter-search-box {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  height: 34px;
  padding: 0 10px;
  border-radius: 8px;
  background-color: #ffffff;
  border: 1px solid #dfe3e8;
  transition: border-color 0.15s ease;
}
.filter-search-box--full {
  display: flex;
  width: 100%;
}
.filter-search-box:focus-within,
.filter-search-box.is-filled {
  border-color: var(--q-primary);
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
.filter-pill {
  display: inline-flex;
  align-items: center;
  gap: 5px;
  height: 32px;
  padding: 0 10px;
  border-radius: 8px;
  border: 1px solid #dfe3e8;
  background-color: #ffffff;
  color: #4b525e;
  font-size: 12.5px;
  font-weight: 500;
  cursor: pointer;
  user-select: none;
  transition: background-color 0.15s ease, border-color 0.15s ease, color 0.15s ease;
}
.filter-pill:hover {
  background-color: #f0f2f5;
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
.pill-count-badge {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  min-width: 18px;
  height: 18px;
  padding: 0 5px;
  border-radius: 999px;
  font-size: 11px;
  font-weight: 700;
  background-color: #fff3e0;
  color: #c75b12;
}

/* ── 標籤與預覽 ── */
.warn-pill {
  display: inline-flex;
  align-items: center;
  gap: 3px;
  padding: 1px 7px;
  border-radius: 999px;
  font-size: 11px;
  font-weight: 600;
  background-color: #ffebee;
  color: #c62828;
}
.unnotified-pill {
  display: inline-flex;
  align-items: center;
  padding: 1px 7px;
  border-radius: 999px;
  font-size: 11px;
  font-weight: 600;
  background-color: #fff3e0;
  color: #c75b12;
}
.secondary-label {
  font-size: 12px;
  color: #00796b;
}
.balance-pill {
  display: inline-flex;
  align-items: center;
  padding: 2px 8px;
  border-radius: 999px;
  font-size: 12px;
  font-weight: 700;
}
.balance-pill--positive {
  background-color: #e8f5e9;
  color: #2e7d32;
}
.balance-pill--warning {
  background-color: #fff3e0;
  color: #c75b12;
}
.balance-pill--negative {
  background-color: #ffebee;
  color: #c62828;
}
.preview-box {
  background-color: #f8f9fb;
  border: 1px solid #eaedf2;
  border-radius: 9px;
  padding: 12px;
}
.target-chip {
  display: inline-flex;
  align-items: center;
  gap: 3px;
  padding: 2px 8px;
  border-radius: 6px;
  font-size: 12px;
  font-weight: 600;
}
.target-chip--primary {
  background-color: color-mix(in srgb, var(--q-primary) 11%, white);
  color: var(--q-primary);
}
.target-chip--secondary {
  background-color: #e0f2f1;
  color: #00695c;
}
.expense-target-block {
  padding-bottom: 12px;
  border-bottom: 1px dashed #e6e8ec;
}
.expense-target-block:last-child {
  padding-bottom: 0;
  border-bottom: none;
}
.empty-state-box {
  text-align: center;
  padding: 48px 16px;
  border: 1px dashed #dfe3e8;
  border-radius: 10px;
  background-color: #fafbfc;
}
.empty-state-box--compact {
  padding: 32px 16px;
}
/* LINE 泡泡風格預覽：保留換行、限制寬度 */
.bubble-preview {
  white-space: pre-wrap;
  word-break: break-word;
  max-width: 85%;
  padding: 10px 14px;
  border-radius: 14px;
  background: #9ee27a;
  color: #1a1a1a;
  line-height: 1.5;
  box-shadow: 0 1px 2px rgba(0, 0, 0, 0.12);
}
</style>

<style>
/* ── 發送訊息暗黑模式 ── */
body.body--dark .mode-segment {
  background-color: #303132;
  border-color: #3e4042;
}
body.body--dark .mode-segment-btn {
  color: #9a9da1;
}
body.body--dark .mode-segment-btn.is-active {
  background-color: #242526;
  color: var(--q-primary);
}
body.body--dark .panel-card {
  background-color: #242526;
  border-color: #3a3b3c;
}
body.body--dark .panel-card-head,
body.body--dark .panel-card-foot {
  background-color: #2b2c2e;
  border-color: #3a3b3c;
}
body.body--dark .mini-pill-btn {
  background-color: #333538;
  color: #d0d3d8;
}
body.body--dark .mini-pill-btn--primary {
  background-color: color-mix(in srgb, var(--q-primary) 20%, #242526);
  color: var(--q-primary);
}
body.body--dark .warn-pill {
  background-color: rgba(244, 67, 54, 0.2);
  color: #e57373;
}
body.body--dark .unnotified-pill,
body.body--dark .pill-count-badge {
  background-color: rgba(255, 152, 0, 0.2);
  color: #ffb74d;
}
body.body--dark .secondary-label {
  color: #80cbc4;
}
body.body--dark .preview-box {
  background-color: #1c1d1f;
  border-color: #3a3b3c;
}
body.body--dark .target-chip--primary {
  background-color: color-mix(in srgb, var(--q-primary) 20%, #242526);
}
body.body--dark .target-chip--secondary {
  background-color: rgba(38, 166, 154, 0.2);
  color: #80cbc4;
}
body.body--dark .expense-target-block {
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
body.body--dark .bubble-preview {
  background: #6bbf59;
  color: #0a0a0a;
}
</style>
