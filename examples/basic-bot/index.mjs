import qrcodeTerminal from 'qrcode-terminal'
import makeWASocket, { useMultiFileAuthState } from '@xiven/baileys'

const { state, saveCreds } = await useMultiFileAuthState('./auth')
const sock = makeWASocket({
	auth: state,
	autoConnect: false,
	reconnect: true
})

sock.ev.on('creds.update', saveCreds)

sock.ev.on('connection.update', ({ connection, lastDisconnect, qr }) => {
	if (qr) {
		qrcodeTerminal.generate(qr, { small: true })
		console.log('Scan this QR code from WhatsApp > Linked devices.')
	}

	if (connection === 'open') {
		console.log('WhatsApp connected. Send "ping" to the bot.')
	}

	if (connection === 'close') {
		console.error('Connection closed:', lastDisconnect?.error?.message ?? 'unknown reason')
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
		} catch (err) {
			console.error('Could not send reply:', err)
		}
	}
})

await sock.connect()
