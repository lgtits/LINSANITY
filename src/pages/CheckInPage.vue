<template>
  <q-page padding>
    <q-inner-loading :showing="loading" label="載入中..." />

    <!-- ══ 第一列：柔和工具列卡片（月份膠囊 + 狀態 + 操作按鈕）══ -->
    <div class="checkin-toolbar q-mb-md">
      <div class="toolbar-left">
        <div class="month-pill">
          <q-btn flat round dense size="sm" icon="chevron_left" class="month-nav-btn" @click="prevMonth" />
          <span class="month-label">
            {{ selectedYear }}年 {{ String(selectedMonth).padStart(2, '0') }}月
          </span>
          <q-btn flat round dense size="sm" icon="chevron_right" class="month-nav-btn" @click="nextMonth" />
        </div>

        <q-btn
          v-if="!isCurrentMonth"
          flat
          no-caps
          dense
          label="本月"
          class="toolbar-btn-ghost"
          @click="goToCurrentMonth"
        />

        <span
          class="mode-pill"
          :class="isVacationMode ? 'mode-pill--vacation' : 'mode-pill--semester'"
        >
          <span class="mode-dot" />
          {{ isVacationMode ? '寒暑假' : '學期間' }}
        </span>
      </div>

      <div class="toolbar-actions">
        <q-btn
          v-if="isVacationMode"
          unelevated
          no-caps
          icon="calculate"
          label="費率"
          class="toolbar-btn-secondary"
          @click="showRatesInfoDialog = true"
        >
          <q-tooltip>檢視當月計費說明</q-tooltip>
        </q-btn>

        <q-btn
          v-if="isPlanMode"
          unelevated
          no-caps
          color="primary"
          icon="tune"
          label="月份設定"
          class="toolbar-btn-primary"
          @click="openSettingsDialog"
        />

        <q-btn
          v-else
          unelevated
          no-caps
          color="primary"
          icon="move_down"
          label="帶入請假"
          class="toolbar-btn-primary"
          @click="openImportLeavesDialog"
        >
          <q-tooltip>把預先計算已登記的請假日，補進實際簽到尚未標記的空白格</q-tooltip>
        </q-btn>

        <q-btn
          unelevated
          no-caps
          icon="file_download"
          label="匯出"
          class="toolbar-btn-secondary"
          :disable="!filteredRows.length"
          @click="exportExcel"
        >
          <q-tooltip>匯出目前分頁為 Excel</q-tooltip>
        </q-btn>
      </div>
    </div>

    <!-- ══ 第二列：學校分組 Tab ══ -->
    <q-tabs
      v-model="selectedSchool"
      dense
      align="left"
      active-color="primary"
      indicator-color="primary"
      narrow-indicator
      outside-arrows
      mobile-arrows
      class="school-tabs q-mb-md"
    >
      <q-tab
        v-for="tab in schoolTabs"
        :key="tab.value"
        :name="tab.value"
        no-caps
      >
        <div class="row items-center no-wrap q-gutter-xs">
          <span>{{ tab.label }}</span>
          <q-badge
            :color="selectedSchool === tab.value ? 'primary' : 'grey-5'"
            text-color="white"
            rounded
            style="font-size: 11px"
          >
            {{ tab.count }}
          </q-badge>
        </div>
      </q-tab>
    </q-tabs>

    <!-- 資料庫尚未建表提示 -->
    <q-banner v-if="dbMissingError" class="bg-warning-hint q-mb-md rounded-borders">
      <template #avatar><q-icon name="warning" color="orange-7" /></template>
      <div class="text-body2">
        尚未在 Supabase 建立簽到系統資料表（<code>checkin_months</code> / <code>checkin_records</code>），
        請先執行 <code>supabase/migrations/20261228_add_checkin.sql</code>。
      </div>
    </q-banner>

    <!-- ══ 第三列：精簡膠囊篩選列 + 圖例 ══ -->
    <div class="checkin-filterbar q-mb-sm">
      <div class="filter-controls">
        <!-- 搜尋姓名 -->
        <div class="filter-search-box" :class="{ 'is-filled': !!search }">
          <q-icon name="search" size="16px" class="filter-search-icon" />
          <input
            v-model="search"
            type="text"
            placeholder="搜尋姓名..."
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

        <!-- 年級篩選膠囊 -->
        <button
          type="button"
          class="filter-pill"
          :class="{ 'is-active': selectedGrade !== null }"
        >
          <q-icon name="school" size="14px" class="filter-pill-icon" />
          <span>{{ selectedGrade !== null ? `${selectedGrade}年級` : '年級' }}</span>
          <q-icon
            v-if="selectedGrade !== null"
            name="close"
            size="13px"
            class="filter-pill-clear"
            @click.stop="selectedGrade = null"
          />
          <q-icon v-else name="expand_more" size="15px" class="filter-pill-arrow" />
          <q-menu auto-close>
            <q-list dense style="min-width: 118px">
              <q-item
                v-for="opt in gradeOptions"
                :key="String(opt.value)"
                clickable
                :active="selectedGrade === opt.value"
                @click="selectedGrade = opt.value"
              >
                <q-item-section>{{ opt.label }}</q-item-section>
              </q-item>
            </q-list>
          </q-menu>
        </button>

        <!-- 班別篩選膠囊（僅寒暑假模式顯示） -->
        <button
          v-if="showClassCol"
          type="button"
          class="filter-pill"
          :class="{ 'is-active': selectedClassFilter !== 'all' }"
        >
          <q-icon name="label_outline" size="14px" class="filter-pill-icon" />
          <span>{{ currentClassFilterLabel }}</span>
          <q-icon
            v-if="selectedClassFilter !== 'all'"
            name="close"
            size="13px"
            class="filter-pill-clear"
            @click.stop="selectedClassFilter = 'all'"
          />
          <q-icon v-else name="expand_more" size="15px" class="filter-pill-arrow" />
          <q-menu auto-close>
            <q-list dense style="min-width: 124px">
              <q-item
                v-for="opt in classFilterOptions"
                :key="opt.value"
                clickable
                :active="selectedClassFilter === opt.value"
                @click="selectedClassFilter = opt.value"
              >
                <q-item-section>{{ opt.label }}</q-item-section>
              </q-item>
            </q-list>
          </q-menu>
        </button>

        <!-- 只顯示上課學生切換膠囊（僅寒暑假模式顯示） -->
        <button
          v-if="showClassCol"
          type="button"
          class="filter-pill"
          :class="{ 'is-active': hideNoClass }"
          @click="hideNoClass = !hideNoClass"
        >
          <q-icon
            :name="hideNoClass ? 'check_circle' : 'radio_button_unchecked'"
            size="14px"
            class="filter-pill-icon"
          />
          <span>{{ monthExtraServices.length ? '只顯示上課／活動' : '只顯示上課' }}</span>
        </button>

        <!-- 一鍵清除篩選 -->
        <button
          v-if="hasActiveFilter"
          type="button"
          class="filter-reset-btn"
          @click="resetFilters"
        >
          清除篩選
        </button>
      </div>

      <!-- 右側：圖例 + 人數 -->
      <div class="filter-meta">
        <span class="legend-item">
          <span class="legend-dot legend-present"><q-icon name="check" size="11px" /></span>
          {{ showClassCol && hasMixedClass ? '出席/全天' : '出席' }}
        </span>
        <span v-if="showClassCol && hasMixedClass" class="legend-item">
          <span class="legend-dot legend-half">半</span>
          半天
        </span>
        <span class="legend-item">
          <span class="legend-dot legend-absent">假</span>
          請假
        </span>
        <span class="legend-item">
          <span class="legend-dot legend-holiday" />
          休假日
          <q-tooltip>點擊日期數字可切換休假／開放</q-tooltip>
        </span>
        <span class="filter-meta-divider" />
        <span class="filter-count">共 {{ filteredRows.length }} 位</span>
      </div>
    </div>

    <!-- ══ 主表格：月簽到矩陣 ══ -->
    <div v-if="!loading && filteredRows.length" class="checkin-table-wrap q-mb-md">
      <q-linear-progress v-if="loadingMonth" indeterminate color="primary" size="2px" />
      <table class="checkin-table">
        <thead>
          <tr>
            <th class="col-sticky col-grade">年級</th>
            <th
              class="col-sticky col-name"
              :class="{ 'sticky-edge': !showClassCol && !showMealCol }"
            >
              姓名
            </th>
            <th
              v-if="showClassCol"
              class="col-sticky-md col-class"
              :class="{ 'sticky-edge': !showMealCol }"
            >
              班別
            </th>
            <th
              v-if="showMealCol"
              class="col-sticky-md col-meal sticky-edge"
              :class="{ 'meal-no-class': !showClassCol }"
            >
              用餐
            </th>
            <th v-if="monthExtraServices.length" class="col-addons">
              {{ isPlanMode ? '報名活動' : '附加活動' }}
            </th>
            <th
              v-for="d in monthDays"
              :key="d.day"
              class="day-header"
              :class="{
                'is-holiday': d.isHoliday,
                'is-today': d.isToday,
                'is-override': d.isOverride
              }"
            >
              <div class="day-header-top" @click="toggleHoliday(d)">
                <div class="day-num">{{ d.day }}</div>
                <div class="day-dow">{{ d.dowLabel }}</div>
                <div v-if="d.isHoliday" class="day-tag">休</div>
                <q-tooltip :delay="250">
                  {{ selectedMonth }}/{{ d.day }}（週{{ d.dowLabel }}）·
                  {{ d.isHoliday ? '休假日（點擊可開放簽到）' : '上課日（點擊設為休假）' }}
                </q-tooltip>
              </div>
              <div
                v-if="!d.isHoliday"
                class="day-select-all"
                @click.stop="toggleColumnAll(d)"
              >
                <q-icon
                  :name="columnSelectState(d.day) === 'all' ? 'check_box' : columnSelectState(d.day) === 'partial' ? 'indeterminate_check_box' : 'check_box_outline_blank'"
                  size="15px"
                  :class="columnSelectState(d.day) === 'none' ? 'text-grey-5' : 'text-positive'"
                />
                <q-tooltip :delay="250">
                  {{ columnSelectState(d.day) === 'all' ? '點擊取消當日全選' : '點擊當日全選出席' }}
                </q-tooltip>
              </div>
            </th>
            <th class="col-summary">{{ isPlanMode ? '預計出席/請假' : '出席 / 請假' }}</th>
            <template v-if="showPricingCols">
              <th v-if="isPlanMode" class="col-fee">預收金額</th>
              <template v-else>
                <th class="col-fee">預收</th>
                <th class="col-fee">目前計費</th>
                <th class="col-diff">退 / 補</th>
              </template>
            </template>
          </tr>
        </thead>

        <tbody>
          <tr
            v-for="row in filteredRows"
            :key="row.student.id"
            :class="{ 'row-inactive': row.student.archived || row.student.deleted }"
          >
            <!-- 年級 -->
            <td class="col-sticky col-grade text-center text-grey-7">
              {{ row.student.grade }}年級
            </td>

            <!-- 姓名 -->
            <td
              class="col-sticky col-name"
              :class="{ 'sticky-edge': !showClassCol && !showMealCol }"
            >
              <div class="text-weight-bold text-grey-9 ellipsis">{{ row.student.name }}</div>
              <div
                v-if="row.student.deleted || row.student.archived"
                class="status-sub ellipsis"
              >
                {{ row.student.deleted ? '已刪除' : '已封存' }}
              </div>
              <div
                v-if="selectedSchool === '__all__' && row.student.school"
                class="school-sub ellipsis"
              >
                {{ row.student.school }}
              </div>
              <q-tooltip
                v-if="row.student.notes || row.student.school || row.student.archived || row.student.deleted"
                :delay="300"
              >
                <div v-if="row.student.deleted">狀態：已移至刪除記錄（歷史保留）</div>
                <div v-else-if="row.student.archived">狀態：已封存（歷史保留）</div>
                <div v-if="row.student.school">學校：{{ row.student.school }}</div>
                <div v-if="row.student.notes">備註：{{ row.student.notes }}</div>
              </q-tooltip>
            </td>

            <!-- 班別（僅在啟用班別時顯示） -->
            <td
              v-if="showClassCol"
              class="col-sticky-md col-class text-center"
              :class="{ 'sticky-edge': !showMealCol }"
            >
              <q-badge
                :color="classBadgeColor(row.activeClassType)"
                :outline="!row.activeClassType"
                class="cursor-pointer q-px-xs q-py-xs clickable-badge"
              >
                {{ classLabel(row.activeClassType) }}
                <q-menu auto-close>
                  <q-list dense style="min-width: 175px">
                    <q-item
                      v-for="ct in activeClassTypes"
                      :key="ct.id"
                      clickable
                      :active="row.activeClassType === ct.id"
                      @click="updateClassType(row.student.id, ct.id)"
                    >
                      <q-item-section>
                        <q-badge :color="ct.color || 'primary'" :label="ct.name" />
                      </q-item-section>
                      <q-item-section v-if="showBilling" side class="text-caption text-grey-6">
                        {{ classPriceHint(ct) }}
                      </q-item-section>
                    </q-item>
                    <q-separator />
                    <q-item
                      clickable
                      :active="!row.activeClassType"
                      @click="updateClassType(row.student.id, '')"
                    >
                      <q-item-section>
                        <q-badge color="grey-6" outline label="未設定" />
                      </q-item-section>
                    </q-item>
                  </q-list>
                </q-menu>
              </q-badge>
            </td>

            <!-- 用餐（僅在啟用用餐時顯示） -->
            <td
              v-if="showMealCol"
              class="col-sticky-md col-meal text-center sticky-edge"
              :class="{ 'meal-no-class': !showClassCol }"
            >
              <span
                v-if="showClassCol && (!row.activeClassType || row.activeClassType === 'none' || !row.activeClassDef || row.activeClassDef.billingMode === 'mixed')"
                class="text-grey-5"
              >—</span>
              <q-badge
                v-else
                :color="row.activeWithMeal ? 'orange-7' : 'grey-6'"
                class="cursor-pointer q-px-xs q-py-xs clickable-badge"
                @click="toggleMeal(row.student.id)"
              >
                {{ row.activeWithMeal ? '含用餐' : '不含用餐' }}
                <q-tooltip :delay="400">點擊切換用餐</q-tooltip>
              </q-badge>
            </td>

            <!-- 附加活動（當月有新增項目時顯示） -->
            <td v-if="monthExtraServices.length" class="col-addons text-center">
              <div class="addon-cell-trigger cursor-pointer">
                <template v-if="row.activeCalc.validExtras.length">
                  <div class="row items-center justify-center q-gutter-xs no-wrap">
                    <q-badge
                      v-for="item in row.activeCalc.validExtras.slice(0, 2)"
                      :key="item.id"
                      color="amber-9"
                      class="q-px-xs"
                      style="font-size: 11px"
                    >
                      {{ item.def.name }}<template v-if="item.def.multiPerson && item.qty > 1">×{{ item.qty }}人</template>
                    </q-badge>
                    <q-badge
                      v-if="row.activeCalc.validExtras.length > 2"
                      color="amber-7"
                      style="font-size: 11px"
                    >
                      +{{ row.activeCalc.validExtras.length - 2 }}
                    </q-badge>
                  </div>
                </template>
                <span v-else class="text-caption text-grey-5">+ 選擇</span>

                <q-popup-proxy>
                  <q-card style="min-width: 250px; max-width: 310px">
                    <q-card-section class="q-py-xs q-px-sm row items-center">
                      <div class="text-subtitle2 text-weight-bold">
                        {{ row.student.name }} · {{ isPlanMode ? '報名附加活動' : '實際參加活動' }}
                      </div>
                      <q-space />
                      <q-btn icon="close" flat round dense size="xs" v-close-popup />
                    </q-card-section>
                    <q-separator />
                    <q-card-section class="q-pa-sm q-gutter-xs">
                      <div
                        v-for="svc in monthExtraServices"
                        :key="svc.id"
                        class="row items-center no-wrap q-py-xs"
                      >
                        <q-checkbox
                          :model-value="hasExtraService(row.activeExtraList, svc.id)"
                          @update:model-value="v => toggleStudentExtraService(row.student.id, svc.id, v)"
                          color="amber-9"
                          dense
                          class="q-mr-xs"
                        />
                        <div class="col ellipsis">
                          <span class="text-body2">{{ svc.name }}</span>
                          <span v-if="showBilling && svc.amount > 0" class="text-caption text-grey-6 q-ml-xs">
                            ${{ fmtNum(svc.amount) }}{{ svc.multiPerson ? '/人' : '' }}
                          </span>
                        </div>
                        <q-input
                          v-if="svc.multiPerson && hasExtraService(row.activeExtraList, svc.id)"
                          :model-value="getExtraServiceQty(row.activeExtraList, svc.id)"
                          @update:model-value="v => updateStudentExtraServiceQty(row.student.id, svc.id, Number(v))"
                          type="number"
                          dense
                          outlined
                          suffix="人"
                          input-class="text-center"
                          :min="1"
                          style="width: 76px; font-size: 12px"
                        />
                      </div>
                    </q-card-section>
                    <template v-if="showBilling">
                      <q-separator />
                      <q-card-section class="q-py-xs q-px-sm row items-center justify-between">
                        <span class="text-caption text-grey-6">活動費小計</span>
                        <span class="text-body2 text-weight-bold text-amber-9">
                          ${{ fmtNum(row.activeCalc.extraFee) }}
                        </span>
                      </q-card-section>
                    </template>
                  </q-card>
                </q-popup-proxy>
              </div>
            </td>

            <!-- 1 ~ 31 日簽到格 -->
            <td
              v-for="d in monthDays"
              :key="d.day"
              class="day-cell"
              :class="cellClass(row.effectiveDayMap[String(d.day)], d)"
              @click="!d.isHoliday && toggleCell(row.student.id, d.day)"
            >
              <template v-if="!d.isHoliday">
                <q-icon
                  v-if="row.effectiveDayMap[String(d.day)] === 'present'"
                  name="check"
                  size="17px"
                  class="cell-icon-present"
                />
                <span
                  v-else-if="row.effectiveDayMap[String(d.day)] === 'full'"
                  class="cell-text-full"
                >全</span>
                <span
                  v-else-if="row.effectiveDayMap[String(d.day)] === 'half'"
                  class="cell-text-half"
                >半</span>
                <span
                  v-else-if="row.effectiveDayMap[String(d.day)] === 'absent' || row.effectiveDayMap[String(d.day)] === 'leave'"
                  class="cell-text-absent"
                >假</span>
              </template>
            </td>

            <!-- 出席 / 請假 統計 -->
            <td class="col-summary text-center">
              <template v-if="showClassCol && row.classDef?.billingMode === 'mixed'">
                <span class="text-positive text-weight-bold">全{{ row.activeCalc.fullCount }}</span>
                <span class="text-grey-4"> / </span>
                <span class="text-teal text-weight-bold">半{{ row.activeCalc.halfCount }}</span>
              </template>
              <template v-else>
                <span class="text-positive text-weight-bold">{{ row.activeCalc.presentCount }}</span>
                <span class="text-grey-4"> / </span>
                <span :class="row.activeCalc.absentCount ? 'text-negative text-weight-bold' : 'text-grey-5'">
                  {{ row.activeCalc.absentCount }}
                </span>
              </template>
            </td>

            <!-- 費用欄（僅在啟用計費時顯示） -->
            <template v-if="showPricingCols">
              <td v-if="isPlanMode" class="col-fee text-right">
                <span
                  class="text-weight-bold"
                  :class="row.planCalc.total > 0 ? 'text-primary' : 'text-grey-5'"
                >
                  ${{ fmtNum(row.planCalc.total) }}
                </span>
                <q-tooltip v-if="row.planCalc.total > 0" :delay="150">
                  <div v-for="(line, idx) in feeBreakdownLines(row, row.planCalc)" :key="idx">
                    {{ line }}
                  </div>
                </q-tooltip>
              </td>

              <template v-else>
                <td class="col-fee text-right text-grey-7">
                  ${{ fmtNum(row.planCalc.total) }}
                </td>
                <td class="col-fee text-right">
                  <span
                    class="text-weight-bold"
                    :class="row.actualCalc.total > 0 ? 'text-primary' : 'text-grey-5'"
                  >
                    ${{ fmtNum(row.actualCalc.total) }}
                  </span>
                  <q-tooltip v-if="row.actualCalc.total > 0 || row.planCalc.total > 0" :delay="150">
                    <div class="text-weight-bold q-mb-xs">目前計費明細</div>
                    <div v-for="(line, idx) in feeBreakdownLines(row, row.actualCalc)" :key="idx">
                      {{ line }}
                    </div>
                  </q-tooltip>
                </td>
                <td class="col-diff text-center">
                  <q-badge
                    v-if="row.diff < 0"
                    color="negative"
                    :label="`退 $${fmtNum(Math.abs(row.diff))}`"
                  />
                  <q-badge
                    v-else-if="row.diff > 0"
                    color="positive"
                    :label="`補 $${fmtNum(row.diff)}`"
                  />
                  <span v-else class="text-grey-5">—</span>
                </td>
              </template>
            </template>
          </tr>
        </tbody>

        <!-- 底部每日出席總計列 -->
        <tfoot>
          <tr>
            <td
              class="col-sticky footer-label"
              :class="{ 'sticky-edge': !showClassCol && !showMealCol }"
              colspan="2"
            >
              {{ isPlanMode ? '預計出席' : '當日出席' }}
            </td>
            <td
              v-if="showClassCol"
              class="col-sticky-md col-class footer-blank"
              :class="{ 'sticky-edge': !showMealCol }"
            />
            <td
              v-if="showMealCol"
              class="col-sticky-md col-meal footer-blank sticky-edge"
              :class="{ 'meal-no-class': !showClassCol }"
            />
            <td v-if="monthExtraServices.length" class="col-addons footer-blank" />
            <td
              v-for="d in monthDays"
              :key="d.day"
              class="footer-count"
              :class="{ 'is-holiday': d.isHoliday, 'is-today': d.isToday }"
            >
              <template v-if="d.isHoliday">—</template>
              <template v-else>{{ dailyPresentCounts[d.day] || 0 }}</template>
            </td>
            <td class="col-summary footer-total text-center">
              <span class="text-primary text-weight-bold">{{ totalPresentAll }}</span>
            </td>
            <template v-if="showPricingCols">
              <td v-if="isPlanMode" class="col-fee footer-total text-right">
                <span class="text-primary text-weight-bold">${{ fmtNum(feeTotals.planTotal) }}</span>
              </td>
              <template v-else>
                <td class="col-fee footer-total text-right text-grey-7">
                  ${{ fmtNum(feeTotals.planTotal) }}
                </td>
                <td class="col-fee footer-total text-right">
                  <span class="text-primary text-weight-bold">${{ fmtNum(feeTotals.actualTotal) }}</span>
                </td>
                <td class="col-diff footer-total text-center">
                  <span
                    class="text-weight-bold"
                    :class="feeTotals.netDiff < 0 ? 'text-negative' : feeTotals.netDiff > 0 ? 'text-positive' : 'text-grey-5'"
                  >
                    {{ feeTotals.netDiff < 0 ? `退 $${fmtNum(Math.abs(feeTotals.netDiff))}` : feeTotals.netDiff > 0 ? `補 $${fmtNum(feeTotals.netDiff)}` : '—' }}
                  </span>
                </td>
              </template>
            </template>
          </tr>
        </tfoot>
      </table>
    </div>

    <!-- ══ 費用統計總結卡（寒暑假計費，或有附加活動時顯示）══ -->
    <q-card
      v-if="!loading && filteredRows.length && (showBilling || extraServiceSummary.length)"
      flat
      bordered
      class="q-mb-xl"
    >
      <q-card-section class="q-py-sm">
        <div class="text-subtitle2 text-grey-7 q-mb-sm">
          {{ selectedYear }}年{{ String(selectedMonth).padStart(2, '0') }}月 · {{ currentTabLabel }} · {{ filteredRows.length }} 位學生
          {{ showBilling ? (isPlanMode ? '預收統計' : '結算統計') : '附加活動統計' }}
        </div>

        <template v-if="showBilling">
          <!-- 預先計算模式摘要 -->
          <div v-if="isPlanMode" class="row q-col-gutter-md text-center">
            <div v-if="isVacationMode" :class="monthExtraServices.length ? 'col-4' : 'col-6'">
              <div class="text-caption text-grey-5">班別／用餐預收</div>
              <div class="text-subtitle1 text-weight-bold text-grey-8">
                ${{ fmtNum(feeTotals.planBaseFee) }}
              </div>
            </div>
            <div v-if="monthExtraServices.length" :class="isVacationMode ? 'col-4' : 'col-6'">
              <div class="text-caption text-grey-5">附加活動預收</div>
              <div class="text-subtitle1 text-weight-bold text-amber-9">
                ${{ fmtNum(feeTotals.planExtraFee) }}
              </div>
            </div>
            <div :class="isVacationMode && monthExtraServices.length ? 'col-4' : 'col-6'">
              <div class="text-caption text-grey-5">預收總計</div>
              <div class="text-h6 text-weight-bold text-primary">
                ${{ fmtNum(feeTotals.planTotal) }}
              </div>
            </div>
          </div>

          <!-- 實際簽到模式摘要（對照預收顯示退費／補收） -->
          <div v-else class="row q-col-gutter-md text-center">
            <div class="col-4">
              <div class="text-caption text-grey-5">預收總計</div>
              <div class="text-h6 text-weight-bold text-grey-8">
                ${{ fmtNum(feeTotals.planTotal) }}
              </div>
            </div>
            <div class="col-4">
              <div class="text-caption text-grey-5">目前計費</div>
              <div class="text-h6 text-weight-bold text-primary">
                ${{ fmtNum(feeTotals.actualTotal) }}
              </div>
            </div>
            <div class="col-4">
              <div class="text-caption text-grey-5">
                {{ feeTotals.netDiff < 0 ? '預計退費（淨額）' : feeTotals.netDiff > 0 ? '需補收（淨額）' : '結算差額' }}
              </div>
              <div
                class="text-h6 text-weight-bold"
                :class="feeTotals.netDiff < 0 ? 'text-negative' : feeTotals.netDiff > 0 ? 'text-positive' : 'text-grey-5'"
              >
                ${{ fmtNum(Math.abs(feeTotals.netDiff)) }}
              </div>
              <div v-if="feeTotals.refundTotal > 0 || feeTotals.extraChargeTotal > 0" class="text-caption text-grey-6">
                退費 ${{ fmtNum(feeTotals.refundTotal) }} · 補收 ${{ fmtNum(feeTotals.extraChargeTotal) }}
              </div>
            </div>
          </div>
        </template>

        <!-- 附加活動分項明細 -->
        <div
          v-if="extraServiceSummary.length"
          :class="showBilling ? 'q-mt-sm q-pt-sm' : ''"
          :style="showBilling ? 'border-top: 1px dashed rgba(128,128,128,0.25)' : ''"
        >
          <div class="text-caption text-grey-6 q-mb-xs">
            {{ isPlanMode ? '報名附加活動明細' : '實際附加活動明細' }}
          </div>
          <div class="row q-gutter-xs">
            <q-chip
              v-for="s in extraServiceSummary"
              :key="s.id"
              dense
              outline
              color="amber-9"
              size="sm"
            >
              {{ s.name }}：{{ s.studentCount }}位<template v-if="s.multiPerson">（共{{ s.totalQty }}人）</template>
              <template v-if="showBilling && s.subtotal > 0"> · ${{ fmtNum(s.subtotal) }}</template>
            </q-chip>
          </div>
        </div>
      </q-card-section>
    </q-card>

    <!-- 空狀態 -->
    <div v-if="!loading && !filteredRows.length" class="text-center text-grey q-pa-xl">
      <q-icon name="event_available" size="56px" class="q-mb-sm" /><br />
      沒有符合條件的學生
    </div>

    <!-- ══════════ 帶入預先請假 確認 Dialog ══════════ -->
    <q-dialog v-model="showImportLeavesDialog">
      <q-card style="width: min(95vw, 480px)">
        <q-card-section class="row items-center q-pb-none">
          <div class="text-h6">帶入預先請假記錄</div>
          <q-space />
          <q-btn icon="close" flat round dense v-close-popup />
        </q-card-section>
        <q-card-section>
          <div class="text-body2 text-grey-7 q-mb-sm">
            以下 {{ importLeaveDiffs.length }} 位學生，將把「預先計算」已登記的請假日補進「實際簽到」尚未標記的空白格：
          </div>
          <q-list dense bordered separator class="rounded-borders" style="max-height: 45vh; overflow-y: auto">
            <q-item v-for="d in importLeaveDiffs" :key="d.studentId">
              <q-item-section>
                <div class="text-body2 text-weight-bold">{{ d.name }}</div>
                <div class="text-caption text-grey-6">
                  新增請假日：{{ d.days.map(day => `${day}日`).join('、') }}
                </div>
              </q-item-section>
            </q-item>
          </q-list>
          <div class="text-caption text-grey-6 q-mt-sm">
            <q-icon name="info" size="14px" class="q-mr-xs" />只補上目前空白的日期，不會覆蓋已有實際簽到的格子。
          </div>
        </q-card-section>
        <q-card-actions align="right" class="q-px-md q-pb-md">
          <q-btn flat label="取消" v-close-popup />
          <q-btn
            color="primary"
            icon="move_down"
            label="確認帶入"
            :loading="importingLeaves"
            @click="confirmImportLeaves"
          />
        </q-card-actions>
      </q-card>
    </q-dialog>

    <!-- ══════════ 寒暑假 計費說明 Dialog（比照舊版）══════════ -->
    <q-dialog v-model="showRatesInfoDialog">
      <q-card style="width: min(95vw, 540px)">
        <q-card-section class="row items-center q-pb-none">
          <div class="text-h6">計費說明</div>
          <div class="text-body2 text-grey-6 q-ml-sm">
            {{ selectedYear }}年{{ String(selectedMonth).padStart(2, '0') }}月
          </div>
          <q-space />
          <q-btn icon="close" flat round dense v-close-popup />
        </q-card-section>

        <q-card-section style="max-height: 70vh; overflow-y: auto">
          <div v-if="!billableClassTypes.length && !monthExtraServices.length" class="text-center text-grey q-pa-md">
            <q-icon name="warning" color="orange-7" size="36px" class="q-mb-sm" /><br />
            <span class="text-body2">此月份尚未設定費率金額</span>
          </div>

          <template v-else>
            <div class="row q-col-gutter-sm">
              <div
                v-for="ct in billableClassTypes"
                :key="ct.id"
                :class="ct.billingMode === 'mixed' ? 'col-12' : 'col-12 col-sm-6'"
              >
                <q-list dense bordered class="rounded-borders">
                  <q-item dense class="bg-subtle">
                    <q-item-section>
                      <div class="row items-center no-wrap q-gutter-xs">
                        <q-badge :color="ct.color || 'primary'" :label="ct.name" />
                        <span v-if="ct.billingMode === 'mixed'" class="text-caption text-grey-6">純按天計費</span>
                        <span v-else-if="ct.billingMode === 'daily'" class="text-caption text-grey-6">按出席日</span>
                        <span v-else-if="ct.billingMode === 'monthly'" class="text-caption text-grey-6">固定月費</span>
                      </div>
                    </q-item-section>
                  </q-item>

                  <template v-if="ct.billingMode === 'threshold'">
                    <q-item dense>
                      <q-item-section class="text-body2 text-grey-7">月費 不含餐</q-item-section>
                      <q-item-section side class="text-body2 text-weight-bold text-primary">
                        ${{ fmtNum(ct.flat) }}
                      </q-item-section>
                    </q-item>
                    <q-item dense>
                      <q-item-section class="text-body2 text-grey-7">月費 含用餐</q-item-section>
                      <q-item-section side class="text-body2 text-weight-bold text-primary">
                        ${{ fmtNum(ct.flatMeal) }}
                      </q-item-section>
                    </q-item>
                    <q-item dense>
                      <q-item-section class="text-body2 text-grey-7">按日（不含餐）</q-item-section>
                      <q-item-section side class="text-body2 text-weight-bold">
                        ${{ fmtNum(ct.daily) }} / 天
                      </q-item-section>
                    </q-item>
                    <q-item dense>
                      <q-item-section class="text-body2 text-grey-7">按日（含用餐）</q-item-section>
                      <q-item-section side class="text-body2 text-weight-bold">
                        ${{ fmtNum(ct.dailyMeal) }} / 天
                      </q-item-section>
                    </q-item>
                  </template>

                  <template v-else-if="ct.billingMode === 'mixed'">
                    <q-item dense>
                      <q-item-section class="text-body2 text-grey-7">全天日費</q-item-section>
                      <q-item-section side class="text-body2 text-weight-bold">
                        ${{ fmtNum(ct.fullDaily) }} / 天
                      </q-item-section>
                    </q-item>
                    <q-item dense>
                      <q-item-section class="text-body2 text-grey-7">半天日費</q-item-section>
                      <q-item-section side class="text-body2 text-weight-bold">
                        ${{ fmtNum(ct.halfDaily) }} / 天
                      </q-item-section>
                    </q-item>
                  </template>

                  <template v-else-if="ct.billingMode === 'daily'">
                    <q-item dense>
                      <q-item-section class="text-body2 text-grey-7">每日費用</q-item-section>
                      <q-item-section side class="text-body2 text-weight-bold text-primary">
                        ${{ fmtNum(ct.daily) }} / 天
                      </q-item-section>
                    </q-item>
                  </template>

                  <template v-else>
                    <q-item dense>
                      <q-item-section class="text-body2 text-grey-7">月費</q-item-section>
                      <q-item-section side class="text-body2 text-weight-bold text-primary">
                        ${{ fmtNum(ct.flat) }}
                      </q-item-section>
                    </q-item>
                  </template>
                </q-list>
              </div>
            </div>

            <!-- 通用用餐費（若有設定） -->
            <div v-if="monthConfig.mealFee.amount > 0" class="q-mt-sm">
              <q-list dense bordered class="rounded-borders">
                <q-item dense>
                  <q-item-section class="text-body2 text-grey-7">通用用餐費（固定月費／按日班別適用）</q-item-section>
                  <q-item-section side class="text-body2 text-weight-bold text-orange-8">
                    ${{ fmtNum(monthConfig.mealFee.amount) }}{{ monthConfig.mealFee.billingType === 'daily' ? ' / 天' : ' / 月' }}
                  </q-item-section>
                </q-item>
              </q-list>
            </div>

            <!-- 請假改按日規則說明 -->
            <div
              v-if="billableClassTypes.some(ct => ct.billingMode === 'threshold' || ct.billingMode === 'mixed')"
              class="text-body2 text-grey-6 q-mt-sm"
            >
              月費／超標按日班別：請假超過<q-badge color="negative" class="q-mx-xs text-weight-bold" style="font-size: 13px; vertical-align: middle">{{ monthConfig.absentThreshold }} 天</q-badge>時改為按日計費；混合班固定按天計費
            </div>

            <!-- 附加活動說明 -->
            <div v-if="monthExtraServices.length" class="q-mt-md">
              <q-list dense bordered class="rounded-borders">
                <q-item dense class="bg-subtle">
                  <q-item-section>
                    <span class="text-body2 text-weight-bold text-amber-9">附加活動（依學生勾選加收）</span>
                  </q-item-section>
                </q-item>
                <q-item v-for="svc in monthExtraServices" :key="svc.id" dense>
                  <q-item-section class="text-body2 text-grey-7">
                    {{ svc.name }}
                    <q-badge v-if="svc.multiPerson" color="amber-8" class="q-ml-xs" label="多人" />
                  </q-item-section>
                  <q-item-section side class="text-body2 text-weight-bold">
                    ${{ fmtNum(svc.amount) }}{{ svc.multiPerson ? '/人' : '' }}
                  </q-item-section>
                </q-item>
              </q-list>
            </div>
          </template>
        </q-card-section>

        <q-card-actions align="right" class="q-px-md q-pb-md">
          <q-btn
            v-if="isPlanMode"
            outline
            icon="tune"
            label="前往月份設定"
            color="primary"
            @click="showRatesInfoDialog = false; openSettingsDialog()"
          />
          <q-btn v-else flat label="關閉" color="primary" v-close-popup />
        </q-card-actions>
      </q-card>
    </q-dialog>

    <!-- ══════════ 月份設定 Dialog ══════════ -->
    <q-dialog v-model="showSettingsDialog" persistent>
      <q-card class="settings-dialog-card">
        <!-- Header -->
        <q-card-section class="settings-dialog-header">
          <div class="row items-center no-wrap q-gutter-sm">
            <div class="text-subtitle1 text-weight-bold">月份設定</div>
            <span class="settings-month-chip">
              {{ selectedYear }}年 {{ String(selectedMonth).padStart(2, '0') }}月
            </span>
          </div>
          <q-space />
          <div class="row items-center no-wrap q-gutter-xs">
            <q-btn
              unelevated
              no-caps
              icon="content_copy"
              label="帶入上月設定"
              :loading="loadingPrevTemplate"
              class="settings-btn-subtle"
              @click="loadPrevMonthIntoDialog"
            />
            <q-btn icon="close" flat round dense size="sm" class="text-grey-6" v-close-popup />
          </div>
        </q-card-section>

        <!-- Body -->
        <q-card-section class="settings-dialog-body">
          <!-- 區塊 1：月份類型（兩張可點選卡片） -->
          <div class="settings-section">
            <div class="settings-section-title q-mb-sm">月份類型</div>
            <div class="mode-card-grid">
              <div
                class="mode-select-card"
                :class="{ 'is-active': settingsDraft.mode === 'semester' }"
                @click="settingsDraft.mode = 'semester'; onDraftModeChange('semester')"
              >
                <div class="row items-center no-wrap q-mb-xs">
                  <q-icon name="menu_book" size="18px" class="mode-card-icon q-mr-xs" />
                  <span class="text-body2 text-weight-bold">學期間</span>
                  <q-space />
                  <q-icon
                    :name="settingsDraft.mode === 'semester' ? 'check_circle' : 'radio_button_unchecked'"
                    size="18px"
                    :color="settingsDraft.mode === 'semester' ? 'primary' : 'grey-4'"
                  />
                </div>
                <div class="text-caption text-grey-6">純點名表，隱藏班別、用餐與學費</div>
              </div>

              <div
                class="mode-select-card"
                :class="{ 'is-active': settingsDraft.mode === 'vacation' }"
                @click="settingsDraft.mode = 'vacation'; onDraftModeChange('vacation')"
              >
                <div class="row items-center no-wrap q-mb-xs">
                  <q-icon name="wb_sunny" size="18px" class="mode-card-icon q-mr-xs" />
                  <span class="text-body2 text-weight-bold">寒暑假</span>
                  <q-space />
                  <q-icon
                    :name="settingsDraft.mode === 'vacation' ? 'check_circle' : 'radio_button_unchecked'"
                    size="18px"
                    :color="settingsDraft.mode === 'vacation' ? 'primary' : 'grey-4'"
                  />
                </div>
                <div class="text-caption text-grey-6">啟用班別、用餐、預收與退補計費</div>
              </div>
            </div>
          </div>

          <!-- 寒暑假專用區塊 -->
          <template v-if="settingsDraft.mode === 'vacation'">
            <!-- 區塊 2：班別與計費規則（含精簡請假門檻列） -->
            <div class="settings-section">
              <div class="row items-center q-mb-sm">
                <div class="settings-section-title">班別與費率</div>
                <q-space />
                <q-btn
                  unelevated
                  no-caps
                  icon="add"
                  label="新增班別"
                  class="settings-btn-add"
                  @click="addDraftClassType"
                />
              </div>

              <!-- 精簡請假門檻列 -->
              <div class="threshold-inline-bar q-mb-sm">
                <q-icon name="rule" size="16px" color="primary" class="q-mr-xs" />
                <span class="text-caption text-grey-7">「月費／超標按日」請假超過</span>
                <q-input
                  v-model.number="settingsDraft.absentThreshold"
                  type="number"
                  outlined
                  dense
                  :min="0"
                  input-class="text-center text-weight-bold"
                  class="threshold-num-input q-mx-xs"
                />
                <span class="text-caption text-grey-7">天時，改按出席日計費</span>
              </div>

              <div class="q-gutter-y-sm">
                <div
                  v-for="(ct, idx) in settingsDraft.classTypes"
                  :key="ct.id"
                  class="settings-item-box"
                >
                  <div class="row items-center q-col-gutter-xs q-mb-xs">
                    <div class="col-auto">
                      <q-btn
                        round
                        unelevated
                        dense
                        :color="ct.color || 'primary'"
                        class="swatch-btn"
                      >
                        <q-menu auto-close>
                          <div class="row q-pa-xs q-gutter-xs" style="max-width: 152px">
                            <q-btn
                              v-for="c in COLOR_PALETTE"
                              :key="c"
                              round
                              unelevated
                              dense
                              size="xs"
                              :color="c"
                              :icon="ct.color === c ? 'check' : ''"
                              class="swatch-btn"
                              @click="ct.color = c"
                            />
                          </div>
                        </q-menu>
                        <q-tooltip>切換顏色</q-tooltip>
                      </q-btn>
                    </div>
                    <div class="col">
                      <q-input
                        v-model="ct.name"
                        placeholder="班別名稱（如全天班、安親班）"
                        outlined
                        dense
                      />
                    </div>
                    <div class="col-12 col-sm-auto" style="min-width: 148px">
                      <q-select
                        v-model="ct.billingMode"
                        :options="classBillingModeOptions"
                        outlined
                        dense
                        emit-value
                        map-options
                      />
                    </div>
                    <div class="col-auto">
                      <q-btn
                        flat
                        round
                        dense
                        size="sm"
                        icon="delete_outline"
                        color="grey-6"
                        :disable="settingsDraft.classTypes.length <= 1"
                        @click="settingsDraft.classTypes.splice(idx, 1)"
                      />
                    </div>
                  </div>

                  <div v-if="ct.billingMode === 'threshold'" class="row q-col-gutter-xs q-pt-xs">
                    <div class="col-6 col-sm-3">
                      <q-input v-model.number="ct.flat" label="月費(無餐)" type="number" prefix="$" outlined dense :min="0" />
                    </div>
                    <div class="col-6 col-sm-3">
                      <q-input v-model.number="ct.flatMeal" label="月費(含餐)" type="number" prefix="$" outlined dense :min="0" />
                    </div>
                    <div class="col-6 col-sm-3">
                      <q-input v-model.number="ct.daily" label="日費(無餐)" type="number" prefix="$" outlined dense :min="0" />
                    </div>
                    <div class="col-6 col-sm-3">
                      <q-input v-model.number="ct.dailyMeal" label="日費(含餐)" type="number" prefix="$" outlined dense :min="0" />
                    </div>
                  </div>

                  <div v-else-if="ct.billingMode === 'mixed'" class="row q-col-gutter-xs q-pt-xs">
                    <div class="col-6">
                      <q-input v-model.number="ct.fullDaily" label="全天日費" type="number" prefix="$" outlined dense :min="0" />
                    </div>
                    <div class="col-6">
                      <q-input v-model.number="ct.halfDaily" label="半天日費" type="number" prefix="$" outlined dense :min="0" />
                    </div>
                  </div>

                  <div v-else-if="ct.billingMode === 'daily'" class="row q-col-gutter-xs q-pt-xs">
                    <div class="col-6 col-sm-4">
                      <q-input v-model.number="ct.daily" label="每日金額" type="number" prefix="$" outlined dense :min="0" />
                    </div>
                  </div>

                  <div v-else class="row q-col-gutter-xs q-pt-xs">
                    <div class="col-6 col-sm-4">
                      <q-input v-model.number="ct.flat" label="月費金額（0=不計費）" type="number" prefix="$" outlined dense :min="0" />
                    </div>
                  </div>
                </div>
              </div>
            </div>

            <!-- 區塊 3：通用用餐費（選填） -->
            <div class="settings-section">
              <div class="row items-center q-col-gutter-sm">
                <div class="col-12 col-sm">
                  <div class="settings-section-title">通用用餐費（選填）</div>
                  <div class="text-caption text-grey-6">
                    僅套用於固定月費／按日班別；「月費／超標按日」已內建含餐價
                  </div>
                </div>
                <div class="col-6 col-sm-auto" style="min-width: 112px">
                  <q-select
                    v-model="settingsDraft.mealFee.billingType"
                    :options="mealBillingTypeOptions"
                    outlined
                    dense
                    emit-value
                    map-options
                  />
                </div>
                <div class="col-6 col-sm-auto" style="width: 110px">
                  <q-input
                    v-model.number="settingsDraft.mealFee.amount"
                    type="number"
                    prefix="$"
                    outlined
                    dense
                    :min="0"
                  />
                </div>
              </div>
            </div>
          </template>

          <!-- 區塊 4：附加活動 -->
          <div class="settings-section">
            <div class="row items-center" :class="settingsDraft.extraServices.length ? 'q-mb-sm' : ''">
              <div class="row items-center q-gutter-xs">
                <span class="settings-section-title">附加活動</span>
                <q-badge
                  v-if="settingsDraft.extraServices.length"
                  color="amber-9"
                  rounded
                  style="font-size: 11px"
                >
                  {{ settingsDraft.extraServices.length }}
                </q-badge>
              </div>
              <q-space />
              <q-btn
                unelevated
                no-caps
                icon="add"
                label="新增附加活動"
                class="settings-btn-add"
                @click="addDraftExtraService"
              />
            </div>

            <div v-if="settingsDraft.extraServices.length" class="q-gutter-y-xs">
              <div
                v-for="(svc, idx) in settingsDraft.extraServices"
                :key="svc.id"
                class="settings-addon-row row items-center q-col-gutter-xs"
              >
                <div class="col">
                  <q-input
                    v-model="svc.name"
                    placeholder="活動名稱（如兒童英文、戶外教學）"
                    outlined
                    dense
                  />
                </div>
                <div class="col-auto" style="width: 116px">
                  <q-input
                    v-model.number="svc.amount"
                    type="number"
                    prefix="$"
                    :suffix="svc.multiPerson ? '/人' : ''"
                    outlined
                    dense
                    :min="0"
                  />
                </div>
                <div class="col-auto">
                  <q-btn
                    unelevated
                    no-caps
                    dense
                    :icon="svc.multiPerson ? 'groups' : 'person'"
                    :label="svc.multiPerson ? '多人' : '單人'"
                    class="addon-mode-btn"
                    :class="{ 'is-multi': svc.multiPerson }"
                    @click="svc.multiPerson = !svc.multiPerson"
                  >
                    <q-tooltip>
                      {{ svc.multiPerson ? '多人活動：可填寫參加人數（單價 × 人數），點擊切換為單人' : '單人活動：固定 1 人份，點擊切換為可填多人（如親子戶外教學）' }}
                    </q-tooltip>
                  </q-btn>
                </div>
                <div class="col-auto">
                  <q-btn
                    flat
                    round
                    dense
                    size="sm"
                    icon="delete_outline"
                    color="grey-6"
                    @click="settingsDraft.extraServices.splice(idx, 1)"
                  />
                </div>
              </div>
            </div>
          </div>
        </q-card-section>

        <!-- Footer -->
        <q-card-actions align="right" class="settings-dialog-footer">
          <q-btn unelevated no-caps label="取消" class="toolbar-btn-secondary" v-close-popup />
          <q-btn
            unelevated
            no-caps
            color="primary"
            icon="check"
            label="儲存設定"
            class="toolbar-btn-primary"
            :loading="savingSettings"
            @click="saveSettingsDialog"
          />
        </q-card-actions>
      </q-card>
    </q-dialog>
  </q-page>
