import type { EntryRow } from '@/data/types'

export const MODULE = 'env_var'
export const ENTITY = '环境变量'
export const NAME = '环境变量'
export const OPERATION_TERM = "确认环境"
export const FIELDS = ["变量键", "脱敏值", "注入方式", "稿件标识", "经手编辑", "登记日期", "备注"]
export const REQUIRED_FIELDS = ["变量键", "脱敏值", "注入方式"]
export const STATUS_ORDER = ["草稿", "待确认", "已确认", "已撤回"]
export const ACTION_RULES: Record<string, string> = {"确认环境": "已确认", "提交确认": "待确认", "撤回记录": "已撤回"}

const KEY_RE = /^[A-Z][A-Z0-9_]{1,100}$/
const VALID_INJECT = ['Dockerfile ENV', 'K8s ConfigMap', 'K8s Secret', 'CI Variables', 'Runtime注入', '构建参数']
const SENSITIVE_KEYWORDS = ['SECRET', 'KEY', 'TOKEN', 'PASSWORD', 'CREDENTIAL', 'ENCRYPTION', 'PRIVATE']
const INJECT_SECURITY: Record<string, string> = { 'K8s Secret': '高安全', 'CI Variables': '中安全', 'Dockerfile ENV': '低安全', '构建参数': '低安全', 'Runtime注入': '中安全', 'K8s ConfigMap': '中安全' }

export function validate(values: Record<string, string>): string[] {
  const errors: string[] = []
  for (const f of REQUIRED_FIELDS) { if (!values[f]?.trim()) errors.push(f) }
  if (values['变量键']?.trim() && !KEY_RE.test(values['变量键'].trim())) errors.push('变量键需大写开头')
  if (values['脱敏值']?.trim()) {
    if (values['脱敏值'].trim().length < 3) errors.push('脱敏值长度不足')
    if (!values['脱敏值'].trim().startsWith('***')) errors.push('脱敏值需以***开头')
  }
  if (values['注入方式']?.trim() && !VALID_INJECT.includes(values['注入方式'].trim())) errors.push(`注入方式必须为：${VALID_INJECT.join('、')}`)
  if (values['稿件标识']?.trim() && !/^ENVV-\d{4}$/.test(values['稿件标识'].trim())) errors.push('稿件标识格式需为 ENVV-XXXX')
  return errors
}

export function actionTarget(action: string): string | undefined { return ACTION_RULES[action] }

export function domainSnapshot(rows: EntryRow[]) {
  const b = Object.fromEntries(STATUS_ORDER.map(s => [s, rows.filter(r => r.status === s).length]))
  const id: Record<string, number> = {}; for (const r of rows) { id[String(r['注入方式'] ?? '未知')] = (id[String(r['注入方式'] ?? '未知')] || 0) + 1 }
  const sensitiveKeys = rows.filter(r => SENSITIVE_KEYWORDS.some(kw => String(r['变量键'] ?? '').includes(kw))).length
  const lowSecurityInjections = rows.filter(r => (INJECT_SECURITY[String(r['注入方式'] ?? '')] || '') === '低安全').length
  return { module: MODULE, entity: ENTITY, artifact: `${ENTITY}状态记录`, count: rows.length, abnormal: rows.filter(r => r.abnormal).length, byStatus: b, injectDist: id, sensitiveKeys, lowSecurityInjections }
}

export function envsByInjectMethod(rows: EntryRow[]): Record<string, number> { const d: Record<string, number> = {}; for (const r of rows) { d[String(r['注入方式'] ?? '未知')] = (d[String(r['注入方式'] ?? '未知')] || 0) + 1 } return d }

export function envsByEditor(rows: EntryRow[]): Record<string, number> { const d: Record<string, number> = {}; for (const r of rows) { d[String(r['经手编辑'] ?? '未知')] = (d[String(r['经手编辑'] ?? '未知')] || 0) + 1 } return d }

// 跨模块：检查环境变量是否在构建配置中被引用
export function checkEnvInConfig(varKey: string, configRows: EntryRow[]): boolean {
  return configRows.some(r => String(r['配置值'] ?? '').includes(`$${varKey}`) || String(r['配置值'] ?? '').includes(`\${${varKey}}`))
}

// 按敏感程度分类
export function envsBySensitivity(rows: EntryRow[]): { sensitive: { key: string; injectMethod: string }[]; normal: { key: string; injectMethod: string }[] } {
  const sensitive: { key: string; injectMethod: string }[] = []
  const normal: { key: string; injectMethod: string }[] = []
  for (const r of rows) {
    const key = String(r['变量键'] ?? '')
    const method = String(r['注入方式'] ?? '')
    if (SENSITIVE_KEYWORDS.some(kw => key.includes(kw))) { sensitive.push({ key, injectMethod: method }) }
    else { normal.push({ key, injectMethod: method }) }
  }
  return { sensitive, normal }
}

// 安全注入建议
export function injectionSecurityRecommendations(rows: EntryRow[]): { key: string; current: string; recommended: string }[] {
  return rows
    .filter(r => (INJECT_SECURITY[String(r['注入方式'] ?? '')] || '') === '低安全' && SENSITIVE_KEYWORDS.some(kw => String(r['变量键'] ?? '').includes(kw)))
    .map(r => ({ key: String(r['变量键'] ?? ''), current: String(r['注入方式'] ?? ''), recommended: 'K8s Secret' }))
}

// 统计注入方式安全性分布
export function injectionSecurityDistribution(rows: EntryRow[]): { method: string; level: string; count: number }[] {
  const dist: Record<string, { count: number }> = {}
  for (const r of rows) { const m = String(r['注入方式'] ?? ''); if (!dist[m]) dist[m] = { count: 0 }; dist[m].count++ }
  return Object.entries(dist).map(([method, v]) => ({ method, level: INJECT_SECURITY[method] || '未知', count: v.count }))
}