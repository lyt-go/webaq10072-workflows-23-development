<script setup lang="ts">
import { computed, onMounted, ref } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { downloadEntries, runAction } from '@/api/local-service'
import { listRows } from '@/data/local-store'
import type { EntryRow } from '@/data/types'
import CorrectionCreateModal from '@/components/CorrectionCreateModal.vue'
import CorrectionDetailModal from '@/components/CorrectionDetailModal.vue'
import EvidenceDialog from '@/components/EvidenceDialog.vue'
import {
  acceptCorrection,
  listCorrections,
  returnOriginalAcceptance,
  type ProofCorrection,
} from '@/correction/ledger'

const route = useRoute()
const router = useRouter()

const cases = ref<ProofCorrection[]>([])
const notice = ref('')
const error = ref('')
const showCreate = ref(false)
const createOriginalId = ref<number | null>(null)
const detailCaseId = ref<string | null>(null)
const showDetail = ref(false)
const evidenceKind = ref<{ caseId: string; kind: 'original' | 'correction' } | null>(null)

function refresh() {
  cases.value = listCorrections()
}

onMounted(() => {
  refresh()
  const original = route.query.original
  if (original) {
    createOriginalId.value = Number(original)
    showCreate.value = true
  }
  const caseId = route.query.case
  if (caseId) {
    detailCaseId.value = String(caseId)
    showDetail.value = true
  }
})

const stats = computed(() => ({
  total: cases.value.length,
  pendingAccept: cases.value.filter((c) => c.state === '待受理').length,
  todo: cases.value.filter((c) => c.state === '更正待办').length,
  confirmed: cases.value.filter((c) => c.state === '已确认').length,
}))

function onCreated(c: ProofCorrection) {
  showCreate.value = false
  createOriginalId.value = null
  refresh()
  detailCaseId.value = c.id
  showDetail.value = true
  router.replace({ query: { case: c.id } })
}

function onDetailClose() {
  showDetail.value = false
  router.replace({ query: {} })
  refresh()
}

function onDetailChanged() {
  refresh()
}

function cardAction(c: ProofCorrection, action: 'accept' | 'return' | 'confirm') {
  error.value = ''
  notice.value = ''
  try {
    if (action === 'accept') {
      acceptCorrection(c.id)
      notice.value = `更正 ${c.id} 已正式受理`
    } else if (action === 'return') {
      const result = returnOriginalAcceptance(c.id)
      notice.value = result.message
    } else {
      const result = runAction('batch', c.correctionBatchId, '批量审核')
      if (!result.ok) {
        error.value = result.message
      } else {
        notice.value = result.message
      }
      refresh()
      return
    }
    refresh()
  } catch (cause) {
    error.value = cause instanceof Error ? cause.message : '办理失败'
  }
}

function downloadChecklist() {
  error.value = ''
  try {
    downloadEntries('batch')
    notice.value = '已下载批量审核清单（含验收效力与更正编号列）'
  } catch (cause) {
    error.value = cause instanceof Error ? cause.message : '清单下载失败'
  }
}

function evidenceRows(c: ProofCorrection, kind: 'original' | 'correction'): { batch: EntryRow | null; comment: EntryRow | null } {
  const batches = listRows('batch')
  const comments = listRows('comment')
  const batchId = kind === 'original' ? c.originalBatchId : c.correctionBatchId
  const commentId = kind === 'original' ? c.originalCommentId : c.correctionCommentId
  return {
    batch: batches.find((r) => Number(r.id) === batchId) ?? null,
    comment: comments.find((r) => Number(r.id) === commentId) ?? null,
  }
}

const evidenceData = computed(() => {
  if (!evidenceKind.value) return { batch: null, comment: null }
  const c = cases.value.find((x) => x.id === evidenceKind.value?.caseId) ?? listCorrections().find((x) => x.id === evidenceKind.value?.caseId)
  if (!c) return { batch: null, comment: null }
  return evidenceRows(c, evidenceKind.value.kind)
})
</script>

