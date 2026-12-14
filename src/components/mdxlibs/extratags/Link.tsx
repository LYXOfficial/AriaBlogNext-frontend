import { ImgWithFalldown } from "@/components/ImageWithFalldown";
import { siteConfigs } from "@/config";

export default function LinkTag({
  link,
  title,
  subtitle,
  icon,
}: {
  link: string;
  title: string;
  subtitle?: string;
  icon?: string;
}) {
  let hostname = "";
  let origin = "";
  try {
    const parsed = new URL(link, siteConfigs.siteUrl);
    hostname = parsed.hostname;
    if (parsed.protocol === "http:" || parsed.protocol === "https:") {
      origin = parsed.origin;
    }
  } catch {
    // 地址格式异常时仍保留卡片，图标使用备用图。
  }

  let ownHostname = "";
  try {
    ownHostname = new URL(siteConfigs.siteUrl).hostname;
  } catch {
    // 配置异常时跳过站内域名判断
  }

  const iconCandidates: string[] = [];
  if (icon?.trim()) iconCandidates.push(icon.trim());
  // 站内链接直接使用本地图标与头像兜底，避免外部 favicon 代理 404
  if (hostname && hostname === ownHostname) {
    iconCandidates.push("/favicon.ico", siteConfigs.avatar);
  } else if (hostname) {
    // 原 toolb.cn 接口已大面积 404，按国内可达镜像 -> 站点根 favicon 逐级兜底
    iconCandidates.push(
      `https://api.iowen.cn/favicon/${hostname}.png`,
      `https://favicon.im/${hostname}`,
      ...(origin ? [`${origin}/favicon.ico`] : []),
    );
  }
  const [primaryIcon, ...fallbackIcons] = iconCandidates;

  return (
    <a
      className="etag-link"
      href={link}
      target="_blank"
      rel="noopener noreferrer"
      title={`${title}（在新窗口打开）`}
    >
      <span className="etag-link-icon">
        <ImgWithFalldown
          className="etag-link-img"
          src={primaryIcon ?? ""}
          fallbacks={fallbackIcons}
          alt=""
          falldownImg="https://img.0v0.my/2024/07/07/668a8ffdacde3.png"
        />
      </span>
      <span className="etag-link-content">
        <span className="etag-link-title">{title}</span>
        {subtitle && <span className="etag-link-subtitle">{subtitle}</span>}
        <span className="etag-link-domain">{hostname || "查看链接"}</span>
      </span>
      <svg
        className="etag-link-arrow"
        viewBox="0 0 24 24"
        width="20"
        height="20"
        aria-hidden="true"
      >
        <path
          d="M7 17 17 7M7 7h10v10"
          fill="none"
          stroke="currentColor"
          strokeWidth="1.6"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
      </svg>
    </a>
  );
}
