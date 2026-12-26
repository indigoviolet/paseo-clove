import type { PluginServerContext } from "@getpaseo/plugin/server";
import { createWithClove, removeWithClove } from "./server/clove.js";

export default function contribute(server: PluginServerContext) {
  return server.registerWorktreeManager({
    create: (request, { signal }) => createWithClove(request, signal),
    remove: (request, { signal }) => removeWithClove(request, signal),
  });
}
