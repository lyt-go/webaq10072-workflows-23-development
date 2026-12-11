import { MODULE_BY_KEY } from '@/data/modules'
import { allRows, listRows, resetRows, saveRows } from '@/data/local-store'
import type { ActionResult, EntryRow, ModuleMeta, OverviewResult, PageResult } from '@/data/types'
import { domainFor } from '@/domain'
import { confirmCorrectionBatch, resetCorrectionLedger } from '@/correction/ledger'
import { calculateModuleSecurityScores, analyzeSecurityTrends, detectThreatCategories, generateSecurityReport, type ModuleSecurityScore, type SecurityTrend, type ThreatCategoryBreakdown } from '@/domain/analysis'

const NEGATIVE_ACTIONS = ['撤回', '撤销', '作废', '拒绝', '驳回', '停用', '忽略', '下线', '回滚']

export function moduleMeta(key: string): ModuleMeta {
  const meta = MODULE_BY_KEY.get(key)
  if (!meta) throw new Error(`没有登记名为 ${key} 的业务模块`)
  return meta
}

export function filterRows(rows: EntryRow[], filters: Record<string, string>): EntryRow[] {
  const pairs = Object.entries(filters).filter(([, value]) => value.trim() !== '')
  if (pairs.length === 0) return rows
  return rows.filter((row) => pairs.every(([field, value]) => String(row[field] ?? '').includes(value.trim())))
}

export function listEntries(key: string, filters: Record<string, string> = {}): PageResult {
  const matched = filterRows(listRows(key), filters)
  return { items: matched, total: matched.length, page: 1, size: matched.length }
}

export function createEntry(key: string, values: Record<string, string>): ActionResult {
  const meta = moduleMeta(key)
  const missing = domainFor(key).validate(values)
  if (missing.length) return { ok: false, message: `校验未通过：${missing.join('、')}` }
  const rows = listRows(key)
  const id = Math.max(0, ...rows.map((row) => Number(row.id) || 0)) + 1
  const entry: EntryRow = { id, ...Object.fromEntries(meta.fields.map((field) => [field, values[field]?.trim() ?? ''])), status: meta.statuses[0], pending: true, abnormal: false }
  saveRows(key, [...rows, entry])
  return { ok: true, message: `${meta.entity}已登记` }
}

export function runAction(key: string, id: number, action: string): ActionResult {
  const meta = moduleMeta(key)
  const target = domainFor(key).actionTarget(action)
  if (!target) return { ok: false, message: `${meta.entity}没有登记「${action}」这个动作` }
  const rows = listRows(key)
  const index = rows.findIndex((row) => Number(row.id) === id)
  if (index < 0) return { ok: false, message: `没有找到编号为 ${id} 的${meta.entity}` }
  // 纸本校样更正验收：命中更正申请批次时，由更正台账执行交接闸门与现行效力切换。
  if (key === 'batch' && action === '批量审核') {
    const correctionResult = confirmCorrectionBatch(Number(rows[index].id))
    if (correctionResult) return correctionResult
  }
  const hold = meta.hold
  if (hold && action === hold.action) {
    const link = rows[index][hold.match_field]
    if (!link || listRows(hold.source).some(row => row[hold.match_field] === link && row.status === hold.source_status)) return { ok: false, message: hold.message }
  }
  const lastStatus = meta.statuses[meta.statuses.length - 1]
  const updated: EntryRow = { ...rows[index], status: target, pending: target !== lastStatus && target !== '已确认', abnormal: NEGATIVE_ACTIONS.some((verb) => action.startsWith(verb)) }
  const next = [...rows]; next[index] = updated; saveRows(key, next)
  return { ok: true, message: `${meta.entity}已${action}，当前状态「${target}」` }
}

export function resetModule(key: string): PageResult {
  resetRows(key)
  // 纸本校样更正流程建立在注释审查/批量审核记录之上，重置这两个模块时一并清空更正台账。
  if (key === 'batch' || key === 'comment') resetCorrectionLedger()
  return listEntries(key)
}

