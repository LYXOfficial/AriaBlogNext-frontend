"use client";
import "styles/ASide/global.css";
import { Icon } from "@iconify/react";
import ASideList from "components/asides/ASideList";
import { TwikooCommentItem, ASideListItem } from "interfaces/asidelistitem";
import { siteConfigs } from "config";
import relativeTime from "@/utils/reltime";
import { getTwikooRecentComments } from "utils/twikooApi";
import { useEffect, useRef, useState } from "react";

const EMOJI_CLASS = "tk-owo-emotion";
// 预览放得下两行，一条刷屏表情的评论没必要把几十张图全拉下来。
const MAX_PREVIEW_EMOJI = 8;

// 预览只用纯文本：表情渲染成行内小图，其余图片统一写成 [图片]，
// 加粗 / 链接 / 删除线这些格式一律抹平。不注入访客 HTML 或事件属性。
function commentPreview(item: TwikooCommentItem) {
  if (!item.comment || typeof DOMParser === "undefined") return undefined;
  const doc = new DOMParser().parseFromString(item.comment, "text/html");
  const parts: React.ReactNode[] = [];
  let emoji = 0;
  const visit = (node: Node) => {
    if (node.nodeType === Node.TEXT_NODE) {
      const text = node.textContent?.replace(/\s+/g, " ") || "";
      if (text) parts.push(text);
      return;
    }
    if (!(node instanceof Element)) return;
    if (
      ["SCRIPT", "STYLE", "IFRAME", "OBJECT", "VIDEO", "AUDIO"].includes(
        node.tagName,
      )
    ) {
      return;
    }
    if (node.tagName === "IMG") {
      // twikoo 的表情带 tk-owo-emotion；老评论可能没 class，退回去看 alt 的 :xxx: 格式。
      const isEmoji =
        node.classList.contains(EMOJI_CLASS) ||
        /^:.+:$/.test(node.getAttribute("alt") || "");
      if (!isEmoji) {
        parts.push("[图片]");
        return;
      }
      let url = "";
      // new URL("") 会解析成站点首页，空 src 直接按 [表情] 兜底。
      const rawSrc = (node.getAttribute("src") || "").trim();
      if (rawSrc) {
        try {
          const parsed = new URL(rawSrc, siteConfigs.siteUrl);
          if (["https:", "http:"].includes(parsed.protocol)) url = parsed.href;
        } catch {}
      }
      if (!url) {
        parts.push("[表情]");
        return;
      }
      if (emoji >= MAX_PREVIEW_EMOJI) return;
      emoji++;
      parts.push(
        <img
          key={`emoji-${emoji}`}
          className="latest-comment-emoji"
          src={url}
          alt={node.getAttribute("alt") || "[表情]"}
          loading="lazy"
          referrerPolicy="no-referrer"
        />,
      );
      return;
    }
    if (node.tagName === "BR") parts.push(" ");
    node.childNodes.forEach(visit);
    if (
      [
        "P",
        "DIV",
        "LI",
        "UL",
        "OL",
        "BLOCKQUOTE",
        "H1",
        "H2",
        "H3",
        "H4",
        "H5",
        "H6",
      ].includes(node.tagName)
    ) {
      parts.push(" ");
    }
  };
  doc.body.childNodes.forEach(visit);
  // 段落之间补的空格会在首尾各留一个，去掉后行首不缩进。
  while (parts.length) {
    const last = parts[parts.length - 1];
    if (typeof last !== "string" || last.trim()) break;
    parts.pop();
  }
  while (parts.length) {
    const first = parts[0];
    if (typeof first !== "string" || first.trim()) break;
    parts.shift();
  }
  return parts.length ? <>{parts}</> : undefined;
}

export default function CardLatestComments() {
  const [comments, setComments] = useState<TwikooCommentItem[]>([]);
  const [status, setStatus] = useState<"loading" | "success" | "error">(
    "loading",
  );
  const cardRef = useRef<HTMLDivElement>(null);
  useEffect(() => {
    let cancelled = false;
    let started = false;
    const load = async () => {
      if (started || cancelled) return;
      started = true;
      try {
        // 网络失败会异步拒绝，不能用只处理 then 的 Promise 包装，否则一直停在加载中。
        const res = await getTwikooRecentComments<TwikooCommentItem>({
          envId: siteConfigs.twikooEnv,
          pageSize: 5,
          includeReply: true,
        });
        if (!Array.isArray(res)) throw new Error("评论数据格式异常");
        if (!cancelled) {
          setComments(res);
          setStatus("success");
        }
      } catch (error) {
        console.warn("最新评论获取失败", error);
        if (!cancelled) setStatus("error");
      }
    };
    const el = cardRef.current;
    // 仅在卡片进入视口（桌面可见 / 移动端展开最新评论抽屉）时才拉取评论与头像，
    // 避免移动端首屏后台拉取 5 张头像并触发重渲染。
    if (el && typeof IntersectionObserver !== "undefined") {
      const observer = new IntersectionObserver(
        (entries) => {
          if (entries.some((entry) => entry.isIntersecting)) {
            observer.disconnect();
            void load();
          }
        },
        { rootMargin: "200px" },
      );
      observer.observe(el);
      return () => {
        cancelled = true;
        observer.disconnect();
      };
    }
    void load();
    return () => {
      cancelled = true;
    };
  }, []);
  return (
    <div ref={cardRef} className="card-widget card-aside card-latest-comments">
      <div className="card-headline">
        <Icon icon="solar:chat-round-dots-bold" />
        <span className="card-title">最新评论</span>
      </div>
      <div className="card-body">
        {status === "loading" ? (
          <center>获取中...</center>
        ) : status === "error" ? (
          <center>评论暂时获取失败，可以刷新页面或稍后再试</center>
        ) : comments.length ? (
          <ASideList
            items={
              comments.map((item: TwikooCommentItem | undefined) => {
                return {
                  title: item?.commentText?.replace(/\s+/g, " ").trim() || "",
                  titlePreview: item ? commentPreview(item) : undefined,
                  // 不用 twikoo 2.x 的 relativeTime：它由客户端 i18n 生成，
                  // 而这个卡片所在的页面不会调用 init，语言会停在默认的 en。
                  // 这里用站点自己的中文相对时间工具（与 Speaks 保持一致）。
                  content: `${item!.nick} / ${
                    item!.created
                      ? relativeTime(Math.floor(item!.created / 1000))
                      : ""
                  }`,
                  pic: item!.avatar,
                  link: (item!.url as string) + "#" + item!.id,
                };
              }) as ASideListItem[]
            }
            falldownImg={siteConfigs.falldownAvatar}
          />
        ) : (
          <center>还没有评论，来留下第一条吧</center>
        )}
      </div>
    </div>
  );
}