</template>

<script setup>
import { ref, computed, onMounted, watch } from 'vue'
import { useRoute } from 'vue-router'
import { useQuasar } from 'quasar'
import * as XLSX from 'xlsx'
import { studentService } from '../services/studentService'
import { checkinService } from '../services/checkinService'
import { localDate } from '../lib/datetime'
import { roundMoney, toNonNegNum, toPosInt } from '../lib/money'

const route = useRoute()
const $q = useQuasar()

const isPlanMode = computed(() => route.meta?.mode === 'plan')

const DEFAULT_SCHOOLS = ['光華國小', '潮州國小', '光春國小', '潮昇國小', '潮和國小']
const DOW_LABELS = ['日', '一', '二', '三', '四', '五', '六']
const COLOR_PALETTE = [
  'deep-purple',
  'teal',
  'orange-8',
  'primary',
  'indigo',
  'pink-7',
  'cyan-8',
  'grey-6'
]

const DEFAULT_CLASS_TYPES = [
  {
    id: 'full',
    name: '全天班',
    color: 'deep-purple',
    billingMode: 'threshold',
    flat: 0,
    flatMeal: 0,
    daily: 0,
    dailyMeal: 0,
    fullDaily: 0,
    halfDaily: 0
  },
  {
    id: 'half',
    name: '半天班',
    color: 'teal',
    billingMode: 'threshold',
    flat: 0,
    flatMeal: 0,
    daily: 0,
    dailyMeal: 0,
    fullDaily: 0,
    halfDaily: 0
  },
  {
    id: 'mixed',
    name: '混合班',
    color: 'orange-8',
    billingMode: 'mixed',
    flat: 0,
    flatMeal: 0,
    daily: 0,
    dailyMeal: 0,
    fullDaily: 0,
    halfDaily: 0
  },
  {
    id: 'none',
    name: '不上課',
    color: 'grey-6',
    billingMode: 'monthly',
    flat: 0,
    flatMeal: 0,
    daily: 0,
    dailyMeal: 0,
    fullDaily: 0,
    halfDaily: 0
  }
]

