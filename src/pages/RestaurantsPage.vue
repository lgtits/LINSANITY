<template>
  <q-page padding>
    <q-inner-loading :showing="loading" label="載入中..." />

    <!-- ══ 第一列：柔和工具列卡片 ══ -->
    <div class="page-toolbar q-mb-md">
      <div class="toolbar-left">
        <span class="toolbar-title">訂餐管理</span>
        <span class="status-pill">
          <span class="status-dot" />
          {{ tab === 'restaurants' ? `餐廳 ${restaurants.length} 家` : `餐點 ${menuItems.length} 項` }}
        </span>
      </div>

      <div class="toolbar-actions">
        <q-btn
          v-if="!showDeleted && tab === 'restaurants'"
          unelevated
          no-caps
          color="primary"
          icon="add"
          label="新增餐廳"
          class="toolbar-btn-primary"
          @click="openAddRestaurant"
        />
        <q-btn
          v-if="!showDeleted && tab === 'menu'"
          unelevated
          no-caps
          color="primary"
          icon="add"
          label="新增餐點"
          class="toolbar-btn-primary"
          @click="openAddMenu"
        />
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
      <q-tab name="restaurants" no-caps>
        <div class="row items-center no-wrap q-gutter-xs">
          <q-icon name="store" size="17px" />
          <span>餐廳</span>
          <q-badge
            :color="tab === 'restaurants' ? 'primary' : 'grey-5'"
            text-color="white"
            rounded
            style="font-size: 11px"
          >
            {{ restaurants.length }}
          </q-badge>
        </div>
      </q-tab>
      <q-tab name="menu" no-caps>
        <div class="row items-center no-wrap q-gutter-xs">
          <q-icon name="menu_book" size="17px" />
          <span>餐點</span>
          <q-badge
            :color="tab === 'menu' ? 'primary' : 'grey-5'"
            text-color="white"
            rounded
            style="font-size: 11px"
          >
            {{ menuItems.length }}
          </q-badge>
        </div>
      </q-tab>
    </q-tabs>

    <q-tab-panels v-model="tab" animated class="bg-transparent">

      <!-- ===== 餐廳 tab ===== -->
      <q-tab-panel name="restaurants" class="q-pa-none">
        <div class="page-filterbar q-mb-sm">
          <div class="filter-controls">
            <div class="view-segment">
              <button
                type="button"
                :class="['view-segment-btn', { 'view-segment-btn--active': !showDeleted }]"
                @click="showDeleted = false"
              >
                <span>使用中</span>
                <span class="view-segment-count">{{ restaurants.length }}</span>
              </button>
              <button
                type="button"
                :class="['view-segment-btn', { 'view-segment-btn--deleted': showDeleted }]"
                @click="showDeleted = true"
              >
                <q-icon name="delete_outline" size="15px" />
                <span>已刪除</span>
                <span v-if="deletedRestaurants.length" class="view-segment-count">{{ deletedRestaurants.length }}</span>
              </button>
            </div>
          </div>
          <span class="filter-count">共 {{ displayRestaurants.length }} 家</span>
        </div>

        <div v-if="showDeleted" class="soft-hint-banner soft-hint-banner--warning q-mb-md">
          <q-icon name="info" color="orange-7" size="17px" class="q-mr-xs" />
          <span class="text-caption col">目前檢視已刪除的餐廳，可點選「復原」或「永久刪除」</span>
          <q-btn flat dense no-caps size="sm" color="primary" label="返回使用中" @click="showDeleted = false" />
        </div>

        <!-- 空狀態 -->
        <div v-if="!loading && !displayRestaurants.length" class="empty-state-box">
          <q-icon name="store" size="52px" class="q-mb-sm text-grey-5" />
          <div class="text-subtitle1 text-grey-7">{{ showDeleted ? '沒有已刪除的餐廳' : '尚無餐廳資料' }}</div>
        </div>

        <!-- 手機：卡片 -->
        <template v-else-if="$q.screen.lt.md">
          <div
            v-for="r in displayRestaurants"
            :key="r.id"
            class="data-mobile-card q-mb-sm"
            :class="{ 'is-muted': !r.active && !showDeleted }"
          >
            <div class="row items-start no-wrap">
              <div class="col" style="min-width: 0">
                <div class="row items-center q-gutter-xs">
                  <span class="text-subtitle2 text-weight-bold">{{ r.name }}</span>
                  <span class="status-tag" :class="r.active ? 'status-tag--active' : 'status-tag--inactive'">
                    {{ r.active ? '啟用' : '停用' }}
                  </span>
                  <span v-if="r.lineUserId" class="line-pill line-pill--linked">
                    <q-icon name="link" size="12px" />{{ contactMap[r.lineUserId] || '已綁 LINE' }}
                  </span>
                </div>
                <div v-if="r.phone" class="text-body2 text-grey-7 q-mt-xs">
                  <q-icon name="phone" size="14px" class="q-mr-xs" />{{ r.phone }}
                </div>
                <div v-if="r.address" class="text-caption text-grey-6 q-mt-xs">{{ r.address }}</div>
              </div>
              <div class="row items-center no-wrap q-gutter-xs q-ml-xs">
                <template v-if="showDeleted">
                  <q-btn flat round dense size="sm" icon="restore" class="row-icon-btn row-icon-btn--accent" @click="restoreRestaurant(r)">
                    <q-tooltip>復原</q-tooltip>
                  </q-btn>
                  <q-btn flat round dense size="sm" icon="delete_forever" class="row-icon-btn row-icon-btn--danger" @click="confirmPurgeRestaurant(r)">
                    <q-tooltip>永久刪除</q-tooltip>
                  </q-btn>
                </template>
                <template v-else>
                  <q-btn flat round dense size="sm" icon="restaurant_menu" class="row-icon-btn row-icon-btn--accent" @click="openAddMenuForRestaurant(r)">
                    <q-tooltip>增加餐點</q-tooltip>
                  </q-btn>
                  <q-btn flat round dense size="sm" icon="edit" class="row-icon-btn" @click="openEditRestaurant(r)">
                    <q-tooltip>編輯</q-tooltip>
                  </q-btn>
                  <q-btn flat round dense size="sm" :icon="r.active ? 'toggle_on' : 'toggle_off'" :color="r.active ? 'positive' : 'grey'" @click="toggleRestaurant(r)">
                    <q-tooltip>{{ r.active ? '停用' : '啟用' }}</q-tooltip>
                  </q-btn>
                  <q-btn flat round dense size="sm" icon="delete_outline" class="row-icon-btn row-icon-btn--danger" @click="confirmDeleteRestaurant(r)">
                    <q-tooltip>刪除</q-tooltip>
                  </q-btn>
                </template>
              </div>
            </div>
          </div>
        </template>

        <!-- 桌機：質感圓角表格 -->
        <div v-else class="data-table-wrap">
          <q-table
            :rows="displayRestaurants"
            :columns="rColumns"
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
            <template #body-cell-address="props">
              <q-td :props="props">
                <span v-if="props.row.address" class="text-grey-7">{{ props.row.address }}</span>
                <span v-else class="text-grey-4">—</span>
              </q-td>
            </template>
            <template #body-cell-line="props">
              <q-td :props="props">
                <div v-if="props.row.lineUserId" class="row items-center q-gutter-xs no-wrap">
                  <span class="line-pill line-pill--linked">已綁</span>
                  <span v-if="contactMap[props.row.lineUserId]" class="text-grey-8">
                    {{ contactMap[props.row.lineUserId] }}
                  </span>
                </div>
                <span v-else class="line-pill line-pill--unlinked">未綁</span>
              </q-td>
            </template>
            <template #body-cell-active="props">
              <q-td :props="props" class="text-center">
                <span class="status-tag" :class="props.row.active ? 'status-tag--active' : 'status-tag--inactive'">
                  {{ props.row.active ? '啟用' : '停用' }}
                </span>
              </q-td>
            </template>
            <template #body-cell-actions="props">
              <q-td :props="props" class="text-right">
                <div class="row items-center justify-end no-wrap q-gutter-xs">
                  <template v-if="showDeleted">
                    <q-btn flat dense round size="sm" icon="restore" class="row-icon-btn row-icon-btn--accent" @click="restoreRestaurant(props.row)">
                      <q-tooltip>復原</q-tooltip>
                    </q-btn>
                    <q-btn flat dense round size="sm" icon="delete_forever" class="row-icon-btn row-icon-btn--danger" @click="confirmPurgeRestaurant(props.row)">
                      <q-tooltip>永久刪除</q-tooltip>
                    </q-btn>
                  </template>
                  <template v-else>
                    <q-btn flat dense round size="sm" icon="restaurant_menu" class="row-icon-btn row-icon-btn--accent" @click="openAddMenuForRestaurant(props.row)">
                      <q-tooltip>增加餐點</q-tooltip>
                    </q-btn>
                    <q-btn flat dense round size="sm" icon="edit" class="row-icon-btn" @click="openEditRestaurant(props.row)">
                      <q-tooltip>編輯</q-tooltip>
                    </q-btn>
                    <q-btn flat dense round size="sm" :icon="props.row.active ? 'toggle_on' : 'toggle_off'" :color="props.row.active ? 'positive' : 'grey'" @click="toggleRestaurant(props.row)">
                      <q-tooltip>{{ props.row.active ? '停用' : '啟用' }}</q-tooltip>
                    </q-btn>
                    <q-btn flat dense round size="sm" icon="delete_outline" class="row-icon-btn row-icon-btn--danger" @click="confirmDeleteRestaurant(props.row)">
                      <q-tooltip>刪除</q-tooltip>
                    </q-btn>
                  </template>
                </div>
              </q-td>
            </template>
          </q-table>
        </div>
      </q-tab-panel>

      <!-- ===== 餐點 tab ===== -->
      <q-tab-panel name="menu" class="q-pa-none">
        <div class="page-filterbar q-mb-sm">
          <div class="filter-controls">
            <div class="view-segment">
              <button
                type="button"
                :class="['view-segment-btn', { 'view-segment-btn--active': !showDeleted }]"
                @click="showDeleted = false"
              >
                <span>使用中</span>
                <span class="view-segment-count">{{ menuItems.length }}</span>
              </button>
              <button
                type="button"
                :class="['view-segment-btn', { 'view-segment-btn--deleted': showDeleted }]"
                @click="showDeleted = true"
              >
                <q-icon name="delete_outline" size="15px" />
                <span>已刪除</span>
                <span v-if="deletedMenuItems.length" class="view-segment-count">{{ deletedMenuItems.length }}</span>
              </button>
            </div>

            <!-- 篩選餐廳膠囊 -->
            <button
              type="button"
              class="filter-pill"
              :class="{ 'is-active': !!filterRestaurant }"
            >
              <q-icon name="store" size="14px" class="filter-pill-icon" />
              <span>{{ filterRestaurant ? restaurantName(filterRestaurant) : '全部餐廳' }}</span>
              <q-icon
                v-if="filterRestaurant"
                name="close"
                size="13px"
                class="filter-pill-clear"
                @click.stop="filterRestaurant = null"
              />
              <q-icon v-else name="expand_more" size="15px" class="filter-pill-arrow" />
              <q-menu auto-close>
                <q-list dense style="min-width: 150px; max-height: 280px">
                  <q-item clickable :active="filterRestaurant === null" @click="filterRestaurant = null">
                    <q-item-section>全部餐廳</q-item-section>
                  </q-item>
                  <q-item
                    v-for="opt in restaurantOptions"
                    :key="opt.value"
                    clickable
                    :active="filterRestaurant === opt.value"
                    @click="filterRestaurant = opt.value"
                  >
                    <q-item-section>{{ opt.label }}</q-item-section>
                  </q-item>
                </q-list>
              </q-menu>
            </button>
          </div>

          <span class="filter-count">共 {{ filteredMenu.length }} 項</span>
        </div>

        <div v-if="showDeleted" class="soft-hint-banner soft-hint-banner--warning q-mb-md">
          <q-icon name="info" color="orange-7" size="17px" class="q-mr-xs" />
          <span class="text-caption col">目前檢視已刪除的餐點，可點選「復原」或「永久刪除」</span>
          <q-btn flat dense no-caps size="sm" color="primary" label="返回使用中" @click="showDeleted = false" />
        </div>

        <!-- 空狀態 -->
        <div v-if="!loading && !filteredMenu.length" class="empty-state-box">
          <q-icon name="menu_book" size="52px" class="q-mb-sm text-grey-5" />
          <div class="text-subtitle1 text-grey-7">{{ showDeleted ? '沒有已刪除的餐點' : '尚無餐點資料' }}</div>
        </div>

        <!-- 手機：卡片 -->
        <template v-else-if="$q.screen.lt.md">
          <div v-for="m in filteredMenu" :key="m.id" class="data-mobile-card q-mb-sm">
            <div class="row items-start no-wrap">
              <div class="col" style="min-width: 0">
                <div class="row items-center q-gutter-xs">
                  <span class="text-subtitle2 text-weight-bold">{{ m.name }}</span>
                  <span class="status-tag" :class="m.available ? 'status-tag--active' : 'status-tag--inactive'">
                    {{ m.available ? '供應中' : '停供' }}
                  </span>
                </div>
                <div class="text-caption text-grey-7 q-mt-xs">{{ restaurantName(m.restaurantId) }}</div>
                <div class="row items-baseline q-gutter-xs q-mt-xs">
                  <span class="text-subtitle1 text-primary text-weight-bold">${{ m.price }}</span>
                  <span class="text-caption text-grey-6">預設 {{ m.defaultQty ?? 1 }} 份</span>
                </div>
              </div>
              <div class="row items-center no-wrap q-gutter-xs q-ml-xs">
                <template v-if="showDeleted">
                  <q-btn flat round dense size="sm" icon="restore" class="row-icon-btn row-icon-btn--accent" @click="restoreMenu(m)">
                    <q-tooltip>復原</q-tooltip>
                  </q-btn>
                  <q-btn flat round dense size="sm" icon="delete_forever" class="row-icon-btn row-icon-btn--danger" @click="confirmPurgeMenu(m)">
                    <q-tooltip>永久刪除</q-tooltip>
                  </q-btn>
                </template>
                <template v-else>
                  <q-btn flat round dense size="sm" icon="edit" class="row-icon-btn" @click="openEditMenu(m)">
                    <q-tooltip>編輯</q-tooltip>
                  </q-btn>
                  <q-btn flat round dense size="sm" :icon="m.available ? 'visibility' : 'visibility_off'" :color="m.available ? 'positive' : 'grey'" @click="toggleMenu(m)">
                    <q-tooltip>{{ m.available ? '停供' : '供應' }}</q-tooltip>
                  </q-btn>
                  <q-btn flat round dense size="sm" icon="delete_outline" class="row-icon-btn row-icon-btn--danger" @click="confirmDeleteMenu(m)">
                    <q-tooltip>刪除</q-tooltip>
                  </q-btn>
                </template>
              </div>
            </div>
          </div>
        </template>

        <!-- 桌機：質感圓角表格 -->
        <div v-else class="data-table-wrap">
          <q-table
            :rows="filteredMenu"
            :columns="mColumns"
            row-key="id"
            flat
            :rows-per-page-options="[20, 50, 0]"
            rows-per-page-label="每頁筆數"
          >
            <template #body-cell-restaurantId="props">
              <q-td :props="props">{{ restaurantName(props.row.restaurantId) }}</q-td>
            </template>
            <template #body-cell-name="props">
              <q-td :props="props">
                <span class="text-weight-bold">{{ props.row.name }}</span>
              </q-td>
            </template>
            <template #body-cell-price="props">
              <q-td :props="props" class="text-primary text-weight-bold">${{ props.row.price }}</q-td>
            </template>
            <template #body-cell-available="props">
              <q-td :props="props" class="text-center">
                <span class="status-tag" :class="props.row.available ? 'status-tag--active' : 'status-tag--inactive'">
                  {{ props.row.available ? '供應中' : '停供' }}
                </span>
              </q-td>
            </template>
            <template #body-cell-actions="props">
              <q-td :props="props" class="text-right">
                <div class="row items-center justify-end no-wrap q-gutter-xs">
                  <template v-if="showDeleted">
                    <q-btn flat dense round size="sm" icon="restore" class="row-icon-btn row-icon-btn--accent" @click="restoreMenu(props.row)">
                      <q-tooltip>復原</q-tooltip>
                    </q-btn>
                    <q-btn flat dense round size="sm" icon="delete_forever" class="row-icon-btn row-icon-btn--danger" @click="confirmPurgeMenu(props.row)">
                      <q-tooltip>永久刪除</q-tooltip>
                    </q-btn>
                  </template>
                  <template v-else>
                    <q-btn flat dense round size="sm" icon="edit" class="row-icon-btn" @click="openEditMenu(props.row)">
                      <q-tooltip>編輯</q-tooltip>
                    </q-btn>
                    <q-btn flat dense round size="sm" :icon="props.row.available ? 'visibility' : 'visibility_off'" :color="props.row.available ? 'positive' : 'grey'" @click="toggleMenu(props.row)">
                      <q-tooltip>{{ props.row.available ? '停供' : '供應' }}</q-tooltip>
                    </q-btn>
                    <q-btn flat dense round size="sm" icon="delete_outline" class="row-icon-btn row-icon-btn--danger" @click="confirmDeleteMenu(props.row)">
                      <q-tooltip>刪除</q-tooltip>
                    </q-btn>
                  </template>
                </div>
              </q-td>
            </template>
          </q-table>
        </div>
      </q-tab-panel>
    </q-tab-panels>

    <!-- ══════ 餐廳 Dialog（統一分區圓角白卡風格）══════ -->
    <q-dialog v-model="showRestaurantDialog" persistent>
      <q-card class="modern-dialog-card">
        <q-card-section class="modern-dialog-header">
          <span class="text-subtitle1 text-weight-bold">{{ isEdit ? '編輯餐廳' : '新增餐廳' }}</span>
          <q-space />
          <q-btn icon="close" flat round dense size="sm" class="text-grey-6" v-close-popup />
        </q-card-section>

        <q-form @submit.prevent="saveRestaurant">
          <q-card-section class="modern-dialog-body">
            <div class="modern-dialog-section q-gutter-y-sm">
              <q-input v-model="rForm.name" label="餐廳名稱 *" outlined dense :rules="[v => !!v || '必填']" />
              <q-input v-model="rForm.phone" label="電話" outlined dense />
              <q-input v-model="rForm.address" label="地址" outlined dense />
              <q-select
                v-model="rForm.lineUserId"
                :options="filteredContactOptions"
                label="綁定 LINE 好友"
                outlined
                dense
                clearable
                emit-value
                map-options
                use-input
                fill-input
                hide-selected
                input-debounce="0"
                :disable="!contacts.length && !rForm.lineUserId"
                :hint="contacts.length ? '可輸入 LINE 名稱或訊息搜尋' : '尚無 LINE 好友（需先加入官方帳號好友才能選）'"
                @filter="filterContacts"
                @clear="rForm.lineUserId = ''"
              >
                <template #option="scope">
                  <q-item v-bind="scope.itemProps">
                    <q-item-section avatar>
                      <q-avatar size="28px" class="line-avatar">
                        <img
                          v-if="scope.opt.pictureUrl && !brokenAvatars.has(scope.opt.pictureUrl)"
                          :src="scope.opt.pictureUrl"
                          referrerpolicy="no-referrer"
                          @error="brokenAvatars.add(scope.opt.pictureUrl)"
                        />
                        <q-icon v-else name="person" size="18px" class="line-avatar-icon" />
                      </q-avatar>
                    </q-item-section>
                    <q-item-section>
                      <q-item-label>{{ scope.opt.displayName }}</q-item-label>
                      <q-item-label v-if="scope.opt.caption" caption>{{ scope.opt.caption }}</q-item-label>
                    </q-item-section>
                  </q-item>
                </template>
                <template #no-option>
                  <q-item>
                    <q-item-section class="text-grey">找不到符合的 LINE 好友</q-item-section>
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
              icon="check"
              :label="isEdit ? '更新' : '新增'"
              class="toolbar-btn-primary"
            />
          </q-card-actions>
        </q-form>
      </q-card>
    </q-dialog>

    <!-- ══════ 餐點 Dialog（統一分區圓角白卡風格）══════ -->
    <q-dialog v-model="showMenuDialog" persistent>
      <q-card class="modern-dialog-card">
        <q-card-section class="modern-dialog-header">
          <span class="text-subtitle1 text-weight-bold">{{ isEdit ? '編輯餐點' : '新增餐點' }}</span>
          <q-space />
          <q-btn icon="close" flat round dense size="sm" class="text-grey-6" v-close-popup />
        </q-card-section>

        <q-form @submit.prevent="saveMenu">
          <q-card-section class="modern-dialog-body">
            <div class="modern-dialog-section q-gutter-y-sm">
              <q-select
                v-model="mForm.restaurantId"
                :options="restaurantOptions"
                label="所屬餐廳 *"
                outlined
                dense
                emit-value
                map-options
                :rules="[v => !!v || '必填']"
              />
              <q-input v-model="mForm.name" label="餐點名稱 *" outlined dense :rules="[v => !!v || '必填']" />
              <div class="row q-col-gutter-sm">
                <div class="col-6">
                  <q-input v-model.number="mForm.price" label="價格 *" outlined dense type="number" prefix="$" :rules="[v => v > 0 || '請輸入正確價格']" />
                </div>
                <div class="col-6">
                  <q-input v-model.number="mForm.defaultQty" label="預設數量 *" outlined dense type="number" min="1" :rules="[v => v >= 1 || '至少為 1']" />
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
              icon="check"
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
import { ref, reactive, computed, onMounted } from 'vue'
import { useQuasar } from 'quasar'
import { restaurantService } from '../services/restaurantService'
import { lineContactService } from '../services/lineContactService'
import { parentService } from '../services/parentService'

