<template>
  <q-page padding>
    <q-inner-loading :showing="loading" label="載入中..." />

    <!-- ══ 第一列：柔和工具列卡片 ══ -->
    <div class="page-toolbar q-mb-md">
      <div class="toolbar-left">
        <span class="toolbar-title">家長管理</span>
        <span class="status-pill">
          <span class="status-dot" />
          共 {{ parents.length }} 位家長
        </span>
        <span class="toolbar-subtitle gt-xs">餘額為全家共用的餐費帳戶</span>
      </div>

      <div class="toolbar-actions">
        <q-btn
          unelevated
          no-caps
          color="primary"
          icon="person_add"
          label="新增家長"
          class="toolbar-btn-primary"
          @click="openAdd"
        />
      </div>
    </div>

    <!-- 未綁定的 LINE 好友提示 -->
    <div v-if="unlinkedContacts.length" class="soft-hint-banner soft-hint-banner--info q-mb-md">
      <q-icon name="link" color="primary" size="18px" class="q-mr-sm" />
      <div class="text-body2 col">
        有 <b>{{ unlinkedContacts.length }}</b> 位已加 LINE 好友但尚未綁定對象。編輯家長時可在「LINE 聯絡人」選單帶入，或至「訊息系統 → LINE 好友」直接綁定。
      </div>
      <q-btn
        flat
        dense
        no-caps
        color="primary"
        label="前往 LINE 好友"
        icon-right="arrow_forward"
        to="/broadcast/friends"
        class="q-ml-sm"
      />
    </div>

    <!-- 搜尋膠囊列 -->
    <div v-if="parents.length" class="page-filterbar q-mb-sm">
          <div class="filter-controls">
            <div class="filter-search-box" :class="{ 'is-filled': !!search }">
              <q-icon name="search" size="16px" class="filter-search-icon" />
              <input
                v-model="search"
                type="text"
                placeholder="搜尋家長姓名或電話..."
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
          </div>
          <span class="filter-count">
            {{ search?.trim() ? `符合 ${filtered.length} / ${parents.length} 位` : `共 ${filtered.length} 位` }}
          </span>
        </div>

        <!-- 空狀態 -->
        <div v-if="!loading && !filtered.length" class="empty-state-box">
          <q-icon name="people_outline" size="52px" class="q-mb-sm text-grey-5" />
          <div class="text-subtitle1 text-grey-7">
            {{ parents.length ? '沒有符合條件的家長' : '尚無家長資料，點擊右上角「新增家長」' }}
          </div>
        </div>

        <!-- 手機：卡片 -->
        <template v-else-if="$q.screen.lt.md">
          <div v-for="p in filtered" :key="p.id" class="data-mobile-card q-mb-sm">
            <div class="row items-start no-wrap q-mb-xs">
              <div class="col">
                <div class="row items-center q-gutter-xs">
                  <span class="text-subtitle2 text-weight-bold">{{ p.name }}</span>
                  <span v-if="p.lineUserId" class="line-pill line-pill--linked">
                    <q-icon name="link" size="12px" />已綁 LINE
                  </span>
                  <span v-else class="line-pill line-pill--unlinked">未綁 LINE</span>
                </div>
                <div class="text-body2 text-grey-7 q-mt-xs">
                  <q-icon name="phone" size="14px" class="q-mr-xs" />{{ p.phone || '—' }}
                  <span v-if="p.lineUserId && contactMap[p.lineUserId]" class="q-ml-sm text-caption text-grey-7">
                    · {{ contactMap[p.lineUserId] }}
                  </span>
                </div>
              </div>
              <div class="row items-center no-wrap q-gutter-xs q-ml-xs">
                <q-btn flat round dense size="sm" icon="edit" class="row-icon-btn" @click="openEdit(p)">
                  <q-tooltip>編輯</q-tooltip>
                </q-btn>
                <q-btn flat round dense size="sm" icon="archive" class="row-icon-btn" @click="confirmArchive(p)">
                  <q-tooltip>封存家長</q-tooltip>
                </q-btn>
              </div>
            </div>

            <div class="row items-center q-gutter-xs q-mb-xs">
              <span v-for="s in p.students" :key="s.id" class="student-pill">
                {{ s.name }}
              </span>
              <span v-if="!p.students.length" class="text-caption text-grey-5">尚無在籍學生</span>
            </div>

            <div v-if="p.secondaryName || p.secondaryLineUserId" class="row items-center q-gutter-xs text-caption text-grey-7 q-mb-xs">
              <q-icon name="group_add" size="14px" />
              <span>次要家長：{{ p.secondaryName || '(未命名)' }}</span>
              <span v-if="p.secondaryLineUserId" class="line-pill line-pill--teal">LINE</span>
              <span v-else class="line-pill line-pill--unlinked">未綁</span>
            </div>

            <div class="data-card-footer">
              <div class="row items-center q-gutter-xs">
                <span class="text-caption text-grey-7">家庭餘額</span>
                <span class="balance-pill" :class="`balance-pill--${balanceColor(p.balance)}`">
                  ${{ p.balance }}
                </span>
              </div>
              <div class="row items-center q-gutter-xs">
                <q-btn unelevated no-caps dense icon="savings" label="儲值" class="card-action-btn card-action-btn--primary" @click="openTopup(p)" />
                <q-btn
                  unelevated
                  no-caps
                  dense
                  icon="undo"
                  label="退費"
                  class="card-action-btn card-action-btn--danger"
                  :disable="!(p.balance > 0)"
                  @click="openRefund(p)"
                />
                <q-btn unelevated no-caps dense icon="history" label="記錄" class="card-action-btn" @click="openDetail(p)" />
              </div>
            </div>
          </div>
        </template>

        <!-- 桌機：表格 -->
        <div v-else class="data-table-wrap">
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
            <template #body-cell-line="props">
              <q-td :props="props" class="text-center">
                <span v-if="props.row.lineUserId" class="line-pill line-pill--linked">已綁</span>
                <span v-else class="line-pill line-pill--unlinked">未綁</span>
              </q-td>
            </template>
            <template #body-cell-lineName="props">
              <q-td :props="props">
                <span v-if="contactMap[props.row.lineUserId]" class="text-grey-8">
                  {{ contactMap[props.row.lineUserId] }}
                </span>
                <span v-else class="text-grey-4">—</span>
              </q-td>
            </template>
            <template #body-cell-secondary="props">
              <q-td :props="props">
                <template v-if="props.row.secondaryName || props.row.secondaryLineUserId">
                  <span class="text-grey-8">{{ props.row.secondaryName || '(未命名)' }}</span>
                  <span v-if="props.row.secondaryLineUserId" class="line-pill line-pill--teal q-ml-xs">LINE</span>
                </template>
                <span v-else class="text-grey-4">—</span>
              </q-td>
            </template>
            <template #body-cell-students="props">
              <q-td :props="props">
                <div v-if="props.row.students.length" class="row items-center q-gutter-xs">
                  <span v-for="s in props.row.students" :key="s.id" class="student-pill">
                    {{ s.name }}<span class="student-pill-grade">{{ s.grade }}年</span>
                  </span>
                </div>
                <span v-else class="text-grey-4">—</span>
              </q-td>
            </template>
            <template #body-cell-balance="props">
              <q-td :props="props">
                <span class="balance-pill" :class="`balance-pill--${balanceColor(props.row.balance)}`">
                  ${{ props.row.balance }}
                </span>
              </q-td>
            </template>
            <template #body-cell-actions="props">
              <q-td :props="props" class="text-right">
                <div class="row items-center justify-end no-wrap q-gutter-xs">
                  <q-btn flat dense round size="sm" icon="savings" class="row-icon-btn row-icon-btn--accent" @click="openTopup(props.row)">
                    <q-tooltip>儲值</q-tooltip>
                  </q-btn>
                  <q-btn
                    flat
                    dense
                    round
                    size="sm"
                    icon="undo"
                    class="row-icon-btn row-icon-btn--danger"
                    :disable="!(props.row.balance > 0)"
                    @click="openRefund(props.row)"
                  >
                    <q-tooltip>退費</q-tooltip>
                  </q-btn>
                  <q-btn flat dense round size="sm" icon="history" class="row-icon-btn" @click="openDetail(props.row)">
                    <q-tooltip>消費記錄</q-tooltip>
                  </q-btn>
                  <q-btn flat dense round size="sm" icon="edit" class="row-icon-btn" @click="openEdit(props.row)">
                    <q-tooltip>編輯</q-tooltip>
                  </q-btn>
                  <q-btn flat dense round size="sm" icon="archive" class="row-icon-btn" @click="confirmArchive(props.row)">
                    <q-tooltip>封存家長</q-tooltip>
                  </q-btn>
                </div>
              </q-td>
            </template>
          </q-table>
        </div>

    <!-- ══════ 新增 / 編輯家長 Dialog（統一分區圓角白卡風格）══════ -->
    <q-dialog v-model="showDialog" persistent :maximized="$q.screen.lt.sm">
      <q-card class="modern-dialog-card modern-dialog-card--form">
        <q-card-section class="modern-dialog-header">
          <span class="text-subtitle1 text-weight-bold">{{ isEdit ? '編輯家長' : '新增家長' }}</span>
          <q-space />
          <q-btn icon="close" flat round dense size="sm" class="text-grey-6" v-close-popup />
        </q-card-section>

        <q-form @submit.prevent="save">
          <q-card-section class="modern-dialog-body">
            <!-- 主要家長資料 -->
            <div class="modern-dialog-section q-gutter-y-sm">
              <div class="section-mini-label">主要家長與 LINE 綁定</div>
              <q-input
                v-model="form.name"
                label="家長姓名 *"
                outlined
                dense
                :rules="[v => !!v || '請填寫姓名']"
              />
              <q-input
                v-model="form.phone"
                label="聯絡電話"
                outlined
                dense
                hint="作為防止重複的依據，建議填寫"
              />
              <q-select
                :model-value="null"
                :options="contactOptions"
                label="從 LINE 聯絡人帶入"
                outlined
                dense
                emit-value
                map-options
                :disable="!contacts.length"
                :hint="contacts.length ? '' : '尚無 LINE 好友（需先有人加好友才能選）'"
                @update:model-value="onPickContact"
              />
              <q-input
                v-model="form.lineUserId"
                label="LINE 用戶 ID"
                outlined
                dense
                clearable
                hint="從上面選好友帶入，或貼上 U 開頭的 userId（共用此帳號）"
              />
              <div v-if="linkedContactName" class="soft-hint-banner soft-hint-banner--positive">
                <q-icon name="check_circle" color="positive" size="18px" class="q-mr-xs" />
                <span class="text-positive text-weight-medium text-caption">已綁 LINE：{{ linkedContactName }}</span>
              </div>
            </div>

            <!-- 次要家長（選填） -->
            <div class="modern-dialog-section q-gutter-y-sm">
              <div class="section-mini-label">次要家長（選填）</div>
              <div class="text-caption text-grey-6">發送訊息時會多送一份給對方，不影響餘額與儲值</div>
              <q-input
                v-model="form.secondaryName"
                label="次要家長姓名"
                outlined
                dense
                clearable
                hint="供辨識，如「王媽媽」"
              />
              <q-select
                :model-value="null"
                :options="contactOptions"
                label="次要家長：從 LINE 聯絡人帶入"
                outlined
                dense
                emit-value
                map-options
                :disable="!contacts.length"
                :hint="contacts.length ? '' : '尚無 LINE 好友（需先有人加好友才能選）'"
                @update:model-value="onPickSecondaryContact"
              />
              <q-input
                v-model="form.secondaryLineUserId"
                label="次要家長 LINE 用戶 ID"
                outlined
                dense
                clearable
                hint="從上面選好友帶入，或貼上 U 開頭的 userId"
              />
            </div>

            <div v-if="isEdit && editingStudents.length" class="soft-hint-banner soft-hint-banner--warning">
              <q-icon name="info" color="orange-7" size="16px" class="q-mr-xs" />
              <span class="text-caption">
                修改後會同步更新名下 {{ editingStudents.length }} 位學生的家長資料：{{ editingStudents.map(s => s.name).join('、') }}
              </span>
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
              :label="isEdit ? '更新' : '新增'"
              class="toolbar-btn-primary"
            />
          </q-card-actions>
        </q-form>
      </q-card>
    </q-dialog>

    <!-- ══════ 儲值 Dialog ══════ -->
    <q-dialog v-model="showTopup" persistent>
      <q-card class="modern-dialog-card modern-dialog-card--narrow">
        <q-card-section class="modern-dialog-header">
          <div class="row items-center no-wrap q-gutter-sm">
            <span class="text-subtitle1 text-weight-bold">餐費儲值</span>
            <span class="dialog-chip">{{ topupTarget?.name }}</span>
          </div>
          <q-space />
          <q-btn icon="close" flat round dense size="sm" class="text-grey-6" v-close-popup />
        </q-card-section>

        <q-form @submit.prevent="doTopup">
          <q-card-section class="modern-dialog-body">
            <div class="modern-dialog-section q-gutter-y-sm">
              <div class="row items-center justify-between q-pb-xs">
                <span class="text-caption text-grey-7">目前家庭餘額</span>
                <span class="balance-pill" :class="`balance-pill--${balanceColor(balances[topupTarget?.id])}`">
                  ${{ balances[topupTarget?.id] ?? 0 }}
                </span>
              </div>
              <q-input
                v-model.number="topupAmount"
                label="儲值金額 *"
                outlined
                dense
                type="number"
                prefix="$"
                autofocus
                :rules="[v => v > 0 || '請輸入正確金額']"
              />
              <q-input v-model="topupNote" label="備註（如：七月儲值）" outlined dense />
            </div>
          </q-card-section>

          <q-card-actions align="right" class="modern-dialog-footer">
            <q-btn unelevated no-caps label="取消" class="toolbar-btn-secondary" :disable="topupSaving" v-close-popup />
            <q-btn
              type="submit"
              unelevated
              no-caps
              color="primary"
              icon="savings"
              label="確認儲值"
              :loading="topupSaving"
              :disable="topupSaving"
              class="toolbar-btn-primary"
            />
          </q-card-actions>
        </q-form>
      </q-card>
    </q-dialog>

    <!-- ══════ 退費 Dialog ══════ -->
    <q-dialog v-model="showRefund" persistent>
      <q-card class="modern-dialog-card modern-dialog-card--narrow">
        <q-card-section class="modern-dialog-header">
          <div class="row items-center no-wrap q-gutter-sm">
            <span class="text-subtitle1 text-weight-bold">餐費退費</span>
            <span class="dialog-chip">{{ refundTarget?.name }}</span>
          </div>
          <q-space />
          <q-btn icon="close" flat round dense size="sm" class="text-grey-6" v-close-popup />
        </q-card-section>

        <q-form @submit.prevent="doRefund">
          <q-card-section class="modern-dialog-body">
            <div class="modern-dialog-section q-gutter-y-sm">
              <div class="row items-center justify-between q-pb-xs">
                <span class="text-caption text-grey-7">目前家庭餘額</span>
                <span class="balance-pill" :class="`balance-pill--${balanceColor(refundBalance)}`">
                  ${{ refundBalance }}
                </span>
              </div>
              <q-input
                v-model.number="refundAmount"
                label="退費金額 *"
                outlined
                dense
                type="number"
                prefix="$"
                :rules="[v => v > 0 || '請輸入正確金額', v => v <= refundBalance || '不可超過目前餘額']"
              >
                <template #append>
                  <button type="button" class="refund-all-btn" @click="refundAmount = refundBalance">
                    全退
                  </button>
                </template>
              </q-input>
              <q-input v-model="refundNote" label="備註（如：現金退回）" outlined dense />
              <div class="row items-center justify-between text-caption text-grey-7 q-pt-xs">
                <span>退費後餘額</span>
                <span class="text-weight-bold">${{ refundBalance - (Number(refundAmount) || 0) }}</span>
              </div>
            </div>
          </q-card-section>

          <q-card-actions align="right" class="modern-dialog-footer">
            <q-btn unelevated no-caps label="取消" class="toolbar-btn-secondary" v-close-popup />
            <q-btn
              type="submit"
              unelevated
              no-caps
              color="negative"
              icon="undo"
              label="確認退費"
              :loading="refunding"
              class="toolbar-btn-primary"
            />
          </q-card-actions>
        </q-form>
      </q-card>
    </q-dialog>

    <!-- ══════ 消費記錄 Dialog（頂部固定家庭餘額，下方獨立捲動）══════ -->
    <q-dialog v-model="showDetail" :maximized="$q.screen.lt.sm">
      <q-card class="modern-dialog-card modern-dialog-card--wide detail-dialog-card">
        <q-card-section class="modern-dialog-header">
          <div class="row items-center no-wrap q-gutter-sm">
            <span class="text-subtitle1 text-weight-bold">{{ detailParent?.name }}</span>
            <span class="dialog-chip">{{ detailParent?.phone || '未填電話' }}</span>
          </div>
          <q-space />
          <q-btn icon="close" flat round dense size="sm" class="text-grey-6" v-close-popup />
        </q-card-section>

        <!-- 固定於頂端：家庭餘額 + 兄弟姊妹篩選 -->
        <q-card-section class="detail-dialog-sticky">
          <div class="modern-dialog-section">
            <div class="row items-center justify-between">
              <span class="text-body2 text-grey-7">家庭餘額</span>
              <span
                class="text-h5 text-weight-bold"
                :class="'text-' + balanceColor(balances[detailParent?.id])"
              >
                ${{ balances[detailParent?.id] ?? 0 }}
              </span>
            </div>

            <div v-if="detailKids.length >= 2" class="chip-filter-bar summary-top-divider q-pt-sm q-mt-sm">
              <button
                v-for="opt in detailFilterOptions"
                :key="opt.value"
                type="button"
                class="month-chip"
                :class="{ 'is-active': detailFilter === opt.value }"
                @click="detailFilter = opt.value"
              >
                {{ opt.label }}
              </button>
            </div>
          </div>
        </q-card-section>

        <!-- 僅下方消費記錄捲動 -->
        <q-card-section class="detail-dialog-scroll">
          <div v-if="filteredDetailTransactions.length" class="modern-dialog-section">
            <div
              v-for="(tx, idx) in filteredDetailTransactions"
              :key="tx.id"
              class="tx-entry"
              :class="{ 'is-last': idx === filteredDetailTransactions.length - 1 }"
            >
              <div class="row items-center no-wrap q-gutter-sm">
                <q-icon
                  :name="tx.type === 'topup' ? 'add_circle' : tx.type === 'refund' ? 'undo' : 'remove_circle'"
                  :color="tx.type === 'topup' ? 'positive' : 'negative'"
                  size="18px"
                />
                <div class="col" style="min-width: 0">
                  <div class="text-body2">
                    <span v-if="tx.type === 'deduct'" class="tx-kid-tag q-mr-xs">
                      {{ txStudentName(tx) }}
                    </span>
                    <span>{{ tx.note }}</span>
                  </div>
                  <div class="text-caption text-grey-6">{{ tx.datetime || tx.date }}</div>
                </div>
                <span
                  class="text-subtitle2 text-weight-bold"
                  :class="tx.type === 'topup' ? 'text-positive' : 'text-negative'"
                >
                  {{ tx.type === 'topup' ? '+' : '' }}{{ tx.amount }}
                </span>
              </div>
            </div>
          </div>

          <div v-else class="modern-dialog-section text-center text-grey q-pa-lg">
            <q-icon name="receipt_long" size="42px" class="q-mb-xs" /><br />
            尚無消費記錄
          </div>
        </q-card-section>

        <q-card-actions align="right" class="modern-dialog-footer">
          <q-btn unelevated no-caps label="關閉" class="toolbar-btn-secondary" v-close-popup />
        </q-card-actions>
      </q-card>
    </q-dialog>
  </q-page>
