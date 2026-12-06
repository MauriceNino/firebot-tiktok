import { EventId, MetaKey } from "../events/ids";
import type { MappedEvent } from "./events";
import { asCount, asId, asString, pick } from "./fields";
import { MAX_MESSAGE_LENGTH, MAX_NAME_LENGTH, sanitizeText } from "./text";

interface PollOption {
  text: string;
  votes: number;
}

const isObject = (value: unknown) => typeof value === "object" && value !== null;

function readOptions(list: unknown): PollOption[] {
  if (!Array.isArray(list)) {
    return [];
  }
  return list.map((option: unknown, index) => ({
    text:
      sanitizeText(asString(pick(option, "displayContent")), MAX_NAME_LENGTH) ||
      `Option ${index + 1}`,
    votes: asCount(pick(option, "votes")),
  }));
}

const MAX_TRACKED_POLLS = 20;

/**
 * Maps `pollMessage`s. Which phase a message belongs to is read from the part
 * it carries (start / vote update / end content). Only the start carries the
 * title, so it is remembered per poll for the later updates.
 */
export class PollTracker {
  private readonly titles = new Map<string, string>();

  map(payload: unknown): MappedEvent | undefined {
    const pollId =
      asId(pick(payload, "pollId")) || asId(pick(payload, "pollBasicInfo", "pollIdStr"));
    const start = pick(payload, "startContent");
    const end = pick(payload, "endContent");
    const update = pick(payload, "updateVotesContent");

    let eventId: MappedEvent["eventId"];
    let content: unknown;
    if (isObject(end)) {
      eventId = EventId.pollEnd;
      content = end;
    } else if (isObject(start)) {
      eventId = EventId.pollStart;
      content = start;
    } else if (isObject(update)) {
      eventId = EventId.pollUpdate;
      content = update;
    } else {
      return undefined;
    }

    const title =
      sanitizeText(asString(pick(start, "title")), MAX_MESSAGE_LENGTH) ||
      sanitizeText(asString(pick(payload, "pollBasicInfo", "title")), MAX_MESSAGE_LENGTH) ||
      this.titles.get(pollId) ||
      "";
    this.remember(pollId, title);

    const options = readOptions(pick(content, "optionList"));
    const totalVotes = options.reduce((sum, o) => sum + o.votes, 0);
    const best = Math.max(0, ...options.map((o) => o.votes));
    const leaders = best > 0 ? options.filter((o) => o.votes === best).map((o) => o.text) : [];

    if (eventId === EventId.pollEnd) {
      this.titles.delete(pollId);
    }
    return {
      eventId,
      meta: {
        [MetaKey.pollId]: pollId,
        [MetaKey.pollTitle]: title,
        [MetaKey.pollOptions]: options.map((o) => `${o.text}: ${o.votes}`).join(", "),
        [MetaKey.pollTotalVotes]: totalVotes,
        [MetaKey.pollWinner]: leaders.join(" / "),
      },
    };
  }

  clear(): void {
    this.titles.clear();
  }

  private remember(pollId: string, title: string): void {
    if (!pollId || !title) {
      return;
    }
    this.titles.set(pollId, title);
    while (this.titles.size > MAX_TRACKED_POLLS) {
      const oldest = this.titles.keys().next().value;
      if (oldest === undefined) {
        break;
      }
      this.titles.delete(oldest);
    }
  }
}