const $q = useQuasar()

const loading = ref(true)
const tab = ref('restaurants')
const restaurants = ref([])
const menuItems = ref([])
const deletedRestaurants = ref([])
const deletedMenuItems = ref([])
const contacts = ref([])
const parents = ref([])
const showDeleted = ref(false)
const filterRestaurant = ref(null)
const isEdit = ref(false)
const showRestaurantDialog = ref(false)
const showMenuDialog = ref(false)

const emptyR = () => ({ name: '', phone: '', address: '', lineUserId: '' })
const emptyM = () => ({ restaurantId: '', name: '', price: 0, defaultQty: 1 })
const rForm = ref(emptyR())
const mForm = ref(emptyM())

const rColumns = [
  { name: 'name',    label: '名稱', field: 'name',       align: 'left', sortable: true },
  { name: 'phone',   label: '電話', field: 'phone',      align: 'left' },
  { name: 'address', label: '地址', field: 'address',    align: 'left' },
  { name: 'line',    label: 'LINE', field: 'lineUserId', align: 'left' },
  { name: 'active',  label: '狀態', field: 'active',     align: 'center' },
  { name: 'actions', label: '操作', field: 'actions',    align: 'right', style: 'width: 156px' }
]

const mColumns = [
  { name: 'restaurantId', label: '餐廳',   field: 'restaurantId', align: 'left' },
  { name: 'name',         label: '餐點',   field: 'name',         align: 'left', sortable: true },
  { name: 'price',        label: '價格',   field: 'price',        align: 'right', sortable: true },
  { name: 'defaultQty',   label: '預設數量', field: 'defaultQty', align: 'center' },
  { name: 'available',    label: '狀態',   field: 'available',    align: 'center' },
  { name: 'actions',      label: '操作',   field: 'actions',      align: 'right', style: 'width: 132px' }
]