</template>

<script setup>
import { ref, computed, onMounted } from 'vue'
import { useQuasar } from 'quasar'
import { parentService } from '../services/parentService'
import { studentService } from '../services/studentService'
import { mealService } from '../services/mealService'
import { lineContactService } from '../services/lineContactService'
import { restaurantService } from '../services/restaurantService'
import { roundMoney } from '../lib/money'

const $q = useQuasar()
const loading = ref(true)

const parents = ref([])
const students = ref([])
const restaurants = ref([])
const balances = ref({})
const allTransactions = ref([])
const contacts = ref([])
const search = ref('')

const columns = [
  { name: 'name',     label: '家長',     field: 'name',  align: 'left', sortable: true },
  { name: 'phone',    label: '電話',     field: 'phone', align: 'left' },
  { name: 'line',     label: 'LINE',     field: 'lineUserId', align: 'center' },
  { name: 'lineName', label: 'LINE 名稱', field: 'lineUserId', align: 'left' },
  { name: 'secondary', label: '次要家長', field: 'secondaryName', align: 'left' },
  { name: 'students', label: '名下學生', field: 'students', align: 'left' },
  { name: 'balance',  label: '家庭餘額', field: 'balance', align: 'left', sortable: true },
  { name: 'actions',  label: '操作',     field: 'actions', align: 'right', style: 'width: 184px' },
]

