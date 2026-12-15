// The only outbound application messages are token validation and subscription.
const endpoint = "wss://eventsub.wss.twitch.tv/ws";
const topic = "channel.chat.message";
const bots = new Set([
  "nightbot",
  "streamelements",
  "streamlabs",
  "moobot",
  "fossabot",
  "wizebot",
  "botisimo",
  "soundalerts",
  "sery_bot",
  "kofistreambot",
]);
const numeric = (value) => typeof value === "string" && /^[1-9][0-9]{0,19}$/.test(value);

function twitchInput(channel, dispatch, now) {
  const seen = new Set();
  const recent = new Map();
  return (event) => {
    if (
      event?.broadcaster_user_id !== channel ||
      (event.source_broadcaster_user_id != null && event.source_broadcaster_user_id !== channel) ||
      !numeric(event.chatter_user_id)
    )
      return;
    const { chatter_user_login: login, message_id: id, chatter_user_id: user } = event;
    const text = event.message?.text;
    if (
      typeof login !== "string" ||
      !/^[a-z0-9_]{1,25}$/.test(login) ||
      bots.has(login) ||
      typeof id !== "string" ||
      !/^[A-Za-z0-9_-]{1,64}$/.test(id) ||
      typeof text !== "string" ||
      !text.length ||
      seen.has(id)
    )
      return;
    seen.add(id);
    if (seen.size > 4096) seen.delete(seen.values().next().value);
    const time = now();
    const times = (recent.get(user) ?? []).filter((t) => time - t < 1000);
    if (times.length >= 5) return;
    times.push(time);
    recent.delete(user);
    recent.set(user, times);
    if (recent.size > 10000) recent.delete(recent.keys().next().value);
    const account = "twitch:" + user;
    const display = event.chatter_user_name;
    const name =
      typeof display === "string" &&
      /^[A-Za-z0-9_]+$/.test(display) &&
      display.toLowerCase() === login
        ? display
        : login;
    // A new chatter boards at the next landing. Never queue an order for later.
    if (dispatch({ type: "join", account, name })) return;
    if (text.startsWith("!") && text.length <= 48) dispatch({ type: "message", account, id, text });
  };
}

