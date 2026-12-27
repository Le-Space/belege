# Ist das wirklich die veröffentlichte App?

[English](verify.md)

Belege läuft in deinem Browser, und dein Browser holt es von https://belege.le-space.de. Dass dort die App liegt, deren Code hier öffentlich steht, musst du uns nicht glauben. Du kannst es selbst prüfen, ohne Konto und ohne uns zu fragen.

Möglich macht das die **CID**: ein Fingerabdruck, berechnet aus allen Dateien der App. Ändert sich ein Zeichen in einer Datei, ist der Fingerabdruck ein anderer. GitHub schreibt die CID jeder Version auf ihre Release-Seite, und die Domain sagt, welche CID sie ausliefert.

Komm über die eingetippte Adresse des Repositorys oder eine Suchmaschine hierher, nicht nur über den Link in der App: Eine gefälschte App könnte auf eine gefälschte Seite verlinken.

## In einer Minute, ohne etwas zu installieren

1. Öffne das [neueste Release](https://github.com/Le-Space/belege/releases/latest). Unter **On IPFS** steht seine CID, ein langes Wort, das mit `bafy` beginnt.
2. Öffne, [worauf die Domain zeigt](https://dns.google/query?name=_dnslink.belege.le-space.de&type=TXT). Hinter `dnslink=/ipfs/` steht ebenfalls eine CID.
3. Sind beide gleich? Dann zeigt die Domain auf die Version, die GitHub veröffentlicht hat.

Kurz nach einem Release können sich die beiden einige Minuten lang unterscheiden.

## In fünf Minuten: die CID aus dem berechnen, was du bekommst

Die erste Prüfung glaubt, was die Domain über sich selbst sagt. Diese lädt die App herunter und berechnet den Fingerabdruck auf deinem Rechner. Du brauchst ein Terminal und [`ipfs`](https://docs.ipfs.tech/install/command-line/) (nach der Installation einmal `ipfs init` ausführen):

```bash
curl -o site.tar "https://belege.le-space.de/?format=tar"
mkdir site
tar -xf site.tar --strip-components=1 -C site
ipfs add -r -Q --only-hash --hidden --cid-version=1 --chunker=size-262144 site
```

Die letzte Zeile gibt eine CID aus. Sie muss die von der Release-Seite sein. Der Download ist etwa 14 MB groß; der Gateway braucht dafür ein bis zwei Minuten, und wenn er abbricht, starte ihn noch einmal. Hochgeladen wird nichts (`--only-hash`).

## Mit GitHubs Werkzeug: Ist die CID signiert?

Die CID auf der Release-Seite ist ein Text, und wer ins Repository schreiben darf, kann einen Text ändern. Deshalb ist die CID jedes Releases zusätzlich signiert: Der Workflow, der ein Release veröffentlicht, lässt GitHub für diesen Lauf eine Aussage signieren, „dieser Workflow hat diese CID veröffentlicht, aus dieser Version und diesem Commit“. Von Hand kann niemand eine solche Aussage schreiben, und sie steht in einem öffentlichen Protokoll, das nur wächst ([Sigstore](https://www.sigstore.dev)).

Du brauchst GitHubs Kommandozeilen-Werkzeug [`gh`](https://cli.github.com), angemeldet mit irgendeinem GitHub-Konto (`gh auth login`), und die CID: die von der Release-Seite, die der Domain oder die selbst berechnete. Setze sie an die Stelle von `bafy…`:

```bash
echo "bafy…" > cid.txt
gh attestation verify cid.txt --repo Le-Space/belege \
  --cert-identity https://github.com/Le-Space/belege/.github/workflows/deploy.yml@refs/heads/main \
  --predicate-type https://le-space.de/attestation/published-site/v1 \
  --format json --jq '.[].verificationResult.statement.predicate'
```

Ausgegeben wird, was signiert wurde: die Version, der Commit und die CID. Für eine CID, die kein Release veröffentlicht hat, lautet die Antwort `HTTP 404: Not Found`.

- Auf `--cert-identity` kommt es an. Jeder Workflow eines Repositorys kann eine Aussage signieren lassen; diese Zeile lässt nur einen Unterzeichner gelten, den Deploy-Workflow, wie er auf `main` steht, und der baut einen Release-Tag und sonst nichts ([deploy.md](deploy.md)).
- Signiert sind die Releases nach v0.80.0. Für ein früheres findet der Befehl nichts.
- GitHub listet die Aussagen des Repositorys unter [github.com/Le-Space/belege/attestations](https://github.com/Le-Space/belege/attestations).

## Für Entwickler: aus dem Code selbst bauen

Die Prüfungen oben zeigen, dass du bekommst, was GitHub veröffentlicht hat, und dass es unser Release-Workflow war, der es veröffentlicht hat. Dass er genau diesen Code veröffentlicht hat, zeigt die letzte: selbst bauen. Der Build ist reproduzierbar: Derselbe Code ergibt auf jedem Rechner dieselben Dateien und dieselbe CID. Mit git, Node 22 und pnpm, für den Tag des Releases:

```bash
git clone --branch vX.Y.Z https://github.com/Le-Space/belege.git && cd belege
pnpm install --frozen-lockfile
pnpm run build
ipfs add -r -Q --only-hash --hidden --cid-version=1 --chunker=size-262144 app/build
```

- Das geht mit Releases, deren `app/vite.config.js` ein `buildName()` hat. Frühere, bis v0.78.1, tragen die Uhrzeit ihres Builds und ergeben eine andere CID.
- Baue einen sauberen Klon: Mit nicht committeten Änderungen oder aus einem Archiv ohne git heißt der Build nach der Uhrzeit.
- `node scripts/check-reproducible-build.mjs app/build https://belege.le-space.de` vergleicht Datei für Datei, fragt jede so ab wie ein Browser und nennt, was abweicht.
- Die CI baut jede Änderung zweimal, in zwei Ordnern, und schlägt fehl, wenn eine Datei abweicht (`.github/workflows/unit.yml`).

## Was das zeigt und was nicht

| Es zeigt                                                                                                     | Es zeigt nicht                                                                                                                                                                                              |
| ------------------------------------------------------------------------------------------------------------ | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Was du heruntergeladen hast, ist die Version, die GitHub veröffentlichte                                     | Dass dein Browser dieselben Dateien bekam: Er fragt selbst an und vergleicht sie mit keiner CID. Ein Server, der eine bestimmte Person täuschen will, kann dem Browser andere Dateien geben als der Prüfung |
| Mit der Signatur: Unser Release-Workflow hat diese CID veröffentlicht, aus dem Commit, den die Aussage nennt | Dass dieser Commit guter Code ist: Eine Signatur sagt, woher eine Version kommt, nicht, was in ihr steckt. Und sie stützt sich auf GitHub, das den Workflow ausführt und für ihn bürgt                      |
| Mit eigenem Build: Diese Version ist dieser Code, ohne Zusätze                                               | Dass der Code fehlerfrei ist. Er ist öffentlich, andere können ihn lesen; siehe [wovor Belege schützt](threat-model.de.md)                                                                                  |
| Es gilt für den Moment deiner Prüfung                                                                        | Was die Domain morgen ausliefert. Eine neue Version wartet in Belege, bis du „Neu laden“ drückst, aber auch das ist Code von der Domain                                                                     |

Volle Gewissheit gibt heute keine Webseite, egal von wem: Der Browser müsste jede Datei mit einer öffentlichen Liste vergleichen, bevor er sie ausführt. Mozilla und Cloudflare arbeiten daran ([WAICT](https://hacks.mozilla.org/2026/05/trustworthy-javascript-for-the-open-web/)); bisher gibt es einen frühen Prototyp in einer Testversion von Firefox. Bis dahin schützt, dass jeder jederzeit nachprüfen kann und eine Fälschung so auffallen kann.

**Die CIDs unterscheiden sich, und nicht nur einige Minuten nach einem Release?** Entsperre deine Bücher nicht und sag uns Bescheid: [SECURITY.md](../SECURITY.md).
