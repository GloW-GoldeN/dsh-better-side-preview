# 安装

一条命令，跟插件市场同一条通路（pnpm 直接拉仓库）：

```text
plugin_manager install_bundle github:GloW-GoldeN/dsh-better-side-preview
```

或者把这句话丢给 AI：

```text
帮我装这个 DSH 插件：https://github.com/GloW-GoldeN/dsh-better-side-preview
用 plugin_manager install_bundle github:GloW-GoldeN/dsh-better-side-preview 装，装完重启 DSH。
```

装完**重启一次 DSH**（host 侧的 bundle 条目需要重启加载）。补丁由插件在每次启动时自动检查/重打，DSH 升级后不会丢。

不需要 python、不需要下载脚本、不需要点确认。

## 只想打补丁（不装插件）

```powershell
python patch.py            # --check 看状态，--restore 还原
```

代价：DSH 每次升级覆盖 `resources/app` 后要手动再跑一次。
