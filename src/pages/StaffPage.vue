<template>
  <q-page padding>
    <q-inner-loading :showing="loading" label="載入中..." />

    <!-- 標題列 -->
    <div class="row items-center q-mb-md">
      <div>
        <div class="text-h6 text-weight-bold">員工列表</div>
        <div class="text-caption text-grey-6">共 {{ staffList.length }} 位</div>
      </div>
      <q-space />
      <q-btn color="primary" icon="person_add" label="新增員工" @click="openAdd" />
    </div>

    <!-- 搜尋 -->
    <q-input
      v-if="staffList.length"
      v-model="search"
      placeholder="搜尋姓名、電話或備註..."
      outlined dense clearable
      class="q-mb-md"
    >
      <template #prepend><q-icon name="search" /></template>
    </q-input>

    <!-- 空狀態 -->
    <div v-if="!loading && !filtered.length" class="text-center text-grey q-pa-xl">
      <q-icon name="badge" size="56px" class="q-mb-sm" /><br />
      {{ staffList.length ? '沒有符合條件的員工' : '尚無員工資料，點擊右上角「新增員工」' }}
    </div>

    <!-- 手機：卡片 -->
    <template v-else-if="$q.screen.lt.md">
      <q-card v-for="s in filtered" :key="s.id" class="q-mb-sm" flat bordered>
        <q-card-section class="q-py-sm">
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
            <div class="row items-center no-wrap q-ml-xs">
              <q-btn flat round dense icon="history" color="grey-7" size="sm" @click="openOrders(s)">
                <q-tooltip>點餐記錄</q-tooltip>
              </q-btn>
              <q-btn flat round dense icon="edit" color="primary" size="sm" @click="openEdit(s)" />
              <q-btn flat round dense icon="delete" color="negative" size="sm" @click="confirmDelete(s)" />
            </div>
          </div>
        </q-card-section>
      </q-card>
    </template>

    <!-- 桌機：表格 -->
    <q-table
      v-else
      :rows="filtered"
      :columns="columns"
      row-key="id"
      flat
      bordered
      :rows-per-page-options="[20, 50, 0]"
      rows-per-page-label="每頁筆數"
    >
      <template #body-cell-phone="props">
        <q-td :props="props">
          <span v-if="props.row.phone">{{ props.row.phone }}</span>
          <span v-else class="text-grey-4">—</span>
        </q-td>
      </template>
      <template #body-cell-notes="props">
        <q-td :props="props" style="white-space: pre-line">
          <span v-if="props.row.notes" class="text-grey-8">{{ props.row.notes }}</span>
          <span v-else class="text-grey-4">—</span>
        </q-td>
      </template>
      <template #body-cell-actions="props">
        <q-td :props="props" class="text-center q-gutter-xs">
          <q-btn flat dense round icon="history" color="grey-7" size="sm" @click="openOrders(props.row)">
            <q-tooltip>點餐記錄</q-tooltip>
          </q-btn>
          <q-btn flat dense round icon="edit" color="primary" size="sm" @click="openEdit(props.row)">
            <q-tooltip>編輯</q-tooltip>
          </q-btn>
          <q-btn flat dense round icon="delete" color="negative" size="sm" @click="confirmDelete(props.row)">
            <q-tooltip>刪除</q-tooltip>
          </q-btn>
        </q-td>
      </template>
    </q-table>

    <!-- ══════ 點餐記錄 Dialog ══════ -->
    <q-dialog v-model="showOrdersDialog" :maximized="$q.screen.lt.sm">
      <q-card style="width: min(95vw, 520px); max-height: 88vh" class="column no-wrap">
        <q-card-section class="row items-center q-pb-sm">
          <div>
            <div class="text-h6">{{ ordersTarget?.name }}</div>
            <div class="text-caption text-grey-6">點餐記錄</div>
          </div>
          <q-space />
          <q-btn icon="close" flat round dense v-close-popup />
        </q-card-section>

        <!-- 月份篩選 -->
        <div v-if="orderMonthOptions.length > 1" class="q-px-md q-pb-sm row q-gutter-xs">
          <q-chip
            v-for="opt in orderMonthOptions"
            :key="opt.value"
            clickable dense
            :outline="orderMonthFilter !== opt.value"
            color="primary"
            :text-color="orderMonthFilter === opt.value ? 'white' : 'primary'"
            @click="orderMonthFilter = opt.value"
          >
            {{ opt.label }}
          </q-chip>
        </div>

        <!-- 合計 -->
        <div class="bg-subtle q-px-md q-py-sm row items-center justify-between">
          <span class="text-body2 text-grey-7">共 {{ filteredStaffOrders.length }} 筆訂單</span>
          <span class="text-subtitle1 text-primary text-weight-bold">合計 ${{ staffOrdersTotal }}</span>
        </div>

        <q-separator />

        <div class="col relative-position" style="overflow-y: auto; min-height: 160px">
          <q-inner-loading :showing="ordersLoading" label="載入中..." />

          <q-list v-if="filteredStaffOrders.length" separator>
            <q-item v-for="order in filteredStaffOrders" :key="order.id" class="q-py-sm">
              <q-item-section>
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
                    <span v-if="item.qty > 1" class="text-primary"> ×{{ item.qty }}</span>
                  </span>
                  <span>${{ item.price * (item.qty || 1) }}</span>
                </div>
              </q-item-section>
            </q-item>
          </q-list>

          <div v-else-if="!ordersLoading" class="text-center text-grey q-pa-xl">
            <q-icon name="restaurant_menu" size="48px" class="q-mb-sm" /><br />
            尚無點餐記錄
          </div>
        </div>
      </q-card>
    </q-dialog>

    <!-- 新增 / 編輯 Dialog -->
    <q-dialog v-model="showDialog" persistent>
      <q-card style="width: min(95vw, 440px)">
        <q-card-section class="row items-center q-pb-none">
          <div class="text-h6">{{ isEdit ? '編輯員工' : '新增員工' }}</div>
          <q-space />
          <q-btn icon="close" flat round dense v-close-popup />
        </q-card-section>
        <q-card-section>
          <q-form @submit.prevent="saveStaff" class="q-gutter-sm">
            <q-input
              v-model="form.name"
              label="姓名 *"
              outlined dense autofocus
              :rules="[v => !!(v && v.trim()) || '請填寫姓名']"
            />
            <q-input
              v-model="form.phone"
              label="電話"
              outlined dense
            />
            <q-input
              v-model="form.notes"
              type="textarea"
              rows="3"
              autogrow
              label="備註"
              outlined dense
            />
            <div class="row justify-end q-mt-md q-gutter-sm">
              <q-btn flat label="取消" v-close-popup />
              <q-btn type="submit" color="primary" :loading="saving" :label="isEdit ? '更新' : '新增'" />
            </div>
          </q-form>
        </q-card-section>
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
  { name: 'actions', label: '操作', field: 'id', align: 'center', style: 'width: 130px' }
]

const filtered = computed(() => {
  const q = (search.value || '').trim().toLowerCase()
  if (!q) return staffList.value
  return staffList.value.filter(s =>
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