function csvCell(value: unknown): string { let text = value === null || value === undefined ? '' : String(value); if (/^[=+@-]/.test(text)) text = `'${text}`; return `"${text.replace(/"/g, '""')}"` }

export function exportEntries(key: string, filters: Record<string, string> = {}): { filename: string; content: string } {
  const meta = moduleMeta(key); const header = ['id', ...meta.fields, 'status']
  const lines = [header.map(csvCell).join(',')]
  for (const row of filterRows(listRows(key), filters)) lines.push([row.id, ...meta.fields.map((field) => row[field] ?? ''), row.status].map(csvCell).join(','))
  return { filename: `${meta.key}.csv`, content: `\uFEFF${lines.join('\n')}` }
}

export function downloadEntries(key: string, filters: Record<string, string> = {}): void {
  const { filename, content } = exportEntries(key, filters)
  const blob = new Blob([content], { type: 'text/csv;charset=utf-8' }); const url = URL.createObjectURL(blob)
  const anchor = document.createElement('a'); anchor.href = url; anchor.download = filename
  document.body.appendChild(anchor); anchor.click(); document.body.removeChild(anchor); URL.revokeObjectURL(url)
}

// ========== 跨模块操作 ==========

export interface CrossModuleReport { generatedAt: string; totalModules: number; totalEntries: number; safeEntries: number; dangerousEntries: number; moduleSummaries: { key: string; name: string; total: number; safe: number; dangerous: number; pending: number }[] }

export function generateCrossModuleReport(): CrossModuleReport {
  const data = allRows()
  const summaries = [...MODULE_BY_KEY.values()].map((meta) => {
    const entries = data[meta.key] ?? []
    return { key: meta.key, name: meta.name, total: entries.length, safe: entries.filter((r) => r.status === '已确认').length, dangerous: entries.filter((r) => r.abnormal).length, pending: entries.filter((r) => r.pending).length }
  })
  return { generatedAt: new Date().toISOString(), totalModules: summaries.length, totalEntries: summaries.reduce((s, m) => s + m.total, 0), safeEntries: summaries.reduce((s, m) => s + m.safe, 0), dangerousEntries: summaries.reduce((s, m) => s + m.dangerous, 0), moduleSummaries: summaries }
}

export function downloadCrossModuleReport(): void {
  const report = generateCrossModuleReport(); const json = JSON.stringify(report, null, 2)
  const blob = new Blob([json], { type: 'application/json' }); const url = URL.createObjectURL(blob)
  const anchor = document.createElement('a'); anchor.href = url; anchor.download = `cross-module-report-${Date.now()}.json`
  document.body.appendChild(anchor); anchor.click(); document.body.removeChild(anchor); URL.revokeObjectURL(url)
}

export interface FullExportData { exportVersion: number; exportedAt: string; repo: string; modules: Record<string, EntryRow[]>; meta: { key: string; name: string; entity: string }[] }

export function exportAllJson(): FullExportData {
  const data = allRows()
  return { exportVersion: 1, exportedAt: new Date().toISOString(), repo: 'inject-filter-desk', modules: data, meta: [...MODULE_BY_KEY.values()].map((m) => ({ key: m.key, name: m.name, entity: m.entity })) }
}

export function downloadAllJson(): void {
  const exportData = exportAllJson(); const json = JSON.stringify(exportData, null, 2)
  const blob = new Blob([json], { type: 'application/json' }); const url = URL.createObjectURL(blob)
  const anchor = document.createElement('a'); anchor.href = url; anchor.download = `full-export-filter-desk-${Date.now()}.json`
  document.body.appendChild(anchor); anchor.click(); document.body.removeChild(anchor); URL.revokeObjectURL(url)
}

// ========== 数据导入 ==========

export interface ImportResult { ok: boolean; importedModules: number; importedEntries: number; skippedEntries: number; errors: string[] }

function sanitizeRow(row: Record<string, unknown>): EntryRow {
  return { id: typeof row.id === 'number' ? row.id : 0, status: typeof row.status === 'string' ? row.status : '草稿', pending: typeof row.pending === 'boolean' ? row.pending : true, abnormal: typeof row.abnormal === 'boolean' ? row.abnormal : false, ...row }
}

