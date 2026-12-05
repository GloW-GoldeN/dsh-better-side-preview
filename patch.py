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
STYLE_VERSION = "dsh-turn-questions-38"

# ---------------------------------------------------------------- JS: state
OLD_STATE = (
    "const[previewTurn,setPreviewTurn]=(0,react.useState)(null);"
    "const[focusedTurn,setFocusedTurn]=(0,react.useState)(null);"
    "const scrollerRef=(0,react.useRef)(null);"
)
NEW_STATE = (
    "const[previewTurn,setPreviewTurn]=(0,react.useState)(null);"
    "const[questionsOpen,setQuestionsOpen]=(0,react.useState)(false);"
    "const questionsRef=(0,react.useRef)(null);"
    "const panelRef=(0,react.useRef)(null);const cursorRef=(0,react.useRef)(null);const glowRef=(0,react.useRef)(null);const lightboxRef=(0,react.useRef)(null);"
    "const frameRef=(0,react.useRef)(null);"
    "const closeTimerRef=(0,react.useRef)(null);"
    "const[query,setQuery]=(0,react.useState)(``);"
    "const[focusedTurn,setFocusedTurn]=(0,react.useState)(null);"
    "const scrollerRef=(0,react.useRef)(null);"
)

# ------------------------------------------------------- JS: drop tooltip pos
OLD_PREVIEW_INDEX = "const previewIndex=previewTurn===null?void 0:turnIndexes.get(previewTurn);"

# ------------------------------------------------------------- JS: render tail
OLD_TAIL_START = "if(items.length<2)return null;"
TAIL_END = "const TurnNavigator=(0,react.memo)"

