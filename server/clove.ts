import { accessSync, constants } from "node:fs";
import { homedir } from "node:os";
import { join, resolve } from "node:path";
import {
  execCommand,
  type PluginWorktreeCreateInput,
  type PluginWorktreeCreateResult,
  type PluginWorktreeRemoveRequest,
  type PluginWorktreeRemoveResult,
} from "@getpaseo/plugin/server";

interface CloveStatusJson {
  golden: unknown | null;
  backend: string | null;
}

interface CloveNewJson {
  name: string;
  path: string;
  branch?: string;
}

interface CloveListEntry {
  name: string;
  path: string;
}

function isExecutable(filePath: string): boolean {
  try {
    accessSync(filePath, constants.X_OK);
    return true;
  } catch {
    return false;
  }
}

function buildCloveEnv(): Record<string, string> {
  const home = homedir();
  const extraPaths = [
    join(home, ".local", "share", "mise", "shims"),
    join(home, ".local", "bin"),
  ];
  const currentPath = process.env.PATH ?? "";
  const parts = currentPath.split(":").filter(Boolean);
  for (const dir of extraPaths) {
    if (!parts.includes(dir)) {
      parts.unshift(dir);
    }
  }
  const env: Record<string, string> = {};
  for (const [k, v] of Object.entries(process.env)) {
    if (v !== undefined) env[k] = v;
  }
  env.PATH = parts.join(":");
  return env;
}

function resolveCloveBin(): string {
  if (process.env.PASEO_CLOVE_BIN) {
    return process.env.PASEO_CLOVE_BIN;
  }
  const home = homedir();
  const miseShim = join(home, ".local", "share", "mise", "shims", "clove");
  if (isExecutable(miseShim)) {
    return miseShim;
  }
  return "clove";
}

async function runClove(
  args: string[],
  signal: AbortSignal,
): Promise<{ stdout: string; stderr: string }> {
  const bin = resolveCloveBin();
  const result = await execCommand(bin, args, {
    signal,
    env: buildCloveEnv(),
  });
  return { stdout: result.stdout, stderr: result.stderr };
}

async function isCloveInitialized(repoRoot: string, signal: AbortSignal): Promise<boolean> {
  try {
    const { stdout } = await runClove(["status", "-C", repoRoot, "--json"], signal);
    const parsed = JSON.parse(stdout) as CloveStatusJson;
    return parsed.golden !== null && parsed.backend !== null;
  } catch (err) {
    console.error("[paseo-clove] clove status failed:", err);
    return false;
  }
}

export async function createWithClove(
  request: PluginWorktreeCreateInput,
  signal: AbortSignal,
): Promise<PluginWorktreeCreateResult | undefined> {
  if (request.kind !== "branch-off" && request.kind !== "checkout-branch") {
    return undefined;
  }

  const ready = await isCloveInitialized(request.repoRoot, signal);
  if (!ready) {
    return undefined;
  }

  const args = ["new", "-C", request.repoRoot, request.branch, "--no-fetch", "--no-cd", "--json"];

  if (request.kind === "branch-off") {
    const startPoint = request.startPoint ?? request.baseRef;
    if (startPoint) {
      args.push("--base", startPoint);
    }
  }

  if (request.slug) {
    args.push("--name", request.slug);
  }

  if (request.untrusted) {
    args.push("--no-setup");
  }

  const { stdout } = await runClove(args, signal);
  const created = JSON.parse(stdout) as CloveNewJson;

  if (!created.path) {
    throw new Error(`clove new did not return a path: ${stdout}`);
  }

  return { type: "created", path: created.path };
}

export async function removeWithClove(
  request: PluginWorktreeRemoveRequest,
  signal: AbortSignal,
): Promise<PluginWorktreeRemoveResult | undefined> {
  const repoDir = request.repoRoot ?? request.path;
  let clones: CloveListEntry[];
  try {
    const { stdout } = await runClove(["list", "-C", repoDir, "--fast", "--json"], signal);
    clones = JSON.parse(stdout) as CloveListEntry[];
  } catch {
    return undefined;
  }

  const targetPath = resolve(request.path);
  const match = clones.find((clone) => resolve(clone.path) === targetPath);
  if (!match) {
    return undefined;
  }

  const args = [
    "remove",
    "-C",
    repoDir,
    match.name,
    "--keep-branch",
    "--keep-forks",
    "--json",
  ];

  if (request.force) {
    args.push("--force");
  }

  if (request.untrusted || request.repoRoot === null) {
    args.push("--no-teardown");
  }

  await runClove(args, signal);
  return { type: "removed" };
}
