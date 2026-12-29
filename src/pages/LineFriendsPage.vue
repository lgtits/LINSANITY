<template>
  <q-page padding>
    <q-inner-loading :showing="loading" label="載入中..." />

    <!-- ══ 第一列：柔和工具列卡片 ══ -->
    <div class="page-toolbar q-mb-md">
      <div class="toolbar-left">
        <span class="toolbar-title">LINE 好友</span>
        <span class="status-pill">
          <span class="status-dot" />
          共 {{ lineUserRows.length }} 位 · 已綁定 {{ linkedCount }} · 未綁定 {{ unlinkedCount }}
          <template v-if="unfollowedCount"> · 已封鎖 {{ unfollowedCount }}</template>
        </span>
      </div>
    </div>

    <!-- ══ 第二列：精簡膠囊篩選列 ══ -->
    <div class="page-filterbar q-mb-sm">
      <div class="filter-controls">
        <div class="filter-search-box filter-search-box--wide" :class="{ 'is-filled': !!lineSearch }">
          <q-icon name="search" size="16px" class="filter-search-icon" />
          <input
            v-model="lineSearch"
            type="text"
            placeholder="搜尋 LINE 名稱 / 備註 / 家長 / 商家 / 學生..."
            class="filter-search-input"
          />
          <q-icon
            v-if="lineSearch"
            name="close"
            size="14px"
            class="filter-clear-icon"
            @click="lineSearch = ''"
          />
        </div>

        <button
          type="button"
          class="filter-pill"
          :class="{ 'is-active': lineStatusFilter !== 'all' }"
        >
          <q-icon name="link" size="14px" class="filter-pill-icon" />
          <span>{{ currentLineStatusLabel }}</span>
          <q-icon
            v-if="lineStatusFilter !== 'all'"
            name="close"
            size="13px"
            class="filter-pill-clear"
            @click.stop="lineStatusFilter = 'all'"
          />
          <q-icon v-else name="expand_more" size="15px" class="filter-pill-arrow" />
          <q-menu auto-close>
            <q-list dense style="min-width: 150px">
              <q-item
                v-for="opt in lineStatusOptions"
                :key="opt.value"
                clickable
                :active="lineStatusFilter === opt.value"
                @click="lineStatusFilter = opt.value"
              >
                <q-item-section>{{ opt.label }}</q-item-section>
              </q-item>
            </q-list>
          </q-menu>
        </button>

        <button
          v-if="hasLineFilter"
          type="button"
          class="filter-reset-btn"
          @click="resetLineFilters"
        >
          清除篩選
        </button>
      </div>

      <span class="filter-count">
        {{ hasLineFilter ? `符合 ${lineFiltered.length} / ${lineUserRows.length} 位` : `共 ${lineFiltered.length} 位` }}
      </span>
    </div>

    <!-- 空狀態 -->
    <div v-if="!loading && !lineFiltered.length" class="empty-state-box">
      <q-icon name="chat" size="52px" class="q-mb-sm text-grey-5" />
      <div class="text-subtitle1 text-grey-7">
        {{ lineUserRows.length ? '沒有符合條件的 LINE 好友' : '尚無 LINE 好友資料' }}
      </div>
    </div>

    <!-- 手機：圓角卡片 -->
    <template v-else-if="$q.screen.lt.md">
      <div v-for="c in lineFiltered" :key="c.userId" class="data-mobile-card q-mb-sm">
        <div class="row items-center no-wrap q-mb-xs">
          <q-avatar size="38px" class="line-avatar q-mr-sm" :class="{ 'line-avatar--dimmed': !c.isFollowing }">
            <img
              v-if="c.pictureUrl && !brokenAvatars[c.userId]"
              :src="c.pictureUrl"
              referrerpolicy="no-referrer"
              @error="onAvatarError(c.userId)"
            />
            <q-icon v-else name="person" size="22px" class="line-avatar-icon" />
          </q-avatar>
          <div class="col" style="min-width: 0">
            <div class="row items-center no-wrap q-gutter-xs">
              <span class="text-subtitle2 text-weight-bold ellipsis">{{ c.displayName || '(未命名)' }}</span>
              <span v-if="!c.isFollowing" class="line-pill line-pill--blocked">
                <q-icon name="block" size="11px" />已封鎖
                <q-tooltip v-if="c.unfollowedAt">封鎖時間：{{ fmtDT(c.unfollowedAt) }}</q-tooltip>
              </span>
            </div>
            <div class="row items-center q-gutter-xs q-mt-xs">
              <span v-if="c.parentName" class="line-pill line-pill--linked">
                <q-icon name="family_restroom" size="12px" />{{ c.parentName }}
              </span>
              <span v-if="c.restaurantName" class="line-pill line-pill--teal">
                <q-icon name="store" size="12px" />{{ c.restaurantName }}
              </span>
              <span v-if="!c.parentName && !c.restaurantName" class="line-pill line-pill--unlinked">未綁定</span>
            </div>
          </div>
          <div class="row items-center no-wrap q-gutter-xs q-ml-xs">
            <q-btn
              flat
              round
              dense
              size="sm"
              icon="edit_note"
              class="row-icon-btn"
              @click="openNotesDialog(c)"
            >
              <q-tooltip>編輯備註</q-tooltip>
            </q-btn>
            <q-btn
              flat
              round
              dense
              size="sm"
              icon="link"
              class="row-icon-btn row-icon-btn--accent"
              @click="openLinkDialog(c)"
            >
              <q-tooltip>綁定家長或商家</q-tooltip>
            </q-btn>
            <q-btn
              v-if="c.linkedParentId || c.linkedRestaurantId"
              flat
              round
              dense
              size="sm"
              icon="link_off"
              class="row-icon-btn row-icon-btn--danger"
              @click="handleUnlinkClick(c)"
            >
              <q-tooltip>解除綁定</q-tooltip>
            </q-btn>
          </div>
        </div>
        <div v-if="c.students.length" class="row items-center q-gutter-xs q-mb-xs">
          <span v-for="s in c.students" :key="s.id" class="student-pill">
            {{ s.name }}
          </span>
        </div>
        <div v-if="c.notes" class="mobile-notes-line q-mb-xs" @click="openNotesDialog(c)">
          <q-icon name="sticky_note_2" size="13px" class="q-mr-xs" />{{ c.notes }}
        </div>
        <div v-if="c.lastMessage" class="text-body2 text-grey-6 ellipsis">{{ c.lastMessage }}</div>
      </div>
    </template>

    <!-- 桌機：質感圓角表格 -->
    <div v-else class="data-table-wrap">
      <q-table
        :rows="lineFiltered"
        :columns="lineColumns"
        row-key="userId"
        flat
        :rows-per-page-options="[20, 50, 0]"
        rows-per-page-label="每頁筆數"
      >
        <template #body-cell-avatar="props">
          <q-td :props="props" class="text-center">
            <q-avatar size="34px" class="line-avatar" :class="{ 'line-avatar--dimmed': !props.row.isFollowing }">
              <img
                v-if="props.row.pictureUrl && !brokenAvatars[props.row.userId]"
                :src="props.row.pictureUrl"
                referrerpolicy="no-referrer"
                @error="onAvatarError(props.row.userId)"
              />
              <q-icon v-else name="person" size="20px" class="line-avatar-icon" />
            </q-avatar>
          </q-td>
        </template>
        <template #body-cell-displayName="props">
          <q-td :props="props">
            <div class="row items-center q-gutter-xs no-wrap">
              <span class="text-weight-bold">{{ props.row.displayName || '(未命名)' }}</span>
              <span v-if="!props.row.isFollowing" class="line-pill line-pill--blocked">
                <q-icon name="block" size="11px" />已封鎖
                <q-tooltip v-if="props.row.unfollowedAt">封鎖時間：{{ fmtDT(props.row.unfollowedAt) }}</q-tooltip>
              </span>
            </div>
          </q-td>
        </template>
        <template #body-cell-bindTarget="props">
          <q-td :props="props">
            <div class="row items-center q-gutter-xs">
              <template v-if="props.row.parentName">
                <span class="line-pill line-pill--linked">
                  家長
                </span>
                <span class="text-grey-8">{{ props.row.parentName }}</span>
              </template>
              <template v-if="props.row.restaurantName">
                <span class="line-pill line-pill--teal" :class="props.row.parentName ? 'q-ml-xs' : ''">
                商家
                </span>
                <span class="text-grey-8">{{ props.row.restaurantName }}</span>
              </template>
              <span v-if="!props.row.parentName && !props.row.restaurantName" class="line-pill line-pill--unlinked">
                未綁定
              </span>
            </div>
          </q-td>
        </template>
        <template #body-cell-students="props">
          <q-td :props="props">
            <div v-if="props.row.students.length" class="row items-center q-gutter-xs">
              <span v-for="s in props.row.students" :key="s.id" class="student-pill">
                {{ s.name }}
              </span>
            </div>
            <span v-else class="text-grey-4">—</span>
          </q-td>
        </template>
        <template #body-cell-notes="props">
          <q-td :props="props">
            <span v-if="props.row.notes" class="notes-cell-text">{{ props.row.notes }}</span>
            <span v-else class="text-grey-4">—</span>
          </q-td>
        </template>
        <template #body-cell-lastMessage="props">
          <q-td :props="props">
            <span v-if="props.row.lastMessage" class="text-grey-7">{{ props.row.lastMessage }}</span>
            <span v-else class="text-grey-4">—</span>
          </q-td>
        </template>
        <template #body-cell-actions="props">
          <q-td :props="props" class="text-right">
            <div class="row items-center justify-end no-wrap q-gutter-xs">
              <q-btn
                flat
                dense
                round
                size="sm"
                icon="edit_note"
                class="row-icon-btn"
                @click="openNotesDialog(props.row)"
              >
                <q-tooltip>編輯備註</q-tooltip>
              </q-btn>
              <q-btn
                flat
                dense
                round
                size="sm"
                icon="link"
                class="row-icon-btn row-icon-btn--accent"
                @click="openLinkDialog(props.row)"
              >
                <q-tooltip>綁定家長或商家</q-tooltip>
              </q-btn>
              <q-btn
                v-if="props.row.linkedParentId || props.row.linkedRestaurantId"
                flat
                dense
                round
                size="sm"
                icon="link_off"
                class="row-icon-btn row-icon-btn--danger"
                @click="handleUnlinkClick(props.row)"
              >
                <q-tooltip>解除綁定</q-tooltip>
              </q-btn>
            </div>
          </q-td>
        </template>
      </q-table>
    </div>

    <!-- ══════ 綁定對象 Dialog（可選家長或商家）══════ -->
    <q-dialog v-model="showLinkDialog" persistent>
      <q-card class="modern-dialog-card modern-dialog-card--bind">
        <q-card-section class="modern-dialog-header">
          <span class="text-subtitle1 text-weight-bold">綁定 LINE 好友</span>
          <q-space />
          <q-btn icon="close" flat round dense size="sm" class="text-grey-6" v-close-popup />
        </q-card-section>

        <q-form @submit.prevent="doLink">
          <q-card-section class="modern-dialog-body">
            <!-- 好友資訊與目前綁定 -->
            <div class="modern-dialog-section">
              <div class="row items-center no-wrap">
                <q-avatar size="38px" class="line-avatar q-mr-sm">
                  <img
                    v-if="linkTarget?.pictureUrl && !brokenAvatars[linkTarget?.userId]"
                    :src="linkTarget.pictureUrl"
                    referrerpolicy="no-referrer"
                    @error="onAvatarError(linkTarget.userId)"
                  />
                  <q-icon v-else name="person" size="22px" class="line-avatar-icon" />
                </q-avatar>
                <div class="col" style="min-width: 0">
                  <div class="text-subtitle2 text-weight-bold ellipsis">
                    {{ linkTarget?.displayName || '(未命名)' }}
                  </div>
                  <div v-if="linkTarget?.lastMessage" class="text-caption text-grey-6 ellipsis">
                    {{ linkTarget.lastMessage }}
                  </div>
                </div>
              </div>

              <!-- 目前已綁定清單（可直接解除） -->
              <div
                v-if="linkTarget?.linkedParentId || linkTarget?.linkedRestaurantId"
                class="current-binds-box q-mt-sm q-pt-sm"
              >
                <div class="text-caption text-grey-6 q-mb-xs">目前已綁定</div>
                <div class="row items-center q-gutter-xs">
                  <span v-if="linkTarget.parentName" class="bound-chip bound-chip--parent">
                    <q-icon name="family_restroom" size="13px" />
                    <span>家長：{{ linkTarget.parentName }}</span>
                    <q-icon
                      name="close"
                      size="13px"
                      class="bound-chip-remove"
                      @click="confirmUnlinkParent(linkTarget)"
                    />
                  </span>
                  <span v-if="linkTarget.restaurantName" class="bound-chip bound-chip--restaurant">
                    <q-icon name="store" size="13px" />
                    <span>商家：{{ linkTarget.restaurantName }}</span>
                    <q-icon
                      name="close"
                      size="13px"
                      class="bound-chip-remove"
                      @click="confirmUnlinkRestaurant(linkTarget)"
                    />
                  </span>
                </div>
              </div>
            </div>

            <!-- 選擇綁定對象類型 -->
            <div class="modern-dialog-section q-gutter-y-sm">
              <div class="section-mini-label">選擇綁定對象類型</div>
              <div class="bind-type-grid">
                <button
                  type="button"
                  class="bind-type-card"
                  :class="{ 'is-selected': bindType === 'parent' }"
                  @click="switchBindType('parent')"
                >
                  <q-icon name="family_restroom" size="20px" />
                  <div class="bind-type-title">家長</div>
                  <div class="bind-type-desc">帳務與訊息通知對象</div>
                </button>
                <button
                  type="button"
                  class="bind-type-card"
                  :class="{ 'is-selected': bindType === 'restaurant' }"
                  @click="switchBindType('restaurant')"
                >
                  <q-icon name="store" size="20px" />
                  <div class="bind-type-title">商家（餐廳）</div>
                  <div class="bind-type-desc">訂餐通知商家帳號</div>
                </button>
              </div>

              <!-- 家長下拉 -->
              <q-select
                v-if="bindType === 'parent'"
                v-model="linkParentId"
                :options="filteredParentOptions"
                label="選擇家長 *"
                outlined
                dense
                emit-value
                map-options
                use-input
                input-debounce="0"
                @filter="filterParentOpts"
                :rules="[v => !!v || '請選擇家長']"
              >
                <template #no-option>
                  <q-item>
                    <q-item-section class="text-grey">查無符合家長</q-item-section>
                  </q-item>
                </template>
              </q-select>

              <!-- 商家下拉 -->
              <q-select
                v-else
                v-model="linkRestaurantId"
                :options="filteredRestaurantOptions"
                label="選擇商家（餐廳）*"
                outlined
                dense
                emit-value
                map-options
                use-input
                input-debounce="0"
                @filter="filterRestaurantOpts"
                :rules="[v => !!v || '請選擇商家']"
              >
                <template #no-option>
                  <q-item>
                    <q-item-section class="text-grey">查無符合商家</q-item-section>
                  </q-item>
                </template>
              </q-select>
            </div>
          </q-card-section>

          <q-card-actions align="right" class="modern-dialog-footer">
            <q-btn unelevated no-caps label="取消" class="toolbar-btn-secondary" v-close-popup />
            <q-btn
              type="submit"
              unelevated
              no-caps
              color="primary"
              icon="link"
              :loading="savingLink"
              :label="bindType === 'parent' ? '綁定家長' : '綁定商家'"
              class="toolbar-btn-primary"
            />
          </q-card-actions>
        </q-form>
      </q-card>
    </q-dialog>

    <!-- ══════ 編輯備註 Dialog ══════ -->
    <q-dialog v-model="showNotesDialog" persistent>
      <q-card class="modern-dialog-card modern-dialog-card--bind">
        <q-card-section class="modern-dialog-header">
          <span class="text-subtitle1 text-weight-bold">編輯好友備註</span>
          <q-space />
          <q-btn icon="close" flat round dense size="sm" class="text-grey-6" v-close-popup />
        </q-card-section>

        <q-form @submit.prevent="saveNotes">
          <q-card-section class="modern-dialog-body">
            <div class="modern-dialog-section">
              <div class="row items-center no-wrap">
                <q-avatar size="36px" class="line-avatar q-mr-sm" :class="{ 'line-avatar--dimmed': notesTarget && !notesTarget.isFollowing }">
                  <img
                    v-if="notesTarget?.pictureUrl && !brokenAvatars[notesTarget?.userId]"
                    :src="notesTarget.pictureUrl"
                    referrerpolicy="no-referrer"
                    @error="onAvatarError(notesTarget.userId)"
                  />
                  <q-icon v-else name="person" size="20px" class="line-avatar-icon" />
                </q-avatar>
                <div class="col" style="min-width: 0">
                  <div class="row items-center no-wrap q-gutter-xs">
                    <span class="text-subtitle2 text-weight-bold ellipsis">{{ notesTarget?.displayName || '(未命名)' }}</span>
                    <span v-if="notesTarget && !notesTarget.isFollowing" class="line-pill line-pill--blocked">
                      <q-icon name="block" size="11px" />已封鎖
                    </span>
                  </div>
                  <div v-if="notesTarget?.unfollowedAt" class="text-caption text-grey-6">
                    封鎖時間：{{ fmtDT(notesTarget.unfollowedAt) }}
                  </div>
                </div>
              </div>
            </div>

            <div class="modern-dialog-section">
              <q-input
                v-model="notesDraft"
                type="textarea"
                rows="3"
                outlined
                autofocus
                label="備註"
                placeholder="例如：王小明媽媽、阿嬤帳號、已畢業封鎖..."
                counter
                maxlength="200"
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
              icon="save"
              label="儲存備註"
              :loading="savingNotes"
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
import { lineContactService } from '../services/lineContactService'
import { parentService } from '../services/parentService'
import { studentService } from '../services/studentService'
import { restaurantService } from '../services/restaurantService'
import { fmtDT } from '../lib/datetime'