// 下拉選單一律只給未刪除的餐廳，避免把餐點指派到已刪除的餐廳
const restaurantOptions = computed(() =>
  restaurants.value.map(r => ({ label: r.name, value: r.id }))
)

const displayRestaurants = computed(() =>
  showDeleted.value ? deletedRestaurants.value : restaurants.value
)

const displayMenu = computed(() =>
  showDeleted.value ? deletedMenuItems.value : menuItems.value
)

const filteredMenu = computed(() =>
  filterRestaurant.value
    ? displayMenu.value.filter(m => m.restaurantId === filterRestaurant.value)
    : displayMenu.value
)

// 已刪除的餐點可能隸屬已刪除的餐廳，兩份名單都要查
function restaurantName(id) {
  const all = [...restaurants.value, ...deletedRestaurants.value]
  return all.find(r => r.id === id)?.name || '-'
}

const contactMap = computed(() =>
  Object.fromEntries(contacts.value.map(c => [c.userId, c.displayName || '']))
)

const contactFilter = ref('')
const brokenAvatars = reactive(new Set())

const contactOptions = computed(() => {
  const restaurantMap = Object.fromEntries(restaurants.value.map(r => [r.id, r.name]))
  const parentMap = Object.fromEntries(parents.value.map(p => [p.id, p.name]))
  const list = contacts.value.map(c => {
    const isSelf = c.linkedRestaurantId && c.linkedRestaurantId === rForm.value.id
    const tags = []
    if (c.isFollowing === false) tags.push('已封鎖')
    if (!isSelf && c.linkedRestaurantId && restaurantMap[c.linkedRestaurantId]) {
      tags.push(`已綁餐廳：${restaurantMap[c.linkedRestaurantId]}`)
    }
    if (c.linkedParentId && parentMap[c.linkedParentId]) {
      tags.push(`已綁家長：${parentMap[c.linkedParentId]}`)
    }
    const displayName = c.displayName || '(未命名)'
    const caption = [...tags, c.notes, c.lastMessage].filter(Boolean).join(' ・ ')
    return {
      label: displayName,
      displayName,
      pictureUrl: c.pictureUrl || '',
      caption,
      searchText: `${displayName} ${caption}`.toLowerCase(),
      value: c.userId
    }
  })
  if (rForm.value.lineUserId && !list.some(o => o.value === rForm.value.lineUserId)) {
    list.unshift({
      label: rForm.value.lineUserId,
      displayName: rForm.value.lineUserId,
      pictureUrl: '',
      caption: '目前綁定（不在好友列表中）',
      searchText: rForm.value.lineUserId.toLowerCase(),
      value: rForm.value.lineUserId
    })
  }
  return list
})

