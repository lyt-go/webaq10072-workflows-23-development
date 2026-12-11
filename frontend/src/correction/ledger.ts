import { listRows, saveRows } from '@/data/local-store'
import type { ActionResult, EntryRow } from '@/data/types'

/**
 * 纸本校样更正台账。
 *
 * 把注释审查中的原纸本校样（南库箱签·甲桌）、更正校样（乙桌说明）与批量审核中的
 * 原验收、更正验收串成一条「正式更正 → 原验收交接 → 新验收确认」的流程。
 *
 * 业务不变量：
 * - 同一稿件同时只能有一份「现行有效」的验收结论；
 * - 原已经办理过的核对事实（已确认的批次与当时实读依据）始终保留可查；
 * - 策略 supersede：更正正式受理时原验收即退出当前效力（留作历史）；
 * - 策略 return：原验收保留当前效力，原经办人交回后才允许确认更正验收；
 * - 原验收退出/交回均幂等，不能重复退出。
 *
 * 这里只办理纸本校样记录与验收流转，不改变任何实际过滤规则。
 */

const STORAGE_KEY = 'inject-filter-desk:proof-correction:v1'

export type CorrectionMode = 'supersede' | 'return'
export type CorrectionState = '待受理' | '更正待办' | '已确认' | '已撤回'

export interface CorrectionEvent {
  id: string
  at: string
  action: string
  detail: string
}

export interface ProofCorrection {
  id: string
  manuscriptId: string
  title: string
  mode: CorrectionMode
  modeLabel: string
  actor: string
  originalCommentId: number
  correctionCommentId: number
  originalBatchId: number
  correctionBatchId: number
  originalLabel: string
  newLabel: string
  state: CorrectionState
  createdAt: string
  acceptedAt?: string
  returnedAt?: string
  originalExitedAt?: string
  confirmedAt?: string
  events: CorrectionEvent[]
}

export interface CorrectionLedger {
  version: 1
  cases: ProofCorrection[]
}

function nowIso(): string {
  return new Date().toISOString()
}

function eventId(): string {
  return globalThis.crypto?.randomUUID?.() ?? `ev-${Date.now()}-${Math.random().toString(36).slice(2)}`
}

function emptyLedger(): CorrectionLedger {
  return { version: 1, cases: [] }
}

export function readCorrectionLedger(): CorrectionLedger {
  if (typeof window === 'undefined' || !window.localStorage) return emptyLedger()
  const raw = window.localStorage.getItem(STORAGE_KEY)
  if (!raw) return emptyLedger()
  try {
    const parsed = JSON.parse(raw) as Partial<CorrectionLedger>
    if (parsed.version !== 1 || !Array.isArray(parsed.cases)) throw new Error('correction ledger format invalid')
    return { version: 1, cases: parsed.cases as ProofCorrection[] }
  } catch {
    return emptyLedger()
  }
}

function writeCorrectionLedger(ledger: CorrectionLedger): void {
  if (typeof window !== 'undefined' && window.localStorage) {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(ledger))
  }
}

export function resetCorrectionLedger(): void {
  writeCorrectionLedger(emptyLedger())
}

export function listCorrections(): ProofCorrection[] {
  return readCorrectionLedger().cases.slice().sort((a, b) => b.createdAt.localeCompare(a.createdAt))
}

export function getCorrection(id: string): ProofCorrection | undefined {
  return readCorrectionLedger().cases.find((c) => c.id === id)
}

export function findCorrectionByBatchId(batchId: number): ProofCorrection | undefined {
  return readCorrectionLedger().cases.find((c) => c.correctionBatchId === batchId)
}

function appendEvent(c: ProofCorrection, action: string, detail: string): void {
  c.events.push({ id: eventId(), at: nowIso(), action, detail })
}

/** 从纸本校样原文中提取箱签普通标签字样（如 <strong>甲桌</strong> 中的甲桌）。 */
export function extractProofLabel(text: unknown): string {
  const s = String(text ?? '')
  const strong = s.match(/<strong[^>]*>([\s\S]*?)<\/strong>/i)
  if (strong && strong[1].trim()) return strong[1].trim()
  // 更正语境优先取“更正为/改为”之后的新标签。
  const corrected = s.match(/(?:更正为|改为|改成|变更为|更新为)\s*([甲乙丙丁戊己庚辛壬癸][桌席])/)
  if (corrected) return corrected[1]
  const labeled = s.match(/标签(?:字样)?[：:]?\s*([甲乙丙丁戊己庚辛壬癸][桌席])/)
  if (labeled) return labeled[1]
  const label = s.match(/[甲乙丙丁戊己庚辛壬癸][桌席]/)
  return label ? label[0] : ''
}

