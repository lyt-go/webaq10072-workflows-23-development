<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import { runAction } from '@/api/local-service'
import { listRows } from '@/data/local-store'
import type { EntryRow } from '@/data/types'
import EvidenceDialog from '@/components/EvidenceDialog.vue'
import {
  acceptCorrection,
  getCorrection,
  returnOriginalAcceptance,
  type ProofCorrection,
} from '@/correction/ledger'

const props = defineProps<{ open: boolean; caseId: string | null }>()
const emit = defineEmits<{
  (e: 'close'): void
  (e: 'changed'): void
}>()

const correction = ref<ProofCorrection | null>(null)
const error = ref('')
const notice = ref('')
const busy = ref(false)
const evidenceKind = ref<'original' | 'correction' | null>(null)

const originalBatch = ref<EntryRow | null>(null)
const correctionBatch = ref<EntryRow | null>(null)
const originalComment = ref<EntryRow | null>(null)
const correctionComment = ref<EntryRow | null>(null)

function load() {
  error.value = ''
  notice.value = ''
  correction.value = props.caseId ? getCorrection(props.caseId) ?? null : null
  const batches = listRows('batch')
  const comments = listRows('comment')
  const c = correction.value
  originalBatch.value = c ? batches.find((r) => Number(r.id) === c.originalBatchId) ?? null : null
  correctionBatch.value = c ? batches.find((r) => Number(r.id) === c.correctionBatchId) ?? null : null
  originalComment.value = c ? comments.find((r) => Number(r.id) === c.originalCommentId) ?? null : null
  correctionComment.value = c ? comments.find((r) => Number(r.id) === c.correctionCommentId) ?? null : null
}

watch(
  () => [props.open, props.caseId],
  () => {
    evidenceKind.value = null
    if (props.open) load()
  },
  { immediate: true },
)

const gateBlocked = computed(
  () => correction.value?.mode === 'return' && !correction.value.returnedAt && correction.value.state !== '已确认',
)

const originalReturnText = computed(() => {
  const c = correction.value
  if (!c) return '未交回'
  if (String(originalBatch.value?.['交回状态'] ?? '') === '已交回' || c.returnedAt) return '已交回'
  return '未交回'
})

function refreshAfterAction(message: string) {
  load()
  notice.value = message
  emit('changed')
}

function accept() {
  if (!correction.value || busy.value) return
  busy.value = true
  error.value = ''
  try {
    acceptCorrection(correction.value.id)
    refreshAfterAction('更正已正式受理，原验收交接策略已执行')
  } catch (cause) {
    error.value = cause instanceof Error ? cause.message : '受理失败'
  } finally {
    busy.value = false
  }
}

function returnBack() {
  if (!correction.value || busy.value) return
  busy.value = true
  error.value = ''
  try {
    const result = returnOriginalAcceptance(correction.value.id)
    refreshAfterAction(result.message)
  } catch (cause) {
    error.value = cause instanceof Error ? cause.message : '交回登记失败'
  } finally {
    busy.value = false
  }
}

async function confirmAcceptance() {
  if (!correction.value || busy.value) return
  busy.value = true
  error.value = ''
  try {
    const result = await runAction('batch', correction.value.correctionBatchId, '批量审核')
    if (!result.ok) {
      error.value = result.message
      load()
      emit('changed')
      return
    }
    refreshAfterAction(result.message)
  } finally {
    busy.value = false
  }
}

const evidenceBatchRow = computed<EntryRow | null>(() =>
  evidenceKind.value === 'correction' ? correctionBatch.value : originalBatch.value,
)
const evidenceCommentRow = computed<EntryRow | null>(() =>
  evidenceKind.value === 'correction' ? correctionComment.value : originalComment.value,
)
</script>

