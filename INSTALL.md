# 安装

## 推荐：一条命令

```text
plugin_manager install_bundle github:GloW-GoldeN/dsh-better-side-preview
```

或者把下面这句丢给 AI：

```text
帮我装这个 DSH 插件：https://github.com/GloW-GoldeN/dsh-better-side-preview
用 plugin_manager install_bundle github:GloW-GoldeN/dsh-better-side-preview 装，装完重启 DSH。
```

装完**重启一次 DSH**（插件条目在启动时加载）。不需要 python、不需要脚本、不需要点确认。

## 离线：下载 Release 包

从 Release 页下载 `dsh-turn-questions-2.0.0.tgz`，然后：

```text
plugin_manager install_bundle file:<tgz 或解压目录的绝对路径>
```

## 旧版 0.2.x（未打包版）

```powershell
git clone https://github.com/GloW-GoldeN/dsh-better-side-preview
cd dsh-better-side-preview
python patch.py            # --check 看状态，--restore 还原
```

0.3.x 的 DSH 已把文件打包进 app.asar，请使用上面的插件方式。