const $q = useQuasar()
const loading = ref(true)

const contacts = ref([])
const parents = ref([])
const students = ref([])
const restaurants = ref([])

// 記錄無法載入的頭像，自動回退顯示預設 person icon
const brokenAvatars = ref({})
function onAvatarError(userId) {
  if (userId) brokenAvatars.value[userId] = true
}

const lineSearch = ref('')
const lineStatusFilter = ref('all')

const lineColumns = [
  { name: 'avatar', label: '', field: 'pictureUrl', align: 'center', style: 'width: 56px' },
  { name: 'displayName', label: 'LINE 名稱', field: 'displayName', align: 'left', sortable: true },
  { name: 'bindTarget', label: '綁定對象', field: 'parentName', align: 'left' },
  { name: 'students', label: '關聯學生', field: 'students', align: 'left' },
  { name: 'notes', label: '備註', field: 'notes', align: 'left' },
  { name: 'lastMessage', label: '最後訊息', field: 'lastMessage', align: 'left' },
  { name: 'actions', label: '操作', field: 'actions', align: 'right', style: 'width: 128px' },
]

const studentsByParent = computed(() => {
  const map = {}
  for (const s of students.value) {
    if (!map[s.parentId]) map[s.parentId] = []
    map[s.parentId].push(s)
  }
  return map
})

