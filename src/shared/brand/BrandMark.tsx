import { OpenRingMark } from "./OpenRingMark.tsx";

/** The Open Bot mark where the app shows itself alone, such as the lock screen. */
export function BrandMark({ className = "size-7" }: { className?: string }) {
  return <OpenRingMark className={className} />;
}