export function findCommentRow(id: number | string | undefined | null): EntryRow | undefined {
  if (id === undefined || id === null || id === '' || Number.isNaN(Number(id))) return undefined
  return listRows('comment').find((r) => Number(r.id) === Number(id))
}

export interface EvidenceBundle {
  batchRow: EntryRow | null
  primary: EntryRow | null
  candidates: EntryRow[]
}

/**
 * 为批量审核记录解析「验收依据」对应的注释审查纸本校样。
 * 优先显式关联字段，其次按稿件标识与标签字样匹配。
 */
export function resolveEvidence(batchRow: EntryRow | null | undefined): EvidenceBundle {
  if (!batchRow) return { batchRow: null, primary: null, candidates: listRows('comment') }
  const isCorrectionRow = Boolean(batchRow['更正编号'] || batchRow['更正申请'] === '是')
  const linkKeys = isCorrectionRow
    ? ['关联更正校样', '验收依据注释ID', '关联原校样', '关联注释ID']
    : ['验收依据注释ID', '关联原校样', '关联注释ID', '关联更正校样']
  const explicit = linkKeys
    .map((key) => findCommentRow(batchRow[key] as string | number | undefined))
    .find((row): row is EntryRow => Boolean(row))
  const manuscript = String(batchRow['稿件标识'] ?? '').trim()
  const label = extractProofLabel(
    `${String(batchRow['箱签字样'] ?? '')} ${String(batchRow['备注'] ?? '')} ${String(batchRow['审批范围'] ?? '')}`,
  )
  const sameManuscript = manuscript
    ? listRows('comment').filter((r) => String(r['稿件标识'] ?? '').trim() === manuscript)
    : []
  let primary = explicit ?? null
  if (!primary && label) {
    // 按标签吻合度在同稿件校样中选最匹配的一条：显式标签字段 > 原文 strong 标记 > 文本包含。
    const score = (row: EntryRow): number => {
      let value = 0
      if (String(row['标签字样'] ?? '') === label) value += 100
      const text = `${String(row['注释片段'] ?? '')} ${String(row['包含语句'] ?? '')} ${String(row['备注'] ?? '')}`
      if (new RegExp(`<strong[^>]*>\\s*${label}\\s*</strong>`, 'i').test(text)) value += 50
      if (text.includes(label)) value += 10
      if (String(row['校样角色'] ?? '') === '原校样' && label === '甲桌') value += 5
      return value
    }
    const ranked = sameManuscript.slice().sort((a, b) => score(b) - score(a))
    if (ranked[0] && score(ranked[0]) > 0) primary = ranked[0]
  }
  if (!primary) {
    primary = sameManuscript.find((r) => String(r['校样角色'] ?? '') === '原校样') ?? sameManuscript[0] ?? null
  }
  return { batchRow, primary, candidates: sameManuscript.length ? sameManuscript : listRows('comment') }
}

function resolveOriginalBatch(manuscriptId: string, originalComment: EntryRow): EntryRow | undefined {
  const rows = listRows('batch')
  const byLink = rows.find(
    (r) =>
      String(r['验收依据注释ID'] ?? '') === String(originalComment.id) ||
      String(r['关联原校样'] ?? '') === String(originalComment.id),
  )
  if (byLink) return byLink
  const label = extractProofLabel(`${String(originalComment['注释片段'] ?? '')} ${String(originalComment['标签字样'] ?? '')}`)
  const same = rows.filter((r) => String(r['稿件标识'] ?? '').trim() === manuscriptId)
  const tagged = same.filter(
    (r) =>
      String(r['校样角色'] ?? '') === '原校样' ||
      (Boolean(label) && String(r['备注'] ?? '').includes(label)),
  )
  const confirmedTagged = tagged
    .filter((r) => r.status === '已确认')
    .sort((a, b) => Number(b.id) - Number(a.id))
  if (confirmedTagged[0]) return confirmedTagged[0]
  const confirmedOther = same
    .filter((r) => r.status === '已确认' && !r['更正编号'])
    .sort((a, b) => Number(b.id) - Number(a.id))
  if (confirmedOther[0]) return confirmedOther[0]
  return same.slice().sort((a, b) => Number(b.id) - Number(a.id))[0]
}