export function importFromJson(jsonStr: string): ImportResult {
  const result: ImportResult = { ok: false, importedModules: 0, importedEntries: 0, skippedEntries: 0, errors: [] }
  try {
    const parsed = JSON.parse(jsonStr)
    if (!parsed || typeof parsed !== 'object') { result.errors.push('JSON数据格式无效'); return result }
    const modules = (parsed.modules ?? parsed) as Record<string, unknown>
    const existingData = allRows()
    for (const [key, rows] of Object.entries(modules)) {
      if (!MODULE_BY_KEY.has(key)) { result.errors.push(`模块 ${key} 未登记`); result.skippedEntries += Array.isArray(rows) ? (rows as unknown[]).length : 0; continue }
      if (!Array.isArray(rows)) { result.errors.push(`模块 ${key} 数据格式无效`); result.skippedEntries += 1; continue }
      const existing = existingData[key] ?? []; const existingIds = new Set(existing.map((r) => r.id))
      const sanitized = (rows as Record<string, unknown>[]).map(sanitizeRow)
      const newRows = sanitized.filter((r) => !existingIds.has(r.id))
      saveRows(key, [...existing, ...newRows]); result.importedModules++; result.importedEntries += newRows.length
    }
    result.ok = result.errors.length === 0
  } catch (err) { result.errors.push(`JSON解析异常: ${err instanceof Error ? err.message : String(err)}`) }
  return result
}

// ========== 批量操作 ==========

export function batchRunAction(key: string, action: string): { success: number; failed: number; message: string } {
  const rows = listRows(key); let success = 0; let failed = 0
  for (const row of rows) { const r = runAction(key, Number(row.id), action); if (r.ok) success++; else failed++ }
  return { success, failed, message: `批量${action}: 成功${success}条, 失败${failed}条` }
}

export function batchConfirmAll(): { results: { key: string; name: string; confirmed: number; failed: number }[] } {
  const results: { key: string; name: string; confirmed: number; failed: number }[] = []
  for (const meta of MODULE_BY_KEY.values()) { const batch = batchRunAction(meta.key, '提交确认'); results.push({ key: meta.key, name: meta.name, confirmed: batch.success, failed: batch.failed }) }
  return { results }
}

export function batchResetAll(): void { for (const meta of MODULE_BY_KEY.values()) resetRows(meta.key); resetCorrectionLedger() }

export function downloadCrossModuleCsv(): void {
  const data = allRows(); const header = ['模块', 'ID', '状态', '安全判定', '异常']
  const lines = [header.map(csvCell).join(',')]
  for (const [key, rows] of Object.entries(data)) {
    const meta = MODULE_BY_KEY.get(key); const name = meta?.name ?? key
    for (const row of rows) { const verdict = typeof row['安全判定'] === 'string' ? String(row['安全判定']) : '—'; lines.push([name, row.id, String(row.status), verdict, row.abnormal ? '是' : '否'].map(csvCell).join(',')) }
  }
  const blob = new Blob([`\uFEFF${lines.join('\n')}`], { type: 'text/csv;charset=utf-8' }); const url = URL.createObjectURL(blob)
  const anchor = document.createElement('a'); anchor.href = url; anchor.download = `all-modules-security-${Date.now()}.csv`
  document.body.appendChild(anchor); anchor.click(); document.body.removeChild(anchor); URL.revokeObjectURL(url)
}

export interface SecurityAggregation { module: string; total: number; safe: number; dangerous: number; pending: number; safeRate: number }

export function aggregateSecuritySummary(): SecurityAggregation[] {
  const data = allRows()
  return [...MODULE_BY_KEY.values()].map((meta) => {
    const entries = data[meta.key] ?? []; const safe = entries.filter((r) => String(r['安全判定'] ?? '') === '安全').length
    return { module: meta.name, total: entries.length, safe, dangerous: entries.length - safe, pending: entries.filter((r) => r.pending).length, safeRate: entries.length > 0 ? Math.round((safe / entries.length) * 100) : 0 }
  })
}

