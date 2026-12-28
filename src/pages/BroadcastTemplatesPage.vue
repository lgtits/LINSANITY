<template>
  <q-page padding>
    <q-inner-loading :showing="loading" label="載入中..." />

    <!-- ══ 第一列：柔和工具列卡片 ══ -->
    <div class="page-toolbar q-mb-md">
      <div class="toolbar-left">
        <span class="toolbar-title">訊息模板</span>
        <span class="status-pill">
          <span class="status-dot" />
          共 {{ templates.length }} 個
        </span>
      </div>

      <div class="toolbar-actions">
        <q-btn
          unelevated
          no-caps
          color="primary"
          icon="add"
          label="新增模板"
          class="toolbar-btn-primary"
          @click="openAdd"
        />
      </div>
    </div>

    <!-- 空狀態 -->
    <div v-if="!loading && !templates.length" class="empty-state-box">
      <q-icon name="description" size="52px" class="q-mb-sm text-grey-5" />
      <div class="text-subtitle1 text-grey-7">尚無模板，點擊右上角「新增模板」</div>
    </div>

    <!-- 模板列表 -->
    <div v-else class="row q-col-gutter-md">
      <div
        v-for="tpl in templates"
        :key="tpl.id"
        class="col-12 col-sm-6 col-md-4"
      >
        <div class="tpl-card">
          <div class="tpl-card-body">
            <div class="text-subtitle2 text-weight-bold q-mb-xs">{{ tpl.name }}</div>
            <div class="text-body2 text-grey-7" style="white-space: pre-line; line-height: 1.65">
              {{ tpl.content }}
            </div>
          </div>
          <div class="tpl-card-footer">
            <q-btn
              unelevated
              no-caps
              dense
              icon="edit"
              label="編輯"
              class="card-action-btn card-action-btn--primary"
              @click="openEdit(tpl)"
            />
            <q-space />
            <q-btn
              flat
              round
              dense
              size="sm"
              icon="delete_outline"
              class="row-icon-btn row-icon-btn--danger"
              @click="confirmDelete(tpl)"
            >
              <q-tooltip>刪除模板</q-tooltip>
            </q-btn>
          </div>
        </div>
      </div>
    </div>

    <!-- ══════ 新增 / 編輯模板 Dialog（統一分區圓角白卡風格）══════ -->
    <q-dialog v-model="showDialog" persistent>
      <q-card class="modern-dialog-card">
        <q-card-section class="modern-dialog-header">
          <span class="text-subtitle1 text-weight-bold">{{ isEdit ? '編輯模板' : '新增模板' }}</span>
          <q-space />
          <q-btn icon="close" flat round dense size="sm" class="text-grey-6" v-close-popup />
        </q-card-section>

        <q-form @submit.prevent="saveTemplate">
          <q-card-section class="modern-dialog-body">
            <div class="modern-dialog-section q-gutter-y-sm">
              <q-input
                v-model="form.name"
                label="模板名稱 *"
                outlined
                dense
                autofocus
                :rules="[v => !!v || '請填寫名稱']"
              />
              <q-input
                v-model="form.content"
                type="textarea"
                rows="6"
                label="訊息內容 *"
                outlined
                counter
                maxlength="500"
                :rules="[v => !!v || '請填寫訊息內容']"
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
  </q-page>
</template>

<script setup>
import { ref, onMounted } from 'vue'
import { useQuasar } from 'quasar'
import { broadcastService } from '../services/broadcastService'

const $q = useQuasar()

const loading = ref(true)
const templates = ref([])
const showDialog = ref(false)
const isEdit = ref(false)
const form = ref({ name: '', content: '' })

onMounted(async () => {
  try {
    templates.value = await broadcastService.getTemplates()
  } finally {
    loading.value = false
  }
})

function openAdd() {
  isEdit.value = false
  form.value = { name: '', content: '' }
  showDialog.value = true
}

function openEdit(tpl) {
  isEdit.value = true
  form.value = { ...tpl }
  showDialog.value = true
}

async function saveTemplate() {
  if (isEdit.value) {
    const updated = await broadcastService.updateTemplate(form.value.id, {
      name: form.value.name,
      content: form.value.content
    })
    const idx = templates.value.findIndex(t => t.id === form.value.id)
    if (idx !== -1) templates.value[idx] = updated
    $q.notify({ message: '模板已更新', color: 'positive', icon: 'check' })
  } else {
    const created = await broadcastService.createTemplate({
      name: form.value.name,
      content: form.value.content
    })
    templates.value.push(created)
    $q.notify({ message: '模板已新增', color: 'positive', icon: 'check' })
  }
  showDialog.value = false
}

function confirmDelete(tpl) {
  $q.dialog({
    title: '刪除模板',
    message: `確定要刪除「${tpl.name}」？`,
    cancel: { flat: true, label: '取消' },
    ok: { color: 'negative', label: '刪除' },
    persistent: true
  }).onOk(async () => {
    await broadcastService.deleteTemplate(tpl.id)
    templates.value = templates.value.filter(t => t.id !== tpl.id)
    $q.notify({ message: '模板已刪除', color: 'grey-7', icon: 'delete' })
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

/* ── 模板卡片 ── */
.tpl-card {
  display: flex;
  flex-direction: column;
  height: 100%;
  background-color: #ffffff;
  border: 1px solid #e6e8ec;
  border-radius: 10px;
  overflow: hidden;
}
.tpl-card-body {
  padding: 14px;
  flex: 1 1 auto;
}
.tpl-card-footer {
  display: flex;
  align-items: center;
  padding: 8px 12px;
  background-color: #f8f9fb;
  border-top: 1px solid #eaedf2;
}
.card-action-btn {
  height: 28px;
  min-height: 28px;
  padding: 0 10px;
  border-radius: 7px;
  font-size: 12px;
  font-weight: 600;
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
  width: min(95vw, 480px);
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
body.body--dark .tpl-card {
  background-color: #242526;
  border-color: #3a3b3c;
}
body.body--dark .tpl-card-footer {
  background-color: #2b2c2e;
  border-color: #3a3b3c;
}
</style>
