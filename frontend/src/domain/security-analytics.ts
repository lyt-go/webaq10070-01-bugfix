/**
 * 跨模块安全分析服务 - 提供跨多个模块的综合安全分析
 * 此文件为容量材料扩展，强化构建溯源审查台的安全分析能力
 */
import type { EntryRow } from '@/data/types'

// ===== 漏洞与依赖关联分析 =====

export type VulnDepMatrix = {
  depName: string
  depVersion: string
  vulnId: string
  severity: string
  patched: boolean
  riskScore: number
}

export function buildVulnDependencyMatrix(depRows: EntryRow[], vulnRows: EntryRow[], patchRows: EntryRow[]): VulnDepMatrix[] {
  const result: VulnDepMatrix[] = []
  for (const dep of depRows) {
    const pkgName = String(dep['包名'] ?? '')
    const relatedVulns = vulnRows.filter(v => String(v['受影响包'] ?? '') === pkgName)
    for (const vuln of relatedVulns) {
      const severity = String(vuln['严重等级'] ?? '信息')
      const scores: Record<string, number> = { '严重': 100, '高危': 75, '中危': 50, '低危': 25, '信息': 10 }
      const vulnId = String(vuln['漏洞编号'] ?? '')
      const patched = patchRows.some(p => {
        const reason = String(p['备注'] ?? '')
        return reason.includes(vulnId) || reason.includes(pkgName)
      })
      result.push({
        depName: pkgName,
        depVersion: String(dep['安装版本'] ?? ''),
        vulnId,
        severity,
        patched,
        riskScore: scores[severity] || 0,
      })
    }
  }
  return result.sort((a, b) => b.riskScore - a.riskScore)
}

// ===== 构建安全评分 =====

export type BuildSecurityScore = {
  overallScore: number
  artifactCount: number
  dependencyCount: number
  vulnCount: number
  criticalVulnCount: number
  unpatchedCount: number
  signFailCount: number
  secretsPendingCount: number
  rating: string
  recommendations: string[]
}

export function calculateSecurityScore(
  artifactRows: EntryRow[],
  depRows: EntryRow[],
  vulnRows: EntryRow[],
  patchRows: EntryRow[],
  signRows: EntryRow[],
  secretsRows: EntryRow[],
): BuildSecurityScore {
  const criticalVulnCount = vulnRows.filter(r => {
    const s = String(r['严重等级'] ?? '')
    return s === '严重' || s === '高危'
  }).length

  const confirmedPatches = patchRows.filter(r => r.status === '已确认').length
  const totalVulns = vulnRows.length
  const unpatchedCount = Math.max(0, totalVulns - confirmedPatches)

  const signFailCount = signRows.filter(r => {
    const result = String(r['验证结果'] ?? '')
    return result === '未通过' || result === '警告'
  }).length

  const secretsPendingCount = secretsRows.filter(r => {
    const handling = String(r['处理方式'] ?? '')
    return handling === '待处理'
  }).length

  // 评分逻辑: 100分制
  let score = 100
  score -= criticalVulnCount * 15        // 每个严重/高危漏洞 -15
  score -= unpatchedCount * 5             // 每个未打补丁的 -5
  score -= signFailCount * 10             // 签名失败 -10
  score -= secretsPendingCount * 8        // 待处理密钥 -8
  score = Math.max(0, Math.min(100, score))

  const rating = score >= 90 ? '优秀' : score >= 70 ? '良好' : score >= 50 ? '一般' : score >= 30 ? '较差' : '严重风险'
  const recommendations: string[] = []
  if (criticalVulnCount > 0) recommendations.push(`立即修复${criticalVulnCount}个严重/高危漏洞`)
  if (unpatchedCount > 0) recommendations.push(`还有${unpatchedCount}个漏洞未打补丁`)
  if (signFailCount > 0) recommendations.push(`${signFailCount}个签名验证失败需排查`)
  if (secretsPendingCount > 0) recommendations.push(`${secretsPendingCount}个密钥待处理`)
  if (recommendations.length === 0) recommendations.push('当前构建安全性良好')

  return {
    overallScore: score,
    artifactCount: artifactRows.length,
    dependencyCount: depRows.length,
    vulnCount: totalVulns,
    criticalVulnCount,
    unpatchedCount,
    signFailCount,
    secretsPendingCount,
    rating,
    recommendations,
  }
}

