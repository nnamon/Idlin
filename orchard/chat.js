(() => {
  const get = (id) => document.getElementById(id);
  const token = location.hash.slice(1);
  let selected,
    accounts = [],
    generation = 0,
    changing,
    busy = false,
    polling = 0;
  const current = () => accounts.find((a) => a.handle === selected);
  function nonce() {
    return Array.from(crypto.getRandomValues(new Uint8Array(16)), (v) =>
      v.toString(16).padStart(2, "0"),
    ).join("");
  }
  function describe(r) {
    if (r.context) {
      const rows = r.rows.map((row, i) => i + 1 + ". " + row);
      if (r.last) rows.push("Last action: " + r.last.applied + " at tick " + r.last.at);
      return [r.context, ...rows, "Fallback: " + r.fallback].join(" · ");
    }
    if (r.help) return r.help + " " + r.example;
    return r.hint ?? (r.accepted ? "Order accepted." : "Order refused.");
  }
  let previous;
  function log(items) {
    const box = get("feed"),
      key = JSON.stringify(items);
    if (previous === key) return;
    const follow = !previous || box.scrollHeight - box.scrollTop - box.clientHeight < 24;
    previous = key;
    const lines = items.map((item) => {
      const line = document.createElement("p");
      if (item.type === "game") {
        line.className = "game";
        line.textContent = item.text;
      } else {
        const publicChat = item.type === "chat";
        const author = document.createElement("b");
        author.textContent = (publicChat ? item.name : item.command ? "You" : "Private") + " ";
        if (publicChat) author.style.color = item.color ?? "#b6b8c4";
        else line.className = "private";
        line.append(author, publicChat ? item.text : (item.command ?? describe(item)));
      }
      return line;
    });
    box.replaceChildren(...lines);
    if (follow) box.scrollTop = box.scrollHeight;
  }
  function controls() {
    const a = current();
    const online = a?.online;
    if (a) {
      get("status").textContent = !a.online
        ? "Offline"
        : a.standby
          ? "Crew full"
          : a.pending
            ? "Waiting"
            : a.streamer
              ? "Streamer"
              : "Active";
      get("leave").textContent = a.online ? "Disconnect" : "Rejoin";
    }
    for (const id of ["text", "rename"]) get(id).disabled = !online || busy;
    get("send").querySelector("button").disabled = !online || busy;
    for (const id of ["host", "account", "join", "leave", "apply"])
      get(id).disabled = !current() || busy;
  }
  function paint(data) {
    selected = data.selected;
    if (JSON.stringify(accounts) !== JSON.stringify(data.accounts)) {
      accounts = data.accounts;
      get("account").replaceChildren(
        ...accounts.map(
          (a) =>
            new Option(
              a.name +
                (a.streamer ? " ★" : "") +
                (a.online
                  ? a.standby
                    ? " · no seat"
                    : a.pending
                      ? " · waiting"
                      : ""
                  : " · offline"),
              a.handle,
            ),
        ),
      );
    }
    const a = current();
    get("account").value = selected;
    get("count").textContent = accounts.filter((a) => !a.standby).length + " / " + data.capacity;
    get("host").setAttribute("aria-pressed", String(a.streamer));
    get("feed").setAttribute("aria-label", "Chat as " + a.name);
    log(data.feed);
  }
  async function request(action = "state", text) {
    if (action === "state" && (busy || polling)) return;
    const turn = ++generation;
    if (action === "state") polling = turn;
    else {
      busy = true;
      controls();
      get("feedback").textContent = "";
    }
    try {
      const response = await fetch("/chat/api", {
        method: "POST",
        headers: { "Content-Type": "application/json", "X-Chat": token },
        body: JSON.stringify({
          action,
          text,
          handle: selected,
          session: current()?.session,
          nonce: nonce(),
        }),
        signal: AbortSignal.timeout(5000),
      });
      if (!response.ok)
        throw Error(
          response.status === 403
            ? "Open the private chat link printed at startup."
            : "Request refused. Check your account.",
        );
      const data = await response.json();
      if (turn !== generation) return;
      if (selected !== data.selected) get("text").value = "";
      paint(data);
      if (action !== "state") {
        if (data.ok) {
          if (action === "message") get("text").value = "";
          get("change").hidden = true;
        } else if (action === "message") {
          if (!text.startsWith("!") || !data.feed.at(-1)?.hint)
            get("feedback").textContent = "Message refused. Check the length or try again.";
        } else get("feedback").textContent = "Check the crew limit and choose an unused name.";
      }
    } catch (e) {
      if (turn === generation) get("feedback").textContent = e.message;
    } finally {
      if (polling === turn) polling = 0;
      if (action !== "state") busy = false;
      controls();
      if (action === "message") get("text").focus();
    }
  }
  function switchTo(handle) {
    if (busy) return;
    generation++;
    selected = handle;
    get("account").value = selected;
    get("text").value = get("feedback").textContent = "";
    get("change").hidden = true;
    get("name").value = "";
    get("feed").replaceChildren();
    previous = undefined;
    polling = 0;
    controls();
    request();
  }
  get("account").onchange = (e) => switchTo(e.target.value);
  get("host").onclick = () => switchTo(accounts.find((a) => a.streamer).handle);
  get("leave").onclick = () => request(current().online ? "leave" : "rejoin");
  for (const action of ["join", "rename"])
    get(action).onclick = () => {
      changing = action;
      get("change").hidden = false;
      get("name").value = action === "rename" ? current().name : "";
      get("apply").textContent = action === "rename" ? "Save" : "Join";
      get("name").select();
    };
  get("cancel").onclick = () => {
    get("change").hidden = true;
  };
  get("change").onsubmit = (e) => {
    e.preventDefault();
    if (!busy) request(changing, get("name").value.trim());
  };
  get("send").onsubmit = (e) => {
    e.preventDefault();
    if (!busy) request("message", get("text").value);
  };
  controls();
  if (!token) {
    get("feedback").textContent = "Open the private chat link printed at startup.";
    return;
  }
  request();
  setInterval(() => request(), 1000);
})();