const classBillingModeOptions = [
  { label: '月費／超標按日', value: 'threshold' },
  { label: '混合（全／半天）', value: 'mixed' },
  { label: '固定月費', value: 'monthly' },
  { label: '純按出席日', value: 'daily' }
]

const mealBillingTypeOptions = [
  { label: '月費', value: 'monthly' },
  { label: '按出席日', value: 'daily' }
]

const emptyMonthConfig = () => ({
  enableClass: false,
  enableMeal: false,
  enableBilling: false,
  absentThreshold: 7,
  holidayDays: [],
  workdayDays: [],
  classTypes: [],
  mealFee: { amount: 0, billingType: 'monthly' },
  extraServices: []
})

const loading = ref(true)
const loadingMonth = ref(false)
const dbMissingError = ref(false)

function fmtNum(n) {
  return Number(n || 0).toLocaleString('zh-TW')
}

function genId(prefix) {
  return `${prefix}_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 6)}`
}

// ── 日期 / 月份 ──
const todayStr = localDate()
const [todayYear, todayMonth, todayDay] = todayStr.split('-').map(Number)
const selectedYear = ref(todayYear)
const selectedMonth = ref(todayMonth)

const isCurrentMonth = computed(
  () => selectedYear.value === todayYear && selectedMonth.value === todayMonth
)

