"use client";

import { OpenRingMark } from "@/shared/brand/OpenRingMark.tsx";

/** The app's own mark in the shell: the open ring, drawn like a crew member. */
export function OpenBotAvatar({ size }: { size: number | string }) {
  return <OpenRingMark size={size} />;
}
