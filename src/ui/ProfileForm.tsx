import { useState } from 'react'
import { backend } from '../lib/backend'
import { nameProblem, usernameProblem } from '../lib/moderation'
import { useGame } from '../lib/store'
import { DEFAULT_AVATAR, type Avatar, type HatStyle } from '../lib/types'
import { AvatarPreview } from './AvatarPreview'

type Swatch = { hex: string; name: string }
// named, so a screen reader says "Coat: Cranberry" rather than spelling out a hex code
const COATS: Swatch[] = [
  { hex: '#c8324a', name: 'Cranberry' },
  { hex: '#2f6b4f', name: 'Pine' },
  { hex: '#2b4f9e', name: 'Royal blue' },
  { hex: '#d9a520', name: 'Mustard' },
  { hex: '#7b2d8f', name: 'Plum' },
  { hex: '#e8e4da', name: 'Snow' },
  { hex: '#24305e', name: 'Navy' },
  { hex: '#c46a1d', name: 'Copper' },
]
const ACCENTS: Swatch[] = [
  { hex: '#f4c56a', name: 'Gold' },
  { hex: '#f2f2f2', name: 'White' },
  { hex: '#c8324a', name: 'Cranberry' },
  { hex: '#2f8f6f', name: 'Green' },
  { hex: '#7cc8ff', name: 'Sky blue' },
  { hex: '#f3b5c4', name: 'Pink' },
  { hex: '#24305e', name: 'Navy' },
  { hex: '#e07b39', name: 'Orange' },
]
const SKINS: Swatch[] = [
  { hex: '#f3d2b8', name: 'Very light' },
  { hex: '#e8b48f', name: 'Light' },
  { hex: '#c98d64', name: 'Medium' },
  { hex: '#9c6644', name: 'Medium dark' },
  { hex: '#6e4329', name: 'Dark' },
  { hex: '#4a2d1c', name: 'Very dark' },
]
const HATS: { id: HatStyle; label: string }[] = [
  { id: 'beanie', label: 'Beanie' },
  { id: 'santa', label: 'Santa hat' },
  { id: 'earmuffs', label: 'Earmuffs' },
]

const ERRORS: Record<string, string> = {
  USERNAME_TAKEN: 'That username is taken.',
  USERNAME_NOT_ALLOWED: 'Pick a different username.',
}

function Swatches({ label, colors, value, onChange }: { label: string; colors: Swatch[]; value: string; onChange: (c: string) => void }) {
  return (
    <fieldset className="swatches">
      <legend>{label}</legend>
      <div className="swatch-row">
        {colors.map(({ hex, name }) => (
          <button
            key={hex}
            type="button"
            className={`swatch ${hex === value ? 'selected' : ''}`}
            style={{ background: hex }}
            aria-label={`${label}: ${name}`}
            aria-pressed={hex === value}
            onClick={() => onChange(hex)}
          />
        ))}
      </div>
    </fieldset>
  )
}

/** Name, public username and avatar. Used for first-time setup and for editing later. */
export function ProfileForm({ onDone, submitLabel }: { onDone?: () => void; submitLabel: string }) {
  const existing = useGame((s) => s.profile)
  const user = useGame((s) => s.user)
  const setProfile = useGame((s) => s.setProfile)
  // a new profile starts from the first word of the Google name: the box only needs a first name or nickname
  const [fullName, setFullName] = useState(existing?.full_name ?? user?.name?.trim().split(/\s+/)[0] ?? '')
  const [username, setUsername] = useState(existing?.username ?? '')
  const [look, setLook] = useState<Avatar>(existing?.avatar ?? DEFAULT_AVATAR)
  const [touched, setTouched] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [saving, setSaving] = useState(false)

  const uProblem = usernameProblem(username)
  const nProblem = nameProblem(fullName)

  async function submit(e: React.FormEvent) {
    e.preventDefault()
    setTouched(true)
    if (uProblem || nProblem) return
    setSaving(true)
    setError(null)
    try {
      const p = await backend.saveProfile({ full_name: fullName, username, avatar: look })
      setProfile(p)
      onDone?.()
    } catch (err) {
      const code = (err as Error).message
      setError(ERRORS[code] ?? 'Couldn’t save. Try again.')
    } finally {
      setSaving(false)
    }
  }

  return (
    <form className="profile-form" onSubmit={submit} noValidate>
      <div className="profile-fields">
        <label className="field">
          <span>Your name</span>
          <input value={fullName} onChange={(e) => setFullName(e.target.value)} autoComplete="name" maxLength={60} />
          <small className="hint">Private: other players never see it. A first name or nickname is fine.</small>
          {touched && nProblem && <small className="error">{nProblem}</small>}
        </label>
        <label className="field">
          <span>Username</span>
          <input
            value={username}
            onChange={(e) => setUsername(e.target.value.replace(/\s/g, '_'))}
            autoComplete="username"
            spellCheck={false}
            maxLength={20}
            aria-invalid={touched && !!uProblem}
          />
          <small className="hint">Shown on the leaderboard and above your head.</small>
          {(touched || username.length >= 3) && uProblem && <small className="error">{uProblem}</small>}
        </label>
        <Swatches label="Coat" colors={COATS} value={look.coat} onChange={(coat) => setLook({ ...look, coat })} />
        <Swatches label="Hat" colors={COATS} value={look.hat} onChange={(hat) => setLook({ ...look, hat })} />
        <Swatches label="Scarf and mittens" colors={ACCENTS} value={look.scarf} onChange={(scarf) => setLook({ ...look, scarf })} />
        <Swatches label="Skin" colors={SKINS} value={look.skin} onChange={(skin) => setLook({ ...look, skin })} />
        <fieldset className="swatches">
          <legend>Headwear</legend>
          <div className="seg">
            {HATS.map((h) => (
              <button key={h.id} type="button" aria-pressed={look.hatStyle === h.id} className={look.hatStyle === h.id ? 'on' : ''} onClick={() => setLook({ ...look, hatStyle: h.id })}>
                {h.label}
              </button>
            ))}
          </div>
        </fieldset>
      </div>
      <div className="profile-side">
        <AvatarPreview look={look} />
        <div className="preview-name">{username || 'your_name'}</div>
        {error && <p className="error" role="alert">{error}</p>}
        <button className="btn primary" type="submit" disabled={saving}>
          {saving ? 'Saving…' : submitLabel}
        </button>
      </div>
    </form>
  )
}