const monthKey = computed(
  () => `${selectedYear.value}-${String(selectedMonth.value).padStart(2, '0')}`
)

function getPrevMonthInfo() {
  const prevYear = selectedMonth.value === 1 ? selectedYear.value - 1 : selectedYear.value
  const prevM = selectedMonth.value === 1 ? 12 : selectedMonth.value - 1
  return {
    year: prevYear,
    month: prevM,
    key: `${prevYear}-${String(prevM).padStart(2, '0')}`
  }
}

function prevMonth() {
  if (selectedMonth.value === 1) {
    selectedMonth.value = 12
    selectedYear.value--
  } else {
    selectedMonth.value--
  }
}

function nextMonth() {
  if (selectedMonth.value === 12) {
    selectedMonth.value = 1
    selectedYear.value++
  } else {
    selectedMonth.value++
  }
}

function goToCurrentMonth() {
  selectedYear.value = todayYear
  selectedMonth.value = todayMonth
}

// ── 資料狀態 ──
const activeStudents = ref([])
const inactiveStudents = ref([])
const monthConfig = ref(emptyMonthConfig())
const recordsMap = ref({})

// ── 月份模式（寒暑假才啟用班別／用餐／計費；學期間若有帶金額的附加活動也會自動計算活動費）──
const isVacationMode = computed(() =>
  Boolean(monthConfig.value.enableClass || monthConfig.value.enableMeal || monthConfig.value.enableBilling)
)
const showClassCol = computed(() => isVacationMode.value)
const showMealCol = computed(() => isVacationMode.value)
const hasPaidAddons = computed(() =>
  (monthConfig.value.extraServices || []).some(svc => Number(svc.amount || 0) > 0)
)
const showBilling = computed(() => isVacationMode.value || hasPaidAddons.value)
const showPricingCols = computed(() => showBilling.value)

function hasMonthActivity(entry) {
  if (!entry) return false
  if (entry.plannedClassType && entry.plannedClassType !== 'none') return true
  if (entry.classType && entry.classType !== 'none') return true
  if (entry.plannedWithMeal || entry.withMeal) return true
  if ((entry.plannedExtraServices || []).length > 0) return true
  if ((entry.extraServices || []).length > 0) return true
  if (Object.keys(entry.plannedRecords || {}).length > 0) return true
  return Object.keys(entry.records || {}).length > 0
}

const monthStudents = computed(() => {
  const historical = inactiveStudents.value.filter(s => hasMonthActivity(recordsMap.value[s.id]))
  return [...activeStudents.value, ...historical]
})

// ── 當月班別 / 附加活動定義 ──
const activeClassTypes = computed(() =>
  monthConfig.value.classTypes?.length ? monthConfig.value.classTypes : DEFAULT_CLASS_TYPES
)

const classTypeMap = computed(() => {
  const m = new Map()
  for (const ct of activeClassTypes.value) m.set(ct.id, ct)
  return m
})

const hasMixedClass = computed(() =>
  activeClassTypes.value.some(ct => ct.billingMode === 'mixed')
)

const billableClassTypes = computed(() =>
  activeClassTypes.value.filter(ct => ct.id !== 'none')
)

const showRatesInfoDialog = ref(false)

const monthExtraServices = computed(() => monthConfig.value.extraServices || [])

const extraServiceMap = computed(() => {
  const m = new Map()
  for (const svc of monthExtraServices.value) m.set(svc.id, svc)
  return m
})

function classPriceHint(ct) {
  if (ct.billingMode === 'threshold') {
    if (!ct.flat && !ct.flatMeal && !ct.daily) return ''
    return `$${fmtNum(ct.flat)}/月 · $${fmtNum(ct.daily)}/天`
  }
  if (ct.billingMode === 'mixed') {
    if (!ct.fullDaily && !ct.halfDaily) return ''
    return `全$${fmtNum(ct.fullDaily)} / 半$${fmtNum(ct.halfDaily)}`
  }
  if (ct.billingMode === 'daily') return ct.daily > 0 ? `$${fmtNum(ct.daily)}/天` : ''
  return ct.flat > 0 ? `$${fmtNum(ct.flat)}/月` : ''
}

// ── 篩選狀態 ──
const selectedSchool = ref('__all__')
const search = ref('')
const selectedGrade = ref(null)
const selectedClassFilter = ref('all')
const hideNoClass = ref(!isPlanMode.value)

watch(isPlanMode, plan => {
  hideNoClass.value = !plan
})

const gradeOptions = [
  { label: '全部年級', value: null },
  ...[1, 2, 3, 4, 5, 6, 7, 8, 9].map(n => ({ label: `${n}年級`, value: n }))
]

const classFilterOptions = computed(() => [
  { label: '全部班別', value: 'all' },
  ...activeClassTypes.value.map(ct => ({ label: ct.name, value: ct.id })),
  { label: '未設定', value: '' }
])

const currentClassFilterLabel = computed(() => {
  if (selectedClassFilter.value === 'all') return '班別'
  return classFilterOptions.value.find(o => o.value === selectedClassFilter.value)?.label || '班別'
})

const hasActiveFilter = computed(
  () =>
    Boolean(search.value?.trim()) ||
    selectedGrade.value !== null ||
    (showClassCol.value && selectedClassFilter.value !== 'all')
)

function resetFilters() {
  search.value = ''
  selectedGrade.value = null
  selectedClassFilter.value = 'all'
}

watch(classFilterOptions, opts => {
  if (!opts.some(o => o.value === selectedClassFilter.value)) {
    selectedClassFilter.value = 'all'
  }
})

function classLabel(typeId) {
  if (!typeId) return '選班別'
  const ct = classTypeMap.value.get(typeId)
  if (ct) return ct.name
  return '已移除班別'
}

function classBadgeColor(typeId) {
  if (!typeId) return 'grey-6'
  const ct = classTypeMap.value.get(typeId)
  if (ct) return ct.color || 'primary'
  return 'warning'
}

// ── 學校分組 Tab ──
const schoolTabs = computed(() => {
  const counts = new Map()
  let unassignedCount = 0

  for (const s of monthStudents.value) {
    const sc = (s.school || '').trim()
    if (!sc) unassignedCount++
    else counts.set(sc, (counts.get(sc) || 0) + 1)
  }

  const tabs = []
  for (const sc of DEFAULT_SCHOOLS) {
    if (counts.has(sc)) {
      tabs.push({ label: sc, value: sc, count: counts.get(sc) })
      counts.delete(sc)
    }
  }
  const extraSchools = [...counts.keys()].sort((a, b) => a.localeCompare(b, 'zh-TW'))
  for (const sc of extraSchools) {
    tabs.push({ label: sc, value: sc, count: counts.get(sc) })
  }
  if (unassignedCount > 0) {
    tabs.push({ label: '未分校', value: '__unassigned__', count: unassignedCount })
  }
  tabs.push({ label: '全部', value: '__all__', count: monthStudents.value.length })

  return tabs
})

const currentTabLabel = computed(
  () => schoolTabs.value.find(t => t.value === selectedSchool.value)?.label || '全部'
)

watch(schoolTabs, tabs => {
  if (tabs.length && !tabs.some(t => t.value === selectedSchool.value)) {
    selectedSchool.value = tabs[0].value
  }
})

// ── 當月所有日期（1 ~ 28/29/30/31）──
const monthDays = computed(() => {
  const year = selectedYear.value
  const month = selectedMonth.value
  const total = new Date(year, month, 0).getDate()
  const holidaySet = new Set(monthConfig.value.holidayDays || [])
  const workdaySet = new Set(monthConfig.value.workdayDays || [])

  const list = []
  for (let day = 1; day <= total; day++) {
    const dow = new Date(year, month - 1, day).getDay()
    const isWeekend = dow === 0 || dow === 6
    const isHoliday = isWeekend ? !workdaySet.has(day) : holidaySet.has(day)
    const isOverride = isWeekend ? workdaySet.has(day) : holidaySet.has(day)
    const isToday = year === todayYear && month === todayMonth && day === todayDay
    list.push({
      day,
      dow,
      dowLabel: DOW_LABELS[dow],
      isWeekend,
      isHoliday,
      isOverride,
      isToday
    })
  }
  return list
})

const openDaySet = computed(
  () => new Set(monthDays.value.filter(d => !d.isHoliday).map(d => String(d.day)))
)

function emptyEntry() {
  return {
    plannedClassType: '',
    plannedWithMeal: false,
    classSynced: false,
    classType: '',
    withMeal: false,
    plannedExtraServices: [],
    plannedRecords: {},
    extraServices: [],
    extraServicesSynced: false,
    records: {}
  }
}

function getEntry(studentId) {
  return recordsMap.value[studentId] || emptyEntry()
}

function getPlanClassType(entry) {
  return entry.plannedClassType || ''
}

function getActualClassType(entry) {
  return entry.classSynced ? entry.classType || '' : entry.plannedClassType || ''
}

function getPlanWithMeal(entry) {
  return Boolean(entry.plannedWithMeal)
}

function getActualWithMeal(entry) {
  return entry.classSynced ? Boolean(entry.withMeal) : Boolean(entry.plannedWithMeal)
}

function getActualExtraList(entry) {
  return entry.extraServicesSynced ? entry.extraServices || [] : entry.plannedExtraServices || []
}

// 切換混合班 ↔ 一般班時，將既有日期狀態轉換為目標格式，避免畫面顯示與計費脫鉤
function remapDayRecords(dayMap, toMixed) {
  const out = {}
  for (const [k, v] of Object.entries(dayMap || {})) {
    if (!v || v === 'none') {
      if (v === 'none') out[k] = 'none'
      continue
    }
    if (toMixed) {
      if (v === 'present') out[k] = 'full'
      else if (v === 'absent') out[k] = 'leave'
      else out[k] = v
    } else {
      if (v === 'full' || v === 'half') out[k] = 'present'
      else if (v === 'leave') out[k] = 'absent'
      else out[k] = v
    }
  }
  return out
}

// ── 預先計算的有效狀態：非休假日預設為 'present'（除非未選班別／不上課／混合班，或明確標記為 'none'）──
function shouldDefaultPlanPresent(planClassType, classDef, enableClass) {
  if (!enableClass) return true
  if (!planClassType || planClassType === 'none' || !classDef) return false
  if (classDef.billingMode === 'mixed') return false
  return true
}

function buildEffectivePlanMap(entry, planClassType, classDef, openSet, enableClass) {
  const raw = entry.plannedRecords || {}
  const defaultPresent = shouldDefaultPlanPresent(planClassType, classDef, enableClass)
  const out = {}
  for (const dayKey of openSet) {
    const v = raw[dayKey]
    if (v === undefined) {
      if (defaultPresent) out[dayKey] = 'present'
    } else if (v !== 'none') {
      out[dayKey] = v
    }
  }
  return out
}

function buildEffectiveActualMap(entry, openSet) {
  const raw = entry.records || {}
  const out = {}
  for (const dayKey of openSet) {
    const v = raw[dayKey]
    if (v && v !== 'none') out[dayKey] = v
  }
  return out
}

