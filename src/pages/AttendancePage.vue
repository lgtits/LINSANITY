<template>
  <q-page padding>
    <q-inner-loading :showing="loading" label="載入中..." />

    <!-- 月份導航 -->
    <div class="row items-center q-mb-md no-wrap">
      <q-btn flat round dense icon="chevron_left" @click="prevMonth" />
      <div class="text-subtitle1 text-weight-bold text-primary q-px-sm" style="min-width: 110px; text-align: center">
        {{ selectedYear }}年 {{ String(selectedMonth).padStart(2,'0') }}月
      </div>
      <q-btn flat round dense icon="chevron_right" @click="nextMonth" />
      <q-space />
      <q-btn v-if="enrollment !== null" flat dense icon="move_down" color="indigo"
        label="帶入請假記錄" style="font-size: 13px" @click="openImportFromTuition" />
      <span class="text-body2 text-grey-6 q-ml-sm">{{ filteredRows.length }} 位學生</span>
    </div>

    <!-- ══════ 帶入請假記錄 確認 Dialog ══════ -->
    <q-dialog v-model="showImportDialog">
      <q-card style="width: min(95vw, 480px)">
        <q-card-section class="row items-center q-pb-none">
          <div class="text-h6">帶入請假記錄</div>
          <q-space />
          <q-btn icon="close" flat round dense v-close-popup />
        </q-card-section>

        <q-card-section>
          <div class="text-body2 text-grey-7 q-mb-sm">
            以下 {{ importDiffs.length }} 位學生，將把費率計算頁預先登記的請假日，補進簽到記錄尚未標記的日期：
          </div>
          <q-list dense bordered separator class="rounded-borders">
            <q-item v-for="d in importDiffs" :key="d.studentId">
              <q-item-section>
                <div class="text-body2 text-weight-bold">{{ d.name }}</div>
                <div class="text-caption text-grey-6">
                  新增請假日：{{ d.days.map(day => `${day}日`).join('、') }}
                </div>
              </q-item-section>
            </q-item>
          </q-list>
          <div class="text-caption text-grey-6 q-mt-sm">
            <q-icon name="info" size="14px" class="q-mr-xs" />只會補上簽到記錄目前空白（尚未標記）的日期；已經有簽到記錄的日期（無論出席或請假）不會被覆蓋，出席日也不會帶入。
          </div>
        </q-card-section>

        <q-card-actions align="right" class="q-px-md q-pb-md">
          <q-btn flat label="取消" v-close-popup />
          <q-btn color="primary" icon="move_down" label="確認帶入" :loading="importing" @click="confirmImportFromTuition" />
        </q-card-actions>
      </q-card>
    </q-dialog>

    <!-- 篩選 -->
    <div class="row q-col-gutter-sm q-mb-md items-center">
      <div class="col-12 col-sm-auto">
        <q-checkbox v-model="hideNoClass" label="只顯示上課學生" dense />
      </div>
      <div class="col-12 col-sm">
        <q-input v-model="search" placeholder="搜尋姓名..." outlined dense clearable>
          <template #prepend><q-icon name="search" /></template>
        </q-input>
      </div>
      <div class="col-12 col-sm-auto row items-center no-wrap q-gutter-xs">
        <q-select v-model="selectedGrade" :options="gradeOptions" label="年級"
          outlined dense emit-value map-options clearable style="min-width: 110px" />
        <q-select v-model="selectedClassType" :options="classTypeFilterOptions" label="班別"
          outlined dense emit-value map-options style="min-width: 100px" />
      </div>
    </div>

    <!-- 尚未設定費率的警告 -->
    <q-banner v-if="!loading && !rates" class="bg-warning-hint q-mb-md rounded-borders">
      <template #avatar><q-icon name="warning" color="orange-7" /></template>
      <div class="text-body2">
        <span class="text-weight-bold">{{ selectedYear }}年{{ String(selectedMonth).padStart(2,'0') }}月 尚未設定費率</span>，
        預收與目前計費無法計算，請先前往費率管理設定。
      </div>
      <template #action>
        <q-btn flat color="orange-9" label="前往費率管理" icon="tune"
          @click="$router.push('/tuition/rates')" />
      </template>
    </q-banner>

    <!-- 尚未建立名單 -->
    <q-card v-if="!loading && enrollment === null && !loadingMonth"
      flat bordered class="q-mb-md bg-info-hint">
      <q-card-section class="row items-center">
        <div class="col">
          <div class="text-subtitle2 text-weight-bold text-primary">
            {{ selectedYear }}年{{ String(selectedMonth).padStart(2,'0') }}月 尚未建立學生名單
          </div>
          <div class="text-body2 text-grey-7 q-mt-xs">
            請先至「費率計算」頁載入學生名單
          </div>
        </div>
        <q-btn outline color="primary" icon="calculate" label="前往費率計算"
          @click="$router.push('/tuition')" />
      </q-card-section>
    </q-card>

    <!-- ══════ 手機：卡片 ══════ -->
    <template v-if="$q.screen.lt.md && enrollment !== null">
      <q-card v-for="row in filteredRows" :key="row.studentId" class="q-mb-sm" flat bordered>
        <q-expansion-item expand-separator>
          <template #header>
            <q-item-section>
              <div class="row items-center no-wrap">
                <span class="text-subtitle1 text-weight-bold">{{ row.student.name }}</span>
                <span class="text-body2 text-grey-6 q-ml-xs">{{ row.student.grade }}年級</span>
              </div>
              <div class="row items-center q-gutter-xs q-mt-xs">
                <q-badge
                  :color="row.settings.classType === 'full' ? 'deep-purple' : row.settings.classType === 'half' ? 'teal' : row.settings.classType === 'mixed' ? 'orange-8' : 'grey-6'"
                  :label="row.settings.classType === 'full' ? '全天班' : row.settings.classType === 'half' ? '半天班' : row.settings.classType === 'mixed' ? '混合班' : '不上課'" />
                <template v-if="row.settings.classType === 'mixed'">
                  <q-badge outline color="positive" :label="`全天 ${row.fullDays}天`" />
                  <q-badge outline color="teal" :label="`半天 ${row.halfDays}天`" />
                </template>
                <template v-else-if="row.settings.classType !== 'none'">
                  <q-badge :color="row.settings.withMeal ? 'orange-7' : 'grey-6'"
                    :label="row.settings.withMeal ? '含用餐' : '不含用餐'" />
                  <q-badge outline color="positive" :label="`出席 ${row.attendDays}天`" />
                  <q-badge outline color="grey-6" :label="`請假 ${row.absentDays}天`" />
                </template>
              </div>
            </q-item-section>
            <q-item-section side v-if="row.settings.classType !== 'none' || row.enrolledActivities.length" class="text-right">
              <div class="text-caption text-grey-5">預收 {{ row.prepaidFee !== null ? `$${fmtNum(row.prepaidFee)}` : 'N/A' }}</div>
              <div class="text-subtitle1 text-weight-bold" :class="row.currentFee !== null ? 'text-primary' : 'text-grey-5'">
                {{ row.currentFee !== null ? `$${fmtNum(row.currentFee)}` : 'N/A' }}
              </div>
              <div v-if="row.settings.classType === 'none' && row.enrolledActivities.length" class="text-caption text-amber-9">僅活動費</div>
              <div v-if="row.prepaidFee !== null && row.currentFee !== null && row.currentFee < row.prepaidFee"
                class="text-caption text-negative text-weight-bold">退 ${{ fmtNum(row.prepaidFee - row.currentFee) }}</div>
              <div v-if="row.prepaidFee !== null && row.currentFee !== null && row.currentFee > row.prepaidFee"
                class="text-caption text-positive text-weight-bold">補 ${{ fmtNum(row.currentFee - row.prepaidFee) }}</div>
            </q-item-section>
          </template>

          <div v-if="row.settings.classType !== 'none' || row.enrolledActivities.length" class="q-pa-md bg-subtle">
            <template v-if="row.settings.classType !== 'none'">
              <div class="text-caption text-grey-6 text-center q-mb-sm">
                <template v-if="row.settings.classType === 'mixed'">
                  點擊切換：全天(綠) ➔ 半天(青) ➔ 請假(紅) ➔ 非上課日(灰)
                </template>
                <template v-else>
                  點擊日期切換：出席(綠) ➔ 請假(紅) ➔ 未到(灰)
                </template>
              </div>
              <div class="calendar-grid">
                <div v-for="h in ['日','一','二','三','四','五','六']" :key="h" class="calendar-header-cell">{{ h }}</div>
                <div
                  v-for="(cell, idx) in monthDays"
                  :key="idx"
                  class="calendar-day-cell"
                  :class="getDayClass(row.studentId, cell)"
                  @click="!cell.empty && toggleDay(row.studentId, cell.day)"
                >
                  <div v-if="!cell.empty" class="day-number">{{ cell.day }}</div>
                  <div v-if="!cell.empty" class="day-status-icon">
                    <q-icon :name="getDayIcon(row.studentId, cell.day)" size="12px" />
                  </div>
                </div>
              </div>
              <div class="row q-gutter-md justify-center q-mt-md text-caption text-grey-7">
                <template v-if="row.settings.classType === 'mixed'">
                  <span class="flex items-center"><q-icon name="check_circle" color="positive" class="q-mr-xs"/>全天</span>
                  <span class="flex items-center"><q-icon name="contrast" color="teal" class="q-mr-xs"/>半天</span>
                  <span class="flex items-center"><q-icon name="cancel" color="negative" class="q-mr-xs"/>請假</span>
                  <span class="flex items-center"><q-icon name="do_not_disturb_on" color="grey-5" class="q-mr-xs"/>非上課</span>
                </template>
                <template v-else>
                  <span class="flex items-center"><q-icon name="check_circle" color="positive" class="q-mr-xs"/>出席</span>
                  <span class="flex items-center"><q-icon name="cancel" color="negative" class="q-mr-xs"/>請假</span>
                  <span class="flex items-center"><q-icon name="do_not_disturb_on" color="grey-5" class="q-mr-xs"/>未到</span>
                </template>
              </div>
            </template>

            <!-- 附加活動出席（手機版） -->
            <div v-if="row.displayActivities.length" :class="row.settings.classType !== 'none' ? 'q-mt-md' : ''">
              <div class="text-body2 text-grey-7 text-weight-bold q-mb-xs">
                <q-icon name="local_activity" size="14px" class="q-mr-xs" />附加活動出席
              </div>
              <q-card flat bordered class="q-pa-sm">
                <div class="text-caption text-grey-6 q-mb-xs">勾選實際有參加的活動</div>
                <div v-for="item in row.displayActivities" :key="item.id" class="q-py-xs">
                  <div class="row items-center no-wrap">
                    <q-checkbox
                      :model-value="getSelectedIds(row.attendedActivities).includes(item.id)"
                      @update:model-value="v => toggleAttendanceActivity(row.studentId, item.id, v)"
                      color="amber-9" dense class="q-mr-xs"
                    />
                    <span class="text-body2">{{ getActivityName(item.id) }}</span>
                    <span class="text-body2 text-grey-6 q-ml-xs">${{ fmtNum(getActivityAmount(item.id)) }}{{ isMultiPerson(item.id) ? '/人' : '' }}</span>
                    <q-space />
                    <q-input v-if="isMultiPerson(item.id) && getSelectedIds(row.attendedActivities).includes(item.id)"
                      :model-value="(row.attendedActivities || []).find(i => i.id === item.id)?.qty || 1"
                      @update:model-value="v => updateAttendanceActivityQty(row.studentId, item.id, Number(v))"
                      type="number" dense outlined input-class="text-center" suffix="人"
                      style="width: 80px; font-size: 13px" :min="1"
                    />
                  </div>
                </div>
                <q-separator class="q-my-xs" />
                <div class="row items-center justify-between">
                  <span class="text-caption text-grey-6">活動費小計</span>
                  <span class="text-body2 text-weight-bold text-amber-9">${{ fmtNum(calcExtraFee(row.attendedActivities)) }}</span>
                </div>
                <div v-if="calcExtraFee(row.enrolledActivities) > calcExtraFee(row.attendedActivities)"
                  class="row items-center justify-between q-mt-xs">
                  <span class="text-caption text-negative">活動退費</span>
                  <span class="text-body2 text-weight-bold text-negative">
                    -${{ fmtNum(calcExtraFee(row.enrolledActivities) - calcExtraFee(row.attendedActivities)) }}
                  </span>
                </div>
                <div v-else-if="calcExtraFee(row.enrolledActivities) < calcExtraFee(row.attendedActivities)"
                  class="row items-center justify-between q-mt-xs">
                  <span class="text-caption text-positive">活動補收</span>
                  <span class="text-body2 text-weight-bold text-positive">
                    +${{ fmtNum(calcExtraFee(row.attendedActivities) - calcExtraFee(row.enrolledActivities)) }}
                  </span>
                </div>
              </q-card>
            </div>

            <!-- 計費明細（手機版）：拆解目前計費怎麼算出來的 -->
            <div v-if="hasRates && row.currentFee !== null" class="q-mt-md">
              <div class="text-body2 text-grey-7 text-weight-bold q-mb-xs">
                <q-icon name="receipt_long" size="14px" class="q-mr-xs" />計費明細
              </div>
              <q-card flat bordered>
                <q-list dense separator>
                  <q-item v-if="row.settings.classType !== 'none'">
                    <q-item-section>
                      <div class="text-body2 text-grey-7">學費</div>
                      <div class="text-caption text-grey-5">
                        <template v-if="row.settings.classType === 'mixed'">
                          全天 {{ row.fullDays }}×${{ fmtNum(rates.mixedFullDaily || 0) }} + 半天 {{ row.halfDays }}×${{ fmtNum(rates.mixedHalfDaily || 0) }}
                        </template>
                        <template v-else-if="row.absentDays <= rates.absentThreshold">
                          月費制（請假 {{ row.absentDays }} ≤ {{ rates.absentThreshold }} 天）
                        </template>
                        <template v-else>
                          按日計費 出席 {{ row.attendDays }} 天 × ${{ fmtNum(dailyRate(row.settings)) }}/天（請假 {{ row.absentDays }} > {{ rates.absentThreshold }} 天）
                        </template>
                      </div>
                    </q-item-section>
                    <q-item-section side class="text-body2 text-weight-bold">${{ fmtNum(row.baseFee || 0) }}</q-item-section>
                  </q-item>
                  <q-item v-for="item in row.attendedActivities" :key="item.id">
                    <q-item-section class="text-body2 text-amber-9">
                      {{ getActivityName(item.id) }}
                      <span v-if="isMultiPerson(item.id)" class="text-caption text-grey-6">× {{ item.qty || 1 }}人</span>
                    </q-item-section>
                    <q-item-section side class="text-body2 text-weight-bold text-amber-9">
                      +${{ fmtNum(getActivityAmount(item.id) * (isMultiPerson(item.id) ? (item.qty || 1) : 1)) }}
                    </q-item-section>
                  </q-item>
                  <q-separator />
                  <q-item class="bg-info-hint">
                    <q-item-section class="text-subtitle2 text-weight-bold">目前計費</q-item-section>
                    <q-item-section side>
                      <span class="text-subtitle1 text-primary text-weight-bold">${{ fmtNum(row.currentFee) }}</span>
                    </q-item-section>
                  </q-item>
                  <q-item v-if="row.prepaidFee !== null && row.currentFee !== row.prepaidFee">
                    <q-item-section class="text-caption text-grey-6">預收 ${{ fmtNum(row.prepaidFee) }}，差額</q-item-section>
                    <q-item-section side>
                      <span class="text-caption text-weight-bold" :class="row.currentFee > row.prepaidFee ? 'text-positive' : 'text-negative'">
                        {{ row.currentFee > row.prepaidFee ? `補收 $${fmtNum(row.currentFee - row.prepaidFee)}` : `退費 $${fmtNum(row.prepaidFee - row.currentFee)}` }}
                      </span>
                    </q-item-section>
                  </q-item>
                </q-list>
              </q-card>
            </div>
          </div>
          <div v-else class="q-pa-md text-grey-6 text-body2 text-center">此月份不上課</div>
        </q-expansion-item>
      </q-card>

      <div v-if="!filteredRows.length && enrollment !== null" class="text-center text-grey q-pa-xl">
        <q-icon name="people_outline" size="56px" class="q-mb-sm" /><br>沒有符合的學生
      </div>
    </template>

    <!-- ══════ 桌機：表格 ══════ -->
    <template v-else-if="enrollment !== null">
      <q-table
        :rows="filteredRows"
        :columns="columns"
        row-key="studentId"
        flat bordered
        :rows-per-page-options="[20, 50, 0]" rows-per-page-label="每頁筆數"
        class="q-mb-md"
      >
        <template #body="props">
          <q-tr :props="props" class="cursor-pointer" @click="props.expand = !props.expand">
            <q-td key="grade" :props="props">{{ props.row.student.grade }}年級</q-td>
            <q-td key="name" :props="props">
              <span class="text-weight-bold text-grey-9">{{ props.row.student.name }}</span>
            </q-td>
            <q-td key="classType" :props="props" class="text-center">
              <q-badge
                :color="props.row.settings.classType === 'full' ? 'deep-purple' : props.row.settings.classType === 'half' ? 'teal' : props.row.settings.classType === 'mixed' ? 'orange-8' : 'grey-6'"
                :label="props.row.settings.classType === 'full' ? '全天班' : props.row.settings.classType === 'half' ? '半天班' : props.row.settings.classType === 'mixed' ? '混合班' : '不上課'" />
            </q-td>
            <q-td key="withMeal" :props="props" class="text-center">
              <span v-if="props.row.settings.classType === 'none' || props.row.settings.classType === 'mixed'" class="text-grey-5">—</span>
              <q-badge v-else
                :color="props.row.settings.withMeal ? 'orange-7' : 'grey-6'"
                :label="props.row.settings.withMeal ? '含用餐' : '不含用餐'" />
            </q-td>
            <q-td key="attendance" :props="props" class="text-center">
              <template v-if="props.row.settings.classType === 'mixed'">
                <span class="text-positive text-weight-bold">全{{ props.row.fullDays }}</span>
                <span class="text-grey-4"> / </span>
                <span class="text-teal text-weight-bold">半{{ props.row.halfDays }}</span>
                <span class="text-caption text-grey-5"> 天</span>
              </template>
              <template v-else-if="props.row.settings.classType !== 'none'">
                <span class="text-positive text-weight-bold">{{ props.row.attendDays }}</span>
                <span class="text-grey-4"> / </span>
                <span class="text-grey-6">{{ props.row.absentDays }}</span>
                <span class="text-caption text-grey-5"> 天</span>
              </template>
              <span v-else class="text-grey-5">—</span>
            </q-td>
            <q-td key="prepaidFee" :props="props" class="text-right text-grey-7">
              <span v-if="props.row.settings.classType !== 'none' || props.row.enrolledActivities.length">
                {{ props.row.prepaidFee !== null ? `$${fmtNum(props.row.prepaidFee)}` : 'N/A' }}
              </span>
              <span v-else class="text-grey-5">—</span>
            </q-td>
            <q-td key="currentFee" :props="props" class="text-right text-weight-bold">
              <template v-if="props.row.settings.classType !== 'none' || props.row.enrolledActivities.length">
                <span :class="props.row.currentFee !== null ? 'text-primary' : 'text-grey-5'">
                  {{ props.row.currentFee !== null ? `$${fmtNum(props.row.currentFee)}` : 'N/A' }}
                </span>
                <q-badge v-if="props.row.prepaidFee !== null && props.row.currentFee !== null && props.row.currentFee < props.row.prepaidFee"
                  color="negative" class="q-ml-xs" :label="`退 $${fmtNum(props.row.prepaidFee - props.row.currentFee)}`" />
                <q-badge v-if="props.row.prepaidFee !== null && props.row.currentFee !== null && props.row.currentFee > props.row.prepaidFee"
                  color="positive" class="q-ml-xs" :label="`補 $${fmtNum(props.row.currentFee - props.row.prepaidFee)}`" />
              </template>
              <span v-else class="text-grey-5">—</span>
            </q-td>
            <q-td key="expandBtn" :props="props" class="text-center">
              <q-btn flat round dense :icon="props.expand ? 'keyboard_arrow_up' : 'keyboard_arrow_down'" size="sm" />
            </q-td>
          </q-tr>

          <!-- 展開：日曆 + 附加活動 -->
          <q-tr v-show="props.expand" :props="props">
            <q-td colspan="100%" class="bg-subtle q-pa-md">
              <template v-if="props.row.settings.classType !== 'none' || props.row.enrolledActivities.length">
                <div class="row q-col-gutter-md">
                  <div v-if="props.row.settings.classType !== 'none'"
                    :class="props.row.enrolledActivities.length ? 'col-12 col-md-8' : 'col-12'">
                    <div class="text-body2 text-grey-7 text-weight-bold q-mb-sm">
                      <q-icon name="calendar_month" size="14px" class="q-mr-xs" />簽到日曆
                    </div>
                    <q-card flat bordered class="q-pa-md">
                      <div class="attendance-calendar-container full-width">
                        <div class="text-caption text-grey-6 text-center q-mb-md">
                          <template v-if="props.row.settings.classType === 'mixed'">
                            點擊切換：全天(綠) ➔ 半天(青) ➔ 請假(紅) ➔ 非上課日(灰)
                          </template>
                          <template v-else>
                            點擊日期切換狀態：出席 (綠) ➔ 請假 (紅) ➔ 未到 (灰)
                          </template>
                        </div>
                        <div class="calendar-grid">
                          <div v-for="h in ['日','一','二','三','四','五','六']" :key="h" class="calendar-header-cell">{{ h }}</div>
                          <div
                            v-for="(cell, idx) in monthDays"
                            :key="idx"
                            class="calendar-day-cell"
                            :class="getDayClass(props.row.studentId, cell)"
                            @click="!cell.empty && toggleDay(props.row.studentId, cell.day)"
                          >
                            <div v-if="!cell.empty" class="day-number">{{ cell.day }}</div>
                            <div v-if="!cell.empty" class="day-status-icon">
                              <q-icon :name="getDayIcon(props.row.studentId, cell.day)" size="11px" />
                            </div>
                          </div>
                        </div>
                        <div class="row q-gutter-md justify-center q-mt-md text-caption text-grey-7">
                          <template v-if="props.row.settings.classType === 'mixed'">
                            <span class="flex items-center"><q-icon name="check_circle" color="positive" class="q-mr-xs"/>全天</span>
                            <span class="flex items-center"><q-icon name="contrast" color="teal" class="q-mr-xs"/>半天</span>
                            <span class="flex items-center"><q-icon name="cancel" color="negative" class="q-mr-xs"/>請假</span>
                            <span class="flex items-center"><q-icon name="do_not_disturb_on" color="grey-5" class="q-mr-xs"/>非上課日</span>
                          </template>
                          <template v-else>
                            <span class="flex items-center"><q-icon name="check_circle" color="positive" class="q-mr-xs"/>出席</span>
                            <span class="flex items-center"><q-icon name="cancel" color="negative" class="q-mr-xs"/>請假</span>
                            <span class="flex items-center"><q-icon name="do_not_disturb_on" color="grey-5" class="q-mr-xs"/>未到</span>
                          </template>
                        </div>
                      </div>
                    </q-card>
                  </div>

                  <!-- 附加活動出席 -->
                  <div v-if="props.row.displayActivities.length"
                    :class="props.row.settings.classType !== 'none' ? 'col-12 col-md-4' : 'col-12'">
                    <div class="text-body2 text-grey-7 text-weight-bold q-mb-sm">
                      <q-icon name="local_activity" size="14px" class="q-mr-xs" />附加活動出席
                    </div>
                    <q-card flat bordered class="q-pa-md">
                      <div class="text-caption text-grey-6 q-mb-sm">勾選實際有參加的活動</div>
                      <div v-for="item in props.row.displayActivities" :key="item.id" class="q-py-xs">
                        <div class="row items-center no-wrap">
                          <q-checkbox
                            :model-value="getSelectedIds(props.row.attendedActivities).includes(item.id)"
                            @update:model-value="v => toggleAttendanceActivity(props.row.studentId, item.id, v)"
                            color="amber-9" dense class="q-mr-xs"
                          />
                          <span class="text-body2">{{ getActivityName(item.id) }}</span>
                          <span class="text-body2 text-grey-6 q-ml-xs">${{ fmtNum(getActivityAmount(item.id)) }}{{ isMultiPerson(item.id) ? '/人' : '' }}</span>
                          <q-space />
                          <q-input v-if="isMultiPerson(item.id) && getSelectedIds(props.row.attendedActivities).includes(item.id)"
                            :model-value="(props.row.attendedActivities || []).find(i => i.id === item.id)?.qty || 1"
                            @update:model-value="v => updateAttendanceActivityQty(props.row.studentId, item.id, Number(v))"
                            type="number" dense outlined input-class="text-center" suffix="人"
                            style="width: 80px; font-size: 13px" :min="1"
                          />
                        </div>
                      </div>
                      <q-separator class="q-my-sm" />
                      <div class="row items-center justify-between">
                        <span class="text-caption text-grey-6">活動費小計</span>
                        <span class="text-body2 text-weight-bold text-amber-9">
                          ${{ fmtNum(calcExtraFee(props.row.attendedActivities)) }}
                        </span>
                      </div>
                      <div v-if="calcExtraFee(props.row.enrolledActivities) > calcExtraFee(props.row.attendedActivities)"
                        class="row items-center justify-between q-mt-xs">
                        <span class="text-caption text-negative">活動退費</span>
                        <span class="text-body2 text-weight-bold text-negative">
                          -${{ fmtNum(calcExtraFee(props.row.enrolledActivities) - calcExtraFee(props.row.attendedActivities)) }}
                        </span>
                      </div>
                      <div v-else-if="calcExtraFee(props.row.enrolledActivities) < calcExtraFee(props.row.attendedActivities)"
                        class="row items-center justify-between q-mt-xs">
                        <span class="text-caption text-positive">活動補收</span>
                        <span class="text-body2 text-weight-bold text-positive">
                          +${{ fmtNum(calcExtraFee(props.row.attendedActivities) - calcExtraFee(props.row.enrolledActivities)) }}
                        </span>
                      </div>
                    </q-card>
                  </div>
                </div>

                <!-- 計費明細（桌機版）：拆解目前計費怎麼算出來的 -->
                <div v-if="hasRates && props.row.currentFee !== null" class="q-mt-md">
                  <div class="text-body2 text-grey-7 text-weight-bold q-mb-sm">
                    <q-icon name="receipt_long" size="14px" class="q-mr-xs" />計費明細
                  </div>
                  <q-card flat bordered>
                    <q-list dense separator>
                      <q-item v-if="props.row.settings.classType !== 'none'">
                        <q-item-section>
                          <div class="text-body2 text-grey-7">學費</div>
                          <div class="text-caption text-grey-5">
                            <template v-if="props.row.settings.classType === 'mixed'">
                              全天 {{ props.row.fullDays }}×${{ fmtNum(rates.mixedFullDaily || 0) }} + 半天 {{ props.row.halfDays }}×${{ fmtNum(rates.mixedHalfDaily || 0) }}
                            </template>
                            <template v-else-if="props.row.absentDays <= rates.absentThreshold">
                              月費制（請假 {{ props.row.absentDays }} ≤ {{ rates.absentThreshold }} 天）
                            </template>
                            <template v-else>
                              按日計費 出席 {{ props.row.attendDays }} 天 × ${{ fmtNum(dailyRate(props.row.settings)) }}/天（請假 {{ props.row.absentDays }} > {{ rates.absentThreshold }} 天）
                            </template>
                          </div>
                        </q-item-section>
                        <q-item-section side class="text-body2 text-weight-bold">${{ fmtNum(props.row.baseFee || 0) }}</q-item-section>
                      </q-item>
                      <q-item v-for="item in props.row.attendedActivities" :key="item.id">
                        <q-item-section class="text-body2 text-amber-9">
                          {{ getActivityName(item.id) }}
                          <span v-if="isMultiPerson(item.id)" class="text-caption text-grey-6">× {{ item.qty || 1 }}人</span>
                        </q-item-section>
                        <q-item-section side class="text-body2 text-weight-bold text-amber-9">
                          +${{ fmtNum(getActivityAmount(item.id) * (isMultiPerson(item.id) ? (item.qty || 1) : 1)) }}
                        </q-item-section>
                      </q-item>
                      <q-separator />
                      <q-item class="bg-info-hint">
                        <q-item-section class="text-subtitle2 text-weight-bold">目前計費</q-item-section>
                        <q-item-section side>
                          <span class="text-h6 text-primary text-weight-bold">${{ fmtNum(props.row.currentFee) }}</span>
                        </q-item-section>
                      </q-item>
                      <q-item v-if="props.row.prepaidFee !== null && props.row.currentFee !== props.row.prepaidFee">
                        <q-item-section class="text-caption text-grey-6">預收 ${{ fmtNum(props.row.prepaidFee) }}，差額</q-item-section>
                        <q-item-section side>
                          <span class="text-caption text-weight-bold" :class="props.row.currentFee > props.row.prepaidFee ? 'text-positive' : 'text-negative'">
                            {{ props.row.currentFee > props.row.prepaidFee ? `補收 $${fmtNum(props.row.currentFee - props.row.prepaidFee)}` : `退費 $${fmtNum(props.row.prepaidFee - props.row.currentFee)}` }}
                          </span>
                        </q-item-section>
                      </q-item>
                    </q-list>
                  </q-card>
                </div>
              </template>
              <div v-else class="text-grey-6 text-body2">此月份不上課</div>
            </q-td>
          </q-tr>
        </template>
      </q-table>
    </template>

    <!-- 費用結算總結 -->
    <q-card v-if="enrollment !== null" flat bordered class="q-mb-xl">
      <q-card-section class="q-py-sm">
        <div class="text-subtitle2 text-grey-7 q-mb-sm">
          {{ selectedYear }}年{{ String(selectedMonth).padStart(2,'0') }}月 · {{ filteredRows.length }} 位學生
        </div>
        <div class="row q-col-gutter-md text-center">
          <div class="col-4">
            <div class="text-caption text-grey-5">預收總計</div>
            <div class="text-h6 text-weight-bold text-grey-8">
              {{ totalPrepaid !== null ? `$${fmtNum(totalPrepaid)}` : 'N/A' }}
            </div>
          </div>
          <div class="col-4">
            <div class="text-caption text-grey-5">目前計費</div>
            <div class="text-h6 text-weight-bold text-primary">
              {{ totalCurrent !== null ? `$${fmtNum(totalCurrent)}` : 'N/A' }}
            </div>
          </div>
          <div class="col-4">
            <div class="text-caption text-grey-5">
              {{ totalRefund === null ? '結算差額' : totalRefund > 0 ? '預計退費' : totalRefund < 0 ? '需補收' : '結算差額' }}
            </div>
            <div class="text-h6 text-weight-bold"
              :class="totalRefund === null ? 'text-grey-5' : totalRefund > 0 ? 'text-negative' : totalRefund < 0 ? 'text-positive' : 'text-grey-5'">
              {{ totalRefund !== null ? `$${fmtNum(Math.abs(totalRefund))}` : 'N/A' }}
            </div>
          </div>
        </div>
      </q-card-section>
    </q-card>

  </q-page>
