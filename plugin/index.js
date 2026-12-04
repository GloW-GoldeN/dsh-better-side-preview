/**
 * dsh-better-side-preview — 让「轮次导轨问题清单」这个改动在 DSH 升级后自动回来。
 *
 * 为什么不是纯 UI 插件：导轨面板要的是每个轮次的问题文本和跳转锚点，这些是
 * `TurnNavigator` 组件内部的 props（来自 `turnOutline` 投影 + 对话快照），客户端
 * 插件通过 slot 拿不到；跳转也没有公开 API；原版 tooltip 同样盖不住。所以真正的
 * 改法只能落在客户端 bundle 上。
 *
 * 这里做的是 host 侧「自愈」插件：DSH 每次启动时检查安装目录里的
 * `dsh-client-ui-chat/lib/client.js`，没打过补丁就调用 patch.py 打上；打完客户端
 * 加载的就是新版。DSH 升级替换 resources/app 之后，下次启动自动重新打；官方改了
 * 那段代码时只记一条 warning，绝不让 DSH 起不来。
 */
import { spawnSync } from 'node:child_process'
import { existsSync } from 'node:fs'
import { dirname, join, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'

export const name = 'turn-questions'
/** 不依赖任何 host 服务：只在启动时动一次文件。 */
export const inject = []

const PKG = 'node_modules/@deepseek-ai/dsh-client-ui-chat/lib/client.js'

/**
 * 找出装着 DSH 客户端的那个根目录（含 node_modules/@deepseek-ai 的那层）。
 * @param installDir - `DSH_INSTALL_DIR`，通常指向 `.../node_modules/@deepseek-ai/dsh`。
 * @returns 第一个真的存在 chat 包的候选目录，找不到返回空串。
 */
function findRoot(installDir) {
  const candidates = []
  if (installDir) candidates.push(resolve(installDir, '../../..'))
  if (process.env.DSH_APP_ROOT) candidates.push(process.env.DSH_APP_ROOT)
  // Desktop：<exe>/resources/app/dsh
  candidates.push(resolve(dirname(process.execPath), 'resources/app/dsh'))
  for (const root of candidates) {
    if (root && existsSync(join(root, PKG))) return root
  }
  return ''
}

/** 补丁脚本可能在同目录（装成独立插件时）或在上一级（仓库原始布局）。 */
function findScript(here) {
  for (const candidate of [join(here, 'patch.py'), join(here, '..', 'patch.py')]) {
    if (existsSync(candidate)) return candidate
  }
  return ''
}

export function apply(ctx) {
  const here = dirname(fileURLToPath(import.meta.url))
  const script = findScript(here)
  const root = findRoot(process.env.DSH_INSTALL_DIR ?? '')
  const log = ctx.logger ?? console

  if (root === '') {
    log.warn?.('turn-questions: 没找到 DSH 安装目录（可设 DSH_APP_ROOT 指定），跳过')
    return
  }
  if (script === '') {
    log.warn?.('turn-questions: 找不到 patch.py，跳过')
    return
  }

  const run = spawnSync('python', [script, '--root', root], {
    cwd: dirname(script),
    encoding: 'utf8',
    windowsHide: true,
    timeout: 30_000,
  })
  const output = `${run.stdout ?? ''}${run.stderr ?? ''}`.trim()

  if (run.error) {
    log.warn?.(`turn-questions: 调用 python 失败 (${run.error.message})，补丁未打`)
    return
  }
  if (run.status !== 0) {
    log.warn?.(`turn-questions: 补丁没打上（退出码 ${String(run.status)}）：${output}`)
    return
  }
  if (output.includes('patched')) log.info?.(`turn-questions: ${output}`)
  else if (output.includes('already patched')) log.debug?.(`turn-questions: ${output}`)
}
