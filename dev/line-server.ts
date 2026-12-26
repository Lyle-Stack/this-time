import {createServer} from "node:http";

import {personOf} from "./people.ts";

/** Answers like LINE's "verify ID token": the pretend token is just the short name of the person */
export const lineServer = (port: number) =>
  createServer(async (req, res) => {
    let body = "";
    for await (const part of req) body += part;
    const form = new URLSearchParams(body);
    const who = personOf(form.get("id_token"));
    const isDown = form.get("id_token") === "down";
    const isOk = req.url === "/oauth2/v2.1/verify" && who;
    res.writeHead(isDown ? 503 : isOk ? 200 : 400, {"content-type": "application/json"});
    res.end(JSON.stringify(isOk ? {iss: "https://access.line.me", aud: form.get("client_id"), ...who} : {error: "invalid_request", error_description: "IdToken expired."}));
  }).listen(port, "127.0.0.1");
