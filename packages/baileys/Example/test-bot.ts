import { Boom } from '@hapi/boom'
import P from 'pino'
import makeWASocket, {
	DEFAULT_CONNECTION_CONFIG,
	DisconnectReason,
	fetchLatestBaileysVersion,
	makeCacheableSignalKeyStore,
	proto,
	useMultiFileAuthState
} from '../src'

const logger = P({ level: process.env.LOG_LEVEL ?? 'info' })
const authDir = process.env.TEST_BOT_AUTH_DIR ?? '.test-bot-auth'
const pairingPhone = process.env.PAIRING_PHONE?.replace(/\D/g, '')
const statusRecipients = (process.env.STATUS_RECIPIENTS ?? '')
	.split(',')
	.map(value => value.trim())
	.filter(Boolean)

const richMessages = new Map<string, { remoteJid: string; fromMe: true; id: string }>()
let reconnecting = false

const textFromMessage = (message: proto.IWebMessageInfo) =>
	message.message?.conversation ?? message.message?.extendedTextMessage?.text ?? ''

const sendHelp = (sock: ReturnType<typeof makeWASocket>, jid: string) =>
	sock.sendMessage(jid, {
		text: [
			'Xivenbails test bot',
			'',
			'!ping — test de réponse',
			'!rich — message rich avec édition inline',
			'!html <h1>...</h1> — message HTML',
			'!edit <texte> — édite le dernier rich du chat',
			'!status <texte> — statut, nécessite STATUS_RECIPIENTS',
			'!group-status <jid@g.us> <texte> — statut de groupe',
			'!newsletter <jid@newsletter> <texte> — statut newsletter',
			'!newsletter-list <jid@newsletter> — lecture des statuts newsletter',
			'!help — afficher cette aide'
		].join('\n')
	})

const start = async (): Promise<void> => {
	const { state, saveCreds } = await useMultiFileAuthState(authDir)
	const { version } = await fetchLatestBaileysVersion()
	const sock = makeWASocket({
		...DEFAULT_CONNECTION_CONFIG,
		version,
		logger,
		waWebSocketUrl: process.env.SOCKET_URL ?? DEFAULT_CONNECTION_CONFIG.waWebSocketUrl,
		auth: {
			creds: state.creds,
			keys: makeCacheableSignalKeyStore(state.keys, logger)
		}
	})

	sock.ev.on('creds.update', saveCreds)
	sock.ev.on('connection.update', update => {
		if (update.qr && !pairingPhone) {
			logger.info({ qr: update.qr }, 'QR received; use a terminal QR renderer or set PAIRING_PHONE for a pairing code')
		}
		if (update.qr && pairingPhone && !sock.authState.creds.registered) {
			void sock.requestPairingCode(pairingPhone).then(code => {
				console.log(`\n${'='.repeat(56)}\n  CODE D'ASSOCIATION WHATSAPP : ${code}\n${'='.repeat(56)}\n  WhatsApp > Appareils connectés > Associer avec un numéro\n`)
				logger.info({ code }, 'pairing code generated')
			}).catch(error => logger.error({ err: error }, 'pairing code request failed'))
		}
		if (update.connection === 'open') {
			logger.info({ user: sock.user?.id }, 'test bot connected')
		}
		if (update.connection === 'close') {
			const statusCode = (update.lastDisconnect?.error as Boom | undefined)?.output?.statusCode
			if (statusCode !== DisconnectReason.loggedOut && !reconnecting) {
				reconnecting = true
				void start().finally(() => {
					reconnecting = false
				})
			}
		}
	})

	sock.ev.on('messages.upsert', async ({ messages, type }) => {
		if (type !== 'notify') return
		for (const message of messages) {
			const jid = message.key.remoteJid
			const text = textFromMessage(message).trim()
			if (!jid || message.key.fromMe || !text.startsWith('!')) continue

			const [command, ...args] = text.split(/\s+/)
			try {
				switch (command.toLowerCase()) {
					case '!help':
						await sendHelp(sock, jid)
						break
					case '!ping':
						await sock.sendMessage(jid, { text: 'pong' })
						break
					case '!rich': {
						const sent = await sock.sendRich(jid, {
							text: 'Chargement…',
							editrich: { delay: 1200, title: 'Xivenbails', html: '<p>Rich OK</p>', footer: 'test bot' }
						})
						richMessages.set(jid, sent.key)
						break
					}
					case '!html':
						await sock.sendHtml(jid, args.join(' ') || '<p>HTML OK</p>')
						break
					case '!edit': {
						const key = richMessages.get(jid)
						if (!key) {
							await sock.sendMessage(jid, { text: 'Aucun rich récent. Utilise !rich d’abord.' })
							break
						}
						await sock.editRich(jid, key, { title: 'Édité', html: `<p>${args.join(' ') || 'Edition OK'}</p>` })
						break
					}
					case '!status':
						if (!statusRecipients.length) throw new Error('STATUS_RECIPIENTS est vide')
						await sock.sendStatus(args.join(' ') || 'Status OK', { statusJidList: statusRecipients })
						break
					case '!group-status': {
						const [groupJid, ...body] = args
						if (!groupJid || !groupJid.endsWith('@g.us')) throw new Error('JID de groupe attendu')
						await sock.sendGroupStatus(groupJid, body.join(' ') || 'Group status OK')
						break
					}
					case '!newsletter': {
						const [newsletterJid, ...body] = args
						if (!newsletterJid?.endsWith('@newsletter')) throw new Error('JID newsletter attendu')
						const sent = await sock.sendNewsletterStatus(newsletterJid, { text: body.join(' ') || 'Newsletter status OK' })
						await sock.sendMessage(jid, { text: `Newsletter envoyée, server id: ${sent.newsletterStatusServerId ?? 'inconnu'}` })
						break
					}
					case '!newsletter-list': {
						const newsletterJid = args[0]
						if (!newsletterJid?.endsWith('@newsletter')) throw new Error('JID newsletter attendu')
						const result = await sock.getNewsletterStatuses(newsletterJid, { count: 10 })
						await sock.sendMessage(jid, { text: `Statuts trouvés: ${result.statuses.length}` })
						break
					}
					default:
						await sock.sendMessage(jid, { text: 'Commande inconnue. Utilise !help.' })
				}
			} catch (error) {
				logger.error({ err: error, command, jid }, 'test bot command failed')
				await sock.sendMessage(jid, { text: `Erreur: ${error instanceof Error ? error.message : String(error)}` })
			}
		}
	})
}

void start().catch(error => {
	logger.fatal({ err: error }, 'test bot failed to start')
	process.exitCode = 1
})
