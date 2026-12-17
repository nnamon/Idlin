// Appended to view.js only by the local owner. Ask for another frame only
// after the previous one is unpacked so a slow tab can catch up in one read.
window.addEventListener("load", async () => {
  const connection = window.orchardStream;
  const status = document.getElementById("save-status");
  while (!connection.receive) await new Promise((resolve) => setTimeout(resolve, 50));
  const feed = document.createElement("aside");
  feed.id = "on-air";
  feed.setAttribute("aria-label", "Public chat");
  document.querySelector("#reed figure").append(feed);
  let previous = "";
  async function refreshRoom() {
    try {
      const response = await fetch("/room", { signal: AbortSignal.timeout(2500) });
      if (!response.ok) return;
      const body = await response.text();
      if (body === previous) return;
      const messages = JSON.parse(body);
      feed.replaceChildren(
        ...messages.map(({ name, color, text, remaining }) => {
          const line = document.createElement("p");
          const author = document.createElement("strong");
          author.textContent = name + " ";
          if (color) author.style.setProperty("--cloth", color);
          line.append(author, text);
          line.style.animationDelay = (remaining - 80) * 100 + "ms";
          return line;
        }),
      );
      previous = body;
    } catch {
      // Losing chat must never interrupt the world stream.
    } finally {
      setTimeout(refreshRoom, 750);
    }
  }
  refreshRoom();
  let delay = 250;
  for (;;) {
    try {
      const response = await fetch("/frame", {
        headers: { "X-Session": connection.session, "X-Frame": String(connection.serial) },
        signal: AbortSignal.timeout(2500),
      });
      if (response.status === 409) {
        location.replace("/");
        return;
      }
      if (!response.ok) throw Error("Waiting for the owner");
      const snapshot = await response.text();
      if (!connection.receive(snapshot)) throw Error("Out of sequence");
      connection.serial = Number(response.headers.get("X-Frame"));
      status.hidden = true;
      delay = 250;
    } catch {
      status.textContent = "Signal lost · reconnecting";
      status.hidden = false;
      await new Promise((resolve) => setTimeout(resolve, delay));
      delay = Math.min(2000, delay * 2);
    }
  }
});
