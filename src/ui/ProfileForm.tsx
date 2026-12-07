import { useState } from 'react'
import { backend } from '../lib/backend'
import { nameProblem, usernameProblem } from '../lib/moderation'
import { useGame } from '../lib/store'
import { DEFAULT_AVATAR, type Avatar, type HatStyle } from '../lib/types'
import { AvatarPreview } from './AvatarPreview'

const COATS = ['#c8324a', '#2f6b4f', '#2b4f9e', '#d9a520', '#7b2d8f', '#e8e4da', '#24305e', '#c46a1d']
const ACCENTS = ['#f4c56a', '#f2f2f2', '#c8324a', '#2f8f6f', '#7cc8ff', '#f3b5c4', '#24305e', '#e07b39']
const SKINS = ['#f3d2b8', '#e8b48f', '#c98d64', '#9c6644', '#6e4329', '#4a2d1c']
const HATS: { id: HatStyle; label: string }[] = [
  { id: 'beanie', label: 'Beanie' },
  { id: 'santa', label: 'Santa hat' },
  { id: 'earmuffs', label: 'Earmuffs' },
]

const ERRORS: Record<string, string> = {
  USERNAME_TAKEN: 'That username is taken.',
  USERNAME_NOT_ALLOWED: 'Pick a different username.',
}

function Swatches({ label, colors, value, onChange }: { label: string; colors: string[]; value: string; onChange: (c: string) => void }) {
  return (
    <fieldset className="swatches">
      <legend>{label}</legend>
      <div className="swatch-row">
        {colors.map((c) => (
          <button
            key={c}
            type="button"
            className={`swatch ${c === value ? 'selected' : ''}`}
            style={{ background: c }}
            aria-label={`${label} ${c}`}
            aria-pressed={c === value}
            onClick={() => onChange(c)}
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
  const [fullName, setFullName] = useState(existing?.full_name ?? user?.name ?? '')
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
          <small className="hint">Private. Only you see this.</small>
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