NEW_TAIL = r"""(0,react.useEffect)(()=>{if(!questionsOpen||previewTurn===null)return;const host=questionsRef.current;if(host===null)return;const row=host.querySelector('[data-turn="'+String(previewTurn)+'"]');if(row===null)return;const box=host.getBoundingClientRect();const line=row.getBoundingClientRect();if(line.top<box.top)host.scrollTop-=box.top-line.top;else if(line.bottom>box.bottom)host.scrollTop+=line.bottom-box.bottom},[questionsOpen,previewTurn]);
(0,react.useEffect)(()=>()=>{if(closeTimerRef.current!==null)clearTimeout(closeTimerRef.current)},[]);
const cancelClose=()=>{if(closeTimerRef.current!==null){clearTimeout(closeTimerRef.current);closeTimerRef.current=null}};
const scheduleClose=()=>{cancelClose();const panel=panelRef.current;if(panel!==null&&panel.contains(document.activeElement))return;if(query!==``)return;closeTimerRef.current=setTimeout(()=>{closeTimerRef.current=null;setQuestionsOpen(false);setPreviewTurn(null)},240)};
const aim=e=>{const c=cursorRef.current;const g=glowRef.current;const box=lightboxRef.current;const x=e.clientX+`px`;const y=e.clientY+`px`;if(c!==null){c.style.left=x;c.style.top=y;c.style.opacity=`1`}if(g!==null&&box!==null){box.style.setProperty(`--tq-gx`,(e.clientX-box.getBoundingClientRect().left)+`px`);box.style.setProperty(`--tq-gy`,(e.clientY-box.getBoundingClientRect().top)+`px`);g.style.opacity=`1`}};
const inPanel=e=>{const panel=panelRef.current;return panel!==null&&e!=null&&panel.contains(e)};
const tqSize={w:460,h:435};let tqRaf=0;
const placePanelNow=()=>{const frame=frameRef.current;const panel=panelRef.current;if(frame===null||panel===null)return;const rect=frame.getBoundingClientRect();const cy=rect.top+rect.height/2;const right=Math.max(12,window.innerWidth-rect.left);panel.style.top=cy+`px`;panel.style.right=right+`px`;const box=lightboxRef.current;if(box!==null){const w=tqSize.w;const h=tqSize.h;box.style.left=(window.innerWidth-right-w)+`px`;box.style.top=(cy-h/2)+`px`;box.style.width=w+`px`;box.style.height=h+`px`}};
const placePanel=()=>{if(tqRaf!==0)return;tqRaf=requestAnimationFrame(()=>{tqRaf=0;placePanelNow()})};
const measurePanel=()=>{const p=panelRef.current;if(p!==null){tqSize.w=p.offsetWidth;tqSize.h=p.offsetHeight}};
(0,react.useLayoutEffect)(()=>{if(!questionsOpen)return;placePanelNow();requestAnimationFrame(()=>{measurePanel();placePanelNow()});const onMove=()=>placePanel();document.addEventListener(`scroll`,onMove,true);window.addEventListener(`resize`,onMove);const tick=setInterval(placePanel,300);return()=>{document.removeEventListener(`scroll`,onMove,true);window.removeEventListener(`resize`,onMove);clearInterval(tick)}},[questionsOpen]);
const asked=(0,react.useMemo)(()=>items.filter(item=>String(item.prompt||``).trim()!==``),[items]);
const shownItems=(0,react.useMemo)(()=>{const q=query.trim().toLowerCase();return q===``?asked:asked.filter(item=>String(item.prompt||``).toLowerCase().includes(q))},[asked,query]);
const questionRows=(0,react.useMemo)(()=>shownItems.map(item=>{const active=item.turn===activeTurn;const classes=[TurnNavigator_module_css_default.question];if(active)classes.push(TurnNavigator_module_css_default.questionActive);return(0,react_jsx_runtime.jsx)(`button`,{type:`button`,className:classes.join(` `),"data-turn":item.turn,"aria-current":active?`true`:void 0,onPointerEnter:()=>{cancelClose();setPreviewTurn(item.turn)},onClick:()=>{onNavigate(item);cancelClose();setQuestionsOpen(false);setPreviewTurn(null)},children:(0,react_jsx_runtime.jsx)(`span`,{className:TurnNavigator_module_css_default.questionText,children:item.prompt||t(`chat.turnNavigation.turn`,{turn:item.turn})})},item.turn)}),[shownItems,activeTurn,t]);
if(items.length<2)return null;
const fadeClasses=[TurnNavigator_module_css_default.scroller];
if(scrollTop>1)fadeClasses.push(TurnNavigator_module_css_default.fadeTop);
if(scrollTop<virtualizer.getTotalSize()-viewHeight-1)fadeClasses.push(TurnNavigator_module_css_default.fadeBottom);
const panel=questionsOpen?(0,react_dom.createPortal)((0,react_jsx_runtime.jsxs)(react.Fragment,{children:[(0,react_jsx_runtime.jsx)(`div`,{ref:panelRef,id:previewId,role:`group`,"aria-label":t(`chat.turnNavigation.label`),className:TurnNavigator_module_css_default.questions,onPointerMove:e=>{aim(e)},onPointerEnter:e=>{cancelClose();aim(e)},onPointerLeave:()=>{const c=cursorRef.current;const g=glowRef.current;if(c!==null)c.style.opacity=`0`;if(g!==null)g.style.opacity=`0`;scheduleClose()},onFocus:()=>{cancelClose()},onBlur:e=>{if(inPanel(e.relatedTarget)!==true)scheduleClose()},children:[(0,react_jsx_runtime.jsx)(`input`,{type:`text`,className:TurnNavigator_module_css_default.search,placeholder:`搜索你问过的话…`,value:query,autoComplete:`off`,spellCheck:false,onChange:e=>{setQuery(e.target.value)},onPointerEnter:()=>{const c=cursorRef.current;if(c!==null)c.setAttribute(`data-beam`,`1`)},onPointerLeave:()=>{const c=cursorRef.current;if(c!==null)c.removeAttribute(`data-beam`)},onKeyDown:e=>{if(e.key===`Escape`){setQuery(``);e.currentTarget.blur()}else if(e.key===`Enter`&&shownItems.length>0){const first=shownItems[0];onNavigate(first);cancelClose();setQuery(``);setQuestionsOpen(false);setPreviewTurn(null)}}}),(0,react_jsx_runtime.jsx)(`div`,{ref:questionsRef,className:TurnNavigator_module_css_default.questionsList,onScroll:()=>{const list=questionsRef.current;const rail=scrollerRef.current;if(list===null||rail===null)return;const lMax=list.scrollHeight-list.clientHeight;const rMax=rail.scrollHeight-rail.clientHeight;if(lMax<=0||rMax<=0)return;rail.scrollTop=(list.scrollTop/lMax)*rMax},children:questionRows.length>0?questionRows:(0,react_jsx_runtime.jsx)(`div`,{className:TurnNavigator_module_css_default.empty,children:`没有匹配的提问`})})]}),(0,react_jsx_runtime.jsx)(`div`,{ref:lightboxRef,className:TurnNavigator_module_css_default.lightbox,children:[(0,react_jsx_runtime.jsx)(`div`,{ref:glowRef,className:TurnNavigator_module_css_default.glow}),(0,react_jsx_runtime.jsx)(`div`,{className:TurnNavigator_module_css_default.shade})]}),(0,react_jsx_runtime.jsx)(`div`,{ref:cursorRef,className:TurnNavigator_module_css_default.cursor})]}),document.body):null;
return(0,react_jsx_runtime.jsx)(`div`,{className:TurnNavigator_module_css_default.slot,children:(0,react_jsx_runtime.jsxs)(`nav`,{ref:frameRef,className:TurnNavigator_module_css_default.frame,"aria-label":t(`chat.turnNavigation.label`),onPointerEnter:()=>{cancelClose();setQuestionsOpen(true)},onPointerLeave:()=>{scheduleClose()},onFocus:()=>{cancelClose();setQuestionsOpen(true)},onBlur:e=>{if(e.currentTarget.contains(e.relatedTarget)!==true&&inPanel(e.relatedTarget)!==true)scheduleClose()},children:[(0,react_jsx_runtime.jsx)(`div`,{ref:scrollerRef,className:fadeClasses.join(` `),children:(0,react_jsx_runtime.jsx)(`div`,{ref:virtualizer.containerRef,className:TurnNavigator_module_css_default.marks,children:virtualItems.map(({index,key})=>{const item=items[index];if(item===void 0)return null;return(0,react_jsx_runtime.jsx)(TurnMark,{item,index,active:item.turn===activeTurn,busy:item.turn===busyTurn,previewId:item.turn===previewTurn?previewId:void 0,registerElement:virtualizer.measureElement,onNavigate,onPreview:setPreviewTurn,onFocusChange,t},key)})})}),panel]})})}
"""

