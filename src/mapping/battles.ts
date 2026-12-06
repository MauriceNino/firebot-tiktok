import { EventId, MetaKey } from "../events/ids";
import type { MappedEvent } from "./events";
import { asCount, asId, asString, pick } from "./fields";
import { MAX_NAME_LENGTH, sanitizeText } from "./text";

/** `linkMicBattle.action` values. */
const BattleAction = { open: 4, finish: 5, cutShort: 6 } as const;
/** `battleSettings.status` values. */
const BattleStatus = { started: 1, finished: 2 } as const;
/** `linkMicArmies.triggerReason` values. */
const ArmiesTrigger = { scoreUpdate: 1, battleEnd: 2 } as const;
/** `BattleResult.result` values. */
const RESULT_NAMES: Record<number, BattleOutcome> = { 0: "win", 1: "lose", 2: "draw" };

export type BattleOutcome = "win" | "lose" | "draw";

interface Anchor {
  name: string;
  username: string;
}

interface Battle {
  anchors: Map<string, Anchor>;
  scores: Map<string, number>;
  outcomes: Map<string, BattleOutcome>;
  started: boolean;
  ended: boolean;
  lastUpdate: string;
}

const MAX_TRACKED_BATTLES = 10;

const entries = (value: unknown): Array<[string, unknown]> =>
  typeof value === "object" && value !== null ? Object.entries(value) : [];

/**
 * Turns TikTok's battle (PK / link mic) messages into start, score update and
 * end events, once each per battle. Scores and the result are always from the
 * connected streamer's point of view; the streamer is recognised by username
 * among the battle's participants.
 */
export class BattleTracker {
  private readonly battles = new Map<string, Battle>();

  constructor(private readonly streamer: () => string) {}

  handleBattle(payload: unknown): MappedEvent[] {
    const battleId =
      asId(pick(payload, "battleId")) || asId(pick(payload, "battleSettings", "battleId"));
    if (!battleId) {
      return [];
    }
    const battle = this.get(battleId);
    for (const wrapper of asArray(pick(payload, "anchorsInfo"))) {
      const user = pick(wrapper, "value", "user");
      const userId = asId(pick(user, "userId")) || asId(pick(wrapper, "key"));
      if (!userId) {
        continue;
      }
      const username = sanitizeText(asString(pick(user, "displayId")), MAX_NAME_LENGTH);
      const nickname = sanitizeText(asString(pick(user, "nickName")), MAX_NAME_LENGTH);
      battle.anchors.set(userId, { name: nickname || username, username });
    }
    for (const [key, result] of entries(pick(payload, "battleResult"))) {
      const userId = asId(pick(result, "userId")) || key;
      battle.scores.set(userId, asCount(pick(result, "score")));
      const outcome = RESULT_NAMES[Number(pick(result, "result"))];
      if (outcome) {
        battle.outcomes.set(userId, outcome);
      }
    }

    const action = pick(payload, "action");
    const status = pick(payload, "battleSettings", "status");
    const events: MappedEvent[] = [];
    if (action === BattleAction.open || status === BattleStatus.started) {
      events.push(...this.start(battleId, battle));
    }
    if (
      action === BattleAction.finish ||
      action === BattleAction.cutShort ||
      status === BattleStatus.finished
    ) {
      events.push(...this.end(battleId, battle));
    }
    return events;
  }

  handleArmies(payload: unknown): MappedEvent[] {
    const battleId =
      asId(pick(payload, "battleId")) || asId(pick(payload, "battleSettings", "battleId"));
    if (!battleId) {
      return [];
    }
    const battle = this.get(battleId);
    for (const [key, army] of entries(pick(payload, "armies"))) {
      battle.scores.set(asId(pick(army, "anchorIdStr")) || key, asCount(pick(army, "hostscore")));
    }
    const reason = pick(payload, "triggerReason");
    if (reason === ArmiesTrigger.battleEnd) {
      return this.end(battleId, battle);
    }
    if (reason !== ArmiesTrigger.scoreUpdate || battle.ended) {
      return [];
    }
    const meta = this.meta(battleId, battle);
    const signature = `${meta[MetaKey.battleScore]}:${meta[MetaKey.battleOpponentScore]}`;
    if (signature === battle.lastUpdate) {
      return [];
    }
    battle.lastUpdate = signature;
    return [{ eventId: EventId.battleUpdate, meta }];
  }

  clear(): void {
    this.battles.clear();
  }

  private start(battleId: string, battle: Battle): MappedEvent[] {
    if (battle.started || battle.ended) {
      return [];
    }
    battle.started = true;
    return [{ eventId: EventId.battleStart, meta: this.meta(battleId, battle) }];
  }

  private end(battleId: string, battle: Battle): MappedEvent[] {
    if (battle.ended) {
      return [];
    }
    battle.ended = true;
    const meta = this.meta(battleId, battle);
    meta[MetaKey.battleResult] = this.outcome(battle, meta);
    return [{ eventId: EventId.battleEnd, meta }];
  }

  private outcome(battle: Battle, meta: Record<string, string | number>): BattleOutcome | "" {
    const self = this.selfId(battle);
    if (self === undefined) {
      return "";
    }
    const reported = battle.outcomes.get(self);
    if (reported) {
      return reported;
    }
    const mine = Number(meta[MetaKey.battleScore]);
    const theirs = Number(meta[MetaKey.battleOpponentScore]);
    return mine > theirs ? "win" : mine < theirs ? "lose" : "draw";
  }

  private selfId(battle: Battle): string | undefined {
    const streamer = this.streamer().toLowerCase();
    for (const [userId, anchor] of battle.anchors) {
      if (streamer && anchor.username.toLowerCase() === streamer) {
        return userId;
      }
    }
    return undefined;
  }

  private meta(battleId: string, battle: Battle): Record<string, string | number> {
    const self = this.selfId(battle);
    const opponentIds = new Set([...battle.anchors.keys(), ...battle.scores.keys()]);
    if (self !== undefined) {
      opponentIds.delete(self);
    }
    const opponents = [...opponentIds];
    return {
      [MetaKey.battleId]: battleId,
      [MetaKey.battleOpponents]: opponents
        .map((id) => battle.anchors.get(id)?.name)
        .filter((name): name is string => Boolean(name))
        .join(", "),
      [MetaKey.battleScore]: self === undefined ? 0 : (battle.scores.get(self) ?? 0),
      [MetaKey.battleOpponentScore]: Math.max(
        0,
        ...opponents.map((id) => battle.scores.get(id) ?? 0),
      ),
      [MetaKey.battleResult]: "",
    };
  }

  private get(battleId: string): Battle {
    let battle = this.battles.get(battleId);
    if (!battle) {
      battle = {
        anchors: new Map(),
        scores: new Map(),
        outcomes: new Map(),
        started: false,
        ended: false,
        lastUpdate: "",
      };
      this.battles.set(battleId, battle);
      while (this.battles.size > MAX_TRACKED_BATTLES) {
        const oldest = this.battles.keys().next().value;
        if (oldest === undefined) {
          break;
        }
        this.battles.delete(oldest);
      }
    }
    return battle;
  }
}

function asArray(value: unknown): unknown[] {
  return Array.isArray(value) ? value : [];
}
