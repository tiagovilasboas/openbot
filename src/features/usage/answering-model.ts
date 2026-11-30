/**
 * The model that answered a reply, as far as the client knows. After a
 * failover the model it moved to answered; otherwise it is the bot's own
 * model, or the one set for the provider. Undefined when none is known.
 */
export function answeringModel(
  failover: { toModel: string } | undefined,
  botModelId: string | undefined,
  configModel: string | undefined,
): string | undefined {
  return failover?.toModel || botModelId || configModel || undefined;
}
