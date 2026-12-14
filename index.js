/**
 * dsh-turn-questions — 宿主半边（零依赖、空逻辑）。
 *
 * 功能全部在客户端半边 `lib/client.js`（0.3.x 起是真正的客户端插件，不再改 DSH 的 bundle）。
 * 宿主半边存在的目的：让这个包成为 cordis 树上的一行，好让 `dsh-client-modules` 扫到
 * `dsh.client` 并把客户端产物加载进 Web。
 *
 * 纪律：apply() 绝不抛错；不声明任何服务（inject 为空）；不打日志噪音。
 */
export const name = 'dsh-turn-questions'
export const inject = []

/** @param {any} _ctx */
export function apply(_ctx) {
  /* 什么都不做：客户端产物坏了，坏的只是那一块面板。 */
}

export default { name, inject, apply }