const filteredContactOptions = computed(() => {
  const q = contactFilter.value.trim().toLowerCase()
  if (!q) return contactOptions.value
  return contactOptions.value.filter(o => o.searchText.includes(q))
})

function filterContacts(val, update) {
  update(() => {
    contactFilter.value = val || ''
  })
}

async function reload() {
  const [live, liveMenu, gone, goneMenu, lineList, parentList] = await Promise.all([
    restaurantService.getAll(),
    restaurantService.getMenuItems(),
    restaurantService.getDeletedRestaurants(),
    restaurantService.getDeletedMenuItems(),
    lineContactService.getAll().catch(() => []),
    parentService.getAll().catch(() => [])
  ])
  restaurants.value = live
  menuItems.value = liveMenu
  deletedRestaurants.value = gone
  deletedMenuItems.value = goneMenu
  contacts.value = lineList
  parents.value = parentList
}

onMounted(async () => {
  try {
    await reload()
  } finally {
    loading.value = false
  }
})

function openAddRestaurant() {
  isEdit.value = false
  rForm.value = emptyR()
  showRestaurantDialog.value = true
}

function openAddMenu() {
  isEdit.value = false
  mForm.value = emptyM()
  showMenuDialog.value = true
}

function openAddMenuForRestaurant(r) {
  isEdit.value = false
  mForm.value = { ...emptyM(), restaurantId: r.id }
  showMenuDialog.value = true
}

