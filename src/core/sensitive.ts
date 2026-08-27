/**
 * Sensitive-data filtering for extraction inputs.
 *
 * The plugin must never store raw conversation content. Before sending text to
 * the extractor (or before persisting anything), apply these redactions so
 * keys/tokens and obvious PII are not written to local storage.
 *
 * This is a first-pass safety net, not a complete DLP solution.
 */

const REDACTIONS: Array<{ label: string; pattern: RegExp; replacement: string }> = [
  { label: 'api-key', pattern: /(sk-[A-Za-z0-9_-]{8,})/g, replacement: '[REDACTED_API_KEY]' },
  { label: 'token', pattern: /([A-Za-z0-9_-]{20,})/g, replacement: '[REDACTED_TOKEN]' },
  { label: 'email', pattern: /([A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,})/g, replacement: '[REDACTED_EMAIL]' },
  { label: 'phone', pattern: /(\+?\d[\d\s-]{7,}\d)/g, replacement: '[REDACTED_PHONE]' },
]

export function redactSensitive(text: string): string {
  let result = text
  for (const entry of REDACTIONS) {
    result = result.replace(entry.pattern, entry.replacement)
  }
  return result
}

export function containsSensitivePatterns(text: string): boolean {
  return REDACTIONS.some((entry) => entry.pattern.test(text))
}
