import type { EntryRow } from '@/data/types'

export const MODULE = 'audit'
export const ENTITY = '审计日志'
export const NAME = '审计日志'
export const OPERATION_TERM = "记录日志"
export const FIELDS = ["操作人", "操作名称", "操作时刻", "稿件标识", "经手编辑", "登记日期", "备注"]
export const REQUIRED_FIELDS = ["操作人", "操作名称", "操作时刻"]
export const STATUS_ORDER = ["草稿", "待确认", "已确认", "已撤回"]
export const ACTION_RULES: Record<string, string> = {"记录日志": "已确认", "提交确认": "待确认", "撤回记录": "已撤回"}

const VALID_OPERATIONS = ['构建触发', '构建完成', '构建失败', '部署触发', '部署完成', '回滚执行', '签名验证', '配置变更', '补丁应用', '密钥轮换']
const DATE_RE = /^\d{4}-\d{2}-\d{2}$/

export function validate(values: Record<string, string>): string[] {
  const e: string[] = []
  for (const f of REQUIRED_FIELDS) { if (!values[f]?.trim()) e.push(f) }
  if (values['操作名称']?.trim() && !VALID_OPERATIONS.includes(values['操作名称'].trim())) e.push(`操作名称必须为：${VALID_OPERATIONS.join('、')}`)
  if (values['操作时刻']?.trim() && !DATE_RE.test(values['操作时刻'].trim())) e.push('操作时刻需符合 YYYY-MM-DD 格式')
  if (values['操作人']?.trim() && values['操作人'].trim().length < 2) e.push('操作人名称长度不足')
  if (values['稿件标识']?.trim() && !/^AUDI-\d{4}$/.test(values['稿件标识'].trim())) e.push('稿件标识格式需为 AUDI-XXXX')
  return e
}

export function actionTarget(a: string): string | undefined { return ACTION_RULES[a] }

export function domainSnapshot(rows: EntryRow[]) {
  const b = Object.fromEntries(STATUS_ORDER.map(s => [s, rows.filter(r => r.status === s).length]))
  const opd: Record<string, number> = {}; for (const r of rows) { opd[String(r['操作名称'] ?? '未知')] = (opd[String(r['操作名称'] ?? '未知')] || 0) + 1 }
  const operatorSet = new Set(rows.map(r => String(r['操作人'] ?? '')))
  return { module: MODULE, entity: ENTITY, artifact: `${ENTITY}状态记录`, count: rows.length, abnormal: rows.filter(r => r.abnormal).length, byStatus: b, opDist: opd, uniqueOperators: operatorSet.size, operatorList: [...operatorSet] }
}

export function auditByOperation(rows: EntryRow[]): Record<string, number> { const d: Record<string, number> = {}; for (const r of rows) { d[String(r['操作名称'] ?? '未知')] = (d[String(r['操作名称'] ?? '未知')] || 0) + 1 } return d }
export function auditByOperator(rows: EntryRow[]): Record<string, number> { const d: Record<string, number> = {}; for (const r of rows) { d[String(r['操作人'] ?? '未知')] = (d[String(r['操作人'] ?? '未知')] || 0) + 1 } return d }
export function auditByEditor(rows: EntryRow[]): Record<string, number> { const d: Record<string, number> = {}; for (const r of rows) { d[String(r['经手编辑'] ?? '未知')] = (d[String(r['经手编辑'] ?? '未知')] || 0) + 1 } return d }

// 按日期分组审计日志
export function auditByDate(rows: EntryRow[]): Record<string, number> { const d: Record<string, number> = {}; for (const r of rows) { d[String(r['操作时刻'] ?? '未知')] = (d[String(r['操作时刻'] ?? '未知')] || 0) + 1 } return d }

// 获取某个操作人的所有审计记录
export function auditsByOperatorName(rows: EntryRow[], operatorName: string): EntryRow[] { return rows.filter(r => String(r['操作人'] ?? '') === operatorName) }

// 跨模块：检查审计日志中是否记录了密钥轮换事件
export function checkAuditForSecretRotation(rows: EntryRow[]): EntryRow[] { return rows.filter(r => String(r['操作名称'] ?? '') === '密钥轮换') }

// 统计不同操作类型的安全性风险
export function securityRiskOperations(rows: EntryRow[]): { op: string; count: number; risk: string }[] {
  const highRiskOps = new Set(['回滚执行', '配置变更', '密钥轮换'])
  const mediumRiskOps = new Set(['部署触发', '补丁应用'])
  const dist: Record<string, number> = {}
  for (const r of rows) { dist[String(r['操作名称'] ?? '未知')] = (dist[String(r['操作名称'] ?? '未知')] || 0) + 1 }
  return Object.entries(dist).map(([op, count]) => ({
    op, count,
    risk: highRiskOps.has(op) ? '高' : mediumRiskOps.has(op) ? '中' : '低',
  }))
}