# ------------------------------------------------------- CSS: own style tag
# 460px wide, ten 36px rows (10 x 36 + 9 x 3 + 10 = 397 -> 400px), one 15px
# line each. Also widens the rail's hit box (44px frame, marks in its right
# 28px) and re-shows the rail in narrow columns.
TQ_RULES = (
    ".SNx2jG_questions,.SNx2jG_questions *{cursor:none !important}"
    ".SNx2jG_lightbox{position:fixed;left:0;top:0;width:0;height:0;overflow:hidden;border-radius:14px;"
    "pointer-events:none;z-index:9001}"
    ".SNx2jG_glow{position:absolute;inset:0;border-radius:0;pointer-events:none;opacity:0;"
    "backdrop-filter:brightness(1.55) saturate(1.15);"
    "-webkit-backdrop-filter:brightness(1.55) saturate(1.15);"
    "background:radial-gradient(circle 420px at var(--tq-gx,50%) var(--tq-gy,50%),"
    "rgba(255,255,255,.075) 0%,rgba(255,255,255,.035) 40%,transparent 72%);"
"mask-image:radial-gradient(circle 480px at var(--tq-gx,50%) var(--tq-gy,50%),"
    "rgba(0,0,0,.95) 0%,rgba(0,0,0,.62) 32%,rgba(0,0,0,.3) 58%,"
    "rgba(0,0,0,.1) 80%,transparent 100%);"
    "-webkit-mask-image:radial-gradient(circle 480px at var(--tq-gx,50%) var(--tq-gy,50%),"
    "rgba(0,0,0,.95) 0%,rgba(0,0,0,.62) 32%,rgba(0,0,0,.3) 58%,"
    "rgba(0,0,0,.1) 80%,transparent 100%);"
    "transition:opacity .2s ease}"
    ".SNx2jG_shade{position:absolute;inset:0;pointer-events:none;"
    "background:radial-gradient(circle 560px at var(--tq-gx,50%) var(--tq-gy,50%),"
    "transparent 0%,transparent 42%,rgba(0,0,0,.20) 82%,rgba(0,0,0,.30) 100%)}"
    ".SNx2jG_cursor{position:fixed;left:0;top:0;width:28px;height:28px;margin:-8px 0 0 -8px;pointer-events:none;"
    "opacity:0;z-index:9002;transform-origin:8px 8px;"
    "transition:opacity .12s ease,transform .14s cubic-bezier(.2,.8,.2,1)}"
    ".SNx2jG_cursor:before{content:\"\";position:absolute;left:0;top:0;width:16px;height:16px;border-radius:50%;"
    "border:1.8px solid color-mix(in srgb,var(--dsw-alias-label-primary) 80%,transparent);"
    "background:color-mix(in srgb,var(--dsw-alias-state-business-primary) 12%,transparent);"
    "box-shadow:0 0 10px 1px color-mix(in srgb,var(--dsw-alias-state-business-primary) 40%,transparent)}"
    ".SNx2jG_cursor:after{content:\"\";position:absolute;left:14px;top:14px;width:10px;height:2px;border-radius:2px;"
    "background:color-mix(in srgb,var(--dsw-alias-label-primary) 80%,transparent);transform:rotate(45deg);"
    "transform-origin:left center}"
    ".SNx2jG_questions:has(.SNx2jG_question:hover) .SNx2jG_cursor{transform:scale(1.12)}"
    ".SNx2jG_cursor[data-beam]{transform:translateY(-6px) scale(.92)}"
    ".SNx2jG_cursor[data-beam]:before{left:13px;top:3px;width:2px;height:22px;border:0;border-radius:1px;"
    "background:var(--dsw-alias-label-primary);"
    "box-shadow:0 0 6px color-mix(in srgb,var(--dsw-alias-label-primary) 35%,transparent)}"
    ".SNx2jG_cursor[data-beam]:after{left:8px;top:3px;width:12px;height:2px;border-radius:1px;"
    "transform:none;background:var(--dsw-alias-label-primary);"
    "box-shadow:0 20px 0 0 var(--dsw-alias-label-primary)}"
    ".SNx2jG_frame{width:44px !important}"
    ".SNx2jG_mark{left:16px !important}"
    "@container (min-width:300px){.SNx2jG_frame{display:block}}"
    ".SNx2jG_questions{position:fixed;z-index:9000;display:flex;box-sizing:border-box;flex-direction:column;"
    "width:min(460px,calc(100vw - 120px));height:min(calc(100vh - 180px),435px);max-height:min(calc(100vh - 180px),435px);padding:5px;"
    "border:1px solid color-mix(in srgb,var(--dsw-alias-border-l2) 70%,transparent);"
    "border-radius:14px;color:var(--dsw-alias-label-primary);"
    "background:color-mix(in srgb,var(--dsw-specific-menu,#303136a3) 28%,transparent);"
    "backdrop-filter:blur(10px) saturate(140%) brightness(1.06);"
    "-webkit-backdrop-filter:blur(10px) saturate(140%) brightness(1.06);"
    "box-shadow:var(--dsw-elevation-prominent),inset 0 1px 0 color-mix(in srgb,#fff 12%,transparent);"
    "transform:translateY(-50%);"
    "animation:.12s ease-out SNx2jG_dsh-turn-questions-enter}"
    ".SNx2jG_search{flex:0 0 auto;width:100%;box-sizing:border-box;height:32px;margin:0 0 6px;padding:0 10px;"
    "border:1px solid color-mix(in srgb,var(--dsw-alias-border-l2) 80%,transparent);border-radius:8px;"
    "outline:none;color:var(--dsw-alias-label-primary);background:color-mix(in srgb,#fff 6%,transparent);"
    "font:13px/16px var(--dsw-font-family)}"
    ".SNx2jG_search::placeholder{color:var(--dsw-alias-label-caption)}"
    ".SNx2jG_search:focus{border-color:color-mix(in srgb,var(--dsw-alias-state-business-primary) 60%,transparent)}"
    ".SNx2jG_empty{padding:14px 10px;color:var(--dsw-alias-label-caption);font:13px/18px var(--dsw-font-family)}"
    ".SNx2jG_questionsList{display:flex !important;flex:1 1 auto;min-height:0;flex-direction:column;gap:3px !important;"
    "overflow-y:auto;overscroll-behavior:contain;scrollbar-width:thin}"
    ".SNx2jG_question{display:block !important;flex:0 0 auto !important;box-sizing:border-box;"
    "width:100% !important;height:36px !important;min-height:36px !important;margin:0;"
    "padding:7px 10px !important;overflow:hidden;border:0;border-radius:8px;"
    "color:var(--dsw-alias-label-secondary);background:transparent;"
    "font:15px/22px var(--dsw-font-family) !important;text-align:left;cursor:pointer}"
    ".SNx2jG_questionText{display:block !important;overflow:hidden;text-overflow:ellipsis;"
    "white-space:nowrap !important;-webkit-line-clamp:unset !important;-webkit-box-orient:unset !important}"
    ".SNx2jG_question:hover,.SNx2jG_questionFocus{color:var(--dsw-alias-label-primary);"
    "background:var(--dsw-alias-interactive-bg-hover)}"
    ".SNx2jG_questionActive{color:var(--dsw-alias-label-primary);"
    "background:var(--dsw-alias-interactive-bg-active);font-weight:600;"
    "box-shadow:inset 2px 0 0 var(--dsw-alias-state-business-primary)}"
    "@keyframes SNx2jG_dsh-turn-questions-enter{0%{opacity:0;transform:translate(4px,-50%)}"
    "to{opacity:1;transform:translate(0,-50%)}}"
)

OLD_MAP_TAIL = '"slot":`SNx2jG_slot`};const TURN_SPACING_PX=10;'
NEW_MAP_TAIL = (
    '"slot":`SNx2jG_slot`,'
    '"questions":`SNx2jG_questions`,'
    '"questionsList":`SNx2jG_questionsList`,'
    '"question":`SNx2jG_question`,'
    '"questionActive":`SNx2jG_questionActive`,'
    '"questionFocus":`SNx2jG_questionFocus`,'
    '"questionText":`SNx2jG_questionText`,"cursor":`SNx2jG_cursor`,"glow":`SNx2jG_glow`,"lightbox":`SNx2jG_lightbox`,"shade":`SNx2jG_shade`,"search":`SNx2jG_search`,"empty":`SNx2jG_empty`};'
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
