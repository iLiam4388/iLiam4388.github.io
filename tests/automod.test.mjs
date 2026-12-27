import test from 'node:test'
import assert from 'node:assert/strict'
import {autoModReason} from '../automod.mjs'

test('AutoMod rejects common abuse, intrusive requests, promotions and spam', () => {
  for (const text of [
    'KYS', 'k.y.s', 'ki\u200bll yourself', 'I’ll dox you', 'ＹＯＵ ＡＲＥ ＳＴＵＰＩＤ',
    'F*ck', 'sh1t', 'send me nudes', 'dm me your home address', 'give me your password',
    'tell me your verification code', 'Free nitro https://example.org', 'free robux prize.xyz',
    'hi '.repeat(10), '！'.repeat(22), 'https://example.org '.repeat(5)
  ]) assert.ok(autoModReason(text), text)
})
test('AutoMod allows everyday conversation and safety reminders', () => {
  for (const text of [
    'Great show!', 'What time is it?', 'https://example.org/news', 'Good luck, class!',
    "Don't share your password.", 'Never send your phone number.', 'My favorite assistant',
    'Please reset your password', 'The killer whale is back!', '🎥👏', 'I love playing Minecraft!'
  ]) assert.equal(autoModReason(text), '', text)
})