export interface CreateCorrectionInput {
  originalCommentId: number
  correctionCommentId: number
  mode: CorrectionMode
  actor?: string
  manuscriptId?: string
  title?: string
}

function nextCaseId(ledger: CorrectionLedger): string {
  const maxSeq = ledger.cases.reduce((max, c) => {
    const tail = c.id.split('-').pop() ?? '0'
    return Math.max(max, Number(tail) || 0)
  }, 0)
  const d = new Date()
  const ymd = `${d.getFullYear()}${String(d.getMonth() + 1).padStart(2, '0')}${String(d.getDate()).padStart(2, '0')}`
  return `GZ-${ymd}-${String(maxSeq + 1).padStart(3, '0')}`
}

/** 更正人从原校样发起更正：登记更正申请批次行，并建立更正案件。 */
export function createCorrection(input: CreateCorrectionInput): ProofCorrection {
  const original = findCommentRow(input.originalCommentId)
  const correction = findCommentRow(input.correctionCommentId)
  if (!original) throw new Error('没有找到原校样的注释审查记录')
  if (!correction) throw new Error('没有找到更正校样的注释审查记录')
  if (Number(original.id) === Number(correction.id)) throw new Error('更正校样不能与原校样是同一条记录')
  if (input.mode !== 'supersede' && input.mode !== 'return') throw new Error('请选择更正受理策略')

  const ledger = readCorrectionLedger()
  const id = nextCaseId(ledger)
  const manuscriptId =
    input.manuscriptId?.trim() || String(original['稿件标识'] ?? '').trim() || `MANUSCRIPT-${original.id}`
  const originalLabel =
    String(original['标签字样'] ?? '') || extractProofLabel(String(original['注释片段'] ?? '')) || '原标签'
  const newLabel =
    String(correction['标签字样'] ?? '') || extractProofLabel(String(correction['注释片段'] ?? '')) || '新标签'
  const actor = input.actor?.trim() || String(original['经手编辑'] ?? '').trim() || '更正人'
  const title =
    input.title?.trim() ||
    `${String(original['纸本校样'] ?? '纸本校样')}更正：${originalLabel}→${newLabel}`

  const batches = listRows('batch')
  const correctionBatchId = Math.max(0, ...batches.map((r) => Number(r.id) || 0)) + 1
  const originalBatch = resolveOriginalBatch(manuscriptId, original)
  const now = nowIso()

  const correctionRow: EntryRow = {
    id: correctionBatchId,
    status: '待确认',
    pending: true,
    abnormal: false,
    审批范围: '注释审查',
    审批结果: '通过',
    审批时刻: now,
    稿件标识: manuscriptId,
    经手编辑: actor,
    登记日期: now.slice(0, 10),
    备注: `纸本校样更正验收申请（${id}）：${originalLabel}更正为${newLabel}；更正校样见注释审查#${correction.id}，原校样#${original.id}`,
    验收效力: '更正待办',
    更正编号: id,
    更正申请: '是',
    关联原验收: originalBatch ? String(originalBatch.id) : '',
    关联原校样: String(original.id),
    关联更正校样: String(correction.id),
    箱签字样: newLabel,
    校样角色: '更正校样',
  }

  const nextBatches = [...batches, correctionRow]
  if (originalBatch) {
    const idx = nextBatches.findIndex((r) => Number(r.id) === Number(originalBatch.id))
    if (idx >= 0) {
      const tagged: EntryRow = { ...nextBatches[idx] }
      tagged['更正编号'] = id
      tagged['关联原校样'] = String(original.id)
      tagged['验收依据注释ID'] = String(original.id)
      if (!tagged['箱签字样']) tagged['箱签字样'] = originalLabel
      if (!tagged['校样角色']) tagged['校样角色'] = '原校样'
      if (!tagged['验收效力']) tagged['验收效力'] = tagged.status === '已确认' ? '现行有效' : '草稿未生效'
      if (!tagged['交回状态']) tagged['交回状态'] = '未交回'
      nextBatches[idx] = tagged
    }
  }
  saveRows('batch', nextBatches)

  const c: ProofCorrection = {
    id,
    manuscriptId,
    title,
    mode: input.mode,
    modeLabel:
      input.mode === 'supersede'
        ? '更正正式受理时原验收退出当前效力，留作历史，等新验收确认'
        : '保留原验收当前效力，等原经办人交回原验收后再办理更正',
    actor,
    originalCommentId: Number(original.id),
    correctionCommentId: Number(correction.id),
    originalBatchId: originalBatch ? Number(originalBatch.id) : 0,
    correctionBatchId,
    originalLabel,
    newLabel,
    state: '待受理',
    createdAt: now,
    events: [],
  }
  appendEvent(
    c,
    '发起更正',
    `更正人 ${actor} 从原校样注释#${original.id}（${originalLabel}）发起更正，更正校样注释#${correction.id}（${newLabel}）；策略：${c.modeLabel}`,
  )
  ledger.cases.push(c)
  writeCorrectionLedger(ledger)
  return c
}