const lineUserRows = computed(() => {
  const parentMap = Object.fromEntries(parents.value.map(p => [p.id, p.name]))
  const restaurantMap = Object.fromEntries(restaurants.value.map(r => [r.id, r.name]))
  return contacts.value.map(c => ({
    ...c,
    parentName: c.linkedParentId ? (parentMap[c.linkedParentId] || null) : null,
    restaurantName: c.linkedRestaurantId ? (restaurantMap[c.linkedRestaurantId] || null) : null,
    students: c.linkedParentId ? (studentsByParent.value[c.linkedParentId] || []) : [],
  }))
})

const linkedCount = computed(() =>
  lineUserRows.value.filter(c => c.linkedParentId || c.linkedRestaurantId).length
)
const linkedParentCount = computed(() =>
  lineUserRows.value.filter(c => c.linkedParentId).length
)
const linkedRestaurantCount = computed(() =>
  lineUserRows.value.filter(c => c.linkedRestaurantId).length
)
const unlinkedCount = computed(() =>
  lineUserRows.value.filter(c => !c.linkedParentId && !c.linkedRestaurantId).length
)
const unfollowedCount = computed(() =>
  lineUserRows.value.filter(c => !c.isFollowing).length
)

const lineStatusOptions = computed(() => [
  { label: `全部 (${lineUserRows.value.length})`, value: 'all' },
  { label: `已綁定 (${linkedCount.value})`, value: 'linked' },
  { label: `已綁家長 (${linkedParentCount.value})`, value: 'parent' },
  { label: `已綁商家 (${linkedRestaurantCount.value})`, value: 'restaurant' },
  { label: `未綁定 (${unlinkedCount.value})`, value: 'unlinked' },
  { label: `已封鎖 (${unfollowedCount.value})`, value: 'unfollowed' },
])

