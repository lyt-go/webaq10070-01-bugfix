import * as artifact from './artifact'
import * as dep from './dep'
import * as lock from './lock'
import * as license from './license'
import * as vuln from './vuln'
import * as patch from './patch'
import * as config from './config'
import * as pipeline from './pipeline'
import * as sign from './sign'
import * as env_var from './env_var'
import * as docker from './docker'
import * as cache2 from './cache2'
import * as rollback from './rollback'
import * as tag from './tag'
import * as monitor from './monitor'
import * as audit from './audit'
import * as secrets from './secrets'
import * as deploy from './deploy'

const DOMAINS = {
  artifact,
  dep,
  lock,
  license,
  vuln,
  patch,
  config,
  pipeline,
  sign,
  env_var,
  docker,
  cache2,
  rollback,
  tag,
  monitor,
  audit,
  secrets,
  deploy,
}

export function domainFor(key: string) {
  const domain = DOMAINS[key as keyof typeof DOMAINS]
  if (!domain) throw new Error(`没有登记名为 ${key} 的本地领域模块`)
  return domain
}
