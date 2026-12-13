import { useState } from 'react'
import { backend } from '../lib/backend'
import { nameProblem, usernameProblem } from '../lib/moderation'
import { DEFAULT_AVATAR, type AuthUser, type Profile } from '../lib/types'

const ERRORS: Record<string, string> = {
  USERNAME_TAKEN: 'That username is taken.',
  USERNAME_NOT_ALLOWED: 'Pick a different username.',
}

/**
 * A first profile without the 3D avatar preview: a name and a username, on the same checks as the game's form
 * (ProfileForm.tsx). The codebuster starts in the default look, which the game's profile window can change later.
 */
export function SetupForm({ user, onSaved }: { user: AuthUser; onSaved: (p: Profile) => void }) {
  const [fullName, setFullName] = useState(user.name?.trim().split(/\s+/)[0] ?? '')
  const [username, setUsername] = useState('')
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
      onSaved(await backend.saveProfile({ full_name: fullName, username, avatar: DEFAULT_AVATAR }))
    } catch (err) {
      setError(ERRORS[(err as Error).message] ?? 'Couldn’t save. Try again.')
    } finally {
      setSaving(false)
    }
  }

  return (
    <form className="plain-setup-form" onSubmit={submit} noValidate>
      <label className="field">
        <span>Your name</span>
        <input value={fullName} onChange={(e) => setFullName(e.target.value)} autoComplete="name" maxLength={60} aria-invalid={touched && !!nProblem} />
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
        <small className="hint">Shown on the leaderboard.</small>
        {(touched || username.length >= 3) && uProblem && <small className="error">{uProblem}</small>}
      </label>
      <div className="plain-setup-actions">
        <button className="btn primary" type="submit" disabled={saving}>
          {saving ? 'Saving…' : 'Save'}
        </button>
        {error && (
          <p className="error" role="alert">
            {error}
          </p>
        )}
      </div>
    </form>
  )
}