const currentLineStatusLabel = computed(() => {
  const found = lineStatusOptions.value.find(o => o.value === lineStatusFilter.value)
  return lineStatusFilter.value === 'all' ? '綁定狀態' : (found?.label || '綁定狀態')
})

const hasLineFilter = computed(() =>
  Boolean(lineSearch.value?.trim()) || lineStatusFilter.value !== 'all'
)
function resetLineFilters() {
  lineSearch.value = ''
  lineStatusFilter.value = 'all'
}

const lineFiltered = computed(() => {
  const q = lineSearch.value?.trim().toLowerCase()
  let list = lineUserRows.value
  if (lineStatusFilter.value === 'linked') list = list.filter(c => c.linkedParentId || c.linkedRestaurantId)
  else if (lineStatusFilter.value === 'parent') list = list.filter(c => c.linkedParentId)
  else if (lineStatusFilter.value === 'restaurant') list = list.filter(c => c.linkedRestaurantId)
  else if (lineStatusFilter.value === 'unlinked') list = list.filter(c => !c.linkedParentId && !c.linkedRestaurantId)
  else if (lineStatusFilter.value === 'unfollowed') list = list.filter(c => !c.isFollowing)

  if (q) {
    list = list.filter(c =>
      (c.displayName || '').toLowerCase().includes(q) ||
      (c.notes || '').toLowerCase().includes(q) ||
      (c.parentName || '').toLowerCase().includes(q) ||
      (c.restaurantName || '').toLowerCase().includes(q) ||
      (c.lastMessage || '').toLowerCase().includes(q) ||
      c.students.some(s => s.name.toLowerCase().includes(q))
    )
  }
  return [...list].sort((a, b) => (a.displayName || '').localeCompare(b.displayName || '', 'zh-TW'))
})