// ── 單一時段（預先 or 實際）的出席與費用計算 ──
function calcPeriod(classDef, withMeal, effectiveDayMap, extraItems, opts) {
  const { enableClass, enableMeal, enableBilling, threshold, mealCfg } = opts
  let presentCount = 0
  let absentCount = 0
  let fullCount = 0
  let halfCount = 0
  const isMixed = enableClass && classDef?.billingMode === 'mixed'

  // 跨模式防禦：就算班別計費模式後來被修改，仍統一辨識 full/half/present 與 leave/absent
  for (const status of Object.values(effectiveDayMap || {})) {
    if (isMixed) {
      if (status === 'full' || status === 'present') {
        fullCount++
        presentCount++
      } else if (status === 'half') {
        halfCount++
        presentCount++
      } else if (status === 'leave' || status === 'absent') {
        absentCount++
      }
    } else {
      if (status === 'present' || status === 'full' || status === 'half') presentCount++
      else if (status === 'absent' || status === 'leave') absentCount++
    }
  }

  let classFee = 0
  let mealFee = 0
  let useDaily = false
  const effectiveMeal = enableMeal && withMeal

  if (enableBilling) {
    if (enableClass && classDef && classDef.id !== 'none') {
      if (classDef.billingMode === 'mixed') {
        classFee = roundMoney(fullCount * classDef.fullDaily + halfCount * classDef.halfDaily)
        useDaily = true
      } else if (classDef.billingMode === 'threshold') {
        useDaily = absentCount > threshold
        const flatRate = effectiveMeal
          ? (classDef.flatMeal > 0 ? classDef.flatMeal : classDef.flat)
          : classDef.flat
        const dailyRate = effectiveMeal
          ? (classDef.dailyMeal > 0 ? classDef.dailyMeal : classDef.daily)
          : classDef.daily
        classFee = roundMoney(useDaily ? presentCount * dailyRate : flatRate)
      } else if (classDef.billingMode === 'daily') {
        useDaily = true
        classFee = roundMoney(presentCount * classDef.daily)
        if (effectiveMeal && mealCfg.amount > 0 && presentCount > 0) {
          mealFee = roundMoney(mealCfg.billingType === 'daily' ? presentCount * mealCfg.amount : mealCfg.amount)
        }
      } else {
        classFee = roundMoney(classDef.flat)
        if (effectiveMeal && mealCfg.amount > 0) {
          mealFee = roundMoney(mealCfg.billingType === 'daily' ? presentCount * mealCfg.amount : mealCfg.amount)
        }
      }
    } else if (!enableClass && effectiveMeal && mealCfg.amount > 0) {
      mealFee = roundMoney(mealCfg.billingType === 'daily' ? presentCount * mealCfg.amount : mealCfg.amount)
    }
  }

  const svcMap = extraServiceMap.value
  const validExtras = []
  let extraFee = 0
  for (const item of extraItems || []) {
    const def = svcMap.get(item.id)
    if (!def) continue
    const qty = def.multiPerson ? toPosInt(item.qty, 1) : 1
    const subtotal = enableBilling ? roundMoney(def.amount * qty) : 0
    extraFee = roundMoney(extraFee + subtotal)
    validExtras.push({ id: item.id, qty, def, subtotal })
  }

  const baseFee = roundMoney(classFee + mealFee)
  const total = roundMoney(baseFee + extraFee)

  return {
    presentCount,
    absentCount,
    fullCount,
    halfCount,
    classFee,
    mealFee,
    extraFee,
    baseFee,
    total,
    validExtras,
    useDaily
  }
}

function feeBreakdownLines(row, calc) {
  const lines = []
  const isPlanCalc = calc === row.planCalc
  const ct = showClassCol.value ? (isPlanCalc ? row.planClassDef : row.actualClassDef) : null
  const withMeal = isPlanCalc ? getPlanWithMeal(row.entry) : getActualWithMeal(row.entry)
  if (ct && ct.id !== 'none' && calc.classFee > 0) {
    if (ct.billingMode === 'mixed') {
      lines.push(
        `${ct.name}：全天 ${calc.fullCount}×$${fmtNum(ct.fullDaily)} + 半天 ${calc.halfCount}×$${fmtNum(ct.halfDaily)} = $${fmtNum(calc.classFee)}`
      )
    } else if (ct.billingMode === 'threshold') {
      const th = monthConfig.value.absentThreshold ?? 7
      if (calc.useDaily) {
        const rate = showMealCol.value && withMeal
          ? (ct.dailyMeal > 0 ? ct.dailyMeal : ct.daily)
          : ct.daily
        lines.push(
          `${ct.name}（請假 ${calc.absentCount} > ${th} 天改按日）：${calc.presentCount}天 × $${fmtNum(rate)} = $${fmtNum(calc.classFee)}`
        )
      } else {
        lines.push(
          `${ct.name}（月費制，請假 ${calc.absentCount} ≤ ${th} 天）：$${fmtNum(calc.classFee)}`
        )
      }
    } else if (ct.billingMode === 'daily') {
      lines.push(`${ct.name}：${calc.presentCount}天 × $${fmtNum(ct.daily)} = $${fmtNum(calc.classFee)}`)
    } else {
      lines.push(`${ct.name}（月費）：$${fmtNum(calc.classFee)}`)
    }
  }
  if (calc.mealFee > 0) {
    const mc = monthConfig.value.mealFee
    lines.push(
      mc.billingType === 'daily'
        ? `用餐費：${calc.presentCount}天 × $${fmtNum(mc.amount)} = $${fmtNum(calc.mealFee)}`
        : `用餐費（月費）：$${fmtNum(calc.mealFee)}`
    )
  }
  for (const item of calc.validExtras) {
    if (item.subtotal > 0) {
      lines.push(
        `${item.def.name}${item.def.multiPerson ? ` × ${item.qty}` : ''}：$${fmtNum(item.subtotal)}`
      )
    }
  }
  return lines
}

// ── 篩選後的學生列 ──
const filteredRows = computed(() => {
  const q = search.value?.trim().toLowerCase() || ''
  const openSet = openDaySet.value
  const ctMap = classTypeMap.value
  const enableClass = showClassCol.value
  const enableMeal = showMealCol.value
  const enableBilling = showBilling.value
  const threshold = Number(monthConfig.value.absentThreshold ?? 7)
  const mealCfg = monthConfig.value.mealFee || { amount: 0, billingType: 'monthly' }
  const planMode = isPlanMode.value
  const calcOpts = { enableClass, enableMeal, enableBilling, threshold, mealCfg }

  return monthStudents.value
    .filter(s => {
      if (selectedSchool.value === '__unassigned__') {
        if ((s.school || '').trim() !== '') return false
      } else if (selectedSchool.value !== '__all__') {
        if ((s.school || '').trim() !== selectedSchool.value) return false
      }
      if (selectedGrade.value !== null && s.grade !== selectedGrade.value) return false
      if (q && !s.name.toLowerCase().includes(q)) return false
      if (enableClass) {
        const entry = getEntry(s.id)
        const planCT = getPlanClassType(entry)
        const actualCT = getActualClassType(entry)
        const displayCT = planMode ? planCT : actualCT
        if (selectedClassFilter.value !== 'all' && displayCT !== selectedClassFilter.value) {
          return false
        }
        if (hideNoClass.value) {
          const hasPlanClass = Boolean(planCT && planCT !== 'none')
          const hasActualClass = Boolean(actualCT && actualCT !== 'none')
          const hasClass = planMode ? hasPlanClass : (hasActualClass || hasPlanClass)
          const svcMap = extraServiceMap.value
          const hasPlanExtra = (entry.plannedExtraServices || []).some(i => svcMap.has(i.id))
          const hasActExtra = getActualExtraList(entry).some(i => svcMap.has(i.id))
          if (!hasClass && !hasPlanExtra && !hasActExtra) return false
        }
      }
      return true
    })
    .sort((a, b) =>
      a.grade !== b.grade ? a.grade - b.grade : a.name.localeCompare(b.name, 'zh-TW')
    )
    .map(student => {
      const entry = getEntry(student.id)
      const planClassType = getPlanClassType(entry)
      const actualClassType = getActualClassType(entry)
      const planWithMeal = getPlanWithMeal(entry)
      const actualWithMeal = getActualWithMeal(entry)
      const planClassDef = enableClass ? ctMap.get(planClassType) || null : null
      const actualClassDef = enableClass ? ctMap.get(actualClassType) || null : null
      const actualExtras = getActualExtraList(entry)

      const planDayMap = buildEffectivePlanMap(entry, planClassType, planClassDef, openSet, enableClass)
      const actualDayMap = buildEffectiveActualMap(entry, openSet)

      const planCalc = calcPeriod(
        planClassDef,
        planWithMeal,
        planDayMap,
        entry.plannedExtraServices,
        calcOpts
      )
      const actualCalc = calcPeriod(
        actualClassDef,
        actualWithMeal,
        actualDayMap,
        actualExtras,
        calcOpts
      )

      const activeClassDef = planMode ? planClassDef : actualClassDef
      return {
        student,
        entry,
        classDef: activeClassDef,
        planClassDef,
        actualClassDef,
        activeClassDef,
        activeClassType: planMode ? planClassType : actualClassType,
        activeWithMeal: planMode ? planWithMeal : actualWithMeal,
        planCalc,
        actualCalc,
        diff: roundMoney(actualCalc.total - planCalc.total),
        effectiveDayMap: planMode ? planDayMap : actualDayMap,
        activeExtraList: planMode ? entry.plannedExtraServices || [] : actualExtras,
        activeCalc: planMode ? planCalc : actualCalc
      }
    })
})

// ── 每日出席人數統計 ──
const dailyPresentCounts = computed(() => {
  const counts = {}
  for (const row of filteredRows.value) {
    for (const [dayKey, status] of Object.entries(row.effectiveDayMap || {})) {
      const attended = status === 'present' || status === 'full' || status === 'half'
      if (attended) counts[dayKey] = (counts[dayKey] || 0) + 1
    }
  }
  return counts
})

const totalPresentAll = computed(() =>
  filteredRows.value.reduce((sum, r) => sum + r.activeCalc.presentCount, 0)
)

// ── 費用總計統計 ──
const feeTotals = computed(() => {
  let planBaseFee = 0
  let planExtraFee = 0
  let planTotal = 0
  let actualTotal = 0
  let refundTotal = 0
  let extraChargeTotal = 0
  for (const r of filteredRows.value) {
    planBaseFee = roundMoney(planBaseFee + r.planCalc.baseFee)
    planExtraFee = roundMoney(planExtraFee + r.planCalc.extraFee)
    planTotal = roundMoney(planTotal + r.planCalc.total)
    actualTotal = roundMoney(actualTotal + r.actualCalc.total)
    if (r.diff < 0) refundTotal = roundMoney(refundTotal + Math.abs(r.diff))
    else if (r.diff > 0) extraChargeTotal = roundMoney(extraChargeTotal + r.diff)
  }
  return {
    planBaseFee,
    planExtraFee,
    planTotal,
    actualTotal,
    netDiff: roundMoney(actualTotal - planTotal),
    refundTotal,
    extraChargeTotal
  }
})

const extraServiceSummary = computed(() => {
  if (!monthExtraServices.value.length) return []
  return monthExtraServices.value
    .map(svc => {
      let studentCount = 0
      let totalQty = 0
      let subtotal = 0
      for (const row of filteredRows.value) {
        const found = row.activeCalc.validExtras.find(i => i.id === svc.id)
        if (found) {
          studentCount++
          totalQty += found.qty
          subtotal += found.subtotal
        }
      }
      return {
        id: svc.id,
        name: svc.name,
        multiPerson: svc.multiPerson,
        studentCount,
        totalQty,
        subtotal
      }
    })
    .filter(s => s.studentCount > 0)
})

// ── 樣式 helper ──
function cellClass(status, dayObj) {
  if (dayObj.isHoliday) return 'is-holiday'
  const classes = []
  if (dayObj.isToday) classes.push('is-today')
  if (status === 'present' || status === 'full') classes.push('cell-present')
  else if (status === 'half') classes.push('cell-half')
  else if (status === 'absent' || status === 'leave') classes.push('cell-absent')
  else classes.push('cell-empty')
  return classes
}

// ── 每個學生獨立序列化儲存，避免快速連點造成請求亂序覆寫 ──
const saveChains = new Map()
let configSaveChain = Promise.resolve()

function snapshotEntry(entry) {
  return {
    plannedClassType: entry.plannedClassType || '',
    plannedWithMeal: Boolean(entry.plannedWithMeal),
    classSynced: Boolean(entry.classSynced),
    classType: entry.classType || '',
    withMeal: Boolean(entry.withMeal),
    plannedExtraServices: (entry.plannedExtraServices || []).map(i => ({ id: i.id, qty: i.qty })),
    plannedRecords: { ...(entry.plannedRecords || {}) },
    extraServices: (entry.extraServices || []).map(i => ({ id: i.id, qty: i.qty })),
    extraServicesSynced: Boolean(entry.extraServicesSynced),
    records: { ...(entry.records || {}) }
  }
}

function enqueueStudentSave(mk, studentId, entry) {
  const snapshot = snapshotEntry(entry)
  const key = `${mk}:${studentId}`
  const prev = saveChains.get(key) || Promise.resolve()
  const next = prev
    .catch(() => {})
    .then(() => checkinService.upsertRecord(mk, studentId, snapshot))
    .catch(err => {
      console.error('[checkin] save failed:', err)
      $q.notify({ message: '儲存失敗，正在重新同步資料', color: 'negative', icon: 'error' })
      if (monthKey.value === mk) loadMonth(mk)
    })
  saveChains.set(key, next)
}

// 批次寫入前先等待相關學生的待存請求，並掛回 saveChains 避免亂序覆寫
function enqueueBatchSave(mk, toUpsert) {
  const snapshots = toUpsert.map(e => ({ studentId: e.studentId, ...snapshotEntry(e) }))
  const keys = snapshots.map(e => `${mk}:${e.studentId}`)
  const pending = keys.map(k => (saveChains.get(k) || Promise.resolve()).catch(() => {}))
  const batchPromise = Promise.all(pending).then(() =>
    checkinService.batchUpsertRecords(mk, snapshots)
  )
  const settled = batchPromise.catch(() => {})
  for (const k of keys) saveChains.set(k, settled)
  return batchPromise
}

function ensureLocalEntry(studentId) {
  if (!recordsMap.value[studentId]) {
    recordsMap.value[studentId] = emptyEntry()
  }
  return recordsMap.value[studentId]
}

// ── 點擊日期格子 ──
function toggleCell(studentId, day) {
  if (loadingMonth.value) return
  const entry = ensureLocalEntry(studentId)
  const enableClass = showClassCol.value
  const activeCT = isPlanMode.value ? getPlanClassType(entry) : getActualClassType(entry)
  const classDef = enableClass ? classTypeMap.value.get(activeCT) : null
  const isMixed = enableClass && classDef?.billingMode === 'mixed'
  const dayKey = String(day)

  if (isPlanMode.value) {
    const nextRecords = { ...(entry.plannedRecords || {}) }
    if (isMixed) {
      const cur = nextRecords[dayKey] === 'none' ? '' : nextRecords[dayKey] || ''
      if (cur === '') nextRecords[dayKey] = 'full'
      else if (cur === 'full') nextRecords[dayKey] = 'half'
      else if (cur === 'half') nextRecords[dayKey] = 'leave'
      else delete nextRecords[dayKey]
    } else if (shouldDefaultPlanPresent(activeCT, classDef, enableClass)) {
      const raw = nextRecords[dayKey]
      const eff = raw === undefined ? 'present' : raw === 'none' ? '' : raw
      if (classDef?.billingMode === 'threshold') {
        // 月費／超標按日班：僅 出席 ↔ 請假 兩段切換，避免設為空白不算請假卻照收全月費
        if (eff === 'present') nextRecords[dayKey] = 'absent'
        else delete nextRecords[dayKey]
      } else {
        // 其他班別：出席 → 請假 → 空白('none') → 出席(刪鍵回到預設)
        if (eff === 'present') nextRecords[dayKey] = 'absent'
        else if (eff === 'absent') nextRecords[dayKey] = 'none'
        else delete nextRecords[dayKey]
      }
    } else {
      // 未設定／不上課班別：空白 → 出席 → 請假 → 空白
      const cur = nextRecords[dayKey] === 'none' ? '' : nextRecords[dayKey] || ''
      if (cur === '') nextRecords[dayKey] = 'present'
      else if (cur === 'present') nextRecords[dayKey] = 'absent'
      else delete nextRecords[dayKey]
    }
    entry.plannedRecords = nextRecords
  } else {
    // 實際簽到預設空白：空白 → 出席 → 請假 → 空白（混合班：空白 → 全 → 半 → 假 → 空白）
    const nextRecords = { ...(entry.records || {}) }
    const cur = nextRecords[dayKey] === 'none' ? '' : nextRecords[dayKey] || ''
    if (isMixed) {
      if (cur === '') nextRecords[dayKey] = 'full'
      else if (cur === 'full') nextRecords[dayKey] = 'half'
      else if (cur === 'half') nextRecords[dayKey] = 'leave'
      else delete nextRecords[dayKey]
    } else {
      if (cur === '') nextRecords[dayKey] = 'present'
      else if (cur === 'present') nextRecords[dayKey] = 'absent'
      else delete nextRecords[dayKey]
    }
    entry.records = nextRecords
  }

  enqueueStudentSave(monthKey.value, studentId, entry)
}

