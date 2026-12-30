<template>
  <q-page padding>
    <q-inner-loading :showing="loading" label="載入中..." />

    <!-- ══ 第一列：柔和工具列卡片 ══ -->
    <div class="page-toolbar q-mb-md">
      <div class="toolbar-left">
        <span class="toolbar-title">學生管理</span>
        <span class="status-pill">
          <span class="status-dot" />
          共 {{ students.length }} 位
        </span>
      </div>

      <div class="toolbar-actions">
        <q-btn
          unelevated
          no-caps
          color="primary"
          icon="person_add"
          label="新增學生"
          class="toolbar-btn-primary"
          @click="openAdd"
        />
        <q-btn
          unelevated
          no-caps
          icon="upgrade"
          label="全體升年級"
          class="toolbar-btn-secondary"
          :disable="!students.length"
          @click="openPromoteDialog"
        >
          <q-tooltip>所有在籍學生升一級，9年級移至封存</q-tooltip>
        </q-btn>
        <q-btn
          unelevated
          no-caps
          icon="history"
          label="升年級紀錄"
          class="toolbar-btn-secondary"
          @click="openPromoteLogsDialog"
        >
          <q-tooltip>查看歷史升年級紀錄</q-tooltip>
        </q-btn>
        <q-btn
          unelevated
          no-caps
          icon="file_download"
          label="匯出"
          class="toolbar-btn-secondary"
          :disable="!filtered.length"
          @click="exportStudents"
        >
          <q-tooltip>匯出學生列表為 Excel</q-tooltip>
        </q-btn>
      </div>
    </div>

    <!-- ══ 第二列：精簡膠囊篩選列 ══ -->
    <div v-if="students.length" class="students-filterbar q-mb-sm">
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
                v-for="opt in gradeFilterOptions"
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

      <span class="filter-count">
        {{ hasActiveFilter ? `符合 ${filtered.length} / ${students.length} 位` : `共 ${filtered.length} 位` }}
      </span>
    </div>

    <!-- 空狀態 -->
    <div v-if="!loading && !filtered.length" class="empty-state-box">
      <q-icon name="people_outline" size="52px" class="q-mb-sm text-grey-5" />
      <div class="text-subtitle1 text-grey-7">
        {{ students.length ? '沒有符合條件的學生' : '尚無學生資料，點擊右上角「新增學生」' }}
      </div>
    </div>

    <!-- 手機：圓角卡片清單 -->
    <template v-else-if="$q.screen.lt.md">
      <div v-for="s in filtered" :key="s.id" class="student-mobile-card q-mb-sm">
        <div class="row items-start no-wrap q-mb-xs">
          <div class="col">
            <div class="row items-center no-wrap q-gutter-xs">
              <span class="text-subtitle2 text-weight-bold">{{ s.name }}</span>
              <span class="grade-tag">{{ gradeText(s.grade) }}</span>
            </div>
          </div>
          <div class="row items-center no-wrap q-gutter-xs q-ml-xs">
            <q-btn flat round dense size="sm" icon="edit" class="row-icon-btn" @click="openEdit(s)">
              <q-tooltip>編輯</q-tooltip>
            </q-btn>
            <q-btn flat round dense size="sm" icon="archive" class="row-icon-btn" @click="confirmArchive(s)">
              <q-tooltip>封存學生</q-tooltip>
            </q-btn>
          </div>
        </div>

        <div class="text-body2 text-grey-7 q-mb-xs">
          <q-icon name="person" size="14px" class="q-mr-xs" />{{ s.parentName || '—' }}
          <q-icon name="phone" size="14px" class="q-ml-sm q-mr-xs" />{{ s.phone || '—' }}
          <template v-if="s.school">
            <q-icon name="school" size="14px" class="q-ml-sm q-mr-xs" />{{ s.school }}
          </template>
        </div>

        <div v-if="s.scheduleDays?.length" class="row items-center q-gutter-xs q-mb-xs">
          <span v-for="d in s.scheduleDays" :key="d" class="day-pill">
            {{ dayLabel[d] }}
          </span>
        </div>

        <div v-if="s.notes" class="text-body2 text-grey-6 q-mb-xs" style="font-size: 12.5px; white-space: pre-line">
          {{ s.notes }}
        </div>

        <div class="student-card-footer">
          <div class="row items-center q-gutter-xs">
            <span class="text-caption text-grey-7">餘額</span>
            <span class="balance-pill" :class="`balance-pill--${balanceColor(balances[s.parentId])}`">
              ${{ balances[s.parentId] ?? 0 }}
            </span>
          </div>
          <div class="row items-center q-gutter-xs">
            <q-btn
              unelevated
              no-caps
              dense
              icon="savings"
              label="儲值"
              class="card-action-btn card-action-btn--primary"
              :disable="!s.parentId"
              @click="openTopup(s)"
            />
            <q-btn
              unelevated
              no-caps
              dense
              icon="history"
              label="記錄"
              class="card-action-btn"
              @click="openDetail(s)"
            />
          </div>
        </div>
      </div>
    </template>

    <!-- 桌機：質感圓角表格 -->
    <div v-else class="students-table-wrap">
      <q-table
        :rows="filtered"
        :columns="columns"
        row-key="id"
        flat
        :rows-per-page-options="[20, 50, 0]"
        rows-per-page-label="每頁筆數"
      >
        <template #body-cell-grade="props">
          <q-td :props="props">
            <span class="grade-tag">{{ gradeText(props.row.grade) }}</span>
          </q-td>
        </template>
        <template #body-cell-name="props">
          <q-td :props="props">
            <span class="text-weight-bold">{{ props.row.name }}</span>
          </q-td>
        </template>
        <template #body-cell-school="props">
          <q-td :props="props">
            <span v-if="props.row.school" class="text-grey-8">{{ props.row.school }}</span>
            <span v-else class="text-grey-4">—</span>
          </q-td>
        </template>
        <template #body-cell-parentName="props">
          <q-td :props="props">
            <span v-if="props.row.parentName">{{ props.row.parentName }}</span>
            <span v-else class="text-grey-4">—</span>
          </q-td>
        </template>
        <template #body-cell-phone="props">
          <q-td :props="props">
            <span v-if="props.row.phone" class="text-grey-8">{{ props.row.phone }}</span>
            <span v-else class="text-grey-4">—</span>
          </q-td>
        </template>
        <template #body-cell-scheduleDays="props">
          <q-td :props="props">
            <div v-if="props.row.scheduleDays?.length" class="row items-center q-gutter-xs no-wrap">
              <span v-for="d in props.row.scheduleDays" :key="d" class="day-pill">
                {{ dayLabel[d] }}
              </span>
            </div>
            <span v-else class="text-grey-4">—</span>
          </q-td>
        </template>
        <template #body-cell-notes="props">
          <q-td :props="props" style="white-space: pre-line">
            <span v-if="props.row.notes" class="text-grey-7">{{ props.row.notes }}</span>
            <span v-else class="text-grey-4">—</span>
          </q-td>
        </template>
        <template #body-cell-balance="props">
          <q-td :props="props">
            <span
              class="balance-pill"
              :class="`balance-pill--${balanceColor(balances[props.row.parentId])}`"
            >
              ${{ balances[props.row.parentId] ?? 0 }}
            </span>
          </q-td>
        </template>
        <template #body-cell-actions="props">
          <q-td :props="props" class="text-right" @click.stop>
            <div class="row items-center justify-end no-wrap q-gutter-xs">
              <q-btn
                flat
                dense
                round
                size="sm"
                icon="savings"
                class="row-icon-btn row-icon-btn--accent"
                :disable="!props.row.parentId"
                @click="openTopup(props.row)"
              >
                <q-tooltip>{{ props.row.parentId ? '儲值' : '請先指定家長' }}</q-tooltip>
              </q-btn>
              <q-btn
                flat
                dense
                round
                size="sm"
                icon="history"
                class="row-icon-btn"
                @click="openDetail(props.row)"
              >
                <q-tooltip>消費記錄</q-tooltip>
              </q-btn>
              <q-btn
                flat
                dense
                round
                size="sm"
                icon="edit"
                class="row-icon-btn"
                @click="openEdit(props.row)"
              >
                <q-tooltip>編輯</q-tooltip>
              </q-btn>
              <q-btn
                flat
                dense
                round
                size="sm"
                icon="archive"
                class="row-icon-btn"
                @click="confirmArchive(props.row)"
              >
                <q-tooltip>封存學生</q-tooltip>
              </q-btn>
            </div>
          </q-td>
        </template>
      </q-table>
    </div>

    <!-- ══════════ 新增 / 編輯學生 Dialog（統一分區圓角白卡風格）══════════ -->
    <q-dialog v-model="showFormDialog" persistent :maximized="$q.screen.lt.sm">
      <q-card class="modern-dialog-card modern-dialog-card--form">
        <q-card-section class="modern-dialog-header">
          <span class="text-subtitle1 text-weight-bold">{{ isEdit ? '編輯學生' : '新增學生' }}</span>
          <q-space />
          <q-btn icon="close" flat round dense size="sm" class="text-grey-6" v-close-popup />
        </q-card-section>

        <q-form @submit.prevent="saveStudent">
          <q-card-section class="modern-dialog-body">
            <!-- 基本資料 -->
            <div class="modern-dialog-section q-gutter-y-sm">
              <div class="section-mini-label">基本資料</div>
              <q-input
                v-model="form.name"
                label="姓名 *"
                outlined
                dense
                :rules="[(v) => !!v || '請填寫姓名']"
              />
              <div class="row q-col-gutter-sm">
                <div class="col-12 col-sm-5">
                  <q-select
                    v-model="form.grade"
                    label="年級 *"
                    outlined
                    dense
                    :options="gradeOptions"
                    emit-value
                    map-options
                    :rules="[(v) => !!v || '請選擇年級']"
                  />
                </div>
                <div class="col-12 col-sm-7">
                  <q-select
                    v-model="form.school"
                    :options="schoolOptions"
                    label="就讀學校"
                    outlined
                    dense
                    clearable
                    use-input
                    input-debounce="0"
                    new-value-mode="add-unique"
                    hint="可直接輸入其他學校名稱"
                  />
                </div>
              </div>
              <q-select
                v-model="form.parentId"
                :options="parentSelectOptions"
                label="家長 *"
                outlined
                dense
                emit-value
                map-options
                use-input
                input-debounce="0"
                @filter="filterParents"
                :rules="[(v) => !!v || '請選擇家長']"
              >
                <template #no-option>
                  <q-item>
                    <q-item-section class="text-grey">查無家長，點右側 + 新增</q-item-section>
                  </q-item>
                </template>
                <template #after>
                  <q-btn
                    unelevated
                    dense
                    icon="person_add"
                    class="inline-add-btn"
                    @click="openInlineParent"
                  >
                    <q-tooltip>新增家長</q-tooltip>
                  </q-btn>
                </template>
              </q-select>
              <div v-if="selectedParent" class="parent-info-hint">
                <q-icon name="phone" size="14px" />
                <span>{{ selectedParent.phone || '未填電話' }}</span>
                <span class="hint-sep">·</span>
                <span>名下 {{ siblingCount }} 位學生</span>
                <span v-if="selectedParent.lineUserId" class="text-positive row items-center no-wrap q-ml-xs">
                  <q-icon name="link" size="13px" class="q-mr-xs" />已綁 LINE
                </span>
              </div>
            </div>

            <!-- 上課星期與備註 -->
            <div class="modern-dialog-section q-gutter-y-sm">
              <div class="section-mini-label">上課星期與備註</div>
              <div class="row q-gutter-x-sm q-gutter-y-xs">
                <q-checkbox
                  v-for="(label, day) in dayLabel"
                  :key="day"
                  v-model="form.scheduleDays"
                  :val="Number(day)"
                  :label="label"
                  dense
                  color="primary"
                />
              </div>
              <q-input
                v-model="form.notes"
                label="備註（過敏、素食等）"
                outlined
                dense
                type="textarea"
                rows="2"
                autogrow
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
              icon="check"
              :label="isEdit ? '更新' : '新增'"
              class="toolbar-btn-primary"
            />
          </q-card-actions>
        </q-form>
      </q-card>
    </q-dialog>

    <!-- ══════════ 消費記錄 Dialog（統一分區圓角白卡風格）══════════ -->
    <q-dialog v-model="showDetail" :maximized="$q.screen.lt.sm">
      <q-card class="modern-dialog-card modern-dialog-card--wide detail-dialog-card">
        <q-card-section class="modern-dialog-header">
          <div class="row items-center no-wrap q-gutter-sm">
            <span class="text-subtitle1 text-weight-bold">{{ detailStudent?.name }}</span>
            <span class="dialog-chip">{{ gradeText(detailStudent?.grade) }}</span>
            <span v-if="detailStudent?.phone" class="text-caption text-grey-6">
              {{ detailStudent.phone }}
            </span>
          </div>
          <q-space />
          <q-btn icon="close" flat round dense size="sm" class="text-grey-6" v-close-popup />
        </q-card-section>

        <!-- 固定於頂端：剩餘餐費 + 兄弟姊妹篩選卡 -->
        <q-card-section class="detail-dialog-sticky">
          <div class="modern-dialog-section">
            <div class="row items-center justify-between">
              <span class="text-body2 text-grey-7">剩餘餐費</span>
              <span
                class="text-h5 text-weight-bold"
                :class="'text-' + balanceColor(balances[detailStudent?.parentId])"
              >
                ${{ balances[detailStudent?.parentId] ?? 0 }}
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

    <!-- ══════════ 新增家長 Dialog（學生表單內 inline）══════════ -->
    <q-dialog v-model="showInlineParent" persistent>
      <q-card class="modern-dialog-card modern-dialog-card--narrow">
        <q-card-section class="modern-dialog-header">
          <span class="text-subtitle1 text-weight-bold">新增家長</span>
          <q-space />
          <q-btn icon="close" flat round dense size="sm" class="text-grey-6" v-close-popup />
        </q-card-section>

        <q-form @submit.prevent="createParentInline">
          <q-card-section class="modern-dialog-body">
            <div class="modern-dialog-section q-gutter-y-sm">
              <q-input
                v-model="inlineParent.name"
                label="家長姓名 *"
                outlined
                dense
                autofocus
                :rules="[(v) => !!v || '請填寫姓名']"
              />
              <q-input
                v-model="inlineParent.phone"
                label="聯絡電話"
                outlined
                dense
                hint="作為防止重複的依據，建議填寫"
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
              icon="check"
              label="新增並選用"
              class="toolbar-btn-primary"
            />
          </q-card-actions>
        </q-form>
      </q-card>
    </q-dialog>

    <!-- ══════════ 儲值 Dialog ══════════ -->
    <q-dialog v-model="showTopupDialog" persistent>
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
                <span class="text-caption text-grey-7">目前餘額</span>
                <span
                  class="balance-pill"
                  :class="`balance-pill--${balanceColor(balances[topupTarget?.parentId])}`"
                >
                  ${{ balances[topupTarget?.parentId] ?? 0 }}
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
                :rules="[(v) => v > 0 || '請輸入正確金額']"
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

    <!-- ══════════ 全體升年級確認 Dialog ══════════ -->
    <q-dialog v-model="showPromoteDialog" persistent :maximized="$q.screen.lt.sm">
      <q-card class="modern-dialog-card modern-dialog-card--wide">
        <q-card-section class="modern-dialog-header">
          <div class="row items-center no-wrap q-gutter-sm">
            <span class="text-subtitle1 text-weight-bold">全體升年級</span>
            <span class="dialog-chip">在籍 {{ students.length }} 位</span>
          </div>
          <q-space />
          <q-btn icon="close" flat round dense size="sm" class="text-grey-6" :disable="promoting" v-close-popup />
        </q-card-section>

        <q-card-section class="modern-dialog-body">
          <!-- 異動摘要 -->
          <div class="modern-dialog-section">
            <div class="section-mini-label q-mb-sm">異動摘要</div>
            <div class="promote-summary-grid q-mb-sm">
              <div class="promote-stat-box">
                <div class="text-caption text-grey-7">升一級（1～8年級）</div>
                <div class="text-h6 text-weight-bold text-primary">{{ promotePreview.promotedTotal }} 位</div>
              </div>
              <div class="promote-stat-box promote-stat-box--archive">
                <div class="text-caption text-grey-7">移至封存（9年級）</div>
                <div class="text-h6 text-weight-bold">{{ promotePreview.archiving.length }} 位</div>
              </div>
            </div>

            <div v-if="promotePreview.gradeRows.length" class="promote-grade-list">
              <div v-for="row in promotePreview.gradeRows" :key="row.from" class="promote-grade-row">
                <span class="text-body2">
                  <span class="grade-tag">{{ row.from }}年級</span>
                  <q-icon name="arrow_forward" size="14px" class="q-mx-xs text-grey-6" />
                  <span class="grade-tag">{{ row.to }}年級</span>
                  <span v-if="row.from === 6" class="text-caption text-grey-6 q-ml-xs">（清空就讀學校）</span>
                </span>
                <span class="text-body2 text-weight-bold">{{ row.count }} 位</span>
              </div>
            </div>
          </div>

          <!-- 即將封存的 9 年級學生 -->
          <div v-if="promotePreview.archiving.length" class="modern-dialog-section">
            <div class="section-mini-label q-mb-xs">
              即將移至封存的 9 年級學生（{{ promotePreview.archiving.length }} 位）
            </div>
            <div class="row q-gutter-xs q-mb-xs">
              <span v-for="s in promotePreview.archiving" :key="s.id" class="archive-name-chip">
                {{ s.name }}
              </span>
            </div>
            <div class="text-caption text-grey-6">
              封存後將移至「封存記錄」，不影響家長帳號、歷史點餐與歷史簽到資料。
            </div>

            <div v-if="promotePreview.balanceWarnings.length" class="promote-warning-box q-mt-sm">
              <div class="row items-center no-wrap q-gutter-xs text-weight-bold q-mb-xs">
                <q-icon name="info" size="16px" />
                <span>餐費餘額提醒（家長無其他低年級在籍弟妹）</span>
              </div>
              <div
                v-for="w in promotePreview.balanceWarnings"
                :key="w.parentId"
                class="text-caption"
              >
                ・{{ w.parentName }}（{{ w.studentNames.join('、') }}）：目前餘額 ${{ w.balance }}
              </div>
            </div>
          </div>

          <!-- 備註與二次確認 -->
          <div class="modern-dialog-section q-gutter-y-sm">
            <div class="section-mini-label">紀錄備註與確認</div>
            <q-input
              v-model="promoteNote"
              label="備註（選填，如：115學年度升年級）"
              outlined
              dense
              :disable="promoting"
            />
            <q-checkbox
              v-model="promoteConfirmed"
              dense
              color="primary"
              :disable="promoting"
              label="我已確認以上人數與封存名單，確定執行全體升年級"
            />
          </div>
        </q-card-section>

        <q-card-actions align="right" class="modern-dialog-footer">
          <q-btn unelevated no-caps label="取消" class="toolbar-btn-secondary" :disable="promoting" v-close-popup />
          <q-btn
            unelevated
            no-caps
            color="primary"
            icon="upgrade"
            label="確認全體升年級"
            class="toolbar-btn-primary"
            :loading="promoting"
            :disable="promoting || !promoteConfirmed || !students.length"
            @click="doPromoteAll"
          />
        </q-card-actions>
      </q-card>
    </q-dialog>

    <!-- ══════════ 升年級紀錄 Dialog ══════════ -->
    <q-dialog v-model="showPromoteLogsDialog" :maximized="$q.screen.lt.sm">
      <q-card class="modern-dialog-card modern-dialog-card--wide detail-dialog-card">
        <q-card-section class="modern-dialog-header">
          <div class="row items-center no-wrap q-gutter-sm">
            <span class="text-subtitle1 text-weight-bold">升年級紀錄</span>
            <span v-if="!promoteLogsLoading" class="dialog-chip">共 {{ promoteLogs.length }} 筆</span>
          </div>
          <q-space />
          <q-btn icon="close" flat round dense size="sm" class="text-grey-6" v-close-popup />
        </q-card-section>

        <q-card-section class="detail-dialog-scroll">
          <div v-if="promoteLogsLoading" class="modern-dialog-section text-center text-grey q-pa-lg">
            <q-spinner color="primary" size="28px" class="q-mb-xs" /><br />
            載入紀錄中...
          </div>

          <div v-else-if="!promoteLogs.length" class="modern-dialog-section text-center text-grey q-pa-lg">
            <q-icon name="history" size="42px" class="q-mb-xs" /><br />
            尚無升年級紀錄
          </div>

          <div v-else class="column q-gutter-sm">
            <div v-for="log in promoteLogs" :key="log.id" class="modern-dialog-section">
              <div class="row items-center justify-between q-gutter-xs q-mb-xs">
                <span class="text-subtitle2 text-weight-bold">{{ log.createdAt }}</span>
                <div class="row items-center q-gutter-xs">
                  <span class="dialog-chip">升年級 {{ log.promotedCount }} 位</span>
                  <span class="dialog-chip">封存 {{ log.archivedCount }} 位</span>
                </div>
              </div>
              <div v-if="log.note" class="text-body2 text-grey-7 q-mb-xs">
                備註：{{ log.note }}
              </div>

              <q-expansion-item
                v-if="log.details?.length"
                dense
                switch-toggle-side
                :label="`查看明細（${log.details.length} 位）`"
                header-class="promote-log-exp-header"
              >
                <div class="promote-log-details q-pt-xs">
                  <div
                    v-for="(item, idx) in log.details"
                    :key="`${log.id}-${item.studentId || idx}`"
                    class="promote-log-detail-row"
                    :class="{ 'is-last': idx === log.details.length - 1 }"
                  >
                    <span class="text-body2 text-weight-medium">{{ item.name }}</span>
                    <span class="text-caption text-grey-7">
                      <template v-if="item.action === 'archived'">
                        {{ item.fromGrade }}年級 → <span class="text-weight-bold">移至封存</span>
                      </template>
                      <template v-else>
                        {{ item.fromGrade }}年級 → {{ item.toGrade }}年級
                        <span v-if="item.clearedSchool" class="text-grey-6">
                          （已清空：{{ item.clearedSchool }}）
                        </span>
                      </template>
                    </span>
                  </div>
                </div>
              </q-expansion-item>
            </div>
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
import * as XLSX from 'xlsx'
import { studentService } from '../services/studentService'
import { mealService } from '../services/mealService'
import { parentService } from '../services/parentService'
import { localDate } from '../lib/datetime'