</template>

<script setup>
import { ref, computed, onMounted, watch } from 'vue'
import { useRouter } from 'vue-router'
import { useQuasar } from 'quasar'
import { studentService } from '../services/studentService'
import { tuitionService } from '../services/tuitionService'
import { attendanceService } from '../services/attendanceService'
import { localDate } from '../lib/datetime'
import { roundMoney, toPosInt } from '../lib/money'

const $router = useRouter()
const $q = useQuasar()
const loading = ref(true)
const loadingMonth = ref(false)

const now = new Date()
const selectedYear  = ref(now.getFullYear())
const selectedMonth = ref(now.getMonth() + 1)

function prevMonth() {
  if (selectedMonth.value === 1) { selectedMonth.value = 12; selectedYear.value-- }
  else selectedMonth.value--
}
function nextMonth() {
  if (selectedMonth.value === 12) { selectedMonth.value = 1; selectedYear.value++ }
  else selectedMonth.value++
}

const monthKey = computed(() =>
  `${selectedYear.value}-${String(selectedMonth.value).padStart(2, '0')}`
)

const search = ref('')
const selectedGrade = ref(null)
const selectedClassType = ref('all')
const hideNoClass = ref(true)

const gradeOptions = [
  { label: '全部年級', value: null },
  ...[1,2,3,4,5,6,7,8,9].map(n => ({ label: `${n}年級`, value: n }))
]
const classTypeFilterOptions = [
  { label: '全部班別', value: 'all' },
  { label: '全天班',   value: 'full' },
  { label: '半天班',   value: 'half' },
  { label: '混合班',   value: 'mixed' },
  { label: '不上課',   value: 'none' }
]

