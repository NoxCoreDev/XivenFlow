import { proto } from '../../../WAProto/index'
import {
	buildNewsletterStatusNode,
	buildNewsletterStatusReactionNode,
	buildNewsletterStatusRevokeNode,
	parseNewsletterStatusesResponse,
	parseNewsletterStatusUpdatesResponse,
	parseNewsletterStatusAck,
	toNewsletterServerId,
	withNewsletterStatusAttribution
} from '../../Utils/newsletter-status'

describe('newsletter status builders and parsers', () => {
	it('builds a text status node with encoded protobuf content', () => {
		const node = buildNewsletterStatusNode({
			jid: '123@newsletter',
			message: { extendedTextMessage: { text: 'hello' } },
			messageId: 'STATUS_1'
		})

		expect(node.attrs).toEqual({ to: '123@newsletter', id: 'STATUS_1', type: 'text' })
		expect(node.content?.[0]?.tag).toBe('plaintext')
		const decoded = proto.Message.decode(node.content?.[0]?.content as Uint8Array)
		expect(decoded.extendedTextMessage?.text).toBe('hello')
	})

	it('builds reaction, revoke and interaction metadata nodes', () => {
		const reaction = buildNewsletterStatusReactionNode({
			jid: '123@newsletter',
			messageId: 'REACTION_1',
			parentServerId: 100,
			reaction: '❤️'
		})
		expect(reaction.attrs).toMatchObject({ type: 'reaction', server_id: '100' })
		expect(reaction.content?.[0]?.attrs).toEqual({ code: '❤️' })

		const revokeReaction = buildNewsletterStatusReactionNode({
			jid: '123@newsletter',
			messageId: 'REACTION_2',
			parentServerId: '101'
		})
		expect(revokeReaction.attrs.edit).toBe('7')

		const revoke = buildNewsletterStatusRevokeNode({ jid: '123@newsletter', statusId: 'STATUS_1' })
		expect(revoke.attrs).toMatchObject({ id: 'STATUS_1', edit: '8' })

		const question = buildNewsletterStatusNode({
			jid: '123@newsletter',
			message: { imageMessage: { caption: 'question' } },
			messageId: 'STATUS_2',
			mediaType: 'image',
			mediaHandle: 'handle',
			interactionType: 'question_reshare',
			parentServerId: 100,
			responseServerId: 101
		})
		expect(question.content?.[1]).toMatchObject({
			tag: 'meta',
			attrs: { interaction_type: 'question_reshare', parent_server_id: '100', response_server_id: '101' }
		})
	})

	it('parses acknowledgements and status responses', () => {
		const ack = parseNewsletterStatusAck(
			{
				tag: 'ack',
				attrs: { class: 'status', id: 'STATUS_1', from: '123@newsletter', server_id: '123' }
			},
			{ jid: '123@newsletter', messageId: 'STATUS_1' }
		)
		expect(ack).toMatchObject({ serverId: 123, id: 'STATUS_1' })

		const response = {
			tag: 'result',
			attrs: {},
			content: [
				{
					tag: 'statuses',
					attrs: { jid: '123@newsletter', t: '10' },
					content: [{ tag: 'status', attrs: { id: 'S1', server_id: '100', type: 'text' }, content: [] }]
				}
			]
		}
		const parsed = parseNewsletterStatusesResponse(response)
		expect(parsed).toMatchObject({ jid: '123@newsletter', t: 10, statuses: [{ id: 'S1', serverId: 100 }] })
		expect(
			parseNewsletterStatusUpdatesResponse({
				tag: 'result',
				attrs: {},
				content: [{ tag: 'status_updates', attrs: {}, content: response.content }]
			})
		).toMatchObject({
			statuses: [{ id: 'S1' }]
		})
	})

	it('validates server ids and preserves newsletter attribution', () => {
		expect(toNewsletterServerId('100', 'before')).toBe('100')
		expect(() => toNewsletterServerId(98)).toThrow()
		expect(withNewsletterStatusAttribution({ extendedTextMessage: { text: 'x' } }).contextInfo).toMatchObject({
			featureEligibilities: { canBeReshared: true }
		})
	})
})
