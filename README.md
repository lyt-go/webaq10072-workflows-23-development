# 注入过滤管理台

登记 XSS 注入过滤规则，核对白名单输入在各级渲染器中的通过情况。

界面使用 Vue 3 + Vite + TypeScript。业务数据由
`frontend/src/data/` 下的本地数据层提供：首次打开用示例数据播种，之后的登记、筛选与状态流转
结果都持久化在浏览器 `localStorage` 里，刷新或重开浏览器都还在。dev server 已关掉自动打开页面，
启动后按终端打印的地址手工打开。

## 目录结构

```text
.
├── frontend/                 Vue 3 + Vite + TypeScript 前端（唯一运行单元）
│   ├── src/views/WorkbenchView.vue|tsx  全部模块共享工作台
│   ├── src/domain/           每个模块独立数据计算与状态逻辑
│   ├── src/api/local-service.ts   本地数据服务：列表、筛选、动作流转、导出
│   ├── src/data/             模块元数据 / 示例数据 / localStorage 持久化
│   └── vite.config.ts        dev server 配置（open: false，无 /api 代理）
├── .gitignore
└── docker-compose.yml
```

## 启动

```bash
cd frontend
npm ci
npm run dev
```

前端默认监听 `http://127.0.0.1:5173/`，dev server 不会自动打开浏览器，需要自己访问。

生产构建：

```bash
cd frontend
npm run build
```

## 业务模块

| 模块 | 目录 | 业务对象 | 主要字段 |
| --- | --- | --- | --- |
| 过滤规则 | `filter` | 过滤规则 | 规则标识、匹配模式、替换策略 |
| 白名单项 | `whitelist` | 白名单项 | 标签名称、允许属性、匹配模式 |
| 净化记录 | `sanitize` | 净化记录 | 输入片段、命中规则、净化结果 |
| 转义规则 | `escape` | 转义规则 | 字符类别、转义序列、适用上下文 |
| 事件属性 | `event2` | 事件属性 | 元素标签、属性名称、安全判定 |
| URL解析 | `url` | URL解析 | 输入URL、解析协议、安全判定 |
| DOM携带 | `dompur` | DOM携带 | 片段来源、携带节点、安全判定 |
| 样式注入 | `style` | 样式注入 | 样式来源、注入方式、安全判定 |
| SVG审查 | `svg` | SVG审查 | SVG路径、嵌入元素、安全判定 |
| MathML审查 | `mathml` | MathML审查 | 公式片段、嵌套标签、安全判定 |
| DOM变更 | `mutation` | DOM变更 | 变更类型、目标元素、安全判定 |
| 模板注入 | `template` | 模板注入 | 模板标记、插值内容、绑定目标 |
| 属性检查 | `attr` | 属性检查 | 属性名称、属性值、安全判定 |
| 注释审查 | `comment` | 注释审查 | 注释片段、包含语句、安全判定 |
| JSONP检查 | `jsonp` | JSONP检查 | 回调名称、参数结构、安全判定 |
| 盲注检测 | `blind` | 盲注检测 | 注入字符串、响应特征、判定结论 |
| 风险评分 | `score` | 风险评分 | 评估对象、命中规则、评分结果 |
| 批量审核 | `batch` | 批量审核 | 审批范围、审批结果、审批时刻 |

## 约定

- 所有模块共享 `frontend/src/views/WorkbenchView.vue|tsx`，读写统一走
  `frontend/src/api/local-service.ts`。
- 字段、状态、动作与流转目标集中在 `frontend/src/data/modules.ts`；示例数据在
  `frontend/src/data/seed.ts`。
- 状态流转由 `local-service.ts` 统一落盘，模块级字段校验和动作规则在
  `frontend/src/domain/<模块>.ts`，共享页面不写业务判断。
- 想回到初始数据：清掉浏览器里 `inject-filter-desk:entries` 这一项，或调用 `resetModule(模块)`。

## 交接材料与回执复核

在工作台侧栏打开 **交接材料**，登记普通简报、离线摘录或发布清单。材料可以关联现有工作台记录，也可以独立登记。核发指定版本后，选择接班席并送交。

在 **接班办理** 选择相同的值守席，领取材料并核对实际收到的正文，再办结或退回。领取后可下载内部 JSON 回执。**发布目录** 只浏览已核发版本并下载所选类别的公开清单。**回执复核** 可以打开下载的内部回执，与目录里的参照材料对照并登记结果。**交接核对** 保存上述办理动作。

这些流程使用浏览器的本地资料，适合在同一浏览器内演示不同席位。下载的材料和回执可作为离线交接文件。

## 纸本校样更正（注释审查 → 批量审核交接）

针对「南库箱签」一类纸本校样：原校样箱签写 **甲桌**（原文中以字面字符串 `<strong>甲桌</strong>` 保留），
更正校样说明改为 **乙桌**。流程只办理纸本校样记录与验收流转，不改变任何实际过滤规则。

- 种子数据：`comment` 模块 `#101`（甲桌原校样，`注释片段` 含字面 `<strong>甲桌</strong>`）、
  `#102`（乙桌更正说明，均已确认）、`#103`（无关的北库丙桌稿）；
  `batch` 模块 `#101`（甲桌原验收，已确认，显式关联注释 `#101`，效力「现行有效」）、
  `#102`（无关另一稿）。
- 入口：侧栏 **纸本校样更正**（路由 `/correction`，`src/views/ProofCorrectionDesk.vue`）；
  注释审查每行有 **发起更正**（`data-testid="start-correction-<commentId>"`）；
  批量审核每行有 **验收依据**（`data-testid="evidence-button-<batchId>"`），
  更正申请行另有 **更正申请**（`data-testid="correction-open-<batchId>"`）。
- 验收依据弹窗（`src/components/EvidenceDialog.vue`）只用文本插值渲染纸本原文，
  因此 `<strong>甲桌</strong>` 照原样显示为字符串，弹窗正文不生成任何 `strong` 元素；
  同时以纯文本徽标展示实读的普通标签字样（如「甲桌」）。
- 更正台账在 `src/correction/ledger.ts`，持久化于
  `localStorage` 的 `inject-filter-desk:proof-correction:v1`，与业务记录分离但通过
  `稿件标识` / 注释 ID / 批次 ID 互相引用。
- 两种交接策略（发起更正时选择）：
  1. **受理即退出**（`supersede`）：正式受理时原甲桌验收立即置为「已退出（历史）」，
     即使原经办人尚未交回，验收员也能在批量审核实际确认乙桌；之后交回只登记交接，不重复退出。
  2. **交回后办理**（`return`）：受理后原验收保持「现行有效」；原经办人交回前，
     批量审核的 `批量审核` 确认会被 `runAction` 中的更正闸门拦截，更正批次保持「待确认」，
     导出的 `batch.csv` 不会出现假装已确认的乙桌记录；交回后沿原申请确认。
- 不变量：同一稿件同时只有一笔 `验收效力=现行有效` 的验收；原甲桌批次的 `status`
  始终保留 `已确认` 与当时依据，可随时从旧批次的「验收依据」回看实读原文。
- 批量审核清单（`导出批量审核清单`，`data-testid="export"`）在原有列后新增
  `验收效力`、`更正编号` 两列，下载的 CSV 可直接核对当前有效结论与历史记录。
- 重置：工作台「重置本模块」（注释审查/批量审核）或侧栏「重置全部数据」会一并清空更正台账。