const columns = [
  { name: 'grade',       label: '年級',      align: 'left',  sortable: true },
  { name: 'name',        label: '姓名',      align: 'left',  sortable: true },
  { name: 'classType',   label: '班別',      align: 'center' },
  { name: 'withMeal',    label: '用餐',      align: 'center' },
  { name: 'attendance',  label: '出席 / 請假', align: 'center' },
  { name: 'prepaidFee',  label: '預收',      align: 'right' },
  { name: 'currentFee',  label: '目前計費',   align: 'right' },
  { name: 'expandBtn',   label: '',          align: 'center' }
]

const allStudents = ref([])
const enrollment  = ref(null)
const logs        = ref({})   // 實際簽到 { studentId: { totalDays, absentDays, calendar } }
const plannedAtt  = ref({})   // 預計出席 { studentId: { totalDays, absentDays } }
const allRates    = ref({})

const rates = computed(() => allRates.value[monthKey.value] || null)
const hasRates = computed(() => rates.value !== null)

function fmtNum(n) { return Number(n).toLocaleString('zh-TW') }

// ── 帶入請假記錄（僅補上簽到記錄空白日的請假標記，手動觸發、不覆蓋既有記錄）──
const showImportDialog = ref(false)
const importDiffs = ref([])
const importing = ref(false)