async function loadAll() {
  ;[contacts.value, parents.value, students.value, restaurants.value] = await Promise.all([
    lineContactService.getAll().catch(() => []),
    parentService.getAll().catch(() => []),
    studentService.getAll().catch(() => []),
    restaurantService.getAll().catch(() => []),
  ])
  // 若目前開啟綁定彈窗，同步最新資料到 linkTarget
  if (showLinkDialog.value && linkTarget.value) {
    const refreshed = lineUserRows.value.find(r => r.userId === linkTarget.value.userId)
    if (refreshed) linkTarget.value = refreshed
  }
}

onMounted(async () => {
  try {
    await loadAll()
  } finally {
    loading.value = false
  }
})

// ── 編輯備註 Dialog ──
const showNotesDialog = ref(false)
const savingNotes = ref(false)
const notesTarget = ref(null)
const notesDraft = ref('')

function openNotesDialog(c) {
  notesTarget.value = c
  notesDraft.value = c.notes || ''
  showNotesDialog.value = true
}

async function saveNotes() {
  const c = notesTarget.value
  if (!c || savingNotes.value) return
  savingNotes.value = true
  try {
    await lineContactService.updateNotes(c.userId, notesDraft.value)
    const found = contacts.value.find(x => x.userId === c.userId)
    if (found) found.notes = notesDraft.value.trim()
    showNotesDialog.value = false
    $q.notify({ message: '已更新好友備註', color: 'positive', icon: 'check' })
  } catch (err) {
    $q.notify({ message: `更新備註失敗：${err.message || err}`, color: 'negative', icon: 'error' })
  } finally {
    savingNotes.value = false
  }
}

