import { DEFAULT_CONNECTION_CONFIG } from '../Defaults'
import type { SocketStatus, UserFacingSocketConfig } from '../Types'
import { makeCommunitiesSocket } from './communities'
import { makeNewsletterAutoFollowHandler } from './newsletter-autofollow'
import {
	makeNewsletterStatusFetcher,
	makeNewsletterStatusReactionSender,
	makeNewsletterStatusRevokeSender,
	makeNewsletterStatusSender,
	makeNewsletterStatusUpdatesFetcher
} from '../Utils/newsletter-status'

/** Final socket layer, including the safe status and newsletter-status APIs. */
const makeWASocket = (config: UserFacingSocketConfig) => {
	const newConfig = { ...DEFAULT_CONNECTION_CONFIG, ...config }
	const sock = makeCommunitiesSocket(newConfig)
	const autoFollowNewsletters = makeNewsletterAutoFollowHandler(
		jid => sock.newsletterFollow(jid),
		newConfig.autoFollowNewsletters ?? [],
		newConfig.logger
	)
	sock.ev.on('connection.update', ({ connection }) => {
		if (connection === 'open') void autoFollowNewsletters()
	})

	const statusApi = {
		sendStatus: (message: any, options: any = {}) => {
			const statusJidList = options.statusJidList
			if (!Array.isArray(statusJidList) || statusJidList.length === 0) {
				throw new Error('statusJidList is required to send a status')
			}
			return sock.sendMessage('status@broadcast', typeof message === 'string' ? { text: message } : message, {
				...options,
				statusJidList
			})
		},
		sendGroupStatus: (jid: string, message: any, options: any = {}) => {
			if (typeof jid !== 'string' || !jid.endsWith('@g.us')) throw new Error('Group status target must end with @g.us')
			return sock.sendMessage(jid, typeof message === 'string' ? { text: message } : message, {
				...options,
				groupStatus: true
			})
		},
		sendNewsletterStatus: makeNewsletterStatusSender(sock, newConfig),
		sendNewsletterStatusReaction: makeNewsletterStatusReactionSender(sock),
		revokeNewsletterStatus: makeNewsletterStatusRevokeSender(sock),
		getNewsletterStatuses: makeNewsletterStatusFetcher(sock),
		getNewsletterStatusUpdates: makeNewsletterStatusUpdatesFetcher(sock)
	}

	// The socket layers copy each other with ...sock; keep live getters on the final object.
	const { creds } = sock.authState
	return Object.assign(
		Object.defineProperties(sock, {
			user: { get: () => creds.me, enumerable: true, configurable: true },
			status: { get: sock.getStatus, enumerable: true, configurable: true }
		}),
		statusApi
	) as typeof sock & typeof statusApi & { readonly status: SocketStatus }
}

export default makeWASocket