function balanceColor(b) {
  const v = b ?? 0
  if (v >= 300) return 'positive'
  if (v >= 100) return 'warning'
  return 'negative'
}

const studentsByParent = computed(() => {
  const map = {}
  for (const s of students.value) {
    if (!map[s.parentId]) map[s.parentId] = []
    map[s.parentId].push(s)
  }
  return map
})

const rows = computed(() =>
  parents.value.map(p => ({
    ...p,
    students: studentsByParent.value[p.id] || [],
    balance: balances.value[p.id] ?? 0,
  }))
)

const filtered = computed(() => {
  const q = search.value?.trim().toLowerCase()
  let list = rows.value
  if (q) list = list.filter(p => p.name.toLowerCase().includes(q) || (p.phone || '').includes(q))
  return [...list].sort((a, b) => a.name.localeCompare(b.name, 'zh-TW'))
})

async function loadAll() {
  ;[parents.value, students.value, balances.value, allTransactions.value, contacts.value, restaurants.value] = await Promise.all([
    parentService.getAll(),
    studentService.getAll(),
    mealService.getAllBalances(),
    mealService.getAllTransactions(),
    lineContactService.getAll().catch(() => []),
    restaurantService.getAll().catch(() => []),
  ])
}

const unlinkedContacts = computed(() =>
  contacts.value.filter(c => !c.linkedParentId && !c.linkedRestaurantId)
)

