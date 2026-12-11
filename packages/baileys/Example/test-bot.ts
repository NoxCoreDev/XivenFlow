import { Boom } from '@hapi/boom'
import P from 'pino'
import makeWASocket, {
	DEFAULT_CONNECTION_CONFIG,
	DisconnectReason,
	fetchLatestBaileysVersion,
	generateWAMessageFromContent,
	makeCacheableSignalKeyStore,
	prepareWAMessageMedia,
	proto,
	useMultiFileAuthState
} from '../src'

const logger = P({ level: process.env.LOG_LEVEL ?? 'info' })
const authDir = process.env.TEST_BOT_AUTH_DIR ?? '.test-bot-auth'
const pairingPhone = process.env.PAIRING_PHONE?.replace(/\D/g, '')
const statusRecipients = (process.env.STATUS_RECIPIENTS ?? '').split(',').map(value => value.trim()).filter(Boolean)
const richMessages = new Map<string, { remoteJid: string; fromMe: true; id: string }>()
let reconnecting = false
const menuImageUrl = 'https://files.catbox.moe/4mcyvj.jpg'

type AnyMessage = proto.IWebMessageInfo & { message?: any }
type TestSocket = ReturnType<typeof makeWASocket>

const messageType = (message: any): string => {
	if (!message) return ''
	const keys = Object.keys(message).filter(key => !['senderKeyDistributionMessage', 'messageContextInfo'].includes(key))
	return keys[0] ?? Object.keys(message)[0] ?? ''
}

const unwrapMessage = (message: any): any => {
	if (message?.ephemeralMessage?.message) return unwrapMessage(message.ephemeralMessage.message)
	if (message?.viewOnceMessage?.message) return unwrapMessage(message.viewOnceMessage.message)
	return message
}

const textFromMessage = (message: AnyMessage): string => {
	const body = unwrapMessage(message.message)
	const type = messageType(body)
	if (type === 'conversation') return body.conversation ?? ''
	if (type === 'extendedTextMessage') return body.extendedTextMessage?.text ?? ''
	if (type === 'imageMessage') return body.imageMessage?.caption ?? ''
	if (type === 'videoMessage') return body.videoMessage?.caption ?? ''
	if (type === 'buttonsResponseMessage') return body.buttonsResponseMessage?.selectedButtonId ?? ''
	if (type === 'listResponseMessage') return body.listResponseMessage?.singleSelectReply?.selectedRowId ?? ''
	if (type === 'templateButtonReplyMessage') return body.templateButtonReplyMessage?.selectedId ?? ''
	if (type === 'interactiveResponseMessage') {
		try {
			return JSON.parse(body.interactiveResponseMessage?.nativeFlowResponseMessage?.paramsJson ?? '{}').id ?? ''
		} catch {
			return ''
		}
	}
	return ''
}

const quotedMessage = (message: AnyMessage): any | undefined => {
	const body = unwrapMessage(message.message)
	const type = messageType(body)
	return body?.[type]?.contextInfo?.quotedMessage
}

const reply = (sock: TestSocket, jid: string, message: AnyMessage, text: string) =>
	sock.sendMessage(jid, { text }, { quoted: message as any })