// 無 calendar 欄位時依 totalDays / absentDays 還原（不改動原物件）
function buildReconstructedCalendar(studentId, log) {
  if (log?.calendar) return { ...log.calendar }
  const classType = enrollment.value?.[studentId]?.classType
  const year = selectedYear.value
  const month = selectedMonth.value
  const daysInMonth = new Date(year, month, 0).getDate()
  const cal = {}
  for (let d = 1; d <= daysInMonth; d++) cal[d] = 'none'
  if (classType === 'mixed') return cal

  const weekdays = []
  const weekends = []
  for (let d = 1; d <= daysInMonth; d++) {
    const dow = new Date(year, month - 1, d).getDay()
    if (dow >= 1 && dow <= 5) weekdays.push(d)
    else weekends.push(d)
  }
  const orderedDays = [...weekdays, ...weekends]
  const absent = log?.absentDays || 0
  const present = Math.max(0, (log?.totalDays || 0) - absent)
  let idx = 0
  for (let i = 0; i < absent && idx < orderedDays.length; i++) cal[orderedDays[idx++]] = 'absent'
  for (let i = 0; i < present && idx < orderedDays.length; i++) cal[orderedDays[idx++]] = 'present'
  return cal
}

function openImportFromTuition() {
  if (loadingMonth.value) return
  const diffs = []
  for (const [studentId, planned] of Object.entries(plannedAtt.value)) {
    if (!planned.calendar || !enrollment.value?.[studentId]) continue
    const classType = enrollment.value[studentId]?.classType
    if (classType === 'none') continue
    const student = allStudents.value.find(s => s.id === studentId)
    if (!student) continue
    const leaveStatus = classType === 'mixed' ? 'leave' : 'absent'
    const log = logs.value[studentId]
    const curCal = buildReconstructedCalendar(studentId, log)
    const days = Object.entries(planned.calendar)
      .filter(([day, status]) => status === leaveStatus && (curCal[day] === undefined || curCal[day] === 'none'))
      .map(([day]) => Number(day))
      .sort((a, b) => a - b)
    if (!days.length) continue
    diffs.push({ studentId, name: student.name, classType, leaveStatus, days })
  }
  if (!diffs.length) {
    $q.notify({ message: '沒有新的請假日需要帶入', color: 'info', icon: 'info' })
    return
  }
  importDiffs.value = diffs
  showImportDialog.value = true
}

