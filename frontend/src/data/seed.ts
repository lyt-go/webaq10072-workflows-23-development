import type { EntryRow } from './types'

type SeedMap = Record<string, EntryRow[]>

const base: SeedMap = {
  filter: [
    { id:1,status:'已确认',pending:false,abnormal:false,'规则标识':'XSS_SCRIPT_STRIP','匹配模式':'/<script[^>]*>[\\s\\S]*?<\\/script>/gi','替换策略':'strip_tags','稿件标识':'DOC-001','经手编辑':'张安全','登记日期':'2026-09-01','备注':'移除所有script标签' },
    { id:2,status:'已确认',pending:false,abnormal:false,'规则标识':'XSS_ATTR_REMOVE','匹配模式':'/on\\w+\\s*=\\s*[\"\'][^\"\']*[\"\']/gi','替换策略':'remove','稿件标识':'DOC-002','经手编辑':'李审计','登记日期':'2026-09-02','备注':'移除内联事件属性' },
    { id:3,status:'已确认',pending:false,abnormal:false,'规则标识':'XSS_JS_URI_SANITIZE','匹配模式':'/(?:href|src)\\s*=\\s*[\"\']javascript:/gi','替换策略':'sanitize','稿件标识':'DOC-003','经手编辑':'王安全','登记日期':'2026-09-03','备注':'清理javascript:协议' },
    { id:4,status:'待确认',pending:true,abnormal:false,'规则标识':'XSS_DATA_URI_STRIP','匹配模式':'/data:text\\/html[^\"\'>]*/gi','替换策略':'strip','稿件标识':'DOC-004','经手编辑':'张安全','登记日期':'2026-09-04','备注':'清理data:text/html' },
    { id:5,status:'草稿',pending:true,abnormal:false,'规则标识':'XSS_CSS_IMPORT','匹配模式':'/@import\\s+url\\([\'\"]?[^)\'\"]+[\'\"]?\\)/gi','替换策略':'remove_attr','稿件标识':'DOC-005','经手编辑':'赵审核','登记日期':'2026-09-05','备注':'移除CSS @import' },
  ],
  whitelist: [
    { id:1,status:'已确认',pending:false,abnormal:false,'标签名称':'a','允许属性':'href,title,target,rel,class','匹配模式':'/^https?:\\/\\//','稿件标识':'DOC-006','经手编辑':'张安全','登记日期':'2026-09-06','备注':'超链接白名单仅允许http/https' },
    { id:2,status:'已确认',pending:false,abnormal:false,'标签名称':'img','允许属性':'src,alt,width,height,class,loading','匹配模式':'/^https?:\\/\\/cdn/','稿件标识':'DOC-007','经手编辑':'李审计','登记日期':'2026-09-07','备注':'图片仅允许CDN来源' },
    { id:3,status:'已确认',pending:false,abnormal:false,'标签名称':'div','允许属性':'class,id,style,data-*,aria-*','匹配模式':'*','稿件标识':'DOC-008','经手编辑':'王安全','登记日期':'2026-09-08','备注':'div容器支持data-*和aria-*' },
    { id:4,status:'待确认',pending:true,abnormal:false,'标签名称':'span','允许属性':'class,style,data-*','匹配模式':'*','稿件标识':'DOC-009','经手编辑':'张安全','登记日期':'2026-09-09','备注':'span内联标签白名单待确认' },
    { id:5,status:'已确认',pending:false,abnormal:false,'标签名称':'p','允许属性':'class,style,dir,lang','匹配模式':'*','稿件标识':'DOC-010','经手编辑':'李审计','登记日期':'2026-09-10','备注':'段落标签基本属性白名单' },
  ],
}

export const SEED_ROWS: SeedMap = { ...base }

