import type { EntryRow } from '@/data/types'

export const MODULE = 'lock'
export const ENTITY = '锁定文件'
export const NAME = '锁定文件'
export const OPERATION_TERM = "确认锁定"
export const FIELDS = ["文件路径", "锁定算法", "锁定版本", "稿件标识", "经手编辑", "登记日期", "备注"]
export const REQUIRED_FIELDS = ["文件路径", "锁定算法", "锁定版本"]
export const STATUS_ORDER = ["草稿", "待确认", "已确认", "已撤回"]
export const ACTION_RULES: Record<string, string> = {"确认锁定": "已确认", "提交确认": "待确认", "撤回记录": "已撤回"}

const LOCK_PATH_RE = /\.(lock|sum|hashes|yaml|toml)$/i
const VALID_ALGORITHMS = ['SHA-256', 'SHA-512', 'SHA-1', 'MD5', 'BLAKE3', 'hash']
const SEMVER_RE = /^\d+\.\d+\.\d+(-\w+)?$/
const LOCK_FILE_TYPES: Record<string, string> = {
  'package-lock.json': 'npm', 'yarn.lock': 'yarn', 'pnpm-lock.yaml': 'pnpm',
  'Cargo.lock': 'cargo', 'Gemfile.lock': 'bundler', 'poetry.lock': 'poetry',
  'integrity.shasum': 'checksum', 'go.sum': 'go',
}

export function validate(values: Record<string, string>): string[] {
  const errors: string[] = []
  for (const field of REQUIRED_FIELDS) { if (!values[field]?.trim()) errors.push(field) }
  if (values['文件路径']?.trim()) {
    if (!LOCK_PATH_RE.test(values['文件路径'].trim())) errors.push('锁定文件需以 .lock / .sum / .hashes / .yaml / .toml 结尾')
    const fileName = values['文件路径'].trim().split('/').pop() || ''
    const lockType = Object.keys(LOCK_FILE_TYPES).find(k => fileName.includes(k))
    if (!lockType) errors.push('未识别的锁定文件类型，期望 package-lock.json/yarn.lock 等')
  }
  if (values['锁定算法']?.trim() && !VALID_ALGORITHMS.includes(values['锁定算法'].trim())) errors.push(`锁定算法必须为：${VALID_ALGORITHMS.join('、')}`)
  if (values['锁定版本']?.trim() && !SEMVER_RE.test(values['锁定版本'].trim())) errors.push('锁定版本需符合 semver 格式')
  if (values['稿件标识']?.trim() && !/^LOCK-\d{4}$/.test(values['稿件标识'].trim())) errors.push('稿件标识格式需为 LOCK-XXXX')
  return errors
}

export function actionTarget(action: string): string | undefined { return ACTION_RULES[action] }

export function domainSnapshot(rows: EntryRow[]) {
  const byStatus = Object.fromEntries(STATUS_ORDER.map((status) => [status, rows.filter((row) => row.status === status).length]))
  const algoDist: Record<string, number> = {}; for (const row of rows) { algoDist[String(row['锁定算法'] ?? '未知')] = (algoDist[String(row['锁定算法'] ?? '未知')] || 0) + 1 }
  const lockTypes = new Set<string>(); for (const row of rows) {
    const fn = String(row['文件路径'] ?? '').split('/').pop() || ''
    for (const [key, type] of Object.entries(LOCK_FILE_TYPES)) { if (fn.includes(key)) lockTypes.add(type) }
  }
  return {
    module: MODULE, entity: ENTITY, artifact: `${ENTITY}状态记录`,
    count: rows.length, abnormal: rows.filter((row) => row.abnormal).length,
    byStatus, algoDist, lockTypes: [...lockTypes],
  }
}

export function locksByAlgorithm(rows: EntryRow[]): Record<string, number> {
  const dist: Record<string, number> = {}; for (const row of rows) { dist[String(row['锁定算法'] ?? '未知')] = (dist[String(row['锁定算法'] ?? '未知')] || 0) + 1 } return dist
}

export function locksByVersion(rows: EntryRow[]): Record<string, number> {
  const dist: Record<string, number> = {}; for (const row of rows) { dist[String(row['锁定版本'] ?? '未知')] = (dist[String(row['锁定版本'] ?? '未知')] || 0) + 1 } return dist
}

export function findDuplicateLockFiles(rows: EntryRow[]): string[] {
  const seen = new Map<string, number>(); const dupes: string[] = []
  for (const row of rows) { const path = String(row['文件路径'] ?? ''); const cnt = (seen.get(path) || 0) + 1; seen.set(path, cnt); if (cnt === 2) dupes.push(path) }
  return dupes
}

export function locksByEditor(rows: EntryRow[]): Record<string, number> {
  const dist: Record<string, number> = {}; for (const row of rows) { dist[String(row['经手编辑'] ?? '未知')] = (dist[String(row['经手编辑'] ?? '未知')] || 0) + 1 } return dist
}

export function locksByType(rows: EntryRow[]): Record<string, number> {
  const dist: Record<string, number> = {}
  for (const row of rows) {
    const fn = String(row['文件路径'] ?? '').split('/').pop() || ''
    let lockType = 'other'
    for (const [key, type] of Object.entries(LOCK_FILE_TYPES)) { if (fn.includes(key)) { lockType = type; break } }
    dist[lockType] = (dist[lockType] || 0) + 1
  }
  return dist
}

export function findDifferentAlgorithmInLock(rows: EntryRow[]): { path: string; algo: string; expected: string }[] {
  const algoExpectations: Record<string, string> = { 'package-lock.json': 'SHA-512', 'yarn.lock': 'SHA-256', 'pnpm-lock.yaml': 'SHA-512' }
  return rows
    .filter(row => {
      const fn = String(row['文件路径'] ?? '').split('/').pop() || ''
      const expected = Object.entries(algoExpectations).find(([k]) => fn.includes(k))?.[1]
      return expected && String(row['锁定算法'] ?? '') !== expected
    })
    .map(row => {
      const fn = String(row['文件路径'] ?? '').split('/').pop() || ''
      return { path: fn, algo: String(row['锁定算法'] ?? ''), expected: algoExpectations[fn] || 'N/A' }
    })
}

export function lockSecurityAssessment(rows: EntryRow[]): {
  usesSHA512: boolean
  hasBackwardCompatAlgos: boolean
  inconsistentAlgos: boolean
  recommendation: string
} {
  const algos = new Set(rows.map(r => String(r['锁定算法'] ?? '')))
  const usesSHA512 = algos.has('SHA-512')
  const hasBackwardCompatAlgos = algos.has('MD5') || algos.has('SHA-1')
  const inconsistentAlgos = algos.size > 1
  let recommendation = '锁定安全状态良好'
  if (hasBackwardCompatAlgos) recommendation = '检测到弱哈希算法(MD5/SHA-1)建议升级'
  if (inconsistentAlgos) recommendation = '锁定算法不一致建议统一'
  if (hasBackwardCompatAlgos && inconsistentAlgos) recommendation = '存在弱算法且算法不一致需紧急修复'
  return { usesSHA512, hasBackwardCompatAlgos, inconsistentAlgos, recommendation }
}