import { useEffect, useState, type FormEvent, type ReactNode } from 'react'
import { Amplify } from 'aws-amplify'
import { confirmSignIn, fetchAuthSession, signIn, signOut } from 'aws-amplify/auth'
import './AdminPage.css'

Amplify.configure({
  Auth: {
    Cognito: {
      userPoolId: 'us-east-2_eAfe0K7KQ',
      userPoolClientId: '3fk4kdhi03kjufl8tbm24v5ci9',
      loginWith: { email: true },
    },
  },
})

type Screen = 'loading' | 'login' | 'new-password' | 'code' | 'portfolio'

async function getAccessToken() {
  const { tokens } = await fetchAuthSession()
  const token = tokens?.accessToken
  if (!token) throw new Error('Your session expired. Sign in again to save.')
  return token.toString()
}

async function getAdminScreen(): Promise<Screen> {
  const { tokens } = await fetchAuthSession()
  if (!tokens?.accessToken) return 'login'
  const groups = tokens.accessToken.payload['cognito:groups']
  if (Array.isArray(groups) && groups.includes('admins')) return 'portfolio'
  await signOut()
  throw new Error('This account does not belong to the admins group.')
}

export default function AdminPage({ children }: { children: (getToken: () => Promise<string>) => ReactNode }) {
  const [screen, setScreen] = useState<Screen>('loading')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')

  useEffect(() => {
    let active = true
    void getAdminScreen().then(
      next => { if (active) setScreen(next) },
      () => { if (active) setScreen('login') },
    )
    return () => { active = false }
  }, [])

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (busy) return
    const form = event.currentTarget
    const fields = new FormData(form)
    const answer = String(fields.get('answer') ?? '')
    setBusy(true)
    setError('')
    try {
      const result = screen === 'login'
        ? await signIn({
          username: String(fields.get('email') ?? '').trim(),
          password: answer,
          options: { authFlowType: 'USER_SRP_AUTH' },
        })
        : await confirmSignIn({ challengeResponse: answer })

      if (result.isSignedIn) {
        setScreen('login')
        setScreen(await getAdminScreen())
      } else {
        switch (result.nextStep.signInStep) {
          case 'CONFIRM_SIGN_IN_WITH_NEW_PASSWORD_REQUIRED':
            setScreen('new-password')
            break
          case 'CONFIRM_SIGN_IN_WITH_SMS_CODE':
          case 'CONFIRM_SIGN_IN_WITH_TOTP_CODE':
          case 'CONFIRM_SIGN_IN_WITH_EMAIL_CODE':
            setScreen('code')
            break
          default:
            setScreen('login')
            setError('Cognito requires another account setup step. Check your user settings in AWS.')
        }
      }
      form.reset()
    } catch (failure) {
      setError(failure instanceof Error ? failure.message : 'Sign-in failed. Please try again.')
    } finally {
      setBusy(false)
    }
  }

  async function leave() {
    setBusy(true)
    setError('')
    try {
      await signOut()
      setScreen('login')
    } catch {
      setError('Sign-out failed. Please try again.')
    } finally {
      setBusy(false)
    }
  }

  if (screen === 'loading') return <p className="admin-card" role="status">Checking your session…</p>
  if (screen === 'portfolio') return <>
    <div className="admin-toolbar">
      <span>Admin</span>
      <button type="button" disabled={busy} onClick={() => { void leave() }}>Sign out</button>
      {error && <p role="alert">{error}</p>}
    </div>
    {children(getAccessToken)}
  </>

  const heading = screen === 'new-password' ? 'Set a new password' : screen === 'code' ? 'Enter your verification code' : 'Admin sign-in'
  return (
    <section className="admin-card" aria-labelledby="admin-title">
      <h1 id="admin-title">{heading}</h1>
      <form key={screen} onSubmit={submit}>
        {screen === 'login' && <label>Email
          <input name="email" type="email" autoComplete="username" required />
        </label>}
        <label>{screen === 'code' ? 'Verification code' : screen === 'new-password' ? 'New password' : 'Password'}
          <input
            name="answer"
            type={screen === 'code' ? 'text' : 'password'}
            autoComplete={screen === 'code' ? 'one-time-code' : screen === 'new-password' ? 'new-password' : 'current-password'}
            required
          />
        </label>
        {error && <p role="alert">{error}</p>}
        <button type="submit" disabled={busy}>{busy ? 'Please wait…' : screen === 'login' ? 'Sign in' : 'Continue'}</button>
        {screen !== 'login' && <button type="button" disabled={busy} onClick={() => {
          setError('')
          setScreen('login')
        }}>Back to sign-in</button>}
      </form>
      <a href="/">Back to portfolio</a>
    </section>
  )
}
