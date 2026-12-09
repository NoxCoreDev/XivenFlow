import { createInterface } from 'node:readline/promises'
import { stdin, stdout } from 'node:process'
import pino from 'pino'
import makeWASocket, { useMultiFileAuthState } from '@xiven/baileys'
import config from './config.mjs'

const colors = { cyan: '\x1b[36m', green: '\x1b[32m', yellow: '\x1b[33m', magenta: '\x1b[35m', reset: '\x1b[0m', bold: '\x1b[1m' }
function showBanner() {
  console.log(`${colors.cyan}${colors.bold}`)
  console.log('╔══════════════════════════════════════════╗')
  console.log('║          XIVEN BAILEYS BOT               ║')
  console.log('╚══════════════════════════════════════════╝')
  console.log(`${colors.green}Thank you for using Xiven Baileys!${colors.reset}`)
  console.log(`${colors.yellow}Dev: Noxcoredev${colors.reset}`)
  console.log(`${colors.magenta}Contact: t.me/Noxcoredev${colors.reset}`)
  console.log(`${colors.cyan}Github: @Noxcoredev${colors.reset}\n`)
}
showBanner()

const { state, saveCreds } = await useMultiFileAuthState('./auth')
if (!state.creds.registered && state.creds.pairingCode) {

  delete state.creds.me
  delete state.creds.pairingCode
  await saveCreds()
  console.log(`${colors.yellow}Cleared an incomplete pairing attempt. Requesting a fresh code.${colors.reset}`)
}
let phoneNumber
if (!state.creds.registered) {
  const terminal = createInterface({ input: stdin, output: stdout })
  try {
    const input = await terminal.question('Enter WhatsApp number with country code (digits only): ')
    phoneNumber = input.replace(/\D/g, '')
    if (!/^\d{8,15}$/.test(phoneNumber)) throw new Error('Enter a valid international phone number, 8–15 digits.')
  } finally { terminal.close() }
}

const sock = makeWASocket({ auth: state, autoConnect: false, reconnect: true, logger: pino({ level: 'silent' }) })
sock.ev.on('creds.update', saveCreds)
let pairingCodeRequested = false
sock.ev.on('connection.update', async ({ connection, lastDisconnect, qr }) => {
  if (qr && !state.creds.registered && !pairingCodeRequested) {
    pairingCodeRequested = true
    try {
      const customCode = config.pairingCode?.trim().replace(/[\s-]/g, '').toUpperCase()
      if (customCode && !/^[A-Z0-9]{8}$/.test(customCode)) throw new Error('pairingCode in config.mjs must contain exactly 8 letters or digits.')
      const code = await sock.requestPairingCode(phoneNumber, customCode || undefined)
      console.log(`\n${colors.yellow}Pairing code: ${code.slice(0, 4)}-${code.slice(4)}${colors.reset}`)
      console.log('On WhatsApp: Linked devices > Link a device > Link with phone number. Keep this code private.\n')
    } catch (error) {
      console.error('Could not request pairing code:', error.message, error?.output?.statusCode ?? error?.data ?? '')
      await sock.end(error instanceof Error ? error : undefined)
    }
  }
  if (connection === 'open') console.log(`${colors.green}${config.botName} is connected. Send .help to see commands.${colors.reset}`)
  if (connection === 'close') {
    const error = lastDisconnect?.error
    console.error('WhatsApp connection closed:', error?.message ?? 'unknown reason', error?.output?.statusCode ?? error?.data?.reason ?? '')
  }
})

function unwrapMessage(message) {
  let content = message
  for (let i = 0; i < 5 && content; i++) {
    const wrapper = content.ephemeralMessage?.message ?? content.viewOnceMessage?.message ?? content.viewOnceMessageV2?.message ?? content.viewOnceMessageV2Extension?.message ?? content.documentWithCaptionMessage?.message
    if (!wrapper) break
    content = wrapper
  }
  return content
}
function getText(message) {
  const content = unwrapMessage(message.message)
  return (content?.conversation ?? content?.extendedTextMessage?.text ?? content?.imageMessage?.caption ?? content?.videoMessage?.caption ?? content?.documentMessage?.caption ?? content?.buttonsResponseMessage?.selectedButtonId ?? content?.listResponseMessage?.singleSelectReply?.selectedRowId ?? content?.templateButtonReplyMessage?.selectedId ?? '').trim()
}
function formatUptime(seconds) {
  const days = Math.floor(seconds / 86400), hours = Math.floor(seconds % 86400 / 3600), minutes = Math.floor(seconds % 3600 / 60), secs = Math.floor(seconds % 60)
  return [days && `${days}d`, hours && `${hours}h`, minutes && `${minutes}m`, `${secs}s`].filter(Boolean).join(' ')
}
function baseJid(jid = '') { return jid.replace(/:\d+/, '') }
function isOwnChat(jid) {
  const ownIds = [sock.user?.id, sock.user?.lid].filter(Boolean).map(baseJid)
  return ownIds.includes(baseJid(jid))
}
const menuText = () => `${config.botName}\n\nCOMMANDS\n${config.prefix}help — show this menu\n${config.prefix}ping — check response\n${config.prefix}alive — bot status\n${config.prefix}uptime — running time\n${config.prefix}owner — owner contact\n${config.prefix}time — current time\n${config.prefix}date — current date\n${config.prefix}repo — Xiven Baileys repository\n${config.prefix}menu — show this menu\n\nCommands also work without the prefix.`

sock.ev.on('messages.upsert', async ({ messages, type }) => {
  if (type !== 'notify') return
  for (const message of messages) {
    const chatId = message.key.remoteJid
    if (!chatId || chatId === 'status@broadcast') continue
    if (message.key.fromMe && !isOwnChat(chatId)) continue
    const text = getText(message)
    if (!text) continue
    const input = config.prefix && text.startsWith(config.prefix) ? text.slice(config.prefix.length).trim() : text
    const [command] = input.toLowerCase().split(/\s+/)
    let reply
    switch (command) {
      case 'ping': reply = 'Pong!'; break
      case 'alive': reply = `${config.botName} is online.\nOwner: ${config.ownerName}`; break
      case 'uptime': reply = `Running for ${formatUptime(process.uptime())}.`; break
      case 'owner': reply = config.ownerNumber ? `${config.ownerName}: +${config.ownerNumber}` : `Owner: ${config.ownerName}`; break
      case 'time': reply = `Current time: ${new Intl.DateTimeFormat('en', { timeStyle: 'long' }).format(new Date())}`; break
      case 'date': reply = `Current date: ${new Intl.DateTimeFormat('en', { dateStyle: 'full' }).format(new Date())}`; break
      case 'repo': reply = 'Xiven Baileys: https://github.com/NoxCoreDev/Xivenbails'; break
      case 'help': case 'menu': reply = menuText(); break
      default: continue
    }
    try {
      if ((command === 'menu' || command === 'help') && config.menuImage) {
        await sock.sendMessage(chatId, { image: { url: config.menuImage }, caption: reply }, { quoted: message })
      } else {
        await sock.sendMessage(chatId, { text: reply }, { quoted: message })
      }
      console.log(`${colors.green}Command handled: ${command}${message.key.fromMe ? ' (self-chat)' : ''}${colors.reset}`)
    } catch (error) { console.error(`Failed to reply to ${chatId}:`, error.message ?? error) }
  }
})

try { await sock.connect() } catch (error) {
  console.error('Could not connect to WhatsApp:', error?.message ?? error, error?.output?.statusCode ?? error?.data?.reason ?? '')
  process.exitCode = 1
}