const $q = useQuasar()

const loading = ref(true)
const students = ref([])
const parents = ref([])
const balances = ref({})
const allTransactions = ref([])
const search = ref('')
const selectedGrade = ref(null)

const dayLabel = { 1: '週一', 2: '週二', 3: '週三', 4: '週四', 5: '週五' }
const gradeOptions = [1, 2, 3, 4, 5, 6, 7, 8, 9].map((n) => ({ label: `${n}年級`, value: n }))
const schoolOptions = ['光華國小', '潮州國小', '光春國小', '潮昇國小', '潮和國小']
const gradeFilterOptions = [
  { label: '全部年級', value: null },
  ...[1, 2, 3, 4, 5, 6, 7, 8, 9].map((n) => ({ label: `${n}年級`, value: n })),
]

const gradeText = (g) => (g ? `${g}年級` : '-')

function balanceColor(b) {
  const v = b ?? 0
  if (v >= 300) return 'positive'
  if (v >= 100) return 'warning'
  return 'negative'
}

const columns = [
  {
    name: 'grade',
    label: '年級',
    field: 'grade',
    align: 'left',
    sortable: true,
    sort: (a, b) => a - b,
  },
  { name: 'name', label: '姓名', field: 'name', align: 'left', sortable: true },
  { name: 'school', label: '學校', field: 'school', align: 'left' },
  { name: 'parentName', label: '家長', field: 'parentName', align: 'left' },
  { name: 'phone', label: '電話', field: 'phone', align: 'left' },
  { name: 'scheduleDays', label: '上課日', field: 'scheduleDays', align: 'left' },
  { name: 'notes', label: '備註', field: 'notes', align: 'left' },
  { name: 'balance', label: '剩餘餐費', field: 'id', align: 'left' },
  { name: 'actions', label: '操作', field: 'actions', align: 'right', style: 'width: 152px' },
]