async function confirmImportFromTuition() {
  if (loadingMonth.value || importing.value) return
  importing.value = true
  try {
    const mk = monthKey.value
    for (const d of importDiffs.value) {
      const log = logs.value[d.studentId] || { totalDays: 0, absentDays: 0, extraActivitiesSynced: false }
      const cal = buildReconstructedCalendar(d.studentId, log)
      d.days.forEach(day => { cal[day] = d.leaveStatus })
      let present = 0, absent = 0
      Object.values(cal).forEach(s => {
        if (d.classType === 'mixed') {
          if (s === 'full' || s === 'half') present++
          else if (s === 'leave') absent++
        } else {
          if (s === 'present') present++
          else if (s === 'absent') absent++
        }
      })
      const totalDays = present + absent
      const absentDays = absent
      await attendanceService.saveLog(mk, d.studentId, { calendar: cal, totalDays, absentDays })
      logs.value[d.studentId] = { ...log, calendar: cal, totalDays, absentDays }
    }
    $q.notify({ message: `已帶入 ${importDiffs.value.length} 位學生的請假記錄`, color: 'positive', icon: 'move_down' })
    showImportDialog.value = false
  } finally {
    importing.value = false
  }
}

function calcTuitionBase(classType, withMeal, totalDays, absentDays, calendar) {
  if (!rates.value) return null
  if (classType === 'none') return 0
  if (classType === 'mixed') {
    if (!calendar) return null
    const vals = Object.values(calendar)
    const fullDays = vals.filter(s => s === 'full').length
    const halfDays = vals.filter(s => s === 'half').length
    return roundMoney(fullDays * (rates.value.mixedFullDaily || 0) + halfDays * (rates.value.mixedHalfDaily || 0))
  }
  const attended = Math.max(0, totalDays - absentDays)
  const threshold = rates.value.absentThreshold ?? 7
  if (classType === 'full') {
    if (absentDays > threshold) {
      const rate = withMeal ? rates.value.fullMealDaily : rates.value.fullDaily
      return rate == null ? null : roundMoney(attended * rate)
    }
    const flat = withMeal ? rates.value.fullFlatMeal : rates.value.fullFlat
    return flat == null ? null : roundMoney(flat)
  } else {
    if (absentDays > threshold) {
      const rate = withMeal ? rates.value.halfMealDaily : rates.value.halfDaily
      return rate == null ? null : roundMoney(attended * rate)
    }
    const flat = withMeal ? rates.value.halfFlatMeal : rates.value.halfFlat
    return flat == null ? null : roundMoney(flat)
  }
}