// 編輯時可選的 LINE 聯絡人：全部列出，已綁其他家長或餐廳的標注
const contactOptions = computed(() => {
  const parentMap = Object.fromEntries(parents.value.map(p => [p.id, p.name]))
  const restaurantMap = Object.fromEntries(restaurants.value.map(r => [r.id, r.name]))
  return contacts.value.map(c => {
    const isSelf = c.linkedParentId === form.value.id
    const tags = []
    if (c.isFollowing === false) tags.push('已封鎖')
    if (!isSelf && c.linkedParentId && parentMap[c.linkedParentId]) tags.push(`已綁：${parentMap[c.linkedParentId]}`)
    if (c.linkedRestaurantId && restaurantMap[c.linkedRestaurantId]) tags.push(`餐廳：${restaurantMap[c.linkedRestaurantId]}`)
    if (c.notes) tags.push(c.notes)
    const suffix = tags.length ? ` (${tags.join('、')})` : ''
    return { label: `${c.displayName || '(未命名)'}${suffix} ・ ${c.userId.slice(0, 12)}…`, value: c.userId }
  })
})
const contactMap = computed(() =>
  Object.fromEntries(contacts.value.map(c => [c.userId, c.displayName || '']))
)

const linkedContactName = computed(() => {
  if (!form.value.lineUserId) return null
  return contactMap.value[form.value.lineUserId] || null
})