const hasActiveFilter = computed(() => Boolean(search.value?.trim()) || selectedGrade.value !== null)
function resetFilters() {
  search.value = ''
  selectedGrade.value = null
}

const filtered = computed(() => {
  let list = students.value
  if (selectedGrade.value !== null) list = list.filter((s) => s.grade === selectedGrade.value)
  const q = search.value?.trim().toLowerCase()
  if (q) list = list.filter((s) => s.name.toLowerCase().includes(q))
  return [...list].sort((a, b) =>
    a.grade !== b.grade ? a.grade - b.grade : a.name.localeCompare(b.name, 'zh-TW'),
  )
})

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
  try {
    ;[students.value, parents.value, balances.value, allTransactions.value] = await Promise.all([
      studentService.getAll(),
      parentService.getAll(),
      mealService.getAllBalances(),
      mealService.getAllTransactions(),
    ])
  } finally {
    loading.value = false
  }
})

// ── 家長下拉（可搜尋）──
const allParentOptions = computed(() =>
  parents.value
    .slice()
    .sort((a, b) => a.name.localeCompare(b.name, 'zh-TW'))
    .map((p) => ({ label: `${p.name}${p.phone ? '　' + p.phone : ''}`, value: p.id })),
)
const parentSelectOptions = ref([])
function filterParents(val, update) {
  update(() => {
    const needle = val.toLowerCase()
    parentSelectOptions.value = val
      ? allParentOptions.value.filter((o) => o.label.toLowerCase().includes(needle))
      : allParentOptions.value
  })
}
const selectedParent = computed(() => parents.value.find((p) => p.id === form.value.parentId) || null)
const siblingCount = computed(() =>
  form.value.parentId ? students.value.filter((s) => s.parentId === form.value.parentId).length : 0,
)

