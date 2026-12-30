// Supabase Edge Function: invite-admin
// Lets the OWNER invite a new admin with a temporary password that is emailed to them,
// resend an invite, or cancel one. The website never holds the secret key: this function does.
import { createClient } from 'npm:@supabase/supabase-js@2'

const SUPABASE_URL = Deno.env.get('SUPABASE_URL') ?? ''
const SERVICE_KEY = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY') ?? Deno.env.get('SERVICE_ROLE_KEY') ?? ''
const SITE_URL = (Deno.env.get('SITE_URL') ?? '').replace(/\/+$/, '')
const ALLOWED = (Deno.env.get('ALLOWED_ORIGINS') ?? SITE_URL).split(',').map((s) => s.trim()).filter(Boolean)

const EMAIL_RE = /^[A-Za-z0-9._%+-]+@[A-Za-z0-9-]+(\.[A-Za-z0-9-]+)*\.[A-Za-z]{2,}$/
const NAME_RE = /^[\p{L}\p{N}][\p{L}\p{N} ._'’-]{1,39}$/u
const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i

function corsFor(req: Request) {
  const origin = req.headers.get('origin') ?? ''
  return {
    'Access-Control-Allow-Origin': ALLOWED.includes(origin) ? origin : (ALLOWED[0] ?? ''),
    'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
    'Access-Control-Allow-Methods': 'POST, OPTIONS',
    'Vary': 'Origin',
  }
}

// ---- temporary password: 16 characters, random, always a letter and a number ----
function randInt(n: number) {
  const limit = Math.floor(256 / n) * n
  let b: number
  do { b = crypto.getRandomValues(new Uint8Array(1))[0] } while (b >= limit)
  return b % n
}
function makePassword() {
  const letters = 'ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz'
  const digits = '23456789'
  const all = letters + digits
  const chars = [letters[randInt(letters.length)], digits[randInt(digits.length)]]
  while (chars.length < 16) chars.push(all[randInt(all.length)])
  for (let i = chars.length - 1; i > 0; i--) {
    const j = randInt(i + 1)
    ;[chars[i], chars[j]] = [chars[j], chars[i]]
  }
  return chars.join('')
}

const esc = (s: string) => s.replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]!))

function fmtSG(iso: string) {
  const p = Object.fromEntries(
    new Intl.DateTimeFormat('en-GB', {
      timeZone: 'Asia/Singapore', year: 'numeric', month: '2-digit', day: '2-digit',
      hour: '2-digit', minute: '2-digit', hourCycle: 'h23',
    }).formatToParts(new Date(iso)).map((x) => [x.type, x.value]),
  )
  return `${p.day}-${p.month}-${p.year} ${p.hour}:${p.minute} (Singapore time)`
}

// ---- email: Resend or Brevo, chosen with the MAIL_PROVIDER secret ----
async function sendMail(to: string, subject: string, html: string, text: string) {
  const provider = (Deno.env.get('MAIL_PROVIDER') ?? 'resend').toLowerCase()
  const apiKey = Deno.env.get('MAIL_API_KEY') ?? ''
  const fromEmail = Deno.env.get('MAIL_FROM_EMAIL') ?? ''
  const fromName = Deno.env.get('MAIL_FROM_NAME') ?? 'Dance Spots SG'
  if (!apiKey || !fromEmail) throw new Error('Email service is not set up')

  if (provider === 'brevo') {
    const r = await fetch('https://api.brevo.com/v3/smtp/email', {
      method: 'POST',
      headers: { 'api-key': apiKey, 'content-type': 'application/json', accept: 'application/json' },
      body: JSON.stringify({ sender: { name: fromName, email: fromEmail }, to: [{ email: to }], subject, htmlContent: html, textContent: text }),
    })
    if (!r.ok) throw new Error(`Brevo responded ${r.status}`)
  } else {
    const r = await fetch('https://api.resend.com/emails', {
      method: 'POST',
      headers: { Authorization: `Bearer ${apiKey}`, 'content-type': 'application/json' },
      body: JSON.stringify({ from: `${fromName} <${fromEmail}>`, to: [to], subject, html, text }),
    })
    if (!r.ok) throw new Error(`Resend responded ${r.status}`)
  }
}

function inviteEmail(name: string, password: string, expiresAt: string) {
  const when = fmtSG(expiresAt)
  const link = `${SITE_URL}/login`
  const text = [
    `Hi ${name},`,
    '',
    'You have been invited to help manage spots on Dance Spots SG as an admin.',
    '',
    `Your temporary password: ${password}`,
    `It works until ${when}.`,
    '',
    `1. Go to ${link}`,
    '2. Use the Admin card with this email address and the temporary password',
    '3. Choose your own password when asked',
    '',
    'If it expires before you use it, ask the owner to send a new invite. Please do not share this email.',
  ].join('\n')
  const html = `
    <p>Hi ${esc(name)},</p>
    <p>You have been invited to help manage spots on <strong>Dance Spots SG</strong> as an admin.</p>
    <p>Your temporary password:<br><code style="font-size:18px;letter-spacing:1px">${esc(password)}</code></p>
    <p>It works until <strong>${esc(when)}</strong>.</p>
    <ol>
      <li>Go to <a href="${esc(link)}">${esc(link)}</a></li>
      <li>Use the <strong>Admin</strong> card with this email address and the temporary password</li>
      <li>Choose your own password when asked</li>
    </ol>
    <p>If it expires before you use it, ask the owner to send a new invite. Please do not share this email.</p>`
  return { text, html }
}

