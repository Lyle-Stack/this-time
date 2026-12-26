import {$} from "bun";

// Builds the database's image here and sends it to a registry, so that the server only has to fetch it
const {IMAGE} = process.env;
if (!IMAGE) throw new Error("Write IMAGE=<registry>/<path>/this-time into .env.image first, see docs/DEPLOY.md");
if ((await $`git status --porcelain`.text()).trim()) throw new Error("Commit first: the image is named after the commit");

const name = `${IMAGE}:${(await $`git rev-parse --short=12 HEAD`.text()).trim()}`;
await $`docker buildx build --platform linux/amd64,linux/arm64 -f server/Dockerfile -t ${name} --push .`;
console.log(`\nFor the image line in Coolify:\n${name}`);
