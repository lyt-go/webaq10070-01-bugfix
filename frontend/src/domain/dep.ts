import type { EntryRow } from '@/data/types'

export const MODULE = 'dep'
export const ENTITY = '依赖清单'
export const NAME = '依赖清单'
export const OPERATION_TERM = "确认清单"
export const FIELDS = ["包名", "安装版本", "许可类型", "稿件标识", "经手编辑", "登记日期", "备注"]
export const REQUIRED_FIELDS = ["包名", "安装版本", "许可类型"]
export const STATUS_ORDER = ["草稿", "待确认", "已确认", "已撤回"]
export const ACTION_RULES: Record<string, string> = {"确认清单": "已确认", "提交确认": "待确认", "撤回记录": "已撤回"}

const PACKAGE_RE = /^@?[a-zA-Z][a-zA-Z0-9_\-/]{1,100}$/
const SEMVER_RE = /^\d+\.\d+\.\d+(-\w+)?$/
const VALID_LICENSES = ['MIT', 'Apache-2.0', 'GPL-2.0', 'GPL-3.0', 'BSD-2-Clause', 'BSD-3-Clause', 'ISC', 'UNLICENSED', '商业许可']
const LICENSES_POLICY: Record<string, { productionAllowed: boolean; notes: string }> = {
  'MIT': { productionAllowed: true, notes: '无限制使用' },
  'Apache-2.0': { productionAllowed: true, notes: '需保留NOTICE文件' },
  'GPL-2.0': { productionAllowed: false, notes: '需开源衍生代码' },
  'GPL-3.0': { productionAllowed: false, notes: '需开源衍生代码且有专利条款' },
  'BSD-2-Clause': { productionAllowed: true, notes: '免责声明需保留' },
  'BSD-3-Clause': { productionAllowed: true, notes: '禁止用作者名义推广' },
  'ISC': { productionAllowed: true, notes: '等同于MIT的简化版' },
  'UNLICENSED': { productionAllowed: false, notes: '不明确许可需确认' },
  '商业许可': { productionAllowed: true, notes: '遵循商业合同条款' },
}

export function validate(values: Record<string, string>): string[] {
  const errors: string[] = []
  for (const field of REQUIRED_FIELDS) { if (!values[field]?.trim()) errors.push(field) }
  if (values['包名']?.trim() && !PACKAGE_RE.test(values['包名'].trim())) errors.push('包名格式不合法')
  if (values['安装版本']?.trim() && !SEMVER_RE.test(values['安装版本'].trim())) errors.push('安装版本需符合 semver 格式')
  if (values['许可类型']?.trim() && !VALID_LICENSES.includes(values['许可类型'].trim())) errors.push(`许可类型必须为：${VALID_LICENSES.join('、')}`)
  if (values['稿件标识']?.trim() && !/^DEP-\d{4}$/.test(values['稿件标识'].trim())) errors.push('稿件标识格式需为 DEP-XXXX')
  return errors
}

export function actionTarget(action: string): string | undefined { return ACTION_RULES[action] }

export function domainSnapshot(rows: EntryRow[]) {
  const byStatus = Object.fromEntries(STATUS_ORDER.map((status) => [status, rows.filter((row) => row.status === status).length]))
  const licenseDist: Record<string, number> = {}; for (const row of rows) { licenseDist[String(row['许可类型'] ?? '未知')] = (licenseDist[String(row['许可类型'] ?? '未知')] || 0) + 1 }
  const productionBlocked = rows.filter(r => {
    const lic = String(r['许可类型'] ?? '')
    return !(LICENSES_POLICY[lic]?.productionAllowed ?? false)
  }).length
  const uniquePackages = new Set(rows.map(r => r['包名'])).size
  const scopedPackages = rows.filter(r => String(r['包名'] ?? '').startsWith('@')).length
  return { module: MODULE, entity: ENTITY, artifact: `${ENTITY}状态记录`, count: rows.length, abnormal: rows.filter((row) => row.abnormal).length, byStatus, licenseDist, productionBlocked, uniquePackages, scopedPackages }
}

export function depsByLicense(rows: EntryRow[]): Record<string, number> {
  const dist: Record<string, number> = {}; for (const row of rows) { dist[String(row['许可类型'] ?? '未知')] = (dist[String(row['许可类型'] ?? '未知')] || 0) + 1 } return dist
}

