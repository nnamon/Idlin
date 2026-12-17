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
  function log(id, items, empty) {
    const box = get(id),
      key = JSON.stringify([empty, items]);
    if (box.dataset.key === key) return;
    box.dataset.key = key;
    box.replaceChildren();
    if (!items.length) box.textContent = empty;
    for (const item of items) {
      const line = document.createElement("p");
      if (item.name) {
        const author = document.createElement("b");
        author.textContent = item.name + " ";
        line.append(author);
      }
      if (item.command) {
        const code = document.createElement("code");
        code.textContent = item.command;
        line.append(code);
      } else line.append(document.createTextNode(id === "inbox" ? describe(item) : item.text));
      box.append(line);
    }
    box.scrollTop = box.scrollHeight;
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
    get("count").textContent = accounts.filter((a) => !a.standby).length + " / 64";
    get("title").textContent = "Private · " + a.name;
    log("room", data.room, "Messages here are visible to all test accounts.");
    log(
      "inbox",
      data.inbox,
      a.standby
        ? "Crew full. Only offline players who haven’t boarded can lose a seat."
        : a.pending
          ? "You board at the next landing. Try !help."
          : "Try !help or inspect your rules with !rules hunt.",
    );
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
        } else
          get("feedback").textContent =
            action === "message"
              ? "Message refused. Check the reply or command length."
              : "Choose an unused name of up to 25 letters or digits.";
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
    get("text").value = get("feedback").textContent = get("title").textContent = "";
    get("change").hidden = true;
    get("name").value = "";
    get("inbox").replaceChildren();
    delete get("inbox").dataset.key;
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
  get("examples").onclick = (e) => {
    if (e.target.tagName === "BUTTON") {
      get("text").value = e.target.textContent;
      get("text").focus();
    }
  };
  controls();
  if (!token) {
    get("feedback").textContent = "Open the private chat link printed at startup.";
    return;
  }
  request();
  setInterval(() => request(), 1000);
})();