function onPickContact(userId) {
  if (userId) form.value.lineUserId = userId
}

function onPickSecondaryContact(userId) {
  if (!userId) return
  form.value.secondaryLineUserId = userId
  // 沒填次要姓名時，帶入該聯絡人的顯示名稱方便辨識
  if (!form.value.secondaryName) form.value.secondaryName = contactMap.value[userId] || ''
}

const txByParent = computed(() => {
  const map = {}
  for (const tx of allTransactions.value) {
    if (!map[tx.parentId]) map[tx.parentId] = []
    map[tx.parentId].push(tx)
  }
  for (const id of Object.keys(map)) {
    map[id].sort((a, b) => (b.datetime || b.date).localeCompare(a.datetime || a.date))
  }
  return map
})

onMounted(async () => {
  try { await loadAll() } finally { loading.value = false }
})

// ── 新增/編輯 ──
const showDialog = ref(false)
const isEdit = ref(false)
const form = ref({ id: null, name: '', phone: '', lineUserId: '', secondaryName: '', secondaryLineUserId: '' })

const editingStudents = computed(() =>
  isEdit.value && form.value.id ? (studentsByParent.value[form.value.id] || []) : []
)

function openAdd() {
  isEdit.value = false
  form.value = { id: null, name: '', phone: '', lineUserId: '', secondaryName: '', secondaryLineUserId: '' }
  showDialog.value = true
}