async function refreshBalances() {
  ;[balances.value, allTransactions.value] = await Promise.all([
    mealService.getAllBalances(),
    mealService.getAllTransactions(),
  ])
}

// ── 新增/編輯 ──
const showFormDialog = ref(false)
const isEdit = ref(false)
const emptyForm = () => ({
  name: '',
  grade: null,
  school: '',
  parentId: null,
  scheduleDays: [],
  notes: '',
})
const form = ref(emptyForm())

function openAdd() {
  isEdit.value = false
  form.value = emptyForm()
  parentSelectOptions.value = allParentOptions.value
  showFormDialog.value = true
}

function openEdit(student) {
  isEdit.value = true
  form.value = { ...student, scheduleDays: [...student.scheduleDays] }
  parentSelectOptions.value = allParentOptions.value
  showFormDialog.value = true
}

// ── inline 新增家長 ──
const showInlineParent = ref(false)
const inlineParent = ref({ name: '', phone: '' })

function openInlineParent() {
  inlineParent.value = { name: '', phone: '' }
  showInlineParent.value = true
}

async function createParentInline() {
  // 防重複：同電話已存在就直接選用既有家長，不建立重複
  if (inlineParent.value.phone) {
    const existing = await parentService.findByPhone(inlineParent.value.phone)
    if (existing) {
      if (!parents.value.some((p) => p.id === existing.id)) parents.value.push(existing)
      form.value.parentId = existing.id
      showInlineParent.value = false
      $q.notify({ message: `此電話已是「${existing.name}」，已為你選用`, color: 'info', icon: 'info' })
      return
    }
  }
  const created = await parentService.create({ name: inlineParent.value.name, phone: inlineParent.value.phone })
  parents.value.push(created)
  form.value.parentId = created.id
  showInlineParent.value = false
  $q.notify({ message: `已新增家長「${created.name}」並選用`, color: 'positive', icon: 'check' })
}

