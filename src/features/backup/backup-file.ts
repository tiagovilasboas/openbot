import type { ChatLanguage } from "../chat/respond-to-message.ts";
import { encryptBackupText } from "./backup-crypto.ts";
import { backupFileName, buildBackup } from "./build-backup.ts";

/**
 * Builds the backup from this browser's storage and downloads it as JSON.
 * With a passphrase the file is the encrypted envelope instead, named
 * `.openbot.json`; without one it is the plain JSON, unchanged.
 */
export async function downloadBackupFile(
  language: ChatLanguage,
  passphrase?: string,
): Promise<void> {
  const backup = buildBackup(window.localStorage, language);
  const plain = JSON.stringify(backup, null, 2);
  const text = passphrase ? await encryptBackupText(plain, passphrase) : plain;
  const name = passphrase
    ? backupFileName().replace(/\.json$/, ".openbot.json")
    : backupFileName();
  const blob = new Blob([text], { type: "application/json" });
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = name;
  document.body.appendChild(link);
  link.click();
  link.remove();
  URL.revokeObjectURL(url);
}
