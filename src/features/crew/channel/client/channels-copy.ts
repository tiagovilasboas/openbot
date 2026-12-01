import type { Language } from "../../../language/language.ts";

/** Text of the groups: the sidebar list, the form and the room. */
export interface ChannelsCopy {
  title: string;
  note: string;
  empty: string;
  add: string;
  open: string;
  edit: string;
  remove: string;
  removeConfirm: string;
  save: string;
  cancel: string;
  nameLabel: string;
  namePlaceholder: string;
  membersLabel: string;
  membersHelper: (max: number) => string;
  leaderLabel: string;
  instructionsLabel: string;
  instructionsPlaceholder: string;
  roomEmpty: string;
  you: string;
  removedBot: string;
  postLabel: string;
  postPlaceholder: string;
  send: string;
  /** Shown while the group picks who answers. */
  working: string;
  speaking: (name: string) => string;
  stop: string;
  approvalFrom: (name: string) => string;
  questionFrom: (name: string) => string;
  reply: string;
  replyingTo: (name: string) => string;
  cancelReply: string;
  replyInThread: string;
  threadTitle: string;
  backToGroup: string;
  threadHint: (name: string) => string;
  threadPlaceholder: string;
  /** The marker under a message that has a thread. */
  replyCount: (count: number) => string;
  failed: string;
  /** The owner bar of the room: who owns the group's task. */
  ownerLabel: string;
  ownerNone: string;
  /** The owner bar's task controls. */
  taskPause: string;
  taskResume: string;
  taskComplete: string;
  taskPausedNote: string;
  close: string;
  errors: Record<string, string> & { unknown: string; load: string };
}

const pt: ChannelsCopy = {
  title: "Grupos",
  note: "Converse com vários agentes no mesmo chat. Chame alguém com @nome, todos com @todos, ou responda a uma mensagem.",
  empty: "Nenhum grupo ainda.",
  add: "Novo grupo",
  open: "Abrir",
  edit: "Editar",
  remove: "Excluir",
  removeConfirm: "Excluir este grupo e todas as mensagens dele?",
  save: "Salvar grupo",
  cancel: "Cancelar",
  nameLabel: "Nome",
  namePlaceholder: "Ex.: Lançamento",
  membersLabel: "Membros",
  membersHelper: (max) => `Até ${max} agentes.`,
  leaderLabel: "Quem organiza",
  instructionsLabel: "Instruções",
  instructionsPlaceholder: "Para que serve este grupo e como devem conversar",
  roomEmpty: "Escreva a primeira mensagem do grupo.",
  you: "Você",
  removedBot: "Agente removido",
  postLabel: "Mensagem para o grupo",
  postPlaceholder:
    "Escreva para o grupo (@nome chama alguém, @todos chama todos)",
  send: "Enviar",
  working: "O grupo está vendo quem responde…",
  speaking: (name) => `${name} está digitando…`,
  stop: "Parar agora",
  approvalFrom: (name) => `${name} pede para usar uma ferramenta`,
  questionFrom: (name) => `${name} tem uma pergunta para você`,
  reply: "Responder",
  replyingTo: (name) => `Respondendo a ${name}`,
  cancelReply: "Cancelar resposta",
  replyInThread: "Responder em thread",
  threadTitle: "Thread",
  backToGroup: "Voltar ao grupo",
  threadHint: (name) => `${name} responde aqui; @nome chama outro.`,
  threadPlaceholder: "Comente este resultado na thread",
  replyCount: (n) => (n === 1 ? "1 resposta" : `${n} respostas`),
  failed: "Não respondeu",
  ownerLabel: "Dono da tarefa",
  ownerNone: "Ninguém",
  taskPause: "Pausar",
  taskResume: "Retomar",
  taskComplete: "Concluir",
  taskPausedNote: "Tarefa pausada",
  close: "Fechar",
  errors: {
    unknown: "Não deu certo. Tente de novo.",
    load: "Não consegui carregar os grupos.",
    network: "Sem conexão com o servidor.",
    invalid_name: "Dê um nome ao grupo (até 80 caracteres).",
    invalid_members: "Escolha pelo menos um membro.",
    too_many_members: "Um grupo tem no máximo 8 membros.",
    leader_not_member: "Quem organiza precisa ser um dos membros.",
    invalid_instructions: "As instruções passaram do limite de tamanho.",
    bot_missing: "Um dos membros não existe mais.",
    payload_too_large: "O conteúdo ficou grande demais.",
    channel_busy: "O grupo está ocupado. Tente de novo em instantes.",
    invalid_parent: "A mensagem desta thread não existe mais.",
    invalid_text: "A mensagem está vazia ou longa demais.",
    not_found: "Este grupo não existe mais.",
    not_member: "Só um membro do grupo pode ser o dono.",
    already_owner: "Essa pessoa já é a dona da tarefa.",
    no_task: "Só dá para concluir uma tarefa que tem dono.",
    already_paused: "A tarefa já está pausada.",
    not_paused: "A tarefa não está pausada.",
    invalid_action: "Ação inválida.",
    turn_expired: "Esse pedido expirou. Mande a mensagem de novo.",
  },
};