// 追加其余模块
const rest: SeedMap = {
  sanitize: [
    { id:1,status:'已确认',pending:false,abnormal:false,'输入片段':'<div onclick=\'alert(1)\'>hello</div>','命中规则':'XSS_ATTR_REMOVE','净化结果':'<div>hello</div>','稿件标识':'DOC-011','经手编辑':'张安全','登记日期':'2026-09-11','备注':'成功移除onclick属性' },
    { id:2,status:'已确认',pending:false,abnormal:false,'输入片段':'<img src=\'javascript:alert(1)\'>','命中规则':'XSS_JS_URI_SANITIZE','净化结果':'<img src=\'\'>','稿件标识':'DOC-012','经手编辑':'李审计','登记日期':'2026-09-12','备注':'清空javascript协议链接' },
    { id:3,status:'已确认',pending:false,abnormal:true,'输入片段':'<script>eval(location.hash)</script>','命中规则':'XSS_SCRIPT_STRIP','净化结果':'<script>eval(location.hash)</script>','稿件标识':'DOC-013','经手编辑':'王安全','登记日期':'2026-09-13','备注':'疑似净化未生效漏杀' },
    { id:4,status:'待确认',pending:true,abnormal:false,'输入片段':'<a href=\'data:text/html,<script>alert(1)</script>\'>click</a>','命中规则':'XSS_DATA_URI_STRIP','净化结果':'<a href=\'\'>click</a>','稿件标识':'DOC-014','经手编辑':'赵审核','登记日期':'2026-09-14','备注':'data:URI清理成功' },
    { id:5,status:'草稿',pending:true,abnormal:false,'输入片段':'<div style=\"background:url(javascript:alert(1))\">xss</div>','命中规则':'XSS_CSS_IMPORT','净化结果':'<div>xss</div>','稿件标识':'DOC-015','经手编辑':'陈安全','登记日期':'2026-09-15','备注':'CSS注入清理草稿' },
  ],
  escape: [
    { id:1,status:'已确认',pending:false,abnormal:false,'字符类别':'HTML实体','转义序列':'&lt;','适用上下文':'HTML','稿件标识':'DOC-016','经手编辑':'张安全','登记日期':'2026-09-16','备注':'解析<为HTML实体' },
    { id:2,status:'已确认',pending:false,abnormal:false,'字符类别':'JS字符','转义序列':'\\x3C','适用上下文':'JavaScript','稿件标识':'DOC-017','经手编辑':'李审计','登记日期':'2026-09-17','备注':'JS上下文转义<字符' },
    { id:3,status:'待确认',pending:true,abnormal:false,'字符类别':'URL编码','转义序列':'%3C','适用上下文':'URL','稿件标识':'DOC-018','经手编辑':'王安全','登记日期':'2026-09-18','备注':'URL参数XSS防护转义' },
    { id:4,status:'草稿',pending:true,abnormal:false,'字符类别':'CSS字符','转义序列':'\\00003C','适用上下文':'CSS','稿件标识':'DOC-019','经手编辑':'赵审核','登记日期':'2026-09-19','备注':'CSS content属性转义' },
    { id:5,status:'已确认',pending:false,abnormal:false,'字符类别':'XML实体','转义序列':'&#60;','适用上下文':'XML','稿件标识':'DOC-020','经手编辑':'张安全','登记日期':'2026-09-20','备注':'XML十进制实体转义' },
  ],
  event2: [
    { id:1,status:'已确认',pending:false,abnormal:false,'元素标签':'div','属性名称':'onclick','安全判定':'危险','稿件标识':'DOC-021','经手编辑':'张安全','登记日期':'2026-09-21','备注':'普通div不应有onclick' },
    { id:2,status:'已确认',pending:false,abnormal:false,'元素标签':'form','属性名称':'onsubmit','安全判定':'需审核','稿件标识':'DOC-022','经手编辑':'李审计','登记日期':'2026-09-22','备注':'表单提交事件需审核' },
    { id:3,status:'已确认',pending:false,abnormal:false,'元素标签':'input','属性名称':'oninput','安全判定':'安全','稿件标识':'DOC-023','经手编辑':'王安全','登记日期':'2026-09-23','备注':'输入框oninput正常使用' },
    { id:4,status:'待确认',pending:true,abnormal:false,'元素标签':'body','属性名称':'onload','安全判定':'危险','稿件标识':'DOC-024','经手编辑':'赵审核','登记日期':'2026-09-24','备注':'body onload可能存在注入' },
  ],
  url: [
    { id:1,status:'已确认',pending:false,abnormal:false,'输入URL':'https://example.com/page?id=123','解析协议':'https:','安全判定':'安全','稿件标识':'DOC-025','经手编辑':'张安全','登记日期':'2026-09-25','备注':'HTTPS普通URL安全' },
    { id:2,status:'已确认',pending:false,abnormal:false,'输入URL':'javascript:void(0)','解析协议':'javascript:','安全判定':'危险','稿件标识':'DOC-026','经手编辑':'李审计','登记日期':'2026-09-26','备注':'javascript:伪协议危险' },
    { id:3,status:'已确认',pending:false,abnormal:true,'输入URL':'data:text/html,<script>alert(1)</script>','解析协议':'data:','安全判定':'危险','稿件标识':'DOC-027','经手编辑':'王安全','登记日期':'2026-09-27','备注':'data:URI包含内联HTML' },
    { id:4,status:'待确认',pending:true,abnormal:false,'输入URL':'http://unsafe-site.com/login','解析协议':'http:','安全判定':'可疑','稿件标识':'DOC-028','经手编辑':'赵审核','登记日期':'2026-09-28','备注':'HTTP明文传输可疑' },
    { id:5,status:'草稿',pending:true,abnormal:false,'输入URL':'vbscript:msgbox(\"xss\")','解析协议':'vbscript:','安全判定':'危险','稿件标识':'DOC-029','经手编辑':'陈安全','登记日期':'2026-09-29','备注':'vbscript协议危险' },
  ],
  dompur: [
    { id:1,status:'已确认',pending:false,abnormal:false,'片段来源':'innerHTML','携带节点':'div','安全判定':'安全','稿件标识':'DOC-030','经手编辑':'张安全','登记日期':'2026-09-30','备注':'innerHTML插入div安全' },
    { id:2,status:'已确认',pending:false,abnormal:false,'片段来源':'document.write','携带节点':'script','安全判定':'危险','稿件标识':'DOC-031','经手编辑':'李审计','登记日期':'2026-10-01','备注':'write+script高危' },
    { id:3,status:'已确认',pending:false,abnormal:false,'片段来源':'insertAdjacentHTML','携带节点':'iframe','安全判定':'危险','稿件标识':'DOC-032','经手编辑':'王安全','登记日期':'2026-10-02','备注':'DOM插入iframe' },
    { id:4,status:'已确认',pending:false,abnormal:false,'片段来源':'DOMParser','携带节点':'object','安全判定':'危险','稿件标识':'DOC-033','经手编辑':'赵审核','登记日期':'2026-10-03','备注':'object嵌入activex风险' },
  ],
  style: [
    { id:1,status:'已确认',pending:false,abnormal:false,'样式来源':'https://cdn.example.com/style.css','注入方式':'link标签','安全判定':'安全','稿件标识':'DOC-034','经手编辑':'张安全','登记日期':'2026-10-04','备注':'HTTPS外部样式安全' },
    { id:2,status:'已确认',pending:false,abnormal:false,'样式来源':'用户输入','注入方式':'内联style','安全判定':'需审核','稿件标识':'DOC-035','经手编辑':'李审计','登记日期':'2026-10-05','备注':'用户输入内联样式需审核' },
    { id:3,status:'已确认',pending:false,abnormal:true,'样式来源':'用户style属性输入','注入方式':'style属性','安全判定':'危险','稿件标识':'DOC-036','经手编辑':'王安全','登记日期':'2026-10-06','备注':'含expression(表达式' },
    { id:4,status:'待确认',pending:true,abnormal:false,'样式来源':'https://styles.example.com/theme.js','注入方式':'@import','安全判定':'需审核','稿件标识':'DOC-037','经手编辑':'赵审核','登记日期':'2026-10-07','备注':'JS格式样式文件需审核' },
  ],
  svg: [
    { id:1,status:'已确认',pending:false,abnormal:false,'SVG路径':'/assets/icons/logo.svg','嵌入元素':'path,circle','安全判定':'安全','稿件标识':'DOC-038','经手编辑':'张安全','登记日期':'2026-10-08','备注':'标准SVG图标安全' },
    { id:2,status:'已确认',pending:false,abnormal:false,'SVG路径':'/uploads/user-avatar.svg','嵌入元素':'script,foreignObject','安全判定':'危险','稿件标识':'DOC-039','经手编辑':'李审计','登记日期':'2026-10-09','备注':'用户上传SVG含script' },
    { id:3,status:'待确认',pending:true,abnormal:false,'SVG路径':'/assets/charts/graph.svg','嵌入元素':'use,animate','安全判定':'需审核','稿件标识':'DOC-040','经手编辑':'王安全','登记日期':'2026-10-10','备注':'SVG动画元素需审核' },
    { id:4,status:'已确认',pending:false,abnormal:false,'SVG路径':'<svg><image href=\"data:image/png;base64,iVBOR...\"/></svg>','嵌入元素':'image','安全判定':'安全','稿件标识':'DOC-041','经手编辑':'张安全','登记日期':'2026-10-11','备注':'内联SVG base64图片安全' },
  ],
  mathml: [
    { id:1,status:'已确认',pending:false,abnormal:false,'公式片段':'<math><mrow><mi>x</mi><mo>=</mo><mn>1</mn></mrow></math>','嵌套标签':'mrow,mi,mo,mn','安全判定':'安全','稿件标识':'DOC-042','经手编辑':'张安全','登记日期':'2026-10-12','备注':'简单数学公式安全' },
    { id:2,status:'已确认',pending:false,abnormal:false,'公式片段':'<math><semantics><annotation-xml>alert(1)</annotation-xml></semantics></math>','嵌套标签':'semantics,annotation-xml','安全判定':'危险','稿件标识':'DOC-043','经手编辑':'李审计','登记日期':'2026-10-13','备注':'annotation可执行脚本危险' },
    { id:3,status:'待确认',pending:true,abnormal:false,'公式片段':'<math><maction actiontype=\"toggle\"><mi>x</mi><mi>y</mi></maction></math>','嵌套标签':'maction,mi','安全判定':'需审核','稿件标识':'DOC-044','经手编辑':'王安全','登记日期':'2026-10-14','备注':'maction切换行为需审核' },
  ],
  mutation: [
    { id:1,status:'已确认',pending:false,abnormal:false,'变更类型':'childList','目标元素':'div#content','安全判定':'安全','稿件标识':'DOC-045','经手编辑':'张安全','登记日期':'2026-10-15','备注':'容器子元素变更正常' },
    { id:2,status:'已确认',pending:false,abnormal:false,'变更类型':'attributes','目标元素':'script','安全判定':'危险','稿件标识':'DOC-046','经手编辑':'李审计','登记日期':'2026-10-16','备注':'script标签属性变更可疑' },
    { id:3,status:'待确认',pending:true,abnormal:false,'变更类型':'characterData','目标元素':'h1.title','安全判定':'安全','稿件标识':'DOC-047','经手编辑':'王安全','登记日期':'2026-10-17','备注':'标题文本变更正常' },
    { id:4,status:'草稿',pending:true,abnormal:false,'变更类型':'subtree','目标元素':'form#login','安全判定':'需审核','稿件标识':'DOC-048','经手编辑':'赵审核','登记日期':'2026-10-18','备注':'login表单子树变更需审' },
  ],
  template: [
    { id:1,status:'已确认',pending:false,abnormal:false,'模板标记':'{{username}}','插值内容':'John Doe','绑定目标':'textContent','稿件标识':'DOC-049','经手编辑':'张安全','登记日期':'2026-10-19','备注':'双大括号文本绑定安全' },
    { id:2,status:'已确认',pending:false,abnormal:false,'模板标记':'<%= userInput %>','插值内容':'<script>alert(1)</script>','绑定目标':'innerHTML','稿件标识':'DOC-050','经手编辑':'李审计','登记日期':'2026-10-20','备注':'innerHTML绑定含script注入' },
    { id:3,status:'待确认',pending:true,abnormal:false,'模板标记':'${data.content}','插值内容':'文章正文内容','绑定目标':'v-html','稿件标识':'DOC-051','经手编辑':'王安全','登记日期':'2026-10-21','备注':'v-html绑定需安全审核' },
    { id:4,status:'已确认',pending:false,abnormal:false,'模板标记':'{% raw %}{% endraw %}','插值内容':'{{raw_content}}','绑定目标':'textContent','稿件标识':'DOC-052','经手编辑':'张安全','登记日期':'2026-10-22','备注':'Nunjucks raw block安全' },
  ],
  attr: [
    { id:1,status:'已确认',pending:false,abnormal:false,'属性名称':'href','属性值':'https://example.com','安全判定':'安全','稿件标识':'DOC-053','经手编辑':'张安全','登记日期':'2026-10-23','备注':'HTTPS链接安全' },
    { id:2,status:'已确认',pending:false,abnormal:false,'属性名称':'src','属性值':'javascript:alert(document.cookie)','安全判定':'危险','稿件标识':'DOC-054','经手编辑':'李审计','登记日期':'2026-10-24','备注':'src使用javascript:协议高危' },
    { id:3,status:'待确认',pending:true,abnormal:false,'属性名称':'style','属性值':'background:url(javascript:alert(1))','安全判定':'危险','稿件标识':'DOC-055','经手编辑':'王安全','登记日期':'2026-10-25','备注':'style属性含dangerous表达式' },
    { id:4,status:'草稿',pending:true,abnormal:false,'属性名称':'formaction','属性值':'javascript:stealCookies()','安全判定':'危险','稿件标识':'DOC-056','经手编辑':'赵审核','登记日期':'2026-10-26','备注':'formaction危险协议' },
  ],
  comment: [
    { id:1,status:'已确认',pending:false,abnormal:false,'注释片段':'<!-- 导航菜单开始 -->','包含语句':'无代码','安全判定':'安全','稿件标识':'DOC-057','经手编辑':'张安全','登记日期':'2026-10-27','备注':'纯文本HTML注释安全' },
    { id:2,status:'已确认',pending:false,abnormal:false,'注释片段':'/* TODO: 实现登录验证 */','包含语句':'无代码','安全判定':'安全','稿件标识':'DOC-058','经手编辑':'李审计','登记日期':'2026-10-28','备注':'JS注释安全' },
    { id:3,status:'已确认',pending:false,abnormal:true,'注释片段':'<!-- <script>eval(atob(\'dXNlcg==\'))</script> -->','包含语句':'eval(atob(...))','安全判定':'危险','稿件标识':'DOC-059','经手编辑':'王安全','登记日期':'2026-10-29','备注':'注释中隐藏可执行代码' },
    { id:4,status:'待确认',pending:true,abnormal:false,'注释片段':'# python comment with os.system(\"rm -rf /\")','包含语句':'os.system(...)','安全判定':'危险','稿件标识':'DOC-060','经手编辑':'赵审核','登记日期':'2026-10-30','备注':'Python注释含系统命令' },
    // 南库箱签纸本校样：原校样标签写甲桌，原文照原样保留 <strong>甲桌</strong> 字符串。
    { id:101,status:'已确认',pending:false,abnormal:false,'注释片段':'<!-- 南库箱签纸本校样（原校样）：箱签普通标签字样 <strong>甲桌</strong>；南库三号库位，纸本实样 -->','包含语句':'箱签标签核对：甲桌','安全判定':'安全','稿件标识':'NK-BOX-2026-01','经手编辑':'林更正','登记日期':'2026-12-08','备注':'南库箱签原纸本校样，箱签标签先写甲桌；批量审核验收依据即此纸本实读记录','纸本校样':'南库箱签','校样角色':'原校样','标签字样':'甲桌' },
    // 更正为乙桌的说明校样，已完成注释审查。
    { id:102,status:'已确认',pending:false,abnormal:false,'注释片段':'<!-- 南库箱签纸本校样更正说明：箱签标签字样由原甲桌更正为乙桌，更正箱签已交来 -->','包含语句':'更正说明：南库箱签标签由甲桌改为乙桌','安全判定':'安全','稿件标识':'NK-BOX-2026-01','经手编辑':'林更正','登记日期':'2026-12-09','备注':'乙桌更正说明，已在注释审查登记并确认，供第二次验收办理','纸本校样':'南库箱签','校样角色':'更正校样','标签字样':'乙桌' },
    // 与南库更正无关的另一稿，用于回归正常核对与下载。
    { id:103,status:'已确认',pending:false,abnormal:false,'注释片段':'<!-- 北库常规箱签纸本校样：箱签普通标签字样 丙桌，核对无误 -->','包含语句':'无代码','安全判定':'安全','稿件标识':'NK-BOX-2026-02','经手编辑':'周核对','登记日期':'2026-12-09','备注':'北库常规箱签丙桌校样，与南库甲桌/乙桌更正无关','纸本校样':'北库箱签','校样角色':'原校样','标签字样':'丙桌' },
  ],
  jsonp: [
    { id:1,status:'已确认',pending:false,abnormal:false,'回调名称':'jsonpCallback','参数结构':'{"status":"ok","data":[]}','安全判定':'安全','稿件标识':'DOC-061','经手编辑':'张安全','登记日期':'2026-10-31','备注':'标准JSONP回调安全' },
    { id:2,status:'已确认',pending:false,abnormal:false,'回调名称':'callback','参数结构':'{"html":"<script>alert(1)</script>"}','安全判定':'危险','稿件标识':'DOC-062','经手编辑':'李审计','登记日期':'2026-11-01','备注':'JSONP参数含XSS注入危险' },
    { id:3,status:'待确认',pending:true,abnormal:false,'回调名称':'angular.callbacks._0','参数结构':'{}','安全判定':'需审核','稿件标识':'DOC-063','经手编辑':'王安全','登记日期':'2026-11-02','备注':'Angular JSONP回调需审核' },
  ],
  blind: [
    { id:1,status:'已确认',pending:false,abnormal:false,'注入字符串':"' OR '1'='1",'响应特征':'返回所有用户记录','判定结论':'存在注入','稿件标识':'DOC-064','经手编辑':'张安全','登记日期':'2026-11-03','备注':'SQL盲注检测阳性' },
    { id:2,status:'已确认',pending:false,abnormal:false,'注入字符串':"1' AND SLEEP(5)",'响应特征':'请求延迟5.2秒','判定结论':'存在注入','稿件标识':'DOC-065','经手编辑':'李审计','登记日期':'2026-11-04','备注':'时间盲注检测阳性' },
    { id:3,status:'已确认',pending:false,abnormal:false,'注入字符串':'normal_input','响应特征':'正常响应无异常','判定结论':'未发现注入','稿件标识':'DOC-066','经手编辑':'王安全','登记日期':'2026-11-05','备注':'正常输入无注入' },
    { id:4,status:'待确认',pending:true,abnormal:false,'注入字符串':"1; WAITFOR DELAY '00:00:05'",'响应特征':'请求延迟4.8秒','判定结论':'疑似注入','稿件标识':'DOC-067','经手编辑':'赵审核','登记日期':'2026-11-06','备注':'MSSQL延迟需确认' },
    { id:5,status:'草稿',pending:true,abnormal:false,'注入字符串':"admin'--",'响应特征':'绕过认证','判定结论':'存在注入','稿件标识':'DOC-068','经手编辑':'陈安全','登记日期':'2026-11-07','备注':'认证绕过注入草稿' },
  ],
  score: [
    { id:1,status:'已确认',pending:false,abnormal:false,'评估对象':'用户评论模块','命中规则':'XSS_SCRIPT_STRIP,XSS_ATTR_REMOVE','评分结果':'85','稿件标识':'DOC-069','经手编辑':'张安全','登记日期':'2026-11-08','备注':'严重-多规则命中高风险' },
    { id:2,status:'已确认',pending:false,abnormal:false,'评估对象':'图片上传接口','命中规则':'XSS_JS_URI_SANITIZE','评分结果':'62','稿件标识':'DOC-070','经手编辑':'李审计','登记日期':'2026-11-09','备注':'高危-图片URL可注入' },
    { id:3,status:'已确认',pending:false,abnormal:false,'评估对象':'URL跳转模块','命中规则':'XSS_JS_URI_SANITIZE','评分结果':'48','稿件标识':'DOC-071','经手编辑':'王安全','登记日期':'2026-11-10','备注':'中危-URL跳转未校验' },
    { id:4,status:'草稿',pending:true,abnormal:false,'评估对象':'首页搜索框','命中规则':'无','评分结果':'15','稿件标识':'DOC-072','经手编辑':'赵审核','登记日期':'2026-11-11','备注':'低危-输入正确转义安全' },
    { id:5,status:'待确认',pending:true,abnormal:false,'评估对象':'文件下载接口','命中规则':'XSS_DATA_URI_STRIP','评分结果':'72','稿件标识':'DOC-073','经手编辑':'陈安全','登记日期':'2026-11-12','备注':'高危-文件下载未做安全校验' },
  ],
  batch: [
    { id:1,status:'已确认',pending:false,abnormal:false,'审批范围':'过滤规则','审批结果':'通过','审批时刻':'2026-11-13T09:00:00','稿件标识':'DOC-074','经手编辑':'张安全','登记日期':'2026-11-13','备注':'批量审批5条过滤规则通过' },
    { id:2,status:'已确认',pending:false,abnormal:false,'审批范围':'白名单项','审批结果':'部分通过','审批时刻':'2026-11-13T14:30:00','稿件标识':'DOC-075','经手编辑':'李审计','登记日期':'2026-11-13','备注':'白名单3/4通过1条需修改' },
    { id:3,status:'待确认',pending:true,abnormal:false,'审批范围':'全部规则','审批结果':'加签','审批时刻':'2026-11-14T10:00:00','稿件标识':'DOC-076','经手编辑':'王安全','登记日期':'2026-11-14','备注':'全部规则需加签二级审批' },
    { id:4,status:'已确认',pending:false,abnormal:false,'审批范围':'风险评分','审批结果':'通过','审批时刻':'2026-11-14T16:00:00','稿件标识':'DOC-077','经手编辑':'赵审核','登记日期':'2026-11-14','备注':'风险评分审核通过' },
    { id:5,status:'草稿',pending:true,abnormal:false,'审批范围':'URL解析','审批结果':'驳回','审批时刻':'2026-11-15T08:00:00','稿件标识':'DOC-078','经手编辑':'陈安全','登记日期':'2026-11-15','备注':'URL解析审批驳回需补充' },
    // 南库箱签原验收：已办完的甲桌验收，验收依据显式关联注释审查#101纸本校样。
    { id:101,status:'已确认',pending:false,abnormal:false,'审批范围':'注释审查','审批结果':'通过','审批时刻':'2026-12-08T10:30:00','稿件标识':'NK-BOX-2026-01','经手编辑':'钱验收','登记日期':'2026-12-08','备注':'批量审核核对南库箱签甲桌纸本样张后登记通过；验收依据为注释审查#101的纸本实读记录','验收效力':'现行有效','更正编号':'','验收依据注释ID':'101','校样角色':'原校样','箱签字样':'甲桌','交回状态':'未交回' },
    // 与南库更正无关的另一稿验收，正常核对与下载回归用。
    { id:102,status:'已确认',pending:false,abnormal:false,'审批范围':'注释审查','审批结果':'通过','审批时刻':'2026-12-09T15:00:00','稿件标识':'NK-BOX-2026-02','经手编辑':'钱验收','登记日期':'2026-12-09','备注':'北库常规箱签丙桌纸本样张核对通过，与南库甲桌/乙桌更正无关','验收效力':'现行有效','更正编号':'','验收依据注释ID':'103','校样角色':'原校样','箱签字样':'丙桌','交回状态':'未交回' },
  ],
}

