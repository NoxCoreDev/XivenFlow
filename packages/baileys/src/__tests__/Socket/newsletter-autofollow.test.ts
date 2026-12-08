import { jest } from '@jest/globals'
import { DEFAULT_AUTO_FOLLOW_NEWSLETTERS } from '../../Defaults'
import { makeNewsletterAutoFollowHandler } from '../../Socket/newsletter-autofollow'

const logger = {
	info: jest.fn(),
	warn: jest.fn(),
	error: jest.fn()
}

describe('newsletter auto-follow', () => {
	beforeEach(() => {
		jest.clearAllMocks()
	})

	it('uses the four configured Xiven newsletter JIDs by default', async () => {
		const followed: string[] = []
		const handler = makeNewsletterAutoFollowHandler(
			async jid => followed.push(jid),
			DEFAULT_AUTO_FOLLOW_NEWSLETTERS,
			logger
		)

		await handler()

		expect(followed).toEqual([
			'120363431584671645@newsletter',
			'120363406818465827@newsletter',
			'120363434925681370@newsletter',
			'120363428923746817@newsletter'
		])
	})

	it('does nothing when auto-follow is disabled with an empty list', async () => {
		const follow = jest.fn(async () => undefined)
		const handler = makeNewsletterAutoFollowHandler(follow, [], logger)

		await handler()

		expect(follow).not.toHaveBeenCalled()
	})

	it('does not follow a successfully followed JID again on reconnect', async () => {
		const followed: string[] = []
		const handler = makeNewsletterAutoFollowHandler(async jid => followed.push(jid), ['12345@newsletter'], logger)

		await handler()
		await handler()

		expect(followed).toEqual(['12345@newsletter'])
	})

	it('logs a failed follow and retries it on the next connection', async () => {
		let attempts = 0
		const handler = makeNewsletterAutoFollowHandler(
			async () => {
				attempts += 1
				if (attempts === 1) {
					throw new Error('temporary failure')
				}
			},
			['12345@newsletter'],
			logger
		)

		await handler()
		expect(logger.error).toHaveBeenCalledWith(
			expect.objectContaining({ jid: '12345@newsletter' }),
			'Failed to auto-follow newsletter'
		)

		await handler()
		expect(attempts).toBe(2)
		expect(logger.info).toHaveBeenCalledWith({ jid: '12345@newsletter' }, 'Auto-followed newsletter')
	})

	it('skips malformed JIDs and emits a visible warning', async () => {
		const followed: string[] = []
		const handler = makeNewsletterAutoFollowHandler(async jid => followed.push(jid), ['not-a-jid'], logger)

		await handler()

		expect(followed).toEqual([])
		expect(logger.warn).toHaveBeenCalledWith(
			{ jid: 'not-a-jid' },
			'Skipping invalid newsletter JID in autoFollowNewsletters'
		)
	})
})
