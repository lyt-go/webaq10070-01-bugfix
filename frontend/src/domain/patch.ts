import type { EntryRow } from '@/data/types'

export const MODULE = 'patch'
export const ENTITY = '补丁管理'
export const NAME = '补丁管理'
export const OPERATION_TERM = "应用补丁"
export const FIELDS = ["补丁编号", "目标版本", "应用时刻", "稿件标识", "经手编辑", "登记日期", "备注"]
export const REQUIRED_FIELDS = ["补丁编号", "目标版本", "应用时刻"]
export const STATUS_ORDER = ["草稿", "待确认", "已确认", "已撤回"]
export const ACTION_RULES: Record<string, string> = {"应用补丁": "已确认", "提交确认": "待确认", "撤回记录": "已撤回"}

const PATCH_RE = /^PATCH-\d{6}$/
const SEMVER_RE = /^\d+\.\d+\.\d+(-\w+)?$/
const DATE_RE = /^\d{4}-\d{2}-\d{2}$/

export function validate(values: Record<string, string>): string[] {
  const e: string[] = []
  for (const f of REQUIRED_FIELDS) { if (!values[f]?.trim()) e.push(f) }
  if (values['补丁编号']?.trim() && !PATCH_RE.test(values['补丁编号'].trim())) e.push('补丁编号格式需为 PATCH-XXXXXX')
  if (values['目标版本']?.trim() && !SEMVER_RE.test(values['目标版本'].trim())) e.push('目标版本需符合 semver 格式')
  if (values['应用时刻']?.trim() && !DATE_RE.test(values['应用时刻'].trim())) e.push('应用时刻需符合 YYYY-MM-DD 格式')
  if (values['稿件标识']?.trim() && !/^PAT-\d{4}$/.test(values['稿件标识'].trim())) e.push('稿件标识格式需为 PAT-XXXX')
  return e
}

export function actionTarget(a: string): string | undefined { return ACTION_RULES[a] }

export function domainSnapshot(rows: EntryRow[]) {
  const b = Object.fromEntries(STATUS_ORDER.map(s => [s, rows.filter(r => r.status === s).length]))
  const versionSet = [...new Set(rows.map(r => String(r['目标版本'] ?? '')))]
  const appliedCount = rows.filter(r => r.status === '已确认').length
  return {
    module: MODULE, entity: ENTITY, artifact: `${ENTITY}状态记录`,
    count: rows.length, abnormal: rows.filter(r => r.abnormal).length,
    byStatus: b, targetVersions: versionSet, appliedCount,
    applyRate: rows.length > 0 ? ((appliedCount / rows.length) * 100).toFixed(1) + '%' : '0%',
  }
}

export function patchesByTargetVersion(rows: EntryRow[]): Record<string, number> {
  const d: Record<string, number> = {}
  for (const r of rows) { d[String(r['目标版本'] ?? '未知')] = (d[String(r['目标版本'] ?? '未知')] || 0) + 1 }
  return d
}

export function patchesByEditor(rows: EntryRow[]): Record<string, number> {
  const d: Record<string, number> = {}
  for (const r of rows) { d[String(r['经手编辑'] ?? '未知')] = (d[String(r['经手编辑'] ?? '未知')] || 0) + 1 }
  return d
}

// 跨模块：检查补丁目标版本与漏洞记录中受影响包的关联
export function checkPatchForVuln(targetVersion: string, vulnRows: EntryRow[]): EntryRow[] {
  return vulnRows.filter(r => {
    const pkg = String(r['受影响包'] ?? '')
    return pkg.includes(targetVersion) || targetVersion.includes(pkg)
  })
}

// 按应用日期统计补丁数量
export function patchesByDate(rows: EntryRow[]): Record<string, number> {
  const d: Record<string, number> = {}
  for (const r of rows) { d[String(r['应用时刻'] ?? '未知')] = (d[String(r['应用时刻'] ?? '未知')] || 0) + 1 }
  return d
}

// 补丁时效性分析
export function patchTimeliness(rows: EntryRow[]): { id: string; version: string; applied: string; registered: string; delayDays: number }[] {
  return rows.map(r => {
    const applied = String(r['应用时刻'] ?? '')
    const registered = String(r['登记日期'] ?? '')
    const aDate = new Date(applied)
    const rDate = new Date(registered)
    const delayDays = isNaN(aDate.getTime()) || isNaN(rDate.getTime()) ? 0 : Math.round((aDate.getTime() - rDate.getTime()) / (1000 * 3600 * 24))
    return { id: String(r['补丁编号'] ?? ''), version: String(r['目标版本'] ?? ''), applied, registered, delayDays }
  }).sort((a, b) => b.delayDays - a.delayDays)
}

// 补丁覆盖率分析
export function patchCoverageByVersion(rows: EntryRow[]): { version: string; patches: number; coverage: string }[] {
  const byVersion = new Map<string, number>()
  for (const r of rows) {
    const v = String(r['目标版本'] ?? '')
    byVersion.set(v, (byVersion.get(v) || 0) + 1)
  }
  const max = Math.max(1, ...byVersion.values())
  return [...byVersion.entries()].map(([version, patches]) => ({
    version, patches,
    coverage: patches >= 5 ? '高' : patches >= 3 ? '中' : '低',
  }))
}