/** 把原验收批次标记为退出当前效力（幂等：已退出时只保留一次退出事实）。 */
function exitOriginalBatch(c: ProofCorrection, reason: string): void {
  // 复制数组后再落盘，保证列表层拿到新的数组引用并刷新视图。
  const rows = listRows('batch').slice()
  const idx = rows.findIndex((r) => Number(r.id) === c.originalBatchId)
  if (idx < 0) return
  const at = nowIso()
  const row = { ...rows[idx] }
  const alreadyExited = String(row['验收效力'] ?? '').includes('已退出')
  row['验收效力'] = '已退出（历史）'
  row['退出时刻'] = at
  row['退出原因'] = reason
  rows[idx] = row
  saveRows('batch', rows)
  if (!alreadyExited && !c.originalExitedAt) c.originalExitedAt = at
}

/** 更正正式受理：按策略决定原验收是否立即退出当前效力。 */
export function acceptCorrection(caseId: string, actor = '受理员'): ProofCorrection {
  const ledger = readCorrectionLedger()
  const c = ledger.cases.find((x) => x.id === caseId)
  if (!c) throw new Error('没有找到这笔更正申请')
  if (c.state !== '待受理') throw new Error('这笔更正已经正式受理，不能重复受理')
  c.state = '更正待办'
  c.acceptedAt = nowIso()
  appendEvent(c, '正式受理', `${actor} 正式受理更正 ${c.id}；受理策略：${c.modeLabel}`)
  if (c.mode === 'supersede') {
    exitOriginalBatch(c, '更正正式受理：原验收退出当前效力，留作历史，等待乙桌新验收确认')
    appendEvent(
      c,
      '原验收退出效力',
      `原${c.originalLabel}验收（批量审核#${c.originalBatchId || '—'}）自更正受理起退出当前效力；已办核对事实与当时实读依据保留可查`,
    )
  } else {
    appendEvent(
      c,
      '保留原验收效力',
      `策略为交回后办理：原${c.originalLabel}验收（批量审核#${c.originalBatchId || '—'}）继续保持现行有效，等待原经办人交回第一次验收`,
    )
  }
  writeCorrectionLedger(ledger)
  return c
}

export interface ReturnResult {
  ok: true
  duplicated: boolean
  message: string
}

/** 原经办人实际完成原验收交回；已退出的原验收不会再退出一次。 */
export function returnOriginalAcceptance(caseId: string, actor = '原经办人'): ReturnResult {
  const ledger = readCorrectionLedger()
  const c = ledger.cases.find((x) => x.id === caseId)
  if (!c) throw new Error('没有找到这笔更正申请')
  if (c.state === '待受理') throw new Error('更正尚未正式受理，暂不办理原验收交回')
  const rows = listRows('batch').slice()
  const idx = rows.findIndex((r) => Number(r.id) === c.originalBatchId)
  if (idx < 0) throw new Error('没有找到原验收批次记录')

  const alreadyReturned = String(rows[idx]['交回状态'] ?? '') === '已交回' || Boolean(c.returnedAt)
  if (!alreadyReturned) {
    const at = nowIso()
    rows[idx] = { ...rows[idx], 交回状态: '已交回', 交回时刻: at }
    saveRows('batch', rows)
    c.returnedAt = at
    appendEvent(c, '交回原验收', `${actor} 实际完成第一次验收（${c.originalLabel}，批量审核#${c.originalBatchId}）的交回`)
    if (c.mode === 'supersede') {
      appendEvent(
        c,
        '交回登记（不重复退出）',
        '原验收已在更正正式受理时退出当前效力；本次交回仅登记实物交接，不再退出一次',
      )
    } else {
      appendEvent(c, '交回完成', '原验收已交回，尚未办完的乙桌更正验收可沿原申请确认')
    }
  } else {
    appendEvent(c, '交回重复登记', '原验收交回此前已登记，本次不重复办理，也不重复退出')
  }
  writeCorrectionLedger(ledger)
  return {
    ok: true,
    duplicated: alreadyReturned,
    message: alreadyReturned
      ? '原验收交回已登记，不重复办理'
      : `原${c.originalLabel}验收交回已登记，${c.newLabel}更正验收可沿原申请确认`,
  }
}

