import type { ChatLanguage } from "../../../chat/respond-to-message.ts";

/** What the members read about the owner, and the timeline lines of a change. */
export const OWNER_COPY: Record<
  ChatLanguage,
  {
    owner: (name: string) => string;
    youOwn: string;
    noOwner: string;
    passed: (from: string, to: string, reason: string) => string;
    userSet: (to: string) => string;
    userCleared: string;
    paused: string;
    resumed: string;
    completed: string;
  }
> = {
  pt: {
    owner: (name) => `Dono da tarefa deste grupo: ${name}.`,
    youOwn:
      "Você é o dono da tarefa deste grupo. Só você pode passá-la a outro membro, com a ferramenta hand_off_task.",
    noOwner: "Este grupo ainda não tem dono da tarefa.",
    passed: (from, to, reason) =>
      `${from} passou a tarefa para ${to}: ${reason}`,
    userSet: (to) => `Você fez ${to} o dono da tarefa.`,
    userCleared: "Você tirou o dono da tarefa.",
    paused:
      "Você pausou a tarefa: os membros só voltam a responder quando você retomar.",
    resumed: "Você retomou a tarefa.",
    completed: "Você concluiu a tarefa.",
  },
  en: {
    owner: (name) => `This group's task owner: ${name}.`,
    youOwn:
      "You own this group's task. Only you can pass it to another member, with the hand_off_task tool.",
    noOwner: "This group has no task owner yet.",
    passed: (from, to, reason) => `${from} passed the task to ${to}: ${reason}`,
    userSet: (to) => `You made ${to} the owner.`,
    userCleared: "You removed the task owner.",
    paused: "You paused the task: members answer again only after you resume.",
    resumed: "You resumed the task.",
    completed: "You completed the task.",
  },
  es: {
    owner: (name) => `Dueño de la tarea de este grupo: ${name}.`,
    youOwn:
      "Eres el dueño de la tarea de este grupo. Solo tú puedes pasarla a otro miembro, con la herramienta hand_off_task.",
    noOwner: "Este grupo aún no tiene dueño de la tarea.",
    passed: (from, to, reason) => `${from} pasó la tarea a ${to}: ${reason}`,
    userSet: (to) => `Hiciste a ${to} el dueño de la tarea.`,
    userCleared: "Quitaste al dueño de la tarea.",
    paused:
      "Pausaste la tarea: los miembros solo vuelven a responder cuando la reanudes.",
    resumed: "Reanudaste la tarea.",
    completed: "Completaste la tarea.",
  },
};

/** The owner lines of one member's group rule. */
export function ownerRule(
  language: ChatLanguage,
  speakerId: string,
  owner: { id: string; name: string } | null,
): string {
  const copy = OWNER_COPY[language];
  if (!owner) return copy.noOwner;
  return owner.id === speakerId ? copy.youOwn : copy.owner(owner.name);
}
