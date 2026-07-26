# devlokalize-cli

Command-line tool to push and pull translations from [DevLokalize](https://www.devlokalize.com) — the same REST API the iOS and Android SDKs are built on. Requires the project owner to be on the **Business** plan.

## Install

```
npm install -g devlokalize-cli
```

Or run without installing:

```
npx devlokalize-cli --help
```

## Authenticate

Generate a token from **Account → API tokens** in the DevLokalize dashboard, then either pass it on every command or export it once:

```
export DEVLOKALIZE_TOKEN=dl_xxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxx
```

## Usage

```
devlokalize pull <project> <component> <language> [--out <file>] [--flat]
devlokalize push <project> <component> <language> --file <file>
devlokalize bundle <project> <language> [--out <file>]
```

### Pull a component's strings

```
devlokalize pull my-app homepage fr
```

Prints the full response — key, source text, translation, and review status for every string in the component.

Add `--flat` to get a plain `{"key": "translation"}` map instead, ready to hand-edit and push back:

```
devlokalize pull my-app homepage fr --flat --out fr.json
```

### Push translations

```
devlokalize push my-app homepage fr --file fr.json
```

`fr.json` must be a flat JSON object of `{"key": "translated text"}`. Keys that don't exist on the component, or whose value isn't a string, are reported as skipped rather than failing the whole request. Submissions from a reviewer/maintainer token are marked `APPROVED` immediately; everyone else's go to `NEEDS_REVIEW`.

### Pull an entire project bundle

```
devlokalize bundle my-app fr --out fr-bundle.json
```

Fetches every **approved** translation across every component in the project, for one language, in a single call — the same endpoint the mobile SDKs use. Unapproved or missing translations are omitted; treat a missing key as "fall back to your own bundled default."

## Options

| Flag | Description |
|---|---|
| `--token <token>` | API token (or set `DEVLOKALIZE_TOKEN`) |
| `--api-url <url>` | API base URL (or set `DEVLOKALIZE_API_URL`, defaults to `https://www.devlokalize.com`) |
| `--out <file>` | Write output to a file instead of stdout |
| `--file <file>` | Read input from a file (required for `push`) |
| `--flat` | `pull` only — write a flat `{"key": "translation"}` map |

## CI example

```yaml
- run: npx devlokalize-cli pull my-app homepage fr --flat --out src/locales/fr.json
  env:
    DEVLOKALIZE_TOKEN: ${{ secrets.DEVLOKALIZE_TOKEN }}
```

## Links

- [Full API reference](https://cooltech90.github.io/devlokalize-docs/api.html)
- [iOS SDK](https://github.com/cooltech90/devlokalize-ios)
- [Android SDK](https://github.com/cooltech90/devlokalize-android)

## License

MIT