/**
 * 批量审核确认动作的更正闸门。
 * 若该批次不是任何更正案件的申请批次，返回 undefined，交由通用流转处理。
 * 返回 ActionResult 时表示已由本函数完成（或拦截）这次确认。
 */
export function confirmCorrectionBatch(batchId: number): ActionResult | undefined {
  const linked = findCorrectionByBatchId(batchId)
  if (!linked) return undefined
  let c = getCorrection(linked.id)
  if (!c) return { ok: false, message: '更正案件台账中找不到这笔更正申请' }

  const rows = listRows('batch').slice()
  const idx = rows.findIndex((r) => Number(r.id) === batchId)
  if (idx < 0) return { ok: false, message: `没有找到编号为 ${batchId} 的批量审核记录` }

  if (c.state === '已确认' && String(rows[idx].status) === '已确认') {
    return { ok: true, message: `更正 ${c.id} 的${c.newLabel}验收已经实际确认，清单保留该笔已确认记录` }
  }

  // 若办理时跳过了显式受理，沿原申请补齐正式受理（策略决定原验收是否已退出）。
  if (c.state === '待受理') {
    try {
      c = acceptCorrection(c.id)
    } catch (cause) {
      return { ok: false, message: cause instanceof Error ? cause.message : '更正受理失败' }
    }
  }

  // 策略 return：原经办人未交回第一次验收前，更正验收不得实际确认。
  if (c.mode === 'return' && !c.returnedAt) {
    return {
      ok: false,
      message: `原经办人尚未交回第一次（${c.originalLabel}）验收：${c.newLabel}更正验收只能保留更正待办，不能确认，清单也不会出现假装已确认的${c.newLabel}验收记录`,
    }
  }

  const at = nowIso()
  rows[idx] = {
    ...rows[idx],
    status: '已确认',
    pending: false,
    abnormal: false,
    审批结果: '通过',
    验收效力: '现行有效',
    确认时刻: at,
  }

  const ledger = readCorrectionLedger()
  const lc = ledger.cases.find((x) => x.id === c.id)
  if (!lc) return { ok: false, message: '更正案件台账读取失败' }
  let originalSwitched = false
  const originalIndex = rows.findIndex((r) => Number(r.id) === lc.originalBatchId)
  if (originalIndex >= 0) {
    const originalRow = rows[originalIndex]
    const stillCurrent =
      originalRow.status === '已确认' && !String(originalRow['验收效力'] ?? '').includes('已退出')
    if (stillCurrent) {
      rows[originalIndex] = {
        ...originalRow,
        验收效力: '已退出（历史）',
        退出时刻: at,
        退出原因: `${lc.newLabel}更正验收实际确认，当前有效结论切换为${lc.newLabel}；原${lc.originalLabel}验收留作历史`,
      }
      originalSwitched = true
      if (!lc.originalExitedAt) lc.originalExitedAt = at
    }
  }
  saveRows('batch', rows)

  lc.state = '已确认'
  lc.confirmedAt = at
  appendEvent(
    lc,
    '确认更正验收',
    `验收员从批量审核打开更正申请并实际确认：${lc.newLabel}（对应更正校样注释#${lc.correctionCommentId}）成为当前有效验收结论`,
  )
  if (originalSwitched) {
    appendEvent(
      lc,
      '原验收转为历史',
      `原${lc.originalLabel}验收（批量审核#${lc.originalBatchId}）不再具有现行效力；当时的实读依据仍可回看`,
    )
  }
  writeCorrectionLedger(ledger)

  return {
    ok: true,
    message: `更正验收已实际确认：当前有效为${lc.newLabel}及其对应原校样；旧${lc.originalLabel}甲桌验收仍可回看当时的实读依据`,
  }
}
