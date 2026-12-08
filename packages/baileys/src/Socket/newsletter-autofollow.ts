import type { ILogger } from '../Utils/logger'

const NEWSLETTER_JID_PATTERN = /^\d+@newsletter$/

type AutoFollowLogger = Pick<ILogger, 'error' | 'info' | 'warn'>
type FollowNewsletter = (jid: string) => Promise<unknown>

/**
 * Creates a handler for explicitly configured newsletter auto-follows.
 * Successfully followed JIDs are not retried on later reconnects. A failed
 * follow is logged and may be retried on the next successful connection.
 */
export const makeNewsletterAutoFollowHandler = (
	follow: FollowNewsletter,
	configuredJids: readonly string[],
	logger: AutoFollowLogger
): (() => Promise<void>) => {
	const uniqueJids = [...new Set(configuredJids.map(jid => jid.trim()))]
	const validJids = uniqueJids.filter(jid => NEWSLETTER_JID_PATTERN.test(jid))

	for (const jid of uniqueJids) {
		if (!NEWSLETTER_JID_PATTERN.test(jid)) {
			logger.warn({ jid }, 'Skipping invalid newsletter JID in autoFollowNewsletters')
		}
	}

	const followed = new Set<string>()
	let activeRun: Promise<void> | undefined

	return async () => {
		if (activeRun) {
			return activeRun
		}

		activeRun = (async () => {
			for (const jid of validJids) {
				if (followed.has(jid)) {
					continue
				}

				try {
					await follow(jid)
					followed.add(jid)
					logger.info({ jid }, 'Auto-followed newsletter')
				} catch (err) {
					logger.error({ err, jid }, 'Failed to auto-follow newsletter')
				}
			}
		})()

		try {
			await activeRun
		} finally {
			activeRun = undefined
		}
	}
}