export function loadOverview(): OverviewResult {
  const rows = allRows()
  const modules = [...MODULE_BY_KEY.values()].map((meta) => { const entries = rows[meta.key] ?? []; return { name: meta.name, created: entries.length, pending: entries.filter((row) => row.pending).length, abnormal: entries.filter((row) => row.abnormal).length } })
  const cards = [{ label: '业务模块', value: modules.length }, { label: '登记总量', value: modules.reduce((sum, item) => sum + item.created, 0) }, { label: '待处理', value: modules.reduce((sum, item) => sum + item.pending, 0) }, { label: '异常量', value: modules.reduce((sum, item) => sum + item.abnormal, 0) }]
  return { cards, modules }
}

// ========== 安全分析 ==========

export function getSecurityScores(): ModuleSecurityScore[] {
  return calculateModuleSecurityScores()
}

export function getSecurityTrends(): SecurityTrend[] {
  return analyzeSecurityTrends()
}

export function getThreatCategories(): ThreatCategoryBreakdown[] {
  return detectThreatCategories()
}

export function downloadSecurityReport(): void {
  const report = generateSecurityReport()
  const blob = new Blob([report], { type: 'text/plain;charset=utf-8' })
  const url = URL.createObjectURL(blob)
  const anchor = document.createElement('a'); anchor.href = url; anchor.download = `security-report-${Date.now()}.txt`
  document.body.appendChild(anchor); anchor.click(); document.body.removeChild(anchor); URL.revokeObjectURL(url)
}

// ========== 审计追溯 ==========

export interface AuditLogEntry {
  timestamp: string
  module: string
  action: string
  target: string
  operator: string
  result: string
}

export function generateAuditLog(): AuditLogEntry[] {
  const data = allRows()
  const logs: AuditLogEntry[] = []
  for (const [key, rows] of Object.entries(data)) {
    const meta = MODULE_BY_KEY.get(key)
    if (!meta) continue
    for (const row of rows) {
      if (row.status !== '草稿') {
        logs.push({
          timestamp: String(row['登记日期'] ?? new Date().toISOString().split('T')[0]),
          module: meta.key,
          action: meta.actions[0],
          target: String(row[meta.fields[0]] ?? '').substring(0, 40),
          operator: String(row['经手编辑'] ?? '未知'),
          result: row.status,
        })
      }
    }
  }
  return logs.sort((a, b) => b.timestamp.localeCompare(a.timestamp))
}

export function downloadAuditLog(): void {
  const logs = generateAuditLog()
  const header = '时间,模块,操作,目标,操作人,结果'
  const lines = [header, ...logs.map((l) => [l.timestamp, l.module, l.action, l.target, l.operator, l.result].map(csvCell).join(','))]
  const blob = new Blob([`\uFEFF${lines.join('\n')}`], { type: 'text/csv;charset=utf-8' })
  const url = URL.createObjectURL(blob)
  const anchor = document.createElement('a'); anchor.href = url; anchor.download = `audit-log-${Date.now()}.csv`
  document.body.appendChild(anchor); anchor.click(); document.body.removeChild(anchor); URL.revokeObjectURL(url)
}

// ========== 批量安全性检测 ==========

export interface BatchSecurityCheck {
  moduleKey: string
  moduleName: string
  totalEntries: number
  safeEntries: number
  dangerousEntries: number
  pendingEntries: number
  suspiciousEntries: number
  safeRate: number
  threatLevel: 'safe' | 'low' | 'medium' | 'high' | 'critical'
  recommendations: string[]
}