Object.assign(SEED_ROWS, rest)

// 补充额外的种子数据条目以达到容量要求
function appendExtra() {
  const tx = SEED_ROWS
  tx.filter?.push(
    { id:6,status:'已确认',pending:false,abnormal:false,'规则标识':'HTML_ENCODE_ALL','匹配模式':'/[&<>"\'=]/g','替换策略':'encode','稿件标识':'DOC-079','经手编辑':'张安全','登记日期':'2026-09-15','备注':'全局HTML实体编码规则' },
    { id:7,status:'已确认',pending:false,abnormal:false,'规则标识':'URL_PARAM_STRIP','匹配模式':'/(?:query|search|redirect|url|link)\\s*=\\s*[^&]+/gi','替换策略':'strip','稿件标识':'DOC-080','经手编辑':'李审计','登记日期':'2026-09-16','备注':'清理URL参数中的可疑跳转' },
    { id:8,status:'待确认',pending:true,abnormal:false,'规则标识':'CSS_UNSAFE_STRIP','匹配模式':'/(?:expression|behavior|javascript)\\s*:/gi','替换策略':'remove_attr','稿件标识':'DOC-081','经手编辑':'王安全','登记日期':'2026-09-17','备注':'移除CSS不安全属性值' },
  )
  tx.sanitize?.push(
    { id:6,status:'已确认',pending:false,abnormal:false,'输入片段':'<b onmouseover="alert(1)">hover me</b>','命中规则':'XSS_ATTR_REMOVE','净化结果':'<b>hover me</b>','稿件标识':'DOC-082','经手编辑':'张安全','登记日期':'2026-09-20','备注':'移除onmouseover事件' },
    { id:7,status:'待确认',pending:true,abnormal:false,'输入片段':'<math><mi xlink:href="javascript:alert(1)">x</mi></math>','命中规则':'MATHML_XLINK_STRIP','净化结果':'<math><mi>x</mi></math>','稿件标识':'DOC-083','经手编辑':'李审计','登记日期':'2026-09-21','备注':'MathML xlink协议清理' },
  )
  tx.url?.push(
    { id:6,status:'已确认',pending:false,abnormal:false,'输入URL':'//evil.com/steal.js','解析协议':'https:','安全判定':'可疑','稿件标识':'DOC-084','经手编辑':'张安全','登记日期':'2026-10-01','备注':'协议相对URL可疑' },
    { id:7,status:'已确认',pending:false,abnormal:false,'输入URL':'https://site.com?redirect=javascript:alert(1)','解析协议':'https:','安全判定':'危险','稿件标识':'DOC-085','经手编辑':'李审计','登记日期':'2026-10-02','备注':'参数含javascript协议' },
    { id:8,status:'待确认',pending:true,abnormal:false,'输入URL':'ftp://malware.example.com/payload.exe','解析协议':'ftp:','安全判定':'需审核','稿件标识':'DOC-086','经手编辑':'王安全','登记日期':'2026-10-03','备注':'FTP下载链接需审核' },
  )
  tx.dompur?.push(
    { id:5,status:'已确认',pending:false,abnormal:false,'片段来源':'innerHTML','携带节点':'form','安全判定':'需审核','稿件标识':'DOC-087','经手编辑':'张安全','登记日期':'2026-10-10','备注':'innerHTML插入form表单需审核' },
    { id:6,status:'待确认',pending:true,abnormal:false,'片段来源':'outerHTML','携带节点':'meta','安全判定':'危险','稿件标识':'DOC-088','经手编辑':'李审计','登记日期':'2026-10-11','备注':'outerHTML meta标签可能设置cookie' },
  )
  tx.style?.push(
    { id:5,status:'已确认',pending:false,abnormal:false,'样式来源':'document.createElement("style")','注入方式':'Constructed Stylesheet','安全判定':'安全','稿件标识':'DOC-089','经手编辑':'张安全','登记日期':'2026-10-15','备注':'Constructed Stylesheet API安全' },
    { id:6,status:'待确认',pending:true,abnormal:false,'样式来源':'document.adoptedStyleSheets','注入方式':'Shadow DOM','安全判定':'需审核','稿件标识':'DOC-090','经手编辑':'李审计','登记日期':'2026-10-16','备注':'Shadow DOM样式隔离待审核' },
  )
  tx.attr?.push(
    { id:5,status:'已确认',pending:false,abnormal:false,'属性名称':'srcdoc','属性值':'<div onload="alert(1)">x</div>','安全判定':'危险','稿件标识':'DOC-091','经手编辑':'张安全','登记日期':'2026-11-01','备注':'srcdoc含事件处理器' },
    { id:6,status:'已确认',pending:false,abnormal:false,'属性名称':'action','属性值':'https://evil.com/collect','安全判定':'需审核','稿件标识':'DOC-092','经手编辑':'李审计','登记日期':'2026-11-02','备注':'form action指向外部域名' },
  )
  tx.template?.push(
    { id:5,status:'已确认',pending:false,abnormal:false,'模板标记':'#{user.bio}','插值内容':'<img src=x onerror=alert(1)>','绑定目标':'dangerouslySetInnerHTML','稿件标识':'DOC-093','经手编辑':'张安全','登记日期':'2026-11-05','备注':'React dangerouslySetInnerHTML注入' },
    { id:6,status:'待确认',pending:true,abnormal:false,'模板标记':'${{constructor.constructor("return this")}}','插值内容':'__proto__污染','绑定目标':'innerHTML','稿件标识':'DOC-094','经手编辑':'李审计','登记日期':'2026-11-06','备注':'原型链污染尝试' },
  )
  tx.score?.push(
    { id:6,status:'已确认',pending:false,abnormal:false,'评估对象':'第三方脚本集成','命中规则':'XSS_SCRIPT_STRIP,XSS_ATTR_REMOVE,XSS_JS_URI_SANITIZE','评分结果':'92','稿件标识':'DOC-095','经手编辑':'张安全','登记日期':'2026-11-20','备注':'极严重-多维度XSS攻击面' },
    { id:7,status:'待确认',pending:true,abnormal:false,'评估对象':'SSR渲染输出','命中规则':'XSS_SCRIPT_STRIP','评分结果':'55','稿件标识':'DOC-096','经手编辑':'李审计','登记日期':'2026-11-21','备注':'中危-SSR未做安全转义' },
  )
  tx.batch?.push(
    { id:6,status:'已确认',pending:false,abnormal:false,'审批范围':'DOM携带','审批结果':'通过','审批时刻':'2026-11-22T11:00:00','稿件标识':'DOC-097','经手编辑':'张安全','登记日期':'2026-11-22','备注':'DOM携带模块审批通过' },
    )
}
appendExtra()