function openEdit(p) {
  isEdit.value = true
  form.value = {
    id: p.id, name: p.name, phone: p.phone || '', lineUserId: p.lineUserId || '',
    secondaryName: p.secondaryName || '', secondaryLineUserId: p.secondaryLineUserId || ''
  }
  showDialog.value = true
}

async function save() {
  // 電話防重複：若有人用同電話且不是自己，擋下
  if (form.value.phone) {
    const existing = await parentService.findByPhone(form.value.phone)
    if (existing && existing.id !== form.value.id) {
      $q.notify({ message: `此電話已是「${existing.name}」，請改用其他電話`, color: 'negative', icon: 'error' })
      return
    }
  }

  const payload = {
    name: form.value.name, phone: form.value.phone, lineUserId: form.value.lineUserId,
    secondaryName: form.value.secondaryName || '', secondaryLineUserId: form.value.secondaryLineUserId || ''
  }
  let pid = form.value.id
  if (isEdit.value) {
    await parentService.update(pid, payload)
    $q.notify({ message: '家長資料已更新（名下學生自動同步）', color: 'positive', icon: 'check' })
  } else {
    const created = await parentService.create(payload)
    pid = created.id
    $q.notify({ message: '家長新增成功', color: 'positive', icon: 'check' })
  }

  // 同步 LINE 聯絡人綁定（允許多個家長共用同一 userId，只更新 linked_parent_id 到此家長）
  if (form.value.lineUserId && contacts.value.some(c => c.userId === form.value.lineUserId)) {
    await lineContactService.link(form.value.lineUserId, pid)
  }

  showDialog.value = false
  await loadAll()
}

// ── 儲值 ──
const showTopup = ref(false)
const topupTarget = ref(null)
const topupAmount = ref(200)
const topupNote = ref('')
const topupSaving = ref(false)

function openTopup(p) {
  topupTarget.value = p
  topupAmount.value = 200
  topupNote.value = ''
  showTopup.value = true
}

async function doTopup() {
  if (topupSaving.value) return
  topupSaving.value = true
  try {
    await mealService.topup(topupTarget.value.id, topupAmount.value, topupNote.value || `儲值 $${topupAmount.value}`)
    ;[balances.value, allTransactions.value] = await Promise.all([
      mealService.getAllBalances(),
      mealService.getAllTransactions(),
    ])
    showTopup.value = false
    $q.notify({
      message: `儲值成功！${topupTarget.value.name} 餘額 $${balances.value[topupTarget.value.id]}`,
      color: 'positive', icon: 'savings',
    })
  } catch (err) {
    $q.notify({ message: `儲值失敗：${err?.message || err}`, color: 'negative', icon: 'error' })
  } finally {
    topupSaving.value = false
  }
}

// ── 退費 ──
const showRefund = ref(false)
const refundTarget = ref(null)
const refundAmount = ref(0)
const refundNote = ref('')
const refunding = ref(false)
const refundBalance = computed(() => balances.value[refundTarget.value?.id] ?? 0)

function openRefund(p) {
  refundTarget.value = p
  refundAmount.value = balances.value[p.id] ?? 0   // 預設全額退
  refundNote.value = ''
  showRefund.value = true
}

let refundConfirmOpen = false

async function doRefund() {
  if (refunding.value || refundConfirmOpen) return
  const amount = roundMoney(Number(refundAmount.value))
  const p = refundTarget.value
  if (!p || !Number.isFinite(amount) || amount <= 0 || amount > refundBalance.value) return
  refundConfirmOpen = true
  const remaining = roundMoney(refundBalance.value - amount)
  $q.dialog({
    title: '確認退費',
    message: `退還 $${amount} 給 ${p.name}？退費後餘額為 $${remaining}。`,
    cancel: true,
    ok: { color: 'negative', label: '確認退費' },
  }).onOk(async () => {
    if (refunding.value) return
    refunding.value = true
    try {
      // 送出前再次抓取最新餘額，防止多分頁重複退費造成透支
      const latestBalance = await mealService.getBalance(p.id)
      if (amount > latestBalance) {
        balances.value = { ...balances.value, [p.id]: latestBalance }
        $q.notify({
          message: `餘額已變動（目前 $${latestBalance}），無法退還 $${amount}`,
          color: 'warning', icon: 'warning',
        })
        return
      }
      await mealService.refund(p.id, amount, refundNote.value || `退費 $${amount}（現金退回）`)
      ;[balances.value, allTransactions.value] = await Promise.all([
        mealService.getAllBalances(),
        mealService.getAllTransactions(),
      ])
      showRefund.value = false
      $q.notify({
        message: `已退費 $${amount} 給 ${p.name}，餘額 $${balances.value[p.id] ?? 0}`,
        color: 'positive', icon: 'undo',
      })
    } catch (e) {
      $q.notify({ message: `退費失敗：${e.message || e}`, color: 'negative' })
    } finally {
      refunding.value = false
    }
  }).onDismiss(() => {
    refundConfirmOpen = false
  })
}