async function saveStudent() {
  if (!form.value.parentId || !parents.value.some((p) => p.id === form.value.parentId)) {
    $q.notify({ message: '請選擇家長', color: 'negative', icon: 'error' })
    return
  }
  // 只送正規化欄位；家長姓名/電話由 service 從 parents 帶出（單一真相）
  const payload = {
    id: form.value.id,
    name: form.value.name,
    grade: form.value.grade,
    school: form.value.school ?? '',
    parentId: form.value.parentId,
    scheduleDays: [...form.value.scheduleDays].sort((a, b) => a - b),
    notes: form.value.notes ?? '',
  }

  if (isEdit.value) {
    const updated = await studentService.update(payload.id, payload)
    const idx = students.value.findIndex((s) => s.id === payload.id)
    if (idx !== -1) students.value[idx] = updated
    $q.notify({ message: '學生資料已更新', color: 'positive', icon: 'check' })
  } else {
    const created = await studentService.create(payload)
    students.value.push(created)
    $q.notify({ message: '學生新增成功', color: 'positive', icon: 'check' })
  }
  showFormDialog.value = false
}

function confirmArchive(student) {
  $q.dialog({
    title: '封存學生',
    message: `確定要封存「${student.name}」？封存後不會出現在點餐和餐費記錄中，可在封存學生列表恢復。`,
    cancel: { flat: true, label: '取消' },
    ok: { color: 'grey-7', label: '封存' },
    persistent: true
  }).onOk(async () => {
    await studentService.archive(student.id)
    students.value = students.value.filter(s => s.id !== student.id)
    $q.notify({ message: `${student.name} 已封存`, color: 'grey-7', icon: 'archive' })
  })
}


