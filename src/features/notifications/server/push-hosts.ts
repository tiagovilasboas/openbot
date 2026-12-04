import { isIP } from "node:net";

// Browsers hand us the push-service endpoint, so it is attacker-influenced
// input. Only the known push services of the major browsers may be called.
const EXACT_HOSTS = new Set([
  "fcm.googleapis.com",
  "updates.push.services.mozilla.com",
  "web.push.apple.com",
]);
const HOST_SUFFIXES = [
  ".push.services.mozilla.com",
  ".push.apple.com",
  ".notify.windows.com",
];

export function isAllowedPushEndpoint(raw: string): boolean {
  let url: URL;
  try {
    url = new URL(raw);
  } catch {
    return false;
  }
  if (url.protocol !== "https:") return false;
  if (url.username || url.password) return false;
  // The WHATWG parser empties the port when it is the scheme default.
  if (url.port !== "") return false;
  const host = url.hostname;
  if (!host || isIP(host.replace(/^\[|\]$/g, "")) !== 0) return false;
  // The leading dot in each suffix anchors the match on a label boundary.
  return (
    EXACT_HOSTS.has(host) ||
    HOST_SUFFIXES.some((suffix) => host.endsWith(suffix))
  );
}