export function runBatchSecurityCheck(): BatchSecurityCheck[] {
  const data = allRows()
  const results: BatchSecurityCheck[] = []
  for (const [, meta] of MODULE_BY_KEY) {
    const entries = data[meta.key] ?? []
    const safe = entries.filter((r: { [x: string]: unknown }) => {
      const v = String(r['安全判定'] ?? '')
      return v === '安全' || v === '放行'
    }).length
    const dangerous = entries.filter((r: { [x: string]: unknown }) => {
      const v = String(r['安全判定'] ?? '')
      return v === '危险' || v === '阻断'
    }).length
    const pending = entries.filter((r: { [x: string]: unknown }) => r.pending).length
    const suspicious = entries.filter((r: { [x: string]: unknown }) => {
      const v = String(r['安全判定'] ?? '')
      return v === '可疑' || v === '需审核'
    }).length
    const total = entries.length
    const safeRate = total > 0 ? Math.round((safe / total) * 100) : 100
    let threatLevel: 'safe' | 'low' | 'medium' | 'high' | 'critical' = 'safe'
    if (dangerous > 5) threatLevel = 'critical'
    else if (dangerous > 2) threatLevel = 'high'
    else if (dangerous > 0) threatLevel = 'medium'
    else if (suspicious > 2) threatLevel = 'low'
    const recommendations: string[] = []
    if (dangerous > 0) recommendations.push(`存在${dangerous}条危险记录需立即处理`)
    if (pending > 3) recommendations.push(`有${pending}条待处理记录搁置`)
    if (total === 0) recommendations.push('模块无数据，建议开始审查')
    if (safeRate < 50) recommendations.push('安全率低于50%，需加强规则覆盖')
    results.push({
      moduleKey: meta.key, moduleName: meta.name,
      totalEntries: total, safeEntries: safe, dangerousEntries: dangerous,
      pendingEntries: pending, suspiciousEntries: suspicious,
      safeRate, threatLevel, recommendations,
    })
  }
  return results.sort((a, b) => a.safeRate - b.safeRate)
}

// ========== 导出安全报告HTML ==========

export function generateSecurityHtmlReport(): string {
  const checks = runBatchSecurityCheck()
  const scores = calculateModuleSecurityScores()
  const trends = analyzeSecurityTrends()
  let html = '<!DOCTYPE html><html><head><meta charset="UTF-8"><title>注入过滤管理台 - 安全报告</title>'
  html += '<style>body{font-family:sans-serif;max-width:1000px;margin:20px auto;padding:20px;background:#f9fafb}'
  html += 'h1{color:#1f2937;border-bottom:2px solid #1f6feb;padding-bottom:10px}'
  html += 'table{border-collapse:collapse;width:100%;margin:10px 0;background:#fff}'
  html += 'th,td{border:1px solid #e5e7eb;padding:8px 12px;text-align:left}'
  html += 'th{background:#f3f4f6}'
  html += '.danger{color:#dc2626}.safe{color:#16a34a}.warn{color:#d97706}'
  html += '</style></head><body>'
  html += '<h1>注入过滤管理台 - 安全态势报告</h1>'
  html += `<p>生成时间: ${new Date().toLocaleString()} | 总模块数: ${scores.length} | 威胁类别: ${detectThreatCategories().length}</p>`
  html += '<h2>模块安全评分</h2><table><tr><th>模块</th><th>评分</th><th>等级</th><th>安全/危险</th><th>建议</th></tr>'
  for (const s of scores) {
    const color = s.grade === 'A' ? 'safe' : s.grade === 'D' || s.grade === 'F' ? 'danger' : 'warn'
    html += `<tr><td>${s.name}</td><td>${s.score}</td><td class="${color}">${s.grade}</td><td>${s.safeEntries}/${s.dangerousEntries}</td><td>${s.recommendations.join('; ')}</td></tr>`
  }
  html += '</table><h2>安全趋势</h2><table><tr><th>日期</th><th>总检查</th><th>安全</th><th>危险</th></tr>'
  for (const t of trends.slice(-10)) {
    html += `<tr><td>${t.date}</td><td>${t.totalChecks}</td><td class="safe">${t.safe}</td><td class="danger">${t.dangerous}</td></tr>`
  }
  html += '</table><p><em>本报告由注入过滤管理台自动生成</em></p></body></html>'
  return html
}

export function downloadSecurityHtmlReport(): void {
  const html = generateSecurityHtmlReport()
  const blob = new Blob([html], { type: 'text/html;charset=utf-8' })
  const url = URL.createObjectURL(blob)
  const anchor = document.createElement('a'); anchor.href = url; anchor.download = `security-report-${Date.now()}.html`
  document.body.appendChild(anchor); anchor.click(); document.body.removeChild(anchor); URL.revokeObjectURL(url)
}