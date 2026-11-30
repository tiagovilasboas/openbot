"use client";

import { BotAvatar } from "./BotAvatar.tsx";

// The Open Bot ghost in white, drawn like every crew member: graphite
// outline, pencil hatches on the shade side and pill eyes.
const BRAND_FILL = "#F4F5F7";

/** The app's own mark in the shell, sized and styled like a bot avatar. */
export function OpenBotAvatar({ size }: { size: number | string }) {
  return <BotAvatar shape="ghost" color="cyan" fill={BRAND_FILL} size={size} />;
}
