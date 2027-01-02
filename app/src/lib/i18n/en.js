// English (issue #192): the same keys as de.js, in the same order. A key
// missing here shows in German; the language switch is offered only once
// none is missing. Documents for German bookkeeping stay German (tDocument).
export default {
	app: {
		name: 'Le Space Belege',
		maker: 'Le Space',
		product: 'Belege',
		tagline: 'Payments and receipts, only on this device'
	},
	chunk: {
		offline:
			'A part of the app did not arrive, even after several tries. Check the connection, then reload the page – until then the browser will not fetch it again.',
		replaced:
			'Belege has been updated in the meantime, and a part of the old version is gone. Reload the page.'
	},
	nav: {
		label: 'Main navigation',
		home: 'Home',
		zahlungen: 'Payments',
		belege: 'Receipts',
		reisen: 'Travel',
		reisenOpen: 'Open on Travel: {count} (proposals and questions)',
		export: 'Export',
		integrationen: 'Integrations'
	},
	header: {
		memberBooks: 'The books of “{books}” – you work as a member',
		readerBooks: 'The books of “{books}” – you read along',
		did: 'Your DID (the public key of your passkey)',
		localOnly: 'This device only',
		verlauf: 'History: what the app did and what you decided',
		localOnlyTitle: 'Network off: no peer-to-peer, no relay, no server. More …',
		keepScreen: {
			label: 'Keep screen awake',
			on: 'Screen stays awake',
			auto: 'Screen awake (running)',
			suggest: 'Syncing – keep the screen awake?',
			title:
				'Keeps the screen on while Belege is in front – so a backup or the sync with your devices does not break off because the phone goes dark. If you switch apps or lock the phone yourself, the browser still pauses Belege. Holds until you switch it off, lock the books or close the app.',
			autoTitle:
				'A backup, a restore or a move of the books is running: Belege keeps the screen awake for it by itself. Switched on, it stays awake afterwards too.',
			refused: 'The browser does not let the screen stay awake right now (on battery saver, say).',
			saidOn:
				'The screen stays on while Belege is in front. If you switch apps or lock the phone, it still pauses Belege.'
		},
		network: {
			both: 'Online: devices + invoice app',
			only: { devices: 'Online: own devices', 'invoice-app': 'Online: invoice app' },
			title: 'Network on – via a Le-Space relay (TLS WebSocket), end-to-end encrypted:',
			titleBy: {
				public:
					'Network on – own devices through a Le-Space relay (TLS WebSocket), end-to-end encrypted:',
				qr: 'Network on – own devices directly over WebRTC, without a relay (connected by QR code), end-to-end encrypted:',
				lan: 'Network on – own devices through your bridge’s relay, in your own network only, end-to-end encrypted:',
				both: 'Network on – new devices by QR or through your bridge’s relay, known ones also through the Le-Space relays, end-to-end encrypted:'
			},
			qr: 'Connect a device by QR',
			qrLink: {
				title: 'A device invites you by QR',
				answering: 'The invite came by link; the answer shows here in a moment.',
				devicesOff: 'For that, own devices must be switched on.',
				devicesOn: 'Switch own devices on',
				otherMode:
					'For that, this device must connect by QR (“Ohne Relay, per QR”). The switch applies after a reload; the invite keeps for ten minutes.',
				switch: 'Switch to “Ohne Relay, per QR” and reload',
				reload: 'Reload',
				dismiss: 'Discard',
				ios: 'On the iPhone, the Belege app from the home screen keeps its books apart from Safari: they are not here in Safari. Better open the app and scan with “QR-Code scannen” there. If you connect here, Safari syncs as a device of its own.'
			},
			proof: {
				self: 'This device: {peerId}',
				relay: '  reachable at the relay: {addr}',
				device: '{label}: {peerId}',
				direct: '  direct: {addr} – {rtt} ms',
				relayed: '  through the relay: {addr} – {rtt} ms',
				dataIn: 'Last data: from {device}, {book}, at {time}',
				dataOut: 'Last data: written here, for the devices, {book}, at {time}',
				dataOutWaiting:
					'Last data: written here, {book}, at {time} – goes out at the next connection',
				pulse: 'Last ping answer: {label}, {rtt} ms, at {time}',
				pulseGone: 'Last ping answer: {label}, {rtt} ms, at {time} – not connected since'
			},
			part: {
				devices: {
					connecting: '• Own devices: connecting …',
					online: '• Own devices: online, no device connected',
					connected: '• Own devices: {count} connected',
					failed: '• Own devices: error – {error}'
				},
				'invoice-app': {
					connecting: '• Invoice app: connecting …',
					online: '• Invoice app: online, not paired',
					connected: '• Invoice app: paired',
					failed: '• Invoice app: error – {error}'
				}
			},
			more: 'Who sees what …',
			menu: 'Network',
			paused: 'Network paused',
			pausedTitle: 'Network paused: no connection, not even at the next unlock – until you resume.',
			pausedShort: 'paused',
			pause: 'Pause everything',
			resume: 'Resume',
			locked: 'Once unlocked, you can switch connections on and off here.',
			devices: 'Own devices',
			app: 'Invoice app',
			off: 'off',
			switchOff: 'Off',
			switchOn: 'On',
			onAtNextUnlock: 'on – from the next unlock',
			switchOnFirst: 'Switch on …',
			setUp: 'Set up …',
			reloadNeeded:
				'Devices go online at the next unlock – the node was offline when you unlocked.',
			reload: 'Reload and unlock now',
			mode: 'Where devices meet',
			modes: {
				public: 'Public (Le-Space relays)',
				qr: 'Without a relay, by QR',
				lan: 'Only on your own network (relay in your bridge)',
				both: 'Both: new devices only on your own network or by QR, then anywhere'
			},
			light: {
				public: {
					up: 'connected to a Le Space relay',
					down: 'no Le Space relay reachable'
				},
				lan: {
					up: 'connected to your bridge’s relay',
					down: 'your bridge’s relay not reachable'
				},
				tried: 'Tried: {relays}'
			},
			modeHints: {
				public: 'Anywhere; the relay sees IP addresses and times, never the content.',
				qr: 'No relay, no server: both devices on the same network, and swap codes once after every reload.',
				lan: 'Devices meet at your bridge’s relay, only on the same network; no public relay, no STUN.',
				both: 'A device the books do not know yet only gets in by QR or via your bridge’s relay; known devices also via the public relays.'
			},
			lanUnavailable:
				'First run `pnpm setup:relay` on the computer with the bridge, restart the bridge and pair here.',
			modePending: 'Applies to all devices of these books, here from the next unlock.'
		},
		localFirst: 'Le Space Belege: the product page for this app'
	},
	assets: {
		// Where a rate entered by hand comes from (assets/rate-origin.js).
		origin: {
			from: {
				exchange: 'Exchange',
				service: 'Rate service',
				contract: 'Contract or earlier bookkeeping',
				trade: 'Trade',
				other: 'Other'
			},
			kind: {
				moment: 'at the time of the payment',
				open: 'first of the day',
				average: 'daily average',
				close: 'close of the day'
			}
		},
		sources: {
			coingecko: 'CoinGecko',
			kraken: 'Kraken',
			ecb: 'ECB reference rate',
			cbr: 'Bank of Russia reference rate',
			nbk: 'National Bank of Kazakhstan reference rate',
			'cbr-cross': 'Cross rate through RUB (Bank of Russia)',
			trade: 'Price of the trade',
			dex: 'DEX pool',
			migration: 'Value of the burnt old tokens',
			swap: 'derived from the swap (no market rate)',
			manual: 'entered by hand'
		},
		valuationLine: '{rate} EUR per {asset} · {source}{when}',
		// A market rate at the booking's own moment, and the day's rate.
		valuationLineTime: '{rate} EUR per {asset} · rate at {time} UTC, {date} ({source}{detail})',
		valuationLineDay: '{rate} EUR per {asset} · day rate (open) · {source}, {date}',
		valuationTrade: ', trade {id}',
		valuationLineDayVwap: '{rate} EUR per {asset} · day rate (average) · {source}, {date}',
		valuationQuarter: ', 15-minute candle',
		valuationVia: ', converted at the ECB reference rate of {day}',
		valuationAsked: '; payment at {time} UTC'
	},
	storage: {
		title: 'Storage & reset',
		intro: 'What the books take in this browser, and where it is.',
		where:
			'Everything is in this browser’s storage for this site (IndexedDB), sealed with a key from your passkey. None of it is with Le Space.',
		measuring: 'Measuring …',
		database: 'Database',
		records: 'Records',
		entries: 'Versions',
		size: 'Size',
		entriesHint:
			'A database forgets nothing: every change is a new version. The size is an estimate.',
		databases: {
			transactions: 'Payments',
			receipts: 'Receipts (data)',
			partners: 'Partners',
			accounts: 'Accounts',
			settings: 'Settings',
			matches: 'Links',
			questions: 'Questions',
			events: 'History',
			travel: 'Travel'
		},
		allDatabases: 'All databases',
		files: 'Receipt files ({count})',
		other: 'The rest (indexes, app cache, bookkeeping)',
		total: 'Reported by the browser',
		quota: 'of {quota} available',
		persisted: 'The browser keeps this storage for good.',
		notPersisted: 'The browser may clear this storage when space runs low.',
		persist: 'Keep for good',
		elsewhere:
			'Not here: the passkey (in the password manager), copies on your other devices, and what the bridge keeps on the computer (~/.config/belege and the keychain).',
		technical: {
			databasesCount: 'IndexedDB: {count} databases',
			databasesList: 'See the {count} IndexedDB databases',
			colName: 'Name',
			colKind: 'What it is',
			kind: {
				heads: 'OrbitDB: a log’s heads',
				index: 'OrbitDB: a log’s index',
				blocks: 'Blocks (sealed entries and files)',
				data: 'The store’s own data',
				other: 'Belege'
			},
			caches: 'Cache Storage (app shell): {names}',
			local: 'localStorage ({count} entries, nothing secret): {names}',
			none: 'none'
		},
		reset: {
			title: 'Delete everything in this browser',
			button: 'Delete everything in this browser …',
			fromLock: 'Reset this browser …',
			what: 'Deletes all databases and receipt files, this site’s settings, the app cache and the remembered folder – in this browser, for this site. Afterwards Belege starts as on a first visit.',
			staysTitle: 'This stays:',
			stays: [
				'Your passkey. A web page cannot delete it; it stays in the password manager and can be removed there.',
				'Copies on your other devices. With device sync the books can come back from there.',
				'The bridge with its pairing and settings, and the invoice app’s pairing on its side.'
			],
			lost: 'Without another device and without an export, the books are gone for good afterwards. Nobody can recover them.',
			beforeTitle: 'Before that, if you like:',
			before: {
				export: 'Export the months',
				bridge: 'Unpair the bridge',
				invoiceApp: 'Unpair the invoice app',
				devices: 'Remove this device on the others'
			},
			word: 'DELETE',
			typeLabel: 'Type {word} to confirm',
			confirm: 'Delete for good',
			cancel: 'Cancel',
			running: 'Deleting everything in this browser …',
			blocked: 'Belege is still open in another tab or window. Close it; then it goes on here.',
			retry: 'Try again'
		}
	},
	sample: {
		title: 'Sample data.',
		what: 'Everything here is made up, to try things out.',
		remove: 'Remove sample data',
		removing: 'Removing …'
	},
	demo: {
		open: 'Look around with sample data',
		openHint: 'No passkey needed. Everything is made up and gone once you leave the demo.',
		opening: 'Opening the demo …',
		failed: 'The demo could not be opened. Reload the page to go on with a passkey.',
		reload: 'Reload',
		title: 'Demo.',
		what: 'Everything here is made up. Nothing is stored or sent, and it is all gone when you leave or reload.',
		leave: 'Leave the demo',
		refused:
			'The demo takes no files. You can upload receipts of your own once you have started with a passkey.',
		shut: {
			title: 'Not part of the demo',
			text: 'Bank, bridge, devices, backup, keys and settings are there once you start books of your own with a passkey.'
		}
	},
	setup: {
		title: 'Setup',
		intro: 'Step by step to the first month in the export. Belege sees for itself what is done.',
		progress: '{done} of {total} done',
		now: 'Now',
		later: 'Later',
		resume: 'Take up again',
		state: { done: 'done', open: 'open', later: 'later' },
		optional: 'optional',
		needs: { bridge: 'needs the bridge', terminal: 'in the terminal' },
		laterTitle: 'For later ({count})',
		finished: 'Everything needed is set up or put off for later.',
		settingsHint: 'The setup leaves Home once nothing is open; here it stays.',
		start: {
			title: 'How do you want to start?',
			// Draft (#1053): for the lawyer's review before it is final.
			ack: 'I know: Belege is not a cloud app. My books live only in this browser. If the device is lost or the site data is cleared, they are gone. Le Space has no copy and cannot restore anything.',
			intro:
				'You can change the choice while the books are still empty. Everything can be set up later too.',
			look: {
				title: 'Look around first',
				text: 'See the app with made-up sample data: payments, receipts and questions to try out. One click removes it again.'
			},
			file: {
				title: 'With a bank statement file',
				text: 'Upload a CAMT.053 statement from your bank. It needs no bridge and is the fastest way to real payments.'
			},
			bridge: {
				title: 'Fully, with the bridge',
				text: 'The bank through Hibiscus, the mailbox, AI, the exchange and wallets. Needs the terminal once, about 10 minutes.'
			},
			change: 'Start another way'
		},
		step: {
			passkey: {
				title: 'Secure the passkey',
				why: 'Whoever loses the only passkey loses the books. A second device with the same books keeps them safe.',
				time: 'about 5 minutes'
			},
			bridge: {
				title: 'Set up the bridge',
				why: 'The bridge runs on your computer and fetches what a browser cannot: the bank through Hibiscus, the mailbox, the AI, customer portals, the exchange and wallets.',
				time: 'about 10 minutes'
			},
			payments: {
				title: 'Get payments',
				why: 'The bank through Hibiscus, through Enable Banking or as a CAMT.053 file – which works without the bridge too. Kraken and own wallets as well, if you have them.',
				ways: [
					'Statement file (CAMT.053): export it in your online banking and upload it under Integrationen → Bank. At once, without the bridge.',
					'Hibiscus: banks with FinTS, through the bridge; set up once with',
					'Enable Banking: banks in Europe via PSD2, through the bridge. Create your own application at Enable Banking (redirect URL: this app at /integrationen/bank/verbunden), then set it up with'
				],
				time: 'about 5 minutes'
			},
			receipts: {
				title: 'Get receipts',
				why: 'From the accounting mailbox, by upload, from a folder or from customer portals.',
				time: 'about 5 minutes'
			},
			ai: {
				title: 'AI for extraction',
				why: 'Reads vendor, amount, date and number from receipts – with your own model in the bridge; what goes to a provider on the internet is redacted first. Without AI you enter these by hand.',
				time: 'about 5 minutes'
			},
			books: {
				title: 'Set up the bookkeeping',
				why: 'Legal form, start of the financial year, advisor and client number, and the ledger account for each account with bookings. Needed only before the first export.',
				time: 'about 5 minutes'
			},
			export: {
				title: 'Export the first month',
				why: 'Go through the questions, confirm the accounts, then download one month’s DATEV package.',
				time: 'depends on the month'
			},
			more: {
				title: 'More, when you need it',
				why: 'Own devices, the invoice app or a read share for an assistant.',
				time: 'as you choose'
			}
		},
		bridge: {
			commands: 'In the terminal, once:',
			commandsAfter:
				'The bridge then shows a pairing code. This page notices by itself when it runs.',
			copy: 'Copy commands',
			waiting: 'Waiting for the bridge at {url} …',
			found: 'Bridge found – now pair it with the code from the terminal.',
			diagnosis: {
				origin:
					'The bridge runs but does not let this page ({origin}) in: it is not on its list of allowed pages (appOrigins). Once in the terminal, then restart the bridge:',
				mixed:
					'An https page may ask a plain-http address only on this computer (127.0.0.1). Start the bridge on this computer, or open the app locally (pnpm dev).',
				'bad-url': 'That is not an address. The usual one is http://127.0.0.1:8765.',
				unreachable:
					'Nothing answers at {url}. Is the bridge running (pnpm bridge)? Is the port right? If the browser blocks the request, the app opened locally helps (pnpm dev).'
			},
			more: 'The bridge in detail (Hibiscus, mailbox, keychain)'
		}
	},
	messages: {
		sync: {
			first: {
				member: 'The books of “{books}” are coming from the owner’s devices.',
				own: 'Your books are coming from your other devices.',
				connected:
					'Connected to {count} device(s). The first time it can take a few minutes until everything is here – the lists then fill at once. Keep the page open.',
				waiting:
					'No other device of these books is connected right now. Things come as soon as one is online – both sides need to be open.',
				lastIn: 'Something last came in at {time}.'
			},
			off: 'Sync is not on on this device.',
			notProved: 'The other device did not prove the passkey – it does not belong to these books.',
			noQrSession: 'Connecting without a relay only works after unlocking in this mode.',
			notQrCode: 'This is not a code for connecting without a relay.',
			unknownMode: 'Unknown mode: {mode}',
			bothNeedsLocal:
				'In “Both”, a new device joins by QR code or via your bridge’s relay – none is set up here.',
			deviceLabel: '{browser} on {system}',
			removed: 'This device was removed.',
			notDeviceId: 'This is not a device ID.',
			removeFromOther: 'A device is removed from another one.'
		},
		passkey: {
			createFailed: 'The passkey could not be created.',
			notFound: 'No passkey for Belege was found on this device.',
			notStored: 'No passkey is stored in this browser.',
			stepCancelled:
				'Cancelled before the books were opened. The passkey is stored in this browser: “Unlock with saved passkey” carries on.',
			noPrf:
				'This passkey does not provide a PRF secret. Belege encrypts all data with a key derived from this secret and opens no data without it. Please use a passkey in a browser and password manager with PRF support (e.g. current Chrome, Safari or Firefox with iCloud Keychain, Google Password Manager or 1Password).'
		},
		receipts: {
			senderUnconfirmed: 'The sender is not confirmed: check and approve first.'
		},
		booking: {
			accountDigits: 'An account has 4 to 8 digits.',
			taxKeyDigits: 'A BU key has up to 4 digits.',
			privateShare: 'A private share needs 1 to 99 percent and an account of 4 to 8 digits.',
			privateShareSame: 'The private share needs another account than the business part.',
			rateFormat: 'The rate is a number from 0, e.g. 0.0042 – or 0 for a worthless token.',
			rateAmbiguous:
				'“{value}” can be read both ways: a thousands comma or a decimal comma from a German source – a factor of 1000 apart. Write the rate without a thousands separator (58123) or with a decimal point (58.123).',
			rateNoQuantity: 'This booking has no quantity that a rate belongs to.',
			originFrom: 'Where is the rate from? Please choose.',
			originNote: 'Please say where the rate comes from.',
			originNoteLong: 'The origin of the rate is too long (at most {max} characters).',
			originLink: 'The link must start with https:// and hold no user name or password.',
			originNotManual: 'This rate was not entered by hand.'
		},
		camt: {
			notXml: 'The file is not valid XML.',
			notCamt: 'The file is not a CAMT.053 bank statement (BkToCstmrStmt missing).',
			noIban: 'The bank statement names no IBAN (Acct/Id/IBAN).',
			noAmount: 'A booking without an amount on {date}'
		},
		hostedBridge: {
			notInstance: 'That is not an INSTANCE hash (64 hex digits).',
			noPassphrase: 'Without the image’s passphrase the VM cannot be unlocked.',
			ownImageOwnerOnly:
				'Only the devices of the books’ owner can build and unlock a bridge image of their own.',
			unlockOwnerOnly:
				'Only a device of the books’ owner starts and unlocks a hosted bridge: it hands the bridge the accounts kept for it.',
			ownImageFewCredits:
				'Aleph wants a day of the build service in reserve: {needed} credits on the books’ Aleph key, which holds {credits}. Only about a quarter of an hour of it is used.',
			ownImageBuildingHere:
				'The bridge image is already being built in another tab or window. Keep that one open until it is done.',
			ownImageBuildingElsewhere:
				'The bridge image is already being built in another browser or on another device. Let it finish there. If nothing runs there any more, you can build here at the latest 90 minutes after it began.',
			ownImageFailed: 'The bridge image was not built: {reason}',
			ownImageWhy: {
				refused: 'Aleph did not take the build service.',
				unreachable:
					'The build service did not come up or could not be reached through the relays.',
				attestation:
					'The build service did not show the measurement the app expects. The passphrase did not go out.',
				upload:
					'Aleph did not take the sealed image. Another try only uploads it again while this window stays open.',
				other: 'a step failed (details below).'
			},
			noAlephKey:
				'These books have no Aleph key of their own yet (Integrations → Aleph): it is the VM’s owner.',
			noRelay: 'None of these books’ relays offers /attest.',
			alreadyRunning:
				'A hosted bridge of these books is already running. Stop it first, then start again.',
			noNode: 'This node cannot start a confidential VM right now. Please choose another.',
			fewCredits:
				'Credits are short for the start: Aleph takes the VM only with {needed} credits in reserve (a day at {perHour} credits/h), the books’ Aleph key holds {credits}. Or let Le Space pay from a plan.',
			fewHours:
				'The plan is short for the start: Aleph takes the VM only with {needed} credits in reserve (a day at {perHour} credits/h), Le Space’s account for these books holds {credits}. Choose a bigger plan or extra hours.',
			noPlan: 'These books have no plan of the hosted bridge. Choose a plan first.',
			noPayer: 'Le Space Credits named no account for the VM.',
			creditsUnanswered:
				'Le Space Credits do not answer right now. Whether a plan is running and which account pays the VM cannot be checked this way; nothing went to the VM. Try again later.',
			creditsOff: 'Le Space Credits are off. Switch them on under Integrations → Aleph.',
			paused:
				'The network is paused: nothing is asked, started, unlocked or built for the hosted bridge. Resume in the “Network” menu at the top.',
			startRefused: 'Aleph refused to start the VM: no VM is running, nothing is charged.',
			notConfirmed:
				'Aleph has not confirmed the VM’s start yet. The request stays recorded; try “Unlock” again later or discard it with “Stop”.',
			noVm: 'These books have no hosted VM running.',
			noPort: 'The node did not open the VM’s port 443.',
			nodeUnverifiable:
				'This node’s attestation cannot be checked: AMD has no certificate for its processor at the firmware level it reports. Nothing was sent to the VM. Please “Stop” and start again on another node – this one is no longer preselected.',
			alephDown:
				'Aleph is not answering right now ({detail}). That is on Aleph’s side, not your books’: the VM keeps running, unlock it again later.',
			startupFailed:
				'The node failed to bring the VM up {attempts} times ({code}). Please “Stop” it and start again on another node.',
			deviceLabel: 'Hosted bridge (Aleph)'
		},
		nearBridge: {
			noKey: 'These books have no NEAR account yet: the owner’s device makes it.',
			notFunded:
				'The books’ NEAR account has no NEAR yet. Send it a little testnet NEAR (0.1 is plenty) first.',
			noRelay: 'These books use no relay yet: the bridge on Phala is reached only through one.',
			deviceLabel: 'Hosted bridge (Phala, NEAR)'
		},
		hostedSettings: {
			ownerOnly: 'Only a device of the books’ owner keeps settings for a hosted bridge.'
		},
		bridge: {
			unreachable:
				'The bridge cannot be reached. Is it running (pnpm bridge)? Whether it lets this page in, "Check status" under Integrations → Bridge says.',
			unknownDevice:
				'The bridge on this computer does not know this device: its token is from an earlier pairing. Pairing again with the bridge on this computer helps – a hosted bridge is not affected.',
			notPairedHere:
				'This device is not paired with the bridge on this computer. Pair it with its pairing code under Integrations → Bridge.',
			streamTooLarge:
				'The request is too large for the bridge’s node and was not sent. No need to pair again.',
			nodeUnreachable:
				'The bridge’s node cannot be reached over the network right now. No need to pair again: check in the “Network” menu at the top whether a Le Space relay can be reached, and otherwise reload the page.',
			notOverStream:
				'The bridge’s node does not take this, only the bridge on this computer with its token – this device was paired by invitation and has none.',
			nodeNotConnected:
				'The bridge’s node is not connected to this device right now, and without it no command reaches the bridge. Pairing again does not help: the app dials it again by itself – wait a moment and try again, or reload the page. Integrations → Bridge shows whether it is connected.',
			streamFailed:
				'The call over the bridge’s node failed on its way. Pairing again does not help: try again; if it stays so, reload the page.',
			hostedUnreachable: {
				aleph:
					'The hosted bridge on Aleph does not answer. If its VM is not running or still locked: start and unlock it under Integrations → Bridge. If it runs and is unlocked: check in the “Network” menu at the top whether a Le Space relay can be reached.',
				near: 'The hosted bridge on Phala (through NEAR) does not answer. If it is not running: start it under Integrations → Bridge. If it runs: check in the “Network” menu at the top whether a Le Space relay can be reached.'
			},
			outdated:
				'Your bridge is older than this app and does not know this function yet. Please update it: git pull, pnpm install, then restart pnpm bridge.',
			needsSync:
				'Pairing by invitation needs device sync switched on on this device (Integrations → Own devices).',
			deviceLabel: 'Bridge',
			originNotAllowed: 'This app address is not allowed in the bridge.',
			wrongCode: 'Wrong pairing code.',
			noCode: 'No pairing code active: restart the bridge with --pair.',
			httpGone:
				'The bridge answers this over its own node only, and that is not reachable right now. Is the bridge running? Under Integrationen → Bridge, “Status prüfen”; if its node is unpaired, pair it again there.',
			alephNotKept:
				"Aleph did not keep the backup: the bridge's account has {credits} credits, and keeping this backup for a day needs {required}. Put credits on it (app.aleph.cloud → Credits) and back up again.",
			alephRejected: 'Aleph did not keep the backup ({error}).',
			mailNotSetUp: 'The mailbox is not set up on the bridge (pnpm setup:mail).',
			paperlessNotSetUp: 'Paperless is not set up on the bridge (pnpm setup:paperless).',
			refused: {
				LLM_NO_CREDIT:
					'Your credit with {provider} is used up. Top it up there, then “Continue” on Home.',
				LLM_AUTH:
					'{provider} does not accept the API key: run pnpm setup:llm again, then restart the bridge.',
				LLM_MODEL:
					'{provider} does not know the configured model: pnpm setup:llm, then restart the bridge.',
				LLM_UNREACHABLE:
					'{provider} cannot be reached. Is the service running (for Ollama: the app)? Then “Continue” on Home.',
				BRIDGE_LLM_DAY:
					'This device has used as many of the language model’s tokens today as the bridge allows one device a day. It goes on tomorrow; the limit is in bridge.json (node.limits).'
			},
			enclave: {
				port: '{provider}’s enclave takes no connection on port {port} ({code}), but its machine answers. Mostly the network the bridge runs in blocks this port (VPN, firewall): use another network or another VPN exit. Otherwise the enclave is restarting. Then “Continue” on Home.',
				host: 'The machine {provider}’s enclave runs on does not answer the bridge at all ({code}). Is the bridge online? Otherwise it is off the network right now. “Continue” on Home later.',
				proof:
					'{provider}’s enclave could not be verified, so nothing was sent to it. Was it replaced? Run pnpm setup:llm on the bridge’s machine, look, and pin it again.'
			},
			llmNotSetUp: 'Reading receipts is not set up on the bridge (pnpm setup:llm).',
			paperless: {
				PAPERLESS_UNREACHABLE:
					'Paperless does not answer ({cause}). Is it running, and is the bridge’s address right? Change it with pnpm setup:paperless on the bridge’s computer.',
				PAPERLESS_TIMEOUT: 'Paperless did not answer in time. Is it still running? Then try again.',
				PAPERLESS_AUTH:
					'Paperless does not accept the API token: run pnpm setup:paperless again on the bridge’s computer.',
				PAPERLESS_TOO_LARGE: 'The document is larger than 15 MB and is not taken over.',
				PAPERLESS_NOT_A_RECEIPT:
					'The document is neither a PDF nor an image, and Paperless has no archive PDF of it.'
			},
			grant: {
				BRIDGE_SCOPE_MISSING:
					'This device may not use this at the bridge: {scope}. The device that paired the bridge decides what it may do, under Integrationen → Eigene Geräte → Erweitert.',
				BRIDGE_GRANT_EXPIRED:
					'This device’s access to the bridge has lapsed because it did not use it for 90 days. On the device that paired the bridge: Integrationen → Eigene Geräte → Erweitert → Renew.',
				BRIDGE_BACKUP_HOUR:
					'This device has started as many backups in the last hour as the bridge allows. Try again later.'
			},
			senderUnverified: 'The sender is not confirmed (DKIM/SPF): approve first.',
			noModel: 'No model gave a usable answer ({reasons}).'
		},
		ucep: {
			unreachable: 'The invoice app cannot be reached right now. Is it open and unlocked?',
			oldVersion:
				'This version of the invoice app does not know matching yet. Please update the invoice app.',
			scopeMissing:
				'The pairing does not allow this yet: please pair the invoice app again (unpair, then connect again) so that Belege may read issued invoices and report payments.',
			draftScopeMissing:
				'The pairing does not allow this yet: please pair the invoice app again (unpair, then connect again) so that Belege may propose invoices to it. The invoice app needs version 0.4 or later for this.',
			invoicePdfMismatch: 'The PDF of invoice {number} does not match what the app states.',
			invoiceXmlMismatch: 'The XRechnung of invoice {number} does not match what the app states.',
			notInvoiceApp: 'This invitation is not from an invoice app.',
			peerUnreachable: 'The invoice app cannot be reached under this peer ID right now.',
			eigenbelegPdfLater:
				'Eigenbeleg {number} has been created, but its PDF only comes over a direct connection – which could not be made just now. Please try again later.',
			eigenbelegPdfMismatch: 'The PDF of the Eigenbeleg does not match what the app created.'
		},
		eigenbeleg: {
			needWhat: 'What was paid for? That belongs on the Eigenbeleg.',
			needWhy: 'Why is there no receipt from the other party? One sentence is enough.',
			exists:
				'This payment already has Eigenbeleg {number}. Replace it with “Create Eigenbeleg again” – the old one is kept, marked replaced – or set it aside in the receipts view.',
			nothingToReplace:
				'This payment no longer has a linked Eigenbeleg that could be replaced. Just create a new one.',
			saveFailed: 'The Eigenbeleg could not be saved.'
		},
		aleph: {
			exists: 'This month already has usage proof {number}.',
			nothing: 'The account moved no credits this month: no proof needed.',
			saveFailed: 'The usage proof could not be saved.',
			noneToCorrect: 'There is no usage proof for this month yet that could be corrected.',
			sameAgain:
				'Aleph gives the same figures for this month as in {number}: nothing to correct. If the proof was made with a wrong valuation, the bridge has to run the new version first.'
		},
		filecoinPay: {
			exists: 'This month already has the Filecoin Pay usage statement {number}.',
			nothing: 'Nothing was settled, paid in or taken out in this month.',
			saveFailed: 'The Filecoin Pay usage statement could not be saved.'
		},
		akash: {
			exists: 'This month already has Akash usage statement {number}.',
			nothing:
				'The wallet had no network fees, no top-up and no usage this month: no statement needed.',
			saveFailed: 'The Akash usage statement could not be saved.'
		},
		wallets: {
			bitcoin: {
				private:
					'That is a private key. It can spend money: do not enter it anywhere. Belege has not stored it. What is needed is the public account key, which starts with zpub, ypub or xpub.',
				seed: 'That looks like a seed phrase. It can spend money: do not enter it anywhere. Belege has not stored it. What is needed is the public account key, which starts with zpub, ypub or xpub.',
				format:
					'That is not an account key. It starts with zpub, ypub or xpub and is found in your wallet’s settings.',
				checksum:
					'The account key’s checksum is wrong: a character may be missing. Copy the whole key again.',
				type: 'An xpub does not say which addresses your wallet uses. Choose the kind of address.',
				lookAhead: 'The look-ahead is a whole number from {from} to {to}.',
				known: 'This key is already here: it belongs to the wallet {name}.',
				knownInBridge:
					'This wallet is already here: {name}. Belege reads it with the key in the bridge’s keychain. To keep the key in your books, remove the wallet and add it again with the key; its bookings stay.',
				ownerChanges:
					'Only the owner of the books can enter, change or delete a Bitcoin wallet’s account key.',
				ownerReads:
					'The owner’s device reads this wallet: its account key opens only there. You see the bookings after the owner’s sync.',
				missing:
					'This wallet’s account key is missing from your books. Remove the wallet and add it again with the key; its bookings stay.',
				bridgeOutdated:
					'The bridge is too old for Bitcoin keys from the app. Update it and restart it. Nothing was booked.'
			},
			costCentre: 'Cost centre: up to 36 letters and digits, no spaces – {value}',
			ledgerAccount: 'Not an account number for {asset}: {value} (4 to 8 digits)'
		},
		export: {
			notReady: 'This month is not ready for export yet.',
			notRecorded: 'The export could not be recorded – nothing was downloaded. Try again.'
		},
		classify: {
			ownAccount: 'own account',
			ibanOnOtherSide: 'IBAN of this account on the other side'
		}
	},
	language: {
		label: 'Language',
		de: 'Deutsch',
		en: 'English',
		quoted: '“{text}”'
	},
	theme: {
		toLight: 'Switch to light mode',
		toDark: 'Switch to dark mode',
		light: 'Light mode',
		dark: 'Dark mode'
	},
	technical: {
		on: 'Simple',
		off: 'Technical',
		title: 'Switch between simple and technical explanation',
		tag: 'Technical'
	},
	pageQr: {
		open: 'This page as a QR code',
		dialog: 'QR code of this page',
		hint: 'Scan with your phone – opens exactly this page.'
	},
	portals: {
		title: 'Customer portals',
		intro:
			'Fetch invoices straight from your customer account. A browser on the bridge’s Mac signs in and only downloads the invoices.',
		unpaired: 'Pair the bridge first.',
		none: 'The bridge knows no customer portals.',
		state: {
			'logged-in': 'signed in',
			'needs-login': 'sign-in expired',
			never: 'never signed in'
		},
		lastLogin: 'signed in on {date}',
		lastRun: 'last fetched on {date}: {count} invoices',
		lastRunFailed: 'last fetch on {date} failed',
		lastRunRefused: ', {count} refused',
		login: 'Sign in',
		loggingIn: 'Waiting for the sign-in in the browser window …',
		loginHint:
			'A browser window opens on the bridge’s Mac. Sign in there – you enter any code or security check yourself. The window then closes.',
		cancel: 'Cancel',
		fetch: 'Fetch invoices',
		fetching: 'Fetching invoices …',
		fromMonth: 'from month',
		logout: 'Sign out',
		logoutHint: 'Ends the session and deletes the browser profile on the Mac.',
		result:
			'{listed} invoices since {since} · new: {new} · already there: {known} · duplicate: {duplicate}',
		refused: ' · refused (no PDF or similar): {count}',
		read: ' · read: {count}',
		error: {
			offline: 'The bridge cannot be reached.',
			unpaired: 'The bridge does not know this device (pair again).',
			needsLogin: 'The sign-in has expired: please “Sign in”.',
			busy: 'The portal is busy with another operation right now.',
			cancelled: 'Sign-in cancelled.',
			timeout: 'No sign-in happened within 10 minutes.',
			step: 'The portal looked different than expected (step “{step}”). See bridge/README.md, customer portals.',
			browser:
				'The browser for the portals is missing on the bridge: pnpm --filter @belege/bridge exec playwright install chromium',
			profile: 'The portal’s browser profile is still open.',
			unknownInvoice: 'This invoice is no longer on the bridge: please fetch again.',
			recordingOff: 'This bridge cannot record portals.',
			notRecorded: 'There is no recording.',
			noDownload:
				'No invoice was downloaded in the recording: please record again and download one.',
			unusable:
				'The download button has neither a name nor a fixed attribute: it cannot be found again like this.',
			rejected:
				'The recipe would contain personal data (email, IBAN or a long number) and was not saved.',
			noRecipe: 'No recorded recipe is saved for this portal.',
			credentialsCancelled: 'No password entered – nothing saved.',
			credentialsEmpty: 'The password was empty – nothing saved.',
			credentialsInvalid: 'Please enter a username or an email address (one line).',
			credentialsUnsupported:
				'The password window only exists on the Mac. On the bridge’s computer: pnpm setup:portal',
			credentialsOff: 'This bridge cannot save login details from here.',
			hostsUnconfirmed: 'Please first confirm every further address the path visits.',
			newInvalid:
				'Please give a name (without email address or long numbers) and a start page with https://.',
			notLocal: 'Only your own portals can be removed.'
		},
		local: {
			badge: 'own recipe, local',
			pending:
				'New portal – not saved yet. Stop the recording and save it, otherwise it disappears again.',
			remove: 'Remove portal',
			removeHint: 'Deletes this portal’s recipe, browser profile and login details on the Mac.',
			removeConfirm:
				'Remove “{name}”? Recipe, browser profile (the session) and saved login details are deleted on the Mac. Receipts already fetched stay.'
		},
		new: {
			title: 'Record a new portal',
			intro:
				'For a vendor the bridge does not know yet: enter a name and start page, sign in in the bridge’s window, click through to an invoice and download it. From then on the bridge fetches the invoices there by itself.',
			name: 'Name',
			namePlaceholder: 'e.g. Anthropic',
			start: 'Start page',
			button: 'Record a new portal',
			starting: 'Opening the window …',
			hint: 'You do the sign-in yourself in the window – including codes, “Sign in with Google” and security checks. Passwords and inputs are never recorded.',
			recording:
				'Sign in in the bridge’s window, click through to an invoice and download it. Then “Stop recording” here.',
			saved: '“{name}” saved – it is now under Integrations → Customer portals.',
			imported: ' The downloaded invoice has been taken over as a receipt.',
			technical: [
				'The bridge creates its own portal (ID local-<name>) with its own browser profile under ~/.config/belege/portals/local-<name>/ and opens its Chromium on the start page. Only the origin and path of the address are kept; parameters and anchors (often with tokens) are discarded.',
				'What is recorded are real clicks on links and buttons, as role and name. Sign-in pages (password field, addresses like …/login or accounts.…) are not recorded, and whatever came before them is dropped: the later fetch starts signed in.',
				'If the invoice is on another address (such as invoice.stripe.com), the review shows it, and you confirm each one individually. Apart from the vendor’s site, the fetch may only visit these addresses (allowedHosts); any other navigation is aborted.',
				'The recipe lives only on the Mac: ~/.config/belege/recipes/local-<name>.json (0600), without email addresses, IBANs or long numbers. The downloaded PDF becomes a receipt like any fetched invoice.'
			]
		},
		credentials: {
			title: 'Login details',
			username: 'Username or email',
			save: 'Save login details',
			saving: 'Waiting for the password window …',
			hint: 'You enter the password in a window on your Mac – it goes straight into the Keychain and never through this page.',
			stored: 'Login details saved: the bridge will fill in the sign-in form from now on.',
			storedBadge: 'Login details saved',
			delete: 'Delete login details',
			deleted: 'Login details deleted.',
			technical: [
				'The app only sends the username to the bridge (POST /portals/<portal>/credentials). The bridge uses osascript to open a macOS dialog with hidden input; the portal’s name and address go in as arguments, not into the script.',
				'The password ends up in the macOS Keychain (service belege-bridge, account portal:<portal>), the username in ~/.config/belege/bridge.json. No log and no response contains the password; the app only learns that login details exist.',
				'“Delete login details” removes both. You still enter codes (SMS, email) and security checks yourself in the window.'
			]
		},
		record: {
			start: 'Record portal',
			startHint:
				'Click through to the invoices yourself once – the bridge remembers the path and walks it alone from then on.',
			hint: 'In the bridge’s window, click through to your invoices and download one. Passwords and inputs are never recorded.',
			stop: 'Stop recording',
			reviewTitle: 'Recorded steps',
			none: 'No click recorded.',
			noDownload: 'No download detected – the recording cannot be saved like this.',
			paused: 'Nothing was recorded on sign-in pages ({count} clicks).',
			download: ' (download)',
			unusable: ' – cannot be found again, will be skipped',
			page: 'Page {path}',
			on: ' on {host}',
			invoiceKept: 'The downloaded invoice is taken over as a receipt when saving.',
			hostsTitle: 'Further addresses',
			hostsHint:
				'The path leads through addresses outside the vendor’s site. The fetch may later visit only what you confirm here.',
			hostConfirm: '{host} is part of the invoice path',
			savedInvoice: ' The downloaded invoice has been taken over as a receipt.',
			save: 'Save as recipe',
			discard: 'Discard',
			saved: 'Recipe saved: the next fetch takes this path.',
			export: 'Export recipe',
			exportHint:
				'Downloads the recipe as JSON – for sharing, for instance for a future open recipe collection (@le-space/portal-recipes). It only contains roles, names of buttons and links, and patterns, no inputs.',
			role: {
				link: 'Link',
				button: 'Button',
				tab: 'Tab',
				menuitem: 'Menu item',
				element: 'Element'
			}
		},
		technical: [
			'The bridge starts its own Chromium (Playwright) with one profile per portal under ~/.config/belege/portals/<portal>/profile (0700) – not your everyday Chrome. The session stays in this profile; “Sign out” ends it and deletes it.',
			'A password, if you store one with “Save login details” or pnpm setup:portal, lives in the macOS Keychain (belege-bridge, portal:<portal>). You always enter codes and security checks yourself. No language model and no screenshots are involved.',
			'Every file must be a PDF by its bytes (at most 15 MB). The app recognises duplicates by the invoice ID (vodafone:<id>) and by the SHA-256.',
			'“Record portal” only remembers real clicks on links and buttons as role and name (digits as the pattern \\d+) and visited pages as masked paths. Input fields, keystrokes and everything on pages with a password field are left out; the downloaded invoice (a PDF) becomes a receipt when saving. The recipe is stored as ~/.config/belege/recipes/<portal>.json (0600) on the Mac and is rejected if it would contain an email address, an IBAN or five digits in a row. The fetch then replays the clicks without a language model.'
		]
	},
	support: {
		link: 'Help & support',
		title: 'Help & support',
		contact: 'Questions and problems with Belege:',
		billing: 'Payment and credits:',
		send: 'What helps: what you wanted to do, what happened instead, and the diagnosis below. Screenshots only without real bookings, amounts, names, IBANs or receipt texts – better with sample data.',
		never:
			'Le Space never asks for your recovery words, your passkey, keys, tokens or passwords. Whoever asks for them is not Le Space – send them to no one.',
		security: 'Found a security weakness? Please do not report it in public, but to',
		securityPolicy: '– what happens then is in',
		diagnosisTitle: 'Diagnosis',
		diagnosisHint:
			'The version, where the app is, the last error message (numbers, addresses and quoted text removed) and the browser – nothing of your books. Read it before you send it.',
		copy: 'Copy diagnosis',
		copied: 'Copied.',
		copyFailed: 'Copying did not work – select the text and copy it yourself.',
		close: 'Close'
	},
	footer: {
		verlauf: 'History',
		madeWith: 'Built with',
		build: 'Build',
		releaseExact: 'Released version – the notes are in the release on GitHub.',
		releaseAfter: '{count} changes after version {release}, not released yet.',
		source: 'Source code',
		privacy: 'Privacy & technology',
		privacyPolicy: 'Privacy policy',
		imprint: 'Imprint'
	},
	consent: {
		title: 'Before you start',
		intro:
			'Le Space Belege brings your bank accounts, crypto wallets and exchanges together with your receipts – locally on your device, not in a cloud. This explains where your data is stored and what leaves this computer – briefly for everyone, and in detail with the “Technical” switch.',
		highlights: {
			local: {
				title: 'Local, not in a cloud',
				text: 'Your books live in this browser and on your own devices, sealed with your passkey. Le Space runs no server that holds them.'
			},
			crypto: {
				title: 'Crypto included',
				text: 'Kraken and your own wallets – Bitcoin, Ethereum and other EVM chains, Cosmos, Monero – booked in euros at the day’s rate with its source, matched like bank payments, and in the DATEV export.'
			},
			books: {
				title: 'Bank and receipts, matched',
				text: 'Bank transactions and receipts from mail, upload or portals found for each other – one DATEV package a month for your bookkeeping.'
			}
		},
		// How anybody checks that the domain serves the published app (docs/verify.md).
		verify: {
			title: 'Is this the real app? Check it.',
			text: 'Every version of Belege has a fingerprint, the CID, and it is public on GitHub. You can check for yourself whether belege.le-space.de points at exactly this version – in one minute, with nothing to install. Whoever wants more downloads the app and computes the fingerprint.',
			link: 'How to check',
			forged:
				'Best open the guide on GitHub yourself (Le-Space/belege): a forged app could link to the wrong place here, too.'
		},
		earlyHeading: 'Still early.',
		earlyBody:
			'Le Space Belege is in development. Keep storing your bank statements and receipts somewhere else as well.',
		terms: {
			heading: 'Use and liability',
			items: [
				'Le Space Belege is provided free of charge by Le Space UG (haftungsbeschränkt), as free software (AGPL-3.0). There is no warranty that the app works without errors or stays available.',
				'Le Space UG is liable only for intent and gross negligence. Statutory liability for injury to life, body and health and under the Product Liability Act is not affected.',
				'Your books are only on your devices, not with us. Keeping them safe is up to you: make backups, connect a second device, and keep your bank statements and receipts elsewhere too.',
				'Belege is not a cloud app: without a backup and without a second device, a lost device or cleared site data takes the books with it. Le Space has no copy and cannot restore anything.',
				'Le Space knows neither your passkeys nor your recovery words and cannot restore them. If all of them are lost, the books and the backups can never be read again. Keeping them safe is up to you alone.',
				'Le Space Belege prepares your bookkeeping; it replaces neither bookkeeping nor tax advice. Check matches, amounts read and every export before you pass it on – the AI can be wrong too.',
				'The DATEV export is still in development, not checked for every constellation and not certified by DATEV. Check every export yourself or with your tax adviser; please report errors to belege@le-space.de.'
			],
			imprint: 'Imprint',
			privacy: 'Privacy policy of Le Space UG',
			// Draft (#1053): for the lawyer's review before it is final.
			read: 'I have read Use and liability.'
		},
		technicalHeading: 'Under the hood',
		integrationNames: {
			monero: 'Monero (the wallet’s export, read only in the browser)',
			paperless: 'Paperless-ngx (your own archive, on this machine)',
			'aleph-backup': 'Aleph Cloud (backup through the OrbitDB Storage Bridge)',
			hibiscus: 'Hibiscus (banks via FinTS/HBCI)',
			camt: 'CAMT.053 bank statements, e.g. Revolut Business',
			enablebanking: 'Enable Banking (banks in Europe via PSD2, with your own application)',
			alchemy: 'Alchemy (EVM, with your own key)',
			blockscout: 'Blockscout (EVM without a key; Filecoin Pay, also with your own key)',
			'filecoin-pay-index': 'Goldsky (index of Filecoin Pay)',
			'cosmos-nodes': 'Nym, Nodes Guru, PublicNode, Polkachu, Ecostake (Cosmos nodes)',
			'akash-indexer': 'Akash Console (indexer, older Akash history)',
			aleph: 'Aleph Cloud (credits of your own accounts, read only)',
			coingecko: 'CoinGecko (rates)',
			'kraken-rates': 'Kraken (rates)',
			ecb: 'European Central Bank (currency reference rates)',
			cbr: 'Bank of Russia (the ruble rate; cross rates through the ruble)',
			nbk: 'National Bank of Kazakhstan (the tenge rate)'
		},
		features: {
			title: 'What Le Space Belege can do',
			more: 'All features in more detail: docs/features.md in the source code.',
			privacy: {
				name: 'Privacy & storage',
				items: [
					'A passkey instead of a password; every entry and every receipt file is sealed with a key derived from the passkey.',
					'Everything stays in this browser – Le Space runs no server for your books.',
					'The network can be paused at the top at any time; own devices and the invoice app can each be switched on and off.'
				]
			},
			payments: {
				name: 'Payments',
				items: [
					'Bank transactions from Hibiscus and through Enable Banking (both via the bridge) and bank statements as CAMT.053, for example from Revolut or GLS.',
					'One financial year after another; related bookings are one click away.',
					'Mark, document and settle private payments from the business account.'
				]
			},
			receipts: {
				name: 'Receipts',
				items: [
					'From the bookkeeping mailbox, by upload, from a folder and from customer portals (Vodafone, your own by recording).',
					'Senders without DKIM/SPF wait for your approval; signs of fraud are pointed out.',
					'Copies of an invoice are recognised; a payment without a receipt gets an Eigenbeleg (self-made receipt).'
				]
			},
			matching: {
				name: 'Matching',
				items: [
					'Points for amount, invoice and customer number, IBAN, vendor and date: confident pairs are linked, the rest becomes a question.',
					'Transfers between your own accounts (also across chains and bridges), bank fees and refunds need no receipt.',
					'Vendor accounts for prepaid balances and collective invoices; Le Space Belege learns from your links.'
				]
			},
			ai: {
				name: 'AI – only on click (✦)',
				items: [
					'Extract receipts, keep searching in the private mailbox, suggest a receipt, a counter-booking or an account, explain inconsistencies, check a trip.',
					'With your own model in the bridge, after redaction; Le Space runs no AI.',
					'Token usage and costs in view.'
				]
			},
			crypto: {
				name: 'Crypto',
				items: [
					'Kraken and your own wallets on Cosmos chains (Nym, Akash), EVM chains (Ethereum, Base, …) and Bitcoin.',
					'Every booking in euros with quantity and daily rate plus its source: CoinGecko, Kraken, ECB, DEX pool (Uniswap), trade price, migration or by hand.',
					'Swaps – also across chains –, token migrations and dust; Aleph balances as a monthly statement.'
				]
			},
			export: {
				name: 'Bookkeeping & export',
				items: [
					'Every booking with an SKR 03 account and BU key; your chart of accounts can be imported.',
					'One ZIP per month: DATEV booking batch (EXTF) for your bookkeeping, the receipts as PDF and a statement per account.'
				]
			},
			travel: {
				name: 'Travel expenses',
				items: [
					'Trips with their receipts, meal allowances by times and countries, mileage (a family member’s car too) and hospitality.',
					'Recognised from tickets, hotel invoices and calendar invitations, proposed by dates and route – made only on your click.',
					'A monthly travel statement as a numbered PDF, booked on SKR 03 accounts, its payout linked to it.'
				]
			},
			devices: {
				name: 'Devices & collaboration',
				items: [
					'The same books on phone and computer; a device only gets them once it proves the passkey.',
					'Devices meet via public relays, at the relay of your own bridge on the same network, or with no relay at all by QR code – or via all of them, in which case a new device only gets in on your own network.',
					'The phone uses the computer’s bridge; Le Space Belege can be installed as an app.',
					'Invoice app (UCEP): have Eigenbelege (self-made receipts) created and report paid invoices; read-only access for an assistant.',
					'Members: the bookkeeping works in your books with their own passkey, under their own name, and backs them up too.'
				]
			}
		},
		identity: {
			title: 'Identity: your passkey',
			simple: [
				'Nothing works without a passkey. Your passkey is your identity: it signs you in and unlocks your books. There is no username or password.',
				'Your passkey must support an extra feature called PRF, from which the key for your data is created. If it can’t, the books stay locked.',
				'The same passkey also signs you in to the invoicing app at rechnung.le-space.de. It makes keys of its own there and cannot open your books with them – but what that site serves is trusted with your passkey too.'
			],
			technical: [
				'A WebAuthn passkey with P-256 (ES256), stored as discoverable. Your DID (did:key:…) is its public key, formed by @le-space/orbitdb-identity-provider-webauthn-did. The private key never leaves the authenticator.',
				'The PRF extension (CTAP hmac-secret) is mandatory. If the authenticator provides no PRF secret, start-up aborts; there is no unencrypted fallback.',
				'Passkey prompts: creating 2, unlocking 1, restoring on a new device 3, opening with recovery words 2.',
				'The passkey’s relying party is belege.le-space.de. Its /.well-known/webauthn file names https://rechnung.le-space.de as a related origin (WebAuthn Related Origin Requests; Chrome, Edge and Safari), so the invoicing app can use this passkey. It asks the PRF with an input of its own, so its PRF output and every key derived from it are unrelated to the books’ keys. The browser cannot bind a PRF input to an origin, though: a changed build of that site could ask for Belege’s input after you confirm the passkey. That site is therefore deployed like Belege: only a tested release tag, published by its IPFS CID (Le-Space/invoice, docs/deploy.md).'
			]
		},
		storage: {
			title: 'Storage: only in this browser, always encrypted',
			simple: [
				'Your bookings, receipts and settings are stored only in this browser on this device – nowhere else, not with us either.',
				'Everything is encrypted, with keys made anew each time you unlock: your passkey opens its slot in your books’ vault for them. The keys themselves are never stored unsealed: at rest there is only the sealed vault, which your passkey or your recovery words open.',
				'What the page shows, browser extensions allowed to run here see as well. For Belege, a browser profile of its own without extensions is the safe choice.'
			],
			loss: 'If you lose every passkey of your books and have no recovery words, you lose access to your data. Nobody can recover it then, not even us. So write down the 24 words under Settings → Keys, or add a second passkey. If you delete this browser’s site data, the data here is gone as well.',
			lossHeading: 'Important:',
			keysDoc: 'How the keys work',
			technical: [
				'From the passkey’s PRF response, HKDF-SHA-256 derives the AES-GCM key that seals every database (info belege/db-key/v1), and the names of the databases (belege/db-name/v1:<collection>), so that no address can be guessed from the DID. None of this is stored on your own devices; a member’s browser keeps the keys it was given, sealed, in its member vault (below).',
				'No private key is kept on the device: the books write as an identity of their own, an Ed25519 key made at every unlock from a secret of the books, which comes from the same PRF response (belege/books-secret/v1). It lives only in the memory of this session. The passkey itself signs nothing for the databases; its DID is named as the author of every entry.',
				'Stored are the OrbitDB document databases transactions, receipts, partners, accounts, settings, matches, questions, events and travel, on Helia with LevelBlockstore and LevelDatastore in IndexedDB (belege/helia-blocks, belege/helia-data, belege/orbitdb). Every entry is encrypted with AES-GCM and, as a whole, once more with a key of its own (belege/replication-key/v1): without it, neither an entry’s content nor its writer, time or links can be read, and the databases’ names do not say what they hold. Receipt files have a separate key (belege/blob-key/v1).',
				'localStorage holds no key in the clear and no entry of the books. Readable there: the passkey details (credential ID, public key, DID, PRF input); beside the sealed vaults the names you gave your passkeys, their credential IDs and, for books you are a member of, the books’ name; some two dozen choices and flags of this page – whether the notice was read, light/dark, the language, the year, the network (paused, own devices, where devices meet, the bridge shared), which books an unlock opens, what is folded open or dismissed, export options, the automatic backup and the way a backup comes back, whether the books have moved and, after a backup from before version 0.22 was restored under another passkey, the DID of the passkey that wrote them then; a random value of this device that gives its peer key only together with the passkey; the address of your own network’s relay (see “Network”); on a device that joined by QR with a passkey of its own, a flag that it still publishes its entry on Aleph once the books keep their vault there; after “New keys for the books” the identifiers of your own devices to dial, until they are reached; for the matching, per books, how many payments, receipts and links there are and the time of the last change; of the wallet chart only hashes of what is hidden. Sealed there, besides the vaults: the log of device sync (the newest 300 lines – which device, and a receipt’s file name, size and date or a payment’s counterparty and amount), under a key of its own. sessionStorage holds, for one tab and briefly: an invitation that came by QR link, the bank’s one-time code on the way back from Enable Banking, and markers for a reset in progress and for opening other books. Books from earlier versions may still have the passkey’s signature over their earlier identity document in localStorage.',
				'The books’ vault (#406) is kept in localStorage, sealed: the root of every key under a random vault key, and for each passkey a slot holding that key, sealed under a key from the passkey’s PRF response (AES-256-GCM). The same sealed vault is kept in the books’ sealed settings and syncs with them between your devices (#962): a passkey added or removed on one device counts on all of them afterwards; for that, each removed passkey has the time it was removed beside it. Whoever wants also keeps it on Aleph – asked once after the first backup, and under Settings → Keys, with a single passkey too: sealed, at addresses derived from passkey and root, with each passkey’s credential ID and no names; at the address from the root also the paying Aleph account of the backups, sealed under a key from the root. So an empty device finds vault, account and backups with any of these passkeys. “New keys for the books” (#627) makes a new root and a new vault with the earlier roots inside; the books are packed in the browser, sealed (a key from the new root, IndexedDB belege-rekey), taken over into new databases, and the pack is deleted after. The new vault goes into the old books (books/successor), so other devices with a passkey in it switch. A backup made before opens with the earlier root; only entries the books of that time signed count (identity and signature checked), and they add only records today’s books do not have – no settings, the receipt files sealed anew (#628).',
				'If this browser is a member of someone else’s books, it also keeps a member vault there (belege.memberships.v1): the key bundle and the member’s own root, sealed like the books’ vault, with a slot for the member’s passkey. After each of the member’s backups it is kept on Aleph too, at an address from this passkey’s PRF response (belege/vault-index/member/v1): sealed, without names, with the paying account sealed under the member’s root.'
			]
		},
		network: {
			title: 'Network: off',
			simple: [
				'Le Space Belege connects to no one. No peer-to-peer, no relay, no server: your books do not leave this browser.'
			],
			titleDevices: 'Network: own devices only',
			options: 'Settings',
			devices: 'Sync own devices',
			devicesText:
				'Your books and receipts also on your phone or a second computer with the same passkey. The devices connect via a Le Space relay (found via Aleph, see “Le Space relays”) and, where possible, directly; everything is encrypted before it leaves the device. Each device fetches the receipts’ files from your other devices in the background, as they are stored – sealed – so that a receipt opens even when the device it was added on is off; never from the bridge. If no direct connection comes about, the sealed entries of the books go through the relay, the receipts’ files do not. Or, in the network menu at the top under “Where devices meet”, without a relay by QR: two devices on the same network scan each other’s code and connect directly – then Le Space Belege asks neither Aleph nor a relay nor a STUN server, and the code shows only the device’s identifier and its addresses on the local network. Or “Only on your own network”: the devices meet at the relay of your own bridge (set up on the computer with `pnpm setup:relay`) – then Le Space Belege asks neither Aleph nor a public relay nor a STUN server, and your computer sees only the addresses on the local network and when the devices are connected. Or “Both”: all three ways at once, but a device the books don’t know yet only gets in by QR or via your bridge’s relay – only after that via the public relays as well. A device only gets the books once it proves that it has the same passkey – or, with a passkey of its own, once you allowed it on a device with the books: after it answered your invite by QR, that device asks “Allow?” and only then gives it the vault, sealed with a one-time key that lives in the new device’s memory only; over the same connection the two devices’ nodes then connect (#962). That is the one exception to nothing happening before the proof: the new device, which has no books yet, accepts this one exchange, once and for ten minutes at most; the relay and other peers get none of it, not even encrypted. The relay sees that two devices are talking to each other and their IP addresses, never the databases and never contents. Applies to this device, from the next unlock. On a computer with a bridge you can additionally share the bridge with your own devices (Integrations → Own devices): then the phone uses bank, mailbox, AI and wallets via this computer – only the shared queries, encrypted; the bridge’s credentials stay on the computer. Or you pair the bridge by invitation (Integrations → Bridge): then it connects to the same relays itself, and your devices reach it there, even with no browser open on the computer. The relay sees only its id and encrypted data. The bridge gets a key of its own for this, never your devices’ key, and reaches none of your books.',
			collaboration: 'Collaboration',
			collaborationText:
				'Members in your books, the bookkeeping first. Under Integrations → Collaboration the person makes a join code, and you admit them. Who “writes along” gets the keys to read your books, write in them and back them up, the bridge only if you tick it; who “reads along” only the keys to read – never their root, never your passkeys or recovery words. They write under their own name, and their devices sync through device sync like yours. Take a member out, and no device of the books accepts what they write after, and their devices so far are refused. What they have seen cannot be taken back, and with their keys they could read later entries until you give the books new keys (Settings → Keys). Chat and video come later.',
			technical: [
				'A libp2p node runs in the browser because OrbitDB needs one – without transports, without a bootstrap list and without peer discovery. It cannot dial anyone and listens on no address. Only when you pair Le Space Belege with your invoice app is a second, separate node added that connects to a relay (see “Invoice app” below); it cannot reach your books.',
				'Its peer key (Ed25519) is created anew in every session and stored nowhere.',
				'With “Sync own devices” this node gets the transports of the invoice app node: WebSocket to the relay, a reservation there, WebRTC for the direct connection, plus gossipsub for OrbitDB. Its peer key then comes from the passkey and a random value of this browser, so that each device has its own stable identifier. The devices know each other through sealed entries in the settings (`device:<identifier>`). Before a device gets anything, it proves the passkey: an HMAC over both identifiers with a key that is derived from the passkey and never transmitted. Until then the node answers only identify and the relay – no gossipsub, no OrbitDB heads, no Bitswap, no bridge. After that each device fetches the receipt files its receipts name and it lacks over Bitswap from the connected own devices (receipts/prefetch.js), never through a public relay: sealed 1 MiB blocks, two files at a time, up to 32 MiB per file, a failed one again later; not while the network is paused. The blocks of the entries themselves – sealed, as stored – come over the same Bitswap through the relay too when there is no direct connection (sync/books-bitswap.js).',
				'In the “Without a relay, by QR” mode the node has the transport of @le-space/libp2p-webrtc-qr and a WebSocket that reaches only the own bridge’s node on this computer (127.0.0.1 or ::1) – it refuses every other address: no relay address, no query to Aleph. So this computer’s bridge serves the own devices without the internet too. Invitation and answer are each a WebRTC SDP with local candidates only (no STUN), signed with the device’s peer key and checked against the peer ID inside; because the SDP contains the DTLS fingerprint, the signature binds the connection to both identifiers, as Noise otherwise does. A code is valid for ten minutes. The passkey proof runs on this connection as on any other. The mode is stored sealed in the settings (`network-mode`) and as a copy in this browser.',
				'In the “Only on your own network” mode the node dials the bridge’s relay via WebRTC-Direct (`/ip4/<address on the local network>/udp/<port>/webrtc-direct/certhash/…`): the browser checks the relay’s certificate via its hash in the address, without a certificate authority and without installation. The bridge listens only on the one chosen address, never on all, and uses its own P-256 certificate valid for ten years, so that the address stays the same. The address is stored sealed in the settings (`lan-relay`) and as a readable copy in this browser (localStorage), because the node is built before the books are open: an address on your local network, the port, the hash of the relay’s certificate and the relay’s peer ID. The app fetches it from the bridge when pairing. The connections between the devices use local candidates only (no STUN), and Noise encrypts them end to end as with the public relay.',
				'In the “Both” mode the node has all transports: QR, WebRTC-Direct to the bridge’s relay, WebSocket to the public relays. If a device the books don’t know yet (no `device:<identifier>` entry) proves the passkey, the proof only counts on a connection that was made by QR or runs via the bridge’s relay; on any other path the node aborts, on both sides. So someone who has the passkey but is not on your own network gets nothing. In every mode, besides: a device the books don’t know counts only over your own network or once you let it in under “Own devices”; only books that never knew another device let their first one in.',
				'Without “Sync own devices”, with the bridge on this computer paired by code: a third, small node reaches only this bridge’s node, by WebSocket on 127.0.0.1 or ::1 – no relay, no other address, it listens nowhere and holds no books. Its peer key is this device’s (derived from the passkey, stored nowhere). It fetches the node’s invitation over HTTP (POST /node/invitation, with the token) – only for a node these books never paired, not after “Kopplung lösen” –, pairs the node with it, and calls the bridge over that stream from then on; pairing, /health, /lan-relay, shares, uploading a backup and the customer portals stay on HTTP. While the network is paused it dials nothing.',
				'Paired by invitation, the bridge has a libp2p node of its own (bridge/src/node.js): an Ed25519 peer key next to bridge.json, TCP and WebSocket on 127.0.0.1 only, a reservation at the books’ relays (Circuit Relay v2), no DHT, no peer discovery, no gossipsub. It offers the UCEP extension belege-bridge; `request` runs the same commands as HTTP, except pairing, shares for an assistant, customer portals and uploading a backup. Only a peer that proves the bridge’s key and is on the books’ device list gets in. A device derives that key from the books’ root (belege/bridge-auth/v1 and a generation that “Kopplung lösen” moves on) and hands it over once, at pairing; the bridge keeps it in its keychain (account bridge-auth). The devices accept this proof from this one bridge only and let it reach none of their protocols – no gossipsub, no Bitswap of the books, no OrbitDB heads – except /le-space/bridge-blocks/1.0.0: a Bitswap of its own with a store in memory only, on which the bridge hands over big answers (mail attachments, Paperless originals) sealed, under a key made for that answer. The relay sees the ids of the bridge and the devices, times and sizes, never content: Noise encrypts every connection end to end.',
				'Members (#6): the join code (belege-join:) carries a one-time x25519 key, the member’s DID from their own root and their device’s id; none of it is secret. The owner’s device gives that DID write access in every access list (OrbitDBAccessController), writes member and device sealed into the settings and seals the key bundle to the one-time key (ECDH, HKDF belege/member-join/v1, AES-256-GCM). The bundle holds the database, replication, receipt-file and device-proof keys, for a member who writes the backup key and – if ticked – the base of the bridge key, the databases’ names and addresses and the books’ public identity – never the books’ root, their secret or the vault key. Both sides show the same fingerprint of the one-time key. Taking a member out (#614) does not revoke the write access – OrbitDB checks old entries against the current list too when it syncs – but writes removed:<DID> with the hashes of all the member’s entries so far into every access list; after that an entry of the member’s counts only if its hash is there.',
				'The page loads no fonts, scripts or images from third parties.'
			]
		},
		ai: {
			title: 'AI: where a language model helps',
			simple: [
				'Le Space runs no AI and sees none of it. The bridge on your computer asks the language model you set up yourself: by default a local one on your own computer (Ollama), from which no text goes out; a public one like DeepSeek (China) only if you choose it. If none is set up, none of this runs.',
				'AI only helps where a button carries the ✦ sign, and only when you press it. What goes out is shown when you hover over it with the mouse.'
			],
			usesHeading: 'With AI',
			uses: [
				'Extract receipts: vendor, amount, date, invoice and customer number from the text of a receipt, for travel costs also their kind, route, countries, airport codes, times, hotel nights and whether breakfast is included – and whether it is a receipt at all (sign-in emails and newsletters are not). With “Extract”, “Extract all new”, “Upload receipt”, “Use as receipt” and “Fetch invoices” – and for new files in the shared folder, while “read at once” is on.',
				'“Keep searching with AI” in the private mailbox: suggest search terms and senders, then choose the receipt among the hits – by subject, sender domain and file names, never by the text of the emails.',
				'“AI suggestion” under “Link receipt”: name the matching one of up to 25 of your receipts for a booking – by vendor, amount, date, invoice number and short description. You do the linking.',
				'“AI suggestion” under “Link as counter-booking …”: name, among up to 8 bookings on your other accounts, the other side of a transfer between your own accounts – by direction, amount, quantity, day, account type, counterparty and purpose, without addresses, IBANs and hashes. You do the linking.',
				'“Explain inconsistencies” in the vendor account: say in a few sentences what doesn’t add up with a vendor – by dates, amounts, periods and line items, without phone numbers, customer and invoice numbers. Nothing is booked.',
				'“Suggest an account” under a payment’s account: name up to two accounts from your chart of accounts (the one you read in, else the SKR 03 list; up to 600 accounts), each with a short reason – by the payment (direction, amount, day, own account, counterparty, purpose), its linked receipt (issuer, kind, VAT rates, up to 20 line items) and the accounts the books learned for vendors (up to 80). “Use” fills the field; nothing is booked until you apply it.',
				'“Check the trip” on a trip: up to six notes on what does not fit or is missing – by rides, nights, border crossings, the receipts’ read fields (kind, vendor, day, place) and the open questions, without amounts, numbers, reason and note. Unredacted, because a whole trip is a movement profile that redaction would not hide – so only with a model on your computer or in the attested enclave to which, by your choice in pnpm setup:llm, text goes unredacted; with a public model there is no button. Nothing is changed, assigned or booked.'
			],
			withoutHeading: 'Without AI, by fixed rules',
			without:
				'Matching with points, questions, sorting of search hits, transfers and bank fees, what matching learns from your decisions, and the portal recipes. Every match is explained by “Why this match?”.',
			check:
				'You check what the AI delivers: the receipt shows the model and the text sent, an AI suggestion is only applied on your click, and the History lists every call.',
			technical: [
				'You set up the language model in the bridge (pnpm setup:llm): any interface in the OpenAI format (/chat/completions) – via https, or via http only on this computer (127.0.0.1, localhost), such as Ollama or LM Studio. The default is Ollama on this computer with qwen3:4b-instruct-2507-q4_K_M. A provider on the internet, such as DeepSeek (China), only if you choose it in pnpm setup:llm, which shows the provider and its country first; a bridge that still had DeepSeek from the old default asks you once.',
				'Before every call the bridge redacts names from its list and your company names from Settings, names after a salutation or a label (“Herr”, “Contact:”, also in other languages and scripts, such as “Пассажир:” or “Yolcu:”), passport numbers, IBANs and card numbers except for the last four digits, email addresses (of others the domain remains), phone numbers, dates of birth, tax numbers, streets, postcodes and links (only the host remains). This limits what goes out; it does not make the text anonymous: a name that is on no list and follows no label gets through, and so do the vendor, amounts, invoice numbers and what the receipt is about. With a model on this computer it redacts as well, until you confirm in pnpm setup:llm that the model runs on this computer itself (and is not a proxy that passes the text on to a provider); from then on the text goes to it as it is. With LibertAI confidential, in the attested enclave, it does not redact – unless you choose so in pnpm setup:llm. For nothing to go out, set a model on this computer (such as Ollama). The responses are JSON and are checked (totals, date formats, candidate numbers); whatever doesn’t fit is discarded.',
				'The API key is kept in the bridge’s macOS Keychain, never in the browser. The bridge’s log records only numbers, never text. The app’s History shows the model, duration and tokens of every call.'
			]
		},
		integrations: {
			title: 'What Le Space Belege works with',
			simple:
				'Banks, exchanges and blockchains whose bookings Le Space Belege reads, and the services it asks for that – only when you set them up or use them. The logos are built into the app; this dialog loads nothing from third-party servers.',
			groups: {
				banks: 'Banks and bank statements',
				exchanges: 'Exchanges',
				archives: 'Document archives',
				chains: 'Blockchains (own wallets)',
				data: 'Data and rate sources',
				explorers: 'Block explorers (link only)',
				ai: 'AI models (you choose one)',
				backup: 'Backup (sealed, only on your click)',
				portals: 'Customer portals',
				apps: 'Connected apps'
			},
			marks:
				'Trademarks and logos belong to their owners; they only show what Le Space Belege works with. Logos: Simple Icons (CC0).'
		},
		services: {
			title: 'External services',
			simple: ['Only when you use them, and only with what is stated here.'],
			leaves: 'What leaves the computer:',
			bridge: {
				name: 'Bridge on this computer (127.0.0.1)',
				text: 'Fetches transactions from Hibiscus and receipts from your mailbox or your Paperless-ngx. The app only receives accounts you have approved on the bridge, and of your mailbox the emails to the bookkeeping address – of the rest only the hits of a search you start for one payment (“Search the private mailbox”, “Keep searching with AI”).',
				leaves:
					'The bridge queries your mailbox (IMAP) and sends redacted text to the language model for extraction (see below). For the search for one payment’s receipt it sends the mail server the search words (vendor, spellings of the amount, the period) for the whole mailbox – junk included, trash and drafts not – and reads only the hits. From a calendar invitation (.ics) it takes only title, place and times – no attendees, no organiser, no links. Hibiscus establishes the connection to your bank (FinTS). The bridge asks Paperless-ngx only on this machine or over https, with a token from the keychain, for new documents and their recognised text.',
				technical:
					'The bridge listens only on 127.0.0.1 (port 8765) and starts on no other address. Pairing uses a one-time code; the bearer token is stored encrypted in the app’s settings, and on the bridge only its hash. CORS allows only the registered app addresses; the Host header must be 127.0.0.1 or localhost. Jameica’s certificate is pinned; the Hibiscus password, IMAP token and API key are kept in the macOS Keychain. Accounts without an approved IBAN ending are not queried at all. The bridge opens every mail folder read-only – with one exception: when you confirm in the app that a mail should go to the trash, it moves that one mail into the mailbox’s trash (moved, not deleted). A whole mail, an attachment and that move are possible only for a mail to the bookkeeping address; an attachment and the move also for a hit of the search.'
			},
			camt: {
				name: 'Bank statement import (CAMT.053)',
				text: 'The file is read only here in the browser.',
				leaves: 'Nothing. The file is not uploaded.',
				technical:
					'Read with DOMParser in the browser. Of the account, the last four digits of the IBAN and a hash of it are kept.'
			},
			enableBanking: {
				name: 'Enable Banking (banks without Hibiscus)',
				text: 'When set up: the bridge links banks Hibiscus does not reach, through your own Enable Banking application. You give the consent on your bank’s own page.',
				leaves:
					'To Enable Banking: which bank you link, after your consent your accounts (IBAN, name, currency) and the transactions of the accounts you bring into the books – they pass through its servers. Also this computer’s IP address. Neither Le Space Belege nor the bridge sees your bank password.',
				technical:
					'An account information service (AIS) under PSD2. Only the bridge talks to api.enablebanking.com; every request is signed with your application’s key (RS256 JWT). The key and the sessions are sealed beside the bridge’s configuration, never in the browser and not in the books; the app gets only the last four characters of an account’s IBAN. The browser only goes to the bank and back to /integrationen/bank/verbunden. The bank’s one-time code is in that address and so also passes the gateway that serves the page; without the key it is worthless, and the page takes it out of the address at once. Only accounts whose IBAN ending is released in the bridge (pnpm setup:enablebanking -- --accounts) leave the bridge, and fetching happens only on your click. A consent lasts 180 days at most; “Unlink” ends it at Enable Banking.'
			},
			backup: {
				name: 'Backup on Aleph Cloud',
				text: 'When set up and only on your click: everything Le Space Belege keeps, sealed with a key from your passkey, as one file on Aleph Cloud.',
				leaves:
					'To Aleph, directly from this browser: the sealed file, to the Aleph API together with the order. Where the bridge signs, the file goes to Aleph through the bridge on this computer, or from the browser to Aleph’s IPFS host when the bridge cannot take it (Aleph sees its size and this computer’s IP address, not what is in it). To the Aleph API: a signed order naming the file – by this browser’s own key once the bridge’s account has allowed it, by the bridge until then – and reads of that account’s grants, credits and backups, by its address. To restore, the browser fetches the sealed file from Aleph’s gateway by its CID. If the gateway stays silent for 15 seconds, or if you switch “Aleph’s gateway first” off, the browser fetches it over IPFS itself: it asks the public routing (cid.contact and delegated-ipfs.dev) who holds the CID and connects to Aleph’s IPFS nodes and to the nodes named – each of them sees the CID and this device’s IP address. “Who holds it?”, only on your click: the IPFS routing (delegated-ipfs.dev) is asked who offers the backup’s CID, Aleph for its core nodes, and ipwho.is where the IP addresses of the nodes found are; all three see this device’s IP address.',
				technical:
					'The CAR of every database block (entries already sealed, manifests, access controllers, writers’ identities) and every receipt file’s sealed blocks is sealed once more with AES-256-GCM under a key derived from the passkey’s PRF (HKDF, belege/backup-key/v1). Upload: POST https://ipfs.aleph.cloud/api/v0/add, no key. The STORE message (personal_sign, channel BELEGE-BACKUP, paid in credits of the bridge’s account) is signed by a secp256k1 key this browser makes itself and keeps sealed in the settings – once the account has allowed it in its security aggregate (pnpm setup:aleph -- --authorize); until then by the bridge’s key (pnpm setup:aleph, in the keychain). Aleph keeps the file while the account has credits. The backups are listed by Aleph’s messages API (api2.aleph.im) with owners=<account>.'
			},
			credits: {
				name: 'Le Space Credits (credits.le-space.de, Stripe)',
				text: 'Only once you switch it on under Integrations → Aleph: a balance for what Le Space offers for Belege (today the hosted bridge), topped up by card.',
				leaves:
					'To credits.le-space.de (Le Space): the address of your books’ Aleph key, signed with every request, and this device’s IP address – for the balance, purchases, your agreement to the terms, cancellations, withdrawals and refunds. When topping up, to Stripe, in a frame of credits.le-space.de: card, e-mail and billing address, as Stripe needs them for the payment, the invoice and the tax; Stripe keeps you as a customer with the address of the Aleph key. Never your books, never a receipt.',
				technical:
					'Every request carries X-LS-Address, X-LS-Timestamp and a personal_sign signature (EIP-191) over ls-credits/v1, method, path, product belege, address and time; the service accepts each time once and for five minutes only. The key is the secp256k1 key Belege makes for the backup and keeps sealed in the settings; it does not leave the browser. Stripe’s script does not run on belege.le-space.de: the payment page is on credits.le-space.de (/pay) and only framed here; the client secret is in the address’s fragment and reaches no server log. The page reports “paid” by postMessage; Belege believes only the balance it reads back, signed, afterwards. Paid credits do not expire; Le Space refunds the remaining balance on request.'
			},
			hostedBridge: {
				name: 'Hosted bridge (Aleph Cloud, confidential VM, AMD)',
				text: 'Only once you start or unlock a hosted bridge under Integrations → Bridge: the bridge in a confidential VM (AMD SEV-SNP) on Aleph, which your browser attests first.',
				leaves:
					'To Aleph’s node list (crns-list.aleph.sh): the request for which nodes can start a confidential VM. To Aleph’s API (api2.aleph.im, or api.aleph.im when it does not answer): on start the INSTANCE and the forward of port 443, on stop a FORGET – with “Stop by itself” the VM sends a FORGET this browser signed for exactly it to Aleph’s API itself –, all signed with the books’ Aleph key and paid from its credits or, with a plan, by Le Space’s account for these books only – public on Aleph, as every Aleph message is, with nothing of your books in them. With a plan, to credits.le-space.de (Le Space): the signed request to authorize the books’ key on that account, the choice of plan, paid from the balance, and when unlocking the signed request for the balance, which names that account. To the node you choose (its operator’s address in Aleph’s list): that it should start the VM, and requests for its state. To Aleph’s API and IPFS (ipfs.aleph.im): requests for the INSTANCE, for the VMs the books’ Aleph key started, and for Aleph’s SEV-SNP runtime; the runtime (public, about 15 MB) stays in this browser’s cache afterwards. To AMD’s key service (kdsintf.amd.com): requests for the processor’s certificate and AMD’s revocation list. To the relay with /attest: the encrypted connection to the VM; the relay sees only sizes and times. Only when the books’ Aleph key pays and you press “Build the bridge image”: to Aleph’s API a V-PROGRAM for a build service (public on Aleph, as every Aleph message is) and afterwards its FORGET; through Le Space’s relays with /attest to that build service, only after its attestation holds, the passphrase of your own image, and back the image sealed with it (just under 1 GB, unreadable without the passphrase); the sealed image with a STORE message to Aleph’s API, paid by the books’ Aleph key. To the VM itself, only after the attestation holds: the image’s passphrase, the bridge’s key, its peer id, these books’ relays and devices, with “Stop by itself” the setting and its signed FORGET, and the accounts and settings you keep for the hosted bridge (mail, Kraken, Paperless, Alchemy, Enable Banking and, only when it runs in LibertAI’s attested enclave, the language model with its key; Integrations → Bridge), signed with the books’ Aleph key. After that your devices reach the bridge through the relays and under the VM’s name at 2n6.me. Le Space sees no key.',
				technical:
					'Before anything is sent the browser checks: the INSTANCE is paid by the books’ Aleph key or by Le Space’s account for these books (on which the books’ key is authorized in its security aggregate), boots the published image (its STORE) and pins the measurement the browser computes itself from Aleph’s published runtime and the books’ key’s address – when Le Space pays too, the measurement names that key, and only it unlocks. Then the VM proves that measurement in the RA-TLS handshake (AMD signature, bound to its TLS key) and with a fresh report on a nonce of the browser’s (@le-space/attest-wasm). The secrets land in the VM’s memory, not on its disk; after a restart the browser attests again. What that proves is which image runs, not what it does; there is no independent audit yet.'
			},
			nearBridge: {
				name: 'Hosted bridge on Phala (Intel TDX), through NEAR – testnet',
				text: 'Only once you start it under Integrations → Bridge: the bridge in a confidential VM on Phala, started through a contract on NEAR testnet, which checks the VM’s attestation before your browser sends it anything.',
				leaves:
					'To a NEAR RPC (rpc.testnet.fastnear.com): your books’ NEAR account (made for them, not your wallet), its balance, the contract’s view, and the start and stop, signed with that account’s key – public on NEAR, as every transaction. To Le Space’s launcher (bridge-launcher.le-space.de): the start, encrypted to the VM so the launcher cannot read it, and after the attestation what the bridge starts with – its key of these books, its own peer key, the relays and your devices, and the accounts and settings you keep for the hosted bridge, the language model only in LibertAI’s attested enclave – sealed to the VM’s own key; both signed with the books’ NEAR key. The launcher creates and deletes the VM at Phala with Le Space’s account and sees no key. Afterwards your devices reach the bridge through the relays.',
				technical:
					'Before the start the browser checks the signature of Phala’s key service (KMS, its key pinned here) over the VM’s env key. The contract checks the VM’s TDX quote (Intel DCAP), the measurements and the compose hash the owner approved, the machine, and the hash of the VM’s intake key in the quote’s report data; only for that key does the browser seal the secrets (X25519, HKDF-SHA256, AES-256-GCM, bound to the books and the start). The VM is in Phala’s US-West region for now. What that proves is which image runs, not what it does; there is no independent audit yet.'
			},
			deepseek: {
				name: 'Language model – Ollama on this computer by default; DeepSeek (China), another provider or LibertAI confidential only if you choose it (extracting receipts, AI search)',
				text: 'The model you set up in the bridge. Only for buttons with ✦ (see “AI” above).',
				leaves:
					'When extracting, the redacted text of a receipt; with “Keep searching with AI”, counterparty and payment reference as well as subject, sender domain and file names of the hits, redacted. With Ollama, the default, nothing leaves this computer. A provider on the internet only if you choose it: with DeepSeek the servers are in China, outside the EU. With LibertAI confidential (TEE) the model runs in an enclave on Aleph Cloud that the bridge checks before every connection (AMD signature, pinned measurement); the text ends only in the enclave, LibertAI sees the IP address of this Mac or of the hosted bridge, sizes and times, not the text. A hosted bridge uses only this model, checked as on the Mac. What that proves is which image runs, not what it does, and confidential GPUs on Aleph have no independent audit yet. The text goes in unredacted, unless you choose redaction in pnpm setup:llm. Our advice for now: a local model, or LibertAI confidential.',
				technical:
					'The bridge sends only the text layer of a PDF (or the text of an email) with subject and sender, after redacting names from its list and your company names from Settings, names after a salutation or a label (“Herr”, “Contact:”, also in other languages and scripts, such as “Пассажир:” or “Yolcu:”), passport numbers, IBANs and card numbers except for the last four digits, email addresses (of others the domain remains), phone numbers, dates of birth, tax numbers, streets, postcodes and links (only the host remains) – never the file itself. This limits what goes out; it does not make the text anonymous: a name that is on no list and follows no label gets through, and so do the vendor, amounts, invoice numbers and what the receipt is about. For nothing to go out, set a model on this computer (such as Ollama). DeepSeek runs its servers in China. The API key is kept in the bridge’s macOS Keychain, never in the browser. The bridge extracts emails from senders that did not pass the DKIM/SPF check only after your approval.'
			},
			portals: {
				name: 'Customer portals (Vodafone)',
				text: 'A browser on this Mac signs in to your customer account and downloads only the invoices – only when you press “Sign in” or “Fetch invoices”.',
				leaves:
					'Your sign-in to the portal (Vodafone) and the requests for the invoice pages, directly from this Mac. The session stays in a browser profile on the Mac; a password only if you store it in the Keychain.',
				technical:
					'The bridge starts its own Chromium (Playwright) with one profile per portal under ~/.config/belege/portals/<portal>/profile (directory 0700), not your everyday browser. The first time (and when the session expires) it opens a visible window: you sign in, and you always enter codes (SMS, email) and security checks yourself. After that it fetches the invoices without a window. An optional password (pnpm setup:portal vodafone) is kept in the macOS Keychain and is only typed into the portal’s sign-in form. Only PDFs (by their bytes, at most 15 MB) reach the app. No language model, no screenshots; the log names only the step that failed. Anyone who can use your macOS account can also use the session in the profile: turn on FileVault; “Sign out” deletes the profile. A portal’s terms of use may restrict automated access.'
			},
			blockchain: {
				name: 'Blockchain query (Nym/Cosmos, Ethereum/EVM, Bitcoin, Filecoin, NEAR, Solana, Hedera)',
				text: 'Only for your own wallets that you enter under Integrations, and only when you press “Sync”: the bridge asks a public node for the transfers and the balance of the address.',
				leaves:
					'The wallet address and the IP address of this Mac – to the operator of the node: by default Nym (rpc.nymtech.net) for Nyx, PublicNode for Akash (for the older history also the Akash indexer console-api.akash.network, run by the Akash team; it also sees which transactions the bridge asks for and, when the arrival of a swap from another chain is missing, around which time it looks for it), Blockscout for Ethereum, Base, Arbitrum, Optimism and Polygon – or Alchemy, if you have set up an Alchemy API key –, or the node you enter yourself; for that the card names further public ones (Nodes Guru for Nyx, Polkachu and Ecostake for Akash, blockstream.info for Bitcoin), which are asked only if you enter one of them. The operator can infer from this that this address belongs to you; Alchemy also associates the queries with your Alchemy account. If a token has no CoinGecko rate, the bridge also asks Alchemy for its Uniswap pool in the block of the booking, for a balance-sheet date in the blocks around the cut-off – Alchemy then sees the token contract and the block. For Bitcoin, the bridge asks mempool.space (or your own Esplora server) about every address it derives from your account key, in quick succession from the same IP, and about the address an incoming payment came from (how many transactions it has): the operator can infer from this that all these addresses belong together. If you read several Bitcoin wallets, their queries come from the same IP: the operator may then link the wallets with each other too. The account key itself does not go there. For Filecoin the bridge asks Filfox (filfox.info) about the address. For Filecoin Pay, only if you check a Filecoin wallet under “Own wallets” or make its usage statement: the wallet’s address to the index kept by the makers of Filecoin Pay at Goldsky (api.goldsky.com), to Blockscout (filecoin.blockscout.com – or api.blockscout.com, if you have set up a Blockscout API key; Blockscout then links the queries to your Blockscout account) and, where Blockscout does not answer, to Filfox; each of them also sees the IP address of this Mac. For NEAR the bridge asks NearBlocks (api.nearblocks.io) for the account’s transactions and an archival node of FastNEAR (archival-rpc.mainnet.fastnear.com) for the balance; both see the account name. For Solana the bridge asks Solana’s public RPC node (api.mainnet-beta.solana.com) – or Helius (mainnet.helius-rpc.com), if you have set up a Helius API key – about the address and each of its token accounts, in quick succession from the same IP: the operator can infer from this that these accounts belong to you; Helius also associates the queries with your Helius account. For Hedera the bridge asks the public Mirror Node of Hedera’s mainnet (mainnet.mirrornode.hedera.com, run by Hedera) for the account’s transactions and balance; it sees the account id (or the EVM address you enter the account by). The testnet’s Mirror Node (testnet.mirrornode.hedera.com) is not asked. For Aleph Cloud, only if you switch on “Check own Ethereum addresses at Aleph” under Integrations or enter an Aleph account: each of these addresses to Aleph (api2.aleph.im), read only – Aleph can infer from this that they belong together.',
				technical:
					'Queries are made over HTTPS: for Cosmos chains the CometBFT RPC (tx_search by transfer.sender and transfer.recipient, header, status) and the REST API (balance), for Akash’s older history the indexer (addresses/<address>/transactions, transactions/<hash>, and for a swap’s missing arrival blocks/<height> of the minutes after the sending), for EVM chains Blockscout’s Etherscan-compatible API (txlist, txlistinternal, tokentx, balance) or, with a key, Alchemy (alchemy_getAssetTransfers, receipts, nonce, balance; internal transactions on Arbitrum and Optimism still via Blockscout; for a token without a CoinGecko rate, eth_call to the Uniswap factories (V2, V3) and Uniswap V4’s StateView for its pools against ETH and USDC in the block of the booking or, for a balance-sheet date, in the blocks around the cut-off (found with eth_getBlockByNumber); the deepest one counts if it holds at least €3,000 on the ETH or USDC side). The Alchemy key is kept in the bridge’s macOS Keychain (pnpm setup:alchemy) and appears only in the address of the requests to Alchemy – never in the browser, never in the log. The app sends the address in the body of a request to the bridge, never in a URL (to Blockscout it goes in the query URL, as its API requires); the bridge’s log records only numbers. No private key, no signature: the address is public, the list of your wallets is stored encrypted in your books, not in the bridge. Only assets from the chain’s list are booked (NYM, NYX, AKT, ETH, POL, USDC with a verified contract); other tokens are counted and left out. For Bitcoin, every wallet has an account key (xpub, ypub or zpub); it cannot spend anything, but it shows every address and payment. If you enter it in the app, it is kept in the settings only the owner of the books opens, sealed once more (wallets/bitcoin-keys), and the app sends it with every sync of that wallet in the body of the request to the bridge – a hosted one too, if you use one –, which holds it in memory for that sync only, does not store it and does not log it. If you put it in with pnpm setup:bitcoin instead, it is in the bridge’s keychain, and the app knows only its fingerprint. The bridge derives the addresses from the key (up to 20 unused in a row; for receive addresses up to 200, if you set the look-ahead so) and queries their confirmed transactions (Esplora API: address, address/txs/chain), plus, for an incoming payment, the sender’s transaction count (address) and the current block height for the confirmations (blocks/tip/height). Members see the wallet, its fingerprint and its bookings, not the key. For Filecoin, Filfox’s public API (address, address/transfers; the address is in the query URL), without a key; a message’s send, receive and fees come from there, and the message CID is the hash. For Filecoin Pay (USDFC only), the makers’ index (a subgraph at Goldsky, over GraphQL: userTokens, rails, settlements, oneTimePayments by the payer’s address) and the payment contract’s events at Blockscout (getLogs for DepositRecorded and WithdrawRecorded; when the index does not answer, also RailCreated, RailSettled, RailOneTimePaymentProcessed and the balance by eth_call). The Blockscout key is kept in the bridge’s macOS keychain (pnpm setup:blockscout) and goes to api.blockscout.com only, in the request’s header – in no URL, never in the browser, never in the log. What a payer itself earns over rails is not read. For NEAR, NearBlocks’ API (v3: accounts/<account>/txns and ft-txns; the account name is in the query URL), without a key, and the JSON-RPC of an archival node of FastNEAR (view_account and ft_balance_of for the balance, EXPERIMENTAL_tx_status for what a storage deposit kept); NEAR and USDC (Circle’s contract) are booked, and the transaction hash is the one an exchange names for a withdrawal. NEAR that arrives in the inner receipts of someone else’s transaction (a staking pool paying out, say) is not read yet. For Solana, the node’s JSON-RPC (getBalance, getTokenAccountsByOwner, getSignaturesForAddress, getTransaction; the address is in the body of the request), without a key and throttled, or with the Helius key from the bridge’s macOS Keychain (pnpm setup:helius; it appears only in the address of the requests to Helius, never in the browser, never in the log); SOL, EURC and USDC (Circle’s mints) are booked, wrapped SOL as SOL, another token only if the wallet sent it itself – under its mint address and without a value; the fee of a transaction the wallet paid and the rent for a token account are bookings of their own. A token account that is already closed is not found any more. For Hedera, the Mirror Node’s REST API (api/v1/accounts/<account> and …/tokens for the balance, transactions?account.id=<account> for the transactions, tokens/<token> for a token’s decimals; the account id is in the query URL), without a key; HBAR and USDC (Circle’s token 0.0.456858) are booked, the fee of a transaction the account paid and staking rewards as bookings of their own; other tokens are counted and left out, NFTs and the inside of a contract call are not read. A booking’s hash is the transaction id (0.0.<payer>@<seconds>.<nanoseconds>), as HashScan and exchanges name it. Links to the block explorer only open when you click them.'
			},
			ucep: {
				name: 'Invoice app (UCEP via a relay)',
				text: 'Only if you pair Le Space Belege with your invoice app under Integrations: Le Space Belege connects to it via a relay to have an Eigenbeleg (self-made receipt) created for a payment without a receipt, to propose an invoice for an income from a service of yours, which you issue there, and – on your click on “Sync invoices” – to fetch the invoices you have issued and tell it which ones are paid.',
				leaves:
					'The IP address of this device and Le Space Belege’s peer ID – to the operator of the relay (one of the Le Space relays, see below). For an Eigenbeleg, the details of this one payment (date, amount, description, reason, the counterparty as you enter it, the payment’s internal identifier in Le Space Belege, and for crypto the chain, quantity, rate with source and time, and the transaction hash). For an invoice afterwards, the details of this one income (the paying side’s name and the line text as you enter them, amount, day and way of payment, the payment’s internal identifier, and for crypto the chain, quantity, rate with source and time, and the transaction hash). For a paid invoice only: on which day, which amount and the payment’s internal identifier – never account, IBAN or payment reference. Both to your invoice app, no one else; never the rest of your books.',
				technical:
					'libp2p with WebSocket to the relay (Circuit Relay v2) and WebRTC for the direct connection; Noise encrypts every connection end to end, the relay sees only ciphertext. This node tells a relay, and whoever connects to it, which protocols it serves (identify, the relay protocols, UCEP and its extensions) and calls itself js-libp2p – nothing of your books. The peer ID comes from a key that is derived from your passkey and never stored. The pairing (UCEP, Le-Space/ucep-spec) grants Le Space Belege only the rights “create Eigenbelege”, “read own documents”, “read issued invoices” and “report payments”. Without pairing, Le Space Belege establishes no connection.'
			},
			relays: {
				name: 'Le Space relays (found via Aleph)',
				text: 'Only when Le Space Belege goes online – for the invoice app or for your own devices: it asks api.aleph.im for the current addresses of the Le Space relays and connects to them. Only relays that run on Le Space’s own Aleph accounts count, checked on Aleph for each relay. Other entries are ignored.',
				leaves:
					'To Aleph (api.aleph.im): the IP address of this device, when looking up. To the operator of the relay: the IP address, the peer ID of Le Space Belege and of the other side, when you are connected and how many bytes flow – never contents. Le Space Belege names to the relay neither its databases nor the protocols it speaks with your devices; a device learns those only once it has proved the passkey. For a direct connection (WebRTC), to public STUN servers (Google, Twilio, Cloudflare, Mozilla): the IP address.',
				technical:
					'Aleph POST messages in the channel simple-todo (ref simple-todo-bootstrap, type relay-bootstrap-v2, registration relay:orbitdb-relay:orbitdb-relay), as Le-Space/relay-button writes them. An entry counts if it names one of Le Space’s Aleph accounts and its relay instance, is signed by that account and by the key the account authorised for this relay (for its peer ID, its addresses and its instance), Aleph holds that instance as a running VM of that account, and the address is the instance’s own 2n6.me name (which follows from the instance’s hash) on port 443. The newest entry per relay by its signed time is taken, and from it a TLS WebSocket address. The last known relays are always used after those found, so Le Space Belege still has a relay when Aleph does not respond or a relay found does not answer. Every connection via a relay is encrypted end to end with Noise; the relay can read nothing, change nothing and cannot pose as the other side (Noise checks the peer ID). A third-party relay could at most see who is connected to whom and when, or refuse connections – hence only Le Space’s relays. The peer ID comes from your passkey and stays the same; anyone who knows it can recognise connections from Le Space Belege.'
			}
		},
		status: {
			off: 'off',
			active: 'active',
			whenPaired: 'when paired',
			planned: 'planned',
			withDevices: 'with device sync',
			notYet: 'not active yet',
			whenSetUp: 'when set up'
		},
		where: {
			heading: 'What is stored where',
			items: [
				'In this browser: your books, encrypted.',
				'In this browser, readable: the public details of your passkey, the names you gave your passkeys, the settings of this page and a few technical details of this device (the address of your own network’s relay, for instance) – no key and no entry of your books. With the “Technical” switch, the “Storage” section lists them.',
				'On your passkey: the only key to everything.',
				'On this computer outside the browser, only if you set up the bridge: its settings, the Hibiscus password, the IMAP token and the API key in the Keychain.',
				'On this computer, only if you sign in to a customer portal: its browser profile with the session, and a portal password only if you store it in the Keychain.',
				'With Le Space: never your books, never a receipt, no key. Without Le Space Credits and without a hosted bridge, nothing else either.',
				'With Le Space, only if you use Le Space Credits: under the address of your books’ Aleph key – no name, no e-mail – your balance, purchases, plans, grants for a hosted bridge and refunds, on a Le Space server in Germany, plus an encrypted backup of it on Aleph. There is no period yet after which this is deleted by itself.',
				'With Stripe, only if you top up by card: card, e-mail and billing address, together with the address of your books’ Aleph key. Through Stripe this address can therefore be linked to a person; Le Space learns the e-mail only to write to you about your purchase, a cancellation or a withdrawal, and does not store it.',
				'On the first purchase and on a withdrawal the service notifies Le Space by mail and Telegram: product, amount and time, only in the mail also the address of the Aleph key.',
				'A hosted bridge runs in a confidential VM on Aleph (with a plan, paid by Le Space) or, as a test, at Phala in the USA, created with Le Space’s account. Le Space cannot look inside; on Aleph it is public that your books’ key may start the VM.'
			],
			cookies: 'No cookies, no tracking.'
		},
		proceed: 'Understood',
		close: 'Close',
		reopenHint:
			'You can find this notice at any time at the bottom of the page under “Privacy & technology”.'
	},
	onboarding: {
		ownJoin: {
			open: 'With an own passkey, to books on another device',
			hint: 'For a device that does not have the books yet, with a passkey of its own – no server, in the same network: the device with the books shows an invite under Integrations → Own devices, this device scans it and shows its answer, the other scans the answer and asks “Allow?” there.',
			label: 'Name for the new passkey',
			start: 'Make the passkey and scan the invite',
			scan: 'Now scan the invite of the device with the books.',
			answer: 'Scan this code with the device with the books. It asks “Allow?”.',
			compare: 'There the new device is {self}, here the other device is {peer}.',
			waiting: 'Waiting for “Allow” on the other device …',
			opening: 'The vault is here: the books open with this passkey …',
			connecting: 'The devices connect …',
			done: 'Connected: the books are syncing now.',
			refused: 'Refused on the other device: no books were opened here.',
			notStarted: 'Make a passkey first.',
			notInvite: 'That is no invite of a device with books.',
			notOpened: 'The books did not open here.',
			cancel: 'Cancel'
		},
		words: {
			open: 'Open with recovery words',
			hint: 'No passkey of the books left? With the 24 words you open them here and make a new passkey on the way (two prompts). If the vault is kept on Aleph, Belege finds it; otherwise only in the browser that holds it.',
			label: 'The 24 words, in their order',
			passkeyLabel: 'Name of the new passkey',
			go: 'Make a new passkey and open the books',
			unknown: 'The list does not know these words: place {positions}.',
			count: 'These are {count} words – it takes 24.',
			checksum: 'The words do not fit together: one is probably misspelt or swapped.',
			wrong: 'These words do not open the vault.',
			notFound: 'There is no vault for these words – neither in this browser nor on Aleph.',
			removed:
				'These words were removed from the books, or replaced by new ones. They no longer open anything.',
			notHere:
				'This browser holds no vault for these words; the network is paused, Aleph was not asked.'
		},
		visitor: {
			title: 'Payments and receipts, ready for your bookkeeping',
			lead: 'Le Space Belege matches your bank and crypto payments with their receipts and shows you what is still missing.',
			facts: {
				result: {
					name: 'What you get',
					text: 'a DATEV package every month, one ZIP file with the booking batch and the receipts.'
				},
				who: {
					name: 'Who it is for',
					text: 'self-employed people and small businesses that keep books in Germany.'
				},
				where: {
					name: 'Where your data is',
					text: 'encrypted in this browser. Le Space runs no server that holds your books.'
				},
				cost: {
					name: 'What it costs',
					text: 'The app is free of charge and free software. You pay only for services you choose to add, such as a backup on Aleph Cloud.'
				}
			},
			more: 'More about Le Space Belege',
			start: 'Get started',
			pictureAlt:
				'A payment in Le Space Belege, with the receipt matched to it and the reasons for the match',
			pictureCaption: 'A payment with its receipt. Everything in the picture is made up.'
		},
		title: 'Unlock your books',
		intro:
			'Your bookkeeping data stays on this device and is encrypted with a key from your passkey. Without the passkey nobody can read it – not even us.',
		unlock: 'Unlock with saved passkey',
		whichBooks: 'Which books to open?',
		ownBooks: 'My books',
		memberBooks: '{books} (as a member)',
		newHeading: 'New here',
		label: 'Name for the passkey',
		labelPlaceholder: 'e.g. Smith Ltd',
		labelHint:
			'Just a label in the passkey picker. The identity comes from the key, not from this name.',
		create: 'Create passkey',
		restoreHeading: 'Already have a passkey?',
		restore: 'Restore with existing passkey',
		sharedOrigin:
			'This address is on an IPFS gateway the browser shares with every other page there. Your books and your passkey would not be safe here, so Le Space Belege does not open them here. Open it at belege.le-space.de or through a gateway that gives every CID a subdomain of its own (<cid>.ipfs.…).',
		busy: 'Please confirm the passkey …',
		newBooks: {
			title: 'No books found for this passkey',
			looked: 'This browser knows no books for this passkey, and Aleph holds no vault for it.',
			paused:
				'This browser knows no books for this passkey. Aleph was not asked, because the network is paused.',
			own: 'This browser knows no books for this passkey. Aleph was not asked, because this device meets your devices only in the own network.',
			made: 'If you made books with this passkey, Belege opens them now – empty until an own device syncs them or you restore a backup.',
			added:
				'If the passkey was added to books another device made, it would get new, empty books here. Then cancel: keep the vault on Aleph there under Settings → Keys (or resume the network here), and try again.',
			open: 'Open this passkey’s books',
			cancel: 'Cancel',
			declined: 'Cancelled: no books were opened and none were made.',
			invoicing:
				'A passkey made in the invoicing app (rechnung.le-space.de) is offered here too, but has no books in Belege. If you picked that one, cancel and choose your Belege passkey.'
		},
		steps: {
			count: 'Passkey prompt {n} of {of}',
			prf: {
				title: 'Now the key to your books',
				why: 'Your passkey gives Belege a secret. It becomes the key your books and receipts are encrypted with; it is not stored anywhere.'
			},
			added: {
				title: 'Now the new passkey opens the books',
				why: 'The new passkey gives Belege its secret. With it, the passkey gets its slot in the books’ vault; the secret is not stored anywhere.'
			},
			stays: {
				title: 'Now the passkey “{label}”',
				why: 'Each passkey that stays confirms once, and so gets its slot in the new vault. Pick this passkey in the browser’s window.'
			},
			notALoop:
				'Each prompt has its own purpose; it is not a repeat. With a security key: touch it and, if asked, enter the PIN.',
			continue: 'Continue',
			cancel: 'Cancel'
		},
		stall: {
			title: 'This is taking unusually long.',
			otherWindow:
				'Belege is open in another tab or window of this browser right now. Close that one first.',
			storage:
				'The browser has not opened this site’s storage yet. That is usually the browser, not your books. In this order: 1. Close every other tab and window with Belege, the installed app too, and reload this page. 2. If that does not help, quit the browser completely and open it again. Your books stay as they are. Do not clear any site data.',
			other:
				'This step normally takes seconds. Reload the page; if that does not help, quit the browser completely and open it again. Your books stay as they are. Do not clear any site data.',
			report: 'If this happens often: “Help & support” at the foot shows a diagnosis to copy.'
		},
		progress: {
			keys: 'Deriving the keys from the passkey …',
			network: 'Starting storage and network …',
			part: {
				storage: 'Opening the storage in the browser …',
				relays: 'Looking for relays …',
				node: 'Creating the network node …',
				start: 'Reading the storage and starting the node …'
			},
			identity: 'Checking the identity …',
			open: 'Opening {collection} …',
			move: 'Moving {collection}: {done} of {total}',
			moveHint:
				'Once after an update: the books move into newly sealed databases. With many entries this can take a few minutes – please keep the tab open. Stopping does no harm; it goes on at the next unlock.',
			blobs: 'Opening the receipt store …',
			books: 'Loading the books …',
			elapsed: 'for {seconds} s',
			collection: {
				transactions: 'payments',
				receipts: 'receipts',
				partners: 'partners',
				accounts: 'accounts',
				settings: 'settings',
				matches: 'links',
				questions: 'questions',
				events: 'history',
				travel: 'trips'
			}
		}
	},
	share: {
		title: 'Access for an assistant',
		what: 'An assistant on this computer (e.g. Claude Code) can look at a year’s payments, receipts and questions instead of working from screenshots. You choose what it sees and for how long; the bridge keeps the share in memory only and counts every read.',
		note: 'What an assistant reads goes to its vendor as conversation content.',
		needsBridge: 'This needs the bridge to be paired.',
		collections: 'What is shared',
		scope: {
			transactions: 'Payments',
			receipts: 'Receipts',
			questions: 'Questions',
			redacted: 'redacted'
		},
		redacted:
			'Redacted (IBANs except the last four digits, no email addresses, phone numbers, customer and contract numbers, file names or senders)',
		unredactedWarning:
			'Unredacted: IBANs, file names, senders and all numbers go out exactly as they are stored.',
		duration: 'Valid for',
		create: 'Create share for {year}',
		command: 'The assistant reads the share with this command:',
		copyCommand: 'Copy command',
		until: 'until {time}',
		reads: 'read {count}×',
		revoke: 'Revoke',
		refresh: 'Refresh reads'
	},
	keepAlive: {
		label: 'A soft tone while it runs',
		on: 'A soft note every two seconds while a backup, a restore or a build of the bridge image runs. A phone otherwise puts the tab to sleep as soon as you switch to another app, and the run breaks off; a page that is audibly playing is left running. The media notification leads back into the app.',
		off: 'No tone. Then stay in Belege until it is done: switch to another app on a phone, and it puts the tab to sleep after a few minutes, and the run breaks off.',
		restoring: 'Belege is restoring …',
		backingUp: 'Belege is backing up …',
		moving: 'Belege is moving the books …',
		building: 'Belege is building your bridge image …'
	},
	localBackup: {
		title: 'Free backup: a file or a folder',
		intro:
			'The same sealed file as the backup on Aleph, onto your own disk – free, and nothing is sent anywhere. Put the folder into a cloud drive (iCloud Drive, Dropbox, OneDrive, Nextcloud) or onto an external disk, and the backup is off this computer too.',
		passkey:
			'Only a passkey of these books opens the file. Whoever finds it opens nothing; whoever loses every passkey cannot restore it either.',
		reader:
			'You read along in these books: backing up is for the owner and members who write along.',
		fileType: 'Belege backup',
		download: 'Download backup',
		downloadFull: 'Download a full backup',
		downloadHint:
			'The first file is a full backup; each one after it holds only what is new since the one before, and a restore needs them all. Keep the files of a chain together.',
		save: 'Save file …',
		saveHint: 'Ready: {name} ({size}). Your browser asks where to save it.',
		discard: 'Discard',
		building: 'Packing the backup …',
		nothingNew: 'Nothing new since the last file.',
		made: 'Saved: {name} ({size}).',
		lastDownload: 'Last download: {when} – {name}',
		never: 'No backup yet – neither on Aleph nor as a file. Without one, nothing can be restored.',
		folder: {
			title: 'Back up into a folder by itself',
			hint: 'Pick a folder once. While Belege is open, it writes a full backup there and then what is new, at most every {minutes} minutes – when the books are opened and after changes. Nothing is written while the app is closed.',
			unsupported:
				'This browser cannot write into a folder (only Chrome, Edge and other Chromium browsers on a computer can). Use “Download backup”, or the bridge.',
			choose: 'Choose folder …',
			change: 'Another folder …',
			stop: 'Stop using the folder',
			stopHint: 'The files in the folder stay.',
			now: 'Back up into the folder now',
			name: 'Folder: {name}',
			allow: 'Allow writing into the folder',
			allowHint:
				'Your browser asks once per visit. In Chrome you can choose “Allow on every visit” – then it writes without a click.',
			denied:
				'Your browser does not let Belege write into this folder. Allow it in the site settings, or choose another folder.',
			last: 'Last backup in the folder: {when} – {name}',
			none: 'No backup in the folder yet.',
			next: 'Next backup into the folder in about {minutes} min.',
			writing: 'Writing into the folder …',
			keep: 'Chains kept in the folder',
			keepHint:
				'Older chains are deleted from the folder once a new one begins (every {days} days, or sooner).',
			failed: 'Could not write into the folder: {error}'
		},
		reminder: {
			label: 'Remind me after (days, 0: never)',
			badge: 'Last backup {days} days ago',
			title: 'Your last backup – on Aleph, in a folder or downloaded – is older than {days} days.'
		},
		restore: {
			title: 'Restore from a file',
			hint: 'Choose the full backup and the files after it (the same chain). Checked as on Aleph: the passkey first, then every piece as it is read. What is here stays; what the backup holds is added. The page reloads at the end.',
			pick: 'Choose files …',
			reading: 'Reading file {file} of {files}: {read} of {total} MB',
			restoring: 'Putting the books back …',
			done: 'Restored. The page reloads …',
			doneIncrements: 'Files after the full backup: {count}.'
		}
	},
	restore: {
		leaves:
			'Goes out: the account’s address to the Aleph API, to list its backups, and the backup’s CID to Aleph’s gateway (both see this computer’s IP address). The file comes back sealed and is opened here.',
		cidLabel: 'The backup’s CID',
		pick: 'Restore',
		notACid: 'That is not a CID.',
		confirm: 'Restore this backup into these books? They are merged; the page reloads at the end.',
		yes: 'Yes, restore',
		no: 'Cancel',
		fetchingBytes: '{what} {received} of {total} MB – {percent} %',
		fetchingBytesUnknown: '{what} {received} MB',
		storedBlocks: '· {blocks} blocks stored',
		fetching: 'Fetching the backup from Aleph’s gateway …',
		fetchingPeers: 'Fetching the backup from the IPFS network …',
		sourceGateway: 'Fetched through Aleph’s gateway ({host}) in {seconds} s.',
		sourcePeers: 'Fetched from the IPFS network, from {peers} peers, in {seconds} s.',
		gatewayFirst: 'Aleph’s gateway first, then the IPFS network',
		gatewayFirstOn:
			'One request to Aleph’s gateway; if it stays silent for 15 seconds, the browser fetches the backup itself over IPFS – from Aleph’s nodes and from whoever holds it according to the public routing.',
		gatewayFirstOff:
			'No gateway: the browser fetches the backup itself over IPFS, from Aleph’s nodes and from whoever holds it according to the public routing. Aleph’s nodes are reachable over IPv6 only; the routing (cid.contact, delegated-ipfs.dev) sees the CID and this IP address.',
		opening: 'Opening the backup …',
		database: 'Database {index} of {total}: {name} …',
		fetchingIncrements: 'Fetching increments: {done} of {total} …',
		doneIncrements: 'With {count} increments to the full backup.',
		isIncrement:
			'This is an increment, not a full backup: restore the full backup it builds on – its increments come along.',
		gap: 'Increments of this full backup are missing ({missing}). Without them it cannot be brought back completely; nothing was changed.',
		done: 'Restored. The page reloads – unlock with the passkey.',
		wrongPasskey:
			'This backup cannot be opened with this passkey: it belongs to another vault, that is, to other books. A backup opens with any passkey that has a slot in the vault it came from – add this passkey there (Settings → Keys, on the device with those books), or open those books here with their recovery words. Or this device made books of its own, because Belege was opened here without “Restore”: Settings → Keys shows which vault this passkey opens here, and asks Aleph for its other books.',
		notFetched:
			'Aleph’s gateway did not give the backup back, or not all of it; an incomplete file is not opened. Try again in a moment, on Wi-Fi if you can.',
		detail: 'Technical detail',
		incomplete:
			'This backup is missing a piece, and it could not be fetched either. Your books are untouched. Try another backup, or try again when you are online.',
		noSpace:
			'This browser has no room left for the backup. Your books are untouched. Free some space on the device, or remove other sites’ data, and try again.'
	},
	social: {
		title: 'Le Space Belege – payments and receipts, only on your own devices',
		description:
			'Bank transactions and receipts matched automatically – encrypted only on your own devices, no cloud account. With DATEV export, crypto wallets and receipts from your mailbox.',
		imageAlt:
			'Le Space Belege: payments and their receipts, matched and encrypted only on your own devices',
		tagline: 'Payments and receipts, matched – only on your own devices.',
		points: [
			'Encrypted, no cloud account',
			'DATEV export with every receipt',
			'Bank, crypto wallets and mailbox'
		],
		badge: 'Receipt'
	},
	move: {
		title: 'Move books',
		intro:
			'A passkey belongs to its address: books on localhost and on belege.le-space.de, or under an old and a new passkey, are separate books. A move takes every payment, every receipt with its file, the links and the settings into the empty books of another passkey. The file for it is sealed and opens only there.',
		receive: 'Take books over …',
		receiveStep1:
			'Paste or scan this one-time key in the old books under “Move to other books …”. It is valid only while this page stays open.',
		receiveStep2: 'Choose the move file from the old books:',
		keyText: 'One-time key',
		fingerprint: 'Fingerprint:',
		takeOver: 'Take over',
		busy: 'Working …',
		progress: {
			opening: 'Opening the move file …',
			files: 'Receipt files: {done} of {total}',
			records: '{collection}: {done} of {total}',
			keepOpen:
				'for {seconds} s – please keep this tab open. If it stops, the same file carries on here.',
			collections: {
				transactions: 'Payments',
				receipts: 'Receipts',
				partners: 'Partners',
				accounts: 'Accounts',
				settings: 'Settings',
				matches: 'Links',
				questions: 'Questions',
				events: 'History',
				travel: 'Trips'
			}
		},
		interrupted:
			'A move from {date} into these books was cut short. Pick the same move file again – or a new one from the same old books, if the one-time key no longer holds – and “Take over”: it carries on, nothing doubles.',
		summary: 'Packed on {date}: {transactions} payments, {receipts} receipts, {files} files.',
		leftOutNote: 'Not included, as they belong to the old passkey or device: {list}.',
		leftOut: {
			bridge: 'the bridge pairing',
			'backup/owner': 'the backup account',
			'backup/aleph-key': 'the backup key',
			backups: 'the list of backups',
			ucepInvoiceApp: 'the invoicing app pairing',
			'network-mode': 'the network mode',
			'lan-relay': 'the relay in your own network',
			pendingJobs: 'waiting jobs',
			'vault/index': 'the keys kept on Aleph',
			'books/successor': 'the pointer to newer keys',
			members: 'the members',
			devices: 'own devices'
		},
		done: 'Taken over: {records} records, {files} files.',
		doneNext:
			'Now pair the bridge here again and set up the backup again; own devices with this passkey connect as usual. The old books are unchanged – they can be deleted there under Settings → Storage.',
		send: 'Move to other books …',
		sendStep1:
			'Open “Take books over …” in the new, empty books and paste or scan the one-time key here:',
		keyInvalid: 'That is no one-time key for a move.',
		fingerprintCheck: 'Do the new books show the same fingerprint?',
		passphraseWay: 'The new books are not open right now? Move with a passphrase …',
		passphraseWayHint:
			'Belege makes a passphrase and shows it once. Write it down: without it the file opens nowhere. Whoever has the file and the passphrase can read the books – keep them apart.',
		packPassphrase: 'Create the move file with a passphrase',
		passphraseWrite: 'The passphrase for this file – write it down now, it is not shown again:',
		passphraseAsk: 'This file is sealed with a passphrase. Passphrase:',
		pack: 'Create the move file',
		packed: 'Move file saved.',
		untouched: 'These books stay as they are.',
		errors: {
			format: 'This is no Belege move file, or it is damaged.',
			key: 'This file is sealed for another key, or it was changed.',
			otherKey:
				'This file was made for the one-time key {sealedFor}; this page shows {here}. A one-time key holds only while its page stays open – after a reload an older file no longer fits. Make the move file again in the old books, with the key above, then pick the new file.',
			'not-empty': 'These books are not empty. Books are taken over only into empty ones.',
			'missing-file': 'A receipt file is missing on this device. Let it sync first, then move.',
			check: 'The move file does not add up. Nothing was taken over.'
		}
	},
	backup: {
		title: 'Backup',
		what: "A backup is everything Le Space Belege keeps in this browser, the books and every receipt file, as one file. It is sealed with a key of the books and lies on Aleph's IPFS. Whoever knows its identifier (CID) can download it, but not open it. Only a passkey of these books, or their recovery words, opens it. Aleph keeps it while the account has credits.",
		section: {
			account: 'Account and credits',
			browser: 'This browser',
			chain: 'Full backup and increments',
			restore: 'Restoring'
		},
		public: {
			title: 'Where your backup lies – and what that means',
			spread:
				"Spread out instead of in one place: the backup is not in a single data centre but on many of Aleph's IPFS nodes – according to Aleph's support, on all its nodes (this may change). When a provider or a region goes down, as in the fire at OVH's Strasbourg data centre in 2021 or in the outages that keep hitting the big clouds, it stays reachable: it can be brought back from any node that has it.",
			sealed:
				'Only these books can read it: it is sealed with one of their keys before it leaves this browser.',
			open: "What is public is the envelope and the outline: anyone who knows its CID can download the sealed file, and Aleph's public message log names each backup's CID, time, size and paying account.",
			alternative:
				'Whether that suits you is your choice. If you do not want your receipts on public IPFS, even encrypted: backup on Filecoin Onchain Cloud,',
			alternativeLink: 'being planned'
		},
		notSetUp: 'The bridge has no backup key yet. In the terminal, in Belege’s folder:',
		noOwner:
			'No Aleph account that pays yet: pair the bridge after running pnpm setup:aleph there once, or enter the account’s address.',
		ownerLabel: 'Address of the Aleph account that pays',
		ownerSave: 'Use it',
		ownerHint:
			'The address is public, but on an empty device it is the only way to your backups: write it down. pnpm setup:aleph shows it.',
		ownerInvalid: 'That is not an address: 0x and 40 hex characters.',
		account: 'Aleph account that pays',
		ownKey: 'This browser’s key',
		granted:
			'Allowed: this browser signs the order to Aleph itself, the bridge need not run for it.',
		notGrantedBridge:
			'The account has not allowed this browser’s key yet; until then the bridge signs. Allow it once, in the terminal in Belege’s folder:',
		notGranted:
			'The account has not allowed this browser’s key yet, and without a paired bridge nobody signs the order. Allow it once, in the terminal in Belege’s folder:',
		grantUnknown:
			'Whether the account allows this browser’s key could not be learned just now. To allow it, in the terminal in Belege’s folder:',
		copyCommand: 'Copy command',
		check: 'Check again',
		copyAddress: 'Copy address',
		credits: 'Credits',
		creditsUnknown: 'unknown – Aleph did not answer',
		noCredits:
			'The account has no credits. Aleph keeps a backup only while the account can pay: put credits on it at app.aleph.cloud, or send it ALEPH.',
		leaves:
			'Goes out: the sealed file to Aleph (it sees this computer’s IP address and the size), and to the Aleph API an order naming the file – signed by this browser’s key or, without the grant, by the bridge. To show this page, it asks Aleph for the account’s grants and credits.',
		ownerChange: 'Change',
		ask: 'This backup is {size} and costs about {perDay} credits a day for as long as Aleph keeps it – every backup is a whole copy. With the backups already there, the credits then last {days}. Upload?',
		advanced: 'Advanced',
		restoreOpen: 'Restore …',
		status: {
			loading: 'Checking …',
			noAccount:
				'Not set up yet: under “Advanced”, enter the Aleph account that pays for the backups.',
			notLetIn:
				'This browser may not back up yet: “Advanced” says how the Aleph account lets it in.',
			creditsShort:
				'The credits last only about {days} more days – after that Aleph no longer keeps the backups. Top up under “Advanced”.',
			refused:
				'Aleph refused the last backup. {why} What to do next is under “Advanced”, in that backup’s row.',
			none: 'No backup yet. “Back up now” makes the first.',
			unsaved: 'Last backed up: {when}. Not backed up yet: {list}.',
			ok: 'Everything backed up – last {when}.',
			pending: 'Backed up – Aleph is still confirming (last {when}).'
		},
		upload: 'Upload',
		creditsLow:
			'The credits for the backups last only about {days} more days. After that, Aleph no longer keeps the backups.',
		creditsLowLink: 'Top up credits',
		bridgeNotNeeded:
			'The bridge cannot be reached right now – backups do not need it: this browser signs itself.',
		cancel: 'Cancel',
		cost: 'Aleph keeps {size} of backups, about {perDay} credits a day – the credits last {days}. An estimate: Aleph sets the price.',
		unknown: 'Aleph does not know the request',
		rejected: 'Aleph refused',
		unknownHint:
			"The file is on Aleph's IPFS host, but Aleph knows no request to keep it. Without one, Aleph may delete it.",
		fileGone:
			'Aleph could not fetch the file, so a new order does not help. Its content goes up again with the next “Back up now”. You can take this row off the list.',
		rekeep: 'Ask Aleph again',
		refusal: {
			why: {
				credits: 'Reason: the paying account has too few credits.',
				creditsAmounts:
					'Reason: the paying account had {credits} credits, and a day of this backup needs {required}.',
				fileUnavailable: 'Reason: Aleph could not fetch the file.',
				notAllowed:
					'Reason: the key that signed the request may not write on the channel {channel} for the paying account.',
				invalid:
					'Reason: Aleph refused the request itself as faulty (signature, format or reference).',
				unknown: 'Aleph gave no reason.',
				unknownCode: 'As the reason, Aleph gives only the error code {code}.'
			},
			first: {
				credits: 'Add credits first, then ask again – that works while the file is still at Aleph.',
				grant: 'Set up the grant for this browser first (further down), then ask again.'
			},
			never:
				'A new request for the same file would be refused again. Its content goes up again with the next “Back up now”. You can take this row off the list.',
			nextBackup:
				'This increment can no longer be added to the chain afterwards. Its content goes up again with the next “Back up now”. You can take this row off the list.',
			alephCode: 'Aleph’s error code: {code}',
			alephMessage: 'Aleph writes: {message}'
		},
		order: 'Request at Aleph:',
		days: { about: 'about {days} days', overYear: 'more than a year' },
		holders: {
			ask: 'Who holds it?',
			note: '"Who holds it?" asks three public services: IPFS routing (delegated-ipfs.dev) for the nodes offering the CID – it sees the CID –, Aleph for its core nodes, and ipwho.is where the nodes\' IPs are. All three see this computer\'s IP address.',
			asking: 'Asking the IPFS network …',
			summary:
				'{count} IPFS nodes offer this backup right now, {aleph} of them Aleph core nodes (Aleph has {active} active).',
			none: 'No IPFS node offers this backup right now – or routing knows of none.',
			failed: 'IPFS routing did not answer: {error}',
			spread: 'By network: {networks}. By country: {countries}.',
			node: 'Node',
			ip: 'IP',
			place: 'Place',
			network: 'Network',
			notAleph: 'not an Aleph node',
			noPlace: 'unknown'
		},
		full: 'New full backup',
		chainFirst:
			'The first backup is a full one: everything this browser keeps. After it, "Back up now" backs up only what is new since.',
		chainNext:
			'"Back up now" backs up only what is new since the last backup – increment {sequence} to the full backup of {date}. A restore needs the full backup and all its increments; Aleph keeps each until it is forgotten.',
		chainElsewhere: 'another device',
		nothingNew: 'Nothing new since the last backup.',
		madeIncrement:
			'Increment {sequence} backed up: {size}, {entries} new entries, {files} new receipt files – {kept}.',
		kindFull: 'Full backup',
		kindIncrement: 'Increment {sequence}',
		byMember: 'by {name}',
		byAMember: 'by a member',
		chainGap:
			'Aleph refused an increment of this chain but kept a later one, so the chain can no longer be restored without a gap: make a new full backup (Erweitert → Neues Vollbackup).',
		oldBridge:
			'The bridge kept the increment on Aleph without naming its full backup – it is older than this page. Update the bridge (git pull, pnpm install, restart); the next backup ships everything since the last one again.',
		creditsLink: 'Buy or transfer credits (Aleph dashboard)',
		grantDashboard:
			"Or in Aleph's dashboard, with the account's wallet: under Permissions, add the address above, message type STORE, channel {channel}.",
		grantDashboardLink: 'Open Permissions',
		now: 'Back up now',
		ingestGone:
			'Aleph’s IPFS host takes no uploads at the moment. Without this browser let in, backups go through Aleph’s API only up to {limit}; this one has {size}. Set up the grant above – then backups go up to 1 GB – or let the increments run. Nothing was kept and nothing costs.',
		tooBig:
			'This backup has {size}; Aleph takes at most {limit} in one piece. Nothing was kept and nothing costs.',
		uploadTimedOut:
			'The upload to Aleph did not finish within {minutes} minutes: the line was too slow for {size}, or broke off. Nothing was kept and nothing costs. Try again, best on a faster line and with this tab in front.',
		keepOn:
			'On a phone: keep the screen on and the tab in front. Belege keeps the screen awake while this runs, where the browser allows it; afterwards, “Keep screen awake” in the header keeps it on. A tab in the background or a locked phone is paused by the browser.',
		keepWorking:
			'You can go on working in Belege: the backup carries on, and the header shows how far it is. Just do not close or reload the tab.',
		auto: {
			label: 'Back up automatically (on this device)',
			hint: 'Five minutes after the last change Belege backs up what is new by itself – as an increment, never as a full backup. Only while the tab is open, the network is not paused, this browser is let in or the bridge runs, the credits last more than 30 days, and Aleph did not refuse the last increment. Switch it on on one device, not on several.',
			unsaved: 'Not backed up yet: {list}.'
		},
		badge: {
			unsaved: 'Not backed up ({count})',
			unsavedTitle: 'Changed since the last backup: {list}',
			autoIn: 'Automatic backup in {minutes} min',
			autoShort: 'in {minutes} min',
			byHand: 'To back up: Backup → “Back up now”, or switch on “Back up automatically” there.',
			blocked: {
				paused: 'The network is paused: no automatic backup.',
				chain: 'The next backup is a full one – that only starts by hand.',
				key: 'This browser is not let in and the bridge is not running: no automatic backup.',
				credits:
					'The credits last less than 30 days: no automatic backup. "Back up now" still works.',
				refused:
					'Aleph refused the last increment: no automatic backup until one is kept again. The reason, and "Back up now", under Backup.',
				unknown:
					'Aleph does not know the last increment: no automatic backup until one is kept again. "Ask Aleph again" or "Back up now", under Backup.',
				retrying:
					'The last automatic backup failed. Belege tries again later, not every five minutes – details and "Back up now" under Backup.',
				error:
					'The automatic backup failed and now waits for you: nothing more goes up by itself until a "Back up now" works. Details under Backup.'
			},
			title: 'To the backup',
			packing: 'Backup being packed',
			uploading: 'Backup {percent} %',
			uploadingUnmeasured: 'Backup uploading',
			asking: 'Backup is waiting for you',
			keeping: 'Backup: asking Aleph'
		},
		step: {
			packing: 'Packing and sealing …',
			uploading: 'Uploading to Aleph …',
			asking: '…',
			keeping: 'Having Aleph keep it …'
		},
		vaultOffer: {
			title: 'Keep the vault on Aleph?',
			text: 'Then an empty device finds the books and these backups with this passkey alone – no address, no recovery words. The vault is kept sealed, without names, with the paying account sealed beside it. Without it, you enter the account’s address on the empty device.',
			yes: 'Yes, keep it there',
			keeping: 'Keeping it …',
			no: 'No, only here',
			kept: 'Kept on Aleph. Every further backup keeps it current.'
		},
		paused: 'The network is paused.',
		made: 'Backed up: {size}, {entries} entries, {files} receipt files – {kept}.',
		kept: 'kept by Aleph',
		pending: 'Aleph has not confirmed yet',
		forgotten: 'deleted on Aleph',
		list: {
			title: 'Backups',
			intro:
				'A full backup and its increments form a chain. "Restore" brings a chain into these books: what is here stays, what is missing is added. Older chains cost credits until you delete them.',
			leavesTitle: 'What goes out when restoring and with "Who holds it?"',
			none: 'No backup yet – neither here nor on Aleph for this account. Enter the paying account’s address above, or a CID below.',
			unlisted:
				'Aleph did not deliver the list of backups just now; shown is what this browser knows.',
			current: 'current',
			elsewhere: 'from another device',
			elsewhereRow: 'Backed up from another device: this browser does not know what is in it.',
			sizeUnknown: 'size unknown',
			showGone: 'Show {count} deleted chains',
			showGoneOne: 'Show 1 deleted chain',
			drop: 'Remove from the list',
			details: 'Details',
			byCid: 'Restore by CID'
		},
		older: {
			title: 'Older backup chains',
			intro:
				'Each chain starts with a full backup; its increments build on it. New backups continue the current chain; older ones go on costing credits for as long as Aleph keeps them.',
			chain: 'Full backup of {at}',
			chainUndated: 'Full backup {cid}',
			increments: '{count} increments',
			incrementsOne: '1 increment',
			cost: '{size} · about {perDay} credits a day',
			forget: 'Delete',
			confirm:
				'Delete for good? Aleph lets this chain go, and nothing in it can be restored afterwards – not even by its CID. The current backup stays.',
			confirmYes: 'Delete for good',
			forgetting: 'Asking Aleph to delete it …',
			done: 'Deleted: {count} orders released on Aleph. They cost nothing from now on.',
			incomplete:
				'Not everything was deleted: Aleph did not release {count} orders, or has not confirmed yet. Try again later.',
			needsGrant: "Only this browser's own key can delete – set up the grant above first."
		},
		cid: 'Get it back by:',
		copyCid: 'Copy CID',
		missing:
			'{count} blocks were not in this browser and are missing from the backup. With device sync, open the books on the device that has them.',
		progress: {
			step: 'Step {index} of {total}',
			upload: '{sent} of {total} uploaded – {percent} %',
			uploadUnmeasured:
				'Uploading {size} – for {seconds} s. Aleph’s IPFS host does not let the progress be counted.',
			database: 'Database {index} of {total}: {name}, {entries} entries …',
			files: 'Receipt files: {done} of {total} …',
			sealing: 'Sealing {size} …'
		},
		contents: 'What is in it',
		files: 'Receipt files',
		blocks: 'Blocks, all told',
		history: 'Backups so far'
	},
	filecoinPay: {
		title: 'Filecoin Pay (storage in Filecoin Onchain Cloud)',
		what: 'Nobody sends an invoice for storage in Filecoin Onchain Cloud: the wallet pays USDFC into a balance in the payment contract Filecoin Pay, and the contract settles with the storage providers out of it from time to time. Here a usage statement is made per wallet and month as an Eigenbeleg – opening and closing balance, what was paid in and taken out, each settlement with its provider and euro value. Read only: nothing is signed or moved.',
		needsBridge: 'Needs the paired bridge.',
		privacy:
			'Your Filecoin wallets with an address a contract can hold a balance for (f410f…) are checked. The index kept by the makers of Filecoin Pay (at Goldsky) and Blockscout then see the address and the bridge’s IP address.',
		scan: 'Check Filecoin wallets ({count})',
		scanning: 'Checking …',
		scanned: '{asked} wallets checked, {found} of them with a balance or rails in Filecoin Pay.',
		none: 'No wallet with a balance in Filecoin Pay found yet. “Check Filecoin wallets” asks.',
		funds: '{funds} USDFC, {locked} of it locked · {rails} rails (as of {date})',
		month: 'Month',
		show: 'Show month',
		reading: 'Reading …',
		make: 'Create usage statement',
		exists: 'Statement {number} is under Receipts.',
		made: 'Eigenbeleg {number} for {month} created ({eur}); it is under Receipts.',
		opening: 'Opening balance',
		deposits: '+ Paid in',
		withdrawals: '− Taken out',
		usage: '− Settled',
		closing: '= Closing balance',
		noUsage: 'Nothing was settled in this month.',
		oneTime: 'One-time payment',
		col: {
			time: 'Settled',
			rail: 'Rail',
			payee: 'Provider',
			until: 'Paid until'
		},
		source: {
			index:
				'Source: the index kept by the makers of Filecoin Pay; paid in and taken out from Blockscout.',
			logs: 'Source: the payment contract’s events at Blockscout (the index did not answer).',
			transfers:
				'Blockscout did not answer: paid in and taken out come from the transfers Filfox lists. What another address paid in is missing; the balances are then off by it.'
		},
		noKey:
			'The bridge asks Blockscout without a key – enough for a few queries, then Blockscout does not answer for minutes. A free Blockscout key removes this; in the terminal:',
		limits:
			'Limits: only USDFC is read. Settlements lag behind usage – each names up to when it paid; what has run up since is not in it yet. What a wallet itself earns over rails is not read.'
	},
	uploadPanel: {
		open: 'Upload receipts',
		title: 'Upload receipts',
		zone: 'Upload receipts',
		zoneHint: 'or drop files here – on any page',
		types: 'PDF, PNG, JPEG, GIF, WebP · several at once',
		busy: 'Uploading …',
		goto: 'To the receipts',
		close: 'Close',
		drop: 'Drop to upload'
	},
	akash: {
		title: 'Usage statement',
		what: 'Akash issues no invoice. Per month, an Eigenbeleg lists the network fees, the top-up (AKT → ACT) and the deployments’ usage; it covers the month’s network fees.',
		month: 'Month',
		make: 'Create usage statement',
		making: 'Creating …',
		exists: 'Statement {number} is under Belege.',
		made: 'Eigenbeleg {number} for {month} created: {fees} network fees linked, usage {act} ACT.',
		act: {
			what: 'ACT is minted by burning AKT and pays the deployments. Here: what was topped up, used and is left, valued at cost.',
			open: 'Show ACT account',
			loading: 'Reading balance and deployments …',
			month: 'Month',
			minted: 'Topped up',
			used: 'Used',
			balance: 'Balance',
			cost: 'Top-up cost',
			usedCost: 'Usage at cost',
			summary:
				'Topped up {minted} ACT for {cost} ({perAct} per ACT) · used {used} ACT ({usedCost}) · left {held} ACT in the wallet and {escrow} ACT in escrow ({left}).',
			derived:
				'For older top-ups the ACT amount is no longer on chain; it is derived from balance, escrow and usage and shared by the AKT burnt.',
			back: 'Swapped back into AKT: {back} ACT ({cost} at cost) – not used.',
			booking:
				'Whether the top-up is booked as a prepayment and only the usage as an expense is for the tax adviser.',
			none: 'No top-up and no deployment yet.'
		}
	},
	table: {
		search: 'Search …',
		searchIn: 'Search in: {what}',
		count: '{count} entries',
		countOf: '{shown} of {count}',
		noMatch: 'Nothing found – the search or a filter rules everything out.',
		sortBy: 'Sort by',
		sortNone: 'as given'
	},
	credits: {
		title: 'Le Space Credits',
		terms: {
			label: 'Terms',
			due: 'Before you top up or choose a plan: Le Space’s terms (AGB) for Belege.',
			announced:
				'New terms (version {version}): they apply to you from {date}, until then version {accepted}, which you agreed to. You can agree now already.',
			published: 'Version {version} published on {date}; it applies to new contracts since then.',
			germanNote: 'The terms are in German; the German text is the binding one.',
			read: 'Read the terms (version {version})',
			consent: 'I have read the terms in version {version} and agree to them.',
			agree: 'Agree',
			accepted: 'You have agreed to the terms in version {version}.',
			needed: 'Agree to the terms first: Integrations → Aleph → Le Space Credits.'
		},
		legal: { terms: 'Terms', privacy: 'Privacy', security: 'Security' },
		what: 'A balance in euro with Le Space, like a voucher. It pays for what Le Space offers for Belege: today the hosted bridge, later also AI through Le Space. Le Space Credits are not a cryptocurrency, and nothing is bought for you or into a wallet: Le Space itself pays the VM’s computing time at Aleph Cloud with your balance. You can also pay for the hosted bridge yourself instead: with your own Aleph credits on the books’ Aleph key (Integrations → Aleph), without Le Space. An AI with your own access is set up in the bridge; it runs without Le Space. Topped up by card through Stripe, with no account and no subscription. The balance belongs to the books: every own device sees the same.',
		offNote: 'Off. Belege asks credits.le-space.de for the balance only once it is switched on.',
		switchOn: 'Switch on Le Space Credits',
		switchOff: 'Switch off',
		paused: 'The network is paused: balance and top-ups wait.',
		reserved: 'of which held for calls in progress: {amount}',
		lineKi: 'AI this month',
		lineVm: 'Hosted bridge this month',
		package: 'Package {id}: about {hours} hours left this period',
		topUp: 'Top up {amount} (paid)',
		withdraw: {
			button: 'Withdraw from contract',
			quoteTitle: 'You can still withdraw from these contracts (14 days from conclusion):',
			none: 'There is nothing to withdraw from right now: the 14-day withdrawal period has passed for every contract, or there is none.',
			item: '{what}, concluded on {date}, withdrawable until {until}',
			credits: 'Top-up {amount}',
			plan: 'Monthly plan “{plan}”',
			subscription: 'Subscription',
			backup: 'Backup ({what})',
			effect:
				'A withdrawn monthly plan ends at once and its credits go back to the balance; for withdrawn top-ups Le Space requests the refund of the unused balance; a withdrawn subscription ends at once.',
			yes: 'Withdraw now',
			done: 'Withdrawal received on {date}. Withdrawn:',
			refund: 'The refund of the unused balance is requested.',
			credited: '{amount} from the plan are credited back to your balance.',
			mail: 'If you paid through Stripe, Le Space sends a confirmation by e-mail to the address you gave there.',
			ownerOnly: 'Only the owner of the books can withdraw or cancel.'
		},
		end: {
			button: 'Cancel contracts here',
			title: 'Cancel contract',
			contract:
				'Monthly plan “{plan}” ({id}) of the hosted bridge, paid from the balance, current period until {date}.',
			effect:
				'The cancellation takes effect at the end of the current period; the plan runs until then and does not renew afterwards.',
			yes: 'Cancel now',
			none: 'No contract you could cancel is running right now: a top-up is a one-time purchase and ends by itself.',
			ending: 'The monthly plan “{plan}” no longer renews and ends on {date}.',
			subscribed: 'This plan is a Stripe subscription: cancel it in Stripe’s customer portal.',
			done: 'Cancellation received on {received}. The monthly plan “{plan}” ends on {date}.',
			mail: 'If you paid through Stripe, Le Space sends a confirmation by e-mail to the address you gave there.'
		},
		planWithdrawn:
			'You withdrew from a plan within the last 30 days. A new plan from the balance needs the declaration on withdrawal: tick it and book again.',
		payTitle: 'Top up with Stripe',
		withdrawal:
			'I want Le Space to start the service right away. I know that I lose my right of withdrawal once the service has been provided in full; until then, Le Space refunds the unused balance if I withdraw.',
		toPayment: 'Continue to payment',
		cancel: 'Cancel',
		ownWindow: 'Open the payment in its own window',
		paidElsewhere: 'I have paid',
		waiting: 'Waiting for the payment to be booked …',
		booked: 'Topped up.',
		notYet: 'The payment is not booked yet. The balance shows it as soon as Stripe reports it.',
		refund: 'Refund the remaining balance',
		refundConfirm:
			'The whole free balance back to the card? A running package ends with its period.',
		refundYes: 'Yes, refund',
		refundAsked: 'Refund requested. Le Space checks it and pays it back through Stripe.',
		refundPending: 'A refund is requested.',
		refundDone: '{amount} refunded on {date}.',
		purchasesTitle: 'Top-ups',
		invoice: 'Invoice',
		invoicePending: 'Invoice to follow',
		testMode:
			'Still in test operation: topping up will be possible soon. Nothing is charged until then.',
		account: 'Your books’ ID at {host} (Le Space transfers nothing to this address):'
	},
	aleph: {
		title: 'Aleph Cloud (hosting credits)',
		what: 'Aleph issues no invoices: hosting and storage are paid with credits. Here a usage proof is created as an Eigenbeleg (self-made receipt) per Aleph account and month – opening and closing balance, top-ups, usage per day (storage combined, each instance separately) with euro value. Read only: nothing is signed or moved.',
		needsBridge: 'Needs the paired bridge.',
		scanLabel: 'Check own Ethereum addresses at Aleph',
		scanPrivacy:
			'The addresses under “Own wallets” (Ethereum and other EVM chains) are checked with Aleph for credits. Aleph can infer from this that they belong together.',
		extraLabel: 'Another Aleph account (0x…)',
		extraAdd: 'Add',
		extraName: 'Name (optional)',
		extraNamePlaceholder: 'e.g. project or purpose',
		extras: 'Accounts entered by hand – they are asked at every check:',
		extraRemove: 'Remove',
		extraState: {
			has: 'found on Aleph',
			nothing: 'Aleph holds neither credits nor entries here',
			unchecked: 'not checked yet'
		},
		badAddress: 'That is not an Aleph account address (0x and 40 hex characters).',
		scan: 'Check with Aleph',
		scanning: 'Checking …',
		scanned: '{asked} addresses checked, {found} of them with Aleph credits.',
		purchasesFound:
			'{count} credit purchases newly read: the payments behind them need no receipt of their own.',
		none: 'No Aleph account found yet. Switch on the check or enter an account, then “Check with Aleph”.',
		credits: '{credits} credits (as of {date})',
		month: 'Month',
		make: 'Create usage proof',
		making: 'Creating …',
		exists: 'Proof {number} is under Receipts.',
		made: 'Eigenbeleg {number} for {month} created ({eur}); it is under Receipts.',
		correct: 'Correct',
		correctConfirm:
			'Correct the usage proof {number} for {month}? The app reads the month from Aleph again and issues a new proof with a new number that replaces {number}. {number} stays in the books with its number and its file, but is no longer valid and leaves the lists.',
		corrected: 'Proof {number} for {month} issued ({eur}); it replaces {replaced}.'
	},
	pwa: {
		update: 'A new version of Belege is available. Reload – then unlock with the passkey.',
		reload: 'Reload',
		installWhat:
			'Belege can be installed as an app: its own window and icon, starts offline too. The books stay on this device.',
		install: 'Install as app',
		later: 'Not now',
		// The install dialog's pictures and the installed icon's shortcuts (lib/web-manifest.js, #1061).
		manifest: {
			screens: {
				home: 'Home: how many payments have a receipt, and what is still open',
				payments: 'Payments with their receipts, matched automatically',
				crypto: 'A crypto booking with its day’s rate and where the rate comes from',
				export: 'The month for the tax adviser: DATEV export with every receipt'
			},
			shortcuts: {
				receipts: 'Upload receipts',
				questions: 'Open questions',
				export: 'Export a month'
			}
		}
	},
	takeover: {
		menu: 'Taken over on …',
		title: 'Take-over of this account',
		intro:
			'For a wallet or an exchange account that existed before it was the company’s – handed over with its keys as a loan, say, with nothing moving on the chain. The account counts from the moment of the take-over: what it held then comes into the books as one inflow at the price of that moment; everything before stays visible, but outside.',
		account: 'Account',
		date: 'Day of the take-over',
		time: 'Time',
		zone: 'Time zone of the books: {zone}',
		held: 'Held at that moment: {quantity} from {count} earlier bookings.',
		heldNone: 'By its bookings the account holds nothing before that moment.',
		last: 'Last booking before it: {date}.',
		contra: 'Other side',
		contraLoan: 'Loan from {name}',
		contraAccount: 'Another account …',
		ledger: 'Ledger account',
		noLender: 'No lender set up yet. Add one under Loans, or choose another account.',
		noLoanAccount:
			'The loan account is not saved yet (Settings → Bookkeeping → Loans). The booking is made without an account; confirm it on the booking afterwards.',
		value: 'Value',
		valueRate: 'Price at the moment of the take-over',
		valueManual: 'Euro value by hand',
		amount: 'Euro value of the holdings',
		reason: 'Reason',
		reasonHint: 'Where the value comes from, for example the contract or the hand-over record.',
		save: 'Take over',
		saveChange: 'Apply the change',
		saving: 'Saving …',
		change: 'Change the take-over',
		undo: 'Take the take-over back',
		cancel: 'Cancel',
		state: 'Taken over on {date}: {quantity} · {value}',
		stateUnpriced: 'Taken over on {date}: {quantity} · no rate',
		stateLoan: 'Other side: loan from {name}',
		stateAccount: 'Other side: account {account}',
		before:
			'{count} earlier bookings are listed under Payments as “Before the take-over” and are not in the books.',
		drift:
			'The history now gives {held} for the moment of the take-over; {booked} are booked. A later import probably brought older bookings. Change the take-over so the holdings fit again.',
		unpriced:
			'There was no rate for that moment. The booking is in the books without a euro value; add the rate on the booking.',
		open: 'Open the booking',
		hint: 'No tax advice. Whether the earlier movements were private, and which value counts as the acquisition cost, is for your tax adviser. The contract and the hand-over record belong to the booking as its documents.',
		error: {
			moment: 'The moment of the take-over is missing or cannot be read.',
			future: 'The moment of the take-over lies in the future.',
			account: 'A take-over is only for a wallet or an exchange account in a cryptocurrency.',
			already: 'This account is taken over already. Change the take-over or take it back.',
			lender: 'There is no such lender.',
			value: 'The euro value must be more than nothing.',
			reason: 'A value by hand needs a reason.',
			nothing:
				'By its bookings the account holds nothing at that moment: there is nothing to take over.',
			noBridge:
				'Without the bridge there is no rate. Connect the bridge or enter the value by hand.',
			notBooked: 'The take-over’s booking could not be made.'
		},
		booking: {
			purpose: 'Take-over of the holdings',
			purposeLoan: 'Take-over of the holdings · loan from {lender}',
			type: 'Take-over'
		}
	},
	walletBooks: {
		fee: 'Network fee',
		feeFailed: 'Network fee (failed transaction)',
		storageDeposit: 'Storage deposit',
		securityDeposit: 'Security deposit of the token transfer',
		storageForTransfer: 'for the transfer to {to}, tx {tx}',
		storageForTransferAnyone: 'for the transfer, tx {tx}',
		storageForReceipt: 'for the first receipt of the token, tx {tx}',
		storageAlone: 'registration at {contract}',
		burned: 'Burned by the project',
		byOther: 'Moved by a third party',
		stakingReward: 'Staking reward',
		miningReward: 'Mining reward',
		delegation: 'Delegation (staking)',
		undelegation: 'Returned from staking',
		swap: 'Swap',
		ibc: 'IBC transfer',
		sent: 'Sent',
		received: 'Received',
		unlisted: 'not listed',
		amountUnknown: 'amount unknown',
		via: 'via {via}'
	},
	members: {
		ownerOnly:
			'Only the owner of the books can do this – a member does not change the books’ passkeys or recovery words.',
		title: 'Collaboration',
		intro:
			'The bookkeeping works in these books with their own passkey: matching, own receipts, export, backup. They get the keys to read and back up, never the root of your books, and everything they change carries their name.',
		list: 'Members',
		none: 'No member yet.',
		role: { bookkeeping: 'Writes along', reader: 'Reads along' },
		readOnly: 'These books are open to you for reading only.',
		writeAccess: {
			arriving:
				'Write access is still arriving … You can read already. Importing, matching and editing work by themselves once it is here.',
			late: 'Your write access has not arrived yet. You can read already, but not write. For it to arrive, the books must also be open and online on one of the owner’s devices. If they are and nothing happens, reload this page. If that does not help either, have the owner take you out of the books and admit you again with a new join code.',
			refused: 'Write access is still arriving. Nothing was saved – try again once it is here.'
		},
		devices: '{count} device(s)',
		since: 'Member since {day}',
		lastSeen: 'last seen {time}',
		notSeen: 'not seen yet',
		removedList: '{count} taken out',
		removedOn: 'taken out on {day}',
		remove: {
			button: 'Take out',
			title: 'Take {name} out of the books?',
			writes:
				'What the member has written so far stays. Nothing they write after is accepted by any device of the books.',
			devices:
				'Their devices are taken off the device list and refused; a new device gets in only if you let it in.',
			stays:
				'What the member has read stays with them. With the keys they have, they could also read later entries until the books get new keys.',
			yes: 'Take out',
			no: 'Cancel',
			reset: 'Put back what only you set and the member had set last: {keys}.',
			changed: 'The member also changed these settings last – have a look: {keys}.'
		},
		admit: {
			title: 'Admit a member',
			hint: 'Paste the join code the bookkeeping made on their device.',
			name: 'Name',
			books: 'What the books are called for them',
			code: 'Join code',
			button: 'Admit',
			role: 'Role',
			roleBookkeeping: 'bookkeeping or assistant: reads, writes under their own name, backs up',
			bridge: 'may use your bridge (bank, mailbox, AI)',
			roleReader: 'reads along, writes nothing, no backup, no bridge',
			read: 'Check the join code',
			compare:
				'Check: {fingerprint}. Does the bookkeeping’s device show the same? Admit only then – another one means the code was swapped on the way.',
			matches: 'Matches their device',
			booksCheck:
				'Check of your books: {fingerprint}. The bookkeeping sees it before joining and compares it with this one.',
			answer: 'Answer for the bookkeeping',
			answerHint:
				'Send them this answer, by mail or chat. Only the device that made the join code can open it.'
		},
		error: {
			code: 'That is no join code, or it is damaged. Ask the bookkeeping for a new one.',
			answer: 'That is no answer to a join code, or it was changed.',
			otherCode:
				'This answer belongs to another join code. It opens only on the device that made it.',
			unknown: 'The books know no such member, or they were taken out already.',
			removedBefore:
				'This join code belongs to a member who was taken out. To join again, the person makes a new code on their device.'
		},
		join: {
			title: 'Join as the bookkeeping',
			hint: 'For the bookkeeping: make a join code here and send it to the person whose books you keep. Keep this page open until their answer is in.',
			name: 'Your name',
			button: 'Make a join code',
			code: 'Your join code',
			check: 'Check: {fingerprint}',
			answer: 'Paste the answer',
			read: 'Check the answer',
			booksCompare:
				'The answer opens the books “{books}”, check {fingerprint}. Does the owner’s screen show the same? If not, it did not come from them.',
			matches: 'Matches the owner’s device',
			finish: 'Join',
			cancel: 'Cancel',
			done: 'You are a member of the books “{books}”. They open with your passkey at the next unlock.',
			noPasskey: 'This browser knows no passkey for Belege.',
			noCode: 'Make a join code first – the answer fits only that one.'
		}
	},
	devices: {
		files: {
			title: 'Receipt files on this device',
			checking: 'Checking the receipt files …',
			allHere: 'All {total} receipt files are on this device.',
			none: 'No receipt files yet.',
			summary: '{here} of {total} receipt files are on this device.',
			fetching: '{count} are being fetched from an own device right now.',
			listToggle: 'Receipts whose file is still missing here ({count})',
			stateFetching: 'being fetched',
			stateWaiting: 'waiting for an own device that has it',
			stateLarge: 'large – comes when opened',
			unnamed: 'Receipt without a name'
		},
		title: 'Own devices',
		what: 'The same books on your phone or a second computer: both devices need the same passkey (synced via the keychain) and sync switched on – or a device with a passkey of its own joins by QR (“With an own passkey, to books on another device” on its start screen).',
		status: {
			connected: 'Other devices connected: {connected} of {count}',
			none: 'No other device yet – add one under “Advanced”.'
		},
		newScopes: 'What a new device may use at the bridge',
		newScopesText:
			'Applies to the next device you add here – by QR code, by its id, or when you let it in. Change it per device later under “May use at the bridge” below.',
		advanced: 'Advanced',
		off: 'Sync is off on this device. Switch it on in the “Privacy & technology” notice under “Sync own devices”; it applies from the next unlock.',
		openConsent: 'Open notice',
		pending: 'Switched on – applies from the next unlock (reload the page).',
		self: 'ID of this device',
		selfHint: 'Enter it on the other device under “Add device”.',
		reachable: 'reachable via the relay',
		notReachable: 'waiting for the relay …',
		copy: 'Copy ID',
		add: 'Add device',
		addLabel: 'ID of the other device',
		addButton: 'Connect',
		list: 'Known devices',
		memberOf: 'device of {name}',
		asking:
			'A device with these books’ key asks to come in. Let it in only if it is yours or a member’s – a member taken out still holds the key.',
		askingYes: 'Let in',
		askingNo: 'Turn away',
		connected: 'connected',
		direct: 'direct',
		viaRelay: 'via the relay',
		hosted: 'hosted, attested',
		bridgeShare: 'Share this computer’s bridge with own devices',
		bridgeShareText:
			'Only on the computer where the bridge runs and is paired: your other devices (the same books, in the list below) use bank, mailbox, AI, rates and wallets through it. Only reading and querying requests, no setup, nothing is deleted; access to the bridge stays here. Applies from the next unlock, as long as this tab is open and unlocked.',
		bridgeServed: 'This computer’s bridge is available to your devices.',
		bridgeAccess: {
			title: 'Access to the bridge',
			text: 'A new device of your own may do with the bridge all it could do before. The device that paired the bridge decides here, per device, which areas it may use. One that does not use the bridge for 90 days loses access until that device renews it. A member has access only if you allowed it when admitting them.',
			thisDevice: 'This device',
			holder: 'paired the bridge, does not lapse',
			until: 'Access until {date}',
			lapsed: 'Access lapsed',
			lastUsed: 'last used on {date}',
			narrowed: 'limited to {count} areas',
			renew: 'Renew',
			askHolder: 'renew it on the device that paired the bridge',
			scopes: 'May use at the bridge',
			onlyHolder: 'Only the device that paired the bridge can change this.',
			saving: 'saving …',
			saveFailed: 'Not saved: {reason}',
			scope: {
				bankRead: 'Read the bank',
				bankLink: 'Link banks',
				mailRead: 'Read mail',
				mailWrite: 'Move mail to the trash',
				paperlessRead: 'Read Paperless',
				llm: 'AI model',
				backup: 'Backup',
				share: 'Share',
				chainsRead: 'Read wallets and rates'
			},
			usage: 'Calls: {calls} · refused: {refused}',
			usageText:
				'What this device called at the bridge: only the command, how often and when, no content.',
			usageNone: 'no calls yet',
			usageItem: '{calls}× allowed · {refused}× refused · last {date}'
		},
		bridgePending: 'Shared – applies from the next unlock (reload the page).',
		notConnected: 'not connected',
		unnamed: 'Unnamed device',
		showQr: 'Show as QR code',
		hideQr: 'Hide QR code',
		qrLabel: 'QR code with the ID of this device',
		qrHint: 'Capture it on the other device under “Add device” with “Scan QR code”.',
		scan: 'Scan QR code',
		scanStop: 'Stop scanning',
		scanHint: 'Hold the other device’s QR code up to the camera. The image stays on this device.',
		scanFailed: 'The camera could not be opened ({reason}). You can also paste the ID.',
		scanWrong: 'This QR code is not a device ID.',
		bothMode:
			'“Both”: a new device joins via QR code or via your bridge’s relay; after that the devices also meet via the public relays.',
		lastData: 'last data: {time}',
		noData: 'no data seen from this device yet',
		log: {
			title: 'Sync log ({count})',
			what: 'What came and went between your devices, per entry: when, from which device, which book, what it is. On this device only, sealed, the newest 300 – never in the books, or every device would log the others’ log. “From” names the device the database last exchanged with.',
			from: 'from {device}',
			here: 'written here',
			someDevice: 'a device',
			op: { new: 'new', changed: 'changed', deleted: 'deleted' },
			empty: 'Nothing yet – it shows once entries go between the devices.',
			clear: 'Clear the log'
		},
		qrMode: {
			what: 'Without a relay: one device shows an invitation, the other scans it and shows its answer, the first scans the answer. Then both are connected directly – no relay, no server in between.',
			invite: 'Show invitation',
			inviteLabel: 'QR code with this device’s invitation',
			inviteHint:
				'Scan it with the other device’s camera – the code is a link that opens Belege there – or in Belege there with “QR-Code scannen”. Then take its answer here with “QR-Code scannen”. Valid for ten minutes.',
			byLink: 'The invite came by link: this is the answer to it.',
			answerLabel: 'QR code with this device’s answer',
			answerHint: 'Scan with the device that showed the invitation.',
			copy: 'Copy code',
			pasteLabel: 'Or paste the other device’s code',
			use: 'Use',
			connected: 'Connected: the other device has proven the passkey and has been added.',
			limits:
				'Both devices must be on the same network (Wi-Fi without client isolation). After a reload or a dropped connection they exchange codes once again.'
		},
		handover: {
			title: 'New device with its own passkey',
			what: 'A device that has just answered your invite wants to open these books with its own passkey. With “Allow” it gets the books’ vault, sealed for that device only, and then syncs like any own device.',
			compare: 'Check that it shows {peer} as this device and {self} as the other one.',
			only: 'Only allow it while you hold that device yourself. The new passkey then opens the books on every one of your devices; it can be removed again under Settings → Keys.',
			allow: 'Allow',
			deny: 'Refuse'
		},
		remove: 'Remove',
		removeConfirm: 'Really remove',
		removeCancel: 'Cancel',
		removeWhat:
			'The devices stop syncing with it, and it switches off its sync as soon as it learns of this. Anyone with the passkey can still open the books – for a lost device, delete the passkey in the keychain.',
		removed:
			'This device was removed on another device; sync is switched off here. Switch it back on in the “Privacy & technology” notice – then the more recent switch-on applies.'
	},
	loans: {
		title: 'Loans',
		back: 'Back to the payments',
		intro:
			'Per lender the loan account: every payout to the company and every repayment by date, with the running balance – whether through a bank account, an exchange or a wallet. The loan is kept in euros: a movement in crypto counts with its euro value of the day.',
		empty: {
			title: 'No lender set up yet.',
			how: 'Under Payments, open the booking the money came or went back with and choose “Loan …”: there you set the lender up by name. Or set them up below and mark the bookings afterwards.'
		},
		opening: 'Balance before {date}',
		openingBalance: {
			legend: 'Opening balance (a loan from before the books in Belege)',
			amount: 'Amount in euros',
			date: 'Balance at the end of the day',
			source: 'Source',
			sourceExample: 'e.g. balance per the annual accounts of the year before',
			hint: "For a loan that existed before the bookkeeping in Belege began: the balance on the last day before it, usually the last day of the year before. Principal only – interest of earlier years that is not paid yet does not belong in it; it stands in the opening balance of the account for accrued interest. Interest runs from the day after. Bookings marked as loan up to that day no longer count: they are in the opening balance. The DATEV export writes no booking for it – the opening balance of the loan account in the ledger carries it. All three fields empty: no opening balance. Which amount is the right one is the tax adviser's decision.",
			invalid:
				'The opening balance needs an amount above 0, the day it stands for, and the source – or all three fields stay empty.',
			note: 'With an opening balance of {amount} at {date} ({source}). There is no booking for it in the DATEV export: the opening balance of the loan account in the ledger carries it.',
			replaced:
				'{count} booking(s) marked as loan up to that day do not count: they are in the opening balance.',
			row: 'Opening balance'
		},
		closing: 'Balance on {date}',
		paidOut: 'Paid out to the company',
		repaid: 'Repaid',
		unpriced:
			'{count} booking(s) without a rate: they have no euro value and are missing from the balance. Add the rate on the booking.',
		overpaid:
			'{amount} more was repaid than paid out. Check whether a payout is missing or a repayment is something else (interest, for example).',
		withInterest: 'without {amount} interest',
		noRate: 'no rate',
		noRows: 'No movement in this fiscal year.',
		direction: { payout: 'Payout', repayment: 'Repayment', interest: 'Payment of interest' },
		col: {
			date: 'Date',
			account: 'Account',
			text: 'Booking',
			payout: 'Payout',
			repayment: 'Repayment',
			balance: 'Balance'
		},
		edit: {
			open: 'Edit lender',
			name: 'Name',
			ibans: 'Own IBANs (one per line)',
			addresses: 'Own wallet addresses (one per line)',
			hint: 'By these Belege recognises the lender on the other side of a booking. It becomes a loan only when the payment reference names a loan or a repayment – or you mark the booking.',
			save: 'Save',
			cancel: 'Cancel',
			invalid: 'The name is missing, or another lender already has it.'
		},
		rate: {
			own: 'This lender’s own interest rates',
			from: 'Valid from',
			percent: 'Rate % per year',
			add: 'Add a rate',
			remove: 'Remove',
			hint: 'From that day on the rate holds for the whole balance, before it the default rate from the settings. 0 means interest-free. Without a rate of their own the default holds.',
			invalid: 'Every rate needs a date and a rate between 0 and 100 with at most four decimals.',
			dayCount: 'Interest days',
			dayCounts: {
				'act/act': 'actual days (act/act)',
				'act/365': 'actual days over 365 (act/365)',
				'30/360': 'commercial (30/360)'
			},
			isDefault: 'Rate {rate} (default)',
			isOwn: 'Rate {rate} since {date}',
			none: 'No interest rate set'
		},
		interest: {
			title: 'Interest of the fiscal year',
			noRate:
				'No interest rate is set for this loan – not interest-free either. Nothing is computed. Set a default rate, or enter a rate of their own for the lender.',
			toSettings: 'To the default rate',
			unpriced:
				'A booking of this loan has no rate of exchange: the balance is not known, the interest is not computed.',
			none: 'No balance in this fiscal year, no interest.',
			free: 'Interest-free: 0 % is set explicitly.',
			how: 'Per line: balance × rate × days ÷ days of the year, rounded to the cent. Simple interest, no compounding: interest does not raise the balance. The day of the payout bears no interest yet, the day of the repayment still does.',
			sum: 'Interest {from} – {to}',
			col: {
				from: 'From',
				to: 'To',
				days: 'Days',
				balance: 'Balance',
				rate: 'Rate',
				interest: 'Interest'
			}
		},
		pdf: {
			button: 'Loan account as PDF',
			number: 'No. {number} · PDF/A, the receipt for the fiscal year’s interest'
		},
		paid: {
			part: 'interest part',
			title: 'Interest paid in the fiscal year',
			sum: 'Sum',
			how: 'Payments of interest pay off no loan and are not in the balance. They are booked against the accrued interest; whether tax is to be withheld is for the tax adviser.'
		},
		unassigned: {
			title: 'Loans without a lender',
			how: 'These bookings name a loan but belong to no loan account yet. Open the booking and choose “Loan …”.'
		},
		add: { label: 'Another lender', button: 'Set up' },
		note: 'Not tax advice. The written loan agreement is the receipt; clarify arm’s-length terms, loans in crypto and the accounts with your tax adviser.'
	},
	vendorAccount: {
		open: 'View vendor account',
		title: 'Vendor account: {name}',
		back: 'To Payments',
		intro:
			'All payments and receipts from this vendor on one timeline, with running balance: opening balance + payments − usage per receipts. For credit and collective statements, where a payment never matches exactly one receipt.',
		opening: 'Opening balance {date}',
		unknown: 'unknown',
		topUps: 'Payments / top-ups',
		usage: 'Usage per receipts',
		closing: 'Balance {date}',
		wholeYear: 'Show whole year {year}',
		findings: 'What doesn’t add up',
		finding: {
			negative:
				'On {date} the balance is negative ({amount}): more used than paid – a payment or the opening balance is missing.',
			gap: 'There is no receipt for {month} – an invoice is probably missing.',
			'no-statements': 'There are payments, but not a single receipt from this vendor.',
			january:
				'The receipt from {date} ({amount}) may still bill the previous year – please check before it is assigned to this year.',
			'unknown-opening':
				'The first entry is a receipt ({date}): without an opening balance the balance before it is unknown.',
			'previous-year':
				'The receipt from {date} ({amount}) bills a period of the previous year – it belongs to the previous year’s usage.'
		},
		period: 'Period',
		items: 'Items',
		explain: 'Explain inconsistencies',
		explainTitle:
			'Sends the timeline to your language model: dates, amounts, periods, items and the findings – redacted, without phone, customer and invoice numbers. Hints only, nothing is booked.',
		explainTitleLocal:
			'Gives the timeline to your language model on this computer: dates, amounts, periods, items and the findings – unredacted, as nothing leaves the computer. Hints only, nothing is booked.',
		explainTitleEnclave:
			'Gives the timeline to your language model in the attested enclave: dates, amounts, periods, items and the findings – unredacted – only the verified enclave can read it. Hints only, nothing is booked.',
		explainNeedsBridge: 'This needs the bridge to be paired with a language model.',
		notes: 'AI notes',
		pdf: 'Download as PDF',
		isPrepaid:
			'Kept as a prepaid account: top-ups need no receipt of their own, the usage proofs count as linked.',
		openingLabel: 'Opening balance on 1 Jan {year} (EUR, e.g. from the customer account)',
		save: 'Save',
		prepaidOff: 'Stop keeping as a prepaid account',
		suggest:
			'Looks like a prepaid account: payments and receipts don’t match one by one, the top-ups are round amounts or the receipts are not payment requests.',
		prepaidWhat:
			'Kept as a prepaid account, the usage proofs serve as receipts for the top-ups: no more questions about individual top-ups, the receipts show as “Prepaid account”. The timeline shows whether everything adds up.',
		prepaidOn: 'Keep as a prepaid account',
		payment: 'Payment',
		statement: 'Receipt',
		empty: 'No payments or receipts from this vendor in this period.',
		col: { date: 'Date', what: 'Entry', topUp: 'Payment', usage: 'Usage', balance: 'Balance' }
	},
	year: {
		label: 'Year',
		fromYear: 'Receipt from {year}',
		fromYearTitle: 'The receipt is from {year}; the payment falls in this year.',
		hidden: '{count} more in other years',
		newElsewhere: 'New receipts in {year}: {count}',
		show: 'Show {year}'
	},
	home: {
		safety: {
			warn: {
				title: 'Your books live only in this browser',
				text: 'The browser has not promised to keep them: when the device runs low on space, it may delete them without asking. There is no second copy – no recent backup, no own device.'
			},
			remind: {
				title: 'Time for a backup',
				text: 'The browser keeps your books. A broken disk, a lost laptop or cleared site data would still take them, as long as there is no second copy.'
			},
			noBackup: 'No backup yet.',
			backupToday: 'Last backup: today.',
			backupAge: 'Last backup {days} days ago.',
			persist: 'Keep for good',
			backup: 'Make a backup',
			device: 'Connect an own device',
			snooze: 'Again in a week',
			// Draft (#1053): for the lawyer's review before it is final.
			cloud: {
				title: 'Belege is not a cloud app.',
				text: 'Your books live only in this browser. If the device is lost or the site data is cleared, they are gone. Le Space has no copy and cannot restore anything.',
				setup: 'Set up a backup',
				ok: 'Understood',
				short: 'No backup, no second device – Le Space cannot restore anything.'
			},
			refused:
				'The browser said no. Chrome is more likely to agree when Belege is installed as an app or bookmarked. Only a backup or a second device makes the books safe.'
		},
		ownIban: {
			title: 'Is this an own account?',
			what: 'Money comes from these IBANs under your company’s name – usually an own account whose statements do not name its IBAN (Wise, for example). Saved as an own IBAN, every payment to it counts as an own transfer.',
			sends: 'sends as “{name}” ({count}×)',
			explainsOne: 'Explains 1 payment without a receipt to this IBAN.',
			explains: 'Explains {count} payments without a receipt to this IBAN.',
			explainsNone: 'No payment without a receipt to this IBAN yet.',
			open: 'See the payment',
			yes: 'Yes, own account',
			no: 'No, not ours'
		},
		integrationNeeds: 'Integrations need you',
		wrongFees: {
			title: '{count} payments were wrongly taken for a bank fee',
			what: 'A learned bank fee had covered them, though they are a vendor’s invoices. They look for their receipt again; the rule behind them can go.',
			forget: 'Forget these rules ({count})'
		},
		privateOpen: {
			title: 'Paid privately, not yet settled: {count} ({amount})',
			what: 'Private payments from the business account. Pay them back from the private account and link the repayment to the payment.'
		},
		outlaysOpen: {
			title: 'Laid out privately, not yet paid back: {count} ({amount})',
			what: 'The managing director’s outlays. Transfer them back and link the transfer with “Pays outlays back …” on the payment.'
		},
		transferReceipts: {
			title: 'Transfer with receipt: {count} to check',
			what: 'These payments now count as your own transfer and need no receipt, but still have one linked – often from before the transfer was recognised. Unlink it if the receipt doesn’t belong; otherwise confirm it.',
			receipt: 'Linked: {vendor}',
			open: 'Open payment',
			unlink: 'Unlink',
			keep: 'Receipt is correct'
		},
		resume: {
			extract: '{count} receipts were not fully read because the run was interrupted. Continue?',
			suggest:
				'AI suggestions are still missing for {count} questions because the run was interrupted. Continue?',
			go: 'Continue',
			drop: 'Discard',
			noBridge: 'This doesn’t work without a paired bridge – pair it under Integrations.'
		},
		morning: 'Good morning',
		day: 'Good afternoon',
		evening: 'Good evening',
		intro: 'Here is what’s in your books.',
		transactions: 'Payments',
		receipts: 'Receipts',
		partners: 'Partners',
		totals: {
			title: 'Income and expenses {year}',
			what: 'What came in from outside and went out, as booked (gross). Transfers between your own accounts, swaps and trades do not count; refunds are netted against their charge.',
			income: 'Income',
			expenses: 'Expenses',
			bank: 'Bank',
			crypto: 'Crypto',
			total: 'Total',
			balance: 'Balance',
			private: 'Paid privately from the business account',
			privateLine: '{paid} paid · {repaid} paid back',
			loans: 'Loans',
			loansLine: '{received} received · {paid} paid',
			taxes: 'Taxes to the tax office',
			taxesLine: '{paid} paid · {refunded} refunded',
			unpricedOne: '1 crypto booking without a rate is not counted.',
			unpricedMany: '{count} crypto bookings without a rate are not counted.',
			show: 'show',
			none: 'No payments in this year yet.'
		},
		identity: 'Your identity',
		identityHint: 'The DID is your passkey’s public key. It reveals nothing about your data.',
		agentTitle: 'Your receipt agent is waiting for you',
		agentKind: 'Question',
		agentOpenOne: '1 open question',
		agentOpenMany: '{count} open questions',
		agentNone: 'No open questions – everything that can be linked is linked.',
		vat: {
			title: 'VAT {year}',
			what: 'Input VAT from your receipts at 19 % and 7 %, by receipt date; output VAT from the invoice app’s invoices, {basis}; the VAT payable is the difference (negative: a refund). As receipts and invoices say it – a help for the advance return, not the return itself.',
			basisIst: 'when the money comes in (Ist)',
			basisSoll: 'by invoice date (Soll)',
			output: 'Output',
			due: 'Payable',
			outputOpen:
				'Output VAT on invoices not paid yet: {amount} (invoices: {count}) – under Ist due only when the money comes in.',
			outputElsewhere:
				'Output VAT on shares paid in another fiscal year: {amount} (invoices: {count}) – under Ist it counts in the year the money came in.',
			outputMissing:
				'Invoices whose VAT the invoice app did not send: {count} ({amount} gross) – not in the output VAT until the app sends the VAT per rate.',
			outputNone: 'Invoices without VAT: {count} ({amount}).',
			outputForeign:
				'Own invoices in {currencies} with no euro amount known: {count}. They count once a payment in euros is linked – never their amount as euros.',
			outputUndated:
				'Own invoices without an invoice date: {count} ({amount}). Under Soll they count in no month – add the date on the receipt.',
			turnover:
				'Turnover {year} from your invoices: {amount}. Limit in the current year: {limit}; in the previous year at most {previous}.',
			turnoverOver:
				'Turnover {year} from your invoices: {amount} – over the limit of {limit}. From the turnover that exceeds it, the small-business scheme no longer applies; talk to your tax advisor.',
			period: 'Period',
			rate19: '19 %',
			rate7: '7 %',
			sum: 'Input VAT',
			year: 'Year',
			quarter: 'Q{n}',
			unlinked: 'Of this, {amount} from receipts not linked to a payment yet (receipts: {count}).',
			foreign: 'Foreign VAT: {amount} (receipts: {count}) – not German input VAT, not counted.',
			reverse:
				'§13b (reverse charge, a service from abroad): {amount} (receipts: {count}). You owe the VAT on it and deduct it as input VAT at once – zero in the end, but to be declared.',
			noLines:
				'Receipts without a VAT line: {count}. Nothing to deduct, or not extracted – worth a look.',
			other: 'Receipts in another currency, not counted: {count}.',
			undated: 'Receipts without a date, in no period: {count}.',
			smallBusiness:
				'As a small business (Kleinunternehmer, §19 UStG) you deduct no input VAT. Your receipts of this year contain {amount} of VAT.',
			special: {
				title: 'International and special cases',
				intraEu:
					'Intra-EU supplies and services: {amount} net (invoices: {count}) – no German VAT, to be reported in the EC Sales List (ZM).',
				thirdCountry:
					'Third country (export, not taxable in Germany): {amount} net (invoices: {count}).',
				reverseChargeDe:
					'§13b in Germany – the customer owes the VAT: {amount} net (invoices: {count}).',
				exempt: 'Exempt in Germany: {amount} net (invoices: {count}).',
				intraEuAcquisition:
					'Intra-EU acquisitions: {amount} net (receipts: {count}) – you owe the acquisition VAT and deduct it as input VAT at once.',
				zm: 'For the EC Sales List (ZM)',
				vatId: 'Customer’s VAT ID',
				net: 'Net',
				unclear: 'Not sure how to classify: {count} – please have a look:',
				reasons: {
					noCustomerVatId: 'EU invoice without the customer’s VAT ID',
					noCountry: 'no VAT, country unknown',
					noCategory: 'no VAT, reason not given',
					currency: 'another currency, its euros not known yet'
				},
				note: 'As the invoices say it. Which cases are reported how is for you and your tax advisor to settle.'
			},
			outputLater:
				'No invoices from the invoice app yet: output VAT and the VAT payable appear once it is paired and sends invoices with the VAT per rate.'
		},
		agentProgress: '{done} of {total} done',
		agentAnswer: 'Answer questions',
		coverage: 'Payments with receipt',
		coverageText: '{covered} of {count} ({percent} %)',
		matchRun: 'Start matching',
		matchRunning: 'Matching …',
		matchResult: '{sure} linked · {questions} · {classified} without receipt requirement',
		matchWaiting: ' · {count} still waiting',
		matchQuestionsOne: '1 question',
		matchQuestionsMany: '{count} questions',
		matchFailed: 'Matching failed.',
		matchStep: {
			read: 'Reading payments and receipts …',
			score: 'Comparing {receipts} receipts with {transactions} payments …',
			write: 'Writing the matches …',
			done: 'Done.'
		},
		matchHow:
			'Matching compares every receipt with every open payment and awards points for amount, invoice number, vendor, IBAN and date. The app does this itself, on this device – the AI only reads the receipts.',
		verlaufLink: 'View in History',
		technical: [
			'The books are eight OrbitDB document databases (transactions, receipts, partners, accounts, settings, matches, questions, events), each entry sealed with AES-GCM; amounts in whole cents, deletion is soft (deleted).',
			'Keys and database names come via HKDF-SHA-256 from the passkey’s PRF response and are derived afresh at every unlock.'
		]
	},
	// Changed on two devices at the same time (conflicts/).
	conflict: {
		title: 'Changed on two devices at the same time',
		what: {
			transactions: 'This payment was changed on two devices at the same time',
			receipts: 'This receipt was changed on two devices at the same time',
			matches: 'This link was changed on two devices at the same time'
		},
		home: 'Changed on two devices at the same time: {count}',
		intro: 'Neither device knew of the other’s change. Choose which version should count.',
		exported:
			'Already exported: {months}. The exported file stays as it is. If your choice changes a line, the export page shows it.',
		current: 'Counts now',
		other: 'Was replaced',
		owner: 'Own device',
		run: 'Written automatically',
		keep: 'Keep this one',
		both: 'Take both changes',
		changed: 'Another change has come in meanwhile. Please look at the versions again.',
		none: 'nothing set',
		field: {
			booking: 'Account',
			noReceipt: 'Receipt required',
			private: 'Private',
			kind: 'Kind of payment',
			loan: 'Loan',
			rate: 'Rate',
			deleted: 'In the books',
			total: 'Amount',
			setAside: 'Set aside',
			sender: 'Sender',
			travel: 'Trip',
			hospitality: 'Hospitality',
			link: 'Link'
		},
		value: {
			account: 'Account {account}',
			taxKey: 'tax key {key}',
			privateShare: 'private share {percent}%',
			vatPair: 'pair of fee and VAT',
			unconfirmed: 'not confirmed',
			noReceipt: 'no receipt needed',
			private: 'private',
			repaid: 'repayment linked',
			repayment: 'repayment of a private payment',
			kind: {
				vendor: 'Business partner',
				private: 'Private',
				custodian: 'Own money at an exchange'
			},
			income: {
				service: 'Service of ours',
				prize: 'Prize',
				grant: 'Grant',
				donation: 'Donation',
				other: 'Other income'
			},
			loan: 'loan {name}',
			interest: 'interest only',
			interestPart: 'of which interest {amount}',
			rate: 'by hand: {rate} EUR',
			rateFound: 'no rate by hand',
			deleted: 'deleted',
			kept: 'there',
			corrected: 'corrected by hand',
			asRead: 'as read',
			notSetAside: 'not set aside',
			setAside: {
				duplicate: 'duplicate',
				private: 'private',
				'not-needed': 'not needed',
				replaced: 'replaced'
			},
			sender: 'released',
			senderOpen: 'not released',
			trip: 'assigned to a trip',
			paidPrivately: 'paid privately',
			paidByUs: 'paid by the company',
			tip: 'tip {amount}',
			linked: 'confirmed',
			unlinked: 'undone',
			linkedByRun: 'linked by matching'
		}
	},
	matching: {
		reason: {
			'swap-receipt': 'swap receipt',
			instalment: 'instalment',
			'remaining-amount': 'remaining amount',
			'amount-original': 'amount (original currency)',
			'amount-converted': 'amount (converted)',
			amount: 'Amount',
			'invoice-number': 'Invoice number',
			'customer-number': 'Customer number',
			iban: 'IBAN',
			vendor: 'Vendor',
			'vendor-in-purpose': 'Vendor in reference',
			'vendor-learned': 'Vendor (learned)',
			date: 'Date',
			'far-date': 'Date far off',
			'wrong-direction': 'Wrong direction',
			'other-invoice': 'Other invoice in purpose',
			'amount-differs': 'Amount differs',
			manual: 'by hand',
			eigenbeleg: 'Eigenbeleg',
			'amount-value': 'Value fits',
			'crypto-payment': 'Payment per the invoicing app',
			'crypto-hash': 'Tx hash in receipt',
			'crypto-address': 'Address in receipt',
			'crypto-amount': 'Quantity in receipt'
		},
		badge: {
			receipt: 'Receipt',
			'no-receipt': 'No receipt needed',
			'private-mistake': 'Private (misdirected)',
			'private-repayment': 'Private repayment',
			'outlay-repayment': 'Outlays repaid',
			'own-transfer': 'Own transfer',
			'bank-fee': 'Bank statement',
			loan: 'Loan',
			wage: 'Wage',
			'payroll-tax': 'Wage tax',
			'social-security': 'Social security',
			'tax-payment': 'Tax',
			'crypto-reward': 'Exchange earnings',
			'crypto-stake': 'Staking',
			refund: 'Refund',
			'prepaid-topup': 'Prepaid account',
			'crypto-swap': 'Swap',
			'token-burn': 'Burned by the project',
			'token-migration': 'Token migration',
			'crypto-dust': 'Dust',
			'token-spam': 'Fake token',
			'before-takeover': 'Before the take-over',
			takeover: 'Take-over',
			'rule-ignore': 'Ignored',
			'rule-private': 'Private'
		},
		kind: {
			'own-transfer': 'Own transfer (1360) – no receipt needed',
			'bank-fee': 'Bank charge – the bank statement is the receipt',
			loan: 'Loan – the contract is the receipt',
			wage: 'Wage payment – the receipt is the payslip from the payroll',
			'payroll-tax': 'Wage tax to the tax office – the receipt is the wage-tax return',
			'social-security':
				'Social security contributions – the receipt is the contribution statement',
			'tax-payment': 'Tax payment – the receipt is the return or the assessment',
			'crypto-reward': 'Staking or earn income – the exchange’s statement is the receipt',
			'crypto-stake': 'Delegated to staking – no receipt needed, not on 1360',
			refund: 'Charge and refund – no receipt needed',
			'prepaid-topup': 'Top-up of a prepaid account – covered by the usage proofs',
			'crypto-swap': 'Swap via a DEX – the transaction in the block explorer is the receipt',
			'token-burn': 'Burned by the token project – no payment, no receipt',
			'token-migration':
				'Token migration – both transactions in the block explorer are the receipt',
			'crypto-dust': 'Dust under one cent – no receipt needed',
			'token-spam': 'Fake token (address poisoning) – nothing moved, no receipt needed',
			'token-spam-marked': 'Marked by you as a fake token – no receipt needed',
			'before-takeover': 'Before the account was taken over – not in the books',
			takeover:
				'Take-over of the holdings – the contract and the hand-over record are its documents',
			'rule-ignore': 'Ignored per own instruction: {reason}',
			'rule-private': 'Private per own instruction: {reason}',
			'no-receipt': 'No receipt needed: {reason}'
		},
		state: { auto: 'automatic', confirmed: 'confirmed' },
		score: '{score} points',
		waiting: 'still waiting ({days} days)',
		waitingOne: 'still waiting (1 day)'
	},
	explain: {
		reason: {
			'swap-receipt': 'the swap’s receipt – for both sides',
			instalment: 'an instalment: less than what is open',
			'remaining-amount': 'amount equals what is still open',
			amount: 'Amount matches',
			amountValue: 'Amount matches ({amount})',
			amountOriginal: "Amount matches – in the receipt's currency, as the bank says",
			amountOriginalValue: 'Amount matches ({amount} as the bank says)',
			amountConverted: "Amount converted at the booking day's rate",
			ecb: 'ECB',
			amountConvertedValue:
				'Amount converted: {eur} is {amount} at the {source} rate of {day} (1 {currency} = {rate} EUR), {diff} % off {invoice}',
			invoice: 'Invoice number in the payment reference',
			invoiceValue: 'Invoice number {number} in the payment reference',
			customer: 'Customer number in the payment reference',
			customerValue: 'Customer number {number} in the payment reference',
			vendor: 'Vendor matches',
			vendorValue: 'Vendor {vendor}',
			vendorLearned: 'Vendor matches – you have linked it this way before',
			vendorLearnedValue: 'Vendor {vendor} – you have linked “{counterparty}” to it before',
			vendorInPurpose: 'Vendor in the payment reference',
			vendorInPurposeValue: 'Vendor {vendor} in the payment reference',
			iban: 'The vendor’s IBAN is the contra account',
			date: 'Date matches',
			'far-date': 'Date is far off',
			'wrong-direction': 'Direction does not match (incoming instead of outgoing or vice versa)',
			'other-invoice': 'the purpose names another invoice',
			otherInvoiceValue: 'the purpose names invoice {named}, not {number}',
			'amount-differs': 'amount differs from the invoice',
			amountDiffersValue: 'amount differs: {paid} paid, invoice for {invoice}',
			'amount-value': 'the value on arrival fits the invoice',
			amountValueNear: 'worth {worth} on arrival, {invoice} of the invoice paid with it',
			'crypto-payment':
				'the invoice was paid on its payment page in exactly this transaction, the invoicing app says',
			'crypto-hash': 'the transaction hash is on the receipt',
			'crypto-address': 'the counterparty address is on the receipt',
			'crypto-amount': 'the quantity with asset is on the receipt'
		},
		how: {
			auto: 'linked automatically',
			confirmed: 'confirmed by you',
			manual: 'linked by you'
		},
		points: '{score} points',
		thresholds:
			'The app links automatically from {sure} points, and only if no other receipt and no other payment comes closer than {lead} points. Otherwise it asks.',
		field: {
			counterparty: 'Counterparty',
			purpose: 'Payment reference',
			any: 'Counterparty or reference'
		},
		rule: {
			noReceipt: 'Decided by you: No receipt needed – {reason}',
			noReason: 'no reason given',
			ownCompany: 'Own transfer: the counterparty is your company “{company}”',
			ownOneSided:
				'Own transfer, confirmed by you: “{sign}” says transfer, the other account is not in the books. No receipt needed (account 1360); 1360 stays open by this amount until the counter-booking arrives.',
			ownOneSidedCompany:
				'Own transfer, confirmed by you: the counterparty is your company “{company}”, the other account is not in the books. No receipt needed (account 1360); 1360 stays open by this amount until the counter-booking arrives.',
			ownPaymentContract:
				'Paid into your own balance in the payment contract “{name}” ({address}): the money stays yours and can be taken out again until services are settled from it – an own transfer, no receipt needed (account {account}). What the contract pays providers out of it is not in the wallet and needs a document of its own.',
			ownCustodian:
				'Own money at “{name}”: you noted the address {address} as an own account at an exchange or custodian that Belege does not read. No receipt needed (account 1360). The other side is not in the books, so 1360 stays open by this amount.',
			addressPrivate:
				'Private: you noted the address {address} as a private address (“{name}”). No receipt needed.',
			ownCard: 'Own transfer: settles your credit card {account}',
			ownCardSettlement:
				'Own transfer: the credit card settled from the bank account – the debit there is its receipt',
			ownIban: 'Own transfer: the contra account is your account {account}',
			ownIbanFound: '– the counter-booking there on {date} is linked.',
			ownIbanMissing:
				'– there is no counter-booking with this amount there in the days around it. Is this account’s bank statement fully imported?',
			ownCounter:
				'Own transfer: the counter-booking is on {account} on {date} – same amount in the other direction, and “{sign}” says transfer. No receipt needed (account 1360).',
			otherAccount: 'your other account',
			ownMirrored:
				'Own transfer: the contra account ends like your account {account}, and the counter-booking is there',
			bankFee: 'Bank charge: booking type “{type}” – the bank statement is the receipt',
			bankFeeCode:
				'Bank charge: the bank’s booking code “{code}” (fees) – the bank statement is the receipt',
			bankFeeWords:
				'Bank charge: “{word}” in the payment reference, and no counterparty other than the bank – the bank statement is the receipt',
			bankFeeLearned:
				'Bank charge: you have classified a booking with this payment reference this way before – the bank statement is the receipt',
			loan: 'Loan: the payment reference names a loan (“Darlehen”, “Kredit”, “Tilgung”) – the contract is the receipt',
			loanInterest:
				'Interest paid to {name}: the payment reference names interest – it pays off no loan',
			loanInterestMarked: 'Interest paid to {name}: marked by you – it pays off no loan',
			loanLender:
				'Loan: {name} is set up as a lender, and the payment reference names a loan or a repayment – the contract is the receipt',
			loanMarked: 'Loan from {name}: marked by you – the contract is the receipt',
			wageEmployee:
				'Wage to {employee} (on your employees list){period}: the receipt is the payslip from the payroll, not this payment.',
			wageWords:
				'“Lohn”, “Gehalt” or “Minijob” in the payment reference{period}: the receipt is the payslip from the payroll, not this payment.',
			payrollTax:
				'Wage tax to the tax office{period}: the receipt is the wage-tax return from the payroll.',
			social: 'Contributions to {counterparty}{period}: the receipt is the contribution statement.',
			tax: '{tax} to {office}{period}: the receipt is the advance return or the tax assessment.',
			taxName: {
				vat: 'VAT',
				corporate: 'Corporate tax',
				trade: 'Trade tax',
				other: 'Tax'
			},
			taxOffice: 'the tax office',
			taxNumber: 'the tax office (tax number in the payment reference)',
			period: ' for {period}',
			exchangeFee:
				'Exchange fee: Kraken charged it for this booking – the exchange’s statement is the receipt',
			networkFee: 'Blockchain network fee: the transaction in the block explorer is the receipt',
			storageSwap:
				'Storage deposit for a swap: a token’s contract registered the account before the swap could hold the token there. A cost of the swap like its gas, paid to the contract, without an invoice. The transaction in the block explorer is the receipt. No receipt needed.',
			storageTransfer:
				'Storage deposit for a transfer: the token’s contract registered the receiving account so that the transfer could go there. A cost of the transfer like its gas, without an invoice. The transaction in the block explorer is the receipt. No receipt needed.',
			storageReceipt:
				'Storage deposit for a receipt: the token’s contract registered this wallet so that it could receive the token for the first time. A cost of the receipt, without an invoice. The transaction in the block explorer is the receipt. No receipt needed.',
			storageAlone:
				'Storage deposit: NEAR a contract on the blockchain keeps for an account’s storage – no payment for a service and without an invoice, like a network fee. The transaction in the block explorer is the receipt. No receipt needed.',
			ownAddress:
				'Own transfer: the counterparty address {address} is your wallet {account}. No receipt needed (account 1360).',
			ownIbc:
				'Own transfer via IBC: the recipient {address} on the other chain is your wallet {account}. No receipt needed (account 1360).',
			ownManual:
				'Own transfer, linked by you: the counter-booking is on {account} on {date}. No receipt needed (account 1360).',
			ownBridge:
				'Own transfer via a bridge: the counter-booking is on {account} on {date} – the same cryptocurrency, the same quantity minus the bridge fee (at most 3 %), within 8 days. No receipt needed (account 1360).',
			alephPurchase:
				'Purchase of {credits} Aleph credits for the Aleph account {address}: Aleph names this transaction as the payment. Aleph issues no invoice; the account’s usage statement for the month (Integrations → Aleph) is the document – no receipt of its own needed.',
			prepaidTopup:
				'Top-up of the prepaid balance at {vendor}: covered by its usage proofs in the vendor account – no receipt of its own needed.',
			refunded:
				'Fully refunded: the refund is on {account} on {date} ({how}). Charge and refund cancel out – no receipt needed.',
			refundOf:
				'Refund of the charge on {account} from {date} ({how}). The refund needs no receipt of its own; for a partial refund the charge still needs its receipt.',
			refundAuto: 'same counterparty, “Erstattung” (refund) in the text',
			refundManual: 'linked by you',
			swap: 'Swap via a decentralised exchange (DEX): the wallet gave one asset and got another, in one transaction. The transaction in the block explorer is the receipt. For tax purposes a disposal and an acquisition at the day’s value – clarify that with your tax advisor.',
			swapCross:
				'Swap via another chain (Skip Go, Osmosis): the result arrived on {account} on {date}. Both transactions in the block explorer are the receipt. For tax purposes a disposal and an acquisition at the day’s value – clarify that with your tax advisor.',
			swapCrossArrival:
				'Arrival of a swap via another chain (Skip Go, Osmosis): sent on {date} from {account}. Both transactions in the block explorer are the receipt.',
			swapCrossMissing:
				'Swap via another chain (Skip Go, Osmosis) to {address} – the same address as this wallet, but not set up as an own wallet. Add it under Integrations → Own wallets, then Belege will find the arrival.',
			swapCrossNone:
				'Swap via another chain (Skip Go, Osmosis) to your wallet {address} – the arrival is not booked there yet. Sync the wallet, or link it by hand as a swap.',
			swapCrossSearched:
				'Swap via another chain (Skip Go, Osmosis) to your wallet {address} – Belege looked for the arrival on the chain on {date} and did not find it in the minutes after the sending. Check in the block explorer whether the swap was returned or arrived later, and link it by hand as a swap. You can search again on the wallet’s card.',
			swapCrossMany:
				'Swap via another chain (Skip Go, Osmosis) to your wallet {address} – {count} arrivals match. Link the right one by hand as a swap.',
			swapManual: 'Linked by you as a swap with {account} on {date}.',
			tokenBurn:
				'Burned by the project: this wallet did not send the transaction, the token project did (a rebase or a migration) – no payment to anyone, no receipt. If there was a new token for it, link it as a migration.',
			tokenMigration:
				'Token migration: linked with {account} on {date}. The new token takes over the value (the acquisition cost) of the burned one – no disposal. The assessment is up to your tax advisor.',
			staking:
				'Staking: the tokens are delegated and remain yours. No receipt needed. Not on 1360 – their return after unbonding is not a transaction, so a transfer would never balance; clarify the account with your tax advisor.',
			dust: 'Dust: worth less than a cent, received without you doing anything. No receipt needed. Often a test or advertising – or the start of address poisoning: never use the sender address as a recipient.',
			beforeTakeover:
				'Before the take-over: this movement lies before the moment the account was handed over to the company. It does not belong in the company’s books – not in holdings, statements or the export – and needs neither a receipt nor an account. What was held then is in the take-over’s booking.',
			takeover:
				'Take-over: what the account held when it was handed over to the company, as one inflow at the value of that moment – the company’s acquisition cost. The contract and the hand-over record are its documents; attach them to this booking.',
			tokenSpamMarked:
				'Fake token: you marked this token as fake, by its contract. No rate, no receipt, not in the holdings or the export. Its bookings stay stored.',
			tokenSpam:
				'Fake token: a token without any rate that this wallet did not move, or whose name imitates a real one. A token contract can report a transfer from any address without its key – nothing moved. No receipt needed. It is meant to put an address into your history: never send to it.',
			dustLookalike:
				'Dust from an address that looks like {known} but is a different one – very likely address poisoning. No receipt needed.',
			cryptoReward:
				'Staking or Earn income from the exchange – the exchange’s statement is the receipt. Clarify with your tax advisor which account it belongs to.',
			ignore: 'Own instruction: {field} contains “{contains}” → ignored ({reason})',
			private: 'Own instruction: {field} contains “{contains}” → private ({reason})'
		},
		why: 'Why this match?',
		whyNone: 'Why is no receipt needed?',
		question: 'Open question: these receipts are candidates',
		noCandidates: 'No receipt reaches enough points to be suggested.',
		waiting: 'No receipt yet – matching waits another {days} days, then it asks.',
		waitingOne: 'No receipt yet – matching waits another day, then it asks.',
		notAi: 'The app does the matching itself by points, not the AI.',
		technical: [
			'The points come from app/src/lib/matching/score.js: amount 40, invoice number in the reference or in the end-to-end ID 50, customer number 20, IBAN 15, vendor 20 (in the reference 10), date within the window invoice date −5 to due date +10 days 10; more than 60 days off −30, wrong direction −40.',
			'Points and reasons are stored in the sealed matching record (matches), as the matching assigned them at the time.'
		]
	},
	statistik: {
		title: 'Storage and AI',
		back: 'Back',
		intro:
			'What your books take up in this browser and what the AI has used. None of it leaves the browser.',
		storage: 'Storage in this browser',
		ofQuota: 'of {quota} available',
		files: 'Receipt files (encrypted)',
		fileCount: '{count} files',
		database: 'The books (database) and other',
		storageUnknown: 'This browser does not report the storage used.',
		persisted: 'The browser keeps the data permanently.',
		notPersisted: 'The browser may delete the data when space runs low.',
		persist: 'Request persistent storage',
		persistYes: 'Granted: the browser will no longer delete the books on its own.',
		persistNo:
			'Not granted. Some browsers only grant it once the page is installed as an app or used often.',
		records: 'Entries',
		collection: {
			transactions: 'Payments',
			receipts: 'Receipts',
			matches: 'Matches',
			questions: 'Questions',
			events: 'History',
			partners: 'Partners',
			accounts: 'Accounts'
		},
		ai: 'AI usage',
		today: 'Today',
		week: 'Last 7 days',
		month: 'This month',
		cost: 'Cost (approx.)',
		tokens: 'Tokens',
		kind: {
			extract: 'Extraction',
			'match-assist': 'AI suggestion',
			'transfer-assist': 'AI counter-booking',
			'vendor-assist': 'AI vendor account',
			'travel-assist': 'AI trip check',
			'booking-assist': 'AI account',
			'mail-assist': 'Mailbox search'
		},
		perReceipt: 'About {tokens} tokens per extracted receipt this month.',
		perReceiptNone: 'No receipt has been extracted this month yet.',
		pricesFrom: 'Prices from {date} in {currency}, at the vendor’s peak and off-peak times.',
		estimated: ' Older entries without individual calls are estimated.',
		unpriced: ' Without a price and not counted: {models}.',
		holidays:
			' The app does not know Chinese public holidays (off-peak); on those days the estimate is too high.',
		editPrices: 'Change prices',
		toVerlauf: 'View in History',
		workers: 'Concurrent AI requests per run',
		workersHint:
			'Applies to “Extract all new” and “AI suggestions for all open questions”. If the vendor limits requests, the run waits and then continues. Choose fewer if it pauses often.',
		pricesHint:
			'Per 1 million tokens in {currency}, at peak time; the app works out the off-peak price from it.',
		priceInput: 'Input',
		priceCached: 'Cached input',
		priceOutput: 'Output',
		savePrices: 'Save prices',
		resetPrices: 'Reset to the vendor’s prices',
		home: 'Storage and AI',
		homeLine: '{storage} used · AI this month {cost}'
	},
	rueckfragen: {
		ai: {
			button: 'AI suggestions for all open questions ({count})',
			what: 'For {count} payments without a receipt, the bridge asks your language model which receipt fits – one request per payment with the redacted booking and up to 25 nearest receipts.',
			whatLocal:
				'For {count} payments without a receipt, the bridge asks your language model on this computer which receipt fits – one request per payment with the booking and up to 25 nearest receipts, unredacted, as nothing leaves the computer.',
			whatEnclave:
				'For {count} payments without a receipt, the bridge asks your language model in the attested enclave which receipt fits – one request per payment with the booking and up to 25 nearest receipts, unredacted – only the verified enclave can read it.',
			tokens: 'Based on your last AI suggestions, about {tokens} tokens.',
			tokensUnknown: 'History shows how many tokens this takes after the first run.',
			only: 'These are only suggestions: nothing is linked until you accept one.',
			start: 'Get suggestions',
			no: 'Cancel',
			progress: 'AI suggestions … {done}/{count}',
			cancel: 'Cancel',
			cancelling: 'Stopping after this question …',
			failed: 'The AI did not answer for {count} questions – a new run will ask it again.',
			pick: 'AI suggestion ({confidence}): {reason}',
			nonePick: 'AI suggestion: none of the receipts fits.',
			take: 'Accept',
			dismiss: 'Discard',
			takeSure: 'Accept all confident suggestions ({count})',
			transferFirst: 'First check whether it is an own transfer',
			transferFirstWhat:
				'For {count} of these payments there is a counter-booking with a similar amount on another own account: for these the bridge first asks whether one of them is the other side – one extra request each. If the model finds one, no receipt is searched for.',
			transferPick: 'AI suggestion ({confidence}): own transfer – {reason}',
			transferTake: 'Link as counter-booking'
		},
		title: 'Questions',
		intro:
			'Where matching is not sure, it asks you. Your answer stands: a later matching run does not overwrite it.',
		back: 'Back to Home',
		empty: 'No open questions.',
		emptyNew:
			'Nothing to ask yet: once payments and receipts are in, the cases Belege cannot link by itself show here.',
		answered: 'Done ({count})',
		kind: {
			'unsure-match': 'Which payment belongs to this receipt?',
			'missing-receipt': 'This payment is missing a receipt',
			'transfer-candidates': 'Own transfer: which booking is the counter-booking?',
			'transfer-unpaired': 'Own transfer suspected – other account not imported',
			'missing-income': 'This incoming payment is missing its outgoing invoice',
			'unknown-sender': 'Sender not verified'
		},
		unknownSender:
			'This email failed the sender check (DKIM/SPF). Approve it first, then it will be extracted and matched.',
		candidates: 'Suggestions',
		transferCandidates:
			'Your other accounts have several bookings of exactly this amount in the opposite direction, in the days around it – and nothing says which is the counter-booking. Belege does not guess: pick the right one.',
		transferCandidatesList: 'Possible counter-bookings',
		transferChoose: 'This is the counter-booking',
		transferNone: 'None of these',
		transferUnpaired:
			'“{sign}” says this is a transfer between your own accounts, but no account in the books has the counter-booking. Is the other account’s statement not imported yet? Until you confirm it or the counter-booking arrives, the payment counts as open.',
		transferUnpairedCompany:
			'The counterparty is your company “{company}” – that speaks for a transfer between your own accounts, but no account in the books has the counter-booking. Is the other account’s statement not imported yet? Until you confirm it or the counter-booking arrives, the payment counts as open.',
		transferYes: 'Yes, own transfer',
		transferNo: 'Not a transfer',
		receiptCandidates: 'Matching receipts',
		noCandidates: 'No matching receipt found.',
		choose: 'This is it',
		none: 'None of these',
		noReceipt: 'No receipt needed',
		reason: 'Reason',
		reasonPlaceholder: 'e.g. business meal, receipt lost',
		ignore: 'Ignore',
		confirmSender: 'Sender checked – approve',
		openTx: 'Open payment',
		answer: {
			candidate: 'linked',
			none: 'none of these',
			'no-receipt': 'no receipt needed',
			ignore: 'ignored',
			'confirm-sender': 'approved',
			'own-transfer': 'confirmed as own transfer',
			'not-transfer': 'not a transfer',
			auto: 'resolved itself'
		}
	},
	ai: {
		mark: 'AI',
		// The info icon beside an AI button (AiCostHint.svelte, #566): an estimate only.
		cost: {
			label: 'Estimated tokens and cost',
			title: {
				call: 'Estimate for one call',
				receipt: 'Estimate per receipt',
				booking: 'Estimate per booking'
			},
			tokens: '≈ {prompt} tokens in, {completion} out',
			priced: '≈ {cost} with {model}',
			included: 'Included in the plan (Le Space)',
			local: 'Free: the model runs on the bridge’s computer.',
			unknown: 'Cost unknown: no price is known for this model.',
			measured: 'Average of the last {count} calls in History.',
			measuredOne: 'From the last call in History.',
			fallback: 'Nothing measured yet: a rough assumption.',
			note: 'An estimate only; nothing is billed by it.'
		},
		extract:
			'With AI: the bridge sends the receipt’s text – redacted, never the file – to the language model you have set, and gets back vendor, amount, date and numbers.',
		extractLocal:
			'With AI: the bridge gives the receipt’s text – never the file – to your language model on this computer and gets back vendor, amount, date and numbers. Unredacted, as nothing leaves the computer.',
		extractEnclave:
			'With AI: the bridge gives the receipt’s text – never the file – to your language model in the attested enclave and gets back vendor, amount, date and numbers. Unredacted – only the verified enclave can read it.',
		upload:
			'With AI: after the upload the bridge extracts the receipt with your language model (text only, redacted). Linking happens without AI.',
		uploadLocal:
			'With AI: after the upload the bridge extracts the receipt with your language model on this computer (text only, unredacted – it does not leave the computer). Linking happens without AI.',
		uploadEnclave:
			'With AI: after the upload the bridge extracts the receipt with your language model in the attested enclave (text only, unredacted – only the verified enclave can read it). Linking happens without AI.',
		import:
			'With AI: after the import the bridge extracts the email or its attachment with your language model (text only, redacted). Linking happens without AI.',
		importLocal:
			'With AI: after the import the bridge extracts the email or its attachment with your language model on this computer (text only, unredacted – it does not leave the computer). Linking happens without AI.',
		importEnclave:
			'With AI: after the import the bridge extracts the email or its attachment with your language model in the attested enclave (text only, unredacted – only the verified enclave can read it). Linking happens without AI.',
		portal:
			'With AI: the bridge extracts the fetched invoices with your language model (text only, redacted). Signing in and fetching work without AI.',
		portalLocal:
			'With AI: the bridge extracts the fetched invoices with your language model on this computer (text only, unredacted – it does not leave the computer). Signing in and fetching work without AI.',
		portalEnclave:
			'With AI: the bridge extracts the fetched invoices with your language model in the attested enclave (text only, unredacted – only the verified enclave can read it). Signing in and fetching work without AI.'
	},
	settings: {
		title: 'Settings',
		intro: 'What matching and the export need to know about you and your bookkeeping.',
		back: 'All settings',
		unknown: 'There is no such part of the settings.',
		tile: {
			companySet: '{count} company names entered',
			companyMissing: 'Company name missing',
			rules: '{count} rules',
			learned: '{count} learned vendors',
			noAccounts: 'No accounts in the books yet',
			ledgerMissing: '{count} of {total} accounts without a ledger account',
			ledgerDone: 'All {total} accounts have a ledger account',
			chart: '{count} accounts read in',
			chartNone: 'None read in – the SKR 03 list applies',
			about: {
				setup: 'Ready step by step',
				travellers: 'Who travels, and on which account',
				keys: 'Passkeys, recovery words, new keys',
				storage: 'What the books take up, and resetting',
				privacy: 'Where your data is and what leaves this computer',
				verlauf:
					'What the app did on its own – fetching, extraction, matching – and what you decided'
			}
		},
		nav: {
			storage: 'Storage & reset',
			setup: 'Setup',
			company: 'Company & own accounts',
			matching: 'Matching & rules',
			learned: 'Learned',
			books: 'Bookkeeping (DATEV)',
			chart: 'Chart of accounts',
			travellers: 'Travellers',
			keys: 'Keys',
			privacy: 'Privacy & technical',
			verlauf: 'History'
		},
		verlaufGroups: 'Straight to',
		keys: {
			title: 'Keys',
			words: {
				title: 'Recovery words',
				what: '24 words on paper that open the books when every passkey is gone – on an empty device, without a passkey: a new one is made there with them. Belege makes them at random; they are stored nowhere, only a slot in the vault that opens with them.',
				none: 'No recovery words yet. Write them down and keep the paper safe, apart from your devices.',
				has: 'Recovery words made on {date}.',
				start: 'Make words',
				new: 'Make new words',
				writeDown: 'Write these 24 words on paper, in this order. They are shown only now.',
				paper: 'No photo, no notes app, no clipboard: whoever has the words opens the books.',
				// Draft (#1053): noRestore and written for the lawyer's review before they are final.
				noRestore:
					'Le Space knows neither your passkey nor these words and cannot restore them. If every passkey and the words are lost, the books and the backups can never be read again. Keeping the words safe is up to you alone; Le Space UG takes no liability for their loss.',
				written: 'I have written down the words and know that nobody can restore them.',
				next: 'Next',
				askBack: 'To check: which words are at these places?',
				confirm: 'Confirm the words',
				saving: 'Saving …',
				back: 'Show the words again',
				wrongBack: 'Not right at place {positions}. Look at your paper again.',
				added: 'The recovery words open the books now. Older words open nothing any more.',
				remove: 'Remove the words',
				removeSure: 'Afterwards the words no longer open the books.',
				removeYes: 'Yes, remove',
				removed: 'The recovery words are removed.',
				publish:
					'Keep the vault on Aleph, so an empty device finds it with the words alone (sealed, without names).',
				equivalent:
					'The words weigh as much as all passkeys together. Whoever saw them knows the root of the keys – as with a passkey, removing helps only for what comes after. Renewing the vault (a passkey in other hands) drops the words: make new ones then.',
				offerTitle: 'Secure your books:',
				offer: 'Make recovery words – 24 words on paper, in case your passkey is lost.',
				offerGo: 'Make them now',
				offerLater: 'Later'
			},
			intro:
				'Which passkeys open your books. Each has a slot of its own in the books’ vault; every slot opens the same books and every backup.',
			// Draft (#1053): for the lawyer's review before it is final.
			singleNoRestore:
				'Le Space does not know your passkey and cannot restore it. Keeping it and the recovery words safe is up to you alone; Le Space UG takes no liability for their loss.',
			singleHeading: 'Only one key:',
			single:
				'One passkey opens these books. If it is lost, the books and the backups can no longer be read. Add a second one, such as a security key you keep somewhere safe.',
			unnamed: 'Passkey',
			since: 'since {date}',
			mine: 'this passkey',
			remove: 'Remove',
			removeHow:
				'Remove: this passkey no longer opens the books. With renewal: the vault also gets a new key – for a passkey that may be in other hands. For that, every passkey that stays answers once, this one too.',
			removePlain: 'Remove',
			removeRenew: 'Remove and renew the vault',
			removed: 'Removed. This passkey no longer opens the books.',
			renewed: 'Removed, and the vault is renewed.',
			removeLimit:
				'What removing cannot do: a passkey that has opened the books knows the root of their keys, and older backups still carry its slot.',
			rekey: {
				title: 'New keys for the books',
				intro:
					'After a member was taken out, or when a passkey may be in other hands: the books get a new root and move into new databases, in this browser. What goes into the books after that cannot be read by anyone who holds only the old keys.',
				stay: 'These passkeys stay – each answers once:',
				button: 'New keys …',
				confirmTitle: 'What to do after',
				words: 'The recovery words no longer apply: write down new ones.',
				members: 'Members join again with a new join code.',
				bridge:
					'The bridge is paired again, and the Aleph account lets this browser’s new backup key in; take the old one back there.',
				others:
					'Other devices switch by themselves when their passkey is ticked above. A passkey that is not opens only the old books.',
				backups:
					'Back up again right after. Older backups still restore: they add what the new books do not have, and overwrite nothing.',
				time: 'With many receipts this takes a few minutes. Then the page reloads, and you unlock once.',
				yes: 'Make new keys',
				no: 'Cancel',
				thisOne: 'This browser’s passkey has to stay.',
				taking: 'The books are moving under the new keys …',
				done: 'The books have new keys. Write down new recovery words, let members join again and pair the bridge again.',
				left: 'These books got new keys, and this passkey is not among them. What you see here is the old state; nothing new comes in.',
				afterRemoval:
					'Member taken out. So that they cannot read later entries either: Settings → Keys → New keys for the books.'
			},
			addLabel: 'Add another passkey',
			addPlaceholder: 'e.g. security key in the safe',
			add: 'Add passkey',
			adding: 'Adding …',
			addHint:
				'Two prompts: the new passkey, then its answer. This browser goes on opening the books with its own passkey.',
			added: 'Added. The new passkey opens the same books.',
			publish:
				'Keep the vault on Aleph, sealed, so an empty device finds it with any of these passkeys',
			publishPaused: 'The network is paused: the vault is not kept on Aleph.',
			notPublished:
				'The vault is only in this browser and on your own devices. An empty device finds it – and with it the backups – with a passkey only once it is kept on Aleph; otherwise you enter the paying account’s address there.',
			publishNow: 'Keep it there now',
			published: 'Kept on Aleph.',
			lost: 'Aleph already held a vault of these books that another device made. This browser uses it now. Only this browser’s vault had: {names}. They still open the books in this browser; add them again here so they do everywhere.',
			publishedLacks:
				'Aleph holds a vault of these books that another device made, and this passkey is not in it. So that it is not overwritten, nothing is kept there from here. Unlock with a passkey that is in that vault, or add this one there.',
			paused: 'The network is paused.',
			other: {
				title: 'Other books of this passkey',
				intro:
					'A passkey that already has books on another device makes books of its own here when Belege was opened without “Restore”. This card then shows the vault of those new books, not the one you know. If the other vault is kept on Aleph, this passkey finds it there.',
				ask: 'Ask Aleph',
				asking: 'Asking Aleph …',
				none: 'Aleph knows no other books this passkey opens.',
				foundHeading: 'This passkey opens other books too:',
				found: 'their vault is kept on Aleph, with passkeys: {passkeys}.',
				foundSince: 'It has existed since {date}.',
				foundWords: 'It has recovery words.',
				openNote:
					'If those are the books you meant: open them here. The books open now stay in this browser, set aside; from then on this passkey opens the other ones. The page reloads, and the passkey answers once.',
				open: 'Open those books',
				opening: 'Reloading …',
				banner: 'This passkey opens other books too: their vault is kept on Aleph.',
				bannerGo: 'Show',
				later: 'Later',
				close: 'Close',
				opened:
					'These are now the books your passkey has on Aleph. What they hold comes back from a backup (Integrations → Aleph → Restore) or from one of your devices.',
				notOpened:
					'The other books could not be opened: Aleph did not answer, or named no vault this passkey opens. These are the books from before.'
			},
			technical: [
				'The vault holds the root R every key is derived from with HKDF (the PRF output of the passkey that made the books), sealed under a random vault key (AES-256-GCM). Each slot is the vault key sealed under a key from its passkey’s PRF output (belege/vault-slot/v1), bound to the vault and the passkey.',
				'On Aleph, as aggregate belege-vault: at an address from each passkey’s PRF output, the vault record; at an address from the root, the current record and the paying account, sealed. No names of passkeys, no wallet.'
			]
		}
	},
	travellers: {
		title: 'Travellers',
		intro:
			'Who travels for the company: the owner or managing shareholder, and employees. Each person gets their own monthly statement.',
		none: 'No one yet. The owner is added with the first trip.',
		unnamed: 'unnamed',
		role: { owner: 'Owner/managing director', employee: 'Employee' },
		roleLabel: 'Role',
		name: 'Name',
		account: 'Clearing account',
		accountHint:
			'Required: the statement is booked on this account (a personal account, say). Without it nothing is booked.',
		accountHintOwner: 'Empty: the clearing account of the legal form, from “Bookkeeping”.',
		accountShown: 'Account {account}',
		iban: 'IBAN, last 4 digits',
		ibanHint: 'Recognises the transfer that pays it back.',
		noAccount: 'Clearing account missing',
		edit: 'Edit',
		remove: 'Remove',
		add: 'Add a person',
		save: 'Save',
		cancel: 'Cancel',
		inUse: 'This person has trips or statements, and stays.',
		ownerExists: 'There is an owner already.',
		adviser:
			'Which clearing account is right for employees is for the tax adviser. Belege pays back the statutory allowances only; nothing above them.'
	},
	anweisungen: {
		title: 'Company, matching and bookkeeping',
		intro:
			'What matching needs to know about you: your company name, your own accounts and payments that need no receipt.',
		companyNames: 'Company name(s)',
		holderOffer:
			'Reported by your banks: “{name}” holds {accounts}. Adopt it as a company name? Matching then knows payments between your accounts by this name, without your typing it.',
		holderTake: 'Adopt as company name',
		holderRefuse: 'Not my company',
		companyHint:
			'One name per line, e.g. “le space UG”. Payments to or from this name count as an own transfer (account 1360) once their counter-booking is on another of your accounts; without one you are asked once (“Own transfer suspected”). Invoices from it are your outgoing invoices.',
		issuerLogo: {
			label: 'Company logo on your own receipts',
			hint: 'PNG or JPEG, at most 512 kB. Printed large at the top right, as in a letterhead, on every Eigenbeleg and usage statement Belege makes for these books; receipts made before stay as they are. Stored encrypted and synced with your devices like the other settings.',
			choose: 'Choose a logo',
			replace: 'Choose another logo',
			remove: 'Remove the logo',
			on: 'Show it on the receipts',
			alt: 'Your logo as it is printed on the receipts',
			size: '{width} × {height} pixels',
			saved: 'Logo saved.',
			removed: 'Logo removed.',
			tooLarge: 'the file has {kb} kB',
			bad: 'This picture cannot be a logo ({error}). Allowed are PNG and JPEG up to 512 kB and 2048 pixels a side, at most six times as wide as high and twice as high as wide.'
		},
		ownNames: 'Own names (owners, shareholders)',
		ownNamesHint:
			'One name per line, e.g. “Erika Mustermann”. When one of them is the counterparty, “Find receipt” does not search the mailbox for it, but for a word from the payment reference.',
		employees: 'Employees (wages, mini-jobs)',
		employeesHint:
			'One name per line. A payment to one of them is a wage: its receipt is the payslip from the payroll, not a receipt in the mailbox.',
		ownIbans: 'Own IBANs',
		ownIbansHint:
			'One IBAN per line. Payments to these accounts count as an own transfer. Matching already knows the accounts from the books: {list}.',
		ownIbansNone: 'none yet',
		rules: 'Rules',
		noRules: 'No rules yet.',
		field: 'Where',
		fieldCounterparty: 'Counterparty contains',
		fieldPurpose: 'Payment reference contains',
		fieldAny: 'Counterparty or reference contains',
		contains: 'Text',
		action: 'Then',
		actionIgnore: 'ignore (no receipt needed)',
		actionPrivate: 'mark as private',
		reason: 'Reason',
		reasonPlaceholder: 'e.g. tax assessment on file',
		add: 'Add rule',
		remove: 'Remove',
		learnedFees: 'Learned bank fees',
		learnedFeesHint:
			'Bookings you classified as a bank fee: account and payment reference without numbers. The next identical booking needs no receipt.',
		noLearnedFees: 'None yet.',
		learned: 'Learned vendors',
		learnedHint:
			'When you link a receipt to a payment or confirm a matching, matching remembers that this counterparty on the bank statement belongs to this vendor – and where its receipts come from by email. Next time this counts 40 points and helps the mailbox search.',
		learnedMail: 'Receipts from {domains}',
		noLearned: 'Nothing learned yet.',
		learnedCol: {
			vendor: 'Vendor',
			aliases: 'Counterparty on the statement',
			more: 'Account, receipts from'
		},
		forget: 'Forget',
		grace: 'Ask about a missing receipt after',
		graceUnit: 'days',
		graceHint:
			'A receipt often arrives a few days after the debit. Until then the payment counts as without a receipt, but matching does not ask yet. 0 = ask immediately.',
		chart: {
			title: 'Chart of accounts',
			tookLedgers: 'Ledger accounts taken from the chart: {count} – please check.',
			toLedgers: 'See the ledger accounts',
			hint: 'Import your bookkeeping’s chart of accounts: then “Account” on each payment suggests your accounts with your names instead of the general SKR 03 list.',
			infoTitle:
				'A file from your bookkeeping: DATEV “Kontenbeschriftungen” (account labels, in the bookkeeping usually under “Export DATEV”) or a CSV with account number and name. It stays encrypted in your books in this browser.',
			formats: {
				label: 'Which files work?',
				title: 'What Belege reads',
				items: [
					'DATEV “Kontenbeschriftungen” (account labels; the file starts with “EXTF”) – from any program with a DATEV export.',
					'A CSV or text file with an account number column (4–8 digits) and a name column; other columns are skipped.',
					'Headings such as “Account”, “Konto”, “Kontonummer” and “Description”, “Bezeichnung” are recognised; without headings Belege finds the columns itself.',
					'Separated by semicolon, comma or tab; UTF-8, Windows or Mac character set.'
				],
				exampleTitle: 'Example:',
				example: 'Account;Description\n4920;Telephone\n4922;AI services\n4930;Office supplies',
				exampleFile: 'chart-of-accounts-example.csv',
				download: 'Download the example file',
				check: 'After reading it in, check the preview: are those your account numbers?'
			},
			howTitle: 'How do I get the file?',
			how: [
				'In your bookkeeping, open the DATEV export of the “Kontenbeschriftungen” (optionally just a range of accounts), save the CSV file and import it here. The menus are named differently from program to program.',
				'Other programs with a DATEV interface: choose the export “Kontenbeschriftungen” or “Kontenplan (DATEV-Format)” – the file starts with “EXTF”.',
				'Otherwise a CSV or text file with one column for the account number (4–8 digits) and one for the name, separated by semicolon, comma or tab, will do – such as the chart of accounts export from Lexware, sevDesk or Excel.',
				'Your program is not listed or the file is not recognised? Write to us which program you use – we will add it on request.'
			],
			read: 'Import chart of accounts …',
			replace: 'Import another chart of accounts …',
			found: '{count} accounts recognised ({format}), {skipped} lines skipped. The first ones:',
			format: { datev: 'DATEV account labels', csv: 'CSV' },
			take: 'Accept',
			cancel: 'Discard',
			current: 'Imported: {count} accounts from “{file}” on {date}.',
			drop: 'Remove – back to the SKR 03 list',
			nothing:
				'No account was recognised in the file: it needs one column with account numbers (4–8 digits) and one with names.',
			tooLarge: 'The file is larger than 5 MB – is it really the chart of accounts?'
		},
		books: {
			title: 'Bookkeeping (DATEV export)',
			hint: 'What the DATEV export needs to know about your bookkeeping. Check the values in your bookkeeping – it shows what it expects on import.',
			fromChart: 'Taken from your chart of accounts – please check.',
			candidates: 'From your chart of accounts, this may fit:',
			ledger: 'Ledger account in your bookkeeping',
			ledgerHintPlain:
				'The ledger account under which each account is kept in your bookkeeping. The grey numbers are placeholders per SKR 03 – enter the numbers from your bookkeeping.',
			ledgerHintChart:
				'The ledger account under which each account is kept in your bookkeeping. Type its number or name – the suggestions come from your chart of accounts ({count} accounts).',
			filterMissing: 'without a ledger account only',
			suggestion: 'Suggestion: {number} {name}',
			suggestionNext: 'Suggestion: {number} (next free number – add it to your chart of accounts)',
			shared: 'shares {number} with {assets}',
			and: 'and',
			conflicts: {
				title: 'Several assets on one ledger account',
				shared: '{assets} share {number} – enter an account of its own for {move}.',
				why: 'A ledger account sums in euros: holdings and gains per asset can no longer be told apart there. Belege changes nothing by itself – take a suggestion or enter a free number from your chart of accounts, then “Save”.',
				months:
					'Months not yet exported go out with the new number. Months your tax adviser already has need a reposting from the old account to the new one there – or a new export.',
				fix: '{asset}: enter {number}',
				fixNext: '{asset}: enter {number} (next free number – add it to your chart of accounts)',
				none: 'No suggestion for {asset}: enter a free number from your chart of accounts.'
			},
			col: { account: 'Account', kind: 'Kind', name: 'In the chart of accounts' },
			kind: {
				bank: 'Bank',
				exchange: 'Exchange',
				wallet: 'Wallet',
				card: 'Credit card',
				outlay: 'Outlays',
				travel: 'Travel expenses'
			},
			noAccounts: 'No bank accounts in the books yet.',
			vatPeriod: 'Advance VAT return',
			vatPeriods: { quarter: 'quarterly', month: 'monthly' },
			ownVatId: 'Own VAT ID',
			vatBasis: 'Output VAT by',
			vatBases: {
				ist: 'payments received (Ist)',
				soll: 'invoices issued (Soll)'
			},
			smallBusiness: 'Small business (Kleinunternehmer, §19 UStG)',
			vatHint:
				'The VAT card on Home follows this. Under Ist an invoice’s output VAT counts when the money comes in, under Soll on the invoice date – whichever your tax office granted. As a small business you charge no VAT and deduct none.',
			legalForm: 'Legal form',
			legalFormUnset: 'not specified yet',
			legalForms: {
				sole: 'Sole proprietorship',
				partnership: 'Partnership (GbR, OHG, KG)',
				corporation: 'Corporation (UG, GmbH)'
			},
			shareholderAccount: 'Shareholder clearing account',
			privateShare: 'Private share of telephone and internet',
			privateShareLandline: 'Landline, fixed internet (% private)',
			privateShareMobile: 'Mobile and everything else (% private)',
			privateShareAccount: 'Account for the private share',
			privateShareHint:
				'A telephone or internet bill is suggested with this share: the business part on the expense account with its BU key, the private part on the account here, without a key – two bookings in the DATEV export. 0 or no account: no split. You confirm every payment yourself; a vendor remembers what you chose last. The percentages are the tax adviser’s.',
			suspenseAccount: 'Suspense account for bookings without an account',
			paymentAccount: 'Account for balances in payment contracts',
			paymentAccountHint:
				'What an own wallet pays into a payment contract (Filecoin Pay), or gets back from it, goes here: the money stays yours until something is settled from it. 1360 (cash in transit) by default. If your books keep an account of their own for it – for advance payments or other assets, say – enter it here; empty means 1360.',
			invalidPaymentAccount: 'The account for balances in payment contracts has 4 to 8 digits.',
			rewardAccount: 'Account for staking and earn rewards',
			cloudCreditsAccount: 'Account for Aleph credits bought',
			ruleAccountsHint:
				'The app suggests this account for rewards from staking, earn and mining (2700 Sonstige Erträge by default) and for a purchase of Aleph credits, whose monthly statement is the document (4960 Mieten für Einrichtungen by default). Empty means the default. Which account is right is for you and your tax adviser to agree. If you confirm another account on such a payment, it applies here from then on.',
			invalidRuleAccount: 'The accounts for staking rewards and Aleph credits have 4 to 8 digits.',
			invoiceBookings: 'Book invoice and payment apart (open items)',
			invoiceBookingsHint:
				'Off: one booking per payment, as before. On: an invoice that comes before its payment goes into the export twice – the invoice on its date (expense or revenue with its BU key against the personal account), the payment on its day (personal account against the bank, no BU key), both with the invoice number in Belegfeld 1. A difference stays on the personal account. Meant for a balance sheet, not for cash-basis accounts (EÜR); whether and with which accounts is for you and your tax advisor to agree. With cash-basis VAT (Ist), own invoices carry the deviating taxation method I.',
			creditorAccount: 'Creditors (collective account)',
			debtorAccount: 'Debtors (collective account)',
			crypto: {
				title: 'Crypto disposals',
				method: 'Acquisition cost method',
				methodChanged:
					'The method should stay the same from year to year (consistency). Changing it is for your tax adviser to decide – in the middle of a year only if they say so. It changes the holdings list, the yearly statement and the export, also of months already exported when you export them again.',
				hint: 'Used by the holdings list, the yearly statement and the export. A sale, swap, payment or fee in crypto leaves the account at the value of its day; the export books the difference to the acquisition cost as an exchange gain or loss, one line per disposal, on the accounts under “Annual accounts”. Agree the method with your tax adviser.'
			},
			loanAccounts: {
				title: 'Loans to the company',
				intro:
					'The accounts for loans somebody gives the company – a shareholder, mostly. A loan paid out and its repayments are proposed against the loan account; the year’s interest also needs the expense account and the account accrued interest stands on. Each field is prefilled with a proposal – the account of that name in your chart of accounts, else SKR 03 or SKR 04. Nothing is booked before the accounts are saved once. Agree the accounts with your tax adviser – the proposals decide nothing.',
				loan: 'Loan (liability)',
				interest: 'Interest expense',
				accrued: 'Accrued interest',
				savedLoanOnly: 'loan account saved, interest accounts missing',
				rate: 'Default interest rate % per year',
				rateSave: 'Save the rate',
				rateSaved: 'Saved.',
				rateNone: 'no default rate – without a rate no interest is computed',
				rateIs: 'default: {rate}',
				rateInvalid: 'A rate between 0 and 100 with at most four decimals, or empty for none.',
				rateNote:
					'Holds for every loan as long as the lender has no rate of their own “valid from” a day (Payments → Loans). 0 means interest-free; empty means nothing is set and nothing is computed. Whether the rate is at arm’s length is for the tax adviser.',
				note: 'A loan without interest needs the loan account only. {chart} also has {other} “Zinsen an Gesellschafter mit einer Beteiligung von mehr als 25 % bzw. diesen nahe stehende Personen” and sub-accounts by remaining term – which account applies is the tax adviser’s call.',
				invalid:
					'The loan account needs an account number of 4 to 8 digits; the other two fields such a number or nothing.'
			},
			yearEnd: {
				title: 'Annual accounts: crypto and foreign currency',
				intro:
					'The accounts of the bookings Belege writes into the DATEV export for the annual accounts. Each field is prefilled with a proposal – the account of that name in your chart of accounts, else SKR 03 or SKR 04 by your chart. A kind of booking is made only once its two accounts have been saved; until then the export holds it back and says so. Agree the accounts with your tax adviser – the proposals decide nothing.',
				realised: 'Exchange gain and loss on crypto disposals',
				valuation: 'Write-down and write-up of crypto holdings at the balance-sheet date',
				fx: 'Exchange difference of bank accounts in a foreign currency (§ 256a HGB)',
				gain: 'Income',
				loss: 'Expense',
				writeDown: 'Write-down (expense)',
				writeUp: 'Write-up (income)',
				proposalChart: 'Proposal from your chart of accounts',
				proposalSkr03: 'Proposal SKR 03',
				proposalSkr04: 'Proposal SKR 04',
				realisedNote:
					'Proposal: the accounts for the disposal of current assets (SKR 03 2725 / 2325, SKR 04 4905 / 6905) – a crypto asset is not a currency. If you treat it like foreign currency, take the currency-translation accounts “nicht § 256a HGB” with your tax adviser (SKR 03 2661 / 2151, SKR 04 4847 / 6881).',
				valuationNote:
					'The proposed write-down account (SKR 03 4880, SKR 04 6270) is for an amount “unüblich hoch”; for a usual amount it is 4886 or 6910. Which applies is the tax adviser’s call.',
				changed: {
					realised:
						'The proposal changed: now {proposal} instead of {account}. {account} is a currency-translation account (§ 256a HGB); for the disposal of a crypto asset Belege proposes the account for the disposal of current assets.',
					valuation:
						'The proposal changed: now {proposal} instead of {account}. In SKR 04, {account} is “Forderungsverluste” (bad debts); the account for the write-down of other current assets is {proposal}.',
					keep: 'Your saved account stays until you change it yourself. Ask your tax adviser which one applies and whether bookings already exported need to be rebooked.'
				},
				saved: 'saved – booked',
				held: 'not saved yet – no bookings',
				confirm: 'Use these accounts',
				confirmed: 'Accounts saved. These bookings go into the export from now on.',
				invalid: 'An account has 4 to 8 digits; fill in both fields of a kind.',
				exported:
					'Months already exported stay as they are. Export a month again and the bookings of a kind are added once its accounts are saved – each only once.'
			},
			suspenseHint:
				'Optional. With an account here, the export can book bookings without a confirmed account onto it instead of waiting. Belege suggests no number: which account (in SKR 03 usually one of the transit or unclear items) and who re-books is for you and your tax advisor to agree.',
			legalFormHint:
				'Determines how a private payment from the business account is booked (“Private (misdirected)”): for sole proprietorships and partnerships as a private withdrawal (1800), a repayment as a private contribution (1890); UG and GmbH have no private withdrawals – the company paid for you, a claim on the shareholder clearing account that you pay back. Set the account number with your tax advisor.',
			consultant: 'Advisor number',
			client: 'Client number',
			numbersHint:
				'For your own bookkeeping without a tax advisor, 1001 and 1 are usual. Check in your bookkeeping what it expects on DATEV import.',
			fiscalStart: 'Financial year starts in',
			accountLength: 'Ledger account length',
			accountLengthHint: 'Digits of your ledger accounts, usually 4 for SKR 03.',
			accountChart: 'Chart of accounts',
			accountChartNone: 'not stated',
			accountChartHint:
				'The chart of accounts goes into the header of the DATEV export (field “Sachkontenrahmen”). Not stated, the field stays empty.',
			personalAccountHint:
				'In DATEV a personal account has exactly one digit more than the ledger accounts: with a ledger account length of {length} that is {digits} digits (debtors from {debtor}, creditors from {creditor}). The default is brought to that length with zeros when you save; a ledger account you put here stays as it is.',
			taxKeys: 'BU keys',
			taxKeysHint:
				'The keys the app suggests from the receipt. Preset per SKR 03; only change them after consulting your tax advisor.',
			input19: 'Input VAT 19 %',
			input7: 'Input VAT 7 %',
			output19: 'Output VAT 19 %',
			output7: 'Output VAT 7 %',
			reverseCharge: '§13b (reverse charge)',
			reverseChargeHint: 'check with your tax advisor',
			invalidLedger: 'A ledger account has 4 to 8 digits: {name}',
			learnedAccount: 'Account {account}'
		},
		save: 'Save',
		saved: 'Saved. Matching now runs with the new instructions.',
		ruleText: '{field} “{contains}” → {action}'
	},
	belege: {
		payrollDoc: {
			offer: 'Payroll or tax document …',
			hint: 'A payroll run, a payroll journal, a wage-tax return, a contribution statement or a tax assessment is the receipt for several payments: pick its kind and period, the matching payments are ticked.',
			kindLabel: 'Kind',
			kind: {
				payroll: 'Payslips / payroll journal',
				'wage-tax-return': 'Wage-tax return',
				contributions: 'Contribution statement',
				'tax-assessment': 'Tax assessment / advance return'
			},
			period: 'Period',
			none: 'No recognised payment of this kind for {period}. Linking keeps the document as such anyway.',
			link: 'Link',
			is: '{kind} {period}, the receipt for these payments:',
			undo: 'Not a payroll or tax document',
			badPeriod: 'Give the period as 12/2025, 2025-Q4 or 2025.'
		},
		travel: {
			open: 'To a trip …',
			looksLikeTrip: 'Read as {kind}: it probably belongs to a trip.',
			guessed: 'Kind by its words: {kind} (“{words}”) – it may belong to a trip.',
			looksLikeEvent: 'Read as {kind}: it may belong to a trip.',
			kind: {
				train: 'train ticket',
				bus: 'bus ticket',
				flight: 'flight',
				public_transport: 'public transport ticket',
				taxi: 'taxi',
				rental_car: 'rental car',
				fuel: 'fuel',
				parking: 'parking',
				hotel: 'hotel invoice',
				restaurant: 'restaurant bill',
				event: 'event ticket',
				ticket: 'ticket'
			},
			readBack: 'back {when}',
			readNights: 'nights: {count}',
			readBreakfast: 'breakfast included',
			assigned: 'Part of the trip',
			trip: 'Trip',
			suggested: 'At this date',
			otherTrips: 'Other trips',
			paidBy: 'Paid',
			paid: { private: 'privately', company: 'by the company' },
			assign: 'Assign',
			newTrip: 'New trip with this receipt',
			newFor: 'New trip for',
			unassign: 'Take it off the trip',
			cancel: 'Cancel',
			euro: {
				outlay: 'In euros: {amount} ({original}), as booked as an outlay.',
				payment: 'In euros: {amount} ({original}), as paid.',
				byRate: 'In euros: {amount} ({original} at {rate} {currency} per EUR).',
				change: 'Change the rate',
				missing:
					'Receipt of {original}: without a rate no euro amount – the statement waits for it.',
				rate: 'Rate: 1 EUR = … {currency}',
				ask: 'Fetch the rate',
				keep: 'Take the rate',
				preview: '= {amount} ({source})',
				noRate:
					'The bridge knows no rate for this day: please type one, e.g. from the card statement.'
			},
			hospitality: {
				looksLike: 'Read as a restaurant bill: record it as hospitality if it was a business meal.',
				open: 'Record as hospitality …',
				title: 'Hospitality',
				what: 'What the tax office asks for a business meal. Participants one per line, yourself included.',
				place: 'place',
				participants: 'participants',
				occasion: 'occasion',
				tip: 'Tip (€)',
				tipTo: 'tip recipient',
				badTip: 'The tip is not an amount in euros.',
				save: 'Save',
				edit: 'Change',
				remove: 'Not hospitality',
				split: 'Deductible {deductible}, not deductible {rest}, input VAT {vat}.',
				missing: 'Still missing: {what}.'
			}
		},
		outlay: {
			open: 'Paid privately …',
			hint: 'Paid in cash or with a private card: book it as an outlay of the managing director. The receipt is then covered and waits for no bank payment.',
			howLabel: 'Paid',
			how: { cash: 'in cash', card: 'with a private card', other: 'otherwise' },
			day: 'on',
			amount: 'Amount on the receipt: {amount}',
			rate: 'Rate: EUR per 1 {currency}',
			ratePerEuro: 'Rate: {currency} per 1 EUR',
			rateOther: '= {value} {unit}',
			rateTurnToUnit: 'enter as EUR per 1 {currency}',
			rateTurnToEuro: 'enter as {currency} per 1 EUR',
			asking: 'Asking for the reference rate …',
			ecb: 'ECB reference rate of {date}',
			cbr: "Bank of Russia reference rate of {date} (the ruble at its own central bank's rate). A rate from the card statement or an exchange receipt comes first if you have one.",
			nbk: 'National Bank of Kazakhstan reference rate of {date} (the ECB publishes no tenge rate). A rate from the card statement or an exchange receipt comes first if you have one.',
			'cbr-cross':
				'Cross rate through the ruble, from the Bank of Russia rates of {date} – not an official euro rate. A rate from the card statement or an exchange receipt comes first if you have one.',
			noEcb:
				'There is no reference rate for {currency} on this day. Enter the rate from the card statement or an exchange receipt.',
			rateNote: 'Where the rate comes from',
			rateNotePlaceholder: 'e.g. card statement of …, exchange receipt',
			note: 'Note (optional)',
			needsRate: 'The rate for the euro amount is missing.',
			euros: 'Booked at {amount}',
			book: 'Book as an outlay',
			cancel: 'Cancel',
			booked:
				'Paid privately on {date} ({how}): {amount} on the account "Auslagen Geschäftsführung".',
			bookedRate: '{original} {currency} at {rate} EUR ({source})',
			bookedRatePerEuro: '{original} {currency} at {rate} {currency} per 1 EUR ({source})',
			rateSource: {
				ecb: 'ECB rate',
				cbr: 'Bank of Russia rate',
				nbk: 'National Bank of Kazakhstan rate',
				'cbr-cross': 'cross rate through RUB, Bank of Russia',
				manual: 'rate by hand'
			},
			undo: 'Undo the outlay'
		},
		instalments: {
			partial: 'partly paid · {paid} of {total} ({count}×)',
			paid: 'paid in {count} instalments',
			overpaid: 'over-paid by {over} ({count}×)',
			open: 'open',
			basis: 'Payments counted in {currency}: {list}',
			bases: {
				original: '{count}× amount in {currency} as the bank states it',
				'usd-rate': '{count}× {source} USD rate of the payment’s day',
				fx: '{count}× euro value at the day’s {source} (EUR→{currency})',
				page: '{count}× the payment page’s amount'
			}
		},
		recheck: {
			running:
				'Holding older readings against the total line … {done}/{count} (here in the browser, without the bridge or a model)',
			done: '{changed} of {checked} receipts read before the currency check switched to the currency of their total line; a correction by hand stays.',
			failed: '{failed} receipts could not be read and stay as they are.'
		},
		correct: {
			edit: 'Correct amount',
			amount: 'Amount',
			currency: 'Currency',
			save: 'Apply',
			cancel: 'Cancel',
			undo: 'Undo correction',
			byHand: 'corrected by hand (read: {before})',
			badAmount: 'Please enter an amount, such as 1,234.56.',
			badCurrency: 'Please enter a three-letter currency code, such as USD.',
			converted: 'converted on the invoice: {amount}',
			currencyFixed: 'Currency {currency} from the invoice’s total line (the model read {from})'
		},
		title: 'Receipts',
		empty:
			'No receipts yet. Uploading files or sharing a folder works at once; the accounting mailbox needs the bridge.',
		emptyLink: 'Set up the bridge',
		folder: 'Share folder',
		folderAgain: 'Read folder “{name}”',
		folderForget: 'Forget folder',
		folderHint: 'The folder is only read. The browser asks for access again in every session.',
		folderDenied: 'The browser was not given read access to the folder.',
		mailTitle: 'Fetch emails',
		mailIntro:
			'Fetches the emails to {address} from the chosen months through the bridge, read-only. Private mail stays in the mailbox.',
		mailFrom: 'From month',
		mailTo: 'To month',
		mailLastYear: 'All of last year',
		uploadReadAfter: 'Read and match new receipts at once (uploads and the shared folder)',
		mailReadAfter: 'Read new receipts right after fetching',
		trash: {
			button: 'Move mail to the bin',
			confirm:
				'The mail is moved to the bin in the mailbox (not deleted – you can restore it in your mail program). The receipt stays here in the books.',
			yes: 'Yes, move it',
			cancel: 'Cancel',
			busy: 'Moving …',
			done: 'Mail is in the mailbox’s bin (since {date}).'
		},
		scam: {
			badge: 'Suspicious',
			title: 'Possible fraud – please check',
			intro:
				'These signs fit a fake invoice. They are a hint, not a verdict. That is why the receipt is not linked automatically.',
			ok: 'It’s fine',
			okHint:
				'Only if you are sure the invoice is genuine – if in doubt, ask the vendor through the channel you know, not through contact details from this mail.',
			sign: {
				'auth-fail': 'The sender check (SPF/DKIM/DMARC) failed: {detail}',
				lookalike: 'The sender domain looks like that of a known vendor, but is not: {detail}',
				'other-domain': 'This vendor used to write from a different domain: {detail}',
				'new-iban':
					'The invoice names an account ({detail}) that this vendor has never been paid to',
				'free-mail': 'Invoice from a free email address: {detail}',
				pressure: 'Pushy wording: “{detail}”',
				'foreign-links': 'Links to hosts other than the sender: {detail}'
			}
		},
		paperless: {
			title: 'Fetch from Paperless',
			intro:
				'Fetches through the bridge what Paperless-ngx has added since the last fetch – when this page opens and on a click. The original file becomes the receipt; a scan without a text layer is read with the text Paperless recognised.',
			fetch: 'Fetch from Paperless',
			fetching: 'Fetching …',
			result:
				'{documents} documents · new: {new} · already there: {known} · duplicate: {duplicate} · left out: {skipped} · no receipt file: {unsupported}',
			progress: 'Document {done} of {total} …',
			failed: 'Paperless did not deliver {count} document(s) in time – the next fetch gets them.',
			refused:
				'{count} document(s) the bridge cannot deliver (larger than 15 MB, or no longer in Paperless) – they stay there.',
			mailToo: 'Belege still fetches the mailbox itself',
			skipTags: 'Leave out documents with these Paperless tags (comma-separated)',
			skipTagsHint:
				'The tag your Paperless mail rule sets: then Belege reads each email once, through the mailbox.',
			mailOff:
				'Paperless fetches the emails: Belege does not read the mailbox itself, or every invoice would come twice. Switch it in the Paperless card.'
		},
		mailFetch: 'Fetch emails',
		mailFetching: 'Fetching …',
		mailNoBridge: 'For emails and reading receipts, pair the bridge under ',
		mailNoBridgeLink: 'Integrations',
		mailNoBridgeAfter: '.',
		mailNotSetUp:
			'The mailbox is not set up on the bridge: pnpm setup:mail, then restart the bridge.',
		llmNotSetUp: 'Extraction is not set up on the bridge: pnpm setup:llm, then restart the bridge.',
		mailResult: '{mails} emails · new: {new} · already there: {known} · duplicate: {duplicate}',
		mailAppointments: ' · appointments from invitations: {count}',
		mailVerdicts: ' · sender check updated: {count}',
		importResult: 'New: {new} · duplicate: {duplicate} · not supported: {unsupported}',
		sources: 'Sources',
		months: 'Months',
		allMonths: 'All months',
		monthOpen: '{count} open',
		searchAll: 'Hits from all months: {count}',
		more: 'Show {count} more',
		sourceAll: 'All',
		sourceMail: 'Email {address}',
		sourceUpload: 'Uploaded',
		sourceFolder: 'Folder',
		sourcePaperless: 'Paperless',
		search: 'Search receipts',
		searchPlaceholder: 'Search: vendor, amount, date, invoice number',
		extractAll: 'Extract all new ({count})',
		extracting: 'Extracting … {done}/{count}',
		extractCancel: 'Cancel',
		extractCancelling: 'Stopping after this receipt …',
		list: 'Receipt list',
		noMatches: 'No receipts for this selection.',
		noDate: 'No date',
		textMail: 'Email without attachment',
		status: {
			new: 'New',
			unassigned: 'Not linked',
			question: 'Question',
			assigned: 'Linked',
			ignored: 'Ignored',
			private: 'Private',
			prepaid: 'Prepaid account',
			cancelled: 'Cancelled'
		},
		cancelled: {
			invoice: 'This invoice was cancelled by {number}.',
			storno: 'Cancels invoice {number}.',
			invoiceUnknown: 'This invoice was cancelled in the invoice app.',
			stornoUnknown: 'This is probably a cancellation document.',
			state: {
				settled:
					'The two cancel out: nothing is to be paid or linked. Both go into the monthly export, each in its own month. If money did come in, search for the invoice by its number in the payment.',
				paid: 'Money was received for this invoice. Check whether you have to refund it. The link to the payment stays.',
				refunded: 'Payment and refund are linked.',
				open: 'A payment is linked to the cancellation document, none to the invoice. Check the link.'
			},
			why: {
				none: 'Belege found no cancellation document that fits. The invoice still counts as open.',
				ambiguous:
					'Several invoices or cancellation documents fit each other. Belege does not guess which belong together; they still count as open.',
				amount:
					'The amounts do not cancel out exactly, so Belege does not treat the two as settled.',
				pending: 'The other document is not here yet. Try again at the next sync.'
			},
			setAside:
				'This receipt is set aside and therefore not in the export. “Take back in” brings it back.',
			openStorno: 'Show the cancellation document',
			openInvoice: 'Show the invoice'
		},
		unverified: 'Check sender',
		duplicate: {
			badge: 'Duplicate',
			note: 'Duplicate: invoice number {number} already exists – {file} from {date}, {linked}. The files differ, but the content is the same invoice.',
			linked: 'linked to a payment',
			unlinked: 'not linked yet',
			setAside: 'Set aside as duplicate'
		},
		setAside: {
			action: 'Set aside – not a receipt',
			title:
				'Stays out of matching and out of the export; any link is removed. Can be taken back in.',
			duplicate: 'Set aside as duplicate.',
			notNeeded: 'Set aside – not a receipt.',
			restore: 'Take back in',
			replaces: 'Replaces Eigenbeleg {number}.',
			replaced:
				'Replaced by Eigenbeleg {number} on {date}. Kept, but no longer in matching and the export.',
			private: {
				action: 'Private, not business',
				title:
					'A private receipt, e.g. from the private mailbox: stays out of the books, the questions and the export. Can be taken back in.',
				note: 'Reason (optional)',
				placeholder: 'e.g. private trip, a gift',
				confirm: 'Set aside as private',
				cancel: 'Cancel',
				done: 'Private, not business.',
				doneWith: 'Private, not business: {note}'
			}
		},
		origin: {
			label: 'How linked',
			filter: {
				all: 'All',
				auto: 'Automatic',
				confirmed: 'Confirmed',
				manual: 'By hand',
				ai: 'AI find',
				open: 'Not linked'
			},
			badge: {
				auto: 'Automatic · {score} pts',
				'auto-learned': 'Automatic (learned) · {score} pts',
				confirmed: 'Confirmed',
				manual: 'By hand'
			},
			ai: 'AI find',
			aiTitle: 'Found with “Keep searching with AI” ({confidence}): {reason}',
			aiTitleNone: 'Found with “Keep searching with AI”',
			monthCancelled: ' · {count} cancelled',
			month:
				'{auto} automatic · {confirmed} confirmed · {manual} by hand · {ai} AI find · {open} open'
		},
		detail: 'Receipt',
		chooseOne: 'Choose a receipt on the left.',
		warningTitle: 'Sender not confirmed',
		warningFail:
			'This email failed the sender check (DKIM/SPF). It could be fake – a phishing mail made to look like an invoice, for example.',
		warningNone:
			'This email has no passed sender check (DKIM/SPF). Check whether you know the sender.',
		warningAfter: 'The file is only shown and read once you release it.',
		confirm: 'Sender checked – open and release',
		preview: 'Preview',
		einvoice: {
			title: 'E-invoice ({syntax}) – a view of the XML original',
			notEn16931:
				'This profile (MINIMUM or BASIC WL) is no e-invoice under EN 16931; it serves as a receipt only together with a readable invoice.',
			embedded: 'E-invoice (ZUGFeRD/Factur-X) – fields from the embedded XML, read without AI',
			fromInvoiceApp:
				'XRechnung from the invoicing app: the XML is the original and goes into the export beside this PDF.',
			seller: 'Seller',
			number: 'Invoice number',
			issued: 'Invoice date',
			due: 'Due',
			net: 'Net',
			vat: 'VAT {rate} %',
			gross: 'Total',
			note: 'Read from the XML without AI. The XML is the original and goes into the export as it is.'
		},
		own: {
			label: 'Direction',
			yes: 'Own invoice – its VAT is output VAT',
			no: 'Received receipt',
			ours: 'Treat as an own invoice',
			notOurs: 'Not an own invoice after all'
		},
		previewFailed: 'The preview could not be created.',
		fileComing: 'The file is not on this device yet. It is being fetched from an own device …',
		fileNotHere:
			'The file is not on this device yet. It comes by itself as soon as an own device that has it is online – such as the one the receipt was added on. Files do not go through a public relay, only over a direct connection.',
		mailOriginal: {
			kept: 'The email is kept as it was received (.eml); it goes into the ZIP with the export.',
			missing: 'Only an excerpt of this email is kept.',
			fetch: 'Fetch the original',
			gone: 'The email is no longer in the mailbox – only this excerpt is kept.',
			unavailable: 'The bridge could not fetch the email just now. Try again later.'
		},
		extract: 'Extract',
		extractAgain: 'Extract again',
		extractBusy: 'Extracting …',
		imageGap: 'Image – reading to follow (no text recognition yet).',
		noText: 'No text in the PDF (probably a scan) – reading to follow.',
		fields: {
			vendor: 'Vendor',
			amount: 'Amount',
			date: 'Invoice date',
			invoiceNumber: 'Invoice number',
			summary: 'Content',
			model: 'Extracted with',
			from: 'From',
			subject: 'Subject',
			received: 'Received',
			file: 'File',
			source: 'Source',
			sender: 'Sender check'
		},
		verdict: {
			pass: 'passed',
			fail: 'failed',
			none: 'no result',
			outgoing: 'own email (Sent)'
		},
		sourceName: {
			mail: 'Email',
			upload: 'Uploaded',
			folder: 'Folder',
			paperless: 'Paperless-ngx',
			portal: 'Customer portal',
			eigenbeleg: 'Eigenbeleg',
			'invoice-app': 'Invoice app (own invoice)'
		},
		recordPortal: 'Record portal for {host}',
		recordPortalHint:
			'The email points to the vendor’s site. Record once how you get to the invoices there – the bridge then fetches them itself. Only the site’s address is used as the start page, never the link from the email.',
		linkedTo: 'Linked to',
		openTx: 'Open payment',
		advice: {
			note: 'Advice (direct debit advice, reminder, order confirmation or pro-forma) – not the receipt of a payment, and links none by itself. It belongs to the invoice it names.',
			of: 'Belongs to invoice {number} of {date}',
			open: 'Open invoice',
			missing: 'Names invoice {number} – which is not in the books.',
			linked:
				'This advice is linked to a payment as its receipt. The payment needs the invoice the advice names.',
			list: 'Advices of this invoice'
		},
		how: {
			line: 'Extracted with {model} · {seconds} s · {tokens} tokens · {redactions} spots redacted',
			lineOld: 'Extracted with {model}',
			fallback: 'second attempt with {model}, because {reason}',
			shortened:
				'The text was too long: {sent} of {chars} characters were sent, the start and the end, the middle left out ([…]).',
			sent: 'Sent to the AI (redacted)',
			sentHint:
				'Exactly this text went from the bridge to the language model. Redacted spots are in square brackets, such as [NAME] or [IBAN …1234]. Read it: whatever still stands here, the model has seen – a name without a label that is on no list stays.',
			sentMissing:
				'Extracted with an older bridge: which text was sent is not stored. “Extract again” catches up on it.',
			redactions:
				'Redacted: {terms} names, {iban} IBANs and cards, {email} email addresses, {phone} phone numbers, {id} dates of birth and tax numbers, {street} streets, {postcode} postcodes and towns, {link} links',
			attempts: 'Attempts: {list}',
			tokens: 'Tokens: {prompt} sent, {completion} returned, {reasoning} of them for reasoning',
			notAi:
				'The AI only reads these fields. Which payment the receipt belongs to is then decided by the app, using points.',
			why: {
				'stopped early: length': 'the answer broke off (token limit reached)',
				'content is not JSON': 'the answer was not JSON',
				'answer is not JSON': 'the answer was not JSON',
				checks: 'the answer did not add up ({detail})',
				http: 'the service reported an error ({detail})',
				unreachable: 'the service could not be reached',
				other: '{detail}'
			}
		},
		technical: [
			'Every file is sealed in the browser with AES-GCM (key via HKDF from the passkey’s PRF response, info belege/blob-key/v1) and stored in 1 MiB blocks in Helia’s blockstore. The app spots duplicates by the SHA-256 of the content, which is only kept in the sealed record.',
			'For reading, only the PDF’s text layer goes to the bridge. The bridge redacts names from its list and after labels, IBANs, email addresses, phone numbers, streets and postcodes and then asks the language model; the file itself never leaves the browser. That does not make the text anonymous – what was sent is shown on the receipt afterwards.'
		]
	},
	verlauf: {
		by: 'by {name}',
		title: 'History',
		intro:
			'What the app did and what you decided, newest first. The entries are sealed in your books, like everything else.',
		filters: 'Filters',
		all: 'All ({count})',
		group: {
			auslesen: 'Extraction ({count})',
			abgleich: 'Matching ({count})',
			abruf: 'Fetching ({count})',
			entscheidungen: 'Decisions ({count})'
		},
		groupName: {
			auslesen: 'Extraction',
			abgleich: 'Matching',
			abruf: 'Fetching',
			entscheidungen: 'Decision'
		},
		empty: 'Nothing in the history yet.',
		more: 'Show older ({count})',
		openReceipt: 'Open receipt',
		openTx: 'Open payment',
		kind: {
			'bank-sync': 'Transactions fetched',
			'booking-changed': 'Booking changed on fetch',
			'mail-fetch': 'Emails fetched',
			'paperless-fetch': 'Fetched from Paperless',
			'file-import-upload': 'Receipts uploaded',
			'file-import-folder': 'Folder read',
			'sender-verdict': 'Sender check updated',
			extract: 'Receipt read',
			extractFailed: 'Extraction failed',
			'mail-assist': 'Searched the mailbox with AI',
			'match-assist': 'AI suggestion for a link',
			'transfer-assist': 'AI suggestion for a counter-booking',
			'vendor-assist': 'AI explanation of a vendor account',
			'travel-assist': 'AI check of a trip',
			'booking-assist': 'AI suggestion for an account',
			matching: 'Matching',
			decision: 'Decision',
			export: 'DATEV export',
			'books-moved': 'Books taken over',
			'import-removed': 'File import taken back',
			'wallet-superseded': 'Wallet bookings replaced'
		},
		text: {
			bookingChanged: 'before {from}, now {to}{flipped}{unconfirmed}{receipt}',
			bookingChangedFlipped: ' – the direction has reversed',
			bookingChangedUnconfirmed: ' · account assignment withdrawn',
			bookingChangedReceipt: ' · check receipt',
			bankSync:
				'{source}: {accounts} account(s) · new: {new} · updated: {updated} · skipped: {skipped}',
			mailFetch:
				'{from} to {to}: {mails} emails · new: {new} · already there: {skipped} · duplicate: {duplicate}',
			fileImport: 'new: {new} · duplicate: {duplicate} · not supported: {unsupported}',
			paperlessFetch:
				'{documents} documents · new: {new} · already there: {known} · duplicate: {duplicate} · left out: {skipped}',
			senderVerdict: '{vendor}: {was} → {now}',
			senderReleased: ' – released for reading',
			extract: '{vendor} · {model} · {seconds} s · {tokens} tokens · {redactions} spots redacted',
			extractFallback: ' · second attempt, because {reason}',
			extractFailed: '{vendor}: {error}',
			mailAssist:
				'{model} · {terms} search terms · {domains} senders · {mails} hits · {seconds} s · {tokens} tokens',
			mailAssistPick: ' · suggestion: {confidence}',
			matchAssist: '{model} · {candidates} receipts checked · {seconds} s · {tokens} tokens',
			transferAssist: '{model} · {candidates} bookings checked · {seconds} s · {tokens} tokens',
			vendorAssist: '{model} · {rows} rows checked · {seconds} s · {tokens} tokens',
			travelAssist:
				'{model} · {legs} rides, {receipts} receipts checked, {notes} notes · {seconds} s · {tokens} tokens',
			bookingAssist: '{model} · {picks} accounts suggested · {seconds} s · {tokens} tokens',
			export: 'DATEV export {month}: {bookings} bookings, {receipts} receipts',
			importRemoved:
				'Account {account} taken out, with {bookings} bookings; {matches} links to receipts undone',
			walletSuperseded:
				'{source}: {bookings} bookings taken out because the transaction is read as one movement now; {matches} links to receipts undone',
			booksMoved: 'Taken over from other books, packed on {date}: {records} records, {files} files',
			exportSuspense:
				'DATEV export {month}: {bookings} bookings, {suspense} of them on the suspense account, {receipts} receipts',
			matching:
				'{sure} linked · {created} new questions · {resolved} resolved · {classified} need no receipt · {waiting} still waiting',
			today: 'today',
			matchingManual: 'started by you',
			matchingAuto: 'after fetching or reading',
			pairs: 'Linked: {list}'
		},
		verdict: {
			pass: 'passed',
			fail: 'failed',
			none: 'no result',
			outgoing: 'own email'
		},
		decision: {
			confirm: 'Link confirmed',
			link: 'Receipt linked by hand',
			unlink: 'Link removed',
			reject: 'Suggestion rejected',
			'no-receipt': '“No receipt needed” set',
			'bank-fee': 'Classed as bank fee',
			'fake-token': 'Token marked as fake',
			'same-coin': 'Tokens joined as one coin',
			'same-coin-undo': 'Joined tokens separated again',
			'fake-token-undo': 'Fake token mark taken back',
			'vat-pair-confirmed': 'Fee and VAT booked as a pair',
			'vat-pair-lifted': 'Pair of fee and VAT undone',
			'vat-pair-dismissed': 'Fee and VAT: not a pair',
			'bank-fee-forget': 'Bank fee forgotten',
			'not-transfer': 'Marked as “not a transfer”',
			'one-sided-transfer': 'Confirmed as own transfer (other account not in the books)',
			'not-one-sided': 'Suspected own transfer declined',
			'own-transfer-link': 'Linked as counter-booking (own transfer)',
			'swap-link': 'Linked as swap',
			'migration-link': 'Linked as token migration',
			'migration-unlink': 'Token migration removed',
			'manual-rate': 'Rate entered by hand',
			'manual-rate-origin': 'Origin of a rate by hand entered',
			'swap-value-from': 'Swap valued from one side',
			'swap-receipt': 'Receipt for both sides of the swap',
			'swap-not': 'No swap (suggestion declined)',
			'swap-unlink': 'Swap link removed',
			'refund-link': 'Linked as refund',
			'prepaid-on': 'Kept as prepaid account',
			'share-created': 'Share for an assistant created',
			'share-revoked': 'Share for an assistant revoked',
			'prepaid-off': 'No longer kept as prepaid account',
			'not-refund': 'Marked as “not a refund”',
			'transfer-receipt-kept': 'Receipt of a transfer confirmed',
			'company-name': 'Company name adopted',
			'not-company-name': 'Account holder not adopted as a company name',
			'own-iban': 'IBAN adopted as an own account',
			'not-own-iban': 'IBAN marked as not ours',
			'receipt-duplicate': 'Receipt set aside as duplicate',
			'receipt-set-aside': 'Receipt set aside',
			'receipt-private': 'Receipt set aside as private',
			'receipt-restore': 'Receipt taken back in',
			'needs-receipt': '“No receipt needed” withdrawn',
			'booking-kind': 'Said what one booking was',
			'conflict-settled': 'Changed on two devices at the same time: version chosen',
			'booking-kind-cleared': 'Answer for one booking undone',
			'confirm-sender': 'Sender released',
			'scam-cleared': 'Scam suspicion marked as unfounded',
			'mail-trash': 'Mail moved to the bin',
			'upload-link': 'Receipt uploaded and linked to this payment',
			'receipt-moved': 'Receipt moved here from another payment',
			eigenbeleg: 'Eigenbeleg created and linked',
			'eigenbeleg-replace': 'Eigenbeleg created again; the old one is kept, marked replaced',
			'aleph-statement': 'Aleph usage proof {number} for {month} created',
			'aleph-statement-corrected': 'Aleph usage proof {number} for {month} issued, as a correction',
			'ledger-from-chart': 'Ledger accounts taken from the chart of accounts',
			'filecoin-pay-statement': 'Filecoin Pay usage statement {number} for {month} created',
			booking: 'Account adopted',
			bookings: 'Automatic accounts adopted',
			'fee-group': 'Network fees {month} confirmed on one account',
			'fee-group-undone': 'Network fees {month}: confirmation undone',
			'akash-statement': 'Akash usage statement {number} for {month} created',
			'consumption-eigenbeleg': 'Consumption Eigenbeleg {number} for {month} created',
			'fee-rule-applied': 'Network fees booked to an account by the rule',
			'loan-mark': 'Marked as a loan',
			'loan-unmark': 'Loan mark taken back',
			'outlay-repayment-link': 'Linked as a repayment of outlays',
			'outlay-repayment-unlink': 'Repayment of outlays unlinked',
			'payroll-doc': 'Payroll document linked to the wage payments',
			'payroll-doc-undo': 'Payroll document unlinked',
			'private-mark': 'Marked as private (paid by mistake)',
			'private-unmark': '“Private (paid by mistake)” taken back',
			'private-repayment-link': 'Linked as the settlement of a private payment',
			'private-repayment-unlink': 'Settlement of a private payment unlinked',
			takeover: 'Take-over of an account recorded',
			'takeover-undo': 'Take-over of an account taken back',
			'travel-advance': 'Marked as a travel advance',
			'travel-advance-undo': 'Travel advance taken back',
			'travel-payout-link': 'Linked as the payout of a travel expense statement',
			'travel-payout-unlink': 'Payout of a travel expense statement unlinked',
			'travel-statement': 'Travel expense statement {number} for {month} created',
			answer: 'Question answered: {choice}'
		},
		source: {
			hibiscus: 'Hibiscus',
			camt: 'CAMT import',
			card: 'Credit card',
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
			'crypto-ledger': 'crypto-ledger import'
		},
		technical: [
			'Every entry is a record in the sealed OrbitDB collection events (AES-GCM like all the others): kind, time, the IDs of receipt, payment, link or question, and numbers – model, duration, tokens, redactions per kind, hits. No token, no key, no receipt text.',
			'It is written by the action itself: syncing, CAMT import, email fetch, reading, matching and every decision. An automatic matching run that changes nothing writes no entry; one started by you always does.'
		]
	},
	booking: {
		takeoverLoan: {
			ready:
				'This take-over was recorded before the loan account was saved – that is why it has no account yet. It is proposed here now: take it over with “{confirm}”.',
			missing:
				'This take-over was recorded before the loan account was saved – that is why it has no account yet. Save it first; then it is proposed here and you take it over.',
			link: 'Settings → Bookkeeping → Loans'
		},
		vatPair: {
			title: 'Fee and VAT belong together',
			titleConfirmed: 'Fee and VAT: booked as a pair',
			sum: 'Fee {fee} + {rate} % VAT {tax} = {gross} gross',
			toTax: 'To the VAT booking of {date} ({amount})',
			toFee: 'To the fee booking of {date} ({amount})',
			how: 'How the pair is booked',
			mode: {
				gross: 'One booking, {gross} gross, on {fee} with {key} – DATEV takes out the input VAT',
				separate: 'Two bookings: fee on {fee}, tax on {tax}, both without a BU key',
				expense: 'Both as expense on {fee}, without a BU key'
			},
			booked: {
				gross: 'One booking in the DATEV export: gross, with the input VAT key.',
				separate:
					'Two bookings in the DATEV export: the fee as expense, the tax on the input VAT account.',
				expense: 'Both as expense, without a key (no input VAT deduction).'
			},
			adviser: 'One gross booking or two bookings: check with the tax adviser.',
			smallBusiness: 'The books deduct no input VAT (small business): both lines are expense.',
			confirm: 'Confirm as a pair',
			dismiss: 'Not a pair',
			lift: 'Undo the pair'
		},
		ai: {
			ask: 'Suggest an account',
			asking: 'Asking the language model …',
			hint: "Your bridge's language model reads the payment, the receipt, the accounts you have taught and {chart}, and suggests up to two accounts from it. Nothing is taken until you take it.",
			chart: 'your chart of accounts',
			skr03: 'the SKR 03 list',
			none: 'The language model found no fitting account.',
			take: 'Use',
			confidence: { high: 'sure', medium: 'likely', low: 'unsure' },
			sent: 'Sent to the language model'
		},
		feeRule: {
			apply: 'Use for all network fees',
			applyTitle:
				'Every network fee of your wallets takes this account, future ones too – instead of confirming each. Can be lifted.',
			byRule: 'By the rule for all network fees: {account}.',
			active: 'Rule on: all network fees go to {account}.',
			lift: 'Lift the rule',
			applied: '{count} network fees confirmed.',
			lifted: 'Rule lifted; {count} network fees are without an account again.'
		},
		title: 'Account',
		intro:
			'Which account this payment is booked to (contra account, SKR 03) and with which BU key. The app suggests, you confirm – only what you have confirmed gets exported.',
		suggestion: 'Suggestion',
		source: {
			loan: 'loan, the loan account from the settings – clarify with your tax adviser',
			'loan-interest':
				'interest paid on a loan, against the accrued interest from the settings – clarify with your tax adviser',
			payroll: 'by the kind of payment (wage, wage tax, contributions, tax)',
			transfer: 'Own transfer',
			swap: 'Swap, through cash in transit',
			fee: 'Bank fee',
			reward: 'Staking or earn reward, account from the settings – check with the tax adviser',
			'cloud-credits':
				'Aleph credits bought, account from the settings – check with the tax adviser',
			private: 'Private (paid by mistake), by legal form',
			travel: 'travel costs, by kind and legal form – check with the tax adviser',
			learned: 'learned',
			learnedFrom: 'learned from {vendor}',
			confirmed: 'confirmed',
			none: 'No suggestion – pick an account from the list or enter a number.'
		},
		account: 'Contra account',
		accountPlaceholder: 'Number or name, e.g. 4930 or office',
		ownNumber: 'Own account number, not in the catalogue',
		notInChart: 'Not in your chart of accounts – check that the account exists in your bookkeeping',
		chartNote:
			'Suggestions from your imported chart of accounts ({count} accounts). Which account is right is for you to decide with your tax advisor.',
		taxKey: 'BU key',
		taxKeyPlaceholder: 'empty = none',
		share: {
			label: 'Private share',
			account: 'on account',
			none: 'Empty: the whole payment is business.',
			parts: 'business {business}, private {private} on {account} – two bookings in the export',
			via: {
				learned: 'as last time with this vendor',
				landline: 'rule for landline and fixed internet',
				mobile: 'rule for mobile'
			}
		},
		taxKeyNone: 'no key',
		taxKeyUnknown: 'No meaning is on record for this key.',
		// A key the books' settings give a role (Einstellungen → DATEV).
		taxKeyRole: {
			input19: 'Input VAT 19 %',
			input7: 'Input VAT 7 %',
			output19: 'VAT 19 %',
			output7: 'VAT 7 %',
			reverseCharge: '§ 13b UStG (reverse charge): 19 % input VAT and 19 % VAT'
		},
		// DATEV's standard keys (booking/tax-key-names.js).
		taxKeyName: {
			2: 'VAT 7 %',
			3: 'VAT 19 %',
			8: 'Input VAT 7 %',
			9: 'Input VAT 19 %',
			11: 'Tax-free intra-Community supply',
			18: 'Intra-Community acquisition: 7 % input VAT and 7 % VAT',
			19: 'Intra-Community acquisition: 19 % input VAT and 19 % VAT',
			40: 'Lifts the account’s automatic tax',
			91: '§ 13b UStG (reverse charge): 7 % input VAT and 7 % VAT',
			94: '§ 13b UStG (reverse charge): 19 % input VAT and 19 % VAT'
		},
		taxVia: {
			vat19: 'From the receipt: VAT 19 %',
			vat7: 'From the receipt: VAT 7 %',
			'reverse-charge': 'From the receipt: §13b (reverse charge) – check with your tax advisor',
			'reverse-charge-income':
				'Receipt with reverse charge on income – no key, check with your tax advisor',
			'no-vat': 'The receipt shows no VAT – no key',
			'other-rate': 'The receipt has {rate} % – not a German rate, please check yourself',
			mixed: 'The receipt has several tax rates – please check yourself',
			'no-receipt': 'No receipt, so no key from the receipt',
			automatic: 'Automatic account: the VAT is built into the account, no BU key',
			learned: 'Learned from the vendor',
			confirmed: 'Confirmed',
			none: 'Without VAT'
		},
		confirm: 'Confirm',
		confirmChange: 'Confirm change',
		off: {
			empty: 'Enter an account or pick one from the list – then it can be confirmed.',
			invalid: 'Account, tax key or private share are not valid like this – please check.',
			unchanged:
				'Nothing changed: change the account, tax key or share, then the change can be confirmed.'
		},
		confirmed: 'Confirmed: {account} · {key} · on {date}',
		keyValue: 'BU {key}',
		keyNone: 'no BU key',
		notConfirmed: 'Not confirmed yet – without a confirmed account this month cannot be exported.',
		invalidAccount: 'An account has 4 to 8 digits.',
		invalidKey: 'A BU key has up to 4 digits.',
		aiLearnedAccount: 'booked so far for {vendors}',
		catalogueNote:
			'The account list is a starting point based on SKR 03 – which account is right is for you to decide with your tax advisor.',
		technical: [
			'The confirmation is stored on the payment itself: booking = { account, taxKey, confirmedAt }, sealed like every record.',
			'Suggestions in this order: own transfer → 1360, bank fee → 4970 (both without a key), otherwise the account you last gave this vendor (partners: account, taxKey – via the vendor on the receipt or the counterparty on the bank statement).',
			'The BU key comes from the read receipt: VAT 19 % → 9 (income 3), 7 % → 8 (income 2), reverse_charge → 94; the keys can be changed under Settings → Bookkeeping. None of this asks a language model – only "✦ Suggest an account" asks your bridge\'s language model, on your click (POST /booking/assist); the text is redacted unless the model runs on your computer or in an attested enclave (TEE).'
		]
	},
	export: {
		title: 'Export',
		yearEnd: {
			hint: 'This month ends the fiscal year: the write-down and write-up of the crypto holdings at {date} (holdings list) go into the booking batch on download once closing rates and accounts are set. The accounts are your tax adviser’s call.',
			added:
				'Plus {count} bookings of the write-down/write-up at the balance-sheet date (receipt {number}).',
			left: 'Without the write-down/write-up at the balance-sheet date ({number}): {why}',
			failed: 'Without the write-down/write-up at the balance-sheet date: {error}'
		},
		intro:
			'Once a month: the bookings as a DATEV booking batch for your bookkeeping and the receipts as PDF, together in one ZIP file. It is created only here in the browser and downloaded to your device – nothing goes to a server.',
		empty: 'No payments yet – without them there is nothing to export.',
		emptyLink: 'Upload a bank statement or connect the bank',
		month: 'Month',
		summary:
			'{bookings} bookings · {lines} in the booking batch · {receipts} receipts and {statements} bank statements in the ZIP',
		settings:
			'Advisor number {consultant} · Client number {client} · Financial year from {fiscal} · Ledger account length {length}',
		settingsLink: 'change under Settings',
		withStatements: 'Include account statements (one PDF per account with bookings this month)',
		scope: {
			label: 'Bookings',
			all: 'All bookings',
			crypto: 'Crypto bookings only',
			bank: 'Without crypto',
			cryptoHint:
				'Only wallets and exchange accounts – for a bookkeeping program that reads the bank accounts itself. An own transfer between a bank and a wallet or exchange is in it on the crypto side against Geldtransit (SKR 03: 1360); book the bank’s side against the same Geldtransit account and it evens out.',
			bankHint:
				'Only the bank accounts, without wallets and exchange accounts. An own transfer between a bank and a wallet or exchange is in it on the bank side against Geldtransit (SKR 03: 1360); book the wallet’s or exchange’s side against the same Geldtransit account and it evens out.'
		},
		collectFees:
			'Network fees an Akash usage statement covers as one collective booking per wallet account (the statement lists each)',
		withoutStatementsHint:
			'Without statements, the receipt field stays empty for bookings without a receipt of their own – fees, own transfers, rewards: their receipt would be the statement.',
		withSuspense: 'Export bookings without an account onto the suspense account {account}',
		invoiceBookings:
			'Invoice and payment apart (settings): an invoice before its payment goes into its month’s stack on its date against creditors {creditor} or debtors {debtor}, the payment on its day.',
		withSuspenseHint:
			'The suspense account carries no input VAT and no expense account: the VAT return and the profit are right only once it is re-booked, and it must be empty by the year-end. Which account, and who re-books, is for you and your tax advisor to agree.',
		unreconciled:
			'Not reconciled: {accounts}. The closing balance does not match the bookings – a movement is missing, or a booking was deleted. The statement gives the difference.',
		checks: 'Before the export',
		check: {
			beforeTakeovers:
				'{count} bookings from before their account was taken over are not in the export: they do not belong in the company’s books.',
			fakeTokens:
				'{count} fake-token entries (address poisoning) are not in the export: nothing moved, they need neither an account nor a rate.',
			tests:
				'Export test bookings too ({count}) – the package is then called TEST_…, for trying the export, not for the books.',
			sampleMixed:
				'The books have sample data beside real bookings – no export like this. Remove the sample data at the top.',
			sampleAll:
				'This month consists of sample data. The package is named BEISPIEL_… and is no bookkeeping.',
			unpriced:
				'{count} crypto bookings without a rate – without a euro amount nothing goes into the export. Enter the rate on the booking.',
			rateOrigin:
				'{count} crypto bookings at a rate by hand without its origin – the export works all the same. Add on the booking where the rate comes from.',
			notInEuros:
				"{count} bank bookings in another currency without a euro value – nothing goes into the export like this. Synchronise the account again under Integrations → Bank: each booking is then valued at its day's rate.",
			unassignedOk: 'Every booking has a confirmed account.',
			unassigned: '{count} bookings without a confirmed account – no export until they have one.',
			suspense:
				'{count} bookings go onto the suspense account {account} – they must be re-booked in the bookkeeping.',
			autoConfirm: 'Confirm accounts for own transfers, bank fees and travel statements ({count})',
			autoConfirmHint:
				'Confirms 1360 for own transfers and swaps, 4970 for bank fees and a travel statement’s accounts (by kind and legal form, check with the tax adviser) – the same suggestions as in the payment, with one click for all.',
			ledgerOk: 'Every bank account has its ledger account.',
			noLedger: 'Ledger account missing for {list} – enter it under Settings → Bookkeeping.',
			noBankAccount: '{count} bookings belong to no bank account in the books.',
			missingReceiptOk: 'Every booking has a receipt or a reason why none is needed.',
			invoiceEarlier:
				'{count} payments of this month belong to invoices of an earlier month: their invoice booking is in that month’s export. If it went out before the payment was linked and its account confirmed, export it again.',
			invoicePending:
				'{count} invoices of this month are paid later, but the payment has no confirmed account yet: their invoice booking is missing from this stack until it has one.',
			leftOut:
				'{count} crypto bookings up to this month without a valid quantity or value are not counted in the holdings: acquisition costs and results of their asset are computed without them. Open the booking and correct it.',
			realisedHeld:
				'{count} crypto disposals with an exchange gain or loss: their booking waits until its accounts have been saved once.',
			realisedUnknown:
				'{count} crypto disposals without a known acquisition cost (something came in without a rate, or more went out than was booked): their exchange gain or loss is not booked. Belege does not guess a cost – add the missing rate or check the bookings.',
			transferUnknown:
				'{count} own crypto transfers without a known acquisition cost (something came in without a rate, more went out than was booked, or the counter-booking does not count as a transfer in the holdings): they are not in the booking batch. An own transfer is booked at the acquisition cost of the units it moves, not at the day’s value, and Belege does not guess a cost – add the missing rate or check the bookings, then export the month again.',
			transferElsewhere:
				'{count} own transfers with one side confirmed on another account than Geldtransit ({account}): a crypto transfer stands there at the acquisition cost of the units it moves, not at the day’s value, and the other side stays open on Geldtransit. If it is a transfer, set the account to Geldtransit; if it is none, undo the link between the two bookings.',
			tradeOpen:
				'{count} disposals from a trade whose other side is not in the books: they went out at acquisition cost like a transfer, and no exchange gain or loss is known. Add the exchange’s other account (euros or the other asset) to the books, and Belege works out the result.',
			loanSplitHeld:
				'{count} loan payment(s) with an interest part, but the account of accrued interest is not saved: the whole payment goes to the loan account. Save the account under Settings → Bookkeeping → Loans to the company.',
			transitAtValue:
				'{count} crypto bookings are on Geldtransit ({account}) but were not recognised as an own transfer: they keep their day’s value, a disposal with an exchange gain or loss, a receipt as an acquisition. If it is a transfer between two own accounts, link the two bookings – then it stands at acquisition cost.',
			openTransit:
				'{count} own transfers whose other side is not in the books – Geldtransit ({account}) stays open by their amount until the other account is booked. Import that account’s statement, or book its side in the bookkeeping.',
			missingReceipt:
				'{count} bookings without a receipt and without “No receipt needed” – the export works, but check them.',
			unlinkedOk: 'No receipt from this month is left over.',
			unlinked:
				'{count} receipts from this month are not linked to any payment – they are not in this ZIP. Most were paid in another month (link them there) or from an account that is not in the books.',
			cancelled:
				'{count} receipts from this month belong to cancelled invoices without a payment: invoice and cancellation document cancel out. They go into the ZIP and the overview, not into the booking batch.',
			cancelledPaid:
				'{count} cancelled invoices from this month have a payment: money was received that you may have to refund.',
			copies:
				'{count} receipts from this month are copies of receipts already linked and do not count as open – sort them out as duplicates under Belege.',
			conflicts:
				'{count} records of this month were changed on two devices at the same time – first choose which version counts.',
			unverifiedOk: 'No receipt is waiting for the sender check.',
			unverified: '{count} receipts with an unconfirmed sender – they are not included in the ZIP.',
			more: '… and {count} more'
		},
		open: 'open',
		record: {
			same: 'Last exported on {date}: {lines} lines. The month is unchanged since – a new export holds the same lines.',
			changedTitle: 'This month has changed since the export of {date}',
			changedIntro:
				'A new export would hold something else than the one of {date}: {added} new, {changed} changed, {removed} gone. Belege locks nothing – you decide whether to export again or leave it. Every export stays on record.',
			again:
				'A new export is always the whole batch. Before importing again, delete the old batch in DATEV – possible only while it is not locked (festgeschrieben); otherwise every line is there twice. If it is locked, settle the correction with your tax adviser.',
			what: { added: 'New', removed: 'Gone', changed: 'Changed' },
			field: {
				date: 'Date',
				amountCents: 'Amount',
				account: 'Account',
				contra: 'Contra account',
				taxKey: 'BU key',
				receipt: 'Belegfeld 1',
				rest: 'Posting text or other fields'
			},
			empty: 'empty',
			kind: {
				booking: 'Booking',
				result: 'Realised gain/loss',
				yearEnd: 'Booking at the balance-sheet date'
			},
			reason: {
				method: 'The cost method was changed.',
				earlier: 'A booking with an earlier date came into the books after the export.',
				rate: 'The booking’s rate was changed.',
				valuation: 'Rates or holdings before it have changed.',
				loan: 'The loan’s movements, rate or day count changed.',
				settings: 'A setting of the export was changed.',
				accounts: 'The accounts were changed.',
				bookingAdded: 'The booking came into the books after the export.',
				bookingDeleted: 'The booking was deleted.',
				fakeToken: 'The booking belongs to a fake token and is no longer in the export.',
				sameSymbol:
					'Several tokens have this symbol. Each token now has its own acquisition cost, or you joined or separated tokens.',
				takeover:
					'The booking lies before the take-over of its account and is no longer in the books.',
				transferCost:
					'An own crypto transfer is booked at the acquisition cost of its units, no longer at the day’s value; both sides carry the same amount.',
				transferSide: 'The booking is now contained in the line of its counter-booking.',
				decimals:
					'The exchange and the wallet keep this asset with different numbers of decimals. Earlier versions therefore left out some of the bookings; now all of them count, and acquisition costs and results change.'
			},
			settings: 'Settings changed since the export: {list}.',
			setting: {
				method: 'cost method',
				holdingsScope: 'valuation per asset or per wallet',
				realised: 'accounts for realised gain and loss',
				valuation: 'accounts for write-down and write-up',
				fx: 'accounts for exchange differences',
				loans: 'Interest accounts, default rate and opening balances of the loans',
				transit: 'Geldtransit',
				suspense: 'suspense account',
				invoiceBookings: 'invoice and payment as two bookings',
				statements: 'account statements',
				collectFees: 'network fees as one booking',
				accountLength: 'account length',
				fiscalYearStart: 'start of the fiscal year'
			},
			yearEndLater:
				'The bookings at the balance-sheet date are compared at the download: they need the closing rates.',
			yearEndStop:
				'Nothing downloaded: the bookings at the balance-sheet date differ from the last export. Look at the differences – another click exports all the same.',
			noRecord:
				'This month was exported on {date} already. What that export held was not kept at the time; comparing starts with the next export.',
			otherPackage:
				'This month was exported already, but with another choice of bookings. Only like is compared with like.',
			history: 'Exports of this month ({count})',
			historyLine: '{date} · {scope} · {lines} lines · SHA-256 {digest}',
			historyOld: '{date} · {lines} lines · no record',
			historyTests: 'with test bookings',
			historyHint:
				'SHA-256 is the checksum of the file EXTF_Buchungsstapel in the ZIP: it tells which file belongs to which export. The records are kept sealed in the books and are never replaced.',
			exportAgain: 'Export again'
		},
		download: 'Download DATEV export',
		building: 'Creating ZIP …',
		done: 'Downloaded: {file} – {bookings} bookings, {receipts} receipts, {statements} bank statements.',
		loanLines:
			'With {count} interest booking(s) for loans to the company, the loan account as PDF under “Darlehen/”.',
		loanHeld: {
			intro: 'Interest on loans to the company is held back:',
			'no-rate': '{name}: no interest rate set',
			unpriced: '{name}: a booking without a rate of exchange',
			accounts: '{name}: interest expense and accrued interest are not saved as accounts',
			toLoans: 'To the loan page',
			toAccounts: 'To the loan accounts'
		},
		loanHint:
			'With this month the fiscal year’s interest on loans to the company goes into the export: {count} booking(s), {amount}.',
		fxLines:
			'Plus {count} booking(s) of the exchange difference of foreign-currency accounts at the balance-sheet date.',
		fxSkipped: '{count} exchange difference(s) without a booking – reasons on the “Holdings” page.',
		fxHeld:
			'Without the exchange difference of foreign-currency accounts: their accounts are not saved yet (Settings → Bookkeeping (DATEV)).',
		yearEndAccounts: {
			held: 'Held back until the accounts have been saved once in the settings: {kinds}.',
			link: 'Accounts in Settings → Bookkeeping (DATEV)'
		},
		blocked: 'Sort out the items marked in red first.',
		failed: 'The export failed: {error}',
		// Draft (#1053): notice and noticeFile for the lawyer's review before they are final.
		notice: {
			title: 'The DATEV export is still in development.',
			text: 'It is not checked for every constellation and not certified by DATEV. Check the ZIP and, after the import into DATEV, the bookings for completeness and correctness yourself, or have your tax adviser check them. Please report errors to {mail}.',
			ack: 'I will check the export myself before I pass it on.',
			needed: 'First confirm that you will check the export yourself.'
		},
		report: {
			button: 'Report an error',
			hint: 'Opens your mail program with the month, the app version and the counts of the checks – no amounts, names or purposes. What you add is up to you.',
			subject: 'DATEV export {month} – error',
			body: 'Month: {month}\nApp version: {app}\nBookings: {bookings}\nChecks: {unassigned} without an account, {unpriced} without a rate, {missingReceipt} without a receipt, {unlinked} receipts left over, {unverified} senders unconfirmed, {suspense} on the suspense account\n\nWhat is wrong?\n'
		},
		noticeFile: {
			name: 'NOTICE.txt',
			heading: 'NOTICE ON THE DATEV EXPORT',
			month: 'Month',
			exported: 'Exported at',
			app: 'App version',
			acknowledged: 'Notice confirmed at',
			version: 'Notice version',
			unknown: 'unknown'
		},
		consumption: {
			title: 'Self-issued receipts for consumption',
			intro:
				'Where a prepaid balance pays for services and nobody writes an invoice – Aleph credits, Filecoin Pay, Akash –, a month’s consumption needs a self-issued receipt (Eigenbeleg). Belege creates it at the month’s close, one per account, and links it to the month’s top-ups.',
			statementCovers:
				'Fees, rewards, swaps, deposits and own transfers are covered by the account statement – they get no self-issued receipt.',
			open: 'The month is still running. Receipts for consumption are created only after the month has ended, when bookings, rates and usage are settled.',
			read: 'Read consumption',
			reading: 'Reading consumption …',
			readHint:
				'Asks the bridge for the same data as the cards under Integrations; nothing is created yet.',
			noBridge: 'Without a connected bridge the consumption cannot be read.',
			willCreate: 'At the month’s close {count} self-issued receipts will be created:',
			willCreateOne: 'At the month’s close 1 self-issued receipt will be created:',
			toRead: 'To check ({count}) – whether anything was consumed is known only after reading:',
			usage: 'Consumption {amount}',
			usageUnpriced: 'Consumption without a rate',
			covers: 'covers {count} top-ups',
			coversOne: 'covers 1 top-up',
			noUsage: 'no consumption – no receipt needed',
			incomplete: 'History incomplete – not automatic, check it on the card first',
			failed: 'not read: {error}',
			notAuto: 'Not automatic:',
			gap: 'Balance differs from the bookings ({accounts}). Reconcile the wallet first.',
			reused: 'Already created, reused:',
			toLink: 'still links {count} top-ups',
			changed:
				'The month’s top-ups changed after {number}. Belege does not replace it by itself – correct it on the card or leave it.',
			create: 'Create {count} self-issued receipts',
			createOne: 'Create 1 self-issued receipt',
			link: 'Link the reused ones',
			creating: 'Creating …',
			done: '{created} created, {reused} reused, {linked} top-ups linked.',
			cardsLink: 'to the wallets’ usage statements',
			check:
				'{count} self-issued receipts for consumption are not created yet – the export works, but they are missing from the ZIP.',
			chain: { aleph: 'Aleph Cloud', 'filecoin-pay': 'Filecoin Pay', akash: 'Akash' },
			hint: {
				needed: 'Self-issued receipt needed – created at the month’s close',
				neededText:
					'This top-up pays for consumption nobody invoices ({chain}). The month’s export creates the self-issued receipt for the account’s consumption and links it here.',
				open: 'The month is still running; the receipt is created after the month has ended.',
				gap: 'The wallet’s balance differs from the bookings – reconcile it first, then it is created.',
				createNow: 'Create now',
				creating: 'Creating …',
				noUsage: 'Nothing was consumed this month – no receipt needed.',
				made: 'Self-issued receipt {number} created and linked.',
				noBridge: 'Creating it needs the connected bridge.'
			}
		},
		openItems: {
			title: 'Open items',
			intro:
				'Invoices without a payment and payments without their invoice, on the day chosen and by month. An invoice counts from its date until a payment up to that day is linked to it. An advice is no invoice. Nothing is booked here.',
			asOf: 'As of',
			none: 'Nothing is open on {day}.',
			summary:
				'{invoices} invoices without a payment (we owe {payable}, customers owe us {receivable}) · {payments} payments without an invoice',
			monthLine: '{invoices} invoices without a payment, {payments} payments without an invoice',
			payable: 'liability',
			receivable: 'receivable (own invoice)',
			noInvoice: 'no invoice linked',
			adviceOnly: 'only an advice linked, not the invoice',
			invoiceLater: 'invoice dated {day} only'
		},
		crypto: {
			title: 'Crypto movements',
			intro:
				'Every booking of your wallets and exchange accounts in an open format (crypto-ledger, MIT licence) other programs can read and write – with quantity, euro value, rate source and transaction hash. Downloading and reading in happen here in the browser.',
			year: 'Year',
			allYears: 'all years',
			json: 'Download as JSON',
			csv: 'Download as CSV',
			import: 'Read in a crypto-ledger file (JSON)',
			importing: 'Reading …',
			imported:
				'Read in: new {new} · updated {updated} · skipped {skipped} on {accounts} accounts.',
			unpriced:
				'{count} without a rate – the euro amount stays open until you enter it on the booking.',
			left: 'Not read in, as Belege does not read it yet: {list}.',
			leftItem: '{account} ({count} movements)',
			done: 'Downloaded: {file} – {movements} movements on {accounts} accounts.',
			technical: [
				'Format crypto-ledger version 1, described as a JSON Schema in schema/crypto-ledger.v1.schema.json (MIT): accounts as CAIP-10 (wallet) or a ccxt exchange id, chains as CAIP-2, assets as CAIP-19 where that is unambiguous.',
				'One movement per booking: the quantity as signed decimal text, fees as movements of their own, the euro value with rate, source and moment as booked; without a rate it is null. Deleted bookings are left out.',
				'The CSV has the same fields, one row per movement, comma as separator, point as decimal mark, UTF-8, CRLF; text a spreadsheet would read as a formula starts with an apostrophe.'
			]
		},
		overview: {
			realised:
				'Realised result of the disposal on {date}: value {value} less acquisition cost {cost} by {method}',
			noReceipt: 'no receipt',
			noFile: 'Receipt {number} without a file (email text)',
			cancelledOrigin: 'cancelled, no payment',
			cancelled: {
				invoice:
					'not in the booking batch: invoice {number}, cancelled by {other} of {date}, cancels out',
				storno: 'not in the booking batch: {number} cancels invoice {other} of {date}, cancels out'
			},
			cancelledCurrency: 'amount in {currency}',
			cancelledSetAside: 'the other document is set aside and in no package',
			mailPdf: 'Receipt {number}: a PDF made from the mail text (the mail had no attachment)',
			zugferd: 'Receipt {number}: e-invoice (ZUGFeRD/Factur-X) – its embedded XML lies beside it',
			xrechnung: 'Receipt {number}: e-invoice (XRechnung) – the XML original lies beside the PDF',
			mailPdfEml:
				'Receipt {number}: a PDF made from the mail (it had no attachment); the mail itself, as received, as .eml beside it',
			transferLine: 'Own transfer, the counter-booking on {date} is included in this line',
			transferScoped:
				'Own transfer via Geldtransit: the counter-booking on {date} ({bank}) is not in this package (it holds {scope} only) – book it there against the Geldtransit account {transit}',
			scope: { crypto: 'crypto bookings', bank: 'bookings without crypto' },
			invoiceLine: 'Invoice of {date} against {account}, paid on {paid}',
			paymentLine: 'Payment of the invoice of {date} via {account}',
			collected:
				'Collective booking: {count} network fees from {from} to {until}, each in the statement',
			transferSide: 'not in the booking batch: included in the counter-booking of {date} ({bank})',
			atCost: 'own transfer at acquisition cost by {method}, not at the day’s value ({value})',
			transferUnknown: 'not in the booking batch: the transfer’s acquisition cost is not known',
			transferElsewhere:
				'recognised as an own transfer, confirmed on account {account} instead of Geldtransit: at acquisition cost against that account',
			partnerElsewhere:
				'the counter-booking is confirmed on another account than Geldtransit: Geldtransit stays open',
			tradeOpen:
				'trade, other side not in the books: sent out at acquisition cost, no result known',
			transitAtValue: 'on Geldtransit, but not recognised as an own transfer: at the day’s value',
			suspense: 'on the suspense account, to be re-booked',
			vatPair: 'fee {fee} and VAT {tax} of {date} as one booking',
			loanPart: { principal: 'loan paid back', interest: 'interest part' },
			share: {
				business: 'business share, {percent} % of the payment',
				private: 'private share, {percent} % of the payment, no input tax'
			}
		},
		technical: [
			'Booking batch in DATEV format EXTF, version 700, category 21, format version 13: header line with 31 fields, column headings, one line per booking with 125 fields; separator “;”, line ending CRLF, character set Windows-1252 (ANSI).',
			'Account = ledger account of the bank account, contra account = the confirmed account, S = money came in, H = money went out (from the bank account’s point of view); receipt date DDMM = booking day, receipt field 1 = receipt number YYYY-MM-NNN, booking text = vendor or counterparty (at most 60 characters).',
			'An own transfer whose counter-booking is in the books goes in once: from the bank account with the lower ledger account against the ledger account of the other.',
			'The ZIP file is created with fflate in the browser; the receipts are opened from the sealed storage for this. The receipt numbers assigned stay on the receipt (exportNumber), a second export assigns the same ones.'
		]
	},
	help: {
		copyCommand: 'Copy command',
		wayOut: {
			unreachable: 'Start the bridge in the terminal:',
			'unknown-device': 'The bridge no longer knows this pairing.',
			hosted: 'Start or unlock the hosted bridge:',
			origin: 'Once in the terminal, then restart the bridge (Ctrl+C, pnpm bridge):',
			mail: 'Set up the mailbox once in the terminal, then restart the bridge:',
			llm: 'Set up the language model once in the terminal, then restart the bridge:',
			hibiscus: 'Set up Hibiscus once in the terminal, then restart the bridge:',
			kraken: 'Set up Kraken once in the terminal, then restart the bridge:'
		},
		wayOutLink: {
			unreachable: 'To the bridge',
			'unknown-device': 'Pair again',
			hosted: 'To the bridge',
			origin: 'To the bridge',
			llm: 'To the AI setup'
		}
	},
	copy: {
		copied: 'Copied',
		selected: 'Selected – copy with Ctrl+C or ⌘C',
		failed: 'Copying not possible',
		clickToCopy: 'Click to copy',
		address: 'Copy address',
		hash: 'Copy tx hash',
		iban: 'Copy IBAN',
		ref: 'Copy reference'
	},
	monthPicker: { month: '{label}: month', year: '{label}: year' },
	reisen: {
		tripBack: '{amount} to pay back',
		title: 'Travel',
		untitled: 'Trip without a destination',
		what: 'Trips with their receipts, meal allowances and mileage, and hospitality bills – per month.',
		adviser:
			'The rates are the German statutory ones. Have them confirmed by your tax adviser before the first real statement.',
		month: 'Month',
		who: 'Person',
		new: 'New trip',
		questions: {
			title: 'Open points in travel: {count}',
			receiptWithoutTrip: 'Travel receipt without a trip: {what}',
			hospitalityIncomplete: 'Hospitality without {missing}: {what}',
			tripWithoutTimes: 'Trip without {lacks} – no allowance can be computed: {what}',
			statementNotPaidOut: 'Statement {number} is not paid out: {amount} open',
			tripIncomplete: 'Trip without {lacks}: {what}',
			lack: {
				start: 'departure',
				end: 'return',
				times: 'times that fit',
				noDestination: 'destination',
				noReason: 'business reason',
				dayTripTooLong: 'a fitting night away',
				mileage: 'complete mileage',
				night: 'lodging for every night',
				gap: 'a ride between all legs',
				endsAbroad: 'a settled end abroad',
				outside: 'all rides within its times'
			}
		},
		proposals: {
			title: 'Proposed by the receipts: {count}',
			what: 'Tickets, hotel invoices, conference and event tickets and the receipts of their days, grouped by date and route – by rules, not by AI. You say what it was: a business trip, business without a trip, or private – then the receipts are set aside as private and a payment from the business account is marked private. Everything can be taken back.',
			event: 'Event in {place}, {from}',
			new: 'Trip to {destination}, {from} – {to}',
			addTo: 'To the trip {trip}',
			route: 'Border crossings from the tickets: {route}',
			countryHint:
				'{receipt}: from {country} on {date}, but no ticket leads there. Across the border by car or on foot? Enter the crossing with its time on the trip.',
			make: 'Make it a trip',
			add: 'Add to the trip',
			dismiss: 'Business, not a trip',
			private: 'Private',
			privateNote: 'Private: trip or event {destination}, {from}',
			elsewhere: 'More proposals in other months: {count}.',
			show: 'Show'
		},
		appointments: {
			title: 'Appointments from invitations: {count}',
			what: 'Invitations with a calendar entry to the accounting address, somewhere to go and on no trip yet. Only title, place and times are kept.',
			make: 'Make it a trip',
			dismiss: 'Not a trip'
		},
		statement: {
			title: 'Statement {month}',
			correctionTitle: 'Correction of {number}',
			what: 'One statement per month: the trips with their receipts, allowances and mileage, and the hospitality bills. It becomes a numbered PDF, kept as a receipt for the payout.',
			traveller: 'Traveller (on the PDF)',
			private: 'Receipts paid privately',
			tip: 'Tips, paid privately',
			advance: 'Paid as an advance already',
			toPayOut: 'Still to pay out',
			owedBack: 'To be paid back by the person',
			outlay: 'Booked as outlays – paid back through the outlay account, not here',
			company: 'Receipts paid by the company (not paid back)',
			noName: 'The PDF needs the traveller’s name.',
			make: 'Make the statement',
			makeHint:
				'Once made, a statement is not changed: a correction is a new one that refers to it.',
			made: '{number}, made on {date}',
			replaced: '{number}, made on {date} – replaced',
			booked: '{count} bookings on {account}.',
			toConfirm: 'Confirm their accounts: {count} open',
			paidOut: 'Paid out.',
			partlyPaid: 'Paid out {paid}, open {open}.',
			overPaid: 'More paid out than settled: {amount}.',
			notPaid:
				'Not paid out yet: {amount}. Link the transfer on the payment (“Pays out travel costs …”).',
			closedHint: 'The PDF is a receipt now and waits for its payout.',
			correct: 'Make a correction',
			check: {
				tripWithoutTimes: 'Trip without times: {what}',
				dayTripTooLong:
					'Trip without a night away across more than one midnight – check the times or the night away: {what}',
				tripWithoutDestination: 'Trip without a destination: {what}',
				tripWithoutReason: 'Trip without a business reason: {what}',
				hospitalityIncomplete: 'Hospitality bill with gaps: {what}',
				receiptWithoutAmount: 'Receipt paid privately without an amount: {what}',
				nothing: 'Nothing to settle this month.',
				noRateAbroad: 'Day abroad without a rate, settled without an amount: {what}',
				advanceExceeds: 'The advance is higher than the costs: the person owes the rest back.',
				lodgingNoRate: 'Night without a rate, no overnight flat rate: {what}',
				lodgingWithHotel:
					'Overnight flat rate and a hotel receipt on the same trip – no night twice: {what}',
				travellerWithoutAccount:
					'This person’s clearing account is missing – enter it under Settings → Travellers.',
				rateNotListed:
					'Country not in the BMF table, Luxembourg’s rate applied – to be clarified with the tax adviser: {what}',
				rateTerritory:
					'Overseas or outlying territory, the mother country’s rate applied – to be clarified with the tax adviser: {what}',
				foreignWithoutRate:
					'Receipt in another currency without a rate – add it on the receipt: {what}',
				familyCar: 'A family member’s car, to be clarified with the tax adviser: {what}',
				foreignCurrency: 'Receipt in another currency, converted into euros: {what}'
			}
		},
		trips: 'Trips',
		receipts: 'receipts: {count}',
		none: 'No trip starts in this month.',
		untimed: 'Trips without times',
		hospitality: 'Hospitality this month',
		deductible: 'deductible {amount}',
		totals: 'This month',
		allowances: 'Meal allowances',
		mileage: 'Mileage',
		hospitalityDeductible: 'Hospitality, deductible part',
		homeLine: 'This month: {trips} trips · open points: {open} · proposals: {proposals}',
		questionsElsewhere: 'Travel has open points too: {count}'
	},
	reise: {
		split: {
			title: 'Split or join',
			hint: 'Between {end} and {start} you were at home by the tickets: split into two trips?',
			end: 'First trip ends',
			start: 'Second trip starts',
			do: 'Split into two trips',
			what: 'Receipts, border crossings, meals, nights and mileage go by their time: before the second starts to the first, from then on to the second. The days between belong to neither.',
			done: 'Split.',
			open: 'To the second trip',
			joinWith: 'Join with',
			join: 'Join into one trip',
			joinWhat:
				'One trip from the earlier start to the later end, with all receipts, border crossings, meals, nights and mileage of both. The other is deleted. Offered: trips of the same person, at most a week apart.',
			joinConfirm:
				'Join this trip with “{trip}”? The other trip is deleted, its receipts come here.',
			saveFirst: 'Save first: the trip is split and joined as saved.',
			locked: 'This trip is on the statement {number}: it is no longer split or joined.'
		},
		mail: {
			search: 'Search the mailbox',
			searching: 'Searching …',
			hint: 'Searches the whole mailbox from {from} to {to} for mails with one of: {words}. Only the hits are read; nothing is taken over before your click.',
			noBridge: 'To search the mailbox, pair a bridge with email (Settings).',
			none: 'Nothing found. Perhaps the receipt came on paper, or in other words.',
			found: 'matches: {what}',
			take: 'Take over as a receipt',
			taken: '{count} receipt(s) taken over and assigned to this trip.',
			elsewhere: '{count} receipt(s) of it are on another trip already and stay there.',
			unread:
				'Not read yet: its sender waits for your confirmation under Belege, or it is an image.',
			nothing: 'No receipt could be taken from this mail.',
			here: 'on this trip',
			inBooks: 'in Belege already'
		},
		review: {
			title: 'Check the trip',
			run: 'Check the trip',
			running: 'Checking …',
			hint: 'Gives the trip to your language model: rides, nights, border crossings, the receipts’ read fields (kind, vendor, day, place) and the open questions – without amounts, numbers, reason and note. Notes only; nothing is changed, assigned or booked.',
			hintLocal:
				'Gives the trip to your language model on this computer: rides, nights, border crossings, the receipts’ read fields (kind, vendor, day, place) and the open questions – unredacted, as nothing leaves the computer; without amounts, numbers, reason and note. Notes only; nothing is changed, assigned or booked.',
			hintEnclave:
				'Gives the trip to your language model in the attested enclave: rides, nights, border crossings, the receipts’ read fields (kind, vendor, day, place) and the open questions – unredacted, only the verified enclave can read it; without amounts, numbers, reason and note. Notes only; nothing is changed, assigned or booked.',
			notes: 'Notes from the AI',
			none: 'The AI found nothing that does not fit.',
			about: 'about: {list}',
			dismiss: 'Dismiss'
		},
		checks: {
			title: 'Questions about this trip',
			hint: 'What does not add up by the receipts – by rules, not by AI. Nothing changes by itself; “Passt so” asks no more and holds once saved.',
			night:
				'Night of {date} without lodging: is a receipt missing, or was it a night on a train or plane?',
			gap: 'Between {to} (arrived {at}) and {from} (left {dep}) a ride is missing – by car, on foot, or a ticket missing?',
			endsAbroad:
				'The last ride ends in {place} ({at}). Where does the business trip end? What comes after is private.',
			before: 'The ride of {vendor} on {at} lies before the trip’s departure.',
			after: 'The ride of {vendor} on {at} lies after the trip’s return.',
			endHere: 'Trip ends there',
			ok: 'Passt so'
		},
		outlayHint:
			'Receipts booked as outlays are owed to you on the account “Auslagen Geschäftsführung”: a transfer to you is linked there as their repayment. For a receipt to be paid back with this trip, undo the outlay on the receipt (“Auslage rückgängig machen”) – it then counts in “Zu erstatten”.',
		paidOutlay: 'booked as an outlay',
		ratesWanted: 'Receipts in another currency without a rate: {count}',
		ratesFetching: 'Fetching rates …',
		ratesFetch: 'Fetch rates',
		ratesNoBridge:
			'No bridge paired: pair one under Integrationen, or enter the rate on the receipt by hand.',
		rateOffer: '{original} → {amount} (1 EUR = {rate} {currency}, {source}, {day})',
		rateNone:
			'no rate for {currency} on {day} – enter it on the receipt by hand, for instance from the statement.',
		ratesTake: 'Take them ({count})',
		ratesCancel: 'Discard',
		headFromTickets: 'From the tickets: {what}',
		headDestination: 'destination {place}',
		headStart: 'departure {at}',
		headEnd: 'back {at}',
		headStartEarlier: 'departure {at} instead of {was}',
		headEndLater: 'back {at} instead of {was}',
		paidWith: 'by the company (payment of {date})',
		reread: 'Read the trip’s receipts again ({count})',
		rereading: 'Reading … {done}/{count}',
		rereadResult: {
			done: 'Read again. Could not be read: {failed}. Border crossings from the tickets are under Abroad.',
			noBridge: 'No bridge paired: pair one under Integrationen, then try again.',
			busy: 'A reading is running already. Try again when it is done.'
		},
		title: 'Trip',
		back: '← All trips',
		missing: 'This trip does not exist (any more).',
		head: 'Trip',
		destination: 'Destination',
		reason: 'Business reason',
		start: 'Left',
		end: 'Back',
		place: 'Place of activity',
		placeHint: 'A customer or a site: for the three-month rule.',
		overnight: 'Night away',
		overnightAuto: 'If it spans days',
		overnightYes: 'Yes',
		overnightNo: 'No, back across midnight',
		note: 'Note',
		abroad: 'Abroad',
		abroadHint:
			'Each border crossed, with the time and the country code (AT, FR …). The rates come from the year’s BMF letter (from 2025 on); where a city has rates of its own, pick it.',
		stopAt: 'From',
		stopCountry: 'Country',
		stopCity: 'Place',
		stopCityRest: 'rest of the country',
		stopUnknownCountry: 'unknown country code',
		remove: 'Remove',
		addStop: 'Add a border crossing',
		routeFromTickets: 'From the tickets: {route}',
		routeTake: 'Take them',
		countryHint:
			'{receipt} is from {country} on {date}, but by the border crossings you were not there then. Across the border by car or on foot? Enter the crossing with its time.',
		meals: 'Meals provided',
		nights: 'Nights without a hotel invoice',
		nightsHint:
			'Employees only: for a night without an invoice the company may pay the flat rate (20 € in Germany, abroad the BMF letter’s rate). Tick only nights there is no hotel receipt for.',
		night: 'Night from {date}',
		lodging: 'Overnight flat rates',
		appointments: 'Appointments on these days, from invitations',
		appointmentTake: 'Take it as the reason',
		breakfastProposal: 'The hotel invoice includes breakfast on: {days}.',
		breakfastTake: 'Mark it',
		mealsHint:
			'A breakfast in the hotel invoice or a meal paid by someone else cuts the day’s allowance.',
		day: 'Day',
		meal: { breakfast: 'Breakfast', lunch: 'Lunch', dinner: 'Dinner' },
		mileage: 'Mileage',
		mileageHint: 'The route is the record: date, from, to, reason and km.',
		line: 'Mileage line',
		lineDate: 'Date',
		lineFrom: 'From',
		lineTo: 'To',
		lineReason: 'Reason',
		lineKm: 'km (one way)',
		lineVehicle: 'Whose vehicle',
		vehicle: {
			own: 'My own',
			family: 'A family member’s',
			rental: 'Rental',
			company: 'Company car'
		},
		lineType: 'Type',
		vehicleType: { car: 'Car', motorcycle: 'Motorcycle or moped', bicycle: 'Bicycle' },
		lineRoundTrip: 'There and back',
		lineOwner: 'Owner',
		lineOwnerPlaceholder: 'e.g. spouse, parent',
		lineCostBearer: 'Who bears its running costs',
		refused: {
			rental: 'No mileage for a rental: the rental and the fuel are receipts.',
			company: 'No mileage for a company car: the company already bears its costs.',
			noFlatRate: 'No flat rate for this vehicle: its actual costs, with receipts.',
			noKm: 'No km yet.'
		},
		lineResult: '{km} km × {rate} = {amount}',
		familyCarFlag:
			'Someone else’s vehicle – to be clarified with the tax adviser whether the flat rate may be paid back.',
		addLine: 'Add a mileage line',
		save: 'Save',
		saved: 'Saved.',
		problems: {
			noTraveller: 'No traveller.',
			noDestination: 'No destination yet.',
			noReason: 'No business reason yet.',
			noTimes: 'No times yet: no allowance can be computed.',
			endBeforeStart: 'Back before it left.',
			dayTripTooLong:
				'No night away, but across more than one midnight: no allowance can be computed. Check the times or the night away.',
			mileage: {
				noKm: 'A mileage line without km.',
				noDate: 'A mileage line without a date.',
				noReason: 'A mileage line without a reason.'
			}
		},
		allowance: 'Meal allowance',
		dayKind: { full: 'full day', partial: 'arrival, departure or > 8 h', none: 'none' },
		dayReason: {
			under8h: '8 hours or less',
			countedOnOtherDay: 'counted on the other day',
			noRate: 'no rate for this day',
			threeMonthRule: 'three-month rule'
		},
		cut: 'meals provided −{amount}',
		noRateAbroad:
			'Days abroad without an amount: Belege has no BMF letter for these days (rates from 2025 on).',
		receipts: 'Receipts of this trip',
		noReceipts: 'No receipt yet. On a receipt, “To a trip …” assigns it.',
		sum: 'What the trip comes to',
		paidPrivately: 'Receipts paid privately',
		paidByCompany: 'Receipts paid by the company',
		toPayBack: 'To pay back',
		toYou: 'To you in all – with the outlays',
		noRate: 'rate missing',
		ratesMissing:
			'Receipts in another currency without a rate: {count} – not counted. Add a rate on the receipt.',
		total: 'Total cost of the trip',
		sumHint:
			'To pay back: allowances, mileage and privately paid receipts with tips. The total adds the receipts booked as outlays and those the company paid. “To you in all” is “To pay back” and the outlays together: what you get back from the statement and the outlay account.',
		delete: 'Delete this trip',
		deleteConfirm: 'Delete this trip? Its receipts stay and are no longer assigned to it.'
	},
	// Crypto holdings at the balance-sheet date (#1193, routes/bestaende).
	tagessalden: {
		title: 'Daily balances',
		back: 'To payments',
		intro:
			'Every wallet and exchange account with its balance at the end of a day, from the bookings, in euros at the day’s rate – checked against the balances the sources reported. A day before an account’s first booking has no balance: where the account is established not to have existed yet, nothing is missing; otherwise history may be missing.',
		date: 'Date',
		dayEnd: 'End of the day: {local} ({zone}) = {utc}',
		zoneNote: 'The time zone is that of the balance-sheet date (Crypto holdings → Settings).',
		total: 'Total',
		totalIncomplete: 'Total (without the accounts lacking a rate)',
		empty: 'No crypto account has a balance on this date.',
		csv: 'CSV of this date',
		col: {
			account: 'Account',
			balance: 'Balance',
			change: 'Change on the day',
			rate: 'Rate EUR',
			value: 'Value EUR',
			check: 'Check',
			date: 'Day',
			bookings: 'Bookings'
		},
		check: {
			ok: 'matches {source}',
			off: 'differs by {difference} from {source}',
			none: '—'
		},
		carried: 'rate of an earlier booking',
		rates: {
			loading: 'Asking for rates … {done} of {count}',
			paused: 'The network is paused: values only where the books have the day’s rate.',
			'no-bridge': 'No bridge connected: values only where the books have the day’s rate.'
		},
		without: {
			summary: '{count} accounts have no balance on {date}',
			summaryOne: '1 account has no balance on {date}',
			'before-first':
				'no balance yet – first booking on {first}; since when the account exists is not established',
			'no-bookings': 'no booking at all',
			'history-missing':
				'History missing: the account exists since {start} ({source}), the first booking is of {first}',
			'history-missing-none':
				'History missing: the account exists since {start} ({source}), but it has no booking',
			'no-rate': 'no rate for this day – no value in euros'
		},
		notYet: {
			summary: '{count} accounts did not exist yet on {date}',
			summaryOne: '1 account did not exist yet on {date}',
			item: 'since {start} ({source})'
		},
		startSources: {
			takeover: 'take-over',
			chain: 'first transaction on the chain',
			ledger: 'first entry in the exchange’s ledger',
			manual: 'own statement'
		},
		start: {
			open: 'State the start',
			change: 'Change the statement',
			title: 'Since when does {account} exist?',
			intro:
				'For an account whose start no source can prove (a wallet imported from a file, a chain that does not show everything): the day since which the account exists, with a reason. Before that day nothing is missing then. What a chain or an exchange’s ledger proves comes first.',
			date: 'Exists since',
			reason: 'Reason',
			save: 'Keep',
			remove: 'Remove the statement',
			cancel: 'Cancel'
		},
		account: {
			title: '{account} day by day',
			open: 'Day by day',
			close: 'Close',
			month: 'Month',
			csv: 'CSV of this month',
			before: 'before the first booking',
			first: 'First booking: {first}'
		},
		manual: {
			title: 'Balance by hand',
			intro:
				'For a source that cannot be read: the balance at the end of a day, with the reason. It is compared with the bookings like a reported balance.',
			date: 'Day',
			balance: 'Balance ({asset})',
			reason: 'Reason',
			save: 'Save',
			remove: 'Remove',
			invalid: 'Enter a number with at most {decimals} decimals.'
		},
		sources: {
			explorer: 'the explorer',
			history: 'the wallet history',
			kraken: 'Kraken',
			sync: 'the last sync',
			manual: 'the balance by hand',
			chain: 'the chain'
		},
		failed: 'The computation failed: {error}'
	},
	yearEndAccounts: {
		kind: {
			realised: 'exchange gain/loss on crypto disposals',
			valuation: 'crypto write-down/write-up at the balance-sheet date',
			fx: 'exchange difference of foreign-currency accounts'
		},
		link: 'Accounts in Settings → Bookkeeping (DATEV)'
	},
	bestaende: {
		title: 'Crypto holdings at the balance-sheet date',
		back: 'To payments',
		intro:
			'Every wallet and exchange account with its quantity at the balance-sheet date, the closing rate with its source and moment, the acquisition cost and the value to recognise (strict lower of cost or market, current assets). Prepared from the bookings – the tax adviser decides.',
		year: 'Fiscal year',
		date: 'Balance-sheet date',
		compute: 'Compute again',
		computing: 'Computing …',
		cutoff: 'Cut-off: {local} ({zone}) = {utc}',
		methodLine: 'Method: {method} · holdings list {number}',
		method: { average: 'moving average', fifo: 'FIFO (first in, first out)' },
		methodShort: { average: 'avg.', fifo: 'FIFO' },
		scope: {
			asset: 'per asset across all accounts',
			wallet: 'per account (wallet)'
		},
		settings: {
			open: 'Settings',
			title: 'Settings for the balance-sheet date',
			intro:
				'What the company decides with its tax adviser. Applies to these books on every device.',
			method: 'Acquisition cost method',
			methodWhere: 'Set in Settings → Accounting (DATEV)',
			scope: 'Unit of valuation',
			timeZone: 'Time zone of the books',
			cutoffTime: 'Cut-off time',
			pegged: 'Stablecoins at 1 USD (comma-separated)',
			zoneNote:
				'Time zone and cut-off apply to the balance-sheet date: which bookings count, the rate and the check. The monthly export and statements still use German time.',
			fx: {
				title: 'Bank accounts in a foreign currency',
				difference: 'Exchange difference at the date',
				show: 'show only',
				datev: 'also as DATEV bookings'
			},
			save: 'Save',
			cancel: 'Cancel',
			accountsWhere:
				'The accounts of the DATEV bookings (write-down and write-up, exchange difference) are in the settings.'
		},
		blocked: {
			paused: 'The network is paused: no rates were asked. Rates set by hand apply.',
			'no-bridge': 'No bridge connected: no rates were asked. Rates set by hand apply.'
		},
		failed: 'The computation failed: {error}',
		warnings: 'Notes',
		difference:
			'{account}: the bookings differ by {difference} from the balance by {source} ({at}) – a booking is missing or wrong.',
		noRate: {
			source: 'no source knows this token',
			pool: 'no market rate, and no Uniswap pool at least €3,000 deep at the balance-sheet date',
			key: 'no market rate; for a rate from a Uniswap pool the bridge would need an Alchemy key (pnpm setup:alchemy)',
			unsteady:
				'no market rate, and the price in the Uniswap pool moved by up to {percent} % in the hour before and after the cut-off – too much for a rate to rely on',
			fleeting:
				'no market rate, and the Uniswap pool was not there, or not deep enough, throughout the hour before and after the cut-off'
		},
		pool: {
			title: 'Where the rate is from',
			where: 'Uniswap V{version} on {chain}, pool {id}, block {block}',
			token: 'Token contract {contract}',
			price: '{price} {quote} per {asset} × {rate} EUR per {quote} ({source})',
			day: 'the day’s rate',
			held: 'The same pool at blocks {blocks}: at most {percent} % away',
			depth: 'Depth of the pool: {depth} {quote}'
		},
		missingRate: '{asset}: no closing rate ({error}). Set it by hand below, with a reason.',
		absent: {
			'before-first':
				'{account}: not in the list – its first booking is of {first}, after the date, and since when the account exists is not established. If it held something at the date, that is missing here.',
			'history-missing':
				'{account}: not in the list although the account exists since {start} ({source}) – it has no booking by the date: history is missing.',
			'no-bookings':
				'{account}: not in the list – it has no booking, but its source reports a balance.',
			where: 'State the start under Daily balances'
		},
		sameSymbol: {
			title: 'Same symbol, different tokens: {symbol}',
			intro:
				'Each of these tokens has its own acquisition cost, rate and write-down. If they are really one coin, for example on two chains, join them. A fake token does not belong here: mark it in the payment.',
			join: '{one} and {other} are the same coin',
			confirm:
				'{one} and {other} get a common acquisition cost and a common rate. This changes results and write-downs in every year, also in periods already exported. Exported files stay as they are.',
			yes: 'Join',
			cancel: 'Cancel',
			joined: 'Joined by you: {symbol} ({tokens}).',
			separate: 'Separate again',
			separateConfirm:
				'The tokens get separate acquisition costs and rates again. This changes results and write-downs in every year, also in periods already exported. Exported files stay as they are.'
		},
		missingEarlierRate:
			'{what}: no rate at the earlier balance-sheet date ({error}); a write-down of then is missing.',
		warning: {
			negative: '{account}: more {asset} went out than came in – a booking is missing.',
			'unpaired-out': '{account}: {quantity} sent as an own transfer but not received by the date.',
			'unpaired-in':
				'{account}: {quantity} received as an own transfer without a send – counted as an acquisition at its booked value.',
			'cost-missing': '{account}: {asset} came in without a euro value – counted at 0 € cost.',
			invalid:
				'{account}: a booking in {asset} without a valid quantity or value is not counted – holding, acquisition cost and results are computed without it.',
			open: 'Open the booking',
			'no-rate': '{asset}: no rate.',
			'bad-rate': '{asset}: invalid rate.',
			'carry-mismatch': "The earlier year's write-downs do not fit the unit of valuation."
		},
		empty: 'The books hold no crypto at this date.',
		col: {
			account: 'Account',
			quantity: 'Quantity',
			rate: 'Rate EUR',
			market: 'Market value',
			cost: 'Acquisition cost',
			value: 'Value',
			change: 'Write-down/-up',
			check: 'Check'
		},
		basis: { market: 'market', peg: '1 USD', reference: 'reference rate', manual: 'by hand' },
		sources: {
			kraken: 'Kraken',
			dex: 'Uniswap pool',
			coingecko: 'CoinGecko',
			ecb: 'ECB',
			manual: 'by hand',
			explorer: 'explorer',
			history: 'wallet history',
			sync: 'last sync',
			chain: 'chain'
		},
		writeDown: 'Write-down {amount}',
		writeUp: 'Write-up {amount}',
		check: { ok: 'matches', off: 'difference', none: 'no balance' },
		assetTotal: 'Total {asset}',
		total: 'Total',
		bothMethods: 'Value by moving average: {average} · by FIFO: {fifo}',
		realised:
			'Realised result of {count} disposals since last year’s balance-sheet date: {sum} by {method} – as the export books it.',
		realisedUnknown: 'Not known for {count}: acquisition cost missing.',
		moved:
			'Last year’s write-downs on units moved to an account with another ledger account since: {sum} – an own transfer is booked at acquisition cost, so the export moves the write-down after the units at the balance-sheet date.',
		released:
			'Last year’s write-downs on units that have gone out since: {sum} – the export releases them at the balance-sheet date, because a disposal’s result is booked against acquisition cost.',
		earlier: 'Write-downs carried through the balance-sheet dates {dates}.',
		manual: {
			title: 'Rate by hand',
			intro:
				"Set a rate for this balance-sheet date, such as the tax adviser's figure. A reason is required; it is printed in the holdings list.",
			asset: 'Asset',
			rate: 'Rate EUR',
			reason: 'Reason',
			save: 'Set rate',
			remove: 'remove'
		},
		download: {
			pdf: 'Holdings list (PDF/A)',
			csv: 'Holdings list (CSV)',
			datev: 'DATEV bookings write-down/write-up'
		},
		datev: {
			ready:
				'{count} DATEV bookings at the balance-sheet date (receipt {number}): accounts {writeDown} / {writeUp}. Also in the DATEV export of the fiscal year’s last month.',
			nothing: 'Nothing to write down or up at the balance-sheet date.',
			blocked: {
				'not-yet': 'The balance-sheet date has not passed yet.',
				'missing-rates': 'Closing rates are missing.',
				'earlier-rates':
					'Rates of an earlier balance-sheet date whose write-down is carried are missing.',
				'no-ledger': 'Accounts without a ledger account: {accounts}.',
				'no-accounts':
					'The accounts for the write-down and write-up (and, where last year’s write-down is to be released, for the realised result) are not saved yet (Settings → Bookkeeping (DATEV)).'
			},
			blockedIntro: 'No DATEV bookings yet:'
		},
		fx: {
			title: 'Bank accounts in a foreign currency (§ 256a HGB)',
			intro:
				"Balance from the bookings, converted at the spot middle rate of the balance-sheet date (the ECB reference rate, or the last one before it). The book value is the bookings' euro amounts at their day's rates; the difference is the exchange gain or loss at the date. Stablecoins stay crypto accounts.",
			col: {
				balance: 'Balance',
				value: 'Value EUR',
				book: 'Book value',
				difference: 'Difference',
				change: 'to book'
			},
			reference: 'reference rate · {source} · {day}',
			earlierDay: 'last before the date',
			incomplete: 'incomplete: bookings without a rate',
			gain: 'gain {amount}',
			loss: 'loss {amount}',
			checkOff: 'Balance per bank {reported}, per bookings {booked}',
			changeNote:
				'To book is the change of the difference since {date}: what was booked then is not booked again.',
			mode: {
				show: 'The difference is only shown (setting).',
				held: 'The difference is not booked yet: its accounts are not saved yet.',
				datev:
					"The difference goes as {count} DATEV booking(s) into the export of the fiscal year's last month."
			},
			skipped: {
				'no-ledger': 'Row {position}: no DATEV booking – the bank account has no ledger account.',
				'no-account':
					'Row {position}: no DATEV booking – the account for exchange gains or losses is missing (settings).',
				'not-valued': 'Row {position}: no DATEV booking – no rate at the date or the year before.',
				incomplete:
					'Row {position}: no DATEV booking – bookings without a rate, the book value is incomplete.'
			},
			adviser:
				'Agree the treatment (show or book) and the accounts with your tax adviser – this is not tax advice.'
		},
		adviser:
			'Prepared from the bookings. Agree method, rate, value and the accounts of the write-down and write-up with your tax adviser – this is not tax advice.'
	},
	zahlungen: {
		title: 'Payments',
		statement: {
			button: 'Statement (PDF)',
			busy: 'Making …',
			title: 'This account’s statement for the chosen month, with the same number as in the export',
			none: 'The account has no booking in this month: no statement.'
		},
		export: {
			button: 'Export',
			loans: 'Loans',
			title: 'Holdings list at the balance-sheet date and the accounts’ yearly statements',
			holdings: 'Holdings list at the balance-sheet date (all wallets)',
			daily: 'Daily balances (all wallets)',
			year: 'Fiscal year',
			all: 'Yearly statements of all accounts (ZIP)',
			one: 'Yearly statement {account} (PDF)',
			what: 'One statement per account with the balance at the start and the end of the fiscal year – also for accounts without a booking, as a balance confirmation. For a crypto account, the closing balance at the holdings list’s closing rate.',
			busy: 'Making …',
			doneAll: '{count} yearly statements downloaded: {file}',
			doneOne: 'Downloaded: {file}',
			noneAll: 'There was no account yet in this fiscal year.',
			noneOne: 'The account did not exist yet in this fiscal year: no yearly statement.',
			unvalued: 'Nothing made yet: these accounts have no rate for the balance-sheet date.',
			unvaluedAccount: '{account}: {asset} – {why}',
			unvaluedWhat:
				'Without it the statement gives the holding, but no value at the balance-sheet date. A rate by hand is entered under “Holdings list at the balance-sheet date”.',
			again: 'Try again',
			anyway: 'Make it anyway',
			why: {
				paused: 'the network is paused',
				'no-bridge': 'no bridge connected',
				'not-asked': 'no rate was asked for'
			}
		},
		tests: {
			title: '{count} test booking(s) in the books.',
			what: 'Made with “Testbuchung anlegen” (development build only) – no real payments. They block the export of their month.',
			remove: 'Remove test bookings',
			removing: 'Removing …'
		},
		addTest: 'Create test booking',
		emptyBefore: 'No payments yet – under ',
		emptyLink: 'Bank',
		emptyAfter:
			' upload a bank statement (CAMT.053) – that works without the bridge – or connect the bank through Hibiscus.',
		account: 'Account',
		allAccounts: 'All accounts',
		search: 'Search',
		searchPlaceholder: 'Search: name, amount, date',
		flow: {
			label: 'Only:',
			clear: 'Clear filter',
			'bank-income': 'Income · bank',
			'bank-expenses': 'Expenses · bank',
			'crypto-income': 'Income · crypto',
			'crypto-expenses': 'Expenses · crypto',
			private: 'Private from the business account',
			loan: 'Loans',
			tax: 'Taxes to the tax office',
			unpriced: 'Crypto without a rate'
		},
		receiptFilter: 'Receipt filter',
		withoutReceipt: 'Only without receipt ({count})',
		incomingToCheck: 'Incoming with Eigenbeleg / without receipt ({count})',
		withoutAccount: 'Without account ({count})',
		changedFilter: 'Changed on fetch ({count})',
		rateOriginFilter: 'Rate without origin ({count})',
		fakeTokens: 'Fake tokens ({count})',
		fakeTokensHint: 'Bookings of fake tokens are listed only here, not in the other lists.',
		relatedMark: 'Belongs together with {count} other booking(s)',
		changedBadge: 'changed on fetch',
		parties: 'From {from} → To {to}',
		noAccountBadge: 'no account',
		feeGroup: {
			title: 'Network fees · {wallet}',
			meta: '{month} · {count} transactions',
			search: 'network fees',
			expand: 'Expand network fees {wallet}',
			collapse: 'Collapse network fees {wallet}',
			openOf: '{open} of {count} without an account',
			allConfirmed: 'all with an account',
			covered: 'with statement',
			coveredSome: 'statement for {covered} of {count}',
			mixed: 'different accounts',
			accountTimes: '{account} ×{count}',
			account: 'Account for every network fee in the group',
			take: 'Confirm for {count}',
			unify: 'Put all on one account',
			kept: '{count} already confirmed stay',
			taken: '{count} network fees booked to {account}.',
			undo: 'Undo',
			undone: '{count} network fees back as they were.',
			failed: 'That did not work: {error}'
		},
		suggest: {
			ask: 'Suggest accounts ({count})',
			asking: 'Asking the AI … {done}/{total}',
			stop: 'Stop',
			nothingToAsk: 'Every payment in this list has a suggestion already.',
			intro:
				'Asks the AI for the account of every payment in this list that has no suggestion yet, one after the other. Nothing is booked before “Take”.',
			capped: 'At most {max} at a time; click again after that.',
			take: 'Take',
			placeholder: 'Account',
			none: 'The AI names no account.',
			share: '{percent} % of it private, on {account}',
			failed: 'Stopped after {done} of {total}: {error}'
		},
		noReceiptBadge: 'no receipt',
		all: 'All ({count})',
		months: 'Months',
		coverage: 'Receipt coverage {month}',
		coverageText: '{percent} % with receipt',
		noMatches: 'No matches',
		bookings: 'Bookings',
		noneForSelection: 'No payments for this selection.',
		open: 'Open payment',
		trade: 'Swap {arrow} {what}',
		tradeOpen: 'open the other side',
		time: '{time}',
		detail: {
			working: {
				saving: 'Saving …',
				savingWhileMatching: 'Saving … Matching is running right now, so this can take a while.',
				dismiss: 'Close'
			},
			invoice: {
				missing: 'The purpose names invoice {number} – which is not in the books.',
				other: 'The purpose names invoice {named}; linked is invoice {number}.',
				advice:
					'Linked is an advice, not an invoice. The payment needs the invoice the advice names.'
			},
			feeRule: {
				forget: 'Forget this rule',
				forgetTitle:
					'Learned from an earlier booking with this purpose. Forgotten: this and every booking it covers ask for a receipt again.',
				all: 'All learned bank fees'
			},
			instalment: {
				offer: 'partly paid ({count}×) · {open} open',
				choose: 'Link as one more instalment',
				line: 'Instalment {index} of {count} · {number}',
				open: '{open} open',
				paid: 'paid',
				over: 'over-paid by {over}',
				basis: {
					original: 'amount in {currency} as the bank states it',
					'usd-rate': 'counted in {currency} at the {source} USD rate of the payment’s day',
					fx: 'counted in {currency}: euro value at the day’s {source} (EUR→{currency})',
					page: 'counts with the payment page’s amount, not its value on arrival'
				}
			},
			ownIban: {
				question:
					'Money comes from {iban} as “{name}” – is it an own account? Then every payment to it counts as an own transfer.'
			},
			toAddress: 'To {address}',
			fromAddress: 'From {address}',
			txHashLabel: 'Transaction',
			where: {
				titleOut: 'Where did the money go?',
				titleIn: 'Where did the money come from?',
				candidate: '{account} booked {quantity} on {date} – is that the same transfer?',
				link: 'Yes, own transfer',
				open: 'Look',
				sameOne: 'One more booking with this address.',
				same: '{count} more bookings with this address.',
				show: 'Show',
				first: 'This address is in no other booking.',
				namePlaceholder: 'e.g. Kraken deposit or supplier'
			},
			changedTitle: 'Changed on fetch on {date}',
			changedText: 'The source now reports this booking differently: before {from}, now {to}.',
			changedFlipped: ' An income became an expense or the other way round.',
			changedAccount:
				' The account assignment was therefore withdrawn – please confirm it again under “Account”.',
			changedReceipt: ' Also check whether the linked receipt still fits.',
			changedOk: 'Checked',
			details: 'Details',
			detailsHide: 'Hide details',
			status: {
				receipt: {
					missing: 'Receipt missing',
					done: 'Receipt ✓',
					'none-needed': 'No receipt needed'
				},
				konto: {
					missing: 'Account missing',
					done: 'Account ✓',
					missingHint: 'No booking account (SKR 03) taken over yet – below under “Account”.'
				}
			},
			alt: { toggle: 'No third-party receipt …' },
			next: 'Next step',
			nextKonto: 'Confirm account',
			othersMissing: '{count} without receipt',
			related: {
				title: 'Belongs together with',
				receipt: 'Receipt',
				kind: {
					transfer: 'Own transfer',
					trade: 'Swap',
					migration: 'Migration',
					fee: 'Fee for it',
					refund: 'Refund',
					'fee-of': 'Fee for'
				},
				via: {
					'counter-booking': 'counter-booking',
					reference: 'same reference',
					'own-address': 'own address',
					bridge: 'via bridge',
					'cross-chain': 'via another chain',
					manual: 'linked by you',
					hash: 'same tx hash',
					refid: 'same exchange reference'
				}
			},
			find: {
				title: 'Find receipt',
				label: 'Search receipts',
				placeholder: 'Vendor, amount, invoice number, sender …',
				sources: 'Source',
				tab: {
					passend: 'Matching',
					zeitraum: 'Around {date}',
					alle: 'All receipts',
					postfach: 'Private mailbox',
					paperless: 'Paperless',
					portal: 'Portal'
				},
				unread: 'came in on {date}, not read yet',
				other: 'Search for another receipt',
				open: 'Search for a receipt after all',
				sameAmount: 'Same amount',
				otherCurrency: 'other currency',
				days: '{days} days',
				periodTitle: 'Open receipts from {from} to {to}',
				noneInPeriod:
					'No open receipt from {from} to {to}. A search text looks through every receipt of all years, assigned ones too – otherwise search the mailbox or the provider.',
				noneInPeriodSearch:
					'None in this period. {count} from other times are under “All receipts”.',
				assignedTo: 'already assigned to {payment}',
				cancelled: 'cancelled, cancels out with the other document',
				alsoHere: 'Assign here too (instalment)',
				noMatch: 'Nothing found – change the search text or pick another source.',
				noSuggestion:
					'No receipt scores enough points. A search text looks through every receipt of all years, assigned ones too; you can keep searching in the mailbox and at the vendor.'
			},
			fakeToken: {
				suggest:
					'{asset} came in for no apparent reason, is on none of Belege’s token lists and has no rate. That is often a fake token. If you expected it, leave the booking as it is.',
				mark: 'Mark as a fake token …',
				effect:
					'Its transfers then need no rate and no receipt, and stay out of the holdings and the export. Nothing is deleted.',
				scope: 'Affected: {count} booking(s) of the token contract {contract}.',
				exported:
					'Some are in months already exported: {months}. The exported files stay as they are; a new export of these months may differ.',
				confirm: 'Mark as a fake token',
				cancel: 'Cancel',
				undo: 'Take the mark back'
			},
			poisonTitle: 'Warning: possible address poisoning',
			spamText:
				'A fake token made this booking, not your wallet: nothing moved. The address {address} was put into your history so that you copy it by mistake the next time you send. Never send to this address; always compare the recipient address in full.',
			spamLookalike: 'It starts and ends like {known}, which you have dealt with.',
			poisonText:
				'The sender address {address} starts and ends like {known}, which you have dealt with, but it is a different one. An address like this is planted in your history with a tiny amount so that you copy it by mistake the next time you send. Never send to this address; always compare the recipient address in full.',
			title: 'Payment',
			close: 'Close',
			valuation: 'Rate',
			original: 'Paid in',
			originalAmount: '{amount} {currency}',
			originalRate: ' · the bank’s rate {rate}',
			eigenbeleg: {
				open: 'Create Eigenbeleg',
				hint: 'For a payment without a receipt from the other side, e.g. fees on a blockchain. An Eigenbeleg (self-made receipt) is not an invoice; whether it is accepted is for your tax advisor to clarify.',
				counterparty: 'Recipient or paying party',
				description: 'What was paid for?',
				reason: 'Why is there no receipt from the other side?',
				create: 'Create Eigenbeleg and link it',
				creating: 'Creating …',
				cancel: 'Cancel',
				createRemote: 'Create via the invoice app',
				creatingRemote: 'The invoice app is creating it …',
				doneRemote:
					'The invoice app has created Eigenbeleg {number}; it is linked to this payment.',
				done: 'Eigenbeleg {number} created and linked to this payment.',
				replace: 'Create Eigenbeleg again',
				openExisting: 'Open Eigenbeleg {number}',
				replaceTitle: 'New Eigenbeleg for this payment',
				replaceCreate: 'Create again and replace the old one',
				replaceHint:
					'The new one gets a new number and names the old one; the old one is kept, marked replaced.',
				replaceDone:
					'Eigenbeleg {number} created and linked; it replaces {old}, which is kept, marked replaced.',
				outdated:
					'Eigenbeleg {number} states {receipt}, the payment now stands at {booking} – for instance because the rate was taken again. Create it again; the old one is kept, marked replaced.',
				income: {
					label: 'Kind of income',
					service: 'A service of ours',
					serviceHint:
						'For a service of ours the receipt is our own invoice, not an Eigenbeleg: Belege proposes it to the invoice app.',
					other: 'Other income',
					prize: 'Prize money',
					grant: 'Grant',
					donation: 'Donation'
				}
			},
			invoiceAfterwards: {
				open: 'Create invoice afterwards',
				hint: 'For an income from a service of ours: the invoice app creates a draft, already marked paid; you complete and issue it there.',
				formHint:
					'Belege takes amount, day and way of payment from the booking. You add the delivery date, address and VAT ID in the invoice app.',
				customer: 'Customer (paying side)',
				description: 'What we delivered (line text)',
				via: 'Paid via',
				viaBank: 'bank transfer',
				send: 'Send to the invoice app',
				sending: 'Sending …',
				needFields: 'Customer and line text are missing.',
				requested:
					'Invoice requested: the draft is in the invoice app. Complete and issue it there, then “Sync invoices” under Integrations – the invoice is linked to this payment.',
				unpaired: 'Creating an invoice afterwards works with the paired invoice app.',
				pair: 'Pair the invoice app'
			},
			exchangeType: 'Type at the exchange',
			txRef: 'Reference',
			chainTxRef: 'Transaction hash',
			chainAddress: 'Destination address',
			walletOffer:
				'Add it and synchronise it: Belege then finds the other side, and both are an own transfer that needs no receipt.',
			walletOfferAdd: 'Add as own wallet ({chain})',
			addressKind: {
				titleOut: 'What was this payment?',
				titleIn: 'What was this incoming payment?',
				hint: 'Your answer holds for the address: every booking with it is treated the same.',
				own: 'A transfer to an own wallet',
				ownIn: 'A transfer from an own wallet',
				private: 'Private',
				privateHint:
					'Your own private address: a private withdrawal or deposit. No receipt needed.',
				privateName: 'Private',
				vendorOut: 'A payment to a vendor or service provider',
				vendorIn: 'A payment from a customer',
				vendorHint: 'Someone else’s address: the payment needs its invoice.',
				custodian: 'Own money at an exchange or custodian',
				custodianHint:
					'An account of yours that Belege does not read. No receipt needed; booked as an own transfer (1360), whose other side is not in the books.',
				nameLabel: 'Name for this address',
				custodianPlaceholder: 'e.g. the exchange’s name',
				save: 'Remember',
				current: 'Remembered as: {kind} (“{name}”)',
				forget: 'Undo',
				hintBooking: 'Your answer holds for this booking only, not for the address.',
				currentBooking: 'For this booking: {kind} (“{name}”)',
				exchangeLabel: 'Exchange account',
				exchangeOther: 'Another one …',
				customerLabel: 'Customer',
				saveBooking: 'Apply to this booking'
			},
			head: {
				in: 'Incoming',
				out: 'Outgoing',
				own: 'Transfer',
				eur: '≈ {amount}',
				more: 'More actions',
				qr: 'Block explorer QR code',
				copyTx: 'Copy transaction ID',
				confirmations: '{count} confirmations',
				confirmationsOne: '1 confirmation'
			},
			utxo: {
				title: 'Transaction: {inputs} → {outputs}',
				inputs: '{count} inputs',
				inputsOne: '1 input',
				outputs: '{count} outputs',
				outputsOne: '1 output',
				ours: 'own wallet · {name}',
				ourChange: 'change · own wallet',
				change: 'back to the sender',
				recipient: 'recipient',
				other: 'other recipient',
				inputsFrom: 'from {count} inputs',
				moreInputs: '{count} more addresses · {amount} together',
				moreRecipients: '{count} more recipients · {amount} together',
				moreUnlisted: '{count} more outputs, not stored one by one · {amount} together',
				collapse: 'Collapse the other recipients',
				feeSender: 'Fee {fee} · paid by the sender',
				feeOurs: 'Fee {fee} · paid by you, booked on its own'
			},
			payout: {
				text: 'The sender pays out in batches and has very many transactions – typical of an exchange or a payment service.',
				textShape: 'The sender pays out in batches – typical of an exchange or a payment service.',
				busy: 'more than {count} transactions on this address',
				reused: 'address used more than once',
				batch: '{count} outputs in one transaction',
				changeBack: 'change back to the same address',
				review:
					'“{name}” is remembered for this address ({kind}). For a payout wallet that does not hold for every payment.',
				reviewKeep: 'Keep it for this booking only',
				reviewDrop: 'Undo it for the address'
			},
			nextStep: {
				askIn: 'Say above where the money came from',
				askOut: 'Say above where the money went',
				askHint: 'Then Belege shows the next step.',
				open: 'Open',
				invoiceOf: 'Assign the invoice to {name}',
				receiptOf: 'Assign the invoice from {name}',
				invoice: 'Assign the invoice',
				receipt: 'Assign the receipt',
				invoiceButton: 'Assign invoice',
				receiptButton: 'Assign receipt',
				transferFrom: 'Book as a transfer from {name}',
				transferTo: 'Book as a transfer to {name}',
				transfer: 'Book as an own transfer',
				transferHint: 'No receipt needed · account {account}',
				transferButton: 'Book',
				konto: 'Confirm the account',
				done: 'Done',
				doneState: 'Done'
			},
			chainDetails: {
				blockTime: 'Block time',
				block: 'Block',
				confirmations: 'Confirmations',
				confirmationsAt: '{count} (at the last sync)',
				fee: 'Fee',
				feeSender: '{fee} · paid by the sender',
				feeOurs: '{fee} · paid by you (booked on its own)',
				txid: 'Transaction ID'
			},
			walletUnsupported:
				'Belege cannot read {chain} as an own wallet yet, so it does not find the arrival there.',
			address: 'Counter address',
			explorerAt: 'View in the block explorer ({explorer})',
			chainMethod: 'network as the exchange names it: {method}',
			chainUnclear: 'Blockchain not clear – it is one of:',
			explorer: 'View in block explorer',
			explorerQr: 'QR code',
			valueDate: 'Value date',
			iban: 'IBAN of the other side',
			purpose: 'Payment reference (full)',
			receipts: 'Receipt',
			noReceipt: 'No receipt linked yet.',
			unlink: 'Unlink',
			choose: 'Link',
			peek: {
				label: 'Preview: {name}',
				more: '+{count} more',
				hint: 'Move the pointer over the page: the lens enlarges what is under it.',
				open: 'Preview',
				download: 'Download receipt',
				downloadFailed: 'The file could not be opened and was not saved.'
			},
			noChoices: 'No receipts that can be linked.',
			noReceiptNeeded: 'No receipt needed',
			reason: 'Reason',
			reasonPlaceholder: 'e.g. entertainment, receipt lost',
			save: 'Save',
			needsReceipt: 'Link a receipt after all',
			bankFee: 'Bank fee – no receipt needed',
			counterOpen: 'Open counter-booking',
			ownName:
				'Is “{name}” your company? On {account} there is the same amount in the other direction on {date}, with the same name – that looks like a transfer between your accounts.',
			ownNameYes: 'Yes, use it as company name',
			ownNameNo: 'No, a vendor',
			notTransfer: 'Not an own transfer – receipt needed',
			swapValue: {
				derived:
					'The swap’s euro value comes from the {asset} side; the rate here is derived from it, not a market rate.',
				values: 'This side values the swap; the other side’s rate is derived from it.',
				fromHere: 'Take the value from this side'
			},
			swapReceipt: {
				match: 'The mail states {out} → {got} – matches both sides.',
				mismatch: 'Mail and booking differ: {legs}. Check the swap or the receipt.',
				leg: 'mail {mail}, booked {booked}',
				partial: 'The mail states one side of the swap only; that one matches.',
				both: 'Receipt for the other side too'
			},
			swapOffer: {
				question: 'Looks like a swap: {out} → {got}, {minutes} min later on {account}.',
				explain:
					'Two own wallets, two assets, shortly one after the other – e.g. through a swap service. Linked as a swap, neither side needs a receipt of its own.',
				yes: 'Yes, it is a swap',
				no: 'No'
			},
			unlinkTransfer: 'Unlink – receipt needed',
			notRefund: 'Not a refund – receipt needed',
			linkRefund: 'Link as refund …',
			realised: {
				line: 'Disposal: acquisition cost {cost} by {method}, result {result}',
				unknown: 'Disposal: result by {method} not known – {reason}.',
				why: {
					'cost-missing': 'part of the quantity came in without a rate',
					negative: 'more went out than was booked',
					'value-missing': 'this booking has no rate yet'
				}
			},
			rate: {
				missing:
					'Rate missing: {reason}. The quantity is booked, the euro amount not yet – ask for it again with “Fetch rate”, or enter it.',
				label: 'EUR per {asset}',
				save: 'Enter rate',
				fetch: 'Fetch rate',
				fetching: 'Asking the bridge …',
				fetched: 'Rate found and booked.',
				notFetched: 'Asked just now, still no rate: {reason}',
				notFetchedNoReason: 'Asked just now, still no rate.',
				noBridge: 'Without a paired bridge no rate can be fetched – enter it by hand.',
				amount: 'Rate missing',
				noValue: 'no value',
				edit: 'Change rate by hand',
				hint: 'Marked as “entered by hand” and not overwritten by later fetches. 0 for a token nobody trades any more. The origin is also printed on the statement and the Eigenbeleg.',
				origin: {
					from: 'Where is the rate from?',
					choose: 'Please choose',
					note: 'Which source exactly',
					kind: 'Kind of rate (optional)',
					noKind: 'not stated',
					link: 'Link (optional)',
					manual: 'Rate by hand: {origin}',
					open: 'Link',
					missing: 'Rate by hand, without saying where it comes from.',
					add: 'Add the origin',
					edit: 'Change the origin',
					save: 'Save the origin',
					cancel: 'Cancel',
					example: {
						exchange: 'e.g. Sample Exchange, pair ABC/EUR',
						service: "e.g. the service's name, read on …",
						contract: 'e.g. contract of …, annual accounts …',
						trade: 'e.g. own sale on the same day',
						other: 'e.g. no longer traded'
					}
				}
			},
			migration: {
				found:
					'Replacement token: {count} incoming payments from whoever triggered this burn, within half a year. Which one is the replacement?',
				link: 'Link as migration',
				none: 'No incoming payment from whoever triggered the burn in the half year after. If the new token came from elsewhere, the burn stays without a counterpart.'
			},
			linkSwap: 'Link as swap …',
			linkSwapTitle:
				'The other side of a swap that no rule recognises – say via another chain or an exchange. Neither side then needs a receipt; for tax purposes a disposal and an acquisition.',
			linkSwapNone: 'No booking in the other direction on another account within 31 days.',
			travelAdvance: {
				offer: 'Advance for travel expenses …',
				hint: 'Money before a trip: it needs no receipt of its own – the travel statement documents it and later pays out only the rest.',
				trip: 'For the trip',
				noTrip: 'no particular trip',
				mark: 'Mark as an advance',
				title: 'Advance for travel expenses: {name}',
				taken: 'Settled with {number}: {amount}',
				open: 'Not accounted for yet: {amount}',
				undo: 'Not an advance'
			},
			travelPayout: {
				pickFirst: 'Pick at least one statement – then the payout can be assigned.',
				title: 'Pays out travel costs',
				item: '{number} · travel costs {month} · {amount}',
				share: 'of it {amount}',
				unlink: 'Not for this statement',
				open: 'Still open: {amount}',
				over: 'More paid out than settled: {amount}',
				settled: 'Paid out.',
				offer: 'Pays out travel costs …',
				openOf: 'open {amount}',
				sum: 'Chosen {picked} · payout {payout}',
				link: 'Link'
			},
			loan: {
				offer: 'Loan …',
				saving: 'Saving …',
				savingWhileMatching:
					'Matching is running right now, so saving can take a while. The view shows the mark as soon as it is saved.',
				nameNeeded: 'Enter the lender’s name – then the booking can be marked.',
				offerTitle:
					'This booking belongs to a loan to the company: the lender pays the loan out, or the company pays it back. The loan agreement is the receipt.',
				lender: 'Lender',
				newLender: 'New lender …',
				name: 'Name',
				save: {
					payout: 'Mark as the loan paid out',
					repayment: 'Mark as a repayment of the loan',
					interest: 'Mark as a payment of interest',
					both: 'Mark as a repayment with an interest part'
				},
				hint: 'Money coming in is the loan paid out to the company, money going out a repayment. The booking needs no receipt of its own; the written loan agreement belongs to the records.',
				payout: 'Loan from {name}: paid out to the company',
				repayment: 'Loan from {name}: repayment',
				interest: 'Loan from {name}: payment of interest',
				interestHint:
					'Marked by you as a payment of interest: it pays off no loan and is not in the balance. No receipt of its own needed – the year’s loan account is the receipt for the interest.',
				what: 'This payment is',
				whatRepayment: 'a repayment of the loan',
				whatInterest: 'a payment of interest',
				whatBoth: 'a repayment and interest in one',
				part: 'of which interest (EUR)',
				partInvalid: 'The interest part must be more than nothing and less than the payment.',
				parts:
					'of which loan paid back {principal}, interest {interest} – two bookings in the export',
				unknownLender: 'a deleted lender',
				markedHint: 'Marked as a loan by you. The loan agreement is the receipt.',
				unmark: 'Not a loan'
			},
			outlayRepay: {
				pickFirst: 'Pick at least one outlay – then the transfer can be linked.',
				offer: 'Pays outlays back …',
				offerTitle:
					'This transfer pays back money laid out privately: it clears open outlays and needs no receipt of its own.',
				sum: 'Picked {picked} · transfer {payout}',
				ofOpen: 'open',
				link: 'Link as repayment',
				payoutTitle: 'Pays back these outlays:',
				item: '{date} · {name} · {amount}',
				repaidBy: 'Paid back by the transfer of {date} ({amount})',
				unlink: 'unlink',
				open: 'Not paid back yet.',
				partly: 'Partly paid back, {open} open.',
				settled: 'Paid back.',
				groupOpen: 'Still open altogether: {amount}.',
				over: 'Paid back, {amount} more than laid out.'
			},
			private: {
				mark: 'Private (paid by mistake) …',
				markTitle:
					'A private payment, paid from the business account by mistake – or private money that came in on the business account by mistake: no business expense or income, no receipt. A short file note records the mistake; it is settled by the repayment from, or the pass-on to, the private account.',
				noteLabel: 'File note',
				hint: 'Only this one payment – others to the same counterparty stay as they are. You can attach a private invoice as proof of the mistake; it does not count as a business expense.',
				save: 'Record as private',
				title: 'Private (paid by mistake) – not a business expense',
				open: 'Not settled yet: {amount} outstanding.',
				settled: 'Settled.',
				repaidBy: 'Repayment on {date}: {amount}',
				repays: 'Repays the private payment of {date}: {amount}',
				repaymentTitle: 'Repayment of a private payment – not business income',
				repay: 'Link repayment …',
				repayPick: 'Link',
				repayNone: 'No credit in the 180 days around this payment.',
				titleIn: 'Private (by mistake) – no business income',
				openIn: 'Not passed on yet: {amount} open.',
				repaidByIn: 'Passed on on {date}: {amount}',
				repayIn: 'Link the pass-on …',
				repayNoneIn: 'No outgoing payment in the 180 days around this one.',
				repaymentTitleOut: 'Pass-on of private money that came in – no business expense',
				repaysOut: 'Passes on the private money from {date}: {amount}',
				unlink: 'unlink',
				undo: 'Business after all',
				noLegalForm:
					'The legal form has not been entered yet (Settings → Bookkeeping (DATEV)). Until then Belege treats the payment as for a UG/GmbH: to be settled with a repayment.',
				noClearing:
					'For a UG/GmbH the shareholder clearing account is still missing (Settings → Bookkeeping (DATEV)); agree the number with your tax advisor.'
			},
			linkRefundTitle:
				'This payment and one in the other direction – on the same or another account – are a charge and its refund. Fully refunded, neither needs a receipt; with a partial refund the charge still needs its own. Kept on every matching run.',
			linkRefundNone: 'No booking in the other direction within 120 days.',
			party: {
				from: 'From',
				to: 'To',
				own: 'own',
				foreign: 'third-party address',
				ownChip: 'own wallet',
				unknownAddress: 'unknown address',
				explorer: 'Explorer'
			},
			linkTransfer: 'Link as counter-booking …',
			twins:
				'{count} bookings with exactly this amount in the opposite direction on your other accounts, in the days around it – and no payment reference says which is the counter-booking. Link the right one by hand.',
			linkTransferTitle:
				'This payment and one on another of your accounts or wallets are the two sides of an own transfer (account 1360): neither needs a receipt. Kept on every matching run.',
			linkTransferSearch: 'Search counter-booking: name, reference, amount …',
			linkTransferPick: 'Link',
			linkTransferAi: 'AI suggestion',
			linkTransferAiTitle:
				'Asks your language model which of these bookings is the other side: for each booking the direction, amount, quantity, day, account type, counterparty and reference – redacted, without addresses, IBANs and hashes. Only a suggestion: nothing is linked until you click.',
			linkTransferAiTitleLocal:
				'Asks your language model on this computer which of these bookings is the other side: for each booking the direction, amount, quantity, day, account type, counterparty and reference – unredacted, as nothing leaves the computer. Only a suggestion: nothing is linked until you click.',
			linkTransferAiTitleEnclave:
				'Asks your language model in the attested enclave which of these bookings is the other side: for each booking the direction, amount, quantity, day, account type, counterparty and reference – unredacted – only the verified enclave can read it. Only a suggestion: nothing is linked until you click.',
			linkTransferAiPick: 'AI suggestion ({confidence}): {reason}',
			linkTransferAiNone: 'AI suggestion: none of these bookings is the other side.',
			linkTransferAiTake: 'Accept',
			linkTransferAiDismiss: 'Dismiss',
			linkTransferNone: 'No booking in the other direction on another account within a month.',
			bankFeeTitle:
				'This booking is a bank charge; the bank statement is the receipt. Matching remembers the payment reference (without numbers) on this account and files the next identical booking by itself. It can be forgotten under Settings → Learned.',
			othersOut: 'More payments to {name}',
			othersIn: 'More payments from {name}',
			othersNone: 'No other payments with this counterparty.',
			withoutReceipt: 'without receipt',
			privateSearch: 'Search the private mailbox',
			privateHint:
				'The bridge searches the whole mailbox for “{text}” and {amount} between {from} and {to}. Only the hits are read.',
			privateHintPurpose:
				'The bridge searches the whole mailbox for “{text}” from the payment reference and {amount} between {from} and {to}. Only the hits are read.',
			privateHintAmount:
				'The bridge searches the whole mailbox for {amount} between {from} and {to}. Only the hits are read.',
			privateHintCrypto:
				'The bridge searches the whole mailbox between {from} and {to} for the transaction hash, the address and the quantity{text} – what confirmation emails for crypto payments mention. Only the hits are read.',
			privateHintCryptoText: ' as well as for “{text}”',
			memoIn:
				'An incoming payment with memo “{memo}” is usually your own withdrawal from an exchange, where you entered the memo yourself – not a payment to you. The matching exchange booking pairs up via the transaction hash once the exchange has fetched this period.',
			privateSearching: 'Searching …',
			privateNone: 'No hits in the private mailbox.',
			privateHits: '{count} hits',
			criteria: { text: 'search term', sender: 'known sender', amount: 'amount' },
			privateLikely: 'Probably the receipt',
			aiChoice: 'AI suggestion',
			aiChoiceBusy: 'AI is checking …',
			aiChoiceTitle:
				'The bridge sends your configured language model the booking (counterparty, payment reference, amount, day) and up to 25 matching receipts with vendor, amount, date, invoice number and short description – redacted. It names the matching receipt; the linking is up to you.',
			aiChoiceTitleLocal:
				'The bridge gives your language model on this computer the booking (counterparty, payment reference, amount, day) and up to 25 matching receipts with vendor, amount, date, invoice number and short description – unredacted, as nothing leaves the computer. It names the matching receipt; the linking is up to you.',
			aiChoiceTitleEnclave:
				'The bridge gives your language model in the attested enclave the booking (counterparty, payment reference, amount, day) and up to 25 matching receipts with vendor, amount, date, invoice number and short description – unredacted – only the verified enclave can read it. It names the matching receipt; the linking is up to you.',
			aiChoiceNone: '{model} checked {count} receipts ({seconds} s) and considers none a match',
			aiChoiceModel: 'The language model',
			aiChoiceChecked: 'Which {count} receipts were checked?',
			aiChoiceEmpty: {
				crypto:
					'For a crypto payment only receipts that mention its hash, its address or its quantity qualify – none does. So the language model is not asked.',
				none: 'No read receipt in this direction – the language model would have nothing to check and is not asked.'
			},
			aiSearch: 'Keep searching with AI',
			aiSearching: 'AI is searching …',
			aiSearchTitle:
				'The bridge asks your configured language model twice: 1. counterparty and payment reference (redacted) → search terms and sender domains. 2. subject, sender domain, attachment names and arrival day of the hits (redacted) → which email is the receipt. No email text, no full address.',
			aiSearchTitleLocal:
				'The bridge asks your language model on this computer twice: 1. counterparty and payment reference → search terms and sender domains. 2. subject, sender domain, attachment names and arrival day of the hits → which email is the receipt. Unredacted, as nothing leaves the computer; no email text, no full address.',
			aiSearchTitleEnclave:
				'The bridge asks your language model in the attested enclave twice: 1. counterparty and payment reference → search terms and sender domains. 2. subject, sender domain, attachment names and arrival day of the hits → which email is the receipt. Unredacted – only the verified enclave can read it; no email text, no full address.',
			aiSearchHint:
				'No clear hit? The language model suggests search terms and judges the hits – only by subject, sender domain and file names, never by the text of the emails.',
			aiSummary: 'AI search: search terms {terms} · senders {domains} · {count} hits',
			aiSent: 'What went to the language model',
			aiPick: 'AI suggestion ({confidence}): {reason}',
			aiConfidence: { high: 'certain', medium: 'likely', low: 'uncertain' },
			privateMore: 'Show {count} more hits',
			privateMatched: 'matches: {criteria}',
			privateAttachments: 'Attachment: {names}',
			privateNoAttachment: 'no attachment (the email text is used)',
			privateImport: 'Use as receipt',
			privateImporting: 'Adding …',
			privateImported: 'Added as a receipt and extracted.',
			hitOutcome: {
				here: 'It is linked to this payment.',
				linked: 'Linked to this payment – as your decision ({score} points).',
				elsewhere: 'It is already linked to another payment (see below).',
				unverified: 'The sender is not confirmed: check and approve it under Receipts.',
				none: 'None of its receipts can be linked (see below).'
			},
			privateImportedUnverified:
				'Added as a receipt. The sender is not confirmed: check and approve it under Receipts.',
			privateDuplicate: 'This receipt is already in your books.',
			receiptHere: 'is linked to this payment',
			receiptElsewhere: 'linked to {name} of {date} – open',
			receiptConfirmFirst: 'Approve the sender under Receipts first',
			receiptAssign: 'Link to this payment',
			receiptPoints: ' ({score} pts)',
			noBridge: 'To search, pair the bridge under Integrations.',
			paperless: {
				hint: 'Searches the full text of your Paperless-ngx through the bridge – with the search text above, else the counterparty. A hit is taken over like an upload, read and linked to this payment.',
				search: 'Search Paperless: “{query}”',
				searching: 'Searching Paperless …',
				none: 'Paperless finds nothing for it. Try another search text above.',
				known: 'already among the receipts',
				take: 'Take over and link',
				taking: 'Taking over …'
			},
			vendor: {
				income:
					'An incoming payment: its receipt is your own outgoing invoice, not a vendor’s invoice. Upload it above or link it.',
				noBridge: 'For this, pair the bridge under Integrations.',
				found:
					'Customer portal “{name}”: fetches the invoices from {since} via the bridge and checks whether one fits this payment.',
				login: 'Sign in to {name}',
				fetch: 'Fetch invoices from {name}',
				fetching: 'Fetching invoices …',
				none: 'There is no customer portal for “{name}” yet. Record it once: sign in, click through to an invoice, download it.',
				result: '{listed} invoices found · new: {new} · already there: {known}.',
				linked: ' One of them is linked to this payment.',
				nothingFits: ' None of the new invoices fits this payment by amount and date.',
				fits: 'Fits this payment: {vendor} · {amount} · {date}',
				assign: 'Link to this payment',
				assigned: 'Linked.',
				technical: [
					'The portal is found for the counterparty by its name or its address. The bridge fetches the invoices from the month before the booking; new ones are stored encrypted as receipts, read (if a language model is set up) and go through the normal matching.',
					'If one fits by amount, date and vendor (at least 40 points), it is offered here; it is only linked when you click, as with uploading.'
				]
			},
			portal: 'Open portal',
			portalFromPurpose: 'from the payment reference',
			portalFromPartner: 'saved with the partner',
			upload: 'Upload receipt and link it to this payment',
			uploadHint:
				'PDF or image, also by drag and drop onto here. The receipt is stored encrypted as under Receipts, read and linked to this payment – as your decision, even with few points.',
			uploading: 'Storing and reading …',
			uploaded: 'Linked: {vendor}',
			uploadedPoints: ' – {line}',
			uploadedDuplicate: ' (this receipt already existed)',
			uploadElsewhere:
				'This file is already the receipt “{vendor}” of another payment: {booking}. Nothing has been linked here and nothing changed there.',
			uploadElsewhereUnknown: 'a payment that has not arrived here yet',
			uploadElsewhereOpen: 'Open other payment',
			uploadMove: 'Move it here – the other one will then lack it',
			uploadMoved: 'Moved: the receipt now belongs to this payment; the other one needs one again.',
			uploadUnsupported: 'This is neither a PDF nor an image.',
			uploadTooLarge: 'The file is larger than 15 MB.',
			uploadReadFailed: 'Extraction failed: {error}',
			warn: {
				amount: 'Warning: the receipt says {receipt}, the payment {tx}.',
				'invoice-number': 'Warning: the invoice number {number} is not in the payment reference.',
				unread: 'The receipt has not been read: amount and invoice number could not be checked.'
			},
			drop: 'Drop: link receipt to this payment',
			folderCheck: 'Check folder now',
			folderChecking: 'Checking the folder …',
			folderResult: 'Folder: {count} new read in and matched.',
			folderWaiting:
				'{count} of them wait under Belege → Neu to be read (“read at once” is off, or the sender is still to be confirmed).',
			folderImages: '{count} image(s) without text: check by hand.',
			folderNothing: 'Folder: nothing new.',
			folderDenied: 'The browser was not granted read access to the folder.',
			folderHint:
				'While the app is open, it checks the shared folder every minute. It reads new files with the AI only while “read at once” is on for uploads.'
		}
	},
	integrationen: {
		help: {
			title: 'What is this, and how do I set it up?',
			command: 'In the terminal, in Belege’s folder:',
			doc: 'More in the docs',
			bridge: {
				what: 'The bridge is a small program on your computer. It fetches what a browser may not: the bank through Hibiscus, the mailbox, the language model, customer portals, the exchange and wallets.',
				how: 'Start it in the terminal and type the pairing code it shows in here. It listens to this computer only.'
			},
			bank: {
				what: 'Payments come from Hibiscus (through the bridge), through Enable Banking (banks in Europe, through the bridge) or from a bank statement file in CAMT.053 format.',
				how: 'The file works at once, without the bridge: export it as CAMT.053 in your online banking and upload it here. For Hibiscus, run the setup once in the terminal and allow the accounts. For Enable Banking, create your own application there, run pnpm setup:enablebanking, link the bank below and release the accounts with pnpm setup:enablebanking -- --accounts.'
			},
			ki: {
				what: 'A language model reads vendor, amount, date and number from receipts and helps in four more places – always only on a click (✦).',
				how: 'By default the bridge uses a local model with Ollama: nothing goes out – which is what we advise. A model on the internet, such as DeepSeek (China), only if you choose it in pnpm setup:llm; text is then redacted before it is sent, as far as patterns and lists reach. Le Space runs no AI.',
				howHosted:
					'A hosted bridge answers here. It uses only a model in LibertAI’s attested enclave, whose attestation it checks before every request – no other, and no local one. You enter key, model and the enclave’s pin under Integrations → Bridge → “Settings for the hosted bridge”; they go along at the VM’s next start. Le Space runs no AI.'
			},
			kraken: {
				what: 'Belege reads your Kraken account read-only: ledger, balances and trades, one account per asset, in euros at the day’s rate.',
				how: 'Create an API key at Kraken with only “Query Funds” and “Query Ledger Entries” and enter it during the setup in the terminal. It goes into the keychain.'
			},
			wallets: {
				what: 'Your own crypto addresses as accounts, read-only by the address: transfers, fees and balance, never a private key.',
				how: 'Choose the chain, enter the address, sync. For Bitcoin you enter the account key (zpub, ypub or xpub) instead of an address. The bridge has to run for it; a setup in the terminal is not needed, except for Alchemy if you want to use it (setup:alchemy).'
			},
			aleph: {
				what: 'Aleph Cloud issues no invoices. Belege creates a usage proof as an Eigenbeleg per account and month.',
				how: 'Enter the Aleph account’s address, or have your own Ethereum addresses checked. It only reads; nothing is signed.'
			},
			geraete: {
				what: 'The same books on phone and computer, synced directly between your devices. A device gets them only once it proves the passkey.',
				how: 'Switch sync on, then add the second device by QR code. Optionally the devices meet only on your own network, at a relay in your bridge:'
			},
			backup: {
				what: 'A backup of the books and every receipt file, sealed with a key from your passkey, on Aleph Cloud, paid by the bridge’s Aleph account. You get it back on any device with two things: the same passkey and that account’s address (or the backup’s CID).',
				how: 'Have the bridge make its backup key once, put credits on the address it shows, then click “Back up now” here; once you allow this browser’s key (command below), it backs up without the bridge running. On an empty device: “Restore with existing passkey” and pick the backup. With the vault kept on Aleph (asked after the first backup, or Settings → Keys), the passkey alone finds the books and backups; otherwise enter the account’s address here. Free, without Aleph: “Download backup”, or, in Chrome and Edge on a computer, into a folder by itself – that runs only while the app is open. Back with “Restore from a file”, which also needs a passkey of these books.'
			},
			portale: {
				what: 'Some invoices exist only in a customer portal. The bridge fetches them with a browser of its own on this computer.',
				how: 'Choose a portal or record your own once. You can keep the login in the keychain:'
			},
			'rechnungs-app': {
				what: 'The Le Space invoice app creates Eigenbelege for Belege and learns which of its invoices are paid.',
				how: 'Switch it on here and pair with the invoice app: by invitation or with a comparison code on both sides.'
			},
			zusammenarbeit: {
				what: 'A person with a passkey of their own works in the same books, first the bookkeeping: matching, own receipts, export, backup. They get the keys to read and back up, never the root of your books, and write under their own name.',
				how: 'The bookkeeping makes a join code on their device and sends it to you. You paste it here and send the answer back; only their device can open it.'
			},
			assistent: {
				what: 'A read share of the books for an assistant: one year, redacted, with an expiry.',
				how: 'Choose year and duration, create the share and pass on the command shown. The bridge has to run for it; the share can be ended at any time.'
			}
		},
		overview: {
			intro: 'What is connected to Belege – and what needs you right now.',
			countOk: 'connected',
			countNeeds: 'need you',
			countOff: 'not set up',
			needsTitle: 'Needs you',
			needKind: { err: 'Error', warn: 'Note' },
			need: {
				bridgeOffline: 'the bridge is not responding. Is it running on this Mac?',
				bridgeOfflineDevices:
					'the bridge is not responding – neither here nor via one of your own devices. Is your Mac with the bridge on and connected?',
				bridgeOfflinePhone:
					'no bridge runs on a phone. On your computer, under Devices, share its bridge with your own devices, and add this phone as a device there.',
				deviceRemoved: 'this device was removed on another one; syncing is off.',
				deviceError: 'syncing reports an error.',
				consentEnded:
					'the consent at {bank} (Enable Banking) has ended – consent again, or no more transactions come.',
				consentEnding: 'the consent at {bank} (Enable Banking) ends on {date} – renew it before.',
				neverSynced: '{name} is set up but has never been fetched.',
				krakenRefused: 'the last fetch was refused. A new API key usually helps.',
				walletHints: 'the last fetch left notes (wallets with a note: {count}).'
			},
			group: { basis: 'Foundation', sources: 'Accounts & sources', together: 'Collaboration' },
			groupHint: {
				basis: 'runs on this computer',
				basisViaDevice: 'runs via your Mac',
				sources: 'where payments and receipts come from',
				together: 'other apps and people'
			},
			name: {
				bridge: 'Bridge',
				ki: 'AI – reading receipts',
				geraete: 'Own devices',
				backup: 'Backup',
				bank: 'Bank (Hibiscus, bank statement)',
				kraken: 'Kraken (exchange)',
				wallets: 'Own wallets',
				aleph: 'Aleph Cloud',
				mail: 'Mailbox',
				paperless: 'Paperless-ngx',
				portale: 'Customer portals',
				'rechnungs-app': 'Invoice app',
				zusammenarbeit: 'Collaboration',
				assistent: 'Access for an assistant'
			},
			state: {
				backedUp: 'backed up',
				connected: 'connected',
				unpaired: 'not paired',
				nodeDown: 'reachable · node not connected',
				reconnecting: 'reconnecting …',
				error: 'error',
				checking: 'checking',
				setUp: 'set up',
				attested: 'LibertAI confidential · attestation checked',
				notSetUp: 'not set up',
				on: 'on',
				off: 'off',
				pending: 'from the next unlock',
				removed: 'removed',
				none: 'none',
				onDemand: 'on demand',
				paired: 'paired',
				notPaired: 'not paired',
				viaDevice: 'via your Mac'
			},
			line: {
				backup: 'Books and receipt files, sealed, on Aleph Cloud',
				backupNone: 'Books and receipt files, sealed, on Aleph Cloud',
				bridge: 'On this Mac; fetches transactions, reads receipts, queries nodes',
				bridgeViaDevice: 'Runs on your Mac; this device uses it via device sync',
				ki: 'Reads vendor, amount, date and number from receipts',
				kiAttested: 'Reads receipts · {model} · last checked {time}',
				devicesOn: 'The same books on your devices · {count} connected',
				devicesOff: 'The same books on a phone or second computer',
				bankAccounts: '{count} accounts in the books',
				bankNone: 'Transactions from Hibiscus or a CAMT file',
				kraken: 'The exchange’s ledger, balances and trades, read-only',
				wallets: '{count} wallets, read-only via the address',
				walletsNone: 'Crypto addresses as accounts, read-only',
				aleph: '{count} accounts with credits',
				alephNone: 'Hosting credits of your own Ethereum addresses',
				mail: 'Receipts from the bookkeeping address – under Receipts',
				paperless: 'Documents from your Paperless archive – under Receipts (pnpm setup:paperless)',
				portals: 'Fetch invoices directly from customer accounts',
				invoiceApp: 'Eigenbelege with your number sequence and letterhead',
				members: 'The bookkeeping works in the same books',
				assistant: 'Let someone read one year, redacted, with an expiry'
			},
			when: 'last {when}',
			path: 'Path',
			back: 'All integrations',
			unknown: 'This integration does not exist.',
			settingsMoved: 'Company name, own IBANs, rules, DATEV and chart of accounts are under'
		},
		invoiceApp: {
			title: 'Invoice app',
			intro:
				'Pair Belege with your invoice app (Le Space Rechnungen). It can then create an Eigenbeleg (self-made receipt) for a payment without a receipt – with its number sequence and your letterhead –, and Belege links it to the payment. The connection runs via a relay and is end-to-end encrypted; only the details of that one payment go across.',
			start: 'Connect',
			issued: {
				intro:
					'Your issued invoices come into Receipts as your own invoices, matching links them to incoming payments, and the invoice app learns what is paid – only date and amount, never account or payment reference.',
				sync: 'Sync invoices',
				result:
					'{invoices} invoices in the app, {added} newly taken over, {paid} paid; {reported} payment notices sent to the app.',
				pdfLater:
					'{count} invoices have not arrived yet: their PDF only travels over a direct connection. Try again at the next sync.',
				xml: '{count} XRechnungen taken over: the XML lies beside the PDF as the original.',
				xmlLater:
					'{count} XRechnungen have not arrived yet: they are too large for the relay and only travel over a direct connection. Try again at the next sync.',
				xmlRefused:
					'{count} XRechnungen for invoices taken over earlier were not delivered by the app, or delivered wrong. The receipts stay; try again at the next sync.',
				pairs:
					'{count} cancelled invoices connected with their cancellation document: they cancel out and are no longer open.',
				pairsSetAside:
					'{count} of these were already set aside and stay so. If they should be in the export, open them under Receipts and choose “Take back in”.',
				unpaired:
					'{count} cancelled invoices without a clear cancellation document: taken over, but not connected.',
				requested:
					'{count} invoices requested afterwards linked to their payments; an Eigenbeleg that stood there is unlinked and stays stored.'
			},
			offHint:
				'Only when you click here does Belege go online: it asks api.aleph.im for the Le Space relays and connects to one; after that only while an invoice app is paired; after unpairing, Belege goes offline again. Who sees what in the process is in the privacy dialog under “Le Space relays”.',
			starting: 'Connecting …',
			failed: 'The connection could not be established:',
			invitation: 'Invitation link from the invoice app (Connections → Invitation)',
			pair: 'Connect with invitation',
			peerId: 'Or: peer ID of the invoice app (Connections → This app)',
			pairByCode: 'Connect by code',
			showCode: 'Type this code into the invoice app and approve it there:',
			busy: 'Connecting …',
			paired: 'Paired since {since}.',
			unpair: 'Unpair',
			ownPeerId: 'Peer ID of Belege:'
		},
		title: 'Integrations',
		bridge: {
			title: 'Bridge',
			check: 'Check status',
			intro:
				'The bridge runs on this computer (127.0.0.1) and fetches transactions from Hibiscus. Accounts whose IBAN is not approved never leave it.',
			checking: 'Checking …',
			online: 'Bridge reachable',
			paired: 'this device is paired',
			unpaired: 'not paired',
			viaDevice: 'via your Mac (own device)',
			viaStream: 'via its own node (a device of these books)',
			reconnecting:
				'reconnecting … – its node is not connected right now; commands wait for it a moment.',
			nodeDown:
				'its node is not connected right now – its functions (rates, accounts, receipts) cannot reach it. The app dials it again; otherwise reload the page.',
			viaStreamHint:
				'The bridge is a device of these books: every device of yours reaches it through the relays, with no browser open on the computer. Pairing and setting up happen on the computer.',
			invitation: 'The bridge’s invitation',
			pairInvitation: 'Pair by invitation',
			invitationHint:
				'The bridge shows the invitation (web+ucep:pair?…) in the terminal on start-up, as long as it is not a device of the books yet. This device hands it a key of its own (never the books’ device key); from then on every device of yours reaches it through the relays.',
			viaDeviceHint:
				'This device uses your Mac’s bridge. Pairing, setting up and unpairing happen there; only read-only queries and receipt reading go across from here.',
			onAPhone:
				'No bridge runs here: it is a program on your computer. This phone uses it over device sync – on the computer, under Devices, switch on “Share this computer’s bridge with your own devices”, add this phone as a device there, and keep the Belege tab on the computer open and unlocked.',
			noHibiscus: 'Hibiscus is not set up yet',
			offline: 'Bridge not reachable',
			noneHere: 'No bridge answers on this computer',
			originRefused:
				'The bridge runs but does not let this page ({origin}) in: it is not on its list of allowed pages (appOrigins).',
			unknown: 'Status unknown',
			url: 'Bridge address',
			code: 'Pairing code',
			pair: 'Pair',
			codeHint: 'The bridge shows the code in the terminal on start-up ({when}).',
			codeHintPaired: 'a device is already paired: restart with --pair',
			codeHintFirst: 'one-time, valid for 10 minutes',
			unpair: 'Remove pairing',
			unpairLocal: 'Remove pairing with the bridge on this computer',
			unpairHostedOnly:
				'The bridge of these books is the hosted one. It is stopped on its own card, not here; no bridge on this computer is paired.',
			switchLocal: 'Use the bridge on this computer instead',
			switchLocalHint:
				'A bridge answers on this computer. Paired with its pairing code, it becomes the bridge of these books. The hosted bridge, its settings and its VM stay; once the VM is unlocked again, it is the books’ bridge again.',
			nodeNotPaired:
				'Paired by code, but the bridge’s network node could not be paired: {error} Without it none of the bridge’s functions answers. “Status prüfen” tries again.',
			unpairOffline:
				'The bridge was not reachable: the pairing is only removed on this device. On the bridge, `pnpm bridge -- --revoke-all` removes all pairings.',
			unpairElsewhere:
				'Only the device that paired the bridge, or the computer the bridge runs on, removes this pairing. Nothing was changed here.'
		},
		bridgeStatus: {
			title: 'Which bridge answers?',
			hint: 'Green: running and unlocked. Amber: running, but still waiting for you. Grey: nothing started. Red only when a paired bridge does not answer.',
			name: {
				local: 'This computer',
				aleph: 'Aleph VM (AMD SEV-SNP)',
				near: 'Phala VM over NEAR (Intel TDX)'
			},
			state: {
				local: {
					answers: 'answers',
					viaDevice: 'answers through your own device',
					nodeDown: 'answers, node not connected',
					reconnecting: 'reconnecting …',
					silent: 'paired, not answering',
					none: 'no bridge here'
				},
				aleph: {
					answers: 'unlocked · confidential · answers',
					unlocked: 'unlocked · confidential',
					silent: 'unlocked, not answering',
					starting: 'unlocked · still starting',
					notUp: 'unlocked, did not come up',
					locked: 'running · still locked',
					gone: 'not held by Aleph',
					stopped: 'stopped',
					none: 'no VM'
				},
				near: {
					answers: 'attested · confidential · answers',
					unlocked: 'attested · confidential',
					silent: 'attested, not answering',
					pending: 'request pending',
					none: 'no VM'
				}
			},
			detail: {
				locked: 'Type the image’s passphrase below and unlock.',
				attested: 'last attested {date}',
				stopped: 'since {date}',
				starting: 'Its bridge is still starting; that usually takes a minute or two.',
				notUp: 'What is missing is said below, at the hosted bridge.',
				localSilent: 'Is it running (pnpm bridge)?'
			}
		},
		hostedBridge: {
			title: 'Hosted bridge on Aleph',
			intro:
				'The bridge in a confidential VM on Aleph (AMD SEV-SNP). This browser checks the VM’s attestation: that it boots the published image on Aleph’s published runtime and has the books’ key as its owner. Only then does it get the passphrase and its key, and it is paired with these books. Le Space sees no key.',
			instance: 'INSTANCE hash',
			passphrase: 'Image passphrase',
			unlock: 'Attest and unlock',
			hint: 'The passphrase is stored nowhere. After the VM restarts, unlock it here again.',
			attested: 'Hosted, attested',
			attestedAt: 'last attested {date}',
			measurement: 'Measurement:',
			ownImage: {
				title: 'Bridge image of your own',
				none: 'None yet: the VM starts Le Space’s shared image, whose passphrase you type.',
				built:
					'Built {date}. The next start uses it, and it unlocks with a passphrase only your books know – you type none.',
				store: 'Image (STORE):',
				older:
					'This image holds an older bridge than this version of Belege. Build it again (“Build again”) and start a new VM afterwards: a running VM keeps the image it started with.',
				build: 'Build the bridge image',
				reserveShort:
					'Not possible yet: the books’ Aleph key holds {credits} credits, and Aleph wants a day of the builder in reserve first, {needed} credits. Only about a quarter of an hour of it is used. Load credits onto this address:',
				reserveCheck: 'Check again',
				rebuild: 'Build again',
				hint: 'About 20 minutes; keep this window open. An attested build service (confidential VM, AMD SEV-SNP) seals the image with a passphrase from your books and is deleted afterwards. Paid by the books’ Aleph key: about a quarter of an hour of the build service, and the image (just under 1 GB) while it stays on Aleph. Aleph wants a day of the build service in reserve for it, about 2 million credits.',
				packageLater:
					'For now there is an image of your own only when the books’ Aleph key pays the VM. With a Le Space plan the VM starts the shared image.',
				startHint:
					'The VM starts your own bridge image; the browser derives its passphrase from your books. The measurement names the books’ Aleph key, and only it unlocks the VM. Aleph takes it only with a day in reserve.'
			},
			journey: {
				kicker: 'Own bridge image · about 16 minutes',
				title: 'Your bridge image is being made',
				tab: '{pct} % · Your bridge image is being made',
				leave: 'Your bridge image is being made right now. Leaving the page now stops the build.',
				minimize: 'Minimise',
				expand: 'Show',
				close: 'Close',
				step: 'Step {n} of {of}',
				share: '{pct} % done',
				left: 'about {minutes} min to go',
				endsAt: 'ready around {time}',
				phone:
					'On a phone: stay in Belege until the build is done. The screen stays on; switch to another app, and the phone puts the tab to sleep after a few minutes, and the build breaks off.',
				phoneTone:
					'A soft note every two seconds keeps the page awake, even if you switch briefly; the media notification leads back.',
				cameBack:
					'The page was in the background for {seconds} s. Please stay here until the build is done.',
				keepOpen:
					'Your screen stays on. Keep this window open – you can minimise it. Closing it stops the build, and the builder is forgotten the next time you open the card.',
				failedTitle: 'The build stopped',
				failedText:
					'A builder that was already running is forgotten. You can try again afterwards.',
				stoppedAt: 'Stopped at step {n} · {station}',
				doneTitle: 'Done – your bridge image is ready!',
				doneText:
					'Sealed with a passphrase only your books know – not Le Space, not the node. The next start uses your image.',
				attested: 'Connections confirmed: {count}',
				mib: '{got} of {size} MiB',
				rate: '{rate} MiB/s',
				attempt: 'try {n} of {of}',
				retryNote:
					'The connection broke off – no problem: your image is already here, only the upload runs again.',
				fetched: '{pct} % fetched',
				flowTitle: 'What is flowing where right now',
				evidenceTitle: 'To check yourself',
				evidenceNone: 'As soon as the builder answers, what the hardware measured appears here.',
				evidenceNoneStopped: 'The builder did not answer; nothing was measured.',
				matches: 'matches',
				hardwareTitle: 'The hardware behind it',
				hardware: {
					sev: 'AMD SEV-SNP: confidential VMs',
					epyc: 'AMD EPYC processors'
				},
				stations: {
					wake: {
						label: 'Builder',
						duration: 'about 4 min',
						title: 'Your personal builder is waking up',
						text: 'Aleph starts a confidential VM (AMD SEV-SNP), signed by your books’ Aleph key. It gets the public bridge image, but no passphrase yet.',
						mini: 'Your builder is waking up'
					},
					check: {
						label: 'Genuine',
						duration: 'a few seconds',
						title: 'Confirmed genuine!',
						text: 'Through a Le Space relay the AMD processor confirms: exactly the published code runs here. Only now does your passphrase set off.',
						mini: 'Confirming it is genuine'
					},
					seal: {
						label: 'Seal',
						duration: 'about 2 min',
						title: 'Your image is being sealed',
						text: 'With a passphrase the browser derives from your books. Not Le Space, not the node – only your books know it.',
						mini: 'Your image is being sealed'
					},
					fetch: {
						label: 'Fetch',
						duration: 'about 9 min',
						title: 'Your image is on its way to you',
						text: 'Piece by piece, over checked connections. Le Space sees encrypted bytes only.',
						mini: 'Your image is on its way'
					},
					store: {
						label: 'Stored',
						duration: 'about 1–2 min',
						title: 'Safely stored',
						text: 'Your books’ Aleph key signs your sealed image, the browser uploads it to Aleph, and Aleph confirms it. Then the builder is forgotten.',
						mini: 'Your image is being stored'
					}
				},
				sub: {
					ask: 'Builder requested (V-PROGRAM, signed by your books’ key)',
					boot: 'A confidential node starts the builder’s VM',
					answer: 'The builder answers',
					relay: 'Connection through the relay is up (it sees only encrypted data)',
					report: 'Report of the AMD processor received, AMD’s certificate chain checked',
					match: 'Measurement matches the one fixed in Belege',
					send: 'Passphrase sent encrypted to exactly this builder',
					verify: 'Base image unpacked, SHA-256 checked',
					luks: 'Sealed with LUKS – the builder forgets the passphrase afterwards',
					lanes: 'Several connections side by side, each confirmed by the hardware',
					bytes: 'Pieces arriving',
					sign: 'Storage message (STORE) signed by your books’ key',
					upload: 'Sealed image uploaded to Aleph',
					confirm: 'Aleph confirms it is stored'
				},
				flow: {
					program: 'Order for the builder',
					report: 'The processor’s report',
					passphrase: 'Passphrase, encrypted',
					pieces: 'Pieces of your sealed image',
					image: 'Your sealed image'
				},
				marks: {
					measuring: 'measuring…',
					measured: 'measured',
					attested: 'report checked',
					mismatch: 'does not match',
					sealing: 'key arriving',
					sealed: 'sealed with your key',
					lanes: '{count} connections checked',
					signing: 'signing…',
					signed: 'signed by you',
					stored: 'stored'
				},
				places: {
					browser: 'Your browser',
					relay: 'Le Space relay',
					node: 'Confidential node',
					aleph: 'Aleph storage'
				},
				evidence: {
					commit: 'Source at',
					plain: 'Base image (SHA-256)',
					expected: 'Expected measurement (in Belege)',
					vprogram: 'Builder (V-PROGRAM)',
					node: 'Node',
					relay: 'Relay',
					measured: 'Measured by the AMD processor',
					cid: 'Your image’s content address',
					store: 'Your image on Aleph (STORE)'
				}
			},
			startHint:
				'The VM belongs to the books’ Aleph key: the measurement names it, and only it unlocks the VM. Aleph takes it only with a day in reserve.',
			payer: {
				title: 'Who pays the VM?',
				lespace:
					'Le Space, from the books’ plan: no wallet, no crypto. An account of Le Space for these books only pays the VM; the books’ key starts and stops it on its behalf. Le Space could stop it too, but not unlock it.',
				books:
					'The books’ Aleph key itself: Aleph credits sit on its address. Then Le Space charges nothing.',
				unanswered:
					'Le Space Credits do not answer right now: whether a plan is running and how many hours it has left is not known. A start from the plan is not possible this way. The books’ own Aleph key pays only if you choose it here.',
				askAgain: 'Ask again',
				creditsOff: 'For a plan, switch on Le Space Credits (Integrations → Aleph).',
				plan: 'Plan {plan}: {hours} h left.',
				noPlan: 'No plan yet. Balance: {balance}. A plan is paid from the balance:',
				choose: '{plan} · {hours} h · {price}',
				buyTitle:
					'Monthly plan “{plan}”: {hours} hours of VM per month for {price}, paid from the balance. The first period starts at once; the plan renews every month while the balance lasts and can be cancelled at the end of the period (Integrations → Aleph → Le Space Credits → “Cancel contracts here”).',
				buy: 'Book now (paid)'
			},
			plans: {
				'bridge-s': 'Now and then',
				'bridge-m': 'Daily',
				'bridge-always': 'Always on'
			},
			node: 'Node',
			nodesLoading: 'Loading Aleph’s confidential nodes …',
			nodesNone: 'No node on Aleph offers a confidential VM right now.',
			nodeTight: '{name} (little room)',
			nodeUnverifiable: '{name} (could not be checked last time)',
			errorDetail: 'The message as it came: {detail}',
			start: 'Start',
			running: 'VM running since {date}',
			usage: '{hours} h, about {credits} credits ({perHour} credits/h)',
			usageHours: '{hours} h',
			stop: 'Stop',
			stopped: 'Stopped {date}',
			requestedBadge: 'Start requested',
			requested: 'Start requested at Aleph {date}, not confirmed yet',
			requestedHint:
				'The start went to Aleph, its answer did not arrive here. The books ask Aleph what became of it. “Unlock” waits for the confirmation and then carries on; “Stop” ends the VM, or discards the request when Aleph does not know it.',
			notStarted: 'The start of {date} did not reach Aleph: no VM ran.',
			notStartedRefused: 'Aleph refused the start of {date}: no VM ran.',
			startDiscarded:
				'Aleph does not know this VM: the request is discarded, nothing went to Aleph.',
			startedAt: 'started {date}',
			goneAtAleph:
				'Aleph does not hold this VM: it is unknown there, rejected or removed, and no FORGET says since when. So it shows here neither as running nor as unlocked, and its runtime is no longer counted. “Stop” records it as ended.',
			endGone: 'Record as ended',
			endedGone: 'Recorded as ended: Aleph does not hold this VM, no FORGET went out.',
			stoppedItself: 'Stopped itself {date}',
			autoStop: {
				title: 'Stop by itself',
				intro:
					'The VM costs credits while it runs. Choose here when it stops by itself: after a while without a request from a device, daily at a time, or both – never while a request runs. For this, this browser signs a FORGET of exactly this VM with the key that pays for it; the VM sends it to Aleph when the time has come. It holds no key.',
				idle: 'After a quiet time',
				idleOff: 'Never',
				idleMinutes: '{minutes} minutes',
				idleHours: '{hours} hours',
				idleOne: '1 hour',
				idleOther: 'Another time',
				idleCustom: 'Minutes without a request ({min}–{max})',
				daily: 'Daily at (empty: never)',
				zone: 'Time zone: {zone}',
				postponed: 'Postponed until {date}',
				save: 'Save',
				saving: 'Saving …',
				saved: 'Saved.',
				savedHandedOver: 'Saved and handed to the running VM.',
				savedNotHandedOver:
					'Saved. The running VM does not have it yet: {reason} It applies from the next unlock.',
				off: 'Off: the VM runs until you stop it.',
				defaultOff:
					'Off for now, until a paid test run on a real node has passed. An image without this ability ignores the setting.',
				ownerOnly: 'Only an owner’s device can set this.',
				imageCannot: 'This VM’s image cannot stop itself yet.',
				due: {
					idle: 'Stops itself around {time} if no request comes until then.',
					schedule: 'Stops itself around {time} (daily time).'
				},
				stopping: 'Is stopping itself (since {time}).',
				warning: {
					idle: 'The hosted bridge stops itself around {time}: no request came for a while.',
					schedule: 'The hosted bridge stops itself around {time} (daily time).'
				},
				differs: {
					notHanded: {
						member:
							'This VM did not get the setting: it was unlocked on a member’s device, which cannot sign its FORGET. It runs until someone stops it.',
						limit:
							'This VM did not get the setting: the unlock already carried as many credentials as it takes at once. It runs until someone stops it.',
						other: 'This VM did not get the setting. It runs until someone stops it.'
					},
					outdated:
						'This VM still holds the previous setting and stops by that one, not by the one saved here.',
					'still-on':
						'In the books “Stop by itself” is off, but this VM still holds a setting and stops by it.',
					fixOwner: '“Save” hands it the setting now.',
					fixMember: 'It applies only after unlocking again on an owner’s device.'
				},
				later: '1 hour later',
				laterFailed: 'Could not postpone: {reason}'
			},
			alreadyStopped:
				'The VM was already stopped on {date}: Aleph had forgotten it before, nothing more went to Aleph.',
			alephUnknown:
				'Aleph does not answer right now: whether the VM is still running is not confirmed. Runtime and credits are counted from the start until now.',
			resume: 'Unlock',
			download: {
				of: '{received} of {total} MB · {seconds} s · {host}',
				some: '{received} MB · {seconds} s · {host}',
				slow: 'Aleph is slow right now. That is on Aleph’s side, not your books’; the VM keeps running meanwhile.'
			},
			resumeHint:
				'The browser checks the VM’s attestation first; the passphrase is stored nowhere. If the VM does not come up, stop it here and start again on another node.',
			locked:
				'The VM is running at Aleph but still locked: it has neither the passphrase nor its key, so it does not answer yet. Type the image’s passphrase and unlock it.',
			notUp:
				'The VM has not come up since the unlock: its bridge has not reached this device. Most often the image’s passphrase was wrong – the VM accepts it but cannot open its disk with it. Copy the passphrase afresh and unlock the same VM again; that costs nothing extra, it is running anyway. If that does not help, stop it here and start again.',
			unlockAgain: 'Unlock again',
			vmStart: {
				starting:
					'The VM is unlocked and its bridge is still starting: after the unlock that usually takes a minute or two. Until then it does not answer this device.',
				nodeStuck:
					'The bridge in the VM is running, but its node has not started for minutes – so no device reaches it. It is not the passphrase: the disk is open. Stop the VM and start a new one; if your own bridge image is older than this version of Belege, build it again first (“Build again”).',
				noRelay:
					'The bridge in the VM is running, but no relay has held a reservation for its node for minutes: devices reach it only directly under the VM’s name. Check the “Network” menu at the top to see whether a Le Space relay is reachable.'
			},
			existing: 'Unlock a VM that is already running',
			instanceHash: 'INSTANCE:',
			copy: 'Copy',
			copied: 'Copied',
			cancel: 'Cancel',
			paused:
				'The network is paused: nothing is asked here and nothing started, unlocked or built until you resume in the “Network” menu at the top.',
			pausedRunning:
				'The VM keeps running and keeps costing. You can stop it now too: for that only Aleph is contacted.',
			cancelled: 'Cancelled. The VM keeps running: “Unlock” tries again, “Stop” stops it.',
			instances: {
				title: 'VMs of the books’ Aleph key',
				loading: 'Asking Aleph for the books’ VMs …',
				none: 'Aleph holds no VM of these books.',
				error: 'Aleph did not return the list of VMs.',
				refresh: 'Refresh',
				created: 'created {date}',
				known: 'Known to Belege',
				pick: 'Pick to unlock',
				confirmStop:
					'Stop the VM {hash}? Aleph forgets it and its node stops it; what ran in it is gone.'
			},
			phase: {
				node: 'Checking the node …',
				payer: 'Asking Le Space Credits for the authorization …',
				requested: 'Aleph is taking the VM …',
				network: 'The node is starting the VM, port 443 …',
				boot: 'The VM is still booting, trying again shortly …',
				bootTry: 'Try {attempt} of {tries}: the VM is not answering yet – {reason}',
				networkTry: 'The node is starting the VM, port 443 … (try {attempt} of {tries})',
				waitWhy: 'The VM is not answering yet ({reason}), waiting …',
				instance: 'Asking Aleph for the INSTANCE …',
				runtime: 'Asking Aleph for its SEV-SNP runtime …',
				bundle:
					'Loading Aleph’s SEV-SNP runtime (about 15 MB, from this browser after the first time) …',
				measure: 'Computing the expected measurement …',
				attest: 'Checking the VM’s attestation …',
				wait: 'The VM is not answering yet, waiting …',
				unlock: 'Unlocking and pairing …',
				ownImage: {
					start: 'Starting the build service (a V-PROGRAM, signed by the books’ Aleph key) …',
					attest: 'Checking the build service’s attestation …',
					build: 'The build service seals the image with your books’ passphrase …',
					fetch: 'Fetching the sealed image …',
					fetchOf: 'Fetching the sealed image: {received} of {total} MB …',
					sign: 'Signing the image for Aleph …',
					upload: 'Uploading the sealed image to Aleph …',
					uploadOf: 'Uploading the sealed image to {host} ({total} MB) …',
					confirm: 'Waiting for Aleph to confirm the image …'
				}
			},
			band: {
				title: 'NEAR Hackathon 2026',
				text: 'This project was built during the hackathon.',
				small: 'PILOT · AGPL-3.0',
				close: 'Close this note'
			}
		},
		nearBridge: {
			title: 'Hosted bridge on Phala, through NEAR',
			intro:
				'The bridge in a confidential VM (Intel TDX) on Phala, started and stopped through a contract on NEAR. The contract checks the VM’s attestation – the hardware’s signature, the measured image and the machine – and only then does this browser seal what the bridge starts with to the VM’s own key: its key of these books, its own peer key, the relays and your devices. It is paired with these books in the same step. Le Space starts the VM and sees no key.',
			testnet:
				'NEAR testnet, a prototype for the NEAR hackathon: test data only. A test VM runs for an hour at most, and only a few run at once; when the day’s quota is used, the start says so.',
			account: 'NEAR account of the books',
			balance: 'Balance',
			paused:
				'The network is paused: nothing is asked and nothing started here until you resume in the “Network” menu at the top.',
			pausedRunning:
				'The bridge keeps running. You can stop it now too: for that only NEAR is contacted.',
			notFunded: 'not funded yet',
			fund: 'Send this account a little testnet NEAR (0.1 is plenty). It pays the gas and, once, 0.01 NEAR storage at the contract.',
			state: 'Bridge',
			attested: 'running, attested',
			pending: 'request open: {kind}',
			start: 'Start and pair',
			stop: 'Stop',
			stopping: 'Stopping: the contract forgets the VM, Le Space deletes it …',
			refresh: 'Refresh',
			phase: {
				requested: 'requested on NEAR',
				provisioned: 'VM provisioned',
				booting: 'booting',
				attested: 'attested',
				secretsHandedOver: 'paired'
			}
		},
		hostedSettings: {
			title: 'Settings for the hosted bridge',
			intro:
				'What a hosted bridge – on Aleph or on Phala through NEAR – starts with besides its pairing: mail, Kraken, Paperless, Alchemy, Enable Banking and a language model in LibertAI’s attested enclave. Kept sealed in these books and handed only to a VM whose attestation holds, at each start. The bridge on this computer keeps its own and keeps working. Not here: Hibiscus (it stays on your computer), any other language model (a hosted bridge uses only one in the enclave, whose attestation it checks before every request) and portals (a hosted bridge has no browser to log in with).',
			kept: 'Kept for the hosted bridge: {names}.',
			none: 'Nothing kept for the hosted bridge yet: it starts paired, without accounts.',
			viewHint:
				'What is kept. Anything secret – passwords, keys, tokens – is never shown again, only that it is stored. Entering it anew overwrites it.',
			secretPart: 'Secret part',
			secretKept: 'stored',
			secretMissing: 'missing',
			field: {
				host: 'IMAP server',
				port: 'Port',
				user: 'User',
				accountingAddress: 'Accounting address',
				model: 'Model',
				itemHash: 'Enclave item hash',
				measurement: 'Enclave measurement',
				baseUrl: 'Address'
			},
			takeOver: 'Take over from the bridge on this computer',
			takeOverHint:
				'The bridge you paired hands its accounts and settings to this device over the stream – only to the device that paired it – and they are kept here, sealed. Do this before a hosted bridge becomes the books’ bridge.',
			takeOverHosted:
				'Not possible right now: the books’ bridge is a hosted one. The question would go to the VM, not to this computer, and bring nothing new. Enter the values by hand below – or pair the bridge on this computer again first and take over then.',
			forget: 'Forget',
			forgetConfirm:
				'Forget the settings kept for the hosted bridge? The bridge on your computer keeps its own.',
			mail: 'Mail (IMAP)',
			mailHost: 'IMAP server',
			mailPort: 'Port',
			mailUser: 'User',
			mailAccounting: 'Accounting address (optional)',
			password: 'Password',
			apiKey: 'API key',
			apiSecret: 'API secret',
			apiToken: 'API token',
			paperlessUrl: 'Paperless address (https://…)',
			keep: 'Keep for the hosted bridge',
			saved: 'Kept, sealed. It goes along at the next start.',
			savedRunning:
				'Kept, sealed. A running VM gets it only at its next start: stop it and start it again.',
			llm: 'AI in LibertAI’s attested enclave',
			llmHint:
				'Comes along when taken over from the bridge on this computer, once pnpm setup:llm bound it to LibertAI confidential. Or enter it here: key, model and the enclave’s pin (item hash and measurement, from llm.tee in this computer’s bridge.json). The hosted bridge checks the enclave against this pin before every request and sends nothing otherwise.',
			llmModel: 'Model',
			llmItemHash: 'Enclave item hash',
			llmMeasurement: 'Enclave measurement',
			othersHint:
				'Enable Banking, CoinGecko, a Blockscout key and the Bitcoin key in its keychain come along when taken over from the bridge on this computer. Bitcoin keys you entered in the app do not need that: they go along with every sync.'
		},
		hibiscus: {
			title: 'Hibiscus',
			none: 'No approved accounts.',
			reload: 'Reload',
			lastSync: 'last {date}',
			balanceOn: 'on {date}',
			sync: 'Sync now',
			syncing: 'Syncing …',
			syncHint: 'The first time the last 90 days, after that from the last sync.',
			fromLabel: 'From date (optional)',
			syncHintFrom:
				'Fetches all transactions from this day, as far as Hibiscus has retrieved them from the bank. Existing ones are not created twice.'
		},
		enableBanking: {
			title: 'Through Enable Banking',
			intro:
				'For banks without Hibiscus: Enable Banking, an account information service with an EU licence, reads accounts and transactions after you consent at your bank. The bridge talks to your own Enable Banking application; you enter your bank password only on the bank’s own page.',
			needsBridge: 'Needs the paired bridge.',
			needTitle: 'What you need:',
			need1:
				'An application of your own at Enable Banking (Control Panel, environment “Production”): it gives you an application id and a private key file. Link your accounts there (“Link accounts”) – then it is active in restricted mode, for exactly those accounts.',
			need2: 'Registered as the application’s redirect URL:',
			need3: 'In the terminal, in Belege’s folder:',
			kind: { business: 'Business account', personal: 'Personal account' },
			kindLabel: 'Kind of account',
			validUntil: 'consent until {date}',
			renew: 'Renew',
			unlink: 'Unlink',
			unlinkConfirm:
				'Unlink {bank}? Enable Banking ends the consent; transactions already fetched stay in the books.',
			leavesTitle: 'What goes out',
			leaves: [
				'To Enable Banking: which bank you link, your accounts there (IBAN, name, currency) and the transactions of the accounts you release and fetch. They pass through its servers; also this computer’s IP address.',
				'To your bank: your sign-in and the consent, on its own page. Neither Belege nor the bridge sees your bank password.',
				'Not: receipts, bookings from other sources, anything from your books. The browser never talks to Enable Banking, only the bridge does.'
			],
			technical: [
				'Only the bridge talks to api.enablebanking.com. Every request is signed with your application’s private key (RS256 JWT, valid ten minutes, kid = application id); no redirect is followed, time and answer size are limited.',
				'The key and the sessions are encrypted (AES-256-GCM) in enablebanking.sealed beside bridge.json; the key to it is held by the macOS Keychain or the Windows Credential Manager.',
				'The bank sends the browser back to /integrationen/bank/verbunden with a one-time code. The page takes it out of the address at once; the bridge accepts it only for a consent it started itself, once and within 30 minutes. Without the key it is worthless.',
				'Accounts leave the bridge only with a released IBAN ending; the app gets only the last four characters of the IBAN and a hash. Fetching happens only on your click. A consent lasts 180 days at most; “Unlink” ends it at Enable Banking.'
			],
			afterLink:
				'On the Bank page you choose which accounts go into the books, and fetch their transactions.',
			staysInBridge: 'Stays in the bridge: not released.',
			continuesCamt:
				'Continues the account from the statement file – from the day after its last booking.',
			lastFetch: 'last fetched on {date}',
			maybeHibiscus:
				' A Hibiscus account ends the same – if Hibiscus fetches it already, it comes twice.',
			fetch: 'Fetch transactions',
			fetching: 'Fetching transactions …',
			fetchHint:
				'The first time the last 90 days, then from a week before the last fetch. Banks allow only a few fetches a day – fetching happens only on this click.',
			pending: ' {count} pending transactions come once the bank books them.',
			incomplete: ' Not all pages fetched – fetch again.',
			noneAllowed:
				'No account leaves the bridge yet. Which accounts may go into the books, you decide in the terminal:',
			country: 'Country',
			bank: 'Bank',
			bankPlaceholder: '{count} banks – type a name',
			start: 'Consent at the bank',
			going: 'On to the bank …',
			startHint:
				'You go to your bank’s page, sign in there and allow read access for {days} days. Then you come back here and unlock Belege once more.',
			returned: {
				title: 'Bank linked?',
				working: 'The bank’s answer goes to the bridge …',
				linked: '{bank} is linked: {count} accounts.',
				refused: 'The bank gave no consent – cancelled or refused. Nothing is linked.',
				notOurs:
					'This answer does not belong to the consent started in this tab. Nothing is linked; start the consent again.',
				notPaired: 'This device is not paired with the bridge.',
				none: 'No answer from a bank arrived here.',
				pasteLabel:
					'If the bank sent you to another address (when developing on localhost, say): paste the whole address from the address bar here.',
				pasteUse: 'Use this answer',
				pasteInvalid: 'This address holds no answer from a bank.',
				back: 'To the Bank page'
			}
		},
		cards: {
			title: 'Company credit cards',
			intro:
				'Each card is an account of its own: its statement (the card issuer’s CSV) becomes payments line by line, which receipts find like any payment – paid by the company, in the euros the card charged. The file is read only here in the browser.',
			add: 'Add a card',
			name: 'Name of the card',
			last4: 'Last 4 digits',
			save: 'Add card',
			choose: 'Read a statement (CSV) …',
			lines: '{count} bookings',
			previewTitle: 'Statement for {name}',
			mappingHint:
				'The columns are recognised by their names. Where one does not fit, pick it here; the choice holds for the next statement of this format too.',
			field: {
				date: 'Transaction date',
				postingDate: 'Posting date',
				description: 'Merchant / text',
				amount: 'Amount (EUR)',
				debit: 'Debit',
				credit: 'Credit',
				currency: 'Currency',
				originalAmount: 'Original amount',
				originalCurrency: 'Original currency',
				rate: 'Rate',
				reference: 'Reference'
			},
			invert: 'Charges are positive amounts in the file',
			settlement: 'Settled from the bank account',
			summary:
				'{count} bookings · charges {out} · credits {in} · {skipped} rows skipped (no date, no amount or another billing currency)',
			import: 'Import',
			cancel: 'Cancel',
			imported: '{name}: {new} new, {skipped} there already.',
			error: {
				name: 'The card needs a name.',
				last4: 'The last 4 digits of the card, please.',
				noTable: 'This file has no table with a date and an amount.',
				ambiguousDates:
					'The dates in this file could be day/month or month/day, and none of them settles it (no day above 12). Nothing is imported: export the statement with ISO dates (2026-01-31) or with a longer period, or ask the card issuer which order it uses.',
				mixedDates:
					'The dates in this file are written both day/month and month/day. Nothing is imported: export the statement again from the card issuer.'
			},
			adviser:
				'Enter the card’s ledger account under Settings → Bookkeeping, as for a bank account; which one is for the tax adviser.'
		},
		camt: {
			choose: 'Choose bank statement …',
			reading: 'Reading bank statement …',
			title: 'Import bank statement (CAMT.053)',
			intro:
				'For banks without a Hibiscus connection (such as Revolut): the bank statement’s CAMT.053 file. It is only read here in the browser.',
			pending: ' · {count} pending (not imported)'
		},
		ki: {
			title: 'AI – reading receipts',
			simple:
				'The AI only reads receipts: vendor, amount, date, invoice number. Linking them to payments is done by the app itself, traceably by points.',
			keyWhere:
				'The API key lives only in the bridge’s keychain – change it with pnpm setup:llm. It never reaches the browser.',
			keyWhereHosted:
				'A hosted bridge answers here. Its API key is kept sealed in these books and handed only to a VM whose attestation holds, at its start – change it under “Settings for the hosted bridge”, then stop the VM and start it again. It is never shown again.',
			hostedNoModel: 'No language model is set up for the hosted bridge.',
			hostedNoModelHow:
				'It accepts only a model in LibertAI’s attested enclave. Enter key, model and the enclave’s pin here:',
			hostedNoModelRestart:
				'Then stop the VM and start it again: the model comes along only at its next start.',
			keyMissingHosted: 'missing – enter it under “Settings for the hosted bridge”',
			authServNoneHosted: 'not set',
			technicalHosted: [
				'The hosted bridge sends a PDF’s text layer (or the text of an email) only to a model in LibertAI’s attested enclave. Before every request it checks the enclave’s attestation against the pin (item hash and measurement); if it does not hold, nothing is sent. What was sent is shown at the receipt under “Sent to the AI”.',
				'The answer is checked (gross present, currency ISO, dates valid, net + VAT = gross). If it fails or breaks off, the bridge asks a second time.',
				'Key, model and pin are kept sealed in these books and go only to a VM whose attestation holds, at its start. No answer of the bridge contains the key – its status only says “present” or “missing”.'
			],
			ollama: {
				title: 'Guide: reading locally with Ollama – the default; nothing leaves the computer',
				intro:
					'By default a model on your computer reads the receipts, not a provider on the internet. Free, but slower: about two minutes per receipt on an Intel Mac.',
				steps: [
					'Install Ollama from ollama.com/download and start it.',
					'Download the model – the default, for 16 GB memory: ollama pull qwen3:4b-instruct-2507-q4_K_M (2.5 GB); with 32 GB or more, reading better: qwen3:30b-a3b-instruct-2507-q4_K_M (18 GB).',
					'Set a larger context and a longer keep-alive (launchctl setenv OLLAMA_CONTEXT_LENGTH 16384 and OLLAMA_KEEP_ALIVE 2h), then restart Ollama.',
					'pnpm setup:llm: 1 (Ollama), then Enter for the defaults (or the larger model’s name) – no API key. Then restart the bridge.',
					'Under “Storage and AI”, set the concurrent AI requests per run to 1.'
				],
				doc: 'The whole guide, with measurements and help when something goes wrong'
			},
			ollamaMissing: {
				unreachable:
					'Ollama is not installed or not running on this computer. Until it is, nothing is read with AI – and no model on the internet is used instead.',
				modelMissing: 'Ollama runs, but the model {model} is not downloaded yet.',
				steps: [
					'Install Ollama: ollama.com/download (on a Mac also: brew install --cask ollama).',
					'Download the model: ollama pull {model}',
					'Start Ollama (the app, or ollama serve), then restart the bridge (pnpm bridge).'
				],
				stepsModel: [
					'Download the model: ollama pull {model}',
					'Then restart the bridge (pnpm bridge).'
				]
			},
			defaultQuestion: {
				title: 'DeepSeek (China) reads your receipts – because it was the default until now.',
				text: 'The default is now a model on this computer (Ollama): no receipt text leaves it. Switch to it, or keep DeepSeek on purpose? The bridge keeps the answer and does not ask again.',
				local: 'Switch to the local model',
				keep: 'Keep DeepSeek on purpose',
				failed: 'The bridge did not take the answer: {error}'
			},
			restartNeeded:
				'Switched to Ollama on this computer – restart the bridge (pnpm bridge) to use it. Text stays blacked out until pnpm setup:llm is told the model runs here.',
			providerWho: 'Where it runs',
			providerLocal: '{name} – on this computer',
			providerCountry: '{name} – {country}',
			providerCountryUnknown: '{name} – country unknown',
			keyNotNeeded: 'not needed – the model runs on this computer',
			noBridge: 'The bridge is not paired: settings only visible after pairing.',
			silent: 'No bridge answers right now – that is why no status of the reading shows here.',
			silentWhich: {
				aleph:
					'These books expect the hosted bridge on Aleph. If its VM is not running or still locked: start and unlock it under',
				near: 'These books expect the hosted bridge on Phala (through NEAR). If it is not running: start it under',
				local:
					'These books expect the bridge on a computer. Start it there (pnpm bridge), then check the status under'
			},
			silentWhere: 'Integrations → Bridge',
			keptModel:
				'Kept for the hosted bridge: LibertAI, confidential – {model}, pin {item}. Goes along at the hosted bridge’s next start.',
			attestedDetail: '{model} · last checked {time}',
			unreachable: 'The bridge says nothing about receipt reading (older version?): {error}',
			retry: 'Check status',
			provider: 'Provider (host)',
			models: 'Models',
			modelsValue: '{primary}, on the second attempt {fallback}',
			key: 'API key',
			keyOk: 'set up ✓',
			keyMissing: 'missing – pnpm setup:llm',
			redaction: 'Redaction',
			redactionOn: 'on – names, IBANs and addresses are blacked out before sending',
			redactionOff: 'off – the model runs on this computer, nothing leaves it',
			redactionOffEnclave:
				'off – the model runs in the attested enclave; only it can read the text',
			terms: 'Redaction terms',
			authServ: 'Server ID (sender check)',
			authServNone: 'not set – pnpm setup:mail',
			authServNoneHint:
				'Without an ID, the topmost Authentication-Results header of the email counts (your server’s). With an ID, only headers from exactly this server.',
			notSetUp: 'not set up – pnpm setup:llm, then restart the bridge',
			last: 'Last read',
			lastNone: 'never',
			totals: 'So far',
			totalsValue: '{calls} calls · {tokens} tokens',
			totalsFailed: ' · {count} failed',
			failedRecent: 'of them in the last 7 days: {count}. The most frequent reasons:',
			tee: 'Confidential (TEE)',
			teeVerified:
				'Attestation checked, {time}: the model runs in the pinned enclave, and the request ends only there.',
			teePinned: 'Pinned; checked before the first request.',
			teeFailed: 'Attestation failed – nothing was sent: {error}',
			teePin: 'Deployment {item} · measurement {measurement} · source {commit}',
			redactionConfirm:
				'Does the model run on this computer? Once in the terminal, Enter at “Does the model run on this machine itself”, then restart the bridge – after that nothing is blacked out:',
			totalsFallback: ' · {count}× second attempt',
			verlauf: 'All calls in History',
			technical: [
				'The bridge sends the text layer of a PDF (or the text of an email) to the provider’s OpenAI-compatible chat API (/chat/completions, JSON mode, max_tokens 6000). Beforehand it redacts names from its list and your company names from Settings, names after a salutation or a label (“Herr”, “Contact:”, also in other languages and scripts, such as “Пассажир:” or “Yolcu:”), passport numbers, IBANs and card numbers except for the last four digits, email addresses (of others the domain remains), phone numbers, dates of birth, tax numbers, streets, postcodes and links (only the host remains). This limits what goes out; it does not make the text anonymous: a name that is on no list and follows no label gets through, and so do the vendor, amounts, invoice numbers and what the receipt is about. For nothing to go out, set a model on this computer (such as Ollama). What was sent is shown on the receipt under “Sent to the AI”.',
				'The answer is checked (gross present, ISO currency, valid dates, net + VAT = gross). If it fails or breaks off, the bridge asks the second model.',
				'Why the key is not entered here: a key in the web page is readable by every script that ever runs on it. In the bridge it lives in the macOS keychain, and no bridge response contains it – GET /llm/status only says “present” or “missing”. Models and terms are also set with pnpm setup:llm.'
			]
		},
		books: {
			title: 'Accounts in the books',
			camt: 'CAMT import',
			enablebanking: 'Enable Banking',
			hibiscus: 'Hibiscus',
			kraken: 'Kraken',
			wallet: 'Own wallet',
			card: 'Credit card',
			undo: 'Take import back',
			undoLabel: 'Take the import of {account} back',
			undoBusy: 'Taking back …',
			undoConfirm:
				'Take the account {account} with its {bookings} bookings out of the books? Of these, {withReceipt} have a receipt and {confirmed} a confirmed ledger account. The receipts stay and are open again afterwards. On your other devices the bookings disappear with the next sync; backups already made still hold them.',
			undoDone: 'Account {account} taken out, with {bookings} bookings. It is in the history.',
			undoFailed: 'Taking back failed: {error}'
		},
		wallets: {
			all: {
				button: 'Sync all {count} wallets',
				progressLabel: 'Progress of syncing the wallets',
				progress: '{done} of {count} · {percent} %',
				goesOn: 'Keeps going when you click elsewhere. Only a reload stops it.',
				summaryNew: 'New bookings: {count} (from {wallets} wallets)',
				summaryNone: 'No new bookings ({wallets} wallets fetched)',
				summaryUpdated: 'updated: {count}',
				summaryUnpriced: 'without a rate: {count}',
				summaryFailed: 'could not be fetched: {count} wallets',
				summarySuperseded: 'Replaced: {count}',
				close: 'Close',
				tab: 'Syncing wallets: {percent} %',
				notifyTitle: 'Belege: wallets synced',
				notifyNew: '{count} new bookings from {wallets} wallets.',
				notifyNone: 'No new bookings.',
				notifyFailed: '{count} wallets could not be fetched.'
			},
			import: 'Import history (CSV)',
			importing: 'Importing …',
			hederaHint:
				'Hedera mainnet only: a testnet account id names a different account here, one that belongs to someone else.',
			moneroHint:
				'Monero does not show amounts and senders publicly: Belege does not read the address but the history your wallet exports (Monero GUI: History → Export; CLI: export_transfers all). The file is read only here in the browser. The address names the account.',
			title: 'Own wallets',
			intro:
				'Read-only, via the address: the bridge asks a public node of the chain for all transfers and fees of this address and for its balance. Bitcoin is read by the account’s public key. Never a private key, never a seed phrase. Each asset gets its own account; valued at the daily rate (CoinGecko, Kraken as fallback).',
			source: {
				alchemy:
					'The bridge reads Ethereum, Base, Arbitrum, Optimism and Polygon via Alchemy – with your Alchemy API key, which lives only on this Mac.',
				blockscout:
					'The bridge reads Ethereum, Base, Arbitrum, Optimism and Polygon from Blockscout without a key. That way Blockscout only answers a few queries (observed: about ten per half hour) – even a second sync shortly after can fail with “too many requests”. A free Alchemy key removes this; in the terminal:',
				technicalAlchemy: [
					'Alchemy: alchemy_getAssetTransfers (from and to the address; external, erc20, internal), the gas from the receipts (eth_getTransactionReceipt: gasUsed × effectiveGasPrice), failed transactions and approvals via the nonce (eth_getTransactionCount, eth_getBlockByNumber), the balance via eth_getBalance and alchemy_getTokenBalances. For a token without a CoinGecko rate, additionally its Uniswap pools against ETH and USDC in the block of the booking or around the balance-sheet date (eth_call: getPair, getPool, balanceOf, getReserves, slot0; for V4 getSlot0 and getLiquidity on the StateView).',
					'Arbitrum and Optimism: Alchemy has no internal transactions there; the bridge keeps reading those from Blockscout (one query per sync).',
					'A wallet with its own API endpoint is read there, not from Alchemy.',
					'The key lives in the macOS keychain (service belege-bridge, account alchemy) and appears only in the address of requests to Alchemy – never in the log, never in the app; the app only learns that one exists. Alchemy sees the queried addresses and this Mac’s IP address.',
					'Change or delete the key: pnpm setup:alchemy (Enter keeps it, “-” deletes it).'
				],
				technicalBlockscout: [
					'Blockscout’s Etherscan-compatible API without a key: eth_chainId, txlist, txlistinternal, tokentx, balance, tokenbalance – at least six queries per sync; above the limit Blockscout answers with HTTP 429 (WALLET_RATE_LIMIT).',
					'pnpm setup:alchemy asks for the key hidden, checks it with eth_chainId on every network and stores it in the macOS keychain (service belege-bridge, account alchemy). The bridge uses it from the next sync, without a restart; this page shows it after reloading.',
					'In the Alchemy app the networks Ethereum, Base, Arbitrum, OP Mainnet and Polygon PoS must be enabled, otherwise the bridge reports WALLET_ALCHEMY_DENIED.'
				],
				wallet: 'Data source: Alchemy',
				internalVia: 'internal transactions: Blockscout',
				customReplaces:
					'With an Alchemy key the bridge reads via Alchemy; your own endpoint here replaces Alchemy for this wallet.'
			},
			addTitle: 'Add wallet',
			addCancel: 'Cancel',
			chain: 'Chain',
			address: 'Address',
			addressHint:
				'Only the public address. It stays encrypted in your books and only goes to the node below when syncing.',
			badAddress: 'This is not an address on {chain}.',
			bitcoin: {
				key: 'Account key (zpub, ypub or xpub)',
				keyHint:
					'The account’s public key from your wallet’s settings, never the seed phrase. It cannot spend anything, but it shows every address and payment. It is kept sealed in your books, readable by the owner only, and goes to the bridge on every sync, which does not store it. You can add several wallets.',
				type: 'Which addresses does your wallet show?',
				typeChoose: 'Please choose',
				lookAhead: 'Look-ahead ({from} to {to})',
				lookAheadHint:
					'After this many unused receive addresses in a row Belege stops looking. 20 fits a wallet app. A service that gives every invoice an address of its own needs more, such as 100. Each address is a request of about a second on every sync.'
			},
			bitcoinHint:
				'Or take the key that is in the bridge’s keychain (`pnpm setup:bitcoin` in the terminal). It stays there, and the app only knows its fingerprint. The bridge holds one at most.',
			bitcoinTake: 'Take over key from the bridge',
			bitcoinNoKey:
				'The bridge has no Bitcoin key yet: run `pnpm setup:bitcoin` in the terminal and restart the bridge.',
			uses: 'Queried',
			customHint: 'leave empty for the default',
			alternatives: 'Other public ones: {list}',
			explorer: 'Links go to the block explorer {name}.',
			endpoint: {
				rpc: 'RPC',
				rest: 'REST',
				indexer: 'Indexer (older history)',
				archive: 'Archive node (CometBFT RPC, for older amounts and unbonding)',
				api: 'API',
				apiService: {
					blockscout: 'API (Blockscout)',
					esplora: 'API (Esplora, mempool.space)',
					filfox: 'API (Filfox)',
					nearblocks: 'API (NearBlocks)',
					mirror: 'API (Hedera Mirror Node)'
				},
				apiOwn: 'Own API endpoint (optional; leave empty: Alchemy reads this wallet)'
			},
			meta: {
				name: 'Label (optional)',
				namePlaceholder: 'e.g. project or purpose',
				ledger: 'Account (financial account)',
				ledgerFor: 'Account (financial account) for {asset}',
				costCentre: 'Cost centre (KOST1)',
				hint: 'The label replaces the address on all accounts of this wallet. Each asset has an account of its own; the cost centre applies to all assets. Both go into the DATEV export; the cost centre only letters and digits.',
				hintNew:
					'The account applies to {asset}. Every other asset of the wallet needs one of its own – after the first sync here in the menu or under Settings → Bookkeeping, with a suggestion there.',
				ledgerShared:
					'{assets} are on the same account {number}. Each asset needs a ledger account of its own – otherwise holdings and gains per asset cannot be told apart in the bookkeeping.',
				ledgerFromChart:
					'Suggested from your chart of accounts: {account} {name}. You can change the number.',
				ledgerCandidates: 'Several free accounts of your chart fit – pick one:',
				ledgerNoneInChart:
					'No suggestion: your chart of accounts names no free account for this wallet or its chain, and no other wallet has an account yet that a number could follow. Enter the number from your bookkeeping – or leave it empty and add it later.',
				ledgerNoneNoChart:
					'No suggestion: no chart of accounts has been read in (Settings → Chart of accounts), and no other wallet has an account yet. Enter the number from your bookkeeping – or leave it empty and add it later.',
				ledgerNext:
					'Suggested: {account}, the next free number after your other wallets. It is not in your chart of accounts yet – the account has to be opened in the bookkeeping, or the import will refuse the bookings. You can change the number.',
				ledgerShort: 'Account {account}',
				costCentreShort: 'Cost centre {costCentre}',
				edit: 'Label, account, cost centre',
				save: 'Save',
				cancel: 'Cancel'
			},
			own: '(own)',
			default: '(default)',
			add: 'Add',
			addressLink: 'Address in the block explorer',
			lastSync: 'last synced {date}',
			superseded: 'Replaced: {count}',
			supersededTitle: 'See in History which bookings were replaced',
			sync: 'Sync',
			syncing: 'Syncing …',
			remove: 'Remove (bookings stay)',
			removeWithKey: 'Remove (bookings stay, the key is deleted)',
			unpriced:
				'{count} entries without a rate ({assets}) – booked with quantity, the euro amount is still missing (“rate missing” on the booking). Fetch it again with “Fetch missing rates” in the wallet’s ⋯ menu, or enter it on the booking by hand.',
			unknownAssets:
				'{count} further tokens or denoms not booked (not in the chain’s list, e.g. IBC vouchers or unknown contracts).',
			pruned:
				'This node only knows the chain from {date}: older bookings are missing. For the whole history, enter an archive node.',
			indexed:
				'The node only knows the chain from {date}; everything before comes from the Akash indexer (console-api.akash.network).',
			unknownAmounts:
				'{count} older transactions with staking rewards, escrow refunds or auto-restake: the indexer does not know their amounts, they are not booked. The balance check shows the gap.',
			// The same, with the kinds the bridge names (wallets/unread-kinds.js).
			unknownAmountsOf:
				'{count} older transactions are not booked, because the indexer does not know their amounts: {kinds}.',
			unknownKind: {
				staking: 'staking rewards ({count})',
				escrow: 'escrow refunds of closed deployments ({count})',
				market: 'payments from leases and bids ({count})',
				bme: 'ACT swapped back to AKT ({count})',
				authz: 'executions on behalf of others (authz, {count})',
				ibc: 'IBC transfers that came back ({count})'
			},
			gapNow: 'Booked {booked}, balance on the chain {balance}: {gap} are missing.',
			stateAdded: 'Added from the chain’s state, because there is no transaction for it: {parts}.',
			stateAddedPart: {
				canceled: 'cancelled top-ups whose AKT came back ({count})',
				burnt: 'AKT from ACT swapped back ({count})',
				refunds: 'escrow refunds of closed deployments ({count})'
			},
			bmeFailed:
				'The node did not hand out the burn-mint module’s ledger: cancelled top-ups and ACT swapped back to AKT are therefore not checked. The next fetch asks again.',
			indexerFailed: 'The Akash indexer was not reachable; the next fetch asks it again.',
			arrivalsNotFound:
				'Swap via another chain: for {count} swaps sent, Belege found no arrival on the chain. Another sync does not search again by itself.',
			searchAgain: 'Search again',
			archiveRead:
				'{count} older transactions without an amount in the indexer came from the blocks of your archive node.',
			archiveHint:
				'An archive node (a CometBFT RPC with every block; no transaction index needed) in the field “Archive node” gives them; there is no public one for Akash.',
			archiveFailed:
				'The archive node was not reachable or belongs to another chain; the next fetch asks it again.',
			unbondingUnread:
				'{count} finished unbondings: the node no longer knows the block in which the tokens came back – they are not booked. An archive node reads them.',
			balanceGap:
				'Booked {booked}, balance {balance}, difference {gap}: transactions are missing – older ones the node no longer knows, or tokens from an unbonding whose end it no longer knows.',
			// The page in tabs, the list grouped by chain, one row per wallet (#1019).
			tabs: {
				label: 'Wallet views',
				wallets: 'Wallets',
				overview: 'Overview',
				statements: 'Statements',
				problems: 'Chains with a problem: {count}'
			},
			search: {
				label: 'Search the wallets',
				placeholder: 'Search: name, address, asset',
				none: 'No wallet matches “{query}”.',
				expandAll: 'Expand all',
				collapseAll: 'Collapse all'
			},
			group: {
				count: '{count} wallets',
				countOne: '1 wallet',
				found: '{found} of {count} wallets',
				errors: 'Errors: {count}',
				gaps: 'Balance differs: {count}',
				sync: 'Sync chain',
				syncLabel: 'Sync all wallets on {chain}',
				errorOf: 'Wallets with this error: {names}'
			},
			errors: {
				theSource: 'The source',
				alchemyQuota:
					"Alchemy: this app's monthly compute units are used up. Check the app's usage in the Alchemy dashboard; wait for the next month or raise the plan.",
				quota:
					"{host}: the plan's request volume is used up. It works again in the next billing period, or with a larger plan.",
				rateLimit: '{host} is throttling requests right now. Sync again in a few minutes.',
				alchemyAuth:
					'Alchemy refuses the API key (revoked or rotated?). Check the key in the Alchemy dashboard and set it up again in the terminal: pnpm setup:alchemy.',
				alchemyDenied:
					'Alchemy denies access. Check in the Alchemy dashboard that the network is enabled for this app and that no allowlist blocks requests from here.',
				tooLarge:
					'{host} sent more data than the bridge reads at once. Please update the bridge; if that does not help, it is a bug in Belege.',
				notJsonHtml:
					'{host} sent a web page instead of data (HTTP {status}), usually an error or block page. Sync again later.',
				notJsonEmpty: '{host} sent an empty answer (HTTP {status}). Sync again later.',
				notJson: '{host} sent no readable data (HTTP {status}). Sync again later.',
				timeout: '{host} did not answer in time. Sync again later.',
				unreachable: '{host} cannot be reached. Check the network and the bridge, then sync again.',
				keyMismatch:
					'The stored account key is not this wallet’s. Nothing was booked. Remove the wallet and add it again with the key; its bookings stay.',
				keyInvalid:
					'The bridge does not accept the stored account key. Remove the wallet and add it again with the key; its bookings stay.',
				nothingRead:
					'The source returned not a single movement, although {count} bookings of this wallet are known. Nothing was changed; sync again later.'
			},
			row: {
				ok: 'All right',
				gap: 'Balance differs from the bookings',
				error: 'Sync failed',
				syncOne: 'Sync {name}',
				more: 'More for {name}',
				details: 'Details of {name}',
				moreTokens: '{count} more tokens without a balance',
				synced: 'Last synced',
				ago: {
					never: 'never',
					now: 'just now',
					hours: '{count} h ago',
					yesterday: 'yesterday',
					days: '{count} days ago',
					date: 'on {date}'
				}
			},
			details: {
				key: 'Account key',
				keyInBooks:
					'Sealed in your books, readable by the owner only. It goes to the bridge on every sync, which does not store it. Removing the wallet deletes it; earlier versions stay sealed in the database’s log.',
				keyInBridge:
					'In the bridge’s keychain (pnpm setup:bitcoin). Removing the wallet leaves it there.',
				address: 'Address',
				source: 'Data source',
				endpoints: 'Endpoints',
				booking: 'Booking',
				accounts: 'Accounts and balance',
				check: 'Balance check',
				checkOk: 'The bookings add up to the balance.',
				lastSync: 'Last',
				error: 'Error'
			},
			overview: {
				perChain: 'Per chain',
				chain: 'Chain',
				wallets: 'Wallets',
				holdings: 'Holdings',
				value: 'Value (last day with a rate)',
				total: 'Together',
				noRate: 'no rate'
			},
			statements: {
				intro:
					'Monthly statements from your wallets. A statement is a self-made receipt and lies with the receipts once made.',
				alephTitle: 'Aleph',
				alephText:
					'The Aleph statements belong to the Aleph account, not to a wallet: they are with the Aleph integration.',
				alephLink: 'To Integrations → Aleph'
			},
			explorerMenu: 'In the block explorer ({name})',
			retryRates: 'Fetch missing rates',
			retryRatesRunning: 'Rates: {done} of {total} …',
			retryRatesDone: 'Rates fetched: {priced} found, {missing} still without a rate.',
			retryRatesNone: 'No booking of this wallet is without a rate.',
			revalueAtTime: 'Revalue rates (at the time)',
			revalueAtTimeHint:
				'Value this wallet’s bookings that carry a day rate or no rate yet at the rate at the time of the payment – every crypto asset with a market rate. Where none is found near the time, the day rate stays and is asked again next time. Rates entered by hand stay.',
			revalueAtTimeRunning: 'Revaluing: {done} of {total} …',
			revalueAtTimeDone: 'Revalued: {atTime} at the rate of their time, {day} keep the day rate.',
			revalueAtTimeNone: 'No booking of this wallet has a day rate to revalue.',
			// The chart of the wallets' value per day (#908).
			chart: {
				title: 'Value of the wallets in euros',
				intro:
					'The balance at the end of each day, valued at the day’s rate; the last two months, {from} to {to}.',
				aria: 'Line chart: value of the wallets in euros per day, {from} to {to}. Every figure is in the table below.',
				lines: 'Lines',
				linesHint: 'Only this device remembers the choice.',
				total: 'All visible together',
				totalShort: 'Total',
				rest: 'Others',
				openChain: 'Show accounts one by one',
				closeChain: 'Show as one line',
				day: 'Day',
				daySlider: 'Choose a day in the chart',
				noRate: 'no rate',
				loading: 'Fetching rates: {done} of {count}',
				missing:
					'Without a rate: {list}. On these days the value of these assets is missing from the lines; nothing is estimated or carried forward.',
				missingItem: '{asset} (days: {days})',
				missingDay: 'without a rate: {assets}',
				retry: 'Fetch the missing rates again',
				carried:
					'Without a market rate: {assets}. Valued at the rate of the last booking before, as in the books.',
				table: {
					show: 'Show as a table',
					hide: 'Hide the table',
					caption: 'Value of the wallets in euros per day, the newest day first',
					holdings: 'Holdings',
					notes: 'Note'
				}
			}
		},
		kraken: {
			title: 'Kraken (exchange)',
			keyProblem:
				'Kraken refuses the query. A new API key that may only “Query Funds” and “Query Ledger Entries” usually helps – in the terminal: pnpm setup:kraken.',
			notSetUp:
				'Not set up yet. Create an API key at Kraken that may only “Query Funds” and “Query Ledger Entries”, and run in the terminal:',
			intro:
				'Read-only: Belege fetches the ledger via the bridge and keeps a separate account for each asset. Amounts are valued at Kraken’s EUR rate (CoinGecko as fallback), a trade against euros at the price of the trade.',
			lastSync: 'last synced {date}',
			balanceOn: 'as of {date}',
			fromLabel: 'From date (empty: since the last fetch, the first time from 1 January)',
			sync: 'Sync Kraken',
			syncing: 'Syncing …',
			syncHint:
				'Fetches the ledger from one week before the last fetch; entries already known are skipped. Only a fetch from an earlier day adds older entries.',
			noHashes:
				'Kraken did not hand over the deposit and withdrawal lists: the bookings have no transaction hash and are not paired with your wallets. Is the API key allowed “Query Funds”? Details are in the bridge’s log.',
			syncHintFrom: 'Fetches the ledger from the chosen day.',
			unpriced:
				'{count} entries without a rate – booked, the euro amount is still missing (“rate missing” on the booking):'
		},
		counts: 'New: {new} · Updated: {updated} · Skipped: {skipped}'
	}
};