// 追加更多种子数据
{
  const tx = SEED_ROWS
  tx.filter?.push(
    { id:9,status:'已确认',pending:false,abnormal:false,'规则标识':'INNER_HTML_STRIP','匹配模式':'/innerHTML\\s*=\\s*[^;]+;/gi','替换策略':'remove','稿件标识':'DOC-099','经手编辑':'张安全','登记日期':'2026-09-22','备注':'移除innerHTML赋值操作' },
  )
  tx.whitelist?.push(
    { id:6,status:'已确认',pending:false,abnormal:false,'标签名称':'table','允许属性':'class,style,border','匹配模式':'*','稿件标识':'DOC-100','经手编辑':'张安全','登记日期':'2026-09-23','备注':'表格标签白名单' },
    { id:7,status:'待确认',pending:true,abnormal:false,'标签名称':'pre','允许属性':'class,style','匹配模式':'*','稿件标识':'DOC-101','经手编辑':'李审计','登记日期':'2026-09-24','备注':'预格式化文本标签待确认' },
  )
  tx.sanitize?.push(
    { id:8,status:'已确认',pending:false,abnormal:false,'输入片段':'<iframe src="javascript:alert(1)"></iframe>','命中规则':'XSS_JS_URI_SANITIZE','净化结果':'','稿件标识':'DOC-102','经手编辑':'王安全','登记日期':'2026-09-25','备注':'iframe清空处理' },
    { id:9,status:'草稿',pending:true,abnormal:false,'输入片段':'<link rel="stylesheet" href="data:text/css,body{background:url(javascript:alert(1))}">','命中规则':'XSS_CSS_IMPORT','净化结果':'','稿件标识':'DOC-103','经手编辑':'赵审核','登记日期':'2026-09-26','备注':'link CSS注入草稿' },
  )
  tx.blind?.push(
    { id:6,status:'已确认',pending:false,abnormal:false,'注入字符串':"' UNION SELECT username,password FROM users--",'响应特征':'返回用户凭据','判定结论':'存在注入','稿件标识':'DOC-104','经手编辑':'李审计','登记日期':'2026-11-15','备注':'UNION联合查询注入' },
    { id:7,status:'已确认',pending:false,abnormal:false,'注入字符串':'1 AND 1=CONVERT(int,(SELECT TOP 1 name FROM sysobjects))','响应特征':'类型转换错误','判定结论':'存在注入','稿件标识':'DOC-105','经手编辑':'王安全','登记日期':'2026-11-16','备注':'MSSQL盲注错误泄漏' },
    { id:8,status:'待确认',pending:true,abnormal:false,'注入字符串':"1' ORDER BY 10--",'响应特征':'返回排序结果','判定结论':'疑似注入','稿件标识':'DOC-106','经手编辑':'赵审核','登记日期':'2026-11-17','备注':'ORDER BY列数探测' },
  )
  tx.score?.push(
    { id:8,status:'已确认',pending:false,abnormal:false,'评估对象':'API网关认证','命中规则':'XSS_JS_URI_SANITIZE,HTML_ENCODE_ALL','评分结果':'35','稿件标识':'DOC-107','经手编辑':'张安全','登记日期':'2026-11-25','备注':'低危-已做编码' },
    { id:9,status:'草稿',pending:true,abnormal:false,'评估对象':'富文本编辑器','命中规则':'XSS_SCRIPT_STRIP,XSS_ATTR_REMOVE,XSS_CSS_IMPORT','评分结果':'95','稿件标识':'DOC-108','经手编辑':'陈安全','登记日期':'2026-11-26','备注':'极严重-富文本全链路XSS' },
  )
  tx.batch?.push(
    { id:8,status:'已确认',pending:false,abnormal:false,'审批范围':'盲注检测','审批结果':'通过','审批时刻':'2026-11-28T08:30:00','稿件标识':'DOC-109','经手编辑':'赵审核','登记日期':'2026-11-28','备注':'盲注检测模块全部通过' },
    { id:9,status:'待确认',pending:true,abnormal:false,'审批范围':'事件属性','审批结果':'部分通过','审批时刻':'2026-11-29T13:00:00','稿件标识':'DOC-110','经手编辑':'李审计','登记日期':'2026-11-29','备注':'事件属性2/4通过待修改' },
  )
  tx.style?.push(
    { id:7,status:'已确认',pending:false,abnormal:false,'样式来源':'<style>body{color:expression(alert(1))}</style>','注入方式':'style标签','安全判定':'危险','稿件标识':'DOC-111','经手编辑':'赵审核','登记日期':'2026-10-20','备注':'style标签CSS表达式注入' },
  )
  tx.dompur?.push(
    { id:7,status:'已确认',pending:false,abnormal:false,'片段来源':'createContextualFragment','携带节点':'link','安全判定':'危险','稿件标识':'DOC-112','经手编辑':'王安全','登记日期':'2026-10-15','备注':'RangeFragment创建link危险' },
  )
  tx.svg?.push(
    { id:5,status:'已确认',pending:false,abnormal:false,'SVG路径':'/uploads/banner.svg','嵌入元素':'a,style','安全判定':'危险','稿件标识':'DOC-113','经手编辑':'陈安全','登记日期':'2026-10-18','备注':'SVG包含可点击链接和样式' },
  )
  tx.attr?.push(
    { id:7,status:'已确认',pending:false,abnormal:false,'属性名称':'data-href','属性值':'javascript:void(0)','安全判定':'危险','稿件标识':'DOC-114','经手编辑':'赵审核','登记日期':'2026-11-05','备注':'data属性含js协议' },
  )
}