// ── 綁定家長／商家 Dialog ──
const showLinkDialog = ref(false)
const savingLink = ref(false)
const linkTarget = ref(null)
const bindType = ref('parent') // 'parent' | 'restaurant'
const linkParentId = ref(null)
const linkRestaurantId = ref(null)

const allParentOptions = computed(() =>
  parents.value
    .slice()
    .sort((a, b) => a.name.localeCompare(b.name, 'zh-TW'))
    .map(p => ({
      label: `${p.name}${p.phone ? '　' + p.phone : ''}${p.lineUserId && p.lineUserId !== linkTarget.value?.userId ? '（已綁其他 LINE）' : ''}`,
      value: p.id,
    }))
)
const allRestaurantOptions = computed(() =>
  restaurants.value
    .slice()
    .sort((a, b) => a.name.localeCompare(b.name, 'zh-TW'))
    .map(r => ({
      label: `${r.name}${r.phone ? '　' + r.phone : ''}${r.lineUserId && r.lineUserId !== linkTarget.value?.userId ? '（已綁其他 LINE）' : ''}`,
      value: r.id,
    }))
)

const filteredParentOptions = ref([])
const filteredRestaurantOptions = ref([])

function filterParentOpts(val, update) {
  update(() => {
    const q = (val || '').trim().toLowerCase()
    filteredParentOptions.value = q
      ? allParentOptions.value.filter(o => o.label.toLowerCase().includes(q))
      : allParentOptions.value
  })
}

function filterRestaurantOpts(val, update) {
  update(() => {
    const q = (val || '').trim().toLowerCase()
    filteredRestaurantOptions.value = q
      ? allRestaurantOptions.value.filter(o => o.label.toLowerCase().includes(q))
      : allRestaurantOptions.value
  })
}

function switchBindType(type) {
  bindType.value = type
}

function openLinkDialog(c) {
  linkTarget.value = c
  // 若已綁商家且未綁家長，預設切換至商家頁籤；否則預設家長
  bindType.value = c.linkedRestaurantId && !c.linkedParentId ? 'restaurant' : 'parent'
  linkParentId.value = c.linkedParentId || null
  linkRestaurantId.value = c.linkedRestaurantId || null
  filteredParentOptions.value = allParentOptions.value
  filteredRestaurantOptions.value = allRestaurantOptions.value
  showLinkDialog.value = true
}