// ── 消費記錄 ──
const showDetail = ref(false)
const detailParent = ref(null)
const detailTransactions = ref([])
const detailFilter = ref('all')   // 'all' | studentId | 'money'（儲值與退費）

// 封存／已刪除學生的姓名（只供消費記錄顯示，開記錄時才載入一次）
const otherStudentNames = ref({})
let otherStudentNamesLoaded = false
async function ensureOtherStudentNames() {
  if (otherStudentNamesLoaded) return
  try {
    const [archived, deleted] = await Promise.all([studentService.getArchived(), studentService.getDeleted()])
    otherStudentNames.value = Object.fromEntries([...archived, ...deleted].map(s => [s.id, s.name]))
    otherStudentNamesLoaded = true
  } catch {
    // 載入失敗就只顯示在籍學生姓名，不擋記錄
  }
}

function studentName(id) {
  return students.value.find(s => s.id === id)?.name ?? otherStudentNames.value[id]
}

// 扣款沒有 studentId = 學生已被永久刪除（FK set null）
function txStudentName(tx) {
  if (!tx.studentId) return '(已刪除學生)'
  return studentName(tx.studentId) ?? '(已刪除學生)'
}

// 這個家長有消費紀錄或在籍的孩子
const detailKids = computed(() => {
  const ids = new Set((studentsByParent.value[detailParent.value?.id] || []).map(s => s.id))
  for (const tx of detailTransactions.value) {
    if (tx.type === 'deduct' && tx.studentId) ids.add(tx.studentId)
  }
  return [...ids].map(id => ({ id, name: studentName(id) ?? '(已刪除學生)' }))
})

const detailFilterOptions = computed(() => [
  { label: '全部', value: 'all' },
  ...detailKids.value.map(k => ({ label: k.name, value: k.id })),
  { label: '儲值與退費', value: 'money' },
])

const filteredDetailTransactions = computed(() => {
  const f = detailFilter.value
  if (f === 'all') return detailTransactions.value
  if (f === 'money') return detailTransactions.value.filter(tx => tx.type !== 'deduct')
  return detailTransactions.value.filter(tx => tx.type === 'deduct' && tx.studentId === f)
})

function openDetail(p) {
  detailParent.value = p
  detailTransactions.value = txByParent.value[p.id] || []
  detailFilter.value = 'all'
  showDetail.value = true
  ensureOtherStudentNames()
}