export function depsByPackage(rows: EntryRow[]): Record<string, number> {
  const dist: Record<string, number> = {}; for (const row of rows) { dist[String(row['包名'] ?? '未知')] = (dist[String(row['包名'] ?? '未知')] || 0) + 1 } return dist
}

export function multiVersionDeps(rows: EntryRow[]): string[] {
  const versions = new Map<string, Set<string>>(); for (const row of rows) { const pkg = String(row['包名'] ?? ''); const ver = String(row['安装版本'] ?? ''); if (!versions.has(pkg)) versions.set(pkg, new Set()); versions.get(pkg)!.add(ver) }
  return [...versions.entries()].filter(([, v]) => v.size > 1).map(([name, v]) => `${name} (${v.size}版本)`)
}

export function findDepDuplicates(rows: EntryRow[]): string[] {
  const seen = new Map<string, number>(); const dupes: string[] = []
  for (const row of rows) { const key = String(row['包名'] ?? ''); const cnt = (seen.get(key) || 0) + 1; seen.set(key, cnt); if (cnt === 2) dupes.push(key) }
  return dupes
}

// 跨模块：检查依赖是否在漏洞记录中
export function checkDepInVuln(packageName: string, vulnRows: EntryRow[]): boolean { return vulnRows.some(r => String(r['受影响包'] ?? '') === packageName) }

// 跨模块：检查许可类型是否在许可证审计中
export function checkDepLicenseAudited(licenseType: string, licenseRows: EntryRow[]): boolean { return licenseRows.some(r => String(r['许可名称'] ?? '') === licenseType) }

export function depsByEditor(rows: EntryRow[]): Record<string, number> {
  const dist: Record<string, number> = {}; for (const row of rows) { dist[String(row['经手编辑'] ?? '未知')] = (dist[String(row['经手编辑'] ?? '未知')] || 0) + 1 } return dist
}

export function depsByVersion(rows: EntryRow[]): Record<string, number> {
  const dist: Record<string, number> = {}; for (const row of rows) { dist[String(row['安装版本'] ?? '未知')] = (dist[String(row['安装版本'] ?? '未知')] || 0) + 1 } return dist
}

// 按许可策略分组
export function depsByLicensePolicy(rows: EntryRow[]): { productionAllowed: number; productionBlocked: number; needsReview: number } {
  let productionAllowed = 0; let productionBlocked = 0; let needsReview = 0
  for (const row of rows) {
    const lic = String(row['许可类型'] ?? '')
    const policy = LICENSES_POLICY[lic]
    if (!policy) needsReview++
    else if (policy.productionAllowed) productionAllowed++
    else productionBlocked++
  }
  return { productionAllowed, productionBlocked, needsReview }
}

// 生产环境依赖安全审计
export function productionDepAudit(rows: EntryRow[]): { safe: EntryRow[]; blocked: EntryRow[]; unknown: EntryRow[] } {
  const safe: EntryRow[] = []; const blocked: EntryRow[] = []; const unknown: EntryRow[] = []
  for (const row of rows) {
    const lic = String(row['许可类型'] ?? '')
    const policy = LICENSES_POLICY[lic]
    if (!policy) unknown.push(row)
    else if (policy.productionAllowed) safe.push(row)
    else blocked.push(row)
  }
  return { safe, blocked, unknown }
}

// 按作用域(scoped)和非作用域分组
export function depsByScope(rows: EntryRow[]): { scoped: number; unscoped: number } {
  const scoped = rows.filter(r => String(r['包名'] ?? '').startsWith('@')).length
  return { scoped, unscoped: rows.length - scoped }
}

// 统计指定许可类型的依赖包列表
export function depsWithLicense(rows: EntryRow[], license: string): EntryRow[] { return rows.filter(r => String(r['许可类型'] ?? '') === license) }

// 跨模块：检查依赖清单中哪些包缺少漏洞扫描
export function depsWithoutVulnScan(rows: EntryRow[], vulnRows: EntryRow[]): string[] {
  const scannedPackages = new Set(vulnRows.map(r => String(r['受影响包'] ?? '')))
  return [...new Set(rows.map(r => String(r['包名'] ?? '')))].filter(p => !scannedPackages.has(p))
}