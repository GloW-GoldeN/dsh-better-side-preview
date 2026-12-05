#!/usr/bin/env python3
"""Turn-rail prompt list: patch DSH's installed chat client bundle.

Replace the one-Turn hover tooltip (question + assistant reply excerpt) on the
conversation turn rail with a KimiCode-style list of the session's own user
questions: 460px wide, ten 15px rows per screen, one line each, older Turns by
wheel inside the list, no reply text at all.

Two hard-won details this file encodes:

* The panel's styles live in a style tag this script injects itself, tagged with
  a version. The bundle's own CSS module is injected once per page load, so
  editing that stylesheet after the first load changes nothing until a full
  reload — which is exactly how "I reloaded and it still looks the same" happens.
* The rail's hit box is widened to 44px (marks stay in the right 28px), and the
  list sits flush against it, so the pointer can travel from the ticks into the
  list without the list closing underneath it.

Usage (default target is the running Desktop install; override with --root):

    python patch.py            # apply / re-apply (idempotent)
    python patch.py --check    # report whether the patch is already in place
    python patch.py --restore  # put the pristine bundle back
"""

from __future__ import annotations

import argparse
import shutil
import sys
from pathlib import Path

DEFAULT_ROOT = Path(r"E:\dsh\resources\app\dsh")
PKG = Path("node_modules/@deepseek-ai/dsh-client-ui-chat/lib/client.js")
BACKUP_SUFFIX = ".turn-questions.bak"

MARKER = "dsh-turn-questions"
STYLE_VERSION = "dsh-turn-questions-13"

# ---------------------------------------------------------------- JS: state
OLD_STATE = (
    "const[previewTurn,setPreviewTurn]=(0,react.useState)(null);"
    "const[focusedTurn,setFocusedTurn]=(0,react.useState)(null);"
    "const scrollerRef=(0,react.useRef)(null);"
)
NEW_STATE = (
    "const[previewTurn,setPreviewTurn]=(0,react.useState)(null);"
        "const questionsRef=(0,react.useRef)(null);"
    "const[focusedTurn,setFocusedTurn]=(0,react.useState)(null);"
    "const scrollerRef=(0,react.useRef)(null);"
)

# ------------------------------------------------------- JS: drop tooltip pos
OLD_PREVIEW_INDEX = "const previewIndex=previewTurn===null?void 0:turnIndexes.get(previewTurn);"

# ------------------------------------------------------------- JS: render tail
OLD_TAIL_START = "if(items.length<2)return null;"
TAIL_END = "const TurnNavigator=(0,react.memo)"

