# The database with this app's tables, settings and server code in it. `bun run push` builds it for the server, `bun dev` for this computer.
# What it makes runs on every processor, so it is made on the one that is here
FROM --platform=$BUILDPLATFORM oven/bun:1.4.4 AS build
WORKDIR /app/server
COPY server/package.json server/bun.lock ./
RUN bun install --frozen-lockfile
COPY config.ts days.ts rules.ts site.ts ../
COPY worker/ticket.ts ../worker/
COPY server/vite.config.ts ./
COPY server/src src
RUN bun run build
COPY server/config.textproto ./
RUN bun -e 'const {SITE} = await import("../site.ts"); await Bun.write("dist/config.textproto", (await Bun.file("config.textproto").text()).replaceAll("$SITE", SITE))'

FROM trailbase/trailbase:0.38.0
COPY --from=build /app/server/dist/server.wasm /app/own/
COPY --from=build /app/server/dist/config.textproto /app/own/
COPY --from=rclone/rclone:1.76.1 /usr/local/bin/rclone /usr/local/bin/
COPY server/*.sh /app/own/
COPY server/migrations /app/own/migrations
CMD ["sh", "/app/own/start.sh"]