const sendRichMenu = async (sock: TestSocket, jid: string) => {
	const response_id = crypto.randomUUID()
	const text = '{{NGA}}XazepysK{{/NGA}}\n'
	const inline_entities = [{
		key: 'NGA',
		metadata: {
			latex_expression: 'Noxcoredev,
			latex_image: { url: 'https://files.catbox.moe/599dfp.jpg', width: 400, height: 400 },
			font_height: 83.333,
			padding: 15,
			__typename: 'GenAILatexItem'
		}
	}]
	const sections = [
		{
			__typename: 'GenAIUnifiedResponseSection',
			view_model: {
				__typename: 'GenAIActionRowLayoutViewModel',
				primitives: [
					{
						text,
						inline_entities,
						__typename: 'GenAIMarkdownTextUXPrimitive'
					},
					{
						cta_text: "Chanel",
						cta_type: 'OPEN_URL',
						cta_url: 'https://whatsapp.com/channel/0029VbDIn9u47Xe6gf8JxP3c',
						__typename: 'GenAIFooterActionPrimitive'
					}
				]
			}
		},
		{
			__typename: 'GenAIUnifiedResponseSection',
			view_model: {
				__typename: 'GenAISingleLayoutViewModel',
				primitive: {
					__typename: 'GenAIImagePrimitive',
					preview_image: { __typename: 'GenAIMediaItem', mime_type: 'image/jpg', url: 'https://files.catbox.moe/599dfp.jpg' },
					full_image: { __typename: 'GenAIMediaItem', mime_type: 'image/jpg', url: 'https://files.catbox.moe/599dfp.jpg' }
				}
			}
		},
		{
			__typename: 'GenAIUnifiedResponseSection',
			view_model: {
				__typename: 'GenAIActionRowLayoutViewModel',
				primitives: [{
					__typename: 'GenAI3PExtWidgetPrimitive',
					header: { __typename: 'GenAI3PExtWidgetStandardHeader', title: 'Just For Fun' },
					body: {
						__typename: 'GenAI3PExtCalendarEventList',
						ctas: ['XzC', 'SX'].map(label => ({ label, state: 'PENDING', kind: 'OTHER', tool_call_id: crypto.randomUUID(), toast: { label: '', __typename: 'GenAI3PExtWidgetToast' }, __typename: 'GenAI3PExtWidgetCTA' })),
						sections: []
					}
				}]
			}
		}
	]
	const msg = {
		botForwardedMessage: {
			message: {
				richResponseMessage: {
					messageType: 1,
					submessages: [{ messageType: 2, messageText: text }],
					unifiedResponse: { data: Buffer.from(JSON.stringify({ __typename: 'GenAIUnifiedResponse', response_id, sections })).toString('base64') },
					contextInfo: { isForwarded: true, forwardOrigin: 4 }
				}
			}
		}
	}
	await sock.relayMessage(jid, msg as any, {})
}

const sendA2uiMenu = async (sock: TestSocket, jid: string) => {
	const surface = {
		version: 'v0.5.0',
		createSurface: {
			surfaceId: 'starcore-widget=',
			catalogId: 'https://a2ui.org/specification/v0_9/catalogs/basic/catalog.json',
			components: [
				{ id: 'root', component: 'Column', align: 'center', children: ['titleRow', 'd1', 'tableCard', 'd2', 'foot', 'btnRow'] },
				{ id: 'titleRow', component: 'Row', justify: 'center', children: ['title'] },
				{ id: 'title', component: 'Text', text: '༺ The synC ༻', variant: 'h2' },
				{ id: 'd1', component: 'Divider' }, { id: 'tableCard', component: 'Card', child: 'tableCol' },
				{ id: 'tableCol', component: 'Column', children: ['headRow', 'divHead', 'row1', 'div1', 'row2', 'div2'] },
				{ id: 'headRow', component: 'Row', children: ['headL', 'headR'] }, { id: 'headL', component: 'Column', weight: 1, children: ['hCmd'] },
				{ id: 'hCmd', component: 'Text', text: 'Command', variant: 'h5' }, { id: 'headR', component: 'Column', weight: 1, children: ['hDesc'] },
				{ id: 'hDesc', component: 'Text', text: 'Description', variant: 'h5' }, { id: 'divHead', component: 'Divider' },
				{ id: 'row1', component: 'Row', children: ['col1L', 'col1R'] }, { id: 'col1L', component: 'Column', weight: 1, children: ['c1'] },
				{ id: 'c1', component: 'Text', text: '.menu' }, { id: 'col1R', component: 'Column', weight: 1, children: ['d1x'] },
				{ id: 'd1x', component: 'Text', text: 'Main menu' }, { id: 'div1', component: 'Divider' },
				{ id: 'row2', component: 'Row', children: ['col2L', 'col2R'] }, { id: 'col2L', component: 'Column', weight: 1, children: ['c2'] },
				{ id: 'c2', component: 'Text', text: '.ping' }, { id: 'col2R', component: 'Column', weight: 1, children: ['d2x'] },
				{ id: 'd2x', component: 'Text', text: 'Speed check' }, { id: 'div2', component: 'Divider' }, { id: 'd2', component: 'Divider' },
				{ id: 'foot', component: 'Text', text: 'Developed by - The synC', variant: 'caption' },
				{ id: 'btnRow', component: 'Row', justify: 'spaceEvenly', children: ['btn1', 'btn2'] }, { id: 'btn1Label', component: 'Text', text: '1st-Channel' },
				{ id: 'btn1', component: 'Button', child: 'btn1Label', variant: 'primary', action: { call: 'openUrl', args: { url: 'https://t.me/DasyncH' } } },
				{ id: 'btn2Label', component: 'Text', text: '2nd-Channel' }, { id: 'btn2', component: 'Button', child: 'btn2Label', variant: 'primary', action: { call: 'openUrl', args: { url: 'https://whatsapp.com/channel/0029VbDIn9u47Xe6gf8JxP3c' } } }
			]
		}
	}
	const { imageMessage } = await prepareWAMessageMedia({ image: { url: menuImageUrl } }, { upload: sock.waUploadToServer })
	const msg = {
		interactiveMessage: {
			header: { imageMessage, hasMediaAttachment: true },
			bloksWidget: { type: 'im_a2ui', data: JSON.stringify(surface), fallback: 'Noxcoredev'},
			nativeFlowMessage: {
				messageParamsJson: JSON.stringify({ limited_time_offer: { text: 'WaChannel', url: 'https://whatsapp.com/channel/0029VbDIn9u47Xe6gf8JxP3c', copy_code: '@Xiven/baileys', expiration_time: Date.now() * 1000 } }),
				buttons: [{ name: 'single_select', buttonParamsJson: JSON.stringify({ title: 'testing', sections: [{ title: 'Available Commands', rows: [{ title: '.menu', description: 'Rich menu', id: '.menu' }, { title: '.ping', description: 'Speed check', id: '.ping' }] }] }) }]
			}
		}
	}
	await sock.relayMessage(jid, msg as any, {})
}

