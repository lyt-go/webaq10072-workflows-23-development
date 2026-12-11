/* 自行编写的端到端核验脚本：覆盖任务描述的全部流程分支。 */
const { createRequire } = require('module')
const requireGlobal = createRequire('/usr/local/lib/node_modules/')
const { chromium } = requireGlobal('playwright')
const fs = require('fs')
const path = require('path')

const BASE = process.env.BASE_URL || 'http://127.0.0.1:5199'
const DL_DIR = '/workspace/verify/downloads'
fs.mkdirSync(DL_DIR, { recursive: true })

let passed = 0
const failures = []
function check(name, cond, extra = '') {
  if (cond) { passed++; console.log(`  PASS  ${name}`) }
  else { failures.push(`${name} ${extra}`); console.log(`  FAIL  ${name} ${extra}`) }
}

function parseCsv(text) {
  if (text.charCodeAt(0) === 0xfeff) text = text.slice(1)
  const rows = []
  let row = [], cur = '', q = false
  for (let i = 0; i < text.length; i++) {
    const ch = text[i]
    if (q) {
      if (ch === '"') { if (text[i + 1] === '"') { cur += '"'; i++ } else q = false }
      else cur += ch
    } else if (ch === '"') q = true
    else if (ch === ',') { row.push(cur); cur = '' }
    else if (ch === '\n') { row.push(cur); rows.push(row); row = []; cur = '' }
    else if (ch !== '\r') cur += ch
  }
  if (cur !== '' || row.length) { row.push(cur); rows.push(row) }
  const header = rows[0] || []
  return rows.slice(1).filter((r) => r.some((c) => c !== '')).map((r) =>
    Object.fromEntries(header.map((h, i) => [h, r[i] ?? ''])))
}

async function downloadCsv(page, testid = 'export') {
  const [download] = await Promise.all([
    page.waitForEvent('download', { timeout: 20000 }),
    page.click(`[data-testid="${testid}"]`),
  ])
  const file = path.join(DL_DIR, `list-${Date.now()}-${Math.random().toString(36).slice(2, 7)}.csv`)
  await download.saveAs(file)
  return { file, rows: parseCsv(fs.readFileSync(file, 'utf8')) }
}

async function entries(page) {
  return page.evaluate(() => JSON.parse(localStorage.getItem('inject-filter-desk:entries') || '{}'))
}
async function correctionLedger(page) {
  return page.evaluate(() => JSON.parse(localStorage.getItem('inject-filter-desk:proof-correction:v1') || '{"cases":[]}'))
}
const isoPast = () => new Date(Date.now() - 3600_000).toISOString()
const today = () => new Date().toISOString().slice(0, 10)

async function freshPage(browser) {
  const context = await browser.newContext({ viewport: { width: 1440, height: 960 } })
  const page = await context.newPage()
  const consoleErrors = []
  page.on('console', (msg) => { if (msg.type() === 'error') consoleErrors.push(msg.text()) })
  page.on('pageerror', (err) => consoleErrors.push('PAGEERROR: ' + err.message))
  return { context, page, consoleErrors }
}

async function fillComment(page, values) {
  await page.click('[data-testid="open-create"]')
  await page.waitForSelector('[data-testid="create-modal"]')
  for (const [field, value] of Object.entries(values)) {
    await page.fill(`[data-testid="create-${field}"]`, value)
  }
  await page.click('[data-testid="submit-create"]')
  await page.waitForSelector('[data-testid="create-modal"]', { state: 'detached' })
}

async function fillBatch(page, values) {
  await page.click('[data-testid="open-create"]')
  await page.waitForSelector('[data-testid="create-modal"]')
  for (const [field, value] of Object.entries(values)) {
    await page.fill(`[data-testid="create-${field}"]`, value)
  }
  await page.click('[data-testid="submit-create"]')
  await page.waitForSelector('[data-testid="create-modal"]', { state: 'detached' })
}

async function startCorrectionFromComment(page, originalId, mode) {
  await page.goto(`${BASE}/comment`)
  await page.waitForSelector(`[data-testid="row-${originalId}"]`)
  await page.click(`[data-testid="start-correction-${originalId}"]`)
  await page.waitForSelector('[data-testid="correction-create-modal"]')
  await page.check(`[data-testid="correction-mode-${mode}"]`)
  await page.click('[data-testid="submit-correction"]')
  await page.waitForSelector('[data-testid="correction-detail-modal"]')
  return page.evaluate(() => {
    const l = JSON.parse(localStorage.getItem('inject-filter-desk:proof-correction:v1'))
    const c = l.cases[l.cases.length - 1]
    return { id: c.id, correctionBatchId: c.correctionBatchId, originalBatchId: c.originalBatchId }
  })
}

