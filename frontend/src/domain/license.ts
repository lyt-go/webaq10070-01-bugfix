import type { EntryRow } from '@/data/types'

export const MODULE = 'license'
export const ENTITY = '许可证审计'
export const NAME = '许可证审计'
export const OPERATION_TERM = "审计许可"
export const FIELDS = ["许可名称", "使用范围", "合规判定", "稿件标识", "经手编辑", "登记日期", "备注"]
export const REQUIRED_FIELDS = ["许可名称", "使用范围", "合规判定"]
export const STATUS_ORDER = ["草稿", "待确认", "已确认", "已撤回"]
export const ACTION_RULES: Record<string, string> = {"审计许可": "已确认", "提交确认": "待确认", "撤回记录": "已撤回"}

const VALID_LICENSES = ['MIT', 'Apache-2.0', 'GPL-2.0', 'GPL-3.0', 'BSD-2-Clause', 'BSD-3-Clause', 'ISC', 'UNLICENSED', '商业许可']
const VALID_SCOPE = ['生产环境', '开发环境', '测试环境', '全环境']
const VALID_COMPLIANCE = ['合规', '不合规', '需审查', '已豁免']
const LICENSE_RISK: Record<string, { risk: string; commercialOk: boolean; saasOk: boolean }> = {
  'MIT': { risk: '低', commercialOk: true, saasOk: true },
  'Apache-2.0': { risk: '低', commercialOk: true, saasOk: true },
  'BSD-2-Clause': { risk: '低', commercialOk: true, saasOk: true },
  'BSD-3-Clause': { risk: '低', commercialOk: true, saasOk: true },
  'ISC': { risk: '低', commercialOk: true, saasOk: true },
  'GPL-2.0': { risk: '高', commercialOk: false, saasOk: false },
  'GPL-3.0': { risk: '高', commercialOk: false, saasOk: false },
  'UNLICENSED': { risk: '高', commercialOk: false, saasOk: false },
  '商业许可': { risk: '中', commercialOk: true, saasOk: true },
}

export function validate(values: Record<string, string>): string[] {
  const errors: string[] = []
  for (const field of REQUIRED_FIELDS) { if (!values[field]?.trim()) errors.push(field) }
  if (values['许可名称']?.trim() && !VALID_LICENSES.includes(values['许可名称'].trim())) errors.push(`许可名称必须为：${VALID_LICENSES.join('、')}`)
  if (values['使用范围']?.trim() && !VALID_SCOPE.includes(values['使用范围'].trim())) errors.push(`使用范围必须为：${VALID_SCOPE.join('、')}`)
  if (values['合规判定']?.trim() && !VALID_COMPLIANCE.includes(values['合规判定'].trim())) errors.push(`合规判定必须为：${VALID_COMPLIANCE.join('、')}`)
  if (values['稿件标识']?.trim() && !/^LICE-\d{4}$/.test(values['稿件标识'].trim())) errors.push('稿件标识格式需为 LICE-XXXX')
  return errors
}

export function actionTarget(action: string): string | undefined { return ACTION_RULES[action] }

export function domainSnapshot(rows: EntryRow[]) {
  const byStatus = Object.fromEntries(STATUS_ORDER.map((status) => [status, rows.filter((row) => row.status === status).length]))
  const complianceDist: Record<string, number> = {}; for (const row of rows) { complianceDist[String(row['合规判定'] ?? '未知')] = (complianceDist[String(row['合规判定'] ?? '未知')] || 0) + 1 }
  const highRiskLicenses = rows.filter(r => (LICENSE_RISK[String(r['许可名称'] ?? '')] || { risk: '未知' }).risk === '高').length
  const prodUseLicenses = rows.filter(r => String(r['使用范围'] ?? '') === '生产环境' || String(r['使用范围'] ?? '') === '全环境').length
  return { module: MODULE, entity: ENTITY, artifact: `${ENTITY}状态记录`, count: rows.length, abnormal: rows.filter((row) => row.abnormal).length, byStatus, complianceDist, highRiskLicenses, prodUseLicenses }
}

export function licensesByCompliance(rows: EntryRow[]): Record<string, number> {
  const dist: Record<string, number> = {}; for (const row of rows) { dist[String(row['合规判定'] ?? '未知')] = (dist[String(row['合规判定'] ?? '未知')] || 0) + 1 } return dist
}

export function licensesByScope(rows: EntryRow[]): Record<string, number> {
  const dist: Record<string, number> = {}; for (const row of rows) { dist[String(row['使用范围'] ?? '未知')] = (dist[String(row['使用范围'] ?? '未知')] || 0) + 1 } return dist
}

export function nonCompliantLicenses(rows: EntryRow[]): EntryRow[] { return rows.filter(r => String(r['合规判定'] ?? '') === '不合规') }
export function licensesNeedingReview(rows: EntryRow[]): EntryRow[] { return rows.filter(r => String(r['合规判定'] ?? '') === '需审查') }

export function licensesByEditor(rows: EntryRow[]): Record<string, number> {
  const dist: Record<string, number> = {}; for (const row of rows) { dist[String(row['经手编辑'] ?? '未知')] = (dist[String(row['经手编辑'] ?? '未知')] || 0) + 1 } return dist
}

// 跨模块：检查许可审计是否覆盖了依赖清单中的许可类型
export function checkLicenseCoverage(auditedLicense: string, depRows: EntryRow[]): boolean { return depRows.some(r => String(r['许可类型'] ?? '') === auditedLicense) }

// 许可风险分析
export function licenseRiskAnalysis(rows: EntryRow[]): { risk: string; licenses: string[]; count: number }[] {
  const riskGroups: Record<string, { licenses: Set<string>; count: number }> = {}
  for (const r of rows) {
    const licName = String(r['许可名称'] ?? '')
    const risk = (LICENSE_RISK[licName] || { risk: '未知' }).risk
    if (!riskGroups[risk]) riskGroups[risk] = { licenses: new Set(), count: 0 }
    riskGroups[risk].licenses.add(licName)
    riskGroups[risk].count++
  }
  return Object.entries(riskGroups).map(([risk, v]) => ({ risk, licenses: [...v.licenses], count: v.count })).sort((a, b) => { const order: Record<string, number> = { '高': 0, '中': 1, '低': 2, '未知': 3 }; return (order[a.risk] || 0) - (order[b.risk] || 0) })
}

// 生产环境许可合规检查
export function productionLicenseCompliance(rows: EntryRow[]): { compliant: boolean; violations: string[] } {
  const prodRows = rows.filter(r => String(r['使用范围'] ?? '') === '生产环境' || String(r['使用范围'] ?? '') === '全环境')
  const violations: string[] = []
  for (const r of prodRows) {
    const licName = String(r['许可名称'] ?? '')
    const info = LICENSE_RISK[licName]
    if (info && !info.commercialOk && String(r['合规判定'] ?? '') !== '已豁免') violations.push(`${licName}: ${info.risk}风险且不支持商用`)
    if (String(r['合规判定'] ?? '') === '不合规') violations.push(`${licName}: 合规判定为不合规`)
  }
  return { compliant: violations.length === 0, violations }
}

// 未覆盖的许可类型检查
export function uncoveredLicenseTypes(depRows: EntryRow[], licenseRows: EntryRow[]): string[] {
  const auditedLicenses = new Set(licenseRows.map(r => String(r['许可名称'] ?? '')))
  const depLicenses = new Set(depRows.map(r => String(r['许可类型'] ?? '')))
  return [...depLicenses].filter(l => !auditedLicenses.has(l))
}