const sendHelp = (sock: TestSocket, jid: string) => sock.sendMessage(jid, { text: [
	'Xivenbails / whatsapp-base test bot', '',
	'menu — menu rich GenAI (base)', 'menu2 — menu A2UI + single-select (base)', 'ping — ping',
	'html <html> — HTML htmlGoon', 'rich — rich avec édition', 'edit <texte> — édite le dernier rich',
	's / sticker — transforme un média cité en sticker', 's2 — sticker premium', 'rvo — déverrouille un view-once cité',
	'goon <numéro> — test relay secret (message envoyé par le bot uniquement)',
	'status, group-status, newsletter, newsletter-list', 'help (le préfixe ! reste accepté)'
].join('\n') })

const start = async (): Promise<void> => {
	const { state, saveCreds } = await useMultiFileAuthState(authDir)
	const { version } = await fetchLatestBaileysVersion()
	const sock = makeWASocket({ ...DEFAULT_CONNECTION_CONFIG, emitOwnEvents: true, version, logger, waWebSocketUrl: process.env.SOCKET_URL ?? DEFAULT_CONNECTION_CONFIG.waWebSocketUrl, auth: { creds: state.creds, keys: makeCacheableSignalKeyStore(state.keys, logger) } })
	sock.ev.on('creds.update', saveCreds)
	sock.ev.on('connection.update', update => {
		if (update.qr && pairingPhone && !sock.authState.creds.registered) void sock.requestPairingCode(pairingPhone).then(code => console.log(`\n${'='.repeat(56)}\n  CODE D'ASSOCIATION WHATSAPP : ${code}\n${'='.repeat(56)}\n  WhatsApp > Appareils connectés > Associer avec un numéro\n`)).catch(error => logger.error({ err: error }, 'pairing code request failed'))
		if (update.connection === 'open') logger.info({ user: sock.user?.id }, 'test bot connected')
		if (update.connection === 'close') {
			const statusCode = (update.lastDisconnect?.error as Boom | undefined)?.output?.statusCode
			if (statusCode !== DisconnectReason.loggedOut && !reconnecting) { reconnecting = true; void start().finally(() => { reconnecting = false }) }
		}
	})
	sock.ev.on('messages.upsert', async ({ messages, type }) => {
		if (type !== 'notify') return
		for (const message of messages as AnyMessage[]) {
			const jid = message.key.remoteJid
			const text = textFromMessage(message).trim()
			if (!jid || !text) continue
			const [rawCommand, ...args] = text.split(/\s+/)
			const command = rawCommand.replace(/^[!,.]/, '').toLowerCase()
			try {
				switch (command) {
					case 'help': case 'h': await sendHelp(sock, jid); break
					case 'menu': await sendRichMenu(sock, jid); break
					case 'menu2': await sendA2uiMenu(sock, jid); break
					case 'ping': { const started = Date.now(); await reply(sock, jid, message, `Pong! ${Date.now() - started}ms`); break }
					case 'html': await sock.sendHtml(jid, args.join(' ') || '<h1>HTML OK</h1><p>Xivenbails</p>'); break
					case 'rich': { const sent = await sock.sendRich(jid, { text: 'Chargement…', editrich: { delay: 1200, title: 'Xivenbails', html: '<p>Rich OK</p>', footer: 'test bot' } }); richMessages.set(jid, sent.key as { remoteJid: string; fromMe: true; id: string }); break }
					case 'edit': { const key = richMessages.get(jid); if (!key) return void reply(sock, jid, message, 'Aucun rich récent. Utilise !rich.'); await sock.editRich(jid, key, { title: 'Édité', html: `<p>${args.join(' ') || 'Edition OK'}</p>` }); break }
					case 'rvo': { const quoted = quotedMessage(message); if (!quoted) return void reply(sock, jid, message, 'Réponds à un message view-once.'); for (const type of ['videoMessage', 'imageMessage', 'audioMessage', 'extendedTextMessage']) if (quoted[type]) quoted[type].viewOnce = false; await sock.relayMessage(jid, quoted, {}); break }
					case 's': case 'stc': case 'sticker': case 's2': case 'stc2': case 'sticker2': {
						const quoted = quotedMessage(message); if (!quoted) return void reply(sock, jid, message, 'Réponds à une image ou une vidéo.');
						const mediaType = messageType(quoted).replace(/Message$/i, '').toLowerCase() as any
						const media = await sock.downloadMediaMessage({ key: { remoteJid: jid, fromMe: false, id: message.key.id ?? '' }, message: quoted } as any, 'buffer', {})
						await sock.sendMessage(jid, { sticker: media, pack: 'Static-X', author: "D'synC", emojis: ['💀'], ...(command.endsWith('2') ? { premium: 1 } : {}) } as any)
						void mediaType
						break
					}
					case 'goon': { if (!message.key.fromMe) return; const target = `${(args[0] ?? '').replace(/\D/g, '')}@s.whatsapp.net`; if (!target.startsWith('@')) { await reply(sock, jid, message, `Sent to ${target}`); await sock.relayMessage(target, { extendedTextMessage: { text: 'XazepysK' } } as any, { isSecret: true } as any) } break }
					case 'status': if (!statusRecipients.length) throw new Error('STATUS_RECIPIENTS est vide'); await sock.sendStatus(args.join(' ') || 'Status OK', { statusJidList: statusRecipients }); break
					case 'group-status': { const [groupJid, ...body] = args; if (!groupJid?.endsWith('@g.us')) throw new Error('JID de groupe attendu'); await sock.sendGroupStatus(groupJid, body.join(' ') || 'Group status OK'); break }
					case 'newsletter': { const [newsletterJid, ...body] = args; if (!newsletterJid?.endsWith('@newsletter')) throw new Error('JID newsletter attendu'); await sock.sendNewsletterStatus(newsletterJid, { text: body.join(' ') || 'Newsletter status OK' }); break }
					case 'newsletter-list': { const newsletterJid = args[0]; if (!newsletterJid?.endsWith('@newsletter')) throw new Error('JID newsletter attendu'); const result = await sock.getNewsletterStatuses(newsletterJid, { count: 10 }); await reply(sock, jid, message, `Statuts trouvés: ${result.statuses.length}`); break }
					default: await reply(sock, jid, message, 'Commande inconnue. Utilise !help.')
				}
			} catch (error) { logger.error({ err: error, command, jid }, 'test bot command failed'); await reply(sock, jid, message, `Erreur: ${error instanceof Error ? error.message : String(error)}`) }
		}
	})
}

void start().catch(error => { logger.fatal({ err: error }, 'test bot failed to start'); process.exitCode = 1 })