function openEditRestaurant(r) {
  isEdit.value = true
  rForm.value = { ...r, lineUserId: r.lineUserId || '' }
  showRestaurantDialog.value = true
}

function openEditMenu(m) {
  isEdit.value = true
  mForm.value = { ...m }
  showMenuDialog.value = true
}

async function saveRestaurant() {
  const lineUserId = (rForm.value.lineUserId || '').trim()
  const payload = {
    name: rForm.value.name,
    phone: rForm.value.phone,
    address: rForm.value.address,
    lineUserId
  }
  let rid = rForm.value.id
  if (isEdit.value) {
    const updated = await restaurantService.updateRestaurant(rid, payload)
    const idx = restaurants.value.findIndex(r => r.id === updated.id)
    if (idx !== -1) restaurants.value[idx] = updated
    $q.notify({ message: '餐廳已更新', color: 'positive', icon: 'check' })
  } else {
    const created = await restaurantService.createRestaurant(payload)
    rid = created.id
    restaurants.value.push(created)
    $q.notify({ message: '餐廳已新增', color: 'positive', icon: 'check' })
  }

  // 同步 LINE 聯絡人綁定
  if (lineUserId && contacts.value.some(c => c.userId === lineUserId)) {
    await lineContactService.linkRestaurant(lineUserId, rid)
  } else if (isEdit.value) {
    await lineContactService.unlinkRestaurant(rid)
  }
  contacts.value = await lineContactService.getAll().catch(() => contacts.value)

  showRestaurantDialog.value = false
}

