"use client";

import { useId, useRef, useState } from "react";
import { safeBlogLink, type BlogInline } from "@/content/blog";

function extract(root: HTMLElement) {
  const result: BlogInline[] = [];
  function append(text: string, format: Omit<BlogInline, "text">) {
    if (!text) return;
    const last = result.at(-1);
    if (last && last.bold === format.bold && last.italic === format.italic && last.href === format.href) last.text += text;
    else result.push({ text, ...format });
  }
  function visit(node: Node, format: Omit<BlogInline, "text">) {
    if (node.nodeType === Node.TEXT_NODE) return append(node.textContent ?? "", format);
    if (!(node instanceof HTMLElement)) return;
    const tag = node.tagName;
    if (tag === "BR") return append("\n", format);
    if (tag === "DIV" && result.length && !result.at(-1)?.text.endsWith("\n")) append("\n", format);
    const href = tag === "A" ? safeBlogLink(node.getAttribute("href") ?? "") : format.href;
    const bold = format.bold || tag === "B" || tag === "STRONG";
    const italic = format.italic || tag === "I" || tag === "EM";
    node.childNodes.forEach((child) => visit(child, { ...(bold ? { bold } : {}), ...(italic ? { italic } : {}), ...(href ? { href } : {}) }));
  }
  root.childNodes.forEach((node) => visit(node, {}));
  return result;
}

export function BlogRichText({ label, value, onChange }: {
  label: string; value: BlogInline[]; onChange: (next: BlogInline[]) => void;
}) {
  const labelId = useId();
  const input = useRef<HTMLDivElement>(null);
  const savedRange = useRef<Range | null>(null);
  const [initial] = useState(value);

  function rememberRange() {
    const selection = window.getSelection();
    if (selection?.rangeCount && input.current?.contains(selection.anchorNode)) savedRange.current = selection.getRangeAt(0).cloneRange();
  }

  function format(command: "bold" | "italic" | "createLink" | "unlink") {
    const element = input.current;
    if (!element) return;
    let href: string | undefined;
    if (command === "createLink") {
      const candidate = window.prompt("Адрес ссылки (https://… или /blog)");
      if (candidate === null) return;
      href = safeBlogLink(candidate);
      if (!href) { window.alert("Укажите безопасный адрес ссылки."); return; }
    }
    element.focus();
    if (savedRange.current) {
      const selection = window.getSelection();
      selection?.removeAllRanges();
      selection?.addRange(savedRange.current);
    }
    if (href && window.getSelection()?.isCollapsed) {
      document.execCommand("insertText", false, href);
      const selection = window.getSelection();
      const node = selection?.anchorNode;
      if (node && selection?.anchorOffset && node.nodeType === Node.TEXT_NODE) {
        const range = document.createRange();
        range.setStart(node, Math.max(0, selection.anchorOffset - href.length));
        range.setEnd(node, selection.anchorOffset);
        selection.removeAllRanges();
        selection.addRange(range);
      }
    }
    document.execCommand(command, false, href);
    onChange(extract(element));
    rememberRange();
  }

  return <div className="sa-stack">
    <span id={labelId}>{label}</span>
    <div className="sa-actions" role="group" aria-label={"Форматирование: " + label}
      onMouseDown={(event) => { if (event.target instanceof HTMLButtonElement) event.preventDefault(); }}>
      <button type="button" className="sa-button" onClick={() => format("bold")}>Полужирный</button>
      <button type="button" className="sa-button" onClick={() => format("italic")}>Курсив</button>
      <button type="button" className="sa-button" onClick={() => format("createLink")}>Ссылка</button>
      <button type="button" className="sa-button" onClick={() => format("unlink")}>Убрать ссылку</button>
    </div>
    <div className="blog-rich-text" role="textbox" aria-multiline aria-labelledby={labelId} contentEditable
      suppressContentEditableWarning ref={input}
      onBlur={rememberRange} onKeyUp={rememberRange} onMouseUp={rememberRange}
      onInput={(event) => onChange(extract(event.currentTarget))}
      onDrop={(event) => event.preventDefault()}
      onPaste={(event) => {
        event.preventDefault();
        document.execCommand("insertText", false, event.clipboardData.getData("text/plain"));
      }}>
      {initial.map(({ text, href, bold, italic }, index) => {
        const content = italic ? <em>{text}</em> : text;
        const styled = bold ? <strong>{content}</strong> : content;
        return href ? <a href={href} key={index}>{styled}</a> : <span key={index}>{styled}</span>;
      })}
    </div>
  </div>;
}
