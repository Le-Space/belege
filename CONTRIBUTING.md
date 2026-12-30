# Contributing to Belege

Thank you for wanting to help. This page says how to set up, run and test Belege, and how a change gets in. The rules every change follows – no real data, what must stay true for security, where shared code lives – are in [AGENTS.md](AGENTS.md); they hold for people and for AI agents. Please read it before your first change. How we treat each other: [CODE_OF_CONDUCT.md](CODE_OF_CONDUCT.md).

## No real data, anywhere

This repository is public, and Belege works with bank statements, receipts and mails. Nothing real goes into an issue, a pull request, a comment, a commit message, code, a test or a screenshot: no amounts, names, IBANs or their last digits, invoice numbers, mail texts or logs. Use made-up examples and describe the pattern, not the case. [What counts, with examples](AGENTS.md#never-put-real-data-into-the-repository-or-onto-github).

If something slipped through, say so at once, so it can be taken out.

## Security issues

Never in an issue or a pull request, not even as a hint. Report them privately: [SECURITY.md](SECURITY.md).

## Bugs and ideas

[Open an issue](https://github.com/Le-Space/belege/issues/new/choose); the form asks for what is needed. For a larger change, open one before you build, so nobody works for nothing. Good places to start are the issues marked [good first issue](https://github.com/Le-Space/belege/issues?q=is%3Aissue%20state%3Aopen%20label%3A%22good%20first%20issue%22) and [help wanted](https://github.com/Le-Space/belege/issues?q=is%3Aissue%20state%3Aopen%20label%3A%22help%20wanted%22), when there are any.

## Set up

You need Node.js 22 or newer and pnpm 10, in the version `package.json` names (`corepack enable` gives you that one).

```bash
pnpm install
pnpm --filter @belege/app exec playwright install chromium   # once, for the browser tests
```

What lives where:

- `app/` – the web app (SvelteKit, all data in the browser): [app/README.md](app/README.md)
- `bridge/` – the local service next to bank and mailbox: [bridge/README.md](bridge/README.md)
- `packages/` – building blocks shared with other tools, each running in a browser and in Node
- `schema/` – the crypto-ledger format: [schema/README.md](schema/README.md)
- `docs/` – how it works, for users and developers: [the list](README.md#docs)

## Run it

```bash
pnpm dev                  # the app on http://localhost:5173
pnpm demo -- --fake-llm   # a bridge with a made-up bank, mailbox and language model
```

The demo is the way to try the bridge while developing: everything in it is invented, its configuration is in a temporary folder, and Ctrl+C deletes it. It takes the port of your own bridge, so stop that first. Without `--fake-llm` it uses your local Ollama when it runs. Use a fresh browser profile and a new passkey. The app alone, without a bridge, has sample data too: "Look around first" on the start page.

`pnpm bridge` starts the real bridge, with your own accounts. You do not need it to contribute.

## Test it

| Command              | What it does                                                                           |
| -------------------- | -------------------------------------------------------------------------------------- |
| `pnpm lint`          | formatting everywhere, and ESLint for the app (German outside the catalogue fails)     |
| `pnpm check`         | types and Svelte                                                                       |
| `pnpm test:unit`     | the app's unit tests                                                                   |
| `pnpm test:bridge`   | the bridge's tests, against fakes only                                                 |
| `pnpm test:packages` | the packages' tests, in Node and in Chromium                                           |
| `pnpm test:skills`   | the Agent Skills under `skills/`                                                       |
| `pnpm test:e2e`      | the browser tests: they build the app and take long; run the ones you need (see below) |

One file at a time is usually enough while you work:

```bash
pnpm --filter @belege/app exec vitest --run src/lib/vat
pnpm --filter @belege/app exec playwright test csp.spec.js
node --test bridge/test/server.test.js
pnpm --filter @le-space/chains test
```

`pnpm --filter @belege/app format` and `pnpm --filter @belege/bridge format` put the formatting right. Many tests start real network nodes with time limits: when one times out on a busy computer, run its file alone before you look for a mistake.

A fix comes with a test that fails without it; a new behaviour with a test that shows it. Tests use made-up data and fakes, never a real service.

## Languages

- Issues, pull requests, commit messages and code comments are in English. An issue in German is fine if that is easier for you.
- The app speaks German and English. Every text a person reads is in `app/src/lib/i18n/de.js` and `en.js`, under the same key in both.
- Many pages under `docs/` exist twice, `name.md` and `name.de.md`. Change both. If you cannot write one of the languages, say so in the pull request.

## How a change gets in

1. Fork the repository and branch from the latest `main`. One pull request for one thing, always against `main`, never on top of another branch.
2. Stage files by path (`git add <path>`), never everything at once.
3. Commit messages say what changes, in the form the history uses: `fix(sync): …`, `feat(app): …`, `docs: …`.
4. Leave `CHANGELOG.md` and the version numbers alone; they are written for a release.
5. If you change what the app contacts, stores or promises, the consent screen and the docs change in the same pull request ([AGENTS.md](AGENTS.md#security-what-must-stay-true)).
6. Open the pull request and say what was wrong, what changes, and what you checked – and what you did not.

CI runs the tests your files can affect. A maintainer reviews and merges. A merge does not publish anything: belege.le-space.de changes only with a release ([docs/deploy.md](docs/deploy.md)).

Used an AI agent? Fine. Point it at [AGENTS.md](AGENTS.md), and read what it wrote before you send it: it is your pull request.

## Licence

The app, the bridge and the packages are under the [GNU AGPL, version 3 or later](LICENSE). What is meant to be copied into other tools is not:

- [`schema/`](schema/LICENSE), the [known contracts](packages/classify/known-contracts/LICENSE) in `packages/classify` and the [portal recipes](bridge/src/portals/recipes/LICENSE): MIT
- the texts of the [skills](skills/LICENSE.md): CC BY 4.0

Your contribution is under the licence of the folder it goes into. Send only what you may license that way.