function calcExtraFee(selectedItems) {
  if (!rates.value?.extraActivities?.length || !selectedItems?.length) return 0
  return roundMoney(selectedItems.reduce((sum, item) => {
    const def = rates.value.extraActivities.find(ea => ea.id === item.id)
    if (!def) return sum
    const qty = def.multiPerson ? toPosInt(item.qty, 1) : 1
    return sum + roundMoney(Number(def.amount || 0) * qty)
  }, 0))
}

function calcFee(classType, withMeal, totalDays, absentDays, activityItems, calendar) {
  const base = calcTuitionBase(classType, withMeal, totalDays, absentDays, calendar)
  if (base === null) return null
  return roundMoney(base + calcExtraFee(activityItems))
}

function dailyRate(settings) {
  if (!rates.value || settings.classType === 'mixed' || settings.classType === 'none') return null
  if (settings.classType === 'full') return settings.withMeal ? rates.value.fullMealDaily : rates.value.fullDaily
  return settings.withMeal ? rates.value.halfMealDaily : rates.value.halfDaily
}

function getActivityDef(id) {
  return rates.value?.extraActivities?.find(ea => ea.id === id)
}

function getActivityName(id) {
  return getActivityDef(id)?.name || id
}

function getActivityAmount(id) {
  return getActivityDef(id)?.amount || 0
}

