<script setup lang="ts">
import { computed } from 'vue'
import type { EntryRow } from '@/data/types'
import { extractProofLabel, resolveEvidence } from '@/correction/ledger'

/**
 * 批量审核「验收依据」弹窗。
 * 纸本校样原文只通过 Vue 文本插值（textContent）呈现，
 * 因此原文里的 <strong>甲桌</strong> 只会照原样显示为字符串，
 * 弹窗正文不会生成任何 strong 元素，也不会执行/渲染其中的标签。
 */
const props = defineProps<{
  open: boolean
  batchRow?: EntryRow | null
  commentRow?: EntryRow | null
}>()

const emit = defineEmits<{ (e: 'close'): void }>()

const bundle = computed(() => resolveEvidence(props.commentRow ? null : props.batchRow ?? null))
const evidence = computed<EntryRow | null>(() => props.commentRow ?? bundle.value.primary)
const plainLabel = computed(() => extractProofLabel(String(evidence.value?.['标签字样'] ?? '')) || extractProofLabel(String(evidence.value?.['注释片段'] ?? '')))
const proofText = computed(() => {
  const row = evidence.value
  if (!row) return ''
  const fragment = String(row['注释片段'] ?? '')
  const statement = String(row['包含语句'] ?? '')
  return statement && statement !== '无代码' ? `${fragment}\n\n包含语句：${statement}` : fragment
})
</script>

<template>
  <div
    v-if="open && (batchRow || commentRow)"
    class="modal-backdrop evidence-backdrop"
    data-testid="evidence-dialog"
    @click.self="emit('close')"
  >
    <div class="modal evidence-modal" role="dialog" aria-modal="true" aria-label="纸本校样验收依据">
      <header class="evidence-head">
        <div>
          <h3>纸本校样验收依据</h3>
          <p class="evidence-sub">批量审核核对纸本样张时实际读取的注释审查记录，原文照录、不做标签渲染。</p>
        </div>
        <button class="btn ghost" type="button" data-testid="evidence-close" @click="emit('close')">关闭</button>
      </header>

      <div v-if="batchRow" class="evidence-meta" data-testid="evidence-meta">
        <span>批量审核记录 #{{ batchRow.id }}</span>
        <span>稿件标识：{{ batchRow['稿件标识'] ?? '—' }}</span>
        <span>审批结果：{{ batchRow['审批结果'] ?? '—' }}</span>
        <span>当前状态：{{ batchRow.status }}</span>
        <span v-if="batchRow['验收效力']">验收效力：{{ batchRow['验收效力'] }}</span>
      </div>

      <div v-if="evidence" class="evidence-proof" data-testid="evidence-content">
        <div class="evidence-label-row">
          <span class="evidence-label-caption">箱签普通标签字样（实读）：</span>
          <span class="box-label" data-testid="evidence-label">{{ plainLabel || '（未识别到标签字样）' }}</span>
        </div>
        <p class="evidence-source">
          注释审查记录 #{{ evidence.id }} · {{ evidence['经手编辑'] ?? '未知' }} · 登记于 {{ evidence['登记日期'] ?? '—' }}
          <span v-if="evidence['校样角色']"> · {{ evidence['校样角色'] }}</span>
        </p>
        <pre class="proof-text" data-testid="evidence-body">{{ proofText }}</pre>
        <p v-if="evidence['备注']" class="evidence-note">核对备注：{{ evidence['备注'] }}</p>
      </div>
      <div v-else class="empty-state" data-testid="evidence-empty">未找到该验收关联的注释审查纸本校样记录</div>
    </div>
  </div>
</template>