// ── 消費記錄 Dialog ──
const showDetail = ref(false)
const detailStudent = ref(null)
const detailTransactions = ref([])
const detailFilter = ref('all') // 'all' | studentId | 'money'（儲值與退費）

// 封存／已刪除學生的姓名（只供消費記錄顯示，開記錄時才載入一次）
const otherStudentNames = ref({})
let otherStudentNamesLoaded = false
async function ensureOtherStudentNames() {
  if (otherStudentNamesLoaded) return
  try {
    const [archived, deleted] = await Promise.all([
      studentService.getArchived(),
      studentService.getDeleted(),
    ])
    otherStudentNames.value = Object.fromEntries([...archived, ...deleted].map((s) => [s.id, s.name]))
    otherStudentNamesLoaded = true
  } catch {
    // 載入失敗就只顯示在籍學生姓名，不擋記錄
  }
}

function studentName(id) {
  return students.value.find((s) => s.id === id)?.name ?? otherStudentNames.value[id]
}

// 扣款沒有 studentId = 學生已被永久刪除（FK set null）
function txStudentName(tx) {
  if (!tx.studentId) return '(已刪除學生)'
  return studentName(tx.studentId) ?? '(已刪除學生)'
}

// 同家長的孩子：在籍的兄弟姊妹 + 消費紀錄裡出現過的
const detailKids = computed(() => {
  const pid = detailStudent.value?.parentId
  const ids = new Set(students.value.filter((s) => pid && s.parentId === pid).map((s) => s.id))
  for (const tx of detailTransactions.value) {
    if (tx.type === 'deduct' && tx.studentId) ids.add(tx.studentId)
  }
  return [...ids].map((id) => ({ id, name: studentName(id) ?? '(已刪除學生)' }))
})

const detailFilterOptions = computed(() => [
  { label: '全部', value: 'all' },
  ...detailKids.value.map((k) => ({ label: k.name, value: k.id })),
  { label: '儲值與退費', value: 'money' },
])

const filteredDetailTransactions = computed(() => {
  const f = detailFilter.value
  if (f === 'all') return detailTransactions.value
  if (f === 'money') return detailTransactions.value.filter((tx) => tx.type !== 'deduct')
  return detailTransactions.value.filter((tx) => tx.type === 'deduct' && tx.studentId === f)
})

function openDetail(student) {
  detailStudent.value = student
  detailTransactions.value = txByParent.value[student.parentId] || []
  detailFilter.value = 'all'
  showDetail.value = true
  ensureOtherStudentNames()
}

// ── 儲值 Dialog ──
const showTopupDialog = ref(false)
const topupTarget = ref(null)
const topupAmount = ref(200)
const topupNote = ref('')
const topupSaving = ref(false)

function openTopup(student) {
  if (!student?.parentId) {
    $q.notify({ message: '此學生尚未指定家長，請先編輯學生綁定家長後再儲值', color: 'warning', icon: 'warning' })
    return
  }
  topupTarget.value = student
  topupAmount.value = 200
  topupNote.value = ''
  showTopupDialog.value = true
}

async function doTopup() {
  if (topupSaving.value || !topupTarget.value?.parentId) return
  topupSaving.value = true
  try {
    await mealService.topup(
      topupTarget.value.parentId,
      topupAmount.value,
      topupNote.value || `儲值 $${topupAmount.value}`,
    )
    await refreshBalances()
    showTopupDialog.value = false
    $q.notify({
      message: `儲值成功！${topupTarget.value.name} 餘額 $${balances.value[topupTarget.value.parentId]}`,
      color: 'positive',
      icon: 'savings',
    })
  } catch (err) {
    $q.notify({ message: `儲值失敗：${err?.message || err}`, color: 'negative', icon: 'error' })
  } finally {
    topupSaving.value = false
  }
}

// ── 全體升年級 ──
const showPromoteDialog = ref(false)
const promoteNote = ref('')
const promoteConfirmed = ref(false)
const promoting = ref(false)

