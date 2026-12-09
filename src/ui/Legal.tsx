import { PRIVACY_URL, TERMS_URL } from '../lib/config'

/**
 * The privacy policy and terms links: the same text and the same absolute URLs everywhere. They open in a new tab, so
 * reading them from a test site (whose own copies send you back to the public site) doesn't leave it.
 */
export function Legal({ className }: { className?: string }) {
  return (
    <p className={className}>
      <a href={PRIVACY_URL} target="_blank" rel="noopener">
        Privacy policy
      </a>
      <span aria-hidden> · </span>
      <a href={TERMS_URL} target="_blank" rel="noopener">
        Terms
      </a>
    </p>
  )
}
