import { createInterface } from 'node:readline/promises'
import { stdin, stdout } from 'node:process'
import makeWASocket, { useMultiFileAuthState } from '@xiven/baileys'

const { state, saveCreds } = await useMultiFileAuthState('./auth')
let phoneNumber
let customPairingCode

if (!state.creds.registered) {
	const terminal = createInterface({ input: stdin, output: stdout })
	try {
		const phoneInput = await terminal.question('Numéro WhatsApp avec indicatif pays : ')
		phoneNumber = phoneInput.replace(/\D/g, '')
		if (!/^\d{8,15}$/.test(phoneNumber)) {
			throw new Error('Entre le numéro international avec indicatif pays, chiffres seulement.')
		}

		const codeInput = await terminal.question(
			'Code personnalisé de 8 caractères (Entrée = code aléatoire) : '
		)
		const normalizedCode = codeInput.trim().replace(/[\s-]/g, '').toUpperCase()
		if (normalizedCode && !/^[A-Z0-9]{8}$/.test(normalizedCode)) {
			throw new Error('Le code personnalisé doit contenir exactement 8 lettres ou chiffres.')
		}
		customPairingCode = normalizedCode || undefined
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
			const code = await sock.requestPairingCode(phoneNumber, customPairingCode)
			console.log(`Code de jumelage : ${code.slice(0, 4)}-${code.slice(4)}`)
			console.log('Dans WhatsApp : Appareils connectés > Associer un appareil > Associer avec un numéro de téléphone.')
		} catch (error) {
			console.error('Impossible de demander le code de jumelage :', error)
			await sock.end()
		}
	}

	if (connection === 'open') {
		console.log('WhatsApp est connecté. Envoie « ping » au bot.')
	}

	if (connection === 'close') {
		console.error('Connexion fermée :', lastDisconnect?.error?.message ?? 'raison inconnue')
	}
})

sock.ev.on('messages.upsert', async ({ messages, type }) => {
	if (type !== 'notify') return

	for (const message of messages) {
		if (message.key.fromMe) continue

		const chatId = message.key.remoteJid
		const content = message.message
		const text = content?.conversation ?? content?.extendedTextMessage?.text
		if (!chatId || text?.trim().toLowerCase() !== 'ping') continue

		try {
			await sock.sendMessage(chatId, { text: 'pong' })
		} catch (error) {
			console.error('Impossible d’envoyer la réponse :', error)
		}
	}
})

try {
	await sock.connect()
} catch (error) {
	console.error('Connexion WhatsApp impossible :', error)
	process.exitCode = 1
}
