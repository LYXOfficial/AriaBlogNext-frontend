"use client";
import { useEffect } from "react";
import React from "react";

// 黑幕（del）的模糊滤镜加在元素自身上，::selection 只能改选区背景，改不了父级滤镜，
// 所以只靠 CSS 时选中黑幕文字依然是一团糊。这里在选区变化时，把「被选区碰到的黑幕」
// 临时标成显形；悬停和键盘聚焦的显形仍由 CSS 负责，两者互不干扰。
const SELECTING_CLASS = "heimu-selecting";

// 用 Range.intersectsNode 判断选区是否碰到黑幕；旧 Safari 没有这个方法时
// 退回 Selection.containsNode（两者对部分重叠都返回 true）。
const selectionTouches = (selection: Selection, element: Element) => {
  for (let i = 0; i < selection.rangeCount; i++) {
    const range = selection.getRangeAt(i);
    if (typeof range.intersectsNode === "function") {
      if (range.intersectsNode(element)) return true;
    } else if (selection.containsNode?.(element, true)) {
      return true;
    }
  }
  return false;
};

export default function HeimuSelection() {
  useEffect(() => {
    let frame = 0;
    let applied = new Set<HTMLElement>();

    const apply = () => {
      frame = 0;
      const selection = document.getSelection();
      const revealed = new Set<HTMLElement>();

      // 只在真的选了文字时显形；点击落在黑幕里产生的折叠选区不触发。
      if (selection && selection.rangeCount > 0 && !selection.isCollapsed) {
        document
          .querySelectorAll<HTMLElement>("#post-maincontent del:not(.noheimu)")
          .forEach((element) => {
            if (selectionTouches(selection, element)) {
              revealed.add(element);
            }
          });
      }

      // 只增删差集，避免拖选过程中反复重排造成闪烁
      applied.forEach((element) => {
        if (!revealed.has(element)) element.classList.remove(SELECTING_CLASS);
      });
      revealed.forEach((element) => {
        if (!applied.has(element)) element.classList.add(SELECTING_CLASS);
      });
      applied = revealed;
    };

    const schedule = () => {
      if (frame) return;
      frame = window.requestAnimationFrame(apply);
    };

    document.addEventListener("selectionchange", schedule);
    return () => {
      document.removeEventListener("selectionchange", schedule);
      if (frame) window.cancelAnimationFrame(frame);
      applied.forEach((element) => element.classList.remove(SELECTING_CLASS));
    };
  }, []);

  return <></>;
}
