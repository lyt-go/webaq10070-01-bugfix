import type { EntryRow } from '@/data/types'

export const MODULE = 'artifact'
export const ENTITY = '构建产物'
export const NAME = '构建产物'
export const OPERATION_TERM = "登记产物"
export const FIELDS = ["产物路径", "编译版本", "签名摘要", "稿件标识", "经手编辑", "登记日期", "备注"]
export const REQUIRED_FIELDS = ["产物路径", "编译版本", "签名摘要"]
export const STATUS_ORDER = ["草稿", "待确认", "已确认", "已撤回"]
export const ACTION_RULES: Record<string, string> = {"登记产物": "已确认", "提交确认": "待确认", "撤回记录": "已撤回"}

const PATH_RE = /^\/dist\/[a-zA-Z0-9_\-\/]+\.(js|css|html|map|json|svg|png|jpg|woff2?)$/
const SEMVER_RE = /^\d+\.\d+\.\d+(-\w+)?$/
const SIGNATURE_RE = /^[a-fA-F0-9]{64}$/
const VALID_FILE_TYPES: Record<string, string> = { 'js': 'JavaScript', 'css': 'CSS样式', 'html': 'HTML入口', 'map': 'SourceMap', 'json': '配置文件', 'svg': '矢量图像', 'png': '位图图像', 'jpg': '位图图像', 'woff': '字体文件', 'woff2': '字体文件' }

export function validate(values: Record<string, string>): string[] {
  const errors: string[] = []
  for (const field of REQUIRED_FIELDS) { if (!values[field]?.trim()) errors.push(field) }
  if (values['产物路径']?.trim() && !PATH_RE.test(values['产物路径'].trim())) errors.push('产物路径需以 /dist/ 开头，以 .js/.css/.html/.map/.json 等结尾')
  if (values['编译版本']?.trim() && !SEMVER_RE.test(values['编译版本'].trim())) errors.push('编译版本需符合 semver 格式，如 3.2.0')
  if (values['签名摘要']?.trim() && !SIGNATURE_RE.test(values['签名摘要'].trim())) errors.push('签名摘要需为64位十六进制字符串')
  if (values['稿件标识']?.trim() && !/^ARTF-\d{4}$/.test(values['稿件标识'].trim())) errors.push('稿件标识格式需为 ARTF-XXXX')
  if (values['登记日期']?.trim() && !/^\d{4}-\d{2}-\d{2}$/.test(values['登记日期'].trim())) errors.push('登记日期需符合 YYYY-MM-DD 格式')
  return errors
}

export function actionTarget(action: string): string | undefined { return ACTION_RULES[action] }

export function domainSnapshot(rows: EntryRow[]) {
  const byStatus = Object.fromEntries(STATUS_ORDER.map((status) => [status, rows.filter((row) => row.status === status).length]))
  const fileTypes: Record<string, number> = {}; for (const row of rows) { const ext = String(row['产物路径'] ?? '').split('.').pop() || '未知'; fileTypes[ext] = (fileTypes[ext] || 0) + 1 }
  const versionSet = [...new Set(rows.map(r => String(r['编译版本'] ?? '')))]
  return { module: MODULE, entity: ENTITY, artifact: `${ENTITY}状态记录`, count: rows.length, abnormal: rows.filter((row) => row.abnormal).length, byStatus, fileTypes, versions: versionSet }
}

// 按版本统计产物数
export function artifactsByVersion(rows: EntryRow[]): Record<string, number> {
  const dist: Record<string, number> = {}; for (const row of rows) { dist[String(row['编译版本'] ?? '未知')] = (dist[String(row['编译版本'] ?? '未知')] || 0) + 1 } return dist
}

// 按产物类型统计
export function artifactsByType(rows: EntryRow[]): Record<string, number> {
  const dist: Record<string, number> = {}; for (const row of rows) { const ext = String(row['产物路径'] ?? '').split('.').pop() || '未知'; dist[ext] = (dist[ext] || 0) + 1 } return dist
}

// 检查签名摘要重复
export function findDuplicateSignatures(rows: EntryRow[]): string[] {
  const seen = new Map<string, number>(); const dupes: string[] = []
  for (const row of rows) { const sig = String(row['签名摘要'] ?? ''); const cnt = (seen.get(sig) || 0) + 1; seen.set(sig, cnt); if (cnt === 2) dupes.push(sig) }
  return dupes
}

// 跨模块：检查产物是否在构建配置中引用
export function checkArtifactInConfig(artifactPath: string, configRows: EntryRow[]): boolean { return configRows.some(r => String(r['配置值'] ?? '').includes(artifactPath)) }

// 跨模块：检查产物签名是否已通过验证
export function checkArtifactSignStatus(artifactPath: string, signRows: EntryRow[]): { signed: boolean; verified: boolean; result: string } {
  const sign = signRows.find(r => String(r['签名对象'] ?? '') === artifactPath || artifactPath.includes(String(r['签名对象'] ?? '')))
  if (!sign) return { signed: false, verified: false, result: '未签名' }
  return { signed: true, verified: String(sign['验证结果'] ?? '') === '通过', result: String(sign['验证结果'] ?? '未知') }
}

// 按经手编辑统计
export function artifactsByEditor(rows: EntryRow[]): Record<string, number> {
  const dist: Record<string, number> = {}; for (const row of rows) { dist[String(row['经手编辑'] ?? '未知')] = (dist[String(row['经手编辑'] ?? '未知')] || 0) + 1 } return dist
}

// 按产物文件类型描述统计
export function artifactsByFileTypeDescription(rows: EntryRow[]): { type: string; description: string; count: number }[] {
  const cnt = new Map<string, number>(); for (const r of rows) { const ext = String(r['产物路径'] ?? '').split('.').pop() || '未知'; cnt.set(ext, (cnt.get(ext) || 0) + 1) }
  return [...cnt.entries()].map(([ext, count]) => ({ type: ext, description: VALID_FILE_TYPES[ext] || '未知类型', count }))
}

// 按日期统计产物
export function artifactsByDate(rows: EntryRow[]): Record<string, number> { const d: Record<string, number> = {}; for (const r of rows) { d[String(r['登记日期'] ?? '未知')] = (d[String(r['登记日期'] ?? '未知')] || 0) + 1 } return d }

// 检查是否所有产物都已签名
export function artifactSignCoverage(artifactRows: EntryRow[], signRows: EntryRow[]): { total: number; signed: number; unsigned: number; coverage: string } {
  const signedPaths = new Set(signRows.map(r => String(r['签名对象'] ?? '')))
  let signed = 0
  for (const a of artifactRows) { if ([...signedPaths].some(p => String(a['产物路径'] ?? '').includes(p) || p.includes(String(a['产物路径'] ?? '')))) signed++ }
  return { total: artifactRows.length, signed, unsigned: artifactRows.length - signed, coverage: artifactRows.length > 0 ? ((signed / artifactRows.length) * 100).toFixed(1) + '%' : '0%' }
}