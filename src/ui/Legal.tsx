import { PRIVACY_URL, TERMS_URL } from '../lib/config'

/** The privacy policy and terms links: the same text and the same absolute URLs everywhere. */
export function Legal({ className }: { className?: string }) {
  return (
    <p className={className}>
      <a href={PRIVACY_URL}>Privacy policy</a>
      <span aria-hidden> · </span>
      <a href={TERMS_URL}>Terms</a>
    </p>
  )
}
