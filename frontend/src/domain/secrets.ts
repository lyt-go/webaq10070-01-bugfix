import type { EntryRow } from '@/data/types'

export const MODULE = 'secrets'
export const ENTITY = '密钥扫描'
export const NAME = '密钥扫描'
export const OPERATION_TERM = "登记扫描"
export const FIELDS = ["扫描对象", "命中规则", "处理方式", "稿件标识", "经手编辑", "登记日期", "备注"]
export const REQUIRED_FIELDS = ["扫描对象", "命中规则", "处理方式"]
export const STATUS_ORDER = ["草稿", "待确认", "已确认", "已撤回"]
export const ACTION_RULES: Record<string, string> = {"登记扫描": "已确认", "提交确认": "待确认", "撤回记录": "已撤回"}

const VALID_HANDLING = ['已移除', '已脱敏', '已轮换', '豁免', '待处理']
const VALID_RULES_LIST = ['AWS Key', 'Private Key', 'Bearer Token', 'Password Pattern', 'API Key', 'JWT Token', 'Certificate']
const RISK_LEVELS: Record<string, string> = { 'Private Key': '严重', 'AWS Key': '高危', 'Bearer Token': '高危', 'JWT Token': '中危', 'API Key': '中危', 'Password Pattern': '中危', 'Certificate': '低危' }

export function validate(values: Record<string, string>): string[] {
  const e: string[] = []
  for (const f of REQUIRED_FIELDS) { if (!values[f]?.trim()) e.push(f) }
  if (values['命中规则']?.trim() && !VALID_RULES_LIST.includes(values['命中规则'].trim())) e.push(`命中规则必须为：${VALID_RULES_LIST.join('、')}`)
  if (values['处理方式']?.trim() && !VALID_HANDLING.includes(values['处理方式'].trim())) e.push(`处理方式必须为：${VALID_HANDLING.join('、')}`)
  if (values['扫描对象']?.trim() && values['扫描对象'].trim().length < 3) e.push('扫描对象路径长度不足')
  if (values['稿件标识']?.trim() && !/^SECR-\d{4}$/.test(values['稿件标识'].trim())) e.push('稿件标识格式需为 SECR-XXXX')
  return e
}

export function actionTarget(a: string): string | undefined { return ACTION_RULES[a] }

export function domainSnapshot(rows: EntryRow[]) {
  const b = Object.fromEntries(STATUS_ORDER.map(s => [s, rows.filter(r => r.status === s).length]))
  const rd: Record<string, number> = {}; for (const r of rows) { rd[String(r['命中规则'] ?? '未知')] = (rd[String(r['命中规则'] ?? '未知')] || 0) + 1 }
  const hd: Record<string, number> = {}; for (const r of rows) { hd[String(r['处理方式'] ?? '未知')] = (hd[String(r['处理方式'] ?? '未知')] || 0) + 1 }
  const pendingCount = rows.filter(r => String(r['处理方式'] ?? '') === '待处理').length
  return { module: MODULE, entity: ENTITY, artifact: `${ENTITY}状态记录`, count: rows.length, abnormal: rows.filter(r => r.abnormal).length, byStatus: b, ruleDist: rd, handlingDist: hd, pendingCount }
}

export function secretsByRule(rows: EntryRow[]): Record<string, number> { const d: Record<string, number> = {}; for (const r of rows) { d[String(r['命中规则'] ?? '未知')] = (d[String(r['命中规则'] ?? '未知')] || 0) + 1 } return d }
export function secretsByHandling(rows: EntryRow[]): Record<string, number> { const d: Record<string, number> = {}; for (const r of rows) { d[String(r['处理方式'] ?? '未知')] = (d[String(r['处理方式'] ?? '未知')] || 0) + 1 } return d }
export function pendingSecrets(rows: EntryRow[]): EntryRow[] { return rows.filter(r => String(r['处理方式'] ?? '') === '待处理') }
export function secretsByEditor(rows: EntryRow[]): Record<string, number> { const d: Record<string, number> = {}; for (const r of rows) { d[String(r['经手编辑'] ?? '未知')] = (d[String(r['经手编辑'] ?? '未知')] || 0) + 1 } return d }

// 跨模块：检查扫描对象是否与构建产物路径匹配
export function checkSecretInArtifact(scanObject: string, artifactRows: EntryRow[]): boolean { return artifactRows.some(r => String(r['产物路径'] ?? '').includes(scanObject)) }

// 按风险等级分类密钥
export function secretsByRiskLevel(rows: EntryRow[]): Record<string, number> {
  const d: Record<string, number> = { 严重: 0, 高危: 0, 中危: 0, 低危: 0 }
  for (const r of rows) {
    const rule = String(r['命中规则'] ?? '')
    const level = RISK_LEVELS[rule] || '低危'
    d[level] = (d[level] || 0) + 1
  }
  return d
}

// 安全风险评分
export function secretsRiskScore(rows: EntryRow[]): number {
  const weights: Record<string, number> = { 严重: 25, 高危: 15, 中危: 8, 低危: 2 }
  let score = 0
  for (const r of rows) {
    const rule = String(r['命中规则'] ?? '')
    const level = RISK_LEVELS[rule] || '低危'
    if (String(r['处理方式'] ?? '') === '待处理') score += (weights[level] || 2) * 2
    else if (String(r['处理方式'] ?? '') === '豁免') score += (weights[level] || 2) * 0.5
    else score += (weights[level] || 2) * 0.2
  }
  return score
}

// 按扫描对象类型分类
export function secretsByObjectType(rows: EntryRow[]): { type: string; count: number }[] {
  const cnt = new Map<string, number>()
  for (const r of rows) {
    const obj = String(r['扫描对象'] ?? '')
    const type = obj.startsWith('/dist/') ? '构建产物' : obj.startsWith('/src/') ? '源码文件' : obj.startsWith('/') ? '配置文件' : '其他'
    cnt.set(type, (cnt.get(type) || 0) + 1)
  }
  return [...cnt.entries()].map(([type, count]) => ({ type, count }))
}