// ── 每日欄全選狀態（計算目前列表可上課學生的出席狀態）──
function getEligibleRows() {
  const enableClass = showClassCol.value
  return filteredRows.value.filter(
    row => !(enableClass && (!row.activeClassType || row.activeClassType === 'none' || !row.activeClassDef))
  )
}

function isRowAttendedOnDay(row, dayKey) {
  const status = (row.effectiveDayMap || {})[dayKey]
  return status === 'present' || status === 'full' || status === 'half'
}

const columnSelectStateMap = computed(() => {
  const eligible = getEligibleRows()
  const map = {}
  for (const d of monthDays.value) {
    if (d.isHoliday || !eligible.length) {
      map[d.day] = 'none'
      continue
    }
    const dayKey = String(d.day)
    let attended = 0
    for (const row of eligible) {
      if (isRowAttendedOnDay(row, dayKey)) attended++
    }
    if (attended === 0) map[d.day] = 'none'
    else if (attended === eligible.length) map[d.day] = 'all'
    else map[d.day] = 'partial'
  }
  return map
})

function columnSelectState(day) {
  return columnSelectStateMap.value[day] || 'none'
}

async function toggleColumnAll(dayObj) {
  if (loadingMonth.value || dayObj.isHoliday) return
  const eligible = getEligibleRows()
  if (!eligible.length) return

  const mk = monthKey.value
  const dayKey = String(dayObj.day)
  const enableClass = showClassCol.value
  const planMode = isPlanMode.value
  const state = columnSelectState(dayObj.day)

  // 統計是否有空白格（用於實際簽到保留既有的請假標記）
  const blankRows = eligible.filter(row => !(row.effectiveDayMap || {})[dayKey])
  const leaveCount = eligible.filter(row => {
    const st = (row.effectiveDayMap || {})[dayKey]
    return st === 'absent' || st === 'leave'
  }).length

  const toUpsert = []

  if (state === 'all') {
    // 已全選 → 全部取消（threshold 班別在預先計算改設請假，避免不計請假卻收全月費）
    for (const row of eligible) {
      const entry = ensureLocalEntry(row.student.id)
      const isMixed = enableClass && row.activeClassDef?.billingMode === 'mixed'
      if (planMode) {
        const next = { ...(entry.plannedRecords || {}) }
        if (isMixed) delete next[dayKey]
        else if (row.activeClassDef?.billingMode === 'threshold') next[dayKey] = 'absent'
        else next[dayKey] = 'none'
        entry.plannedRecords = next
      } else {
        const next = { ...(entry.records || {}) }
        delete next[dayKey]
        entry.records = next
      }
      toUpsert.push({ studentId: row.student.id, ...entry })
    }
  } else {
    // 非全選：
    // 若有空白格且也有請假格（例如剛帶入預先請假），先只把空白格補滿出席並保留請假；
    // 否則（全空白，或只剩請假沒有空白）將全部設為出席
    const fillBlankOnly = blankRows.length > 0 && leaveCount > 0
    const targets = fillBlankOnly ? blankRows : eligible

    for (const row of targets) {
      const entry = ensureLocalEntry(row.student.id)
      const isMixed = enableClass && row.activeClassDef?.billingMode === 'mixed'
      const cur = (row.effectiveDayMap || {})[dayKey]
      if (isRowAttendedOnDay(row, dayKey)) continue

      if (planMode) {
        const next = { ...(entry.plannedRecords || {}) }
        if (isMixed) {
          next[dayKey] = cur === 'half' ? 'half' : 'full'
        } else {
          // 刪鍵即回到預先計算的預設出席
          delete next[dayKey]
        }
        entry.plannedRecords = next
      } else {
        const next = { ...(entry.records || {}) }
        next[dayKey] = isMixed ? (cur === 'half' ? 'half' : 'full') : 'present'
        entry.records = next
      }
      toUpsert.push({ studentId: row.student.id, ...entry })
    }
  }

  if (!toUpsert.length) return
  try {
    await enqueueBatchSave(mk, toUpsert)
    const msg =
      state === 'all'
        ? `${selectedMonth.value}/${dayObj.day} 已取消全選（${toUpsert.length} 位）`
        : blankRows.length > 0 && leaveCount > 0
          ? `${selectedMonth.value}/${dayObj.day} 已補齊 ${toUpsert.length} 位出席（保留 ${leaveCount} 位請假）`
          : `${selectedMonth.value}/${dayObj.day} 已全選出席（${toUpsert.length} 位）`
    $q.notify({
      message: msg,
      color: state === 'all' ? 'grey-7' : 'positive',
      icon: state === 'all' ? 'deselect' : 'done_all',
      timeout: 1500
    })
  } catch (err) {
    console.error('[checkin] toggleColumnAll failed:', err)
    $q.notify({ message: '批次更新失敗，正在重新同步資料', color: 'negative', icon: 'error' })
    if (monthKey.value === mk) loadMonth(mk)
  }
}

// ── 切換班別（預先計算／實際簽到獨立追蹤，並自動轉換混合班 ↔ 一般班格態）──
function updateClassType(studentId, classType) {
  if (loadingMonth.value) return
  const entry = ensureLocalEntry(studentId)
  const curCT = isPlanMode.value ? getPlanClassType(entry) : getActualClassType(entry)
  if (curCT === classType) return

  const prevMixed = classTypeMap.value.get(curCT)?.billingMode === 'mixed'
  const nextMixed = classTypeMap.value.get(classType)?.billingMode === 'mixed'

  if (isPlanMode.value) {
    entry.plannedClassType = classType
    if (classType === 'none' || !classType || nextMixed) entry.plannedWithMeal = false
    if (prevMixed !== nextMixed) {
      entry.plannedRecords = remapDayRecords(entry.plannedRecords, nextMixed)
    }
    if (!entry.classSynced) {
      entry.classType = entry.plannedClassType
      entry.withMeal = entry.plannedWithMeal
      if (prevMixed !== nextMixed) {
        entry.records = remapDayRecords(entry.records, nextMixed)
      }
    }
  } else {
    if (!entry.classSynced) {
      entry.classType = entry.plannedClassType || ''
      entry.withMeal = Boolean(entry.plannedWithMeal)
      entry.classSynced = true
    }
    entry.classType = classType
    if (classType === 'none' || !classType || nextMixed) entry.withMeal = false
    if (prevMixed !== nextMixed) {
      entry.records = remapDayRecords(entry.records, nextMixed)
    }
  }
  enqueueStudentSave(monthKey.value, studentId, entry)
}

// ── 切換用餐（預先計算／實際簽到獨立追蹤）──
function toggleMeal(studentId) {
  if (loadingMonth.value) return
  const entry = ensureLocalEntry(studentId)
  if (isPlanMode.value) {
    entry.plannedWithMeal = !entry.plannedWithMeal
    if (!entry.classSynced) entry.withMeal = entry.plannedWithMeal
  } else {
    if (!entry.classSynced) {
      entry.classType = entry.plannedClassType || ''
      entry.withMeal = Boolean(entry.plannedWithMeal)
      entry.classSynced = true
    }
    entry.withMeal = !entry.withMeal
  }
  enqueueStudentSave(monthKey.value, studentId, entry)
}

// ── 學生附加活動勾選 / 數量 ──
function hasExtraService(list, serviceId) {
  return (list || []).some(i => i.id === serviceId)
}

function getExtraServiceQty(list, serviceId) {
  return (list || []).find(i => i.id === serviceId)?.qty || 1
}

function toggleStudentExtraService(studentId, serviceId, checked) {
  if (loadingMonth.value) return
  const entry = ensureLocalEntry(studentId)
  if (isPlanMode.value) {
    const cur = [...(entry.plannedExtraServices || [])]
    if (checked) {
      if (!cur.some(i => i.id === serviceId)) cur.push({ id: serviceId, qty: 1 })
    } else {
      const idx = cur.findIndex(i => i.id === serviceId)
      if (idx !== -1) cur.splice(idx, 1)
    }
    entry.plannedExtraServices = cur
    if (!entry.extraServicesSynced) {
      entry.extraServices = cur.map(i => ({ ...i }))
    }
  } else {
    const base = entry.extraServicesSynced
      ? [...(entry.extraServices || [])]
      : (entry.plannedExtraServices || []).map(i => ({ ...i }))
    if (checked) {
      if (!base.some(i => i.id === serviceId)) base.push({ id: serviceId, qty: 1 })
    } else {
      const idx = base.findIndex(i => i.id === serviceId)
      if (idx !== -1) base.splice(idx, 1)
    }
    entry.extraServices = base
    entry.extraServicesSynced = true
  }
  enqueueStudentSave(monthKey.value, studentId, entry)
}

function updateStudentExtraServiceQty(studentId, serviceId, qty) {
  if (loadingMonth.value) return
  const entry = ensureLocalEntry(studentId)
  const nextQty = toPosInt(qty, 1)
  if (isPlanMode.value) {
    entry.plannedExtraServices = (entry.plannedExtraServices || []).map(i =>
      i.id === serviceId ? { ...i, qty: nextQty } : i
    )
    if (!entry.extraServicesSynced) {
      entry.extraServices = entry.plannedExtraServices.map(i => ({ ...i }))
    }
  } else {
    const base = entry.extraServicesSynced
      ? entry.extraServices || []
      : entry.plannedExtraServices || []
    entry.extraServices = base.map(i => (i.id === serviceId ? { ...i, qty: nextQty } : i))
    entry.extraServicesSynced = true
  }
  enqueueStudentSave(monthKey.value, studentId, entry)
}

// ── 實際簽到：帶入預先請假記錄 ──
const showImportLeavesDialog = ref(false)
const importLeaveDiffs = ref([])
const importingLeaves = ref(false)

function openImportLeavesDialog() {
  if (loadingMonth.value) return
  const diffs = []
  const openSet = openDaySet.value
  const enableClass = showClassCol.value

  for (const row of filteredRows.value) {
    const isMixed = enableClass && row.actualClassDef?.billingMode === 'mixed'
    const leaveStatus = isMixed ? 'leave' : 'absent'
    const planned = row.entry.plannedRecords || {}
    const actual = row.entry.records || {}

    const days = Object.entries(planned)
      .filter(
        ([dayKey, st]) =>
          openSet.has(dayKey) &&
          (st === 'absent' || st === 'leave') &&
          (!actual[dayKey] || actual[dayKey] === 'none')
      )
      .map(([dayKey]) => Number(dayKey))
      .sort((a, b) => a - b)

    if (days.length) {
      diffs.push({
        studentId: row.student.id,
        name: row.student.name,
        leaveStatus,
        days
      })
    }
  }

  if (!diffs.length) {
    $q.notify({ message: '沒有新的預先請假日需要帶入', color: 'info', icon: 'info' })
    return
  }
  importLeaveDiffs.value = diffs
  showImportLeavesDialog.value = true
}

async function confirmImportLeaves() {
  if (loadingMonth.value || importingLeaves.value) return
  const mk = monthKey.value
  importingLeaves.value = true
  try {
    const toUpsert = []
    for (const d of importLeaveDiffs.value) {
      const entry = ensureLocalEntry(d.studentId)
      const next = { ...(entry.records || {}) }
      for (const day of d.days) next[String(day)] = d.leaveStatus
      entry.records = next
      toUpsert.push({ studentId: d.studentId, ...entry })
    }
    await enqueueBatchSave(mk, toUpsert)
    showImportLeavesDialog.value = false
    $q.notify({
      message: `已帶入 ${toUpsert.length} 位學生的預先請假記錄`,
      color: 'positive',
      icon: 'move_down'
    })
  } catch (err) {
    console.error('[checkin] confirmImportLeaves failed:', err)
    $q.notify({ message: '帶入請假失敗，正在重新同步資料', color: 'negative', icon: 'error' })
    if (monthKey.value === mk) loadMonth(mk)
  } finally {
    importingLeaves.value = false
  }
}

// ── 點擊日期表頭：切換休假日 / 開放日（序列化寫入）──
function toggleHoliday(dayObj) {
  if (loadingMonth.value) return
  const day = dayObj.day
  const mk = monthKey.value
  const prevCfg = {
    ...monthConfig.value,
    holidayDays: [...(monthConfig.value.holidayDays || [])],
    workdayDays: [...(monthConfig.value.workdayDays || [])]
  }

  const holidaySet = new Set(prevCfg.holidayDays)
  const workdaySet = new Set(prevCfg.workdayDays)

  if (dayObj.isWeekend) {
    if (dayObj.isHoliday) workdaySet.add(day)
    else workdaySet.delete(day)
  } else {
    if (dayObj.isHoliday) holidaySet.delete(day)
    else holidaySet.add(day)
  }

  const nextCfg = {
    ...prevCfg,
    holidayDays: [...holidaySet].sort((a, b) => a - b),
    workdayDays: [...workdaySet].sort((a, b) => a - b)
  }
  monthConfig.value = nextCfg

  configSaveChain = configSaveChain
    .catch(() => {})
    .then(() => checkinService.saveMonthConfig(mk, nextCfg))
    .then(() => {
      $q.notify({
        message: `${selectedMonth.value}/${day} 已設為${dayObj.isHoliday ? '上課日（開放簽到）' : '休假日（鎖定）'}`,
        color: dayObj.isHoliday ? 'positive' : 'grey-7',
        icon: dayObj.isHoliday ? 'lock_open' : 'event_busy',
        timeout: 1500
      })
    })
    .catch(err => {
      console.error('[checkin] saveMonthConfig failed:', err)
      if (monthKey.value === mk) monthConfig.value = prevCfg
      $q.notify({ message: '更新休假日失敗', color: 'negative', icon: 'error' })
    })
}

// ── 月份設定 Dialog ──
const showSettingsDialog = ref(false)
const savingSettings = ref(false)
const loadingPrevTemplate = ref(false)
const settingsDraft = ref({
  mode: 'semester', // 'semester' | 'vacation'
  absentThreshold: 7,
  classTypes: [],
  mealFee: { amount: 0, billingType: 'monthly' },
  extraServices: []
})

function openSettingsDialog() {
  const sourceClasses = monthConfig.value.classTypes?.length
    ? monthConfig.value.classTypes
    : DEFAULT_CLASS_TYPES
  const existingExtras = monthConfig.value.extraServices || []
  settingsDraft.value = {
    mode: isVacationMode.value ? 'vacation' : 'semester',
    absentThreshold: Number(monthConfig.value.absentThreshold ?? 7),
    classTypes: sourceClasses.map(ct => ({ ...ct })),
    mealFee: {
      amount: Number(monthConfig.value.mealFee?.amount || 0),
      billingType: monthConfig.value.mealFee?.billingType === 'daily' ? 'daily' : 'monthly'
    },
    extraServices: existingExtras.map(svc => ({ ...svc }))
  }
  showSettingsDialog.value = true
}

function onDraftModeChange(mode) {
  if (mode === 'vacation' && !settingsDraft.value.classTypes.length) {
    settingsDraft.value.classTypes = DEFAULT_CLASS_TYPES.map(ct => ({ ...ct }))
  }
}

function addDraftClassType() {
  const usedColors = new Set(settingsDraft.value.classTypes.map(ct => ct.color))
  const nextColor = COLOR_PALETTE.find(c => !usedColors.has(c)) || 'primary'
  settingsDraft.value.classTypes.push({
    id: genId('ct'),
    name: '',
    color: nextColor,
    billingMode: 'monthly',
    flat: 0,
    flatMeal: 0,
    daily: 0,
    dailyMeal: 0,
    fullDaily: 0,
    halfDaily: 0
  })
}

