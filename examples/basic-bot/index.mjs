import { createInterface } from 'node:readline/promises'
import { stdin, stdout } from 'node:process'
import makeWASocket, { useMultiFileAuthState } from '@xiven/baileys'
import config from './config.mjs'

const { state, saveCreds } = await useMultiFileAuthState('./auth')
let phoneNumber

if (!state.creds.registered) {
	const terminal = createInterface({ input: stdin, output: stdout })
	try {
		const phoneInput = await terminal.question('Numéro WhatsApp avec indicatif pays : ')
		phoneNumber = phoneInput.replace(/\D/g, '')
		if (!/^\d{8,15}$/.test(phoneNumber)) {
			throw new Error('Entre le numéro international avec indicatif pays, chiffres seulement.')
		}
	} finally {
		terminal.close()
	}
}

const sock = makeWASocket({
	auth: state,
	autoConnect: false,
	reconnect: true
})

sock.ev.on('creds.update', saveCreds)

let pairingCodeRequested = false
sock.ev.on('connection.update', async ({ connection, lastDisconnect, qr }) => {
	if (qr && !state.creds.registered && !pairingCodeRequested) {
		pairingCodeRequested = true
		try {
			const customCode = config.pairingCode?.trim().replace(/[\s-]/g, '').toUpperCase()
			if (customCode && !/^[A-Z0-9]{8}$/.test(customCode)) {
				throw new Error('config.mjs: pairingCode doit contenir exactement 8 lettres ou chiffres.')
			}
			const code = await sock.requestPairingCode(phoneNumber, customCode || undefined)
			console.log(`\nCode de jumelage : ${code.slice(0, 4)}-${code.slice(4)}`)
			console.log('WhatsApp : Appareils connectés > Associer un appareil > Associer avec un numéro de téléphone.')
			console.log('Le code est privé. Ne le partage pas.\n')
		} catch (error) {
			console.error('Impossible de demander le code de jumelage :', error.message)
			await sock.end(error instanceof Error ? error : undefined)
		}
	}

	if (connection === 'open') {
		console.log(`${config.botName} est connecté. Essaie : ping, alive, uptime ou menu.`)
		console.log('Pour le test, écris au compte lié depuis un autre compte WhatsApp.')
	}

	if (connection === 'close') {
		console.error('Connexion fermée :', lastDisconnect?.error?.message ?? 'raison inconnue')
	}
})

function unwrapMessage(message) {
	let content = message
	for (let i = 0; i < 5 && content; i++) {
		const wrapper =
			content.ephemeralMessage?.message ??
			content.viewOnceMessage?.message ??
			content.viewOnceMessageV2?.message ??
			content.viewOnceMessageV2Extension?.message ??
			content.documentWithCaptionMessage?.message
		if (!wrapper) break
		content = wrapper
	}
	return content
}

function getText(message) {
	const content = unwrapMessage(message.message)
	return (
		content?.conversation ??
		content?.extendedTextMessage?.text ??
		content?.imageMessage?.caption ??
		content?.videoMessage?.caption ??
		content?.documentMessage?.caption ??
		content?.buttonsResponseMessage?.selectedButtonId ??
		content?.listResponseMessage?.singleSelectReply?.selectedRowId ??
		content?.templateButtonReplyMessage?.selectedId ??
		''
	).trim()
}

function formatUptime(seconds) {
	const days = Math.floor(seconds / 86400)
	const hours = Math.floor((seconds % 86400) / 3600)
	const minutes = Math.floor((seconds % 3600) / 60)
	const remainingSeconds = Math.floor(seconds % 60)
	return [days && `${days}j`, hours && `${hours}h`, minutes && `${minutes}m`, `${remainingSeconds}s`]
		.filter(Boolean)
		.join(' ')
}

sock.ev.on('messages.upsert', async ({ messages, type }) => {
	if (type !== 'notify') return

	for (const message of messages) {
		if (message.key.fromMe) continue

		const chatId = message.key.remoteJid
		const text = getText(message)
		if (!chatId || !text) continue

		const sender = message.key.participant ?? chatId
		console.log(`Message reçu | de=${sender} | chat=${chatId} | texte=${JSON.stringify(text)}`)

		const withoutPrefix = config.prefix && text.startsWith(config.prefix) ? text.slice(config.prefix.length).trim() : text
		const [command] = withoutPrefix.toLowerCase().split(/\s+/)
		let reply

		switch (command) {
			case 'ping':
				reply = 'pong'
				break
			case 'alive':
				reply = `${config.botName} est en ligne.\nPropriétaire : ${config.ownerName}`
				break
			case 'uptime':
				reply = `En ligne depuis ${formatUptime(process.uptime())}.`
				break
			case 'owner':
				reply = config.ownerNumber
					? `${config.ownerName} : +${config.ownerNumber}`
					: `Le numéro du propriétaire n’est pas configuré. Modifie ownerNumber dans config.mjs.`
				break
			case 'menu':
				reply = `${config.botName}\nCommandes (avec ou sans ${config.prefix || 'préfixe'}) :\nping — pong\nalive — état du bot\nuptime — durée en ligne\nowner — propriétaire\nmenu — cette liste`
				break
			default:
				continue
		}

		try {
			await sock.sendMessage(chatId, { text: reply }, { quoted: message })
			console.log(`Réponse envoyée | chat=${chatId} | commande=${command}`)
		} catch (error) {
			console.error(`Échec de réponse | chat=${chatId} |`, error)
		}
	}
})

try {
	await sock.connect()
} catch (error) {
	console.error('Connexion WhatsApp impossible :', error)
	process.exitCode = 1
}
