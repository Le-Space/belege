# Is this really the published app?

[Deutsch](verify.de.md)

Belege runs in your browser, and your browser gets it from https://belege.le-space.de. You need not take our word for it that this is the app whose code is public here. You can check it yourself, without an account and without asking us.

It works because of the **CID**: a fingerprint computed from all files of the app. Change one character in one file, and the fingerprint is another one. GitHub writes the CID of every version onto its release page, and the domain says which CID it serves.

Come here by typing the address of the repository or through a search engine, not only through the link in the app: a forged app could link to a forged page.

## In one minute, with nothing to install

1. Open the [newest release](https://github.com/Le-Space/belege/releases/latest). Under **On IPFS** stands its CID, a long word that begins with `bafy`.
2. Open [what the domain points at](https://dns.google/query?name=_dnslink.belege.le-space.de&type=TXT). Behind `dnslink=/ipfs/` stands a CID as well.
3. Are both the same? Then the domain points at the version GitHub published.

Right after a release the two can differ for some minutes.

## In five minutes: compute the CID from what you are served

The first check believes what the domain says about itself. This one downloads the app and computes the fingerprint on your computer. You need a terminal and [`ipfs`](https://docs.ipfs.tech/install/command-line/) (after installing it, run `ipfs init` once):

```bash
curl -o site.tar "https://belege.le-space.de/?format=tar"
mkdir site
tar -xf site.tar --strip-components=1 -C site
ipfs add -r -Q --only-hash --hidden --cid-version=1 --chunker=size-262144 site
```

The last line prints a CID. It must be the one on the release page. The download is about 14 MB; the gateway can take a minute or two, and if it breaks off, start it again. Nothing is uploaded (`--only-hash`).

## With GitHub's tool: is the CID signed?

The CID on the release page is a text, and whoever may write to the repository can change a text. So the CID of each release is signed as well: the workflow that publishes a release has GitHub sign a statement for that run, "this workflow published this CID, from this version and this commit". Nobody can write such a statement by hand, and it is entered in a public log that only grows ([Sigstore](https://www.sigstore.dev)).

You need GitHub's command-line tool [`gh`](https://cli.github.com), logged in to any GitHub account (`gh auth login`), and the CID: the one on the release page, the one the domain names, or the one you computed. Put it in the place of `bafy…`:

```bash
echo "bafy…" > cid.txt
gh attestation verify cid.txt --repo Le-Space/belege \
  --cert-identity https://github.com/Le-Space/belege/.github/workflows/deploy.yml@refs/heads/main \
  --predicate-type https://le-space.de/attestation/published-site/v1 \
  --format json --jq '.[].verificationResult.statement.predicate'
```

It prints what was signed: the version, the commit and the CID. For a CID that no release published, the answer is `HTTP 404: Not Found`.

- `--cert-identity` is the line that counts. Any workflow of a repository can have a statement signed; this line accepts one signer only, the deploy workflow as it stands on `main`, which builds a release tag and nothing else ([deploy.md](deploy.md)).
- Releases after v0.80.0 are signed. For an earlier one the command finds nothing.
- GitHub lists the repository's statements at [github.com/Le-Space/belege/attestations](https://github.com/Le-Space/belege/attestations).

## For developers: build it from the code

The checks above show that you are served what GitHub published, and that it was our release workflow that published it. That it published this code and nothing else shows the last one: build it yourself. The build is reproducible, so the same code gives the same files on every computer, and the same CID. With git, Node 22 and pnpm, for the tag of the release:

```bash
git clone --branch vX.Y.Z https://github.com/Le-Space/belege.git && cd belege
pnpm install --frozen-lockfile
pnpm run build
ipfs add -r -Q --only-hash --hidden --cid-version=1 --chunker=size-262144 app/build
```

- This works for releases whose `app/vite.config.js` has `buildName()`. Earlier ones, up to v0.78.1, carry the time of their build and give another CID.
- Build a clean clone: with uncommitted changes, or from an archive without git, the build is named after the clock.
- `node scripts/check-reproducible-build.mjs app/build https://belege.le-space.de` compares file by file, asks for each file as a browser does, and names what differs.
- CI builds every change twice, in two folders, and fails when a file differs (`.github/workflows/unit.yml`).

## What this shows, and what it does not

| It shows                                                                                         | It does not show                                                                                                                                                                          |
| ------------------------------------------------------------------------------------------------ | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| What you downloaded is the version GitHub published                                              | That your browser got the same files: it asks for itself, and does not compare them with a CID. A server that wants to deceive one person can give the browser other files than the check |
| With the signature: our release workflow published this CID, from the commit the statement names | That this commit is good code: a signature says where a version comes from, not what is in it. And it rests on GitHub, which runs the workflow and vouches for it                         |
| With your own build: that version is this code, nothing added                                    | That the code is free of mistakes. It is public, so others can read it; see [what Belege protects against](threat-model.md)                                                               |
| It holds for the moment you check                                                                | What the domain serves tomorrow. A new version waits in Belege until you press “Reload”, but that too is code from the domain                                                             |

No web page can give full certainty today, whoever offers it: the browser would have to compare every file with a public list before it runs it. Mozilla and Cloudflare work on that ([WAICT](https://hacks.mozilla.org/2026/05/trustworthy-javascript-for-the-open-web/)); so far there is an early prototype in a test version of Firefox. Until then the protection is that anybody can check at any time, so that a forgery can be found out.

**The CIDs differ, and not only for a few minutes after a release?** Do not unlock your books, and tell us: [SECURITY.md](../SECURITY.md).