// ===== 许可证合规矩阵 =====

export type LicenseComplianceMatrix = {
  licenseName: string
  depCount: number
  complianceStatus: string
  scope: string
  riskLevel: string
}

export function buildLicenseComplianceMatrix(depRows: EntryRow[], licenseRows: EntryRow[]): LicenseComplianceMatrix[] {
  const result: LicenseComplianceMatrix[] = []
  for (const lic of licenseRows) {
    const licName = String(lic['许可名称'] ?? '')
    const depWithLicense = depRows.filter(d => String(d['许可类型'] ?? '') === licName)
    const riskLevel = licName === 'GPL-3.0' ? '高' : licName === '商业许可' ? '中' : '低'
    result.push({
      licenseName: licName,
      depCount: depWithLicense.length,
      complianceStatus: String(lic['合规判定'] ?? '未知'),
      scope: String(lic['使用范围'] ?? '未知'),
      riskLevel,
    })
  }
  return result.sort((a, b) => b.depCount - a.depCount)
}

// ===== 构建流水线效能分析 =====

export type PipelineEfficiencyReport = {
  totalRuns: number
  avgDuration: string
  longestRun: { id: string; duration: string; trigger: string }
  shortestRun: { id: string; duration: string; trigger: string }
  triggerDistribution: Record<string, number>
}

function parseDurationToSeconds(duration: string): number {
  const h = duration.match(/(\d+)h/); const m = duration.match(/(\d+)m/); const s = duration.match(/(\d+)s/)
  return (h ? Number(h[1]) * 3600 : 0) + (m ? Number(m[1]) * 60 : 0) + (s ? Number(s[1]) : 0)
}

export function analyzePipelineEfficiency(pipelineRows: EntryRow[]): PipelineEfficiencyReport {
  const withDuration = pipelineRows.map(r => ({
    id: String(r['运行编号'] ?? ''),
    duration: String(r['执行时长'] ?? '0s'),
    seconds: parseDurationToSeconds(String(r['执行时长'] ?? '0s')),
    trigger: String(r['触发人'] ?? ''),
  }))

  const sorted = [...withDuration].sort((a, b) => b.seconds - a.seconds)
  const triggerDist: Record<string, number> = {}
  for (const p of withDuration) { triggerDist[p.trigger] = (triggerDist[p.trigger] || 0) + 1 }

  const totalSeconds = withDuration.reduce((s, p) => s + p.seconds, 0)
  const avgSecs = withDuration.length > 0 ? totalSeconds / withDuration.length : 0
  const avgM = Math.floor(avgSecs / 60); const avgS = Math.round(avgSecs % 60)

  return {
    totalRuns: pipelineRows.length,
    avgDuration: `${avgM}m${avgS}s`,
    longestRun: { id: sorted[0]?.id ?? 'N/A', duration: sorted[0]?.duration ?? 'N/A', trigger: sorted[0]?.trigger ?? 'N/A' },
    shortestRun: { id: sorted[sorted.length - 1]?.id ?? 'N/A', duration: sorted[sorted.length - 1]?.duration ?? 'N/A', trigger: sorted[sorted.length - 1]?.trigger ?? 'N/A' },
    triggerDistribution: triggerDist,
  }
}

// ===== 部署验证汇总 =====

export type DeployVerificationSummary = {
  totalDeploys: number
  passed: number
  failed: number
  warned: number
  envDistribution: Record<string, { total: number; passed: number; failed: number }>
  passRate: string
}