// ── 封存家長 ──
function confirmArchive(p) {
  const childNames = (studentsByParent.value[p.id] || []).map(s => s.name).join('、')
  const msg = childNames
    ? `確定要封存「${p.name}」？名下學生（${childNames}）仍在籍，封存後新增學生時將無法選擇此家長。`
    : `確定要封存「${p.name}」？封存後不會出現在學生的家長選單中，可至封存記錄恢復。`
  $q.dialog({
    title: '封存家長',
    message: msg,
    cancel: { flat: true, label: '取消' },
    ok: { color: 'warning', label: '封存' },
    persistent: true
  }).onOk(async () => {
    await parentService.archive(p.id)
    parents.value = parents.value.filter(x => x.id !== p.id)
    $q.notify({ message: `${p.name} 已封存`, color: 'warning', icon: 'archive' })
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
.toolbar-subtitle {
  font-size: 12.5px;
  color: #7a828f;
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

/* ── 提示橫幅 ── */
.soft-hint-banner {
  display: flex;
  align-items: center;
  padding: 10px 14px;
  border-radius: 10px;
  border: 1px solid transparent;
}
.soft-hint-banner--info {
  background-color: color-mix(in srgb, var(--q-primary) 7%, white);
  border-color: color-mix(in srgb, var(--q-primary) 22%, white);
  color: #3c424d;
}
.soft-hint-banner--positive {
  background-color: #edf7ed;
  border-color: #c8e6c9;
  padding: 8px 12px;
}
.soft-hint-banner--warning {
  background-color: #fff8e1;
  border-color: #ffe0b2;
  color: #7c4a03;
  padding: 8px 12px;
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
  width: 240px;
  padding: 0 10px;
  border-radius: 8px;
  background-color: #f4f6f8;
  border: 1px solid #e2e5ea;
  transition: border-color 0.15s ease, background-color 0.15s ease;
}
.filter-search-box--wide {
  width: 270px;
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
  .filter-search-box,
  .filter-search-box--wide {
    width: 100%;
  }
}

/* ── 列表、膠囊標籤與手機卡片 ── */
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
.data-card-footer {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
  margin-top: 10px;
  padding-top: 8px;
  border-top: 1px dashed #e6e8ec;
}
.line-pill {
  display: inline-flex;
  align-items: center;
  gap: 3px;
  padding: 2px 8px;
  border-radius: 999px;
  font-size: 11.5px;
  font-weight: 600;
  white-space: nowrap;
}
.line-pill--linked {
  background-color: #e8f5e9;
  color: #2e7d32;
}
.line-pill--unlinked {
  background-color: #f0f2f5;
  color: #7a828f;
}
.line-pill--teal {
  background-color: #e0f2f1;
  color: #00695c;
}
.student-pill {
  display: inline-flex;
  align-items: center;
  gap: 4px;
  padding: 1px 8px;
  border-radius: 6px;
  font-size: 12px;
  font-weight: 600;
  color: var(--q-primary);
  background-color: color-mix(in srgb, var(--q-primary) 9%, white);
  border: 1px solid color-mix(in srgb, var(--q-primary) 26%, white);
  white-space: nowrap;
}
.student-pill-grade {
  font-size: 11px;
  font-weight: 500;
  opacity: 0.72;
}
.balance-pill {
  display: inline-flex;
  align-items: center;
  padding: 2px 9px;
  border-radius: 999px;
  font-size: 12.5px;
  font-weight: 700;
  white-space: nowrap;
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
.card-action-btn {
  height: 28px;
  min-height: 28px;
  padding: 0 9px;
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

/* ── 統一分區圓角白卡彈窗 ── */
.modern-dialog-card {
  width: min(95vw, 460px);
  border-radius: 12px !important;
  overflow: hidden;
}
.modern-dialog-card--form {
  width: min(95vw, 480px);
}
.modern-dialog-card--wide {
  width: min(95vw, 520px);
}
.modern-dialog-card--narrow {
  width: min(95vw, 390px);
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
.section-mini-label {
  font-size: 12px;
  font-weight: 700;
  color: #5f6672;
  margin-bottom: 2px;
}
.refund-all-btn {
  border: none;
  border-radius: 6px;
  padding: 3px 8px;
  font-size: 12px;
  font-weight: 600;
  background-color: #ffebee;
  color: #c62828;
  cursor: pointer;
}
.refund-all-btn:hover {
  background-color: #ffcdd2;
}
.detail-dialog-card {
  display: flex;
  flex-direction: column;
  max-height: 85vh;
}
.detail-dialog-card .modern-dialog-header,
.detail-dialog-card .modern-dialog-footer {
  flex-shrink: 0;
}
.detail-dialog-sticky {
  flex-shrink: 0;
  padding: 12px 16px 8px;
  background-color: #f5f7fa;
  border-bottom: 1px solid #e6e8ec;
}
.detail-dialog-scroll {
  flex: 1 1 auto;
  min-height: 0;
  overflow-y: auto;
  padding: 10px 16px 14px;
  background-color: #f5f7fa;
}
.chip-filter-bar {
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
.tx-entry {
  padding: 9px 0;
  border-bottom: 1px solid #eaedf2;
}
.tx-entry:first-child {
  padding-top: 2px;
}
.tx-entry.is-last {
  padding-bottom: 2px;
  border-bottom: none;
}
.tx-kid-tag {
  display: inline-flex;
  align-items: center;
  padding: 1px 6px;
  border-radius: 5px;
  font-size: 11px;
  font-weight: 600;
  color: var(--q-primary);
  background-color: color-mix(in srgb, var(--q-primary) 10%, white);
}
</style>

<style>
/* ── 家長管理暗黑模式 ── */
body.body--dark .page-tabs {
  border-bottom-color: #3a3b3c;
}
body.body--dark .toolbar-subtitle {
  color: #9a9da1;
}
body.body--dark .soft-hint-banner--info {
  background-color: color-mix(in srgb, var(--q-primary) 14%, #242526);
  border-color: color-mix(in srgb, var(--q-primary) 35%, #3a3b3c);
  color: #d0d3d8;
}
body.body--dark .soft-hint-banner--positive {
  background-color: rgba(76, 175, 80, 0.14);
  border-color: rgba(76, 175, 80, 0.3);
}
body.body--dark .soft-hint-banner--warning {
  background-color: rgba(255, 152, 0, 0.14);
  border-color: rgba(255, 152, 0, 0.3);
  color: #ffcc80;
}
body.body--dark .data-table-wrap,
body.body--dark .data-mobile-card,
body.body--dark .empty-state-box {
  background-color: #242526;
  border-color: #3a3b3c;
}
body.body--dark .data-table-wrap thead th {
  background-color: #2b2c2e;
  color: #b0b3b8;
}
body.body--dark .data-card-footer {
  border-color: #3a3b3c;
}
body.body--dark .line-pill--linked {
  background-color: rgba(76, 175, 80, 0.18);
  color: #81c784;
}
body.body--dark .line-pill--unlinked {
  background-color: #303132;
  color: #9a9da1;
}
body.body--dark .line-pill--teal {
  background-color: rgba(38, 166, 154, 0.2);
  color: #80cbc4;
}
body.body--dark .student-pill {
  background-color: color-mix(in srgb, var(--q-primary) 18%, #242526);
  border-color: color-mix(in srgb, var(--q-primary) 45%, #3a3b3c);
}
body.body--dark .card-action-btn--danger {
  background-color: rgba(244, 67, 54, 0.18);
  color: #e57373;
}
body.body--dark .refund-all-btn {
  background-color: rgba(244, 67, 54, 0.2);
  color: #ef9a9a;
}
body.body--dark .refund-all-btn:hover {
  background-color: rgba(244, 67, 54, 0.3);
}
</style>
