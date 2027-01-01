// A real Chrome without a window or sound, for what the fake canvas of the other tests cannot show.
import { existsSync, mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

const CHROME = [
  "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome",
  "/usr/bin/google-chrome",
].find((path) => existsSync(path));

export const ROOT = join(import.meta.dir, "..");
export const options = {
  skip: !CHROME && "Chrome is not installed",
  timeout: 30000,
};

let built = null;

// Builds the game once for all tests, and gives the folder it is in.
export const build = () =>
  (built ??= Bun.spawn(["bun", "run", "build"], {
    cwd: ROOT,
    stdout: "ignore",
    stderr: "ignore",
  }).exited.then((code) => {
    if (code) throw new Error(`the build failed with ${code}`);

    return join(ROOT, "dist");
  }));

// Serves the files of root, opens what open(url) gives, and ends both once use({ url, profile }) is done.
// answer(request, pathname) may answer a request itself.
export async function with_chrome({ root, answer, args, open }, use) {
  const profile = mkdtempSync(join(tmpdir(), "tennis-chrome-"));
  const server = Bun.serve({
    hostname: "localhost",
    port: 0,
    async fetch(request) {
      const { pathname } = new URL(request.url);
      const own = await answer?.(request, pathname);

      if (own) return own;
      if (pathname === "/favicon.ico") return new Response();
      const file = Bun.file(
        join(root, pathname === "/" ? "index.html" : pathname),
      );

      return (await file.exists())
        ? new Response(file)
        : new Response("Not found", { status: 404 });
    },
  });
  const chrome = Bun.spawn(
    [
      CHROME,
      "--headless=new",
      "--mute-audio",
      "--no-first-run",
      "--disable-background-networking",
      `--user-data-dir=${profile}`,
      ...args,
      open(server.url.href),
    ],
    { stdout: "ignore", stderr: "ignore" },
  );

  try {
    return await use({ url: server.url.href, profile });
  } finally {
    chrome.kill();
    await chrome.exited;
    server.stop(true);
    rmSync(profile, {
      recursive: true,
      force: true,
      maxRetries: 5,
      retryDelay: 100,
    });
  }
}
