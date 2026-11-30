import type { ChatLanguage } from "../chat/respond-to-message.ts";

/** Copy for the "clear this device" control of Settings. PT/EN/ES parity. */
export const deviceCacheCopy = {
  pt: {
    title: "Limpar este aparelho",
    description:
      "Remove daqui a cópia local de conversas, bots e ajustes. Tudo continua no servidor e volta na próxima abertura.",
    action: "Limpar este aparelho",
    confirmTitle: "Limpar a cópia local?",
    confirmBody:
      "Suas conversas continuam no servidor. Só a cópia deste aparelho é removida, e o app recarrega para buscá-la de novo.",
    unsyncedWarning:
      "Atenção: há alterações que ainda não chegaram ao servidor. Elas serão perdidas.",
    confirm: "Limpar e recarregar",
    cancel: "Cancelar",
  },
  en: {
    title: "Clear this device",
    description:
      "Removes this device's local copy of chats, bots and settings. Everything stays on the server and comes back the next time you open the app.",
    action: "Clear this device",
    confirmTitle: "Clear the local copy?",
    confirmBody:
      "Your chats stay on the server. Only this device's copy is removed, and the app reloads to fetch it again.",
    unsyncedWarning:
      "Warning: some changes have not reached the server yet. They will be lost.",
    confirm: "Clear and reload",
    cancel: "Cancel",
  },
  es: {
    title: "Limpiar este dispositivo",
    description:
      "Quita de aquí la copia local de chats, bots y ajustes. Todo sigue en el servidor y vuelve la próxima vez que abras la app.",
    action: "Limpiar este dispositivo",
    confirmTitle: "¿Limpiar la copia local?",
    confirmBody:
      "Tus chats siguen en el servidor. Solo se quita la copia de este dispositivo y la app se recarga para traerla de nuevo.",
    unsyncedWarning:
      "Atención: hay cambios que aún no llegaron al servidor. Se perderán.",
    confirm: "Limpiar y recargar",
    cancel: "Cancelar",
  },
} as const;

export function getDeviceCacheCopy(language: ChatLanguage) {
  return deviceCacheCopy[language];
}
