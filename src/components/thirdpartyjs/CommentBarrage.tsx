"use client";
import React, { ReactElement, useEffect, useState } from "react";
import { Autoplay, Mousewheel } from "swiper/modules";
import { Swiper, SwiperSlide } from "swiper/react";
import "swiper/css";
import "swiper/css/autoplay";
import "swiper/css/mousewheel";
import "styles/CommentBarrage.css";
import Link from "next/link";
import DOMPurify from "dompurify";
import { siteConfigs } from "@/config";

// 弹幕只需要公开评论：Twikoo 的 COMMENT_GET 不带 token 就会返回已公开评论。
// 管理员 token 不能进客户端——之前放在请求体里的 commentBarrageConfig.accessToken
// 既不是 Twikoo 的鉴权字段（实测不生效），又把一把有效的管理端凭证公开了。
const BARRAGE_SANITIZE_OPTIONS = {
  // 只保留 HTML，去掉 SVG/MathML 等可能引入脚本的命名空间
  USE_PROFILES: { html: true },
  // 评论里的样式/表单会破坏弹幕浮层，也可能被用来构造钓鱼界面
  FORBID_ATTR: ["style"],
  FORBID_TAGS: [
    "form",
    "input",
    "button",
    "textarea",
    "select",
    "option",
    "iframe",
    "object",
    "embed",
    "style",
  ],
};

// 昵称外链只允许 http(s)，避免 javascript: 等协议进入 href
function safeExternalUrl(url?: string): string {
  if (!url) return "";
  try {
    const parsed = new URL(url);
    return parsed.protocol === "http:" || parsed.protocol === "https:"
      ? parsed.href
      : "";
  } catch {
    return "";
  }
}

function throttle(fn: () => void, wait: number) {
  let last = 0;
  let timer: ReturnType<typeof setTimeout> | null = null;
  return () => {
    const now = Date.now();
    const remaining = wait - (now - last);
    if (remaining <= 0) {
      if (timer) {
        clearTimeout(timer);
        timer = null;
      }
      last = now;
      fn();
    } else if (!timer) {
      timer = setTimeout(() => {
        last = Date.now();
        timer = null;
        fn();
      }, remaining);
    }
  };
}

interface BarrageData {
  id: string;
  avatar?: string;
  link?: string;
  nick: string;
  comment: string;
  mailMd5: string;
  created?: number;
  replies?: BarrageData[];
}

const CommentBarrage = ({
  show = true,
  toggleBarrage,
}: {
  show?: boolean;
  toggleBarrage: () => void;
}) => {
  const [currentSwiper, setCurrentSwiper] = useState<ReactElement>(<></>);
  useEffect(() => {
    const controller = new AbortController();
    const fetchData = async () => {
      try {
        const response = await fetch(siteConfigs.twikooEnv, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            event: "COMMENT_GET",
            url: window.location.pathname,
          }),
          signal: controller.signal,
        });
        if (!response.ok) return;
        const result = (await response.json()) as {
          code?: number;
          data?: BarrageData[];
        };
        if (result.code !== 0 || !Array.isArray(result.data)) return;
        const comments = result.data.sort(
          (a: BarrageData, b: BarrageData) =>
            (b.created ?? 0) - (a.created ?? 0),
        );
        const flattenedComments = comments
          .flatMap(getCommentReplies)
          .map((item) => ({
            ...item,
            comment:
              typeof item.comment === "string"
                ? DOMPurify.sanitize(item.comment, BARRAGE_SANITIZE_OPTIONS)
                : "",
          }));
        if (flattenedComments.length)
          setCurrentSwiper(
            <BarrageSwiper
              barrages={flattenedComments}
              toggleBarrage={toggleBarrage}
            />,
          );
      } catch (error) {
        // 卸载/切换页面触发的 abort 不是故障，别污染控制台
        if ((error as Error).name !== "AbortError")
          console.error("Error fetching barrages:", error);
      }
    };

    fetchData();

    const handleScroll = throttle(() => {
      const postCommentElement = document.getElementById("twikoo");
      if (postCommentElement) {
        const isInViewPort = isInViewPortOfOne(postCommentElement);
        if (isInViewPort) {
          document
            .querySelector("#barrage-container")
            ?.setAttribute(
              "style",
              "transform: translateX(514px); opacity: 0;",
            );
        } else {
          document
            .querySelector("#barrage-container")
            ?.removeAttribute("style");
        }
      }
    }, 200); // 200ms 节流时间

    window.addEventListener("scroll", handleScroll);
    return () => {
      controller.abort();
      window.removeEventListener("scroll", handleScroll);
    };
  }, [toggleBarrage]);

  const isInViewPortOfOne = (el: HTMLElement) => {
    const viewPortHeight =
      window.innerHeight ||
      document.documentElement.clientHeight ||
      document.body.clientHeight;
    const offsetTop = el.offsetTop;
    const scrollTop = document.documentElement.scrollTop;
    return offsetTop - scrollTop <= viewPortHeight;
  };

  const getCommentReplies = (item: BarrageData): BarrageData[] => {
    if (item.replies) {
      return [item, ...item.replies.flatMap(getCommentReplies)];
    }
    return [];
  };

  return (
    <div id="barrage-container" className={show ? "show" : "hide"}>
      {currentSwiper}
    </div>
  );
};

interface BarrageSwiperProps {
  barrages: BarrageData[];
  toggleBarrage: () => void;
}

const BarrageSwiper: React.FC<BarrageSwiperProps> = ({
  barrages,
  toggleBarrage,
}) => {
  return (
    <Swiper
      modules={[Autoplay, Mousewheel]}
      direction="vertical"
      loop={true}
      autoplay={{
        delay: 3000,
        disableOnInteraction: false,
        pauseOnMouseEnter: true,
        stopOnLastSlide: false,
      }}
      mousewheel={true}
      slidesPerView={1}
      spaceBetween={0}
      className="barrageswiper swiper-container"
    >
      {barrages.map((barrage) => (
        <SwiperSlide key={barrage.id} className="comment-barrage-slide">
          <CommentBarrageItem barrage={barrage} toggleBarrage={toggleBarrage} />
        </SwiperSlide>
      ))}
    </Swiper>
  );
};

interface CommentBarrageItemProps {
  barrage: BarrageData;
  toggleBarrage: () => void;
}

const CommentBarrageItem: React.FC<CommentBarrageItemProps> = ({
  barrage,
  toggleBarrage,
}) => {
  const { avatar, link, nick, comment, id, mailMd5 } = barrage;
  const avatarUrl = avatar || `https://weavatar.com/avatar/${mailMd5}?d=mp`;
  const linkUrl = safeExternalUrl(link);

  return (
    <div className="comment-barrage-item">
      <div className="barrageHead">
        <img className="barrageAvatar" src={avatarUrl} alt={nick} />
        {linkUrl ? (
          <a
            href={linkUrl}
            className="barrageNick"
            target="_blank"
            rel="noopener noreferrer"
          >
            {nick}
          </a>
        ) : (
          <div className="barrageNick">{nick}</div>
        )}
        <a
          onClick={() => {
            toggleBarrage();
          }}
          style={{ fontSize: "20px" }}
          className="barrageClose"
        >
          ×
        </a>
      </div>
      <Link
        href={`#${id}`}
        className="barrageContent"
        dangerouslySetInnerHTML={{ __html: comment }}
      />
    </div>
  );
};

export default CommentBarrage;
