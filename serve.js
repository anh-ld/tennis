// Local only. `bun index.html` answers assets/ with the page.
const server = Bun.serve({
  hostname: "localhost",
  port: 8080,
  async fetch(request) {
    const { pathname } = new URL(request.url); // still encoded, so it cannot leave this folder
    const file = Bun.file(
      import.meta.dir + (pathname === "/" ? "/index.html" : pathname),
    );

    // no-store: show edits on reload
    return (await file.exists())
      ? new Response(file, { headers: { "Cache-Control": "no-store" } })
      : new Response("Not found", { status: 404 });
  },
});

console.log(`Play at ${server.url}`);