async function saveMenu() {
  if (isEdit.value) {
    const updated = await restaurantService.updateMenuItem(mForm.value.id, mForm.value)
    const idx = menuItems.value.findIndex(m => m.id === updated.id)
    if (idx !== -1) menuItems.value[idx] = updated
    $q.notify({ message: '餐點已更新', color: 'positive', icon: 'check' })
  } else {
    const created = await restaurantService.createMenuItem(mForm.value)
    menuItems.value.push(created)
    $q.notify({ message: '餐點已新增', color: 'positive', icon: 'check' })
  }
  showMenuDialog.value = false
}

async function toggleRestaurant(r) {
  const updated = await restaurantService.updateRestaurant(r.id, { active: !r.active })
  const idx = restaurants.value.findIndex(x => x.id === r.id)
  if (idx !== -1) restaurants.value[idx] = updated
}

async function toggleMenu(m) {
  const updated = await restaurantService.updateMenuItem(m.id, { available: !m.available })
  const idx = menuItems.value.findIndex(x => x.id === m.id)
  if (idx !== -1) menuItems.value[idx] = updated
}

function confirmDeleteRestaurant(r) {
  $q.dialog({
    title: '確認刪除',
    message: `刪除「${r.name}」後，該餐廳的餐點也會一併隱藏。歷史訂單不受影響，可從「已刪除」復原。`,
    cancel: { flat: true, label: '取消' },
    ok: { color: 'negative', label: '刪除' },
    persistent: true
  }).onOk(async () => {
    await restaurantService.removeRestaurant(r.id)
    await reload()
    $q.notify({ message: '餐廳已刪除', color: 'negative', icon: 'delete' })
  })
}