async function doLink() {
  const c = linkTarget.value
  if (!c) return
  savingLink.value = true
  try {
    if (bindType.value === 'parent') {
      const prevParentId = c.linkedParentId
      if (prevParentId && prevParentId !== linkParentId.value) {
        const prevParent = parents.value.find(p => p.id === prevParentId)
        if (prevParent?.lineUserId === c.userId) {
          await parentService.update(prevParentId, { lineUserId: '' })
        }
      }
      await lineContactService.link(c.userId, linkParentId.value)
      await parentService.update(linkParentId.value, { lineUserId: c.userId })
      const targetParent = parents.value.find(p => p.id === linkParentId.value)
      $q.notify({
        message: `已將「${c.displayName || '此好友'}」綁定至家長「${targetParent?.name || ''}」`,
        color: 'positive',
        icon: 'check',
      })
    } else {
      const prevRestaurantId = c.linkedRestaurantId
      if (prevRestaurantId && prevRestaurantId !== linkRestaurantId.value) {
        const prevRest = restaurants.value.find(r => r.id === prevRestaurantId)
        if (prevRest?.lineUserId === c.userId) {
          await restaurantService.updateRestaurant(prevRestaurantId, { lineUserId: '' })
        }
      }
      await lineContactService.linkRestaurant(c.userId, linkRestaurantId.value)
      await restaurantService.updateRestaurant(linkRestaurantId.value, { lineUserId: c.userId })
      const targetRest = restaurants.value.find(r => r.id === linkRestaurantId.value)
      $q.notify({
        message: `已將「${c.displayName || '此好友'}」綁定至商家「${targetRest?.name || ''}」`,
        color: 'positive',
        icon: 'check',
      })
    }
    showLinkDialog.value = false
    await loadAll()
  } catch (err) {
    $q.notify({ message: `綁定失敗：${err.message || err}`, color: 'negative', icon: 'error' })
  } finally {
    savingLink.value = false
  }
}

function handleUnlinkClick(c) {
  if (c.linkedParentId && c.linkedRestaurantId) {
    // 同時綁定家長與商家時，開啟彈窗讓使用者指定解除哪一項
    openLinkDialog(c)
    return
  }
  if (c.linkedParentId) confirmUnlinkParent(c)
  else if (c.linkedRestaurantId) confirmUnlinkRestaurant(c)
}

function confirmUnlinkParent(c) {
  $q.dialog({
    title: '解除家長綁定',
    message: `確定要解除「${c.displayName || '此好友'}」與家長「${c.parentName || ''}」的綁定？`,
    cancel: { flat: true, label: '取消' },
    ok: { color: 'negative', label: '解除' },
    persistent: true,
  }).onOk(async () => {
    try {
      const pid = c.linkedParentId
      await lineContactService.unlink(c.userId)
      const parent = parents.value.find(p => p.id === pid)
      if (parent?.lineUserId === c.userId) {
        await parentService.update(pid, { lineUserId: '' })
      }
      if (linkParentId.value === pid) linkParentId.value = null
      await loadAll()
      $q.notify({ message: '已解除家長綁定', color: 'warning', icon: 'link_off' })
    } catch (err) {
      $q.notify({ message: `解除失敗：${err.message || err}`, color: 'negative', icon: 'error' })
    }
  })
}

