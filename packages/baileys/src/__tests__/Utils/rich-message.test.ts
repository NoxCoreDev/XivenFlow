import { proto } from 'protococktail'
import { buildHtmlRichContent, buildRichContent, buildRichEdit, buildRichPlaceholder } from '../../Utils/rich-message'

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

		expect(typeof data).toBe('string')
		const decoded = Buffer.from(String(data), 'base64').toString()
		expect(decoded).toContain('GenAIUnifiedResponse')
		expect(decoded).toContain('<b>Hello</b>')
	})

	it('builds the htmlGoon FOA HTML primitive payload', () => {
		const message = buildHtmlRichContent('  <h1>Baileys</h1>  ')
		const rich = message.botForwardedMessage?.message?.richResponseMessage
		const data = Buffer.from(String(rich?.unifiedResponse?.data), 'base64').toString()
		const payload = JSON.parse(data)
		const primitive = payload.sections[0].view_model.primitive

		expect(rich?.messageType).toBe(1)
		expect(primitive.__typename).toBe('FOAHtmlPrimitiveDemoDONOTUSE')
		expect(primitive.trusted_sources).toEqual([])
		expect(primitive.payload).toBe('<h1>Baileys</h1>')
		expect(rich?.contextInfo?.isForwarded).toBe(true)
		expect(rich?.contextInfo?.forwardOrigin).toBe(4)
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