function confirmDeleteMenu(m) {
  $q.dialog({
    title: '確認刪除',
    message: `確定刪除餐點「${m.name}」？歷史訂單不受影響，可從「已刪除」復原。`,
    cancel: { flat: true, label: '取消' },
    ok: { color: 'negative', label: '刪除' },
    persistent: true
  }).onOk(async () => {
    await restaurantService.removeMenuItem(m.id)
    await reload()
    $q.notify({ message: '餐點已刪除', color: 'negative', icon: 'delete' })
  })
}

async function restoreRestaurant(r) {
  await restaurantService.restoreRestaurant(r.id)
  await reload()
  $q.notify({ message: '餐廳已復原', color: 'positive', icon: 'restore' })
}

async function restoreMenu(m) {
  await restaurantService.restoreMenuItem(m.id)
  await reload()
  $q.notify({ message: '餐點已復原', color: 'positive', icon: 'restore' })
}

// 永久刪除：主檔真的消失，歷史訂單靠下單當下的名稱/價格快照保留
function confirmPurgeRestaurant(r) {
  $q.dialog({
    title: '永久刪除',
    message: `「${r.name}」與其所有餐點將從資料庫移除，無法復原。歷史訂單會保留餐廳名稱，但不再連結到此餐廳。`,
    cancel: { flat: true, label: '取消' },
    ok: { color: 'negative', label: '永久刪除' },
    persistent: true
  }).onOk(async () => {
    await restaurantService.permanentDeleteRestaurant(r.id)
    await reload()
    $q.notify({ message: '餐廳已永久刪除', color: 'negative', icon: 'delete_forever' })
  })
}

