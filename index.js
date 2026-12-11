/**
 * dsh-turn-questions — 把对话轮次导轨换成「一屏十条的问题清单」，并在 DSH 升级后自动重打。
 *
 * 为什么需要打补丁而不是纯插件：导轨面板要的是每个轮次的问题文本和跳转锚点，
 * 它们是 `TurnNavigator` 组件内部的 props（来自 `turnOutline` 投影 + 对话快照），
 * 客户端插件通过 slot 拿不到；跳转也没有公开 API；原版那张悬停卡片只能靠 hash 类名隐藏。
 *
 * 于是这里做 host 侧「自愈」：DSH 每次启动检查安装目录里的
 * `dsh-client-ui-chat/lib/client.js`，官方原版就按 rules.json 打补丁；已是当前版本就跳过；
 * 是旧版本且留有原件备份就先还原再打；官方改了锚点就只记一条 warning，绝不让 DSH 起不来。
 */
import { existsSync, readFileSync, writeFileSync, copyFileSync } from 'node:fs'
import { dirname, join, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'

export const name = 'turn-questions'
/** 只动一次文件，不依赖任何 host 服务。 */
export const inject = []

const PKG = 'node_modules/@deepseek-ai/dsh-client-ui-chat/lib/client.js'
const BACKUP_SUFFIX = '.turn-questions.bak'

/** 找出装着 DSH 客户端的根目录（含 node_modules/@deepseek-ai 的那层）。 */
function findRoot(installDir) {
  const candidates = []
  if (installDir) candidates.push(resolve(installDir, '../../..'))
  if (process.env.DSH_APP_ROOT) candidates.push(process.env.DSH_APP_ROOT)
  candidates.push(resolve(dirname(process.execPath), 'resources/app/dsh'))
  for (const root of candidates) {
    if (root && existsSync(join(root, PKG))) return root
  }
  return ''
}

/** 严格替换：命中次数不等于 1 就抛错，避免写出半截补丁。 */
function once(text, old, next, what) {
  const count = text.split(old).length - 1
  if (count !== 1) throw new Error(`${what}: 命中 ${count} 次（期望 1 次）`)
  return text.split(old).join(next)
}


/** 额外目标文件（例如 host 侧的 turnOutline 投影）：同一条规则里按 edits 逐条替换。 */
function applyExtra(target, rules, log) {
  for (const extra of rules.extra ?? []) {
    const file = join(target, extra.file)
    let text
    try {
      text = readFileSync(file, 'utf8')
    } catch (error) {
      log.warn?.(`turn-questions: 读不到 ${extra.file}（${error.message}），跳过`)
      continue
    }
    if (extra.marker && text.includes(extra.marker)) continue
    const backup = file + BACKUP_SUFFIX
    let base = text
    if (text.includes('turn-questions') && existsSync(backup)) base = readFileSync(backup, 'utf8')
    let out = base
    try {
      for (const edit of extra.edits) out = once(out, edit.old, edit.new, extra.file)
    } catch (error) {
      log.warn?.(`turn-questions: ${error.message}`)
      continue
    }
    try {
      if (!existsSync(backup)) copyFileSync(file, backup)
      writeFileSync(file, out, 'utf8')
      log.info?.(`turn-questions: 已打补丁 ${file}`)
    } catch (error) {
      log.warn?.(`turn-questions: 写 ${extra.file} 失败（${error.message}）`)
    }
  }
}

/** 按 rules.json 把官方 bundle 改成本插件的样子。 */
function applyRules(text, rules) {
  let out = once(text, rules.state.old, rules.state.new, '状态声明')
  out = once(out, rules.dropIndex, '', '旧预览索引')
  const start = out.indexOf(rules.tail.start)
  const end = out.indexOf(rules.tail.end)
  if (start < 0 || end < 0 || end < start) throw new Error('找不到渲染尾部')
  out = out.slice(0, start) + rules.tail.new + out.slice(end)
  out = once(out, rules.map.old, rules.map.new, '样式表映射')
  return out
}

function loadRules(here) {
  const file = join(here, 'rules.json')
  return JSON.parse(readFileSync(file, 'utf8'))
}

export function apply(ctx) {
  const here = dirname(fileURLToPath(import.meta.url))
  const log = ctx.logger ?? console
  const root = findRoot(process.env.DSH_INSTALL_DIR ?? '')
  if (root === '') {
    log.warn?.('turn-questions: 没找到 DSH 安装目录（可用 DSH_APP_ROOT 指定），跳过')
    return
  }

  const target = join(root, PKG)
  const backup = target + BACKUP_SUFFIX
  let rules
  try {
    rules = loadRules(here)
  } catch (error) {
    log.warn?.(`turn-questions: 读不到 rules.json（${error.message}），跳过`)
    return
  }

  // 额外目标（host 侧投影）先处理：客户端已是最新补丁时也要保证它们到位
  applyExtra(root, rules, log)

  let text
  try {
    text = readFileSync(target, 'utf8')
  } catch (error) {
    log.warn?.(`turn-questions: 读不到 ${target}（${error.message}）`)
    return
  }

  if (text.includes(`dsh-turn-questions-${rules.styletag.split('-').pop()}`) || text.includes(rules.styletag)) {
    log.debug?.('turn-questions: 已是最新补丁，跳过')
    return
  }

  // 旧版本补丁：有原件就先还原，再按当前规则重打
  let base = text
  if (text.includes('dsh-turn-questions') && existsSync(backup)) {
    base = readFileSync(backup, 'utf8')
    log.info?.('turn-questions: 发现旧版补丁，先用原件还原再重打')
  }

  let patched
  try {
    patched = applyRules(base, rules)
  } catch (error) {
    log.warn?.(`turn-questions: 补丁没打上（${error.message}）。官方可能改了这段代码，升级后需重新对锚点。`)
    return
  }

  try {
    if (!existsSync(backup)) copyFileSync(target, backup)
    writeFileSync(target, patched, 'utf8')
    log.info?.(`turn-questions: 已打补丁 ${target}`)
  } catch (error) {
    log.warn?.(`turn-questions: 写文件失败（${error.message}）——DSH 装在 Program Files 下时需要以管理员身份运行一次`)
  }

}