function twitchReader({
  streamer,
  token,
  dispatch,
  fail,
  log = console.error,
  request = fetch,
  socket = (url) => new WebSocket(url),
  now = () => performance.now(),
  schedule = setTimeout,
  cancel = clearTimeout,
}) {
  const channel = streamer?.match(/^twitch:([1-9][0-9]{0,19})$/)?.[1];
  if (!channel || typeof token !== "string" || !/^[a-zA-Z0-9._~-]+$/.test(token))
    throw Error("Twitch requires a twitch:ID crew streamer and IDLIN_TWITCH_TOKEN");
  const incoming = twitchInput(channel, dispatch, now);
  let generation = 0,
    active,
    pending,
    retry,
    validation,
    client,
    validUntil = 0,
    stopped = false,
    delay = 1000;
  const condition = { broadcaster_user_id: channel, user_id: channel };
  const halt = new AbortController();
  function reset() {
    generation++;
    cancel(validation);
    cancel(retry);
    const previous = [active, pending];
    active = pending = undefined;
    for (const link of previous) {
      if (!link) continue;
      cancel(link.timer);
      link.ws.close();
    }
  }
  function stop() {
    stopped = true;
    halt.abort();
    reset();
  }
  function disabled() {
    stop();
    log("Twitch input disabled. Check the streamer and read-only token.");
  }
  function recover() {
    if (stopped) return;
    reset();
    log("Twitch disconnected. Retrying.");
    retry = schedule(validate, delay);
    delay = Math.min(60000, delay * 2);
  }
  function api(url, options) {
    return request(url, {
      ...options,
      redirect: "error",
      signal: AbortSignal.any([halt.signal, AbortSignal.timeout(8000)]),
    });
  }
  async function validate() {
    const attempt = ++generation;
    const start = now();
    try {
      const response = await api("https://id.twitch.tv/oauth2/validate", {
        headers: { Authorization: "OAuth " + token },
      });
      if (attempt !== generation) return;
      if (response.status === 401 || response.status === 403) return disabled();
      if (!response.ok) return recover();
      const data = await response.json();
      if (attempt !== generation) return;
      if (
        data.user_id !== channel ||
        typeof data.client_id !== "string" ||
        !data.client_id ||
        !Array.isArray(data.scopes) ||
        data.scopes.length !== 1 ||
        data.scopes[0] !== "user:read:chat" ||
        !Number.isSafeInteger(data.expires_in) ||
        data.expires_in <= 0
      )
        return disabled();
      client = data.client_id;
      validUntil = start + Math.min(3600, data.expires_in) * 1000;
      if (validUntil <= now()) return disabled();
      // Leave time for the eight-second request before the hourly cutoff.
      validation = schedule(validate, validUntil - now() - (data.expires_in > 3600 ? 10000 : 0));
      if (!active && !pending) connect(endpoint);
    } catch {
      if (attempt === generation) recover();
    }
  }
  async function subscribe(link, session) {
    try {
      const response = await api("https://api.twitch.tv/helix/eventsub/subscriptions", {
        method: "POST",
        headers: {
          Authorization: "Bearer " + token,
          "Client-Id": client,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          type: topic,
          version: "1",
          condition,
          transport: { method: "websocket", session_id: session },
        }),
      });
      if (active !== link) return;
      if (response.status === 401 || response.status === 403) return disabled();
      if (response.status !== 202) return recover();
      const info = await response.json();
      if (active !== link) return;
      const sub = info.data?.[0];
      if (!sub?.id || sub.status !== "enabled") return recover();
      link.subscription = sub.id;
      for (const payload of link.early) notify(link, payload);
      link.early.length = 0;
      if (active !== link) return;
      delay = 1000;
      log("Twitch chat connected.");
    } catch {
      if (link === active) recover();
    }
  }
  function connect(url) {
    const ws = socket(url);
    const link = { ws, early: [] };
    pending = link;
    const current = () => link === active || link === pending;
    const lost = () => {
      if (current()) recover();
    };
    function arm(ms) {
      if (pending && link === active) return;
      cancel(link.timer);
      link.timer = schedule(lost, ms);
    }
    arm(10000);
    ws.onclose = ws.onerror = lost;
    ws.onmessage = ({ data }) => {
      if (!current() || typeof data !== "string" || data.length > 65536) return;
      let packet;
      try {
        packet = JSON.parse(data);
      } catch {
        return;
      }
      const kind = packet?.metadata?.message_type;
      const payload = packet?.payload;
      if (!payload) return;
      const session = payload.session;
      if (link === pending) {
        if (
          kind !== "session_welcome" ||
          typeof session?.id !== "string" ||
          !session.id ||
          !Number.isInteger(session.keepalive_timeout_seconds) ||
          session.keepalive_timeout_seconds < 1 ||
          session.keepalive_timeout_seconds > 600
        )
          return lost();
        const prior = active;
        active = link;
        pending = undefined;
        link.timeout = session.keepalive_timeout_seconds * 1000 + 1000;
        arm(link.timeout);
        if (prior) {
          link.subscription = prior.subscription;
          cancel(prior.timer);
          prior.ws.close();
        } else subscribe(link, session.id);
        return;
      }
      if (kind === "revocation") return disabled();
      if (kind === "session_reconnect") {
        if (pending) return;
        try {
          const next = new URL(session.reconnect_url);
          if (
            next.protocol !== "wss:" ||
            next.port ||
            !(
              next.hostname === "eventsub.wss.twitch.tv" ||
              next.hostname.endsWith(".eventsub.wss.twitch.tv")
            ) ||
            next.username ||
            next.password ||
            !link.subscription
          )
            return lost();
          cancel(link.timer);
          connect(next.href);
        } catch {
          lost();
        }
        return;
      }
      if (kind === "session_keepalive") {
        arm(link.timeout);
        return;
      }
      if (kind !== "notification") return;
      arm(link.timeout);
      // Twitch can deliver an event before the subscription response arrives.
      if (!link.subscription) {
        if (link.early.length < 32) link.early.push(payload);
        return;
      }
      notify(link, payload);
    };
  }
  function notify(link, payload) {
    const sub = payload.subscription;
    if (
      active !== link ||
      sub?.id !== link.subscription ||
      sub.type !== topic ||
      sub.version !== "1" ||
      sub.condition?.broadcaster_user_id !== channel ||
      sub.condition?.user_id !== channel ||
      now() >= validUntil
    )
      return;
    try {
      incoming(payload.event);
    } catch (error) {
      stop();
      fail(error);
    }
  }
  validate();
  return stop;
}
module.exports = { twitchReader };
