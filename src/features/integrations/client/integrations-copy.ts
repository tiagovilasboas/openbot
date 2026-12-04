import type { Language } from "../../language/language.ts";
import type { McpAuthMode } from "../../mcp/mcp-types.ts";

export interface IntegrationsCopy {
  title: string;
  note: string;
  moreInfo: string;
  loading: string;
  failed: string;
  refresh: string;
  mcpTitle: string;
  mcpNone: string;
  mcpConfigError: (error: string) => string;
  mcpTools: (count: number) => string;
  mcpError: (code: string) => string;
  mcpDisabled: string;
  envBadge: string;
  addServer: string;
  editServer: string;
  cancel: string;
  save: string;
  saving: string;
  nameLabel: string;
  nameHelper: string;
  nameInvalid: string;
  urlLabel: string;
  urlPlaceholder: string;
  allowPrivateLabel: string;
  authModeLabel: string;
  authModes: Record<McpAuthMode, string>;
  tokenLabel: string;
  tokenPlaceholder: string;
  tokenKeepPlaceholder: string;
  showSecret: string;
  hideSecret: string;
  testConnection: string;
  testing: string;
  testOk: (count: number) => string;
  testFailed: (code: string) => string;
  enable: string;
  disable: string;
  edit: string;
  remove: string;
  connectOAuth: string;
  reconnectOAuth: string;
  needsReauthWarning: string;
  actionFailed: (code: string) => string;
}

