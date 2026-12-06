import { describe, expect, it } from "vitest";
import { EventId, MetaKey } from "../src/events/ids";
import { BattleTracker } from "../src/mapping/battles";
import { ChatHistory } from "../src/mapping/chat-history";
import { mapChat } from "../src/mapping/events";
import {
  mapEmote,
  mapGoalUpdate,
  mapMessagePinned,
  mapQuestion,
  mapSubscribe,
} from "../src/mapping/interactions";
import { PollTracker } from "../src/mapping/polls";
import { defaultUser } from "./helpers";

describe("subscribe", () => {
  it("maps a new subscription with its month", () => {
    const event = mapSubscribe({ user: defaultUser, subMonth: "3", messageType: 0 });
    expect(event?.eventId).toBe(EventId.subscribe);
    expect(event?.meta[MetaKey.subscribeMonths]).toBe(3);
    expect(event?.meta[MetaKey.username]).toBe("viewer_one");
  });

  it("ignores reminders and other subscription notices", () => {
    expect(mapSubscribe({ user: defaultUser, messageType: 1 })).toBeUndefined();
  });
});

describe("emote, question, pin, goal", () => {
  it("maps the first emote with an https image", () => {
    const { meta } = mapEmote({
      user: defaultUser,
      emoteList: [{ emoteId: "99", image: { urlList: ["https://cdn/e.png"] } }],
    });
    expect(meta[MetaKey.emoteId]).toBe("99");
    expect(meta[MetaKey.emoteImageUrl]).toBe("https://cdn/e.png");
  });

  it("maps a question from data.user / data.content", () => {
    const { meta } = mapQuestion({
      data: { questionId: "5", content: "<b>why</b>?", user: defaultUser },
    });
    expect(meta[MetaKey.displayName]).toBe("Viewer One");
    expect(meta[MetaKey.message]).toBe("<b>why</b>?");
    expect(meta[MetaKey.messageHtml]).toBe("&lt;b&gt;why&lt;/b&gt;?");
    expect(meta[MetaKey.questionId]).toBe("5");
  });

  it("maps pins of chat messages and ignores unpins", () => {
    const pinned = mapMessagePinned({
      action: 1,
      chatMessage: { content: "read the rules", user: defaultUser, common: { msgId: "m1" } },
    });
    expect(pinned?.meta[MetaKey.message]).toBe("read the rules");
    expect(pinned?.meta[MetaKey.messageId]).toBe("m1");
    expect(pinned?.meta[MetaKey.username]).toBe("viewer_one");
    expect(mapMessagePinned({ action: 2, chatMessage: {} })).toBeUndefined();
  });

  it("maps goal progress from the contributed sub-goal", () => {
    const { meta } = mapGoalUpdate({
      goal: { description: "Roses", subGoals: [{ progress: "1", target: "10" }] },
      contributeSubgoal: { progress: "10", target: "10" },
      contributorDisplayId: "viewer_one",
    });
    expect(meta).toEqual({
      [MetaKey.goalDescription]: "Roses",
      [MetaKey.goalProgress]: 10,
      [MetaKey.goalTarget]: 10,
      [MetaKey.goalCompleted]: true,
      [MetaKey.goalContributor]: "viewer_one",
    });
  });
});

describe("PollTracker", () => {
  const options = (a: number, b: number) => [
    { displayContent: "Yes", votes: String(a) },
    { displayContent: "No", votes: String(b) },
  ];

  it("maps start, update and end, keeping the title from the start", () => {
    const polls = new PollTracker();
    const start = polls.map({
      pollId: "p1",
      startContent: { title: "Next game?", optionList: options(0, 0) },
    });
    expect(start?.eventId).toBe(EventId.pollStart);
    expect(start?.meta[MetaKey.pollWinner]).toBe("");

    const update = polls.map({ pollId: "p1", updateVotesContent: { optionList: options(3, 1) } });
    expect(update?.eventId).toBe(EventId.pollUpdate);
    expect(update?.meta[MetaKey.pollTitle]).toBe("Next game?");
    expect(update?.meta[MetaKey.pollOptions]).toBe("Yes: 3, No: 1");

    const end = polls.map({ pollId: "p1", endContent: { optionList: options(4, 4) } });
    expect(end?.eventId).toBe(EventId.pollEnd);
    expect(end?.meta[MetaKey.pollTotalVotes]).toBe(8);
    expect(end?.meta[MetaKey.pollWinner]).toBe("Yes / No");
    expect(end?.meta[MetaKey.pollTitle]).toBe("Next game?");
  });

  it("ignores messages without poll content", () => {
    expect(new PollTracker().map({ pollId: "p1" })).toBeUndefined();
  });
});

