import {defineConfig} from "trailbase-wasm";
import {JobHandler} from "trailbase-wasm/job";

import {inOne} from "./db.ts";
import {events, tidyEvents} from "./events.ts";
import {groups, lookAtOwners, tidyApplications} from "./groups.ts";
import {hosting} from "./hosting.ts";
import {members, tidyRequests} from "./members.ts";
import {signups} from "./signups.ts";

export const {initEndpoint, incomingHandler, sqliteFunctionEndpoint} = defineConfig({
  httpHandlers: [...groups, ...members, ...events, ...signups, ...hosting],
  jobHandlers: [JobHandler.hourly("tidy", () => void inOne((db) => {
    lookAtOwners(db);
    tidyApplications(db);
    tidyRequests(db);
    tidyEvents(db);
  }))],
});