function isMultiPerson(id) {
  return getActivityDef(id)?.multiPerson || false
}

function getSelectedIds(items) {
  return (items || []).map(i => i.id)
}

function normalizeActivities(items) {
  if (!items?.length || !rates.value?.extraActivities) return (items || []).map(i => ({ ...i }))
  return items
    .filter(item => rates.value.extraActivities.some(ea => ea.id === item.id))
    .map(item => {
      const def = rates.value.extraActivities.find(ea => ea.id === item.id)
      return { ...item, qty: def.multiPerson ? toPosInt(item.qty, 1) : 1 }
    })
}

// ── 月份日曆格 ──
const monthDays = computed(() => {
  const year = selectedYear.value
  const month = selectedMonth.value
  const firstDay = new Date(year, month - 1, 1).getDay()
  const total = new Date(year, month, 0).getDate()
  const cells = []
  for (let i = 0; i < firstDay; i++) cells.push({ empty: true })
  for (let d = 1; d <= total; d++) cells.push({ empty: false, day: d })
  return cells
})

// ── 取得該學生日曆（確保初始化） ──
function getCalendar(studentId) {
  if (!logs.value[studentId]) {
    logs.value[studentId] = { totalDays: 0, absentDays: 0, extraActivitiesSynced: false, calendar: {} }
  }
  const log = logs.value[studentId]
  if (!log.calendar) {
    log.calendar = buildReconstructedCalendar(studentId, log)
  }
  return log.calendar
}

function getEffectiveAttendedActivities(studentId) {
  const log = logs.value[studentId]
  const raw = log?.extraActivitiesSynced
    ? (log.extraActivities || [])
    : (enrollment.value?.[studentId]?.extraActivities || [])
  return normalizeActivities(raw)
}

function toggleAttendanceActivity(studentId, activityId, checked) {
  if (loadingMonth.value) return
  const current = getEffectiveAttendedActivities(studentId)

  if (checked) {
    if (!current.some(i => i.id === activityId)) {
      const enrolledItem = normalizeActivities(enrollment.value?.[studentId]?.extraActivities || []).find(i => i.id === activityId)
      current.push({ id: activityId, qty: enrolledItem?.qty || 1 })
    }
    applyActivityUpdate(studentId, current)
  } else {
    const name = getActivityName(activityId)
    $q.dialog({
      title: '取消活動出席',
      message: `確認「${name}」未參加？取消後該活動費用將不計入。`,
      cancel: { flat: true, label: '返回' },
      ok: { color: 'negative', label: '確認取消' },
      persistent: true
    }).onOk(() => {
      const updated = current.filter(i => i.id !== activityId)
      applyActivityUpdate(studentId, updated)
    })
  }
}

function updateAttendanceActivityQty(studentId, activityId, qty) {
  if (loadingMonth.value) return
  const nextQty = toPosInt(qty, 1)
  const current = getEffectiveAttendedActivities(studentId).map(i =>
    i.id === activityId ? { ...i, qty: nextQty } : i
  )
  applyActivityUpdate(studentId, current)
}

const logSaveChains = new Map()

function enqueueLogSave(mk, studentId, fields) {
  const key = `${mk}:${studentId}`
  const prev = logSaveChains.get(key) || Promise.resolve()
  const next = prev
    .catch(() => {})
    .then(() => attendanceService.saveLog(mk, studentId, fields))
    .catch(err => {
      console.error('[attendance] saveLog failed:', err)
      $q.notify({ message: '儲存簽到記錄失敗', color: 'negative', icon: 'error' })
    })
  logSaveChains.set(key, next)
}

function applyActivityUpdate(studentId, items) {
  if (!logs.value[studentId]) {
    logs.value[studentId] = { totalDays: 0, absentDays: 0 }
  }
  const cleanItems = items.map(i => ({ ...i }))
  logs.value[studentId].extraActivities = cleanItems
  logs.value[studentId].extraActivitiesSynced = true
  enqueueLogSave(monthKey.value, studentId, { extraActivities: cleanItems, extraActivitiesSynced: true })
}

function recalcTotals(studentId) {
  const log = logs.value[studentId]
  if (!log?.calendar) return
  const classType = enrollment.value[studentId]?.classType
  let present = 0, absent = 0
  Object.values(log.calendar).forEach(s => {
    if (classType === 'mixed') {
      if (s === 'full' || s === 'half') present++
      else if (s === 'leave') absent++
    } else {
      if (s === 'present') present++
      else if (s === 'absent') absent++
    }
  })
  log.totalDays = present + absent
  log.absentDays = absent
  enqueueLogSave(monthKey.value, studentId, {
    calendar: { ...log.calendar },
    totalDays: log.totalDays,
    absentDays: log.absentDays
  })
}

function applyToggle(studentId, dayNum) {
  if (loadingMonth.value) return
  const cal = getCalendar(studentId)
  const classType = enrollment.value[studentId]?.classType
  const cur = cal[dayNum] || 'none'
  if (classType === 'mixed') {
    cal[dayNum] = cur === 'full' ? 'half' : cur === 'half' ? 'leave' : cur === 'leave' ? 'none' : 'full'
  } else {
    cal[dayNum] = cur === 'present' ? 'absent' : cur === 'absent' ? 'none' : 'present'
  }
  recalcTotals(studentId)
}

function toggleDay(studentId, dayNum) {
  const mm = String(selectedMonth.value).padStart(2, '0')
  const dd = String(dayNum).padStart(2, '0')
  const cellDate = `${selectedYear.value}-${mm}-${dd}`
  if (cellDate < localDate()) {
    $q.dialog({
      title: '修改過去記錄',
      message: `確認要修改 ${selectedYear.value}/${mm}/${dd} 的簽到記錄？`,
      cancel: { flat: true, label: '取消' },
      ok: { color: 'warning', label: '確認修改' },
      persistent: true
    }).onOk(() => applyToggle(studentId, dayNum))
  } else {
    applyToggle(studentId, dayNum)
  }
}

function getDayClass(studentId, cell) {
  if (cell.empty) return 'cell-empty'
  const cal = getCalendar(studentId)
  const s = cal[cell.day] || 'none'
  const classType = enrollment.value[studentId]?.classType
  if (classType === 'mixed') {
    if (s === 'full') return 'cell-present'
    if (s === 'half') return 'cell-half'
    if (s === 'leave') return 'cell-absent'
    return 'cell-none'
  }
  return `cell-${s}`
}

