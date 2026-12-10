// Live mode: the viewer following the world server.
import {
  type Kinds,
  type Message,
  MessageReader,
  type Programs,
  RESYNC,
  TICKS_PER_SECOND,
} from "@idlin/sim";

/** The content the server's world was made with; a world made with other content is refused. */
export interface LiveContent {
  readonly programs: Programs;
  readonly kinds?: Kinds;
}

/** What the page draws the server's world on. */
export interface LiveView {
  /** A line shown over the frame while there is no world to draw, such as "waiting for the world". */
  notice: string;
  /** Takes the message the server sent for a tick. */
  take(message: Message): void;
  /** Draws the last world taken, `fraction` of a tick on from its tick. */
  draw(fraction: number): void;
}

/**
 * Live mode: draws the server's world. The server sends the whole world on
 * connect and what changed after every tick (MessageReader puts the world
 * together); between two ticks the picture moves on by the time since the
 * last, up to just short of the next tick. A change that does not go on from
 * the world this page has, or whose world does not match the hash it carries,
 * is set aside and the page asks the server for the whole world again. A lost
 * connection is retried every two seconds, and the last world stays on screen
 * meanwhile. Until the first world arrives the frame is drawn empty. While
 * there is no connection the page says it is waiting; an address the browser
 * will not open is shown with the reason and not retried.
 */
export function follow(view: LiveView, content: LiveContent, url: string): void {
  const { programs, kinds } = content;
  const tickMs = 1000 / TICKS_PER_SECOND;
  const reader = new MessageReader(null, programs, kinds);
  let arrived = 0;
  const waiting = (note: string): void => {
    document.body.dataset.live = "waiting";
    view.notice = note;
  };
  const connect = (): void => {
    let socket: WebSocket;
    try {
      socket = new WebSocket(url);
    } catch (error) {
      // A malformed `?server=` address. Trying it again would fail the same way.
      waiting(
        `cannot connect to ${url}: ${error instanceof Error ? error.message : String(error)}`,
      );
      return;
    }
    // The server starts every connection with the whole world.
    reader.reset();
    let asked = false;
    socket.onmessage = (event) => {
      let next: Message | null;
      try {
        next = reader.read(String(event.data));
      } catch (error) {
        // Most likely the server runs other content than this page was built with.
        // The server may be updated, so this keeps trying.
        console.error(error);
        waiting("this page cannot read the world");
        socket.close();
        return;
      }
      if (next === null) {
        // Asked once; the changes that come before the whole world are set aside.
        if (!asked) socket.send(RESYNC);
        asked = true;
        return;
      }
      asked = false;
      view.take(next);
      document.body.dataset.live = "connected";
      view.notice = "";
      arrived = performance.now();
    };
    socket.onclose = () => {
      if (view.notice === "") waiting("waiting for the world");
      setTimeout(connect, 2000);
    };
  };
  waiting("waiting for the world");
  connect();
  const loop = (now: number): void => {
    // The next frame is asked for first, so one frame that throws does not stop the page.
    requestAnimationFrame(loop);
    try {
      view.draw(Math.min(0.99, Math.max(0, now - arrived) / tickMs));
    } catch (error) {
      console.error(error);
    }
  };
  requestAnimationFrame(loop);
}
