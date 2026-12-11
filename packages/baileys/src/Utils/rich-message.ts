import { randomUUID } from 'node:crypto'
import { proto } from 'protococktail'
import type { RichMessageContent, RichResponseSection, WAMessageKey } from '../Types'

const stringifyEscaped = (value: unknown) =>
	JSON.stringify(value).replace(
		/[\u007f-\uffff]/g,
		character => `\\u${character.charCodeAt(0).toString(16).padStart(4, '0')}`
	)

const contextInfo = (extra?: proto.IContextInfo) => ({
	isForwarded: true,
	forwardingScore: 1,
	forwardedAiBotMessageInfo: { botJid: '867051314767696@bot' },
	forwardOrigin: 4,
	...extra
})

const wrap = (richResponseMessage: proto.IAIRichResponseMessage): proto.IMessage => ({
	botForwardedMessage: {
		message: { richResponseMessage }
	}
})

export const buildRichPlaceholder = (text = 'XvnSynC', extra?: proto.IContextInfo): proto.IMessage =>
	wrap({
		messageType: proto.AIRichResponseMessageType.AI_RICH_RESPONSE_TYPE_STANDARD,
		submessages: [
			{
				messageType: proto.AIRichResponseSubMessageType.AI_RICH_RESPONSE_TEXT,
				messageText: String(text)
			}
		],
		contextInfo: contextInfo(extra)
	})

export const buildRichContent = (content: RichMessageContent): proto.IMessage => {
	const sections: RichResponseSection[] = content.sections ?? [
		...(content.title ? [{ __typename: 'GenAIUnifiedResponseSection', text: `# ${content.title}` }] : []),
		...(content.html ? [{ __typename: 'GenAIUnifiedResponseSection', html: content.html.trim() }] : []),
		...(content.footer ? [{ __typename: 'GenAIUnifiedResponseSection', text: content.footer }] : [])
	]

	const encoded = Buffer.from(
		stringifyEscaped({
			__typename: 'GenAIUnifiedResponse',
			response_id: randomUUID(),
			sections
		})
	).toString('base64')

	return wrap({
		messageType: proto.AIRichResponseMessageType.AI_RICH_RESPONSE_TYPE_STANDARD,
		unifiedResponse: { data: Uint8Array.from(Buffer.from(encoded)) },
		contextInfo: contextInfo(content.contextInfo)
	})
}

export const buildRichEdit = (key: WAMessageKey, editedMessage: proto.IMessage): proto.IMessage => ({
	botForwardedMessage: {
		message: {
			protocolMessage: {
				key,
				type: proto.Message.ProtocolMessage.Type.MESSAGE_EDIT,
				editedMessage
			}
		}
	}
})
