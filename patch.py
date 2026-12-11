"""dsh-better-side-preview — 命令行补丁器。

和插件里的 `index.js` 用的是**同一份 `rules.json`**，输出逐字节一致；
这个脚本只是给"不想装插件、想手动打一次"的场景留的口子。

用法：
    python patch.py                 # 打补丁（已打过就跳过）
    python patch.py --check         # 只报告状态
    python patch.py --restore       # 用备份还原
    python patch.py --root D:/...   # 指定 DSH 安装根目录

退出码：0 正常，2 说明官方代码变了、锚点对不上（此时不会写坏文件）。
"""

from __future__ import annotations

import argparse
import json
import shutil
import sys
from pathlib import Path

try:                       # Windows 控制台默认 GBK，中文提示会乱码
    sys.stdout.reconfigure(encoding="utf-8")
except Exception:
    pass

HERE = Path(__file__).resolve().parent
RULES_FILE = HERE / "rules.json"

CLIENT = Path("node_modules/@deepseek-ai/dsh-client-ui-chat/lib/client.js")
BACKUP_SUFFIX = ".turn-questions.bak"


def find_root(explicit: str | None) -> Path:
    candidates: list[Path] = []
    if explicit:
        candidates.append(Path(explicit))
    here = HERE
    candidates.append(here.parent.parent)          # .../resources/app/dsh
    candidates.append(Path.cwd())
    for root in candidates:
        if (root / CLIENT).exists():
            return root
    raise SystemExit("patch: 找不到 DSH 安装目录，用 --root 指定")


def once(text: str, old: str, new: str, what: str) -> str:
    count = text.count(old)
    if count != 1:
        raise SystemExit(f"patch: {what}: 命中 {count} 次（期望 1 次）——官方可能改过这段代码")
    return text.replace(old, new)


def apply_rules(text: str, rules: dict) -> str:
    out = once(text, rules["state"]["old"], rules["state"]["new"], "状态声明")
    out = once(out, rules["dropIndex"], "", "旧预览索引")
    tail = rules["tail"]
    start, end = out.find(tail["start"]), out.find(tail["end"])
    if start < 0 or end < 0 or end < start:
        raise SystemExit("patch: 找不到渲染尾部")
    out = out[:start] + tail["new"] + out[end:]
    out = once(out, rules["map"]["old"], rules["map"]["new"], "样式表映射")
    return out


def patch_one(target: Path, marker: str, transform) -> str:
    """打一个文件：已打过就跳过；有备份且是旧补丁就先还原再打。"""
    text = target.read_text(encoding="utf-8")
    if marker and marker in text:
        return "skip"
    backup = target.with_name(target.name + BACKUP_SUFFIX)
    base = text
    if "turn-questions" in text and backup.exists():
        base = backup.read_text(encoding="utf-8")
    patched = transform(base)
    if not backup.exists():
        shutil.copyfile(target, backup)
    target.write_text(patched, encoding="utf-8", newline="\n")  # 和 index.js 一样用 LF
    return "patched"


def main() -> int:
    parser = argparse.ArgumentParser()
    parser.add_argument("--root", default=None, help="DSH 安装根目录（含 node_modules/@deepseek-ai 的那层）")
    parser.add_argument("--check", action="store_true", help="只报告状态")
    parser.add_argument("--restore", action="store_true", help="用备份还原")
    args = parser.parse_args()

    rules = json.loads(RULES_FILE.read_text(encoding="utf-8"))
    tag = rules["styletag"]
    root = find_root(args.root)
    target = root / CLIENT
    backup = target.with_name(target.name + BACKUP_SUFFIX)

    if args.check:
        text = target.read_text(encoding="utf-8")
        state = tag if (tag in text) else ("旧补丁" if "dsh-turn-questions" in text else "官方原版")
        print(f"{state}\t{target}")
        for extra in rules.get("extra", []):
            file = root / extra["file"]
            mark = extra.get("marker", "")
            state = "已打" if (mark and mark in file.read_text(encoding="utf-8")) else "未打"
            print(f"{state}\t{file}")
        return 0

    if args.restore:
        for path in [target] + [root / e["file"] for e in rules.get("extra", [])]:
            bak = path.with_name(path.name + BACKUP_SUFFIX)
            if bak.exists():
                shutil.copyfile(bak, path)
                print("restored", path)
        return 0

    result = patch_one(target, tag, lambda text: apply_rules(text, rules))
    print(result, target, f"({tag})")

    for extra in rules.get("extra", []):
        file = root / extra["file"]
        if not file.exists():
            print("missing", file)
            continue
        try:
            state = patch_one(file, extra.get("marker", ""), lambda text, e=extra: _apply_extra(text, e))
            print(state, file)
        except SystemExit as error:
            print(str(error), file, file=sys.stderr)

    return 0


def _apply_extra(text: str, extra: dict) -> str:
    out = text
    for edit in extra["edits"]:
        out = once(out, edit["old"], edit["new"], extra["file"])
    return out


if __name__ == "__main__":
    sys.exit(main())