describe("BattleTracker", () => {
  const anchors = [
    { key: "1", value: { user: { userId: "1", displayId: "streamer", nickName: "Me" } } },
    { key: "2", value: { user: { userId: "2", displayId: "rival", nickName: "Rival" } } },
  ];
  const armies = (mine: number, theirs: number, triggerReason = 1) => ({
    battleId: "b1",
    triggerReason,
    armies: { "1": { hostscore: String(mine) }, "2": { hostscore: String(theirs) } },
  });

  it("emits start, deduplicated score updates and one end with the result", () => {
    const battles = new BattleTracker(() => "Streamer");
    const start = battles.handleBattle({ battleId: "b1", action: 4, anchorsInfo: anchors });
    expect(start).toHaveLength(1);
    expect(start[0]?.eventId).toBe(EventId.battleStart);
    expect(start[0]?.meta[MetaKey.battleOpponents]).toBe("Rival");
    expect(battles.handleBattle({ battleId: "b1", action: 4 })).toEqual([]);

    const update = battles.handleArmies(armies(100, 50));
    expect(update[0]?.eventId).toBe(EventId.battleUpdate);
    expect(update[0]?.meta[MetaKey.battleScore]).toBe(100);
    expect(update[0]?.meta[MetaKey.battleOpponentScore]).toBe(50);
    expect(battles.handleArmies(armies(100, 50))).toEqual([]);

    const end = battles.handleBattle({
      battleId: "b1",
      action: 5,
      battleResult: { "1": { userId: "1", result: 1, score: "100" }, "2": { score: "150" } },
    });
    expect(end[0]?.eventId).toBe(EventId.battleEnd);
    expect(end[0]?.meta[MetaKey.battleResult]).toBe("lose");
    expect(end[0]?.meta[MetaKey.battleOpponentScore]).toBe(150);
    expect(battles.handleArmies(armies(100, 150, 2))).toEqual([]);
  });

  it("derives the result from the scores when TikTok sends none", () => {
    const battles = new BattleTracker(() => "streamer");
    battles.handleBattle({ battleId: "b1", action: 4, anchorsInfo: anchors });
    const end = battles.handleArmies(armies(300, 200, 2));
    expect(end[0]?.meta[MetaKey.battleResult]).toBe("win");
  });

  it("leaves the result empty when the streamer is not a participant", () => {
    const battles = new BattleTracker(() => "someone_else");
    battles.handleBattle({ battleId: "b1", action: 4, anchorsInfo: anchors });
    const end = battles.handleBattle({ battleId: "b1", action: 6 });
    expect(end[0]?.meta[MetaKey.battleResult]).toBe("");
    expect(end[0]?.meta[MetaKey.battleOpponents]).toBe("Me, Rival");
  });
});

describe("ChatHistory", () => {
  const chat = (msgId: string, userId: string, content: string) =>
    mapChat({ content, user: { id: userId, displayId: `u${userId}` }, common: { msgId } }).meta;

  it("reports deleted messages by message id and by user id, once", () => {
    const history = new ChatHistory();
    history.remember(chat("m1", "1", "hello"));
    history.remember(chat("m2", "2", "spam"));
    history.remember(chat("m3", "2", "more spam"));

    const byId = history.handleDelete({ deleteMsgIds: ["m1"], deleteUserIds: [] });
    expect(byId.map((e) => e.meta[MetaKey.message])).toEqual(["hello"]);
    expect(byId[0]?.eventId).toBe(EventId.messageDeleted);

    const byUser = history.handleDelete({ deleteMsgIds: [], deleteUserIds: ["2"] });
    expect(byUser.map((e) => e.meta[MetaKey.message])).toEqual(["spam", "more spam"]);
    expect(history.handleDelete({ deleteMsgIds: ["m1", "m2"] })).toEqual([]);
  });

  it("only keeps the most recent messages", () => {
    const history = new ChatHistory(2);
    history.remember(chat("m1", "1", "a"));
    history.remember(chat("m2", "1", "b"));
    history.remember(chat("m3", "1", "c"));
    expect(history.handleDelete({ deleteMsgIds: ["m1", "m3"] }).length).toBe(1);
  });
});
