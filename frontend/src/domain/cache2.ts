import type { EntryRow } from '@/data/types'

export const MODULE = 'cache2'
export const ENTITY = '构建缓存'
export const NAME = '构建缓存'
export const OPERATION_TERM = "确认缓存"
export const FIELDS = ["缓存键", "命中次数", "失效规则", "稿件标识", "经手编辑", "登记日期", "备注"]
export const REQUIRED_FIELDS = ["缓存键", "命中次数", "失效规则"]
export const STATUS_ORDER = ["草稿", "待确认", "已确认", "已撤回"]
export const ACTION_RULES: Record<string, string> = {"确认缓存": "已确认", "提交确认": "待确认", "撤回记录": "已撤回"}

const VALID_RULES = ['内容哈希变更', '时间到期', '手动清理', '版本号变更', '配置变更']
const CACHE_KEY_RE = /^[a-zA-Z][a-zA-Z0-9\-_]{2,100}$/

export function validate(values: Record<string, string>): string[] {
  const errors: string[] = []
  for (const f of REQUIRED_FIELDS) { if (!values[f]?.trim()) errors.push(f) }
  if (values['缓存键']?.trim()) {
    if (!CACHE_KEY_RE.test(values['缓存键'].trim())) errors.push('缓存键格式不合法，需字母开头，仅字母数字横线')
    if (values['缓存键'].trim().length < 3) errors.push('缓存键长度不足')
  }
  const hits = Number(values['命中次数'])
  if (values['命中次数']?.trim() && (isNaN(hits) || hits < 0)) errors.push('命中次数须为非负整数')
  if (hits > 1000000) errors.push('命中次数超出合理范围')
  if (values['失效规则']?.trim() && !VALID_RULES.includes(values['失效规则'].trim())) errors.push(`失效规则必须为：${VALID_RULES.join('、')}`)
  if (values['稿件标识']?.trim() && !/^CACH-\d{4}$/.test(values['稿件标识'].trim())) errors.push('稿件标识格式需为 CACH-XXXX')
  return errors
}

export function actionTarget(a: string): string | undefined { return ACTION_RULES[a] }

export function domainSnapshot(rows: EntryRow[]) {
  const byStatus = Object.fromEntries(STATUS_ORDER.map(s => [s, rows.filter(r => r.status === s).length]))
  const totalHits = rows.reduce((s, r) => s + (Number(r['命中次数']) || 0), 0)
  const avgHits = rows.length > 0 ? (totalHits / rows.length).toFixed(0) : '0'
  const rd: Record<string, number> = {}
  for (const r of rows) { const rule = String(r['失效规则'] ?? '未知'); rd[rule] = (rd[rule] || 0) + 1 }
  // 低命中率缓存 (hits < 10)
  const coldCaches = rows.filter(r => (Number(r['命中次数']) || 0) < 10).length
  return { module: MODULE, entity: ENTITY, artifact: `${ENTITY}状态记录`, count: rows.length, abnormal: rows.filter(r => r.abnormal).length, byStatus, totalHits, avgHits, coldCaches, ruleDist: rd }
}

export function cachesByRule(rows: EntryRow[]): Record<string, number> {
  const d: Record<string, number> = {}; for (const r of rows) { d[String(r['失效规则'] ?? '未知')] = (d[String(r['失效规则'] ?? '未知')] || 0) + 1 } return d
}

export function topHitRates(rows: EntryRow[], topN = 5): { key: string; hits: number }[] {
  return rows.map(r => ({ key: String(r['缓存键'] ?? ''), hits: Number(r['命中次数']) || 0 })).sort((a, b) => b.hits - a.hits).slice(0, topN)
}

export function cachesByEditor(rows: EntryRow[]): Record<string, number> {
  const d: Record<string, number> = {}; for (const r of rows) { d[String(r['经手编辑'] ?? '未知')] = (d[String(r['经手编辑'] ?? '未知')] || 0) + 1 } return d
}

// 按命中率区间分组
export function hitRateDistribution(rows: EntryRow[]): { range: string; count: number }[] {
  const ranges = [
    { min: 0, max: 9, label: '冷缓存(0-9)' },
    { min: 10, max: 100, label: '温缓存(10-100)' },
    { min: 101, max: 500, label: '热缓存(101-500)' },
    { min: 501, max: 999999, label: '极热缓存(501+)' },
  ]
  return ranges.map(({ min, max, label }) => ({
    range: label,
    count: rows.filter(r => { const h = Number(r['命中次数']) || 0; return h >= min && h <= max }).length,
  }))
}

// 找出命中率低的冷缓存需要优化
export function coldCacheRecommendations(rows: EntryRow[]): { key: string; hits: number; suggestion: string }[] {
  return rows
    .filter(r => (Number(r['命中次数']) || 0) < 10)
    .map(r => {
      const key = String(r['缓存键'] ?? '')
      const hits = Number(r['命中次数']) || 0
      const rule = String(r['失效规则'] ?? '')
      const suggestion = hits === 0 ? '建议移除或调整缓存键' : rule === '手动清理' ? '考虑换用自动失效策略' : '检查缓存键是否正确'
      return { key, hits, suggestion }
    })
}