#!/usr/bin/env python3
"""把 self-heal 插件挂进 DSH profile。

做三件事：
1. 把 plugin/ 复制到 `<profile>/node_modules/dsh-turn-questions`（保证能被解析）；
2. 在 `<profile>/package.json` 的 dependencies 里登记 `link:`（下次 pnpm 也不会丢）；
3. 在 `dsh.profile.bundles` 末尾追加 `dsh-turn-questions`。

改 profile 之前会写一份 `package.json.bak.<时间戳>`。改完需要重启 DSH 才生效。

    python install_profile.py
    python install_profile.py --profile "C:/Users/me/.dsh/profiles/desktop"
    python install_profile.py --dry-run
"""

from __future__ import annotations

import argparse
import datetime
import json
import os
import shutil
import sys
from pathlib import Path

HERE = Path(__file__).resolve().parent
PLUGIN_DIR = HERE / "plugin"
NAME = "dsh-turn-questions"

if os.name == "nt":
    DEFAULT_PROFILE = Path(os.path.expandvars(r"%USERPROFILE%")) / ".dsh/profiles/desktop"
else:
    DEFAULT_PROFILE = Path.home() / ".dsh/profiles/desktop"


def main() -> int:
    parser = argparse.ArgumentParser()
    parser.add_argument("--profile", default=str(DEFAULT_PROFILE), help="DSH profile directory")
    parser.add_argument("--plugin", default=str(PLUGIN_DIR), help="plugin source directory")
    parser.add_argument("--dry-run", action="store_true")
    args = parser.parse_args()

    profile = Path(args.profile)
    plugin = Path(args.plugin)
    pkg_path = profile / "package.json"

    if not pkg_path.exists():
        raise SystemExit(f"install: {pkg_path} 不存在 —— 先确认 DSH 至少启动过一次")
    if not (plugin / "index.js").exists():
        raise SystemExit(f"install: {plugin} 里没有 index.js")

    dest = profile / "node_modules" / NAME
    data = json.loads(pkg_path.read_text(encoding="utf-8"))

    link = "link:" + plugin.as_posix()
    deps = data.setdefault("dependencies", {})
    bundles = data["dsh"]["profile"].setdefault("bundles", [])

    print(f"profile : {pkg_path}")
    print(f"plugin  : {plugin} -> {dest}")
    print(f"depends : {link}")
    print(f"bundles : {'already listed' if NAME in bundles else 'append ' + NAME}")

    if args.dry_run:
        print("dry-run: 什么都没有写")
        return 0

    backup = profile / f"package.json.bak.{datetime.datetime.now():%Y%m%d-%H%M%S}"
    shutil.copyfile(pkg_path, backup)
    print(f"backup  : {backup.name}")

    if dest.exists():
        shutil.rmtree(dest)
    shutil.copytree(plugin, dest)
    # 让副本也能找到补丁脚本（仓库根目录那份）
    root_patch = HERE / "patch.py"
    if root_patch.exists() and not (dest / "patch.py").exists():
        shutil.copyfile(root_patch, dest / "patch.py")

    deps[NAME] = link
    if NAME not in bundles:
        bundles.append(NAME)
    pkg_path.write_text(json.dumps(data, indent=2, ensure_ascii=False) + "\n", encoding="utf-8")

    print("\n完成。重启 DSH 后生效；重启后补丁会在每次启动时自动检查并重打。")
    return 0


if __name__ == "__main__":
    sys.exit(main())
