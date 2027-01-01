// Serves the game to this computer only. `bun index.html` cannot: it answers assets/ requests with the page.
const server = Bun.serve({
  hostname: "localhost",
  port: 8080,
  async fetch(request) {
    const { pathname } = new URL(request.url); // left encoded, so it cannot climb out of this folder
    const file = Bun.file(
      import.meta.dir + (pathname === "/" ? "/index.html" : pathname),
    );

    // no-store: an edited file must show up on reload
    return (await file.exists())
      ? new Response(file, { headers: { "Cache-Control": "no-store" } })
      : new Response("Not found", { status: 404 });
  },
});

console.log(`Play at ${server.url}`);
