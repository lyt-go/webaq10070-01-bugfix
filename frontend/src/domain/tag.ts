import type { EntryRow } from '@/data/types'
export const MODULE = 'tag'
export const ENTITY = '构建标签'
export const NAME = '构建标签'
export const OPERATION_TERM = "确认标签"
export const FIELDS = ["标签名称", "绑定提交", "创建时刻", "稿件标识", "经手编辑", "登记日期", "备注"]
export const REQUIRED_FIELDS = ["标签名称", "绑定提交", "创建时刻"]
export const STATUS_ORDER = ["草稿", "待确认", "已确认", "已撤回"]
export const ACTION_RULES: Record<string, string> = {"确认标签": "已确认", "提交确认": "待确认", "撤回记录": "已撤回"}
const COMMIT_RE = /^[a-fA-F0-9]{8,40}$/
const TAG_RE = /^v\d+\.\d+\.\d+(-[a-zA-Z0-9.]+)?$/

export function validate(values: Record<string, string>): string[] {
  const e: string[] = []
  for (const f of REQUIRED_FIELDS) { if (!values[f]?.trim()) e.push(f) }
  if (values['标签名称']?.trim() && !TAG_RE.test(values['标签名称'].trim())) e.push('标签名称需符合语义化标签格式，如 v3.2.0')
  if (values['绑定提交']?.trim() && !COMMIT_RE.test(values['绑定提交'].trim())) e.push('绑定提交需为 git commit SHA (8-40位十六进制)')
  if (values['创建时刻']?.trim() && !/^\d{4}-\d{2}-\d{2}$/.test(values['创建时刻'].trim())) e.push('创建时刻需符合 YYYY-MM-DD 格式')
  if (values['稿件标识']?.trim() && !/^TAG-\d{4}$/.test(values['稿件标识'].trim())) e.push('稿件标识格式需为 TAG-XXXX')
  return e
}
export function actionTarget(a: string): string | undefined { return ACTION_RULES[a] }
export function domainSnapshot(rows: EntryRow[]) {
  const byStatus = Object.fromEntries(STATUS_ORDER.map(s => [s, rows.filter(r => r.status === s).length]))
  const versionTags = rows.filter(r => String(r['标签名称'] ?? '').includes('release')).length
  const securityTags = rows.filter(r => String(r['标签名称'] ?? '').includes('security')).length
  return { module: MODULE, entity: ENTITY, artifact: `${ENTITY}状态记录`, count: rows.length, abnormal: rows.filter(r => r.abnormal).length, byStatus, versionTags, securityTags, uniqueCommits: new Set(rows.map(r => String(r['绑定提交'] ?? ''))).size }
}
export function tagsByType(rows: EntryRow[]): { type: string; count: number }[] {
  const types = ['release', 'security', 'beta', 'other']
  return types.map(t => ({ type: t, count: rows.filter(r => { const n = String(r['标签名称'] ?? '').toLowerCase(); return n.includes(t) }).length }))
}
export function tagsByEditor(rows: EntryRow[]): Record<string, number> { const d: Record<string, number> = {}; for (const r of rows) { d[String(r['经手编辑'] ?? '未知')] = (d[String(r['经手编辑'] ?? '未知')] || 0) + 1 } return d }
export function tagsByDate(rows: EntryRow[]): Record<string, number> { const d: Record<string, number> = {}; for (const r of rows) { d[String(r['创建时刻'] ?? '未知')] = (d[String(r['创建时刻'] ?? '未知')] || 0) + 1 } return d }
export function findDuplicateTags(rows: EntryRow[]): string[] { const s = new Map<string, number>(); const dupes: string[] = []; for (const r of rows) { const n = String(r['标签名称'] ?? ''); const c = (s.get(n) || 0) + 1; s.set(n, c); if (c === 2) dupes.push(n) } return dupes }
// 跨模块：检查标签的提交是否与构建产物编译版本关联
export function checkTagCommitAgainstArtifact(commit: string, artifactRows: EntryRow[]): boolean { return artifactRows.some(r => String(r['签名摘要'] ?? '').includes(commit.substring(0, 12))) }