function confirmPurgeMenu(m) {
  $q.dialog({
    title: '永久刪除',
    message: `餐點「${m.name}」將從資料庫移除，無法復原。歷史訂單會保留餐點名稱與價格，但不再連結到此餐點。`,
    cancel: { flat: true, label: '取消' },
    ok: { color: 'negative', label: '永久刪除' },
    persistent: true
  }).onOk(async () => {
    await restaurantService.permanentDeleteMenuItem(m.id)
    await reload()
    $q.notify({ message: '餐點已永久刪除', color: 'negative', icon: 'delete_forever' })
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
.page-tabs {
  border-bottom: 1px solid #e6e8ec;
}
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
.filter-count {
  font-size: 12.5px;
  font-weight: 600;
  color: #5f6672;
}
.soft-hint-banner {
  display: flex;
  align-items: center;
  padding: 8px 14px;
  border-radius: 10px;
  border: 1px solid transparent;
}
.soft-hint-banner--warning {
  background-color: #fff8e1;
  border-color: #ffe0b2;
  color: #7c4a03;
}

.view-segment {
  display: inline-flex;
  align-items: center;
  gap: 2px;
  padding: 3px;
  height: 34px;
  border-radius: 8px;
  background-color: #eef0f3;
  border: 1px solid #e2e5ea;
}

.view-segment-btn {
  display: inline-flex;
  align-items: center;
  gap: 5px;
  height: 26px;
  padding: 0 10px;
  border: none;
  border-radius: 6px;
  background: transparent;
  color: #61656b;
  font-size: 12.5px;
  font-weight: 500;
  line-height: 1.2;
  cursor: pointer;
  transition: background-color 0.15s ease, color 0.15s ease, box-shadow 0.15s ease;
}

.view-segment-btn:not(.view-segment-btn--active):not(.view-segment-btn--deleted):hover {
  color: #212121;
}

.view-segment-btn--active {
  background-color: #ffffff;
  color: var(--q-primary);
  font-weight: 600;
  box-shadow: 0 1px 2px rgba(0, 0, 0, 0.08);
}

.view-segment-btn--deleted {
  background-color: #ffffff;
  color: var(--q-negative);
  font-weight: 600;
  box-shadow: 0 1px 2px rgba(0, 0, 0, 0.08);
}

.view-segment-count {
  font-size: 11px;
  font-weight: 600;
  padding: 1px 6px;
  border-radius: 999px;
  background-color: rgba(0, 0, 0, 0.07);
  color: inherit;
  font-variant-numeric: tabular-nums;
}

.view-segment-btn--active .view-segment-count {
  background-color: color-mix(in srgb, var(--q-primary) 13%, transparent);
}

.view-segment-btn--deleted .view-segment-count {
  background-color: color-mix(in srgb, var(--q-negative) 13%, transparent);
}

/* ── 列表、狀態標籤與卡片 ── */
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
.data-mobile-card.is-muted {
  opacity: 0.6;
}
.status-tag {
  display: inline-flex;
  align-items: center;
  padding: 2px 9px;
  border-radius: 999px;
  font-size: 11.5px;
  font-weight: 600;
  white-space: nowrap;
}
.status-tag--active {
  background-color: #e8f5e9;
  color: #2e7d32;
}
.status-tag--inactive {
  background-color: #f0f2f5;
  color: #7a828f;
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
.line-avatar {
  background-color: #eaedf2;
  border: 1px solid #e2e5ea;
}
.line-avatar-icon {
  color: #8c95a3;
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
</style>

<style>
body.body--dark .view-segment {
  background-color: #303132;
  border-color: rgba(255, 255, 255, 0.08);
}
body.body--dark .view-segment-btn {
  color: #9a9da1;
}
body.body--dark .view-segment-btn:not(.view-segment-btn--active):not(.view-segment-btn--deleted):hover {
  color: #e4e6eb;
}
body.body--dark .view-segment-btn--active,
body.body--dark .view-segment-btn--deleted {
  background-color: #242526;
  box-shadow: 0 1px 4px rgba(0, 0, 0, 0.35);
}
body.body--dark .view-segment-count {
  background-color: rgba(255, 255, 255, 0.1);
}
body.body--dark .status-tag--active,
body.body--dark .line-pill--linked {
  background-color: rgba(76, 175, 80, 0.18);
  color: #81c784;
}
body.body--dark .status-tag--inactive,
body.body--dark .line-pill--unlinked {
  background-color: #303132;
  color: #9a9da1;
}
body.body--dark .line-avatar {
  background-color: #303132;
  border-color: #3e4042;
}
body.body--dark .line-avatar-icon {
  color: #8a8d91;
}
</style>