const en: ChannelsCopy = {
  title: "Groups",
  note: "Talk to several agents in one chat. Call someone with @name, everyone with @all, or reply to a message.",
  empty: "No groups yet.",
  add: "New group",
  open: "Open",
  edit: "Edit",
  remove: "Delete",
  removeConfirm: "Delete this group and all its messages?",
  save: "Save group",
  cancel: "Cancel",
  nameLabel: "Name",
  namePlaceholder: "E.g. Launch",
  membersLabel: "Members",
  membersHelper: (max) => `Up to ${max} agents.`,
  leaderLabel: "Organizer",
  instructionsLabel: "Instructions",
  instructionsPlaceholder: "What this group is for and how they should talk",
  roomEmpty: "Write the group's first message.",
  you: "You",
  removedBot: "Removed agent",
  postLabel: "Message to the group",
  postPlaceholder:
    "Write to the group (@name calls someone, @all calls everyone)",
  send: "Send",
  working: "The group is working out who answers…",
  speaking: (name) => `${name} is typing…`,
  stop: "Stop now",
  approvalFrom: (name) => `${name} wants to use a tool`,
  questionFrom: (name) => `${name} has a question for you`,
  reply: "Reply",
  replyingTo: (name) => `Replying to ${name}`,
  cancelReply: "Cancel reply",
  replyInThread: "Reply in thread",
  threadTitle: "Thread",
  backToGroup: "Back to the group",
  threadHint: (name) => `${name} answers here; @name picks someone else.`,
  threadPlaceholder: "Comment on this result in the thread",
  replyCount: (n) => (n === 1 ? "1 reply" : `${n} replies`),
  failed: "Did not answer",
  ownerLabel: "Task owner",
  ownerNone: "Nobody",
  taskPause: "Pause",
  taskResume: "Resume",
  taskComplete: "Complete",
  taskPausedNote: "Task paused",
  close: "Close",
  errors: {
    unknown: "That didn't work. Try again.",
    load: "I couldn't load the groups.",
    network: "No connection to the server.",
    invalid_name: "Give the group a name (up to 80 characters).",
    invalid_members: "Pick at least one member.",
    too_many_members: "A group has at most 8 members.",
    leader_not_member: "The organizer must be one of the members.",
    invalid_instructions: "The instructions are over the size limit.",
    bot_missing: "One of the members no longer exists.",
    payload_too_large: "The content is too large.",
    channel_busy: "The group is busy. Try again in a moment.",
    invalid_parent: "The message of this thread no longer exists.",
    invalid_text: "The message is empty or too long.",
    not_found: "This group no longer exists.",
    not_member: "Only a member of the group can be the owner.",
    already_owner: "That member already owns the task.",
    no_task: "Only a task with an owner can be completed.",
    already_paused: "The task is already paused.",
    not_paused: "The task is not paused.",
    invalid_action: "Invalid action.",
    turn_expired: "That request expired. Send the message again.",
  },
};

