import type { EntryRow } from '@/data/types'
export const MODULE = 'monitor'
export const ENTITY = '构建监控'
export const NAME = '构建监控'
export const OPERATION_TERM = "确认监控"
export const FIELDS = ["监控项", "阈值", "当前值", "稿件标识", "经手编辑", "登记日期", "备注"]
export const REQUIRED_FIELDS = ["监控项", "阈值", "当前值"]
export const STATUS_ORDER = ["草稿", "待确认", "已确认", "已撤回"]
export const ACTION_RULES: Record<string, string> = {"确认监控": "已确认", "提交确认": "待确认", "撤回记录": "已撤回"}

const VALID_METRICS = ['构建时长', '包体积', '依赖数量', '测试覆盖率', '代码重复率', '漏洞数量', 'ESLint错误数']
const VALID_UNITS: Record<string, string> = { '构建时长': '秒', '包体积': 'MB', '测试覆盖率': '%', '依赖数量': '个', '漏洞数量': '个', 'ESLint错误数': '个', '代码重复率': '%' }

export function validate(values: Record<string, string>): string[] {
  const e: string[] = []
  for (const f of REQUIRED_FIELDS) { if (!values[f]?.trim()) e.push(f) }
  if (values['监控项']?.trim() && !VALID_METRICS.includes(values['监控项'].trim())) e.push(`监控项必须为：${VALID_METRICS.join('、')}`)
  if (values['阈值']?.trim() && isNaN(Number(values['阈值']))) e.push('阈值须为数值')
  if (values['当前值']?.trim() && isNaN(Number(values['当前值']))) e.push('当前值须为数值')
  if (values['阈值']?.trim() && values['当前值']?.trim()) {
    const threshold = Number(values['阈值']); const current = Number(values['当前值'])
    if (!isNaN(threshold) && !isNaN(current) && threshold <= 0) e.push('阈值必须大于0')
  }
  if (values['稿件标识']?.trim() && !/^MONI-\d{4}$/.test(values['稿件标识'].trim())) e.push('稿件标识格式需为 MONI-XXXX')
  return e
}
export function actionTarget(a: string): string | undefined { return ACTION_RULES[a] }
export function domainSnapshot(rows: EntryRow[]) {
  const b = Object.fromEntries(STATUS_ORDER.map(s => [s, rows.filter(r => r.status === s).length]))
  const alerts = rows.filter(r => (Number(r['当前值']) || 0) > (Number(r['阈值']) || Infinity))
  const alertItems = alerts.map(r => ({ metric: String(r['监控项'] ?? ''), current: Number(r['当前值']), threshold: Number(r['阈值']) }))
  return { module: MODULE, entity: ENTITY, artifact: `${ENTITY}状态记录`, count: rows.length, abnormal: rows.filter(r => r.abnormal).length, byStatus: b, alerts: alerts.length, alertItems }
}
export function monitorByMetric(rows: EntryRow[]): Record<string, number> { const d: Record<string, number> = {}; for (const r of rows) { d[String(r['监控项'] ?? '未知')] = (d[String(r['监控项'] ?? '未知')] || 0) + 1 } return d }
export function alertingMetrics(rows: EntryRow[]): EntryRow[] { return rows.filter(r => (Number(r['当前值']) || 0) > (Number(r['阈值']) || Infinity)) }
export function monitorByEditor(rows: EntryRow[]): Record<string, number> { const d: Record<string, number> = {}; for (const r of rows) { d[String(r['经手编辑'] ?? '未知')] = (d[String(r['经手编辑'] ?? '未知')] || 0) + 1 } return d }
// 计算超出阈值的百分比
export function overThresholdPct(rows: EntryRow[]): { metric: string; pct: number }[] {
  return rows
    .filter(r => (Number(r['阈值']) || 0) > 0)
    .map(r => {
      const current = Number(r['当前值']) || 0; const threshold = Number(r['阈值']) || 1
      return { metric: String(r['监控项'] ?? ''), pct: ((current / threshold) * 100) }
    })
    .sort((a, b) => b.pct - a.pct)
}
export function unitForMetric(rows: EntryRow[]): Record<string, string> { const d: Record<string, string> = {}; for (const r of rows) { d[String(r['监控项'] ?? '')] = VALID_UNITS[String(r['监控项'] ?? '')] || '' } return d }