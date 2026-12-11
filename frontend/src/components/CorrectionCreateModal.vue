<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import { listRows } from '@/data/local-store'
import type { EntryRow } from '@/data/types'
import { createCorrection, extractProofLabel, type CorrectionMode, type ProofCorrection } from '@/correction/ledger'

const props = defineProps<{ open: boolean; originalId?: number | null }>()
const emit = defineEmits<{
  (e: 'close'): void
  (e: 'created', correction: ProofCorrection): void
}>()

const commentRows = ref<EntryRow[]>([])
const originalId = ref<number | ''>('')
const correctionId = ref<number | ''>('')
const mode = ref<CorrectionMode>('supersede')
const actor = ref('')
const manuscriptId = ref('')
const error = ref('')
const submitting = ref(false)

const originalRows = computed(() => commentRows.value.slice().sort((a, b) => Number(a.id) - Number(b.id)))
const correctionChoices = computed(() =>
  commentRows.value
    .filter((row) => Number(row.id) !== Number(originalId.value))
    .slice()
    .sort((a, b) => Number(a.id) - Number(b.id)),
)

function snippet(row: EntryRow): string {
  return String(row['注释片段'] ?? '').slice(0, 46)
}

function syncFromOriginal(id: number | '') {
  const row = commentRows.value.find((r) => Number(r.id) === Number(id))
  if (!row) return
  manuscriptId.value = String(row['稿件标识'] ?? '')
  if (!actor.value) actor.value = String(row['经手编辑'] ?? '')
  // 默认选中同一稿件下的更正校样（如乙桌说明）。
  const sameManuscript = commentRows.value.filter(
    (r) => Number(r.id) !== Number(row.id) && String(r['稿件标识'] ?? '') === String(row['稿件标识'] ?? ''),
  )
  const preferred =
    sameManuscript.find((r) => String(r['校样角色'] ?? '') === '更正校样') ??
    sameManuscript.find((r) => extractProofLabel(String(r['注释片段'] ?? '')) !== extractProofLabel(String(row['注释片段'] ?? ''))) ??
    sameManuscript[sameManuscript.length - 1]
  if (preferred) correctionId.value = Number(preferred.id)
}

watch(
  () => props.open,
  (open) => {
    if (!open) return
    error.value = ''
    submitting.value = false
    commentRows.value = listRows('comment')
    actor.value = ''
    manuscriptId.value = ''
    mode.value = 'supersede'
    originalId.value = props.originalId ?? (commentRows.value.find((r) => String(r['校样角色'] ?? '') === '原校样')?.id as number | undefined) ?? ''
    correctionId.value = ''
    if (originalId.value !== '') syncFromOriginal(originalId.value)
  },
  { immediate: true },
)

watch(originalId, (id) => {
  correctionId.value = ''
  if (id !== '') syncFromOriginal(id)
})

function submit() {
  error.value = ''
  if (originalId.value === '') {
    error.value = '请选择原纸本校样（原校样注释记录）'
    return
  }
  if (correctionId.value === '') {
    error.value = '请选择更正校样（更正为乙桌的说明记录）'
    return
  }
  if (!manuscriptId.value.trim()) {
    error.value = '请填写稿件标识'
    return
  }
  submitting.value = true
  try {
    const correction = createCorrection({
      originalCommentId: Number(originalId.value),
      correctionCommentId: Number(correctionId.value),
      mode: mode.value,
      actor: actor.value,
      manuscriptId: manuscriptId.value.trim(),
    })
    emit('created', correction)
  } catch (cause) {
    error.value = cause instanceof Error ? cause.message : '更正申请登记失败'
  } finally {
    submitting.value = false
  }
}
</script>

<template>
  <div v-if="open" class="modal-backdrop" data-testid="correction-create-modal" @click.self="emit('close')">
    <form class="modal correction-modal" @submit.prevent="submit">
      <h3>发起纸本校样更正</h3>
      <p class="modal-hint">更正人从原校样发起更正，关联已审查的更正校样，并选择原验收的交接策略。</p>

      <label class="create-field">
        <span>原纸本校样（甲桌原校样 · 注释审查记录）</span>
        <select v-model="originalId" data-testid="correction-original">
          <option value="" disabled>请选择原校样</option>
          <option v-for="row in originalRows" :key="row.id" :value="Number(row.id)">
            #{{ row.id }}｜{{ row.status }}｜{{ snippet(row) }}
          </option>
        </select>
      </label>

      <label class="create-field">
        <span>更正校样（更正为乙桌的说明 · 注释审查记录）</span>
        <select v-model="correctionId" data-testid="correction-target">
          <option value="" disabled>请选择更正校样</option>
          <option v-for="row in correctionChoices" :key="row.id" :value="Number(row.id)">
            #{{ row.id }}｜{{ row.status }}｜{{ snippet(row) }}
          </option>
        </select>
      </label>

      <div class="correction-form-row">
        <label class="create-field">
          <span>稿件标识</span>
          <input v-model="manuscriptId" data-testid="correction-manuscript" placeholder="如 NK-BOX-2026-01" />
        </label>
        <label class="create-field">
          <span>更正人</span>
          <input v-model="actor" data-testid="correction-actor" placeholder="更正人姓名" />
        </label>
      </div>

      <fieldset class="mode-fieldset">
        <legend>原验收交接策略（同一稿件同时只保留一份现行验收结论）</legend>
        <label class="mode-option" :class="{ active: mode === 'supersede' }">
          <input v-model="mode" type="radio" name="correction-mode" value="supersede" data-testid="correction-mode-supersede" />
          <span>
            <strong>受理即退出</strong>
            <em>更正正式受理时让原验收退出当前效力，留作历史，等新验收确认。</em>
          </span>
        </label>
        <label class="mode-option" :class="{ active: mode === 'return' }">
          <input v-model="mode" type="radio" name="correction-mode" value="return" data-testid="correction-mode-return" />
          <span>
            <strong>交回后办理</strong>
            <em>保留原验收当前效力，等原经办人交回原验收后再办理更正；交回前更正只能待办。</em>
          </span>
        </label>
      </fieldset>

      <p v-if="error" class="error-text correction-error" role="alert" data-testid="correction-create-error">{{ error }}</p>

      <div class="page-actions">
        <button class="btn" type="button" data-testid="correction-create-cancel" @click="emit('close')">取消</button>
        <button class="btn primary" type="submit" data-testid="submit-correction" :disabled="submitting">
          {{ submitting ? '提交中…' : '发起更正申请' }}
        </button>
      </div>
    </form>
  </div>
</template>
