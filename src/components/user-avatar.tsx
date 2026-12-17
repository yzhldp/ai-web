"use client";

import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { useLanguage } from "@/components/language-provider";
import { cn } from "@/lib/utils";

export interface AvatarUser {
  id: string;
  username: string;
  nickname?: string | null;
  avatar?: string | null;
}

/** 优先显示昵称，未设置时回退到账号 */
export function getDisplayName(user: {
  username: string;
  nickname?: string | null;
}) {
  return user.nickname || user.username;
}

/**
 * 用户头像
 * 上传过头像时展示图片；未上传或加载失败时展示昵称首字母。
 */
export function UserAvatar({
  user,
  className,
  fallbackClassName,
  alt,
}: {
  user: AvatarUser;
  className?: string;
  fallbackClassName?: string;
  alt?: string;
}) {
  const { t } = useLanguage();
  const name = getDisplayName(user);
  return (
    <Avatar className={cn("h-9 w-9", className)}>
      {user.avatar ? (
        <AvatarImage
          key={user.avatar}
          src={user.avatar}
          alt={alt ?? t("{name} 的头像", { name })}
          className="object-cover"
        />
      ) : null}
      <AvatarFallback className={fallbackClassName}>
        {name.charAt(0).toUpperCase()}
      </AvatarFallback>
    </Avatar>
  );
}