export function analyzeDeployVerification(deployRows: EntryRow[]): DeployVerificationSummary {
  const passed = deployRows.filter(r => String(r['通过标记'] ?? '') === '通过').length
  const failed = deployRows.filter(r => String(r['通过标记'] ?? '') === '未通过').length
  const warned = deployRows.filter(r => String(r['通过标记'] ?? '') === '警告').length

  const envDist: Record<string, { total: number; passed: number; failed: number }> = {}
  for (const r of deployRows) {
    const env = String(r['部署环境'] ?? '未知')
    if (!envDist[env]) envDist[env] = { total: 0, passed: 0, failed: 0 }
    envDist[env].total++
    if (String(r['通过标记'] ?? '') === '通过') envDist[env].passed++
    else if (String(r['通过标记'] ?? '') === '未通过') envDist[env].failed++
  }

  return {
    totalDeploys: deployRows.length,
    passed, failed, warned,
    envDistribution: envDist,
    passRate: deployRows.length > 0 ? ((passed / deployRows.length) * 100).toFixed(1) + '%' : '0%',
  }
}

// ===== 镜像层体积分析 =====

export function analyzeDockerLayerVolume(dockerRows: EntryRow[]): {
  totalLayers: number
  totalVolumeMB: number
  largestInstruction: string
  recommendedOptimizations: string[]
} {
  let totalVolumeMB = 0
  let largestVol = 0
  let largestInstr = 'N/A'

  for (const r of dockerRows) {
    const vol = parseFloat(String(r['层体积'] ?? '0')) || 0
    totalVolumeMB += vol
    if (vol > largestVol) { largestVol = vol; largestInstr = String(r['创建指令'] ?? '') }
  }

  const recommendations: string[] = []
  if (totalVolumeMB > 500) recommendations.push('镜像总体积超过500MB，建议使用多阶段构建')
  if (largestVol > 200) recommendations.push(`最大层(${largestInstr})体积${largestVol}MB，建议拆分优化`)

  return {
    totalLayers: dockerRows.length,
    totalVolumeMB,
    largestInstruction: largestInstr,
    recommendedOptimizations: recommendations,
  }
}

// ===== 密钥扫描安全态势 =====

export type SecretScanOverview = {
  totalScans: number
  byRule: Record<string, number>
  byHandling: Record<string, number>
  pendingSecrets: string[]
  riskSummary: string
}

export function analyzeSecretScanning(secretsRows: EntryRow[]): SecretScanOverview {
  const byRule: Record<string, number> = {}
  const byHandling: Record<string, number> = {}
  const pendingSecrets: string[] = []

  for (const r of secretsRows) {
    const rule = String(r['命中规则'] ?? '未知'); byRule[rule] = (byRule[rule] || 0) + 1
    const handling = String(r['处理方式'] ?? '未知'); byHandling[handling] = (byHandling[handling] || 0) + 1
    if (handling === '待处理') pendingSecrets.push(String(r['扫描对象'] ?? ''))
  }

  let riskSummary = '安全态势良好'
  if (pendingSecrets.length > 3) riskSummary = '严重安全风险：多个密钥待处理'
  else if (pendingSecrets.length > 0) riskSummary = `${pendingSecrets.length}个密钥待处理，需关注`

  return { totalScans: secretsRows.length, byRule, byHandling, pendingSecrets, riskSummary }
}

// ===== 补丁覆盖率分析 =====

export type PatchCoverageReport = {
  totalVulns: number
  patchedVulns: number
  unpatchedVulns: number
  coverageRate: string
  criticalUnpatched: string[]
}

export function analyzePatchCoverage(vulnRows: EntryRow[], patchRows: EntryRow[]): PatchCoverageReport {
  const patchedSet = new Set<string>()
  const criticalUnpatched: string[] = []

  for (const p of patchRows) {
    const note = String(p['备注'] ?? '')
    for (const v of vulnRows) {
      const cveId = String(v['漏洞编号'] ?? '')
      if (note.includes(cveId)) patchedSet.add(cveId)
    }
  }

  for (const v of vulnRows) {
    const cveId = String(v['漏洞编号'] ?? '')
    const severity = String(v['严重等级'] ?? '')
    if (!patchedSet.has(cveId) && (severity === '严重' || severity === '高危')) {
      criticalUnpatched.push(cveId)
    }
  }

  return {
    totalVulns: vulnRows.length,
    patchedVulns: patchedSet.size,
    unpatchedVulns: vulnRows.length - patchedSet.size,
    coverageRate: vulnRows.length > 0 ? ((patchedSet.size / vulnRows.length) * 100).toFixed(1) + '%' : 'N/A',
    criticalUnpatched,
  }
}