Deno.serve(async (req) => {
  const cors = corsFor(req)
  if (req.method === 'OPTIONS') return new Response('ok', { headers: cors })

  const json = (body: unknown, status = 200) =>
    new Response(JSON.stringify(body), { status, headers: { ...cors, 'content-type': 'application/json' } })

  try {
    if (req.method !== 'POST') return json({ error: 'Method not allowed.' }, 405)
    if (!SUPABASE_URL || !SERVICE_KEY) return json({ error: 'The invite service is not configured yet.' }, 500)

    const admin = createClient(SUPABASE_URL, SERVICE_KEY, { auth: { autoRefreshToken: false, persistSession: false } })

    // Who is asking? Only the owner may continue.
    const token = (req.headers.get('Authorization') ?? '').replace(/^Bearer\s+/i, '')
    const { data: who, error: whoErr } = await admin.auth.getUser(token)
    if (whoErr || !who?.user) return json({ error: 'Please log in again.' }, 401)
    const { data: me } = await admin.from('profiles').select('id, role').eq('id', who.user.id).single()
    if (me?.role !== 'superadmin') return json({ error: 'Only the owner can manage admin invites.' }, 403)

    const body = await req.json().catch(() => ({}))
    const action = String(body.action ?? '')

    // Records the invite, emails the password, and reports back
    const finish = async (userId: string, email: string, name: string, temp: string, logAction: string) => {
      const { data: exp, error: rErr } = await admin.rpc('register_invite', {
        p_user: userId, p_actor: me.id, p_action: logAction,
      })
      if (rErr || !exp) {
        console.error('register_invite failed:', rErr?.message)
        if (logAction === 'admin_invited') await admin.auth.admin.deleteUser(userId)
        return json({ error: 'The invite could not be recorded. Please try again.' }, 500)
      }
      const expiresAt = String(exp)
      try {
        const { text, html } = inviteEmail(name, temp, expiresAt)
        await sendMail(email, 'You’ve been invited as an admin on Dance Spots SG', html, text)
        return json({ ok: true, emailed: true, expiresAt })
      } catch (e) {
        console.error('email failed:', (e as Error).message)
        // The account exists, so hand the password back once so the owner can pass it on
        return json({ ok: true, emailed: false, tempPassword: temp, expiresAt })
      }
    }

    if (action === 'invite') {
      const email = String(body.email ?? '').trim().toLowerCase()
      const name = String(body.name ?? '').trim().replace(/\s+/g, ' ')
      if (email.length > 254 || !EMAIL_RE.test(email)) return json({ error: 'Enter a valid email address.' }, 400)
      if (!NAME_RE.test(name)) {
        return json({ error: 'Use 2 to 40 characters for the name: letters, numbers, spaces and . _ - ’ only.' }, 400)
      }
      const temp = makePassword()
      const { data: created, error: cErr } = await admin.auth.admin.createUser({
        email, password: temp, email_confirm: true, user_metadata: { display_name: name },
      })
      if (cErr || !created?.user) {
        const code = (cErr as { code?: string } | null)?.code
        if (code === 'email_exists' || /already.*(registered|exists)/i.test(cErr?.message ?? '')) {
          return json({ error: 'That email already has an account. Find them under Members and use Make admin.' }, 409)
        }
        console.error('createUser failed:', cErr?.message)
        return json({ error: 'Couldn’t create the account.' }, 500)
      }
      return await finish(created.user.id, email, name, temp, 'admin_invited')
    }

    if (action === 'resend' || action === 'cancel') {
      const id = String(body.user_id ?? '')
      if (!UUID_RE.test(id)) return json({ error: 'Unknown account.' }, 400)
      const { data: inv } = await admin.from('admin_invites').select('user_id').eq('user_id', id).maybeSingle()
      if (!inv) return json({ error: 'That person doesn’t have a pending invite.' }, 404)

      if (action === 'cancel') {
        const { error } = await admin.rpc('cancel_invite', { p_user: id, p_actor: me.id })
        if (error) { console.error('cancel_invite failed:', error.message); return json({ error: 'Couldn’t cancel the invite.' }, 500) }
        return json({ ok: true })
      }

      const { data: target, error: tErr } = await admin.auth.admin.getUserById(id)
      const { data: prof } = await admin.from('profiles').select('display_name').eq('id', id).single()
      if (tErr || !target?.user?.email) return json({ error: 'Couldn’t find that account.' }, 404)
      const temp = makePassword()
      // A new password replaces the old one, and 'none' lifts any login lock from an expired invite
      const { error: uErr } = await admin.auth.admin.updateUserById(id, { password: temp, ban_duration: 'none' })
      if (uErr) { console.error('updateUser failed:', uErr.message); return json({ error: 'Couldn’t reset the temporary password.' }, 500) }
      return await finish(id, target.user.email, prof?.display_name ?? 'there', temp, 'admin_invite_resent')
    }

    return json({ error: 'Unknown action.' }, 400)
  } catch (e) {
    console.error('invite-admin error:', (e as Error).message)
    return json({ error: 'Something went wrong. Please try again.' }, 500)
  }
})