NEW_TAIL = r"""(0,react.useEffect)(()=>{if(previewTurn===null)return;const host=questionsRef.current;if(host===null)return;const row=host.querySelector('[data-turn="'+String(previewTurn)+'"]');if(row===null)return;const box=host.getBoundingClientRect();const line=row.getBoundingClientRect();if(line.top<box.top)host.scrollTop-=box.top-line.top;else if(line.bottom>box.bottom)host.scrollTop+=line.bottom-box.bottom},[previewTurn]);
const questionRows=(0,react.useMemo)(()=>items.map(item=>{const active=item.turn===activeTurn;const classes=[TurnNavigator_module_css_default.question];if(active)classes.push(TurnNavigator_module_css_default.questionActive);return(0,react_jsx_runtime.jsx)(`button`,{type:`button`,className:classes.join(` `),"data-turn":item.turn,"aria-current":active?`true`:void 0,title:item.prompt||void 0,onPointerEnter:()=>{setPreviewTurn(item.turn)},onClick:()=>{onNavigate(item);setPreviewTurn(null)},children:(0,react_jsx_runtime.jsx)(`span`,{className:TurnNavigator_module_css_default.questionText,children:item.prompt||t(`chat.turnNavigation.turn`,{turn:item.turn})})},item.turn)}),[items,activeTurn,t]);
if(items.length<2)return null;
const fadeClasses=[TurnNavigator_module_css_default.scroller];
if(scrollTop>1)fadeClasses.push(TurnNavigator_module_css_default.fadeTop);
if(scrollTop<virtualizer.getTotalSize()-viewHeight-1)fadeClasses.push(TurnNavigator_module_css_default.fadeBottom);
return(0,react_jsx_runtime.jsx)(`div`,{className:TurnNavigator_module_css_default.slot,children:(0,react_jsx_runtime.jsxs)(`nav`,{className:TurnNavigator_module_css_default.frame,"aria-label":t(`chat.turnNavigation.label`),onPointerEnter:()=>{pointerInsideRef.current=true},onPointerLeave:()=>{pointerInsideRef.current=false;setPreviewTurn(null)},children:[(0,react_jsx_runtime.jsx)(`div`,{ref:scrollerRef,className:fadeClasses.join(` `),children:(0,react_jsx_runtime.jsx)(`div`,{ref:virtualizer.containerRef,className:TurnNavigator_module_css_default.marks,children:virtualItems.map(({index,key})=>{const item=items[index];if(item===void 0)return null;return(0,react_jsx_runtime.jsx)(TurnMark,{item,index,active:item.turn===activeTurn,busy:item.turn===busyTurn,previewId:item.turn===previewTurn?previewId:void 0,registerElement:virtualizer.measureElement,onNavigate,onPreview:setPreviewTurn,onFocusChange,t},key)})})}),(0,react_jsx_runtime.jsx)(`div`,{id:previewId,role:`group`,"aria-label":t(`chat.turnNavigation.label`),className:TurnNavigator_module_css_default.questions,children:(0,react_jsx_runtime.jsx)(`div`,{ref:questionsRef,className:TurnNavigator_module_css_default.questionsList,onScroll:()=>{const list=questionsRef.current;const rail=scrollerRef.current;if(list===null||rail===null)return;const lMax=list.scrollHeight-list.clientHeight;const rMax=rail.scrollHeight-rail.clientHeight;if(lMax<=0||rMax<=0)return;rail.scrollTop=(list.scrollTop/lMax)*rMax},children:questionRows})})]})})}
"""

# ------------------------------------------------------- CSS: own style tag
# 460px wide, ten 36px rows (10 x 36 + 9 x 3 + 10 = 397 -> 400px), one 15px
# line each. Also widens the rail's hit box (44px frame, marks in its right
# 28px) and re-shows the rail in narrow columns.
TQ_RULES = (
    ".SNx2jG_frame{width:44px !important}"
    ".SNx2jG_mark{left:16px !important}"
    "@container (min-width:300px){.SNx2jG_frame{display:block}}"
    ".SNx2jG_questions{position:absolute;top:50%;right:100%;display:none;box-sizing:border-box;"
    "flex-direction:column;width:min(460px,100cqw - 64px);"
    "max-height:min(calc(var(--turn-rail-band) - 96px),400px);padding:5px;"
    "border:1px solid color-mix(in srgb,var(--dsw-alias-border-l2) 70%,transparent);"
    "border-radius:14px;color:var(--dsw-alias-label-primary);"
    "background:color-mix(in srgb,var(--dsw-specific-menu,#303136a3) 62%,transparent);"
    "backdrop-filter:var(--dsw-menu-backdrop-filter,blur(20px) saturate(140%));"
    "-webkit-backdrop-filter:var(--dsw-menu-backdrop-filter,blur(20px) saturate(140%));"
    "box-shadow:var(--dsw-elevation-prominent);pointer-events:auto;transform:translateY(-50%)}"
    ".SNx2jG_frame:hover .SNx2jG_questions,.SNx2jG_frame:focus-within .SNx2jG_questions""{display:flex !important}"
    ".SNx2jG_questionsList{display:flex !important;min-height:0;flex-direction:column;gap:3px !important;"
    "overflow-y:auto;overscroll-behavior:contain;scrollbar-width:thin}"
    ".SNx2jG_question{display:block !important;flex:0 0 auto !important;box-sizing:border-box;""width:100% !important;height:36px !important;min-height:36px !important;margin:0;"
    "padding:7px 10px !important;overflow:hidden;border:0;border-radius:8px;"
    "color:var(--dsw-alias-label-secondary);background:transparent;"
    "font:15px/22px var(--dsw-font-family) !important;text-align:left;cursor:pointer}"
    ".SNx2jG_questionText{display:block !important;overflow:hidden;text-overflow:ellipsis;""white-space:nowrap !important;-webkit-line-clamp:unset !important;-webkit-box-orient:unset !important}"
    ".SNx2jG_question:hover,.SNx2jG_questionFocus{color:var(--dsw-alias-label-primary);"
    "background:var(--dsw-alias-interactive-bg-hover)}"
    ".SNx2jG_questionActive{color:var(--dsw-alias-label-primary);"
    "background:var(--dsw-alias-interactive-bg-active);font-weight:600;"
    "box-shadow:inset 2px 0 0 var(--dsw-alias-state-business-primary)}"
)

