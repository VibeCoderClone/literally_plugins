(function (exports) {
  const { registerCommand } = vendetta.commands;
  const { findByProps } = vendetta.metro;
  const { showToast } = vendetta.ui.toasts;

  const RestAPI = findByProps("getAPIBaseURL", "get");
  const sessions = new Map();
  const unregs = [];

  const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
  const rand = (a, b) => a + Math.random() * (b - a);

  async function runSpam(channelId, s, { base, jitter, content, maxCount, maxSec }) {
    const start = Date.now();
    let sent = 0;
    let slow = false;

    while (!s.stopped) {
      if (maxCount && sent >= maxCount) break;
      if (maxSec && Date.now() - start >= maxSec * 1000) break;

      try {
        await RestAPI.post({
          url: `/channels/${channelId}/messages`,
          body: { content, tts: false },
        });
        sent++;
        slow = false;
      } catch (e) {
        slow = true;
      }

      await sleep(slow ? rand(1000, 1500) : base + rand(0, jitter));
    }

    if (sessions.get(channelId) === s) sessions.delete(channelId);
    showToast(`Spam finished (${sent} sent)`);
  }

  const opt = (name, description, type, required) => ({
    name, displayName: name, description, displayDescription: description, type, required,
  });

  exports.onLoad = () => {
    unregs.push(
      registerCommand({
        name: "spam",
        displayName: "spam",
        description: "Spam a message with a delay and random jitter",
        displayDescription: "Spam a message with a delay and random jitter",
        applicationId: "-1",
        type: 1,
        inputType: 0,
        options: [
          opt("base_delay", "Base delay in ms", 4, true),
          opt("jitter", "Random extra delay (0..N ms)", 4, true),
          opt("message", "Message to send", 3, true),
          opt("max_messages", "Stop after N messages (optional)", 4, false),
          opt("max_seconds", "Stop after N seconds (optional)", 4, false),
        ],
        execute: (args, ctx) => {
          const get = (n) => args.find((a) => a.name === n)?.value;
          const channelId = ctx.channel.id;

          if (sessions.has(channelId)) sessions.get(channelId).stopped = true;

          const s = { stopped: false };
          sessions.set(channelId, s);
          showToast("Spam started");

          runSpam(channelId, s, {
            base: Math.max(0, get("base_delay") ?? 1000),
            jitter: Math.max(0, get("jitter") ?? 0),
            content: get("message"),
            maxCount: get("max_messages"),
            maxSec: get("max_seconds"),
          });
        },
      }),
      registerCommand({
        name: "stop_spam",
        displayName: "stop_spam",
        description: "Stop all running spam",
        displayDescription: "Stop all running spam",
        applicationId: "-1",
        type: 1,
        inputType: 0,
        options: [],
        execute: () => {
          sessions.forEach((s) => (s.stopped = true));
          sessions.clear();
          showToast("Spam stopped");
        },
      })
    );
  };

  exports.onUnload = () => {
    sessions.forEach((s) => (s.stopped = true));
    sessions.clear();
    unregs.forEach((u) => u());
  };

  return exports;
})({});
