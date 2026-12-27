// Local text checks only. Never send drafts to a moderation provider.
export function autoModReason(input, { longForm = false } = {}) {
  const text = String(input ?? '').normalize('NFKC').toLowerCase()
    .replace(/[\u00ad\u200b-\u200f\u202a-\u202e\u2060-\u206f\ufeff]/gu, '')
    .replace(/[\u2018\u2019]/gu, "'").replace(/\s+/gu, ' ').trim()
  if (!text) return input && String(input).trim() ? 'Write a visible message.' : ''
  const substitutions = { 0:'o', 1:'i', 3:'e', 4:'a', 5:'s', 7:'t', '@':'a', '$':'s' }
  const words = text.replace(/[013457@$]/g, c => substitutions[c])
    .replace(/[^a-z']+/g, ' ').trim()
  const threat = /\b(?:kill yourself|kys|go die|i(?:'ll|ll| will| am going to|'m going to) (?:kill|doxx?|swat|hurt) (?:you|u))\b/
  const abuse = /\b(?:fuck(?:ing|er|ers|ed)?|motherfucker|shit(?:ty)?|asshole|bitch|cunt|nigg(?:er|a)s?|faggots?)\b/
  if (threat.test(words) || /\bk\W*y\W*s\b|\bk[i1!]ll\W*(?:your|ur)\W*self\b/.test(text))
    return 'Remove threats or harassment.'
  if (abuse.test(words) || /\bf[\W_]*[u*][\W_]*c[\W_]*k\b|\bs[\W_]*h[\W_]*[i!*][\W_]*t\b/.test(text))
    return 'Remove profanity or slurs.'
  if (/\b(?:you(?:'re| are)|ur) (?:such a |an? |so )?(?:loser|idiot|worthless|stupid|ugly|trash)\b/.test(words))
    return 'Remove personal insults.'
  const requests = text.replace(/\b(?:never|do not|don't|dont) (?:send|give|share|dm|tell|post|enter|verify|type|show)\b/g, '')
  if (/\b(?:send|give|share|dm|tell|post|enter|verify|type|show) (?:me |us )?(?:your |the |ur )?(?:pass ?word|login code|verification code|two factor code|one time code|otp|recovery code|seed phrase|2fa code)\b/.test(requests.replace(/[-_.:]+/g,' ')))
    return 'Do not request passwords or verification codes.'
  if (/\b(?:send|give|share|dm|tell|post|show) (?:me |us )?(?:your |the |ur )?(?:home address|phone number|nudes?|naked (?:photos?|pics?))\b/.test(requests))
    return 'Do not ask for private information or intimate images.'
  const links = text.match(/(?:https?:\/\/|www\.)\S+/g) || []
  if (/\b(?:free robux|free nitro|claim your prize|double your crypto)\b/.test(words) &&
      (links.length || /\b[\w-]+\.(?:com|net|org|gg|xyz|ru|io|link|top|click)\b/.test(text)))
    return 'Remove the suspicious promotion.'
  if ((!longForm && links.length > 4) || /(\S)\1{19,}/u.test(text) ||
      /\b([a-z0-9]{1,48})(?: \1){7,}\b/.test(text))
    return 'Remove repeated text or excess links.'
  return ''
}