const es: ChannelsCopy = {
  title: "Grupos",
  note: "Habla con varios agentes en el mismo chat. Llama a alguien con @nombre, a todos con @todos, o responde a un mensaje.",
  empty: "Todavía no hay grupos.",
  add: "Nuevo grupo",
  open: "Abrir",
  edit: "Editar",
  remove: "Eliminar",
  removeConfirm: "¿Eliminar este grupo y todos sus mensajes?",
  save: "Guardar grupo",
  cancel: "Cancelar",
  nameLabel: "Nombre",
  namePlaceholder: "Ej.: Lanzamiento",
  membersLabel: "Miembros",
  membersHelper: (max) => `Hasta ${max} agentes.`,
  leaderLabel: "Quién organiza",
  instructionsLabel: "Instrucciones",
  instructionsPlaceholder: "Para qué sirve este grupo y cómo deben conversar",
  roomEmpty: "Escribe el primer mensaje del grupo.",
  you: "Tú",
  removedBot: "Agente eliminado",
  postLabel: "Mensaje para el grupo",
  postPlaceholder:
    "Escribe al grupo (@nombre llama a alguien, @todos llama a todos)",
  send: "Enviar",
  working: "El grupo está viendo quién responde…",
  speaking: (name) => `${name} está escribiendo…`,
  stop: "Parar ahora",
  approvalFrom: (name) => `${name} pide usar una herramienta`,
  questionFrom: (name) => `${name} tiene una pregunta para ti`,
  reply: "Responder",
  replyingTo: (name) => `Respondiendo a ${name}`,
  cancelReply: "Cancelar respuesta",
  replyInThread: "Responder en hilo",
  threadTitle: "Hilo",
  backToGroup: "Volver al grupo",
  threadHint: (name) => `${name} responde aquí; @nombre llama a otro.`,
  threadPlaceholder: "Comenta este resultado en el hilo",
  replyCount: (n) => (n === 1 ? "1 respuesta" : `${n} respuestas`),
  failed: "No respondió",
  ownerLabel: "Dueño de la tarea",
  ownerNone: "Nadie",
  taskPause: "Pausar",
  taskResume: "Reanudar",
  taskComplete: "Completar",
  taskPausedNote: "Tarea en pausa",
  close: "Cerrar",
  errors: {
    unknown: "No funcionó. Inténtalo de nuevo.",
    load: "No pude cargar los grupos.",
    network: "No hay conexión con el servidor.",
    invalid_name: "Ponle un nombre al grupo (hasta 80 caracteres).",
    invalid_members: "Elige al menos un miembro.",
    too_many_members: "Un grupo tiene como máximo 8 miembros.",
    leader_not_member: "Quién organiza debe ser uno de los miembros.",
    invalid_instructions: "Las instrucciones superan el límite de tamaño.",
    bot_missing: "Uno de los miembros ya no existe.",
    payload_too_large: "El contenido es demasiado grande.",
    channel_busy: "El grupo está ocupado. Inténtalo de nuevo en un momento.",
    invalid_parent: "El mensaje de este hilo ya no existe.",
    invalid_text: "El mensaje está vacío o es demasiado largo.",
    not_found: "Este grupo ya no existe.",
    not_member: "Solo un miembro del grupo puede ser el dueño.",
    already_owner: "Ese miembro ya es el dueño de la tarea.",
    no_task: "Solo se puede completar una tarea que tiene dueño.",
    already_paused: "La tarea ya está en pausa.",
    not_paused: "La tarea no está en pausa.",
    invalid_action: "Acción inválida.",
    turn_expired: "Ese pedido venció. Envía el mensaje de nuevo.",
  },
};

const COPY: Record<Language, ChannelsCopy> = { pt, en, es };

export function getChannelsCopy(language: Language): ChannelsCopy {
  return COPY[language];
}

/** The message for an error code, falling back to the generic one. */
export function channelErrorText(copy: ChannelsCopy, code: string): string {
  return Object.hasOwn(copy.errors, code)
    ? copy.errors[code]!
    : copy.errors.unknown;
}
