import type { EntryRow } from '@/data/types'

export const MODULE = 'pipeline'
export const ENTITY = '流水线记录'
export const NAME = '流水线记录'
export const OPERATION_TERM = "登记记录"
export const FIELDS = ["运行编号", "触发人", "执行时长", "稿件标识", "经手编辑", "登记日期", "备注"]
export const REQUIRED_FIELDS = ["运行编号", "触发人", "执行时长"]
export const STATUS_ORDER = ["草稿", "待确认", "已确认", "已撤回"]
export const ACTION_RULES: Record<string, string> = {"登记记录": "已确认", "提交确认": "待确认", "撤回记录": "已撤回"}

const PIPELINE_RE = /^#\d{4,}$/
const DURATION_RE = /^(\d+h)?(\d+m)?(\d+s)?$/i
const VALID_TRIGGERS = ['手动触发', 'Git Push', 'PR事件', '定时触发', 'Webhook']

export function validate(values: Record<string, string>): string[] {
  const errors: string[] = []
  for (const f of REQUIRED_FIELDS) { if (!values[f]?.trim()) errors.push(f) }
  if (values['运行编号']?.trim() && !PIPELINE_RE.test(values['运行编号'].trim())) errors.push('运行编号格式需为 #NNNN')
  if (values['执行时长']?.trim() && !DURATION_RE.test(values['执行时长'].trim())) errors.push('执行时长格式如 1h30m5s')
  if (values['触发人']?.trim() && values['触发人'].trim().length < 2) errors.push('触发人名称长度不足')
  if (values['稿件标识']?.trim() && !/^PIPE-\d{4}$/.test(values['稿件标识'].trim())) errors.push('稿件标识格式需为 PIPE-XXXX')
  return errors
}

export function actionTarget(action: string): string | undefined { return ACTION_RULES[action] }

export function domainSnapshot(rows: EntryRow[]) {
  const byStatus = Object.fromEntries(STATUS_ORDER.map(s => [s, rows.filter(r => r.status === s).length]))
  const uniqueTriggers = new Set(rows.map(r => String(r['触发人'] ?? ''))).size
  const totalDurationSec = rows.reduce((s, r) => {
    const d = String(r['执行时长'] ?? '0s')
    const h = d.match(/(\d+)h/); const m = d.match(/(\d+)m/); const sec = d.match(/(\d+)s/)
    return s + (h ? Number(h[1]) * 3600 : 0) + (m ? Number(m[1]) * 60 : 0) + (sec ? Number(sec[1]) : 0)
  }, 0)
  const avgMin = rows.length > 0 ? Math.floor(totalDurationSec / rows.length / 60) : 0
  return { module: MODULE, entity: ENTITY, artifact: `${ENTITY}状态记录`, count: rows.length, abnormal: rows.filter(r => r.abnormal).length, byStatus, uniqueTriggers, totalDurationSeconds: totalDurationSec, avgDurationMinutes: avgMin }
}

export function pipelinesByTrigger(rows: EntryRow[]): Record<string, number> { const d: Record<string, number> = {}; for (const r of rows) { d[String(r['触发人'] ?? '未知')] = (d[String(r['触发人'] ?? '未知')] || 0) + 1 } return d }
export function pipelinesByEditor(rows: EntryRow[]): Record<string, number> { const d: Record<string, number> = {}; for (const r of rows) { d[String(r['经手编辑'] ?? '未知')] = (d[String(r['经手编辑'] ?? '未知')] || 0) + 1 } return d }
export function pipelinesByDate(rows: EntryRow[]): Record<string, number> { const d: Record<string, number> = {}; for (const r of rows) { d[String(r['登记日期'] ?? '未知')] = (d[String(r['登记日期'] ?? '未知')] || 0) + 1 } return d }

function parseDuration(duration: string): number {
  const h = duration.match(/(\d+)h/); const m = duration.match(/(\d+)m/); const s = duration.match(/(\d+)s/)
  return (h ? Number(h[1]) * 3600 : 0) + (m ? Number(m[1]) * 60 : 0) + (s ? Number(s[1]) : 0)
}

// 按执行时长排序
export function sortByDuration(rows: EntryRow[]): { id: string; duration: string; seconds: number }[] {
  return rows.map(r => ({ id: String(r['运行编号'] ?? ''), duration: String(r['执行时长'] ?? '0s'), seconds: parseDuration(String(r['执行时长'] ?? '0s')) })).sort((a, b) => b.seconds - a.seconds)
}

// 统计触发频率
export function triggerFrequency(rows: EntryRow[]): Record<string, number> { const d: Record<string, number> = {}; for (const r of rows) { d[String(r['触发人'] ?? '未知')] = (d[String(r['触发人'] ?? '未知')] || 0) + 1 } return d }

// 跨模块：检查流水线与审计日志的关联
export function checkPipelineAuditMatch(pipeId: string, auditRows: EntryRow[]): boolean { return auditRows.some(r => String(r['备注'] ?? '').includes(pipeId) || String(r['稿件标识'] ?? '').includes(pipeId)) }