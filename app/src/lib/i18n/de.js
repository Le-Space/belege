// Every string the interface shows, in German. An English catalogue follows
// this shape key for key; see ./index.js.
//
// Plain text only: components render these with `{...}`, never `{@html}`, so a
// sentence here cannot carry markup. Where a sentence needs a link or a code
// span, it is split around it (`…Before`, `…After`).
export default {
	app: {
		name: 'Le Space Belege',
		// The name in two parts, so a phone can set it on two lines.
		maker: 'Le Space',
		product: 'Belege',
		tagline: 'Zahlungen und Belege, nur auf diesem Gerät'
	},
	// A part of the app that did not arrive (lib/import-retry.js): after
	// a few tries on a bad connection, or when a new version replaced it.
	chunk: {
		offline:
			'Ein Teil der App kam auch nach mehreren Versuchen nicht an. Prüfe die Verbindung und lade dann die Seite neu – vorher lädt der Browser ihn nicht noch einmal.',
		replaced:
			'Belege wurde inzwischen aktualisiert, und ein Teil der alten Version ist nicht mehr da. Lade die Seite neu.'
	},
	nav: {
		label: 'Hauptnavigation',
		home: 'Home',
		zahlungen: 'Zahlungen',
		belege: 'Belege',
		reisen: 'Reisen',
		reisenOpen: 'Offen auf Reisen: {count} (Vorschläge und Rückfragen)',
		export: 'Export',
		integrationen: 'Integrationen'
	},
	header: {
		memberBooks: 'Bücher von „{books}“ – du arbeitest als Mitglied',
		readerBooks: 'Bücher von „{books}“ – du liest mit',
		did: 'Deine DID (der öffentliche Schlüssel deines Passkeys)',
		localOnly: 'Nur dieses Gerät',
		verlauf: 'Verlauf: was die App getan hat und was du entschieden hast',
		localOnlyTitle: 'Netzwerk aus: kein Peer-to-Peer, kein Relay, kein Server. Mehr dazu …',
		keepScreen: {
			label: 'Bildschirm wach halten',
			on: 'Bildschirm bleibt wach',
			auto: 'Bildschirm wach (läuft gerade)',
			suggest: 'Sync läuft – Bildschirm wach halten?',
			title:
				'Hält den Bildschirm an, solange Belege im Vordergrund ist – damit Backup und Sync mit deinen Geräten nicht abbrechen, weil das Telefon dunkel wird. Wechselst du die App oder sperrst das Telefon selbst, hält der Browser Belege trotzdem an. Gilt bis zum Ausschalten, Sperren der Bücher oder Schließen der App.',
			autoTitle:
				'Ein Backup, eine Wiederherstellung oder ein Umzug der Bücher läuft: Belege hält den Bildschirm dafür selbst wach. Eingeschaltet bleibt er auch danach wach.',
			refused:
				'Der Browser lässt den Bildschirm gerade nicht wach halten (etwa im Stromsparmodus).',
			saidOn:
				'Der Bildschirm bleibt an, solange Belege im Vordergrund ist. Wechselst du die App oder sperrst das Telefon, hält es Belege trotzdem an.'
		},
		network: {
			both: 'Im Netz: Geräte + Rechnungs-App',
			only: { devices: 'Im Netz: eigene Geräte', 'invoice-app': 'Im Netz: Rechnungs-App' },
			title: 'Netzwerk an – über ein Le-Space-Relay (TLS-WebSocket), Ende zu Ende verschlüsselt:',
			titleBy: {
				public:
					'Netzwerk an – eigene Geräte über ein Le-Space-Relay (TLS-WebSocket), Ende zu Ende verschlüsselt:',
				qr: 'Netzwerk an – eigene Geräte direkt per WebRTC, ohne Relay (per QR-Code verbunden), Ende zu Ende verschlüsselt:',
				lan: 'Netzwerk an – eigene Geräte über das Relay deiner Bridge, nur im eigenen Netz, Ende zu Ende verschlüsselt:',
				both: 'Netzwerk an – neue Geräte per QR oder über das Relay deiner Bridge, bekannte auch über die Le-Space-Relays, Ende zu Ende verschlüsselt:'
			},
			qr: 'Gerät per QR verbinden',
			qrLink: {
				title: 'Ein Gerät lädt dich per QR ein',
				answering: 'Die Einladung kam per Link; die Antwort steht gleich hier.',
				devicesOff: 'Dafür müssen eigene Geräte eingeschaltet sein.',
				devicesOn: 'Eigene Geräte einschalten',
				otherMode:
					'Dafür muss dieses Gerät per QR verbinden („Ohne Relay, per QR“). Die Umstellung gilt nach einem Neuladen; die Einladung bleibt zehn Minuten.',
				switch: 'Auf „Ohne Relay, per QR“ umstellen und neu laden',
				reload: 'Neu laden',
				dismiss: 'Verwerfen',
				ios: 'Auf dem iPhone hält die Belege-App vom Home-Bildschirm ihre Bücher getrennt von Safari: Hier in Safari sind sie nicht. Öffne lieber die App und scanne dort mit „QR-Code scannen“. Verbindest du hier, synchronisiert Safari als eigenes Gerät.'
			},
			proof: {
				self: 'Dieses Gerät: {peerId}',
				relay: '  am Relay erreichbar: {addr}',
				device: '{label}: {peerId}',
				direct: '  direkt: {addr} – {rtt} ms',
				relayed: '  über das Relay: {addr} – {rtt} ms',
				dataIn: 'Letzte Daten: von {device}, {book}, um {time}',
				dataOut: 'Letzte Daten: hier geschrieben, an die Geräte, {book}, um {time}',
				dataOutWaiting:
					'Letzte Daten: hier geschrieben, {book}, um {time} – geht beim nächsten Verbinden hinaus',
				pulse: 'Letzte Ping-Antwort: {label}, {rtt} ms, um {time}',
				pulseGone:
					'Letzte Ping-Antwort: {label}, {rtt} ms, um {time} – seitdem nicht mehr verbunden'
			},
			part: {
				devices: {
					connecting: '• Eigene Geräte: verbindet …',
					online: '• Eigene Geräte: im Netz, kein Gerät verbunden',
					connected: '• Eigene Geräte: {count} verbunden',
					failed: '• Eigene Geräte: Fehler – {error}'
				},
				'invoice-app': {
					connecting: '• Rechnungs-App: verbindet …',
					online: '• Rechnungs-App: im Netz, nicht gekoppelt',
					connected: '• Rechnungs-App: gekoppelt',
					failed: '• Rechnungs-App: Fehler – {error}'
				}
			},
			more: 'Was dabei wer sieht …',
			menu: 'Netzwerk',
			paused: 'Netzwerk pausiert',
			pausedTitle:
				'Netzwerk pausiert: keine Verbindung, auch nicht beim nächsten Entsperren – bis du fortsetzt.',
			pausedShort: 'pausiert',
			pause: 'Alles pausieren',
			resume: 'Fortsetzen',
			locked: 'Nach dem Entsperren kannst du hier Verbindungen ein- und ausschalten.',
			devices: 'Eigene Geräte',
			app: 'Rechnungs-App',
			off: 'aus',
			switchOff: 'Aus',
			switchOn: 'Ein',
			switchOnFirst: 'Einschalten …',
			onAtNextUnlock: 'ein – ab dem nächsten Entsperren',
			setUp: 'Einrichten …',
			reloadNeeded:
				'Geräte gehen beim nächsten Entsperren online – der Knoten war beim Entsperren offline.',
			reload: 'Jetzt neu laden und entsperren',
			mode: 'Wo sich Geräte treffen',
			modes: {
				public: 'Öffentlich (Le-Space-Relays)',
				qr: 'Ohne Relay, per QR',
				lan: 'Nur im eigenen Netz (Relay in deiner Bridge)',
				both: 'Beides: neue Geräte nur im eigenen Netz oder per QR, danach überall'
			},
			light: {
				public: {
					up: 'verbunden mit einem Le-Space-Relay',
					down: 'kein Le-Space-Relay erreichbar'
				},
				lan: {
					up: 'verbunden mit dem Relay deiner Bridge',
					down: 'Relay deiner Bridge nicht erreichbar'
				},
				tried: 'Versucht: {relays}'
			},
			modeHints: {
				public: 'Überall; der Relay sieht IP-Adressen und Zeitpunkte, nie den Inhalt.',
				qr: 'Kein Relay, kein Server: beide Geräte im selben Netz, und nach jedem Neuladen einmal Codes tauschen.',
				lan: 'Geräte treffen sich am Relay deiner Bridge, nur im selben Netz; kein öffentlicher Relay, kein STUN.',
				both: 'Ein Gerät, das die Bücher noch nicht kennen, kommt nur per QR oder über den Relay deiner Bridge herein; bekannte Geräte auch über die öffentlichen Relays.'
			},
			lanUnavailable:
				'Erst auf dem Rechner mit der Bridge `pnpm setup:relay` ausführen, die Bridge neu starten und hier koppeln.',
			modePending: 'Gilt für alle Geräte dieser Bücher, hier ab dem nächsten Entsperren.'
		},
		localFirst: 'Le Space Belege: die Produktseite zu dieser App'
	},
	assets: {
		// Where a rate entered by hand comes from (assets/rate-origin.js).
		origin: {
			from: {
				exchange: 'Börse',
				service: 'Kursdienst',
				contract: 'Vertrag oder frühere Buchhaltung',
				trade: 'Handel',
				other: 'Andere'
			},
			kind: {
				moment: 'zum Zeitpunkt der Zahlung',
				open: 'Tagesbeginn',
				average: 'Tagesdurchschnitt',
				close: 'Tagesschluss'
			}
		},
		// How a rate's source is named in the app (assets/valuation.js).
		sources: {
			coingecko: 'CoinGecko',
			kraken: 'Kraken',
			ecb: 'EZB-Referenzkurs',
			cbr: 'Referenzkurs der Bank of Russia',
			nbk: 'Referenzkurs der Nationalbank Kasachstans',
			'cbr-cross': 'Kreuzkurs über RUB (Bank of Russia)',
			trade: 'Preis des Handels',
			dex: 'DEX-Pool',
			migration: 'Wert der verbrannten alten Token',
			swap: 'aus dem Tausch abgeleitet (kein Marktkurs)',
			manual: 'von Hand eingetragen'
		},
		valuationLine: '{rate} EUR je {asset} · {source}{when}',
		// A market rate at the booking's own moment, and the day's rate.
		valuationLineTime: '{rate} EUR je {asset} · Kurs um {time} UTC, {date} ({source}{detail})',
		valuationLineDay: '{rate} EUR je {asset} · Tageskurs (Eröffnung) · {source}, {date}',
		valuationTrade: ', Handel {id}',
		valuationLineDayVwap: '{rate} EUR je {asset} · Tageskurs (Durchschnitt) · {source}, {date}',
		valuationQuarter: ', 15-Minuten-Kerze',
		valuationVia: ', umgerechnet mit dem EZB-Referenzkurs vom {day}',
		valuationAsked: '; Zahlung um {time} UTC'
	},
	// Storage and factory reset (issue #212).
	storage: {
		title: 'Speicher & Zurücksetzen',
		intro: 'Was die Bücher in diesem Browser belegen, und wo es liegt.',
		where:
			'Alles liegt im Speicher dieses Browsers für diese Seite (IndexedDB), versiegelt mit einem Schlüssel aus deinem Passkey. Nichts davon liegt bei Le Space.',
		measuring: 'Messe …',
		database: 'Datenbank',
		records: 'Datensätze',
		entries: 'Versionen',
		size: 'Größe',
		entriesHint:
			'Eine Datenbank vergisst nichts: Jede Änderung ist eine neue Version. Die Größe ist geschätzt.',
		databases: {
			transactions: 'Zahlungen',
			receipts: 'Belege (Daten)',
			partners: 'Partner',
			accounts: 'Konten',
			settings: 'Einstellungen',
			matches: 'Zuordnungen',
			questions: 'Rückfragen',
			events: 'Verlauf',
			travel: 'Reisen'
		},
		allDatabases: 'Alle Datenbanken',
		files: 'Belegdateien ({count})',
		other: 'Übriges (Indizes, App-Cache, Verwaltung)',
		total: 'Vom Browser gemeldet',
		quota: 'von {quota} verfügbar',
		persisted: 'Der Browser hält diesen Speicher dauerhaft.',
		notPersisted: 'Der Browser darf diesen Speicher räumen, wenn der Platz knapp wird.',
		persist: 'Dauerhaft speichern',
		elsewhere:
			'Nicht hier: der Passkey (im Passwort-Manager), Kopien auf deinen anderen Geräten, und was die Bridge auf dem Rechner ablegt (~/.config/belege und der Schlüsselbund).',
		technical: {
			databasesCount: 'IndexedDB: {count} Datenbanken',
			databasesList: 'Die {count} IndexedDB-Datenbanken ansehen',
			colName: 'Name',
			colKind: 'Was es ist',
			kind: {
				heads: 'OrbitDB: Köpfe eines Protokolls',
				index: 'OrbitDB: Index eines Protokolls',
				blocks: 'Blöcke (versiegelte Einträge und Dateien)',
				data: 'Verwaltungsdaten des Speichers',
				other: 'Belege'
			},
			caches: 'Cache Storage (App-Hülle): {names}',
			local: 'localStorage ({count} Einträge, nichts Geheimes): {names}',
			none: 'keine'
		},
		reset: {
			title: 'Alles in diesem Browser löschen',
			button: 'Alles in diesem Browser löschen …',
			fromLock: 'Diesen Browser zurücksetzen …',
			what: 'Löscht alle Datenbanken und Belegdateien, die Einstellungen dieser Seite, den App-Cache und den gemerkten Ordner – in diesem Browser, für diese Seite. Danach beginnt Belege wie beim ersten Besuch.',
			staysTitle: 'Das bleibt:',
			stays: [
				'Dein Passkey. Eine Webseite kann ihn nicht löschen; er bleibt im Passwort-Manager und lässt sich dort entfernen.',
				'Kopien auf deinen anderen Geräten. Mit Gerätesync können die Bücher von dort zurückkommen.',
				'Die Bridge mit ihrer Kopplung und ihren Einstellungen, und die Kopplung der Rechnungs-App auf deren Seite.'
			],
			lost: 'Ohne anderes Gerät und ohne Export sind die Bücher danach endgültig weg. Niemand kann sie wiederherstellen.',
			beforeTitle: 'Vorher, wenn du magst:',
			before: {
				export: 'Monate exportieren',
				bridge: 'Bridge-Kopplung lösen',
				invoiceApp: 'Rechnungs-App entkoppeln',
				devices: 'Dieses Gerät bei den anderen entfernen'
			},
			word: 'LÖSCHEN',
			typeLabel: 'Tippe {word}, um zu bestätigen',
			confirm: 'Endgültig löschen',
			cancel: 'Abbrechen',
			running: 'Lösche alles in diesem Browser …',
			blocked:
				'Belege ist noch in einem anderen Tab oder Fenster offen. Schließe es; dann geht es hier weiter.',
			retry: 'Erneut versuchen'
		}
	},
	// Sample books (issue #200, step 3).
	sample: {
		title: 'Beispieldaten.',
		what: 'Alles hier ist erfunden, zum Ausprobieren.',
		remove: 'Beispieldaten entfernen',
		removing: 'Entferne …'
	},
	// The demo without a passkey (demo/): sample books in memory only.
	demo: {
		open: 'Mit Beispieldaten ansehen',
		openHint: 'Ohne Passkey. Alles ist erfunden und verschwindet, sobald du die Demo verlässt.',
		opening: 'Die Demo öffnet sich …',
		failed:
			'Die Demo ließ sich nicht öffnen. Lade die Seite neu, dann geht es mit dem Passkey weiter.',
		reload: 'Neu laden',
		title: 'Demo.',
		what: 'Alles hier ist erfunden. Nichts wird gespeichert oder gesendet, und beim Verlassen oder Neuladen ist alles weg.',
		leave: 'Demo verlassen',
		refused:
			'Die Demo nimmt keine Dateien an. Eigene Belege lädst du hoch, wenn du mit einem Passkey angefangen hast.',
		shut: {
			title: 'In der Demo nicht dabei',
			text: 'Bank, Bridge, Geräte, Backup, Schlüssel und Einstellungen gibt es, sobald du mit einem Passkey eigene Bücher anlegst.'
		}
	},
	// The setup checklist on Home (issue #200).
	setup: {
		title: 'Einrichtung',
		intro:
			'Schritt für Schritt bis zum ersten Monat im Export. Was erledigt ist, erkennt Belege selbst.',
		progress: '{done} von {total} erledigt',
		now: 'Jetzt',
		later: 'Später',
		resume: 'Wieder aufnehmen',
		state: { done: 'erledigt', open: 'offen', later: 'später' },
		optional: 'optional',
		needs: { bridge: 'braucht die Bridge', terminal: 'im Terminal' },
		laterTitle: 'Für später ({count})',
		finished: 'Alles Nötige ist eingerichtet oder für später vorgemerkt.',
		settingsHint:
			'Die Einrichtung verschwindet von Home, sobald nichts mehr offen ist; hier bleibt sie.',
		start: {
			title: 'Wie willst du anfangen?',
			// Draft (#1053): for the lawyer's review before it is final.
			ack: 'Ich weiß: Belege ist keine Cloud-App. Meine Bücher liegen nur in diesem Browser. Geht das Gerät verloren oder werden die Websitedaten gelöscht, sind sie weg. Le Space hat keine Kopie und kann nichts wiederherstellen.',
			intro:
				'Die Wahl lässt sich ändern, solange die Bücher noch leer sind. Einrichten kannst du alles auch später.',
			look: {
				title: 'Erst umsehen',
				text: 'Die App mit erfundenen Beispieldaten ansehen: Zahlungen, Belege und Rückfragen zum Ausprobieren. Ein Klick entfernt sie wieder.'
			},
			file: {
				title: 'Mit einer Kontoauszug-Datei',
				text: 'Einen CAMT.053-Kontoauszug deiner Bank hochladen. Das geht ohne Bridge und ist der schnellste Weg zu echten Zahlungen.'
			},
			bridge: {
				title: 'Vollständig, mit der Bridge',
				text: 'Bank über Hibiscus, Postfach, KI, Börse und Wallets. Braucht einmal das Terminal, etwa 10 Minuten.'
			},
			change: 'Anders anfangen'
		},
		step: {
			passkey: {
				title: 'Passkey absichern',
				why: 'Wer den einzigen Passkey verliert, verliert die Bücher. Ein zweites Gerät mit denselben Büchern sichert sie.',
				time: 'etwa 5 Minuten'
			},
			bridge: {
				title: 'Bridge einrichten',
				why: 'Die Bridge läuft auf deinem Rechner und holt, was ein Browser nicht kann: die Bank über Hibiscus, das Postfach, die KI, Kundenportale, Börse und Wallets.',
				time: 'etwa 10 Minuten'
			},
			payments: {
				title: 'Zahlungen holen',
				why: 'Die Bank über Hibiscus, über Enable Banking oder als CAMT.053-Datei – die geht auch ohne Bridge. Dazu Kraken und eigene Wallets, wenn du sie hast.',
				ways: [
					'Kontoauszug-Datei (CAMT.053): im Online-Banking exportieren und unter Integrationen → Bank hochladen. Sofort, ohne Bridge.',
					'Hibiscus: Banken mit FinTS, über die Bridge; einmal einrichten mit',
					'Enable Banking: Banken in Europa per PSD2, über die Bridge. Eine eigene Anwendung bei Enable Banking anlegen (Redirect-URL: diese App unter /integrationen/bank/verbunden), dann einrichten mit'
				],
				time: 'etwa 5 Minuten'
			},
			receipts: {
				title: 'Belege holen',
				why: 'Aus dem Buchhaltungs-Postfach, per Upload, aus einem Ordner oder von Kundenportalen.',
				time: 'etwa 5 Minuten'
			},
			ai: {
				title: 'KI zum Auslesen',
				why: 'Liest Anbieter, Betrag, Datum und Nummer aus Belegen – mit deinem eigenen Modell in der Bridge; was an einen Anbieter im Internet geht, wird vorher geschwärzt. Ohne KI trägst du das von Hand ein.',
				time: 'etwa 5 Minuten'
			},
			books: {
				title: 'Buchhaltung einstellen',
				why: 'Rechtsform, Beginn des Geschäftsjahres, Berater- und Mandantennummer und das Sachkonto je Konto mit Buchungen. Nötig erst vor dem ersten Export.',
				time: 'etwa 5 Minuten'
			},
			export: {
				title: 'Ersten Monat exportieren',
				why: 'Rückfragen durchgehen, Konten bestätigen, dann das DATEV-Paket eines Monats herunterladen.',
				time: 'je nach Monat'
			},
			more: {
				title: 'Mehr, wenn du es brauchst',
				why: 'Eigene Geräte, die Rechnungs-App oder eine Lese-Freigabe für eine Assistenz.',
				time: 'je nach Wahl'
			}
		},
		bridge: {
			commands: 'Im Terminal, einmal:',
			commandsAfter:
				'Die Bridge zeigt dann einen Kopplungscode. Diese Seite merkt von selbst, wenn sie läuft.',
			copy: 'Befehle kopieren',
			waiting: 'Warte auf die Bridge unter {url} …',
			found: 'Bridge gefunden – jetzt mit dem Code aus dem Terminal koppeln.',
			diagnosis: {
				origin:
					'Die Bridge läuft, lässt aber diese Seite ({origin}) nicht herein: Sie steht nicht in der Liste der erlaubten Seiten (appOrigins). Einmal im Terminal, dann die Bridge neu starten:',
				mixed:
					'Eine https-Seite darf eine http-Adresse nur auf diesem Rechner fragen (127.0.0.1). Starte die Bridge auf diesem Rechner oder öffne die App lokal (pnpm dev).',
				'bad-url': 'Das ist keine Adresse. Üblich ist http://127.0.0.1:8765.',
				unreachable:
					'Unter {url} antwortet nichts. Läuft die Bridge (pnpm bridge)? Stimmt der Port? Blockiert der Browser die Anfrage, hilft die lokal geöffnete App (pnpm dev).'
			},
			more: 'Die Bridge im Detail (Hibiscus, Postfach, Schlüsselbund)'
		}
	},
	// Messages the code throws or shows, moved here from the modules (#192).
	messages: {
		sync: {
			first: {
				member:
					'Die Bücher von „{books}“ kommen gerade von den Geräten der Inhaberin oder des Inhabers.',
				own: 'Deine Bücher kommen gerade von deinen anderen Geräten.',
				connected:
					'Verbunden mit {count} Gerät(en). Beim ersten Mal kann es ein paar Minuten dauern, bis alles da ist – die Listen füllen sich dann auf einmal. Lass die Seite offen.',
				waiting:
					'Gerade ist kein anderes Gerät dieser Bücher verbunden. Es kommt etwas, sobald eines online ist – beide Seiten müssen dafür offen sein.',
				lastIn: 'Zuletzt kam etwas um {time}.'
			},
			off: 'Die Synchronisation ist auf diesem Gerät nicht an.',
			notProved:
				'Das andere Gerät hat den Passkey nicht bewiesen – es gehört nicht zu diesen Büchern.',
			noQrSession: 'Ohne Relay verbinden geht erst nach dem Entsperren in diesem Modus.',
			notQrCode: 'Das ist kein Code zum Verbinden ohne Relay.',
			unknownMode: 'Unbekannter Modus: {mode}',
			bothNeedsLocal:
				'In „Beides“ kommt ein neues Gerät per QR-Code oder über den Relay deiner Bridge dazu – hier ist keiner eingerichtet.',
			deviceLabel: '{browser} auf {system}',
			removed: 'Dieses Gerät wurde entfernt.',
			notDeviceId: 'Das ist keine Gerätekennung.',
			removeFromOther: 'Ein Gerät wird von einem anderen aus entfernt.'
		},
		passkey: {
			createFailed: 'Der Passkey konnte nicht angelegt werden.',
			notFound: 'Auf diesem Gerät wurde kein Passkey für Belege gefunden.',
			notStored: 'In diesem Browser ist kein Passkey gespeichert.',
			stepCancelled:
				'Abgebrochen, bevor die Bücher geöffnet wurden. Der Passkey ist in diesem Browser gespeichert: „Mit gespeichertem Passkey entsperren“ macht weiter.',
			noPrf:
				'Dieser Passkey liefert kein PRF-Geheimnis. Belege verschlüsselt alle Daten mit einem Schlüssel aus diesem Geheimnis und öffnet ohne ihn keine Daten. Bitte einen Passkey in einem Browser und Passwort-Manager mit PRF-Unterstützung verwenden (z. B. aktuelles Chrome, Safari oder Firefox mit iCloud-Schlüsselbund, Google Passwortmanager oder 1Password).'
		},
		receipts: {
			senderUnconfirmed: 'Der Absender ist nicht bestätigt: erst prüfen und freigeben.'
		},
		booking: {
			accountDigits: 'Ein Konto hat 4 bis 8 Ziffern.',
			taxKeyDigits: 'Ein BU-Schlüssel hat bis zu 4 Ziffern.',
			privateShare: 'Ein Privatanteil braucht 1 bis 99 Prozent und ein Konto mit 4 bis 8 Ziffern.',
			privateShareSame: 'Der Privatanteil braucht ein anderes Konto als der betriebliche Teil.',
			rateFormat: 'Der Kurs ist eine Zahl ab 0, z. B. 0,0042 – oder 0 für einen wertlosen Token.',
			rateAmbiguous:
				'„{value}“ kann beides sein: ein Tausenderpunkt oder ein Dezimalpunkt aus einer englischen Quelle – ein Unterschied um das Tausendfache. Schreib den Kurs ohne Tausendertrennzeichen (58123) oder mit Dezimalkomma (58,123).',
			rateNoQuantity: 'Diese Buchung hat keine Menge, zu der ein Kurs gehört.',
			originFrom: 'Woher ist der Kurs? Bitte auswählen.',
			originNote: 'Bitte angeben, woher der Kurs stammt.',
			originNoteLong: 'Die Herkunft des Kurses ist zu lang (höchstens {max} Zeichen).',
			originLink: 'Der Link muss mit https:// beginnen und darf keine Zugangsdaten enthalten.',
			originNotManual: 'Dieser Kurs ist nicht von Hand eingetragen.'
		},
		camt: {
			notXml: 'Die Datei ist kein gültiges XML.',
			notCamt: 'Die Datei ist kein CAMT.053-Kontoauszug (BkToCstmrStmt fehlt).',
			noIban: 'Der Kontoauszug nennt keine IBAN (Acct/Id/IBAN).',
			noAmount: 'Buchung ohne Betrag am {date}'
		},
		hostedBridge: {
			notInstance: 'Das ist kein INSTANCE-Hash (64 Hex-Zeichen).',
			noPassphrase: 'Ohne die Passphrase des Images lässt sich die VM nicht entsperren.',
			ownImageOwnerOnly:
				'Ein eigenes Bridge-Image bauen und entsperren können nur die Geräte des Inhabers der Bücher.',
			unlockOwnerOnly:
				'Eine gehostete Bridge starten und entsperren kann nur ein Gerät des Inhabers der Bücher: Es übergibt ihr die Zugänge, die für sie aufbewahrt sind.',
			ownImageFewCredits:
				'Für den Build-Dienst verlangt Aleph einen Tag Reserve: {needed} Credits auf dem Aleph-Schlüssel der Bücher, er hat {credits}. Verbraucht wird davon nur etwa eine Viertelstunde.',
			ownImageBuildingHere:
				'Das Bridge-Image entsteht schon in einem anderen Tab oder Fenster. Lass es dort offen, bis es fertig ist.',
			ownImageBuildingElsewhere:
				'Das Bridge-Image entsteht schon in einem anderen Browser oder auf einem anderen Gerät. Lass es dort fertig bauen. Läuft dort nichts mehr, kannst du spätestens 90 Minuten nach dem Beginn hier neu bauen.',
			ownImageFailed: 'Das Bridge-Image wurde nicht gebaut: {reason}',
			ownImageWhy: {
				refused: 'Aleph hat den Build-Dienst nicht angenommen.',
				unreachable: 'Der Build-Dienst kam nicht hoch oder war über die Relays nicht zu erreichen.',
				attestation:
					'Der Build-Dienst zeigte nicht die Messung, die die App erwartet. Die Passphrase ging nicht hinaus.',
				upload:
					'Aleph hat das versiegelte Image nicht angenommen. Ein neuer Versuch lädt es nur noch einmal hoch, solange dieses Fenster offen ist.',
				other: 'ein Schritt ist fehlgeschlagen (Einzelheiten unten).'
			},
			noAlephKey:
				'Diese Bücher haben noch keinen eigenen Aleph-Schlüssel (Integrationen → Aleph): Er ist der Besitzer der VM.',
			noRelay: 'Keiner der Relays dieser Bücher bietet /attest an.',
			alreadyRunning:
				'Es läuft schon eine gehostete Bridge dieser Bücher. Erst stoppen, dann neu starten.',
			noNode:
				'Dieser Knoten kann gerade keine vertrauliche VM starten. Bitte einen anderen wählen.',
			fewCredits:
				'Für den Start fehlen Credits: Aleph nimmt die VM erst mit {needed} Credits Reserve an (ein Tag zu {perHour} Credits/h), der Aleph-Schlüssel der Bücher hat {credits}. Oder Le Space aus einem Paket zahlen lassen.',
			fewHours:
				'Das Paket reicht nicht für den Start: Aleph nimmt die VM erst mit {needed} Credits Reserve an (ein Tag zu {perHour} Credits/h), Le Spaces Konto für diese Bücher hält {credits}. Ein größeres Paket oder Zusatzstunden wählen.',
			noPlan: 'Für diese Bücher läuft kein Paket der gehosteten Bridge. Erst ein Paket wählen.',
			noPayer: 'Le Space Credits haben kein Konto für die VM genannt.',
			creditsUnanswered:
				'Le Space Credits antworten gerade nicht. Ob ein Paket läuft und welches Konto die VM bezahlt, lässt sich so nicht prüfen; es ging nichts an die VM. Später noch einmal versuchen.',
			creditsOff: 'Le Space Credits sind aus. Unter Integrationen → Aleph einschalten.',
			paused:
				'Das Netz ist pausiert: Für die gehostete Bridge wird nichts abgefragt, gestartet, entsperrt oder gebaut. Im Menü „Netzwerk“ oben fortsetzen.',
			startRefused: 'Aleph hat den Start der VM abgelehnt: Es läuft keine VM, es kostet nichts.',
			notConfirmed:
				'Aleph hat den Start der VM noch nicht bestätigt. Die Anfrage bleibt vermerkt; später „Entsperren“ noch einmal versuchen oder sie mit „Stoppen“ verwerfen.',
			noVm: 'Diese Bücher haben keine laufende gehostete VM.',
			noPort: 'Der Knoten hat Port 443 der VM nicht freigegeben.',
			nodeUnverifiable:
				'Die Attestierung dieses Knotens lässt sich nicht prüfen: AMD hat für seinen Prozessor auf dem gemeldeten Firmware-Stand kein Zertifikat. An die VM ist nichts gegangen. Bitte „Stoppen“ und auf einem anderen Knoten neu starten – dieser wird nicht mehr vorausgewählt.',
			alephDown:
				'Aleph antwortet gerade nicht ({detail}). Das liegt bei Aleph, nicht an deinen Büchern: Die VM läuft weiter, später noch einmal entsperren.',
			startupFailed:
				'Der Knoten hat die VM {attempts}-mal nicht hochbekommen ({code}). Bitte „Stoppen“ und auf einem anderen Knoten neu starten.',
			deviceLabel: 'Gehostete Bridge (Aleph)'
		},
		nearBridge: {
			noKey: 'Diese Bücher haben noch kein NEAR-Konto: Das Gerät des Besitzers legt es an.',
			notFunded:
				'Das NEAR-Konto der Bücher hat noch kein NEAR. Schick ihm zuerst etwas Testnet-NEAR (0,1 reicht).',
			noRelay:
				'Diese Bücher nutzen noch keinen Relay: Die Bridge auf Phala ist nur über einen erreichbar.',
			deviceLabel: 'Gehostete Bridge (Phala, NEAR)'
		},
		hostedSettings: {
			ownerOnly:
				'Nur ein Gerät des Besitzers der Bücher hält Einstellungen für eine gehostete Bridge.'
		},
		bridge: {
			unreachable:
				'Die Bridge ist nicht erreichbar. Läuft sie (pnpm bridge)? Ob sie diese Seite hereinlässt, sagt „Status prüfen“ unter Integrationen → Bridge.',
			unknownDevice:
				'Die Bridge auf diesem Computer kennt dieses Gerät nicht: Ihr Token stammt von einer früheren Kopplung. Neu koppeln mit der Bridge auf diesem Computer hilft – eine gehostete Bridge betrifft das nicht.',
			notPairedHere:
				'Dieses Gerät ist mit der Bridge auf diesem Computer nicht gekoppelt. Unter Integrationen → Bridge mit ihrem Kopplungscode koppeln.',
			streamTooLarge:
				'Die Anfrage ist zu groß für den Knoten der Bridge und wurde nicht gesendet. Neu koppeln ist nicht nötig.',
			nodeUnreachable:
				'Der Knoten der Bridge ist über das Netz gerade nicht erreichbar. Neu koppeln ist nicht nötig: Sieh im Menü „Netzwerk“ oben nach, ob ein Le-Space-Relay erreichbar ist, und lade sonst die Seite neu.',
			notOverStream:
				'Das nimmt der Knoten der Bridge nicht an, nur die Bridge auf diesem Computer mit ihrem Token – dieses Gerät ist per Einladung gekoppelt und hat keinen.',
			nodeNotConnected:
				'Der Knoten der Bridge ist gerade nicht mit diesem Gerät verbunden, und ohne ihn erreicht kein Befehl die Bridge. Neu koppeln hilft nicht: Die App wählt ihn von selbst neu an – einen Moment warten und noch einmal versuchen, sonst die Seite neu laden. Unter Integrationen → Bridge steht, ob er verbunden ist.',
			streamFailed:
				'Der Aufruf über den Knoten der Bridge ist unterwegs gescheitert. Neu koppeln hilft nicht: noch einmal versuchen; bleibt es so, die Seite neu laden.',
			hostedUnreachable: {
				aleph:
					'Die gehostete Bridge bei Aleph antwortet nicht. Läuft ihre VM nicht oder ist sie noch gesperrt: starten und entsperren unter Integrationen → Bridge. Läuft sie und ist entsperrt: Sieh im Menü „Netzwerk“ oben nach, ob ein Le-Space-Relay erreichbar ist.',
				near: 'Die gehostete Bridge bei Phala (über NEAR) antwortet nicht. Läuft sie nicht: starten unter Integrationen → Bridge. Läuft sie: Sieh im Menü „Netzwerk“ oben nach, ob ein Le-Space-Relay erreichbar ist.'
			},
			outdated:
				'Deine Bridge ist älter als diese App und kennt diese Funktion noch nicht. Bitte aktualisieren: git pull, pnpm install, dann pnpm bridge neu starten.',
			needsSync:
				'Zum Koppeln über Einladung muss die Gerätesynchronisation auf diesem Gerät an sein (Integrationen → Eigene Geräte).',
			deviceLabel: 'Bridge',
			originNotAllowed: 'Diese App-Adresse ist in der Bridge nicht erlaubt.',
			wrongCode: 'Falscher Kopplungscode.',
			noCode: 'Kein Kopplungscode aktiv: Bridge mit --pair neu starten.',
			httpGone:
				'Die Bridge beantwortet das nur noch über ihren eigenen Knoten, und der ist gerade nicht erreichbar. Läuft die Bridge? Unter Integrationen → Bridge „Status prüfen“; ist ihr Knoten entkoppelt, dort neu koppeln.',
			alephNotKept:
				'Aleph hat die Sicherung nicht behalten: Auf dem Konto der Bridge sind {credits} Credits, für einen Tag braucht diese Sicherung {required}. Lade Credits auf (app.aleph.cloud → Credits) und sichere noch einmal.',
			alephRejected: 'Aleph hat die Sicherung nicht behalten ({error}).',
			mailNotSetUp: 'Das Postfach ist auf der Bridge nicht eingerichtet (pnpm setup:mail).',
			paperlessNotSetUp: 'Paperless ist auf der Bridge nicht eingerichtet (pnpm setup:paperless).',
			refused: {
				LLM_NO_CREDIT:
					'Das Guthaben bei {provider} ist aufgebraucht. Lade es beim Anbieter auf, dann „Weitermachen“ auf Home.',
				LLM_AUTH:
					'{provider} nimmt den API-Schlüssel nicht an: pnpm setup:llm erneut ausführen, dann die Bridge neu starten.',
				LLM_MODEL:
					'{provider} kennt das eingestellte Modell nicht: pnpm setup:llm, dann die Bridge neu starten.',
				LLM_UNREACHABLE:
					'{provider} ist nicht erreichbar. Läuft der Dienst (bei Ollama: die App)? Dann „Weitermachen“ auf Home.',
				BRIDGE_LLM_DAY:
					'Dieses Gerät hat heute so viele Tokens des Sprachmodells verbraucht, wie die Bridge einem Gerät am Tag erlaubt. Morgen geht es weiter; die Grenze steht in bridge.json (node.limits).'
			},
			enclave: {
				port: 'Die Enklave von {provider} nimmt auf Port {port} keine Verbindung an ({code}), ihr Rechner antwortet aber. Meist sperrt das Netz, in dem die Bridge läuft, diesen Port (VPN, Firewall): ein anderes Netz oder einen anderen VPN-Ausgang nehmen. Sonst startet die Enklave gerade neu. Dann „Weitermachen“ auf Home.',
				host: 'Der Rechner, auf dem die Enklave von {provider} läuft, antwortet der Bridge gar nicht ({code}). Ist die Bridge online? Sonst ist er gerade nicht am Netz. Später „Weitermachen“ auf Home.',
				proof:
					'Die Enklave von {provider} ließ sich nicht beweisen, also ging nichts an sie. Wurde sie ersetzt? Auf dem Rechner der Bridge pnpm setup:llm ausführen, ansehen und neu festlegen.'
			},
			llmNotSetUp: 'Das Auslesen ist auf der Bridge nicht eingerichtet (pnpm setup:llm).',
			paperless: {
				PAPERLESS_UNREACHABLE:
					'Paperless antwortet nicht ({cause}). Läuft es, und stimmt die Adresse der Bridge? Ändern mit pnpm setup:paperless auf dem Rechner der Bridge.',
				PAPERLESS_TIMEOUT:
					'Paperless hat nicht rechtzeitig geantwortet. Läuft es noch? Dann noch einmal versuchen.',
				PAPERLESS_AUTH:
					'Paperless nimmt den API-Token nicht an: pnpm setup:paperless auf dem Rechner der Bridge erneut ausführen.',
				PAPERLESS_TOO_LARGE: 'Das Dokument ist größer als 15 MB und wird nicht übernommen.',
				PAPERLESS_NOT_A_RECEIPT:
					'Das Dokument ist weder PDF noch Bild, und Paperless hat kein Archiv-PDF davon.'
			},
			grant: {
				BRIDGE_SCOPE_MISSING:
					'Dieses Gerät darf an der Bridge nicht: {scope}. Das Gerät, das die Bridge gekoppelt hat, legt unter Integrationen → Eigene Geräte → Erweitert fest, was es darf.',
				BRIDGE_GRANT_EXPIRED:
					'Der Zugang dieses Geräts zur Bridge ist abgelaufen, weil es sie 90 Tage nicht genutzt hat. Auf dem Gerät, das die Bridge gekoppelt hat: Integrationen → Eigene Geräte → Erweitert → Erneuern.',
				BRIDGE_BACKUP_HOUR:
					'Dieses Gerät hat in der letzten Stunde so viele Sicherungen angestoßen, wie die Bridge erlaubt. Versuch es später noch einmal.'
			},
			senderUnverified: 'Der Absender ist nicht bestätigt (DKIM/SPF): erst freigeben.',
			noModel: 'Kein Modell lieferte eine brauchbare Antwort ({reasons}).'
		},
		ucep: {
			unreachable: 'Die Rechnungs-App ist gerade nicht erreichbar. Ist sie offen und entsperrt?',
			oldVersion:
				'Diese Version der Rechnungs-App kennt das Abgleichen noch nicht. Bitte die Rechnungs-App aktualisieren.',
			scopeMissing:
				'Die Kopplung erlaubt das noch nicht: Bitte die Rechnungs-App neu koppeln (Entkoppeln, dann wieder verbinden), damit Belege ausgestellte Rechnungen lesen und Zahlungen melden darf.',
			draftScopeMissing:
				'Die Kopplung erlaubt das noch nicht: Bitte die Rechnungs-App neu koppeln (Entkoppeln, dann wieder verbinden), damit Belege ihr Rechnungen vorschlagen darf. Die Rechnungs-App braucht dafür Version 0.4 oder neuer.',
			invoicePdfMismatch:
				'Das PDF der Rechnung {number} stimmt nicht mit dem überein, was die App angibt.',
			invoiceXmlMismatch:
				'Die XRechnung der Rechnung {number} stimmt nicht mit dem überein, was die App angibt.',
			notInvoiceApp: 'Diese Einladung ist nicht von einer Rechnungs-App.',
			peerUnreachable: 'Die Rechnungs-App ist unter dieser Peer-ID gerade nicht erreichbar.',
			eigenbelegPdfLater:
				'Der Eigenbeleg {number} ist erstellt, aber sein PDF kommt nur über eine direkte Verbindung – die gerade nicht zustande kam. Bitte später noch einmal.',
			eigenbelegPdfMismatch:
				'Das PDF des Eigenbelegs stimmt nicht mit dem überein, was die App erstellt hat.'
		},
		eigenbeleg: {
			needWhat: 'Was wurde bezahlt? Das gehört auf den Eigenbeleg.',
			needWhy: 'Warum gibt es keinen Beleg der Gegenseite? Ein Satz genügt.',
			exists:
				'Für diese Zahlung gibt es schon den Eigenbeleg {number}. Mit „Eigenbeleg neu erstellen“ ersetzt du ihn – der alte bleibt als ersetzt aufbewahrt –, oder sortiere ihn in der Belegansicht aus.',
			nothingToReplace:
				'Diese Zahlung hat keinen zugeordneten Eigenbeleg mehr, der ersetzt werden könnte. Erstelle einfach einen neuen.',
			saveFailed: 'Der Eigenbeleg konnte nicht gespeichert werden.'
		},
		aleph: {
			exists: 'Für diesen Monat gibt es schon den Verbrauchsnachweis {number}.',
			nothing: 'In diesem Monat hat das Konto keine Credits bewegt: kein Nachweis nötig.',
			saveFailed: 'Der Verbrauchsnachweis konnte nicht gespeichert werden.',
			noneToCorrect:
				'Für diesen Monat gibt es noch keinen Verbrauchsnachweis, der berichtigt werden könnte.',
			sameAgain:
				'Aleph liefert für diesen Monat dieselben Zahlen wie in {number}: nichts zu berichtigen. Wurde der Nachweis mit einer falschen Bewertung erstellt, muss zuerst die Bridge auf dem neuen Stand laufen.'
		},
		filecoinPay: {
			exists: 'Für diesen Monat gibt es schon den Filecoin-Pay-Verbrauchsnachweis {number}.',
			nothing: 'In diesem Monat wurde nichts abgerechnet, eingezahlt oder ausgezahlt.',
			saveFailed: 'Der Filecoin-Pay-Verbrauchsnachweis konnte nicht gespeichert werden.'
		},
		akash: {
			exists: 'Für diesen Monat gibt es schon den Akash-Verbrauchsnachweis {number}.',
			nothing:
				'In diesem Monat hat die Wallet keine Netzwerkgebühren, keine Aufladung und keinen Verbrauch: kein Nachweis nötig.',
			saveFailed: 'Der Akash-Verbrauchsnachweis konnte nicht gespeichert werden.'
		},
		wallets: {
			bitcoin: {
				private:
					'Das ist ein privater Schlüssel. Damit lässt sich Geld ausgeben: Gib ihn nirgends ein. Belege hat ihn nicht gespeichert. Gebraucht wird der öffentliche Kontoschlüssel, der mit zpub, ypub oder xpub beginnt.',
				seed: 'Das sieht nach einer Seed-Phrase aus. Damit lässt sich Geld ausgeben: Gib sie nirgends ein. Belege hat sie nicht gespeichert. Gebraucht wird der öffentliche Kontoschlüssel, der mit zpub, ypub oder xpub beginnt.',
				format:
					'Das ist kein Kontoschlüssel. Er beginnt mit zpub, ypub oder xpub und steht in den Einstellungen deiner Wallet.',
				checksum:
					'Die Prüfsumme des Kontoschlüssels stimmt nicht: Vielleicht fehlt ein Zeichen. Kopier ihn noch einmal ganz.',
				type: 'Ein xpub sagt nicht, welche Adressen deine Wallet nutzt. Wähle die Adressart.',
				lookAhead: 'Die Vorausschau ist eine ganze Zahl von {from} bis {to}.',
				known: 'Diesen Schlüssel gibt es schon: Er gehört zur Wallet {name}.',
				knownInBridge:
					'Diese Wallet gibt es schon: {name}. Belege liest sie mit dem Schlüssel im Schlüsselbund der Bridge. Soll der Schlüssel in deinen Büchern liegen, entferne die Wallet und füge sie mit dem Schlüssel neu hinzu; ihre Buchungen bleiben.',
				ownerChanges:
					'Den Kontoschlüssel einer Bitcoin-Wallet kann nur der Inhaber der Bücher eintragen, ändern oder löschen.',
				ownerReads:
					'Diese Wallet liest das Gerät des Inhabers: Nur dort öffnet sich ihr Kontoschlüssel. Die Buchungen siehst du nach seinem Abruf.',
				missing:
					'Der Kontoschlüssel dieser Wallet fehlt in deinen Büchern. Entferne die Wallet und füge sie mit dem Schlüssel neu hinzu; ihre Buchungen bleiben.',
				bridgeOutdated:
					'Die Bridge ist zu alt für Bitcoin-Schlüssel aus der App. Aktualisiere sie und starte sie neu. Es wurde nichts gebucht.'
			},
			costCentre: 'Kostenstelle: bis zu 36 Buchstaben und Ziffern, ohne Leerzeichen – {value}',
			ledgerAccount: 'Keine Kontonummer für {asset}: {value} (4 bis 8 Ziffern)'
		},
		export: {
			notReady: 'Dieser Monat ist noch nicht bereit für den Export.',
			notRecorded:
				'Der Export konnte nicht festgehalten werden – nichts wurde heruntergeladen. Versuch es noch einmal.'
		},
		classify: {
			ownAccount: 'eigenes Konto',
			ibanOnOtherSide: 'IBAN dieses Kontos auf der Gegenseite'
		}
	},
	language: {
		label: 'Sprache',
		de: 'Deutsch',
		en: 'English',
		// A word or name quoted in running text.
		quoted: '„{text}“'
	},
	theme: {
		toLight: 'Zum hellen Modus wechseln',
		toDark: 'Zum dunklen Modus wechseln',
		light: 'Heller Modus',
		dark: 'Dunkler Modus'
	},
	technical: {
		on: 'Einfach',
		off: 'Technisch',
		title: 'Zwischen einfacher und technischer Erklärung wechseln',
		tag: 'Technisch'
	},
	pageQr: {
		open: 'Diese Seite als QR-Code',
		dialog: 'QR-Code dieser Seite',
		hint: 'Mit dem Telefon scannen – öffnet genau diese Seite.'
	},
	portals: {
		title: 'Kundenportale',
		intro:
			'Rechnungen direkt aus deinem Kundenkonto holen. Ein Browser auf dem Mac der Bridge meldet sich an und lädt nur die Rechnungen herunter.',
		unpaired: 'Erst die Bridge koppeln.',
		none: 'Die Bridge kennt keine Kundenportale.',
		state: {
			'logged-in': 'angemeldet',
			'needs-login': 'Anmeldung abgelaufen',
			never: 'noch nie angemeldet'
		},
		lastLogin: 'angemeldet am {date}',
		lastRun: 'zuletzt geholt am {date}: {count} Rechnungen',
		lastRunFailed: 'letzter Abruf am {date} fehlgeschlagen',
		lastRunRefused: ', {count} abgelehnt',
		login: 'Anmelden',
		loggingIn: 'Warte auf die Anmeldung im Browserfenster …',
		loginHint:
			'Auf dem Mac der Bridge öffnet sich ein Browserfenster. Melde dich dort an – einen Code oder eine Sicherheitsprüfung gibst du selbst ein. Danach schließt sich das Fenster.',
		cancel: 'Abbrechen',
		fetch: 'Rechnungen holen',
		fetching: 'Hole Rechnungen …',
		fromMonth: 'ab Monat',
		logout: 'Abmelden',
		logoutHint: 'Beendet die Sitzung und löscht das Browserprofil auf dem Mac.',
		result:
			'{listed} Rechnungen ab {since} · neu: {new} · schon vorhanden: {known} · doppelt: {duplicate}',
		refused: ' · abgelehnt (kein PDF o. Ä.): {count}',
		read: ' · ausgelesen: {count}',
		error: {
			offline: 'Die Bridge ist nicht erreichbar.',
			unpaired: 'Die Bridge kennt dieses Gerät nicht (neu koppeln).',
			needsLogin: 'Die Anmeldung ist abgelaufen: bitte „Anmelden“.',
			busy: 'Das Portal ist gerade mit einem anderen Vorgang beschäftigt.',
			cancelled: 'Anmeldung abgebrochen.',
			timeout: 'In 10 Minuten kam keine Anmeldung zustande.',
			step: 'Das Portal sah anders aus als erwartet (Schritt „{step}“). Siehe bridge/README.md, Kundenportale.',
			browser:
				'Der Browser für die Portale fehlt auf der Bridge: pnpm --filter @belege/bridge exec playwright install chromium',
			profile: 'Das Browserprofil des Portals ist noch geöffnet.',
			unknownInvoice: 'Diese Rechnung ist nicht mehr auf der Bridge: bitte erneut holen.',
			recordingOff: 'Diese Bridge kann keine Portale aufzeichnen.',
			notRecorded: 'Es liegt keine Aufzeichnung vor.',
			noDownload:
				'In der Aufzeichnung wurde keine Rechnung heruntergeladen: bitte noch einmal aufzeichnen und eine herunterladen.',
			unusable:
				'Der Download-Knopf hat weder einen Namen noch ein festes Merkmal: so lässt er sich nicht wiederfinden.',
			rejected:
				'Das Rezept enthielte persönliche Daten (E-Mail, IBAN oder eine lange Nummer) und wurde nicht gespeichert.',
			noRecipe: 'Für dieses Portal ist kein aufgezeichnetes Rezept gespeichert.',
			credentialsCancelled: 'Kein Passwort eingegeben – nichts gespeichert.',
			credentialsEmpty: 'Das Passwort war leer – nichts gespeichert.',
			credentialsInvalid:
				'Bitte einen Benutzernamen oder eine E-Mail-Adresse eingeben (eine Zeile).',
			credentialsUnsupported:
				'Das Passwortfenster gibt es nur auf dem Mac. Auf dem Rechner der Bridge: pnpm setup:portal',
			credentialsOff: 'Diese Bridge kann keine Zugangsdaten von hier speichern.',
			hostsUnconfirmed: 'Bitte erst jede weitere Adresse bestätigen, die der Weg besucht.',
			newInvalid:
				'Bitte einen Namen (ohne E-Mail-Adresse und lange Nummern) und eine Startseite mit https:// angeben.',
			notLocal: 'Nur eigene Portale lassen sich entfernen.'
		},
		local: {
			badge: 'eigenes Rezept, lokal',
			pending:
				'Neues Portal – noch nicht gespeichert. Beende die Aufzeichnung und speichere sie, sonst verschwindet es wieder.',
			remove: 'Portal entfernen',
			removeHint:
				'Löscht das Rezept, das Browserprofil und die Zugangsdaten dieses Portals auf dem Mac.',
			removeConfirm:
				'„{name}“ entfernen? Rezept, Browserprofil (die Sitzung) und gespeicherte Zugangsdaten werden auf dem Mac gelöscht. Schon geholte Belege bleiben.'
		},
		new: {
			title: 'Neues Portal aufzeichnen',
			intro:
				'Für einen Anbieter, den die Bridge noch nicht kennt: Name und Startseite eingeben, im Fenster der Bridge anmelden, zu einer Rechnung klicken und sie herunterladen. Danach holt die Bridge die Rechnungen dort selbst.',
			name: 'Name',
			namePlaceholder: 'z. B. Anthropic',
			start: 'Startseite',
			button: 'Neues Portal aufzeichnen',
			starting: 'Öffne das Fenster …',
			hint: 'Die Anmeldung machst du selbst im Fenster – auch Codes, „Mit Google anmelden“ und Sicherheitsprüfungen. Passwörter und Eingaben werden nie aufgezeichnet.',
			recording:
				'Melde dich im Fenster der Bridge an, klicke zu einer Rechnung und lade sie herunter. Dann hier „Aufzeichnung beenden“.',
			saved: '„{name}“ gespeichert – es steht jetzt unter Integrationen → Kundenportale.',
			imported: ' Die heruntergeladene Rechnung ist als Beleg übernommen.',
			technical: [
				'Die Bridge legt ein eigenes Portal an (Kennung local-<name>) mit einem eigenen Browserprofil unter ~/.config/belege/portals/local-<name>/ und öffnet ihr Chromium auf der Startseite. Von der Adresse bleiben nur Herkunft und Pfad; Parameter und Anker (oft mit Tokens) werden verworfen.',
				'Aufgezeichnet werden echte Klicks auf Links und Knöpfe als Rolle und Name. Anmeldeseiten (Passwortfeld, Adressen wie …/login oder accounts.…) werden nicht aufgezeichnet, und was davor lag, fällt weg: Der spätere Abruf beginnt angemeldet.',
				'Liegt die Rechnung auf einer anderen Adresse (etwa invoice.stripe.com), zeigt die Prüfung sie an, und du bestätigst jede einzeln. Nur diese Adressen (allowedHosts) darf der Abruf außer der Seite des Anbieters besuchen; jede andere Navigation wird abgebrochen.',
				'Das Rezept liegt nur auf dem Mac: ~/.config/belege/recipes/local-<name>.json (0600), ohne E-Mail-Adressen, IBANs und lange Nummern. Die heruntergeladene PDF wird ein Beleg wie jede geholte Rechnung.'
			]
		},
		credentials: {
			title: 'Zugangsdaten',
			username: 'Benutzername oder E-Mail',
			save: 'Zugangsdaten speichern',
			saving: 'Warte auf das Passwortfenster …',
			hint: 'Das Passwort gibst du in einem Fenster deines Macs ein – es geht direkt in den Schlüsselbund und nie durch diese Seite.',
			stored: 'Zugangsdaten gespeichert: die Bridge füllt künftig das Anmeldeformular aus.',
			storedBadge: 'Zugangsdaten gespeichert',
			delete: 'Zugangsdaten löschen',
			deleted: 'Zugangsdaten gelöscht.',
			technical: [
				'Die App schickt nur den Benutzernamen an die Bridge (POST /portals/<portal>/credentials). Die Bridge öffnet mit osascript einen macOS-Dialog mit verdeckter Eingabe; Name und Adresse des Portals gehen als Argumente hinein, nicht in das Skript.',
				'Das Passwort landet im macOS-Schlüsselbund (Dienst belege-bridge, Konto portal:<portal>), der Benutzername in ~/.config/belege/bridge.json. Kein Protokoll und keine Antwort enthält das Passwort; die App erfährt nur, dass Zugangsdaten da sind.',
				'„Zugangsdaten löschen“ entfernt beides. Codes (SMS, E-Mail) und Sicherheitsprüfungen gibst du weiterhin selbst im Fenster ein.'
			]
		},
		record: {
			start: 'Portal aufzeichnen',
			startHint:
				'Einmal selbst zu den Rechnungen klicken – die Bridge merkt sich den Weg und geht ihn künftig allein.',
			hint: 'Klicke im Fenster der Bridge zu deinen Rechnungen und lade eine herunter. Passwörter und Eingaben werden nie aufgezeichnet.',
			stop: 'Aufzeichnung beenden',
			reviewTitle: 'Aufgezeichnete Schritte',
			none: 'Kein Klick aufgezeichnet.',
			noDownload: 'Kein Download erkannt – so lässt sich die Aufzeichnung nicht speichern.',
			paused: 'Auf Anmeldeseiten ({count} Klicks) wurde nichts aufgezeichnet.',
			download: ' (Download)',
			unusable: ' – nicht wiederzufinden, wird übersprungen',
			page: 'Seite {path}',
			on: ' auf {host}',
			invoiceKept: 'Die heruntergeladene Rechnung wird beim Speichern als Beleg übernommen.',
			hostsTitle: 'Weitere Adressen',
			hostsHint:
				'Der Weg führt über Adressen außerhalb der Seite des Anbieters. Nur was du hier bestätigst, darf der Abruf später besuchen.',
			hostConfirm: '{host} gehört zum Rechnungsweg',
			savedInvoice: ' Die heruntergeladene Rechnung ist als Beleg übernommen.',
			save: 'Als Rezept speichern',
			discard: 'Verwerfen',
			saved: 'Rezept gespeichert: der nächste Abruf geht diesen Weg.',
			export: 'Rezept exportieren',
			exportHint:
				'Lädt das Rezept als JSON herunter – zum Teilen, etwa für eine künftige offene Rezeptsammlung (@le-space/portal-recipes). Es enthält nur Rollen, Namen von Knöpfen und Links und Muster, keine Eingaben.',
			role: {
				link: 'Link',
				button: 'Button',
				tab: 'Reiter',
				menuitem: 'Menüpunkt',
				element: 'Element'
			}
		},
		technical: [
			'Die Bridge startet ein eigenes Chromium (Playwright) mit einem Profil pro Portal unter ~/.config/belege/portals/<portal>/profile (0700) – nicht dein Alltags-Chrome. Die Sitzung bleibt in diesem Profil; „Abmelden“ beendet sie und löscht es.',
			'Ein Passwort, falls du es mit „Zugangsdaten speichern“ oder pnpm setup:portal hinterlegst, liegt im macOS-Schlüsselbund (belege-bridge, portal:<portal>). Codes und Sicherheitsprüfungen gibst immer du ein. Kein Sprachmodell und keine Bildschirmfotos sind beteiligt.',
			'Jede Datei muss nach ihren Bytes ein PDF sein (höchstens 15 MB). Doppelte erkennt die App an der Rechnungskennung (vodafone:<id>) und am SHA-256.',
			'„Portal aufzeichnen“ merkt sich nur echte Klicks auf Links und Knöpfe als Rolle und Namen (Ziffern als Muster \\d+) und besuchte Seiten als maskierte Pfade. Eingabefelder, Tastendrücke und alles auf Seiten mit Passwortfeld bleiben außen vor; die heruntergeladene Rechnung (ein PDF) wird beim Speichern ein Beleg. Das Rezept liegt als ~/.config/belege/recipes/<portal>.json (0600) auf dem Mac und wird abgelehnt, wenn es eine E-Mail-Adresse, eine IBAN oder fünf Ziffern am Stück enthielte. Der Abruf spielt die Klicks danach ohne Sprachmodell nach.'
		]
	},
	support: {
		link: 'Hilfe & Support',
		title: 'Hilfe & Support',
		contact: 'Fragen und Probleme mit Belege:',
		billing: 'Zahlung und Credits:',
		send: 'Was hilft: was du tun wolltest, was stattdessen passiert ist, und die Diagnose unten. Bildschirmfotos bitte nur ohne echte Buchungen, Beträge, Namen, IBANs oder Belegtexte – lieber mit Beispieldaten.',
		never:
			'Le Space fragt nie nach deinen Wiederherstellungswörtern, deinem Passkey, Schlüsseln, Tokens oder Passwörtern. Wer danach fragt, ist nicht Le Space – schick sie niemandem.',
		security: 'Eine Sicherheitslücke gefunden? Bitte nicht öffentlich melden, sondern an',
		securityPolicy: '– wie es weitergeht, steht in',
		diagnosisTitle: 'Diagnose',
		diagnosisHint:
			'Version, wo die App gerade steht, die letzte Fehlermeldung (Zahlen, Adressen und Zitiertes entfernt) und der Browser – nichts aus deinen Büchern. Lies sie vor dem Senden durch.',
		copy: 'Diagnose kopieren',
		copied: 'Kopiert.',
		copyFailed: 'Kopieren ging nicht – markiere den Text und kopiere ihn selbst.',
		close: 'Schließen'
	},
	footer: {
		verlauf: 'Verlauf',
		madeWith: 'Gebaut mit',
		build: 'Stand',
		releaseExact: 'Veröffentlichte Version – die Notizen stehen im Release auf GitHub.',
		releaseAfter: '{count} Änderungen nach der Version {release}, noch nicht veröffentlicht.',
		source: 'Quellcode',
		privacy: 'Datenschutz & Technik',
		privacyPolicy: 'Datenschutzerklärung',
		imprint: 'Impressum'
	},
	consent: {
		title: 'Bevor du anfängst',
		intro:
			'Le Space Belege bringt deine Bankkonten, Krypto-Wallets und Börsenkonten mit deinen Belegen zusammen – lokal auf deinem Gerät, nicht in einer Cloud. Hier steht, wo deine Daten liegen und was diesen Rechner verlässt – kurz für alle, und mit dem Schalter „Technisch“ im Detail.',
		highlights: {
			local: {
				title: 'Lokal, nicht in der Cloud',
				text: 'Deine Bücher liegen in diesem Browser und auf deinen eigenen Geräten, versiegelt mit deinem Passkey. Le Space betreibt keinen Server, der sie hält.'
			},
			crypto: {
				title: 'Krypto inklusive',
				text: 'Kraken und eigene Wallets – Bitcoin, Ethereum und andere EVM-Chains, Cosmos, Monero – in Euro zum Tageskurs samt Quelle gebucht, wie Bankzahlungen abgeglichen und im DATEV-Export.'
			},
			books: {
				title: 'Bank und Belege, abgeglichen',
				text: 'Kontoumsätze und Belege aus Mail, Upload oder Portalen finden zueinander – jeden Monat ein DATEV-Paket für die Buchhaltung.'
			}
		},
		// How anybody checks that the domain serves the published app (docs/verify.de.md).
		verify: {
			title: 'Ist das die echte App? Prüf es nach.',
			text: 'Jede Version von Belege hat einen Fingerabdruck, die CID, und er steht öffentlich auf GitHub. Du kannst selbst prüfen, ob belege.le-space.de auf genau diese Version zeigt – in einer Minute, ohne etwas zu installieren. Wer mehr will, lädt die App herunter und rechnet den Fingerabdruck nach.',
			link: 'So prüfst du es',
			forged:
				'Öffne die Anleitung am besten selbst auf GitHub (Le-Space/belege): Eine gefälschte App könnte hier auch falsch verlinken.'
		},
		earlyHeading: 'Noch früh.',
		earlyBody:
			'Le Space Belege ist in Entwicklung. Bewahre Kontoauszüge und Belege weiterhin auch anderswo auf.',
		terms: {
			heading: 'Nutzung und Haftung',
			items: [
				'Le Space Belege wird von der Le Space UG (haftungsbeschränkt) kostenlos zur Verfügung gestellt, als freie Software (AGPL-3.0). Es gibt keine Gewähr, dass die App fehlerfrei arbeitet oder dauerhaft erreichbar ist.',
				'Die Le Space UG haftet nur für Vorsatz und grobe Fahrlässigkeit. Die gesetzliche Haftung für Schäden an Leben, Körper und Gesundheit und nach dem Produkthaftungsgesetz bleibt unberührt.',
				'Deine Bücher liegen nur auf deinen Geräten, nicht bei uns. Ihre Sicherung liegt bei dir: Mach Backups, verbinde ein zweites Gerät und bewahre Kontoauszüge und Belege auch anderswo auf.',
				'Belege ist keine Cloud-App: Ohne Backup und ohne zweites Gerät nehmen ein verlorenes Gerät oder gelöschte Websitedaten die Bücher mit. Le Space hat keine Kopie und kann nichts wiederherstellen.',
				'Le Space kennt weder deine Passkeys noch deine Wiederherstellungswörter und kann sie nicht wiederherstellen. Gehen alle verloren, sind Bücher und Backups für immer unlesbar. Sie sicher aufzubewahren liegt allein bei dir.',
				'Belege bereitet deine Buchhaltung vor; es ersetzt weder Buchführung noch Steuerberatung. Prüfe Zuordnungen, ausgelesene Beträge und jeden Export, bevor du ihn weitergibst – auch die KI kann sich irren.',
				'Der DATEV-Export ist noch in Entwicklung, nicht für jede Konstellation geprüft und nicht von DATEV zertifiziert. Prüfe jeden Export selbst oder mit deiner Steuerberatung; Fehler bitte an belege@le-space.de.'
			],
			imprint: 'Impressum',
			privacy: 'Datenschutzerklärung der Le Space UG',
			// Draft (#1053): for the lawyer's review before it is final.
			read: 'Ich habe Nutzung und Haftung gelesen.'
		},
		technicalHeading: 'Unter der Haube',
		// The names of what Belege works with, where they carry words (consent/integrations.js).
		integrationNames: {
			monero: 'Monero (Export der Wallet, nur im Browser gelesen)',
			paperless: 'Paperless-ngx (dein eigenes Archiv, auf diesem Rechner)',
			'aleph-backup': 'Aleph Cloud (Backup über die OrbitDB Storage Bridge)',
			hibiscus: 'Hibiscus (Banken per FinTS/HBCI)',
			camt: 'CAMT.053-Kontoauszüge, z. B. Revolut Business',
			enablebanking: 'Enable Banking (Banken in Europa per PSD2, mit eigener Anwendung)',
			alchemy: 'Alchemy (EVM, mit eigenem Schlüssel)',
			blockscout: 'Blockscout (EVM ohne Schlüssel; Filecoin Pay, auch mit eigenem Schlüssel)',
			'filecoin-pay-index': 'Goldsky (Index von Filecoin Pay)',
			'cosmos-nodes': 'Nym, Nodes Guru, PublicNode, Polkachu, Ecostake (Cosmos-Knoten)',
			'akash-indexer': 'Akash Console (Indexer, ältere Akash-Geschichte)',
			aleph: 'Aleph Cloud (Credits eigener Konten, nur gelesen)',
			coingecko: 'CoinGecko (Kurse)',
			'kraken-rates': 'Kraken (Kurse)',
			ecb: 'Europäische Zentralbank (Referenzkurse von Währungen)',
			cbr: 'Bank of Russia (Rubelkurs; Kreuzkurse über den Rubel)',
			nbk: 'Nationalbank Kasachstans (Tengekurs)'
		},
		// What Belege can do, by category (docs/features.de.md says the same in more words).
		features: {
			title: 'Was Le Space Belege kann',
			more: 'Alle Funktionen, ausführlicher: docs/features.de.md im Quellcode.',
			privacy: {
				name: 'Datenschutz & Speicherung',
				items: [
					'Passkey statt Passwort; jeder Eintrag und jede Belegdatei ist mit einem Schlüssel aus dem Passkey versiegelt.',
					'Alles bleibt in diesem Browser – Le Space betreibt keinen Server für deine Bücher.',
					'Das Netzwerk lässt sich oben jederzeit pausieren, eigene Geräte und Rechnungs-App einzeln an- und ausschalten.'
				]
			},
			payments: {
				name: 'Zahlungen',
				items: [
					'Bankumsätze aus Hibiscus und über Enable Banking (beides über die Bridge) und Kontoauszüge als CAMT.053, etwa von Revolut oder GLS.',
					'Ein Geschäftsjahr nach dem anderen; zusammengehörige Buchungen sind einen Klick entfernt.',
					'Private Zahlungen vom Geschäftskonto markieren, dokumentieren und verrechnen.'
				]
			},
			receipts: {
				name: 'Belege',
				items: [
					'Aus dem Buchhaltungs-Postfach, per Upload, aus einem Ordner und aus Kundenportalen (Vodafone, eigene per Aufzeichnung).',
					'Absender ohne DKIM/SPF warten auf deine Freigabe; Anzeichen für Betrug werden genannt.',
					'Kopien einer Rechnung werden erkannt; für eine Zahlung ohne Beleg gibt es einen Eigenbeleg.'
				]
			},
			matching: {
				name: 'Abgleich',
				items: [
					'Punkte aus Betrag, Rechnungs- und Kundennummer, IBAN, Lieferant und Datum: sichere Paare werden verknüpft, der Rest wird eine Frage.',
					'Umbuchungen zwischen eigenen Konten (auch über Chains und Bridges), Bankgebühren und Erstattungen brauchen keinen Beleg.',
					'Lieferantenkonten für Guthaben- und Sammelabrechnungen; Le Space Belege lernt aus deinen Verknüpfungen.'
				]
			},
			ai: {
				name: 'KI – nur auf Klick (✦)',
				items: [
					'Belege auslesen, im privaten Postfach weitersuchen, einen Beleg, eine Gegenbuchung oder ein Konto vorschlagen, Ungereimtheiten erklären, eine Reise prüfen.',
					'Mit deinem eigenen Modell in der Bridge, nach Schwärzung; Le Space betreibt keine KI.',
					'Verbrauch an Tokens und Kosten im Blick.'
				]
			},
			crypto: {
				name: 'Krypto',
				items: [
					'Kraken und eigene Wallets auf Cosmos-Chains (Nym, Akash), EVM-Chains (Ethereum, Base, …) und Bitcoin.',
					'Jede Buchung in Euro mit Menge und Tageskurs samt Quelle: CoinGecko, Kraken, EZB, DEX-Pool (Uniswap), Handelspreis, Migration oder von Hand.',
					'Swaps – auch über Chains –, Token-Migrationen und Staub; Aleph-Guthaben als Monatsauszug.'
				]
			},
			export: {
				name: 'Buchhaltung & Export',
				items: [
					'Jede Buchung mit SKR-03-Konto und BU-Schlüssel; dein Kontenrahmen lässt sich einlesen.',
					'Monatlich ein ZIP: DATEV-Buchungsstapel (EXTF) für deine Buchhaltung, die Belege als PDF und ein Auszug je Konto.'
				]
			},
			travel: {
				name: 'Reisekosten',
				items: [
					'Reisen mit Belegen, Verpflegungspauschalen nach Zeiten und Ländern, Kilometern (auch im Auto von Familienangehörigen) und Bewirtungen.',
					'Erkannt aus Tickets, Hotelrechnungen und Kalendereinladungen, vorgeschlagen nach Datum und Strecke – angelegt nur auf deinen Klick.',
					'Monatliche Reisekostenabrechnung als nummeriertes PDF, gebucht auf SKR-03-Konten, die Auszahlung ihr zugeordnet.'
				]
			},
			devices: {
				name: 'Geräte & Zusammenarbeit',
				items: [
					'Dieselben Bücher auf Telefon und Rechner; ein Gerät bekommt sie erst, wenn es den Passkey beweist.',
					'Geräte treffen sich über öffentliche Relays, am Relay deiner eigenen Bridge im selben Netz oder ganz ohne Relay per QR-Code – oder über alle, wobei ein neues Gerät nur im eigenen Netz hereinkommt.',
					'Das Telefon nutzt die Bridge des Rechners; Le Space Belege lässt sich als App installieren.',
					'Rechnungs-App (UCEP): Eigenbelege erstellen lassen und bezahlte Rechnungen melden; eine Lese-Freigabe für eine Assistenz.',
					'Mitglieder: Die Buchhaltung arbeitet mit eigenem Passkey in deinen Büchern, unter eigenem Namen, und sichert sie auch.'
				]
			}
		},
		identity: {
			title: 'Identität: dein Passkey',
			simple: [
				'Ohne Passkey geht nichts. Dein Passkey ist deine Identität: Er meldet dich an und schließt deine Bücher auf. Einen Benutzernamen oder ein Passwort gibt es nicht.',
				'Dein Passkey muss eine Zusatzfunktion namens PRF können, aus der der Schlüssel für deine Daten entsteht. Kann er das nicht, bleiben die Bücher zu.',
				'Derselbe Passkey meldet dich auch in der Rechnungs-App unter rechnung.le-space.de an. Dort entstehen eigene Schlüssel, mit denen sie deine Bücher nicht öffnen kann – was diese Seite ausliefert, vertraust du damit aber ebenfalls deinem Passkey an.'
			],
			technical: [
				'Ein WebAuthn-Passkey mit P-256 (ES256), auffindbar gespeichert. Deine DID (did:key:…) ist sein öffentlicher Schlüssel, gebildet von @le-space/orbitdb-identity-provider-webauthn-did. Der private Schlüssel verlässt den Authenticator nie.',
				'Die PRF-Erweiterung (CTAP hmac-secret) ist Pflicht. Liefert der Authenticator kein PRF-Geheimnis, bricht der Start ab; einen unverschlüsselten Ersatzweg gibt es nicht.',
				'Passkey-Abfragen: Anlegen 2, Entsperren 1, Wiederherstellen auf einem neuen Gerät 3, mit Wiederherstellungswörtern öffnen 2.',
				'Die Relying Party des Passkeys ist belege.le-space.de. Ihre Datei /.well-known/webauthn nennt https://rechnung.le-space.de als verwandten Origin (WebAuthn Related Origin Requests; Chrome, Edge und Safari), damit die Rechnungs-App diesen Passkey nutzen kann. Sie fragt das PRF mit einer eigenen Eingabe, ihre PRF-Ausgabe und jeder daraus abgeleitete Schlüssel haben mit den Schlüsseln der Bücher nichts zu tun. An einen Origin binden kann der Browser eine PRF-Eingabe aber nicht: Ein veränderter Build dieser Seite könnte nach Bestätigung des Passkeys die Eingabe von Belege erfragen. Diese Seite wird deshalb wie Belege ausgeliefert: nur ein getestetes Release-Tag, veröffentlicht unter seiner IPFS-CID (Le-Space/invoice, docs/deploy.md).'
			]
		},
		storage: {
			title: 'Speicherung: nur in diesem Browser, immer verschlüsselt',
			simple: [
				'Deine Buchungen, Belege und Einstellungen liegen nur in diesem Browser auf diesem Gerät – nirgends sonst, auch nicht bei uns.',
				'Alles ist verschlüsselt, mit Schlüsseln, die bei jedem Entsperren neu entstehen: Dein Passkey öffnet dafür sein Fach im Tresor deiner Bücher. Die Schlüssel selbst werden nie unversiegelt gespeichert: Abgelegt ist nur der versiegelte Tresor, den dein Passkey oder deine Wiederherstellungswörter öffnen.',
				'Was die Seite zeigt, sehen auch Browser-Erweiterungen, die hier laufen dürfen. Für Belege empfiehlt sich ein eigenes Browserprofil ohne Erweiterungen.'
			],
			loss: 'Verlierst du alle Passkeys deiner Bücher und hast keine Wiederherstellungswörter, verlierst du den Zugang zu deinen Daten. Niemand kann sie dann wiederherstellen, auch wir nicht. Schreib dir deshalb unter Einstellungen → Schlüssel die 24 Wörter auf oder leg einen zweiten Passkey an. Löschst du die Website-Daten dieses Browsers, sind die Daten hier ebenfalls weg.',
			lossHeading: 'Wichtig:',
			keysDoc: 'Wie die Schlüssel funktionieren',
			technical: [
				'Aus der PRF-Antwort des Passkeys leitet HKDF-SHA-256 den AES-GCM-Schlüssel ab, mit dem jede Datenbank versiegelt ist (info belege/db-key/v1), und die Namen der Datenbanken (belege/db-name/v1:<Sammlung>), damit sich keine Adresse aus der DID erraten lässt. Gespeichert wird davon auf deinen eigenen Geräten nichts; der Browser eines Mitglieds hält die Schlüssel, die es bekommen hat, versiegelt in seinem Mitglieds-Tresor (unten).',
				'Kein privater Schlüssel liegt auf dem Gerät: Die Bücher schreiben als eigene Identität, ein Ed25519-Schlüssel, der bei jedem Entsperren aus einem Geheimnis der Bücher entsteht, das wiederum aus derselben PRF-Antwort kommt (belege/books-secret/v1). Er lebt nur im Arbeitsspeicher dieser Sitzung. Der Passkey selbst unterschreibt nichts für die Datenbanken; seine DID steht als Autor in jedem Eintrag.',
				'Gespeichert werden die OrbitDB-Dokumentdatenbanken transactions, receipts, partners, accounts, settings, matches, questions, events und travel, auf Helia mit LevelBlockstore und LevelDatastore in IndexedDB (belege/helia-blocks, belege/helia-data, belege/orbitdb). Jeder Eintrag ist mit AES-GCM verschlüsselt und als Ganzes noch einmal mit einem eigenen Schlüssel (belege/replication-key/v1): Ohne ihn sind weder Inhalt noch Schreiber, Zeitpunkt oder Verweise eines Eintrags lesbar, und die Namen der Datenbanken verraten nicht, was sie enthalten. Belegdateien haben einen eigenen Schlüssel (belege/blob-key/v1).',
				'Im localStorage liegt kein Schlüssel im Klartext und kein Eintrag der Bücher. Lesbar liegen dort: die Angaben zum Passkey (Credential-ID, öffentlicher Schlüssel, DID, PRF-Eingabe); neben den versiegelten Tresoren die Namen, die du deinen Passkeys gegeben hast, ihre Credential-IDs und, bei Büchern, in denen du Mitglied bist, der Name der Bücher; rund zwei Dutzend Einstellungen und Merker dieser Seite – ob der Hinweis gelesen ist, Hell/Dunkel, die Sprache, das Jahr, das Netz (pausiert, eigene Geräte, wo Geräte sich treffen, die geteilte Bridge), welche Bücher ein Entsperren öffnet, was auf- oder weggeklappt ist, Optionen des Exports, das automatische Backup und der Weg, auf dem ein Backup zurückkommt, ob die Bücher schon umgezogen sind und, nach dem Wiederherstellen eines Backups von vor Version 0.22 unter einem anderen Passkey, die DID des Passkeys, der sie damals geschrieben hat; ein Zufallswert dieses Geräts, der nur zusammen mit dem Passkey dessen Peer-Schlüssel ergibt; die Adresse des Relays im eigenen Netz (siehe „Netzwerk“); bei einem Gerät, das mit eigenem Passkey per QR dazukam, ein Merker, dass es seinen Eintrag bei Aleph noch veröffentlicht, sobald die Bücher ihren Tresor dort ablegen; nach „Neue Schlüssel für die Bücher“ die Kennungen deiner eigenen Geräte, die anzuwählen sind, bis sie erreicht sind; für die Zuordnung, je Bücher, wie viele Zahlungen, Belege und Verknüpfungen es gibt und die Zeit der letzten Änderung; vom Wallet-Diagramm nur Hashwerte dessen, was ausgeblendet ist. Versiegelt liegt dort, neben den Tresoren: das Sync-Protokoll der eigenen Geräte (die neuesten 300 Zeilen – welches Gerät, dazu Dateiname, Größe und Datum eines Belegs oder Gegenpartei und Betrag einer Zahlung), unter einem eigenen Schlüssel. Im sessionStorage liegen, für einen Tab und kurz: eine Einladung, die per QR-Link kam, der Einmalcode der Bank auf dem Rückweg von Enable Banking sowie Merker für ein laufendes Zurücksetzen und für das Öffnen anderer Bücher. Bücher aus früheren Versionen können im localStorage noch die Signatur des Passkeys über ihr früheres Identitätsdokument haben.',
				'Der Tresor der Bücher (#406) liegt versiegelt im localStorage: die Wurzel aller Schlüssel unter einem zufälligen Tresorschlüssel, und je Passkey ein Fach mit diesem Schlüssel, versiegelt mit einem Schlüssel aus der PRF-Antwort des Passkeys (AES-256-GCM). Derselbe versiegelte Tresor liegt in den versiegelten Einstellungen der Bücher und gleicht sich mit ihnen zwischen deinen Geräten ab (#962): Ein Passkey, der auf einem Gerät hinzukommt oder entfernt wird, gilt danach auf allen; dafür steht neben jedem entfernten Passkey, wann er entfernt wurde. Wer will, legt ihn zusätzlich bei Aleph ab – gefragt wird einmal nach der ersten Sicherung, und unter Einstellungen → Schlüssel, auch bei nur einem Passkey: versiegelt, unter Adressen, die aus Passkey und Wurzel abgeleitet sind, mit der Credential-ID jedes Passkeys, ohne Namen; unter der Adresse aus der Wurzel dazu das zahlende Aleph-Konto der Backups, versiegelt mit einem Schlüssel aus der Wurzel. So findet ein leeres Gerät mit einem dieser Passkeys Tresor, Konto und Backups. „Neue Schlüssel für die Bücher“ (#627) macht eine neue Wurzel und einen neuen Tresor mit den früheren Wurzeln darin; die Bücher werden im Browser versiegelt gepackt (Schlüssel aus der neuen Wurzel, IndexedDB belege-rekey), in neue Datenbanken übernommen und das Paket danach gelöscht. In die alten Bücher kommt der neue Tresor (books/successor), damit andere Geräte mit einem Passkey darin wechseln. Ein Backup von davor öffnet sich mit der früheren Wurzel; es zählen nur Einträge, die die Bücher von damals signiert haben (Identität und Signatur geprüft), und sie fügen nur Datensätze hinzu, die die heutigen Bücher nicht haben – keine Einstellungen, die Belegdateien neu versiegelt (#628).',
				'Ist dieser Browser Mitglied fremder Bücher, liegt dort zusätzlich ein Mitglieds-Tresor (belege.memberships.v1): der Schlüsselbund und die eigene Wurzel des Mitglieds, versiegelt wie der Tresor der Bücher, mit einem Fach für den Passkey des Mitglieds. Nach jeder Sicherung des Mitglieds liegt er auch bei Aleph, unter einer Adresse aus der PRF-Antwort dieses Passkeys (belege/vault-index/member/v1): versiegelt, ohne Namen, mit dem zahlenden Konto versiegelt unter der Wurzel des Mitglieds.'
			]
		},
		network: {
			title: 'Netzwerk: aus',
			simple: [
				'Le Space Belege verbindet sich mit niemandem. Kein Peer-to-Peer, kein Relay, kein Server: Deine Bücher verlassen diesen Browser nicht.'
			],
			titleDevices: 'Netzwerk: nur eigene Geräte',
			options: 'Einstellungen',
			devices: 'Eigene Geräte synchronisieren',
			devicesText:
				'Deine Bücher und Belege auch auf deinem Telefon oder einem zweiten Rechner mit demselben Passkey. Die Geräte verbinden sich über ein Le-Space-Relay (gefunden über Aleph, siehe „Le-Space-Relays“) und, wo möglich, direkt; alles ist verschlüsselt, bevor es das Gerät verlässt. Die Dateien der Belege holt jedes Gerät im Hintergrund von deinen anderen Geräten, so wie sie gespeichert sind – versiegelt –, damit ein Beleg auch dann aufgeht, wenn das Gerät, auf dem er hinzugefügt wurde, aus ist; nie von der Bridge. Kommt keine direkte Verbindung zustande, laufen die versiegelten Einträge der Bücher über das Relay, die Dateien der Belege nicht. Oder, im Netzwerk-Menü oben unter „Wo sich Geräte treffen“, ohne Relay per QR: Zwei Geräte im selben Netz scannen gegenseitig einen Code und verbinden sich direkt – dann fragt Le Space Belege weder Aleph noch ein Relay noch einen STUN-Server, und der Code zeigt nur die Kennung des Geräts und seine Adressen im lokalen Netz. Oder „Nur im eigenen Netz“: Die Geräte treffen sich am Relay deiner eigenen Bridge (auf dem Rechner mit `pnpm setup:relay` eingerichtet) – dann fragt Le Space Belege weder Aleph noch einen öffentlichen Relay noch einen STUN-Server, und dein Rechner sieht nur die Adressen im lokalen Netz und wann die Geräte verbunden sind. Oder „Beides“: alle drei Wege zugleich, aber ein Gerät, das die Bücher noch nicht kennen, kommt nur per QR oder über den Relay deiner Bridge herein – erst danach auch über die öffentlichen Relays. Ein Gerät bekommt die Bücher erst, wenn es beweist, dass es denselben Passkey hat – oder, mit einem eigenen Passkey, wenn du es auf einem Gerät mit den Büchern zugelassen hast: Nachdem es per QR deine Einladung beantwortet hat, fragt dieses Gerät „Zulassen?“ und gibt ihm erst dann den Tresor, versiegelt mit einem Einmalschlüssel, der nur im Speicher des neuen Geräts liegt; über dieselbe Verbindung verbinden sich danach die Knoten beider Geräte (#962). Das ist die eine Ausnahme davon, dass vor dem Beweis nichts geht: Das neue Gerät, das noch keine Bücher hat, nimmt diesen einen Austausch an, einmal und höchstens zehn Minuten lang; der Relay und andere Peers bekommen nichts davon, auch nicht verschlüsselt. Der Relay sieht, dass zwei Geräte miteinander reden, und ihre IP-Adressen, nie die Datenbanken und nie Inhalte. Gilt für dieses Gerät, ab dem nächsten Entsperren. Auf einem Rechner mit Bridge kannst du sie zusätzlich für deine eigenen Geräte freigeben (Integrationen → Eigene Geräte): Dann nutzt das Telefon Bank, Postfach, KI und Wallets über diesen Rechner – nur die freigegebenen Abfragen, verschlüsselt, der Zugang der Bridge bleibt auf dem Rechner. Oder du koppelst die Bridge per Einladung (Integrationen → Bridge): Dann verbindet sie sich selbst mit denselben Relays, und deine Geräte erreichen sie dort, auch wenn am Rechner kein Browser offen ist. Der Relay sieht dabei nur ihre Kennung und verschlüsselte Daten. Die Bridge bekommt dafür einen eigenen Schlüssel, nie den Schlüssel deiner Geräte, und kommt an keine deiner Bücher.',
			collaboration: 'Zusammenarbeit',
			collaborationText:
				'Mitglieder in deinen Büchern, zuerst die Buchhaltung. Unter Integrationen → Zusammenarbeit macht die Person einen Beitrittscode, und du nimmst sie auf. Wer „schreibt mit“, bekommt die Schlüssel, um deine Bücher zu lesen, darin zu schreiben und sie zu sichern, die Bridge nur, wenn du es ankreuzt; wer „liest mit“, nur die Schlüssel zum Lesen – nie ihre Wurzel, nie deine Passkeys oder Wiederherstellungswörter. Sie schreibt unter eigenem Namen, und ihre Geräte gleichen sich über den Geräte-Sync ab wie deine. Nimmst du ein Mitglied heraus, nimmt kein Gerät der Bücher mehr an, was es danach schreibt, und seine bisherigen Geräte werden abgewiesen. Was es gesehen hat, lässt sich nicht zurücknehmen, und mit seinen Schlüsseln könnte es Späteres lesen, bis du den Büchern neue Schlüssel gibst (Einstellungen → Schlüssel). Chat und Video kommen später.',
			technical: [
				'Im Browser läuft ein libp2p-Knoten, weil OrbitDB einen braucht – ohne Transporte, ohne Bootstrap-Liste und ohne Peer-Discovery. Er kann niemanden anwählen und hört auf keiner Adresse. Nur wenn du Le Space Belege mit deiner Rechnungs-App koppelst, kommt ein zweiter, eigener Knoten dazu, der sich mit einem Relay verbindet (siehe „Rechnungs-App“ unten); an deine Bücher kommt er nicht.',
				'Sein Peer-Schlüssel (Ed25519) entsteht in jeder Sitzung neu und wird nirgends gespeichert.',
				'Mit „Eigene Geräte synchronisieren“ bekommt dieser Knoten die Transporte des Rechnungs-App-Knotens: WebSocket zum Relay, eine Reservierung dort, WebRTC für die direkte Verbindung, dazu gossipsub für OrbitDB. Sein Peer-Schlüssel kommt dann aus dem Passkey und einem Zufallswert dieses Browsers, damit jedes Gerät seine eigene, gleichbleibende Kennung hat. Die Geräte kennen einander über versiegelte Einträge in den Einstellungen (`device:<Kennung>`). Bevor ein Gerät etwas bekommt, beweist es den Passkey: ein HMAC über beide Kennungen mit einem Schlüssel, der aus dem Passkey abgeleitet und nie übertragen wird. Bis dahin beantwortet der Knoten nur identify und den Relay – kein gossipsub, keine OrbitDB-Heads, kein Bitswap, keine Bridge. Danach holt jedes Gerät die Belegdateien, die seine Belege nennen und ihm fehlen, über Bitswap von den verbundenen eigenen Geräten (receipts/prefetch.js), nie durch einen öffentlichen Relay: versiegelte 1-MiB-Blöcke, zwei Dateien zugleich, bis 32 MiB je Datei, eine fehlgeschlagene später noch einmal; nicht, solange das Netz pausiert ist. Die Blöcke der Einträge selbst – versiegelt wie gespeichert – kommen über dasselbe Bitswap auch durch den Relay, wenn es keine direkte Verbindung gibt (sync/books-bitswap.js).',
				'Im Modus „Ohne Relay, per QR“ hat der Knoten den Transport von @le-space/libp2p-webrtc-qr und einen WebSocket, der nur den Knoten der eigenen Bridge auf diesem Rechner erreicht (127.0.0.1 oder ::1) – jede andere Adresse lehnt er ab: keine Relay-Adresse, keine Abfrage bei Aleph. So steht die Bridge dieses Rechners den eigenen Geräten auch ohne Internet zur Verfügung. Einladung und Antwort sind je eine WebRTC-SDP mit nur lokalen Kandidaten (kein STUN), signiert mit dem Peer-Schlüssel des Geräts und gegen die Peer-ID darin geprüft; weil die SDP den DTLS-Fingerabdruck enthält, bindet die Signatur die Verbindung an beide Kennungen, wie sonst Noise. Ein Code gilt zehn Minuten. Der Passkey-Beweis läuft auf dieser Verbindung wie auf jeder anderen. Der Modus liegt versiegelt in den Einstellungen (`network-mode`) und als Kopie in diesem Browser.',
				'Im Modus „Nur im eigenen Netz“ wählt der Knoten den Relay der Bridge per WebRTC-Direct an (`/ip4/<Adresse im lokalen Netz>/udp/<Port>/webrtc-direct/certhash/…`): Der Browser prüft das Zertifikat des Relays über dessen Hash in der Adresse, ohne Zertifizierungsstelle und ohne Installation. Die Bridge lauscht nur auf der einen gewählten Adresse, nie auf allen, und nutzt ein eigenes, zehn Jahre gültiges P-256-Zertifikat, damit die Adresse gleich bleibt. Die Adresse steht versiegelt in den Einstellungen (`lan-relay`) und als lesbare Kopie in diesem Browser (localStorage), weil der Knoten entsteht, bevor die Bücher offen sind: eine Adresse im lokalen Netz, der Port, der Hash des Relay-Zertifikats und die Peer-ID des Relays. Die App holt sie mit der Kopplung von der Bridge. Die Verbindungen zwischen den Geräten nutzen nur lokale Kandidaten (kein STUN), und Noise verschlüsselt sie Ende zu Ende wie beim öffentlichen Relay.',
				'Im Modus „Beides“ hat der Knoten alle Transporte: QR, WebRTC-Direct zum Relay der Bridge, WebSocket zu den öffentlichen Relays. Beweist ein Gerät den Passkey, das die Bücher noch nicht kennen (kein Eintrag `device:<Kennung>`), zählt der Beweis nur auf einer Verbindung, die per QR entstand oder über den Relay der Bridge läuft; auf jedem anderen Weg bricht der Knoten ab, auf beiden Seiten. Wer den Passkey hat, aber nicht im eigenen Netz ist, bekommt so nichts. In jedem Modus gilt außerdem: Ein Gerät, das die Bücher nicht kennen, zählt nur über das eigene Netz oder wenn du es unter „Eigene Geräte“ zulässt; nur Bücher, die noch nie ein anderes Gerät kannten, lassen ihr erstes herein.',
				'Ohne „Eigene Geräte synchronisieren“, mit der Bridge auf diesem Rechner per Code gekoppelt: Ein dritter, kleiner Knoten erreicht nur den Knoten dieser Bridge, per WebSocket auf 127.0.0.1 oder ::1 – kein Relay, keine andere Adresse, er hört nirgends und hält keine Bücher. Sein Peer-Schlüssel ist der dieses Geräts (aus dem Passkey abgeleitet, nirgends gespeichert). Er holt per HTTP die Einladung des Knotens (POST /node/invitation, mit dem Token) – nur für einen Knoten, den diese Bücher noch nie gekoppelt haben, nicht nach „Kopplung lösen“ –, koppelt ihn darüber und ruft die Bridge danach über diesen Stream auf; per HTTP bleiben Kopplung, /health, /lan-relay, Freigaben, das Hochladen eines Backups und die Kundenportale. Während das Netzwerk pausiert ist, wählt er nicht an.',
				'Per Einladung gekoppelt, hat die Bridge einen eigenen libp2p-Knoten (bridge/src/node.js): ein Ed25519-Peer-Schlüssel neben bridge.json, TCP und WebSocket nur auf 127.0.0.1, eine Reservierung an den Relays der Bücher (Circuit Relay v2), kein DHT, keine Peer-Discovery, kein gossipsub. Sie bietet die UCEP-Erweiterung belege-bridge an; über `request` laufen dieselben Kommandos wie über HTTP, außer Kopplung, Freigaben für eine Assistenz, Kundenportale und dem Hochladen eines Backups. Zugelassen ist nur, wer den Schlüssel der Bridge beweist und auf der Geräteliste der Bücher steht. Diesen Schlüssel leitet ein Gerät aus der Wurzel der Bücher ab (belege/bridge-auth/v1 und eine Generation, die mit „Kopplung lösen“ weiterzählt) und übergibt ihn einmal beim Koppeln; die Bridge hält ihn im Schlüsselbund (Konto bridge-auth). Die Geräte nehmen diesen Beweis nur von dieser einen Bridge an und lassen sie an keines ihrer Protokolle – kein gossipsub, kein Bitswap der Bücher, keine OrbitDB-Heads – außer /le-space/bridge-blocks/1.0.0: ein eigenes Bitswap mit einem Speicher nur im Arbeitsspeicher, über das die Bridge große Antworten (Mail-Anhänge, Paperless-Originale) versiegelt abgibt, unter einem Schlüssel nur für diese Antwort. Der Relay sieht die Kennungen der Bridge und der Geräte, Zeitpunkte und Größen, nie Inhalte: Noise verschlüsselt jede Verbindung Ende zu Ende.',
				'Mitglieder (#6): Der Beitrittscode (belege-join:) trägt einen einmaligen x25519-Schlüssel, die DID des Mitglieds aus seiner eigenen Wurzel und die Kennung seines Geräts; nichts davon ist geheim. Das Gerät des Inhabers gibt dieser DID Schreibrecht in jeder Zugriffsliste (OrbitDBAccessController), trägt Mitglied und Gerät versiegelt in die Einstellungen ein und versiegelt den Schlüsselbund für den einmaligen Schlüssel (ECDH, HKDF belege/member-join/v1, AES-256-GCM). Der Schlüsselbund enthält Datenbank-, Replikations-, Belegdatei- und Gerätenachweis-Schlüssel, für ein schreibendes Mitglied den Sicherungsschlüssel und – wenn angekreuzt – die Grundlage des Bridge-Schlüssels, die Namen und Adressen der Datenbanken und die öffentliche Identität der Bücher – nie die Wurzel der Bücher, ihr Geheimnis oder den Tresorschlüssel. Beide Seiten zeigen denselben Fingerabdruck des einmaligen Schlüssels. Herausnehmen (#614) entzieht das Schreibrecht nicht – OrbitDB prüft beim Abgleich auch alte Einträge gegen die aktuelle Liste –, sondern schreibt removed:<DID> mit den Hashes aller bisherigen Einträge des Mitglieds in jede Zugriffsliste; danach gilt ein Eintrag des Mitglieds nur, wenn sein Hash darin steht.',
				'Die Seite lädt keine Schriften, Skripte oder Bilder von Dritten.'
			]
		},
		ai: {
			title: 'KI: wo ein Sprachmodell hilft',
			simple: [
				'Le Space betreibt keine KI und bekommt nichts davon zu sehen. Die Bridge auf deinem Rechner fragt das Sprachmodell, das du selbst einstellst: voreingestellt ein lokales auf deinem eigenen Rechner (Ollama), von dem kein Text hinausgeht; ein öffentliches wie DeepSeek (China) nur, wenn du es wählst. Ist keins eingestellt, läuft nichts davon.',
				'KI hilft nur dort, wo ein Knopf das Zeichen ✦ trägt, und nur, wenn du ihn drückst. Was dabei hinausgeht, steht beim Darüberfahren mit der Maus.'
			],
			usesHeading: 'Mit KI',
			uses: [
				'Belege auslesen: Anbieter, Betrag, Datum, Rechnungs- und Kundennummer aus dem Text eines Belegs, bei Reisekosten auch Art, Strecke, Länder, Flughafencodes, Zeiten, Hotelnächte und ob das Frühstück inklusive ist – und ob es überhaupt ein Beleg ist (Anmelde-Mails und Newsletter nicht). Bei „Auslesen“, „Alle neuen auslesen“, „Beleg hochladen“, „Als Beleg übernehmen“ und „Rechnungen holen“ – und für neue Dateien im freigegebenen Ordner, solange „gleich auslesen“ an ist.',
				'„Mit KI weitersuchen“ im privaten Postfach: Suchwörter und Absender vorschlagen, dann unter den Treffern den Beleg wählen – nach Betreff, Absender-Domain und Dateinamen, nie nach dem Text der E-Mails.',
				'„KI-Vorschlag“ unter „Beleg zuordnen“: unter bis zu 25 deiner Belege den passenden zu einer Buchung nennen – nach Anbieter, Betrag, Datum, Rechnungsnummer und Kurzbeschreibung. Zuordnen tust du.',
				'„KI-Vorschlag“ unter „Als Gegenbuchung verknüpfen …“: unter bis zu 8 Buchungen auf deinen anderen Konten die andere Seite einer eigenen Umbuchung nennen – nach Richtung, Betrag, Menge, Tag, Kontoart, Gegenpartei und Zweck, ohne Adressen, IBANs und Hashes. Verknüpfen tust du.',
				'„Ungereimtheiten erklären“ im Lieferantenkonto: in wenigen Sätzen sagen, was bei einem Lieferanten nicht aufgeht – nach Daten, Beträgen, Zeiträumen und Positionen, ohne Rufnummern, Kunden- und Rechnungsnummern. Gebucht wird nichts.',
				'„Konto vorschlagen“ unter dem Konto einer Zahlung: bis zu zwei Konten aus deinem Kontenplan nennen (dem eingelesenen, sonst der SKR-03-Liste; bis zu 600 Konten), jedes mit kurzer Begründung – nach der Zahlung (Richtung, Betrag, Tag, eigenes Konto, Gegenpartei, Verwendungszweck), ihrem verknüpften Beleg (Aussteller, Art, USt-Sätze, bis zu 20 Positionen) und den Konten, die die Bücher für Anbieter gelernt haben (bis zu 80). „Einsetzen“ füllt das Feld; gebucht wird erst, wenn du es übernimmst.',
				'„Reise prüfen“ auf einer Reise: bis zu sechs Hinweise, was nicht passt oder fehlt – nach Fahrten, Nächten, Grenzübertritten, den ausgelesenen Feldern der Belege (Art, Anbieter, Tag, Ort) und den Rückfragen, ohne Beträge, Nummern, Grund und Notiz. Ungeschwärzt, weil eine ganze Reise ein Bewegungsprofil ist, das Schwärzen nicht verbirgt – daher nur mit einem Modell auf deinem Rechner oder in der attestierten Enklave, an das der Text nach deiner Wahl bei pnpm setup:llm ungeschwärzt geht; bei einem öffentlichen Modell gibt es den Knopf nicht. Geändert, zugeordnet oder gebucht wird nichts.'
			],
			withoutHeading: 'Ohne KI, nach festen Regeln',
			without:
				'Zuordnen mit Punkten, Rückfragen, Sortierung der Suchtreffer, Umbuchungen und Bankgebühren, was der Abgleich aus deinen Entscheidungen lernt, und die Portal-Rezepte. Jede Zuordnung begründet „Warum diese Zuordnung?“.',
			check:
				'Was die KI liefert, prüfst du: Am Beleg stehen das Modell und der gesendete Text, ein KI-Vorschlag wird erst auf deinen Klick übernommen, und der Verlauf nennt jeden Aufruf.',
			technical: [
				'Das Sprachmodell stellst du in der Bridge ein (pnpm setup:llm): jede Schnittstelle im OpenAI-Format (/chat/completions) – per https, oder per http nur auf diesem Rechner (127.0.0.1, localhost), etwa Ollama oder LM Studio. Voreingestellt ist Ollama auf diesem Rechner mit qwen3:4b-instruct-2507-q4_K_M. Ein Anbieter im Internet, etwa DeepSeek (China), nur, wenn du ihn bei pnpm setup:llm wählst – das zeigt vorher Anbieter und Land; eine Bridge, die DeepSeek noch aus der alten Voreinstellung hat, fragt dich einmal.',
				'Vor jedem Aufruf schwärzt die Bridge Namen aus ihrer Liste und deine Firmennamen aus den Einstellungen, Namen nach einer Anrede oder einem Etikett („Herr“, „Ansprechpartner:“, auch in anderen Sprachen und Schriften, etwa „Пассажир:“ oder „Yolcu:“), Passnummern, IBANs und Kartennummern bis auf die letzten vier Stellen, E-Mail-Adressen (von fremden bleibt die Domain), Telefonnummern, Geburtsdaten, Steuernummern, Straßen, Postleitzahlen und Links (nur der Host bleibt). Das begrenzt, was hinausgeht, anonym macht es den Text nicht: Ein Name, der auf keiner Liste steht und hinter keinem Etikett, geht durch, ebenso Anbieter, Beträge, Rechnungsnummern und worum es im Beleg geht. Auch bei einem Modell auf diesem Rechner schwärzt sie, bis du bei pnpm setup:llm bestätigst, dass das Modell auf diesem Rechner selbst läuft (und kein Proxy ist, der den Text an einen Anbieter weiterreicht); danach geht der Text so hin, wie er ist. Bei LibertAI vertraulich, in der attestierten Enklave, schwärzt sie nicht – es sei denn, du wählst es bei pnpm setup:llm. Soll nichts hinausgehen, stell ein Modell auf diesem Rechner ein (etwa Ollama). Die Antworten sind JSON und werden geprüft (Summen, Datumsformate, Kandidatennummern); was nicht passt, wird verworfen.',
				'Der API-Schlüssel liegt im macOS-Schlüsselbund der Bridge, nie im Browser. Das Protokoll der Bridge nennt nur Zahlen, nie Text. Im Verlauf der App stehen Modell, Dauer und Tokens jedes Aufrufs.'
			]
		},
		integrations: {
			title: 'Womit Le Space Belege arbeitet',
			simple:
				'Banken, Börsen und Blockchains, deren Buchungen Le Space Belege liest, und die Dienste, die es dafür fragt – nur wenn du sie einrichtest oder benutzt. Die Logos sind in die App eingebaut; dieser Dialog lädt nichts von fremden Servern.',
			groups: {
				banks: 'Banken und Kontoauszüge',
				exchanges: 'Börsen',
				archives: 'Dokumentenarchive',
				chains: 'Blockchains (eigene Wallets)',
				data: 'Daten- und Kursquellen',
				explorers: 'Block-Explorer (nur als Link)',
				ai: 'KI-Modelle (du wählst eins)',
				backup: 'Backup (versiegelt, nur auf deinen Klick)',
				portals: 'Kundenportale',
				apps: 'Verbundene Apps'
			},
			marks:
				'Marken und Logos gehören ihren Inhabern; sie zeigen nur, womit Le Space Belege zusammenarbeitet. Logos: Simple Icons (CC0).'
		},
		services: {
			title: 'Externe Dienste',
			simple: ['Nur wenn du sie benutzt, und nur mit dem, was hier steht.'],
			leaves: 'Was den Rechner verlässt:',
			bridge: {
				name: 'Bridge auf diesem Rechner (127.0.0.1)',
				text: 'Holt Umsätze aus Hibiscus und Belege aus deinem Postfach oder deinem Paperless-ngx. Bei der App kommen nur Konten an, die du auf der Bridge freigegeben hast, und aus deinem Postfach die E-Mails an die Buchhaltungsadresse – vom Rest nur die Treffer einer Suche, die du für eine Zahlung startest („Im privaten Postfach suchen“, „Mit KI weitersuchen“).',
				leaves:
					'Die Bridge fragt dein Postfach (IMAP) ab und schickt zum Auslesen geschwärzten Text an das Sprachmodell (siehe unten). Für die Suche nach dem Beleg einer Zahlung schickt sie dem Mailserver die Suchwörter (Anbieter, Schreibweisen des Betrags, den Zeitraum) für das ganze Postfach – Spam eingeschlossen, Papierkorb und Entwürfe nicht – und liest nur die Treffer. Aus einer Kalendereinladung (.ics) übernimmt sie nur Titel, Ort und Zeiten – keine Teilnehmer, keinen Veranstalter, keine Links. Die Verbindung zu deiner Bank (FinTS) baut Hibiscus auf. Paperless-ngx fragt die Bridge nur auf diesem Rechner oder über https ab, mit einem Token aus dem Schlüsselbund; sie holt dort neue Dokumente und deren erkannten Text.',
				technical:
					'Die Bridge hört nur auf 127.0.0.1 (Port 8765) und startet auf keiner anderen Adresse. Gekoppelt wird mit einem Einmalcode; das Bearer-Token liegt verschlüsselt in den Einstellungen der App, auf der Bridge nur sein Hash. CORS lässt nur die eingetragenen App-Adressen zu, der Host-Header muss 127.0.0.1 oder localhost sein. Das Zertifikat von Jameica ist gepinnt; Hibiscus-Passwort, IMAP-Token und API-Schlüssel liegen im macOS-Schlüsselbund. Konten ohne freigegebene IBAN-Endung werden gar nicht erst abgefragt. Jeden Mailordner öffnet die Bridge nur lesend – mit einer Ausnahme: Bestätigst du in der App, dass eine Mail in den Papierkorb soll, verschiebt sie diese eine Mail in den Papierkorb des Postfachs (verschoben, nicht gelöscht). Eine ganze Mail, ein Anhang und dieses Verschieben gehen nur bei einer Mail an die Buchhaltungsadresse; ein Anhang und das Verschieben auch bei einem Treffer der Suche.'
			},
			camt: {
				name: 'Kontoauszug-Import (CAMT.053)',
				text: 'Die Datei wird nur hier im Browser gelesen.',
				leaves: 'Nichts. Die Datei wird nicht hochgeladen.',
				technical:
					'Gelesen mit DOMParser im Browser. Vom Konto bleiben die letzten vier Stellen der IBAN und ein Hash davon.'
			},
			enableBanking: {
				name: 'Enable Banking (Banken ohne Hibiscus)',
				text: 'Wenn eingerichtet: Die Bridge verbindet über deine eigene Enable-Banking-Anwendung Banken, die Hibiscus nicht abruft. Die Freigabe gibst du auf der Seite deiner Bank.',
				leaves:
					'An Enable Banking: welche Bank du verbindest, nach deiner Freigabe deine Konten (IBAN, Name, Währung) und die Umsätze der Konten, die du in die Bücher holst – sie laufen über seine Server. Dazu die IP-Adresse dieses Rechners. Dein Bank-Passwort sehen weder Belege noch die Bridge.',
				technical:
					'Ein Kontoinformationsdienst (AIS) nach PSD2. Nur die Bridge spricht mit api.enablebanking.com; jede Anfrage ist mit dem Schlüssel deiner Anwendung signiert (RS256-JWT). Schlüssel und Sitzungen liegen versiegelt neben der Konfiguration der Bridge, nie im Browser und nicht in den Büchern; die App bekommt von einem Konto nur die letzten vier Stellen der IBAN. Der Browser geht nur zur Bank und zurück nach /integrationen/bank/verbunden. Der Einmal-Code der Bank steht dabei in der Adresse und geht so auch über das Gateway, das die Seite ausliefert; ohne den Schlüssel ist er wertlos, und die Seite nimmt ihn sofort aus der Adresse. Nur Konten, deren IBAN-Endung in der Bridge freigegeben ist (pnpm setup:enablebanking -- --accounts), verlassen die Bridge, und geholt wird nur auf deinen Klick. Eine Freigabe gilt höchstens 180 Tage; „Trennen“ beendet sie bei Enable Banking.'
			},
			backup: {
				name: 'Backup bei Aleph Cloud',
				text: 'Wenn eingerichtet und nur auf deinen Klick: alles, was Le Space Belege hält, versiegelt mit einem Schlüssel aus deinem Passkey, als eine Datei bei Aleph Cloud.',
				leaves:
					'An Aleph, direkt aus diesem Browser: die versiegelte Datei, an die Aleph-API zusammen mit dem Auftrag. Unterschreibt die Bridge, geht die Datei über die Bridge auf diesem Rechner an Aleph, oder aus dem Browser an Alephs IPFS-Host, wenn die Bridge sie nicht annehmen kann (Aleph sieht ihre Größe und die IP-Adresse dieses Computers, nicht den Inhalt). An die Aleph-API: ein unterschriebener Auftrag, der die Datei nennt – vom eigenen Schlüssel dieses Browsers, sobald das Konto der Bridge ihn freigegeben hat, bis dahin von der Bridge; dazu Abfragen der Freigabe, der Credits und der Backups dieses Kontos, mit seiner Adresse. Zum Wiederherstellen holt der Browser die versiegelte Datei über ihre CID von Alephs Gateway. Bleibt das Gateway 15 Sekunden still oder schaltest du „Erst Alephs Gateway“ aus, holt der Browser sie selbst über IPFS: Er fragt das öffentliche Routing (cid.contact und delegated-ipfs.dev), wer die CID hält, und verbindet sich mit Alephs IPFS-Knoten und den genannten Knoten – jeder von ihnen sieht die CID und die IP-Adresse dieses Geräts. „Wer hält es?“, nur auf deinen Klick: Das IPFS-Routing (delegated-ipfs.dev) wird gefragt, wer die CID des Backups anbietet, Aleph nach seinen Kernknoten und ipwho.is, wo die IP-Adressen der gefundenen Knoten liegen; alle drei sehen die IP-Adresse dieses Geräts.',
				technical:
					'Das CAR aller Datenbank-Blöcke (Einträge schon versiegelt, Manifeste, Access-Controller, Identitäten der Schreiber) und der versiegelten Blöcke jeder Belegdatei wird noch einmal mit AES-256-GCM versiegelt, unter einem Schlüssel aus dem PRF des Passkeys (HKDF, belege/backup-key/v1). Upload: POST https://ipfs.aleph.cloud/api/v0/add, ohne Schlüssel. Die STORE-Nachricht (personal_sign, Kanal BELEGE-BACKUP, bezahlt mit Credits des Kontos der Bridge) unterschreibt ein secp256k1-Schlüssel, den dieser Browser selbst erzeugt und versiegelt in den Einstellungen hält – sobald das Konto ihn in seinem security-Aggregat freigegeben hat (pnpm setup:aleph -- --authorize); bis dahin der Schlüssel der Bridge (pnpm setup:aleph, im Schlüsselbund). Aleph bewahrt die Datei auf, solange das Konto Credits hat. Die Backups listet die Nachrichten-API von Aleph (api2.aleph.im) über owners=<Konto>.'
			},
			credits: {
				name: 'Le Space Credits (credits.le-space.de, Stripe)',
				text: 'Erst wenn du es unter Integrationen → Aleph einschaltest: Guthaben für die Angebote von Le Space für Belege (heute die gehostete Bridge), aufgeladen mit Karte.',
				leaves:
					'An credits.le-space.de (Le Space): die Adresse des Aleph-Schlüssels deiner Bücher, mit jeder Anfrage unterschrieben, und die IP-Adresse dieses Geräts – für Guthaben, Käufe, deine Zustimmung zu den Geschäftsbedingungen, Kündigungen, Widerrufe und Erstattungen. Beim Aufladen an Stripe, in einem Fenster von credits.le-space.de: Karte, E-Mail und Rechnungsanschrift, wie Stripe sie für die Zahlung, die Rechnung und die Steuer braucht; Stripe führt dich als Kunden mit der Adresse des Aleph-Schlüssels. Nie deine Bücher, nie ein Beleg.',
				technical:
					'Jede Anfrage trägt X-LS-Address, X-LS-Timestamp und eine personal_sign-Signatur (EIP-191) über ls-credits/v1, Methode, Pfad, Produkt belege, Adresse und Zeit; der Dienst nimmt jede Zeit nur einmal und nur fünf Minuten lang an. Der Schlüssel ist der secp256k1-Schlüssel, den Belege für das Backup macht und versiegelt in den Einstellungen hält; er verlässt den Browser nicht. Stripes Skript läuft nicht auf belege.le-space.de: Die Zahlungsseite liegt auf credits.le-space.de (/pay) und wird hier nur eingerahmt; das Client-Secret steht im Fragment der Adresse und erreicht kein Server-Log. Die Seite meldet „bezahlt“ per postMessage; Belege glaubt nur dem Guthaben, das es danach signiert abfragt. Bezahltes Guthaben verfällt nicht; das Restguthaben erstattet Le Space auf Anfrage.'
			},
			hostedBridge: {
				name: 'Gehostete Bridge (Aleph Cloud, vertrauliche VM, AMD)',
				text: 'Erst wenn du unter Integrationen → Bridge eine gehostete Bridge startest oder entsperrst: die Bridge in einer vertraulichen VM (AMD SEV-SNP) bei Aleph, die dein Browser vorher attestiert.',
				leaves:
					'An Alephs Knotenliste (crns-list.aleph.sh): die Abfrage, welche Knoten eine vertrauliche VM starten können. An Alephs API (api2.aleph.im, antwortet sie nicht: api.aleph.im): beim Starten die INSTANCE und die Freigabe von Port 443, beim Stoppen ein FORGET – mit „Selbst beenden“ schickt die VM ein FORGET, das dieser Browser für genau sie unterschrieben hat, selbst an Alephs API –, alle signiert mit dem Aleph-Schlüssel der Bücher und bezahlt aus seinen Credits oder, mit einem Paket, von Le Spaces Konto nur für diese Bücher – bei Aleph öffentlich, wie jede Aleph-Nachricht, ohne Inhalt deiner Bücher. Mit einem Paket an credits.le-space.de (Le Space): die unterschriebene Bitte, den Schlüssel der Bücher für dieses Konto freizugeben, die Wahl des Pakets, bezahlt vom Guthaben, und beim Entsperren die unterschriebene Abfrage des Guthabens, die dieses Konto nennt. An den Knoten, den du wählst (die Adresse seines Betreibers in Alephs Liste): dass er die VM starten soll, und Abfragen nach ihrem Stand. An Alephs API und IPFS (ipfs.aleph.im): Abfragen nach der INSTANCE, nach den VMs, die der Aleph-Schlüssel der Bücher gestartet hat, und nach Alephs SEV-SNP-Laufzeit; die Laufzeit (öffentlich, etwa 15 MB) bleibt danach im Cache dieses Browsers. An AMDs Schlüsseldienst (kdsintf.amd.com): Abfragen nach dem Zertifikat des Prozessors und nach AMDs Sperrliste. An den Relay mit /attest: die verschlüsselte Verbindung zur VM, der Relay sieht nur Größen und Zeiten. Nur wenn du mit dem Aleph-Schlüssel der Bücher zahlst und „Bridge-Image bauen“ drückst: an Alephs API ein V-PROGRAM für einen Build-Dienst (bei Aleph öffentlich, wie jede Aleph-Nachricht) und danach sein FORGET, über die Le-Space-Relays mit /attest an diesen Build-Dienst, erst nach bestandener Attestierung, die Passphrase deines eigenen Images, und zurück das damit versiegelte Image (knapp 1 GB, ohne die Passphrase nicht lesbar); das versiegelte Image mit einer STORE-Nachricht an Alephs API, bezahlt vom Aleph-Schlüssel der Bücher. An die VM selbst, erst nach bestandener Attestierung: die Passphrase des Images, der Schlüssel der Bridge, ihre Peer-ID, die Relays und die Geräte dieser Bücher sowie mit „Selbst beenden“ die Einstellung und ihr unterschriebenes FORGET, die Konten und Einstellungen, die du für die gehostete Bridge hältst (Mail, Kraken, Paperless, Alchemy, Enable Banking und, nur wenn es in LibertAIs attestierter Enklave läuft, das Sprachmodell mit seinem Schlüssel; Integrationen → Bridge), unterschrieben mit dem Aleph-Schlüssel der Bücher. Danach erreichen deine Geräte die Bridge über die Relays und unter dem Namen der VM bei 2n6.me. Le Space sieht dabei keinen Schlüssel.',
				technical:
					'Vor dem Senden prüft der Browser: Die INSTANCE ist vom Aleph-Schlüssel der Bücher bezahlt oder von Le Spaces Konto für diese Bücher (das der Schlüssel der Bücher in dessen security-Aggregat vertritt), startet das veröffentlichte Image (sein STORE) und nagelt die Messung fest, die der Browser selbst aus Alephs veröffentlichter Laufzeit und der Adresse des Schlüssels der Bücher berechnet – auch wenn Le Space zahlt, nennt die Messung ihn, und nur er entsperrt. Dann beweist die VM diese Messung im RA-TLS-Handshake (AMD-Signatur, an ihren TLS-Schlüssel gebunden) und mit einem frischen Bericht zu einer Zufallszahl des Browsers (@le-space/attest-wasm). Die Secrets landen im Speicher der VM, nicht auf ihrer Platte; nach einem Neustart attestiert der Browser wieder. Geprüft ist damit, welches Abbild läuft, nicht was es tut; ein unabhängiges Audit gibt es noch nicht.'
			},
			nearBridge: {
				name: 'Gehostete Bridge auf Phala (Intel TDX), über NEAR – Testnet',
				text: 'Erst wenn du sie unter Integrationen → Bridge startest: die Bridge in einer vertraulichen VM bei Phala, gestartet über einen Vertrag auf dem NEAR-Testnet, der die Attestierung der VM prüft, bevor dein Browser ihr etwas schickt.',
				leaves:
					'An einen NEAR-RPC (rpc.testnet.fastnear.com): das NEAR-Konto deiner Bücher (eigens für sie angelegt, nicht deine Wallet), sein Guthaben, die Ansicht des Vertrags sowie Start und Stopp, signiert mit dem Schlüssel dieses Kontos – auf NEAR öffentlich, wie jede Transaktion. An den Launcher von Le Space (bridge-launcher.le-space.de): der Start, an die VM verschlüsselt, sodass der Launcher ihn nicht lesen kann, und nach der Attestierung, womit die Bridge startet – ihr Schlüssel dieser Bücher, ihr eigener Peer-Schlüssel, die Relays und deine Geräte sowie die Konten und Einstellungen, die du für die gehostete Bridge hältst, das Sprachmodell nur in LibertAIs attestierter Enklave –, versiegelt an den eigenen Schlüssel der VM; beides signiert mit dem NEAR-Schlüssel der Bücher. Der Launcher legt die VM bei Phala mit dem Konto von Le Space an und löscht sie wieder; er sieht keinen Schlüssel. Danach erreichen deine Geräte die Bridge über die Relays.',
				technical:
					'Vor dem Start prüft der Browser die Signatur von Phalas Schlüsseldienst (KMS, sein Schlüssel hier festgenagelt) über den Env-Schlüssel der VM. Der Vertrag prüft das TDX-Quote der VM (Intel DCAP), die Messungen und den Compose-Hash, die der Besitzer freigegeben hat, die Maschine und den Hash des Intake-Schlüssels der VM in den Berichtsdaten des Quotes; nur für diesen Schlüssel versiegelt der Browser die Secrets (X25519, HKDF-SHA256, AES-256-GCM, gebunden an die Bücher und den Start). Die VM steht vorerst in Phalas Region US-West. Geprüft ist damit, welches Abbild läuft, nicht was es tut; ein unabhängiges Audit gibt es noch nicht.'
			},
			deepseek: {
				name: 'Sprachmodell – voreingestellt Ollama auf diesem Rechner; DeepSeek (China), ein anderer Anbieter oder LibertAI vertraulich nur, wenn du es wählst (Belege auslesen, KI-Suche)',
				text: 'Das Modell, das du in der Bridge einstellst. Nur bei Knöpfen mit ✦ (siehe „KI“ oben).',
				leaves:
					'Beim Auslesen der geschwärzte Text eines Belegs; bei „Mit KI weitersuchen“ Gegenpartei und Verwendungszweck sowie Betreff, Absender-Domain und Dateinamen der Treffer, geschwärzt. Mit Ollama, der Voreinstellung, verlässt nichts diesen Rechner. Ein Anbieter im Internet nur, wenn du ihn wählst: Bei DeepSeek stehen die Server in China, außerhalb der EU. Mit LibertAI vertraulich (TEE) läuft das Modell in einer Enklave auf Aleph Cloud, die die Bridge vor jedem Verbindungsaufbau prüft (AMD-Signatur, festgenagelte Messung); der Text endet erst in der Enklave, LibertAI sieht die IP-Adresse dieses Macs oder der gehosteten Bridge, Größen und Zeiten, nicht den Text. Eine gehostete Bridge nutzt nur dieses Modell, geprüft wie auf dem Mac. Geprüft ist damit, welches Abbild läuft, nicht was es tut, und für vertrauliche GPUs auf Aleph gibt es noch kein unabhängiges Audit. Der Text geht ungeschwärzt hinein, es sei denn, du wählst bei pnpm setup:llm das Schwärzen. Unser Rat derzeit: ein lokales Modell, oder LibertAI vertraulich.',
				technical:
					'Die Bridge schickt nur die Textebene eines PDFs (oder den Text einer E-Mail) mit Betreff und Absender, nachdem sie Namen aus ihrer Liste und deine Firmennamen aus den Einstellungen, Namen nach einer Anrede oder einem Etikett („Herr“, „Ansprechpartner:“, auch in anderen Sprachen und Schriften, etwa „Пассажир:“ oder „Yolcu:“), Passnummern, IBANs und Kartennummern bis auf die letzten vier Stellen, E-Mail-Adressen (von fremden bleibt die Domain), Telefonnummern, Geburtsdaten, Steuernummern, Straßen, Postleitzahlen und Links (nur der Host bleibt) geschwärzt hat – nie die Datei selbst. Das begrenzt, was hinausgeht, anonym macht es den Text nicht: Ein Name, der auf keiner Liste steht und hinter keinem Etikett, geht durch, ebenso Anbieter, Beträge, Rechnungsnummern und worum es im Beleg geht. Soll nichts hinausgehen, stell ein Modell auf diesem Rechner ein (etwa Ollama). DeepSeek betreibt seine Server in China. Der API-Schlüssel liegt im macOS-Schlüsselbund der Bridge, nie im Browser. E-Mails von Absendern ohne bestandene DKIM/SPF-Prüfung liest die Bridge erst nach deiner Freigabe aus.'
			},
			portals: {
				name: 'Kundenportale (Vodafone)',
				text: 'Ein Browser auf diesem Mac meldet sich in deinem Kundenkonto an und lädt nur die Rechnungen herunter – nur wenn du „Anmelden“ oder „Rechnungen holen“ drückst.',
				leaves:
					'Deine Anmeldung beim Portal (Vodafone) und die Abrufe der Rechnungsseiten, direkt von diesem Mac. Die Sitzung bleibt in einem Browserprofil auf dem Mac; ein Passwort nur, wenn du es im Schlüsselbund hinterlegst.',
				technical:
					'Die Bridge startet ein eigenes Chromium (Playwright) mit einem Profil pro Portal unter ~/.config/belege/portals/<portal>/profile (Verzeichnis 0700), nicht deinen Alltags-Browser. Beim ersten Mal (und wenn die Sitzung abläuft) öffnet es ein sichtbares Fenster: Du meldest dich an, Codes (SMS, E-Mail) und Sicherheitsprüfungen gibst immer du ein. Danach holt es die Rechnungen ohne Fenster. Ein optionales Passwort (pnpm setup:portal vodafone) liegt im macOS-Schlüsselbund und wird nur in das Anmeldeformular des Portals getippt. Nur PDFs (nach ihren Bytes, höchstens 15 MB) kommen in der App an. Kein Sprachmodell, keine Bildschirmfotos; das Protokoll nennt nur den Schritt, der scheiterte. Wer dein macOS-Konto benutzen kann, kann auch die Sitzung im Profil benutzen: FileVault einschalten, „Abmelden“ löscht das Profil. Die Nutzungsbedingungen eines Portals können automatisierten Zugriff einschränken.'
			},
			blockchain: {
				name: 'Blockchain-Abfrage (Nym/Cosmos, Ethereum/EVM, Bitcoin, Filecoin, NEAR, Solana, Hedera)',
				text: 'Nur für eigene Wallets, die du unter Integrationen einträgst, und nur wenn du „Synchronisieren“ drückst: Die Bridge fragt einen öffentlichen Knoten nach den Überweisungen und dem Bestand der Adresse.',
				leaves:
					'Die Adresse der Wallet und die IP-Adresse dieses Macs – an den Betreiber des Knotens: voreingestellt Nym (rpc.nymtech.net) für Nyx, PublicNode für Akash (für die ältere Geschichte zusätzlich den Akash-Indexer console-api.akash.network, betrieben vom Akash-Team; er sieht auch, nach welchen Transaktionen die Bridge fragt und, wenn zu einem Tausch aus einer anderen Chain die Ankunft fehlt, um welche Zeit sie danach sucht), Blockscout für Ethereum, Base, Arbitrum, Optimism und Polygon – oder Alchemy, wenn du einen Alchemy-API-Schlüssel eingerichtet hast –, oder den Knoten, den du selbst einträgst; die Karte nennt dafür weitere öffentliche (Nodes Guru für Nyx, Polkachu und Ecostake für Akash, blockstream.info für Bitcoin), die nur gefragt werden, wenn du einen davon einträgst. Der Betreiber kann daraus ablesen, dass diese Adresse zu dir gehört; Alchemy ordnet die Abfragen zudem deinem Alchemy-Konto zu. Hat ein Token keinen CoinGecko-Kurs, fragt die Bridge Alchemy außerdem nach seinem Uniswap-Pool im Block der Buchung, für einen Bilanzstichtag in den Blöcken um den Stichtag – Alchemy sieht dann den Token-Vertrag und den Block. Bei Bitcoin fragt die Bridge mempool.space (oder deinen eigenen Esplora-Server) nach jeder Adresse, die sie aus deinem Kontoschlüssel ableitet, kurz nacheinander von derselben IP, und nach der Adresse, von der ein Eingang kam (wie viele Transaktionen sie hat): Der Betreiber kann daraus schließen, dass alle diese Adressen zusammengehören. Liest du mehrere Bitcoin-Wallets, kommen ihre Abfragen von derselben IP: Er kann dann auch die Wallets miteinander verknüpfen. Den Kontoschlüssel selbst bekommt er nicht. Bei Filecoin fragt die Bridge Filfox (filfox.info) nach der Adresse. Für Filecoin Pay, nur wenn du unter „Eigene Wallets“ eine Filecoin-Wallet prüfst oder ihren Verbrauchsnachweis erstellst: die Adresse der Wallet an den Index der Filecoin-Pay-Macher bei Goldsky (api.goldsky.com), an Blockscout (filecoin.blockscout.com – oder api.blockscout.com, wenn du einen Blockscout-API-Schlüssel eingerichtet hast; Blockscout ordnet die Abfragen dann deinem Blockscout-Konto zu) und, wo Blockscout nicht antwortet, an Filfox; jeder von ihnen sieht dazu die IP-Adresse dieses Macs. Bei NEAR fragt die Bridge NearBlocks (api.nearblocks.io) nach den Buchungen des Kontos und einen Archivknoten von FastNEAR (archival-rpc.mainnet.fastnear.com) nach dem Bestand; beide sehen den Kontonamen. Bei Solana fragt die Bridge den öffentlichen RPC-Knoten von Solana (api.mainnet-beta.solana.com) – oder Helius (mainnet.helius-rpc.com), wenn du einen Helius-API-Schlüssel eingerichtet hast – nach der Adresse und nach jedem ihrer Token-Konten, kurz nacheinander von derselben IP: Der Betreiber kann daraus schließen, dass diese Konten zu dir gehören; Helius ordnet die Abfragen zudem deinem Helius-Konto zu. Bei Hedera fragt die Bridge den öffentlichen Mirror Node des Hedera-Hauptnetzes (mainnet.mirrornode.hedera.com, betrieben von Hedera) nach den Buchungen und dem Bestand des Kontos; er sieht die Konto-ID (oder die EVM-Adresse, unter der du das Konto einträgst). Den Mirror Node des Testnetzes (testnet.mirrornode.hedera.com) fragt die Bridge nicht. Für Aleph Cloud, nur wenn du unter Integrationen „Eigene Ethereum-Adressen bei Aleph prüfen“ einschaltest oder ein Aleph-Konto einträgst: jede dieser Adressen an Aleph (api2.aleph.im), nur gelesen – Aleph kann daraus schließen, dass sie zusammengehören.',
				technical:
					'Gefragt wird per HTTPS: bei Cosmos-Chains die CometBFT-RPC (tx_search nach transfer.sender und transfer.recipient, header, status) und die REST-API (Bestand), bei Akash für die ältere Geschichte der Indexer (addresses/<Adresse>/transactions, transactions/<Hash>, und für die fehlende Ankunft eines Tauschs blocks/<Höhe> der Minuten nach dem Senden), bei EVM-Chains die Etherscan-kompatible API von Blockscout (txlist, txlistinternal, tokentx, balance) oder, mit Schlüssel, Alchemy (alchemy_getAssetTransfers, Quittungen, Nonce, Bestand; interne Transaktionen auf Arbitrum und Optimism weiter bei Blockscout; für einen Token ohne CoinGecko-Kurs eth_call an die Uniswap-Factories (V2, V3) und den StateView von Uniswap V4 nach seinen Pools gegen ETH und USDC im Block der Buchung oder, für einen Bilanzstichtag, in den Blöcken um den Stichtag (gefunden mit eth_getBlockByNumber); es zählt der tiefste, wenn er auf der ETH- oder USDC-Seite mindestens 3.000 € hält). Der Alchemy-Schlüssel liegt im macOS-Schlüsselbund der Bridge (pnpm setup:alchemy) und steht nur in der Adresse der Anfragen an Alchemy – nie im Browser, nie im Protokoll. Die App schickt die Adresse im Rumpf einer Anfrage an die Bridge, nie in einer URL (an Blockscout geht sie, wie dessen API es verlangt, in der Abfrage-URL); das Protokoll der Bridge nennt nur Zahlen. Kein privater Schlüssel, keine Signatur: die Adresse ist öffentlich, die Liste deiner Wallets liegt verschlüsselt in deinen Büchern, nicht in der Bridge. Gebucht werden nur Assets aus der Liste der Chain (NYM, NYX, AKT, ETH, POL, USDC mit geprüftem Vertrag); andere Token werden gezählt und ausgelassen. Bei Bitcoin gibt es zu jeder Wallet einen Kontoschlüssel (xpub, ypub oder zpub); er kann nichts ausgeben, zeigt aber alle Adressen und Zahlungen. Trägst du ihn in der App ein, liegt er in den Einstellungen, die nur der Inhaber der Bücher öffnet, noch einmal versiegelt (wallets/bitcoin-keys), und die App schickt ihn bei jedem Abruf dieser Wallet im Rumpf der Anfrage an die Bridge – auch an eine gehostete, wenn du eine nutzt –, die ihn nur für diesen Abruf im Speicher hält, nicht speichert und nicht protokolliert. Legst du ihn stattdessen mit pnpm setup:bitcoin ab, liegt er im Schlüsselbund der Bridge, und die App kennt nur seinen Fingerabdruck. Die Bridge leitet aus dem Schlüssel die Adressen ab (bis 20 unbenutzte in Folge; bei Empfangsadressen bis zu 200, wenn du die Vorausschau so einstellst) und fragt deren bestätigte Transaktionen ab (Esplora-API: address, address/txs/chain), dazu bei einem Eingang die Zahl der Transaktionen des Absenders (address) und die aktuelle Blockhöhe für die Bestätigungen (blocks/tip/height). Mitglieder sehen die Wallet, ihren Fingerabdruck und ihre Buchungen, nicht den Schlüssel. Bei Filecoin die öffentliche API von Filfox (address, address/transfers; die Adresse steht in der Abfrage-URL), ohne Schlüssel; Senden, Empfangen und die Gebühren einer Nachricht kommen von dort, die Nachrichten-CID ist der Hash. Für Filecoin Pay (nur USDFC) der Index der Macher (ein Subgraph bei Goldsky, per GraphQL: userTokens, rails, settlements, oneTimePayments nach der Adresse des Zahlers) und die Ereignisse des Zahlungsvertrags bei Blockscout (getLogs für DepositRecorded und WithdrawRecorded; antwortet der Index nicht, auch RailCreated, RailSettled, RailOneTimePaymentProcessed und der Bestand per eth_call). Der Blockscout-Schlüssel liegt im macOS-Schlüsselbund der Bridge (pnpm setup:blockscout) und geht nur an api.blockscout.com, im Kopf der Anfrage – in keiner URL, nie im Browser, nie im Protokoll. Was ein Zahler selbst über Rails einnimmt, liest die Bridge nicht. Bei NEAR die API von NearBlocks (v3: accounts/<Konto>/txns und ft-txns; der Kontoname steht in der Abfrage-URL), ohne Schlüssel, und die JSON-RPC eines Archivknotens von FastNEAR (view_account und ft_balance_of für den Bestand, EXPERIMENTAL_tx_status für das, was eine Speicher-Einlage behielt); gebucht werden NEAR und USDC (Circles Vertrag), der Transaktions-Hash ist derselbe, den eine Börse für eine Auszahlung nennt. NEAR, das in den inneren Quittungen einer fremden Transaktion ankommt (etwa die Auszahlung eines Staking-Pools), liest die Bridge noch nicht. Bei Solana die JSON-RPC des Knotens (getBalance, getTokenAccountsByOwner, getSignaturesForAddress, getTransaction; die Adresse steht im Rumpf der Anfrage), ohne Schlüssel und gedrosselt, oder mit dem Helius-Schlüssel aus dem macOS-Schlüsselbund der Bridge (pnpm setup:helius; er steht nur in der Adresse der Anfragen an Helius, nie im Browser, nie im Protokoll); gebucht werden SOL, EURC und USDC (Circles Mints), gewickeltes SOL als SOL, ein anderes Token nur, wenn die Wallet es selbst gesendet hat – unter seiner Mint-Adresse und ohne Wert; die Gebühr einer Transaktion, die die Wallet bezahlt hat, und die Rent für ein Token-Konto sind eigene Buchungen. Ein Token-Konto, das schon geschlossen ist, findet die Bridge nicht mehr. Bei Hedera die REST-API des Mirror Nodes (api/v1/accounts/<Konto> und …/tokens für den Bestand, transactions?account.id=<Konto> für die Buchungen, tokens/<Token> für die Nachkommastellen eines Tokens; die Konto-ID steht in der Abfrage-URL), ohne Schlüssel; gebucht werden HBAR und USDC (Circles Token 0.0.456858), die Gebühr einer Transaktion, die das Konto bezahlt hat, und Staking-Rewards als eigene Buchungen; andere Token werden gezählt und ausgelassen, NFTs und das Innere eines Vertragsaufrufs nicht gelesen. Der Hash einer Buchung ist die Transaktions-ID (0.0.<Zahler>@<Sekunden>.<Nanosekunden>), wie HashScan und Börsen sie nennen. Links zum Block-Explorer öffnen erst, wenn du sie anklickst.'
			},
			ucep: {
				name: 'Rechnungs-App (UCEP über ein Relay)',
				text: 'Nur wenn du Belege unter Integrationen mit deiner Rechnungs-App koppelst: Le Space Belege verbindet sich über ein Relay mit ihr, um für eine Zahlung ohne Beleg einen Eigenbeleg erstellen zu lassen, für einen Eingang aus einer Leistung von dir eine Rechnung vorzuschlagen, die du dort ausstellst, und – auf deinen Klick „Rechnungen abgleichen“ – um deine ausgestellten Rechnungen zu holen und ihr zu sagen, welche bezahlt sind.',
				leaves:
					'Die IP-Adresse dieses Geräts und die Peer-ID von Le Space Belege – an den Betreiber des Relays (eines der Le-Space-Relays, siehe unten). Für einen Eigenbeleg die Angaben dieser einen Zahlung (Datum, Betrag, Beschreibung, Grund, die Gegenpartei, wie du sie einträgst, die interne Kennung der Zahlung in Le Space Belege, bei Krypto Chain, Menge, Kurs mit Quelle und Zeitpunkt und den Hash der Transaktion). Für eine nachträgliche Rechnung die Angaben dieses einen Eingangs (der Name der zahlenden Seite und der Text der Position, wie du sie einträgst, Betrag, Tag und Art der Zahlung, die interne Kennung der Zahlung, bei Krypto Chain, Menge, Kurs mit Quelle und Zeitpunkt und den Hash der Transaktion). Für eine bezahlte Rechnung nur: an welchem Tag, welcher Betrag und die interne Kennung der Zahlung – nie Konto, IBAN oder Verwendungszweck. Beides an deine Rechnungs-App, sonst niemanden; deine übrigen Bücher nie.',
				technical:
					'libp2p mit WebSocket zum Relay (Circuit Relay v2) und WebRTC für die direkte Verbindung; Noise verschlüsselt jede Verbindung Ende zu Ende, das Relay sieht nur Chiffretext. Dieser Knoten nennt einem Relay und jedem, der sich mit ihm verbindet, die Protokolle, die er bedient (identify, die Relay-Protokolle, UCEP und seine Erweiterungen), und nennt sich js-libp2p – nichts aus deinen Büchern. Die Peer-ID kommt aus einem Schlüssel, der aus deinem Passkey abgeleitet und nie gespeichert wird. Die Kopplung (UCEP, Le-Space/ucep-spec) gibt Le Space Belege nur die Rechte „Eigenbelege erstellen“, „eigene Dokumente lesen“, „ausgestellte Rechnungen lesen“ und „Zahlungen melden“. Ohne Kopplung baut Le Space Belege keine Verbindung auf.'
			},
			relays: {
				name: 'Le-Space-Relays (gefunden über Aleph)',
				text: 'Nur wenn Le Space Belege ins Netz geht – für die Rechnungs-App oder für deine eigenen Geräte: Es fragt api.aleph.im nach den aktuellen Adressen der Le-Space-Relays und verbindet sich mit ihnen. Es zählen nur Relays, die auf Le Spaces eigenen Aleph-Konten laufen, für jedes Relay bei Aleph nachgeprüft. Fremde Einträge werden ignoriert.',
				leaves:
					'An Aleph (api.aleph.im): die IP-Adresse dieses Geräts, beim Nachschlagen. An den Betreiber des Relays: die IP-Adresse, die Peer-ID von Le Space Belege und der Gegenseite, wann ihr verbunden seid und wie viele Bytes fließen – nie Inhalte. Le Space Belege nennt dem Relay weder seine Datenbanken noch die Protokolle, die es mit deinen Geräten spricht; die erfährt ein Gerät erst, wenn es den Passkey bewiesen hat. Für eine direkte Verbindung (WebRTC) an öffentliche STUN-Server (Google, Twilio, Cloudflare, Mozilla): die IP-Adresse.',
				technical:
					'Aleph-POST-Nachrichten im Kanal simple-todo (ref simple-todo-bootstrap, Typ relay-bootstrap-v2, Registrierung relay:orbitdb-relay:orbitdb-relay), wie Le-Space/relay-button sie schreibt. Ein Eintrag zählt, wenn er eines der Aleph-Konten von Le Space und seine Relay-Instanz nennt, von diesem Konto und von dem Schlüssel unterschrieben ist, den das Konto für dieses Relay freigegeben hat (für seine Peer-ID, seine Adressen und seine Instanz), Aleph diese Instanz als laufende VM dieses Kontos führt und die Adresse der eigene 2n6.me-Name der Instanz auf Port 443 ist (er folgt aus ihrem Hash). Genommen wird je Relay der Eintrag mit der neuesten unterschriebenen Zeit und davon eine TLS-WebSocket-Adresse. Die zuletzt bekannten Relays kommen immer nach den gefundenen dazu, so hat Le Space Belege auch dann ein Relay, wenn Aleph nicht antwortet oder ein gefundenes Relay nicht. Jede Verbindung über ein Relay ist mit Noise Ende zu Ende verschlüsselt; das Relay kann nichts lesen, nichts verändern und sich nicht als die Gegenseite ausgeben (Noise prüft die Peer-ID). Ein fremdes Relay könnte höchstens sehen, wer wann mit wem verbunden ist, oder Verbindungen verweigern – deshalb nur die Relays von Le Space. Die Peer-ID kommt aus deinem Passkey und bleibt gleich; wer sie kennt, kann Verbindungen von Belege wiedererkennen.'
			}
		},
		status: {
			off: 'aus',
			active: 'aktiv',
			whenPaired: 'wenn gekoppelt',
			planned: 'geplant',
			withDevices: 'mit Geräte-Sync',
			notYet: 'noch nicht aktiv',
			whenSetUp: 'wenn eingerichtet'
		},
		where: {
			heading: 'Was wo liegt',
			items: [
				'In diesem Browser: deine Bücher, verschlüsselt.',
				'In diesem Browser, lesbar: die öffentlichen Angaben zu deinem Passkey, die Namen, die du deinen Passkeys gegeben hast, die Einstellungen dieser Seite und ein paar technische Angaben dieses Geräts (etwa die Adresse des Relays im eigenen Netz) – kein Schlüssel und kein Eintrag deiner Bücher. Mit dem Schalter „Technisch“ zählt der Abschnitt „Speicherung“ sie auf.',
				'Auf deinem Passkey: der einzige Schlüssel zu allem.',
				'Auf diesem Rechner außerhalb des Browsers, nur wenn du die Bridge einrichtest: ihre Einstellungen, das Hibiscus-Passwort, das IMAP-Token und der API-Schlüssel im Schlüsselbund.',
				'Auf diesem Rechner, nur wenn du ein Kundenportal anmeldest: dessen Browserprofil mit der Sitzung, und ein Portal-Passwort nur, wenn du es im Schlüsselbund hinterlegst.',
				'Bei Le Space: nie deine Bücher, nie ein Beleg, kein Schlüssel. Ohne Le Space Credits und ohne gehostete Bridge auch sonst nichts.',
				'Bei Le Space, nur wenn du Le Space Credits nutzt: unter der Adresse des Aleph-Schlüssels deiner Bücher – ohne Namen, ohne E-Mail – Guthaben, Käufe, Pakete, Freigaben für eine gehostete Bridge und Erstattungen, auf einem Server von Le Space in Deutschland, dazu eine verschlüsselte Sicherung davon bei Aleph. Eine Frist, nach der das von selbst gelöscht wird, gibt es noch nicht.',
				'Bei Stripe, nur wenn du mit Karte auflädst: Karte, E-Mail und Rechnungsanschrift, zusammen mit der Adresse des Aleph-Schlüssels deiner Bücher. Über Stripe lässt sich diese Adresse also einer Person zuordnen; Le Space erfährt die E-Mail nur, um dir zu deinem Kauf, einer Kündigung oder einem Widerruf zu schreiben, und speichert sie nicht.',
				'Beim ersten Kauf und bei einem Widerruf benachrichtigt der Dienst Le Space per Mail und Telegram: Produkt, Betrag und Zeit, nur in der Mail auch die Adresse des Aleph-Schlüssels.',
				'Eine gehostete Bridge läuft in einer vertraulichen VM bei Aleph (mit einem Paket bezahlt von Le Space) oder, als Test, bei Phala in den USA, angelegt mit dem Konto von Le Space. Hinein sieht Le Space nicht; bei Aleph steht öffentlich, dass der Schlüssel deiner Bücher die VM starten darf.'
			],
			cookies: 'Keine Cookies, kein Tracking.'
		},
		proceed: 'Verstanden',
		close: 'Schließen',
		reopenHint:
			'Du findest diesen Hinweis jederzeit unten auf der Seite unter „Datenschutz & Technik“.'
	},
	onboarding: {
		ownJoin: {
			open: 'Mit eigenem Passkey zu Büchern auf einem anderen Gerät',
			hint: 'Für ein Gerät, auf dem die Bücher noch nicht sind, mit einem eigenen Passkey – ohne Server, im selben Netz: Das Gerät mit den Büchern zeigt unter Integrationen → Eigene Geräte eine Einladung, dieses Gerät scannt sie und zeigt seine Antwort, das andere scannt die Antwort und fragt dort „Zulassen?“.',
			label: 'Name für den neuen Passkey',
			start: 'Passkey anlegen und Einladung scannen',
			scan: 'Jetzt die Einladung des Geräts mit den Büchern scannen.',
			answer: 'Diesen Code mit dem Gerät mit den Büchern scannen. Dort erscheint „Zulassen?“.',
			compare: 'Dort steht als neues Gerät {self}, hier als anderes Gerät {peer}.',
			waiting: 'Warte auf „Zulassen“ am anderen Gerät …',
			opening: 'Der Tresor ist da: Die Bücher werden mit diesem Passkey geöffnet …',
			connecting: 'Die Geräte verbinden sich …',
			done: 'Verbunden: Die Bücher gleichen sich jetzt ab.',
			refused: 'Am anderen Gerät abgelehnt: Hier wurden keine Bücher geöffnet.',
			notStarted: 'Erst einen Passkey anlegen.',
			notInvite: 'Das ist keine Einladung eines Geräts mit Büchern.',
			notOpened: 'Die Bücher ließen sich hier nicht öffnen.',
			cancel: 'Abbrechen'
		},
		words: {
			open: 'Mit Wiederherstellungswörtern öffnen',
			hint: 'Kein Passkey der Bücher mehr da? Mit den 24 Wörtern öffnest du sie hier und legst dabei einen neuen Passkey an (zwei Abfragen). Ist der Tresor bei Aleph hinterlegt, findet Belege ihn; sonst nur in dem Browser, in dem er liegt.',
			label: 'Die 24 Wörter, in ihrer Reihenfolge',
			passkeyLabel: 'Name des neuen Passkeys',
			go: 'Neuen Passkey anlegen und Bücher öffnen',
			unknown: 'Diese Wörter kennt die Liste nicht: Stelle {positions}.',
			count: 'Es sind {count} Wörter – es müssen 24 sein.',
			checksum:
				'Die Wörter passen nicht zusammen: Ein Wort ist vermutlich falsch abgeschrieben oder vertauscht.',
			wrong: 'Diese Wörter öffnen den Tresor nicht.',
			notFound: 'Zu diesen Wörtern gibt es keinen Tresor – weder in diesem Browser noch bei Aleph.',
			removed:
				'Diese Wörter wurden aus den Büchern entfernt oder durch neue ersetzt. Sie öffnen nichts mehr.',
			notHere:
				'Zu diesen Wörtern liegt in diesem Browser kein Tresor; das Netz ist pausiert, Aleph wurde nicht gefragt.'
		},
		// A browser without books (#lib/visitor): what Belege is, before the passkey.
		visitor: {
			title: 'Zahlungen und Belege, fertig für die Buchhaltung',
			lead: 'Le Space Belege ordnet deinen Bank- und Kryptozahlungen die passenden Belege zu und zeigt dir, was noch fehlt.',
			facts: {
				result: {
					name: 'Was herauskommt',
					text: 'jeden Monat ein DATEV-Paket, eine ZIP-Datei mit Buchungsstapel und Belegen.'
				},
				who: {
					name: 'Für wen',
					text: 'Selbstständige und kleine Unternehmen, die in Deutschland Bücher führen.'
				},
				where: {
					name: 'Wo deine Daten liegen',
					text: 'verschlüsselt in diesem Browser. Le Space betreibt keinen Server, der deine Bücher hält.'
				},
				cost: {
					name: 'Was es kostet',
					text: 'Die App ist kostenlos und freie Software. Kosten entstehen nur für Dienste, die du dazu wählst, etwa ein Backup bei Aleph Cloud.'
				}
			},
			more: 'Mehr über Le Space Belege',
			start: 'Loslegen',
			pictureAlt:
				'Eine Zahlung in Le Space Belege, darunter der zugeordnete Beleg und die Gründe für die Zuordnung',
			pictureCaption: 'Eine Zahlung mit ihrem Beleg. Alle Angaben im Bild sind erfunden.'
		},
		title: 'Deine Bücher aufschließen',
		intro:
			'Deine Buchhaltungsdaten bleiben auf diesem Gerät und werden mit einem Schlüssel aus deinem Passkey verschlüsselt. Ohne den Passkey kann niemand sie lesen – auch wir nicht.',
		unlock: 'Mit gespeichertem Passkey entsperren',
		whichBooks: 'Welche Bücher öffnen?',
		ownBooks: 'Meine Bücher',
		memberBooks: '{books} (als Mitglied)',
		newHeading: 'Neu hier',
		label: 'Name für den Passkey',
		labelPlaceholder: 'z. B. Firma Mustermann',
		labelHint:
			'Nur eine Beschriftung in der Passkey-Auswahl. Die Identität kommt aus dem Schlüssel, nicht aus diesem Namen.',
		create: 'Passkey anlegen',
		restoreHeading: 'Schon einen Passkey?',
		restore: 'Mit vorhandenem Passkey wiederherstellen',
		sharedOrigin:
			'Diese Adresse liegt auf einem IPFS-Gateway, das sich der Browser mit allen anderen Seiten dort teilt. Deine Bücher und dein Passkey wären hier nicht geschützt, deshalb öffnet Le Space Belege sie hier nicht. Öffne es unter belege.le-space.de oder über ein Gateway, das jeder CID eine eigene Subdomain gibt (<cid>.ipfs.…).',
		busy: 'Bitte den Passkey bestätigen …',
		newBooks: {
			title: 'Keine Bücher für diesen Passkey gefunden',
			looked:
				'Dieser Browser kennt keine Bücher für diesen Passkey, und bei Aleph ist für ihn kein Tresor hinterlegt.',
			paused:
				'Dieser Browser kennt keine Bücher für diesen Passkey. Bei Aleph wurde nicht nachgesehen, weil das Netz pausiert ist.',
			own: 'Dieser Browser kennt keine Bücher für diesen Passkey. Bei Aleph wurde nicht nachgesehen, weil sich dieses Gerät nur im eigenen Netz mit deinen Geräten verbindet.',
			made: 'Hast du mit diesem Passkey Bücher angelegt, öffnet Belege sie jetzt – leer, bis ein eigenes Gerät sie abgleicht oder du ein Backup wiederherstellst.',
			added:
				'Wurde der Passkey zu Büchern hinzugefügt, die ein anderes Gerät angelegt hat, bekäme er hier neue, leere Bücher. Dann brich ab: Hinterlege dort unter Einstellungen → Schlüssel den Tresor bei Aleph (oder setze hier das Netz fort) und versuche es noch einmal.',
			open: 'Bücher dieses Passkeys öffnen',
			cancel: 'Abbrechen',
			declined: 'Abgebrochen: Es wurden keine Bücher geöffnet und keine angelegt.',
			invoicing:
				'Ein Passkey, der in der Rechnungs-App (rechnung.le-space.de) angelegt wurde, wird hier ebenfalls angeboten, hat in Belege aber keine Bücher. Hast du ihn gewählt, brich ab und wähle deinen Belege-Passkey.'
		},
		steps: {
			count: 'Passkey-Abfrage {n} von {of}',
			prf: {
				title: 'Jetzt der Schlüssel für deine Bücher',
				why: 'Dein Passkey gibt Belege ein Geheimnis. Daraus entsteht der Schlüssel, mit dem deine Bücher und Belege verschlüsselt sind; gespeichert wird er nirgends.'
			},
			added: {
				title: 'Jetzt öffnet der neue Passkey die Bücher',
				why: 'Der neue Passkey gibt Belege sein Geheimnis. Damit bekommt er seinen Platz im Tresor der Bücher; gespeichert wird es nirgends.'
			},
			stays: {
				title: 'Jetzt der Passkey „{label}“',
				why: 'Jeder Passkey, der bleibt, bestätigt einmal und bekommt so seinen Platz im neuen Tresor. Wähle im Fenster des Browsers diesen Passkey.'
			},
			notALoop:
				'Jede Abfrage hat ihren eigenen Zweck, es ist keine Wiederholung. Mit einem Sicherheitsschlüssel: berühren und, falls gefragt, die PIN eingeben.',
			continue: 'Weiter',
			cancel: 'Abbrechen'
		},
		stall: {
			title: 'Das dauert ungewöhnlich lange.',
			otherWindow:
				'Belege ist gerade in einem anderen Tab oder Fenster dieses Browsers offen. Schließe es zuerst.',
			storage:
				'Der Browser hat den Speicher dieser Seite noch nicht geöffnet. Das liegt meist am Browser, nicht an deinen Büchern. Der Reihe nach: 1. Schließe alle anderen Tabs und Fenster mit Belege, auch die installierte App, und lade diese Seite neu. 2. Hilft das nicht, beende den Browser ganz und öffne ihn wieder. Deine Bücher bleiben, wie sie sind. Lösche keine Website-Daten.',
			other:
				'Dieser Schritt braucht sonst nur Sekunden. Lade die Seite neu; hilft das nicht, beende den Browser ganz und öffne ihn wieder. Deine Bücher bleiben, wie sie sind. Lösche keine Website-Daten.',
			report: 'Passiert das öfter: „Hilfe & Support“ unten zeigt eine Diagnose zum Kopieren.'
		},
		progress: {
			keys: 'Schlüssel aus dem Passkey ableiten …',
			network: 'Speicher und Netz starten …',
			part: {
				storage: 'Speicher im Browser öffnen …',
				relays: 'Relays suchen …',
				node: 'Netzknoten anlegen …',
				start: 'Speicher lesen und Knoten starten …'
			},
			identity: 'Identität prüfen …',
			open: '{collection} öffnen …',
			move: '{collection} umziehen: {done} von {total}',
			moveHint:
				'Einmalig nach einem Update: die Bücher ziehen in neu versiegelte Datenbanken um. Das kann bei vielen Einträgen einige Minuten dauern – bitte den Tab offen lassen. Abbrechen schadet nicht, es geht beim nächsten Entsperren weiter.',
			blobs: 'Belegspeicher öffnen …',
			books: 'Bücher laden …',
			elapsed: 'seit {seconds} s',
			collection: {
				transactions: 'Zahlungen',
				receipts: 'Belege',
				partners: 'Partner',
				accounts: 'Konten',
				settings: 'Einstellungen',
				matches: 'Zuordnungen',
				questions: 'Rückfragen',
				events: 'Verlauf',
				travel: 'Reisen'
			}
		}
	},
	share: {
		title: 'Einblick für einen Assistenten',
		what: 'Ein Assistent auf diesem Rechner (z. B. Claude Code) kann sich Zahlungen, Belege und Rückfragen eines Jahres ansehen, statt mit Bildschirmfotos zu arbeiten. Du wählst, was er sieht und wie lange; die Bridge hält die Freigabe nur im Arbeitsspeicher und zählt jeden Abruf.',
		note: 'Was ein Assistent liest, geht als Gesprächsinhalt an seinen Anbieter.',
		needsBridge: 'Dafür muss die Bridge gekoppelt sein.',
		collections: 'Was freigegeben wird',
		scope: {
			transactions: 'Zahlungen',
			receipts: 'Belege',
			questions: 'Rückfragen',
			redacted: 'geschwärzt'
		},
		redacted:
			'Geschwärzt (IBANs bis auf die letzten vier, keine E-Mail-Adressen, Rufnummern, Kunden- und Vertragsnummern, Dateinamen oder Absender)',
		unredactedWarning:
			'Ungeschwärzt: IBANs, Dateinamen, Absender und alle Nummern gehen so hinaus, wie sie gespeichert sind.',
		duration: 'Gültig für',
		create: 'Freigabe für {year} erstellen',
		command: 'Der Assistent liest die Freigabe mit diesem Befehl:',
		copyCommand: 'Befehl kopieren',
		until: 'bis {time}',
		reads: '{count}× gelesen',
		revoke: 'Widerrufen',
		refresh: 'Abrufe aktualisieren'
	},
	keepAlive: {
		label: 'Leiser Ton, solange es läuft',
		on: 'Alle zwei Sekunden ein leiser Ton, solange ein Backup, eine Wiederherstellung oder ein Bau des Bridge-Images läuft. Ein Telefon legt den Tab sonst schlafen, sobald du zu einer anderen App wechselst, und der Vorgang bricht ab; eine Seite, die hörbar spielt, lässt es laufen. Die Medienanzeige führt zurück in die App.',
		off: 'Kein Ton. Bleib dann in Belege, bis es fertig ist: Wechselst du am Telefon zu einer anderen App, legt es den Tab nach ein paar Minuten schlafen, und der Vorgang bricht ab.',
		restoring: 'Belege stellt wieder her …',
		backingUp: 'Belege sichert …',
		moving: 'Belege zieht die Bücher um …',
		building: 'Belege baut dein Bridge-Image …'
	},
	localBackup: {
		title: 'Kostenloses Backup: als Datei oder in einen Ordner',
		intro:
			'Dieselbe versiegelte Datei wie das Backup auf Aleph, auf deine eigene Festplatte – kostenlos, und nichts wird irgendwohin geschickt. Liegt der Ordner in einem Cloud-Laufwerk (iCloud Drive, Dropbox, OneDrive, Nextcloud) oder auf einer externen Platte, ist das Backup auch außerhalb dieses Computers.',
		passkey:
			'Nur ein Passkey dieser Bücher öffnet die Datei. Wer sie findet, öffnet nichts; wer alle Passkeys verliert, kann sie aber auch nicht wiederherstellen.',
		reader:
			'Du liest in diesen Büchern mit: Sichern ist Sache der Inhaberin oder des Inhabers und der Mitglieder, die mitschreiben.',
		fileType: 'Belege-Backup',
		download: 'Backup herunterladen',
		downloadFull: 'Ein volles Backup herunterladen',
		downloadHint:
			'Die erste Datei ist ein volles Backup; jede weitere enthält nur, was seit der vorigen neu ist, und eine Wiederherstellung braucht sie alle. Halte die Dateien einer Kette zusammen.',
		save: 'Datei speichern …',
		saveHint: 'Fertig: {name} ({size}). Dein Browser fragt, wohin.',
		discard: 'Verwerfen',
		building: 'Backup wird gepackt …',
		nothingNew: 'Seit der letzten Datei ist nichts neu.',
		made: 'Gespeichert: {name} ({size}).',
		lastDownload: 'Zuletzt heruntergeladen: {when} – {name}',
		never:
			'Noch kein Backup – weder auf Aleph noch als Datei. Ohne eines lässt sich nichts wiederherstellen.',
		folder: {
			title: 'Automatisch in einen Ordner sichern',
			hint: 'Wähle einmal einen Ordner. Solange Belege offen ist, schreibt es dort ein volles Backup und danach das Neue hinein, höchstens alle {minutes} Minuten – beim Öffnen der Bücher und nach Änderungen. Ist die App geschlossen, wird nichts geschrieben.',
			unsupported:
				'Dieser Browser kann nicht in einen Ordner schreiben (das können nur Chrome, Edge und andere Chromium-Browser auf dem Computer). Nimm „Backup herunterladen“ oder die Bridge.',
			choose: 'Ordner wählen …',
			change: 'Anderer Ordner …',
			stop: 'Ordner nicht mehr verwenden',
			stopHint: 'Die Dateien im Ordner bleiben.',
			now: 'Jetzt in den Ordner sichern',
			name: 'Ordner: {name}',
			allow: 'Schreiben in den Ordner erlauben',
			allowHint:
				'Dein Browser fragt einmal pro Besuch. In Chrome kannst du „Bei jedem Besuch zulassen“ wählen – dann schreibt es ohne Klick.',
			denied:
				'Dein Browser lässt Belege nicht in diesen Ordner schreiben. Erlaube es in den Website-Einstellungen oder wähle einen anderen Ordner.',
			last: 'Letztes Backup im Ordner: {when} – {name}',
			none: 'Noch kein Backup im Ordner.',
			next: 'Nächstes Backup in den Ordner in etwa {minutes} Min.',
			writing: 'Schreibe in den Ordner …',
			keep: 'Ketten, die im Ordner bleiben',
			keepHint:
				'Ältere Ketten werden aus dem Ordner gelöscht, sobald eine neue beginnt (alle {days} Tage oder früher).',
			failed: 'Konnte nicht in den Ordner schreiben: {error}'
		},
		reminder: {
			label: 'Erinnern nach (Tagen, 0: nie)',
			badge: 'Letztes Backup vor {days} Tagen',
			title:
				'Dein letztes Backup – auf Aleph, im Ordner oder heruntergeladen – ist älter als {days} Tage.'
		},
		restore: {
			title: 'Aus Datei wiederherstellen',
			hint: 'Wähle das volle Backup und die Dateien danach (dieselbe Kette). Geprüft wie bei Aleph: zuerst der Passkey, dann jedes Stück, sobald es gelesen ist. Was hier ist, bleibt; was das Backup enthält, kommt dazu. Am Ende lädt die Seite neu.',
			pick: 'Dateien wählen …',
			reading: 'Lese Datei {file} von {files}: {read} von {total} MB',
			restoring: 'Die Bücher werden zurückgelegt …',
			done: 'Wiederhergestellt. Die Seite lädt neu …',
			doneIncrements: 'Folgedateien nach dem vollen Backup: {count}.'
		}
	},
	restore: {
		leaves:
			'Geht hinaus: an die Aleph-API die Adresse des Kontos, um seine Backups zu listen, und an Alephs Gateway die CID des Backups (beide sehen die IP-Adresse dieses Computers). Die Datei kommt versiegelt zurück und wird hier geöffnet.',
		cidLabel: 'CID des Backups',
		pick: 'Wiederherstellen',
		notACid: 'Das ist keine CID.',
		confirm:
			'Dieses Backup in diese Bücher wiederherstellen? Sie werden zusammengeführt; am Ende lädt die Seite neu.',
		yes: 'Ja, wiederherstellen',
		no: 'Abbrechen',
		fetchingBytes: '{what} {received} von {total} MB – {percent} %',
		fetchingBytesUnknown: '{what} {received} MB',
		storedBlocks: '· {blocks} Blöcke gespeichert',
		fetching: 'Backup wird von Alephs Gateway geholt …',
		fetchingPeers: 'Backup wird aus dem IPFS-Netz geholt …',
		sourceGateway: 'Geholt über Alephs Gateway ({host}) in {seconds} s.',
		sourcePeers: 'Geholt aus dem IPFS-Netz, von {peers} Knoten, in {seconds} s.',
		gatewayFirst: 'Erst Alephs Gateway, dann das IPFS-Netz',
		gatewayFirstOn:
			'Eine Anfrage an Alephs Gateway; meldet es sich 15 Sekunden lang nicht, holt der Browser das Backup selbst über IPFS – von Alephs Knoten und von jedem, der es laut öffentlichem Routing hält.',
		gatewayFirstOff:
			'Ohne Gateway: Der Browser holt das Backup selbst über IPFS, von Alephs Knoten und von jedem, der es laut öffentlichem Routing hält. Alephs Knoten sind nur über IPv6 erreichbar; das Routing (cid.contact, delegated-ipfs.dev) sieht die CID und diese IP-Adresse.',
		opening: 'Backup wird geöffnet …',
		database: 'Datenbank {index} von {total}: {name} …',
		fetchingIncrements: 'Zuwächse werden geladen: {done} von {total} …',
		doneIncrements: 'Mit {count} Zuwächsen zum Vollbackup.',
		isIncrement:
			'Das ist ein Zuwachs, kein Vollbackup: Stell das Vollbackup wieder her, auf dem er aufbaut – seine Zuwächse kommen mit.',
		gap: 'Zu diesem Vollbackup fehlen Zuwächse ({missing}). Ohne sie lässt es sich nicht vollständig zurückholen; nichts wurde geändert.',
		done: 'Wiederhergestellt. Die Seite lädt neu – entsperre mit dem Passkey.',
		wrongPasskey:
			'Dieses Backup lässt sich mit diesem Passkey nicht öffnen: Es gehört zu einem anderen Tresor, also zu anderen Büchern. Ein Backup öffnet jeder Passkey mit einem Fach in dem Tresor, aus dem es stammt – füge diesen Passkey dort hinzu (Einstellungen → Schlüssel, auf dem Gerät mit jenen Büchern), oder öffne jene Bücher hier mit ihren Wiederherstellungswörtern. Oder dieses Gerät hat eigene Bücher angelegt, weil Belege hier ohne „Wiederherstellen“ geöffnet wurde: Einstellungen → Schlüssel zeigt, welchen Tresor dieser Passkey hier öffnet, und fragt bei Aleph nach seinen anderen Büchern.',
		notFetched:
			'Alephs Gateway hat das Backup nicht oder nicht vollständig zurückgegeben; eine unvollständige Datei wird nicht geöffnet. Versuch es gleich noch einmal, am besten im WLAN.',
		detail: 'Technische Einzelheit',
		incomplete:
			'Diesem Backup fehlt ein Teil, und er ließ sich auch nicht nachladen. Deine Bücher sind unberührt. Versuch ein anderes Backup, oder noch einmal, wenn du online bist.',
		noSpace:
			'Dieser Browser hat keinen Platz mehr für das Backup. Deine Bücher sind unberührt. Schaff Platz auf dem Gerät oder entferne Daten anderer Seiten und versuch es noch einmal.'
	},
	social: {
		title: 'Le Space Belege – Zahlungen und Belege, nur auf deinen eigenen Geräten',
		description:
			'Kontoumsätze und Belege automatisch zusammengeführt – verschlüsselt nur auf deinen eigenen Geräten, ohne Cloud-Konto. Mit DATEV-Export, Krypto-Wallets und Belegen aus dem Postfach.',
		imageAlt:
			'Le Space Belege: Zahlungen und ihre Belege, zusammengeführt und verschlüsselt nur auf deinen eigenen Geräten',
		tagline: 'Zahlungen und Belege, zusammengeführt – nur auf deinen eigenen Geräten.',
		points: [
			'Verschlüsselt, ohne Cloud-Konto',
			'DATEV-Export mit allen Belegen',
			'Bank, Krypto-Wallets und Postfach'
		],
		badge: 'Beleg'
	},
	move: {
		title: 'Bücher umziehen',
		intro:
			'Ein Passkey gehört zu seiner Adresse: Bücher auf localhost und auf belege.le-space.de, oder unter einem alten und einem neuen Passkey, sind getrennte Bücher. Ein Umzug bringt alle Zahlungen, Belege mit ihren Dateien, Zuordnungen und Einstellungen in die leeren Bücher eines anderen Passkeys. Die Datei dafür ist versiegelt und öffnet sich nur dort.',
		receive: 'Bücher übernehmen …',
		receiveStep1:
			'Diesen Einmal-Schlüssel in den alten Büchern unter „In andere Bücher umziehen …“ einfügen oder scannen. Er gilt nur, solange diese Seite offen ist.',
		receiveStep2: 'Die Umzugsdatei aus den alten Büchern wählen:',
		keyText: 'Einmal-Schlüssel',
		fingerprint: 'Fingerabdruck:',
		takeOver: 'Übernehmen',
		busy: 'Arbeite …',
		progress: {
			opening: 'Umzugsdatei öffnen …',
			files: 'Belegdateien: {done} von {total}',
			records: '{collection}: {done} von {total}',
			keepOpen:
				'seit {seconds} s – bitte den Tab offen lassen. Bricht es ab, macht dieselbe Datei hier weiter.',
			collections: {
				transactions: 'Zahlungen',
				receipts: 'Belege',
				partners: 'Partner',
				accounts: 'Konten',
				settings: 'Einstellungen',
				matches: 'Zuordnungen',
				questions: 'Rückfragen',
				events: 'Verlauf',
				travel: 'Reisen'
			}
		},
		interrupted:
			'Ein Umzug vom {date} in diese Bücher wurde unterbrochen. Dieselbe Umzugsdatei noch einmal wählen – oder eine neue aus denselben alten Büchern, wenn der Einmal-Schlüssel nicht mehr gilt – und „Übernehmen“: Er macht weiter, nichts wird doppelt.',
		summary: 'Gepackt am {date}: {transactions} Zahlungen, {receipts} Belege, {files} Dateien.',
		leftOutNote: 'Nicht dabei, weil sie zum alten Passkey oder Gerät gehören: {list}.',
		leftOut: {
			bridge: 'Kopplung der Bridge',
			'backup/owner': 'Backup-Konto',
			'backup/aleph-key': 'Backup-Schlüssel',
			backups: 'Liste der Backups',
			ucepInvoiceApp: 'Kopplung der Rechnungs-App',
			'network-mode': 'Netzwerkmodus',
			'lan-relay': 'Relay im eigenen Netz',
			pendingJobs: 'wartende Aufgaben',
			'vault/index': 'auf Aleph hinterlegte Schlüssel',
			'books/successor': 'Verweis auf neuere Schlüssel',
			members: 'Mitglieder',
			devices: 'eigene Geräte'
		},
		done: 'Übernommen: {records} Einträge, {files} Dateien.',
		doneNext:
			'Jetzt hier die Bridge neu koppeln und das Backup neu einrichten; eigene Geräte mit diesem Passkey verbinden sich wie gewohnt. Die alten Bücher sind unverändert – löschen lassen sie sich dort unter Einstellungen → Speicher.',
		send: 'In andere Bücher umziehen …',
		sendStep1:
			'In den neuen, leeren Büchern „Bücher übernehmen …“ öffnen und den Einmal-Schlüssel hier einfügen oder scannen:',
		keyInvalid: 'Das ist kein Einmal-Schlüssel für einen Umzug.',
		fingerprintCheck: 'Steht in den neuen Büchern derselbe Fingerabdruck?',
		passphraseWay: 'Die neuen Bücher sind nicht gerade offen? Mit einer Passphrase umziehen …',
		passphraseWayHint:
			'Belege erzeugt eine Passphrase und zeigt sie einmal. Schreib sie auf: Ohne sie öffnet sich die Datei nirgends. Wer Datei und Passphrase hat, kann die Bücher lesen – bewahre beides getrennt auf.',
		packPassphrase: 'Umzugsdatei mit Passphrase erstellen',
		passphraseWrite:
			'Die Passphrase für diese Datei – jetzt aufschreiben, sie wird nicht noch einmal gezeigt:',
		passphraseAsk: 'Diese Datei ist mit einer Passphrase versiegelt. Passphrase:',
		pack: 'Umzugsdatei erstellen',
		packed: 'Umzugsdatei gespeichert.',
		untouched: 'Diese Bücher bleiben, wie sie sind.',
		errors: {
			format: 'Das ist keine Umzugsdatei von Belege, oder sie ist beschädigt.',
			key: 'Diese Datei ist für einen anderen Schlüssel versiegelt, oder sie wurde verändert.',
			otherKey:
				'Diese Datei wurde für den Einmal-Schlüssel {sealedFor} gemacht, diese Seite zeigt {here}. Ein Einmal-Schlüssel gilt nur, solange seine Seite offen ist – wurde sie neu geladen, passt eine ältere Datei nicht mehr. Erstelle die Umzugsdatei in den alten Büchern neu, mit dem Schlüssel oben, und wähle dann die neue Datei.',
			'not-empty': 'Diese Bücher sind nicht leer. Übernommen wird nur in leere Bücher.',
			'missing-file':
				'Eine Belegdatei fehlt auf diesem Gerät. Erst synchronisieren lassen, dann umziehen.',
			check: 'Die Umzugsdatei geht nicht auf. Nichts wurde übernommen.'
		}
	},
	backup: {
		title: 'Backup',
		what: 'Ein Backup ist alles, was Le Space Belege in diesem Browser hält, die Bücher und jede Belegdatei, als eine Datei. Sie ist mit einem Schlüssel der Bücher versiegelt und liegt auf Alephs IPFS. Wer ihre Kennung (CID) kennt, kann sie herunterladen, aber nicht öffnen. Öffnen kann sie nur ein Passkey dieser Bücher oder ihre Wiederherstellungswörter. Aleph bewahrt sie auf, solange das Konto Credits hat.',
		section: {
			account: 'Konto und Credits',
			browser: 'Dieser Browser',
			chain: 'Vollbackup und Zuwächse',
			restore: 'Wiederherstellen'
		},
		public: {
			title: 'Wo dein Backup liegt – und was das bedeutet',
			spread:
				'Verteilt statt an einem Ort: Das Backup liegt nicht in einem einzelnen Rechenzentrum, sondern auf vielen IPFS-Knoten von Aleph – nach Auskunft des Aleph-Supports auf allen seinen Knoten (das kann sich ändern). Fällt ein Anbieter oder eine Region aus, wie beim Brand im OVH-Rechenzentrum Straßburg 2021 oder bei den immer wieder auftretenden Ausfällen großer Clouds, bleibt es erreichbar: Zurückholen lässt es sich von jedem Knoten, der es hat.',
			sealed:
				'Lesen können es nur diese Bücher: Es ist mit einem ihrer Schlüssel versiegelt, bevor es diesen Browser verlässt.',
			open: 'Öffentlich sind die Hülle und die Eckdaten: Die versiegelte Datei kann laden, wer ihre CID kennt, und Alephs öffentlicher Nachrichtenverlauf nennt zu jedem Backup CID, Zeitpunkt, Größe und das zahlende Konto.',
			alternative:
				'Ob dir das passt, entscheidest du. Wer seine Belege auch verschlüsselt nicht im öffentlichen IPFS haben will: Backup auf Filecoin Onchain Cloud,',
			alternativeLink: 'in Planung'
		},
		notSetUp: 'Die Bridge hat noch keinen Backup-Schlüssel. Im Terminal, im Ordner von Belege:',
		noOwner:
			'Noch kein Aleph-Konto, das zahlt: Koppel die Bridge, nachdem du dort einmal pnpm setup:aleph ausgeführt hast, oder trag die Adresse des Kontos ein.',
		ownerLabel: 'Adresse des Aleph-Kontos, das zahlt',
		ownerSave: 'Übernehmen',
		ownerHint:
			'Die Adresse ist öffentlich, aber auf einem leeren Gerät der einzige Weg zu deinen Backups: Schreib sie auf. pnpm setup:aleph zeigt sie.',
		ownerInvalid: 'Das ist keine Adresse: 0x und 40 Hex-Zeichen.',
		account: 'Aleph-Konto, das zahlt',
		ownKey: 'Schlüssel dieses Browsers',
		granted:
			'Freigegeben: Dieser Browser unterschreibt den Auftrag an Aleph selbst, die Bridge muss dafür nicht laufen.',
		notGrantedBridge:
			'Das Konto hat den Schlüssel dieses Browsers noch nicht freigegeben; bis dahin unterschreibt die Bridge. Einmal freigeben, im Terminal im Ordner von Belege:',
		notGranted:
			'Das Konto hat den Schlüssel dieses Browsers noch nicht freigegeben, und ohne gekoppelte Bridge unterschreibt niemand den Auftrag. Einmal freigeben, im Terminal im Ordner von Belege:',
		grantUnknown:
			'Ob das Konto den Schlüssel dieses Browsers freigegeben hat, war gerade nicht zu erfahren. Freigeben, im Terminal im Ordner von Belege:',
		copyCommand: 'Befehl kopieren',
		check: 'Erneut prüfen',
		copyAddress: 'Adresse kopieren',
		credits: 'Credits',
		creditsUnknown: 'unbekannt – Aleph hat nicht geantwortet',
		noCredits:
			'Das Konto hat keine Credits. Aleph bewahrt ein Backup nur auf, solange das Konto zahlen kann: lade Credits unter app.aleph.cloud auf oder schick ALEPH an die Adresse.',
		leaves:
			'Geht hinaus: die versiegelte Datei an Aleph (es sieht die IP-Adresse dieses Computers und die Größe) und an die Aleph-API ein Auftrag, der die Datei nennt – unterschrieben vom Schlüssel dieses Browsers oder, ohne Freigabe, von der Bridge. Zum Anzeigen fragt die Seite Aleph nach Freigabe und Credits des Kontos.',
		ownerChange: 'Ändern',
		ask: 'Dieses Backup ist {size} groß und kostet etwa {perDay} Credits pro Tag, solange Aleph es aufbewahrt – jedes Backup ist eine ganze Kopie. Mit den Backups, die schon liegen, reichen die Credits dann {days}. Hochladen?',
		advanced: 'Erweitert',
		restoreOpen: 'Wiederherstellen …',
		status: {
			loading: 'Wird geprüft …',
			noAccount:
				'Noch nicht eingerichtet: Unter „Erweitert“ das Aleph-Konto eintragen, das die Backups bezahlt.',
			notLetIn:
				'Dieser Browser darf noch nicht sichern: Unter „Erweitert“ steht, wie das Aleph-Konto ihn freigibt.',
			creditsShort:
				'Die Credits reichen nur noch etwa {days} Tage – danach bewahrt Aleph die Backups nicht mehr auf. Unter „Erweitert“ aufladen.',
			refused:
				'Aleph hat das letzte Backup abgelehnt. {why} Wie es weitergeht, steht unter „Erweitert“ in der Zeile dieses Backups.',
			none: 'Noch kein Backup. „Jetzt sichern“ macht das erste.',
			unsaved: 'Zuletzt gesichert: {when}. Noch nicht gesichert: {list}.',
			ok: 'Alles gesichert – zuletzt {when}.',
			pending: 'Gesichert – Aleph bestätigt noch (zuletzt {when}).'
		},
		upload: 'Hochladen',
		creditsLow:
			'Die Credits für die Backups reichen nur noch etwa {days} Tage. Danach bewahrt Aleph die Backups nicht mehr auf.',
		creditsLowLink: 'Credits aufladen',
		bridgeNotNeeded:
			'Die Bridge ist gerade nicht erreichbar – für Backups wird sie nicht gebraucht: Dieser Browser unterschreibt selbst.',
		cancel: 'Abbrechen',
		cost: 'Bei Aleph liegen {size} Backups, etwa {perDay} Credits pro Tag – die Credits reichen {days}. Ein Schätzwert: Den Preis legt Aleph fest.',
		unknown: 'Aleph kennt den Auftrag nicht',
		rejected: 'Aleph hat abgelehnt',
		unknownHint:
			'Die Datei liegt auf Alephs IPFS-Host, aber einen Auftrag, sie aufzubewahren, kennt Aleph nicht. Ohne Auftrag darf Aleph sie löschen.',
		fileGone:
			'Aleph konnte die Datei nicht holen, deshalb hilft ein neuer Auftrag nicht. Ihr Inhalt geht mit dem nächsten „Jetzt sichern“ erneut hoch. Diese Zeile kannst du aus der Liste nehmen.',
		rekeep: 'Aleph erneut beauftragen',
		refusal: {
			why: {
				credits: 'Grund: Auf dem zahlenden Konto sind zu wenige Credits.',
				creditsAmounts:
					'Grund: Auf dem zahlenden Konto waren {credits} Credits, für einen Tag braucht dieses Backup {required}.',
				fileUnavailable: 'Grund: Aleph konnte die Datei nicht holen.',
				notAllowed:
					'Grund: Der Schlüssel, der den Auftrag unterschrieben hat, darf für das zahlende Konto nicht auf dem Kanal {channel} schreiben.',
				invalid:
					'Grund: Aleph hat den Auftrag selbst als fehlerhaft abgelehnt (Signatur, Format oder Verweis).',
				unknown: 'Einen Grund hat Aleph nicht genannt.',
				unknownCode: 'Als Grund nennt Aleph nur den Fehlercode {code}.'
			},
			first: {
				credits:
					'Erst Credits aufladen, dann erneut beauftragen – das geht, solange die Datei noch bei Aleph liegt.',
				grant:
					'Erst die Freigabe für diesen Browser einrichten (weiter unten), dann erneut beauftragen.'
			},
			never:
				'Ein neuer Auftrag für dieselbe Datei würde wieder abgelehnt. Ihr Inhalt geht mit dem nächsten „Jetzt sichern“ erneut hoch. Diese Zeile kannst du aus der Liste nehmen.',
			nextBackup:
				'Dieser Zuwachs lässt sich nicht mehr nachträglich in die Kette aufnehmen. Sein Inhalt geht mit dem nächsten „Jetzt sichern“ erneut hoch. Diese Zeile kannst du aus der Liste nehmen.',
			alephCode: 'Alephs Fehlercode: {code}',
			alephMessage: 'Aleph schreibt: {message}'
		},
		order: 'Auftrag bei Aleph:',
		days: { about: 'etwa {days} Tage', overYear: 'länger als ein Jahr' },
		holders: {
			ask: 'Wer hält es?',
			note: '„Wer hält es?“ fragt drei öffentliche Dienste: das IPFS-Routing (delegated-ipfs.dev) nach den Knoten, die die CID anbieten – es sieht die CID –, Aleph nach seinen Kernknoten und ipwho.is nach dem Ort der Knoten-IPs. Alle drei sehen die IP-Adresse dieses Computers.',
			asking: 'Frage das IPFS-Netz …',
			summary:
				'{count} IPFS-Knoten bieten dieses Backup gerade an, davon {aleph} Aleph-Kernknoten (Aleph hat {active} aktive).',
			none: 'Gerade bietet kein IPFS-Knoten dieses Backup an – oder das Routing kennt keinen.',
			failed: 'Das IPFS-Routing hat nicht geantwortet: {error}',
			spread: 'Nach Netz: {networks}. Nach Land: {countries}.',
			node: 'Knoten',
			ip: 'IP',
			place: 'Ort',
			network: 'Netz',
			notAleph: 'kein Aleph-Knoten',
			noPlace: 'unbekannt'
		},
		full: 'Neues Vollbackup',
		chainFirst:
			'Das erste Backup ist ein Vollbackup: alles, was dieser Browser hält. Danach sichert „Jetzt sichern“ nur noch, was seitdem neu ist.',
		chainNext:
			'„Jetzt sichern“ sichert nur, was seit dem letzten Backup neu ist – Zuwachs {sequence} zum Vollbackup vom {date}. Zum Wiederherstellen braucht es das Vollbackup und alle Zuwächse; Aleph bewahrt jeden auf, bis er vergessen wird.',
		chainElsewhere: 'einem anderen Gerät',
		nothingNew: 'Seit dem letzten Backup ist nichts dazugekommen.',
		madeIncrement:
			'Zuwachs {sequence} gesichert: {size}, {entries} neue Einträge, {files} neue Belegdateien – {kept}.',
		kindFull: 'Vollbackup',
		kindIncrement: 'Zuwachs {sequence}',
		byMember: 'von {name}',
		byAMember: 'von einem Mitglied',
		chainGap:
			'Aleph hat einen Zuwachs dieser Kette abgelehnt, einen späteren aber behalten. Damit lässt sich die Kette nicht mehr lückenlos wiederherstellen: Mach ein neues Vollbackup (Erweitert → Neues Vollbackup).',
		oldBridge:
			'Die Bridge hat den Zuwachs ohne Verweis auf sein Vollbackup bei Aleph abgelegt – sie ist älter als diese Seite. Bridge aktualisieren (git pull, pnpm install, neu starten); das nächste Backup sichert alles seit dem letzten noch einmal.',
		creditsLink: 'Credits kaufen oder überweisen (Aleph-Dashboard)',
		grantDashboard:
			'Oder im Aleph-Dashboard, mit der Wallet des Kontos: unter Berechtigungen die Adresse oben eintragen, Nachrichtentyp STORE, Kanal {channel}.',
		grantDashboardLink: 'Berechtigungen öffnen',
		now: 'Jetzt sichern',
		ingestGone:
			'Alephs IPFS-Host nimmt gerade keine Uploads an. Ohne Freigabe dieses Browsers gehen Backups nur bis {limit} über Alephs API; dieses hat {size}. Richte die Freigabe oben ein – dann gehen Backups bis 1 GB –, oder lass Zuwächse laufen. Nichts wurde aufbewahrt und nichts kostet.',
		tooBig:
			'Dieses Backup hat {size}; Aleph nimmt in einem Stück höchstens {limit}. Nichts wurde aufbewahrt und nichts kostet.',
		uploadTimedOut:
			'Der Upload zu Aleph ist nach {minutes} Minuten nicht fertig geworden: Für {size} war die Leitung zu langsam oder unterbrochen. Nichts wurde aufbewahrt und nichts kostet. Erneut versuchen, am besten an einer schnelleren Leitung und mit diesem Tab im Vordergrund.',
		keepOn:
			'Auf einem Telefon: Bildschirm anlassen und den Tab im Vordergrund halten. Belege hält den Bildschirm wach, solange das hier läuft, wo der Browser das zulässt; danach hält ihn „Bildschirm wach halten“ oben im Kopf an. Geht der Tab in den Hintergrund oder sperrst du das Telefon, hält der Browser an.',
		keepWorking:
			'Du kannst in Belege weiterarbeiten: Das Backup läuft weiter, oben im Kopf siehst du, wie weit es ist. Nur den Tab nicht schließen oder neu laden.',
		auto: {
			label: 'Automatisch sichern (auf diesem Gerät)',
			hint: 'Fünf Minuten nach der letzten Änderung sichert Belege von selbst, was neu ist – als Zuwachs, nie als Vollbackup. Nur solange der Tab offen ist, das Netz nicht pausiert, dieser Browser freigegeben ist oder die Bridge läuft die Credits länger als 30 Tage reichen und Aleph den letzten Zuwachs nicht abgelehnt hat. Auf einem Gerät einschalten, nicht auf mehreren.',
			unsaved: 'Noch nicht gesichert: {list}.'
		},
		badge: {
			unsaved: 'Nicht gesichert ({count})',
			unsavedTitle: 'Seit dem letzten Backup geändert: {list}',
			autoIn: 'Automatisches Backup in {minutes} Min.',
			autoShort: 'in {minutes} Min.',
			byHand: 'Zum Sichern: Backup → „Jetzt sichern“, oder dort „Automatisch sichern“ einschalten.',
			blocked: {
				paused: 'Das Netz ist pausiert: kein automatisches Backup.',
				chain: 'Das nächste Backup ist ein Vollbackup – das startet nur von Hand.',
				key: 'Weder ist dieser Browser freigegeben noch läuft die Bridge: kein automatisches Backup.',
				credits:
					'Die Credits reichen keine 30 Tage mehr: kein automatisches Backup. „Jetzt sichern“ geht weiter.',
				refused:
					'Aleph hat den letzten Zuwachs abgelehnt: kein automatisches Backup, bis wieder eines aufbewahrt ist. Gründe und „Jetzt sichern“ im Backup.',
				unknown:
					'Aleph kennt den letzten Zuwachs nicht: kein automatisches Backup, bis wieder eines aufbewahrt ist. „Aleph erneut beauftragen“ oder „Jetzt sichern“ im Backup.',
				retrying:
					'Das letzte automatische Backup ist fehlgeschlagen. Belege versucht es später noch einmal, nicht alle fünf Minuten – Details und „Jetzt sichern“ im Backup.',
				error:
					'Das automatische Backup ist fehlgeschlagen und wartet jetzt auf dich: Von selbst geht nichts mehr hoch, bis ein „Jetzt sichern“ gelingt. Details im Backup.'
			},
			title: 'Zum Backup',
			packing: 'Backup wird gepackt',
			uploading: 'Backup {percent} %',
			uploadingUnmeasured: 'Backup wird hochgeladen',
			asking: 'Backup wartet auf dich',
			keeping: 'Backup: Aleph wird beauftragt'
		},
		step: {
			packing: 'Wird gepackt und versiegelt …',
			uploading: 'Wird zu Aleph hochgeladen …',
			asking: '…',
			keeping: 'Aleph wird beauftragt …'
		},
		vaultOffer: {
			title: 'Tresor bei Aleph hinterlegen?',
			text: 'Dann findet ein leeres Gerät mit diesem Passkey allein die Bücher und diese Backups – ohne Adresse, ohne Wiederherstellungswörter. Hinterlegt wird der Tresor versiegelt, ohne Namen, mit dem zahlenden Konto versiegelt dabei. Ohne ihn trägst du auf dem leeren Gerät die Adresse des Kontos ein.',
			yes: 'Ja, hinterlegen',
			keeping: 'Wird hinterlegt …',
			no: 'Nein, nur hier',
			kept: 'Bei Aleph hinterlegt. Jedes weitere Backup hält ihn aktuell.'
		},
		paused: 'Das Netz ist pausiert.',
		made: 'Gesichert: {size}, {entries} Einträge, {files} Belegdateien – {kept}.',
		kept: 'von Aleph aufbewahrt',
		pending: 'Aleph hat noch nicht bestätigt',
		forgotten: 'bei Aleph gelöscht',
		list: {
			title: 'Backups',
			intro:
				'Ein Vollbackup und seine Zuwächse bilden eine Kette. „Wiederherstellen“ holt eine Kette in diese Bücher: Was hier ist, bleibt, was fehlt, kommt dazu. Ältere Ketten kosten Credits, bis du sie löschst.',
			leavesTitle: 'Was beim Wiederherstellen und bei „Wer hält es?“ hinausgeht',
			none: 'Noch kein Backup – weder hier noch bei Aleph für dieses Konto. Oben die Adresse des zahlenden Kontos eintragen, oder unten eine CID.',
			unlisted:
				'Aleph hat die Liste der Backups gerade nicht geliefert; gezeigt wird, was dieser Browser weiß.',
			current: 'aktuell',
			elsewhere: 'von einem anderen Gerät',
			elsewhereRow: 'Von einem anderen Gerät gesichert: Was drin ist, weiß dieser Browser nicht.',
			sizeUnknown: 'Größe unbekannt',
			showGone: '{count} gelöschte Ketten anzeigen',
			showGoneOne: '1 gelöschte Kette anzeigen',
			drop: 'Aus der Liste nehmen',
			details: 'Details',
			byCid: 'Per CID wiederherstellen'
		},
		older: {
			title: 'Ältere Backup-Ketten',
			intro:
				'Jede Kette beginnt mit einem Vollbackup, die Zuwächse bauen darauf auf. Neue Backups gehen auf der aktuellen Kette weiter; ältere kosten weiter Credits, solange Aleph sie aufbewahrt.',
			chain: 'Vollbackup vom {at}',
			chainUndated: 'Vollbackup {cid}',
			increments: '{count} Zuwächse',
			incrementsOne: '1 Zuwachs',
			cost: '{size} · etwa {perDay} Credits am Tag',
			forget: 'Löschen',
			confirm:
				'Endgültig löschen? Aleph gibt diese Kette frei, und aus ihr lässt sich danach nichts mehr wiederherstellen – auch nicht mit der CID. Das aktuelle Backup bleibt.',
			confirmYes: 'Endgültig löschen',
			forgetting: 'Aleph wird beauftragt, sie zu löschen …',
			done: 'Gelöscht: {count} Aufträge bei Aleph freigegeben. Sie kosten ab jetzt nichts mehr.',
			incomplete:
				'Nicht alles wurde gelöscht: {count} Aufträge hat Aleph nicht freigegeben oder noch nicht bestätigt. Später noch einmal versuchen.',
			needsGrant:
				'Löschen kann nur der eigene Schlüssel dieses Browsers – erst die Freigabe oben einrichten.'
		},
		cid: 'Zurück bekommst du es über:',
		copyCid: 'CID kopieren',
		missing:
			'{count} Blöcke waren nicht in diesem Browser und fehlen im Backup. Mit Gerätesync: öffne die Bücher auf dem Gerät, das sie hat.',
		progress: {
			step: 'Schritt {index} von {total}',
			upload: '{sent} von {total} hochgeladen – {percent} %',
			uploadUnmeasured:
				'{size} werden hochgeladen – seit {seconds} s. Alephs IPFS-Host lässt den Fortschritt nicht mitzählen.',
			database: 'Datenbank {index} von {total}: {name}, {entries} Einträge …',
			files: 'Belegdateien: {done} von {total} …',
			sealing: '{size} werden versiegelt …'
		},
		contents: 'Was drin ist',
		files: 'Belegdateien',
		blocks: 'Blöcke insgesamt',
		history: 'Bisherige Backups'
	},
	table: {
		search: 'Suchen …',
		searchIn: 'Suchen in: {what}',
		count: '{count} Einträge',
		countOf: '{shown} von {count}',
		noMatch: 'Nichts gefunden – die Suche oder ein Filter schließt alles aus.',
		sortBy: 'Sortieren nach',
		sortNone: 'wie vorgegeben'
	},
	credits: {
		title: 'Le Space Credits',
		terms: {
			label: 'Geschäftsbedingungen',
			due: 'Bevor du auflädst oder ein Paket wählst: die Allgemeinen Geschäftsbedingungen von Le Space für Belege.',
			announced:
				'Neue Geschäftsbedingungen (Fassung {version}): Für dich gelten sie ab {date}, bis dahin die Fassung {accepted}, der du zugestimmt hast. Du kannst schon jetzt zustimmen.',
			published: 'Fassung {version} veröffentlicht am {date}; für neue Verträge gilt sie seitdem.',
			germanNote: 'Die Geschäftsbedingungen sind auf Deutsch; der deutsche Text gilt.',
			read: 'AGB lesen (Fassung {version})',
			consent: 'Ich habe die AGB in der Fassung {version} gelesen und stimme ihnen zu.',
			agree: 'Zustimmen',
			accepted: 'Den AGB in der Fassung {version} hast du zugestimmt.',
			needed: 'Stimme zuerst den AGB zu: Integrationen → Aleph → Le Space Credits.'
		},
		legal: { terms: 'AGB', privacy: 'Datenschutz', security: 'Sicherheit' },
		what: 'Ein Guthaben in Euro bei Le Space, wie ein Gutschein. Damit bezahlst du die Angebote von Le Space für Belege: heute die gehostete Bridge, später auch KI über Le Space. Le Space Credits sind keine Kryptowährung, und es wird nichts für dich oder in eine Wallet gekauft: Le Space bezahlt mit deinem Guthaben selbst die Rechenzeit der VM bei Aleph Cloud. Die gehostete Bridge kannst du stattdessen auch selbst bezahlen: mit eigenen Aleph-Credits auf dem Aleph-Schlüssel der Bücher (Integrationen → Aleph), ohne Le Space. Eine KI mit eigenem Zugang richtest du in der Bridge ein; sie läuft ohne Le Space. Aufgeladen mit Karte über Stripe, ohne Konto und ohne Abo. Das Guthaben gehört zu den Büchern: Jedes eigene Gerät sieht dasselbe.',
		offNote: 'Aus. Erst nach dem Einschalten fragt Belege credits.le-space.de nach dem Guthaben.',
		switchOn: 'Le Space Credits einschalten',
		switchOff: 'Ausschalten',
		paused: 'Das Netz ist pausiert: Guthaben und Aufladen ruhen.',
		reserved: 'davon für laufende Aufrufe vorgemerkt: {amount}',
		lineKi: 'KI diesen Monat',
		lineVm: 'Gehostete Bridge diesen Monat',
		package: 'Paket {id}: noch etwa {hours} Stunden in dieser Periode',
		topUp: '{amount} kostenpflichtig aufladen',
		withdraw: {
			button: 'Vertrag widerrufen',
			quoteTitle: 'Diese Verträge kannst du noch widerrufen (14 Tage ab Abschluss):',
			none: 'Gerade kannst du nichts widerrufen: Die Widerrufsfrist von 14 Tagen ist für alle Verträge abgelaufen, oder es gibt keinen.',
			item: '{what}, abgeschlossen am {date}, widerrufbar bis {until}',
			credits: 'Aufladung {amount}',
			plan: 'Monatspaket „{plan}“',
			subscription: 'Abonnement',
			backup: 'Backup ({what})',
			effect:
				'Ein widerrufenes Monatspaket endet sofort, seine Credits kommen ins Guthaben zurück; für widerrufene Aufladungen beantragt Le Space die Erstattung des nicht genutzten Guthabens; ein widerrufenes Abonnement endet sofort.',
			yes: 'Jetzt widerrufen',
			done: 'Widerruf eingegangen am {date}. Widerrufen:',
			refund: 'Die Erstattung des nicht genutzten Guthabens ist beantragt.',
			credited: '{amount} aus dem Paket sind deinem Guthaben wieder gutgeschrieben.',
			mail: 'Hast du bei Stripe bezahlt, schickt Le Space eine Bestätigung per E-Mail an die Adresse, die du dort angegeben hast.',
			ownerOnly: 'Widerrufen und kündigen kann nur, wem die Bücher gehören.'
		},
		end: {
			button: 'Verträge hier kündigen',
			title: 'Vertrag kündigen',
			contract:
				'Monatspaket „{plan}“ ({id}) der gehosteten Bridge, bezahlt aus dem Guthaben, laufende Periode bis {date}.',
			effect:
				'Die Kündigung gilt zum Ende der laufenden Periode; bis dahin läuft das Paket weiter, danach verlängert es sich nicht mehr.',
			yes: 'Jetzt kündigen',
			none: 'Gerade läuft kein Vertrag, den du kündigen kannst: Ein Aufladen ist ein einmaliger Kauf und endet von selbst.',
			ending: 'Das Monatspaket „{plan}“ verlängert sich nicht mehr und endet am {date}.',
			subscribed:
				'Dieses Paket ist ein Abonnement bei Stripe: Kündige es im Kundenportal von Stripe.',
			done: 'Kündigung eingegangen am {received}. Das Monatspaket „{plan}“ endet am {date}.',
			mail: 'Hast du bei Stripe bezahlt, schickt Le Space eine Bestätigung per E-Mail an die Adresse, die du dort angegeben hast.'
		},
		planWithdrawn:
			'Du hast in den letzten 30 Tagen ein Paket widerrufen. Ein neues Paket aus dem Guthaben geht nur mit der Erklärung zum Widerruf: Setze das Häkchen und buche noch einmal.',
		payTitle: 'Aufladen mit Stripe',
		withdrawal:
			'Ich möchte, dass Le Space sofort mit der Leistung beginnt. Mir ist bekannt, dass ich mein Widerrufsrecht verliere, sobald die Leistung vollständig erbracht ist; bis dahin erstattet Le Space bei einem Widerruf das nicht genutzte Guthaben.',
		toPayment: 'Weiter zur Zahlung',
		cancel: 'Abbrechen',
		ownWindow: 'Zahlung im eigenen Fenster öffnen',
		paidElsewhere: 'Ich habe bezahlt',
		waiting: 'Warte, bis die Zahlung gebucht ist …',
		booked: 'Aufgeladen.',
		notYet: 'Die Zahlung ist noch nicht gebucht. Das Guthaben erscheint, sobald Stripe sie meldet.',
		refund: 'Restguthaben erstatten lassen',
		refundConfirm:
			'Das ganze freie Guthaben zurück auf die Karte? Ein laufendes Paket endet mit seiner Periode.',
		refundYes: 'Ja, erstatten',
		refundAsked: 'Erstattung angefragt. Le Space prüft sie und zahlt über Stripe zurück.',
		refundPending: 'Eine Erstattung ist angefragt.',
		refundDone: '{amount} am {date} erstattet.',
		purchasesTitle: 'Aufladungen',
		invoice: 'Rechnung',
		invoicePending: 'Rechnung folgt',
		testMode: 'Noch im Testbetrieb: Aufladen ist bald möglich. Bis dahin wird nichts berechnet.',
		account: 'Kennung deiner Bücher bei {host} (Le Space überträgt an diese Adresse nichts):'
	},
	aleph: {
		title: 'Aleph Cloud (Hosting-Credits)',
		what: 'Aleph stellt keine Rechnung aus: Hosting und Speicher werden mit Credits bezahlt. Hier entsteht pro Aleph-Konto und Monat ein Verbrauchsnachweis als Eigenbeleg – Anfangs- und Endbestand, Aufladungen, Verbrauch je Tag (Speicher gesammelt, jede Instanz einzeln) mit Euro-Wert. Nur gelesen: nichts wird signiert oder bewegt.',
		needsBridge: 'Braucht die gekoppelte Bridge.',
		scanLabel: 'Eigene Ethereum-Adressen bei Aleph prüfen',
		scanPrivacy:
			'Die Adressen unter „Eigene Wallets“ (Ethereum und andere EVM-Chains) werden bei Aleph nach Credits gefragt. Aleph kann daraus schließen, dass sie zusammengehören.',
		extraLabel: 'Weiteres Aleph-Konto (0x…)',
		extraAdd: 'Hinzufügen',
		extraName: 'Bezeichnung (optional)',
		extraNamePlaceholder: 'z. B. Projekt oder Zweck',
		extras: 'Von Hand eingetragene Konten – sie werden bei jeder Prüfung mitgefragt:',
		extraRemove: 'Entfernen',
		extraState: {
			has: 'bei Aleph gefunden',
			nothing: 'Aleph führt hier weder Credits noch Buchungen',
			unchecked: 'noch nicht geprüft'
		},
		badAddress: 'Das ist keine Aleph-Kontoadresse (0x und 40 Hex-Zeichen).',
		scan: 'Bei Aleph prüfen',
		scanning: 'Prüfe …',
		scanned: '{asked} Adressen geprüft, {found} davon mit Aleph-Credits.',
		purchasesFound:
			'{count} Käufe von Credits neu gelesen: Die Zahlungen dahinter brauchen keinen eigenen Beleg.',
		none: 'Noch kein Aleph-Konto gefunden. Prüfung einschalten oder ein Konto eintragen, dann „Bei Aleph prüfen“.',
		credits: '{credits} Credits (Stand {date})',
		month: 'Monat',
		make: 'Verbrauchsnachweis erstellen',
		making: 'Erstelle …',
		exists: 'Nachweis {number} liegt unter Belege.',
		made: 'Eigenbeleg {number} für {month} erstellt ({eur}); er liegt unter Belege.',
		correct: 'Berichtigen',
		correctConfirm:
			'Den Verbrauchsnachweis {number} für {month} berichtigen? Die App liest den Monat neu von Aleph und stellt einen neuen Nachweis mit neuer Nummer aus, der {number} ersetzt. {number} bleibt mit seiner Nummer und seiner Datei in den Büchern, gilt aber nicht mehr und verschwindet aus den Listen.',
		corrected: 'Nachweis {number} für {month} ausgestellt ({eur}); er ersetzt {replaced}.'
	},
	filecoinPay: {
		title: 'Filecoin Pay (Speicher in der Filecoin Onchain Cloud)',
		what: 'Für Speicher in der Filecoin Onchain Cloud stellt niemand eine Rechnung aus: Die Wallet zahlt USDFC auf ein Guthaben im Zahlungsvertrag Filecoin Pay ein, und der Vertrag rechnet daraus von Zeit zu Zeit mit den Speicheranbietern ab. Hier entsteht pro Wallet und Monat ein Verbrauchsnachweis als Eigenbeleg – Anfangs- und Endbestand, Ein- und Auszahlungen, jede Abrechnung mit Anbieter und Euro-Wert. Nur gelesen: nichts wird signiert oder bewegt.',
		needsBridge: 'Braucht die gekoppelte Bridge.',
		privacy:
			'Geprüft werden deine Filecoin-Wallets mit einer Adresse, für die ein Vertrag ein Guthaben führen kann (f410f…). Dabei sehen der Index der Filecoin-Pay-Macher (bei Goldsky) und Blockscout die Adresse und die IP-Adresse der Bridge.',
		scan: 'Filecoin-Wallets prüfen ({count})',
		scanning: 'Prüfe …',
		scanned: '{asked} Wallets geprüft, {found} davon mit Guthaben oder Rails in Filecoin Pay.',
		none: 'Noch keine Wallet mit Guthaben in Filecoin Pay gefunden. „Filecoin-Wallets prüfen“ fragt nach.',
		funds: '{funds} USDFC, davon {locked} gebunden · {rails} Rails (Stand {date})',
		month: 'Monat',
		show: 'Monat anzeigen',
		reading: 'Lese …',
		make: 'Verbrauchsnachweis erstellen',
		exists: 'Nachweis {number} liegt unter Belege.',
		made: 'Eigenbeleg {number} für {month} erstellt ({eur}); er liegt unter Belege.',
		opening: 'Anfangsbestand',
		deposits: '+ Eingezahlt',
		withdrawals: '− Ausgezahlt',
		usage: '− Abgerechnet',
		closing: '= Endbestand',
		noUsage: 'In diesem Monat wurde nichts abgerechnet.',
		oneTime: 'Einmalzahlung',
		col: {
			time: 'Abgerechnet',
			rail: 'Rail',
			payee: 'Anbieter',
			until: 'Bezahlt bis'
		},
		source: {
			index: 'Quelle: der Index der Filecoin-Pay-Macher; Ein- und Auszahlungen von Blockscout.',
			logs: 'Quelle: die Ereignisse des Zahlungsvertrags bei Blockscout (der Index hat nicht geantwortet).',
			transfers:
				'Blockscout hat nicht geantwortet: Ein- und Auszahlungen stammen aus den Überweisungen laut Filfox. Was eine andere Adresse eingezahlt hat, fehlt; die Bestände weichen dann darum ab.'
		},
		noKey:
			'Die Bridge fragt Blockscout ohne Schlüssel – das reicht für wenige Abfragen, dann antwortet Blockscout minutenlang nicht. Mit einem kostenlosen Blockscout-Schlüssel entfällt das; im Terminal:',
		limits:
			'Grenzen: Gelesen wird nur USDFC. Abrechnungen hinken dem Verbrauch hinterher – jede nennt, bis wann sie bezahlt; was seitdem aufgelaufen ist, steht noch nicht darin. Was eine Wallet selbst über Rails einnimmt, wird nicht gelesen.'
	},
	uploadPanel: {
		open: 'Belege hochladen',
		title: 'Belege hochladen',
		zone: 'Belege hochladen',
		zoneHint: 'oder Dateien hierher ziehen – auf jeder Seite',
		types: 'PDF, PNG, JPEG, GIF, WebP · mehrere auf einmal',
		busy: 'Lade hoch …',
		goto: 'Zu den Belegen',
		close: 'Schließen',
		drop: 'Zum Hochladen loslassen'
	},
	akash: {
		title: 'Verbrauchsnachweis',
		what: 'Akash stellt keine Rechnung aus. Pro Monat entsteht ein Eigenbeleg mit den Netzwerkgebühren, der Aufladung (AKT → ACT) und dem Verbrauch der Deployments; er deckt die Netzwerkgebühren des Monats.',
		month: 'Monat',
		make: 'Verbrauchsnachweis erstellen',
		making: 'Erstelle …',
		exists: 'Nachweis {number} liegt unter Belege.',
		made: 'Eigenbeleg {number} für {month} erstellt: {fees} Netzwerkgebühren verknüpft, Verbrauch {act} ACT.',
		act: {
			what: 'ACT entsteht durch Verbrennen von AKT und bezahlt die Deployments. Hier: was aufgeladen, verbraucht und übrig ist, zu Anschaffungskosten bewertet.',
			open: 'ACT-Konto anzeigen',
			loading: 'Lese Bestand und Deployments …',
			month: 'Monat',
			minted: 'Aufgeladen',
			used: 'Verbraucht',
			balance: 'Saldo',
			cost: 'Kosten Aufladung',
			usedCost: 'Verbrauch zu Kosten',
			summary:
				'Aufgeladen {minted} ACT für {cost} ({perAct} je ACT) · verbraucht {used} ACT ({usedCost}) · übrig {held} ACT auf der Wallet und {escrow} ACT im Escrow ({left}).',
			derived:
				'Bei älteren Aufladungen steht die ACT-Menge nicht mehr auf der Chain; sie ist aus Bestand, Escrow und Verbrauch abgeleitet und nach verbrannten AKT verteilt.',
			back: 'Zurückgetauscht in AKT: {back} ACT ({cost} zu Einstandskosten) – nicht verbraucht.',
			booking:
				'Ob die Aufladung als Anzahlung und erst der Verbrauch als Aufwand gebucht wird, entscheidet die Steuerberatung.',
			none: 'Noch keine Aufladung und kein Deployment.'
		}
	},
	pwa: {
		update: 'Eine neue Version von Belege ist da. Neu laden – danach mit dem Passkey entsperren.',
		reload: 'Neu laden',
		installWhat:
			'Belege lässt sich als App installieren: eigenes Fenster und Symbol, startet auch offline. Die Bücher bleiben auf diesem Gerät.',
		install: 'Als App installieren',
		later: 'Nicht jetzt',
		// The install dialog's pictures and the installed icon's shortcuts (lib/web-manifest.js, #1061).
		manifest: {
			screens: {
				home: 'Home: wie viele Zahlungen einen Beleg haben, und was noch offen ist',
				payments: 'Zahlungen mit ihren Belegen, automatisch zusammengeführt',
				crypto: 'Eine Krypto-Buchung mit dem Kurs ihres Tages und seiner Quelle',
				export: 'Der Monat für die Steuerberatung: DATEV-Export mit allen Belegen'
			},
			shortcuts: {
				receipts: 'Belege hochladen',
				questions: 'Offene Rückfragen',
				export: 'Monat exportieren'
			}
		}
	},
	takeover: {
		menu: 'Übernommen am …',
		title: 'Übernahme dieses Kontos',
		intro:
			'Für eine Wallet oder ein Börsenkonto, das es schon gab, bevor es der Firma gehörte – zum Beispiel als Darlehen mit den Schlüsseln übergeben, ohne Bewegung auf der Chain. Das Konto zählt ab dem Zeitpunkt der Übernahme: Der Bestand von da kommt als ein Zugang zum Kurs dieses Zeitpunkts in die Bücher, alles davor bleibt sichtbar, aber draußen.',
		account: 'Konto',
		date: 'Tag der Übernahme',
		time: 'Uhrzeit',
		zone: 'Zeitzone der Bücher: {zone}',
		held: 'Bestand zu diesem Zeitpunkt: {quantity} aus {count} früheren Buchungen.',
		heldNone: 'Vor diesem Zeitpunkt hält das Konto nach seinen Buchungen nichts.',
		last: 'Letzte Buchung davor: {date}.',
		contra: 'Gegenseite',
		contraLoan: 'Darlehen von {name}',
		contraAccount: 'Anderes Konto …',
		ledger: 'Sachkonto',
		noLender:
			'Noch kein Darlehensgeber eingerichtet. Lege ihn unter Darlehen an, oder wähle ein anderes Konto.',
		noLoanAccount:
			'Das Darlehenskonto ist noch nicht gespeichert (Einstellungen → Buchhaltung → Darlehen). Die Buchung wird ohne Gegenkonto angelegt; bestätige es danach an der Buchung.',
		value: 'Wert',
		valueRate: 'Kurs zum Zeitpunkt der Übernahme',
		valueManual: 'Euro-Wert von Hand',
		amount: 'Euro-Wert des Bestands',
		reason: 'Begründung',
		reasonHint: 'Woher der Wert stammt, zum Beispiel aus dem Vertrag oder dem Übergabeprotokoll.',
		save: 'Übernehmen',
		saveChange: 'Änderung übernehmen',
		saving: 'Wird gespeichert …',
		change: 'Übernahme ändern',
		undo: 'Übernahme zurücknehmen',
		cancel: 'Abbrechen',
		state: 'Übernommen am {date}: {quantity} · {value}',
		stateUnpriced: 'Übernommen am {date}: {quantity} · ohne Kurs',
		stateLoan: 'Gegenseite: Darlehen von {name}',
		stateAccount: 'Gegenseite: Konto {account}',
		before:
			'{count} frühere Buchungen stehen unter Zahlungen als „Vor der Übernahme“ und sind nicht in den Büchern.',
		drift:
			'Der Verlauf ergibt für den Zeitpunkt der Übernahme jetzt {held}, gebucht sind {booked}. Wahrscheinlich hat ein späterer Import ältere Buchungen gebracht. Ändere die Übernahme, damit der Bestand wieder stimmt.',
		unpriced:
			'Für diesen Zeitpunkt gab es keinen Kurs. Die Buchung steht ohne Euro-Wert in den Büchern; trage den Kurs an der Buchung nach.',
		open: 'Buchung öffnen',
		hint: 'Keine Steuerberatung. Ob die früheren Bewegungen privat waren und welcher Wert als Anschaffungskosten gilt, klärst du mit der Steuerberatung. Vertrag und Übergabeprotokoll gehören als Belege an die Buchung.',
		error: {
			moment: 'Der Zeitpunkt der Übernahme fehlt oder ist nicht lesbar.',
			future: 'Der Zeitpunkt der Übernahme liegt in der Zukunft.',
			account:
				'Eine Übernahme gibt es nur für eine Wallet oder ein Börsenkonto in einer Kryptowährung.',
			already: 'Dieses Konto ist schon übernommen. Ändere die Übernahme oder nimm sie zurück.',
			lender: 'Diesen Darlehensgeber gibt es nicht.',
			value: 'Der Euro-Wert muss größer als null sein.',
			reason: 'Ein Wert von Hand braucht eine Begründung.',
			nothing:
				'Zu diesem Zeitpunkt hält das Konto nach seinen Buchungen nichts: Es gibt nichts zu übernehmen.',
			noBridge:
				'Ohne Bridge gibt es keinen Kurs. Verbinde die Bridge oder trage den Wert von Hand ein.',
			notBooked: 'Die Buchung der Übernahme konnte nicht angelegt werden.'
		},
		booking: {
			purpose: 'Übernahme des Bestands',
			purposeLoan: 'Übernahme des Bestands · Darlehen von {lender}',
			type: 'Übernahme'
		}
	},
	walletBooks: {
		fee: 'Netzwerkgebühr',
		feeFailed: 'Netzwerkgebühr (fehlgeschlagene Transaktion)',
		storageDeposit: 'Storage-Deposit',
		securityDeposit: 'Sicherheitsdeposit des Token-Transfers',
		storageForTransfer: 'für die Überweisung an {to}, Tx {tx}',
		storageForTransferAnyone: 'für die Überweisung, Tx {tx}',
		storageForReceipt: 'für den ersten Eingang des Tokens, Tx {tx}',
		storageAlone: 'Registrierung bei {contract}',
		burned: 'Vom Projekt verbrannt',
		byOther: 'Von Dritten bewegt',
		stakingReward: 'Staking-Ertrag',
		miningReward: 'Mining-Ertrag',
		delegation: 'Delegation (Staking)',
		undelegation: 'Rückfluss aus Staking',
		swap: 'Tausch',
		ibc: 'IBC-Transfer',
		sent: 'Gesendet',
		received: 'Empfangen',
		unlisted: 'nicht gelistet',
		amountUnknown: 'Menge unbekannt',
		via: 'über {via}'
	},
	members: {
		ownerOnly:
			'Das kann nur, wem die Bücher gehören – ein Mitglied ändert die Passkeys und Wiederherstellungswörter der Bücher nicht.',
		title: 'Zusammenarbeit',
		intro:
			'Die Buchhaltung arbeitet mit ihrem eigenen Passkey in diesen Büchern: zuordnen, Eigenbelege, Export, Backup. Sie bekommt die Schlüssel zum Lesen und Sichern, nie die Wurzel deiner Bücher, und alles, was sie ändert, trägt ihren Namen.',
		list: 'Mitglieder',
		none: 'Noch kein Mitglied.',
		role: { bookkeeping: 'Schreibt mit', reader: 'Liest mit' },
		readOnly: 'Diese Bücher sind für dich nur zum Lesen offen.',
		writeAccess: {
			arriving:
				'Schreibrechte werden noch übertragen … Lesen kannst du schon. Importieren, Zuordnen und Ändern geht von selbst, sobald sie da sind.',
			late: 'Deine Schreibrechte sind noch nicht angekommen. Lesen kannst du schon, schreiben noch nicht. Die Bücher müssen dafür auch auf einem Gerät der Inhaberin oder des Inhabers offen und online sein. Ist das der Fall und es tut sich nichts, lade diese Seite neu. Hilft auch das nicht, lass dich aus den Büchern herausnehmen und mit einem neuen Beitrittscode wieder aufnehmen.',
			refused:
				'Schreibrechte werden noch übertragen. Es wurde nichts gespeichert – versuche es noch einmal, sobald sie da sind.'
		},
		devices: '{count} Gerät(e)',
		since: 'Mitglied seit {day}',
		lastSeen: 'zuletzt gesehen {time}',
		notSeen: 'noch nicht gesehen',
		removedList: '{count} herausgenommen',
		removedOn: 'herausgenommen am {day}',
		remove: {
			button: 'Herausnehmen',
			title: '{name} aus den Büchern nehmen?',
			writes:
				'Was das Mitglied bis jetzt geschrieben hat, bleibt. Was es danach schreibt, nimmt kein Gerät der Bücher mehr an.',
			devices:
				'Seine Geräte kommen von der Geräteliste und werden abgewiesen; ein neues Gerät kommt nur herein, wenn du es zulässt.',
			stays:
				'Was das Mitglied gelesen hat, behält es. Mit den Schlüsseln, die es hat, könnte es auch Späteres lesen, bis die Bücher neue Schlüssel bekommen.',
			yes: 'Herausnehmen',
			no: 'Abbrechen',
			reset:
				'Zurückgesetzt, was nur du einstellst und das Mitglied zuletzt eingestellt hatte: {keys}.',
			changed:
				'Das Mitglied hat zuletzt auch diese Einstellungen geändert – sieh sie dir an: {keys}.'
		},
		admit: {
			title: 'Mitglied aufnehmen',
			hint: 'Füge den Beitrittscode ein, den die Buchhaltung auf ihrem Gerät erzeugt hat.',
			name: 'Name',
			books: 'Wie die Bücher für sie heißen',
			code: 'Beitrittscode',
			button: 'Aufnehmen',
			role: 'Rolle',
			roleBookkeeping: 'Buchhaltung oder Assistenz: liest, schreibt unter eigenem Namen, sichert',
			bridge: 'darf deine Bridge nutzen (Bank, Postfach, KI)',
			roleReader: 'liest mit, schreibt nichts, kein Backup, keine Bridge',
			read: 'Beitrittscode prüfen',
			compare:
				'Prüfzeichen: {fingerprint}. Steht auf dem Gerät der Buchhaltung dasselbe? Erst dann aufnehmen – ein anderes heißt, der Code wurde unterwegs getauscht.',
			matches: 'Stimmt mit ihrem Gerät überein',
			booksCheck:
				'Prüfzeichen deiner Bücher: {fingerprint}. Die Buchhaltung sieht es, bevor sie beitritt, und vergleicht es mit diesem.',
			answer: 'Antwort für die Buchhaltung',
			answerHint:
				'Schick ihr diese Antwort, per Mail oder Chat. Nur das Gerät, das den Beitrittscode erzeugt hat, kann sie öffnen.'
		},
		error: {
			code: 'Das ist kein Beitrittscode, oder er ist beschädigt. Lass die Buchhaltung einen neuen erzeugen.',
			answer: 'Das ist keine Antwort auf einen Beitrittscode, oder sie wurde verändert.',
			otherCode:
				'Diese Antwort gehört zu einem anderen Beitrittscode. Sie öffnet sich nur auf dem Gerät, das ihn erzeugt hat.',
			unknown: 'Dieses Mitglied kennen die Bücher nicht, oder es ist schon herausgenommen.',
			removedBefore:
				'Dieser Beitrittscode gehört zu einem Mitglied, das herausgenommen wurde. Für einen neuen Beitritt erzeugt die Person auf ihrem Gerät einen neuen Code.'
		},
		join: {
			title: 'Einer Buchhaltung beitreten',
			hint: 'Für die Buchhaltung: Erzeuge hier einen Beitrittscode und schick ihn an die Person, deren Bücher du führst. Lass diese Seite offen, bis ihre Antwort da ist.',
			name: 'Dein Name',
			button: 'Beitrittscode erzeugen',
			code: 'Dein Beitrittscode',
			check: 'Prüfzeichen: {fingerprint}',
			answer: 'Antwort einfügen',
			read: 'Antwort prüfen',
			booksCompare:
				'Die Antwort öffnet die Bücher „{books}“, Prüfzeichen {fingerprint}. Steht beim Inhaber dasselbe? Sonst kommt sie nicht von ihm.',
			matches: 'Stimmt mit dem Gerät des Inhabers überein',
			finish: 'Beitreten',
			cancel: 'Abbrechen',
			done: 'Du bist Mitglied der Bücher „{books}“. Sie öffnen sich mit deinem Passkey beim nächsten Entsperren.',
			noPasskey: 'Dieser Browser kennt keinen Passkey für Belege.',
			noCode: 'Erst einen Beitrittscode erzeugen – die Antwort passt nur zu ihm.'
		}
	},
	devices: {
		files: {
			title: 'Belegdateien auf diesem Gerät',
			checking: 'Die Belegdateien werden geprüft …',
			allHere: 'Alle {total} Belegdateien sind auf diesem Gerät.',
			none: 'Noch keine Belegdateien.',
			summary: '{here} von {total} Belegdateien sind auf diesem Gerät.',
			fetching: '{count} werden gerade von einem eigenen Gerät geholt.',
			listToggle: 'Belege, deren Datei hier noch fehlt ({count})',
			stateFetching: 'wird geholt',
			stateWaiting: 'wartet auf ein eigenes Gerät, das sie hat',
			stateLarge: 'groß – kommt beim Öffnen',
			unnamed: 'Beleg ohne Namen'
		},
		title: 'Eigene Geräte',
		what: 'Dieselben Bücher auf deinem Telefon oder einem zweiten Rechner: Beide Geräte brauchen denselben Passkey (über den Schlüsselbund synchronisiert) und die eingeschaltete Synchronisation – oder ein Gerät mit eigenem Passkey kommt per QR dazu („Mit eigenem Passkey zu Büchern auf einem anderen Gerät“ auf seinem Startbildschirm).',
		status: {
			connected: 'Andere Geräte verbunden: {connected} von {count}',
			none: 'Noch kein anderes Gerät – eins kommt unter „Erweitert“ dazu.'
		},
		newScopes: 'Was ein neues Gerät an der Bridge darf',
		newScopesText:
			'Gilt für das nächste Gerät, das du hier hinzufügst – per QR-Code, per ID oder wenn du es hereinlässt. Später änderst du es pro Gerät unten unter „Darf an der Bridge“.',
		advanced: 'Erweitert',
		off: 'Auf diesem Gerät ist die Synchronisation aus. Einschalten im Hinweis „Datenschutz & Technik“ unter „Eigene Geräte synchronisieren“; sie gilt ab dem nächsten Entsperren.',
		openConsent: 'Hinweis öffnen',
		pending: 'Eingeschaltet – gilt ab dem nächsten Entsperren (Seite neu laden).',
		self: 'Kennung dieses Geräts',
		selfHint: 'Auf dem anderen Gerät unter „Gerät hinzufügen“ eintragen.',
		reachable: 'über den Relay erreichbar',
		notReachable: 'wartet auf den Relay …',
		copy: 'Kennung kopieren',
		add: 'Gerät hinzufügen',
		addLabel: 'Kennung des anderen Geräts',
		addButton: 'Verbinden',
		list: 'Bekannte Geräte',
		memberOf: 'Gerät von {name}',
		asking:
			'Ein Gerät mit dem Schlüssel dieser Bücher möchte dazukommen. Lass es nur herein, wenn es deins oder das eines Mitglieds ist – ein herausgenommenes Mitglied hat den Schlüssel noch.',
		askingYes: 'Zulassen',
		askingNo: 'Ablehnen',
		connected: 'verbunden',
		direct: 'direkt',
		viaRelay: 'über den Relay',
		hosted: 'gehostet, attestiert',
		bridgeShare: 'Bridge dieses Rechners für eigene Geräte freigeben',
		bridgeShareText:
			'Nur auf dem Rechner, auf dem die Bridge läuft und gekoppelt ist: Deine anderen Geräte (dasselbe Buch, in der Liste unten) nutzen Bank, Postfach, KI, Kurse und Wallets über ihn. Nur lesende und fragende Abfragen, keine Einrichtung, nichts wird gelöscht; der Zugang zur Bridge bleibt hier. Gilt ab dem nächsten Entsperren, solange dieser Tab offen und entsperrt ist.',
		bridgeServed: 'Die Bridge dieses Rechners steht deinen Geräten zur Verfügung.',
		bridgeAccess: {
			title: 'Zugang zur Bridge',
			text: 'Ein neues eigenes Gerät darf an der Bridge alles, was es bisher durfte. Das Gerät, das die Bridge gekoppelt hat, legt hier je Gerät fest, welche Bereiche es nutzen darf. Wer die Bridge 90 Tage nicht nutzt, verliert den Zugang, bis dieses Gerät ihn erneuert. Ein Mitglied hat Zugang nur, wenn du es beim Aufnehmen erlaubt hast.',
			thisDevice: 'Dieses Gerät',
			holder: 'hat die Bridge gekoppelt, läuft nicht ab',
			until: 'Zugang bis {date}',
			lapsed: 'Zugang abgelaufen',
			lastUsed: 'zuletzt genutzt am {date}',
			narrowed: 'eingeschränkt auf {count} Bereiche',
			renew: 'Erneuern',
			askHolder: 'auf dem Gerät erneuern, das die Bridge gekoppelt hat',
			scopes: 'Darf an der Bridge',
			onlyHolder: 'Ändern kann das nur das Gerät, das die Bridge gekoppelt hat.',
			saving: 'wird gespeichert …',
			saveFailed: 'Nicht gespeichert: {reason}',
			scope: {
				bankRead: 'Bank lesen',
				bankLink: 'Banken verbinden',
				mailRead: 'Mails lesen',
				mailWrite: 'Mails in den Papierkorb',
				paperlessRead: 'Paperless lesen',
				llm: 'KI-Modell',
				backup: 'Sicherung',
				share: 'Teilen',
				chainsRead: 'Wallets und Kurse lesen'
			},
			usage: 'Aufrufe: {calls} · abgelehnt: {refused}',
			usageText:
				'Was dieses Gerät an der Bridge aufgerufen hat: nur Befehl, Anzahl und Zeit, keine Inhalte.',
			usageNone: 'noch keine Aufrufe',
			usageItem: '{calls}× erlaubt · {refused}× abgelehnt · zuletzt {date}'
		},
		bridgePending: 'Freigegeben – gilt ab dem nächsten Entsperren (Seite neu laden).',
		notConnected: 'nicht verbunden',
		unnamed: 'Gerät ohne Namen',
		showQr: 'Als QR-Code zeigen',
		hideQr: 'QR-Code ausblenden',
		qrLabel: 'QR-Code mit der Kennung dieses Geräts',
		qrHint: 'Auf dem anderen Gerät unter „Gerät hinzufügen“ mit „QR-Code scannen“ erfassen.',
		scan: 'QR-Code scannen',
		scanStop: 'Scannen abbrechen',
		scanHint:
			'Den QR-Code des anderen Geräts vor die Kamera halten. Das Bild bleibt auf diesem Gerät.',
		scanFailed:
			'Die Kamera ließ sich nicht öffnen ({reason}). Die Kennung lässt sich auch einfügen.',
		scanWrong: 'Dieser QR-Code ist keine Gerätekennung.',
		bothMode:
			'„Beides“: Ein neues Gerät kommt per QR-Code oder über den Relay deiner Bridge dazu; danach treffen sich die Geräte auch über die öffentlichen Relays.',
		lastData: 'zuletzt Daten: {time}',
		noData: 'noch keine Daten von diesem Gerät gesehen',
		log: {
			title: 'Sync-Protokoll ({count})',
			what: 'Was zwischen deinen Geräten kam und ging, je Eintrag: wann, von welchem Gerät, welches Buch, was es ist. Nur auf diesem Gerät, versiegelt, die neuesten 300 – nie in den Büchern, sonst protokollierte jedes Gerät das Protokoll der anderen. „Von“ nennt das Gerät, mit dem die Datenbank zuletzt abgeglichen hat.',
			from: 'von {device}',
			here: 'hier geschrieben',
			someDevice: 'einem Gerät',
			op: { new: 'neu', changed: 'geändert', deleted: 'gelöscht' },
			empty: 'Noch nichts – es erscheint, sobald Einträge zwischen den Geräten gehen.',
			clear: 'Protokoll leeren'
		},
		qrMode: {
			what: 'Ohne Relay: Ein Gerät zeigt eine Einladung, das andere scannt sie und zeigt seine Antwort, das erste scannt die Antwort. Dann sind beide direkt verbunden – kein Relay, kein Server dazwischen.',
			invite: 'Einladung zeigen',
			inviteLabel: 'QR-Code mit der Einladung dieses Geräts',
			inviteHint:
				'Mit der Kamera des anderen Geräts scannen – der Code ist ein Link, der Belege dort öffnet – oder dort in Belege mit „QR-Code scannen“. Dann dessen Antwort hier mit „QR-Code scannen“ erfassen. Gilt zehn Minuten.',
			byLink: 'Die Einladung kam per Link: Das ist die Antwort darauf.',
			answerLabel: 'QR-Code mit der Antwort dieses Geräts',
			answerHint: 'Mit dem Gerät scannen, das die Einladung gezeigt hat.',
			copy: 'Code kopieren',
			pasteLabel: 'Oder den Code des anderen Geräts einfügen',
			use: 'Verwenden',
			connected: 'Verbunden: Das andere Gerät hat den Passkey bewiesen und ist hinzugefügt.',
			limits:
				'Beide Geräte müssen im selben Netz sein (WLAN ohne Client-Isolation). Nach einem Neuladen oder einer abgerissenen Verbindung tauschen sie einmal neu Codes.'
		},
		handover: {
			title: 'Neues Gerät mit eigenem Passkey',
			what: 'Ein Gerät, das gerade deine Einladung beantwortet hat, möchte diese Bücher mit seinem eigenen Passkey öffnen. Mit „Zulassen“ bekommt es den Tresor der Bücher, versiegelt nur für dieses Gerät, und gleicht sich danach ab wie jedes eigene Gerät.',
			compare: 'Prüfe, dass dort {peer} als dieses Gerät steht und {self} als das andere.',
			only: 'Nur zulassen, wenn du das Gerät gerade selbst in der Hand hast. Der neue Passkey öffnet die Bücher danach auf jedem deiner Geräte; unter Einstellungen → Schlüssel lässt er sich wieder entfernen.',
			allow: 'Zulassen',
			deny: 'Ablehnen'
		},
		remove: 'Entfernen',
		removeConfirm: 'Wirklich entfernen',
		removeCancel: 'Abbrechen',
		removeWhat:
			'Die Geräte synchronisieren nicht mehr mit ihm, und es schaltet seine Synchronisation ab, sobald es davon erfährt. Wer den Passkey hat, kann die Bücher trotzdem öffnen – bei einem verlorenen Gerät den Passkey im Schlüsselbund löschen.',
		removed:
			'Dieses Gerät wurde auf einem anderen Gerät entfernt; die Synchronisation ist hier ausgeschaltet. Wieder einschalten im Hinweis „Datenschutz & Technik“ – dann gilt das neuere Einschalten.'
	},
	loans: {
		title: 'Darlehen',
		back: 'Zurück zu den Zahlungen',
		intro:
			'Je Darlehensgeber das Darlehenskonto: jede Auszahlung an die Firma und jede Rückzahlung nach Datum, mit dem laufenden Saldo – gleich, ob über ein Bankkonto, eine Börse oder eine Wallet. Das Darlehen wird in Euro geführt: Eine Bewegung in Krypto zählt mit ihrem Euro-Wert des Tages.',
		empty: {
			title: 'Noch kein Darlehensgeber eingerichtet.',
			how: 'Öffne unter Zahlungen die Buchung, mit der das Geld kam oder zurückging, und wähle „Darlehen …“: Dort legst du den Darlehensgeber mit Namen an. Oder lege ihn unten an und markiere die Buchungen danach.'
		},
		opening: 'Stand vor dem {date}',
		openingBalance: {
			legend: 'Anfangsbestand (Darlehen von vor der Buchhaltung in Belege)',
			amount: 'Betrag in Euro',
			date: 'Stand am Ende des Tages',
			source: 'Quelle',
			sourceExample: 'z. B. Saldo laut Jahresabschluss des Vorjahrs',
			hint: 'Für ein Darlehen, das schon bestand, bevor die Buchhaltung in Belege begann: der Stand am letzten Tag davor, meist dem letzten Tag des Vorjahrs. Nur das Kapital – noch nicht gezahlte Zinsen aus Vorjahren gehören nicht hinein; sie stehen im EB-Wert des Kontos für die Zinsverbindlichkeit. Zinsen laufen ab dem Tag danach. Als Darlehen markierte Buchungen bis zu diesem Tag zählen nicht mehr mit: Sie stecken im Anfangsbestand. Der DATEV-Export schreibt dafür keine Buchung – den Anfangsbestand trägt der EB-Wert des Darlehenskontos. Alle drei Felder leer: kein Anfangsbestand. Welcher Betrag der richtige ist, entscheidet die Steuerberatung.',
			invalid:
				'Der Anfangsbestand braucht einen Betrag über 0, den Tag, für den er gilt, und die Quelle – oder alle drei Felder bleiben leer.',
			note: 'Mit Anfangsbestand {amount} zum {date} ({source}). Dafür steht keine Buchung im DATEV-Export: Ihn trägt der EB-Wert des Darlehenskontos.',
			replaced:
				'{count} als Darlehen markierte Buchung(en) bis zu diesem Tag zählen nicht mit: Sie stecken im Anfangsbestand.',
			row: 'Anfangsbestand'
		},
		closing: 'Stand am {date}',
		paidOut: 'Ausgezahlt an die Firma',
		repaid: 'Zurückgezahlt',
		unpriced:
			'{count} Buchung(en) ohne Kurs: Sie haben keinen Euro-Wert und fehlen im Saldo. Trage den Kurs an der Buchung nach.',
		overpaid:
			'Es wurde {amount} mehr zurückgezahlt als ausgezahlt. Prüfe, ob eine Auszahlung fehlt oder eine Rückzahlung etwas anderes ist (zum Beispiel Zinsen).',
		withInterest: 'ohne {amount} Zinsen',
		noRate: 'ohne Kurs',
		noRows: 'Keine Bewegung in diesem Geschäftsjahr.',
		direction: { payout: 'Auszahlung', repayment: 'Rückzahlung', interest: 'Zinszahlung' },
		col: {
			date: 'Datum',
			account: 'Konto',
			text: 'Buchung',
			payout: 'Auszahlung',
			repayment: 'Rückzahlung',
			balance: 'Saldo'
		},
		edit: {
			open: 'Darlehensgeber bearbeiten',
			name: 'Name',
			ibans: 'Eigene IBANs (eine je Zeile)',
			addresses: 'Eigene Wallet-Adressen (eine je Zeile)',
			hint: 'Daran erkennt Belege den Darlehensgeber auf der anderen Seite einer Buchung. Ein Darlehen wird daraus erst, wenn der Verwendungszweck ein Darlehen oder eine Rückzahlung nennt – oder du die Buchung markierst.',
			save: 'Speichern',
			cancel: 'Abbrechen',
			invalid: 'Der Name fehlt, oder ein anderer Darlehensgeber heißt schon so.'
		},
		rate: {
			own: 'Eigene Zinssätze dieses Darlehensgebers',
			from: 'Gültig ab',
			percent: 'Zinssatz % pro Jahr',
			add: 'Zinssatz hinzufügen',
			remove: 'Entfernen',
			hint: 'Ab dem Tag gilt der Satz für den ganzen Saldo, davor der Standardsatz aus den Einstellungen. 0 heißt zinslos. Ohne eigenen Satz gilt der Standardsatz.',
			invalid:
				'Jeder Zinssatz braucht ein Datum und einen Satz zwischen 0 und 100 mit höchstens vier Nachkommastellen.',
			dayCount: 'Zinstage',
			dayCounts: {
				'act/act': 'taggenau (act/act)',
				'act/365': 'taggenau über 365 (act/365)',
				'30/360': 'kaufmännisch (30/360)'
			},
			isDefault: 'Zinssatz {rate} (Standard)',
			isOwn: 'Zinssatz {rate} seit {date}',
			none: 'Kein Zinssatz festgelegt'
		},
		interest: {
			title: 'Zinsen des Geschäftsjahrs',
			noRate:
				'Für dieses Darlehen ist kein Zinssatz festgelegt – auch kein zinsloses. Es wird nichts berechnet. Lege einen Standardsatz fest oder trage beim Darlehensgeber einen eigenen Satz ein.',
			toSettings: 'Zum Standardzinssatz',
			unpriced:
				'Eine Buchung dieses Darlehens hat keinen Kurs: Der Saldo steht nicht fest, die Zinsen werden nicht berechnet.',
			none: 'Kein Saldo in diesem Geschäftsjahr, keine Zinsen.',
			free: 'Zinslos: 0 % ist ausdrücklich festgelegt.',
			how: 'Je Zeile: Saldo × Zinssatz × Tage ÷ Tage des Jahres, auf den Cent gerundet. Einfache Zinsen, kein Zinseszins: Die Zinsen erhöhen den Saldo nicht. Der Tag der Auszahlung trägt noch keine Zinsen, der Tag der Rückzahlung noch welche.',
			sum: 'Zinsen {from} – {to}',
			col: {
				from: 'Von',
				to: 'Bis',
				days: 'Tage',
				balance: 'Saldo',
				rate: 'Zinssatz',
				interest: 'Zinsen'
			}
		},
		pdf: {
			button: 'Darlehenskonto als PDF',
			number: 'Nr. {number} · PDF/A, der Beleg für die Zinsen des Geschäftsjahrs'
		},
		paid: {
			part: 'Zinsanteil',
			title: 'Gezahlte Zinsen im Geschäftsjahr',
			sum: 'Summe',
			how: 'Zinszahlungen tilgen das Darlehen nicht und stehen nicht im Saldo. Sie werden gegen die aufgelaufenen Zinsen gebucht; ob dabei Kapitalertragsteuer einzubehalten ist, klärt die Steuerberatung.'
		},
		unassigned: {
			title: 'Darlehen ohne Darlehensgeber',
			how: 'Diese Buchungen nennen ein Darlehen, gehören aber noch zu keinem Darlehenskonto. Öffne die Buchung und wähle „Darlehen …“.'
		},
		add: { label: 'Weiterer Darlehensgeber', button: 'Anlegen' },
		note: 'Keine Steuerberatung. Der schriftliche Darlehensvertrag ist der Beleg; Fremdüblichkeit, Darlehen in Krypto und die Konten mit der Steuerberatung klären.'
	},
	vendorAccount: {
		open: 'Lieferantenkonto ansehen',
		title: 'Lieferantenkonto: {name}',
		back: 'Zu den Zahlungen',
		intro:
			'Alle Zahlungen und Belege dieses Lieferanten auf einer Zeitleiste, mit laufendem Saldo: Anfangsbestand + Zahlungen − Verbrauch laut Belegen. Für Guthaben- und Sammelabrechnungen, bei denen eine Zahlung nie zu genau einem Beleg passt.',
		opening: 'Anfangsbestand {date}',
		unknown: 'unbekannt',
		topUps: 'Zahlungen / Aufladungen',
		usage: 'Verbrauch laut Belegen',
		closing: 'Saldo {date}',
		wholeYear: 'Ganzes Jahr {year} zeigen',
		findings: 'Was nicht zusammenpasst',
		finding: {
			negative:
				'Am {date} ist der Saldo negativ ({amount}): mehr verbraucht als bezahlt – eine Zahlung oder der Anfangsbestand fehlt.',
			gap: 'Für {month} gibt es keinen Beleg – vermutlich fehlt eine Rechnung.',
			'no-statements': 'Es gibt Zahlungen, aber keinen einzigen Beleg dieses Lieferanten.',
			january:
				'Der Beleg vom {date} ({amount}) kann noch das Vorjahr abrechnen – bitte prüfen, bevor er diesem Jahr zugerechnet wird.',
			'unknown-opening':
				'Der erste Vorgang ist ein Beleg ({date}): Ohne Anfangsbestand ist der Saldo davor unbekannt.',
			'previous-year':
				'Der Beleg vom {date} ({amount}) rechnet einen Zeitraum des Vorjahres ab – er gehört zum Verbrauch des Vorjahres.'
		},
		period: 'Zeitraum',
		items: 'Positionen',
		explain: 'Ungereimtheiten erklären',
		explainTitle:
			'Schickt die Zeitleiste an dein Sprachmodell: Daten, Beträge, Zeiträume, Positionen und die Befunde – geschwärzt, ohne Rufnummern, Kunden- und Rechnungsnummern. Nur Hinweise, gebucht wird nichts.',
		explainTitleLocal:
			'Gibt die Zeitleiste deinem Sprachmodell auf diesem Rechner: Daten, Beträge, Zeiträume, Positionen und die Befunde – ungeschwärzt, weil nichts den Rechner verlässt. Nur Hinweise, gebucht wird nichts.',
		explainTitleEnclave:
			'Gibt die Zeitleiste deinem Sprachmodell in der attestierten Enklave: Daten, Beträge, Zeiträume, Positionen und die Befunde – ungeschwärzt – lesen kann es nur die geprüfte Enklave. Nur Hinweise, gebucht wird nichts.',
		explainNeedsBridge: 'Dafür muss die Bridge mit einem Sprachmodell gekoppelt sein.',
		notes: 'Hinweise der KI',
		pdf: 'Als PDF herunterladen',
		isPrepaid:
			'Als Guthabenkonto geführt: Aufladungen brauchen keinen eigenen Beleg, die Verbrauchsnachweise gelten als zugeordnet.',
		openingLabel: 'Anfangsbestand am 1.1.{year} (EUR, z. B. aus dem Kundenkonto)',
		save: 'Speichern',
		prepaidOff: 'Nicht mehr als Guthabenkonto führen',
		suggest:
			'Sieht aus wie ein Guthabenkonto: Zahlungen und Belege passen nicht einzeln zusammen, die Aufladungen sind runde Beträge oder die Belege sind keine Zahlungsaufforderung.',
		prepaidWhat:
			'Als Guthabenkonto geführt, belegen die Verbrauchsnachweise die Aufladungen: keine Rückfragen mehr zu einzelnen Aufladungen, die Belege erscheinen als „Guthabenkonto“. Die Zeitleiste zeigt, ob alles aufgeht.',
		prepaidOn: 'Als Guthabenkonto führen',
		payment: 'Zahlung',
		statement: 'Beleg',
		empty: 'Keine Zahlungen oder Belege dieses Lieferanten in diesem Zeitraum.',
		col: { date: 'Datum', what: 'Vorgang', topUp: 'Zahlung', usage: 'Verbrauch', balance: 'Saldo' }
	},
	year: {
		label: 'Jahr',
		fromYear: 'Beleg aus {year}',
		fromYearTitle: 'Der Beleg ist von {year}; die Zahlung fällt in dieses Jahr.',
		hidden: '{count} weitere in anderen Jahren',
		newElsewhere: 'Neue Belege in {year}: {count}',
		show: '{year} anzeigen'
	},
	home: {
		safety: {
			warn: {
				title: 'Deine Bücher liegen nur in diesem Browser',
				text: 'Der Browser hat nicht zugesagt, sie dauerhaft zu behalten: Wird der Platz auf dem Gerät knapp, darf er sie ohne Rückfrage löschen. Eine zweite Kopie gibt es nicht – kein aktuelles Backup, kein eigenes Gerät.'
			},
			remind: {
				title: 'Zeit für ein Backup',
				text: 'Der Browser behält deine Bücher. Eine kaputte Platte, ein verlorener Laptop oder gelöschte Websitedaten nähmen sie trotzdem mit, solange es keine zweite Kopie gibt.'
			},
			noBackup: 'Noch kein Backup.',
			backupToday: 'Letztes Backup: heute.',
			backupAge: 'Letztes Backup vor {days} Tagen.',
			persist: 'Dauerhaft speichern',
			backup: 'Backup machen',
			device: 'Eigenes Gerät verbinden',
			snooze: 'In einer Woche wieder',
			// Draft (#1053): for the lawyer's review before it is final.
			cloud: {
				title: 'Belege ist keine Cloud-App.',
				text: 'Deine Bücher liegen nur in diesem Browser. Geht das Gerät verloren oder werden die Websitedaten gelöscht, sind sie weg. Le Space hat keine Kopie und kann nichts wiederherstellen.',
				setup: 'Backup einrichten',
				ok: 'Verstanden',
				short: 'Kein Backup, kein zweites Gerät – Le Space kann nichts wiederherstellen.'
			},
			refused:
				'Der Browser hat abgelehnt. Chrome sagt eher zu, wenn Belege als App installiert ist oder ein Lesezeichen hat. Sicher bist du erst mit einem Backup oder einem zweiten Gerät.'
		},
		ownIban: {
			title: 'Ist das ein eigenes Konto?',
			what: 'Von diesen IBANs kommt Geld unter eurem Firmennamen – meist ein eigenes Konto, dessen Auszüge die IBAN nicht nennen (Wise zum Beispiel). Als eigene IBAN gespeichert, gilt jede Zahlung dorthin als eigene Umbuchung.',
			sends: 'schickt unter „{name}“ ({count}×)',
			explainsOne: 'Erklärt 1 Zahlung ohne Beleg an diese IBAN.',
			explains: 'Erklärt {count} Zahlungen ohne Beleg an diese IBAN.',
			explainsNone: 'Noch keine Zahlung ohne Beleg an diese IBAN.',
			open: 'Zahlung ansehen',
			yes: 'Ja, eigenes Konto',
			no: 'Nein, nicht unseres'
		},
		integrationNeeds: 'Integrationen brauchen dich',
		wrongFees: {
			title: '{count} Zahlungen waren fälschlich als Bankgebühr eingeordnet',
			what: 'Eine gelernte Bankgebühr hatte sie abgedeckt, obwohl sie Rechnungen eines Anbieters sind. Sie suchen jetzt wieder ihren Beleg; die Regel dahinter kann weg.',
			forget: 'Diese Regeln vergessen ({count})'
		},
		privateOpen: {
			title: 'Privat bezahlt, noch nicht ausgeglichen: {count} ({amount})',
			what: 'Private Zahlungen vom Geschäftskonto. Zahl sie vom Privatkonto zurück und verknüpfe die Rückzahlung an der Zahlung.'
		},
		outlaysOpen: {
			title: 'Privat ausgelegt, noch nicht erstattet: {count} ({amount})',
			what: 'Auslagen der Geschäftsführung. Überweise sie zurück und verknüpfe die Überweisung mit „Erstattet Auslagen …“ an der Zahlung.'
		},
		transferReceipts: {
			title: 'Umbuchung mit Beleg: {count} zu prüfen',
			what: 'Diese Zahlungen gelten jetzt als eigene Umbuchung und brauchen keinen Beleg, haben aber noch einen zugeordnet – oft aus der Zeit, bevor die Umbuchung erkannt wurde. Löse die Zuordnung, wenn der Beleg nicht dazugehört; sonst bestätige ihn.',
			receipt: 'Zugeordnet: {vendor}',
			open: 'Zahlung öffnen',
			unlink: 'Zuordnung lösen',
			keep: 'Beleg ist richtig'
		},
		resume: {
			extract:
				'{count} Belege wurden nicht fertig ausgelesen, weil der Lauf unterbrochen wurde. Weitermachen?',
			suggest:
				'Für {count} Rückfragen fehlen noch KI-Vorschläge, weil der Lauf unterbrochen wurde. Weitermachen?',
			go: 'Weitermachen',
			drop: 'Verwerfen',
			noBridge: 'Ohne gekoppelte Bridge geht das nicht – unter Integrationen koppeln.'
		},
		morning: 'Guten Morgen',
		day: 'Guten Tag',
		evening: 'Guten Abend',
		intro: 'Hier steht, was in deinen Büchern liegt.',
		transactions: 'Zahlungen',
		receipts: 'Belege',
		partners: 'Partner',
		totals: {
			title: 'Einnahmen und Ausgaben {year}',
			what: 'Was von außen hereinkam und nach außen ging, wie gebucht (brutto). Umbuchungen zwischen eigenen Konten, Tausch und Handel zählen nicht; Erstattungen sind mit ihrer Belastung verrechnet.',
			income: 'Einnahmen',
			expenses: 'Ausgaben',
			bank: 'Bank',
			crypto: 'Krypto',
			total: 'Gesamt',
			balance: 'Saldo',
			private: 'Privat vom Geschäftskonto bezahlt',
			privateLine: '{paid} bezahlt · {repaid} zurückgezahlt',
			loans: 'Darlehen',
			loansLine: '{received} erhalten · {paid} gezahlt',
			taxes: 'Steuern ans Finanzamt',
			taxesLine: '{paid} gezahlt · {refunded} erstattet',
			unpricedOne: '1 Krypto-Buchung ohne Kurs ist nicht mitgezählt.',
			unpricedMany: '{count} Krypto-Buchungen ohne Kurs sind nicht mitgezählt.',
			show: 'ansehen',
			none: 'Noch keine Zahlungen in diesem Jahr.'
		},
		identity: 'Deine Identität',
		identityHint:
			'Die DID ist der öffentliche Schlüssel deines Passkeys. Sie verrät nichts über deine Daten.',
		agentTitle: 'Dein Beleg-Agent wartet auf dich',
		agentKind: 'Rückfrage',
		agentOpenOne: '1 offene Rückfrage',
		agentOpenMany: '{count} offene Rückfragen',
		agentNone: 'Keine offenen Rückfragen – alles zugeordnet, was sich zuordnen lässt.',
		vat: {
			title: 'Umsatzsteuer {year}',
			what: 'Vorsteuer aus deinen Belegen zu 19 % und 7 %, nach Belegdatum; Umsatzsteuer aus den Rechnungen der Rechnungs-App, {basis}; die Zahllast ist die Differenz (negativ: Erstattung). So, wie Belege und Rechnungen es sagen – eine Hilfe für die Voranmeldung, nicht die Voranmeldung selbst.',
			basisIst: 'wenn das Geld kommt (Ist)',
			basisSoll: 'nach Rechnungsdatum (Soll)',
			output: 'USt',
			due: 'Zahllast',
			outputOpen:
				'Umsatzsteuer aus noch nicht bezahlten Rechnungen: {amount} (Rechnungen: {count}) – bei Ist erst fällig, wenn das Geld kommt.',
			outputElsewhere:
				'Umsatzsteuer aus Teilen, die in einem anderen Geschäftsjahr bezahlt wurden: {amount} (Rechnungen: {count}) – bei Ist zählt sie im Jahr, in dem das Geld kam.',
			outputMissing:
				'Rechnungen ohne Steuerangabe der Rechnungs-App: {count} ({amount} brutto) – nicht in der Umsatzsteuer, bis die App die Steuer je Satz liefert.',
			outputNone: 'Rechnungen ohne Umsatzsteuer: {count} ({amount}).',
			outputForeign:
				'Eigene Rechnungen in {currencies} ohne bekannten Euro-Betrag: {count}. Sie zählen erst, wenn eine Zahlung in Euro verknüpft ist – nie ihr Betrag als Euro.',
			outputUndated:
				'Eigene Rechnungen ohne Rechnungsdatum: {count} ({amount}). Bei Soll zählen sie in keinem Monat – das Datum am Beleg nachtragen.',
			turnover:
				'Umsatz {year} aus deinen Rechnungen: {amount}. Grenze im laufenden Jahr: {limit}; im Vorjahr höchstens {previous}.',
			turnoverOver:
				'Umsatz {year} aus deinen Rechnungen: {amount} – über der Grenze von {limit}. Ab dem Umsatz, der sie überschreitet, gilt die Kleinunternehmerregelung nicht mehr; sprich mit deiner Steuerberatung.',
			period: 'Zeitraum',
			rate19: '19 %',
			rate7: '7 %',
			sum: 'Vorsteuer',
			year: 'Jahr',
			quarter: 'Q{n}',
			unlinked:
				'Davon {amount} aus Belegen, die noch mit keiner Zahlung verknüpft sind (Belege: {count}).',
			foreign:
				'Ausländische Mehrwertsteuer: {amount} (Belege: {count}) – keine deutsche Vorsteuer, nicht mitgezählt.',
			reverse:
				'§13b (Leistung aus dem Ausland): {amount} (Belege: {count}). Du schuldest die Umsatzsteuer darauf und ziehst sie zugleich als Vorsteuer ab – unterm Strich null, aber anzugeben.',
			noLines:
				'Belege ohne Steuerzeile: {count}. Nichts abzuziehen, oder nicht ausgelesen – ansehen lohnt sich.',
			other: 'Belege in fremder Währung, nicht mitgezählt: {count}.',
			undated: 'Belege ohne Datum, keinem Zeitraum zugeordnet: {count}.',
			smallBusiness:
				'Als Kleinunternehmer (§19 UStG) ziehst du keine Vorsteuer ab. In deinen Belegen dieses Jahres stecken {amount} Mehrwertsteuer.',
			special: {
				title: 'Internationales und Sonderfälle',
				intraEu:
					'Innergemeinschaftliche Lieferungen und Leistungen: {amount} netto (Rechnungen: {count}) – keine deutsche Umsatzsteuer, in der Zusammenfassenden Meldung anzugeben.',
				thirdCountry:
					'Drittland (Ausfuhr, nicht im Inland steuerbar): {amount} netto (Rechnungen: {count}).',
				reverseChargeDe:
					'§13b im Inland – die Kundin oder der Kunde schuldet die Steuer: {amount} netto (Rechnungen: {count}).',
				exempt: 'Steuerfrei im Inland: {amount} netto (Rechnungen: {count}).',
				intraEuAcquisition:
					'Innergemeinschaftlicher Erwerb: {amount} netto (Belege: {count}) – die Erwerbsteuer schuldest du und ziehst sie zugleich als Vorsteuer ab.',
				zm: 'Für die Zusammenfassende Meldung',
				vatId: 'USt-IdNr der Kundin/des Kunden',
				net: 'Netto',
				unclear: 'Nicht sicher einzuordnen: {count} – bitte ansehen:',
				reasons: {
					noCustomerVatId: 'EU-Rechnung ohne USt-IdNr der Kundin/des Kunden',
					noCountry: 'ohne Umsatzsteuer, Land unbekannt',
					noCategory: 'ohne Umsatzsteuer, Grund nicht genannt',
					currency: 'andere Währung, Euro-Betrag noch nicht bekannt'
				},
				note: 'So, wie die Rechnungen es sagen. Welche Fälle wie zu melden sind, klärst du mit deiner Steuerberatung.'
			},
			outputLater:
				'Noch keine Rechnungen aus der Rechnungs-App: Umsatzsteuer und Zahllast erscheinen, sobald sie gekoppelt ist und Rechnungen mit Steuer je Satz liefert.'
		},
		agentProgress: '{done} von {total} erledigt',
		agentAnswer: 'Rückfragen beantworten',
		coverage: 'Zahlungen mit Beleg',
		coverageText: '{covered} von {count} ({percent} %)',
		matchRun: 'Abgleich starten',
		matchRunning: 'Gleiche ab …',
		matchResult: '{sure} zugeordnet · {questions} · {classified} ohne Beleg-Pflicht',
		matchWaiting: ' · {count} warten noch',
		matchQuestionsOne: '1 Rückfrage',
		matchQuestionsMany: '{count} Rückfragen',
		matchFailed: 'Der Abgleich ist fehlgeschlagen.',
		matchStep: {
			read: 'Lese Zahlungen und Belege …',
			score: 'Vergleiche {receipts} Belege mit {transactions} Zahlungen …',
			write: 'Schreibe die Zuordnungen …',
			done: 'Fertig.'
		},
		matchHow:
			'Der Abgleich vergleicht jeden Beleg mit jeder offenen Zahlung und vergibt Punkte für Betrag, Rechnungsnummer, Anbieter, IBAN und Datum. Das macht die App selbst, auf diesem Gerät – die KI liest nur die Belege aus.',
		verlaufLink: 'Im Verlauf ansehen',
		technical: [
			'Die Bücher sind acht OrbitDB-Dokumentdatenbanken (transactions, receipts, partners, accounts, settings, matches, questions, events), jeder Eintrag mit AES-GCM versiegelt; Beträge in ganzen Cent, gelöscht wird weich (deleted).',
			'Schlüssel und Datenbanknamen kommen per HKDF-SHA-256 aus der PRF-Antwort des Passkeys und werden bei jedem Entsperren neu abgeleitet.'
		]
	},
	// Changed on two devices at the same time (conflicts/).
	conflict: {
		title: 'Auf zwei Geräten gleichzeitig geändert',
		what: {
			transactions: 'Diese Zahlung wurde auf zwei Geräten gleichzeitig geändert',
			receipts: 'Dieser Beleg wurde auf zwei Geräten gleichzeitig geändert',
			matches: 'Diese Zuordnung wurde auf zwei Geräten gleichzeitig geändert'
		},
		home: 'Auf zwei Geräten gleichzeitig geändert: {count}',
		intro: 'Keines der Geräte kannte die Änderung des anderen. Wähle, welche Fassung gelten soll.',
		exported:
			'Schon exportiert: {months}. Die exportierte Datei bleibt, wie sie ist. Ändert deine Wahl eine Zeile, zeigt es die Export-Seite.',
		current: 'Gilt jetzt',
		other: 'Wurde ersetzt',
		owner: 'Eigenes Gerät',
		run: 'Automatisch geschrieben',
		keep: 'Diese behalten',
		both: 'Beide Änderungen übernehmen',
		changed:
			'Inzwischen kam eine weitere Änderung dazu. Bitte sieh dir die Fassungen noch einmal an.',
		none: 'nichts festgelegt',
		field: {
			booking: 'Konto',
			noReceipt: 'Belegpflicht',
			private: 'Privat',
			kind: 'Art der Zahlung',
			loan: 'Darlehen',
			rate: 'Kurs',
			deleted: 'In den Büchern',
			total: 'Betrag',
			setAside: 'Aussortiert',
			sender: 'Absender',
			travel: 'Reise',
			hospitality: 'Bewirtung',
			link: 'Zuordnung'
		},
		value: {
			account: 'Konto {account}',
			taxKey: 'BU-Schlüssel {key}',
			privateShare: 'Privatanteil {percent} %',
			vatPair: 'Paar aus Gebühr und Umsatzsteuer',
			unconfirmed: 'nicht bestätigt',
			noReceipt: 'kein Beleg nötig',
			private: 'privat',
			repaid: 'Rückzahlung verknüpft',
			repayment: 'Rückzahlung einer privaten Zahlung',
			kind: {
				vendor: 'Geschäftspartner',
				private: 'Privat',
				custodian: 'Eigenes Geld bei einer Börse'
			},
			income: {
				service: 'Leistung von uns',
				prize: 'Preisgeld',
				grant: 'Förderung',
				donation: 'Spende',
				other: 'Sonstige Einnahme'
			},
			loan: 'Darlehen {name}',
			interest: 'nur Zinsen',
			interestPart: 'davon Zinsen {amount}',
			rate: 'von Hand: {rate} EUR',
			rateFound: 'kein Kurs von Hand',
			deleted: 'gelöscht',
			kept: 'vorhanden',
			corrected: 'von Hand berichtigt',
			asRead: 'wie ausgelesen',
			notSetAside: 'nicht aussortiert',
			setAside: {
				duplicate: 'Duplikat',
				private: 'privat',
				'not-needed': 'nicht gebraucht',
				replaced: 'ersetzt'
			},
			sender: 'freigegeben',
			senderOpen: 'nicht freigegeben',
			trip: 'einer Reise zugeordnet',
			paidPrivately: 'privat bezahlt',
			paidByUs: 'von der Firma bezahlt',
			tip: 'Trinkgeld {amount}',
			linked: 'bestätigt',
			unlinked: 'gelöst',
			linkedByRun: 'vom Abgleich verknüpft'
		}
	},
	matching: {
		reason: {
			'swap-receipt': 'Tauschbeleg',
			instalment: 'Teilzahlung',
			'remaining-amount': 'Restbetrag',
			'amount-original': 'Betrag (Originalwährung)',
			'amount-converted': 'Betrag (umgerechnet)',
			amount: 'Betrag',
			'invoice-number': 'Rechnungsnummer',
			'customer-number': 'Kundennummer',
			iban: 'IBAN',
			vendor: 'Anbieter',
			'vendor-in-purpose': 'Anbieter im Zweck',
			'vendor-learned': 'Anbieter (gelernt)',
			date: 'Datum',
			'far-date': 'Datum weit weg',
			'wrong-direction': 'Richtung falsch',
			'other-invoice': 'Andere Rechnung im Zweck',
			'amount-differs': 'Betrag weicht ab',
			manual: 'von Hand',
			eigenbeleg: 'Eigenbeleg',
			'amount-value': 'Wert passt',
			'crypto-payment': 'Zahlung laut Rechnungs-App',
			'crypto-hash': 'Tx-Hash im Beleg',
			'crypto-address': 'Adresse im Beleg',
			'crypto-amount': 'Menge im Beleg'
		},
		badge: {
			receipt: 'Beleg',
			'no-receipt': 'Kein Beleg nötig',
			'private-mistake': 'Privat (Irrläufer)',
			'private-repayment': 'Rückzahlung privat',
			'outlay-repayment': 'Erstattung Auslagen',
			'own-transfer': 'Eigene Umbuchung',
			'bank-fee': 'Kontoauszug',
			loan: 'Darlehen',
			wage: 'Lohn',
			'payroll-tax': 'Lohnsteuer',
			'social-security': 'Sozialabgaben',
			'tax-payment': 'Steuer',
			'crypto-reward': 'Ertrag der Börse',
			'crypto-stake': 'Staking',
			refund: 'Erstattung',
			'prepaid-topup': 'Guthabenkonto',
			'crypto-swap': 'Tausch',
			'token-burn': 'Vom Projekt verbrannt',
			'token-migration': 'Token-Migration',
			'crypto-dust': 'Staub',
			'token-spam': 'Fake-Token',
			'before-takeover': 'Vor der Übernahme',
			takeover: 'Übernahme',
			'rule-ignore': 'Ignoriert',
			'rule-private': 'Privat'
		},
		kind: {
			'own-transfer': 'Eigene Umbuchung (1360) – kein Beleg nötig',
			'bank-fee': 'Bankentgelt – der Kontoauszug ist der Beleg',
			loan: 'Darlehen – der Vertrag ist der Beleg',
			wage: 'Lohnzahlung – der Beleg ist die Lohnabrechnung aus der Lohnbuchhaltung',
			'payroll-tax': 'Lohnsteuer an das Finanzamt – der Beleg ist die Lohnsteuer-Anmeldung',
			'social-security': 'Sozialabgaben – der Beleg ist der Beitragsnachweis',
			'tax-payment': 'Steuerzahlung – der Beleg ist die Anmeldung oder der Bescheid',
			'crypto-reward': 'Staking- oder Earn-Ertrag – der Kontoauszug der Börse ist der Beleg',
			'crypto-stake': 'Delegiert ins Staking – kein Beleg nötig, nicht auf 1360',
			refund: 'Belastung und Erstattung – kein Beleg nötig',
			'prepaid-topup': 'Aufladung eines Guthabenkontos – belegt durch die Verbrauchsnachweise',
			'crypto-swap': 'Tausch über eine DEX – die Transaktion im Block-Explorer ist der Beleg',
			'token-burn': 'Vom Token-Projekt verbrannt – keine Zahlung, kein Beleg',
			'token-migration': 'Token-Migration – beide Transaktionen im Block-Explorer sind der Beleg',
			'crypto-dust': 'Staub unter einem Cent – kein Beleg nötig',
			'token-spam': 'Fake-Token (Adressvergiftung) – nichts bewegt, kein Beleg nötig',
			'token-spam-marked': 'Von dir als Fake-Token markiert – kein Beleg nötig',
			'before-takeover': 'Vor der Übernahme des Kontos – nicht in den Büchern',
			takeover: 'Übernahme des Bestands – Vertrag und Übergabeprotokoll sind die Belege',
			'rule-ignore': 'Ignoriert nach eigener Anweisung: {reason}',
			'rule-private': 'Privat nach eigener Anweisung: {reason}',
			'no-receipt': 'Kein Beleg nötig: {reason}'
		},
		state: { auto: 'automatisch', confirmed: 'bestätigt' },
		score: '{score} Punkte',
		waiting: 'wartet noch ({days} Tage)',
		waitingOne: 'wartet noch (1 Tag)'
	},
	explain: {
		reason: {
			'swap-receipt': 'Beleg des Tauschs – für beide Seiten',
			instalment: 'eine Teilzahlung: weniger als noch offen',
			'remaining-amount': 'Betrag gleich dem noch offenen Rest',
			amount: 'Betrag gleich',
			amountValue: 'Betrag gleich ({amount})',
			amountOriginal: 'Betrag gleich – in der Währung des Belegs, laut Bank',
			amountOriginalValue: 'Betrag gleich ({amount} laut Bank)',
			amountConverted: 'Betrag umgerechnet zum Kurs des Buchungstags',
			ecb: 'EZB',
			amountConvertedValue:
				'Betrag umgerechnet: {eur} sind {amount} zum {source}-Kurs vom {day} (1 {currency} = {rate} EUR), {diff} % neben {invoice}',
			invoice: 'Rechnungsnummer im Verwendungszweck',
			invoiceValue: 'Rechnungsnummer {number} im Verwendungszweck',
			customer: 'Kundennummer im Verwendungszweck',
			customerValue: 'Kundennummer {number} im Verwendungszweck',
			vendor: 'Anbieter passt',
			vendorValue: 'Anbieter {vendor}',
			vendorLearned: 'Anbieter passt – so hast du es schon einmal zugeordnet',
			vendorLearnedValue:
				'Anbieter {vendor} – „{counterparty}“ hast du ihm schon einmal zugeordnet',
			vendorInPurpose: 'Anbieter im Verwendungszweck',
			vendorInPurposeValue: 'Anbieter {vendor} im Verwendungszweck',
			iban: 'IBAN des Anbieters ist das Gegenkonto',
			date: 'Datum passt',
			'far-date': 'Datum liegt weit weg',
			'wrong-direction': 'Richtung passt nicht (Eingang statt Ausgang oder umgekehrt)',
			'other-invoice': 'der Verwendungszweck nennt eine andere Rechnung',
			otherInvoiceValue: 'der Verwendungszweck nennt Rechnung {named}, nicht {number}',
			'amount-differs': 'Betrag weicht von der Rechnung ab',
			amountDiffersValue: 'Betrag weicht ab: {paid} gezahlt, Rechnung über {invoice}',
			'amount-value': 'der Wert bei Eingang passt zur Rechnung',
			amountValueNear: 'bei Eingang {worth} wert, bezahlt sind {invoice} der Rechnung',
			'crypto-payment':
				'mit genau dieser Transaktion wurde die Rechnung auf ihrer Bezahlseite bezahlt, sagt die Rechnungs-App',
			'crypto-hash': 'der Transaktions-Hash steht im Beleg',
			'crypto-address': 'die Gegenadresse steht im Beleg',
			'crypto-amount': 'die Menge mit Asset steht im Beleg'
		},
		how: {
			auto: 'automatisch zugeordnet',
			confirmed: 'von dir bestätigt',
			manual: 'von dir zugeordnet'
		},
		points: '{score} Punkte',
		thresholds:
			'Automatisch zugeordnet wird ab {sure} Punkten, und nur, wenn kein anderer Beleg und keine andere Zahlung näher als {lead} Punkte herankommt. Sonst fragt die App nach.',
		field: {
			counterparty: 'Gegenpartei',
			purpose: 'Verwendungszweck',
			any: 'Gegenpartei oder Zweck'
		},
		rule: {
			noReceipt: 'Von dir entschieden: Kein Beleg nötig – {reason}',
			noReason: 'ohne Grund',
			ownCompany: 'Eigene Umbuchung: Die Gegenpartei ist deine Firma „{company}“',
			ownOneSided:
				'Eigene Umbuchung, von dir bestätigt: „{sign}“ sagt Umbuchung, das Gegenkonto ist nicht in den Büchern. Kein Beleg nötig (Konto 1360); 1360 bleibt um diesen Betrag offen, bis die Gegenbuchung kommt.',
			ownOneSidedCompany:
				'Eigene Umbuchung, von dir bestätigt: Die Gegenpartei ist deine Firma „{company}“, das Gegenkonto ist nicht in den Büchern. Kein Beleg nötig (Konto 1360); 1360 bleibt um diesen Betrag offen, bis die Gegenbuchung kommt.',
			ownPaymentContract:
				'Einzahlung auf dein eigenes Guthaben im Zahlungsvertrag „{name}“ ({address}): Das Geld bleibt deins und lässt sich wieder auszahlen, bis daraus Leistungen abgerechnet werden – eine eigene Umbuchung, kein Beleg nötig (Konto {account}). Was der Vertrag davon an Anbieter zahlt, steht nicht in der Wallet und braucht einen eigenen Nachweis.',
			ownCustodian:
				'Eigenes Geld bei „{name}“: Du hast die Adresse {address} als eigenes Konto bei einer Börse oder einem Verwahrer gemerkt, das Belege nicht liest. Kein Beleg nötig (Konto 1360). Die andere Seite steht nicht in den Büchern, 1360 bleibt um diesen Betrag offen.',
			addressPrivate:
				'Privat: Du hast die Adresse {address} als private Adresse gemerkt („{name}“). Kein Beleg nötig.',
			ownCard: 'Eigene Umbuchung: Ausgleich deiner Kreditkarte {account}',
			ownCardSettlement:
				'Eigene Umbuchung: Ausgleich der Kreditkarte vom Bankkonto – die Abbuchung dort ist der Beleg',
			ownIban: 'Eigene Umbuchung: Das Gegenkonto ist dein Konto {account}',
			ownIbanFound: '– die Gegenbuchung dort vom {date} ist verknüpft.',
			ownIbanMissing:
				'– dort ist keine Gegenbuchung mit diesem Betrag in den Tagen darum. Ist der Kontoauszug dieses Kontos vollständig importiert?',
			ownCounter:
				'Eigene Umbuchung: Die Gegenbuchung steht auf {account} am {date} – gleicher Betrag in die andere Richtung, und „{sign}“ sagt Umbuchung. Kein Beleg nötig (Konto 1360).',
			otherAccount: 'deinem anderen Konto',
			ownMirrored:
				'Eigene Umbuchung: Das Gegenkonto endet wie dein Konto {account}, und dort steht die Gegenbuchung',
			bankFee: 'Bankentgelt: Buchungsart „{type}“ – der Kontoauszug ist der Beleg',
			bankFeeCode:
				'Bankentgelt: Buchungscode der Bank „{code}“ (Gebühren) – der Kontoauszug ist der Beleg',
			bankFeeWords:
				'Bankentgelt: „{word}“ im Verwendungszweck, und außer der Bank keine Gegenpartei – der Kontoauszug ist der Beleg',
			bankFeeLearned:
				'Bankentgelt: So hast du eine Buchung mit diesem Verwendungszweck schon einmal eingeordnet – der Kontoauszug ist der Beleg',
			loan: 'Darlehen: der Verwendungszweck nennt ein Darlehen („Darlehen“, „Kredit“, „Tilgung“) – der Vertrag ist der Beleg',
			loanInterest:
				'Zinszahlung an {name}: der Verwendungszweck nennt Zinsen – sie tilgt das Darlehen nicht',
			loanInterestMarked: 'Zinszahlung an {name}: von dir markiert – sie tilgt das Darlehen nicht',
			loanLender:
				'Darlehen: {name} ist als Darlehensgeber eingerichtet, und der Verwendungszweck nennt ein Darlehen oder eine Rückzahlung – der Vertrag ist der Beleg',
			loanMarked: 'Darlehen von {name}: von dir markiert – der Vertrag ist der Beleg',
			wageEmployee:
				'Lohn an {employee} (auf deiner Mitarbeiterliste){period}: Der Beleg ist die Lohnabrechnung aus der Lohnbuchhaltung, nicht diese Zahlung.',
			wageWords:
				'„Lohn“, „Gehalt“ oder „Minijob“ im Verwendungszweck{period}: Der Beleg ist die Lohnabrechnung aus der Lohnbuchhaltung, nicht diese Zahlung.',
			payrollTax:
				'Lohnsteuer an das Finanzamt{period}: Der Beleg ist die Lohnsteuer-Anmeldung aus der Lohnbuchhaltung.',
			social: 'Beiträge an {counterparty}{period}: Der Beleg ist der Beitragsnachweis.',
			tax: '{tax} an {office}{period}: Der Beleg ist die Voranmeldung oder der Steuerbescheid.',
			taxName: {
				vat: 'Umsatzsteuer',
				corporate: 'Körperschaftsteuer',
				trade: 'Gewerbesteuer',
				other: 'Steuer'
			},
			taxOffice: 'das Finanzamt',
			taxNumber: 'das Finanzamt (Steuernummer im Verwendungszweck)',
			period: ' für {period}',
			exchangeFee:
				'Gebühr der Börse: Kraken hat sie zu dieser Buchung berechnet – der Kontoauszug der Börse ist der Beleg',
			networkFee: 'Netzwerkgebühr der Blockchain: die Transaktion im Block-Explorer ist der Beleg',
			storageSwap:
				'Storage-Deposit für einen Tausch: Der Vertrag eines Tokens hat das Konto registriert, bevor der Tausch es dort führen konnte. Eine Kostenposition des Tauschs wie sein Gas, an den Vertrag gezahlt, ohne Rechnung. Die Transaktion im Block-Explorer ist der Beleg. Kein Beleg nötig.',
			storageTransfer:
				'Storage-Deposit für eine Überweisung: Der Vertrag des Tokens hat das empfangende Konto registriert, damit die Überweisung dorthin gehen konnte. Eine Kostenposition der Überweisung wie ihr Gas, ohne Rechnung. Die Transaktion im Block-Explorer ist der Beleg. Kein Beleg nötig.',
			storageReceipt:
				'Storage-Deposit für einen Eingang: Der Vertrag des Tokens hat diese Wallet registriert, damit sie den Token zum ersten Mal empfangen konnte. Eine Kostenposition des Eingangs, ohne Rechnung. Die Transaktion im Block-Explorer ist der Beleg. Kein Beleg nötig.',
			storageAlone:
				'Storage-Deposit: NEAR, das ein Vertrag der Blockchain für den Speicher eines Kontos einbehält – keine Zahlung für eine Leistung und ohne Rechnung, wie eine Netzwerkgebühr. Die Transaktion im Block-Explorer ist der Beleg. Kein Beleg nötig.',
			ownAddress:
				'Eigene Übertragung: Die Gegenadresse {address} ist deine Wallet {account}. Kein Beleg nötig (Konto 1360).',
			ownIbc:
				'Eigene Übertragung per IBC: Der Empfänger {address} auf der anderen Chain ist deine Wallet {account}. Kein Beleg nötig (Konto 1360).',
			ownManual:
				'Eigene Umbuchung, von dir verknüpft: Die Gegenbuchung steht auf {account} am {date}. Kein Beleg nötig (Konto 1360).',
			ownBridge:
				'Eigene Übertragung über eine Bridge: Die Gegenbuchung steht auf {account} am {date} – dieselbe Kryptowährung, dieselbe Menge abzüglich der Bridge-Gebühr (höchstens 3 %), innerhalb von 8 Tagen. Kein Beleg nötig (Konto 1360).',
			alephPurchase:
				'Kauf von {credits} Aleph-Credits für das Aleph-Konto {address}: Aleph nennt diese Transaktion als Zahlung. Aleph stellt keine Rechnung aus; der Verbrauchsnachweis des Kontos für den Monat (Integrationen → Aleph) ist der Beleg – kein eigener Beleg nötig.',
			prepaidTopup:
				'Aufladung des Guthabenkontos bei {vendor}: belegt durch dessen Verbrauchsnachweise im Lieferantenkonto – kein eigener Beleg nötig.',
			refunded:
				'Voll erstattet: Die Erstattung steht auf {account} am {date} ({how}). Belastung und Erstattung heben sich auf – kein Beleg nötig.',
			refundOf:
				'Erstattung zur Belastung auf {account} vom {date} ({how}). Die Erstattung braucht keinen eigenen Beleg; bei einer Teilerstattung braucht die Belastung weiter ihren.',
			refundAuto: 'gleiche Gegenpartei, „Erstattung“ im Text',
			refundManual: 'von dir verknüpft',
			swap: 'Tausch über eine dezentrale Börse (DEX): Die Wallet hat ein Asset gegeben und ein anderes bekommen, in einer Transaktion. Die Transaktion im Block-Explorer ist der Beleg. Steuerlich eine Veräußerung und eine Anschaffung zum Tageswert – das klärt ihr mit dem Steuerberater.',
			swapCross:
				'Tausch über eine andere Chain (Skip Go, Osmosis): Das Ergebnis kam am {date} auf {account} an. Beide Transaktionen im Block-Explorer sind der Beleg. Steuerlich eine Veräußerung und eine Anschaffung zum Tageswert – das klärt ihr mit dem Steuerberater.',
			swapCrossArrival:
				'Ankunft eines Tauschs über eine andere Chain (Skip Go, Osmosis): gesendet am {date} von {account}. Beide Transaktionen im Block-Explorer sind der Beleg.',
			swapCrossMissing:
				'Tausch über eine andere Chain (Skip Go, Osmosis) an {address} – dieselbe Adresse wie diese Wallet, aber nicht als eigene Wallet angelegt. Leg sie unter Integrationen → Eigene Wallets an, dann findet Belege die Ankunft.',
			swapCrossNone:
				'Tausch über eine andere Chain (Skip Go, Osmosis) an deine Wallet {address} – die Ankunft ist dort noch nicht gebucht. Synchronisiere die Wallet, oder verknüpfe sie von Hand als Tausch.',
			swapCrossSearched:
				'Tausch über eine andere Chain (Skip Go, Osmosis) an deine Wallet {address} – die Ankunft hat Belege am {date} auf der Chain gesucht und in den Minuten nach dem Senden nicht gefunden. Sieh im Block-Explorer nach, ob der Tausch zurückging oder später ankam, und verknüpfe ihn von Hand als Tausch. Noch einmal suchen kannst du auf der Karte der Wallet.',
			swapCrossMany:
				'Tausch über eine andere Chain (Skip Go, Osmosis) an deine Wallet {address} – {count} Ankünfte passen. Verknüpfe die richtige von Hand als Tausch.',
			swapManual: 'Von dir als Tausch verknüpft mit {account} am {date}.',
			tokenBurn:
				'Vom Projekt verbrannt: Die Transaktion hat nicht diese Wallet gesendet, sondern das Token-Projekt (ein Rebase oder eine Migration) – keine Zahlung an jemanden, kein Beleg. Gab es dafür einen neuen Token, verknüpfe ihn als Migration.',
			tokenMigration:
				'Token-Migration: verknüpft mit {account} am {date}. Der neue Token übernimmt den Wert (die Anschaffungskosten) des verbrannten – keine Veräußerung. Die Beurteilung liegt beim Steuerberater.',
			staking:
				'Staking: Die Tokens sind delegiert und bleiben deine. Kein Beleg nötig. Nicht auf 1360 – ihre Rückkehr nach dem Unbonding ist keine Transaktion, eine Umbuchung ginge nie auf; das Konto klärt ihr mit dem Steuerberater.',
			dust: 'Staub: weniger als ein Cent wert, empfangen, ohne dass du etwas getan hast. Kein Beleg nötig. Oft ein Test oder Werbung – oder der Anfang einer Adressvergiftung: Verwende die Absenderadresse nie als Empfänger.',
			dustLookalike:
				'Staub von einer Adresse, die aussieht wie {known}, aber eine andere ist – sehr wahrscheinlich Adressvergiftung. Kein Beleg nötig.',
			beforeTakeover:
				'Vor der Übernahme: Diese Bewegung liegt vor dem Zeitpunkt, an dem das Konto der Firma übergeben wurde. Sie gehört nicht in die Bücher der Firma – nicht in Bestände, Auszüge und Export – und braucht weder Beleg noch Konto. Der Bestand von damals steht in der Buchung der Übernahme.',
			takeover:
				'Übernahme: der Bestand, den das Konto bei der Übergabe an die Firma hielt, als ein Zugang zum Wert dieses Zeitpunkts – die Anschaffungskosten der Firma. Vertrag und Übergabeprotokoll sind die Belege; hänge sie an diese Buchung.',
			tokenSpamMarked:
				'Fake-Token: Du hast diesen Token anhand seines Vertrags als gefälscht markiert. Kein Kurs, kein Beleg, nicht in Beständen und Export. Die Buchungen bleiben gespeichert.',
			tokenSpam:
				'Fake-Token: ein Token ohne Kurs, den nicht diese Wallet bewegt hat, oder dessen Name einen echten nachahmt. Ein Token-Vertrag kann eine Überweisung von jeder Adresse melden, ohne deren Schlüssel – bewegt wurde nichts. Kein Beleg nötig. Er soll eine Adresse in deine Historie legen: nie an sie senden.',
			cryptoReward:
				'Staking- oder Earn-Ertrag der Börse – der Kontoauszug ist der Beleg. Auf welches Konto er gehört, klärt ihr mit dem Steuerberater.',
			ignore: 'Eigene Anweisung: {field} enthält „{contains}“ → ignoriert ({reason})',
			private: 'Eigene Anweisung: {field} enthält „{contains}“ → privat ({reason})'
		},
		why: 'Warum diese Zuordnung?',
		whyNone: 'Warum kein Beleg nötig?',
		question: 'Offene Rückfrage: diese Belege kommen in Frage',
		noCandidates: 'Kein Beleg erreicht genug Punkte, um ihn vorzuschlagen.',
		waiting: 'Noch kein Beleg – der Abgleich wartet noch {days} Tage, dann fragt er nach.',
		waitingOne: 'Noch kein Beleg – der Abgleich wartet noch 1 Tag, dann fragt er nach.',
		notAi: 'Die Zuordnung macht die App selbst nach Punkten, nicht die KI.',
		technical: [
			'Die Punkte kommen aus app/src/lib/matching/score.js: Betrag 40, Rechnungsnummer im Zweck oder in der End-to-End-ID 50, Kundennummer 20, IBAN 15, Anbieter 20 (im Zweck 10), Datum im Fenster Rechnungsdatum −5 bis Fälligkeit +10 Tage 10; mehr als 60 Tage daneben −30, falsche Richtung −40.',
			'Gespeichert sind Punkte und Gründe im versiegelten Datensatz der Zuordnung (matches), so wie der Abgleich sie damals vergeben hat.'
		]
	},
	statistik: {
		title: 'Speicher und KI',
		back: 'Zurück',
		intro:
			'Was deine Bücher in diesem Browser belegen und was die KI verbraucht hat. Nichts davon verlässt den Browser.',
		storage: 'Speicher in diesem Browser',
		ofQuota: 'von {quota} verfügbar',
		files: 'Belegdateien (verschlüsselt)',
		fileCount: '{count} Dateien',
		database: 'Bücher (Datenbank) und Übriges',
		storageUnknown: 'Dieser Browser nennt den belegten Speicher nicht.',
		persisted: 'Der Browser hält die Daten dauerhaft.',
		notPersisted: 'Der Browser darf die Daten bei Platzmangel löschen.',
		persist: 'Dauerhaft speichern beantragen',
		persistYes: 'Gewährt: Der Browser löscht die Bücher nicht mehr von sich aus.',
		persistNo:
			'Nicht gewährt. Manche Browser gewähren es erst, wenn die Seite als App installiert oder oft genutzt wird.',
		records: 'Einträge',
		collection: {
			transactions: 'Zahlungen',
			receipts: 'Belege',
			matches: 'Zuordnungen',
			questions: 'Rückfragen',
			events: 'Verlauf',
			partners: 'Partner',
			accounts: 'Konten'
		},
		ai: 'KI-Verbrauch',
		today: 'Heute',
		week: 'Letzte 7 Tage',
		month: 'Dieser Monat',
		cost: 'Kosten (ca.)',
		tokens: 'Tokens',
		kind: {
			extract: 'Auslesen',
			'match-assist': 'KI-Vorschlag',
			'transfer-assist': 'KI-Gegenbuchung',
			'vendor-assist': 'KI-Lieferantenkonto',
			'travel-assist': 'KI-Reiseprüfung',
			'booking-assist': 'KI-Konto',
			'mail-assist': 'Postfach-Suche'
		},
		perReceipt: 'Pro ausgelesenem Beleg in diesem Monat etwa {tokens} Tokens.',
		perReceiptNone: 'In diesem Monat wurde noch kein Beleg ausgelesen.',
		pricesFrom: 'Preise vom {date} in {currency}, zur Haupt- und Nebenzeit des Anbieters.',
		estimated: ' Ältere Einträge ohne Einzelaufrufe sind geschätzt.',
		unpriced: ' Ohne Preis und nicht mitgezählt: {models}.',
		holidays:
			' Chinesische Feiertage (Nebenzeit) kennt die App nicht; dort ist die Schätzung zu hoch.',
		editPrices: 'Preise ändern',
		toVerlauf: 'Im Verlauf ansehen',
		workers: 'Gleichzeitige KI-Anfragen je Lauf',
		workersHint:
			'Gilt für „Alle neuen auslesen“ und „KI-Vorschläge für alle offenen Rückfragen“. Begrenzt der Anbieter die Anfragen, wartet der Lauf und macht dann weiter. Bei häufigen Wartepausen weniger wählen.',
		pricesHint:
			'Je 1 Million Tokens in {currency}, zur Hauptzeit; die Nebenzeit rechnet die App daraus.',
		priceInput: 'Eingabe',
		priceCached: 'Eingabe aus Cache',
		priceOutput: 'Ausgabe',
		savePrices: 'Preise speichern',
		resetPrices: 'Auf die Preise des Anbieters zurücksetzen',
		home: 'Speicher und KI',
		homeLine: '{storage} belegt · KI diesen Monat {cost}'
	},
	rueckfragen: {
		ai: {
			button: 'KI-Vorschläge für alle offenen Rückfragen ({count})',
			what: 'Für {count} Zahlungen ohne Beleg fragt die Bridge dein Sprachmodell, welcher Beleg passt – je Zahlung eine Anfrage mit der geschwärzten Buchung und den bis zu 25 nächstgelegenen Belegen.',
			whatLocal:
				'Für {count} Zahlungen ohne Beleg fragt die Bridge dein Sprachmodell auf diesem Rechner, welcher Beleg passt – je Zahlung eine Anfrage mit der Buchung und den bis zu 25 nächstgelegenen Belegen, ungeschwärzt, weil nichts den Rechner verlässt.',
			whatEnclave:
				'Für {count} Zahlungen ohne Beleg fragt die Bridge dein Sprachmodell in der attestierten Enklave, welcher Beleg passt – je Zahlung eine Anfrage mit der Buchung und den bis zu 25 nächstgelegenen Belegen, ungeschwärzt – lesen kann es nur die geprüfte Enklave.',
			tokens: 'Nach deinen letzten KI-Vorschlägen etwa {tokens} Tokens.',
			tokensUnknown: 'Wie viele Tokens das braucht, zeigt der Verlauf nach dem ersten Lauf.',
			only: 'Es sind nur Vorschläge: Zugeordnet wird nichts, bis du einen übernimmst.',
			start: 'Vorschläge holen',
			no: 'Abbrechen',
			progress: 'KI-Vorschläge … {done}/{count}',
			cancel: 'Abbrechen',
			cancelling: 'Hält nach dieser Rückfrage an …',
			failed:
				'Bei {count} Rückfragen hat die KI nicht geantwortet – ein neuer Lauf fragt sie noch einmal.',
			pick: 'KI-Vorschlag ({confidence}): {reason}',
			nonePick: 'KI-Vorschlag: Keiner der Belege passt.',
			take: 'Übernehmen',
			dismiss: 'Verwerfen',
			takeSure: 'Alle sicheren Vorschläge übernehmen ({count})',
			transferFirst: 'Zuerst prüfen, ob es eine eigene Umbuchung ist',
			transferFirstWhat:
				'Bei {count} dieser Zahlungen gibt es auf einem anderen eigenen Konto eine Gegenbuchung mit ähnlichem Betrag: Für sie fragt die Bridge vorher, ob eine davon die andere Seite ist – je eine Anfrage mehr. Findet das Modell eine, wird kein Beleg gesucht.',
			transferPick: 'KI-Vorschlag ({confidence}): eigene Umbuchung – {reason}',
			transferTake: 'Als Gegenbuchung verknüpfen'
		},
		title: 'Rückfragen',
		intro:
			'Wo der Abgleich nicht sicher ist, fragt er dich. Deine Antwort gilt: Ein späterer Abgleich überschreibt sie nicht.',
		back: 'Zurück zu Home',
		empty: 'Keine offenen Rückfragen.',
		emptyNew:
			'Noch nichts zu fragen: Sobald Zahlungen und Belege da sind, stehen hier die Fälle, die Belege nicht selbst zuordnen kann.',
		answered: 'Erledigt ({count})',
		kind: {
			'unsure-match': 'Welche Zahlung gehört zu diesem Beleg?',
			'missing-receipt': 'Für diese Zahlung fehlt ein Beleg',
			'transfer-candidates': 'Umbuchung: Welche Buchung ist die Gegenbuchung?',
			'transfer-unpaired': 'Umbuchung vermutet – Gegenkonto nicht importiert',
			'missing-income': 'Zu diesem Zahlungseingang fehlt die Ausgangsrechnung',
			'unknown-sender': 'Absender nicht bestätigt'
		},
		unknownSender:
			'Diese E-Mail hat die Absenderprüfung (DKIM/SPF) nicht bestanden. Erst freigeben, dann wird sie ausgelesen und abgeglichen.',
		candidates: 'Vorschläge',
		transferCandidates:
			'Auf deinen anderen Konten stehen mehrere Buchungen mit genau diesem Betrag in die andere Richtung, in den Tagen darum – und nichts sagt, welche die Gegenbuchung ist. Belege rät nicht: Wähle die richtige.',
		transferCandidatesList: 'Mögliche Gegenbuchungen',
		transferChoose: 'Das ist die Gegenbuchung',
		transferNone: 'Keine davon',
		transferUnpaired:
			'„{sign}“ sagt Umbuchung zwischen deinen eigenen Konten, aber auf keinem Konto in den Büchern steht die Gegenbuchung. Ist der Kontoauszug des anderen Kontos noch nicht importiert? Bis du es bestätigst oder die Gegenbuchung kommt, gilt die Zahlung als offen.',
		transferUnpairedCompany:
			'Die Gegenpartei ist deine Firma „{company}“ – das spricht für eine Umbuchung zwischen deinen eigenen Konten, aber auf keinem Konto in den Büchern steht die Gegenbuchung. Ist der Kontoauszug des anderen Kontos noch nicht importiert? Bis du es bestätigst oder die Gegenbuchung kommt, gilt die Zahlung als offen.',
		transferYes: 'Ja, Umbuchung',
		transferNo: 'Keine Umbuchung',
		receiptCandidates: 'Passende Belege',
		noCandidates: 'Kein passender Beleg gefunden.',
		choose: 'Das ist es',
		none: 'Keiner davon',
		noReceipt: 'Kein Beleg nötig',
		reason: 'Grund',
		reasonPlaceholder: 'z. B. Bewirtung, Beleg verloren',
		ignore: 'Ignorieren',
		confirmSender: 'Absender geprüft – freigeben',
		openTx: 'Zahlung öffnen',
		answer: {
			candidate: 'zugeordnet',
			none: 'keiner davon',
			'no-receipt': 'kein Beleg nötig',
			ignore: 'ignoriert',
			'confirm-sender': 'freigegeben',
			'own-transfer': 'als Umbuchung bestätigt',
			'not-transfer': 'keine Umbuchung',
			auto: 'hat sich erledigt'
		}
	},
	ai: {
		mark: 'KI',
		// The info icon beside an AI button (AiCostHint.svelte, #566): an estimate only.
		cost: {
			label: 'Geschätzte Tokens und Kosten',
			title: {
				call: 'Geschätzt für einen Aufruf',
				receipt: 'Geschätzt je Beleg',
				booking: 'Geschätzt je Buchung'
			},
			tokens: '≈ {prompt} Tokens hinein, {completion} heraus',
			priced: '≈ {cost} bei {model}',
			included: 'Im Paket enthalten (Le Space)',
			local: 'Kostenlos: Das Modell läuft auf dem Rechner der Bridge.',
			unknown: 'Kosten unbekannt: Für dieses Modell ist kein Preis hinterlegt.',
			measured: 'Mittel der letzten {count} Aufrufe im Verlauf.',
			measuredOne: 'Nach dem letzten Aufruf im Verlauf.',
			fallback: 'Noch nichts gemessen: eine grobe Annahme.',
			note: 'Nur eine Schätzung; abgerechnet wird danach nichts.'
		},
		extract:
			'Mit KI: Die Bridge schickt den Text des Belegs – geschwärzt, nie die Datei – an das Sprachmodell, das du eingestellt hast, und bekommt Anbieter, Betrag, Datum und Nummern zurück.',
		extractLocal:
			'Mit KI: Die Bridge gibt den Text des Belegs – nie die Datei – deinem Sprachmodell auf diesem Rechner und bekommt Anbieter, Betrag, Datum und Nummern zurück. Ungeschwärzt, weil nichts den Rechner verlässt.',
		extractEnclave:
			'Mit KI: Die Bridge gibt den Text des Belegs – nie die Datei – deinem Sprachmodell in der attestierten Enklave und bekommt Anbieter, Betrag, Datum und Nummern zurück. Ungeschwärzt – lesen kann ihn nur die geprüfte Enklave.',
		upload:
			'Mit KI: Nach dem Hochladen liest die Bridge den Beleg mit deinem Sprachmodell aus (nur der Text, geschwärzt). Zugeordnet wird er ohne KI.',
		uploadLocal:
			'Mit KI: Nach dem Hochladen liest die Bridge den Beleg mit deinem Sprachmodell auf diesem Rechner aus (nur der Text, ungeschwärzt – er verlässt den Rechner nicht). Zugeordnet wird er ohne KI.',
		uploadEnclave:
			'Mit KI: Nach dem Hochladen liest die Bridge den Beleg mit deinem Sprachmodell in der attestierten Enklave aus (nur der Text, ungeschwärzt – lesen kann ihn nur die geprüfte Enklave). Zugeordnet wird er ohne KI.',
		import:
			'Mit KI: Nach der Übernahme liest die Bridge die E-Mail oder ihren Anhang mit deinem Sprachmodell aus (nur der Text, geschwärzt). Zugeordnet wird ohne KI.',
		importLocal:
			'Mit KI: Nach der Übernahme liest die Bridge die E-Mail oder ihren Anhang mit deinem Sprachmodell auf diesem Rechner aus (nur der Text, ungeschwärzt – er verlässt den Rechner nicht). Zugeordnet wird ohne KI.',
		importEnclave:
			'Mit KI: Nach der Übernahme liest die Bridge die E-Mail oder ihren Anhang mit deinem Sprachmodell in der attestierten Enklave aus (nur der Text, ungeschwärzt – lesen kann ihn nur die geprüfte Enklave). Zugeordnet wird ohne KI.',
		portal:
			'Mit KI: Die geholten Rechnungen liest die Bridge mit deinem Sprachmodell aus (nur der Text, geschwärzt). Anmelden und Holen kommen ohne KI aus.',
		portalLocal:
			'Mit KI: Die geholten Rechnungen liest die Bridge mit deinem Sprachmodell auf diesem Rechner aus (nur der Text, ungeschwärzt – er verlässt den Rechner nicht). Anmelden und Holen kommen ohne KI aus.',
		portalEnclave:
			'Mit KI: Die geholten Rechnungen liest die Bridge mit deinem Sprachmodell in der attestierten Enklave aus (nur der Text, ungeschwärzt – lesen kann ihn nur die geprüfte Enklave). Anmelden und Holen kommen ohne KI aus.'
	},
	settings: {
		title: 'Einstellungen',
		intro: 'Was der Abgleich und der Export über dich und deine Buchhaltung wissen müssen.',
		back: 'Alle Einstellungen',
		unknown: 'Diesen Teil der Einstellungen gibt es nicht.',
		tile: {
			companySet: '{count} Firmennamen eingetragen',
			companyMissing: 'Firmenname fehlt',
			rules: '{count} Regeln',
			learned: '{count} gelernte Anbieter',
			noAccounts: 'Noch keine Konten in den Büchern',
			ledgerMissing: '{count} von {total} Konten ohne Sachkonto',
			ledgerDone: 'Alle {total} Konten haben ein Sachkonto',
			chart: '{count} Konten eingelesen',
			chartNone: 'Keiner eingelesen – es gilt die SKR-03-Liste',
			about: {
				setup: 'Schritt für Schritt startklar',
				travellers: 'Wer reist, und auf welches Konto',
				keys: 'Passkeys, Wiederherstellungswörter, neue Schlüssel',
				storage: 'Was die Bücher belegen, und Zurücksetzen',
				privacy: 'Wo deine Daten liegen und was den Rechner verlässt',
				verlauf:
					'Was die App von selbst getan hat – Abrufe, Auslesen, Abgleich – und was du entschieden hast'
			}
		},
		nav: {
			storage: 'Speicher & Zurücksetzen',
			setup: 'Einrichtung',
			company: 'Firma & eigene Konten',
			matching: 'Abgleich & Regeln',
			learned: 'Gelerntes',
			books: 'Buchhaltung (DATEV)',
			chart: 'Kontenplan',
			travellers: 'Reisende',
			keys: 'Schlüssel',
			privacy: 'Datenschutz & Technik',
			verlauf: 'Verlauf'
		},
		verlaufGroups: 'Direkt zu',
		keys: {
			title: 'Schlüssel',
			words: {
				title: 'Wiederherstellungswörter',
				what: '24 Wörter auf Papier, die die Bücher öffnen, wenn jeder Passkey weg ist – auf einem leeren Gerät, ohne Passkey: dort wird mit ihnen ein neuer angelegt. Belege macht sie zufällig; gespeichert werden sie nirgends, nur ein Fach im Tresor, das sich mit ihnen öffnet.',
				none: 'Noch keine Wiederherstellungswörter. Schreib sie auf und bewahr das Papier sicher auf, getrennt von deinen Geräten.',
				has: 'Wiederherstellungswörter angelegt am {date}.',
				start: 'Wörter anlegen',
				new: 'Neue Wörter anlegen',
				writeDown:
					'Schreib diese 24 Wörter in dieser Reihenfolge auf Papier. Sie werden nur jetzt gezeigt.',
				paper:
					'Kein Foto, keine Notiz-App, keine Zwischenablage: Wer die Wörter hat, öffnet die Bücher.',
				// Draft (#1053): noRestore and written for the lawyer's review before they are final.
				noRestore:
					'Le Space kennt weder deinen Passkey noch diese Wörter und kann sie nicht wiederherstellen. Gehen alle Passkeys und die Wörter verloren, sind Bücher und Backups für immer unlesbar. Die Wörter sicher aufzubewahren liegt allein bei dir; die Le Space UG haftet nicht für ihren Verlust.',
				written:
					'Ich habe die Wörter aufgeschrieben und weiß, dass niemand sie wiederherstellen kann.',
				next: 'Weiter',
				askBack: 'Zur Probe: Welche Wörter stehen an diesen Stellen?',
				confirm: 'Wörter bestätigen',
				saving: 'Wird gespeichert …',
				back: 'Wörter noch einmal zeigen',
				wrongBack: 'Stimmt nicht an Stelle {positions}. Sieh noch einmal auf dein Papier.',
				added:
					'Die Wiederherstellungswörter öffnen jetzt die Bücher. Ältere Wörter öffnen nichts mehr.',
				remove: 'Wörter entfernen',
				removeSure: 'Danach öffnen die Wörter die Bücher nicht mehr.',
				removeYes: 'Ja, entfernen',
				removed: 'Die Wiederherstellungswörter sind entfernt.',
				publish:
					'Tresor bei Aleph hinterlegen, damit ein leeres Gerät ihn mit den Wörtern allein findet (versiegelt, ohne Namen).',
				equivalent:
					'Die Wörter wiegen so viel wie alle Passkeys zusammen. Wer sie gesehen hat, kennt die Wurzel der Schlüssel – wie bei einem Passkey hilft Entfernen nur für das, was danach kommt. Beim Erneuern des Tresors (ein Passkey in fremden Händen) fallen die Wörter weg: dann neue anlegen.',
				offerTitle: 'Bücher absichern:',
				offer:
					'Leg Wiederherstellungswörter an – 24 Wörter auf Papier, falls dein Passkey verloren geht.',
				offerGo: 'Jetzt anlegen',
				offerLater: 'Später'
			},
			intro:
				'Welche Passkeys deine Bücher öffnen. Jeder hat ein eigenes Fach im Tresor der Bücher; jedes Fach öffnet dieselben Bücher und jede Sicherung.',
			// Draft (#1053): for the lawyer's review before it is final.
			singleNoRestore:
				'Le Space kennt deinen Passkey nicht und kann ihn nicht wiederherstellen. Ihn und die Wiederherstellungswörter sicher aufzubewahren liegt allein bei dir; die Le Space UG haftet nicht für ihren Verlust.',
			singleHeading: 'Einziger Schlüssel:',
			single:
				'Diese Bücher öffnet nur ein Passkey. Geht er verloren, sind Bücher und Sicherungen nicht mehr lesbar. Leg einen zweiten an, etwa einen Sicherheitsschlüssel, den du sicher aufbewahrst.',
			unnamed: 'Passkey',
			since: 'seit {date}',
			mine: 'dieser Passkey',
			remove: 'Entfernen',
			removeHow:
				'Einfach entfernen: Dieser Passkey öffnet die Bücher ab jetzt nicht mehr. Mit Erneuerung: Der Tresor bekommt außerdem einen neuen Schlüssel – für einen Passkey, der in fremde Hände geraten sein könnte. Dafür antwortet jeder verbleibende Passkey einmal, auch dieser.',
			removePlain: 'Entfernen',
			removeRenew: 'Entfernen und Tresor erneuern',
			removed: 'Entfernt. Dieser Passkey öffnet die Bücher nicht mehr.',
			renewed: 'Entfernt, der Tresor ist erneuert.',
			removeLimit:
				'Was Entfernen nicht kann: Ein Passkey, der die Bücher schon geöffnet hat, kennt die Wurzel ihrer Schlüssel, und ältere Sicherungen tragen sein Fach weiter.',
			rekey: {
				title: 'Neue Schlüssel für die Bücher',
				intro:
					'Nach dem Herausnehmen eines Mitglieds, oder wenn ein Passkey in fremde Hände geraten sein könnte: Die Bücher bekommen eine neue Wurzel und ziehen in neue Datenbanken um, in diesem Browser. Was danach in die Bücher kommt, kann niemand lesen, der nur die alten Schlüssel hat.',
				stay: 'Diese Passkeys bleiben – jeder antwortet einmal:',
				button: 'Neue Schlüssel …',
				confirmTitle: 'Was danach zu tun ist',
				words: 'Die Wiederherstellungswörter gelten nicht mehr: Schreib neue auf.',
				members: 'Mitglieder treten mit einem neuen Beitrittscode wieder bei.',
				bridge:
					'Die Bridge wird neu gekoppelt, und das Aleph-Konto erlaubt den neuen Backup-Schlüssel dieses Browsers neu; den alten nimmst du dort zurück.',
				others:
					'Andere Geräte wechseln von selbst, wenn ihr Passkey oben dabei ist. Ein Passkey, der nicht dabei ist, öffnet nur noch die alten Bücher.',
				backups:
					'Sichere danach gleich neu. Ältere Backups lassen sich weiter wiederherstellen: Sie fügen hinzu, was die neuen Bücher nicht haben, und überschreiben nichts.',
				time: 'Das dauert bei vielen Belegen ein paar Minuten. Danach lädt die Seite neu, und du entsperrst einmal.',
				yes: 'Neue Schlüssel erzeugen',
				no: 'Abbrechen',
				thisOne: 'Der Passkey dieses Browsers muss bleiben.',
				taking: 'Die Bücher ziehen unter die neuen Schlüssel um …',
				done: 'Die Bücher haben neue Schlüssel. Schreib neue Wiederherstellungswörter auf, lass Mitglieder neu beitreten und kopple die Bridge neu.',
				left: 'Diese Bücher haben neue Schlüssel bekommen, und dieser Passkey ist dort nicht dabei. Was du hier siehst, ist der alte Stand; Neues kommt nicht mehr dazu.',
				afterRemoval:
					'Mitglied herausgenommen. Damit es auch Späteres nicht lesen kann: Einstellungen → Schlüssel → Neue Schlüssel für die Bücher.'
			},
			addLabel: 'Weiteren Passkey anlegen',
			addPlaceholder: 'z. B. YubiKey im Safe',
			add: 'Passkey anlegen',
			adding: 'Wird angelegt …',
			addHint:
				'Zwei Abfragen: der neue Passkey, dann seine Antwort. Dieser Browser öffnet die Bücher weiter mit seinem eigenen Passkey.',
			added: 'Angelegt. Der neue Passkey öffnet dieselben Bücher.',
			publish:
				'Tresor versiegelt bei Aleph hinterlegen, damit ein leeres Gerät ihn mit jedem dieser Passkeys findet',
			publishPaused: 'Das Netz ist pausiert: Der Tresor wird nicht bei Aleph hinterlegt.',
			notPublished:
				'Der Tresor liegt nur in diesem Browser und auf deinen eigenen Geräten. Ein leeres Gerät findet ihn – und mit ihm die Backups – mit einem Passkey nur, wenn er bei Aleph hinterlegt ist; sonst trägst du dort die Adresse des zahlenden Kontos ein.',
			publishNow: 'Jetzt hinterlegen',
			published: 'Bei Aleph hinterlegt.',
			lost: 'Bei Aleph lag schon ein Tresor dieser Bücher, den ein anderes Gerät angelegt hat. Dieser Browser nutzt jetzt ihn. Nur im Tresor dieses Browsers standen: {names}. In diesem Browser öffnen sie die Bücher weiter; damit sie es überall tun, füge sie hier neu hinzu.',
			publishedLacks:
				'Bei Aleph liegt ein Tresor dieser Bücher, den ein anderes Gerät angelegt hat, und dieser Passkey steht nicht darin. Damit er nicht überschrieben wird, wird hier nichts hinterlegt. Entsperre mit einem Passkey, der in jenem Tresor steht, oder füge diesen dort hinzu.',
			other: {
				title: 'Andere Bücher dieses Passkeys',
				intro:
					'Ein Passkey, der schon auf einem anderen Gerät Bücher hat, legt hier eigene Bücher an, wenn Belege ohne „Wiederherstellen“ geöffnet wurde. Diese Karte zeigt dann den Tresor der neuen Bücher, nicht den, den du kennst. Liegt der andere Tresor bei Aleph, findet dieser Passkey ihn dort.',
				ask: 'Bei Aleph nachfragen',
				asking: 'Frage bei Aleph nach …',
				none: 'Aleph kennt keine anderen Bücher, die dieser Passkey öffnet.',
				foundHeading: 'Dieser Passkey öffnet auch andere Bücher:',
				found: 'Ihr Tresor liegt bei Aleph, Passkeys darin: {passkeys}.',
				foundSince: 'Es gibt ihn seit {date}.',
				foundWords: 'Er hat Wiederherstellungswörter.',
				openNote:
					'Wenn das die Bücher sind, die du meinst: Öffne sie hier. Die jetzt geöffneten Bücher bleiben in diesem Browser, beiseitegelegt; dieser Passkey öffnet von da an die anderen. Die Seite lädt neu, und der Passkey antwortet einmal.',
				open: 'Jene Bücher öffnen',
				opening: 'Lade neu …',
				banner: 'Dieser Passkey öffnet auch andere Bücher: Ihr Tresor liegt bei Aleph.',
				bannerGo: 'Zeigen',
				later: 'Später',
				close: 'Schließen',
				opened:
					'Das sind jetzt die Bücher, die dein Passkey bei Aleph hat. Ihr Inhalt kommt aus einem Backup zurück (Integrationen → Aleph → Wiederherstellen) oder von einem deiner Geräte.',
				notOpened:
					'Die anderen Bücher ließen sich nicht öffnen: Aleph hat nicht geantwortet oder keinen Tresor genannt, den dieser Passkey öffnet. Das sind die Bücher von vorher.'
			},
			paused: 'Das Netz ist pausiert.',
			technical: [
				'Der Tresor hält die Wurzel R, aus der jeder Schlüssel per HKDF entsteht (die PRF-Antwort des Passkeys, der die Bücher angelegt hat), versiegelt mit einem zufälligen Tresorschlüssel (AES-256-GCM). Jedes Fach ist der Tresorschlüssel, versiegelt mit einem Schlüssel aus der PRF-Antwort seines Passkeys (belege/vault-slot/v1), gebunden an Tresor und Passkey.',
				'Bei Aleph liegen, als Aggregat belege-vault: unter einer Adresse aus der PRF-Antwort jedes Passkeys der Tresor-Datensatz; unter einer Adresse aus der Wurzel der aktuelle Datensatz und das zahlende Konto, versiegelt. Keine Namen der Passkeys, kein Wallet.'
			]
		}
	},
	travellers: {
		title: 'Reisende',
		intro:
			'Wer für die Firma reist: Inhaber bzw. Gesellschafter-Geschäftsführer und Angestellte. Jede Person bekommt ihre eigene Monatsabrechnung.',
		none: 'Noch niemand. Der Inhaber wird mit der ersten Reise angelegt.',
		unnamed: 'ohne Namen',
		role: { owner: 'Inhaber/Geschäftsführung', employee: 'Angestellte/r' },
		roleLabel: 'Rolle',
		name: 'Name',
		account: 'Gegenkonto',
		accountHint:
			'Pflicht: Auf dieses Konto wird die Abrechnung gebucht (z. B. ein Personenkonto). Ohne Konto wird nichts gebucht.',
		accountHintOwner: 'Leer: das Verrechnungskonto der Rechtsform aus „Buchhaltung“.',
		accountShown: 'Konto {account}',
		iban: 'IBAN, letzte 4 Ziffern',
		ibanHint: 'Erkennt die Überweisung der Erstattung.',
		noAccount: 'Gegenkonto fehlt',
		edit: 'Bearbeiten',
		remove: 'Entfernen',
		add: 'Person hinzufügen',
		save: 'Speichern',
		cancel: 'Abbrechen',
		inUse: 'Diese Person hat Reisen oder Abrechnungen und bleibt deshalb.',
		ownerExists: 'Es gibt schon einen Inhaber.',
		adviser:
			'Welches Gegenkonto für Angestellte richtig ist, klärst du mit der Steuerberatung. Belege erstattet nur die gesetzlichen Pauschalen; nichts darüber wird gezahlt.'
	},
	anweisungen: {
		title: 'Firma, Abgleich und Buchhaltung',
		intro:
			'Was der Abgleich über dich wissen muss: dein Firmenname, deine eigenen Konten und Zahlungen, die keinen Beleg brauchen.',
		companyNames: 'Firmenname(n)',
		holderOffer:
			'Von deinen Banken gemeldet: „{name}“ ist Inhaber von {accounts}. Als Firmenname übernehmen? Dann erkennt der Abgleich Zahlungen zwischen deinen Konten an diesem Namen, ohne dass du ihn eintippst.',
		holderTake: 'Als Firmenname übernehmen',
		holderRefuse: 'Nicht meine Firma',
		companyHint:
			'Ein Name je Zeile, z. B. „le space UG“. Zahlungen an oder von diesem Namen gelten als eigene Umbuchung (Konto 1360), sobald ihre Gegenbuchung auf einem deiner anderen Konten steht; ohne sie fragt Belege einmal nach („Umbuchung vermutet“). Rechnungen von ihm sind deine Ausgangsrechnungen.',
		issuerLogo: {
			label: 'Firmenlogo auf den eigenen Belegen',
			hint: 'PNG oder JPEG, höchstens 512 kB. Steht groß oben rechts wie im Briefkopf auf jedem Eigenbeleg und Verbrauchsnachweis, den Belege für diese Bücher erstellt; schon erstellte Belege bleiben, wie sie sind. Verschlüsselt gespeichert und mit deinen Geräten abgeglichen wie die übrigen Einstellungen.',
			choose: 'Logo auswählen',
			replace: 'Anderes Logo auswählen',
			remove: 'Logo entfernen',
			on: 'Auf den Belegen zeigen',
			alt: 'Dein Logo, wie es auf den Belegen steht',
			size: '{width} × {height} Pixel',
			saved: 'Logo gespeichert.',
			removed: 'Logo entfernt.',
			tooLarge: 'die Datei hat {kb} kB',
			bad: 'Dieses Bild geht nicht als Logo ({error}). Erlaubt sind PNG und JPEG bis 512 kB und 2048 Pixel je Seite, höchstens sechsmal so breit wie hoch und doppelt so hoch wie breit.'
		},
		ownNames: 'Eigene Namen (Inhaber, Gesellschafter)',
		ownNamesHint:
			'Ein Name je Zeile, z. B. „Erika Mustermann“. Steht einer davon als Gegenpartei, sucht „Beleg finden“ im Postfach nicht nach ihm, sondern nach einem Wort aus dem Verwendungszweck.',
		employees: 'Mitarbeiter (Lohn, Minijob)',
		employeesHint:
			'Ein Name je Zeile. Eine Zahlung an einen davon ist Lohn: Ihr Beleg ist die Lohnabrechnung aus der Lohnbuchhaltung, nicht ein Beleg im Postfach.',
		ownIbans: 'Eigene IBANs',
		ownIbansHint:
			'Eine IBAN je Zeile. Zahlungen an diese Konten gelten als eigene Umbuchung. Konten aus den Büchern kennt der Abgleich schon: {list}.',
		ownIbansNone: 'noch keine',
		rules: 'Regeln',
		noRules: 'Noch keine Regeln.',
		field: 'Wo',
		fieldCounterparty: 'Gegenpartei enthält',
		fieldPurpose: 'Verwendungszweck enthält',
		fieldAny: 'Gegenpartei oder Zweck enthält',
		contains: 'Text',
		action: 'Dann',
		actionIgnore: 'ignorieren (kein Beleg nötig)',
		actionPrivate: 'als privat markieren',
		reason: 'Grund',
		reasonPlaceholder: 'z. B. Steuerbescheid liegt vor',
		add: 'Regel hinzufügen',
		remove: 'Entfernen',
		learnedFees: 'Gelernte Bankgebühren',
		learnedFeesHint:
			'Buchungen, die du als Bankgebühr eingeordnet hast: Konto und Verwendungszweck ohne Zahlen. Die nächste gleiche Buchung braucht keinen Beleg.',
		noLearnedFees: 'Noch keine.',
		learned: 'Gelernte Anbieter',
		learnedHint:
			'Wenn du einen Beleg einer Zahlung zuordnest oder eine Zuordnung bestätigst, merkt sich der Abgleich, dass diese Gegenpartei auf dem Kontoauszug zu diesem Anbieter gehört – und woher seine Belege per E-Mail kommen. Beim nächsten Mal zählt das 40 Punkte und hilft der Suche im Postfach.',
		learnedMail: 'Belege von {domains}',
		noLearned: 'Noch nichts gelernt.',
		learnedCol: {
			vendor: 'Anbieter',
			aliases: 'Gegenpartei auf dem Kontoauszug',
			more: 'Konto, Belege von'
		},
		forget: 'Vergessen',
		grace: 'Rückfrage bei fehlendem Beleg nach',
		graceUnit: 'Tagen',
		graceHint:
			'Ein Beleg kommt oft ein paar Tage nach der Abbuchung. So lange zählt die Zahlung als ohne Beleg, aber der Abgleich fragt noch nicht. 0 = sofort fragen.',
		chart: {
			title: 'Kontenplan',
			tookLedgers: 'Aus dem Kontenplan übernommene Buchhaltungskonten: {count} – bitte prüfen.',
			toLedgers: 'Buchhaltungskonten ansehen',
			hint: 'Lies den Kontenplan deiner Buchhaltung ein: Dann schlägt „Konto“ an jeder Zahlung deine Konten mit deinen Bezeichnungen vor statt der allgemeinen SKR-03-Liste.',
			infoTitle:
				'Eine Datei aus deiner Buchhaltung: DATEV-„Kontenbeschriftungen“ (in der Buchhaltung meist unter „Export DATEV“) oder eine CSV mit Kontonummer und Bezeichnung. Sie bleibt verschlüsselt in deinen Büchern in diesem Browser.',
			formats: {
				label: 'Welche Dateien gehen?',
				title: 'Das liest Belege',
				items: [
					'DATEV-„Kontenbeschriftungen“ (Datei beginnt mit „EXTF“) – aus jedem Programm mit DATEV-Export.',
					'CSV oder Textdatei mit einer Spalte Kontonummer (4–8 Ziffern) und einer Spalte Bezeichnung; weitere Spalten werden übergangen.',
					'Überschriften wie „Konto“, „Kontonummer“ oder „Sachkonto“ und „Bezeichnung“ oder „Kontenbeschriftung“ werden erkannt; ohne Überschrift sucht Belege die Spalten selbst.',
					'Getrennt durch Semikolon, Komma oder Tab; UTF-8, Windows- oder Mac-Zeichensatz.'
				],
				exampleTitle: 'Beispiel:',
				example: 'Konto;Bezeichnung\n4920;Telefon\n4922;KI-Dienste\n4930;Bürobedarf',
				exampleFile: 'kontenplan-beispiel.csv',
				download: 'Beispieldatei herunterladen',
				check: 'Prüfe nach dem Einlesen die Vorschau: Stehen dort deine Kontonummern?'
			},
			howTitle: 'Wie komme ich an die Datei?',
			how: [
				'In deiner Buchhaltung den DATEV-Export der „Kontenbeschriftungen“ aufrufen (auf Wunsch nur ein Kontenbereich), die CSV-Datei speichern und hier einlesen. Die Menüs heißen je nach Programm anders.',
				'Andere Programme mit DATEV-Schnittstelle: den Export „Kontenbeschriftungen“ bzw. „Kontenplan (DATEV-Format)“ wählen – die Datei beginnt mit „EXTF“.',
				'Sonst reicht eine CSV oder Textdatei mit einer Spalte Kontonummer (4–8 Ziffern) und einer Spalte Bezeichnung, getrennt durch Semikolon, Komma oder Tab – etwa der Kontenplan-Export aus Lexware, sevDesk oder Excel.',
				'Dein Programm ist nicht dabei oder die Datei wird nicht erkannt? Schreib uns, welches Programm du nutzt – wir nehmen es auf Anfrage auf.'
			],
			read: 'Kontenplan einlesen …',
			replace: 'Anderen Kontenplan einlesen …',
			found: '{count} Konten erkannt ({format}), {skipped} Zeilen übersprungen. Die ersten:',
			format: { datev: 'DATEV-Kontenbeschriftungen', csv: 'CSV' },
			take: 'Übernehmen',
			cancel: 'Verwerfen',
			current: 'Eingelesen: {count} Konten aus „{file}“ am {date}.',
			drop: 'Entfernen – zurück zur SKR-03-Liste',
			nothing:
				'In der Datei wurde kein Konto erkannt: Es braucht eine Spalte mit Kontonummern (4–8 Ziffern) und eine mit Bezeichnungen.',
			tooLarge: 'Die Datei ist größer als 5 MB – ist es wirklich der Kontenplan?'
		},
		books: {
			title: 'Buchhaltung (DATEV-Export)',
			hint: 'Was der DATEV-Export über deine Buchhaltung wissen muss. Prüfe die Werte in deiner Buchhaltung – dort steht, was sie beim Import erwartet.',
			fromChart: 'Aus deinem Kontenplan übernommen – bitte prüfen.',
			candidates: 'Aus deinem Kontenplan könnte passen:',
			ledger: 'Sachkonto in deiner Buchhaltung',
			ledgerHintPlain:
				'Das Sachkonto, unter dem jedes Konto in deiner Buchhaltung geführt wird. Die grauen Nummern sind Platzhalter nach SKR 03 – trag die Nummern aus deiner Buchhaltung ein.',
			ledgerHintChart:
				'Das Sachkonto, unter dem jedes Konto in deiner Buchhaltung geführt wird. Tipp Nummer oder Bezeichnung – die Vorschläge kommen aus deinem eingelesenen Kontenplan ({count} Konten).',
			filterMissing: 'nur ohne Sachkonto',
			suggestion: 'Vorschlag: {number} {name}',
			suggestionNext: 'Vorschlag: {number} (nächste freie Nummer – im Kontenplan anlegen)',
			shared: 'teilt {number} mit {assets}',
			and: 'und',
			conflicts: {
				title: 'Mehrere Assets auf einem Sachkonto',
				shared: '{assets} teilen {number} – eigenes Konto für {move} eintragen.',
				why: 'Ein Sachkonto summiert in Euro: Bestand und Gewinn je Asset lassen sich dort nicht mehr auseinanderhalten. Belege ändert nichts von selbst – übernimm einen Vorschlag oder trag eine freie Nummer aus deinem Kontenplan ein, dann „Speichern“.',
				months:
					'Noch nicht exportierte Monate gehen mit der neuen Nummer hinaus. Monate, die schon beim Steuerberater sind, braucht er als Umbuchung vom alten auf das neue Konto – oder als neuen Export.',
				fix: '{asset}: {number} eintragen',
				fixNext: '{asset}: {number} eintragen (nächste freie Nummer – im Kontenplan anlegen)',
				none: 'Für {asset} gibt es keinen Vorschlag: trag eine freie Nummer aus deinem Kontenplan ein.'
			},
			col: { account: 'Konto', kind: 'Art', name: 'Im Kontenplan' },
			kind: {
				bank: 'Bank',
				exchange: 'Börse',
				wallet: 'Wallet',
				card: 'Kreditkarte',
				outlay: 'Auslagen',
				travel: 'Reisekosten'
			},
			noAccounts: 'Noch keine Bankkonten in den Büchern.',
			vatPeriod: 'Umsatzsteuer-Voranmeldung',
			vatPeriods: { quarter: 'vierteljährlich', month: 'monatlich' },
			ownVatId: 'Eigene USt-IdNr',
			vatBasis: 'Umsatzsteuer nach',
			vatBases: {
				ist: 'vereinnahmten Entgelten (Ist)',
				soll: 'vereinbarten Entgelten (Soll)'
			},
			smallBusiness: 'Kleinunternehmer (§19 UStG)',
			vatHint:
				'Danach richtet sich die Umsatzsteuer-Karte auf Home. Bei Ist zählt die Umsatzsteuer einer Rechnung, wenn das Geld kommt, bei Soll am Rechnungsdatum – was dein Finanzamt dir genehmigt hat. Als Kleinunternehmer weist du keine Umsatzsteuer aus und ziehst keine Vorsteuer ab.',
			legalForm: 'Rechtsform',
			legalFormUnset: 'noch nicht angegeben',
			legalForms: {
				sole: 'Einzelunternehmen',
				partnership: 'Personengesellschaft (GbR, OHG, KG)',
				corporation: 'Kapitalgesellschaft (UG, GmbH)'
			},
			shareholderAccount: 'Verrechnungskonto Gesellschafter',
			privateShare: 'Privatanteil bei Telefon und Internet',
			privateShareLandline: 'Festnetz, Internetanschluss (% privat)',
			privateShareMobile: 'Mobilfunk und alles andere (% privat)',
			privateShareAccount: 'Konto für den Privatanteil',
			privateShareHint:
				'Eine Telefon- oder Internetrechnung wird mit diesem Anteil vorgeschlagen: der betriebliche Teil auf das Aufwandskonto mit BU-Schlüssel, der private auf das Konto hier, ohne Schlüssel – im DATEV-Export zwei Buchungen. 0 oder kein Konto: keine Aufteilung. Du bestätigst jede Zahlung selbst; ein Anbieter merkt sich, was du zuletzt gewählt hast. Die Sätze legt die Steuerberatung fest.',
			suspenseAccount: 'Sammelkonto für Buchungen ohne Konto',
			paymentAccount: 'Konto für Guthaben in Zahlungsverträgen',
			paymentAccountHint:
				'Darauf geht, was eine eigene Wallet in einen Zahlungsvertrag einzahlt (Filecoin Pay) oder daraus zurückbekommt: Das Geld bleibt deins, bis daraus abgerechnet wird. Voreingestellt 1360 (Geldtransit). Führt eure Buchhaltung dafür ein eigenes Konto – etwa für geleistete Anzahlungen oder sonstige Vermögensgegenstände –, trag es hier ein; leer heißt 1360.',
			invalidPaymentAccount: 'Das Konto für Guthaben in Zahlungsverträgen hat 4 bis 8 Ziffern.',
			rewardAccount: 'Konto für Staking- und Earn-Erträge',
			cloudCreditsAccount: 'Konto für gekaufte Aleph-Credits',
			ruleAccountsHint:
				'Darauf schlägt die App Erträge aus Staking, Earn und Mining vor (voreingestellt 2700 Sonstige Erträge) und den Kauf von Aleph-Credits, deren Monatsabrechnung der Beleg ist (voreingestellt 4960 Mieten für Einrichtungen). Leer heißt die Voreinstellung. Welches Konto richtig ist, klärt ihr mit der Steuerberatung. Übernimmst du bei einer solchen Zahlung ein anderes Konto, gilt es ab dann hier.',
			invalidRuleAccount: 'Die Konten für Staking-Erträge und Aleph-Credits haben 4 bis 8 Ziffern.',
			invoiceBookings: 'Rechnung und Zahlung getrennt buchen (offene Posten)',
			invoiceBookingsHint:
				'Aus: eine Buchung je Zahlung, wie bisher. An: eine Rechnung, die vor ihrer Zahlung kommt, geht zweimal in den Export – die Rechnung an ihrem Datum (Aufwand oder Erlös mit BU-Schlüssel gegen das Personenkonto), die Zahlung an ihrem Tag (Personenkonto gegen Bank, ohne BU-Schlüssel), beide mit der Rechnungsnummer in Belegfeld 1. Eine Differenz bleibt auf dem Personenkonto. Für eine Bilanz gedacht, nicht für die EÜR; ob und mit welchen Konten, klärt ihr mit dem Steuerberater. Bei Ist-Versteuerung tragen eigene Rechnungen die abweichende Versteuerungsart I.',
			creditorAccount: 'Kreditoren (Sammelkonto)',
			debtorAccount: 'Debitoren (Sammelkonto)',
			crypto: {
				title: 'Krypto-Abgänge',
				method: 'Methode der Anschaffungskosten',
				methodChanged:
					'Die Methode soll von Jahr zu Jahr gleich bleiben (Stetigkeit). Ein Wechsel ist Sache der Steuerberatung – mitten im Jahr nur, wenn sie es so festlegt. Er ändert die Bestandsliste, den Jahresauszug und den Export, auch bereits exportierter Monate, wenn du sie noch einmal exportierst.',
				hint: 'Gilt für die Bestandsliste, den Jahresauszug und den Export. Verkauf, Tausch, Zahlung oder Gebühr in Krypto gehen zum Wert ihres Tages vom Konto ab; der Export bucht die Differenz zu den Anschaffungskosten als Kursgewinn oder -verlust, eine eigene Zeile je Abgang, auf die Konten unter „Jahresabschluss“. Die Methode mit der Steuerberatung abstimmen.'
			},
			loanAccounts: {
				title: 'Darlehen an die Firma',
				intro:
					'Die Konten für Darlehen, die jemand der Firma gibt – meist eine Gesellschafterin oder ein Gesellschafter. Auszahlungen und Rückzahlungen eines Darlehens werden gegen das Darlehenskonto vorgeschlagen; die Zinsen des Jahres brauchen zusätzlich das Aufwandskonto und das Konto, auf dem aufgelaufene Zinsen stehen. Jedes Feld ist mit einem Vorschlag vorbelegt – dem Konto gleichen Namens aus deinem Kontenplan, sonst SKR 03 oder SKR 04. Gebucht wird erst, wenn die Konten einmal gespeichert sind. Die Konten mit der Steuerberatung abstimmen – die Vorschläge sind keine Festlegung.',
				loan: 'Darlehen (Verbindlichkeit)',
				interest: 'Zinsaufwand',
				accrued: 'Aufgelaufene Zinsen',
				savedLoanOnly: 'Darlehenskonto gespeichert, Zinskonten fehlen',
				rate: 'Standardzinssatz % pro Jahr',
				rateSave: 'Zinssatz speichern',
				rateSaved: 'Gespeichert.',
				rateNone: 'kein Standardzinssatz – ohne Satz werden keine Zinsen berechnet',
				rateIs: 'Standard: {rate}',
				rateInvalid:
					'Ein Zinssatz zwischen 0 und 100 mit höchstens vier Nachkommastellen, oder leer für keinen.',
				rateNote:
					'Gilt für jedes Darlehen, solange beim Darlehensgeber kein eigener Satz „gültig ab“ eingetragen ist (Zahlungen → Darlehen). 0 heißt zinslos; leer heißt: nichts festgelegt, nichts wird berechnet. Ob der Satz fremdüblich ist, klärt die Steuerberatung.',
				note: 'Für ein Darlehen ohne Zinsen genügt das Darlehenskonto. {chart} kennt daneben {other} „Zinsen an Gesellschafter mit einer Beteiligung von mehr als 25 % bzw. diesen nahe stehende Personen“ und Unterkonten nach Restlaufzeit – welches Konto gilt, entscheidet die Steuerberatung.',
				invalid:
					'Das Darlehenskonto braucht eine Kontonummer mit 4 bis 8 Ziffern; die beiden anderen Felder eine solche Nummer oder nichts.'
			},
			yearEnd: {
				title: 'Jahresabschluss: Krypto und Fremdwährung',
				intro:
					'Die Konten der Buchungen, die Belege für den Jahresabschluss in den DATEV-Export schreibt. Jedes Feld ist mit einem Vorschlag vorbelegt – dem Konto gleichen Namens aus deinem Kontenplan, sonst SKR 03 oder SKR 04 nach deinem Kontenplan. Eine Art Buchung entsteht erst, wenn ihre beiden Konten einmal gespeichert sind; bis dahin hält der Export sie zurück und sagt es. Die Konten mit der Steuerberatung abstimmen – die Vorschläge sind keine Festlegung.',
				realised: 'Kursgewinn und -verlust bei Krypto-Abgängen',
				valuation: 'Ab- und Zuschreibung der Krypto-Bestände zum Stichtag',
				fx: 'Kursdifferenz der Bankkonten in Fremdwährung (§ 256a HGB)',
				gain: 'Ertrag',
				loss: 'Aufwand',
				writeDown: 'Abschreibung (Aufwand)',
				writeUp: 'Zuschreibung (Ertrag)',
				proposalChart: 'Vorschlag aus deinem Kontenplan',
				proposalSkr03: 'Vorschlag SKR 03',
				proposalSkr04: 'Vorschlag SKR 04',
				realisedNote:
					'Vorschlag: die Konten für den Abgang von Gegenständen des Umlaufvermögens (SKR 03 2725 / 2325, SKR 04 4905 / 6905) – ein Kryptowert ist keine Währung. Wer ihn wie Fremdwährung behandelt, nimmt mit der Steuerberatung die Konten der Währungsumrechnung „nicht § 256a HGB“ (SKR 03 2661 / 2151, SKR 04 4847 / 6881).',
				valuationNote:
					'Der Vorschlag der Abschreibung (SKR 03 4880, SKR 04 6270) gilt „soweit unüblich hoch“; in üblicher Höhe sind es 4886 bzw. 6910. Welches zutrifft, entscheidet die Steuerberatung.',
				changed: {
					realised:
						'Der Vorschlag hat sich geändert: jetzt {proposal} statt {account}. {account} ist ein Konto der Währungsumrechnung (§ 256a HGB); für den Abgang eines Kryptowerts schlägt Belege das Konto für den Abgang von Gegenständen des Umlaufvermögens vor.',
					valuation:
						'Der Vorschlag hat sich geändert: jetzt {proposal} statt {account}. {account} heißt im SKR 04 „Forderungsverluste“; das Konto der Abschreibung auf sonstige Vermögensgegenstände des Umlaufvermögens ist {proposal}.',
					keep: 'Dein gespeichertes Konto bleibt, bis du es selbst änderst. Kläre mit der Steuerberatung, welches gilt und ob schon exportierte Buchungen umzubuchen sind.'
				},
				saved: 'gespeichert – wird gebucht',
				held: 'noch nicht gespeichert – keine Buchungen',
				confirm: 'Konten übernehmen',
				confirmed: 'Konten gespeichert. Diese Buchungen gehen ab jetzt in den Export.',
				invalid: 'Ein Konto hat 4 bis 8 Ziffern; beide Felder einer Art ausfüllen.',
				exported:
					'Schon exportierte Monate bleiben, wie sie sind. Exportierst du einen Monat noch einmal, kommen die Buchungen einer Art dazu, sobald ihre Konten gespeichert sind – jede nur einmal.'
			},
			suspenseHint:
				'Optional. Wenn hier ein Konto steht, kann der Export Buchungen ohne übernommenes Konto darauf buchen, statt zu warten. Belege schlägt keine Nummer vor: Welches Konto (bei SKR 03 meist eines der Durchlaufenden oder ungeklärten Posten) und wer umbucht, legt ihr mit dem Steuerberater fest.',
			legalFormHint:
				'Bestimmt, wie eine private Zahlung vom Geschäftskonto gebucht wird („Privat (Irrläufer)“): beim Einzelunternehmen und bei Personengesellschaften als Privatentnahme (1800), eine Rückzahlung als Privateinlage (1890); bei UG und GmbH gibt es keine Privatentnahmen – die Gesellschaft hat für dich bezahlt, eine Forderung auf dem Verrechnungskonto Gesellschafter, die du zurückzahlst. Die Kontonummer legt ihr mit dem Steuerberater fest.',
			consultant: 'Beraternummer',
			client: 'Mandantennummer',
			numbersHint:
				'Für die eigene Buchhaltung ohne Steuerberatung sind 1001 und 1 üblich. Prüfe in deiner Buchhaltung, was sie beim DATEV-Import erwartet.',
			fiscalStart: 'Wirtschaftsjahr beginnt im',
			accountLength: 'Sachkontenlänge',
			accountLengthHint: 'Stellen deiner Sachkonten, bei SKR 03 meist 4.',
			accountChart: 'Kontenrahmen',
			accountChartNone: 'nicht angegeben',
			accountChartHint:
				'Der Kontenrahmen steht im Kopf des DATEV-Exports (Feld „Sachkontenrahmen“). Ohne Angabe bleibt das Feld leer.',
			personalAccountHint:
				'Ein Personenkonto hat in DATEV genau eine Stelle mehr als die Sachkonten: bei Sachkontenlänge {length} also {digits} Stellen (Debitoren ab {debtor}, Kreditoren ab {creditor}). Die Vorgabe wird beim Speichern mit Nullen auf diese Länge gebracht; ein Sachkonto, das du hier einträgst, bleibt, wie es ist.',
			taxKeys: 'BU-Schlüssel',
			taxKeysHint:
				'Die Schlüssel, die die App aus dem Beleg vorschlägt. Voreingestellt nach SKR 03; ändere sie nur nach Rücksprache mit deiner Steuerberatung.',
			input19: 'Vorsteuer 19 %',
			input7: 'Vorsteuer 7 %',
			output19: 'Umsatzsteuer 19 %',
			output7: 'Umsatzsteuer 7 %',
			reverseCharge: '§13b (Reverse Charge)',
			reverseChargeHint: 'mit der Steuerberatung prüfen',
			invalidLedger: 'Ein Sachkonto hat 4 bis 8 Ziffern: {name}',
			learnedAccount: 'Konto {account}'
		},
		save: 'Speichern',
		saved: 'Gespeichert. Der Abgleich läuft mit den neuen Anweisungen.',
		ruleText: '{field} „{contains}“ → {action}'
	},
	belege: {
		payrollDoc: {
			offer: 'Lohn- oder Steuerunterlage …',
			hint: 'Eine Lohnabrechnung, ein Lohnjournal, eine Lohnsteuer-Anmeldung, ein Beitragsnachweis oder ein Steuerbescheid ist der Beleg für mehrere Zahlungen: Wähl Art und Zeitraum, die passenden Zahlungen sind angehakt.',
			kindLabel: 'Art',
			kind: {
				payroll: 'Lohnabrechnung / Lohnjournal',
				'wage-tax-return': 'Lohnsteuer-Anmeldung',
				contributions: 'Beitragsnachweis',
				'tax-assessment': 'Steuerbescheid / Voranmeldung'
			},
			period: 'Zeitraum',
			none: 'Keine erkannte Zahlung dieser Art für {period}. Verknüpfen hält die Unterlage trotzdem fest.',
			link: 'Verknüpfen',
			is: '{kind} {period}, Beleg für diese Zahlungen:',
			undo: 'Keine Lohn- oder Steuerunterlage',
			badPeriod: 'Den Zeitraum als 12/2025, 2025-Q4 oder 2025 angeben.'
		},
		travel: {
			open: 'Zu einer Reise …',
			looksLikeTrip: 'Als {kind} gelesen: gehört wohl zu einer Reise.',
			guessed: 'Art nach Stichworten: {kind} („{words}“) – gehört vielleicht zu einer Reise.',
			looksLikeEvent: 'Als {kind} gelesen: gehört vielleicht zu einer Reise.',
			kind: {
				train: 'Bahnticket',
				bus: 'Busticket',
				flight: 'Flug',
				public_transport: 'ÖPNV-Ticket',
				taxi: 'Taxi',
				rental_car: 'Mietwagen',
				fuel: 'Tankbeleg',
				parking: 'Parken',
				hotel: 'Hotelrechnung',
				restaurant: 'Restaurantrechnung',
				event: 'Eventticket',
				ticket: 'Ticket'
			},
			readBack: 'zurück {when}',
			readNights: 'Nächte: {count}',
			readBreakfast: 'Frühstück inklusive',
			assigned: 'Teil der Reise',
			trip: 'Reise',
			suggested: 'An diesem Datum',
			otherTrips: 'Andere Reisen',
			paidBy: 'Bezahlt',
			paid: { private: 'privat', company: 'von der Firma' },
			assign: 'Zuordnen',
			newTrip: 'Neue Reise mit diesem Beleg',
			newFor: 'Neue Reise für',
			unassign: 'Von der Reise nehmen',
			cancel: 'Abbrechen',
			euro: {
				outlay: 'In Euro: {amount} ({original}), wie als Auslage gebucht.',
				payment: 'In Euro: {amount} ({original}), wie bezahlt.',
				byRate: 'In Euro: {amount} ({original} zu {rate} {currency} je 1 EUR).',
				change: 'Kurs ändern',
				missing:
					'Beleg über {original}: ohne Kurs kein Euro-Betrag – die Abrechnung wartet darauf.',
				rate: 'Kurs: 1 EUR = … {currency}',
				ask: 'Kurs holen',
				keep: 'Kurs übernehmen',
				preview: '= {amount} ({source})',
				noRate:
					'Für diesen Tag kennt die Bridge keinen Kurs: bitte von Hand eintragen, etwa vom Kontoauszug der Karte.'
			},
			hospitality: {
				looksLike:
					'Als Restaurantrechnung gelesen: als Bewirtung erfassen, wenn es ein Geschäftsessen war.',
				open: 'Als Bewirtung erfassen …',
				title: 'Bewirtung',
				what: 'Was das Finanzamt für ein Geschäftsessen verlangt. Teilnehmer je eine Zeile, dich selbst eingeschlossen.',
				place: 'Ort',
				participants: 'Teilnehmer',
				occasion: 'Anlass',
				tip: 'Trinkgeld (€)',
				tipTo: 'Empfänger des Trinkgelds',
				badTip: 'Das Trinkgeld ist kein Betrag in Euro.',
				save: 'Speichern',
				edit: 'Ändern',
				remove: 'Keine Bewirtung',
				split: 'Abziehbar {deductible}, nicht abziehbar {rest}, Vorsteuer {vat}.',
				missing: 'Es fehlt noch: {what}.'
			}
		},
		outlay: {
			open: 'Privat ausgelegt …',
			hint: 'Bar oder mit einer privaten Karte bezahlt: als Auslage der Geschäftsführung buchen. Der Beleg ist dann gedeckt und wartet auf keine Bankzahlung mehr.',
			howLabel: 'Bezahlt',
			how: { cash: 'bar', card: 'mit privater Karte', other: 'anders' },
			day: 'am',
			amount: 'Betrag laut Beleg: {amount}',
			rate: 'Kurs: EUR je 1 {currency}',
			ratePerEuro: 'Kurs: {currency} je 1 EUR',
			rateOther: '= {value} {unit}',
			rateTurnToUnit: 'in EUR je 1 {currency} eingeben',
			rateTurnToEuro: 'in {currency} je 1 EUR eingeben',
			asking: 'Frage den Referenzkurs ab …',
			ecb: 'EZB-Referenzkurs vom {date}',
			cbr: 'Referenzkurs der Bank of Russia vom {date} (der Rubel nach dem Kurs seiner eigenen Zentralbank). Ein Kurs aus Kartenabrechnung oder Wechselbeleg geht vor, wenn du einen hast.',
			nbk: 'Referenzkurs der Nationalbank Kasachstans vom {date} (die EZB veröffentlicht keinen Tengekurs). Ein Kurs aus Kartenabrechnung oder Wechselbeleg geht vor, wenn du einen hast.',
			'cbr-cross':
				'Kreuzkurs über den Rubel, aus den Kursen der Bank of Russia vom {date} – kein amtlicher Euro-Kurs. Ein Kurs aus Kartenabrechnung oder Wechselbeleg geht vor, wenn du einen hast.',
			noEcb:
				'Für {currency} gibt es an diesem Tag keinen Referenzkurs. Trag den Kurs aus der Kartenabrechnung oder einem Wechselbeleg ein.',
			rateNote: 'Woher der Kurs kommt',
			rateNotePlaceholder: 'z. B. Kartenabrechnung vom …, Wechselbeleg',
			note: 'Notiz (optional)',
			needsRate: 'Für den Euro-Betrag fehlt der Kurs.',
			euros: 'Wird gebucht mit {amount}',
			book: 'Als Auslage buchen',
			cancel: 'Abbrechen',
			booked:
				'Privat ausgelegt am {date} ({how}): {amount} auf dem Konto „Auslagen Geschäftsführung“.',
			bookedRate: '{original} {currency} zu {rate} EUR ({source})',
			bookedRatePerEuro: '{original} {currency} zu {rate} {currency} je 1 EUR ({source})',
			rateSource: {
				ecb: 'EZB-Kurs',
				cbr: 'Kurs der Bank of Russia',
				nbk: 'Kurs der Nationalbank Kasachstans',
				'cbr-cross': 'Kreuzkurs über RUB, Bank of Russia',
				manual: 'Kurs von Hand'
			},
			undo: 'Auslage rückgängig machen'
		},
		instalments: {
			partial: 'teilweise bezahlt · {paid} von {total} ({count}×)',
			paid: 'in {count} Raten bezahlt',
			overpaid: 'überzahlt um {over} ({count}×)',
			open: 'offen',
			basis: 'Zahlungen in {currency} gerechnet: {list}',
			bases: {
				original: '{count}× Betrag in {currency} laut Bank',
				'usd-rate': '{count}× USD-Kurs von {source} am Tag der Zahlung',
				fx: '{count}× Eurowert zum {source} des Tages (EUR→{currency})',
				page: '{count}× Betrag der Bezahlseite'
			}
		},
		recheck: {
			running:
				'Gleiche ältere Lesungen mit der Summenzeile ab … {done}/{count} (hier im Browser, ohne Bridge und ohne Modell)',
			done: '{changed} von {checked} Belegen, die vor der Währungsprüfung ausgelesen wurden, auf die Währung ihrer Summenzeile umgestellt; eine Korrektur von Hand bleibt.',
			failed: '{failed} Belege ließen sich nicht lesen und bleiben, wie sie sind.'
		},
		correct: {
			edit: 'Betrag korrigieren',
			amount: 'Betrag',
			currency: 'Währung',
			save: 'Übernehmen',
			cancel: 'Abbrechen',
			undo: 'Korrektur zurücknehmen',
			byHand: 'von Hand korrigiert (gelesen: {before})',
			badAmount: 'Bitte einen Betrag eingeben, etwa 1.234,56.',
			badCurrency: 'Bitte einen Währungscode mit drei Buchstaben eingeben, etwa USD.',
			converted: 'laut Rechnung umgerechnet: {amount}',
			currencyFixed: 'Währung {currency} aus der Summenzeile der Rechnung (das Modell las {from})'
		},
		title: 'Belege',
		empty:
			'Noch keine Belege. Dateien hochladen oder einen Ordner freigeben geht sofort; für das Buchhaltungs-Postfach brauchst du die Bridge.',
		emptyLink: 'Bridge einrichten',
		folder: 'Ordner freigeben',
		folderAgain: 'Ordner „{name}“ einlesen',
		folderForget: 'Ordner vergessen',
		folderHint:
			'Der Ordner wird nur gelesen. Die Freigabe fragt der Browser in jeder Sitzung neu ab.',
		folderDenied: 'Der Browser hat keinen Lesezugriff auf den Ordner erhalten.',
		mailTitle: 'E-Mails abrufen',
		mailIntro:
			'Holt über die Bridge die E-Mails an {address} aus den gewählten Monaten, nur lesend. Private Post bleibt im Postfach.',
		mailFrom: 'Von Monat',
		mailTo: 'Bis Monat',
		mailLastYear: 'Ganzes Vorjahr',
		uploadReadAfter:
			'Neue Belege gleich auslesen und zuordnen (Hochladen und freigegebener Ordner)',
		mailReadAfter: 'Neue Belege nach dem Abruf gleich auslesen',
		trash: {
			button: 'Mail in den Papierkorb verschieben',
			confirm:
				'Die Mail wird im Postfach in den Papierkorb verschoben (nicht gelöscht – im Mailprogramm lässt sie sich zurückholen). Der Beleg bleibt hier in den Büchern.',
			yes: 'Ja, verschieben',
			cancel: 'Abbrechen',
			busy: 'Verschiebe …',
			done: 'Mail liegt im Papierkorb des Postfachs (seit {date}).'
		},
		scam: {
			badge: 'Verdacht',
			title: 'Möglicher Betrug – bitte prüfen',
			intro:
				'Diese Zeichen passen zu einer gefälschten Rechnung. Sie sind ein Hinweis, kein Urteil. Der Beleg wird deshalb nicht automatisch zugeordnet.',
			ok: 'Ist in Ordnung',
			okHint:
				'Nur, wenn du sicher bist, dass die Rechnung echt ist – im Zweifel beim Anbieter auf dem bekannten Weg nachfragen, nicht über Kontaktdaten aus dieser Mail.',
			sign: {
				'auth-fail': 'Die Absenderprüfung (SPF/DKIM/DMARC) ist fehlgeschlagen: {detail}',
				lookalike:
					'Die Absender-Domain sieht aus wie die eines bekannten Anbieters, ist es aber nicht: {detail}',
				'other-domain': 'Dieser Anbieter schrieb bisher von einer anderen Domain: {detail}',
				'new-iban':
					'Die Rechnung nennt ein Konto ({detail}), auf das an diesen Anbieter noch nie gezahlt wurde',
				'free-mail': 'Rechnung von einer Freemail-Adresse: {detail}',
				pressure: 'Drängende Formulierung: „{detail}“',
				'foreign-links': 'Links zu anderen Hosts als dem Absender: {detail}'
			}
		},
		paperless: {
			title: 'Aus Paperless holen',
			intro:
				'Holt über die Bridge, was Paperless-ngx seit dem letzten Abruf neu hat – beim Öffnen dieser Seite und auf Klick. Die Originaldatei kommt als Beleg; ein Scan ohne Textebene wird mit dem Text gelesen, den Paperless erkannt hat.',
			fetch: 'Aus Paperless holen',
			fetching: 'Hole …',
			result:
				'{documents} Dokumente · neu: {new} · schon vorhanden: {known} · doppelt: {duplicate} · ausgelassen: {skipped} · keine Belegdatei: {unsupported}',
			progress: 'Dokument {done} von {total} …',
			failed:
				'{count} Dokument(e) hat Paperless diesmal nicht rechtzeitig geliefert – der nächste Abruf holt sie.',
			refused:
				'{count} Dokument(e) kann die Bridge nicht liefern (größer als 15 MB, oder nicht mehr in Paperless) – sie bleiben dort.',
			mailToo: 'Belege ruft das Postfach trotzdem selbst ab',
			skipTags: 'Dokumente mit diesen Paperless-Tags auslassen (durch Komma getrennt)',
			skipTagsHint:
				'Der Tag, den deine Paperless-Mailregel setzt: Dann liest Belege jede E-Mail nur einmal, über das Postfach.',
			mailOff:
				'Paperless holt die E-Mails: Belege ruft das Postfach nicht selbst ab, sonst käme jede Rechnung doppelt. Umschalten in der Paperless-Karte.'
		},
		mailFetch: 'E-Mails abrufen',
		mailFetching: 'Rufe ab …',
		mailNoBridge: 'Für E-Mails und das Auslesen die Bridge unter ',
		mailNoBridgeLink: 'Integrationen',
		mailNoBridgeAfter: ' koppeln.',
		mailNotSetUp:
			'Das Postfach ist auf der Bridge nicht eingerichtet: pnpm setup:mail, dann die Bridge neu starten.',
		llmNotSetUp:
			'Das Auslesen ist auf der Bridge nicht eingerichtet: pnpm setup:llm, dann die Bridge neu starten.',
		mailResult: '{mails} E-Mails · neu: {new} · schon vorhanden: {known} · doppelt: {duplicate}',
		mailAppointments: ' · Termine aus Einladungen: {count}',
		mailVerdicts: ' · Absenderprüfung aktualisiert: {count}',
		importResult: 'Neu: {new} · doppelt: {duplicate} · nicht unterstützt: {unsupported}',
		sources: 'Quellen',
		months: 'Monate',
		allMonths: 'Alle Monate',
		monthOpen: '{count} offen',
		searchAll: 'Treffer aus allen Monaten: {count}',
		more: 'Weitere {count} anzeigen',
		sourceAll: 'Alle',
		sourceMail: 'E-Mail {address}',
		sourceUpload: 'Hochgeladen',
		sourceFolder: 'Ordner',
		sourcePaperless: 'Paperless',
		search: 'Belege durchsuchen',
		searchPlaceholder: 'Suchen: Anbieter, Betrag, Datum, Rechnungsnummer',
		extractAll: 'Alle neuen auslesen ({count})',
		extracting: 'Lese aus … {done}/{count}',
		extractCancel: 'Abbrechen',
		extractCancelling: 'Bricht nach diesem Beleg ab …',
		list: 'Belegliste',
		noMatches: 'Keine Belege für diese Auswahl.',
		noDate: 'Ohne Datum',
		textMail: 'E-Mail ohne Anhang',
		status: {
			new: 'Neu',
			unassigned: 'Nicht zugeordnet',
			question: 'Rückfrage',
			assigned: 'Zugeordnet',
			ignored: 'Ignoriert',
			private: 'Privat',
			prepaid: 'Guthabenkonto',
			cancelled: 'Storniert'
		},
		cancelled: {
			invoice: 'Diese Rechnung ist storniert durch {number}.',
			storno: 'Storno zu Rechnung {number}.',
			invoiceUnknown: 'Diese Rechnung ist in der Rechnungs-App storniert.',
			stornoUnknown: 'Das ist vermutlich ein Storno.',
			state: {
				settled:
					'Beide heben sich auf: Es ist nichts zu bezahlen und nichts zuzuordnen. Beide kommen in den Monatsexport, jeder Beleg in seinem Monat. Ging doch Geld ein, such die Rechnung bei der Zahlung über ihre Nummer.',
				paid: 'Zu dieser Rechnung ging Geld ein. Prüfe, ob du es zurückzahlen musst. Die Zuordnung zur Zahlung bleibt.',
				refunded: 'Zahlung und Rückzahlung sind zugeordnet.',
				open: 'Dem Storno ist eine Zahlung zugeordnet, der Rechnung nicht. Prüfe die Zuordnung.'
			},
			why: {
				none: 'Belege hat kein passendes Storno gefunden. Die Rechnung zählt weiter als offen.',
				ambiguous:
					'Mehrere Rechnungen oder Stornos passen zueinander. Belege rät nicht, welche zusammengehören; sie zählen weiter als offen.',
				amount:
					'Die Beträge heben sich nicht genau auf. Belege behandelt die beiden deshalb nicht als erledigt.',
				pending: 'Der andere Beleg ist noch nicht hier. Beim nächsten Abgleich noch einmal.'
			},
			setAside:
				'Dieser Beleg ist aussortiert und kommt deshalb nicht in den Export. „Wieder aufnehmen“ holt ihn zurück.',
			openStorno: 'Storno ansehen',
			openInvoice: 'Rechnung ansehen'
		},
		unverified: 'Absender prüfen',
		duplicate: {
			badge: 'Doppelt',
			note: 'Doppelt: Rechnungsnummer {number} gibt es schon – {file} vom {date}, {linked}. Die Dateien unterscheiden sich, der Inhalt ist dieselbe Rechnung.',
			linked: 'einer Zahlung zugeordnet',
			unlinked: 'noch nicht zugeordnet',
			setAside: 'Als Duplikat aussortieren'
		},
		setAside: {
			action: 'Aussortieren – kein Beleg',
			title:
				'Kommt nicht in den Abgleich und nicht in den Export; eine Zuordnung wird gelöst. Lässt sich wieder aufnehmen.',
			duplicate: 'Als Duplikat aussortiert.',
			notNeeded: 'Aussortiert – kein Beleg.',
			restore: 'Wieder aufnehmen',
			replaces: 'Ersetzt den Eigenbeleg {number}.',
			replaced:
				'Ersetzt durch den Eigenbeleg {number} am {date}. Bleibt aufbewahrt, kommt aber nicht mehr in den Abgleich und den Export.',
			private: {
				action: 'Privat, nicht geschäftlich',
				title:
					'Ein privater Beleg, etwa aus dem privaten Postfach: kommt nicht in die Bücher, nicht in die Rückfragen und nicht in den Export. Lässt sich wieder aufnehmen.',
				note: 'Grund (optional)',
				placeholder: 'z. B. private Reise, Geschenk',
				confirm: 'Als privat aussortieren',
				cancel: 'Abbrechen',
				done: 'Privat, nicht geschäftlich.',
				doneWith: 'Privat, nicht geschäftlich: {note}'
			}
		},
		origin: {
			label: 'Wie zugeordnet',
			filter: {
				all: 'Alle',
				auto: 'Automatisch',
				confirmed: 'Bestätigt',
				manual: 'Von Hand',
				ai: 'KI-Fund',
				open: 'Ohne Zuordnung'
			},
			badge: {
				auto: 'Automatisch · {score} P.',
				'auto-learned': 'Automatisch (gelernt) · {score} P.',
				confirmed: 'Bestätigt',
				manual: 'Von Hand'
			},
			ai: 'KI-Fund',
			aiTitle: 'Gefunden mit „Mit KI weitersuchen“ ({confidence}): {reason}',
			aiTitleNone: 'Gefunden mit „Mit KI weitersuchen“',
			monthCancelled: ' · {count} storniert',
			month:
				'{auto} automatisch · {confirmed} bestätigt · {manual} von Hand · {ai} KI-Fund · {open} offen'
		},
		detail: 'Beleg',
		chooseOne: 'Einen Beleg links auswählen.',
		warningTitle: 'Absender nicht bestätigt',
		warningFail:
			'Diese E-Mail hat die Absenderprüfung (DKIM/SPF) nicht bestanden. Sie könnte gefälscht sein – etwa eine Phishing-Mail, die wie eine Rechnung aussieht.',
		warningNone:
			'Für diese E-Mail liegt keine bestandene Absenderprüfung (DKIM/SPF) vor. Prüfe, ob du den Absender kennst.',
		warningAfter: 'Die Datei wird erst angezeigt und ausgelesen, wenn du sie freigibst.',
		confirm: 'Absender geprüft – öffnen und freigeben',
		preview: 'Vorschau',
		einvoice: {
			title: 'E-Rechnung ({syntax}) – Ansicht des XML-Originals',
			notEn16931:
				'Dieses Profil (MINIMUM oder BASIC WL) ist keine E-Rechnung nach EN 16931; es reicht als Beleg nur zusammen mit einer lesbaren Rechnung.',
			embedded: 'E-Rechnung (ZUGFeRD/Factur-X) – Felder aus dem eingebetteten XML, ohne KI gelesen',
			fromInvoiceApp:
				'XRechnung aus der Rechnungs-App: Das XML ist das Original und geht neben diesem PDF in den Export.',
			seller: 'Verkäufer',
			number: 'Rechnungsnummer',
			issued: 'Rechnungsdatum',
			due: 'Fällig',
			net: 'Netto',
			vat: 'USt {rate} %',
			gross: 'Gesamt',
			note: 'Ohne KI aus dem XML gelesen. Das XML ist das Original und geht so in den Export.'
		},
		own: {
			label: 'Richtung',
			yes: 'Eigene Rechnung – ihre Steuer ist Umsatzsteuer',
			no: 'Eingangsbeleg',
			ours: 'Als eigene Rechnung führen',
			notOurs: 'Doch kein eigener Beleg'
		},
		previewFailed: 'Die Vorschau ließ sich nicht erzeugen.',
		fileComing:
			'Die Datei ist noch nicht auf diesem Gerät. Sie wird gerade von einem eigenen Gerät geholt …',
		fileNotHere:
			'Die Datei ist noch nicht auf diesem Gerät. Sie kommt von selbst, sobald ein eigenes Gerät online ist, das sie hat – etwa das, auf dem der Beleg hinzugefügt wurde. Durch einen öffentlichen Relay gehen Dateien nicht, nur über eine direkte Verbindung.',
		mailOriginal: {
			kept: 'Die E-Mail ist so gespeichert, wie sie ankam (.eml); sie geht mit dem Export ins ZIP.',
			missing: 'Von dieser E-Mail ist nur ein Auszug gespeichert.',
			fetch: 'Original holen',
			gone: 'Die E-Mail ist nicht mehr im Postfach – nur dieser Auszug ist erhalten.',
			unavailable: 'Die Bridge konnte die E-Mail gerade nicht holen. Später noch einmal versuchen.'
		},
		extract: 'Auslesen',
		extractAgain: 'Erneut auslesen',
		extractBusy: 'Lese aus …',
		imageGap: 'Bild – Auslesen folgt (noch keine Texterkennung).',
		noText: 'Kein Text im PDF (vermutlich ein Scan) – Auslesen folgt.',
		fields: {
			vendor: 'Anbieter',
			amount: 'Betrag',
			date: 'Rechnungsdatum',
			invoiceNumber: 'Rechnungsnummer',
			summary: 'Inhalt',
			model: 'Ausgelesen mit',
			from: 'Von',
			subject: 'Betreff',
			received: 'Eingegangen',
			file: 'Datei',
			source: 'Quelle',
			sender: 'Absenderprüfung'
		},
		verdict: {
			pass: 'bestanden',
			fail: 'nicht bestanden',
			none: 'keine Angabe',
			outgoing: 'eigene E-Mail (Gesendet)'
		},
		sourceName: {
			mail: 'E-Mail',
			upload: 'Hochgeladen',
			folder: 'Ordner',
			paperless: 'Paperless-ngx',
			portal: 'Kundenportal',
			eigenbeleg: 'Eigenbeleg',
			'invoice-app': 'Rechnungs-App (eigene Rechnung)'
		},
		recordPortal: 'Portal für {host} aufzeichnen',
		recordPortalHint:
			'Die E-Mail verweist auf die Seite des Anbieters. Zeichne einmal auf, wie du dort zu den Rechnungen kommst – die Bridge holt sie danach selbst. Als Startseite dient nur die Adresse der Seite, nie der Link aus der E-Mail.',
		linkedTo: 'Zugeordnet zu',
		openTx: 'Zahlung öffnen',
		advice: {
			note: 'Avis (Lastschriftankündigung, Mahnung, Auftragsbestätigung oder Proforma) – kein Beleg einer Zahlung und ordnet keine selbst zu. Es gehört zur Rechnung, die es nennt.',
			of: 'Gehört zu Rechnung {number} vom {date}',
			open: 'Rechnung öffnen',
			missing: 'Nennt Rechnung {number} – die ist nicht in den Büchern.',
			linked:
				'Dieses Avis ist einer Zahlung als Beleg zugeordnet. Die Zahlung braucht die Rechnung, die es nennt.',
			list: 'Avise zu dieser Rechnung'
		},
		how: {
			line: 'Ausgelesen mit {model} · {seconds} s · {tokens} Tokens · {redactions} Stellen geschwärzt',
			lineOld: 'Ausgelesen mit {model}',
			fallback: 'zweiter Versuch mit {model}, weil {reason}',
			shortened:
				'Der Text war zu lang: gesendet wurden {sent} von {chars} Zeichen, Anfang und Ende, die Mitte ausgelassen ([…]).',
			sent: 'An die KI gesendet (geschwärzt)',
			sentHint:
				'Genau dieser Text ging von der Bridge an das Sprachmodell. Geschwärzte Stellen stehen in eckigen Klammern, etwa [NAME] oder [IBAN …1234]. Lies ihn: Was hier noch steht, hat das Modell gesehen – ein Name ohne Etikett, der auf keiner Liste steht, bleibt stehen.',
			sentMissing:
				'Mit einer älteren Bridge ausgelesen: Welcher Text gesendet wurde, ist nicht gespeichert. „Erneut auslesen“ holt es nach.',
			redactions:
				'Geschwärzt: {terms} Namen, {iban} IBANs und Karten, {email} E-Mail-Adressen, {phone} Telefonnummern, {id} Geburtsdaten und Steuernummern, {street} Straßen, {postcode} PLZ und Ort, {link} Links',
			attempts: 'Versuche: {list}',
			tokens: 'Tokens: {prompt} hin, {completion} zurück, davon {reasoning} zum Nachdenken',
			notAi:
				'Die KI liest nur diese Felder aus. Welcher Zahlung der Beleg gehört, entscheidet danach die App nach Punkten.',
			why: {
				'stopped early: length': 'die Antwort abbrach (Token-Grenze erreicht)',
				'content is not JSON': 'die Antwort kein JSON war',
				'answer is not JSON': 'die Antwort kein JSON war',
				checks: 'die Antwort nicht aufging ({detail})',
				http: 'der Dienst einen Fehler meldete ({detail})',
				unreachable: 'der Dienst nicht erreichbar war',
				other: '{detail}'
			}
		},
		technical: [
			'Jede Datei wird im Browser mit AES-GCM versiegelt (Schlüssel per HKDF aus der PRF-Antwort des Passkeys, info belege/blob-key/v1) und in 1-MiB-Blöcken in Helias Blockstore abgelegt. Doppelte erkennt die App am SHA-256 des Inhalts, der nur im versiegelten Datensatz steht.',
			'Zum Auslesen geht nur die Textebene des PDFs an die Bridge. Die Bridge schwärzt Namen aus ihrer Liste und nach Etiketten, IBANs, E-Mail-Adressen, Telefonnummern, Straßen und Postleitzahlen und fragt dann das Sprachmodell; die Datei selbst verlässt den Browser nicht. Anonym ist der Text damit nicht – was gesendet wurde, steht danach am Beleg.'
		]
	},
	verlauf: {
		by: 'von {name}',
		title: 'Verlauf',
		intro:
			'Was die App getan hat und was du entschieden hast, neueste zuerst. Die Einträge liegen versiegelt in deinen Büchern, wie alles andere.',
		filters: 'Filter',
		all: 'Alle ({count})',
		group: {
			auslesen: 'Auslesen ({count})',
			abgleich: 'Abgleich ({count})',
			abruf: 'Abruf ({count})',
			entscheidungen: 'Entscheidungen ({count})'
		},
		groupName: {
			auslesen: 'Auslesen',
			abgleich: 'Abgleich',
			abruf: 'Abruf',
			entscheidungen: 'Entscheidung'
		},
		empty: 'Noch nichts im Verlauf.',
		more: 'Ältere anzeigen ({count})',
		openReceipt: 'Beleg öffnen',
		openTx: 'Zahlung öffnen',
		kind: {
			'bank-sync': 'Umsätze abgerufen',
			'booking-changed': 'Buchung beim Abruf geändert',
			'mail-fetch': 'E-Mails abgerufen',
			'paperless-fetch': 'Aus Paperless geholt',
			'file-import-upload': 'Belege hochgeladen',
			'file-import-folder': 'Ordner eingelesen',
			'sender-verdict': 'Absenderprüfung aktualisiert',
			extract: 'Beleg ausgelesen',
			extractFailed: 'Auslesen fehlgeschlagen',
			'mail-assist': 'Mit KI im Postfach gesucht',
			'match-assist': 'KI-Vorschlag für eine Zuordnung',
			'transfer-assist': 'KI-Vorschlag für eine Gegenbuchung',
			'vendor-assist': 'KI-Erklärung eines Lieferantenkontos',
			'travel-assist': 'KI-Prüfung einer Reise',
			'booking-assist': 'KI-Vorschlag für ein Konto',
			matching: 'Abgleich',
			decision: 'Entscheidung',
			export: 'DATEV-Export',
			'books-moved': 'Bücher übernommen',
			'import-removed': 'Datei-Import zurückgenommen',
			'wallet-superseded': 'Wallet-Buchungen ersetzt'
		},
		text: {
			bookingChanged: 'vorher {from}, jetzt {to}{flipped}{unconfirmed}{receipt}',
			bookingChangedFlipped: ' – die Richtung hat sich umgekehrt',
			bookingChangedUnconfirmed: ' · Kontierung zurückgenommen',
			bookingChangedReceipt: ' · Beleg prüfen',
			bankSync:
				'{source}: {accounts} Konto/Konten · neu: {new} · aktualisiert: {updated} · übersprungen: {skipped}',
			mailFetch:
				'{from} bis {to}: {mails} E-Mails · neu: {new} · schon vorhanden: {skipped} · doppelt: {duplicate}',
			fileImport: 'neu: {new} · doppelt: {duplicate} · nicht unterstützt: {unsupported}',
			paperlessFetch:
				'{documents} Dokumente · neu: {new} · schon vorhanden: {known} · doppelt: {duplicate} · ausgelassen: {skipped}',
			senderVerdict: '{vendor}: {was} → {now}',
			senderReleased: ' – zum Auslesen freigegeben',
			extract:
				'{vendor} · {model} · {seconds} s · {tokens} Tokens · {redactions} Stellen geschwärzt',
			extractFallback: ' · zweiter Versuch, weil {reason}',
			extractFailed: '{vendor}: {error}',
			mailAssist:
				'{model} · {terms} Suchwörter · {domains} Absender · {mails} Treffer · {seconds} s · {tokens} Tokens',
			mailAssistPick: ' · Vorschlag: {confidence}',
			matchAssist: '{model} · {candidates} Belege geprüft · {seconds} s · {tokens} Tokens',
			transferAssist: '{model} · {candidates} Buchungen geprüft · {seconds} s · {tokens} Tokens',
			vendorAssist: '{model} · {rows} Zeilen geprüft · {seconds} s · {tokens} Tokens',
			travelAssist:
				'{model} · {legs} Fahrten, {receipts} Belege geprüft, {notes} Hinweise · {seconds} s · {tokens} Tokens',
			bookingAssist: '{model} · {picks} Konten vorgeschlagen · {seconds} s · {tokens} Tokens',
			export: 'DATEV-Export {month}: {bookings} Buchungen, {receipts} Belege',
			importRemoved:
				'Konto {account} herausgenommen, mit {bookings} Buchungen; {matches} Zuordnungen zu Belegen gelöst',
			walletSuperseded:
				'{source}: {bookings} Buchungen herausgenommen, weil die Transaktion jetzt als eine Bewegung gelesen wird; {matches} Zuordnungen zu Belegen gelöst',
			booksMoved:
				'Übernommen aus anderen Büchern, gepackt am {date}: {records} Einträge, {files} Dateien',
			exportSuspense:
				'DATEV-Export {month}: {bookings} Buchungen, davon {suspense} auf dem Sammelkonto, {receipts} Belege',
			matching:
				'{sure} zugeordnet · {created} neue Rückfragen · {resolved} erledigt · {classified} ohne Beleg-Pflicht · {waiting} warten noch',
			today: 'heute',
			matchingManual: 'von dir gestartet',
			matchingAuto: 'nach einem Abruf oder Auslesen',
			pairs: 'Zugeordnet: {list}'
		},
		verdict: {
			pass: 'bestanden',
			fail: 'nicht bestanden',
			none: 'keine Angabe',
			outgoing: 'eigene E-Mail'
		},
		decision: {
			confirm: 'Zuordnung bestätigt',
			link: 'Beleg von Hand zugeordnet',
			unlink: 'Zuordnung gelöst',
			reject: 'Vorschlag abgelehnt',
			'no-receipt': '„Kein Beleg nötig“ gesetzt',
			'bank-fee': 'Als Bankgebühr eingeordnet',
			'fake-token': 'Token als Fake-Token markiert',
			'same-coin': 'Tokens als dieselbe Münze zusammengeführt',
			'same-coin-undo': 'Zusammengeführte Tokens wieder getrennt',
			'fake-token-undo': 'Markierung als Fake-Token zurückgenommen',
			'vat-pair-confirmed': 'Gebühr und Umsatzsteuer als Paar gebucht',
			'vat-pair-lifted': 'Paar aus Gebühr und Umsatzsteuer aufgehoben',
			'vat-pair-dismissed': 'Gebühr und Umsatzsteuer: kein Paar',
			'bank-fee-forget': 'Bankgebühr vergessen',
			'not-transfer': 'Als „keine Umbuchung“ markiert',
			'one-sided-transfer': 'Als Umbuchung bestätigt (Gegenkonto nicht in den Büchern)',
			'not-one-sided': 'Vermutete Umbuchung verneint',
			'own-transfer-link': 'Als Gegenbuchung verknüpft (eigene Umbuchung)',
			'swap-link': 'Als Tausch verknüpft',
			'migration-link': 'Als Token-Migration verknüpft',
			'migration-unlink': 'Token-Migration gelöst',
			'manual-rate': 'Kurs von Hand eingetragen',
			'manual-rate-origin': 'Herkunft eines Kurses von Hand eingetragen',
			'swap-value-from': 'Tausch aus einer Seite bewertet',
			'swap-receipt': 'Beleg für beide Seiten des Tauschs',
			'swap-not': 'Kein Tausch (Vorschlag abgelehnt)',
			'swap-unlink': 'Tausch-Verknüpfung gelöst',
			'refund-link': 'Als Erstattung verknüpft',
			'prepaid-on': 'Als Guthabenkonto geführt',
			'share-created': 'Freigabe für einen Assistenten erstellt',
			'share-revoked': 'Freigabe für einen Assistenten widerrufen',
			'prepaid-off': 'Nicht mehr als Guthabenkonto geführt',
			'not-refund': 'Als „keine Erstattung“ markiert',
			'transfer-receipt-kept': 'Beleg einer Umbuchung bestätigt',
			'company-name': 'Firmennamen übernommen',
			'not-company-name': 'Kontoinhaber nicht als Firmennamen übernommen',
			'own-iban': 'IBAN als eigenes Konto übernommen',
			'not-own-iban': 'IBAN als „nicht unseres“ markiert',
			'receipt-duplicate': 'Beleg als Duplikat aussortiert',
			'receipt-set-aside': 'Beleg aussortiert',
			'receipt-private': 'Beleg als privat aussortiert',
			'receipt-restore': 'Beleg wieder aufgenommen',
			'needs-receipt': '„Kein Beleg nötig“ zurückgenommen',
			'booking-kind': 'Für eine Buchung gesagt, was sie war',
			'conflict-settled': 'Auf zwei Geräten gleichzeitig geändert: Fassung gewählt',
			'booking-kind-cleared': 'Antwort für eine Buchung aufgehoben',
			'confirm-sender': 'Absender freigegeben',
			'scam-cleared': 'Scam-Verdacht als unbegründet markiert',
			'mail-trash': 'Mail in den Papierkorb verschoben',
			'upload-link': 'Beleg hochgeladen und dieser Zahlung zugeordnet',
			'receipt-moved': 'Beleg von einer anderen Zahlung hierher umgehängt',
			eigenbeleg: 'Eigenbeleg erstellt und zugeordnet',
			'eigenbeleg-replace': 'Eigenbeleg neu erstellt; der alte bleibt als ersetzt aufbewahrt',
			'aleph-statement': 'Aleph-Verbrauchsnachweis {number} für {month} erstellt',
			'aleph-statement-corrected':
				'Aleph-Verbrauchsnachweis {number} für {month} ausgestellt, als Berichtigung',
			'ledger-from-chart': 'Buchhaltungskonten aus dem Kontenplan übernommen',
			'filecoin-pay-statement': 'Filecoin-Pay-Verbrauchsnachweis {number} für {month} erstellt',
			booking: 'Konto übernommen',
			bookings: 'Automatische Konten übernommen',
			'fee-group': 'Netzwerkgebühren {month} auf ein Konto übernommen',
			'fee-group-undone': 'Netzwerkgebühren {month}: Übernehmen rückgängig gemacht',
			'akash-statement': 'Akash-Verbrauchsnachweis {number} für {month} erstellt',
			'consumption-eigenbeleg': 'Verbrauchs-Eigenbeleg {number} für {month} erstellt',
			'fee-rule-applied': 'Netzwerkgebühren nach der Regel auf ein Konto übernommen',
			'loan-mark': 'Als Darlehen markiert',
			'loan-unmark': 'Darlehens-Markierung zurückgenommen',
			'outlay-repayment-link': 'Als Erstattung von Auslagen verknüpft',
			'outlay-repayment-unlink': 'Erstattung von Auslagen gelöst',
			'payroll-doc': 'Lohnunterlage den Lohnzahlungen zugeordnet',
			'payroll-doc-undo': 'Zuordnung der Lohnunterlage gelöst',
			'private-mark': 'Als privat (Irrläufer) markiert',
			'private-unmark': '„Privat (Irrläufer)“ zurückgenommen',
			'private-repayment-link': 'Als Ausgleich einer privaten Zahlung verknüpft',
			'private-repayment-unlink': 'Ausgleich einer privaten Zahlung gelöst',
			takeover: 'Übernahme eines Kontos eingetragen',
			'takeover-undo': 'Übernahme eines Kontos zurückgenommen',
			'travel-advance': 'Als Reisekostenvorschuss markiert',
			'travel-advance-undo': 'Reisekostenvorschuss zurückgenommen',
			'travel-payout-link': 'Als Auszahlung einer Reisekostenabrechnung verknüpft',
			'travel-payout-unlink': 'Auszahlung einer Reisekostenabrechnung gelöst',
			'travel-statement': 'Reisekostenabrechnung {number} für {month} erstellt',
			answer: 'Rückfrage beantwortet: {choice}'
		},
		source: {
			hibiscus: 'Hibiscus',
			camt: 'CAMT-Import',
			card: 'Kreditkarte',
			enablebanking: 'Enable Banking',
			kraken: 'Kraken',
			nyx: 'Wallet (Nym/Nyx)',
			akash: 'Wallet (Akash)',
			ethereum: 'Wallet (Ethereum)',
			base: 'Wallet (Base)',
			arbitrum: 'Wallet (Arbitrum)',
			optimism: 'Wallet (Optimism)',
			polygon: 'Wallet (Polygon)',
			bitcoin: 'Wallet (Bitcoin)',
			filecoin: 'Wallet (Filecoin)',
			near: 'Wallet (NEAR)',
			monero: 'Wallet (Monero)',
			solana: 'Wallet (Solana)',
			hedera: 'Wallet (Hedera)',
			'crypto-ledger': 'crypto-ledger-Import'
		},
		technical: [
			'Jeder Eintrag ist ein Datensatz der versiegelten OrbitDB-Sammlung events (AES-GCM wie alle anderen): Art, Zeitpunkt, die IDs von Beleg, Zahlung, Zuordnung oder Rückfrage und Zahlen – Modell, Dauer, Tokens, Schwärzungen je Art, Treffer. Kein Token, kein Schlüssel, kein Belegtext.',
			'Geschrieben wird er von der Aktion selbst: Synchronisieren, CAMT-Import, E-Mail-Abruf, Auslesen, Abgleich und jede Entscheidung. Ein automatischer Abgleich, der nichts ändert, schreibt keinen Eintrag; ein von dir gestarteter immer.'
		]
	},
	booking: {
		takeoverLoan: {
			ready:
				'Diese Übernahme wurde eingetragen, bevor das Darlehenskonto gespeichert war – deshalb hat sie noch kein Konto. Es steht jetzt als Vorschlag da: mit „{confirm}“ übernimmst du es.',
			missing:
				'Diese Übernahme wurde eingetragen, bevor das Darlehenskonto gespeichert war – deshalb hat sie noch kein Konto. Speichere es zuerst, dann steht es hier als Vorschlag und du übernimmst es.',
			link: 'Einstellungen → Buchhaltung → Darlehen'
		},
		vatPair: {
			title: 'Gebühr und Umsatzsteuer gehören zusammen',
			titleConfirmed: 'Gebühr und Umsatzsteuer: als Paar gebucht',
			sum: 'Gebühr {fee} + {rate} % USt {tax} = {gross} brutto',
			toTax: 'Zur Umsatzsteuer-Buchung vom {date} ({amount})',
			toFee: 'Zur Gebühren-Buchung vom {date} ({amount})',
			how: 'Wie das Paar gebucht wird',
			mode: {
				gross:
					'Eine Buchung, {gross} brutto, auf {fee} mit {key} – die Vorsteuer zieht DATEV heraus',
				separate: 'Zwei Buchungen: Gebühr auf {fee}, Steuer auf {tax}, beide ohne BU-Schlüssel',
				expense: 'Beide als Aufwand auf {fee}, ohne BU-Schlüssel'
			},
			booked: {
				gross: 'Im DATEV-Export eine Buchung: brutto, mit dem Vorsteuer-Schlüssel.',
				separate:
					'Im DATEV-Export zwei Buchungen: Gebühr als Aufwand, Steuer auf dem Vorsteuerkonto.',
				expense: 'Beide als Aufwand, ohne Schlüssel (kein Vorsteuerabzug).'
			},
			adviser: 'Ob eine Bruttobuchung oder zwei Buchungen: mit der Steuerberatung prüfen.',
			smallBusiness:
				'Die Bücher ziehen keine Vorsteuer ab (Kleinunternehmer): beide Zeilen sind Aufwand.',
			confirm: 'Als Paar übernehmen',
			dismiss: 'Kein Paar',
			lift: 'Paar aufheben'
		},
		ai: {
			ask: 'Konto vorschlagen',
			asking: 'Fragt das Sprachmodell …',
			hint: 'Das Sprachmodell deiner Bridge liest Zahlung, Beleg, deine gelernten Konten und {chart} und schlägt bis zu zwei Konten daraus vor. Übernommen wird erst, wenn du es übernimmst.',
			chart: 'deinen Kontenplan',
			skr03: 'die SKR-03-Liste',
			none: 'Das Sprachmodell hat kein passendes Konto gefunden.',
			take: 'Einsetzen',
			confidence: { high: 'sicher', medium: 'wahrscheinlich', low: 'unsicher' },
			sent: 'Gesendet an das Sprachmodell'
		},
		feeRule: {
			apply: 'Für alle Netzwerkgebühren übernehmen',
			applyTitle:
				'Jede Netzwerkgebühr deiner Wallets bekommt dieses Konto, auch die künftigen – statt jede einzeln zu übernehmen. Lässt sich aufheben.',
			byRule: 'Per Regel für alle Netzwerkgebühren: {account}.',
			active: 'Regel aktiv: Alle Netzwerkgebühren gehen auf {account}.',
			lift: 'Regel aufheben',
			applied: '{count} Netzwerkgebühren übernommen.',
			lifted: 'Regel aufgehoben; {count} Netzwerkgebühren sind wieder ohne Konto.'
		},
		title: 'Konto',
		intro:
			'Auf welches Konto diese Zahlung gebucht wird (Gegenkonto, SKR 03) und mit welchem BU-Schlüssel. Die App schlägt vor, du übernimmst – exportiert wird nur, was du übernommen hast.',
		suggestion: 'Vorschlag',
		source: {
			loan: 'Darlehen, Darlehenskonto aus den Einstellungen – mit der Steuerberatung klären',
			'loan-interest':
				'Zinszahlung auf ein Darlehen, gegen die aufgelaufenen Zinsen aus den Einstellungen – mit der Steuerberatung klären',
			payroll: 'nach der Art der Zahlung (Lohn, Lohnsteuer, Abgaben, Steuer)',
			transfer: 'Umbuchung',
			swap: 'Tausch, über Geldtransit',
			fee: 'Bankgebühr',
			reward:
				'Staking- oder Earn-Ertrag, Konto aus den Einstellungen – mit der Steuerberatung klären',
			'cloud-credits':
				'Kauf von Aleph-Credits, Konto aus den Einstellungen – mit der Steuerberatung klären',
			private: 'Privat (Irrläufer), nach der Rechtsform',
			travel: 'Reisekosten, nach Art und Rechtsform – mit der Steuerberatung prüfen',
			learned: 'gelernt',
			learnedFrom: 'gelernt von {vendor}',
			confirmed: 'übernommen',
			none: 'Kein Vorschlag – wähle ein Konto aus der Liste oder gib eine Nummer ein.'
		},
		account: 'Gegenkonto',
		accountPlaceholder: 'Nummer oder Name, z. B. 4930 oder Büro',
		ownNumber: 'Eigene Kontonummer, nicht im Katalog',
		notInChart: 'Nicht in deinem Kontenplan – prüfen, ob es das Konto in deiner Buchhaltung gibt',
		chartNote:
			'Vorschläge aus deinem eingelesenen Kontenplan ({count} Konten). Welches Konto richtig ist, entscheidest du mit deiner Steuerberatung.',
		taxKey: 'BU-Schlüssel',
		taxKeyPlaceholder: 'leer = ohne',
		share: {
			label: 'Privatanteil',
			account: 'auf Konto',
			none: 'Leer: die ganze Zahlung ist betrieblich.',
			parts: 'betrieblich {business}, privat {private} auf {account} – im Export zwei Buchungen',
			via: {
				learned: 'wie zuletzt bei diesem Anbieter',
				landline: 'Regel für Festnetz und Internetanschluss',
				mobile: 'Regel für Mobilfunk'
			}
		},
		taxKeyNone: 'ohne Schlüssel',
		taxKeyUnknown: 'Für diesen Schlüssel ist keine Bedeutung hinterlegt.',
		// A key the books' settings give a role (Einstellungen → DATEV).
		taxKeyRole: {
			input19: 'Vorsteuer 19 %',
			input7: 'Vorsteuer 7 %',
			output19: 'Umsatzsteuer 19 %',
			output7: 'Umsatzsteuer 7 %',
			reverseCharge: '§ 13b UStG (Reverse Charge): 19 % Vorsteuer und 19 % Umsatzsteuer'
		},
		// DATEV's standard keys (booking/tax-key-names.js).
		taxKeyName: {
			2: 'Umsatzsteuer 7 %',
			3: 'Umsatzsteuer 19 %',
			8: 'Vorsteuer 7 %',
			9: 'Vorsteuer 19 %',
			11: 'Steuerfreie innergemeinschaftliche Lieferung',
			18: 'Innergemeinschaftlicher Erwerb: 7 % Vorsteuer und 7 % Umsatzsteuer',
			19: 'Innergemeinschaftlicher Erwerb: 19 % Vorsteuer und 19 % Umsatzsteuer',
			40: 'Hebt die Steuerautomatik des Kontos auf',
			91: '§ 13b UStG (Reverse Charge): 7 % Vorsteuer und 7 % Umsatzsteuer',
			94: '§ 13b UStG (Reverse Charge): 19 % Vorsteuer und 19 % Umsatzsteuer'
		},
		taxVia: {
			vat19: 'Aus dem Beleg: USt 19 %',
			vat7: 'Aus dem Beleg: USt 7 %',
			'reverse-charge': 'Aus dem Beleg: §13b (Reverse Charge) – mit der Steuerberatung prüfen',
			'reverse-charge-income':
				'Beleg mit Reverse Charge auf einer Einnahme – kein Schlüssel, mit der Steuerberatung prüfen',
			'no-vat': 'Der Beleg weist keine Umsatzsteuer aus – kein Schlüssel',
			'other-rate': 'Der Beleg hat {rate} % – kein deutscher Satz, bitte selbst prüfen',
			mixed: 'Der Beleg hat mehrere Steuersätze – bitte selbst prüfen',
			'no-receipt': 'Ohne Beleg kein Schlüssel aus dem Beleg',
			automatic: 'Automatikkonto: die Umsatzsteuer steckt im Konto, kein BU-Schlüssel',
			learned: 'Vom Anbieter gelernt',
			confirmed: 'Übernommen',
			none: 'Ohne Umsatzsteuer'
		},
		confirm: 'Übernehmen',
		confirmChange: 'Änderung übernehmen',
		off: {
			empty: 'Trag ein Konto ein oder wähle eines aus der Liste – dann lässt es sich übernehmen.',
			invalid: 'Konto, BU-Schlüssel oder privater Anteil sind so nicht gültig – bitte prüfen.',
			unchanged:
				'Nichts geändert: Ändere Konto, BU-Schlüssel oder Anteil, dann lässt sich die Änderung übernehmen.'
		},
		confirmed: 'Übernommen: {account} · {key} · am {date}',
		keyValue: 'BU {key}',
		keyNone: 'ohne BU-Schlüssel',
		notConfirmed:
			'Noch nicht übernommen – ohne übernommenes Konto kann dieser Monat nicht exportiert werden.',
		invalidAccount: 'Ein Konto hat 4 bis 8 Ziffern.',
		invalidKey: 'Ein BU-Schlüssel hat bis zu 4 Ziffern.',
		aiLearnedAccount: 'bisher gebucht für {vendors}',
		catalogueNote:
			'Die Kontenliste ist ein Ausgangspunkt nach SKR 03 – welches Konto richtig ist, entscheidest du mit deiner Steuerberatung.',
		technical: [
			'Übernommen wird auf der Zahlung selbst: booking = { account, taxKey, confirmedAt }, versiegelt wie jeder Datensatz.',
			'Vorschläge in dieser Reihenfolge: eigene Umbuchung → 1360, Bankgebühr → 4970 (beide ohne Schlüssel), sonst das Konto, das du diesem Anbieter zuletzt gegeben hast (partners: account, taxKey – über den Anbieter des Belegs oder die Gegenpartei auf dem Kontoauszug).',
			'Der BU-Schlüssel kommt aus dem ausgelesenen Beleg: USt 19 % → 9 (Einnahme 3), 7 % → 8 (Einnahme 2), reverse_charge → 94; die Schlüssel lassen sich unter Einstellungen → Buchhaltung ändern. Nichts davon fragt ein Sprachmodell – nur „✦ Konto vorschlagen“ fragt das Sprachmodell deiner Bridge, auf deinen Klick (POST /booking/assist); geschwärzt wird, außer das Modell läuft auf deinem Rechner oder in einer bestätigten Enklave (TEE).'
		]
	},
	export: {
		title: 'Export',
		yearEnd: {
			hint: 'Mit diesem Monat endet das Geschäftsjahr: Die Ab- und Zuschreibungen der Krypto-Bestände zum {date} (Bestandsliste) kommen beim Herunterladen in den Buchungsstapel, sobald Stichtagskurse und Konten gesetzt sind. Die Konten entscheidet die Steuerberatung.',
			added: 'Dazu {count} Buchungen der Ab-/Zuschreibung zum Stichtag (Beleg {number}).',
			left: 'Ohne Ab-/Zuschreibung zum Stichtag ({number}): {why}',
			failed: 'Ohne Ab-/Zuschreibung zum Stichtag: {error}'
		},
		intro:
			'Einmal im Monat: die Buchungen als DATEV-Buchungsstapel für deine Buchhaltung und die Belege als PDF, zusammen in einer ZIP-Datei. Sie entsteht nur hier im Browser und wird auf dein Gerät geladen – nichts geht an einen Server.',
		empty: 'Noch keine Zahlungen – ohne sie gibt es nichts zu exportieren.',
		emptyLink: 'Kontoauszug hochladen oder Bank anbinden',
		month: 'Monat',
		summary:
			'{bookings} Buchungen · {lines} im Buchungsstapel · {receipts} Belege und {statements} Kontoauszüge im ZIP',
		settings:
			'Beraternummer {consultant} · Mandantennummer {client} · Wirtschaftsjahr ab {fiscal} · Sachkontenlänge {length}',
		settingsLink: 'ändern unter Einstellungen',
		withStatements: 'Kontoauszüge beilegen (je Konto mit Buchungen in diesem Monat ein PDF)',
		scope: {
			label: 'Buchungen',
			all: 'Alle Buchungen',
			crypto: 'Nur Krypto-Buchungen',
			bank: 'Ohne Krypto',
			cryptoHint:
				'Nur Wallets und Börsenkonten – für ein Buchhaltungsprogramm, das die Bankkonten selbst einliest. Eine Umbuchung zwischen Bank und Wallet oder Börse steht auf der Krypto-Seite gegen Geldtransit (SKR 03: 1360) drin; die Bankseite gegen dasselbe Geldtransitkonto buchen, dann gleicht es sich aus.',
			bankHint:
				'Nur die Bankkonten, ohne Wallets und Börsenkonten. Eine Umbuchung zwischen Bank und Wallet oder Börse steht auf der Bankseite gegen Geldtransit (SKR 03: 1360) drin; die Seite der Wallet oder Börse gegen dasselbe Geldtransitkonto buchen, dann gleicht es sich aus.'
		},
		collectFees:
			'Netzwerkgebühren, die ein Akash-Verbrauchsnachweis deckt, als eine Sammelbuchung je Wallet-Konto (die Einzelposten stehen im Nachweis)',
		withoutStatementsHint:
			'Ohne Kontoauszüge bleibt das Belegfeld bei Buchungen ohne eigenen Beleg leer – Gebühren, Umbuchungen, Erträge: Ihr Beleg wäre sonst der Kontoauszug.',
		withSuspense: 'Buchungen ohne Konto auf das Sammelkonto {account} exportieren',
		invoiceBookings:
			'Rechnung und Zahlung getrennt (Einstellungen): eine Rechnung vor ihrer Zahlung geht an ihrem Datum gegen Kreditoren {creditor} oder Debitoren {debtor} in den Stapel ihres Monats, die Zahlung an ihrem Tag.',
		withSuspenseHint:
			'Das Sammelkonto trägt keine Vorsteuer und kein Aufwandskonto: Umsatzsteuer-Voranmeldung und Gewinn stimmen erst nach dem Umbuchen, und zum Jahresende muss es leer sein. Welches Konto und wer umbucht, legt ihr mit dem Steuerberater fest.',
		unreconciled:
			'Nicht abgestimmt: {accounts}. Der Endbestand passt nicht zu den Buchungen – es fehlt eine Bewegung, oder eine Buchung wurde gelöscht. Der Kontoauszug nennt die Differenz.',
		checks: 'Vor dem Export',
		check: {
			beforeTakeovers:
				'{count} Buchungen aus der Zeit vor der Übernahme ihres Kontos sind nicht im Export: Sie gehören nicht in die Bücher der Firma.',
			fakeTokens:
				'{count} Fake-Token-Einträge (Adressvergiftung) sind nicht im Export: Bewegt wurde nichts, sie brauchen weder Konto noch Kurs.',
			tests:
				'Testbuchungen mitexportieren ({count}) – das Paket heißt dann TEST_…, zum Ausprobieren des Exports, nicht für die Buchhaltung.',
			sampleMixed:
				'In den Büchern stehen Beispieldaten neben echten Buchungen – so geht kein Export. Entferne die Beispieldaten oben.',
			sampleAll:
				'Dieser Monat besteht aus Beispieldaten. Das Paket heißt BEISPIEL_… und ist keine Buchhaltung.',
			unpriced:
				'{count} Krypto-Buchungen ohne Kurs – ohne Euro-Betrag geht nichts in den Export. Trag den Kurs an der Buchung ein.',
			rateOrigin:
				'{count} Krypto-Buchungen mit einem Kurs von Hand ohne Herkunft – der Export geht trotzdem. Trag an der Buchung nach, woher der Kurs stammt.',
			notInEuros:
				'{count} Bankbuchungen in fremder Währung ohne Euro-Wert – so geht nichts in den Export. Synchronisiere das Konto unter Integrationen → Bank noch einmal: Dann wird jede Buchung zum Kurs ihres Tages bewertet.',
			unassignedOk: 'Jede Buchung hat ein übernommenes Konto.',
			unassigned: '{count} Buchungen ohne übernommenes Konto – so lange geht kein Export.',
			suspense:
				'{count} Buchungen gehen auf das Sammelkonto {account} – sie müssen in der Buchhaltung umgebucht werden.',
			autoConfirm:
				'Konten aus Umbuchung, Bankgebühr und Reisekostenabrechnung übernehmen ({count})',
			autoConfirmHint:
				'Übernimmt 1360 für eigene Umbuchungen und Tausch, 4970 für Bankgebühren und die Konten einer Reisekostenabrechnung (nach Art und Rechtsform, mit der Steuerberatung prüfen) – dieselben Vorschläge wie in der Zahlung, mit einem Klick für alle.',
			ledgerOk: 'Jedes Bankkonto hat sein Sachkonto.',
			noLedger: 'Sachkonto fehlt für {list} – unter Einstellungen → Buchhaltung eintragen.',
			noBankAccount: '{count} Buchungen gehören zu keinem Bankkonto der Bücher.',
			missingReceiptOk: 'Jede Buchung hat einen Beleg oder einen Grund, warum keiner nötig ist.',
			invoiceEarlier:
				'{count} Zahlungen dieses Monats gehören zu Rechnungen eines früheren Monats: deren Rechnungsbuchung steht im Export jenes Monats. Ging er hinaus, bevor die Zahlung verbunden und ihr Konto übernommen war, exportiere ihn noch einmal.',
			invoicePending:
				'{count} Rechnungen dieses Monats werden später bezahlt, die Zahlung hat aber noch kein übernommenes Konto: ihre Rechnungsbuchung fehlt in diesem Stapel, bis es übernommen ist.',
			leftOut:
				'{count} Krypto-Buchungen bis zu diesem Monat ohne gültige Menge oder gültigen Wert zählen in den Beständen nicht mit: Anschaffungskosten und Ergebnisse dieses Assets sind ohne sie gerechnet. Öffne die Buchung und berichtige sie.',
			realisedHeld:
				'{count} Krypto-Abgänge mit Kursgewinn oder -verlust: ihre Buchung wartet, bis die Konten dafür einmal gespeichert sind.',
			realisedUnknown:
				'{count} Krypto-Abgänge ohne bekannte Anschaffungskosten (ein Eingang ohne Kurs, oder mehr abgegangen als gebucht war): für sie fehlt die Buchung des Kursgewinns oder -verlusts. Belege rät keine Kosten – trag den fehlenden Kurs nach oder prüfe die Buchungen.',
			transferUnknown:
				'{count} eigene Krypto-Umbuchungen ohne bekannte Anschaffungskosten (ein Eingang ohne Kurs, mehr abgegangen als gebucht war, oder eine Gegenbuchung, die in den Beständen nicht als Umbuchung zählt): sie stehen nicht im Buchungsstapel. Eine Umbuchung wird zu den Anschaffungskosten der bewegten Einheiten gebucht, nicht zum Tageswert, und Belege rät keine Kosten – trag den fehlenden Kurs nach oder prüfe die Buchungen, dann exportiere den Monat erneut.',
			transferElsewhere:
				'{count} eigene Umbuchungen, bei denen eine Seite auf ein anderes Konto als Geldtransit ({account}) bestätigt ist: Eine Krypto-Umbuchung steht dort zu den Anschaffungskosten der bewegten Einheiten, nicht zum Tageswert, und die andere Seite bleibt auf Geldtransit offen. Ist es eine Umbuchung, stell das Konto auf Geldtransit; ist es keine, heb die Verbindung der beiden Buchungen auf.',
			tradeOpen:
				'{count} Abgänge aus einem Handel, dessen Gegenseite nicht in den Büchern ist: Sie sind wie eine Umbuchung zu Anschaffungskosten ausgebucht, ein Kursgewinn oder -verlust ist nicht ermittelt. Nimm das andere Konto der Börse (Euro oder den anderen Wert) in die Bücher, dann rechnet Belege das Ergebnis.',
			loanSplitHeld:
				'{count} Darlehenszahlung(en) mit Zinsanteil, aber das Konto für aufgelaufene Zinsen ist nicht gespeichert: Die ganze Zahlung geht auf das Darlehenskonto. Speichere das Konto unter Einstellungen → Buchhaltung → Darlehen an die Firma.',
			transitAtValue:
				'{count} Krypto-Buchungen stehen auf Geldtransit ({account}), sind aber nicht als eigene Umbuchung erkannt: Sie bleiben beim Tageswert, ein Abgang mit Kursgewinn oder -verlust, ein Zugang als Anschaffung. Ist es eine Umbuchung zwischen zwei eigenen Konten, verbinde die beiden Buchungen – dann steht sie zu Anschaffungskosten.',
			openTransit:
				'{count} eigene Umbuchungen, deren Gegenseite nicht in den Büchern ist – Geldtransit ({account}) bleibt um ihren Betrag offen, bis das andere Konto gebucht ist. Importiere dessen Kontoauszug oder buche seine Seite in der Buchhaltung.',
			missingReceipt:
				'{count} Buchungen ohne Beleg und ohne „Kein Beleg nötig“ – der Export geht, prüfe sie aber.',
			unlinkedOk: 'Kein Beleg dieses Monats ist übrig.',
			unlinked:
				'{count} Belege dieses Monats sind keiner Zahlung zugeordnet – sie gehen nicht in dieses ZIP. Meist wurden sie in einem anderen Monat bezahlt (dort zuordnen) oder über ein Konto, das nicht in den Büchern ist.',
			cancelled:
				'{count} Belege dieses Monats gehören zu stornierten Rechnungen ohne Zahlung: Rechnung und Storno heben sich auf. Sie kommen ins ZIP und in die Übersicht, nicht in den Buchungsstapel.',
			cancelledPaid:
				'{count} stornierte Rechnungen dieses Monats haben eine Zahlung: Es ging Geld ein, das du vielleicht zurückzahlen musst.',
			copies:
				'{count} Belege dieses Monats sind Kopien bereits zugeordneter Belege und zählen nicht als offen – unter Belege als Duplikat aussortieren.',
			conflicts:
				'{count} Datensätze dieses Monats wurden auf zwei Geräten gleichzeitig geändert – wähle zuerst, welche Fassung gilt.',
			unverifiedOk: 'Kein Beleg wartet auf die Absenderprüfung.',
			unverified: '{count} Belege mit unbestätigtem Absender – sie kommen nicht ins ZIP.',
			more: '… und {count} weitere'
		},
		open: 'öffnen',
		record: {
			same: 'Zuletzt exportiert am {date}: {lines} Zeilen. Der Monat ist seitdem unverändert – ein neuer Export enthält dieselben Zeilen.',
			changedTitle: 'Dieser Monat hat sich seit dem Export vom {date} geändert',
			changedIntro:
				'Ein neuer Export enthielte etwas anderes als der vom {date}: {added} neu, {changed} geändert, {removed} entfallen. Belege sperrt nichts – du entscheidest, ob du neu exportierst oder es dabei belässt. Jeder Export bleibt festgehalten.',
			again:
				'Ein neuer Export ist immer der ganze Stapel. Lösche vor einem neuen Import den alten Stapel in DATEV – das geht nur, solange er nicht festgeschrieben ist; sonst steht jede Zeile doppelt da. Ist er festgeschrieben, kläre die Korrektur mit der Steuerberatung.',
			what: { added: 'Neu', removed: 'Entfallen', changed: 'Geändert' },
			field: {
				date: 'Datum',
				amountCents: 'Betrag',
				account: 'Konto',
				contra: 'Gegenkonto',
				taxKey: 'BU-Schlüssel',
				receipt: 'Belegfeld 1',
				rest: 'Buchungstext oder weitere Felder'
			},
			empty: 'leer',
			kind: {
				booking: 'Buchung',
				result: 'Kursgewinn/-verlust',
				yearEnd: 'Buchung zum Bilanzstichtag'
			},
			reason: {
				method: 'Die Bewertungsmethode wurde geändert.',
				earlier: 'Eine Buchung mit früherem Datum kam nach dem Export in die Bücher.',
				rate: 'Der Kurs der Buchung wurde geändert.',
				valuation: 'Kurse oder Bestände davor haben sich geändert.',
				loan: 'Bewegungen, Zinssatz oder Zinstage des Darlehens haben sich geändert.',
				settings: 'Eine Einstellung des Exports wurde geändert.',
				accounts: 'Die Konten wurden geändert.',
				bookingAdded: 'Die Buchung kam nach dem Export in die Bücher.',
				bookingDeleted: 'Die Buchung wurde gelöscht.',
				fakeToken: 'Die Buchung gehört zu einem Fake-Token und steht nicht mehr im Export.',
				sameSymbol:
					'Mehrere Tokens haben dieses Symbol. Jeder Token hat jetzt seine eigenen Anschaffungskosten, oder du hast Tokens zusammengeführt oder getrennt.',
				takeover:
					'Die Buchung liegt vor der Übernahme ihres Kontos und ist nicht mehr in den Büchern.',
				transferCost:
					'Eine eigene Krypto-Umbuchung wird zu den Anschaffungskosten ihrer Einheiten gebucht, nicht mehr zum Tageswert; beide Seiten tragen denselben Betrag.',
				transferSide: 'Die Buchung ist jetzt in der Zeile ihrer Gegenbuchung enthalten.',
				decimals:
					'Börse und Wallet führen dieses Asset mit unterschiedlich vielen Nachkommastellen. Frühere Versionen haben deshalb einen Teil der Buchungen nicht mitgerechnet; jetzt zählen alle, und Anschaffungskosten und Ergebnisse ändern sich.'
			},
			settings: 'Seit dem Export geänderte Einstellungen: {list}.',
			setting: {
				method: 'Bewertungsmethode',
				holdingsScope: 'Bewertung je Asset oder je Wallet',
				realised: 'Konten für Kursgewinn und -verlust',
				valuation: 'Konten für Ab- und Zuschreibung',
				fx: 'Konten für Kursdifferenzen',
				loans: 'Zinskonten, Standardzinssatz und Anfangsbestände der Darlehen',
				transit: 'Geldtransit',
				suspense: 'Sammelkonto',
				invoiceBookings: 'Rechnung und Zahlung als zwei Buchungen',
				statements: 'Kontoauszüge',
				collectFees: 'Netzwerkgebühren als eine Buchung',
				accountLength: 'Sachkontenlänge',
				fiscalYearStart: 'Beginn des Geschäftsjahres'
			},
			yearEndLater:
				'Die Buchungen zum Bilanzstichtag werden beim Herunterladen verglichen: Sie brauchen die Stichtagskurse.',
			yearEndStop:
				'Nichts heruntergeladen: Die Buchungen zum Bilanzstichtag weichen vom letzten Export ab. Sieh dir die Unterschiede an – ein weiterer Klick exportiert trotzdem.',
			noRecord:
				'Dieser Monat wurde am {date} schon exportiert. Was der Export enthielt, wurde damals noch nicht festgehalten; verglichen wird ab dem nächsten Export.',
			otherPackage:
				'Dieser Monat wurde schon exportiert, aber mit einer anderen Auswahl der Buchungen. Verglichen wird nur gleich mit gleich.',
			history: 'Exporte dieses Monats ({count})',
			historyLine: '{date} · {scope} · {lines} Zeilen · SHA-256 {digest}',
			historyOld: '{date} · {lines} Zeilen · ohne Protokoll',
			historyTests: 'mit Testbuchungen',
			historyHint:
				'SHA-256 ist die Prüfsumme der Datei EXTF_Buchungsstapel im ZIP: So lässt sich eine Datei ihrem Export zuordnen. Die Protokolle liegen versiegelt in den Büchern und werden nie ersetzt.',
			exportAgain: 'Erneut exportieren'
		},
		download: 'DATEV-Export herunterladen',
		building: 'Erstelle ZIP …',
		done: 'Heruntergeladen: {file} – {bookings} Buchungen, {receipts} Belege, {statements} Kontoauszüge.',
		loanLines:
			'Dazu {count} Zinsbuchung(en) für Darlehen an die Firma, mit dem Darlehenskonto als PDF unter „Darlehen/“.',
		loanHeld: {
			intro: 'Zinsen auf Darlehen an die Firma werden zurückgehalten:',
			'no-rate': '{name}: kein Zinssatz festgelegt',
			unpriced: '{name}: eine Buchung ohne Kurs',
			accounts: '{name}: Zinsaufwand und aufgelaufene Zinsen sind nicht als Konten gespeichert',
			toLoans: 'Zur Darlehensseite',
			toAccounts: 'Zu den Darlehenskonten'
		},
		loanHint:
			'Mit diesem Monat gehen die Zinsen des Geschäftsjahrs auf Darlehen an die Firma in den Export: {count} Buchung(en), {amount}.',
		fxLines: 'Dazu {count} Buchung(en) der Kursdifferenz von Fremdwährungskonten zum Stichtag.',
		fxSkipped: '{count} Kursdifferenz(en) ohne Buchung – Gründe auf der Seite „Bestände“.',
		fxHeld:
			'Ohne Kursdifferenz der Fremdwährungskonten: ihre Konten sind noch nicht gespeichert (Einstellungen → Buchhaltung).',
		yearEndAccounts: {
			held: 'Zurückgehalten, bis die Konten in den Einstellungen einmal gespeichert sind: {kinds}.',
			link: 'Konten in Einstellungen → Buchhaltung'
		},
		blocked: 'Erst die rot markierten Punkte erledigen.',
		failed: 'Der Export ist fehlgeschlagen: {error}',
		// Draft (#1053): notice and noticeFile for the lawyer's review before they are final.
		notice: {
			title: 'Der DATEV-Export ist noch in Entwicklung.',
			text: 'Er ist nicht für jede Konstellation geprüft und nicht von DATEV zertifiziert. Prüfe das ZIP und nach dem Import in DATEV die Buchungen selbst auf Vollständigkeit und Richtigkeit, oder lass sie von deiner Steuerberatung prüfen. Fehler bitte an {mail}.',
			ack: 'Ich prüfe den Export selbst, bevor ich ihn weitergebe.',
			needed: 'Erst bestätigen, dass du den Export selbst prüfst.'
		},
		report: {
			button: 'Fehler melden',
			hint: 'Öffnet dein Mailprogramm mit Monat, App-Version und den Anzahlen der Prüfungen – ohne Beträge, Namen oder Verwendungszwecke. Was du dazuschreibst, entscheidest du.',
			subject: 'DATEV-Export {month} – Fehler',
			body: 'Monat: {month}\nApp-Version: {app}\nBuchungen: {bookings}\nPrüfungen: {unassigned} ohne Konto, {unpriced} ohne Kurs, {missingReceipt} ohne Beleg, {unlinked} Belege übrig, {unverified} Absender unbestätigt, {suspense} auf dem Sammelkonto\n\nWas stimmt nicht?\n'
		},
		noticeFile: {
			name: 'HINWEIS.txt',
			heading: 'HINWEIS ZUM DATEV-EXPORT',
			month: 'Monat',
			exported: 'Exportiert am',
			app: 'App-Version',
			acknowledged: 'Hinweis bestätigt am',
			version: 'Hinweis-Version',
			unknown: 'unbekannt'
		},
		consumption: {
			title: 'Eigenbelege für Verbrauch',
			intro:
				'Wo ein Guthaben Leistungen bezahlt und niemand eine Rechnung schreibt – Aleph-Credits, Filecoin Pay, Akash –, braucht der Verbrauch eines Monats einen Eigenbeleg. Belege erstellt ihn zum Monatsabschluss, je Konto einen, und verknüpft ihn mit den Aufladungen des Monats.',
			statementCovers:
				'Gebühren, Erträge, Tausch, Einzahlungen und eigene Umbuchungen belegt der Kontoauszug – dafür entsteht kein Eigenbeleg.',
			open: 'Der Monat läuft noch. Eigenbelege für Verbrauch entstehen erst nach dem Monatsende, wenn Buchungen, Kurse und Verbrauch feststehen.',
			read: 'Verbrauch lesen',
			reading: 'Lese den Verbrauch …',
			readHint:
				'Fragt über die Bridge dieselben Daten ab wie die Karten unter Integrationen; noch wird nichts erstellt.',
			noBridge: 'Ohne verbundene Bridge lässt sich der Verbrauch nicht lesen.',
			willCreate: 'Zum Monatsabschluss werden {count} Eigenbelege erstellt:',
			willCreateOne: 'Zum Monatsabschluss wird 1 Eigenbeleg erstellt:',
			toRead:
				'Zu prüfen ({count}) – ob im Monat etwas verbraucht wurde, steht erst nach dem Lesen fest:',
			usage: 'Verbrauch {amount}',
			usageUnpriced: 'Verbrauch ohne Kurs',
			covers: 'belegt {count} Aufladungen',
			coversOne: 'belegt 1 Aufladung',
			noUsage: 'kein Verbrauch – kein Eigenbeleg nötig',
			incomplete: 'Verlauf unvollständig – nicht automatisch, erst auf der Karte prüfen',
			failed: 'nicht gelesen: {error}',
			notAuto: 'Nicht automatisch:',
			gap: 'Saldo weicht von den Buchungen ab ({accounts}). Erst die Wallet abgleichen.',
			reused: 'Schon erstellt, wird wiederverwendet:',
			toLink: 'verknüpft noch {count} Aufladungen',
			changed:
				'Nach {number} haben sich die Aufladungen des Monats geändert. Belege ersetzt ihn nicht von selbst – auf der Karte berichtigen oder so lassen.',
			create: '{count} Eigenbelege erstellen',
			createOne: '1 Eigenbeleg erstellen',
			link: 'Wiederverwendete verknüpfen',
			creating: 'Erstelle …',
			done: '{created} erstellt, {reused} wiederverwendet, {linked} Aufladungen verknüpft.',
			cardsLink: 'zu den Verbrauchsnachweisen der Wallets',
			check:
				'{count} Eigenbelege für Verbrauch sind noch nicht erstellt – der Export geht, sie fehlen dann im ZIP.',
			chain: { aleph: 'Aleph Cloud', 'filecoin-pay': 'Filecoin Pay', akash: 'Akash' },
			hint: {
				needed: 'Eigenbeleg nötig – wird zum Monatsabschluss erstellt',
				neededText:
					'Diese Aufladung bezahlt Verbrauch, für den niemand eine Rechnung schreibt ({chain}). Beim Export des Monats entsteht der Eigenbeleg für den Verbrauch des Kontos und wird mit ihr verknüpft.',
				open: 'Der Monat läuft noch; der Eigenbeleg entsteht nach dem Monatsende.',
				gap: 'Der Saldo der Wallet weicht von den Buchungen ab – erst abgleichen, dann entsteht er.',
				createNow: 'Jetzt erstellen',
				creating: 'Erstelle …',
				noUsage: 'In diesem Monat wurde nichts verbraucht – kein Eigenbeleg nötig.',
				made: 'Eigenbeleg {number} erstellt und verknüpft.',
				noBridge: 'Zum Erstellen braucht es die verbundene Bridge.'
			}
		},
		openItems: {
			title: 'Offene Posten',
			intro:
				'Rechnungen ohne Zahlung und Zahlungen ohne ihre Rechnung, am gewählten Tag und nach Monaten. Eine Rechnung zählt ab ihrem Datum, bis eine Zahlung bis zu diesem Tag mit ihr verbunden ist. Ein Avis ist keine Rechnung. Hier wird nichts gebucht.',
			asOf: 'Stand am',
			none: 'Am {day} ist nichts offen.',
			summary:
				'{invoices} Rechnungen ohne Zahlung (wir schulden {payable}, Kunden schulden uns {receivable}) · {payments} Zahlungen ohne Rechnung',
			monthLine: '{invoices} Rechnungen ohne Zahlung, {payments} Zahlungen ohne Rechnung',
			payable: 'Verbindlichkeit',
			receivable: 'Forderung (eigene Rechnung)',
			noInvoice: 'keine Rechnung zugeordnet',
			adviceOnly: 'nur ein Avis zugeordnet, nicht die Rechnung',
			invoiceLater: 'Rechnung erst vom {day}'
		},
		crypto: {
			title: 'Kryptobewegungen',
			intro:
				'Alle Buchungen deiner Wallets und Börsenkonten in einem offenen Format (crypto-ledger, MIT-Lizenz), das andere Programme lesen und schreiben können – mit Menge, Euro-Wert, Kursquelle und Transaktions-Hash. Herunterladen und Einlesen geschehen hier im Browser.',
			year: 'Jahr',
			allYears: 'alle Jahre',
			json: 'Als JSON herunterladen',
			csv: 'Als CSV herunterladen',
			import: 'crypto-ledger-Datei einlesen (JSON)',
			importing: 'Lese ein …',
			imported:
				'Eingelesen: Neu {new} · Aktualisiert {updated} · Übersprungen {skipped} auf {accounts} Konten.',
			unpriced:
				'{count} ohne Kurs – der Euro-Betrag bleibt offen, bis du ihn an der Buchung einträgst.',
			left: 'Nicht eingelesen, weil Belege es noch nicht liest: {list}.',
			leftItem: '{account} ({count} Bewegungen)',
			done: 'Heruntergeladen: {file} – {movements} Bewegungen auf {accounts} Konten.',
			technical: [
				'Format crypto-ledger Version 1, beschrieben als JSON Schema in schema/crypto-ledger.v1.schema.json (MIT): Konten als CAIP-10 (Wallet) oder ccxt-Börsen-ID, Chains als CAIP-2, Assets als CAIP-19, wo das eindeutig ist.',
				'Je Buchung eine Bewegung: Menge als Dezimaltext mit Vorzeichen, Gebühren als eigene Bewegung, Euro-Wert mit Kurs, Quelle und Zeitpunkt wie gebucht; ohne Kurs steht dort null. Gelöschte Buchungen fehlen.',
				'Die CSV hat dieselben Felder, eine Zeile je Bewegung, Komma als Trenner, Punkt als Dezimalzeichen, UTF-8, CRLF; Text, den eine Tabelle als Formel läse, beginnt mit einem Apostroph.'
			]
		},
		overview: {
			realised:
				'Realisiertes Ergebnis des Abgangs vom {date}: Wert {value} abzüglich Anschaffungskosten {cost} nach {method}',
			noReceipt: 'ohne Beleg',
			noFile: 'Beleg {number} ohne Datei (E-Mail-Text)',
			cancelledOrigin: 'storniert, ohne Zahlung',
			cancelled: {
				invoice:
					'nicht im Buchungsstapel: Rechnung {number}, storniert durch {other} vom {date}, hebt sich auf',
				storno:
					'nicht im Buchungsstapel: {number}, Storno zu Rechnung {other} vom {date}, hebt sich auf'
			},
			cancelledCurrency: 'Betrag in {currency}',
			cancelledSetAside: 'der andere Beleg ist aussortiert und in keinem Paket',
			mailPdf: 'Beleg {number}: aus dem E-Mail-Text erzeugtes PDF (die E-Mail hatte keinen Anhang)',
			zugferd: 'Beleg {number}: E-Rechnung (ZUGFeRD/Factur-X) – das eingebettete XML liegt daneben',
			xrechnung: 'Beleg {number}: E-Rechnung (XRechnung) – das XML-Original liegt neben dem PDF',
			mailPdfEml:
				'Beleg {number}: aus der E-Mail erzeugtes PDF (sie hatte keinen Anhang); die E-Mail selbst, wie sie ankam, als .eml daneben',
			transferLine: 'Umbuchung, Gegenbuchung am {date} ist in dieser Zeile enthalten',
			transferScoped:
				'Umbuchung über Geldtransit: die Gegenbuchung am {date} ({bank}) ist nicht in diesem Paket (es enthält nur {scope}) – dort gegen das Geldtransitkonto {transit} buchen',
			scope: { crypto: 'Krypto-Buchungen', bank: 'Buchungen ohne Krypto' },
			invoiceLine: 'Rechnung vom {date} gegen {account}, bezahlt am {paid}',
			paymentLine: 'Zahlung der Rechnung vom {date} über {account}',
			collected:
				'Sammelbuchung: {count} Netzwerkgebühren vom {from} bis {until}, einzeln im Nachweis',
			transferSide: 'nicht im Buchungsstapel: enthalten in der Gegenbuchung vom {date} ({bank})',
			atCost: 'eigene Umbuchung zu Anschaffungskosten nach {method}, nicht zum Tageswert ({value})',
			transferUnknown: 'nicht im Buchungsstapel: Anschaffungskosten der Umbuchung nicht bekannt',
			transferElsewhere:
				'als eigene Umbuchung erkannt, auf Konto {account} statt Geldtransit bestätigt: zu Anschaffungskosten gegen dieses Konto',
			partnerElsewhere:
				'Gegenbuchung ist auf ein anderes Konto als Geldtransit bestätigt: Geldtransit bleibt offen',
			tradeOpen:
				'Handel, Gegenseite nicht in den Büchern: zu Anschaffungskosten ausgebucht, kein Ergebnis ermittelt',
			transitAtValue: 'auf Geldtransit, aber nicht als eigene Umbuchung erkannt: zum Tageswert',
			suspense: 'auf Sammelkonto, umbuchen',
			vatPair: 'Gebühr {fee} und USt {tax} vom {date} als eine Buchung',
			loanPart: { principal: 'Tilgung', interest: 'Zinsanteil' },
			share: {
				business: 'betrieblicher Anteil {percent} % der Zahlung',
				private: 'Privatanteil {percent} % der Zahlung, ohne Vorsteuer'
			}
		},
		technical: [
			'Buchungsstapel im DATEV-Format EXTF, Version 700, Kategorie 21, Formatversion 13: Kopfzeile mit 31 Feldern, Spaltenüberschriften, eine Zeile je Buchung mit 125 Feldern; Trennzeichen „;“, Zeilenende CRLF, Zeichensatz Windows-1252 (ANSI).',
			'Konto = Sachkonto des Bankkontos, Gegenkonto = das übernommene Konto, S = Geld kam herein, H = Geld ging hinaus (aus Sicht des Bankkontos); Belegdatum TTMM = Buchungstag, Belegfeld 1 = Belegnummer JJJJ-MM-NNN, Buchungstext = Anbieter oder Gegenpartei (höchstens 60 Zeichen).',
			'Eine eigene Umbuchung, deren Gegenbuchung in den Büchern steht, kommt einmal hinein: vom Bankkonto mit dem kleineren Sachkonto gegen das Sachkonto des anderen.',
			'Die ZIP-Datei entsteht mit fflate im Browser; die Belege werden dafür aus dem versiegelten Speicher geöffnet. Die vergebenen Belegnummern bleiben am Beleg (exportNumber), ein zweiter Export vergibt dieselben.'
		]
	},
	// CopyButton.svelte (issue #114): addresses, hashes and IBANs.
	// Help in context (issue #200, step 4).
	help: {
		copyCommand: 'Befehl kopieren',
		wayOut: {
			unreachable: 'Starte die Bridge im Terminal:',
			'unknown-device': 'Die Kopplung ist auf der Bridge nicht mehr bekannt.',
			hosted: 'Die gehostete Bridge starten oder entsperren:',
			origin: 'Einmal im Terminal, dann die Bridge neu starten (Ctrl+C, pnpm bridge):',
			mail: 'Richte das Postfach einmal im Terminal ein, dann die Bridge neu starten:',
			llm: 'Richte das Sprachmodell einmal im Terminal ein, dann die Bridge neu starten:',
			hibiscus: 'Richte Hibiscus einmal im Terminal ein, dann die Bridge neu starten:',
			kraken: 'Richte Kraken einmal im Terminal ein, dann die Bridge neu starten:'
		},
		wayOutLink: {
			unreachable: 'Zur Bridge',
			'unknown-device': 'Neu koppeln',
			hosted: 'Zur Bridge',
			origin: 'Zur Bridge',
			llm: 'Zur KI-Einrichtung'
		}
	},
	copy: {
		copied: 'Kopiert',
		selected: 'Markiert – mit Strg+C bzw. ⌘C kopieren',
		failed: 'Kopieren nicht möglich',
		clickToCopy: 'Klicken zum Kopieren',
		address: 'Adresse kopieren',
		hash: 'Tx-Hash kopieren',
		iban: 'IBAN kopieren',
		ref: 'Referenz kopieren'
	},
	monthPicker: { month: '{label}: Monat', year: '{label}: Jahr' },
	reisen: {
		tripBack: 'davon zu erstatten {amount}',
		title: 'Reisen',
		untitled: 'Reise ohne Ziel',
		what: 'Reisen mit ihren Belegen, Verpflegungspauschalen und Kilometern, dazu Bewirtungen – pro Monat.',
		adviser:
			'Die Sätze sind die gesetzlichen deutschen. Lass sie vor der ersten echten Abrechnung von deiner Steuerberatung bestätigen.',
		month: 'Monat',
		who: 'Person',
		new: 'Neue Reise',
		questions: {
			title: 'Offene Punkte bei Reisen: {count}',
			receiptWithoutTrip: 'Reisebeleg ohne Reise: {what}',
			hospitalityIncomplete: 'Bewirtung ohne {missing}: {what}',
			tripWithoutTimes: 'Reise ohne {lacks} – keine Pauschale berechenbar: {what}',
			statementNotPaidOut: 'Abrechnung {number} ist nicht ausgezahlt: {amount} offen',
			tripIncomplete: 'Reise ohne {lacks}: {what}',
			lack: {
				start: 'Abfahrt',
				end: 'Rückkehr',
				times: 'stimmige Zeiten',
				noDestination: 'Ziel',
				noReason: 'geschäftlichen Anlass',
				dayTripTooLong: 'passende Übernachtung',
				mileage: 'vollständige Kilometer',
				night: 'Unterkunft für jede Nacht',
				gap: 'lückenlose Fahrten',
				endsAbroad: 'geklärtes Ende im Ausland',
				outside: 'Fahrten innerhalb der Reisezeit'
			}
		},
		proposals: {
			title: 'Von den Belegen vorgeschlagen: {count}',
			what: 'Tickets, Hotelrechnungen, Konferenz- und Veranstaltungstickets und die Belege ihrer Tage, nach Datum und Strecke gebündelt – nach Regeln, nicht per KI. Du sagst, was es war: Geschäftsreise, geschäftlich ohne Reise, oder privat – dann werden die Belege als privat aussortiert und eine Zahlung vom Geschäftskonto als private markiert. Alles lässt sich zurücknehmen.',
			event: 'Veranstaltung in {place}, {from}',
			new: 'Reise nach {destination}, {from} – {to}',
			addTo: 'Zur Reise {trip}',
			route: 'Grenzübertritte aus den Fahrkarten: {route}',
			countryHint:
				'{receipt}: aus {country} am {date}, aber keine Fahrkarte führt dorthin. Mit dem Auto oder zu Fuß über die Grenze? Den Übertritt mit Uhrzeit trägst du an der Reise ein.',
			make: 'Als Reise anlegen',
			add: 'Zur Reise hinzufügen',
			dismiss: 'Geschäftlich, keine Reise',
			private: 'Privat',
			privateNote: 'Privat: Reise oder Veranstaltung {destination}, {from}',
			elsewhere: 'Weitere Vorschläge in anderen Monaten: {count}.',
			show: 'Zeigen'
		},
		appointments: {
			title: 'Termine aus Einladungen: {count}',
			what: 'Einladungen mit Kalendereintrag an die Buchhaltungsadresse, mit einem Ort und noch auf keiner Reise. Behalten werden nur Titel, Ort und Zeiten.',
			make: 'Reise dazu anlegen',
			dismiss: 'Keine Reise'
		},
		statement: {
			title: 'Abrechnung {month}',
			correctionTitle: 'Korrektur von {number}',
			what: 'Eine Abrechnung pro Monat: die Reisen mit ihren Belegen, Pauschalen und Kilometern, dazu die Bewirtungen. Sie wird ein nummeriertes PDF und als Beleg für die Auszahlung abgelegt.',
			traveller: 'Reisende(r) (auf dem PDF)',
			private: 'Privat bezahlte Belege',
			tip: 'Trinkgeld, privat bezahlt',
			advance: 'Bereits als Vorschuss gezahlt',
			toPayOut: 'Noch auszuzahlen',
			owedBack: 'Von der Person zurückzuzahlen',
			outlay: 'Als Auslage gebucht – über das Auslagenkonto erstattet, nicht hier',
			company: 'Von der Firma bezahlte Belege (nicht erstattet)',
			noName: 'Das PDF braucht den Namen der/des Reisenden.',
			make: 'Abrechnung erstellen',
			makeHint:
				'Eine erstellte Abrechnung wird nicht mehr geändert: Eine Korrektur ist eine neue, die auf sie verweist.',
			made: '{number}, erstellt am {date}',
			replaced: '{number}, erstellt am {date} – ersetzt',
			booked: '{count} Buchungen auf {account}.',
			toConfirm: 'Konten übernehmen: {count} offen',
			paidOut: 'Ausgezahlt.',
			partlyPaid: 'Ausgezahlt {paid}, offen {open}.',
			overPaid: 'Mehr ausgezahlt als abgerechnet: {amount}.',
			notPaid:
				'Noch nicht ausgezahlt: {amount}. Die Überweisung ordnest du in der Zahlung zu („Zahlt Reisekosten aus …“).',
			closedHint: 'Das PDF ist jetzt ein Beleg und wartet auf seine Auszahlung.',
			correct: 'Korrektur erstellen',
			check: {
				tripWithoutTimes: 'Reise ohne Zeiten: {what}',
				dayTripTooLong:
					'Reise ohne Übernachtung über mehr als eine Mitternacht – Zeiten oder Übernachtung prüfen: {what}',
				tripWithoutDestination: 'Reise ohne Ziel: {what}',
				tripWithoutReason: 'Reise ohne geschäftlichen Anlass: {what}',
				hospitalityIncomplete: 'Bewirtung mit Lücken: {what}',
				receiptWithoutAmount: 'Privat bezahlter Beleg ohne Betrag: {what}',
				nothing: 'In diesem Monat gibt es nichts abzurechnen.',
				noRateAbroad: 'Auslandstag ohne Satz, ohne Betrag abgerechnet: {what}',
				advanceExceeds:
					'Der Vorschuss ist höher als die Kosten: Der Rest ist von der Person zurückzuzahlen.',
				lodgingNoRate: 'Nacht ohne Satz, ohne Übernachtungspauschale: {what}',
				lodgingWithHotel:
					'Übernachtungspauschale und Hotelbeleg an derselben Reise – keine Nacht doppelt: {what}',
				travellerWithoutAccount:
					'Für diese Person fehlt das Gegenkonto – unter Einstellungen → Reisende eintragen.',
				rateNotListed:
					'Land nicht in der Übersicht des BMF, Satz für Luxemburg angesetzt – mit Steuerberatung klären: {what}',
				rateTerritory:
					'Übersee- oder Außengebiet, Satz des Mutterlands angesetzt – mit Steuerberatung klären: {what}',
				foreignWithoutRate: 'Beleg in fremder Währung ohne Kurs – am Beleg eintragen: {what}',
				familyCar: 'Fahrzeug eines Familienangehörigen, mit Steuerberatung klären: {what}',
				foreignCurrency: 'Beleg in fremder Währung, in Euro umgerechnet: {what}'
			}
		},
		trips: 'Reisen',
		receipts: 'Belege: {count}',
		none: 'In diesem Monat beginnt keine Reise.',
		untimed: 'Reisen ohne Zeiten',
		hospitality: 'Bewirtungen in diesem Monat',
		deductible: 'abziehbar {amount}',
		totals: 'Dieser Monat',
		allowances: 'Verpflegungspauschalen',
		mileage: 'Kilometer',
		hospitalityDeductible: 'Bewirtung, abziehbarer Teil',
		homeLine: 'Diesen Monat: {trips} Reisen · offene Punkte: {open} · Vorschläge: {proposals}',
		questionsElsewhere: 'Auch bei den Reisen gibt es offene Punkte: {count}'
	},
	reise: {
		split: {
			title: 'Teilen oder zusammenführen',
			hint: 'Zwischen {end} und {start} warst du nach den Fahrkarten zu Hause: In zwei Reisen teilen?',
			end: 'Erste Reise endet',
			start: 'Zweite Reise beginnt',
			do: 'In zwei Reisen teilen',
			what: 'Belege, Grenzübertritte, Mahlzeiten, Nächte und Kilometer gehen nach ihrer Zeit mit: vor dem Beginn der zweiten zur ersten, ab dann zur zweiten. Die Tage dazwischen gehören zu keiner.',
			done: 'Geteilt.',
			open: 'Zur zweiten Reise',
			joinWith: 'Zusammenführen mit',
			join: 'Zu einer Reise zusammenführen',
			joinWhat:
				'Eine Reise vom früheren Beginn bis zum späteren Ende, mit allen Belegen, Grenzübertritten, Mahlzeiten, Nächten und Kilometern beider. Die andere wird gelöscht. Angeboten werden Reisen derselben Person, höchstens eine Woche entfernt.',
			joinConfirm:
				'Diese Reise mit „{trip}“ zusammenführen? Die andere Reise wird gelöscht, ihre Belege kommen hierher.',
			saveFirst: 'Erst speichern: Geteilt und zusammengeführt wird die gespeicherte Reise.',
			locked:
				'Diese Reise steht in der Abrechnung {number}: Sie wird nicht mehr geteilt oder zusammengeführt.'
		},
		mail: {
			search: 'Im Postfach suchen',
			searching: 'Suche …',
			hint: 'Sucht im ganzen Postfach vom {from} bis {to} nach Mails mit einem von: {words}. Nur die Treffer werden gelesen; übernommen wird erst auf deinen Klick.',
			noBridge: 'Für die Suche im Postfach eine Bridge mit E-Mail verbinden (Einstellungen).',
			none: 'Nichts gefunden. Vielleicht kam der Beleg auf Papier, oder mit anderen Worten.',
			found: 'passt: {what}',
			take: 'Als Beleg übernehmen',
			taken: '{count} Beleg(e) übernommen und dieser Reise zugeordnet.',
			elsewhere: '{count} Beleg(e) davon stehen schon bei einer anderen Reise und bleiben dort.',
			unread:
				'Noch nicht ausgelesen: Der Absender wartet auf deine Bestätigung unter Belege, oder es ist ein Bild.',
			nothing: 'Aus dieser Mail ließ sich kein Beleg übernehmen.',
			here: 'bei dieser Reise',
			inBooks: 'schon in Belege'
		},
		review: {
			title: 'Reise prüfen',
			run: 'Reise prüfen',
			running: 'Prüft …',
			hint: 'Gibt die Reise deinem Sprachmodell: Fahrten, Nächte, Grenzübertritte, die ausgelesenen Felder der Belege (Art, Anbieter, Tag, Ort) und die Rückfragen – ohne Beträge, Nummern, Grund und Notiz. Nur Hinweise; geändert, zugeordnet oder gebucht wird nichts.',
			hintLocal:
				'Gibt die Reise deinem Sprachmodell auf diesem Rechner: Fahrten, Nächte, Grenzübertritte, die ausgelesenen Felder der Belege (Art, Anbieter, Tag, Ort) und die Rückfragen – ungeschwärzt, weil nichts den Rechner verlässt; ohne Beträge, Nummern, Grund und Notiz. Nur Hinweise; geändert, zugeordnet oder gebucht wird nichts.',
			hintEnclave:
				'Gibt die Reise deinem Sprachmodell in der attestierten Enklave: Fahrten, Nächte, Grenzübertritte, die ausgelesenen Felder der Belege (Art, Anbieter, Tag, Ort) und die Rückfragen – ungeschwärzt, lesen kann es nur die geprüfte Enklave; ohne Beträge, Nummern, Grund und Notiz. Nur Hinweise; geändert, zugeordnet oder gebucht wird nichts.',
			notes: 'Hinweise der KI',
			none: 'Die KI hat nichts gefunden, das nicht passt.',
			about: 'betrifft: {list}',
			dismiss: 'Ausblenden'
		},
		checks: {
			title: 'Rückfragen zur Reise',
			hint: 'Was nach den Belegen nicht zusammenpasst – nach Regeln, nicht per KI. Nichts wird von selbst geändert; „Passt so“ fragt nicht mehr und gilt nach dem Speichern.',
			night:
				'Nacht vom {date} ohne Unterkunft: Fehlt ein Beleg, oder war es eine Nacht im Zug oder Flugzeug?',
			gap: 'Zwischen {to} (an {at}) und {from} (ab {dep}) fehlt eine Fahrt – mit dem Auto, zu Fuß, oder ein Ticket fehlt?',
			endsAbroad:
				'Die letzte Fahrt endet in {place} ({at}). Wo endet die Geschäftsreise? Was danach kommt, ist privat.',
			before: 'Die Fahrt von {vendor} am {at} liegt vor der Abfahrt der Reise.',
			after: 'Die Fahrt von {vendor} am {at} liegt nach der Rückkehr der Reise.',
			endHere: 'Reise endet dort',
			ok: 'Passt so'
		},
		outlayHint:
			'Als Auslage gebuchte Belege schuldet die Firma dir auf dem Konto „Auslagen Geschäftsführung“: Eine Überweisung an dich wird dort als Erstattung zugeordnet. Soll ein Beleg mit dieser Reise erstattet werden, mach am Beleg die Auslage rückgängig („Auslage rückgängig machen“) – dann steht er unter „Zu erstatten“.',
		paidOutlay: 'als Auslage gebucht',
		ratesWanted: 'Belege in fremder Währung ohne Kurs: {count}',
		ratesFetch: 'Kurse holen',
		ratesFetching: 'Hole Kurse …',
		ratesNoBridge:
			'Keine Bridge gekoppelt: Unter Integrationen koppeln, oder den Kurs am Beleg von Hand eintragen.',
		rateOffer: '{original} → {amount} (1 EUR = {rate} {currency}, {source}, {day})',
		rateNone:
			'kein Kurs für {currency} am {day} – am Beleg von Hand eintragen, etwa vom Kontoauszug.',
		ratesTake: 'Übernehmen ({count})',
		ratesCancel: 'Verwerfen',
		headFromTickets: 'Aus den Fahrkarten: {what}',
		headDestination: 'Ziel {place}',
		headStart: 'Abfahrt {at}',
		headEnd: 'Rückkehr {at}',
		headStartEarlier: 'Abfahrt {at} statt {was}',
		headEndLater: 'Rückkehr {at} statt {was}',
		paidWith: 'von der Firma (Zahlung vom {date})',
		reread: 'Belege der Reise neu auslesen ({count})',
		rereading: 'Lese aus … {done}/{count}',
		rereadResult: {
			done: 'Neu ausgelesen. Nicht lesbar: {failed}. Grenzübertritte aus den Fahrkarten stehen unter Ausland.',
			noBridge: 'Keine Bridge gekoppelt: Unter Integrationen koppeln, dann noch einmal.',
			busy: 'Es läuft schon ein Auslesen. Wenn es fertig ist, noch einmal.'
		},
		title: 'Reise',
		back: '← Alle Reisen',
		missing: 'Diese Reise gibt es nicht (mehr).',
		head: 'Reise',
		destination: 'Ziel',
		reason: 'Geschäftlicher Anlass',
		start: 'Abfahrt',
		end: 'Rückkehr',
		place: 'Tätigkeitsstätte',
		placeHint: 'Kunde oder Baustelle: für die Dreimonatsregel.',
		overnight: 'Übernachtung',
		overnightAuto: 'Wenn über mehrere Tage',
		overnightYes: 'Ja',
		overnightNo: 'Nein, Rückkehr nach Mitternacht',
		note: 'Notiz',
		abroad: 'Ausland',
		abroadHint:
			'Jeder Grenzübertritt mit Uhrzeit und Ländercode (AT, FR …). Die Sätze kommen aus dem BMF-Schreiben des Jahres (ab 2025); hat eine Stadt eigene Sätze, wähle sie aus.',
		stopAt: 'Ab',
		stopCountry: 'Land',
		stopCity: 'Ort',
		stopCityRest: 'übriges Land',
		stopUnknownCountry: 'unbekannter Ländercode',
		remove: 'Entfernen',
		addStop: 'Grenzübertritt hinzufügen',
		routeFromTickets: 'Aus den Fahrkarten: {route}',
		routeTake: 'Übernehmen',
		countryHint:
			'{receipt} ist aus {country} vom {date}, aber laut den Grenzübertritten warst du da nicht dort. Mit dem Auto oder zu Fuß über die Grenze? Trag den Übertritt mit Uhrzeit ein.',
		meals: 'Gestellte Mahlzeiten',
		nights: 'Übernachtungen ohne Hotelrechnung',
		nightsHint:
			'Nur für Angestellte: Für eine Nacht ohne Rechnung darf die Firma die Pauschale erstatten (Inland 20 €, im Ausland der Satz des BMF-Schreibens). Kreuz nur Nächte an, für die es keinen Hotelbeleg gibt.',
		night: 'Nacht ab {date}',
		lodging: 'Übernachtungspauschalen',
		appointments: 'Termine an diesen Tagen, aus Einladungen',
		appointmentTake: 'Als Anlass übernehmen',
		breakfastProposal: 'Die Hotelrechnung enthält Frühstück am: {days}.',
		breakfastTake: 'Übernehmen',
		mealsHint:
			'Ein Frühstück in der Hotelrechnung oder ein von anderen bezahltes Essen kürzt die Pauschale des Tages.',
		day: 'Tag',
		meal: { breakfast: 'Frühstück', lunch: 'Mittagessen', dinner: 'Abendessen' },
		mileage: 'Kilometer',
		mileageHint: 'Die Strecke ist der Beleg: Datum, von, nach, Anlass und km.',
		line: 'Fahrt',
		lineDate: 'Datum',
		lineFrom: 'Von',
		lineTo: 'Nach',
		lineReason: 'Anlass',
		lineKm: 'km (einfach)',
		lineVehicle: 'Wessen Fahrzeug',
		vehicle: {
			own: 'Mein eigenes',
			family: 'Eines Familienangehörigen',
			rental: 'Mietwagen',
			company: 'Firmenwagen'
		},
		lineType: 'Art',
		vehicleType: { car: 'PKW', motorcycle: 'Motorrad oder Moped', bicycle: 'Fahrrad' },
		lineRoundTrip: 'Hin und zurück',
		lineOwner: 'Halter',
		lineOwnerPlaceholder: 'z. B. Ehepartner, Elternteil',
		lineCostBearer: 'Wer trägt die laufenden Kosten',
		refused: {
			rental: 'Keine Kilometer beim Mietwagen: Miete und Tanken sind Belege.',
			company: 'Keine Kilometer beim Firmenwagen: Die Firma trägt seine Kosten schon.',
			noFlatRate: 'Keine Pauschale für dieses Fahrzeug: die tatsächlichen Kosten, mit Belegen.',
			noKm: 'Noch keine km.'
		},
		lineResult: '{km} km × {rate} = {amount}',
		familyCarFlag:
			'Fremdes Fahrzeug – mit Steuerberatung klären, ob die Pauschale erstattet werden darf.',
		addLine: 'Fahrt hinzufügen',
		save: 'Speichern',
		saved: 'Gespeichert.',
		problems: {
			noTraveller: 'Kein Reisender.',
			noDestination: 'Noch kein Ziel.',
			noReason: 'Noch kein geschäftlicher Anlass.',
			noTimes: 'Noch keine Zeiten: keine Pauschale berechenbar.',
			endBeforeStart: 'Rückkehr vor der Abfahrt.',
			dayTripTooLong:
				'Ohne Übernachtung, aber über mehr als eine Mitternacht: keine Pauschale berechenbar. Zeiten oder Übernachtung prüfen.',
			mileage: {
				noKm: 'Eine Fahrt ohne km.',
				noDate: 'Eine Fahrt ohne Datum.',
				noReason: 'Eine Fahrt ohne Anlass.'
			}
		},
		allowance: 'Verpflegungspauschale',
		dayKind: { full: 'ganzer Tag', partial: 'An-/Abreise oder > 8 Std.', none: 'keine' },
		dayReason: {
			under8h: 'höchstens 8 Stunden',
			countedOnOtherDay: 'am anderen Tag gezählt',
			noRate: 'kein Satz für diesen Tag',
			threeMonthRule: 'Dreimonatsregel'
		},
		cut: 'gestellte Mahlzeiten −{amount}',
		noRateAbroad:
			'Auslandstage ohne Betrag: Für diese Tage gibt es in Belege kein BMF-Schreiben (Sätze ab 2025).',
		receipts: 'Belege dieser Reise',
		noReceipts: 'Noch kein Beleg. Am Beleg ordnet „Zu einer Reise …“ ihn zu.',
		sum: 'Was die Reise ergibt',
		paidPrivately: 'Privat bezahlte Belege',
		paidByCompany: 'Von der Firma bezahlte Belege',
		toPayBack: 'Zu erstatten',
		toYou: 'An dich insgesamt – mit den Auslagen',
		noRate: 'Kurs fehlt',
		ratesMissing:
			'Belege in fremder Währung ohne Kurs: {count} – nicht mitgezählt. Am Beleg einen Kurs eintragen.',
		total: 'Gesamtkosten der Reise',
		sumHint:
			'Zu erstatten sind Pauschalen, Kilometer und privat bezahlte Belege mit Trinkgeld. Die Gesamtkosten zählen dazu die als Auslage gebuchten und die von der Firma bezahlten Belege. „An dich insgesamt“ ist „Zu erstatten“ und die Auslagen zusammen: was du aus Abrechnung und Auslagenkonto zurückbekommst.',
		delete: 'Diese Reise löschen',
		deleteConfirm: 'Diese Reise löschen? Ihre Belege bleiben und sind ihr nicht mehr zugeordnet.'
	},
	// Krypto-Bestände zum Stichtag (#1193, routes/bestaende): prepared from the books, the tax adviser decides.
	tagessalden: {
		title: 'Tagessalden',
		back: 'Zu den Zahlungen',
		intro:
			'Jedes Wallet und Börsenkonto mit seinem Saldo am Ende eines Tages, aus den Buchungen, in Euro zum Tageskurs – abgeglichen mit den Salden, die die Quellen gemeldet haben. Ein Tag vor der ersten Buchung eines Kontos hat keinen Saldo: Gab es das Konto da nachweislich noch nicht, fehlt nichts; sonst kann Historie fehlen.',
		date: 'Datum',
		dayEnd: 'Tagesende: {local} ({zone}) = {utc}',
		zoneNote: 'Die Zeitzone ist die des Bilanzstichtags (Krypto-Bestände → Einstellungen).',
		total: 'Summe',
		totalIncomplete: 'Summe (ohne die Konten ohne Kurs)',
		empty: 'Kein Krypto-Konto hat an diesem Tag einen Saldo.',
		csv: 'CSV dieses Tages',
		col: {
			account: 'Konto',
			balance: 'Saldo',
			change: 'Veränderung am Tag',
			rate: 'Kurs EUR',
			value: 'Wert EUR',
			check: 'Abgleich',
			date: 'Tag',
			bookings: 'Buchungen'
		},
		check: {
			ok: 'stimmt mit {source}',
			off: 'weicht um {difference} von {source} ab',
			none: '—'
		},
		carried: 'Kurs einer früheren Buchung',
		rates: {
			loading: 'Kurse werden abgefragt … {done} von {count}',
			paused: 'Das Netzwerk ist pausiert: Werte nur, wo die Bücher den Tageskurs haben.',
			'no-bridge': 'Keine Bridge verbunden: Werte nur, wo die Bücher den Tageskurs haben.'
		},
		without: {
			summary: '{count} Konten haben am {date} keinen Saldo',
			summaryOne: '1 Konto hat am {date} keinen Saldo',
			'before-first':
				'noch kein Saldo – erste Buchung am {first}; seit wann es das Konto gibt, ist nicht belegt',
			'no-bookings': 'gar keine Buchung',
			'history-missing':
				'Historie fehlt: Das Konto gibt es seit {start} ({source}), die erste Buchung ist vom {first}',
			'history-missing-none':
				'Historie fehlt: Das Konto gibt es seit {start} ({source}), es hat aber keine Buchung',
			'no-rate': 'kein Kurs für diesen Tag – kein Wert in Euro'
		},
		notYet: {
			summary: '{count} Konten gab es am {date} noch nicht',
			summaryOne: '1 Konto gab es am {date} noch nicht',
			item: 'seit {start} ({source})'
		},
		startSources: {
			takeover: 'Übernahme',
			chain: 'erste Transaktion auf der Chain',
			ledger: 'erster Eintrag im Ledger der Börse',
			manual: 'eigene Angabe'
		},
		start: {
			open: 'Beginn angeben',
			change: 'Angabe ändern',
			title: 'Seit wann gibt es {account}?',
			intro:
				'Für ein Konto, dessen Beginn keine Quelle belegen kann (ein aus einer Datei importiertes Wallet, eine Chain, die nicht alles zeigt): der Tag, seit dem es das Konto gibt, mit Begründung. Vor diesem Tag fehlt dann nichts. Was eine Chain oder ein Börsen-Ledger belegt, geht vor.',
			date: 'Gibt es seit',
			reason: 'Begründung',
			save: 'Merken',
			remove: 'Angabe entfernen',
			cancel: 'Abbrechen'
		},
		account: {
			title: '{account} Tag für Tag',
			open: 'Tag für Tag',
			close: 'Schließen',
			month: 'Monat',
			csv: 'CSV dieses Monats',
			before: 'vor der ersten Buchung',
			first: 'Erste Buchung: {first}'
		},
		manual: {
			title: 'Saldo von Hand',
			intro:
				'Für eine Quelle, die sich nicht lesen lässt: der Saldo am Ende eines Tages, mit Begründung. Er wird wie ein gemeldeter Saldo mit den Buchungen abgeglichen.',
			date: 'Tag',
			balance: 'Saldo ({asset})',
			reason: 'Begründung',
			save: 'Speichern',
			remove: 'Entfernen',
			invalid: 'Eine Zahl mit höchstens {decimals} Nachkommastellen eingeben.'
		},
		sources: {
			explorer: 'dem Explorer',
			history: 'der Wallet-Historie',
			kraken: 'Kraken',
			sync: 'dem letzten Abgleich',
			manual: 'dem Saldo von Hand',
			chain: 'der Chain'
		},
		failed: 'Die Berechnung ist fehlgeschlagen: {error}'
	},
	yearEndAccounts: {
		kind: {
			realised: 'Kursgewinn/-verlust bei Krypto-Abgängen',
			valuation: 'Ab-/Zuschreibung Krypto zum Stichtag',
			fx: 'Kursdifferenz Fremdwährungskonten'
		},
		link: 'Konten in Einstellungen → Buchhaltung'
	},
	bestaende: {
		title: 'Krypto-Bestände zum Stichtag',
		back: 'Zu den Zahlungen',
		intro:
			'Jede Wallet und jedes Börsenkonto mit der Menge zum Stichtag, dem Stichtagskurs mit Quelle und Zeitpunkt, den Anschaffungskosten und dem Wert, der anzusetzen ist (strenges Niederstwertprinzip, Umlaufvermögen). Aus den Buchungen vorbereitet – die Entscheidung trifft die Steuerberatung.',
		year: 'Geschäftsjahr',
		date: 'Stichtag',
		compute: 'Neu berechnen',
		computing: 'Berechne …',
		cutoff: 'Stichtag: {local} ({zone}) = {utc}',
		methodLine: 'Methode: {method} · Bestandsliste {number}',
		method: { average: 'gleitender Durchschnitt', fifo: 'FIFO (first in, first out)' },
		methodShort: { average: 'Ø', fifo: 'FIFO' },
		scope: {
			asset: 'je Asset über alle Konten',
			wallet: 'je Konto (Wallet) einzeln'
		},
		settings: {
			open: 'Einstellungen',
			title: 'Einstellungen für den Stichtag',
			intro:
				'Was das Unternehmen mit der Steuerberatung festlegt. Gilt für diese Bücher auf allen Geräten.',
			method: 'Methode der Anschaffungskosten',
			methodWhere: 'Festgelegt in Einstellungen → Buchhaltung (DATEV)',
			scope: 'Bewertungseinheit',
			timeZone: 'Zeitzone der Bücher',
			cutoffTime: 'Uhrzeit des Stichtags',
			pegged: 'Stablecoins zu 1 USD (kommagetrennt)',
			zoneNote:
				'Zeitzone und Uhrzeit gelten für den Stichtag: welche Buchungen zählen, der Kurs und der Abgleich. Monatsexport und Kontoauszüge rechnen weiter mit deutscher Zeit.',
			fx: {
				title: 'Bankkonten in Fremdwährung',
				difference: 'Kursdifferenz zum Stichtag',
				show: 'nur anzeigen',
				datev: 'auch als DATEV-Buchungen'
			},
			save: 'Speichern',
			cancel: 'Abbrechen',
			accountsWhere:
				'Die Konten der DATEV-Buchungen (Ab- und Zuschreibung, Kursdifferenz) stehen in den Einstellungen.'
		},
		blocked: {
			paused:
				'Das Netzwerk ist pausiert: Es wurden keine Kurse abgefragt. Von Hand gesetzte Kurse gelten.',
			'no-bridge':
				'Keine Bridge verbunden: Es wurden keine Kurse abgefragt. Von Hand gesetzte Kurse gelten.'
		},
		failed: 'Die Berechnung ist fehlgeschlagen: {error}',
		warnings: 'Hinweise',
		difference:
			'{account}: Die Buchungen weichen um {difference} vom Saldo laut {source} ({at}) ab – eine Buchung fehlt oder ist falsch.',
		noRate: {
			source: 'keine Quelle kennt diesen Token',
			pool: 'kein Marktkurs, und am Stichtag gab es keinen Uniswap-Pool mit mindestens 3.000 € Tiefe',
			key: 'kein Marktkurs; für den Kurs aus einem Uniswap-Pool bräuchte die Bridge einen Alchemy-Schlüssel (pnpm setup:alchemy)',
			unsteady:
				'kein Marktkurs, und der Preis im Uniswap-Pool schwankte in der Stunde vor und nach dem Stichtag um bis zu {percent} % – zu viel für einen belastbaren Kurs',
			fleeting:
				'kein Marktkurs, und den Uniswap-Pool gab es in der Stunde vor und nach dem Stichtag nicht durchgehend mit genug Tiefe'
		},
		pool: {
			title: 'Herkunft des Kurses',
			where: 'Uniswap V{version} auf {chain}, Pool {id}, Block {block}',
			token: 'Token-Vertrag {contract}',
			price: '{price} {quote} je {asset} × {rate} EUR je {quote} ({source})',
			day: 'Kurs des Tages',
			held: 'Derselbe Pool in den Blöcken {blocks}: höchstens {percent} % Abweichung',
			depth: 'Tiefe des Pools: {depth} {quote}'
		},
		missingRate: '{asset}: kein Stichtagskurs ({error}). Setze ihn unten von Hand mit Begründung.',
		absent: {
			'before-first':
				'{account}: nicht in der Liste – die erste Buchung ist vom {first}, nach dem Stichtag, und seit wann es das Konto gibt, ist nicht belegt. Hatte es am Stichtag einen Bestand, fehlt er hier.',
			'history-missing':
				'{account}: nicht in der Liste, obwohl es das Konto seit {start} gibt ({source}) – bis zum Stichtag hat es keine Buchung: Historie fehlt.',
			'no-bookings':
				'{account}: nicht in der Liste – es hat keine Buchung, die Quelle meldet aber einen Saldo.',
			where: 'Beginn unter Tagessalden angeben'
		},
		sameSymbol: {
			title: 'Gleiches Symbol, verschiedene Tokens: {symbol}',
			intro:
				'Jeder dieser Tokens hat eigene Anschaffungskosten, einen eigenen Kurs und eine eigene Abschreibung. Ist es in Wahrheit dieselbe Münze, etwa auf zwei Chains, führe sie zusammen. Ein Fake-Token gehört nicht dazu: Markiere ihn in der Zahlung.',
			join: '{one} und {other} sind dieselbe Münze',
			confirm:
				'{one} und {other} bekommen gemeinsame Anschaffungskosten und einen gemeinsamen Kurs. Das ändert Ergebnisse und Abschreibungen in allen Jahren, auch in schon exportierten Zeiträumen. Exportierte Dateien bleiben, wie sie sind.',
			yes: 'Zusammenführen',
			cancel: 'Abbrechen',
			joined: 'Von dir zusammengeführt: {symbol} ({tokens}).',
			separate: 'Wieder trennen',
			separateConfirm:
				'Die Tokens bekommen wieder getrennte Anschaffungskosten und Kurse. Das ändert Ergebnisse und Abschreibungen in allen Jahren, auch in schon exportierten Zeiträumen. Exportierte Dateien bleiben, wie sie sind.'
		},
		missingEarlierRate:
			'{what}: kein Kurs zum früheren Stichtag ({error}); eine Abschreibung von damals fehlt.',
		warning: {
			negative: '{account}: mehr {asset} abgegangen als zugegangen – eine Buchung fehlt.',
			'unpaired-out':
				'{account}: {quantity} als Umbuchung versandt, aber bis zum Stichtag nicht empfangen.',
			'unpaired-in':
				'{account}: {quantity} als Umbuchung empfangen ohne Versand – zum gebuchten Wert als Zugang gezählt.',
			'cost-missing':
				'{account}: Zugang in {asset} ohne Euro-Wert – mit 0 € Anschaffungskosten gezählt.',
			invalid:
				'{account}: Eine Buchung in {asset} ohne gültige Menge oder gültigen Wert ist nicht mitgezählt – Bestand, Anschaffungskosten und Ergebnisse rechnen ohne sie.',
			open: 'Buchung öffnen',
			'no-rate': '{asset}: kein Kurs.',
			'bad-rate': '{asset}: Kurs ungültig.',
			'carry-mismatch': 'Die Abschreibungen des Vorjahrs passen nicht zur Bewertungseinheit.'
		},
		empty: 'Zum Stichtag gibt es keine Krypto-Bestände in den Büchern.',
		col: {
			account: 'Konto',
			quantity: 'Menge',
			rate: 'Kurs EUR',
			market: 'Marktwert',
			cost: 'Anschaffungskosten',
			value: 'Ansatz',
			change: 'Ab-/Zuschreibung',
			check: 'Abgleich'
		},
		basis: { market: 'Markt', peg: '1 USD', reference: 'Referenzkurs', manual: 'von Hand' },
		sources: {
			kraken: 'Kraken',
			dex: 'Uniswap-Pool',
			coingecko: 'CoinGecko',
			ecb: 'EZB',
			manual: 'von Hand',
			explorer: 'Explorer',
			history: 'Wallet-Historie',
			sync: 'letztem Abruf',
			chain: 'Chain'
		},
		writeDown: 'Abschreibung {amount}',
		writeUp: 'Zuschreibung {amount}',
		check: { ok: 'stimmt', off: 'Differenz', none: 'kein Saldo' },
		assetTotal: 'Summe {asset}',
		total: 'Gesamt',
		bothMethods: 'Ansatz nach gleitendem Durchschnitt: {average} · nach FIFO: {fifo}',
		realised:
			'Realisiertes Ergebnis aus {count} Abgängen seit dem Stichtag des Vorjahres: {sum} nach {method} – wie der Export es bucht.',
		realisedUnknown: 'Bei {count} nicht bekannt: Anschaffungskosten fehlen.',
		moved:
			'Abschreibungen des Vorjahres auf Einheiten, die seither auf ein Konto mit anderem Sachkonto umgebucht wurden: {sum} – eine eigene Umbuchung wird zu Anschaffungskosten gebucht, deshalb bucht der Export die Abschreibung zum Stichtag den Einheiten nach.',
		released:
			'Abschreibungen des Vorjahres auf seither abgegangene Einheiten: {sum} – der Export löst sie zum Stichtag auf, weil das Ergebnis des Abgangs gegen die Anschaffungskosten gebucht ist.',
		earlier: 'Abschreibungen fortgeführt über die Stichtage {dates}.',
		manual: {
			title: 'Kurs von Hand',
			intro:
				'Für diesen Stichtag einen Kurs setzen, etwa die Zahl der Steuerberatung. Eine Begründung ist nötig; sie steht in der Bestandsliste.',
			asset: 'Asset',
			rate: 'Kurs EUR',
			reason: 'Begründung',
			save: 'Kurs setzen',
			remove: 'entfernen'
		},
		download: {
			pdf: 'Bestandsliste (PDF/A)',
			csv: 'Bestandsliste (CSV)',
			datev: 'DATEV-Buchungen Ab-/Zuschreibung'
		},
		datev: {
			ready:
				'{count} DATEV-Buchungen zum Stichtag (Beleg {number}): Konten {writeDown} / {writeUp}. Auch im DATEV-Export des letzten Monats des Geschäftsjahres enthalten.',
			nothing: 'Zum Stichtag ist nichts ab- oder zuzuschreiben.',
			blocked: {
				'not-yet': 'Der Stichtag ist noch nicht vorbei.',
				'missing-rates': 'Es fehlen Stichtagskurse.',
				'earlier-rates':
					'Es fehlen Kurse eines früheren Stichtags, deren Abschreibung fortgeführt wird.',
				'no-ledger': 'Konten ohne Sachkonto: {accounts}.',
				'no-accounts':
					'Die Konten für Ab- und Zuschreibung (und, wo eine Abschreibung des Vorjahres aufzulösen ist, für das realisierte Ergebnis) sind noch nicht gespeichert (Einstellungen → Buchhaltung).'
			},
			blockedIntro: 'Noch keine DATEV-Buchungen:'
		},
		fx: {
			title: 'Bankkonten in Fremdwährung (§ 256a HGB)',
			intro:
				'Saldo laut Buchungen, umgerechnet zum Devisenkassamittelkurs des Stichtags (EZB-Referenzkurs, oder der letzte davor). Der Buchwert sind die Euro-Beträge der Buchungen zu ihren Tageskursen; die Differenz ist der Kursgewinn oder -verlust zum Stichtag. Stablecoins bleiben Krypto-Konten.',
			col: {
				balance: 'Saldo',
				value: 'Wert EUR',
				book: 'Buchwert',
				difference: 'Differenz',
				change: 'zu buchen'
			},
			reference: 'Referenzkurs · {source} · {day}',
			earlierDay: 'letzter vor dem Stichtag',
			incomplete: 'unvollständig: Buchungen ohne Kurs',
			gain: 'Gewinn {amount}',
			loss: 'Verlust {amount}',
			checkOff: 'Saldo laut Bank {reported}, laut Buchungen {booked}',
			changeNote:
				'Zu buchen ist die Änderung der Differenz seit dem Stichtag {date}: was damals gebucht wurde, wird nicht noch einmal gebucht.',
			mode: {
				show: 'Die Differenz wird nur angezeigt (Einstellung).',
				held: 'Die Differenz wird noch nicht gebucht: ihre Konten sind noch nicht gespeichert.',
				datev:
					'Die Differenz geht als {count} DATEV-Buchung(en) in den Export des letzten Monats des Geschäftsjahres.'
			},
			skipped: {
				'no-ledger': 'Zeile {position}: keine DATEV-Buchung – das Bankkonto hat kein Sachkonto.',
				'no-account':
					'Zeile {position}: keine DATEV-Buchung – Konto für Kursgewinn bzw. -verlust fehlt (Einstellungen).',
				'not-valued':
					'Zeile {position}: keine DATEV-Buchung – kein Kurs zum Stichtag oder Vorjahr.',
				incomplete:
					'Zeile {position}: keine DATEV-Buchung – Buchungen ohne Kurs, der Buchwert ist unvollständig.'
			},
			adviser:
				'Behandlung (nur anzeigen oder buchen) und Konten mit der Steuerberatung abstimmen – keine Steuerberatung.'
		},
		adviser:
			'Aus den Buchungen vorbereitet. Methode, Kurs, Ansatz und die Konten der Ab- und Zuschreibung mit der Steuerberatung abstimmen – keine Steuerberatung.'
	},
	zahlungen: {
		title: 'Zahlungen',
		statement: {
			button: 'Kontoauszug (PDF)',
			busy: 'Erstelle …',
			title:
				'Der Kontoauszug dieses Kontos für den gewählten Monat, mit derselben Nummer wie im Export',
			none: 'In diesem Monat hat das Konto keine Buchung: kein Kontoauszug.'
		},
		export: {
			button: 'Export',
			loans: 'Darlehen',
			title: 'Bestandsliste zum Stichtag und Jahresauszüge der Konten',
			holdings: 'Bestandsliste zum Stichtag (alle Wallets)',
			daily: 'Tagessalden (alle Wallets)',
			year: 'Geschäftsjahr',
			all: 'Jahresauszüge aller Konten (ZIP)',
			one: 'Jahresauszug {account} (PDF)',
			what: 'Ein Auszug je Konto mit Anfangs- und Endbestand des Geschäftsjahres – auch für Konten ohne Buchung, als Saldenbestätigung. Bei Krypto-Konten der Endbestand zum Schlusskurs der Bestandsliste.',
			busy: 'Erstelle …',
			doneAll: '{count} Jahresauszüge heruntergeladen: {file}',
			doneOne: 'Heruntergeladen: {file}',
			noneAll: 'In diesem Geschäftsjahr gab es noch kein Konto.',
			noneOne: 'Das Konto bestand in diesem Geschäftsjahr noch nicht: kein Jahresauszug.',
			unvalued: 'Noch nichts erstellt: Für diese Konten fehlt der Kurs zum Stichtag.',
			unvaluedAccount: '{account}: {asset} – {why}',
			unvaluedWhat:
				'Ohne ihn nennt der Auszug den Bestand, aber keinen Wert zum Stichtag. Einen Kurs von Hand trägst du unter „Bestandsliste zum Stichtag“ ein.',
			again: 'Noch einmal versuchen',
			anyway: 'Trotzdem erstellen',
			why: {
				paused: 'das Netzwerk ist pausiert',
				'no-bridge': 'keine Bridge verbunden',
				'not-asked': 'kein Kurs abgefragt'
			}
		},
		tests: {
			title: '{count} Testbuchung(en) in den Büchern.',
			what: 'Angelegt mit „Testbuchung anlegen“ (nur in der Entwicklungsversion) – keine echten Zahlungen. Sie blockieren den Export ihres Monats.',
			remove: 'Testbuchungen entfernen',
			removing: 'Entferne …'
		},
		addTest: 'Testbuchung anlegen',
		emptyBefore: 'Noch keine Zahlungen – unter ',
		emptyLink: 'Bank',
		emptyAfter:
			' einen Kontoauszug (CAMT.053) hochladen – das geht ohne Bridge – oder die Bank über Hibiscus anbinden.',
		account: 'Konto',
		allAccounts: 'Alle Konten',
		search: 'Suchen',
		searchPlaceholder: 'Suchen: Name, Betrag, Datum',
		flow: {
			label: 'Nur:',
			clear: 'Filter aufheben',
			'bank-income': 'Einnahmen · Bank',
			'bank-expenses': 'Ausgaben · Bank',
			'crypto-income': 'Einnahmen · Krypto',
			'crypto-expenses': 'Ausgaben · Krypto',
			private: 'Privat vom Geschäftskonto',
			loan: 'Darlehen',
			tax: 'Steuern ans Finanzamt',
			unpriced: 'Krypto ohne Kurs'
		},
		receiptFilter: 'Belegfilter',
		withoutReceipt: 'Nur ohne Beleg ({count})',
		incomingToCheck: 'Eingänge mit Eigenbeleg / ohne Beleg ({count})',
		withoutAccount: 'Ohne Konto ({count})',
		changedFilter: 'Beim Abruf geändert ({count})',
		rateOriginFilter: 'Kurs ohne Herkunft ({count})',
		fakeTokens: 'Fake-Token ({count})',
		fakeTokensHint: 'Buchungen von Fake-Token stehen nur hier, nicht in den anderen Listen.',
		relatedMark: 'Gehört mit {count} anderen Buchung(en) zusammen',
		changedBadge: 'beim Abruf geändert',
		parties: 'Von {from} → An {to}',
		noAccountBadge: 'ohne Konto',
		feeGroup: {
			title: 'Netzwerkgebühren · {wallet}',
			meta: '{month} · {count} Transaktionen',
			search: 'Netzwerkgebühren',
			expand: 'Netzwerkgebühren {wallet} aufklappen',
			collapse: 'Netzwerkgebühren {wallet} zuklappen',
			openOf: '{open} von {count} ohne Konto',
			allConfirmed: 'alle mit Konto',
			covered: 'mit Nachweis',
			coveredSome: 'Nachweis für {covered} von {count}',
			mixed: 'verschiedene Konten',
			accountTimes: '{account} ×{count}',
			account: 'Konto für alle Netzwerkgebühren der Gruppe',
			take: 'Übernehmen für {count}',
			unify: 'Auf ein Konto vereinheitlichen',
			kept: '{count} schon bestätigt bleiben',
			taken: '{count} Netzwerkgebühren auf {account} gebucht.',
			undo: 'Rückgängig',
			undone: '{count} Netzwerkgebühren wieder wie vorher.',
			failed: 'Ging nicht: {error}'
		},
		suggest: {
			ask: 'Konten vorschlagen ({count})',
			asking: 'Frage die KI … {done}/{total}',
			stop: 'Anhalten',
			nothingToAsk: 'Für jede Zahlung dieser Liste gibt es schon einen Vorschlag.',
			intro:
				'Fragt die KI für jede Zahlung dieser Liste, die noch keinen Vorschlag hat, nach dem Konto – eine nach der anderen. Gebucht wird erst mit „Übernehmen“.',
			capped: 'Höchstens {max} auf einmal; danach noch einmal klicken.',
			take: 'Übernehmen',
			placeholder: 'Konto',
			none: 'Die KI nennt kein Konto.',
			share: 'davon {percent} % privat auf {account}',
			failed: 'Nach {done} von {total} abgebrochen: {error}'
		},
		noReceiptBadge: 'ohne Beleg',
		all: 'Alle ({count})',
		months: 'Monate',
		coverage: 'Belegabdeckung {month}',
		coverageText: '{percent} % mit Beleg',
		noMatches: 'Keine Treffer',
		bookings: 'Buchungen',
		noneForSelection: 'Keine Zahlungen für diese Auswahl.',
		open: 'Zahlung öffnen',
		trade: 'Tausch {arrow} {what}',
		tradeOpen: 'andere Seite öffnen',
		time: '{time} Uhr',
		detail: {
			working: {
				saving: 'Wird gespeichert …',
				savingWhileMatching:
					'Wird gespeichert … Gerade läuft ein Abgleich – das kann deshalb etwas dauern.',
				dismiss: 'Schließen'
			},
			invoice: {
				missing: 'Der Verwendungszweck nennt Rechnung {number} – die ist nicht in den Büchern.',
				other: 'Der Verwendungszweck nennt Rechnung {named}, zugeordnet ist Rechnung {number}.',
				advice:
					'Zugeordnet ist ein Avis, keine Rechnung. Die Zahlung braucht die Rechnung, die es nennt.'
			},
			feeRule: {
				forget: 'Diese Regel vergessen',
				forgetTitle:
					'Gelernt aus einer früheren Buchung mit diesem Verwendungszweck. Vergessen: Diese und alle Buchungen, die sie abdeckt, fragen wieder nach einem Beleg.',
				all: 'Alle gelernten Bankgebühren'
			},
			instalment: {
				offer: 'teilweise bezahlt ({count}×) · {open} offen',
				choose: 'Als weitere Teilzahlung zuordnen',
				line: 'Teilzahlung {index} von {count} · {number}',
				open: '{open} offen',
				paid: 'bezahlt',
				over: 'überzahlt um {over}',
				basis: {
					original: 'Betrag in {currency} laut Bank',
					'usd-rate': 'in {currency} gerechnet mit dem USD-Kurs von {source} am Tag der Zahlung',
					fx: 'in {currency} gerechnet: Eurowert zum {source} des Tages (EUR→{currency})',
					page: 'zählt mit dem Betrag der Bezahlseite, nicht mit dem Wert bei Eingang'
				}
			},
			ownIban: {
				question:
					'Von {iban} kommt Geld unter „{name}“ – ist das ein eigenes Konto? Dann gilt jede Zahlung dorthin als eigene Umbuchung.'
			},
			toAddress: 'An {address}',
			fromAddress: 'Von {address}',
			txHashLabel: 'Transaktion',
			where: {
				titleOut: 'Wohin ging das Geld?',
				titleIn: 'Woher kam das Geld?',
				candidate: '{account} hat am {date} {quantity} verbucht – ist das dieselbe Übertragung?',
				link: 'Ja, eigene Übertragung',
				open: 'Ansehen',
				sameOne: 'Eine weitere Buchung mit dieser Adresse.',
				same: '{count} weitere Buchungen mit dieser Adresse.',
				show: 'Anzeigen',
				first: 'Diese Adresse kommt in keiner anderen Buchung vor.',
				namePlaceholder: 'z. B. Kraken-Einzahlung oder Lieferant'
			},
			changedTitle: 'Beim Abruf am {date} geändert',
			changedText: 'Die Quelle meldet diese Buchung jetzt anders: vorher {from}, jetzt {to}.',
			changedFlipped: ' Aus einer Einnahme wurde eine Ausgabe oder umgekehrt.',
			changedAccount:
				' Die Kontierung wurde deshalb zurückgenommen – bitte unter „Konto“ neu übernehmen.',
			changedReceipt: ' Prüfe auch, ob der zugeordnete Beleg noch passt.',
			changedOk: 'Geprüft',
			details: 'Details',
			detailsHide: 'Details ausblenden',
			status: {
				receipt: { missing: 'Beleg fehlt', done: 'Beleg ✓', 'none-needed': 'Kein Beleg nötig' },
				konto: {
					missing: 'Konto fehlt',
					done: 'Konto ✓',
					missingHint: 'Noch kein Buchungskonto (SKR 03) übernommen – unten unter „Konto“.'
				}
			},
			alt: { toggle: 'Kein fremder Beleg …' },
			next: 'Nächster Schritt',
			nextKonto: 'Konto übernehmen',
			othersMissing: '{count} ohne Beleg',
			related: {
				title: 'Gehört zusammen mit',
				receipt: 'Beleg',
				kind: {
					transfer: 'Umbuchung',
					trade: 'Tausch',
					migration: 'Migration',
					fee: 'Gebühr dazu',
					refund: 'Erstattung',
					'fee-of': 'Gebühr zu'
				},
				via: {
					'counter-booking': 'Gegenbuchung',
					reference: 'gleiche Referenz',
					'own-address': 'eigene Adresse',
					bridge: 'über Bridge',
					'cross-chain': 'über eine andere Chain',
					manual: 'von dir verknüpft',
					hash: 'gleicher Tx-Hash',
					refid: 'gleiche Börsen-Referenz'
				}
			},
			find: {
				title: 'Beleg finden',
				label: 'Belege durchsuchen',
				placeholder: 'Anbieter, Betrag, Rechnungsnummer, Absender …',
				sources: 'Quelle',
				tab: {
					passend: 'Passend',
					zeitraum: 'Um den {date}',
					alle: 'Alle Belege',
					postfach: 'Privates Postfach',
					paperless: 'Paperless',
					portal: 'Portal'
				},
				unread: 'eingegangen am {date}, noch nicht ausgelesen',
				other: 'Anderen Beleg suchen',
				open: 'Doch einen Beleg suchen',
				sameAmount: 'Betrag gleich',
				otherCurrency: 'andere Währung',
				days: '{days} Tage',
				periodTitle: 'Offene Belege vom {from} bis {to}',
				noneInPeriod:
					'Vom {from} bis {to} kein offener Beleg. Ein Suchtext durchsucht alle Belege aller Jahre, auch zugeordnete – sonst im Postfach oder beim Anbieter weitersuchen.',
				noneInPeriodSearch:
					'In diesem Zeitraum keiner. {count} aus anderen Zeiten stehen unter „Alle Belege“.',
				assignedTo: 'schon zugeordnet zu {payment}',
				cancelled: 'storniert, hebt sich mit dem anderen Beleg auf',
				alsoHere: 'Auch hier zuordnen (Teilzahlung)',
				noMatch: 'Nichts gefunden – Suchtext ändern oder eine andere Quelle wählen.',
				noSuggestion:
					'Kein Beleg erreicht genug Punkte. Ein Suchtext durchsucht alle Belege aller Jahre, auch zugeordnete; im Postfach und beim Anbieter lässt sich weitersuchen.'
			},
			fakeToken: {
				suggest:
					'{asset} kam ohne erkennbaren Anlass, steht auf keiner Token-Liste von Belege und hat keinen Kurs. Das ist oft ein Fake-Token. Hast du ihn erwartet, lass die Buchung, wie sie ist.',
				mark: 'Als Fake-Token markieren …',
				effect:
					'Seine Überweisungen brauchen dann keinen Kurs und keinen Beleg und stehen nicht in Beständen und Export. Gelöscht wird nichts.',
				scope: 'Betroffen: {count} Buchung(en) des Token-Vertrags {contract}.',
				exported:
					'Davon liegen welche in schon exportierten Monaten: {months}. Die exportierten Dateien bleiben, wie sie sind; ein neuer Export dieser Monate kann abweichen.',
				confirm: 'Als Fake-Token markieren',
				cancel: 'Abbrechen',
				undo: 'Markierung zurücknehmen'
			},
			poisonTitle: 'Achtung: mögliche Adressvergiftung',
			spamText:
				'Diese Buchung hat ein Fake-Token erzeugt, nicht deine Wallet: Bewegt wurde nichts. Die Adresse {address} wurde in deine Historie gelegt, damit du sie beim nächsten Senden versehentlich kopierst. Nie an diese Adresse senden; die Empfängeradresse immer vollständig vergleichen.',
			spamLookalike: 'Sie beginnt und endet wie {known}, mit der du zu tun hattest.',
			poisonText:
				'Die Absenderadresse {address} beginnt und endet wie {known}, mit der du zu tun hattest, ist aber eine andere. So eine Adresse wird mit einem winzigen Betrag in deine Historie gelegt, damit du sie beim nächsten Senden versehentlich kopierst. Nie an diese Adresse senden; die Empfängeradresse immer vollständig vergleichen.',
			title: 'Zahlung',
			close: 'Schließen',
			valuation: 'Kurs',
			original: 'Bezahlt in',
			originalAmount: '{amount} {currency}',
			originalRate: ' · Kurs der Bank {rate}',
			eigenbeleg: {
				open: 'Eigenbeleg erstellen',
				hint: 'Für eine Zahlung ohne Beleg der Gegenseite, z. B. Gebühren auf einer Blockchain. Er ist keine Rechnung; ob er anerkannt wird, klärt die Steuerberatung.',
				counterparty: 'Empfänger bzw. zahlende Seite',
				description: 'Was wurde bezahlt?',
				reason: 'Warum gibt es keinen Beleg der Gegenseite?',
				create: 'Eigenbeleg erstellen und zuordnen',
				creating: 'Erstelle …',
				cancel: 'Abbrechen',
				createRemote: 'Über die Rechnungs-App erstellen',
				creatingRemote: 'Die Rechnungs-App erstellt ihn …',
				doneRemote:
					'Die Rechnungs-App hat den Eigenbeleg {number} erstellt; er ist dieser Zahlung zugeordnet.',
				done: 'Eigenbeleg {number} erstellt und dieser Zahlung zugeordnet.',
				replace: 'Eigenbeleg neu erstellen',
				openExisting: 'Eigenbeleg {number} öffnen',
				replaceTitle: 'Neuer Eigenbeleg für diese Zahlung',
				replaceCreate: 'Neu erstellen und den alten ersetzen',
				replaceHint:
					'Der neue bekommt eine neue Nummer und nennt die alte; der alte bleibt als ersetzt aufbewahrt.',
				replaceDone:
					'Eigenbeleg {number} erstellt und zugeordnet; er ersetzt {old}, der als ersetzt aufbewahrt bleibt.',
				outdated:
					'Der Eigenbeleg {number} nennt {receipt}, die Zahlung steht jetzt bei {booking} – etwa weil der Kurs neu genommen wurde. Erstelle ihn neu; der alte bleibt als ersetzt aufbewahrt.',
				income: {
					label: 'Art des Eingangs',
					service: 'Leistung von uns',
					serviceHint:
						'Für eine Leistung von uns ist der Beleg unsere eigene Rechnung, kein Eigenbeleg: Belege schlägt sie der Rechnungs-App vor.',
					other: 'Sonstiger Eingang',
					prize: 'Preisgeld',
					grant: 'Fördermittel',
					donation: 'Spende'
				}
			},
			invoiceAfterwards: {
				open: 'Rechnung nachträglich erstellen',
				hint: 'Für einen Eingang aus einer Leistung von uns: Die Rechnungs-App legt einen Entwurf an, schon als bezahlt; du ergänzt und stellst ihn dort aus.',
				formHint:
					'Betrag, Tag und Art der Zahlung übernimmt Belege aus der Buchung. Leistungsdatum, Anschrift und USt-IdNr. ergänzt du in der Rechnungs-App.',
				customer: 'Kunde (zahlende Seite)',
				description: 'Was wir geleistet haben (Text der Position)',
				via: 'Bezahlt per',
				viaBank: 'Überweisung',
				send: 'An die Rechnungs-App senden',
				sending: 'Sende …',
				needFields: 'Kunde und Text der Position fehlen.',
				requested:
					'Rechnung angefragt: Der Entwurf liegt in der Rechnungs-App. Dort ergänzen und ausstellen, dann unter Integrationen „Rechnungen abgleichen“ – die Rechnung wird dieser Zahlung zugeordnet.',
				unpaired: 'Eine Rechnung nachträglich erstellen geht mit der gekoppelten Rechnungs-App.',
				pair: 'Rechnungs-App koppeln'
			},
			exchangeType: 'Art bei der Börse',
			txRef: 'Referenz',
			chainTxRef: 'Transaktions-Hash',
			chainAddress: 'Zieladresse',
			walletOffer:
				'Leg sie an und synchronisiere sie: Dann findet Belege die andere Seite, und beide sind eine eigene Umbuchung ohne Beleg.',
			walletOfferAdd: 'Als eigene Wallet anlegen ({chain})',
			addressKind: {
				titleOut: 'Was war diese Zahlung?',
				titleIn: 'Was war dieser Eingang?',
				hint: 'Deine Antwort gilt für die Adresse: Jede Buchung mit ihr wird gleich behandelt.',
				own: 'Umbuchung an eine eigene Wallet',
				ownIn: 'Umbuchung von einer eigenen Wallet',
				private: 'Privat',
				privateHint: 'Deine eigene private Adresse: eine Entnahme oder Einlage. Kein Beleg nötig.',
				privateName: 'Privat',
				vendorOut: 'Zahlung an einen Lieferanten oder Dienstleister',
				vendorIn: 'Zahlung von einem Kunden',
				vendorHint: 'Die Adresse von jemand anderem: Die Zahlung braucht ihre Rechnung.',
				custodian: 'Eigenes Geld bei einer Börse oder einem Verwahrer',
				custodianHint:
					'Ein Konto von dir, das Belege nicht liest. Kein Beleg nötig; gebucht als eigene Umbuchung (1360), deren andere Seite nicht in den Büchern steht.',
				nameLabel: 'Name für diese Adresse',
				custodianPlaceholder: 'z. B. der Name der Börse',
				save: 'Merken',
				current: 'Gemerkt als: {kind} („{name}“)',
				forget: 'Aufheben',
				hintBooking: 'Deine Antwort gilt nur für diese Buchung, nicht für die Adresse.',
				currentBooking: 'Für diese Buchung: {kind} („{name}“)',
				exchangeLabel: 'Börsenkonto',
				exchangeOther: 'Ein anderes …',
				customerLabel: 'Kunde',
				saveBooking: 'Für diese Buchung übernehmen'
			},
			head: {
				in: 'Eingang',
				out: 'Ausgang',
				own: 'Umbuchung',
				eur: '≈ {amount}',
				more: 'Weitere Aktionen',
				qr: 'QR-Code des Block-Explorers',
				copyTx: 'Transaktions-ID kopieren',
				confirmations: '{count} Bestätigungen',
				confirmationsOne: '1 Bestätigung'
			},
			utxo: {
				title: 'Transaktion: {inputs} → {outputs}',
				inputs: '{count} Eingänge',
				inputsOne: '1 Eingang',
				outputs: '{count} Ausgänge',
				outputsOne: '1 Ausgang',
				ours: 'eigene Wallet · {name}',
				ourChange: 'Wechselgeld · eigene Wallet',
				change: 'zurück an den Absender',
				recipient: 'Empfänger',
				other: 'anderer Empfänger',
				inputsFrom: 'aus {count} Eingängen',
				moreInputs: '{count} weitere Adressen · zusammen {amount}',
				moreRecipients: '{count} weitere Empfänger · zusammen {amount}',
				moreUnlisted: '{count} weitere Ausgänge, nicht einzeln gespeichert · zusammen {amount}',
				collapse: 'Weitere Empfänger einklappen',
				feeSender: 'Gebühr {fee} · bezahlt vom Absender',
				feeOurs: 'Gebühr {fee} · von dir bezahlt, als eigene Buchung'
			},
			payout: {
				text: 'Der Absender zahlt in Sammelüberweisungen aus und hat sehr viele Transaktionen – typisch für eine Börse oder einen Zahlungsdienst.',
				textShape:
					'Der Absender zahlt in Sammelüberweisungen aus – typisch für eine Börse oder einen Zahlungsdienst.',
				busy: 'mehr als {count} Transaktionen an dieser Adresse',
				reused: 'Adresse mehrfach verwendet',
				batch: '{count} Ausgänge in einer Transaktion',
				changeBack: 'Wechselgeld zurück an dieselbe Adresse',
				review:
					'Für diese Adresse ist „{name}“ gemerkt ({kind}). Bei einer Auszahlungs-Wallet trifft das nicht auf jede Zahlung zu.',
				reviewKeep: 'Nur für diese Buchung behalten',
				reviewDrop: 'Für die Adresse aufheben'
			},
			nextStep: {
				askIn: 'Sag oben, woher das Geld kam',
				askOut: 'Sag oben, wohin das Geld ging',
				askHint: 'Dann zeigt Belege den nächsten Schritt.',
				open: 'Offen',
				invoiceOf: 'Rechnung an {name} zuordnen',
				receiptOf: 'Rechnung von {name} zuordnen',
				invoice: 'Rechnung zuordnen',
				receipt: 'Beleg zuordnen',
				invoiceButton: 'Rechnung zuordnen',
				receiptButton: 'Beleg zuordnen',
				transferFrom: 'Als Umbuchung von {name} buchen',
				transferTo: 'Als Umbuchung an {name} buchen',
				transfer: 'Als eigene Umbuchung buchen',
				transferHint: 'Kein Beleg nötig · Konto {account}',
				transferButton: 'Buchen',
				konto: 'Konto übernehmen',
				done: 'Erledigt',
				doneState: 'Erledigt'
			},
			chainDetails: {
				blockTime: 'Blockzeit',
				block: 'Block',
				confirmations: 'Bestätigungen',
				confirmationsAt: '{count} (beim letzten Abruf)',
				fee: 'Gebühr',
				feeSender: '{fee} · bezahlt vom Absender',
				feeOurs: '{fee} · von dir bezahlt (eigene Buchung)',
				txid: 'Transaktions-ID'
			},
			walletUnsupported:
				'{chain} kann Belege noch nicht als eigene Wallet lesen. Die Ankunft dort findet es deshalb nicht.',
			address: 'Gegenadresse',
			explorerAt: 'Im Block-Explorer ansehen ({explorer})',
			chainMethod: 'Netzwerk laut Börse: {method}',
			chainUnclear: 'Blockchain nicht eindeutig – in Frage kommen:',
			explorer: 'Im Block-Explorer ansehen',
			explorerQr: 'QR-Code',
			valueDate: 'Wertstellung',
			iban: 'IBAN der Gegenseite',
			purpose: 'Verwendungszweck (vollständig)',
			receipts: 'Beleg',
			noReceipt: 'Noch kein Beleg zugeordnet.',
			unlink: 'Zuordnung lösen',
			choose: 'Zuordnen',
			peek: {
				label: 'Vorschau: {name}',
				more: '+{count} weitere',
				hint: 'Mit der Maus über die Seite: die Lupe vergrößert, was darunter steht.',
				open: 'Vorschau',
				download: 'Beleg herunterladen',
				downloadFailed: 'Die Datei ließ sich nicht öffnen und wurde nicht gespeichert.'
			},
			noChoices: 'Keine Belege, die sich zuordnen lassen.',
			noReceiptNeeded: 'Kein Beleg nötig',
			reason: 'Grund',
			reasonPlaceholder: 'z. B. Bewirtung, Beleg verloren',
			save: 'Speichern',
			needsReceipt: 'Doch einen Beleg zuordnen',
			bankFee: 'Bankgebühr – kein Beleg nötig',
			counterOpen: 'Gegenbuchung öffnen',
			ownName:
				'Ist „{name}“ deine Firma? Auf {account} steht am {date} derselbe Betrag in die andere Richtung, mit demselben Namen – das sieht nach einer Umbuchung zwischen deinen Konten aus.',
			ownNameYes: 'Ja, als Firmennamen übernehmen',
			ownNameNo: 'Nein, ein Anbieter',
			notTransfer: 'Keine Umbuchung – Beleg nötig',
			swapValue: {
				derived:
					'Der Euro-Wert des Tauschs kommt aus der {asset}-Seite; der Kurs hier ist daraus abgeleitet, kein Marktkurs.',
				values:
					'Diese Seite bewertet den Tausch; der Kurs der anderen Seite ist daraus abgeleitet.',
				fromHere: 'Wert aus dieser Seite nehmen'
			},
			swapReceipt: {
				match: 'Die Mail nennt {out} → {got} – stimmt mit beiden Seiten überein.',
				mismatch: 'Mail und Buchung weichen ab: {legs}. Prüf den Tausch oder den Beleg.',
				leg: 'Mail {mail}, gebucht {booked}',
				partial: 'Die Mail nennt nur eine Seite des Tauschs; die stimmt.',
				both: 'Beleg auch für die andere Seite'
			},
			swapOffer: {
				question:
					'Sieht nach einem Tausch aus: {out} → {got}, {minutes} Min. später auf {account}.',
				explain:
					'Zwei eigene Wallets, zwei Assets, kurz nacheinander – etwa über einen Tauschdienst. Als Tausch verknüpft, braucht keine Seite einen eigenen Beleg.',
				yes: 'Ja, ist ein Tausch',
				no: 'Nein'
			},
			unlinkTransfer: 'Verknüpfung lösen – Beleg nötig',
			notRefund: 'Keine Erstattung – Beleg nötig',
			linkRefund: 'Als Erstattung verknüpfen …',
			realised: {
				line: 'Abgang: Anschaffungskosten {cost} nach {method}, Ergebnis {result}',
				unknown: 'Abgang: Ergebnis nach {method} nicht bekannt – {reason}.',
				why: {
					'cost-missing': 'ein Teil der Menge kam ohne Kurs herein',
					negative: 'es ging mehr ab, als gebucht war',
					'value-missing': 'diese Buchung hat noch keinen Kurs'
				}
			},
			rate: {
				missing:
					'Kurs fehlt: {reason}. Die Menge ist gebucht, der Euro-Betrag noch nicht – frag ihn mit „Kurs abrufen“ noch einmal ab, oder trag ihn ein.',
				label: 'EUR je {asset}',
				save: 'Kurs eintragen',
				fetch: 'Kurs abrufen',
				fetching: 'Frage die Bridge …',
				fetched: 'Kurs gefunden und gebucht.',
				notFetched: 'Gerade gefragt, wieder kein Kurs: {reason}',
				notFetchedNoReason: 'Gerade gefragt, wieder kein Kurs.',
				noBridge: 'Ohne gekoppelte Bridge lässt sich kein Kurs abrufen – trag ihn von Hand ein.',
				amount: 'Kurs fehlt',
				noValue: 'kein Wert',
				edit: 'Kurs von Hand ändern',
				hint: 'Wird als „von Hand eingetragen“ gekennzeichnet und bei späteren Abrufen nicht überschrieben. 0 für einen Token, den niemand mehr handelt. Die Herkunft steht auch in Kontoauszug und Eigenbeleg.',
				origin: {
					from: 'Woher ist der Kurs?',
					choose: 'Bitte wählen',
					note: 'Quelle genau',
					kind: 'Art des Kurses (optional)',
					noKind: 'nicht angegeben',
					link: 'Link (optional)',
					manual: 'Kurs von Hand: {origin}',
					open: 'Link',
					missing: 'Kurs von Hand, ohne Angabe, woher er stammt.',
					add: 'Herkunft ergänzen',
					edit: 'Herkunft ändern',
					save: 'Herkunft speichern',
					cancel: 'Abbrechen',
					example: {
						exchange: 'z. B. Musterbörse, Paar ABC/EUR',
						service: 'z. B. Name des Dienstes, Abruf vom …',
						contract: 'z. B. Vertrag vom …, Jahresabschluss …',
						trade: 'z. B. eigener Verkauf am selben Tag',
						other: 'z. B. wird nicht mehr gehandelt'
					}
				}
			},
			migration: {
				found:
					'Ersatz-Token: {count} Eingänge von dem, der diesen Burn ausgelöst hat, innerhalb eines halben Jahres. Welcher ist der Ersatz?',
				link: 'Als Migration verknüpfen',
				none: 'Kein Eingang von dem, der den Burn ausgelöst hat, im halben Jahr danach. Kam der neue Token von woanders, bleibt der Burn ohne Gegenstück.'
			},
			linkSwap: 'Als Tausch verknüpfen …',
			linkSwapTitle:
				'Die andere Seite eines Tauschs, den keine Regel erkennt – etwa über eine andere Chain oder eine Börse. Beide Seiten brauchen dann keinen Beleg; steuerlich eine Veräußerung und eine Anschaffung.',
			linkSwapNone:
				'Keine Buchung in die andere Richtung auf einem anderen Konto innerhalb von 31 Tagen.',
			travelAdvance: {
				offer: 'Vorschuss für Reisekosten …',
				hint: 'Geld vor einer Reise: Es braucht keinen eigenen Beleg – die Reisekostenabrechnung belegt es und zahlt später nur den Rest aus.',
				trip: 'Für die Reise',
				noTrip: 'keine bestimmte Reise',
				mark: 'Als Vorschuss markieren',
				title: 'Vorschuss für Reisekosten: {name}',
				taken: 'Verrechnet mit {number}: {amount}',
				open: 'Noch nicht abgerechnet: {amount}',
				undo: 'Kein Vorschuss'
			},
			travelPayout: {
				pickFirst:
					'Wähle mindestens eine Abrechnung aus – dann lässt sich die Auszahlung zuordnen.',
				title: 'Zahlt Reisekosten aus',
				item: '{number} · Reisekosten {month} · {amount}',
				share: 'davon {amount}',
				unlink: 'Nicht für diese Abrechnung',
				open: 'Noch offen: {amount}',
				over: 'Mehr ausgezahlt als abgerechnet: {amount}',
				settled: 'Ausgezahlt.',
				offer: 'Zahlt Reisekosten aus …',
				openOf: 'offen {amount}',
				sum: 'Gewählt {picked} · Auszahlung {payout}',
				link: 'Zuordnen'
			},
			loan: {
				offer: 'Darlehen …',
				saving: 'Wird gespeichert …',
				savingWhileMatching:
					'Gerade läuft ein Abgleich – das Speichern kann deshalb etwas dauern. Die Ansicht zeigt die Markierung, sobald sie gespeichert ist.',
				nameNeeded:
					'Gib den Namen des Darlehensgebers ein – dann lässt sich die Buchung markieren.',
				offerTitle:
					'Diese Buchung gehört zu einem Darlehen an die Firma: eine Auszahlung des Darlehensgebers oder eine Rückzahlung an ihn. Der Darlehensvertrag ist der Beleg.',
				lender: 'Darlehensgeber',
				newLender: 'Neuer Darlehensgeber …',
				name: 'Name',
				save: {
					payout: 'Als Auszahlung des Darlehens markieren',
					repayment: 'Als Rückzahlung des Darlehens markieren',
					interest: 'Als Zinszahlung markieren',
					both: 'Als Rückzahlung mit Zinsanteil markieren'
				},
				hint: 'Geld, das hereinkommt, ist eine Auszahlung des Darlehens an die Firma, Geld, das hinausgeht, eine Rückzahlung. Die Buchung braucht keinen eigenen Beleg; der schriftliche Darlehensvertrag gehört zu den Unterlagen.',
				payout: 'Darlehen von {name}: Auszahlung an die Firma',
				repayment: 'Darlehen von {name}: Rückzahlung',
				interest: 'Darlehen von {name}: Zinszahlung',
				interestHint:
					'Von dir als Zinszahlung markiert: Sie tilgt das Darlehen nicht und steht nicht im Saldo. Kein eigener Beleg nötig – das Darlehenskonto des Jahres belegt die Zinsen.',
				what: 'Diese Zahlung ist',
				whatRepayment: 'eine Rückzahlung des Darlehens',
				whatInterest: 'eine Zinszahlung',
				whatBoth: 'Rückzahlung und Zinsen zugleich',
				part: 'davon Zinsen (EUR)',
				partInvalid: 'Der Zinsanteil muss größer als null und kleiner als die Zahlung sein.',
				parts: 'davon Tilgung {principal}, Zinsen {interest} – im Export zwei Buchungen',
				unknownLender: 'einem gelöschten Darlehensgeber',
				markedHint: 'Von dir als Darlehen markiert. Der Darlehensvertrag ist der Beleg.',
				unmark: 'Kein Darlehen'
			},
			outlayRepay: {
				pickFirst:
					'Wähle mindestens eine Auslage aus – dann lässt sich die Überweisung verknüpfen.',
				offer: 'Erstattet Auslagen …',
				offerTitle:
					'Diese Überweisung zahlt privat ausgelegtes Geld zurück: Sie gleicht offene Auslagen aus und braucht keinen eigenen Beleg.',
				sum: 'Ausgewählt {picked} · Überweisung {payout}',
				ofOpen: 'offen',
				link: 'Als Erstattung verknüpfen',
				payoutTitle: 'Erstattet diese Auslagen:',
				item: '{date} · {name} · {amount}',
				repaidBy: 'Erstattet durch die Überweisung vom {date} ({amount})',
				unlink: 'lösen',
				open: 'Noch nicht erstattet.',
				partly: 'Teilweise erstattet, offen {open}.',
				settled: 'Erstattet.',
				groupOpen: 'Zusammen noch offen: {amount}.',
				over: 'Erstattet, {amount} mehr als ausgelegt.'
			},
			private: {
				mark: 'Privat (Irrläufer) …',
				markTitle:
					'Eine private Zahlung, versehentlich vom Geschäftskonto bezahlt – oder privates Geld, versehentlich auf dem Geschäftskonto eingegangen: keine Betriebsausgabe bzw. -einnahme, kein Beleg. Eine kurze Aktennotiz hält den Irrtum fest; ausgeglichen wird er durch die Rückzahlung vom bzw. die Weiterleitung aufs Privatkonto.',
				noteLabel: 'Aktennotiz',
				hint: 'Nur diese eine Zahlung – andere derselben Gegenpartei bleiben, wie sie sind. Eine private Rechnung kannst du als Nachweis des Irrtums anhängen; sie zählt nicht als Betriebsausgabe.',
				save: 'Als privat festhalten',
				title: 'Privat (Irrläufer) – keine Betriebsausgabe',
				open: 'Noch nicht ausgeglichen: {amount} offen.',
				settled: 'Ausgeglichen.',
				repaidBy: 'Rückzahlung am {date}: {amount}',
				repays: 'Zahlt die private Zahlung vom {date} zurück: {amount}',
				repaymentTitle: 'Rückzahlung einer privaten Zahlung – keine Betriebseinnahme',
				repay: 'Rückzahlung verknüpfen …',
				repayPick: 'Verknüpfen',
				repayNone: 'Keine Gutschrift in den 180 Tagen um diese Zahlung.',
				titleIn: 'Privat (Irrläufer) – keine Betriebseinnahme',
				openIn: 'Noch nicht weitergeleitet: {amount} offen.',
				repaidByIn: 'Weitergeleitet am {date}: {amount}',
				repayIn: 'Weiterleitung verknüpfen …',
				repayNoneIn: 'Keine Überweisung in den 180 Tagen um diesen Eingang.',
				repaymentTitleOut: 'Weiterleitung eines privaten Eingangs – keine Betriebsausgabe',
				repaysOut: 'Leitet den privaten Eingang vom {date} weiter: {amount}',
				unlink: 'lösen',
				undo: 'Doch geschäftlich',
				noLegalForm:
					'Die Rechtsform ist noch nicht angegeben (Einstellungen → Buchhaltung). Bis dahin behandelt Belege die Zahlung wie bei UG/GmbH: auszugleichen durch eine Rückzahlung.',
				noClearing:
					'Für UG/GmbH fehlt noch das Verrechnungskonto Gesellschafter (Einstellungen → Buchhaltung); legt die Nummer mit dem Steuerberater fest.'
			},
			linkRefundTitle:
				'Diese Zahlung und eine in die andere Richtung – auf demselben oder einem anderen Konto – sind eine Belastung und ihre Erstattung. Voll erstattet braucht keine einen Beleg; bei einer Teilerstattung braucht die Belastung weiter ihren. Bleibt bei jedem Abgleich.',
			linkRefundNone: 'Keine Buchung in die andere Richtung innerhalb von 120 Tagen.',
			party: {
				from: 'Von',
				to: 'An',
				own: 'eigene',
				foreign: 'fremde Adresse',
				ownChip: 'eigene Wallet',
				unknownAddress: 'unbekannte Adresse',
				explorer: 'Explorer'
			},
			linkTransfer: 'Als Gegenbuchung verknüpfen …',
			twins:
				'{count} Buchungen mit genau diesem Betrag in der Gegenrichtung auf deinen anderen Konten, in den Tagen darum – und kein Verwendungszweck sagt, welche die Gegenbuchung ist. Verknüpfe die richtige von Hand.',
			linkTransferTitle:
				'Diese Zahlung und eine auf einem anderen deiner Konten oder Wallets sind die zwei Seiten einer eigenen Umbuchung (Konto 1360): keine braucht einen Beleg. Bleibt bei jedem Abgleich.',
			linkTransferSearch: 'Gegenbuchung suchen: Name, Zweck, Betrag …',
			linkTransferPick: 'Verknüpfen',
			linkTransferAi: 'KI-Vorschlag',
			linkTransferAiTitle:
				'Fragt dein Sprachmodell, welche dieser Buchungen die andere Seite ist: je Buchung Richtung, Betrag, Menge, Tag, Kontoart, Gegenpartei und Zweck – geschwärzt, ohne Adressen, IBANs und Hashes. Nur ein Vorschlag: Verknüpft wird erst mit deinem Klick.',
			linkTransferAiTitleLocal:
				'Fragt dein Sprachmodell auf diesem Rechner, welche dieser Buchungen die andere Seite ist: je Buchung Richtung, Betrag, Menge, Tag, Kontoart, Gegenpartei und Zweck – ungeschwärzt, weil nichts den Rechner verlässt. Nur ein Vorschlag: Verknüpft wird erst mit deinem Klick.',
			linkTransferAiTitleEnclave:
				'Fragt dein Sprachmodell in der attestierten Enklave, welche dieser Buchungen die andere Seite ist: je Buchung Richtung, Betrag, Menge, Tag, Kontoart, Gegenpartei und Zweck – ungeschwärzt – lesen kann es nur die geprüfte Enklave. Nur ein Vorschlag: Verknüpft wird erst mit deinem Klick.',
			linkTransferAiPick: 'KI-Vorschlag ({confidence}): {reason}',
			linkTransferAiNone: 'KI-Vorschlag: Keine dieser Buchungen ist die andere Seite.',
			linkTransferAiTake: 'Übernehmen',
			linkTransferAiDismiss: 'Verwerfen',
			linkTransferNone:
				'Keine Buchung in die andere Richtung auf einem anderen Konto innerhalb eines Monats.',
			bankFeeTitle:
				'Diese Buchung ist ein Entgelt der Bank; der Kontoauszug ist der Beleg. Der Abgleich merkt sich den Verwendungszweck (ohne Zahlen) auf diesem Konto und ordnet die nächste gleiche Buchung selbst ein. Unter Einstellungen → Gelerntes lässt es sich vergessen.',
			othersOut: 'Weitere Zahlungen an {name}',
			othersIn: 'Weitere Zahlungen von {name}',
			othersNone: 'Keine weiteren Zahlungen mit dieser Gegenpartei.',
			withoutReceipt: 'ohne Beleg',
			privateSearch: 'Im privaten Postfach suchen',
			privateHint:
				'Die Bridge sucht im ganzen Postfach nach „{text}“ und {amount} zwischen {from} und {to}. Gelesen werden nur die Treffer.',
			privateHintPurpose:
				'Die Bridge sucht im ganzen Postfach nach „{text}“ aus dem Verwendungszweck und {amount} zwischen {from} und {to}. Gelesen werden nur die Treffer.',
			privateHintAmount:
				'Die Bridge sucht im ganzen Postfach nach {amount} zwischen {from} und {to}. Gelesen werden nur die Treffer.',
			privateHintCrypto:
				'Die Bridge sucht im ganzen Postfach zwischen {from} und {to} nach dem Transaktions-Hash, der Adresse und der Menge{text} – das, was Bestätigungsmails von Krypto-Zahlungen nennen. Gelesen werden nur die Treffer.',
			privateHintCryptoText: ' sowie nach „{text}“',
			memoIn:
				'Ein Eingang mit Memo „{memo}“ ist meist deine eigene Auszahlung von einer Börse, bei der du das Memo selbst eingetragen hast – keine Zahlung an dich. Die zugehörige Börsenbuchung paart sich über den Transaktions-Hash, sobald die Börse diesen Zeitraum abgerufen hat.',
			privateSearching: 'Suche …',
			privateNone: 'Keine Treffer im privaten Postfach.',
			privateHits: '{count} Treffer',
			criteria: { text: 'Suchwort', sender: 'bekannter Absender', amount: 'Betrag' },
			privateLikely: 'Wahrscheinlich der Beleg',
			aiChoice: 'KI-Vorschlag',
			aiChoiceBusy: 'KI prüft …',
			aiChoiceTitle:
				'Die Bridge schickt dein eingestelltes Sprachmodell die Buchung (Gegenpartei, Verwendungszweck, Betrag, Tag) und bis zu 25 passende Belege mit Anbieter, Betrag, Datum, Rechnungsnummer und Kurzbeschreibung – geschwärzt. Es nennt den passenden Beleg; zuordnen tust du.',
			aiChoiceTitleLocal:
				'Die Bridge gibt deinem Sprachmodell auf diesem Rechner die Buchung (Gegenpartei, Verwendungszweck, Betrag, Tag) und bis zu 25 passende Belege mit Anbieter, Betrag, Datum, Rechnungsnummer und Kurzbeschreibung – ungeschwärzt, weil nichts den Rechner verlässt. Es nennt den passenden Beleg; zuordnen tust du.',
			aiChoiceTitleEnclave:
				'Die Bridge gibt deinem Sprachmodell in der attestierten Enklave die Buchung (Gegenpartei, Verwendungszweck, Betrag, Tag) und bis zu 25 passende Belege mit Anbieter, Betrag, Datum, Rechnungsnummer und Kurzbeschreibung – ungeschwärzt – lesen kann es nur die geprüfte Enklave. Es nennt den passenden Beleg; zuordnen tust du.',
			aiChoiceNone: '{model} hat {count} Belege geprüft ({seconds} s) und hält keinen für passend',
			aiChoiceModel: 'Das Sprachmodell',
			aiChoiceChecked: 'Welche {count} Belege wurden geprüft?',
			aiChoiceEmpty: {
				crypto:
					'Für eine Krypto-Zahlung kommen nur Belege in Frage, die ihren Hash, ihre Adresse oder ihre Menge nennen – keiner tut das. Das Sprachmodell wird deshalb nicht gefragt.',
				none: 'Kein ausgelesener Beleg in dieser Richtung – das Sprachmodell hätte nichts zu prüfen und wird nicht gefragt.'
			},
			aiSearch: 'Mit KI weitersuchen',
			aiSearching: 'KI sucht …',
			aiSearchTitle:
				'Die Bridge fragt dein eingestelltes Sprachmodell zweimal: 1. Gegenpartei und Verwendungszweck (geschwärzt) → Suchwörter und Absender-Domains. 2. Betreff, Absender-Domain, Anhangnamen und Eingangstag der Treffer (geschwärzt) → welche E-Mail der Beleg ist. Kein E-Mail-Text, keine vollständige Adresse.',
			aiSearchTitleLocal:
				'Die Bridge fragt dein Sprachmodell auf diesem Rechner zweimal: 1. Gegenpartei und Verwendungszweck → Suchwörter und Absender-Domains. 2. Betreff, Absender-Domain, Anhangnamen und Eingangstag der Treffer → welche E-Mail der Beleg ist. Ungeschwärzt, weil nichts den Rechner verlässt; kein E-Mail-Text, keine vollständige Adresse.',
			aiSearchTitleEnclave:
				'Die Bridge fragt dein Sprachmodell in der attestierten Enklave zweimal: 1. Gegenpartei und Verwendungszweck → Suchwörter und Absender-Domains. 2. Betreff, Absender-Domain, Anhangnamen und Eingangstag der Treffer → welche E-Mail der Beleg ist. Ungeschwärzt – lesen kann ihn nur die geprüfte Enklave; kein E-Mail-Text, keine vollständige Adresse.',
			aiSearchHint:
				'Kein klarer Treffer? Das Sprachmodell schlägt Suchwörter vor und beurteilt die Treffer – nur nach Betreff, Absender-Domain und Dateinamen, nie nach dem Text der E-Mails.',
			aiSummary: 'KI-Suche: Suchwörter {terms} · Absender {domains} · {count} Treffer',
			aiSent: 'Was an das Sprachmodell ging',
			aiPick: 'KI-Vorschlag ({confidence}): {reason}',
			aiConfidence: { high: 'sicher', medium: 'wahrscheinlich', low: 'unsicher' },
			privateMore: 'Weitere {count} Treffer anzeigen',
			privateMatched: 'passt: {criteria}',
			privateAttachments: 'Anhang: {names}',
			privateNoAttachment: 'ohne Anhang (der Text der E-Mail wird übernommen)',
			privateImport: 'Als Beleg übernehmen',
			privateImporting: 'Übernehme …',
			privateImported: 'Übernommen und ausgelesen.',
			hitOutcome: {
				here: 'Er ist dieser Zahlung zugeordnet.',
				linked: 'Dieser Zahlung zugeordnet – als deine Entscheidung ({score} Punkte).',
				elsewhere: 'Er ist schon einer anderen Zahlung zugeordnet (siehe unten).',
				unverified: 'Der Absender ist nicht bestätigt: unter Belege prüfen und freigeben.',
				none: 'Keiner seiner Belege lässt sich zuordnen (siehe unten).'
			},
			privateImportedUnverified:
				'Übernommen. Der Absender ist nicht bestätigt: unter Belege prüfen und freigeben.',
			privateDuplicate: 'Diesen Beleg gibt es schon in deinen Büchern.',
			receiptHere: 'ist dieser Zahlung zugeordnet',
			receiptElsewhere: 'zugeordnet zu {name} vom {date} – öffnen',
			receiptConfirmFirst: 'Absender erst unter Belege freigeben',
			receiptAssign: 'Dieser Zahlung zuordnen',
			receiptPoints: ' ({score} P.)',
			noBridge: 'Für die Suche die Bridge unter Integrationen koppeln.',
			paperless: {
				hint: 'Sucht im Volltext deines Paperless-ngx über die Bridge – mit dem Suchtext oben, sonst mit der Gegenpartei. Ein Treffer wird wie ein Upload übernommen, ausgelesen und dieser Zahlung zugeordnet.',
				search: 'In Paperless suchen: „{query}“',
				searching: 'Suche in Paperless …',
				none: 'Paperless findet dazu nichts. Anderen Suchtext oben eingeben.',
				known: 'schon in den Belegen',
				take: 'Übernehmen und zuordnen',
				taking: 'Übernehme …'
			},
			vendor: {
				income:
					'Ein Zahlungseingang: Der Beleg dazu ist deine eigene Ausgangsrechnung, nicht die Rechnung eines Anbieters. Lade sie oben hoch oder ordne sie zu.',
				noBridge: 'Dafür die Bridge unter Integrationen koppeln.',
				found:
					'Kundenportal „{name}“: holt die Rechnungen ab {since} über die Bridge und prüft, ob eine zu dieser Zahlung passt.',
				login: 'Bei {name} anmelden',
				fetch: 'Rechnungen holen bei {name}',
				fetching: 'Hole Rechnungen …',
				none: 'Für „{name}“ gibt es noch kein Kundenportal. Zeichne es einmal auf: anmelden, zu einer Rechnung klicken, herunterladen.',
				result: '{listed} Rechnungen gefunden · neu: {new} · schon vorhanden: {known}.',
				linked: ' Eine davon ist dieser Zahlung zugeordnet.',
				nothingFits: ' Keine der neuen Rechnungen passt nach Betrag und Datum zu dieser Zahlung.',
				fits: 'Passt zu dieser Zahlung: {vendor} · {amount} · {date}',
				assign: 'Dieser Zahlung zuordnen',
				assigned: 'Zugeordnet.',
				technical: [
					'Das Portal wird über seinen Namen oder seine Adresse zur Gegenpartei gefunden. Die Bridge holt die Rechnungen ab dem Monat vor der Buchung; neue werden verschlüsselt als Belege abgelegt, ausgelesen (wenn ein Sprachmodell eingerichtet ist) und laufen durch den normalen Abgleich.',
					'Passt eine nach Betrag, Datum und Anbieter (mindestens 40 Punkte), wird sie hier angeboten; zugeordnet wird sie erst auf deinen Klick, wie beim Hochladen.'
				]
			},
			portal: 'Portal öffnen',
			portalFromPurpose: 'aus dem Verwendungszweck',
			portalFromPartner: 'beim Partner gespeichert',
			upload: 'Beleg hochladen und dieser Zahlung zuordnen',
			uploadHint:
				'PDF oder Bild, auch per Drag & Drop hierher. Der Beleg wird wie unter Belege verschlüsselt abgelegt, ausgelesen und dieser Zahlung zugeordnet – als deine Entscheidung, auch bei wenigen Punkten.',
			uploading: 'Lege ab und lese aus …',
			uploaded: 'Zugeordnet: {vendor}',
			uploadedPoints: ' – {line}',
			uploadedDuplicate: ' (diesen Beleg gab es schon)',
			uploadElsewhere:
				'Diese Datei ist schon der Beleg „{vendor}“ einer anderen Zahlung: {booking}. Hier ist nichts zugeordnet und dort nichts geändert.',
			uploadElsewhereUnknown: 'einer Zahlung, die hier noch nicht angekommen ist',
			uploadElsewhereOpen: 'Andere Zahlung öffnen',
			uploadMove: 'Hierher umhängen – dort fehlt er dann',
			uploadMoved:
				'Umgehängt: Der Beleg gehört jetzt zu dieser Zahlung; die andere braucht wieder einen.',
			uploadUnsupported: 'Das ist kein PDF und kein Bild.',
			uploadTooLarge: 'Die Datei ist größer als 15 MB.',
			uploadReadFailed: 'Auslesen fehlgeschlagen: {error}',
			warn: {
				amount: 'Achtung: Der Beleg nennt {receipt}, die Zahlung {tx}.',
				'invoice-number': 'Achtung: Die Rechnungsnummer {number} steht nicht im Verwendungszweck.',
				unread:
					'Der Beleg ist nicht ausgelesen: Betrag und Rechnungsnummer ließen sich nicht prüfen.'
			},
			drop: 'Loslassen: Beleg dieser Zahlung zuordnen',
			folderCheck: 'Ordner jetzt prüfen',
			folderChecking: 'Prüfe den Ordner …',
			folderResult: 'Ordner: {count} neu eingelesen und abgeglichen.',
			folderWaiting:
				'{count} davon warten unter Belege → Neu aufs Auslesen („gleich auslesen“ ist aus, oder der Absender ist noch zu bestätigen).',
			folderImages: '{count} Bild(er) ohne Text: von Hand prüfen.',
			folderNothing: 'Ordner: nichts Neues.',
			folderDenied: 'Der Browser hat keinen Lesezugriff auf den Ordner erhalten.',
			folderHint:
				'Solange die App offen ist, prüft sie den freigegebenen Ordner jede Minute. Neue Dateien liest sie mit der KI nur aus, wenn „gleich auslesen“ beim Hochladen an ist.'
		}
	},
	integrationen: {
		help: {
			title: 'Was ist das, und wie richte ich es ein?',
			command: 'Im Terminal, im Ordner von Belege:',
			doc: 'Mehr dazu in der Doku',
			bridge: {
				what: 'Die Bridge ist ein kleines Programm auf deinem Rechner. Sie holt, was ein Browser nicht darf: die Bank über Hibiscus, das Postfach, das Sprachmodell, Kundenportale, Börse und Wallets.',
				how: 'Starte sie im Terminal und tipp den Kopplungscode, den sie zeigt, hier ein. Sie hört nur auf diesen Rechner.'
			},
			bank: {
				what: 'Zahlungen kommen aus Hibiscus (über die Bridge), über Enable Banking (Banken in Europa, über die Bridge) oder aus einer Kontoauszug-Datei im Format CAMT.053.',
				how: 'Die Datei geht sofort, ohne Bridge: im Online-Banking als CAMT.053 exportieren und hier hochladen. Für Hibiscus einmal das Setup im Terminal ausführen und die Konten freigeben. Für Enable Banking eine eigene Anwendung dort anlegen, pnpm setup:enablebanking ausführen, die Bank hier unten verbinden und die Konten mit pnpm setup:enablebanking -- --accounts freigeben.'
			},
			ki: {
				what: 'Ein Sprachmodell liest Anbieter, Betrag, Datum und Nummer aus Belegen und hilft an vier weiteren Stellen – immer nur auf Klick (✦).',
				how: 'Voreingestellt nimmt die Bridge ein lokales Modell mit Ollama: Es geht nichts hinaus – dazu raten wir. Ein Modell im Internet, etwa DeepSeek (China), nur, wenn du es bei pnpm setup:llm wählst; dann wird vor dem Senden geschwärzt, soweit Muster und Listen reichen. Le Space betreibt keine KI.',
				howHosted:
					'Hier antwortet eine gehostete Bridge. Sie nutzt nur ein Modell in LibertAIs attestierter Enklave, deren Attestierung sie vor jeder Anfrage prüft – kein anderes, auch kein lokales. Schlüssel, Modell und Pin der Enklave trägst du unter Integrationen → Bridge → „Einstellungen für die gehostete Bridge“ ein; sie gehen beim nächsten Start der VM mit. Le Space betreibt keine KI.'
			},
			kraken: {
				what: 'Belege liest dein Kraken-Konto nur lesend: Ledger, Bestände und Trades, je Asset ein Konto, in Euro zum Tageskurs.',
				how: 'Leg bei Kraken einen API-Key nur mit „Query Funds“ und „Query Ledger Entries“ an und gib ihn beim Setup im Terminal ein. Er landet im Schlüsselbund.'
			},
			wallets: {
				what: 'Eigene Krypto-Adressen als Konten, nur lesend über die Adresse: Überweisungen, Gebühren und Bestand, nie ein privater Schlüssel.',
				how: 'Chain wählen, Adresse eintragen, synchronisieren. Bei Bitcoin trägst du statt der Adresse den Kontoschlüssel (zpub, ypub oder xpub) ein. Dafür muss die Bridge laufen; ein Setup im Terminal brauchst du nicht, außer für Alchemy, wenn du es nutzen willst (setup:alchemy).'
			},
			aleph: {
				what: 'Aleph Cloud stellt keine Rechnungen aus. Belege erstellt je Konto und Monat einen Verbrauchsnachweis als Eigenbeleg.',
				how: 'Trag die Adresse des Aleph-Kontos ein oder lass eigene Ethereum-Adressen prüfen. Es wird nur gelesen, nichts signiert.'
			},
			geraete: {
				what: 'Dieselben Bücher auf Telefon und Rechner, direkt zwischen deinen Geräten synchronisiert. Ein Gerät bekommt sie erst, wenn es den Passkey beweist.',
				how: 'Synchronisation einschalten, dann das zweite Gerät per QR-Code hinzufügen. Optional treffen sich die Geräte nur im eigenen Netz, über einen Relay in deiner Bridge:'
			},
			backup: {
				what: 'Ein Backup der Bücher und jeder Belegdatei, versiegelt mit einem Schlüssel aus deinem Passkey, bei Aleph Cloud, bezahlt vom Aleph-Konto der Bridge. Zurück bekommst du es auf jedem Gerät mit zwei Dingen: demselben Passkey und der Adresse dieses Kontos (oder der CID des Backups).',
				how: 'Lass die Bridge einmal ihren Backup-Schlüssel erzeugen, lade Credits auf die angezeigte Adresse und klick hier auf „Jetzt sichern“; gibst du den Schlüssel dieses Browsers frei (Befehl unten), sichert er auch ohne laufende Bridge. Auf einem leeren Gerät: „Mit vorhandenem Passkey wiederherstellen“ und das Backup wählen. Liegt der Tresor bei Aleph (gefragt nach der ersten Sicherung, oder Einstellungen → Schlüssel), findet der Passkey allein Bücher und Backups; sonst hier die Adresse des Kontos eintragen. Kostenlos geht es ohne Aleph: „Backup herunterladen“ oder, in Chrome und Edge auf dem Computer, automatisch in einen Ordner – das läuft nur, solange die App offen ist. Zurück mit „Aus Datei wiederherstellen“, auch das nur mit einem Passkey dieser Bücher.'
			},
			portale: {
				what: 'Manche Rechnungen liegen nur im Kundenportal. Die Bridge holt sie mit einem eigenen Browser auf diesem Rechner.',
				how: 'Portal wählen oder ein eigenes einmal aufzeichnen. Die Zugangsdaten kannst du im Schlüsselbund hinterlegen:'
			},
			'rechnungs-app': {
				what: 'Die Rechnungs-App von Le Space erstellt Eigenbelege für Belege und erfährt, welche ihrer Rechnungen bezahlt sind.',
				how: 'Hier einschalten und mit der Rechnungs-App koppeln: per Einladung oder mit einem Vergleichscode auf beiden Seiten.'
			},
			zusammenarbeit: {
				what: 'Eine Person mit eigenem Passkey arbeitet in denselben Büchern, zuerst die Buchhaltung: zuordnen, Eigenbelege, Export, Backup. Sie bekommt die Schlüssel zum Lesen und Sichern, nie die Wurzel deiner Bücher, und schreibt unter ihrem eigenen Namen.',
				how: 'Die Buchhaltung erzeugt auf ihrem Gerät einen Beitrittscode und schickt ihn dir. Du fügst ihn hier ein und schickst die Antwort zurück; nur ihr Gerät kann sie öffnen.'
			},
			assistent: {
				what: 'Eine Lese-Freigabe der Bücher für eine Assistenz: ein Jahr, geschwärzt, mit Ablaufzeit.',
				how: 'Jahr und Dauer wählen, Freigabe erstellen und den gezeigten Befehl weitergeben. Dafür muss die Bridge laufen; die Freigabe lässt sich jederzeit beenden.'
			}
		},
		overview: {
			intro: 'Was mit Belege verbunden ist – und was dich gerade braucht.',
			countOk: 'verbunden',
			countNeeds: 'brauchen dich',
			countOff: 'nicht eingerichtet',
			needsTitle: 'Braucht dich',
			needKind: { err: 'Fehler', warn: 'Hinweis' },
			need: {
				bridgeOffline: 'die Bridge antwortet nicht. Läuft sie auf diesem Mac?',
				bridgeOfflineDevices:
					'die Bridge antwortet nicht – weder hier noch über ein eigenes Gerät. Ist dein Mac mit der Bridge an und verbunden?',
				bridgeOfflinePhone:
					'auf einem Telefon läuft keine Bridge. Gib die Bridge deines Rechners dort unter Geräte für eigene Geräte frei, und füge dieses Telefon als Gerät hinzu.',
				deviceRemoved:
					'dieses Gerät wurde auf einem anderen entfernt; die Synchronisation ist aus.',
				deviceError: 'die Synchronisation meldet einen Fehler.',
				consentEnded:
					'die Freigabe bei {bank} (Enable Banking) ist abgelaufen – neu freigeben, sonst kommen keine Umsätze mehr.',
				consentEnding:
					'die Freigabe bei {bank} (Enable Banking) endet am {date} – vorher erneuern.',
				neverSynced: '{name} ist eingerichtet, aber noch nie abgerufen.',
				krakenRefused: 'der letzte Abruf wurde abgelehnt. Meist hilft ein neuer API-Schlüssel.',
				walletHints: 'der letzte Abruf hat Hinweise hinterlassen (Wallets mit Hinweis: {count}).'
			},
			group: { basis: 'Grundlage', sources: 'Konten & Quellen', together: 'Zusammenarbeit' },
			groupHint: {
				basis: 'läuft auf diesem Rechner',
				basisViaDevice: 'läuft über deinen Mac',
				sources: 'woher Zahlungen und Belege kommen',
				together: 'andere Apps und Menschen'
			},
			name: {
				bridge: 'Bridge',
				ki: 'KI – Beleg-Auslesen',
				geraete: 'Eigene Geräte',
				backup: 'Backup',
				bank: 'Bank (Hibiscus, Kontoauszug)',
				kraken: 'Kraken (Börse)',
				wallets: 'Eigene Wallets',
				aleph: 'Aleph Cloud',
				mail: 'Postfach',
				paperless: 'Paperless-ngx',
				portale: 'Kundenportale',
				'rechnungs-app': 'Rechnungs-App',
				zusammenarbeit: 'Zusammenarbeit',
				assistent: 'Einblick für einen Assistenten'
			},
			state: {
				backedUp: 'gesichert',
				connected: 'verbunden',
				unpaired: 'nicht gekoppelt',
				nodeDown: 'erreichbar · Knoten nicht verbunden',
				reconnecting: 'verbindet neu …',
				error: 'Fehler',
				checking: 'wird geprüft',
				setUp: 'eingerichtet',
				attested: 'LibertAI vertraulich · Attestierung geprüft',
				notSetUp: 'nicht eingerichtet',
				on: 'an',
				off: 'aus',
				pending: 'ab dem nächsten Entsperren',
				removed: 'entfernt',
				none: 'keine',
				onDemand: 'bei Bedarf',
				paired: 'gekoppelt',
				notPaired: 'nicht gekoppelt',
				viaDevice: 'über deinen Mac'
			},
			line: {
				backup: 'Bücher und Belegdateien, versiegelt, bei Aleph Cloud',
				backupNone: 'Bücher und Belegdateien, versiegelt, bei Aleph Cloud',
				bridge: 'Auf diesem Mac; holt Umsätze, liest Belege, fragt Knoten',
				bridgeViaDevice:
					'Läuft auf deinem Mac; dieses Gerät nutzt sie über die Gerätesynchronisation',
				ki: 'Liest Anbieter, Betrag, Datum und Nummer aus Belegen',
				kiAttested: 'Liest Belege aus · {model} · zuletzt geprüft {time}',
				devicesOn: 'Dieselben Bücher auf deinen Geräten · {count} verbunden',
				devicesOff: 'Dieselben Bücher auf Telefon oder zweitem Rechner',
				bankAccounts: '{count} Konten in den Büchern',
				bankNone: 'Umsätze aus Hibiscus oder einer CAMT-Datei',
				kraken: 'Ledger, Bestände und Trades der Börse, nur lesend',
				wallets: '{count} Wallets, nur lesend über die Adresse',
				walletsNone: 'Krypto-Adressen als Konten, nur lesend',
				aleph: '{count} Konten mit Credits',
				alephNone: 'Hosting-Credits eigener Ethereum-Adressen',
				mail: 'Belege aus der Buchhaltungs-Adresse – unter Belege',
				paperless: 'Dokumente aus deinem Paperless-Archiv – unter Belege (pnpm setup:paperless)',
				portals: 'Rechnungen direkt aus Kundenkonten holen',
				invoiceApp: 'Eigenbelege mit deinem Nummernkreis und Firmenkopf',
				members: 'Die Buchhaltung arbeitet in denselben Büchern',
				assistant: 'Ein Jahr lesen lassen, geschwärzt, mit Ablauf'
			},
			when: 'zuletzt {when}',
			path: 'Pfad',
			back: 'Alle Integrationen',
			unknown: 'Diese Integration gibt es nicht.',
			settingsMoved: 'Firmenname, eigene IBANs, Regeln, DATEV und Kontenplan stehen unter'
		},
		invoiceApp: {
			title: 'Rechnungs-App',
			intro:
				'Koppel Belege mit deiner Rechnungs-App (Le Space Rechnungen). Dann kann sie für eine Zahlung ohne Beleg einen Eigenbeleg erstellen – mit ihrem Nummernkreis und deinem Firmenkopf –, und Belege ordnet ihn der Zahlung zu. Die Verbindung läuft über ein Relay und ist Ende zu Ende verschlüsselt; es gehen nur die Angaben dieser einen Zahlung hinüber.',
			start: 'Verbindung aufbauen',
			issued: {
				intro:
					'Deine ausgestellten Rechnungen kommen als eigene Rechnungen in die Belege, der Abgleich ordnet sie den Zahlungseingängen zu, und die Rechnungs-App erfährt, was bezahlt ist – nur Tag und Betrag, nie Konto oder Verwendungszweck.',
				sync: 'Rechnungen abgleichen',
				result:
					'{invoices} Rechnungen in der App, {added} neu übernommen, {paid} bezahlt; {reported} Zahlungsmeldungen an die App.',
				pdfLater:
					'{count} Rechnungen kamen noch nicht: ihr PDF geht nur über eine direkte Verbindung. Beim nächsten Abgleich noch einmal.',
				xml: '{count} XRechnungen übernommen: Das XML liegt als Original neben dem PDF.',
				xmlLater:
					'{count} XRechnungen kamen noch nicht: Sie sind zu groß für das Relay und gehen nur über eine direkte Verbindung. Beim nächsten Abgleich noch einmal.',
				xmlRefused:
					'{count} XRechnungen zu früher übernommenen Rechnungen hat die App nicht oder falsch geliefert. Die Belege bleiben; beim nächsten Abgleich noch einmal.',
				pairs:
					'{count} stornierte Rechnungen mit ihrem Storno verbunden: Sie heben sich auf und sind nicht mehr offen.',
				pairsSetAside:
					'{count} davon waren schon aussortiert und bleiben es. Sollen sie in den Export, öffne sie unter Belege und wähle „Wieder aufnehmen“.',
				unpaired:
					'{count} stornierte Rechnungen ohne eindeutiges Storno: Sie sind übernommen, aber nicht verbunden.',
				requested:
					'{count} nachträglich angefragte Rechnungen ihren Zahlungen zugeordnet; ein Eigenbeleg, der dort stand, ist abgehängt und bleibt gespeichert.'
			},
			offHint:
				'Erst wenn du hier klickst, geht Belege ins Netz: Es fragt api.aleph.im nach den Le-Space-Relays und verbindet sich mit einem; danach nur, solange eine Rechnungs-App gekoppelt ist; nach dem Entkoppeln geht Belege wieder vom Netz. Was dabei wer sieht, steht im Datenschutz-Dialog unter „Le-Space-Relays“.',
			starting: 'Verbindung wird aufgebaut …',
			failed: 'Die Verbindung konnte nicht aufgebaut werden:',
			invitation: 'Einladungslink aus der Rechnungs-App (Verbindungen → Einladung)',
			pair: 'Mit Einladung verbinden',
			peerId: 'Oder: Peer-ID der Rechnungs-App (Verbindungen → Diese App)',
			pairByCode: 'Per Code verbinden',
			showCode: 'Tippe diesen Code in der Rechnungs-App ein und stimme dort zu:',
			busy: 'Verbinde …',
			paired: 'Gekoppelt seit {since}.',
			unpair: 'Entkoppeln',
			ownPeerId: 'Peer-ID von Belege:'
		},
		title: 'Integrationen',
		bridge: {
			title: 'Bridge',
			check: 'Status prüfen',
			intro:
				'Die Bridge läuft auf diesem Rechner (127.0.0.1) und holt Umsätze aus Hibiscus. Konten, deren IBAN nicht freigegeben ist, verlassen sie nie.',
			checking: 'Prüfe …',
			online: 'Bridge erreichbar',
			paired: 'dieses Gerät ist gekoppelt',
			unpaired: 'nicht gekoppelt',
			viaDevice: 'über deinen Mac (eigenes Gerät)',
			viaStream: 'über ihren eigenen Knoten (Gerät dieser Bücher)',
			reconnecting:
				'verbindet neu … – ihr Knoten ist gerade nicht verbunden; Befehle warten kurz auf ihn.',
			nodeDown:
				'ihr Knoten ist gerade nicht verbunden – ihre Funktionen (Kurse, Konten, Belege) erreichen sie nicht. Die App wählt ihn neu an; sonst die Seite neu laden.',
			viaStreamHint:
				'Die Bridge ist ein Gerät dieser Bücher: Jedes deiner Geräte erreicht sie über die Relays, auch ohne offenen Browser am Rechner. Koppeln und Einrichten geschehen am Rechner.',
			invitation: 'Einladung der Bridge',
			pairInvitation: 'Über Einladung koppeln',
			invitationHint:
				'Die Einladung (web+ucep:pair?…) zeigt die Bridge beim Start im Terminal, solange sie noch kein Gerät der Bücher ist. Dieses Gerät gibt ihr einen eigenen Schlüssel, nie den Geräteschlüssel der Bücher. Danach erreicht sie jedes deiner Geräte über die Relays.',
			viaDeviceHint:
				'Dieses Gerät nutzt die Bridge deines Macs. Koppeln, Einrichten und Entkoppeln geschehen dort; hier gehen nur lesende Abfragen und das Auslesen hinüber.',
			onAPhone:
				'Hier läuft keine Bridge: Sie ist ein Programm auf deinem Rechner. Dieses Telefon nutzt sie über Gerätesync – am Rechner unter Geräte „Bridge dieses Rechners für eigene Geräte freigeben“ einschalten, dieses Telefon dort als Gerät hinzufügen, und den Belege-Tab am Rechner offen und entsperrt lassen.',
			noHibiscus: 'Hibiscus ist noch nicht eingerichtet',
			offline: 'Bridge nicht erreichbar',
			noneHere: 'Auf diesem Rechner antwortet keine Bridge',
			originRefused:
				'Die Bridge läuft, lässt diese Seite ({origin}) aber nicht herein: Sie steht nicht in ihrer Liste der erlaubten Seiten (appOrigins).',
			unknown: 'Status unbekannt',
			url: 'Bridge-Adresse',
			code: 'Kopplungscode',
			pair: 'Koppeln',
			codeHint: 'Den Code zeigt die Bridge beim Start im Terminal an ({when}).',
			codeHintPaired: 'schon ein Gerät gekoppelt: mit --pair neu starten',
			codeHintFirst: 'einmalig, 10 Minuten gültig',
			unpair: 'Kopplung lösen',
			unpairLocal: 'Kopplung mit der Bridge auf diesem Rechner lösen',
			unpairHostedOnly:
				'Die Bridge dieser Bücher ist die gehostete. Sie wird auf ihrer Karte gestoppt, nicht hier; auf diesem Rechner ist keine Bridge gekoppelt.',
			switchLocal: 'Stattdessen die Bridge auf diesem Rechner nutzen',
			switchLocalHint:
				'Auf diesem Rechner antwortet eine Bridge. Mit ihrem Kopplungscode wird sie die Bridge dieser Bücher. Die gehostete Bridge, ihre Einstellungen und ihre VM bleiben; wird die VM wieder entsperrt, ist sie wieder die Bridge der Bücher.',
			nodeNotPaired:
				'Per Code gekoppelt, aber der Netzknoten der Bridge ließ sich nicht koppeln: {error} Ohne ihn antwortet keine Funktion der Bridge. „Status prüfen“ versucht es noch einmal.',
			unpairOffline:
				'Die Bridge war nicht erreichbar: Die Kopplung ist nur auf diesem Gerät gelöst. Auf der Bridge entfernt `pnpm bridge -- --revoke-all` alle Kopplungen.',
			unpairElsewhere:
				'Diese Kopplung löst nur das Gerät, das die Bridge gekoppelt hat, oder der Rechner, auf dem die Bridge läuft. Hier wurde nichts geändert.'
		},
		bridgeStatus: {
			title: 'Welche Bridge antwortet?',
			hint: 'Grün: läuft und ist entsperrt. Gelb: läuft, wartet aber noch auf dich. Grau: nichts gestartet. Rot nur, wenn eine gekoppelte Bridge nicht antwortet.',
			name: {
				local: 'Dieser Rechner',
				aleph: 'Aleph-VM (AMD SEV-SNP)',
				near: 'Phala-VM über NEAR (Intel TDX)'
			},
			state: {
				local: {
					answers: 'antwortet',
					viaDevice: 'antwortet über dein eigenes Gerät',
					nodeDown: 'antwortet, Knoten nicht verbunden',
					reconnecting: 'verbindet neu …',
					silent: 'gekoppelt, antwortet nicht',
					none: 'keine Bridge hier'
				},
				aleph: {
					answers: 'entsperrt · vertraulich · antwortet',
					unlocked: 'entsperrt · vertraulich',
					silent: 'entsperrt, antwortet nicht',
					starting: 'entsperrt · startet noch',
					notUp: 'entsperrt, kam nicht hoch',
					locked: 'läuft · noch gesperrt',
					gone: 'Aleph führt sie nicht',
					stopped: 'gestoppt',
					none: 'keine VM'
				},
				near: {
					answers: 'attestiert · vertraulich · antwortet',
					unlocked: 'attestiert · vertraulich',
					silent: 'attestiert, antwortet nicht',
					pending: 'Auftrag läuft',
					none: 'keine VM'
				}
			},
			detail: {
				locked: 'Passphrase des Images unten eingeben und entsperren.',
				attested: 'zuletzt attestiert {date}',
				stopped: 'seit {date}',
				starting: 'Ihre Bridge startet noch; das dauert meist ein, zwei Minuten.',
				notUp: 'Was fehlt, steht unten bei der gehosteten Bridge.',
				localSilent: 'Läuft sie (pnpm bridge)?'
			}
		},
		hostedBridge: {
			title: 'Gehostete Bridge auf Aleph',
			intro:
				'Die Bridge in einer vertraulichen VM bei Aleph (AMD SEV-SNP). Dieser Browser prüft die Attestierung der VM: dass sie das veröffentlichte Image auf Alephs veröffentlichter Laufzeit startet und den Bücher-Schlüssel als Besitzer hat. Erst dann bekommt sie die Passphrase und ihren Schlüssel, und sie ist mit diesen Büchern gekoppelt. Le Space sieht dabei keinen Schlüssel.',
			instance: 'Hash der INSTANCE',
			passphrase: 'Passphrase des Images',
			unlock: 'Attestieren und entsperren',
			hint: 'Die Passphrase wird nirgends gespeichert. Nach einem Neustart der VM wieder hier entsperren.',
			attested: 'Gehostet, attestiert',
			attestedAt: 'zuletzt attestiert {date}',
			measurement: 'Messung:',
			ownImage: {
				title: 'Eigenes Bridge-Image',
				none: 'Noch keins: Die VM startet das gemeinsame Image von Le Space, dessen Passphrase du eintippst.',
				built:
					'Gebaut {date}. Der nächste Start nutzt es, und es entsperrt sich mit einer Passphrase, die nur deine Bücher kennen – du tippst keine ein.',
				store: 'Image (STORE):',
				older:
					'Dieses Image enthält eine ältere Bridge als diese Version von Belege. Baue es neu („Neu bauen“) und starte danach eine neue VM: Eine laufende VM behält das Image, mit dem sie gestartet ist.',
				build: 'Bridge-Image bauen',
				reserveShort:
					'Noch nicht möglich: Der Aleph-Schlüssel der Bücher hat {credits} Credits, Aleph verlangt vor dem Bau einen Tag Reserve, {needed} Credits. Verbraucht wird davon nur etwa eine Viertelstunde. Lade Credits auf diese Adresse:',
				reserveCheck: 'Neu prüfen',
				rebuild: 'Neu bauen',
				hint: 'Etwa 20 Minuten, dieses Fenster offen lassen. Ein geprüfter Build-Dienst (vertrauliche VM, AMD SEV-SNP) versiegelt das Image mit einer Passphrase aus deinen Büchern; danach wird er gelöscht. Bezahlt vom Aleph-Schlüssel der Bücher: der Build-Dienst etwa eine Viertelstunde, das Image (knapp 1 GB) solange es bei Aleph liegt. Aleph verlangt dafür einen Tag des Build-Dienstes als Reserve, etwa 2 Mio. Credits.',
				packageLater:
					'Ein eigenes Image gibt es vorerst nur, wenn der Aleph-Schlüssel der Bücher die VM bezahlt. Mit einem Paket von Le Space startet die VM das gemeinsame Image.',
				startHint:
					'Die VM startet dein eigenes Bridge-Image; der Browser leitet seine Passphrase aus deinen Büchern ab. Die Messung nennt den Aleph-Schlüssel der Bücher, und nur er entsperrt die VM. Aleph nimmt sie nur mit einem Tag Reserve.'
			},
			journey: {
				kicker: 'Eigenes Bridge-Image · ca. 16 Minuten',
				title: 'Dein Bridge-Image entsteht',
				tab: '{pct} % · Dein Bridge-Image entsteht',
				leave:
					'Dein Bridge-Image entsteht gerade. Wenn du die Seite jetzt verlässt, bricht der Bau ab.',
				minimize: 'Verkleinern',
				expand: 'Ansehen',
				close: 'Schließen',
				step: 'Schritt {n} von {of}',
				share: '{pct} % geschafft',
				left: 'noch ca. {minutes} Min.',
				endsAt: 'fertig gegen {time}',
				phone:
					'Am Telefon: Bleib in Belege, bis der Bau fertig ist. Der Bildschirm bleibt an; wechselst du zu einer anderen App, legt das Telefon den Tab nach ein paar Minuten schlafen, und der Bau bricht ab.',
				phoneTone:
					'Ein leiser Ton alle zwei Sekunden hält die Seite wach, auch wenn du kurz wechselst; die Medienanzeige führt zurück.',
				cameBack:
					'Die Seite war {seconds} s im Hintergrund. Bleib bitte hier, bis der Bau fertig ist.',
				keepOpen:
					'Dein Bildschirm bleibt an. Lass dieses Fenster offen – du kannst es verkleinern. Schließt du es, bricht der Bau ab und der Build-Dienst wird beim nächsten Öffnen gelöscht.',
				failedTitle: 'Der Bau ist abgebrochen',
				failedText:
					'Ein Build-Dienst, der schon lief, wird gelöscht. Du kannst es danach noch einmal versuchen.',
				stoppedAt: 'Abgebrochen bei Schritt {n} · {station}',
				doneTitle: 'Geschafft – dein Bridge-Image ist fertig!',
				doneText:
					'Versiegelt mit einer Passphrase, die nur deine Bücher kennen – nicht Le Space, nicht der Knoten. Der nächste Start nutzt dein Image.',
				attested: 'Verbindungen bestätigt: {count}',
				mib: '{got} von {size} MiB',
				rate: '{rate} MiB/s',
				attempt: 'Versuch {n} von {of}',
				retryNote:
					'Die Verbindung ist abgerissen – kein Problem: Dein Image ist schon da, nur das Hochladen läuft noch einmal.',
				fetched: '{pct} % abgeholt',
				flowTitle: 'Was gerade wohin fließt',
				evidenceTitle: 'Zum Nachprüfen',
				evidenceNone:
					'Sobald der Build-Dienst antwortet, steht hier, was die Hardware gemessen hat.',
				evidenceNoneStopped: 'Der Build-Dienst hat nicht geantwortet; es gibt nichts Gemessenes.',
				matches: 'stimmt',
				hardwareTitle: 'Die Hardware dahinter',
				hardware: {
					sev: 'AMD SEV-SNP: vertrauliche VMs',
					epyc: 'AMD-EPYC-Prozessoren'
				},
				stations: {
					wake: {
						label: 'Build-Dienst',
						duration: 'ca. 4 Min.',
						title: 'Dein persönlicher Build-Dienst wacht auf',
						text: 'Aleph startet eine vertrauliche VM (AMD SEV-SNP), signiert mit dem Aleph-Schlüssel deiner Bücher. Sie bekommt das öffentliche Bridge-Image, aber noch keine Passphrase.',
						mini: 'Dein Build-Dienst wacht auf'
					},
					check: {
						label: 'Echtheit',
						duration: 'wenige Sekunden',
						title: 'Echtheit bestätigt!',
						text: 'Der AMD-Prozessor bestätigt über einen Relay von Le Space: Hier läuft genau der veröffentlichte Code. Erst jetzt geht deine Passphrase auf die Reise.',
						mini: 'Echtheit wird bestätigt'
					},
					seal: {
						label: 'Siegel',
						duration: 'ca. 2 Min.',
						title: 'Dein Image wird versiegelt',
						text: 'Mit einer Passphrase, die der Browser aus deinen Büchern ableitet. Nicht Le Space, nicht der Knoten – nur deine Bücher kennen sie.',
						mini: 'Dein Image wird versiegelt'
					},
					fetch: {
						label: 'Abholen',
						duration: 'ca. 9 Min.',
						title: 'Dein Image kommt zu dir',
						text: 'Stück für Stück, über geprüfte Verbindungen. Le Space sieht nur verschlüsselte Bytes.',
						mini: 'Dein Image kommt zu dir'
					},
					store: {
						label: 'Abgelegt',
						duration: 'ca. 1–2 Min.',
						title: 'Sicher abgelegt',
						text: 'Der Aleph-Schlüssel deiner Bücher signiert dein versiegeltes Image, der Browser lädt es zu Aleph hoch, und Aleph bestätigt es. Danach wird der Build-Dienst gelöscht.',
						mini: 'Dein Image wird abgelegt'
					}
				},
				sub: {
					ask: 'Build-Dienst angefordert (V-PROGRAM, vom Schlüssel deiner Bücher signiert)',
					boot: 'Ein vertraulicher Knoten startet die VM des Build-Dienstes',
					answer: 'Der Build-Dienst meldet sich',
					relay: 'Verbindung über den Relay steht (er sieht nur Verschlüsseltes)',
					report: 'Bericht des AMD-Prozessors empfangen, Zertifikatskette von AMD geprüft',
					match: 'Messwert stimmt mit dem in Belege festgelegten überein',
					send: 'Passphrase verschlüsselt an genau diesen Build-Dienst geschickt',
					verify: 'Ausgangs-Image ausgepackt, SHA-256 geprüft',
					luks: 'Mit LUKS versiegelt – die Passphrase vergisst der Dienst danach',
					lanes: 'Mehrere Verbindungen parallel, jede einzeln von der Hardware bestätigt',
					bytes: 'Stücke kommen an',
					sign: 'Speicher-Nachricht (STORE) vom Schlüssel deiner Bücher signiert',
					upload: 'Versiegeltes Image zu Aleph hochgeladen',
					confirm: 'Aleph bestätigt die Ablage'
				},
				flow: {
					program: 'Auftrag für den Build-Dienst',
					report: 'Bericht des Prozessors',
					passphrase: 'Passphrase, verschlüsselt',
					pieces: 'Stücke deines versiegelten Images',
					image: 'Dein versiegeltes Image'
				},
				marks: {
					measuring: 'misst…',
					measured: 'gemessen',
					attested: 'Bericht geprüft',
					mismatch: 'stimmt nicht',
					sealing: 'Schlüssel kommt an',
					sealed: 'mit deinem Schlüssel versiegelt',
					lanes: '{count} Verbindungen geprüft',
					signing: 'signiert…',
					signed: 'von dir signiert',
					stored: 'gespeichert'
				},
				places: {
					browser: 'Dein Browser',
					relay: 'Le-Space-Relay',
					node: 'Vertraulicher Knoten',
					aleph: 'Aleph-Speicher'
				},
				evidence: {
					commit: 'Quelltext-Stand',
					plain: 'Ausgangs-Image (SHA-256)',
					expected: 'Erwarteter Messwert (in Belege)',
					vprogram: 'Build-Dienst (V-PROGRAM)',
					node: 'Knoten',
					relay: 'Relay',
					measured: 'Gemessen vom AMD-Prozessor',
					cid: 'Inhaltsadresse deines Images',
					store: 'Dein Image bei Aleph (STORE)'
				}
			},
			startHint:
				'Die VM gehört dem Aleph-Schlüssel der Bücher: Die Messung nennt ihn, und nur er entsperrt sie. Aleph nimmt sie erst mit einem Tag Reserve an.',
			payer: {
				title: 'Wer zahlt die VM?',
				lespace:
					'Le Space, aus dem Paket der Bücher: keine Wallet, keine Kryptowerte. Ein Konto von Le Space nur für diese Bücher zahlt die VM; der Schlüssel der Bücher startet und stoppt sie in dessen Auftrag. Le Space könnte sie auch stoppen, aber nicht entsperren.',
				books:
					'Der Aleph-Schlüssel der Bücher selbst: Aleph-Credits liegen auf seiner Adresse. Dann rechnet Le Space nichts ab.',
				unanswered:
					'Le Space Credits antworten gerade nicht: Ob ein Paket läuft und wie viele Stunden es noch hat, ist nicht bekannt. Aus dem Paket lässt sich so nicht starten. Aus dem eigenen Aleph-Schlüssel der Bücher wird nur gezahlt, wenn du das hier wählst.',
				askAgain: 'Erneut fragen',
				creditsOff: 'Für ein Paket Le Space Credits einschalten (Integrationen → Aleph).',
				plan: 'Paket {plan}: noch {hours} h.',
				noPlan: 'Noch kein Paket. Guthaben: {balance}. Ein Paket wird vom Guthaben bezahlt:',
				choose: '{plan} · {hours} h · {price}',
				buyTitle:
					'Monatspaket „{plan}“: {hours} Stunden VM je Monat für {price}, bezahlt aus dem Guthaben. Die erste Periode beginnt sofort; das Paket verlängert sich monatlich, solange das Guthaben reicht, und ist zum Ende der Periode kündbar (Integrationen → Aleph → Le Space Credits → „Verträge hier kündigen“).',
				buy: 'Jetzt kostenpflichtig buchen'
			},
			plans: {
				'bridge-s': 'Ab und zu',
				'bridge-m': 'Täglich',
				'bridge-always': 'Immer an'
			},
			node: 'Knoten',
			nodesLoading: 'Lade Alephs vertrauliche Knoten …',
			nodesNone: 'Gerade bietet kein Knoten bei Aleph eine vertrauliche VM an.',
			nodeTight: '{name} (wenig frei)',
			nodeUnverifiable: '{name} (zuletzt nicht prüfbar)',
			errorDetail: 'Die Meldung im Wortlaut: {detail}',
			start: 'Starten',
			running: 'VM läuft seit {date}',
			usage: '{hours} h, etwa {credits} Credits ({perHour} Credits/h)',
			usageHours: '{hours} h',
			stop: 'Stoppen',
			stopped: 'Gestoppt {date}',
			requestedBadge: 'Start angefragt',
			requested: 'Start bei Aleph angefragt {date}, noch nicht bestätigt',
			requestedHint:
				'Der Start ging an Aleph, die Antwort kam hier nicht mehr an. Die Bücher fragen Aleph, was daraus wurde. „Entsperren“ wartet auf die Bestätigung und macht dann weiter; „Stoppen“ beendet die VM oder verwirft die Anfrage, wenn Aleph sie nicht kennt.',
			notStarted: 'Der Start vom {date} kam bei Aleph nicht an: Es lief keine VM.',
			notStartedRefused: 'Aleph hat den Start vom {date} abgelehnt: Es lief keine VM.',
			startDiscarded:
				'Aleph kennt diese VM nicht: Die Anfrage ist verworfen, es ging nichts an Aleph.',
			startedAt: 'gestartet {date}',
			goneAtAleph:
				'Aleph führt diese VM nicht: Sie ist dort unbekannt, abgelehnt oder entfernt, und kein FORGET sagt, seit wann. Hier steht sie deshalb weder als laufend noch als entsperrt, und ihre Laufzeit wird nicht weitergezählt. „Stoppen“ vermerkt sie als beendet.',
			endGone: 'Als beendet vermerken',
			endedGone: 'Als beendet vermerkt: Aleph führt diese VM nicht, es ging kein FORGET hinaus.',
			stoppedItself: 'Hat sich {date} selbst beendet',
			autoStop: {
				title: 'Selbst beenden',
				intro:
					'Die VM kostet Credits, solange sie läuft. Hier wählst du, wann sie sich selbst beendet: nach einer Zeit ohne Auftrag eines Geräts, täglich zu einer Uhrzeit, oder beides – nie, während ein Auftrag läuft. Dieser Browser unterschreibt dafür ein FORGET genau dieser VM mit dem Schlüssel, der sie bezahlt; die VM schickt es an Aleph, wenn es so weit ist. Sie hält keinen Schlüssel.',
				idle: 'Nach Ruhe',
				idleOff: 'Nie',
				idleMinutes: '{minutes} Minuten',
				idleHours: '{hours} Stunden',
				idleOne: '1 Stunde',
				idleOther: 'Andere Dauer',
				idleCustom: 'Minuten ohne Auftrag ({min}–{max})',
				daily: 'Täglich um (leer: nie)',
				zone: 'Zeitzone: {zone}',
				postponed: 'Verschoben bis {date}',
				save: 'Speichern',
				saving: 'Speichert …',
				saved: 'Gespeichert.',
				savedHandedOver: 'Gespeichert und der laufenden VM übergeben.',
				savedNotHandedOver:
					'Gespeichert. Die laufende VM hat es noch nicht: {reason} Es gilt ab dem nächsten Entsperren.',
				off: 'Aus: die VM läuft, bis du sie stoppst.',
				defaultOff:
					'Vorerst aus, bis ein bezahlter Testlauf auf einem echten Knoten bestanden ist. Ein Image ohne diese Fähigkeit beachtet die Einstellung nicht.',
				ownerOnly: 'Nur ein Gerät des Besitzers kann das einstellen.',
				imageCannot: 'Das Image dieser VM kann sich noch nicht selbst beenden.',
				due: {
					idle: 'Beendet sich gegen {time}, wenn bis dahin kein Auftrag kommt.',
					schedule: 'Beendet sich gegen {time} (tägliche Uhrzeit).'
				},
				stopping: 'Beendet sich gerade selbst (seit {time}).',
				warning: {
					idle: 'Die gehostete Bridge beendet sich gegen {time}: seit einer Weile kam kein Auftrag.',
					schedule: 'Die gehostete Bridge beendet sich gegen {time} (tägliche Uhrzeit).'
				},
				differs: {
					notHanded: {
						member:
							'Diese VM hat die Einstellung nicht bekommen: Sie wurde auf dem Gerät eines Mitglieds entsperrt, das ihr FORGET nicht unterschreiben kann. Sie läuft, bis jemand sie stoppt.',
						limit:
							'Diese VM hat die Einstellung nicht bekommen: Beim Entsperren gingen schon so viele Zugangsdaten mit, wie sie auf einmal annimmt. Sie läuft, bis jemand sie stoppt.',
						other: 'Diese VM hat die Einstellung nicht bekommen. Sie läuft, bis jemand sie stoppt.'
					},
					outdated:
						'Diese VM hat noch die vorige Einstellung und beendet sich danach, nicht nach der hier gespeicherten.',
					'still-on':
						'In den Büchern ist „Selbst beenden“ aus, diese VM hat aber noch eine Einstellung und beendet sich danach.',
					fixOwner: '„Speichern“ übergibt ihr die Einstellung jetzt.',
					fixMember: 'Es gilt erst nach erneutem Entsperren auf einem Gerät des Besitzers.'
				},
				later: '1 Stunde später',
				laterFailed: 'Verschieben ging nicht: {reason}'
			},
			alreadyStopped:
				'Die VM war bereits gestoppt am {date}: Aleph hatte sie schon vergessen, es ging nichts mehr an Aleph.',
			alephUnknown:
				'Aleph antwortet gerade nicht: Ob die VM noch läuft, ist nicht bestätigt. Laufzeit und Credits sind vom Start bis jetzt gerechnet.',
			resume: 'Entsperren',
			download: {
				of: '{received} von {total} MB · {seconds} s · {host}',
				some: '{received} MB · {seconds} s · {host}',
				slow: 'Aleph liefert gerade langsam. Das liegt bei Aleph, nicht an deinen Büchern; die VM läuft so lange weiter.'
			},
			resumeHint:
				'Der Browser prüft erst die Attestierung der VM; die Passphrase wird nirgends gespeichert. Startet die VM nicht, hier stoppen und auf einem anderen Knoten neu starten.',
			locked:
				'Die VM läuft bei Aleph, ist aber noch gesperrt: Sie hat weder die Passphrase noch ihren Schlüssel und antwortet deshalb noch nicht. Gib die Passphrase des Images ein und entsperre sie.',
			notUp:
				'Die VM ist seit dem Entsperren nicht hochgekommen: Ihre Bridge hat sich bei diesem Gerät nicht gemeldet. Meist war die Passphrase des Images falsch – die VM nimmt sie an, öffnet ihre Platte damit aber nicht. Kopiere die Passphrase frisch und entsperre dieselbe VM noch einmal; das kostet nichts zusätzlich, sie läuft ohnehin. Hilft das nicht, hier stoppen und neu starten.',
			unlockAgain: 'Noch einmal entsperren',
			vmStart: {
				starting:
					'Die VM ist entsperrt, ihre Bridge startet noch: Das dauert nach dem Entsperren meist ein bis zwei Minuten. Solange antwortet sie diesem Gerät nicht.',
				nodeStuck:
					'Die Bridge in der VM läuft, ihr Knoten startet aber seit Minuten nicht – deshalb erreicht sie kein Gerät. An der Passphrase liegt es nicht, die Platte ist offen. Stoppe die VM und starte eine neue; ist dein eigenes Bridge-Image älter als diese Version von Belege, baue es vorher neu („Neu bauen“).',
				noRelay:
					'Die Bridge in der VM läuft, aber kein Relay hält seit Minuten eine Reservierung für ihren Knoten: Geräte erreichen sie nur direkt unter dem Namen der VM. Sieh im Menü „Netzwerk“ oben nach, ob ein Le-Space-Relay erreichbar ist.'
			},
			existing: 'Eine schon laufende VM entsperren',
			instanceHash: 'INSTANCE:',
			copy: 'Kopieren',
			copied: 'Kopiert',
			cancel: 'Abbrechen',
			paused:
				'Das Netz ist pausiert: Hier wird nichts abgefragt und nichts gestartet, entsperrt oder gebaut, bis du im Menü „Netzwerk“ oben fortsetzt.',
			pausedRunning:
				'Die VM läuft weiter und kostet weiter. Stoppen kannst du sie auch jetzt: Dafür wird nur Aleph angesprochen.',
			cancelled:
				'Abgebrochen. Die VM läuft weiter: „Entsperren“ versucht es wieder, „Stoppen“ hält sie an.',
			instances: {
				title: 'VMs des Aleph-Schlüssels der Bücher',
				loading: 'Frage Aleph nach den VMs der Bücher …',
				none: 'Aleph hält keine VM dieser Bücher.',
				error: 'Aleph hat die Liste der VMs nicht geliefert.',
				refresh: 'Aktualisieren',
				created: 'angelegt {date}',
				known: 'Die kennt Belege',
				pick: 'Zum Entsperren wählen',
				confirmStop:
					'Die VM {hash} stoppen? Aleph vergisst sie, ihr Knoten hält sie an; was in ihr lief, ist dann weg.'
			},
			phase: {
				node: 'Prüfe den Knoten …',
				payer: 'Hole die Freigabe von Le Space Credits …',
				requested: 'Aleph nimmt die VM an …',
				network: 'Der Knoten startet die VM, Port 443 …',
				boot: 'Die VM startet noch, versuche es gleich wieder …',
				bootTry: 'Versuch {attempt} von {tries}: Die VM antwortet noch nicht – {reason}',
				networkTry: 'Der Knoten startet die VM, Port 443 … (Versuch {attempt} von {tries})',
				waitWhy: 'Die VM antwortet noch nicht ({reason}), warte …',
				instance: 'Frage Aleph nach der INSTANCE …',
				runtime: 'Frage Aleph nach seiner SEV-SNP-Laufzeit …',
				bundle:
					'Lade Alephs SEV-SNP-Laufzeit (etwa 15 MB, nach dem ersten Mal aus diesem Browser) …',
				measure: 'Berechne die erwartete Messung …',
				attest: 'Prüfe die Attestierung der VM …',
				wait: 'Die VM antwortet noch nicht, warte …',
				unlock: 'Entsperre und kopple …',
				ownImage: {
					start:
						'Starte den Build-Dienst (ein V-PROGRAM, signiert mit dem Aleph-Schlüssel der Bücher) …',
					attest: 'Prüfe die Attestierung des Build-Dienstes …',
					build: 'Der Build-Dienst versiegelt das Image mit der Passphrase deiner Bücher …',
					fetch: 'Hole das versiegelte Image ab …',
					fetchOf: 'Hole das versiegelte Image ab: {received} von {total} MB …',
					sign: 'Unterschreibe das Image für Aleph …',
					upload: 'Lade das versiegelte Image zu Aleph hoch …',
					uploadOf: 'Lade das versiegelte Image zu {host} hoch ({total} MB) …',
					confirm: 'Warte, bis Aleph das Image bestätigt …'
				}
			},
			band: {
				title: 'NEAR Hackathon 2026',
				text: 'Dieses Projekt ist während des Hackathons entstanden.',
				small: 'PILOTBETRIEB · AGPL-3.0',
				close: 'Hinweis schließen'
			}
		},
		nearBridge: {
			title: 'Gehostete Bridge auf Phala, über NEAR',
			intro:
				'Die Bridge in einer vertraulichen VM (Intel TDX) bei Phala, gestartet und gestoppt über einen Vertrag auf NEAR. Der Vertrag prüft die Attestierung der VM – die Signatur der Hardware, das gemessene Image und die Maschine –, und erst dann versiegelt dieser Browser, womit die Bridge startet, an den eigenen Schlüssel der VM: ihren Schlüssel dieser Bücher, ihren eigenen Peer-Schlüssel, die Relays und deine Geräte. Im selben Schritt ist sie mit diesen Büchern gekoppelt. Le Space startet die VM und sieht keinen Schlüssel.',
			testnet:
				'NEAR-Testnet, ein Prototyp für den NEAR-Hackathon: nur Testdaten. Eine Test-VM läuft höchstens eine Stunde, und es laufen nur wenige zugleich; ist das Kontingent des Tages verbraucht, sagt der Start es.',
			account: 'NEAR-Konto der Bücher',
			balance: 'Guthaben',
			paused:
				'Das Netz ist pausiert: Hier wird nichts abgefragt und nichts gestartet, bis du im Menü „Netzwerk“ oben fortsetzt.',
			pausedRunning:
				'Die Bridge läuft weiter. Stoppen kannst du sie auch jetzt: Dafür wird nur NEAR angesprochen.',
			notFunded: 'noch nicht aufgeladen',
			fund: 'Schick diesem Konto etwas Testnet-NEAR (0,1 reicht). Es bezahlt das Gas und einmalig 0,01 NEAR Speicher beim Vertrag.',
			state: 'Bridge',
			attested: 'läuft, attestiert',
			pending: 'Anfrage offen: {kind}',
			start: 'Starten und koppeln',
			stop: 'Stoppen',
			stopping: 'Wird gestoppt: Der Vertrag vergisst die VM, Le Space löscht sie …',
			refresh: 'Aktualisieren',
			phase: {
				requested: 'auf NEAR angefragt',
				provisioned: 'VM bereitgestellt',
				booting: 'startet',
				attested: 'attestiert',
				secretsHandedOver: 'gekoppelt'
			}
		},
		hostedSettings: {
			title: 'Einstellungen für die gehostete Bridge',
			intro:
				'Womit eine gehostete Bridge – bei Aleph oder bei Phala über NEAR – neben ihrer Kopplung startet: Mail, Kraken, Paperless, Alchemy, Enable Banking und ein Sprachmodell in LibertAIs attestierter Enklave. Versiegelt in diesen Büchern gehalten und bei jedem Start nur an eine VM übergeben, deren Attestierung hält. Die Bridge auf diesem Rechner behält ihre eigenen und läuft weiter. Nicht hier: Hibiscus (bleibt auf deinem Rechner), jedes andere Sprachmodell (eine gehostete Bridge nutzt nur eines in der Enklave, deren Attestierung sie vor jeder Anfrage prüft) und Portale (eine gehostete Bridge hat keinen Browser zum Anmelden).',
			kept: 'Für die gehostete Bridge gehalten: {names}.',
			none: 'Noch nichts für die gehostete Bridge gehalten: Sie startet gekoppelt, ohne Konten.',
			viewHint:
				'Was gehalten wird. Geheimes – Passwörter, Schlüssel, Tokens – wird nie wieder angezeigt, nur dass es gespeichert ist. Neu eintragen überschreibt.',
			secretPart: 'Geheimer Teil',
			secretKept: 'gespeichert',
			secretMissing: 'fehlt',
			field: {
				host: 'IMAP-Server',
				port: 'Port',
				user: 'Benutzer',
				accountingAddress: 'Adresse der Buchhaltung',
				model: 'Modell',
				itemHash: 'Item-Hash der Enklave',
				measurement: 'Messung der Enklave',
				baseUrl: 'Adresse'
			},
			takeOver: 'Von der Bridge auf diesem Rechner übernehmen',
			takeOverHint:
				'Die gekoppelte Bridge gibt ihre Konten und Einstellungen über den Stream an dieses Gerät – nur an das Gerät, das sie gekoppelt hat –, und sie werden hier versiegelt gehalten. Mach das, bevor eine gehostete Bridge die Bridge der Bücher wird.',
			takeOverHosted:
				'Geht gerade nicht: Die Bridge der Bücher ist jetzt eine gehostete. Die Frage ginge an die VM, nicht an diesen Rechner, und brächte nichts Neues. Trag die Werte unten von Hand ein – oder kopple zuerst wieder die Bridge auf diesem Rechner und übernimm dann.',
			forget: 'Vergessen',
			forgetConfirm:
				'Die für die gehostete Bridge gehaltenen Einstellungen vergessen? Die Bridge auf deinem Rechner behält ihre eigenen.',
			mail: 'Mail (IMAP)',
			mailHost: 'IMAP-Server',
			mailPort: 'Port',
			mailUser: 'Benutzer',
			mailAccounting: 'Adresse der Buchhaltung (optional)',
			password: 'Passwort',
			apiKey: 'API-Schlüssel',
			apiSecret: 'API-Secret',
			apiToken: 'API-Token',
			paperlessUrl: 'Adresse von Paperless (https://…)',
			keep: 'Für die gehostete Bridge halten',
			saved: 'Versiegelt gehalten. Es geht beim nächsten Start mit.',
			savedRunning:
				'Versiegelt gehalten. Eine laufende VM bekommt es erst bei ihrem nächsten Start: stoppen und wieder starten.',
			llm: 'KI in LibertAIs attestierter Enklave',
			llmHint:
				'Kommt mit, wenn du von der Bridge auf diesem Rechner übernimmst und sie mit pnpm setup:llm an LibertAI vertraulich gebunden ist. Oder hier eintragen: Schlüssel, Modell und den Pin der Enklave (Item-Hash und Messung, aus llm.tee in der bridge.json dieses Rechners). Die gehostete Bridge prüft die Enklave vor jeder Anfrage gegen diesen Pin und schickt sonst nichts.',
			llmModel: 'Modell',
			llmItemHash: 'Item-Hash der Enklave',
			llmMeasurement: 'Messung der Enklave',
			othersHint:
				'Enable Banking, CoinGecko, ein Blockscout-Schlüssel und der Bitcoin-Schlüssel aus ihrem Schlüsselbund kommen mit, wenn du von der Bridge auf diesem Rechner übernimmst. Bitcoin-Schlüssel, die du in der App eingetragen hast, brauchen das nicht: Sie gehen bei jedem Abruf mit.'
		},
		hibiscus: {
			title: 'Hibiscus',
			none: 'Keine freigegebenen Konten.',
			reload: 'Neu laden',
			lastSync: 'zuletzt {date}',
			balanceOn: 'am {date}',
			sync: 'Jetzt synchronisieren',
			syncing: 'Synchronisiere …',
			syncHint: 'Beim ersten Mal die letzten 90 Tage, danach ab der letzten Synchronisierung.',
			fromLabel: 'Ab Datum (optional)',
			syncHintFrom:
				'Holt alle Umsätze ab diesem Tag, soweit Hibiscus sie von der Bank abgerufen hat. Schon vorhandene werden nicht doppelt angelegt.'
		},
		enableBanking: {
			title: 'Über Enable Banking',
			intro:
				'Für Banken ohne Hibiscus: Enable Banking, ein Kontoinformationsdienst mit EU-Lizenz, liest nach deiner Freigabe bei der Bank Konten und Umsätze. Die Bridge spricht mit deiner eigenen Enable-Banking-Anwendung; dein Bank-Passwort gibst du nur auf der Seite der Bank ein.',
			needsBridge: 'Braucht die gekoppelte Bridge.',
			needTitle: 'Was du brauchst:',
			need1:
				'Eine eigene Anwendung bei Enable Banking (Control Panel, Umgebung „Production“): Sie gibt dir eine Application-ID und eine private Schlüsseldatei. Verbinde dort deine Konten („Link accounts“) – dann ist sie im eingeschränkten Modus aktiv, für genau diese Konten.',
			need2: 'Als Redirect-URL der Anwendung eingetragen:',
			need3: 'Im Terminal, im Ordner von Belege:',
			kind: { business: 'Geschäftskonto', personal: 'Privatkonto' },
			kindLabel: 'Kontoart',
			validUntil: 'freigegeben bis {date}',
			renew: 'Erneuern',
			unlink: 'Trennen',
			unlinkConfirm:
				'Die Verbindung zu {bank} trennen? Enable Banking beendet die Freigabe; schon geholte Umsätze bleiben in den Büchern.',
			leavesTitle: 'Was dabei hinausgeht',
			leaves: [
				'An Enable Banking: welche Bank du verbindest, deine Konten dort (IBAN, Name, Währung) und die Umsätze der Konten, die du freigibst und holst. Sie laufen über seine Server; dazu die IP-Adresse dieses Rechners.',
				'An deine Bank: deine Anmeldung und die Freigabe, auf ihrer eigenen Seite. Dein Bank-Passwort sehen weder Belege noch die Bridge.',
				'Nicht: Belege, Buchungen aus anderen Quellen, irgendetwas aus deinen Büchern. Der Browser spricht nie mit Enable Banking, nur die Bridge.'
			],
			technical: [
				'Nur die Bridge spricht mit api.enablebanking.com. Jede Anfrage ist mit dem privaten Schlüssel deiner Anwendung signiert (RS256-JWT, zehn Minuten gültig, kid = Application-ID); umgeleitet wird nicht, Zeit und Antwortgröße sind begrenzt.',
				'Schlüssel und Sitzungen liegen verschlüsselt (AES-256-GCM) in enablebanking.sealed neben bridge.json; den Schlüssel dazu hält der macOS-Schlüsselbund bzw. die Windows-Anmeldeinformationsverwaltung.',
				'Die Bank schickt den Browser mit einem Einmal-Code zurück auf /integrationen/bank/verbunden. Die Seite nimmt ihn sofort aus der Adresse; die Bridge nimmt ihn nur für eine Freigabe an, die sie selbst begonnen hat, einmal und binnen 30 Minuten. Ohne den Schlüssel ist er wertlos.',
				'Konten verlassen die Bridge nur mit freigegebener IBAN-Endung; die App bekommt von der IBAN nur die letzten vier Stellen und einen Hash. Geholt wird nur auf deinen Klick. Eine Freigabe gilt höchstens 180 Tage; „Trennen“ beendet sie bei Enable Banking.'
			],
			afterLink:
				'Auf der Seite Bank legst du fest, welche Konten in die Bücher kommen, und holst ihre Umsätze.',
			staysInBridge: 'Bleibt in der Bridge: nicht freigegeben.',
			continuesCamt:
				'Führt das Konto aus der Kontoauszug-Datei fort – ab dem Tag nach ihrer letzten Buchung.',
			lastFetch: 'zuletzt geholt am {date}',
			maybeHibiscus:
				' Ein Hibiscus-Konto endet ebenso – holt Hibiscus es schon, entsteht es doppelt.',
			fetch: 'Umsätze holen',
			fetching: 'Hole Umsätze …',
			fetchHint:
				'Beim ersten Mal die letzten 90 Tage, danach ab einer Woche vor dem letzten Abruf. Banken erlauben nur wenige Abrufe am Tag – geholt wird nur auf diesen Klick.',
			pending: ' {count} vorgemerkte Umsätze kommen, sobald die Bank sie bucht.',
			incomplete: ' Nicht alle Seiten geholt – noch einmal holen.',
			noneAllowed:
				'Noch verlässt kein Konto die Bridge. Welche Konten in die Bücher dürfen, legst du im Terminal fest:',
			country: 'Land',
			bank: 'Bank',
			bankPlaceholder: '{count} Banken – Namen tippen',
			start: 'Bei der Bank freigeben',
			going: 'Weiter zur Bank …',
			startHint:
				'Du gehst zur Seite deiner Bank, meldest dich dort an und gibst Lesezugriff für {days} Tage frei. Danach kommst du hierher zurück und entsperrst Belege noch einmal.',
			returned: {
				title: 'Bank verbunden?',
				working: 'Die Antwort der Bank geht an die Bridge …',
				linked: '{bank} ist verbunden: {count} Konten.',
				refused:
					'Die Bank hat keine Freigabe erteilt – abgebrochen oder abgelehnt. Nichts ist verbunden.',
				notOurs:
					'Diese Antwort gehört nicht zu der Freigabe, die in diesem Tab begonnen wurde. Nichts ist verbunden; starte die Freigabe noch einmal.',
				notPaired: 'Dieses Gerät ist nicht mit der Bridge gekoppelt.',
				none: 'Hier ist keine Antwort einer Bank angekommen.',
				pasteLabel:
					'Wenn die Bank dich auf eine andere Adresse geschickt hat (etwa beim Entwickeln auf localhost): die ganze Adresse aus der Adresszeile hier einfügen.',
				pasteUse: 'Antwort übernehmen',
				pasteInvalid: 'Diese Adresse enthält keine Antwort einer Bank.',
				back: 'Zur Seite Bank'
			}
		},
		cards: {
			title: 'Firmenkreditkarten',
			intro:
				'Jede Karte ist ein eigenes Konto: Ihre Abrechnung (CSV des Kartenherausgebers) wird Zeile für Zeile zu Zahlungen, die Belege wie jede Zahlung finden – von der Firma bezahlt, in den Euro, die die Karte belastet hat. Die Datei wird nur hier im Browser gelesen.',
			add: 'Karte hinzufügen',
			name: 'Name der Karte',
			last4: 'Letzte 4 Ziffern',
			save: 'Karte anlegen',
			choose: 'Abrechnung einlesen (CSV) …',
			lines: '{count} Umsätze',
			previewTitle: 'Abrechnung für {name}',
			mappingHint:
				'Die Spalten sind nach ihren Namen erkannt. Passt eine nicht, wähl sie hier; die Wahl gilt auch für die nächste Abrechnung dieses Formats.',
			field: {
				date: 'Belegdatum',
				postingDate: 'Buchungsdatum',
				description: 'Händler / Text',
				amount: 'Betrag (EUR)',
				debit: 'Belastung',
				credit: 'Gutschrift',
				currency: 'Währung',
				originalAmount: 'Originalbetrag',
				originalCurrency: 'Originalwährung',
				rate: 'Kurs',
				reference: 'Referenz'
			},
			invert: 'Belastungen stehen in der Datei als positive Beträge',
			settlement: 'Ausgleich vom Bankkonto',
			summary:
				'{count} Umsätze · Belastungen {out} · Gutschriften {in} · {skipped} Zeilen übersprungen (ohne Datum, Betrag oder in anderer Abrechnungswährung)',
			import: 'Importieren',
			cancel: 'Abbrechen',
			imported: '{name}: {new} neu, {skipped} schon vorhanden.',
			error: {
				name: 'Die Karte braucht einen Namen.',
				last4: 'Bitte die letzten 4 Ziffern der Karte.',
				noTable: 'In dieser Datei steht keine Tabelle mit Datum und Betrag.',
				ambiguousDates:
					'Die Datumsangaben in dieser Datei können Tag/Monat oder Monat/Tag sein, und keine davon entscheidet es (kein Tag über 12). Nichts wird eingelesen: die Abrechnung mit ISO-Datum (2026-01-31) oder über einen längeren Zeitraum exportieren, oder beim Kartenaussteller nachfragen, in welcher Reihenfolge die Datei das Datum schreibt.',
				mixedDates:
					'Die Datumsangaben in dieser Datei stehen teils als Tag/Monat, teils als Monat/Tag. Nichts wird eingelesen: die Abrechnung beim Kartenaussteller neu exportieren.'
			},
			adviser:
				'Das Sachkonto der Karte trägst du unter Einstellungen → Buchhaltung ein, wie bei einem Bankkonto; welches, klärst du mit der Steuerberatung.'
		},
		camt: {
			choose: 'Kontoauszug wählen …',
			reading: 'Lese Kontoauszug …',
			title: 'Kontoauszug importieren (CAMT.053)',
			intro:
				'Für Banken ohne Hibiscus-Anbindung (etwa Revolut): die CAMT.053-Datei des Kontoauszugs. Sie wird nur hier im Browser gelesen.',
			pending: ' · {count} vorgemerkt (nicht importiert)'
		},
		ki: {
			title: 'KI – Beleg-Auslesen',
			simple:
				'Die KI liest nur Belege aus: Anbieter, Betrag, Datum, Rechnungsnummer. Die Zuordnung zu Zahlungen macht die App selbst, nachvollziehbar nach Punkten.',
			keyWhere:
				'Der API-Key liegt nur im Schlüsselbund der Bridge – ändern mit pnpm setup:llm. Er kommt nie in den Browser.',
			keyWhereHosted:
				'Hier antwortet eine gehostete Bridge. Ihr API-Key wird versiegelt in diesen Büchern gehalten und beim Start nur an eine VM übergeben, deren Attestierung hält – ändern unter „Einstellungen für die gehostete Bridge“, dann die VM stoppen und wieder starten. Angezeigt wird er nie wieder.',
			hostedNoModel: 'Für die gehostete Bridge ist kein Sprachmodell eingerichtet.',
			hostedNoModelHow:
				'Sie nimmt nur ein Modell in LibertAIs attestierter Enklave an. Schlüssel, Modell und Pin der Enklave trägst du hier ein:',
			hostedNoModelRestart:
				'Danach die VM stoppen und wieder starten: Das Modell kommt erst bei ihrem nächsten Start mit.',
			keyMissingHosted: 'fehlt – unter „Einstellungen für die gehostete Bridge“ eintragen',
			authServNoneHosted: 'nicht gesetzt',
			technicalHosted: [
				'Die gehostete Bridge schickt die Textebene eines PDFs (oder den Text einer E-Mail) nur an ein Modell in LibertAIs attestierter Enklave. Vor jeder Anfrage prüft sie die Attestierung der Enklave gegen den Pin (Item-Hash und Messung); hält sie nicht, wird nichts gesendet. Was gesendet wurde, steht beim Beleg unter „An die KI gesendet“.',
				'Die Antwort wird geprüft (Brutto da, Währung ISO, Daten gültig, Netto + USt = Brutto). Fällt sie durch oder bricht sie ab, fragt die Bridge ein zweites Mal.',
				'Schlüssel, Modell und Pin stehen versiegelt in diesen Büchern und gehen beim Start nur an eine VM, deren Attestierung hält. Keine Antwort der Bridge enthält den Schlüssel – ihr Status sagt nur „da“ oder „fehlt“.'
			],
			ollama: {
				title:
					'Anleitung: lokal mit Ollama lesen – die Voreinstellung; nichts verlässt den Rechner',
				intro:
					'Voreingestellt liest ein Modell auf deinem Rechner die Belege, kein Anbieter im Internet. Kostenlos, aber langsamer: auf einem Intel-Mac etwa zwei Minuten pro Beleg.',
				steps: [
					'Ollama von ollama.com/download installieren und starten.',
					'Das Modell laden – voreingestellt, für 16 GB Arbeitsspeicher: ollama pull qwen3:4b-instruct-2507-q4_K_M (2,5 GB); ab 32 GB, das besser liest: qwen3:30b-a3b-instruct-2507-q4_K_M (18 GB).',
					'Größeren Kontext und längeres Vorhalten setzen (launchctl setenv OLLAMA_CONTEXT_LENGTH 16384 und OLLAMA_KEEP_ALIVE 2h), dann Ollama neu starten.',
					'pnpm setup:llm: 1 (Ollama), dann Enter für die Voreinstellungen (oder der Name des größeren Modells) – kein API-Key. Dann die Bridge neu starten.',
					'Unter „Speicher und KI“ die gleichzeitigen KI-Anfragen je Lauf auf 1 stellen.'
				],
				doc: 'Die ganze Anleitung, mit Messwerten und Hilfe bei Fehlern'
			},
			ollamaMissing: {
				unreachable:
					'Ollama ist auf diesem Rechner nicht installiert oder läuft nicht. Bis dahin wird nichts mit KI gelesen – und kein Modell im Internet stattdessen genommen.',
				modelMissing: 'Ollama läuft, aber das Modell {model} ist noch nicht geladen.',
				steps: [
					'Ollama installieren: ollama.com/download (auf dem Mac auch: brew install --cask ollama).',
					'Das Modell laden: ollama pull {model}',
					'Ollama starten (die App, oder ollama serve), dann die Bridge neu starten (pnpm bridge).'
				],
				stepsModel: [
					'Das Modell laden: ollama pull {model}',
					'Dann die Bridge neu starten (pnpm bridge).'
				]
			},
			defaultQuestion: {
				title: 'DeepSeek (China) liest deine Belege – weil es bisher voreingestellt war.',
				text: 'Voreingestellt ist jetzt ein Modell auf diesem Rechner (Ollama): Kein Belegtext verlässt ihn. Wechseln, oder DeepSeek bewusst behalten? Die Bridge merkt sich die Antwort und fragt nicht wieder.',
				local: 'Zum lokalen Modell wechseln',
				keep: 'DeepSeek bewusst behalten',
				failed: 'Die Bridge hat die Antwort nicht angenommen: {error}'
			},
			restartNeeded:
				'Auf Ollama auf diesem Rechner umgestellt – die Bridge neu starten (pnpm bridge), damit es gilt. Geschwärzt wird, bis pnpm setup:llm gesagt wird, dass das Modell hier läuft.',
			providerWho: 'Wo es läuft',
			providerLocal: '{name} – auf diesem Rechner',
			providerCountry: '{name} – {country}',
			providerCountryUnknown: '{name} – Land unbekannt',
			keyNotNeeded: 'nicht nötig – das Modell läuft auf diesem Rechner',
			noBridge: 'Die Bridge ist nicht gekoppelt: Einstellungen erst nach dem Koppeln sichtbar.',
			silent: 'Gerade antwortet keine Bridge – deshalb steht hier kein Status des Auslesens.',
			silentWhich: {
				aleph:
					'Diese Bücher erwarten die gehostete Bridge bei Aleph. Läuft ihre VM nicht oder ist sie noch gesperrt: starten und entsperren unter',
				near: 'Diese Bücher erwarten die gehostete Bridge bei Phala (über NEAR). Läuft sie nicht: starten unter',
				local:
					'Diese Bücher erwarten die Bridge auf einem Rechner. Dort starten (pnpm bridge), dann den Status prüfen unter'
			},
			silentWhere: 'Integrationen → Bridge',
			keptModel:
				'Für die gehostete Bridge gehalten: LibertAI, vertraulich – {model}, Pin {item}. Geht beim nächsten Start der gehosteten Bridge mit.',
			attestedDetail: '{model} · zuletzt geprüft {time}',
			unreachable: 'Die Bridge sagt nichts über das Auslesen (ältere Version?): {error}',
			retry: 'Status prüfen',
			provider: 'Anbieter (Host)',
			models: 'Modelle',
			modelsValue: '{primary}, beim zweiten Versuch {fallback}',
			key: 'API-Key',
			keyOk: 'eingerichtet ✓',
			keyMissing: 'fehlt – pnpm setup:llm',
			redaction: 'Schwärzung',
			redactionOn: 'an – Namen, IBANs und Adressen werden vor dem Senden geschwärzt',
			redactionOff: 'aus – das Modell läuft auf diesem Rechner, es geht nichts hinaus',
			redactionOffEnclave:
				'aus – das Modell läuft in der attestierten Enklave; lesen kann den Text nur sie',
			terms: 'Schwärzungsbegriffe',
			authServ: 'Server-Kennung (Absenderprüfung)',
			authServNone: 'nicht gesetzt – pnpm setup:mail',
			authServNoneHint:
				'Ohne Kennung zählt der oberste Authentication-Results-Header der E-Mail (der deines Servers). Mit Kennung nur Header genau dieses Servers.',
			notSetUp: 'nicht eingerichtet – pnpm setup:llm, dann die Bridge neu starten',
			last: 'Zuletzt ausgelesen',
			lastNone: 'noch nie',
			totals: 'Bisher',
			totalsValue: '{calls} Aufrufe · {tokens} Tokens',
			totalsFailed: ' · {count} fehlgeschlagen',
			totalsFallback: ' · {count}× zweiter Versuch',
			failedRecent: 'davon in den letzten 7 Tagen: {count}. Die häufigsten Gründe:',
			tee: 'Vertraulich (TEE)',
			teeVerified:
				'Attestierung geprüft, {time}: Das Modell läuft in der festgenagelten Enklave, die Anfrage endet erst dort.',
			teePinned: 'Festgenagelt; geprüft wird vor der ersten Anfrage.',
			teeFailed: 'Attestierung fehlgeschlagen – nichts wurde gesendet: {error}',
			teePin: 'Deployment {item} · Messung {measurement} · Quellstand {commit}',
			redactionConfirm:
				'Das Modell läuft auf diesem Rechner? Einmal im Terminal, bei „Does the model run on this machine itself“ Enter, dann die Bridge neu starten – danach wird nichts mehr geschwärzt:',
			verlauf: 'Alle Aufrufe im Verlauf',
			technical: [
				'Die Bridge schickt die Textebene eines PDFs (oder den Text einer E-Mail) an die OpenAI-kompatible Chat-API des Anbieters (/chat/completions, JSON-Modus, max_tokens 6000). Vorher schwärzt sie Namen aus ihrer Liste und deine Firmennamen aus den Einstellungen, Namen nach einer Anrede oder einem Etikett („Herr“, „Ansprechpartner:“, auch in anderen Sprachen und Schriften, etwa „Пассажир:“ oder „Yolcu:“), Passnummern, IBANs und Kartennummern bis auf die letzten vier Stellen, E-Mail-Adressen (von fremden bleibt die Domain), Telefonnummern, Geburtsdaten, Steuernummern, Straßen, Postleitzahlen und Links (nur der Host bleibt). Das begrenzt, was hinausgeht, anonym macht es den Text nicht: Ein Name, der auf keiner Liste steht und hinter keinem Etikett, geht durch, ebenso Anbieter, Beträge, Rechnungsnummern und worum es im Beleg geht. Soll nichts hinausgehen, stell ein Modell auf diesem Rechner ein (etwa Ollama). Was gesendet wurde, steht beim Beleg unter „An die KI gesendet“.',
				'Die Antwort wird geprüft (Brutto da, Währung ISO, Daten gültig, Netto + USt = Brutto). Fällt sie durch oder bricht sie ab, fragt die Bridge das zweite Modell.',
				'Warum der Key nicht hier eingetragen wird: Ein Schlüssel in der Webseite ist für jedes Skript lesbar, das je auf ihr läuft. In der Bridge liegt er im macOS-Schlüsselbund, und keine Antwort der Bridge enthält ihn – GET /llm/status sagt nur „da“ oder „fehlt“. Modelle und Begriffe stellt ebenfalls pnpm setup:llm ein.'
			]
		},
		books: {
			title: 'Konten in den Büchern',
			camt: 'CAMT-Import',
			enablebanking: 'Enable Banking',
			hibiscus: 'Hibiscus',
			kraken: 'Kraken',
			wallet: 'Eigene Wallet',
			card: 'Kreditkarte',
			undo: 'Import zurücknehmen',
			undoLabel: 'Import von {account} zurücknehmen',
			undoBusy: 'Nimmt zurück …',
			undoConfirm:
				'Das Konto {account} mit seinen {bookings} Buchungen aus den Büchern nehmen? Davon haben {withReceipt} einen Beleg und {confirmed} ein bestätigtes Konto. Die Belege bleiben und sind danach wieder offen. Auf deinen anderen Geräten verschwinden die Buchungen mit dem nächsten Abgleich; in schon gemachten Backups stehen sie weiter.',
			undoDone: 'Konto {account} herausgenommen, mit {bookings} Buchungen. Steht im Verlauf.',
			undoFailed: 'Zurücknehmen ging nicht: {error}'
		},
		wallets: {
			all: {
				button: 'Alle {count} Wallets synchronisieren',
				progressLabel: 'Fortschritt beim Synchronisieren der Wallets',
				progress: '{done} von {count} · {percent} %',
				goesOn: 'Läuft weiter, wenn du woanders hinklickst. Nur Neuladen bricht ab.',
				summaryNew: 'Neue Buchungen: {count} (aus {wallets} Wallets)',
				summaryNone: 'Keine neuen Buchungen ({wallets} Wallets abgerufen)',
				summaryUpdated: 'aktualisiert: {count}',
				summaryUnpriced: 'ohne Kurs: {count}',
				summaryFailed: 'nicht abrufbar: {count} Wallets',
				summarySuperseded: 'Ersetzt: {count}',
				close: 'Schließen',
				tab: 'Wallets werden synchronisiert: {percent} %',
				notifyTitle: 'Belege: Wallets synchronisiert',
				notifyNew: '{count} neue Buchungen aus {wallets} Wallets.',
				notifyNone: 'Keine neuen Buchungen.',
				notifyFailed: '{count} Wallets waren nicht abrufbar.'
			},
			import: 'Verlauf importieren (CSV)',
			importing: 'Wird importiert …',
			hederaHint:
				'Nur das Hedera-Hauptnetz (Mainnet): Eine Konto-ID aus dem Testnetz benennt hier ein anderes Konto, das jemand anderem gehört.',
			moneroHint:
				'Monero zeigt Beträge und Absender nicht öffentlich: Belege liest nicht die Adresse, sondern den Verlauf, den deine Wallet exportiert (Monero GUI: Verlauf → Exportieren; CLI: export_transfers all). Die Datei wird nur hier im Browser gelesen. Die Adresse benennt das Konto.',
			title: 'Eigene Wallets',
			intro:
				'Nur lesend, über die Adresse: Die Bridge fragt einen öffentlichen Knoten der Chain nach allen Überweisungen und Gebühren dieser Adresse und nach ihrem Bestand. Bei Bitcoin liest sie über den öffentlichen Kontoschlüssel. Nie ein privater Schlüssel, nie eine Seed-Phrase. Jedes Asset bekommt ein eigenes Konto; bewertet wird zum Tageskurs (CoinGecko, Kraken als Rückfall).',
			// Where EVM wallets are read: Alchemy with a key, Blockscout without.
			source: {
				alchemy:
					'Ethereum, Base, Arbitrum, Optimism und Polygon liest die Bridge über Alchemy – mit deinem Alchemy-API-Schlüssel, der nur auf diesem Mac liegt.',
				blockscout:
					'Ethereum, Base, Arbitrum, Optimism und Polygon liest die Bridge ohne Schlüssel bei Blockscout. Blockscout beantwortet so nur wenige Abfragen (beobachtet: etwa zehn je halbe Stunde) – schon die zweite Synchronisierung kurz nacheinander kann an „zu viele Anfragen“ scheitern. Mit einem kostenlosen Alchemy-Schlüssel entfällt das; im Terminal:',
				technicalAlchemy: [
					'Alchemy: alchemy_getAssetTransfers (von und an die Adresse; external, erc20, internal), das Gas aus den Quittungen (eth_getTransactionReceipt: gasUsed × effectiveGasPrice), fehlgeschlagene Transaktionen und Freigaben über den Nonce (eth_getTransactionCount, eth_getBlockByNumber), der Bestand über eth_getBalance und alchemy_getTokenBalances. Für einen Token ohne CoinGecko-Kurs zusätzlich seine Uniswap-Pools gegen ETH und USDC im Block der Buchung oder um den Bilanzstichtag (eth_call: getPair, getPool, balanceOf, getReserves, slot0; bei V4 getSlot0 und getLiquidity am StateView).',
					'Arbitrum und Optimism: dort hat Alchemy keine internen Transaktionen; die liest die Bridge weiter bei Blockscout (eine Abfrage je Synchronisierung).',
					'Eine Wallet mit eigenem API-Endpunkt wird dort gelesen, nicht bei Alchemy.',
					'Der Schlüssel liegt im macOS-Schlüsselbund (Dienst belege-bridge, Konto alchemy) und steht nur in der Adresse der Anfragen an Alchemy – nie im Protokoll, nie in der App; die App erfährt nur, dass es einen gibt. Alchemy sieht die abgefragten Adressen und die IP-Adresse dieses Macs.',
					'Schlüssel ändern oder löschen: pnpm setup:alchemy (Enter behält ihn, „-“ löscht ihn).'
				],
				technicalBlockscout: [
					'Blockscouts Etherscan-kompatible API ohne Schlüssel: eth_chainId, txlist, txlistinternal, tokentx, balance, tokenbalance – mindestens sechs Abfragen je Synchronisierung; über der Grenze antwortet Blockscout mit HTTP 429 (WALLET_RATE_LIMIT).',
					'pnpm setup:alchemy fragt den Schlüssel verdeckt ab, prüft ihn mit eth_chainId auf jedem Netz und legt ihn im macOS-Schlüsselbund ab (Dienst belege-bridge, Konto alchemy). Die Bridge nimmt ihn ab der nächsten Synchronisierung, ohne Neustart; diese Seite zeigt es nach dem Neuladen.',
					'In der Alchemy-App müssen die Netze Ethereum, Base, Arbitrum, OP Mainnet und Polygon PoS freigeschaltet sein, sonst meldet die Bridge WALLET_ALCHEMY_DENIED.'
				],
				wallet: 'Datenquelle: Alchemy',
				internalVia: 'interne Transaktionen: Blockscout',
				customReplaces:
					'Mit Alchemy-Schlüssel liest die Bridge über Alchemy; ein eigener Endpunkt hier ersetzt Alchemy für diese Wallet.'
			},
			addTitle: 'Wallet hinzufügen',
			addCancel: 'Abbrechen',
			chain: 'Chain',
			address: 'Adresse',
			addressHint:
				'Nur die öffentliche Adresse. Sie bleibt verschlüsselt in deinen Büchern und geht nur beim Synchronisieren an den Knoten unten.',
			badAddress: 'Das ist keine Adresse auf {chain}.',
			bitcoin: {
				key: 'Kontoschlüssel (zpub, ypub oder xpub)',
				keyHint:
					'Der öffentliche Schlüssel des Kontos aus den Einstellungen deiner Wallet, nie die Seed-Phrase. Ausgeben kann er nichts, er zeigt aber alle Adressen und Zahlungen. Er liegt versiegelt in deinen Büchern, nur für den Inhaber lesbar, und geht bei jedem Abruf an die Bridge, die ihn nicht speichert. Mehrere Wallets sind möglich.',
				type: 'Welche Adressen zeigt deine Wallet?',
				typeChoose: 'Bitte wählen',
				lookAhead: 'Vorausschau ({from} bis {to})',
				lookAheadHint:
					'Nach so vielen unbenutzten Empfangsadressen in Folge hört Belege auf zu suchen. 20 passt für eine Wallet-App. Ein Dienst, der jeder Rechnung eine eigene Adresse gibt, braucht mehr, etwa 100. Jede Adresse ist bei jedem Abruf eine Anfrage von etwa einer Sekunde.'
			},
			bitcoinHint:
				'Oder du nimmst den Schlüssel, der im Schlüsselbund der Bridge liegt (im Terminal `pnpm setup:bitcoin`). Er bleibt dort, die App kennt nur seinen Fingerabdruck. In der Bridge liegt höchstens einer.',
			bitcoinTake: 'Schlüssel aus der Bridge übernehmen',
			bitcoinNoKey:
				'In der Bridge ist noch kein Bitcoin-Schlüssel: im Terminal `pnpm setup:bitcoin` ausführen und die Bridge neu starten.',
			uses: 'Abgefragt wird',
			customHint: 'leer lassen für den voreingestellten',
			alternatives: 'Weitere öffentliche: {list}',
			explorer: 'Links führen zum Block-Explorer {name}.',
			endpoint: {
				rpc: 'RPC',
				rest: 'REST',
				indexer: 'Indexer (ältere Geschichte)',
				archive: 'Archivknoten (CometBFT-RPC, für ältere Beträge und Unbonding)',
				api: 'API',
				apiService: {
					blockscout: 'API (Blockscout)',
					esplora: 'API (Esplora, mempool.space)',
					filfox: 'API (Filfox)',
					nearblocks: 'API (NearBlocks)',
					mirror: 'API (Hedera Mirror Node)'
				},
				apiOwn: 'Eigener API-Endpunkt (optional; leer lassen: Alchemy liest diese Wallet)'
			},
			meta: {
				name: 'Bezeichnung (optional)',
				namePlaceholder: 'z. B. Projekt oder Zweck',
				ledger: 'Konto (Finanzkonto)',
				ledgerFor: 'Konto (Finanzkonto) für {asset}',
				costCentre: 'Kostenstelle (KOST1)',
				hint: 'Die Bezeichnung steht statt der Adresse an allen Konten dieser Wallet. Jedes Asset hat sein eigenes Konto; die Kostenstelle gilt für alle Assets. Beides geht in den DATEV-Export; die Kostenstelle nur aus Buchstaben und Ziffern.',
				hintNew:
					'Das Konto gilt für {asset}. Jedes weitere Asset der Wallet braucht ein eigenes – nach dem ersten Synchronisieren hier im Menü oder unter Einstellungen → Buchhaltung, dort mit Vorschlag.',
				ledgerShared:
					'{assets} stehen auf demselben Konto {number}. Jedes Asset braucht ein eigenes Sachkonto – sonst lassen sich Bestand und Gewinn je Asset in der Buchhaltung nicht auseinanderhalten.',
				ledgerFromChart:
					'Vorschlag aus deinem Kontenplan: {account} {name}. Du kannst die Nummer ändern.',
				ledgerCandidates: 'In deinem Kontenplan passen mehrere freie Konten – wähle eines:',
				ledgerNoneInChart:
					'Kein Vorschlag: Dein Kontenplan nennt kein freies Konto für diese Wallet oder ihre Chain, und noch keine andere Wallet hat ein Konto, an das sich eine Nummer anschließen ließe. Trag die Nummer aus deiner Buchhaltung ein – oder lass das Feld leer und ergänze sie später.',
				ledgerNoneNoChart:
					'Kein Vorschlag: Es ist kein Kontenplan eingelesen (Einstellungen → Kontenplan), und noch keine andere Wallet hat ein Konto. Trag die Nummer aus deiner Buchhaltung ein – oder lass das Feld leer und ergänze sie später.',
				ledgerNext:
					'Vorschlag: {account}, die nächste freie Nummer nach deinen anderen Wallets. Sie steht noch nicht in deinem Kontenplan – in der Buchhaltung muss das Konto angelegt werden, sonst nimmt der Import die Buchungen nicht an. Du kannst die Nummer ändern.',
				ledgerShort: 'Konto {account}',
				costCentreShort: 'Kostenstelle {costCentre}',
				edit: 'Bezeichnung, Konto, Kostenstelle',
				save: 'Speichern',
				cancel: 'Abbrechen'
			},
			own: '(eigener)',
			default: '(voreingestellt)',
			add: 'Hinzufügen',
			addressLink: 'Adresse im Block-Explorer',
			lastSync: 'zuletzt synchronisiert {date}',
			superseded: 'Ersetzt: {count}',
			supersededTitle: 'Im Verlauf ansehen, welche Buchungen ersetzt wurden',
			sync: 'Synchronisieren',
			syncing: 'Synchronisiere …',
			remove: 'Entfernen (Buchungen bleiben)',
			removeWithKey: 'Entfernen (Buchungen bleiben, Schlüssel wird gelöscht)',
			unpriced:
				'{count} Einträge ohne Kurs ({assets}) – gebucht mit Menge, der Euro-Betrag fehlt noch („Kurs fehlt“ an der Buchung). Hol ihn mit „Fehlende Kurse holen“ im Menü ⋯ der Wallet noch einmal, oder trag ihn an der Buchung von Hand ein.',
			unknownAssets:
				'{count} weitere Token oder Denoms nicht gebucht (nicht in der Liste der Chain, z. B. IBC-Gutscheine oder unbekannte Verträge).',
			pruned:
				'Dieser Knoten kennt die Chain erst ab {date}: ältere Buchungen fehlen. Für die ganze Geschichte einen Archivknoten eintragen.',
			indexed:
				'Der Knoten kennt die Chain erst ab {date}; alles davor kommt aus dem Akash-Indexer (console-api.akash.network).',
			unknownAmounts:
				'{count} ältere Transaktionen mit Staking-Rewards, Escrow-Rückzahlungen oder Auto-Restake: Ihre Beträge kennt der Indexer nicht, sie sind nicht gebucht. Der Bestandsabgleich zeigt die Lücke.',
			// The same, with the kinds the bridge names (wallets/unread-kinds.js).
			unknownAmountsOf:
				'{count} ältere Transaktionen sind nicht gebucht, weil der Indexer ihre Beträge nicht kennt: {kinds}.',
			unknownKind: {
				staking: 'Staking-Rewards ({count})',
				escrow: 'Escrow-Rückzahlungen geschlossener Deployments ({count})',
				market: 'Zahlungen aus Leases und Geboten ({count})',
				bme: 'Rücktausch ACT → AKT ({count})',
				authz: 'Ausführungen in fremdem Namen (authz, {count})',
				ibc: 'zurückgekommene IBC-Transfers ({count})'
			},
			gapNow: 'Gebucht {booked}, Bestand auf der Chain {balance}: Es fehlen {gap}.',
			stateAdded: 'Aus dem Stand der Chain ergänzt, weil es dafür keine Transaktion gibt: {parts}.',
			stateAddedPart: {
				canceled: 'stornierte Aufladungen, deren AKT zurückkam ({count})',
				burnt: 'AKT aus dem Rücktausch von ACT ({count})',
				refunds: 'Escrow-Rückzahlungen geschlossener Deployments ({count})'
			},
			bmeFailed:
				'Der Knoten gab das Hauptbuch des Burn-Mint-Moduls nicht heraus: Stornierte Aufladungen und der Rücktausch ACT → AKT sind deshalb nicht geprüft. Der nächste Abruf fragt wieder.',
			indexerFailed: 'Der Akash-Indexer war nicht erreichbar; der nächste Abruf fragt ihn wieder.',
			arrivalsNotFound:
				'Tausch über eine andere Chain: Zu {count} gesendeten Tauschen hat Belege auf der Chain keine Ankunft gefunden. Ein weiterer Abruf sucht nicht von selbst noch einmal.',
			searchAgain: 'Noch einmal suchen',
			archiveRead:
				'{count} ältere Transaktionen ohne Betrag im Indexer kamen aus den Blöcken deines Archivknotens.',
			archiveHint:
				'Ein Archivknoten (CometBFT-RPC mit allen Blöcken, ohne Transaktionsindex nötig) im Feld „Archivknoten“ liefert sie; öffentlich gibt es für Akash keinen.',
			archiveFailed:
				'Der Archivknoten war nicht erreichbar oder gehört zu einer anderen Chain; der nächste Abruf fragt ihn wieder.',
			unbondingUnread:
				'{count} beendete Unbondings: Der Knoten kennt den Block nicht mehr, in dem die Tokens zurückkamen – sie sind nicht gebucht. Ein Archivknoten liest sie.',
			balanceGap:
				'Gebucht {booked}, Bestand {balance}, Differenz {gap}: Es fehlen Transaktionen – ältere, die der Knoten nicht mehr kennt, oder Tokens aus einem Unbonding, dessen Ende er nicht mehr kennt.',
			// The page in tabs, the list grouped by chain, one row per wallet (#1019).
			tabs: {
				label: 'Ansicht der Wallets',
				wallets: 'Wallets',
				overview: 'Übersicht',
				statements: 'Nachweise',
				problems: 'Chains mit Problem: {count}'
			},
			search: {
				label: 'Wallets durchsuchen',
				placeholder: 'Suchen: Name, Adresse, Asset',
				none: 'Keine Wallet passt zu „{query}“.',
				expandAll: 'Alle aufklappen',
				collapseAll: 'Alle zuklappen'
			},
			group: {
				count: '{count} Wallets',
				countOne: '1 Wallet',
				found: '{found} von {count} Wallets',
				errors: 'Fehler: {count}',
				gaps: 'Saldo weicht ab: {count}',
				sync: 'Kette synchronisieren',
				syncLabel: 'Alle Wallets auf {chain} synchronisieren',
				errorOf: 'Wallets mit diesem Fehler: {names}'
			},
			errors: {
				theSource: 'Die Quelle',
				alchemyQuota:
					'Alchemy: Das Monatskontingent (Compute Units) dieser App ist aufgebraucht. Im Alchemy-Dashboard bei der App die Nutzung prüfen; bis zum nächsten Monat warten oder den Plan erhöhen.',
				quota:
					'{host}: Das Abfragekontingent des Plans ist aufgebraucht. Erst im nächsten Abrechnungszeitraum wieder – oder den Plan erhöhen.',
				rateLimit:
					'{host} drosselt die Abfragen gerade. In ein paar Minuten noch einmal synchronisieren.',
				alchemyAuth:
					'Alchemy lehnt den API-Key ab (widerrufen oder neu erzeugt?). Den Key im Alchemy-Dashboard prüfen und im Terminal neu einrichten: pnpm setup:alchemy.',
				alchemyDenied:
					'Alchemy verweigert den Zugriff. Im Alchemy-Dashboard prüfen, ob das Netz für diese App freigeschaltet ist und ob eine Allowlist Anfragen von hier sperrt.',
				tooLarge:
					'{host} hat mehr Daten geschickt, als die Bridge auf einmal liest. Bitte die Bridge aktualisieren; hilft das nicht, ist es ein Fehler in Belege.',
				notJsonHtml:
					'{host} hat statt Daten eine Webseite geschickt (HTTP {status}), meist eine Stör- oder Sperrseite. Später noch einmal synchronisieren.',
				notJsonEmpty:
					'{host} hat eine leere Antwort geschickt (HTTP {status}). Später noch einmal synchronisieren.',
				notJson:
					'{host} hat keine lesbaren Daten geschickt (HTTP {status}). Später noch einmal synchronisieren.',
				timeout: '{host} hat nicht rechtzeitig geantwortet. Später noch einmal synchronisieren.',
				unreachable:
					'{host} ist nicht erreichbar. Netzwerk und Bridge prüfen, dann noch einmal synchronisieren.',
				keyMismatch:
					'Der gespeicherte Kontoschlüssel gehört nicht zu dieser Wallet. Es wurde nichts gebucht. Entferne die Wallet und füge sie mit dem Schlüssel neu hinzu; ihre Buchungen bleiben.',
				keyInvalid:
					'Die Bridge nimmt den gespeicherten Kontoschlüssel nicht an. Entferne die Wallet und füge sie mit dem Schlüssel neu hinzu; ihre Buchungen bleiben.',
				nothingRead:
					'Die Quelle hat keine einzige Bewegung geliefert, obwohl {count} Buchungen dieser Wallet bekannt sind. Nichts wurde geändert; später noch einmal synchronisieren.'
			},
			row: {
				ok: 'In Ordnung',
				gap: 'Saldo weicht von den Buchungen ab',
				error: 'Synchronisieren fehlgeschlagen',
				syncOne: '{name} synchronisieren',
				more: 'Mehr zu {name}',
				details: 'Details zu {name}',
				moreTokens: '{count} weitere Token ohne Bestand',
				synced: 'Zuletzt synchronisiert',
				ago: {
					never: 'noch nie',
					now: 'gerade eben',
					hours: 'vor {count} Std.',
					yesterday: 'gestern',
					days: 'vor {count} Tagen',
					date: 'am {date}'
				}
			},
			details: {
				key: 'Kontoschlüssel',
				keyInBooks:
					'Versiegelt in deinen Büchern, nur für den Inhaber lesbar. Er geht bei jedem Abruf an die Bridge, die ihn nicht speichert. Entfernst du die Wallet, wird er gelöscht; ältere Stände bleiben versiegelt im Protokoll der Datenbank.',
				keyInBridge:
					'Im Schlüsselbund der Bridge (pnpm setup:bitcoin). Entfernst du die Wallet, bleibt er dort.',
				address: 'Adresse',
				source: 'Datenquelle',
				endpoints: 'Endpunkte',
				booking: 'Buchung',
				accounts: 'Konten und Bestand',
				check: 'Saldenprüfung',
				checkOk: 'Die Buchungen ergeben den Bestand.',
				lastSync: 'Zuletzt',
				error: 'Fehler'
			},
			overview: {
				perChain: 'Je Chain',
				chain: 'Chain',
				wallets: 'Wallets',
				holdings: 'Bestand',
				value: 'Wert (letzter Tag mit Kurs)',
				total: 'Zusammen',
				noRate: 'kein Kurs'
			},
			statements: {
				intro:
					'Monatliche Nachweise aus deinen Wallets. Ein Nachweis ist ein Eigenbeleg und liegt nach dem Erstellen bei den Belegen.',
				alephTitle: 'Aleph',
				alephText:
					'Die Aleph-Nachweise gehören zum Aleph-Konto, nicht zu einer Wallet: Sie stehen bei der Aleph-Integration.',
				alephLink: 'Zu Integrationen → Aleph'
			},
			explorerMenu: 'Im Block-Explorer ({name})',
			retryRates: 'Fehlende Kurse holen',
			retryRatesRunning: 'Kurse: {done} von {total} …',
			retryRatesDone: 'Kurse abgerufen: {priced} gefunden, {missing} weiterhin ohne Kurs.',
			retryRatesNone: 'Keine Buchung dieser Wallet ist ohne Kurs.',
			revalueAtTime: 'Kurse neu bewerten (zur Uhrzeit)',
			revalueAtTimeHint:
				'Buchungen dieser Wallet, die mit dem Tageskurs bewertet sind oder noch keinen Kurs haben, mit dem Kurs zur Uhrzeit der Zahlung bewerten – jede Krypto-Währung mit Marktkurs. Findet sich keiner nahe der Uhrzeit, bleibt der Tageskurs und wird beim nächsten Mal wieder gefragt. Von Hand eingetragene Kurse bleiben.',
			revalueAtTimeRunning: 'Neu bewerten: {done} von {total} …',
			revalueAtTimeDone:
				'Neu bewertet: {atTime} zum Kurs ihrer Uhrzeit, {day} behalten den Tageskurs.',
			revalueAtTimeNone: 'Keine Buchung dieser Wallet hat einen Tageskurs zum Neubewerten.',
			// The chart of the wallets' value per day (#908).
			chart: {
				title: 'Wert der Wallets in Euro',
				intro:
					'Der Bestand am Ende jedes Tages, bewertet zum Kurs des Tages; die letzten zwei Monate, {from} bis {to}.',
				aria: 'Liniendiagramm: Wert der Wallets in Euro je Tag, {from} bis {to}. Alle Zahlen stehen in der Tabelle darunter.',
				lines: 'Linien',
				linesHint: 'Die Auswahl merkt sich nur dieses Gerät.',
				total: 'Alle sichtbaren zusammen',
				totalShort: 'Summe',
				rest: 'Übrige',
				openChain: 'Konten einzeln zeigen',
				closeChain: 'Als eine Linie zeigen',
				day: 'Tag',
				daySlider: 'Tag im Diagramm wählen',
				noRate: 'kein Kurs',
				loading: 'Kurse werden abgerufen: {done} von {count}',
				missing:
					'Ohne Kurs: {list}. An diesen Tagen fehlt der Wert dieser Assets in den Linien; nichts wird geschätzt oder fortgeschrieben.',
				missingItem: '{asset} (Tage: {days})',
				missingDay: 'ohne Kurs: {assets}',
				retry: 'Fehlende Kurse noch einmal abrufen',
				carried:
					'Ohne Marktkurs: {assets}. Bewertet mit dem Kurs der jeweils letzten Buchung, wie in den Büchern.',
				table: {
					show: 'Als Tabelle zeigen',
					hide: 'Tabelle ausblenden',
					caption: 'Wert der Wallets in Euro je Tag, der neueste Tag zuerst',
					holdings: 'Bestände',
					notes: 'Hinweis'
				}
			}
		},
		kraken: {
			title: 'Kraken (Börse)',
			keyProblem:
				'Kraken lehnt die Abfrage ab. Meist hilft ein neuer API-Schlüssel, der nur „Query Funds“ und „Query Ledger Entries“ darf – im Terminal: pnpm setup:kraken.',
			notSetUp:
				'Noch nicht eingerichtet. Lege bei Kraken einen API-Key an, der nur „Query Funds“ und „Query Ledger Entries“ darf, und führe im Terminal aus:',
			intro:
				'Nur lesend: Belege holt das Ledger über die Bridge und führt für jedes Asset ein eigenes Konto. Beträge werden zum EUR-Kurs von Kraken bewertet (CoinGecko als Rückfall), ein Handel gegen Euro zum Preis des Handels.',
			lastSync: 'zuletzt synchronisiert {date}',
			balanceOn: 'Stand {date}',
			fromLabel: 'Ab Datum (leer: seit dem letzten Abruf, beim ersten Mal ab 1. Januar)',
			sync: 'Kraken synchronisieren',
			syncing: 'Synchronisiere …',
			syncHint:
				'Holt das Ledger ab eine Woche vor dem letzten Abruf; schon bekannte Einträge werden übersprungen. Ältere Einträge ergänzt nur ein Abruf ab einem früheren Tag.',
			noHashes:
				'Kraken hat die Ein- und Auszahlungslisten nicht herausgegeben: Die Buchungen haben keinen Transaktions-Hash und werden nicht mit deinen Wallets gepaart. Darf der API-Key „Query Funds“? Details stehen im Log der Bridge.',
			syncHintFrom: 'Holt das Ledger ab dem gewählten Tag.',
			unpriced:
				'{count} Einträge ohne Kurs – gebucht, der Euro-Betrag fehlt noch („Kurs fehlt“ an der Buchung):'
		},
		counts: 'Neu: {new} · Aktualisiert: {updated} · Übersprungen: {skipped}'
	}
};
