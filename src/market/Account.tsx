import { useEffect, useState } from 'react'
import type { FormEvent } from 'react'
import { shop, shopSite } from './api'
import type { Customer } from './api'

type Step = 'login' | 'register' | 'verify' | 'forgot' | 'reset'
const title = {
  login: 'Welcome back',
  register: 'Join the guild',
  verify: 'Check your inbox',
  forgot: 'Recover your account',
  reset: 'Choose a new password',
}
const action = {
  login: 'Sign in',
  register: 'Send verification code',
  verify: 'Verify & enter',
  forgot: 'Send reset code',
  reset: 'Save new password',
}

export function Account({ onSignIn }: { onSignIn: (c: Customer) => void }) {
  const [step, setStep] = useState<Step>('login')
  const [email, setEmail] = useState('')
  const [message, notify] = useState('')
  const [error, fail] = useState('')
  const [loading, busy] = useState(false)
  const [availability, status] = useState<'checking' | 'ready' | 'offline'>('checking')
  const [check, retry] = useState(0)

  // Only check the public endpoint on retry. Never replay a form submission.
  useEffect(() => {
    const controller = new AbortController()
    status('checking')
    shop('settings/public', undefined, controller.signal)
      .then(() => {
        if (!controller.signal.aborted) status('ready')
      })
      .catch(() => {
        if (!controller.signal.aborted) status('offline')
      })
    return () => controller.abort()
  }, [check])

  function go(next: Step, msg = '') {
    setStep(next)
    notify(msg)
    fail('')
  }
  async function send(e: FormEvent<HTMLFormElement>, resend = false) {
    e.preventDefault()
    if (loading || availability !== 'ready') return
    const form = new FormData(e.currentTarget)
    const login = email.trim(),
      password = form.get('password'),
      code = form.get('code')
    fail('')
    notify('')
    busy(true)
    try {
      if (step === 'login') onSignIn(await shop('auth/login', { login, password }))
      else if (step === 'register') {
        const result = await shop<{ message: string }>('auth/register', {
          name: form.get('name'),
          email: login,
          password,
        })
        go('verify', result.message)
      } else if (step === 'verify' && !resend) onSignIn(await shop('auth/verify', { login, code }))
      else if (step === 'reset' && !resend) {
        await shop('auth/reset', { login, code, password })
        go('login', 'Password changed. Sign in with your new password.')
      } else {
        const result = await shop<{ message: string }>(step === 'verify' ? 'auth/resend' : 'auth/forgot', {
          login,
        })
        go(step === 'verify' ? 'verify' : 'reset', result.message)
      }
    } catch (e) {
      fail((e as Error).message)
    } finally {
      busy(false)
    }
  }
  const verify = step === 'verify' || step === 'reset'
  return (
    <form
      className="gb-account"
      onSubmit={(e) => send(e, (e.nativeEvent as SubmitEvent).submitter?.getAttribute('value') === 'resend')}
    >
      <img className="gb-seal" src="/brand/crest-192.png" alt="" />
      <small className="gb-overline">LDSeven Tailoring</small>
      <h2>{title[step]}</h2>
      {(step === 'login' || step === 'register') && (
        <div className="gb-tabs">
          <button type="button" disabled={loading} aria-pressed={step === 'login'} onClick={() => go('login')}>
            Sign in
          </button>
          <button
            type="button"
            disabled={loading}
            aria-pressed={step === 'register'}
            onClick={() => go('register')}
          >
            Sign up
          </button>
        </div>
      )}
      {step === 'login' && <p>Use your LDSeven customer account to enter the market.</p>}
      {availability !== 'ready' && (
        <div className="gb-notice" role="status">
          {availability === 'checking' ? (
            'Connecting to LDSeven… This may take a minute.'
          ) : (
            <>
              LDSeven hasn’t responded yet. Your details haven’t been submitted.{' '}
              <button className="gb-link" type="button" onClick={() => retry(check + 1)}>
                Check again
              </button>
            </>
          )}
        </div>
      )}
      {message && <p role="status">{message}</p>}
      <fieldset key={step} disabled={loading}>
        {step === 'register' && (
          <label>
            Full name
            <input name="name" minLength={2} maxLength={120} autoComplete="name" required />
          </label>
        )}
        <label>
          Email
          <input
            type="email"
            name="email"
            autoComplete="username"
            required
            value={email}
            onChange={(e) => setEmail(e.target.value)}
          />
        </label>
        {verify && (
          <label>
            6-digit email code
            <input inputMode="numeric" name="code" pattern="[0-9]{6}" autoComplete="one-time-code" required />
          </label>
        )}
        {step !== 'forgot' && step !== 'verify' && (
          <label>
            {step === 'reset' ? 'New password' : 'Password'}
            <input
              name="password"
              type="password"
              minLength={step === 'login' ? 1 : 8}
              maxLength={72}
              placeholder={step === 'login' ? '' : 'At least 8 characters'}
              autoComplete={step === 'login' ? 'current-password' : 'new-password'}
              required
            />
          </label>
        )}
        {error && <p role="alert">{error}</p>}
        <button className="gb-main" disabled={availability !== 'ready'}>
          {loading ? 'Please wait…' : action[step]}
        </button>
        {step === 'login' && (
          <div className="gb-spread">
            <button className="gb-link" type="button" onClick={() => go('forgot')}>
              Forgot password?
            </button>
            <button className="gb-link" type="button" onClick={() => go('verify')}>
              Verify a code
            </button>
          </div>
        )}
        {verify && (
          <button className="gb-link" disabled={availability !== 'ready'} value="resend" formNoValidate>
            Resend code
          </button>
        )}
        {step !== 'login' && step !== 'register' && (
          <button className="gb-link" type="button" onClick={() => go('login')}>
            Back to sign in
          </button>
        )}
      </fieldset>
      <a href={shopSite + '/login'} target="_blank" rel="noreferrer">
        Open LDSeven website ↗
      </a>
    </form>
  )
}
