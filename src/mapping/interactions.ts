import { EventId, MetaKey } from "../events/ids";
import { type MappedEvent, mapUser } from "./events";
import { asCount, asId, asString, firstHttpsUrl, pick } from "./fields";
import { MAX_MESSAGE_LENGTH, MAX_NAME_LENGTH, escapeHtml, sanitizeText } from "./text";

/** `subNotify.messageType` of an actual new subscription (others are reminders, notices, ...). */
const SUB_SUCCESS = 0;
/** `member.action` TikTok uses for "subscribed" instead of "joined". */
export const MEMBER_ACTION_SUBSCRIBED = 3;
/** `roomPin.action` values. */
const PIN = 1;

function textMeta(raw: unknown): Record<string, string> {
  const message = sanitizeText(asString(raw), MAX_MESSAGE_LENGTH);
  return { [MetaKey.message]: message, [MetaKey.messageHtml]: escapeHtml(message) };
}

/** A new subscription, or `undefined` for TikTok's other subscription notices. */
export function mapSubscribe(payload: unknown): MappedEvent | undefined {
  const type = pick(payload, "messageType");
  if (type !== undefined && type !== SUB_SUCCESS) {
    return undefined;
  }
  return {
    eventId: EventId.subscribe,
    meta: {
      ...mapUser(payload),
      [MetaKey.subscribeMonths]: Math.max(1, asCount(pick(payload, "subMonth"))),
    },
  };
}

export function mapSuperFan(payload: unknown): MappedEvent {
  return { eventId: EventId.superFan, meta: mapUser(payload) };
}

/** A sticker/emote sent on its own (not inside a chat message). Uses the first emote. */
export function mapEmote(payload: unknown): MappedEvent {
  const list = pick(payload, "emoteList");
  const first: unknown = Array.isArray(list) ? list[0] : undefined;
  return {
    eventId: EventId.emote,
    meta: {
      ...mapUser(payload),
      [MetaKey.emoteId]: asId(pick(first, "emoteId")),
      [MetaKey.emoteImageUrl]: firstHttpsUrl(pick(first, "image")) ?? "",
    },
  };
}

export function mapQuestion(payload: unknown): MappedEvent {
  const data = pick(payload, "data");
  return {
    eventId: EventId.question,
    meta: {
      ...mapUser(data),
      ...textMeta(pick(data, "content")),
      [MetaKey.questionId]: asId(pick(data, "questionId")),
    },
  };
}

/**
 * A message the streamer or a moderator pinned. Only pins (not unpins) map to
 * an event. Pinned chat messages carry their text; other pinned messages
 * (gifts, ...) only the viewer.
 */
export function mapMessagePinned(payload: unknown): MappedEvent | undefined {
  if (pick(payload, "action") !== PIN) {
    return undefined;
  }
  const inner = ["chatMessage", "giftMessage", "socialMessage", "memberMessage", "likeMessage"]
    .map((key) => pick(payload, key))
    .find((message) => typeof message === "object" && message !== null);
  return {
    eventId: EventId.messagePinned,
    meta: {
      ...mapUser(inner),
      ...textMeta(pick(inner, "content")),
      [MetaKey.messageId]: asId(pick(inner, "common", "msgId")),
    },
  };
}

/**
 * Goal progress. Uses the sub-goal that was contributed to, else the goal's
 * first sub-goal. The contributor is only known by username.
 */
export function mapGoalUpdate(payload: unknown): MappedEvent {
  const goal = pick(payload, "goal");
  const subGoals = pick(goal, "subGoals");
  const subGoal: unknown =
    pick(payload, "contributeSubgoal") ?? (Array.isArray(subGoals) ? subGoals[0] : undefined);
  const progress = asCount(pick(subGoal, "progress"));
  const target = asCount(pick(subGoal, "target"));
  return {
    eventId: EventId.goalUpdate,
    meta: {
      [MetaKey.goalDescription]: sanitizeText(
        asString(pick(goal, "description")),
        MAX_MESSAGE_LENGTH,
      ),
      [MetaKey.goalProgress]: progress,
      [MetaKey.goalTarget]: target,
      [MetaKey.goalCompleted]: target > 0 && progress >= target,
      [MetaKey.goalContributor]: sanitizeText(
        asString(pick(payload, "contributorDisplayId")),
        MAX_NAME_LENGTH,
      ),
    },
  };
}
