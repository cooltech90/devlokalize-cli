#!/usr/bin/env node

import { readFile, writeFile } from "node:fs/promises";
import { createRequire } from "node:module";

const require = createRequire(import.meta.url);
const pkg = require("../package.json");

const DEFAULT_API_URL = "https://www.devlokalize.com";

function usage() {
  console.log(`devlokalize v${pkg.version} — push and pull translations from the command line

Usage:
  devlokalize pull <project> <component> <language> [--out <file>] [--flat]
  devlokalize push <project> <component> <language> --file <file>
  devlokalize bundle <project> <language> [--out <file>]

Options:
  --token <token>     API token (or set DEVLOKALIZE_TOKEN)
  --api-url <url>     API base URL (or set DEVLOKALIZE_API_URL, default ${DEFAULT_API_URL})
  --out <file>        Write output to a file instead of stdout
  --file <file>       Read input from a file (required for push)
  --flat              pull only: write a flat {"key": "translation"} map instead of the full response
  -h, --help          Show this help
  -v, --version       Show the CLI version

Environment:
  DEVLOKALIZE_TOKEN    API token, generated from Account -> API tokens
  DEVLOKALIZE_API_URL  API base URL (defaults to ${DEFAULT_API_URL})

Examples:
  devlokalize pull my-app homepage fr --flat --out fr.json
  devlokalize push my-app homepage fr --file fr.json
  devlokalize bundle my-app fr --out fr-bundle.json

Docs: https://cooltech90.github.io/devlokalize-docs/`);
}

function parseArgs(argv) {
  const args = { _: [], flags: {} };
  for (let i = 0; i < argv.length; i++) {
    const arg = argv[i];
    if (arg === "--flat") {
      args.flags.flat = true;
    } else if (arg === "-h" || arg === "--help") {
      args.flags.help = true;
    } else if (arg === "-v" || arg === "--version") {
      args.flags.version = true;
    } else if (arg.startsWith("--")) {
      const eq = arg.indexOf("=");
      if (eq !== -1) {
        args.flags[arg.slice(2, eq)] = arg.slice(eq + 1);
        continue;
      }
      const key = arg.slice(2);
      const value = argv[i + 1];
      if (value === undefined || value.startsWith("--")) {
        throw new CliError(`Missing value for --${key}`);
      }
      args.flags[key] = value;
      i++;
    } else {
      args._.push(arg);
    }
  }
  return args;
}

class CliError extends Error {}

function requireOption(args, name, envVar) {
  const value = args.flags[name] ?? process.env[envVar];
  if (!value) {
    throw new CliError(`Missing required option --${name} (or set ${envVar})`);
  }
  return value;
}

async function apiRequest(apiUrl, token, path, init = {}) {
  const res = await fetch(new URL(path, apiUrl), {
    ...init,
    headers: {
      Authorization: `Bearer ${token}`,
      ...(init.body ? { "Content-Type": "application/json" } : {}),
      ...init.headers,
    },
  });

  if (res.status === 429) {
    const retryAfter = res.headers.get("Retry-After");
    throw new CliError(
      `Rate limit exceeded.${retryAfter ? ` Retry after ${retryAfter}s.` : ""}`
    );
  }

  const body = await res.json().catch(() => null);
  if (!res.ok) {
    throw new CliError(body?.error ?? `Request failed with status ${res.status}`);
  }
  return body;
}

async function writeOutput(args, data) {
  const json = JSON.stringify(data, null, 2);
  if (args.flags.out) {
    await writeFile(args.flags.out, json + "\n", "utf8");
    console.log(`Wrote ${args.flags.out}`);
  } else {
    console.log(json);
  }
}

async function cmdPull(args) {
  const [project, component, language] = args._.slice(1);
  if (!project || !component || !language) {
    throw new CliError("Usage: devlokalize pull <project> <component> <language> [--out <file>] [--flat]");
  }
  const apiUrl = args.flags["api-url"] ?? process.env.DEVLOKALIZE_API_URL ?? DEFAULT_API_URL;
  const token = requireOption(args, "token", "DEVLOKALIZE_TOKEN");

  const result = await apiRequest(
    apiUrl,
    token,
    `/api/v1/projects/${encodeURIComponent(project)}/${encodeURIComponent(component)}/${encodeURIComponent(language)}`
  );

  if (args.flags.flat) {
    const flat = {};
    for (const s of result.strings) flat[s.key] = s.translation;
    await writeOutput(args, flat);
  } else {
    await writeOutput(args, result);
  }
}

async function cmdPush(args) {
  const [project, component, language] = args._.slice(1);
  if (!project || !component || !language) {
    throw new CliError("Usage: devlokalize push <project> <component> <language> --file <file>");
  }
  const apiUrl = args.flags["api-url"] ?? process.env.DEVLOKALIZE_API_URL ?? DEFAULT_API_URL;
  const token = requireOption(args, "token", "DEVLOKALIZE_TOKEN");
  const file = requireOption(args, "file", "__DEVLOKALIZE_PUSH_FILE_UNUSED__");

  let translations;
  try {
    translations = JSON.parse(await readFile(file, "utf8"));
  } catch (err) {
    throw new CliError(`Couldn't read/parse ${file}: ${err.message}`);
  }
  if (typeof translations !== "object" || translations === null || Array.isArray(translations)) {
    throw new CliError(`${file} must contain a flat JSON object of {"key": "translation"}.`);
  }

  const result = await apiRequest(
    apiUrl,
    token,
    `/api/v1/projects/${encodeURIComponent(project)}/${encodeURIComponent(component)}/${encodeURIComponent(language)}`,
    { method: "POST", body: JSON.stringify({ translations }) }
  );

  console.log(`Updated ${result.updated.length} string(s).`);
  if (result.skipped.length > 0) {
    console.log(`Skipped ${result.skipped.length}: ${result.skipped.join(", ")}`);
  }
}

async function cmdBundle(args) {
  const [project, language] = args._.slice(1);
  if (!project || !language) {
    throw new CliError("Usage: devlokalize bundle <project> <language> [--out <file>]");
  }
  const apiUrl = args.flags["api-url"] ?? process.env.DEVLOKALIZE_API_URL ?? DEFAULT_API_URL;
  const token = requireOption(args, "token", "DEVLOKALIZE_TOKEN");

  const result = await apiRequest(
    apiUrl,
    token,
    `/api/v1/projects/${encodeURIComponent(project)}/bundle/${encodeURIComponent(language)}`
  );
  await writeOutput(args, result);
}

async function main() {
  const args = parseArgs(process.argv.slice(2));

  if (args.flags.version) {
    console.log(pkg.version);
    return;
  }
  if (args.flags.help || args._.length === 0) {
    usage();
    return;
  }

  const command = args._[0];
  if (command === "pull") return cmdPull(args);
  if (command === "push") return cmdPush(args);
  if (command === "bundle") return cmdBundle(args);

  throw new CliError(`Unknown command: ${command}\n\nRun "devlokalize --help" for usage.`);
}

main().catch((err) => {
  if (err instanceof CliError) {
    console.error(`Error: ${err.message}`);
    process.exit(1);
  }
  console.error(err);
  process.exit(1);
});
