import type { EntryRow } from '@/data/types'

export const MODULE = 'docker'
export const ENTITY = '镜像层'
export const NAME = '镜像层'
export const OPERATION_TERM = "确认镜像"
export const FIELDS = ["层摘要", "创建指令", "层体积", "稿件标识", "经手编辑", "登记日期", "备注"]
export const REQUIRED_FIELDS = ["层摘要", "创建指令", "层体积"]
export const STATUS_ORDER = ["草稿", "待确认", "已确认", "已撤回"]
export const ACTION_RULES: Record<string, string> = {"确认镜像": "已确认", "提交确认": "待确认", "撤回记录": "已撤回"}

const DIGEST_RE = /^sha256:[a-fA-F0-9]{64}$/
const VALID_INSTRUCTIONS = ['FROM', 'RUN', 'COPY', 'ADD', 'CMD', 'ENTRYPOINT', 'ENV', 'WORKDIR', 'EXPOSE', 'VOLUME']
const INST_CATEGORIES: Record<string, string> = { 'FROM': '基础层', 'COPY': '代码层', 'ADD': '代码层', 'RUN': '构建层', 'CMD': '配置层', 'ENTRYPOINT': '配置层', 'ENV': '配置层', 'WORKDIR': '配置层', 'EXPOSE': '配置层', 'VOLUME': '配置层' }

function parseVolumeMB(value: string): number | null {
  const t = value.trim().toLowerCase()
  const gb = t.match(/^([\d.]+)\s*gb?$/i); if (gb) return parseFloat(gb[1]) * 1024
  const mb = t.match(/^([\d.]+)\s*mb?$/i); if (mb) return parseFloat(mb[1])
  const n = Number(t); return isNaN(n) || n < 0 ? null : n
}

export function validate(values: Record<string, string>): string[] {
  const errors: string[] = []
  for (const f of REQUIRED_FIELDS) { if (!values[f]?.trim()) errors.push(f) }
  if (values['层摘要']?.trim() && !DIGEST_RE.test(values['层摘要'].trim())) errors.push('层摘要需符合 sha256:xxx 格式')
  if (values['创建指令']?.trim() && !VALID_INSTRUCTIONS.includes(values['创建指令'].trim().split(/\s+/)[0])) errors.push('创建指令需为有效 Dockerfile 指令')
  if (values['层体积']?.trim() && parseVolumeMB(values['层体积'].trim()) === null) errors.push('层体积格式错误')
  if (values['稿件标识']?.trim() && !/^DOCK-\d{4}$/.test(values['稿件标识'].trim())) errors.push('稿件标识格式需为 DOCK-XXXX')
  return errors
}

export function actionTarget(action: string): string | undefined { return ACTION_RULES[action] }

export function domainSnapshot(rows: EntryRow[]) {
  const b = Object.fromEntries(STATUS_ORDER.map(s => [s, rows.filter(r => r.status === s).length]))
  let totalVol = 0; for (const r of rows) { totalVol += parseVolumeMB(String(r['层体积'] ?? '')) || 0 }
  const id: Record<string, number> = {}; for (const r of rows) { const instr = String(r['创建指令'] ?? '').split(/\s+/)[0]; if (instr) id[instr] = (id[instr] || 0) + 1 }
  const catDist: Record<string, number> = {}; for (const [instr, cnt] of Object.entries(id)) { const cat = INST_CATEGORIES[instr] || '未知'; catDist[cat] = (catDist[cat] || 0) + cnt }
  return { module: MODULE, entity: ENTITY, artifact: `${ENTITY}状态记录`, count: rows.length, abnormal: rows.filter(r => r.abnormal).length, byStatus: b, totalVolume: totalVol, totalMB: totalVol, instructionDist: id, categoryDist: catDist }
}

export function dockerByInstruction(rows: EntryRow[]): Record<string, number> { const d: Record<string, number> = {}; for (const r of rows) { const i = String(r['创建指令'] ?? '').split(/\s+/)[0]; if (i) d[i] = (d[i] || 0) + 1 } return d }
export function dockerTotalVolume(rows: EntryRow[]): number { return rows.reduce((s, r) => s + (parseVolumeMB(String(r['层体积'] ?? '')) || 0), 0) }
export function dockerByEditor(rows: EntryRow[]): Record<string, number> { const d: Record<string, number> = {}; for (const r of rows) { d[String(r['经手编辑'] ?? '未知')] = (d[String(r['经手编辑'] ?? '未知')] || 0) + 1 } return d }

// 按指令类型分类统计体积
export function volumeByInstructionCategory(rows: EntryRow[]): { category: string; totalMB: number; layerCount: number }[] {
  const map = new Map<string, { totalMB: number; layerCount: number }>()
  for (const r of rows) {
    const instr = String(r['创建指令'] ?? '').split(/\s+/)[0]
    const cat = INST_CATEGORIES[instr] || '未知'
    const vol = parseVolumeMB(String(r['层体积'] ?? '')) || 0
    const m = map.get(cat) || { totalMB: 0, layerCount: 0 }
    m.totalMB += vol; m.layerCount++
    map.set(cat, m)
  }
  return [...map.entries()].map(([category, v]) => ({ category, ...v })).sort((a, b) => b.totalMB - a.totalMB)
}

// 检测零体积层是否合理
export function zeroVolumeLayers(rows: EntryRow[]): { digest: string; instruction: string; isExpected: boolean }[] {
  const expectedZero = ['EXPOSE', 'WORKDIR', 'CMD']
  return rows
    .filter(r => (parseVolumeMB(String(r['层体积'] ?? '')) || 0) === 0)
    .map(r => {
      const instr = String(r['创建指令'] ?? '').split(/\s+/)[0]
      return { digest: String(r['层摘要'] ?? '').substring(0, 20) + '...', instruction: String(r['创建指令'] ?? ''), isExpected: expectedZero.includes(instr) }
    })
}