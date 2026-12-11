<template>
  <section class="page" :data-module="meta.key">
    <header class="page-head">
      <div>
        <h2>{{ meta.name }}</h2>
        <p class="page-desc">{{ meta.desc }}</p>
      </div>
      <div class="page-actions">
        <button class="btn primary" data-testid="open-create" type="button" @click="openCreate">登记{{ meta.entity }}</button>
        <button class="btn" data-testid="export" type="button" @click="exportRows">导出{{ meta.name }}清单</button>
        <button class="btn" type="button" @click="batchConfirm">批量提交确认</button>
        <button class="btn" type="button" @click="resetCurrentModule">重置本模块</button>
      </div>
    </header>

    <div class="stat-row">
      <article v-for="item in stats" :key="item.label" class="stat-card">
        <span class="stat-label">{{ item.label }}</span>
        <strong class="stat-value">{{ item.value }}</strong>
      </article>
    </div>

    <p class="status-legend">
      <span v-for="item in statusSummary" :key="item.status" class="legend-item">{{ item.status }}：{{ item.count }}</span>
    </p>

    <form class="filter-bar" @submit.prevent="reload">
      <label v-for="field in filterFields" :key="field" class="filter-item">
        <span>{{ field }}</span>
        <input v-model="filters[field]" :data-testid="`filter-${field}`" :placeholder="`按${field}检索`" />
      </label>
      <button class="btn" data-testid="query" type="submit">查询</button>
      <button class="btn ghost" data-testid="reset" type="button" @click="resetFilters">重置条件</button>
    </form>

    <div class="table-scroll"><table class="data-table">
      <thead>
        <tr>
          <th v-for="column in meta.fields" :key="column">{{ column }}</th>
          <th>当前状态</th>
          <th>可执行动作</th>
        </tr>
      </thead>
      <tbody>
        <tr v-for="row in rows" :key="String(row.id)" :data-testid="`row-${row.id}`" :data-status="String(row.status)">
          <td v-for="column in meta.fields" :key="column">{{ row[column] ?? '—' }}</td>
          <td>{{ row.status }}</td>
          <td class="row-actions">
            <button v-for="action in meta.actions" :key="action" class="link" type="button"
              :data-testid="`action-${row.id}-${action}`" @click="runAction(action, row)">{{ action }}</button>
            <template v-if="meta.key === 'batch'">
              <button class="link evidence-link" type="button"
                :data-testid="`evidence-button-${row.id}`" @click="openEvidence(row)">验收依据</button>
              <button v-if="row['更正编号']" class="link correction-link" type="button"
                :data-testid="`correction-open-${row.id}`"
                @click="openCorrectionDetail(String(row['更正编号']))">更正申请</button>
            </template>
            <template v-else-if="meta.key === 'comment'">
              <button class="link correction-link" type="button"
                :data-testid="`start-correction-${row.id}`"
                @click="openCreateCorrection(row)">发起更正</button>
            </template>
          </td>
        </tr>
        <tr v-if="!rows.length">
          <td :colspan="meta.fields.length + 2" class="empty-state">暂无{{ meta.name }}数据，可先登记{{ meta.entity }}</td>
        </tr>
      </tbody>
    </table></div>

    <div v-if="showCreate" class="modal-backdrop" data-testid="create-modal">
      <form class="modal" @submit.prevent="submitCreate">
        <h3>登记{{ meta.entity }}</h3>
        <label v-for="field in meta.fields" :key="field" class="create-field">
          <span>{{ field }}</span>
          <input v-model="createValues[field]" :data-testid="`create-${field}`"
            :required="meta.fields.slice(0, 3).includes(field)" />
        </label>
        <div class="page-actions">
          <button class="btn" type="button" @click="showCreate = false">取消</button>
          <button class="btn primary" data-testid="submit-create" type="submit" :disabled="creating">
            {{ creating ? '提交中…' : '确认登记' }}
          </button>
        </div>
      </form>
    </div>

    <EvidenceDialog :open="!!evidenceRow" :batch-row="evidenceRow" @close="evidenceRow = null" />
    <CorrectionCreateModal
      :open="showCorrectionCreate"
      :original-id="createOriginalId"
      @close="showCorrectionCreate = false; createOriginalId = null"
      @created="onCorrectionCreated"
    />
    <CorrectionDetailModal
      :open="showCorrectionDetail"
      :case-id="detailCaseId"
      @close="showCorrectionDetail = false; detailCaseId = null"
      @changed="reload"
    />

    <footer class="page-foot">
      <span>共 {{ total }} 条{{ meta.name }}记录</span>
      <span v-if="errorMessage" class="error-text" role="alert" data-testid="page-error">{{ errorMessage }}</span>
    </footer>
  </section>