export const INTEGRATIONS_COPY: Record<Language, IntegrationsCopy> = {
  pt: {
    title: "Integrações do servidor",
    moreInfo: "Mais sobre as integrações",
    note: "Gerencie servidores MCP na interface ou via variáveis de ambiente. Tokens ficam apenas no cofre do servidor.",
    loading: "Verificando…",
    failed: "Não foi possível ler o estado.",
    refresh: "Verificar de novo",
    mcpTitle: "Servidores MCP",
    mcpNone: "Nenhum servidor MCP configurado.",
    mcpConfigError: (e) => `OPENBOT_MCP_SERVERS com problema: ${e}`,
    mcpTools: (n) => (n === 1 ? "1 ferramenta" : `${n} ferramentas`),
    mcpError: (c) => `Fora do ar (${c})`,
    mcpDisabled: "Desativado",
    envBadge: "env",
    addServer: "Adicionar servidor",
    editServer: "Editar servidor",
    cancel: "Cancelar",
    save: "Salvar",
    saving: "Salvando…",
    nameLabel: "Nome",
    nameHelper: "1–24 caracteres: a-z, 0-9, _ ou -",
    nameInvalid: "Use apenas a-z, 0-9, _ ou - (1 a 24 caracteres).",
    urlLabel: "URL",
    urlPlaceholder: "https://mcp.example.com/mcp",
    allowPrivateLabel: "Permitir rede privada / local",
    authModeLabel: "Autenticação",
    authModes: {
      none: "Nenhuma",
      bearer: "Token Bearer",
      oauth: "OAuth",
    },
    tokenLabel: "Token",
    tokenPlaceholder: "Cole o token Bearer",
    tokenKeepPlaceholder: "Deixe vazio para manter o token atual",
    showSecret: "Mostrar token",
    hideSecret: "Ocultar token",
    testConnection: "Testar",
    testing: "Testando…",
    testOk: (n) =>
      n === 1 ? "Conectado (1 ferramenta)" : `Conectado (${n} ferramentas)`,
    testFailed: (c) => `Falha no teste (${c})`,
    enable: "Ativar",
    disable: "Desativar",
    edit: "Editar",
    remove: "Remover",
    connectOAuth: "Conectar OAuth",
    reconnectOAuth: "Reconectar OAuth",
    needsReauthWarning: "Requer nova autorização OAuth",
    actionFailed: (c) => `Erro: ${c}`,
  },
  en: {
    title: "Server integrations",
    moreInfo: "More about integrations",
    note: "Manage MCP servers here or via environment variables. Tokens stay encrypted on the server.",
    loading: "Checking…",
    failed: "Could not read the state.",
    refresh: "Check again",
    mcpTitle: "MCP servers",
    mcpNone: "No MCP servers configured.",
    mcpConfigError: (e) => `OPENBOT_MCP_SERVERS has a problem: ${e}`,
    mcpTools: (n) => (n === 1 ? "1 tool" : `${n} tools`),
    mcpError: (c) => `Down (${c})`,
    mcpDisabled: "Disabled",
    envBadge: "env",
    addServer: "Add server",
    editServer: "Edit server",
    cancel: "Cancel",
    save: "Save",
    saving: "Saving…",
    nameLabel: "Name",
    nameHelper: "1–24 chars: a-z, 0-9, _ or -",
    nameInvalid: "Use only a-z, 0-9, _ or - (1 to 24 characters).",
    urlLabel: "URL",
    urlPlaceholder: "https://mcp.example.com/mcp",
    allowPrivateLabel: "Allow private / local network",
    authModeLabel: "Authentication",
    authModes: {
      none: "None",
      bearer: "Bearer token",
      oauth: "OAuth",
    },
    tokenLabel: "Token",
    tokenPlaceholder: "Paste Bearer token",
    tokenKeepPlaceholder: "Leave blank to keep existing token",
    showSecret: "Show token",
    hideSecret: "Hide token",
    testConnection: "Test",
    testing: "Testing…",
    testOk: (n) => (n === 1 ? "Connected (1 tool)" : `Connected (${n} tools)`),
    testFailed: (c) => `Test failed (${c})`,
    enable: "Enable",
    disable: "Disable",
    edit: "Edit",
    remove: "Remove",
    connectOAuth: "Connect OAuth",
    reconnectOAuth: "Reconnect OAuth",
    needsReauthWarning: "Requires OAuth re-authorization",
    actionFailed: (c) => `Error: ${c}`,
  },
  es: {
    title: "Integraciones del servidor",
    moreInfo: "Más sobre las integraciones",
    note: "Administra servidores MCP aquí o mediante variables de entorno. Los tokens se guardan cifrados en el servidor.",
    loading: "Comprobando…",
    failed: "No se pudo leer el estado.",
    refresh: "Comprobar de nuevo",
    mcpTitle: "Servidores MCP",
    mcpNone: "Ningún servidor MCP configurado.",
    mcpConfigError: (e) => `OPENBOT_MCP_SERVERS tiene un problema: ${e}`,
    mcpTools: (n) => (n === 1 ? "1 herramienta" : `${n} herramientas`),
    mcpError: (c) => `Caído (${c})`,
    mcpDisabled: "Desactivado",
    envBadge: "env",
    addServer: "Agregar servidor",
    editServer: "Editar servidor",
    cancel: "Cancelar",
    save: "Guardar",
    saving: "Guardando…",
    nameLabel: "Nombre",
    nameHelper: "1–24 caracteres: a-z, 0-9, _ o -",
    nameInvalid: "Usa solo a-z, 0-9, _ o - (1 a 24 caracteres).",
    urlLabel: "URL",
    urlPlaceholder: "https://mcp.example.com/mcp",
    allowPrivateLabel: "Permitir red privada / local",
    authModeLabel: "Autenticación",
    authModes: {
      none: "Ninguna",
      bearer: "Token Bearer",
      oauth: "OAuth",
    },
    tokenLabel: "Token",
    tokenPlaceholder: "Pega el token Bearer",
    tokenKeepPlaceholder: "Deja vacío para mantener el token actual",
    showSecret: "Mostrar token",
    hideSecret: "Ocultar token",
    testConnection: "Probar",
    testing: "Probando…",
    testOk: (n) =>
      n === 1 ? "Conectado (1 herramienta)" : `Conectado (${n} herramientas)`,
    testFailed: (c) => `Falló la prueba (${c})`,
    enable: "Activar",
    disable: "Desactivar",
    edit: "Editar",
    remove: "Eliminar",
    connectOAuth: "Conectar OAuth",
    reconnectOAuth: "Reconectar OAuth",
    needsReauthWarning: "Requiere nueva autorización OAuth",
    actionFailed: (c) => `Error: ${c}`,
  },
};

export function getIntegrationsCopy(language: Language): IntegrationsCopy {
  return INTEGRATIONS_COPY[language];
}
