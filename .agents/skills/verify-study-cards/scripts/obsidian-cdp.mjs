import { writeFile } from "node:fs/promises";
import { resolve } from "node:path";

const [port, vault, action, value, ...extra] = process.argv.slice(2);
if (!/^\d+$/.test(port ?? "") || !vault || !["evaluate", "capture"].includes(action) || !value || extra.length
  || (action === "capture" && !value.endsWith(".png"))) {
  throw new Error("Usage: node obsidian-cdp.mjs <port> <vault> evaluate <expression> | capture <file.png>");
}

const targets = await fetch(`http://127.0.0.1:${port}/json/list`, {
  redirect: "error",
  signal: AbortSignal.timeout(5000),
})
  .then((response) => {
    if (!response.ok) throw new Error(`CDP target list returned HTTP ${response.status}`);
    return response.json();
  });
const pages = targets.filter(({ type, url }) => type === "page" && url === "app://obsidian.md/index.html");
if (pages.length !== 1) throw new Error("Expected one Obsidian workspace page");
const endpoint = new URL(pages[0].webSocketDebuggerUrl);
if (endpoint.protocol !== "ws:" || endpoint.hostname !== "127.0.0.1" || endpoint.port !== port) {
  throw new Error("Unexpected Obsidian debugging endpoint");
}

const socket = new WebSocket(endpoint);
const deadline = setTimeout(() => socket.close(), 10000);
let id = 0;
try {
  await new Promise((resolve, reject) => {
    socket.addEventListener("open", resolve, { once: true });
    socket.addEventListener("error", () => reject(new Error("Cannot connect to the Obsidian workspace")), { once: true });
    socket.addEventListener("close", () => reject(new Error("Obsidian debugger disconnected during connection")), { once: true });
  });

  const actualPath = await evaluate("app.vault.adapter.getBasePath()");
  if (resolve(actualPath) !== resolve(vault)) throw new Error("Obsidian is showing a different vault");
  if (action === "evaluate") console.log(JSON.stringify(await evaluate(value), null, 2));
  else {
    const screenshot = await send("Page.captureScreenshot", { format: "png" });
    await writeFile(value, Buffer.from(screenshot.data, "base64"));
  }
} finally {
  clearTimeout(deadline);
  socket.close();
}

async function evaluate(expression) {
  const { result, exceptionDetails } = await send("Runtime.evaluate", { expression, returnByValue: true, awaitPromise: true });
  if (exceptionDetails) throw new Error(exceptionDetails.exception?.description ?? exceptionDetails.text);
  return result.value;
}

function send(method, params) {
  const requestId = ++id;
  return new Promise((resolve, reject) => {
    const onClose = () => reject(new Error(`Obsidian debugger closed during ${method}`));
    const onMessage = ({ data }) => {
      const response = JSON.parse(data);
      if (response.id !== requestId) return;
      socket.removeEventListener("message", onMessage);
      socket.removeEventListener("close", onClose);
      if (response.error) reject(new Error(response.error.message));
      else resolve(response.result);
    };
    socket.addEventListener("message", onMessage);
    socket.addEventListener("close", onClose, { once: true });
    socket.send(JSON.stringify({ id: requestId, method, params }));
  });
}
