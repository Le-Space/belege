# Wogegen Belege schützt, und wogegen nicht

_English: [threat-model.md](threat-model.md)_

Belege hält die Bücher eines Unternehmens im Browser. Sie sind mit Schlüsseln versiegelt, die aus der Wurzel der Bücher kommen. Die Wurzel öffnet dein Passkey ([keys.de.md](keys.de.md)). Diese Seite sagt offen, gegen welche Risiken das hilft und gegen welche nicht. So kannst du entscheiden, wo und wie du Belege nutzt. Schwachstellen in Belege selbst meldest du bitte vertraulich ([SECURITY.md](../SECURITY.md)). Was dafür geprüft wurde, Bereich für Bereich und mit den Tests, die es so halten, steht in [security-audit.de.md](security-audit.de.md).

## Wogegen Belege schützt

- **Gegen alle, die die Daten speichern oder weiterreichen.** Das sind Aleph Cloud, Relays, IPFS-Knoten und eigene Geräte unterwegs. Sie bekommen nur versiegelte Datensätze, versiegelte Log-Einträge und versiegelte Backups, nie die Schlüssel ([backup.de.md](backup.de.md), [device-proof.de.md](device-proof.de.md)).
- **Gegen eine Kopie des Browserprofils oder der Festplatte.** Kein Schlüssel wird gespeichert. Ohne einen Passkey der Bücher oder ihre Wiederherstellungswörter bleibt versiegelt, was gespeichert ist.
- **Gegen fremde Geräte.** Die Bücher bekommt nur ein Gerät, das den Schlüssel der Bücher nachweist. Und auch dann nur, wenn die Bücher es kennen oder jemand es zulässt.
- **Gegen Text, der Code werden will.** Eine Mail, ein PDF, ein Dateiname, ein Verwendungszweck oder ein gescannter Code wird immer nur als Text gezeigt. Keine Komponente gibt rohes HTML aus, und jede Seite trägt eine Content-Security-Policy: Es läuft kein Skript außer den eigenen Dateien der App, also kein Inline-Skript, kein `eval` und nichts von einem anderen Host. Dazu kommen: keine Plugin-Inhalte, kein Formular, das irgendwohin gesendet wird, und nur ein Frame (die Bezahlseite von Le Space Credits). Außerdem verlangt die Policy Trusted Types: Die Stellen, an denen Text zu Markup oder Skript werden könnte – `innerHTML`, Text oder URL eines Skripts, ein Event-Handler, der XML-Parser –, nehmen nur Werte aus den eigenen, benannten Policies der App an. Erreicht ein String eine dieser Stellen, verweigert ihn der Browser selbst, im Code der App wie in dem einer Bibliothek. Tests halten das alles fest (`no-raw-html.spec.js`, `e2e/csp.spec.js`).
- **Gegenüber dem Sprachmodell.** Text für ein gehostetes Modell wird vorher geschwärzt. Ein Modell in einer attestierten Enklave liest ihn nur dort ([ai.de.md](ai.de.md)).
- **Gegen eine gestohlene Bridge, was die Bücher angeht.** Die Bridge hält die Zugänge zu Bank, Postfach und Sprachmodell, aber nicht die Schlüssel der Bücher. Ist sie per Einladung gekoppelt, hält sie einen eigenen Schlüssel. Er zeigt deinen Geräten, dass sie deine Bridge ist, und öffnet keine Bücher und kein Gerät. „Kopplung lösen“ macht ihn wertlos ([keys.de.md](keys.de.md#was-die-bridge-hält-und-warum)).

## Wogegen Belege nicht schützen kann

- **Ein Gerät oder ein Browser, die nicht in deiner Hand sind.** Das können Schadsoftware sein, jemand am entsperrten Gerät oder eine **Browser-Erweiterung**, die auf der Website laufen darf. Sie sehen, was die Seite sieht: die offenen Bücher und die Antwort des Passkeys beim Entsperren, und damit die Schlüssel. Das gilt für jede Web-Anwendung, auch fürs Onlinebanking. Die Schlüssel lassen sich danach nur mit [neuen Schlüsseln für die Bücher](keys.de.md#neue-schlüssel-für-die-bücher) wechseln. Darum ist es besser, das zu vermeiden, als es hinterher zu reparieren.
- **Eine veränderte Version der App.** Die App kommt von belege.le-space.de. Ein Build, der unterwegs verändert wurde, könnte dasselbe wie eine Erweiterung. Jedes Release nennt auf seiner Release-Seite seine IPFS-CID. So lässt sich ein ausgelieferter Build mit dem veröffentlichten vergleichen. Der Build ist reproduzierbar: Jeder kann ein Release aus dem öffentlichen Code selbst bauen und erhält dieselbe CID ([verify.de.md](verify.de.md)). Der Browser prüft das nicht: Er führt aus, was die Domain ihm liefert. Dasselbe gilt für die Rechnungs-App unter rechnung.le-space.de: Sie darf die Passkeys von Belege nutzen, und ein veränderter Build von ihr könnte, sobald du einen bestätigst, nach dem Geheimnis der Bücher fragen ([keys.de.md](keys.de.md#ein-passkey-für-belege-und-die-rechnungs-app)).
- **Einbettung in einen Frame, und wohin die Seite sich verbinden darf.** Die Policy steht als `<meta>`-Tag in der Seite, weil die App über IPFS-Gateways ausgeliefert wird, deren Header nicht in unserer Hand liegen. Eine Meta-Policy kann nicht verbieten, dass eine andere Website die App in einem Frame zeigt. Nutze die App deshalb nur unter belege.le-space.de oder über ein Subdomain-Gateway ([deploy.md](deploy.md)). Die Policy zählt auch nicht die Hosts auf, mit denen die Seite sprechen darf: Relays sind wählbar, die Knoten von Aleph und der Name einer gehosteten Bridge stehen erst zur Laufzeit fest. Erlaubt ist deshalb jeder Host über TLS, dazu dieser Rechner für die Bridge. Die Policy hält fremden Code draußen. Sie hindert den eigenen Code der App nicht daran, sich irgendwohin zu verbinden.
- **Ein Mitglied, das kopiert, was es lesen durfte.** Ein Mitglied der Bücher, zum Beispiel die Buchhaltung, hat die Schlüssel zum Lesen ([keys.de.md](keys.de.md#mitglieder)). Was es gelesen oder kopiert hat, lässt sich nicht zurückholen. Nimmst du es heraus ([#614](https://github.com/Le-Space/belege/issues/614)), passiert Folgendes:
  - Sein Schreiben endet sofort.
  - Seine Geräte, auch ein neues, kommen nur herein, wenn du sie hereinlässt.
  - Was danach in die Bücher kommt, könnte es trotzdem lesen, falls es auf anderem Weg daran kommt. Das endet erst mit neuen Schlüsseln für die Bücher (_Einstellungen → Schlüssel_, [keys.de.md](keys.de.md#neue-schlüssel-für-die-bücher)).

  Lass deshalb nur Menschen herein, denen du auch den Ordner mit den Belegen geben würdest.

- **Änderungen durch den Inhaber.** Belege sperrt keinen Monat, und die Zeiten kommen von der Uhr des Geräts. Was das für die Buchführung heißt, steht in [gobd.de.md](gobd.de.md).
- **Der Verlust aller Passkeys.** Leg unter _Einstellungen → Schlüssel_ einen zweiten Passkey an, oder schreib dir dort die Wiederherstellungswörter auf Papier auf ([keys.de.md](keys.de.md)).

## Was du tun kannst

- **Ein Browserprofil nur für Belege, ohne Erweiterungen.** Das ist der einfachste und wirksamste Schritt. Alternativ lässt du im bestehenden Profil keine Erweiterung auf belege.le-space.de zu. In Chrome geht das unter Details der Erweiterung → „Websitezugriff“, in Safari unter Einstellungen → Erweiterungen, pro Website.
- **Auf Android** führt Chrome keine Erweiterungen aus. Installierst du Belege dort als App, ist es ihnen nicht ausgesetzt.
- **System und Browser aktuell halten** und das Gerät sperren, wenn du es verlässt.
- **Eine Desktop-App** ohne Browser-Erweiterungen ist als Alternative zur Web-App geplant. Einen Termin gibt es noch nicht.