function addDraftExtraService() {
  settingsDraft.value.extraServices.push({
    id: genId('es'),
    name: '',
    amount: 0,
    multiPerson: false
  })
}

async function loadPrevMonthIntoDialog() {
  const prev = getPrevMonthInfo()
  loadingPrevTemplate.value = true
  try {
    const prevCfg = await checkinService.getMonthConfig(prev.key)
    const prevIsVacation = Boolean(prevCfg.enableClass || prevCfg.enableMeal || prevCfg.enableBilling)
    const hasPrevData = prevIsVacation || prevCfg.extraServices.length > 0
    if (!hasPrevData) {
      $q.notify({
        message: `${prev.year}年${String(prev.month).padStart(2, '0')}月 為學期間純點名，無額外設定`,
        color: 'info',
        icon: 'info'
      })
      return
    }
    settingsDraft.value = {
      mode: prevIsVacation ? 'vacation' : 'semester',
      absentThreshold: Number(prevCfg.absentThreshold ?? 7),
      classTypes: (prevCfg.classTypes.length ? prevCfg.classTypes : DEFAULT_CLASS_TYPES).map(ct => ({
        ...ct
      })),
      mealFee: { ...prevCfg.mealFee },
      extraServices: prevCfg.extraServices.map(svc => ({ ...svc }))
    }
    $q.notify({
      message: `已帶入 ${prev.year}年${String(prev.month).padStart(2, '0')}月 設定（請按「儲存設定」套用）`,
      color: 'positive',
      icon: 'content_copy'
    })
  } catch (err) {
    console.error('[checkin] loadPrevMonthIntoDialog failed:', err)
    $q.notify({ message: '讀取上月設定失敗', color: 'negative', icon: 'error' })
  } finally {
    loadingPrevTemplate.value = false
  }
}

async function saveSettingsDialog() {
  const cleanClasses = settingsDraft.value.classTypes
    .map(ct => ({
      id: ct.id,
      name: (ct.name || '').trim(),
      color: ct.color || 'primary',
      billingMode: ct.billingMode || 'monthly',
      flat: toNonNegNum(ct.flat, 0),
      flatMeal: toNonNegNum(ct.flatMeal, 0),
      daily: toNonNegNum(ct.daily, 0),
      dailyMeal: toNonNegNum(ct.dailyMeal, 0),
      fullDaily: toNonNegNum(ct.fullDaily, 0),
      halfDaily: toNonNegNum(ct.halfDaily, 0)
    }))
    .filter(ct => ct.name)

  const isVac = settingsDraft.value.mode === 'vacation'
  if (isVac && !cleanClasses.length) {
    $q.notify({ message: '寒暑假模式請至少保留一個班別並填寫名稱', color: 'warning', icon: 'warning' })
    return
  }

  const cleanServices = settingsDraft.value.extraServices
    .map(svc => ({
      id: svc.id,
      name: (svc.name || '').trim(),
      amount: toNonNegNum(svc.amount, 0),
      multiPerson: Boolean(svc.multiPerson)
    }))
    .filter(svc => svc.name)

  const cleanMealFee = {
    amount: toNonNegNum(settingsDraft.value.mealFee?.amount, 0),
    billingType: settingsDraft.value.mealFee?.billingType === 'daily' ? 'daily' : 'monthly'
  }

  const nextCfg = {
    ...monthConfig.value,
    enableClass: isVac,
    enableMeal: isVac,
    enableBilling: isVac,
    absentThreshold: toNonNegNum(settingsDraft.value.absentThreshold, 7),
    classTypes: cleanClasses,
    mealFee: cleanMealFee,
    extraServices: cleanServices
  }

  savingSettings.value = true
  try {
    await checkinService.saveMonthConfig(monthKey.value, nextCfg)
    monthConfig.value = nextCfg
    showSettingsDialog.value = false
    $q.notify({ message: '月份設定已儲存', color: 'positive', icon: 'check' })
  } catch (err) {
    console.error('[checkin] saveSettingsDialog failed:', err)
    $q.notify({ message: '儲存設定失敗', color: 'negative', icon: 'error' })
  } finally {
    savingSettings.value = false
  }
}

// ── 匯出 Excel ──
function exportExcel() {
  const days = monthDays.value
  const tabLabel = currentTabLabel.value
  const showSchoolCol = selectedSchool.value === '__all__'
  const includeClass = showClassCol.value
  const includeMeal = showMealCol.value
  const showAddonsCol = monthExtraServices.value.length > 0
  const showFeeCols = showPricingCols.value
  const planMode = isPlanMode.value

  const sheetData = filteredRows.value.map(row => {
    const statusSuffix = row.student.deleted ? '（已刪除）' : row.student.archived ? '（已封存）' : ''
    const item = {
      年級: `${row.student.grade}年級`,
      姓名: `${row.student.name}${statusSuffix}`
    }
    if (showSchoolCol) item['學校'] = row.student.school || '未分校'
    if (includeClass) item['班別'] = row.activeClassType ? classLabel(row.activeClassType) : ''
    if (includeMeal) {
      item['用餐'] =
        includeClass && (!row.activeClassType || row.activeClassType === 'none' || !row.activeClassDef || row.activeClassDef.billingMode === 'mixed')
          ? ''
          : row.activeWithMeal
            ? '含用餐'
            : '不含用餐'
    }
    if (showAddonsCol) {
      item[planMode ? '報名附加活動' : '實際附加活動'] = row.activeCalc.validExtras
        .map(i => (i.def.multiPerson && i.qty > 1 ? `${i.def.name}×${i.qty}` : i.def.name))
        .join('、')
    }

    for (const d of days) {
      const colName = `${d.day}(${d.dowLabel})`
      if (d.isHoliday) {
        item[colName] = '休'
      } else {
        const st = row.effectiveDayMap[String(d.day)]
        item[colName] =
          st === 'present'
            ? '✓'
            : st === 'full'
              ? '全'
              : st === 'half'
                ? '半'
                : st === 'absent' || st === 'leave'
                  ? '假'
                  : ''
      }
    }
    item['出席天數'] = row.activeCalc.presentCount
    if (hasMixedClass.value) {
      item['全天數'] = row.activeClassDef?.billingMode === 'mixed' ? row.activeCalc.fullCount : ''
      item['半天數'] = row.activeClassDef?.billingMode === 'mixed' ? row.activeCalc.halfCount : ''
    }
    item['請假天數'] = row.activeCalc.absentCount
    if (showFeeCols) {
      if (planMode) {
        item['預收金額'] = row.planCalc.total
      } else {
        item['預收金額'] = row.planCalc.total
        item['目前計費'] = row.actualCalc.total
        item['差額(正補負退)'] = row.diff
      }
    }
    return item
  })

  const ws = XLSX.utils.json_to_sheet(sheetData)
  const widths = [
    { wch: 7 },
    { wch: 10 },
    ...(showSchoolCol ? [{ wch: 10 }] : []),
    ...(includeClass ? [{ wch: 9 }] : []),
    ...(includeMeal ? [{ wch: 9 }] : []),
    ...(showAddonsCol ? [{ wch: 16 }] : []),
    ...days.map(() => ({ wch: 5.5 })),
    { wch: 9 },
    ...(hasMixedClass.value ? [{ wch: 8 }, { wch: 8 }] : []),
    { wch: 9 },
    ...(showFeeCols ? (planMode ? [{ wch: 10 }] : [{ wch: 10 }, { wch: 10 }, { wch: 14 }]) : [])
  ]
  ws['!cols'] = widths
  const wb = XLSX.utils.book_new()
  const modeTag = planMode ? '預先計算' : '實際簽到'
  XLSX.utils.book_append_sheet(wb, ws, `${tabLabel}`.slice(0, 31))
  XLSX.writeFile(wb, `簽到系統_${modeTag}_${monthKey.value}_${tabLabel}.xlsx`)
}

// ── 載入月份資料（含過期回應防呆）──
let loadSeq = 0

async function loadMonth(mk) {
  const seq = ++loadSeq
  loadingMonth.value = true
  dbMissingError.value = false
  try {
    const [cfg, recs] = await Promise.all([
      checkinService.getMonthConfig(mk),
      checkinService.getRecords(mk)
    ])
    if (seq !== loadSeq || mk !== monthKey.value) return
    monthConfig.value = cfg
    recordsMap.value = recs
  } catch (err) {
    if (seq !== loadSeq || mk !== monthKey.value) return
    console.error('[checkin] loadMonth failed:', err)
    monthConfig.value = emptyMonthConfig()
    recordsMap.value = {}
    if (
      String(err?.message || err?.code || '').includes('checkin_') ||
      err?.code === '42P01' ||
      err?.code === 'PGRST205'
    ) {
      dbMissingError.value = true
    } else {
      $q.notify({ message: '載入簽到資料失敗', color: 'negative', icon: 'error' })
    }
  } finally {
    if (seq === loadSeq) loadingMonth.value = false
  }
}

watch(monthKey, loadMonth)

// 在預先計算／實際簽到間切換路由時等待待存完成後重抓最新資料
watch(isPlanMode, async () => {
  await Promise.all([...saveChains.values()].map(p => p.catch(() => {})))
  await loadMonth(monthKey.value)
})

onMounted(async () => {
  try {
    const [active, archived, deleted] = await Promise.all([
      studentService.getAll(),
      studentService.getArchived(),
      studentService.getDeleted()
    ])
    activeStudents.value = active
    inactiveStudents.value = [...archived, ...deleted]
    await loadMonth(monthKey.value)
    if (schoolTabs.value.length) {
      selectedSchool.value = schoolTabs.value[0].value
    }
  } finally {
    loading.value = false
  }
})
</script>