const promotePreview = computed(() => {
  const gradeCounts = {}
  const archiving = []
  for (const s of students.value) {
    if (s.grade >= 9) {
      archiving.push(s)
    } else {
      gradeCounts[s.grade] = (gradeCounts[s.grade] || 0) + 1
    }
  }
  archiving.sort((a, b) => a.name.localeCompare(b.name, 'zh-TW'))
  const gradeRows = Object.keys(gradeCounts)
    .map(Number)
    .sort((a, b) => a - b)
    .map((g) => ({ from: g, to: g + 1, count: gradeCounts[g] }))
  const promotedTotal = gradeRows.reduce((sum, r) => sum + r.count, 0)

  // 檢查即將封存的 9 年級家長是否帳上有餘額／欠款且沒有更低年級在籍弟妹
  const warningMap = new Map()
  for (const s of archiving) {
    if (!s.parentId) continue
    const bal = balances.value[s.parentId] ?? 0
    if (bal === 0) continue
    const hasYounger = students.value.some((o) => o.parentId === s.parentId && o.grade < 9)
    if (hasYounger) continue
    if (!warningMap.has(s.parentId)) {
      warningMap.set(s.parentId, {
        parentId: s.parentId,
        parentName: s.parentName || '(未指定家長)',
        balance: bal,
        studentNames: [],
      })
    }
    warningMap.get(s.parentId).studentNames.push(s.name)
  }

  return {
    gradeRows,
    promotedTotal,
    archiving,
    balanceWarnings: [...warningMap.values()],
  }
})

function openPromoteDialog() {
  promoteNote.value = ''
  promoteConfirmed.value = false
  showPromoteDialog.value = true
}

async function doPromoteAll() {
  if (promoting.value || !promoteConfirmed.value) return
  promoting.value = true
  try {
    const res = await studentService.promoteAll(promoteNote.value)
    students.value = await studentService.getAll()
    otherStudentNamesLoaded = false
    showPromoteDialog.value = false
    $q.notify({
      message: `升年級完成！已升年級 ${res.promotedCount} 位、封存 9 年級 ${res.archivedCount} 位`,
      color: 'positive',
      icon: 'upgrade',
      timeout: 3500,
    })
  } catch (err) {
    $q.notify({
      message: `升年級失敗：${err?.message || err}`,
      color: 'negative',
      icon: 'error',
      timeout: 4000,
    })
  } finally {
    promoting.value = false
  }
}

// ── 升年級紀錄 ──
const showPromoteLogsDialog = ref(false)
const promoteLogs = ref([])
const promoteLogsLoading = ref(false)

async function openPromoteLogsDialog() {
  showPromoteLogsDialog.value = true
  promoteLogsLoading.value = true
  try {
    promoteLogs.value = await studentService.getPromotionLogs()
  } catch (err) {
    promoteLogs.value = []
    $q.notify({
      message: `載入升年級紀錄失敗：${err?.message || err}`,
      color: 'negative',
      icon: 'error',
    })
  } finally {
    promoteLogsLoading.value = false
  }
}

// ── 匯出 ──
function exportStudents() {
  const data = filtered.value.map((s) => ({
    姓名: s.name,
    年級: gradeText(s.grade),
    學校: s.school || '',
    家長: s.parentName,
    電話: s.phone,
    上課日: s.scheduleDays.map((d) => dayLabel[d]).join('、'),
    剩餘餐費: balances.value[s.parentId] ?? 0,
    備註: s.notes,
  }))
  writeExcel(data, [8, 7, 14, 8, 13, 16, 10, 14], '學生列表', `學生列表_${today()}.xlsx`)
}

function writeExcel(data, colWidths, sheetName, fileName) {
  const ws = XLSX.utils.json_to_sheet(data)
  ws['!cols'] = colWidths.map((w) => ({ wch: w }))
  const wb = XLSX.utils.book_new()
  XLSX.utils.book_append_sheet(wb, ws, sheetName)
  XLSX.writeFile(wb, fileName)
}

