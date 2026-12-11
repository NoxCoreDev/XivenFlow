import { proto } from 'protococktail'
import { buildRichContent, buildRichEdit, buildRichPlaceholder } from '../../Utils/rich-message'

describe('rich message builders', () => {
	it('builds a forwarded rich placeholder with a text submessage', () => {
		const message = buildRichPlaceholder('Hello')
		const rich = message.botForwardedMessage?.message?.richResponseMessage

		expect(rich?.messageType).toBe(proto.AIRichResponseMessageType.AI_RICH_RESPONSE_TYPE_STANDARD)
		expect(rich?.submessages?.[0]?.messageText).toBe('Hello')
		expect(rich?.contextInfo?.isForwarded).toBe(true)
	})

	it('encodes rich sections in unifiedResponse data', () => {
		const message = buildRichContent({ html: '<b>Hello</b>' })
		const data = message.botForwardedMessage?.message?.richResponseMessage?.unifiedResponse?.data

		expect(data).toBeInstanceOf(Uint8Array)
		const decoded = Buffer.from(Buffer.from(data ?? []).toString(), 'base64').toString()
		expect(decoded).toContain('GenAIUnifiedResponse')
		expect(decoded).toContain('<b>Hello</b>')
	})

	it('wraps rich edits in protocol message type 14', () => {
		const key = { remoteJid: '123@s.whatsapp.net', fromMe: true, id: 'MSG-1' }
		const message = buildRichEdit(key, buildRichContent({ text: 'Updated' }))
		const protocol = message.botForwardedMessage?.message?.protocolMessage

		expect(protocol?.type).toBe(proto.Message.ProtocolMessage.Type.MESSAGE_EDIT)
		expect(protocol?.key?.id).toBe('MSG-1')
		expect(protocol?.editedMessage?.botForwardedMessage).toBeDefined()
	})
})
