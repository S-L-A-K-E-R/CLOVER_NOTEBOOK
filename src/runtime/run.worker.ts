import { execute, supportsJSPI } from "./execute.ts";
import { err, type Answer, type Event, type Execute } from "./protocol.ts";
const send = (event: Event) => self.postMessage(event);
self.onmessage = async ({ data: job }: MessageEvent<Execute>) => {
  try {
    await execute(job, {
      send,
      async: supportsJSPI,
      exchange(event) {
        if (supportsJSPI)
          return new Promise<Answer>((resolve) => {
            self.onmessage = ({ data }: MessageEvent<Answer>) => resolve(data);
            send(event);
          });
        // Only a dedicated worker blocks. No stdin or source is sent to a server.
        if (!job.bridge)
          throw Error(
            "Interactive input needs JSPI or a service worker. Refresh on HTTPS and try again.",
          );
        const ticket = crypto.randomUUID();
        send({ ...event, ticket });
        const xhr = new XMLHttpRequest();
        xhr.open("GET", job.bridge + ticket, false);
        xhr.send();
        if (xhr.status !== 200)
          throw Error("Input bridge disconnected. Refresh the page to retry.");
        return JSON.parse(xhr.responseText) as Answer;
      },
    });
  } catch (e) {
    send({ type: "failed", message: err(e) });
  }
};