function today() {
  return localDate()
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
.toolbar-btn-secondary :deep(.q-icon),
.toolbar-btn-primary :deep(.q-icon) {
  font-size: 16px;
  margin-right: 4px;
}
@media (max-width: 600px) {
  .page-toolbar {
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

/* ── 精簡膠囊篩選列 ── */
.students-filterbar {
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
  width: 210px;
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

/* ── 列表、標籤與手機卡片 ── */
.students-table-wrap {
  border: 1px solid #e6e8ec;
  border-radius: 10px;
  overflow: hidden;
  background-color: #ffffff;
}
.students-table-wrap :deep(thead th) {
  background-color: #f8f9fb;
  color: #5f6672;
  font-weight: 600;
  font-size: 12.5px;
}
.student-mobile-card {
  background-color: #ffffff;
  border: 1px solid #e6e8ec;
  border-radius: 10px;
  padding: 12px 14px;
}
.student-card-footer {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
  margin-top: 10px;
  padding-top: 8px;
  border-top: 1px dashed #e6e8ec;
}
.grade-tag {
  display: inline-flex;
  align-items: center;
  padding: 2px 8px;
  border-radius: 6px;
  font-size: 12px;
  font-weight: 600;
  background-color: #f0f2f5;
  color: #4b525e;
  white-space: nowrap;
}
.day-pill {
  display: inline-flex;
  align-items: center;
  padding: 1px 7px;
  border-radius: 6px;
  font-size: 11.5px;
  font-weight: 600;
  color: var(--q-primary);
  background-color: color-mix(in srgb, var(--q-primary) 9%, white);
  border: 1px solid color-mix(in srgb, var(--q-primary) 26%, white);
  white-space: nowrap;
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
  padding: 0 10px;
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
  width: min(95vw, 500px);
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
.section-mini-label {
  font-size: 12px;
  font-weight: 700;
  color: #5f6672;
  margin-bottom: 2px;
}
.inline-add-btn {
  width: 34px;
  height: 34px;
  min-width: 34px;
  border-radius: 8px;
  background-color: color-mix(in srgb, var(--q-primary) 12%, white);
  color: var(--q-primary);
}
.inline-add-btn:hover {
  background-color: color-mix(in srgb, var(--q-primary) 20%, white);
}
.parent-info-hint {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 4px;
  padding: 6px 10px;
  border-radius: 8px;
  background-color: #f4f6f8;
  font-size: 12px;
  color: #5f6672;
}
.hint-sep {
  opacity: 0.5;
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
.promote-summary-grid {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 8px;
}
.promote-stat-box {
  padding: 10px 12px;
  border-radius: 8px;
  background-color: #f4f6f8;
  border: 1px solid #e6e8ec;
}
.promote-stat-box--archive {
  background-color: #faf6f0;
  border-color: #eedcc4;
}
.promote-grade-list {
  border-top: 1px dashed #e6e8ec;
  padding-top: 6px;
}
.promote-grade-row {
  display: flex;
  align-items: center;
  justify-content: space-between;
  padding: 5px 0;
}
.archive-name-chip {
  display: inline-flex;
  align-items: center;
  padding: 2px 9px;
  border-radius: 999px;
  font-size: 12.5px;
  font-weight: 600;
  background-color: #f0f2f5;
  color: #3c424d;
}
.promote-warning-box {
  padding: 8px 10px;
  border-radius: 8px;
  background-color: #fff8e1;
  border: 1px solid #ffe082;
  color: #7c4d03;
}
.promote-log-exp-header {
  padding: 4px 0;
  min-height: 30px;
  font-size: 12.5px;
  font-weight: 600;
  color: var(--q-primary);
}
.promote-log-details {
  border-top: 1px dashed #e6e8ec;
}
.promote-log-detail-row {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
  padding: 5px 0;
  border-bottom: 1px solid #f0f2f5;
}
.promote-log-detail-row.is-last {
  border-bottom: none;
}
</style>

<style>
/* ── 學生管理暗黑模式 ── */
body.body--dark .page-toolbar {
  background-color: #242526;
  border-color: #3a3b3c;
}
body.body--dark .toolbar-title {
  color: #e4e6eb;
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
body.body--dark .filter-pill {
  background-color: #262729;
  border-color: #3a3b3c;
  color: #b0b3b8;
}
body.body--dark .filter-pill:hover {
  background-color: #303235;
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
body.body--dark .filter-count {
  color: #b0b3b8;
}
body.body--dark .students-table-wrap,
body.body--dark .student-mobile-card,
body.body--dark .empty-state-box {
  background-color: #242526;
  border-color: #3a3b3c;
}
body.body--dark .students-table-wrap thead th {
  background-color: #2b2c2e;
  color: #b0b3b8;
}
body.body--dark .student-card-footer {
  border-color: #3a3b3c;
}
body.body--dark .grade-tag {
  background-color: #303132;
  color: #d0d3d8;
}
body.body--dark .day-pill {
  background-color: color-mix(in srgb, var(--q-primary) 18%, #242526);
  border-color: color-mix(in srgb, var(--q-primary) 45%, #3a3b3c);
}
body.body--dark .balance-pill--positive {
  background-color: rgba(76, 175, 80, 0.18);
  color: #81c784;
}
body.body--dark .balance-pill--warning {
  background-color: rgba(255, 152, 0, 0.2);
  color: #ffb74d;
}
body.body--dark .balance-pill--negative {
  background-color: rgba(244, 67, 54, 0.2);
  color: #e57373;
}
body.body--dark .card-action-btn {
  background-color: #333538;
  color: #e4e6eb;
}
body.body--dark .card-action-btn--primary {
  background-color: color-mix(in srgb, var(--q-primary) 20%, #242526);
  color: var(--q-primary);
}
body.body--dark .row-icon-btn {
  color: #9a9da1;
}
body.body--dark .row-icon-btn:hover {
  background-color: #333538;
  color: var(--q-primary);
}
body.body--dark .row-icon-btn--accent {
  color: var(--q-primary);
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
body.body--dark .modern-dialog-body,
body.body--dark .detail-dialog-scroll {
  background-color: #18191a;
}
body.body--dark .detail-dialog-sticky {
  background-color: #18191a;
  border-bottom-color: #3a3b3c;
}
body.body--dark .modern-dialog-section {
  background-color: #242526;
  border-color: #3a3b3c;
}
body.body--dark .section-mini-label {
  color: #b0b3b8;
}
body.body--dark .inline-add-btn {
  background-color: color-mix(in srgb, var(--q-primary) 20%, #242526);
}
body.body--dark .parent-info-hint {
  background-color: #2b2c2e;
  color: #b0b3b8;
}
body.body--dark .month-chip {
  background-color: #2b2c2e;
  border-color: #3e4042;
  color: #b0b3b8;
}
body.body--dark .month-chip.is-active {
  background-color: var(--q-primary);
  border-color: var(--q-primary);
  color: #18191a;
}
body.body--dark .summary-top-divider,
body.body--dark .tx-entry {
  border-color: #3a3b3c;
}
body.body--dark .tx-kid-tag {
  background-color: color-mix(in srgb, var(--q-primary) 18%, #242526);
}
body.body--dark .promote-stat-box {
  background-color: #2b2c2e;
  border-color: #3a3b3c;
}
body.body--dark .promote-stat-box--archive {
  background-color: rgba(255, 152, 0, 0.12);
  border-color: rgba(255, 152, 0, 0.3);
}
body.body--dark .promote-grade-list,
body.body--dark .promote-log-details,
body.body--dark .promote-log-detail-row {
  border-color: #3a3b3c;
}
body.body--dark .archive-name-chip {
  background-color: #303132;
  color: #e4e6eb;
}
body.body--dark .promote-warning-box {
  background-color: rgba(255, 193, 7, 0.12);
  border-color: rgba(255, 193, 7, 0.32);
  color: #ffd54f;
}
</style>