(async () => {
  const browser = await chromium.launch({ headless: true })

  // ========== S1：验收依据安全渲染 + 种子基线 + CSV 含效力列 ==========
  console.log('\n[S1] 批量审核打开原纸本校样验收依据（安全渲染）')
  {
    const { context, page, consoleErrors } = await freshPage(browser)
    await page.goto(`${BASE}/batch`)
    await page.waitForSelector('[data-testid="row-101"]')
    await page.click('[data-testid="evidence-button-101"]')
    await page.waitForSelector('[data-testid="evidence-dialog"]:visible')
    const body = page.locator('[data-testid="evidence-body"]')
    await body.waitFor()
    check('验收依据弹窗内正文不生成 strong 元素', await page.locator('[data-testid="evidence-dialog"] strong').count() === 0)
    check('evidence-body 内 strong 数量为 0', await body.locator('strong').count() === 0)
    const bodyText = await body.textContent()
    check('原样显示 <strong>甲桌</strong> 字符串', bodyText.includes('<strong>甲桌</strong>'), JSON.stringify(bodyText.slice(0, 120)))
    check('普通标签字样 甲桌 完整可读', bodyText.includes('甲桌'))
    check('实读标签徽标为 甲桌', (await page.textContent('[data-testid="evidence-label"]')).trim() === '甲桌')
    await page.click('[data-testid="evidence-close"]')
    await page.waitForSelector('[data-testid="evidence-dialog"]', { state: 'detached' })

    const { rows } = await downloadCsv(page)
    const header = Object.keys(rows[0])
    check('CSV 清单包含 验收效力 列', header.includes('验收效力'), header.join('|'))
    check('CSV 清单包含 更正编号 列', header.includes('更正编号'))
    const r101 = rows.find((r) => r.id === '101')
    check('种子原验收 #101 已确认', r101 && r101.status === '已确认', JSON.stringify(r101))
    check('种子原验收 #101 现行有效且含甲桌依据', r101['验收效力'] === '现行有效' && r101['备注'].includes('甲桌'))

    await page.click('[data-testid="evidence-button-102"]')
    await page.waitForSelector('[data-testid="evidence-dialog"]:visible')
    const otherText = await page.textContent('[data-testid="evidence-body"]')
    check('无关另一稿 #102 依据正常打开且为丙桌', otherText.includes('丙桌') && (await page.locator('[data-testid="evidence-dialog"] strong').count()) === 0)
    await page.click('[data-testid="evidence-close"]')
    check('S1 无控制台错误', consoleErrors.length === 0, consoleErrors.join(' ;; '))
    await context.close()
  }

  // ========== S2：原验收草稿时，更正确认后清单仅一笔已确认 ==========
  console.log('\n[S2] 原验收仍为草稿 → 更正实际确认后清单只有一笔已确认')
  {
    const { context, page, consoleErrors } = await freshPage(browser)
    const M = 'VERIFY-DRAFT-01'
    await page.goto(`${BASE}/comment`)
    await page.waitForSelector('[data-testid="open-create"]')
    await fillComment(page, {
      '注释片段': '<!-- 验证稿南库式箱签原校样 <strong>甲桌</strong> -->',
      '包含语句': '箱签核对甲桌', '安全判定': '安全', '稿件标识': M,
      '经手编辑': '测试甲', '登记日期': today(), '备注': 'S2原校样甲桌',
    })
    let data = await entries(page)
    const cA = data.comment.find((r) => r['稿件标识'] === M && String(r['备注']).includes('S2原校样'))
    check('S2 甲桌注释已登记', Boolean(cA))
    await page.click(`[data-testid="action-${cA.id}-审查注释"]`)
    await page.waitForFunction((id) => document.querySelector(`[data-testid="row-${id}"]`)?.getAttribute('data-status') === '已确认', cA.id)
    check('S2 甲桌注释已确认', true)

    await page.goto(`${BASE}/batch`)
    await page.waitForSelector('[data-testid="open-create"]')
    await fillBatch(page, {
      '审批范围': '注释审查', '审批结果': '通过', '审批时刻': isoPast(), '稿件标识': M,
      '经手编辑': '测试批甲', '登记日期': today(), '备注': 'S2原甲桌验收登记通过但仍为草稿',
    })
    data = await entries(page)
    const bA = data.batch.filter((r) => r['稿件标识'] === M).sort((a, b) => a.id - b.id)[0]
    check('S2 原验收批次登记为草稿', bA.status === '草稿', bA.status)

    await page.goto(`${BASE}/comment`)
    await fillComment(page, {
      '注释片段': '<!-- 验证稿更正为乙桌的说明 -->',
      '包含语句': '更正说明：甲桌改为乙桌', '安全判定': '安全', '稿件标识': M,
      '经手编辑': '测试更正', '登记日期': today(), '备注': 'S2乙桌更正说明',
    })
    data = await entries(page)
    const cB = data.comment.find((r) => r['稿件标识'] === M && String(r['备注']).includes('S2乙桌'))
    await page.click(`[data-testid="action-${cB.id}-审查注释"]`)
    await page.waitForFunction((id) => document.querySelector(`[data-testid="row-${id}"]`)?.getAttribute('data-status') === '已确认', cB.id)
    check('S2 乙桌更正注释已确认', true)

    await page.goto(`${BASE}/batch`)
    await fillBatch(page, {
      '审批范围': '注释审查', '审批结果': '通过', '审批时刻': isoPast(), '稿件标识': M,
      '经手编辑': '测试批乙', '登记日期': today(), '备注': 'S2乙桌更正验收实际确认',
    })
    data = await entries(page)
    const bB = data.batch.filter((r) => r['稿件标识'] === M).sort((a, b) => b.id - a.id)[0]
    await page.click(`[data-testid="action-${bB.id}-批量审核"]`)
    await page.waitForFunction((id) => document.querySelector(`[data-testid="row-${id}"]`)?.getAttribute('data-status') === '已确认', bB.id)
    check('S2 乙桌更正验收已实际确认', true)

    const { rows } = await downloadCsv(page)
    const mine = rows.filter((r) => r['稿件标识'] === M)
    const confirmed = mine.filter((r) => r.status === '已确认')
    check('S2 该稿清单共两笔（草稿甲桌+确认乙桌）', mine.length === 2, `got ${mine.length}`)
    check('S2 清单只有一笔已确认', confirmed.length === 1, `confirmed=${confirmed.length}`)
    check('S2 唯一已确认的是乙桌', confirmed[0] && confirmed[0]['备注'].includes('乙桌'), JSON.stringify(confirmed))
    check('S2 甲桌原验收仍为草稿', mine.find((r) => r['备注'].includes('原甲桌'))?.status === '草稿')
    check('S2 无控制台错误', consoleErrors.length === 0, consoleErrors.join(' ;; '))
    await context.close()
  }

  // ========== S3：策略一 受理即退出（甲桌→乙桌） ==========
  console.log('\n[S3] 策略一：更正受理即退出原验收，乙桌可实际确认，交回不重复退出')
  {
    const { context, page, consoleErrors } = await freshPage(browser)
    const meta = await startCorrectionFromComment(page, 101, 'supersede')
    const cid = meta.id, cbid = meta.correctionBatchId
    check('S3 更正案件已建立并生成更正批次', Boolean(cid) && cbid > 102, JSON.stringify(meta))

    // 详情弹窗中正式受理
    await page.click(`[data-testid="correction-accept-${cid}"]`)
    await page.waitForFunction((id) => {
      const l = JSON.parse(localStorage.getItem('inject-filter-desk:proof-correction:v1'))
      const c = l.cases.find((x) => x.id === id)
      return c && c.state === '更正待办' && Boolean(c.originalExitedAt)
    }, cid)
    let data = await entries(page)
    const b101 = data.batch.find((r) => r.id === 101)
    check('S3 受理时原甲桌验收即退出当前效力', String(b101['验收效力']).includes('已退出'), String(b101['验收效力']))
    let ledger = await correctionLedger(page)
    let c = ledger.cases.find((x) => x.id === cid)
    check('S3 退出事件只记录一次', c.events.filter((e) => e.action === '原验收退出效力').length === 1)
    check('S3 原验收状态仍为已确认（核对事实保留）', b101.status === '已确认')

    // 另一位验收员从批量审核打开更正申请行并直接确认（标准批量审核动作）
    await page.click('[data-testid="correction-detail-close"]')
    await page.goto(`${BASE}/batch`)
    await page.waitForSelector(`[data-testid="row-${cbid}"]`)
    await page.click(`[data-testid="action-${cbid}-批量审核"]`)
    await page.waitForFunction((id) => document.querySelector(`[data-testid="row-${id}"]`)?.getAttribute('data-status') === '已确认', cbid)
    const errText = await page.textContent('.page-foot .error-text').catch(() => '')
    check('S3 批量确认无拦截错误', !errText, errText || '')
    data = await entries(page)
    const cbRow = data.batch.find((r) => r.id === cbid)
    check('S3 乙桌更正批次已确认且现行有效', cbRow.status === '已确认' && cbRow['验收效力'] === '现行有效', JSON.stringify({ s: cbRow.status, v: cbRow['验收效力'] }))
    const b101again = data.batch.find((r) => r.id === 101)
    check('S3 甲桌批次仍为已确认+历史效力', b101again.status === '已确认' && String(b101again['验收效力']).includes('已退出'))

    // 下载清单：该稿两笔已确认，但现行有效的只有乙桌
    let dl = await downloadCsv(page)
    let mine = dl.rows.filter((r) => r['稿件标识'] === 'NK-BOX-2026-01')
    check('S3 清单含南库稿两笔记录', mine.length === 2, `got ${mine.length}: ${mine.map((r) => r.id).join(',')}`)
    check('S3 该稿两笔均为已确认（甲桌事实+乙桌结论）', mine.filter((r) => r.status === '已确认').length === 2)
    const current = mine.filter((r) => r['验收效力'] === '现行有效')
    check('S3 当前有效仅乙桌一笔', current.length === 1 && current[0].id === String(cbid) && current[0]['备注'].includes('乙桌'), JSON.stringify(current.map((r) => [r.id, r['验收效力']])))
    const old = mine.find((r) => r.id === '101')
    check('S3 旧甲桌标记为历史', old && String(old['验收效力']).includes('已退出') && old['备注'].includes('甲桌'))

    // 旧甲桌依据仍可回看，且不生成 strong
    await page.click('[data-testid="evidence-button-101"]')
    await page.waitForSelector('[data-testid="evidence-dialog"]:visible')
    const oldBody = await page.textContent('[data-testid="evidence-body"]')
    check('S3 旧甲桌实读依据仍显示原始 <strong>甲桌</strong>', oldBody.includes('<strong>甲桌</strong>'))
    check('S3 旧依据弹窗无 strong 元素', await page.locator('[data-testid="evidence-dialog"] strong').count() === 0)
    await page.click('[data-testid="evidence-close"]')

    // 原经办人随后交回：已退出不能再退出一次；重复交回幂等
    await page.click(`[data-testid="correction-open-${cbid}"]`)
    await page.waitForSelector('[data-testid="correction-detail-modal"]')
    await page.click(`[data-testid="correction-return-${cid}"]`)
    await page.waitForFunction((id) => {
      const l = JSON.parse(localStorage.getItem('inject-filter-desk:proof-correction:v1'))
      return l.cases.find((x) => x.id === id).returnedAt
    }, cid)
    ledger = await correctionLedger(page)
    c = ledger.cases.find((x) => x.id === cid)
    check('S3 交回登记了不重复退出事件', c.events.some((e) => e.action === '交回登记（不重复退出）'))
    const exitsAfterReturn = c.events.filter((e) => e.action === '原验收退出效力').length
    check('S3 交回后退出事件仍只有一次', exitsAfterReturn === 1, `count=${exitsAfterReturn}`)
    await page.click(`[data-testid="correction-return-${cid}"]`)
    await page.waitForTimeout(300)
    ledger = await correctionLedger(page)
    c = ledger.cases.find((x) => x.id === cid)
    check('S3 重复交回不产生第二次退出', c.events.filter((e) => e.action === '原验收退出效力').length === 1)
    data = await entries(page)
    check('S3 甲桌效力保持已退出（未再切换）', String(data.batch.find((r) => r.id === 101)['验收效力']).includes('已退出'))
    await page.click('[data-testid="correction-detail-close"]')

    // 重开批量审核并重新下载（持久化）
    await page.goto(`${BASE}/batch`)
    await page.waitForSelector(`[data-testid="row-${cbid}"]`)
    dl = await downloadCsv(page)
    mine = dl.rows.filter((r) => r['稿件标识'] === 'NK-BOX-2026-01')
    const current2 = mine.filter((r) => r['验收效力'] === '现行有效')
    check('S3 重开后清单当前有效仍是乙桌', current2.length === 1 && current2[0].id === String(cbid))

    // 无关另一稿正常核对与下载
    const other = dl.rows.find((r) => r.id === '102')
    check('S3 无关另一稿 #102 正常已确认/现行', other && other.status === '已确认' && other['验收效力'] === '现行有效')
    await page.click('[data-testid="evidence-button-102"]')
    await page.waitForSelector('[data-testid="evidence-dialog"]:visible')
    check('S3 无关稿依据可正常打开（丙桌，无strong）', (await page.textContent('[data-testid="evidence-body"]')).includes('丙桌') && (await page.locator('[data-testid="evidence-dialog"] strong').count()) === 0)
    await page.click('[data-testid="evidence-close"]')

    // 专岗页面与 query 打开详情
    await page.goto(`${BASE}/correction?case=${cid}`)
    await page.waitForSelector('[data-testid="correction-detail-modal"]')
    check('S3 /correction?case= 可打开申请详情', (await page.textContent('[data-testid="correction-state-' + cid + '"]')).includes('已确认'))
    await page.click('[data-testid="correction-detail-close"]')
    await page.waitForSelector(`[data-testid="correction-card-${cid}"]`)
    check('S3 更正台账卡片展示已确认', (await page.getAttribute(`[data-testid="correction-card-${cid}"]`, 'data-state')) === '已确认')
    check('S3 无控制台错误', consoleErrors.length === 0, consoleErrors.join(' ;; '))
    await context.close()
  }

  // ========== S4：策略二 保留原效力（交回前拦截） ==========
  console.log('\n[S4] 策略二：交回前更正确认被拦截且清单无假确认；交回后沿原申请确认')
  {
    const { context, page, consoleErrors } = await freshPage(browser)
    const meta = await startCorrectionFromComment(page, 101, 'return')
    const cid = meta.id, cbid = meta.correctionBatchId

    await page.click(`[data-testid="correction-accept-${cid}"]`)
    await page.waitForFunction((id) => {
      const l = JSON.parse(localStorage.getItem('inject-filter-desk:proof-correction:v1'))
      return l.cases.find((x) => x.id === id)?.state === '更正待办'
    }, cid)
    let data = await entries(page)
    check('S4 受理后原甲桌仍现行有效', data.batch.find((r) => r.id === 101)['验收效力'] === '现行有效')
    await page.click('[data-testid="correction-detail-close"]')

    // 另一位验收员从批量审核打开更正申请并尝试确认（直接点行内批量审核）
    await page.goto(`${BASE}/batch`)
    await page.waitForSelector(`[data-testid="row-${cbid}"]`)
    await page.click(`[data-testid="action-${cbid}-批量审核"]`)
    await page.waitForFunction((id) => document.querySelector(`[data-testid="row-${id}"]`)?.getAttribute('data-status') === '待确认', cbid)
    const errText = await page.textContent('.page-foot .error-text').catch(() => '')
    check('S4 拦截提示包含尚未交回', errText.includes('尚未交回'), errText)
    data = await entries(page)
    check('S4 更正批次仍为待确认（未被假装确认）', data.batch.find((r) => r.id === cbid).status === '待确认')

    // 下载清单：不得出现已确认的乙桌记录
    const dlBlocked = await downloadCsv(page)
    const blockedRow = dlBlocked.rows.find((r) => r.id === String(cbid))
    check('S4 拦截后清单中更正行不是已确认', blockedRow && blockedRow.status !== '已确认', JSON.stringify(blockedRow))
    check('S4 清单中没有任何该更正批次的已确认记录', !dlBlocked.rows.some((r) => r.id === String(cbid) && r.status === '已确认'))

    // 从批量审核打开更正申请，看到闸门提示，再办理交回
    await page.click(`[data-testid="correction-open-${cbid}"]`)
    await page.waitForSelector('[data-testid="correction-detail-modal"]')
    const hint = await page.textContent('[data-testid="correction-gate-hint"]')
    check('S4 详情中展示交回闸门提示', hint.includes('尚未交回'))
    await page.click(`[data-testid="correction-return-${cid}"]`)
    await page.waitForFunction((id) => {
      const l = JSON.parse(localStorage.getItem('inject-filter-desk:proof-correction:v1'))
      return Boolean(l.cases.find((x) => x.id === id)?.returnedAt)
    }, cid)
    data = await entries(page)
    const b101 = data.batch.find((r) => r.id === 101)
    check('S4 交回后原验收登记已交回且仍现行', b101['交回状态'] === '已交回' && b101['验收效力'] === '现行有效')

    // 沿原申请确认乙桌
    await page.click(`[data-testid="correction-confirm-${cid}"]`)
    await page.waitForFunction((id) => {
      const l = JSON.parse(localStorage.getItem('inject-filter-desk:proof-correction:v1'))
      return l.cases.find((x) => x.id === id)?.state === '已确认'
    }, cid)
    data = await entries(page)
    const cbRow = data.batch.find((r) => r.id === cbid)
    check('S4 交回后乙桌沿原申请实际确认', cbRow.status === '已确认' && cbRow['验收效力'] === '现行有效')
    const b101after = data.batch.find((r) => r.id === 101)
    check('S4 乙桌确认后甲桌转为历史', b101after.status === '已确认' && String(b101after['验收效力']).includes('已退出'))

    // 重开批量审核并下载清单核对
    await page.goto(`${BASE}/batch`)
    await page.waitForSelector(`[data-testid="row-${cbid}"]`)
    let dl = await downloadCsv(page)
    let mine = dl.rows.filter((r) => r['稿件标识'] === 'NK-BOX-2026-01')
    const current = mine.filter((r) => r['验收效力'] === '现行有效')
    check('S4 重开下载：当前有效为乙桌对应更正批次', current.length === 1 && current[0].id === String(cbid) && current[0]['备注'].includes('乙桌'))
    check('S4 旧甲桌仍在清单且为历史', mine.find((r) => r.id === '101') && mine.find((r) => r.id === '101')['验收效力'].includes('已退出'))

    // 整页重载后再次下载（持久化）
    await page.reload()
    await page.waitForSelector(`[data-testid="row-${cbid}"]`)
    dl = await downloadCsv(page)
    mine = dl.rows.filter((r) => r['稿件标识'] === 'NK-BOX-2026-01')
    const current2 = mine.filter((r) => r['验收效力'] === '现行有效')
    check('S4 刷新后再次下载结论一致', current2.length === 1 && current2[0].id === String(cbid))

    // 旧甲桌实读依据回看
    await page.click('[data-testid="evidence-button-101"]')
    await page.waitForSelector('[data-testid="evidence-dialog"]:visible')
    check('S4 旧甲桌依据原文仍含字面 strong 字符串且无 strong 元素',
      (await page.textContent('[data-testid="evidence-body"]')).includes('<strong>甲桌</strong>') &&
      (await page.locator('[data-testid="evidence-dialog"] strong').count()) === 0)
    await page.click('[data-testid="evidence-close"]')

    // 无关稿回归
    const other = dl.rows.find((r) => r.id === '102')
    check('S4 无关另一稿正常', other && other.status === '已确认' && other['验收效力'] === '现行有效')
    check('S4 无控制台错误', consoleErrors.length === 0, consoleErrors.join(' ;; '))
    await context.close()
  }

  // ========== S5：专岗页面发起入口 + 导航 ==========
  console.log('\n[S5] 纸本校样更正专岗入口')
  {
    const { context, page, consoleErrors } = await freshPage(browser)
    await page.goto(`${BASE}/correction`)
    await page.waitForSelector('[data-testid="correction-desk"]')
    check('导航存在纸本校样更正入口', await page.locator('nav').getByText('纸本校样更正').count() >= 1)
    await page.click('[data-testid="desk-start-correction"]')
    await page.waitForSelector('[data-testid="correction-create-modal"]')
    check('专岗可打开发起表单（含两种策略）', await page.locator('[data-testid="correction-mode-supersede"]').count() === 1 && await page.locator('[data-testid="correction-mode-return"]').count() === 1)
    await page.click('[data-testid="correction-create-cancel"]')
    check('S5 无控制台错误', consoleErrors.length === 0, consoleErrors.join(' ;; '))
    await context.close()
  }

  // ========== S6：全部记录由界面新建（无显式关联），验收依据模糊解析 + 两笔确认 ==========
  console.log('\n[S6] 界面新建南库式稿件：验收依据解析、strong 不生成、原验收已确认时两笔已确认')
  {
    const { context, page, consoleErrors } = await freshPage(browser)
    const M = 'NK-DYNAMIC-01'
    await page.goto(`${BASE}/comment`)
    await page.waitForSelector('[data-testid="open-create"]')
    await fillComment(page, {
      '注释片段': '<!-- 南库箱签动态稿纸本校样：箱签普通标签字样 <strong>甲桌</strong> -->',
      '包含语句': '甲桌标签核对', '安全判定': '安全', '稿件标识': M,
      '经手编辑': '动态甲', '登记日期': today(), '备注': 'S6动态南库甲桌原校样',
    })
    let data = await entries(page)
    const cJia = data.comment.find((r) => r['稿件标识'] === M && String(r['备注']).includes('甲桌原校样'))
    check('S6 动态甲桌校样已登记', Boolean(cJia))
    await page.click(`[data-testid="action-${cJia.id}-审查注释"]`)
    await page.waitForFunction((id) => document.querySelector(`[data-testid="row-${id}"]`)?.getAttribute('data-status') === '已确认', cJia.id)

    await page.goto(`${BASE}/batch`)
    await page.waitForSelector('[data-testid="open-create"]')
    await fillBatch(page, {
      '审批范围': '注释审查', '审批结果': '通过', '审批时刻': isoPast(), '稿件标识': M,
      '经手编辑': '动态验收', '登记日期': today(), '备注': '批量审核核对动态稿南库箱签甲桌纸本样张后登记通过',
    })
    data = await entries(page)
    const bJia = data.batch.filter((r) => r['稿件标识'] === M).sort((a, b) => a.id - b.id)[0]
    await page.click(`[data-testid="action-${bJia.id}-批量审核"]`)
    await page.waitForFunction((id) => document.querySelector(`[data-testid="row-${id}"]`)?.getAttribute('data-status') === '已确认', bJia.id)
    check('S6 动态原验收已确认', true)

    // 从该动态批次打开验收依据：应解析到新建的甲桌校样并原样显示字符串
    await page.click(`[data-testid="evidence-button-${bJia.id}"]`)
    await page.waitForSelector('[data-testid="evidence-dialog"]:visible')
    const dynBody = await page.textContent('[data-testid="evidence-body"]')
    check('S6 动态批次依据解析到甲桌校样并含字面 strong 字符串', dynBody.includes('<strong>甲桌</strong>'), dynBody.slice(0, 160))
    check('S6 动态依据正文无 strong 元素', await page.locator('[data-testid="evidence-dialog"] strong').count() === 0)
    check('S6 动态依据标签徽标为甲桌', (await page.textContent('[data-testid="evidence-label"]')).trim() === '甲桌')
    await page.click('[data-testid="evidence-close"]')

    // 登记乙桌更正说明并完成注释审查
    await page.goto(`${BASE}/comment`)
    await fillComment(page, {
      '注释片段': '<!-- 南库箱签动态稿更正说明：箱签标签字样由甲桌更正为乙桌 -->',
      '包含语句': '更正说明：甲桌改为乙桌', '安全判定': '安全', '稿件标识': M,
      '经手编辑': '动态更正', '登记日期': today(), '备注': 'S6动态乙桌更正说明',
    })
    data = await entries(page)
    const cYi = data.comment.find((r) => r['稿件标识'] === M && String(r['备注']).includes('乙桌更正说明'))
    await page.click(`[data-testid="action-${cYi.id}-审查注释"]`)
    await page.waitForFunction((id) => document.querySelector(`[data-testid="row-${id}"]`)?.getAttribute('data-status') === '已确认', cYi.id)

    // 第二笔批量验收（乙桌）实际确认 → 该稿两笔已确认
    await page.goto(`${BASE}/batch`)
    await fillBatch(page, {
      '审批范围': '注释审查', '审批结果': '通过', '审批时刻': isoPast(), '稿件标识': M,
      '经手编辑': '动态验收二', '登记日期': today(), '备注': '动态稿乙桌更正箱签第二次验收通过',
    })
    data = await entries(page)
    const bYi = data.batch.filter((r) => r['稿件标识'] === M).sort((a, b) => b.id - a.id)[0]
    await page.click(`[data-testid="action-${bYi.id}-批量审核"]`)
    await page.waitForFunction((id) => document.querySelector(`[data-testid="row-${id}"]`)?.getAttribute('data-status') === '已确认', bYi.id)

    const { rows } = await downloadCsv(page)
    const mine = rows.filter((r) => r['稿件标识'] === M)
    check('S6 原验收已确认分支：该稿清单两笔记录', mine.length === 2, `got ${mine.length}`)
    check('S6 该稿有两笔已确认验收', mine.filter((r) => r.status === '已确认').length === 2, JSON.stringify(mine.map((r) => [r.id, r.status])))

    // 第二笔（乙桌语境）依据应解析到乙桌说明
    await page.click(`[data-testid="evidence-button-${bYi.id}"]`)
    await page.waitForSelector('[data-testid="evidence-dialog"]:visible')
    const yiBody = await page.textContent('[data-testid="evidence-body"]')
    check('S6 乙桌批次依据解析到更正说明（含乙桌）', yiBody.includes('更正为乙桌') || yiBody.includes('乙桌'), yiBody.slice(0, 160))
    check('S6 乙桌依据弹窗无 strong 元素', await page.locator('[data-testid="evidence-dialog"] strong').count() === 0)
    await page.click('[data-testid="evidence-close"]')
    check('S6 无控制台错误', consoleErrors.length === 0, consoleErrors.join(' ;; '))
    await context.close()
  }

  // ========== S7：专岗页面卡片动作 + 详情弹窗内依据按钮 ==========
  console.log('\n[S7] 专岗卡片全链路（策略二）与弹窗内依据回看')
  {
    const { context, page, consoleErrors } = await freshPage(browser)
    await page.goto(`${BASE}/correction`)
    await page.waitForSelector('[data-testid="correction-desk"]')
    await page.click('[data-testid="desk-start-correction"]')
    await page.waitForSelector('[data-testid="correction-create-modal"]')
    // 专岗表单应默认选中种子甲桌 #101 与同稿更正校样 #102
    await page.waitForFunction(() => document.querySelector('[data-testid="correction-original"]')?.value === '101')
    await page.waitForFunction(() => document.querySelector('[data-testid="correction-target"]')?.value === '102')
    check('S7 默认原校样为 #101', (await page.inputValue('[data-testid="correction-original"]')) === '101')
    check('S7 默认更正校样为 #102', (await page.inputValue('[data-testid="correction-target"]')) === '102')
    await page.check('[data-testid="correction-mode-return"]')
    await page.click('[data-testid="submit-correction"]')
    await page.waitForSelector('[data-testid="correction-detail-modal"]')
    await page.click('[data-testid="correction-detail-close"]')
    const cid = await page.evaluate(() => {
      const l = JSON.parse(localStorage.getItem('inject-filter-desk:proof-correction:v1'))
      return l.cases[l.cases.length - 1].id
    })
    await page.waitForSelector(`[data-testid="correction-card-${cid}"]`)

    await page.click(`[data-testid="card-accept-${cid}"]`)
    await page.waitForFunction((id) => document.querySelector(`[data-testid="correction-card-${id}"]`)?.getAttribute('data-state') === '更正待办', cid)
    check('S7 卡片受理后状态为更正待办', true)

    await page.click(`[data-testid="card-evidence-original-${cid}"]`)
    await page.waitForSelector('[data-testid="evidence-dialog"]:visible')
    check('S7 卡片打开甲桌依据含字面字符串且无 strong',
      (await page.textContent('[data-testid="evidence-body"]')).includes('<strong>甲桌</strong>') &&
      (await page.locator('[data-testid="evidence-dialog"] strong').count()) === 0)
    await page.click('[data-testid="evidence-close"]')
    await page.waitForSelector('[data-testid="evidence-dialog"]', { state: 'detached' })

    // 未交回时点卡片确认 → 被拦截，卡片仍待办，错误条可见
    await page.click(`[data-testid="card-confirm-${cid}"]`)
    await page.waitForSelector('[data-testid="desk-error"]:visible')
    const deskError = await page.textContent('[data-testid="desk-error"]')
    check('S7 卡片确认在交回前被拦截', deskError.includes('尚未交回'), deskError)
    check('S7 卡片状态仍为更正待办', (await page.getAttribute(`[data-testid="correction-card-${cid}"]`, 'data-state')) === '更正待办')

    await page.click(`[data-testid="card-return-${cid}"]`)
    await page.waitForFunction((id) => {
      const l = JSON.parse(localStorage.getItem('inject-filter-desk:proof-correction:v1'))
      return Boolean(l.cases.find((x) => x.id === id)?.returnedAt)
    }, cid)
    check('S7 卡片交回成功', true)

    await page.click(`[data-testid="card-confirm-${cid}"]`)
    await page.waitForFunction((id) => document.querySelector(`[data-testid="correction-card-${id}"]`)?.getAttribute('data-state') === '已确认', cid)
    check('S7 交回后卡片确认完成', true)

    await page.click(`[data-testid="card-evidence-correction-${cid}"]`)
    await page.waitForSelector('[data-testid="evidence-dialog"]:visible')
    check('S7 卡片打开乙桌依据正常', (await page.textContent('[data-testid="evidence-body"]')).includes('乙桌'))
    await page.click('[data-testid="evidence-close"]')

    // 打开详情弹窗，再点弹窗内的甲桌依据（嵌套弹窗）
    await page.click(`[data-testid="card-detail-${cid}"]`)
    await page.waitForSelector('[data-testid="correction-detail-modal"]')
    await page.click(`[data-testid="correction-evidence-original-${cid}"]`)
    await page.waitForSelector('[data-testid="evidence-dialog"]:visible')
    check('S7 详情弹窗内甲桌依据可回看且无 strong',
      (await page.textContent('[data-testid="evidence-body"]')).includes('<strong>甲桌</strong>') &&
      (await page.locator('[data-testid="evidence-dialog"] strong').count()) === 0)
    await page.click('[data-testid="evidence-close"]')
    await page.click('[data-testid="correction-detail-close"]')
    check('S7 无控制台错误', consoleErrors.length === 0, consoleErrors.join(' ;; '))
    await context.close()
  }

  await browser.close()
  console.log(`\n==== 结果：${passed} 通过，${failures.length} 失败 ====`)
  if (failures.length) {
    for (const f of failures) console.log(' - ' + f)
    process.exit(1)
  }
})().catch((err) => { console.error('脚本异常:', err); process.exit(2) })