function getDayIcon(studentId, dayNum) {
  const cal = getCalendar(studentId)
  const s = cal[dayNum] || 'none'
  if (s === 'present' || s === 'full') return 'check_circle'
  if (s === 'absent' || s === 'leave') return 'cancel'
  if (s === 'half') return 'contrast'
  return 'do_not_disturb_on'
}

// ── 列表資料 ──
const rows = computed(() => {
  if (!enrollment.value) return []
  return Object.entries(enrollment.value)
    .map(([studentId, settings]) => {
      const student = allStudents.value.find(s => s.id === studentId)
      if (!student) return null
      const log = logs.value[studentId] || { totalDays: 0, absentDays: 0, extraActivitiesSynced: false }
      const attendDays = Math.max(0, log.totalDays - log.absentDays)
      const planned = plannedAtt.value[studentId] || { totalDays: 0, absentDays: 0 }
      const enrolledActivities = normalizeActivities(settings.extraActivities || [])
      const attendedActivities = normalizeActivities(log.extraActivitiesSynced ? (log.extraActivities || []) : enrolledActivities)
      // 簽到頁列出費率定義的全部活動，任何一項都能勾選補收（含報名沒有、簽到才補報的活動）
      const displayActivities = (rates.value?.extraActivities || []).map(ea => ({ id: ea.id }))
      const logCal = log.calendar || {}
      const plannedCal = planned.calendar || {}
      const fullDays = Object.values(logCal).filter(s => s === 'full').length
      const halfDays = Object.values(logCal).filter(s => s === 'half').length
      const prepaidFee = calcFee(settings.classType, settings.withMeal, planned.totalDays, planned.absentDays, enrolledActivities, plannedCal)
      const currentFee = calcFee(settings.classType, settings.withMeal, log.totalDays, log.absentDays, attendedActivities, logCal)
      // baseFee：純學費（不含附加活動），用於「計費明細」拆解 currentFee = baseFee + 活動費
      const baseFee = calcTuitionBase(settings.classType, settings.withMeal, log.totalDays, log.absentDays, logCal)
      return { studentId, student, settings, attendDays, absentDays: log.absentDays, fullDays, halfDays, totalDays: log.totalDays, enrolledActivities, attendedActivities, displayActivities, baseFee, prepaidFee, currentFee }
    })
    .filter(Boolean)
    .sort((a, b) =>
      a.student.grade !== b.student.grade
        ? a.student.grade - b.student.grade
        : a.student.name.localeCompare(b.student.name, 'zh-TW')
    )
})

const filteredRows = computed(() => {
  let list = rows.value
  if (hideNoClass.value) {
    list = list.filter(
      r => r.settings.classType !== 'none' || r.enrolledActivities.length > 0 || r.attendedActivities.length > 0
    )
  }
  if (selectedGrade.value !== null) list = list.filter(r => r.student.grade === selectedGrade.value)
  if (selectedClassType.value !== 'all') list = list.filter(r => r.settings.classType === selectedClassType.value)
  const q = search.value?.trim().toLowerCase()
  if (q) list = list.filter(r => r.student.name.toLowerCase().includes(q))
  return list
})

const totalPrepaid = computed(() =>
  hasRates.value ? roundMoney(filteredRows.value.reduce((s, r) => s + (r.prepaidFee ?? 0), 0)) : null
)
const totalCurrent = computed(() =>
  hasRates.value ? roundMoney(filteredRows.value.reduce((s, r) => s + (r.currentFee ?? 0), 0)) : null
)
const totalRefund = computed(() =>
  totalPrepaid.value === null ? null : roundMoney(totalPrepaid.value - totalCurrent.value)
)

// ── 載入月份（含過期回應防呆）──
let loadSeq = 0

async function loadMonth(mk) {
  const seq = ++loadSeq
  loadingMonth.value = true
  enrollment.value = null
  logs.value = {}
  plannedAtt.value = {}
  try {
    const [enr, monthLogs, planned] = await Promise.all([
      tuitionService.getEnrollment(mk),
      attendanceService.getLogs(mk),
      tuitionService.getAttendance(mk)
    ])
    if (seq !== loadSeq || mk !== monthKey.value) return
    enrollment.value = enr
    logs.value = monthLogs
    plannedAtt.value = planned
  } finally {
    if (seq === loadSeq) loadingMonth.value = false
  }
}

watch(monthKey, loadMonth)

onMounted(async () => {
  try {
    const mk = monthKey.value
    const [active, archived, deleted, enr, monthLogs, planned, fetchedRates] = await Promise.all([
      studentService.getAll(),
      studentService.getArchived(),
      studentService.getDeleted(),
      tuitionService.getEnrollment(mk),
      attendanceService.getLogs(mk),
      tuitionService.getAttendance(mk),
      tuitionService.getRates()
    ])
    allStudents.value = [...active, ...archived, ...deleted]
    enrollment.value  = enr
    logs.value        = monthLogs
    plannedAtt.value  = planned
    allRates.value    = fetchedRates
  } finally {
    loading.value = false
  }
})
</script>

<style scoped>
.calendar-grid {
  display: grid;
  grid-template-columns: repeat(7, 1fr);
  gap: 4px;
  max-width: 320px;
  margin: 0 auto;
}
.calendar-header-cell {
  text-align: center;
  font-size: 12px;
  font-weight: bold;
  color: #757575;
  padding: 4px 0;
}
.calendar-day-cell {
  aspect-ratio: 1;
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  border-radius: 4px;
  cursor: pointer;
  user-select: none;
  border: 1px solid #e0e0e0;
  transition: all 0.2s ease;
  min-height: 38px;
}
.calendar-day-cell:hover:not(.cell-empty) {
  filter: brightness(0.9);
}
.cell-empty  { border: none; cursor: default; background: transparent; }
.cell-present { background-color: #e8f5e9; border-color: #81c784; color: #2e7d32; }
.cell-half    { background-color: #e0f7fa; border-color: #4dd0e1; color: #00838f; }
.cell-absent  { background-color: #ffebee; border-color: #e57373; color: #c62828; }
.cell-none    { background-color: #fafafa; border-color: #e0e0e0; color: #9e9e9e; }
.day-number { font-size: 12px; font-weight: bold; }
.day-status-icon { margin-top: 2px; height: 12px; }
</style>

<style>
body.body--dark .calendar-header-cell { color: #b0b3b8; }
body.body--dark .calendar-day-cell { border-color: #3a3b3c; }
body.body--dark .cell-present { background-color: #2d3b2d; border-color: #4a7a4a; color: #8bc48b; }
body.body--dark .cell-half    { background-color: #1a3038; border-color: #2a7a8a; color: #4dd0e1; }
body.body--dark .cell-absent  { background-color: #3b2626; border-color: #7a3b3b; color: #e08080; }
body.body--dark .cell-none    { background-color: #303132; border-color: #3a3b3c; color: #6b6d70; }
</style>