<template>
  <section class="page correction-page" data-testid="correction-desk">
    <header class="page-head">
      <div>
        <h2>纸本校样更正</h2>
        <p class="page-desc">
          从注释审查里的原校样发起正式更正，按策略办理原验收交接，再由批量审核实际确认乙桌验收；
          同一稿件同时只有一份现行验收结论，旧甲桌核对事实与实读依据永久留痕。仅办理纸本校样记录，不改变过滤规则。
        </p>
      </div>
      <div class="page-actions">
        <button class="btn primary" type="button" data-testid="desk-start-correction" @click="showCreate = true">发起更正</button>
        <button class="btn" type="button" data-testid="desk-download-list" @click="downloadChecklist">下载批量审核清单</button>
        <RouterLink class="btn" to="/batch">打开批量审核</RouterLink>
        <RouterLink class="btn" to="/comment">打开注释审查</RouterLink>
      </div>
    </header>

    <div class="stat-row">
      <article class="stat-card"><span class="stat-label">更正案件</span><strong class="stat-value" data-testid="desk-stat-total">{{ stats.total }}</strong></article>
      <article class="stat-card"><span class="stat-label">待正式受理</span><strong class="stat-value" data-testid="desk-stat-pending-accept">{{ stats.pendingAccept }}</strong></article>
      <article class="stat-card"><span class="stat-label">更正待办</span><strong class="stat-value" data-testid="desk-stat-todo">{{ stats.todo }}</strong></article>
      <article class="stat-card"><span class="stat-label">乙桌已确认</span><strong class="stat-value" data-testid="desk-stat-confirmed">{{ stats.confirmed }}</strong></article>
    </div>

    <p v-if="notice" class="correction-notice" role="status" data-testid="desk-notice">{{ notice }}</p>
    <p v-if="error" class="error-text correction-error" role="alert" data-testid="desk-error">{{ error }}</p>

    <div class="policy-explain" data-testid="policy-explain">
      <div class="policy-card">
        <h3>策略一 · 受理即退出</h3>
        <p>更正正式受理时，原甲桌验收立即退出当前效力并留作历史；即使原经办人尚未交回，另一位验收员也可在批量审核实际确认乙桌验收。原验收之后交回只登记交接，不会再退出一次。</p>
      </div>
      <div class="policy-card">
        <h3>策略二 · 交回后办理</h3>
        <p>更正受理后原甲桌验收仍保持现行效力；原经办人交回第一次验收前，更正验收只能保留待办，批量审核的确认会被拦截，下载清单中不会出现假装已确认的乙桌记录。交回后沿原申请确认即可。</p>
      </div>
    </div>

    <div v-if="!cases.length" class="empty-state correction-empty" data-testid="correction-empty">
      暂无纸本校样更正案件。可在「注释审查」的原校样行点击「发起更正」，或点击上方「发起更正」。
    </div>

    <article
      v-for="c in cases"
      :key="c.id"
      class="correction-card"
      :data-testid="`correction-card-${c.id}`"
      :data-state="c.state"
    >
      <header class="correction-card-head">
        <div>
          <h3>{{ c.id }} · {{ c.title }}</h3>
          <p class="correction-card-meta">稿件 {{ c.manuscriptId }} · 更正人 {{ c.actor }} · {{ c.createdAt.replace('T', ' ').slice(0, 16) }}</p>
        </div>
        <span class="correction-state-tag" :class="`state-${c.state}`" data-testid="card-state">{{ c.state }}</span>
      </header>

      <div class="correction-card-body">
        <div class="flow-labels">
          <span class="label-chip old">{{ c.originalLabel }} 原校样#{{ c.originalCommentId }} / 原验收#{{ c.originalBatchId || '—' }}</span>
          <span class="flow-arrow">→</span>
          <span class="label-chip new">{{ c.newLabel }} 更正校样#{{ c.correctionCommentId }} / 更正验收#{{ c.correctionBatchId }}</span>
        </div>
        <p class="mode-line">策略：{{ c.modeLabel }}</p>

        <div class="correction-card-actions">
          <button class="btn primary" type="button" :data-testid="`card-accept-${c.id}`" v-if="c.state === '待受理'" @click="cardAction(c, 'accept')">正式受理</button>
          <button class="btn" type="button" :data-testid="`card-return-${c.id}`" v-if="c.state !== '待受理'" @click="cardAction(c, 'return')">交回原验收</button>
          <button class="btn primary" type="button" :data-testid="`card-confirm-${c.id}`" v-if="c.state !== '已确认'" @click="cardAction(c, 'confirm')">确认{{ c.newLabel }}验收</button>
          <button class="btn" type="button" :data-testid="`card-detail-${c.id}`" @click="detailCaseId = c.id; showDetail = true">打开更正申请</button>
          <button class="btn" type="button" :data-testid="`card-evidence-original-${c.id}`" @click="evidenceKind = { caseId: c.id, kind: 'original' }">查看{{ c.originalLabel }}实读依据</button>
          <button class="btn" type="button" :data-testid="`card-evidence-correction-${c.id}`" @click="evidenceKind = { caseId: c.id, kind: 'correction' }">查看{{ c.newLabel }}校样依据</button>
        </div>

        <ol class="event-timeline compact">
          <li v-for="event in c.events.slice(-4)" :key="event.id">
            <time>{{ event.at.replace('T', ' ').slice(5, 19) }}</time>
            <b>{{ event.action }}</b>
            <span>{{ event.detail }}</span>
          </li>
        </ol>
      </div>
    </article>

    <CorrectionCreateModal
      :open="showCreate"
      :original-id="createOriginalId"
      @close="showCreate = false; createOriginalId = null"
      @created="onCreated"
    />
    <CorrectionDetailModal
      :open="showDetail"
      :case-id="detailCaseId"
      @close="onDetailClose"
      @changed="onDetailChanged"
    />
    <EvidenceDialog
      :open="evidenceKind !== null"
      :batch-row="evidenceData.batch"
      :comment-row="evidenceData.comment"
      @close="evidenceKind = null"
    />
  </section>
</template>