<style scoped>
/* ── 頂部工具列卡片（設計稿 A）── */
.checkin-toolbar {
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
.toolbar-actions {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 8px;
}
.month-pill {
  display: inline-flex;
  align-items: center;
  gap: 2px;
  height: 34px;
  padding: 0 4px;
  border-radius: 8px;
  background-color: #ffffff;
  border: 1px solid #dfe3e8;
}
.month-nav-btn {
  color: #5f6672;
}
.month-label {
  font-size: 14px;
  font-weight: 700;
  min-width: 106px;
  text-align: center;
  color: #26292e;
  letter-spacing: 0.2px;
}
.mode-pill {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  height: 26px;
  padding: 0 10px;
  border-radius: 999px;
  font-size: 12px;
  font-weight: 600;
  user-select: none;
}
.mode-dot {
  width: 7px;
  height: 7px;
  border-radius: 50%;
}
.mode-pill--semester {
  background-color: #eceff3;
  color: #5f6672;
}
.mode-pill--semester .mode-dot {
  background-color: #8c95a3;
}
.mode-pill--vacation {
  background-color: #fff3e0;
  color: #c75b12;
}
.mode-pill--vacation .mode-dot {
  background-color: #ef6c00;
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

@media (max-width: 600px) {
  .checkin-toolbar {
    padding: 8px 10px;
    gap: 8px;
  }
  .toolbar-left,
  .toolbar-actions {
    width: 100%;
  }
  .toolbar-actions {
    justify-content: flex-end;
  }
}

.school-tabs {
  border-bottom: 1px solid #e0e0e0;
}

/* ── 篩選膠囊列 ── */
.checkin-filterbar {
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
  width: 180px;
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
.filter-meta {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 10px;
  font-size: 12px;
  color: #6b7280;
}
.legend-item {
  display: inline-flex;
  align-items: center;
  gap: 4px;
}
.filter-meta-divider {
  width: 1px;
  height: 13px;
  background-color: #dcdfe5;
}
.filter-count {
  font-weight: 600;
  color: #4b525e;
}

@media (max-width: 600px) {
  .filter-search-box {
    width: 100%;
  }
}

.legend-dot {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  width: 16px;
  height: 16px;
  border-radius: 3px;
  border: 1px solid #d0d0d0;
  font-size: 10px;
  font-weight: 700;
}
.legend-present {
  background-color: #e8f5e9;
  border-color: #81c784;
  color: #2e7d32;
}
.legend-half {
  background-color: #e0f7fa;
  border-color: #4dd0e1;
  color: #00838f;
}
.legend-absent {
  background-color: #ffebee;
  border-color: #e57373;
  color: #c62828;
}
.legend-holiday {
  background-color: #efe7e7;
  border-color: #d8c6c6;
}

.checkin-table-wrap {
  width: 100%;
  overflow-x: auto;
  overflow-y: auto;
  max-height: calc(100vh - 260px);
  border: 1px solid #e0e0e0;
  border-radius: 6px;
  background-color: #ffffff;
}

.checkin-table {
  border-collapse: separate;
  border-spacing: 0;
  width: max-content;
  min-width: 100%;
  font-size: 13px;
}

.checkin-table th,
.checkin-table td {
  border-right: 1px solid #e6e6e6;
  border-bottom: 1px solid #e6e6e6;
  padding: 4px 3px;
  box-sizing: border-box;
}

.checkin-table thead th {
  position: sticky;
  top: 0;
  z-index: 3;
  background-color: #f7f8fa;
  color: #424242;
  font-weight: 600;
  height: 62px;
  vertical-align: middle;
}

/* 左側固定欄 */
.col-grade {
  width: 56px;
  min-width: 56px;
  max-width: 56px;
}
.col-name {
  width: 82px;
  min-width: 82px;
  max-width: 82px;
  padding-left: 8px !important;
  padding-right: 6px !important;
}
.col-class {
  width: 80px;
  min-width: 80px;
  max-width: 80px;
}
.col-meal {
  width: 74px;
  min-width: 74px;
  max-width: 74px;
}
.col-addons {
  min-width: 112px;
  max-width: 155px;
  padding: 4px 6px !important;
}

.col-sticky {
  position: sticky;
  z-index: 2;
  background-color: #ffffff;
}
.col-sticky.col-grade { left: 0; }
.col-sticky.col-name  { left: 56px; }

.checkin-table thead th.col-sticky {
  z-index: 5;
  background-color: #f7f8fa;
}

@media (min-width: 768px) {
  .col-sticky-md {
    position: sticky;
    z-index: 2;
    background-color: #ffffff;
  }
  .col-sticky-md.col-class { left: 138px; }
  .col-sticky-md.col-meal { left: 218px; }
  .col-sticky-md.col-meal.meal-no-class { left: 138px; }
  .sticky-edge {
    box-shadow: 2px 0 4px rgba(0, 0, 0, 0.06);
  }
  .checkin-table thead th.col-sticky-md {
    z-index: 5;
    background-color: #f7f8fa;
  }
  .checkin-table tfoot td.col-sticky-md {
    z-index: 5;
    background-color: #f7f8fa;
  }
}

@media (max-width: 767px) {
  .col-grade {
    width: 48px;
    min-width: 48px;
    max-width: 48px;
  }
  .col-name {
    width: 74px;
    min-width: 74px;
    max-width: 74px;
    left: 48px !important;
    box-shadow: 2px 0 4px rgba(0, 0, 0, 0.06);
  }
  .footer-label {
    box-shadow: 2px 0 4px rgba(0, 0, 0, 0.06);
  }
}

.school-sub {
  font-size: 11px;
  color: #888;
  line-height: 1.1;
}

.status-sub {
  font-size: 10px;
  color: #9e9e9e;
  line-height: 1.15;
}

.row-inactive .col-grade,
.row-inactive .col-name {
  opacity: 0.72;
}

.clickable-badge {
  user-select: none;
  transition: filter 0.15s ease;
}
.clickable-badge:hover {
  filter: brightness(0.92);
}

.addon-cell-trigger {
  min-height: 26px;
  display: flex;
  align-items: center;
  justify-content: center;
  border-radius: 4px;
  padding: 2px 4px;
  transition: background-color 0.12s ease;
}
.addon-cell-trigger:hover {
  background-color: rgba(128, 128, 128, 0.1);
}

/* 日期表頭 */
.day-header {
  width: 36px;
  min-width: 36px;
  max-width: 36px;
  text-align: center;
  user-select: none;
  line-height: 1.15;
  position: relative;
  padding: 2px 1px !important;
  transition: background-color 0.15s ease;
}
.day-header-top {
  cursor: pointer;
  padding: 2px 0;
  border-radius: 3px;
}
.day-header-top:hover {
  background-color: rgba(0, 0, 0, 0.06);
}
.day-select-all {
  cursor: pointer;
  display: flex;
  align-items: center;
  justify-content: center;
  margin-top: 2px;
  padding: 2px 0;
  border-radius: 3px;
}
.day-select-all:hover {
  background-color: rgba(46, 125, 50, 0.12);
}
.day-num {
  font-size: 13px;
  font-weight: 700;
}
.day-dow {
  font-size: 11px;
  color: #757575;
}
.day-tag {
  font-size: 9px;
  line-height: 1;
  color: #a65959;
  margin-top: 1px;
}
.day-header.is-holiday {
  background-color: #f4eaea !important;
  color: #9e5b5b;
}
.day-header.is-holiday .day-dow {
  color: #b06e6e;
}
.day-header.is-today {
  background-color: color-mix(in srgb, var(--q-primary) 16%, white) !important;
  color: var(--q-primary);
}
.day-header.is-today .day-dow {
  color: var(--q-primary);
  font-weight: 700;
}
.day-header.is-override::after {
  content: '';
  position: absolute;
  top: 3px;
  right: 3px;
  width: 5px;
  height: 5px;
  border-radius: 50%;
  background-color: #f57c00;
}

/* 日期格子 */
.day-cell {
  width: 36px;
  min-width: 36px;
  max-width: 36px;
  height: 38px;
  text-align: center;
  vertical-align: middle;
  user-select: none;
  transition: background-color 0.12s ease;
}
.day-cell:not(.is-holiday) {
  cursor: pointer;
}
.day-cell.cell-empty {
  background-color: #ffffff;
}
.day-cell.cell-empty.is-today {
  background-color: color-mix(in srgb, var(--q-primary) 6%, white);
}
.day-cell.cell-empty:hover {
  background-color: #f0f4f8;
}
.day-cell.cell-present {
  background-color: #e8f5e9;
}
.day-cell.cell-present:hover {
  background-color: #d7eed9;
}
.day-cell.cell-half {
  background-color: #e0f7fa;
}
.day-cell.cell-half:hover {
  background-color: #c8f0f5;
}
.day-cell.cell-absent {
  background-color: #ffebee;
}
.day-cell.cell-absent:hover {
  background-color: #fcdadd;
}
.day-cell.is-holiday {
  background-color: #f3ecec;
  cursor: not-allowed;
}
.cell-icon-present {
  color: #2e7d32;
}
.cell-text-absent {
  font-size: 12px;
  font-weight: 700;
  color: #c62828;
}
.cell-text-full {
  font-size: 12px;
  font-weight: 700;
  color: #2e7d32;
}
.cell-text-half {
  font-size: 12px;
  font-weight: 700;
  color: #00838f;
}

/* 右側統計欄 */
.col-summary {
  width: 82px;
  min-width: 82px;
  white-space: nowrap;
  padding: 4px 8px !important;
}
.col-fee {
  width: 86px;
  min-width: 86px;
  white-space: nowrap;
  padding: 4px 10px !important;
}
.col-diff {
  width: 86px;
  min-width: 86px;
  white-space: nowrap;
  padding: 4px 6px !important;
}

/* 底部統計列 */
.checkin-table tfoot td {
  position: sticky;
  bottom: 0;
  z-index: 3;
  background-color: #f7f8fa;
  border-top: 2px solid #dcdcdc;
  font-size: 12px;
  height: 34px;
}
.checkin-table tfoot td.col-sticky {
  z-index: 5;
  background-color: #f7f8fa;
}
.footer-label {
  left: 0;
  font-weight: 600;
  color: #616161;
  text-align: center;
}
.footer-count {
  text-align: center;
  font-weight: 600;
  color: #424242;
}
.footer-count.is-holiday {
  background-color: #f1e7e7 !important;
  color: #b08888;
}
.footer-count.is-today {
  background-color: color-mix(in srgb, var(--q-primary) 14%, white) !important;
  color: var(--q-primary);
}

/* ── 月份設定 Dialog 樣式 ── */
.settings-dialog-card {
  width: min(96vw, 660px);
  border-radius: 12px !important;
  overflow: hidden;
}
.settings-dialog-header {
  display: flex;
  align-items: center;
  padding: 12px 16px;
  background-color: #ffffff;
  border-bottom: 1px solid #eaedf2;
}
.settings-month-chip {
  font-size: 12px;
  font-weight: 600;
  padding: 2px 9px;
  border-radius: 999px;
  background-color: #f0f2f5;
  color: #5f6672;
}
.settings-btn-subtle {
  height: 30px;
  min-height: 30px;
  padding: 0 10px;
  border-radius: 7px;
  font-size: 12px;
  font-weight: 500;
  background-color: #f0f2f5;
  color: #3c424d;
}
.settings-btn-subtle:hover {
  background-color: #e4e8ee;
}
.settings-btn-subtle :deep(.q-icon) {
  font-size: 14px;
  margin-right: 4px;
}
.settings-btn-add {
  height: 28px;
  min-height: 28px;
  padding: 0 10px;
  border-radius: 7px;
  font-size: 12px;
  font-weight: 600;
  background-color: color-mix(in srgb, var(--q-primary) 12%, white);
  color: var(--q-primary);
}
.settings-btn-add:hover {
  background-color: color-mix(in srgb, var(--q-primary) 18%, white);
}
.settings-btn-add :deep(.q-icon) {
  font-size: 15px;
  margin-right: 2px;
}
.settings-dialog-body {
  max-height: 70vh;
  overflow-y: auto;
  padding: 14px 16px;
  background-color: #f5f7fa;
  display: flex;
  flex-direction: column;
  gap: 12px;
}
.settings-section {
  background-color: #ffffff;
  border: 1px solid #e6e8ec;
  border-radius: 10px;
  padding: 12px 14px;
}
.settings-section-title {
  font-size: 13px;
  font-weight: 700;
  color: #2c313a;
}
.mode-card-grid {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 10px;
}
@media (max-width: 520px) {
  .mode-card-grid {
    grid-template-columns: 1fr;
  }
}
.mode-select-card {
  padding: 10px 12px;
  border-radius: 9px;
  border: 1.5px solid #e2e5ea;
  background-color: #fafbfc;
  cursor: pointer;
  user-select: none;
  transition: border-color 0.15s ease, background-color 0.15s ease;
}
.mode-select-card:hover {
  border-color: #c5ccd6;
}
.mode-select-card.is-active {
  border-color: var(--q-primary);
  background-color: color-mix(in srgb, var(--q-primary) 7%, white);
}
.mode-select-card.is-active .mode-card-icon {
  color: var(--q-primary);
}
.mode-card-icon {
  color: #6b7280;
}
.threshold-inline-bar {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  padding: 6px 10px;
  border-radius: 8px;
  background-color: #f8f9fb;
  border: 1px solid #ebedf0;
}
.threshold-num-input {
  width: 62px;
}
.settings-item-box {
  padding: 10px;
  border-radius: 8px;
  background-color: #fafbfc;
  border: 1px solid #e8eaee;
}
.swatch-btn {
  width: 24px !important;
  height: 24px !important;
  min-width: 24px !important;
  min-height: 24px !important;
  padding: 0 !important;
}
.addon-mode-btn {
  height: 36px;
  min-height: 36px;
  padding: 0 9px;
  border-radius: 7px;
  font-size: 12px;
  font-weight: 600;
  background-color: #f0f2f5;
  color: #5f6672;
}
.addon-mode-btn.is-multi {
  background-color: #fff3e0;
  color: #e65100;
}
.addon-mode-btn :deep(.q-icon) {
  font-size: 15px;
  margin-right: 3px;
}
.settings-dialog-footer {
  padding: 10px 16px;
  gap: 8px;
  background-color: #ffffff;
  border-top: 1px solid #eaedf2;
}
</style>

<style>
/* 暗黑模式覆寫（配合 app.scss 色階） */
body.body--dark .checkin-toolbar {
  background-color: #242526;
  border-color: #3a3b3c;
}
body.body--dark .month-pill {
  background-color: #1c1d1e;
  border-color: #3a3b3c;
}
body.body--dark .month-nav-btn {
  color: #b0b3b8;
}
body.body--dark .month-label {
  color: #e4e6eb;
}
body.body--dark .mode-pill--semester {
  background-color: #303132;
  color: #b0b3b8;
}
body.body--dark .mode-pill--semester .mode-dot {
  background-color: #8a8d91;
}
body.body--dark .mode-pill--vacation {
  background-color: #3b2d1f;
  color: #f5b062;
}
body.body--dark .mode-pill--vacation .mode-dot {
  background-color: #f5b062;
}
body.body--dark .toolbar-btn-secondary {
  background-color: #333538;
  color: #e4e6eb;
}
body.body--dark .toolbar-btn-secondary:hover {
  background-color: #3e4044;
}

body.body--dark .school-tabs {
  border-bottom-color: #3a3b3c;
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
body.body--dark .filter-clear-icon:hover {
  color: #e4e6eb;
  background-color: rgba(255, 255, 255, 0.08);
}
body.body--dark .filter-pill {
  background-color: #2a2b2d;
  border-color: #3a3b3c;
  color: #c8ccd2;
}
body.body--dark .filter-pill:hover {
  background-color: #333538;
  border-color: #4a4c50;
}
body.body--dark .filter-pill.is-active {
  background-color: color-mix(in srgb, var(--q-primary) 18%, #242526);
  border-color: color-mix(in srgb, var(--q-primary) 55%, #3a3b3c);
  color: var(--q-primary);
}
body.body--dark .filter-reset-btn {
  color: #9a9da1;
}
body.body--dark .filter-reset-btn:hover {
  background-color: rgba(255, 255, 255, 0.06);
}
body.body--dark .filter-meta {
  color: #9a9da1;
}
body.body--dark .filter-meta-divider {
  background-color: #3e4042;
}
body.body--dark .filter-count {
  color: #d0d2d6;
}
body.body--dark .legend-dot {
  border-color: #4a4b4d;
}
body.body--dark .legend-present {
  background-color: #263826;
  border-color: #4a7a4a;
  color: #8bc48b;
}
body.body--dark .legend-half {
  background-color: #1a3038;
  border-color: #2a7a8a;
  color: #4dd0e1;
}
body.body--dark .legend-absent {
  background-color: #3b2626;
  border-color: #7a3b3b;
  color: #e08080;
}
body.body--dark .legend-holiday {
  background-color: #342929;
  border-color: #543e3e;
}

body.body--dark .checkin-table-wrap {
  border-color: #3a3b3c;
  background-color: #242526;
}
body.body--dark .checkin-table th,
body.body--dark .checkin-table td {
  border-right-color: #3a3b3c;
  border-bottom-color: #3a3b3c;
}
body.body--dark .checkin-table thead th,
body.body--dark .checkin-table thead th.col-sticky,
body.body--dark .checkin-table thead th.col-sticky-md {
  background-color: #2c2d2e;
  color: #e4e6eb;
}
body.body--dark .checkin-table .col-sticky,
body.body--dark .checkin-table .col-sticky-md {
  background-color: #242526;
}
body.body--dark .checkin-table .day-header-top:hover {
  background-color: rgba(255, 255, 255, 0.08);
}
body.body--dark .checkin-table .day-select-all:hover {
  background-color: rgba(139, 196, 139, 0.18);
}
body.body--dark .checkin-table .day-dow {
  color: #9a9da1;
}
body.body--dark .checkin-table .day-tag {
  color: #d48a8a;
}
body.body--dark .checkin-table .day-header.is-holiday {
  background-color: #382a2a !important;
  color: #d99b9b;
}
body.body--dark .checkin-table .day-header.is-holiday .day-dow {
  color: #c48484;
}
body.body--dark .checkin-table .day-header.is-today {
  background-color: color-mix(in srgb, var(--q-primary) 26%, #242526) !important;
  color: var(--q-primary);
}
body.body--dark .checkin-table .day-cell.cell-empty {
  background-color: #242526;
}
body.body--dark .checkin-table .day-cell.cell-empty.is-today {
  background-color: color-mix(in srgb, var(--q-primary) 12%, #242526);
}
body.body--dark .checkin-table .day-cell.cell-empty:hover {
  background-color: #323436;
}
body.body--dark .checkin-table .day-cell.cell-present {
  background-color: #263826;
}
body.body--dark .checkin-table .day-cell.cell-present:hover {
  background-color: #2f462f;
}
body.body--dark .checkin-table .day-cell.cell-half {
  background-color: #1a3038;
}
body.body--dark .checkin-table .day-cell.cell-half:hover {
  background-color: #21404a;
}
body.body--dark .checkin-table .day-cell.cell-absent {
  background-color: #3b2626;
}
body.body--dark .checkin-table .day-cell.cell-absent:hover {
  background-color: #4a2e2e;
}
body.body--dark .checkin-table .day-cell.is-holiday {
  background-color: #2f2525;
}
body.body--dark .checkin-table .cell-icon-present,
body.body--dark .checkin-table .cell-text-full {
  color: #8bc48b;
}
body.body--dark .checkin-table .cell-text-half {
  color: #4dd0e1;
}
body.body--dark .checkin-table .cell-text-absent {
  color: #e57373;
}
body.body--dark .checkin-table tfoot td,
body.body--dark .checkin-table tfoot td.col-sticky,
body.body--dark .checkin-table tfoot td.col-sticky-md {
  background-color: #2c2d2e;
  border-top-color: #4a4b4d;
  color: #e4e6eb;
}
body.body--dark .checkin-table .footer-label {
  color: #b0b3b8;
}
body.body--dark .checkin-table .footer-count.is-holiday {
  background-color: #382a2a !important;
  color: #a87b7b;
}
body.body--dark .checkin-table .footer-count.is-today {
  background-color: color-mix(in srgb, var(--q-primary) 22%, #242526) !important;
  color: var(--q-primary);
}

/* 月份設定 Dialog 暗黑模式 */
body.body--dark .settings-dialog-header,
body.body--dark .settings-dialog-footer {
  background-color: #242526;
  border-color: #3a3b3c;
}
body.body--dark .settings-month-chip {
  background-color: #333538;
  color: #b0b3b8;
}
body.body--dark .settings-btn-subtle {
  background-color: #333538;
  color: #e4e6eb;
}
body.body--dark .settings-btn-subtle:hover {
  background-color: #3e4044;
}
body.body--dark .settings-btn-add {
  background-color: color-mix(in srgb, var(--q-primary) 20%, #242526);
  color: var(--q-primary);
}
body.body--dark .settings-dialog-body {
  background-color: #18191a;
}
body.body--dark .settings-section {
  background-color: #242526;
  border-color: #3a3b3c;
}
body.body--dark .settings-section-title {
  color: #e4e6eb;
}
body.body--dark .mode-select-card {
  background-color: #2b2c2e;
  border-color: #3e4042;
}
body.body--dark .mode-select-card:hover {
  border-color: #55585c;
}
body.body--dark .mode-select-card.is-active {
  border-color: var(--q-primary);
  background-color: color-mix(in srgb, var(--q-primary) 16%, #242526);
}
body.body--dark .threshold-inline-bar,
body.body--dark .settings-item-box {
  background-color: #2b2c2e;
  border-color: #3a3b3c;
}
body.body--dark .addon-mode-btn {
  background-color: #333538;
  color: #b0b3b8;
}
body.body--dark .addon-mode-btn.is-multi {
  background-color: #3b2d1f;
  color: #f5b062;
}
</style>