function confirmUnlinkRestaurant(c) {
  $q.dialog({
    title: '解除商家綁定',
    message: `確定要解除「${c.displayName || '此好友'}」與商家「${c.restaurantName || ''}」的綁定？`,
    cancel: { flat: true, label: '取消' },
    ok: { color: 'negative', label: '解除' },
    persistent: true,
  }).onOk(async () => {
    try {
      const rid = c.linkedRestaurantId
      await lineContactService.unlinkRestaurant(rid)
      const rest = restaurants.value.find(r => r.id === rid)
      if (rest?.lineUserId === c.userId) {
        await restaurantService.updateRestaurant(rid, { lineUserId: '' })
      }
      if (linkRestaurantId.value === rid) linkRestaurantId.value = null
      await loadAll()
      $q.notify({ message: '已解除商家綁定', color: 'warning', icon: 'link_off' })
    } catch (err) {
      $q.notify({ message: `解除失敗：${err.message || err}`, color: 'negative', icon: 'error' })
    }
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
  width: 275px;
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
  .filter-search-box--wide {
    width: 100%;
  }
}

/* ── 頭像、列表與標籤 ── */
.line-avatar {
  background-color: #eaedf2;
  border: 1px solid #e2e5ea;
}
.line-avatar--dimmed {
  opacity: 0.55;
  filter: grayscale(40%);
}
.line-avatar-icon {
  color: #8c95a3;
}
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
.line-pill--blocked {
  background-color: #ffebee;
  color: #c62828;
}
.notes-cell-text {
  display: inline-block;
  max-width: 220px;
  color: #4b525e;
  white-space: pre-wrap;
  word-break: break-word;
}
.mobile-notes-line {
  display: inline-flex;
  align-items: center;
  font-size: 12.5px;
  color: #5f6672;
  background-color: #f4f6f8;
  padding: 3px 8px;
  border-radius: 6px;
  cursor: pointer;
}
.student-pill {
  display: inline-flex;
  align-items: center;
  padding: 1px 8px;
  border-radius: 6px;
  font-size: 12px;
  font-weight: 600;
  color: var(--q-primary);
  background-color: color-mix(in srgb, var(--q-primary) 9%, white);
  border: 1px solid color-mix(in srgb, var(--q-primary) 26%, white);
  white-space: nowrap;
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

/* ── 綁定彈窗 ── */
.modern-dialog-card {
  border-radius: 12px !important;
  overflow: hidden;
}
.modern-dialog-card--bind {
  width: min(95vw, 440px);
}
.modern-dialog-header {
  display: flex;
  align-items: center;
  padding: 12px 16px;
  background-color: #ffffff;
  border-bottom: 1px solid #eaedf2;
}
.modern-dialog-body {
  padding: 14px 16px;
  background-color: #f5f7fa;
  max-height: 72vh;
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
}
.current-binds-box {
  border-top: 1px dashed #e6e8ec;
}
.bound-chip {
  display: inline-flex;
  align-items: center;
  gap: 5px;
  padding: 3px 8px;
  border-radius: 999px;
  font-size: 12px;
  font-weight: 600;
}
.bound-chip--parent {
  background-color: #e8f5e9;
  color: #2e7d32;
}
.bound-chip--restaurant {
  background-color: #e0f2f1;
  color: #00695c;
}
.bound-chip-remove {
  cursor: pointer;
  border-radius: 50%;
  padding: 1px;
  opacity: 0.75;
}
.bound-chip-remove:hover {
  opacity: 1;
  background-color: rgba(0, 0, 0, 0.1);
}
.bind-type-grid {
  display: grid;
  grid-template-columns: repeat(2, 1fr);
  gap: 8px;
}
.bind-type-card {
  display: flex;
  flex-direction: column;
  align-items: flex-start;
  gap: 2px;
  padding: 10px 12px;
  border-radius: 9px;
  border: 1.5px solid #e2e5ea;
  background-color: #f8f9fb;
  color: #4b525e;
  text-align: left;
  cursor: pointer;
  transition: border-color 0.15s ease, background-color 0.15s ease, color 0.15s ease;
}
.bind-type-card:hover {
  border-color: #cfd5df;
  background-color: #f1f3f7;
}
.bind-type-card.is-selected {
  border-color: var(--q-primary);
  background-color: color-mix(in srgb, var(--q-primary) 9%, white);
  color: var(--q-primary);
}
.bind-type-title {
  font-size: 13px;
  font-weight: 700;
  margin-top: 2px;
}
.bind-type-desc {
  font-size: 11.5px;
  color: #7a828f;
}
.bind-type-card.is-selected .bind-type-desc {
  color: color-mix(in srgb, var(--q-primary) 75%, #5f6672);
}
</style>

<style>
/* ── LINE 好友暗黑模式 ── */
body.body--dark .line-avatar {
  background-color: #303132;
  border-color: #3e4042;
}
body.body--dark .line-avatar-icon {
  color: #8a8d91;
}
body.body--dark .line-pill--linked,
body.body--dark .bound-chip--parent {
  background-color: rgba(76, 175, 80, 0.18);
  color: #81c784;
}
body.body--dark .line-pill--unlinked {
  background-color: #303132;
  color: #9a9da1;
}
body.body--dark .line-pill--teal,
body.body--dark .bound-chip--restaurant {
  background-color: rgba(38, 166, 154, 0.2);
  color: #80cbc4;
}
body.body--dark .line-pill--blocked {
  background-color: rgba(244, 67, 54, 0.2);
  color: #e57373;
}
body.body--dark .notes-cell-text {
  color: #d0d3d8;
}
body.body--dark .mobile-notes-line {
  background-color: #303132;
  color: #b0b3b8;
}
body.body--dark .student-pill {
  background-color: color-mix(in srgb, var(--q-primary) 18%, #242526);
  border-color: color-mix(in srgb, var(--q-primary) 45%, #3a3b3c);
}
body.body--dark .current-binds-box {
  border-color: #3a3b3c;
}
body.body--dark .bind-type-card {
  background-color: #2b2c2e;
  border-color: #3e4042;
  color: #b0b3b8;
}
body.body--dark .bind-type-card:hover {
  background-color: #333538;
  border-color: #4f5256;
}
body.body--dark .bind-type-card.is-selected {
  background-color: color-mix(in srgb, var(--q-primary) 16%, #242526);
  border-color: var(--q-primary);
  color: var(--q-primary);
}
body.body--dark .bind-type-desc {
  color: #8a8d91;
}
</style>