</template>

<script setup lang="ts">
import { computed, onMounted, ref } from 'vue'
import { createEntry, downloadEntries, listEntries, moduleMeta, runAction as applyAction, batchRunAction, resetModule } from '@/api/local-service'
import type { EntryRow } from '@/data/types'
import EvidenceDialog from '@/components/EvidenceDialog.vue'
import CorrectionCreateModal from '@/components/CorrectionCreateModal.vue'
import CorrectionDetailModal from '@/components/CorrectionDetailModal.vue'
import type { ProofCorrection } from '@/correction/ledger'

const props = defineProps<{ moduleKey: string }>()
const meta = moduleMeta(props.moduleKey)
const rows = ref<EntryRow[]>([])
const total = ref(0)
const errorMessage = ref('')
const filters = ref<Record<string, string>>({})
const filterFields = meta.fields.slice(0, 3)
const showCreate = ref(false)
const creating = ref(false)
const createValues = ref<Record<string, string>>({})

// 纸本校样更正 / 验收依据（仅注释审查与批量审核模块使用）
const evidenceRow = ref<EntryRow | null>(null)
const showCorrectionCreate = ref(false)
const createOriginalId = ref<number | null>(null)
const showCorrectionDetail = ref(false)
const detailCaseId = ref<string | null>(null)

function openEvidence(row: EntryRow) {
  errorMessage.value = ''
  evidenceRow.value = row
}

function openCreateCorrection(row: EntryRow) {
  errorMessage.value = ''
  createOriginalId.value = Number(row.id)
  showCorrectionCreate.value = true
}

function openCorrectionDetail(caseId: string) {
  errorMessage.value = ''
  detailCaseId.value = caseId
  showCorrectionDetail.value = true
}

function onCorrectionCreated(correction: ProofCorrection) {
  showCorrectionCreate.value = false
  createOriginalId.value = null
  detailCaseId.value = correction.id
  showCorrectionDetail.value = true
  void reload()
}

const stats = computed(() => [
  { label: meta.metrics[0], value: total.value },
  { label: meta.metrics[1], value: rows.value.filter((row) => row.status === meta.statuses[1]).length },
  { label: meta.metrics[2], value: rows.value.filter((row) => row.status === (meta.statuses.includes('已确认') ? '已确认' : meta.statuses[meta.statuses.length - 1])).length },
])

const statusSummary = computed(() =>
  meta.statuses.map((status) => ({ status, count: rows.value.filter((row) => String(row.status) === status).length })),
)

function resetFilters() { filters.value = {}; void reload() }

async function exportRows() {
  errorMessage.value = ''
  try { await downloadEntries(meta.key, filters.value) } catch (error) { errorMessage.value = error instanceof Error ? error.message : '导出失败' }
}

function openCreate() { createValues.value = Object.fromEntries(meta.fields.map((field) => [field, ''])); errorMessage.value = ''; showCreate.value = true }

async function submitCreate() {
  creating.value = true; errorMessage.value = ''
  try { const result = await createEntry(meta.key, createValues.value); if (!result.ok) throw new Error(result.message); showCreate.value = false; await reload() }
  catch (error) { errorMessage.value = error instanceof Error ? error.message : '登记失败' }
  finally { creating.value = false }
}

async function runAction(action: string, row: EntryRow) {
  errorMessage.value = ''
  try { const result = await applyAction(meta.key, Number(row.id), action); if (!result.ok) throw new Error(result.message); await reload() }
  catch (error) { errorMessage.value = error instanceof Error ? error.message : '操作失败' }
}

async function batchConfirm() {
  errorMessage.value = ''
  try { const result = await batchRunAction(meta.key, '提交确认'); errorMessage.value = result.message; await reload() }
  catch (error) { errorMessage.value = error instanceof Error ? error.message : '批量确认失败' }
}

async function resetCurrentModule() {
  if (confirm(`确定要重置${meta.name}模块为初始示例数据吗？`)) { resetModule(meta.key); await reload() }
}

let requestNumber = 0
async function reload() {
  const current = ++requestNumber; errorMessage.value = ''
  try { const payload = await listEntries(meta.key, filters.value); if (current !== requestNumber) return; rows.value = payload.items; total.value = payload.total }
  catch (error) { if (current === requestNumber) errorMessage.value = error instanceof Error ? error.message : '业务列表读取失败' }
}

onMounted(reload)
</script>