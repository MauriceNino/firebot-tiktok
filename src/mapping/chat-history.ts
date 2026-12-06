import { EventId, MetaKey } from "../events/ids";
import type { EventMeta, MappedEvent } from "./events";
import { asId, pick } from "./fields";

export const MAX_REMEMBERED_MESSAGES = 500;

/**
 * Remembers the most recent chat messages so a moderation delete, which only
 * names message or user ids, can be reported with who wrote what. Deletes of
 * messages older than the window are not reported.
 */
export class ChatHistory {
  private readonly messages = new Map<string, EventMeta>();

  constructor(private readonly limit = MAX_REMEMBERED_MESSAGES) {}

  remember(meta: EventMeta): void {
    const id = meta[MetaKey.messageId];
    if (typeof id !== "string" || !id) {
      return;
    }
    this.messages.delete(id);
    this.messages.set(id, meta);
    while (this.messages.size > this.limit) {
      const oldest = this.messages.keys().next().value;
      if (oldest === undefined) {
        break;
      }
      this.messages.delete(oldest);
    }
  }

  /** One event per remembered message the `imDelete` payload removes. */
  handleDelete(payload: unknown): MappedEvent[] {
    const ids = new Set(asIds(pick(payload, "deleteMsgIds")));
    const users = new Set(asIds(pick(payload, "deleteUserIds")));
    const events: MappedEvent[] = [];
    for (const [id, meta] of this.messages) {
      if (ids.has(id) || users.has(String(meta[MetaKey.userId]))) {
        events.push({ eventId: EventId.messageDeleted, meta });
      }
    }
    for (const event of events) {
      this.messages.delete(String(event.meta[MetaKey.messageId]));
    }
    return events;
  }

  clear(): void {
    this.messages.clear();
  }
}

function asIds(value: unknown): string[] {
  return Array.isArray(value) ? value.map(asId).filter(Boolean) : [];
}