<template>
  <div
    v-if="open && correction"
    class="modal-backdrop"
    data-testid="correction-detail-modal"
    @click.self="emit('close')"
  >
    <div class="modal correction-detail-modal" role="dialog" aria-modal="true" aria-label="纸本校样更正申请">
      <header class="evidence-head">
        <div>
          <h3>更正申请 {{ correction.id }}</h3>
          <p class="evidence-sub">{{ correction.title }} · 稿件 {{ correction.manuscriptId }}</p>
        </div>
        <button class="btn ghost" type="button" data-testid="correction-detail-close" @click="emit('close')">关闭</button>
      </header>

      <div class="correction-detail-grid">
        <section class="correction-facts">
          <div class="fact-row"><span>更正状态</span><b :data-testid="`correction-state-${correction.id}`">{{ correction.state }}</b></div>
          <div class="fact-row"><span>受理策略</span><b>{{ correction.modeLabel }}</b></div>
          <div class="fact-row"><span>更正人</span><b>{{ correction.actor }}</b></div>
          <div class="fact-row"><span>标签流转</span><b>{{ correction.originalLabel }} → {{ correction.newLabel }}</b></div>
          <div class="fact-row">
            <span>原验收（甲桌）</span>
            <b>
              批量审核#{{ correction.originalBatchId || '—' }} ·
              {{ originalBatch?.status ?? '无批次' }} ·
              {{ String(originalBatch?.['验收效力'] ?? '未标记') }} ·
              交回：{{ originalReturnText }}
            </b>
          </div>
          <div class="fact-row">
            <span>更正验收（乙桌）</span>
            <b>
              批量审核#{{ correction.correctionBatchId }} ·
              {{ correctionBatch?.status ?? '—' }} ·
              {{ String(correctionBatch?.['验收效力'] ?? '未标记') }}
            </b>
          </div>
        </section>

        <section class="correction-actions">
          <p v-if="gateBlocked" class="gate-hint" data-testid="correction-gate-hint">
            原经办人尚未交回第一次（{{ correction.originalLabel }}）验收：更正验收只能保留待办，确认会被拦截，清单不会出现已确认的{{ correction.newLabel }}记录。
          </p>
          <p v-if="error" class="error-text correction-error" role="alert" data-testid="correction-detail-error">{{ error }}</p>
          <p v-if="notice" class="notice-text" role="status" data-testid="correction-detail-notice">{{ notice }}</p>

          <button
            v-if="correction.state === '待受理'"
            class="btn primary"
            type="button"
            :data-testid="`correction-accept-${correction.id}`"
            :disabled="busy"
            @click="accept"
          >正式受理</button>
          <button
            v-if="correction.state !== '待受理'"
            class="btn"
            type="button"
            :data-testid="`correction-return-${correction.id}`"
            :disabled="busy"
            @click="returnBack"
          >交回原验收</button>
          <button
            v-if="correction.state !== '已确认'"
            class="btn primary"
            type="button"
            :data-testid="`correction-confirm-${correction.id}`"
            :disabled="busy"
            @click="confirmAcceptance"
          >确认{{ correction.newLabel }}验收</button>
          <button
            class="btn"
            type="button"
            :data-testid="`correction-evidence-original-${correction.id}`"
            @click="evidenceKind = 'original'"
          >查看{{ correction.originalLabel }}实读依据</button>
          <button
            class="btn"
            type="button"
            :data-testid="`correction-evidence-correction-${correction.id}`"
            @click="evidenceKind = 'correction'"
          >查看{{ correction.newLabel }}校样依据</button>
        </section>
      </div>

      <section class="event-timeline" aria-label="办理经过">
        <h4>办理经过（已办核对事实留痕）</h4>
        <ol>
          <li v-for="event in correction.events" :key="event.id" :data-testid="`correction-event-${event.id}`">
            <time>{{ event.at.replace('T', ' ').slice(0, 19) }}</time>
            <b>{{ event.action }}</b>
            <span>{{ event.detail }}</span>
          </li>
        </ol>
      </section>
    </div>

    <EvidenceDialog
      :open="evidenceKind !== null"
      :batch-row="evidenceBatchRow"
      :comment-row="evidenceCommentRow"
      @close="evidenceKind = null"
    />
  </div>
</template>
