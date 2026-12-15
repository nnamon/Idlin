// Appended to view.js only by the local owner. Ask for another frame only
// after the previous one is unpacked so a slow tab can catch up in one read.
window.addEventListener("load", async () => {
  const connection = window.orchardStream;
  const status = document.getElementById("save-status");
  while (!connection.receive) await new Promise((resolve) => setTimeout(resolve, 50));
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