OLD_MAP_TAIL = '"slot":`SNx2jG_slot`};const TURN_SPACING_PX=10;'
NEW_MAP_TAIL = (
    '"slot":`SNx2jG_slot`,'
    '"questions":`SNx2jG_questions`,'
    '"questionsList":`SNx2jG_questionsList`,'
    '"question":`SNx2jG_question`,'
    '"questionActive":`SNx2jG_questionActive`,'
    '"questionFocus":`SNx2jG_questionFocus`,'
    '"questionText":`SNx2jG_questionText`};'
    f'const TQ_STYLE_ID=`{STYLE_VERSION}`;const TQ_RULES=`{TQ_RULES}`;'
    '(()=>{for(const el of document.querySelectorAll(`style[data-dsh-turn-questions]`))'
    'if(el.getAttribute(`data-dsh-turn-questions`)!==TQ_STYLE_ID)el.remove();'
    'if(document.querySelector(`style[data-dsh-turn-questions="`+TQ_STYLE_ID+`"]`)!==null)return;'
    'const tag=document.createElement(`style`);'
    'tag.setAttribute(`data-dsh-turn-questions`,TQ_STYLE_ID);'
    'tag.textContent=TQ_RULES;document.head.appendChild(tag)})();'
    "const TURN_SPACING_PX=10;"
)

# The bundle's own (once-per-page-load) rules for the old tooltip are left in
# place; the injected tag above overrides everything this feature needs.
OLD_CONTAINER = "@container (width<=900px)"
NEW_CONTAINER = OLD_CONTAINER  # unchanged: the injected tag re-shows the rail


def once(text: str, old: str, new: str, what: str) -> str:
    count = text.count(old)
    if count != 1:
        raise SystemExit(f"patch: {what}: expected 1 occurrence, found {count}")
    return text.replace(old, new)


def apply_patch(text: str) -> str:
    text = once(text, OLD_STATE, NEW_STATE, "rail state")
    text = once(text, OLD_PREVIEW_INDEX, "", "preview index")
    start = text.find(OLD_TAIL_START)
    end = text.find(TAIL_END)
    if start < 0 or end < 0 or end < start:
        raise SystemExit("patch: render tail not found")
    text = text[:start] + NEW_TAIL + text[end:]
    text = once(text, OLD_MAP_TAIL, NEW_MAP_TAIL, "class map")
    return text


def main() -> int:
    parser = argparse.ArgumentParser()
    parser.add_argument("--root", default=str(DEFAULT_ROOT), help="DSH install root")
    parser.add_argument("--check", action="store_true")
    parser.add_argument("--restore", action="store_true")
    args = parser.parse_args()

    target = Path(args.root) / PKG
    backup = target.with_suffix(target.suffix + BACKUP_SUFFIX)
    if not target.exists():
        raise SystemExit(f"patch: missing bundle {target}")

    text = target.read_text(encoding="utf-8")

    if args.check:
        print("patched" if MARKER in text else "shipped", target)
        return 0

    if args.restore:
        if not backup.exists():
            raise SystemExit(f"patch: no backup at {backup}")
        shutil.copyfile(backup, target)
        print("restored", target)
        return 0

    if MARKER in text:
        print("already patched", target)
        return 0

    if not backup.exists():
        shutil.copyfile(target, backup)
        print("backup", backup)

    patched = apply_patch(text)
    target.write_text(patched, encoding="utf-8")
    print("patched", target, f"({len(patched)} bytes)")
    return 0


if __name__ == "__main__":
    sys.exit(main())
