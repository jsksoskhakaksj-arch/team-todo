import fs from 'node:fs'
import path from 'node:path'
import crypto from 'node:crypto'

/**
 * Phone push alerts (Web Push, VAPID + aes128gcm) with node crypto only.
 * Subscriptions live outside the board data, so keys are never sent to clients.
 */

const VAPID_SUBJECT = process.env.VAPID_SUBJECT || 'mailto:peem_pakapon03@gmail.com'
const str = (v, max = 400) => (typeof v === 'string' ? v.trim().slice(0, max) : '')
const b64url = (v) => Buffer.from(v).toString('base64url')
const hkdfExtract = (salt, ikm) => crypto.createHmac('sha256', salt).update(ikm).digest()
const hkdfExpand = (prk, info, len) =>
  crypto
    .createHmac('sha256', prk)
    .update(Buffer.concat([info, Buffer.from([1])]))
    .digest()
    .subarray(0, len)

export function createPush({ dataDir, pool }) {
  const pushFile = path.join(dataDir, 'push.json')
  /** endpoint -> { endpoint, board, userId, name, sub, addedAt } */
  const subs = new Map()
  let vapid = null

  function saveFile() {
    try {
      fs.writeFileSync(pushFile, JSON.stringify({ subs: Object.fromEntries(subs), vapid }))
    } catch (err) {
      console.error('push file save failed:', err.message)
    }
  }

  async function init() {
    if (pool) {
      try {
        await pool.query(
          `create table if not exists push_subs (
             endpoint text primary key,
             board text not null,
             user_id text,
             name text,
             sub jsonb not null,
             updated_at timestamptz not null default now()
           )`,
        )
        await pool.query(
          `create table if not exists push_config (
             id text primary key,
             data jsonb not null
           )`,
        )
        const r = await pool.query('select endpoint, board, user_id, name, sub from push_subs')
        for (const row of r.rows) {
          if (row.sub && row.sub.keys) {
            subs.set(row.endpoint, {
              endpoint: row.endpoint,
              board: row.board,
              userId: row.user_id || '',
              name: row.name || '',
              sub: row.sub,
            })
          }
        }
      } catch (err) {
        console.error('push store init failed:', err.message)
      }
      return
    }
    try {
      const raw = JSON.parse(fs.readFileSync(pushFile, 'utf8'))
      for (const [endpoint, v] of Object.entries(raw.subs || {})) {
        if (v && v.sub && v.sub.keys) subs.set(endpoint, { ...v, endpoint })
      }
      vapid = raw.vapid || null
    } catch {
      /* first run: no saved push data yet */
    }
  }

  async function saveSub(entry) {
    subs.set(entry.endpoint, entry)
    if (!pool) {
      saveFile()
      return
    }
    try {
      await pool.query(
        `insert into push_subs (endpoint, board, user_id, name, sub, updated_at)
         values ($1, $2, $3, $4, $5::jsonb, now())
         on conflict (endpoint) do update set
           board = excluded.board, user_id = excluded.user_id, name = excluded.name,
           sub = excluded.sub, updated_at = now()`,
        [entry.endpoint, entry.board, entry.userId, entry.name, JSON.stringify(entry.sub)],
      )
    } catch (err) {
      console.error('push save failed:', err.message)
    }
  }

  async function removeSub(endpoint) {
    subs.delete(endpoint)
    if (!pool) {
      saveFile()
      return
    }
    try {
      await pool.query('delete from push_subs where endpoint = $1', [endpoint])
    } catch (err) {
      console.error('push remove failed:', err.message)
    }
  }

  /** VAPID keys: env vars when set, otherwise one saved key pair for this server. */
  async function getVapid() {
    if (process.env.VAPID_PUBLIC_KEY && process.env.VAPID_PRIVATE_KEY) {
      return { publicKey: process.env.VAPID_PUBLIC_KEY, privateKey: process.env.VAPID_PRIVATE_KEY }
    }
    if (vapid) return vapid
    if (pool) {
      try {
        const r = await pool.query("select data from push_config where id = 'vapid'")
        if (r.rows[0]?.data?.publicKey) {
          vapid = r.rows[0].data
          return vapid
        }
      } catch (err) {
        console.error('push key read failed:', err.message)
      }
    }
    const ecdh = crypto.createECDH('prime256v1')
    ecdh.generateKeys()
    vapid = {
      publicKey: ecdh.getPublicKey().toString('base64url'),
      privateKey: ecdh.getPrivateKey().toString('base64url'),
    }
    if (pool) {
      try {
        await pool.query(
          "insert into push_config (id, data) values ('vapid', $1::jsonb) on conflict (id) do update set data = excluded.data",
          [JSON.stringify(vapid)],
        )
      } catch (err) {
        console.error('push key save failed:', err.message)
      }
    } else {
      saveFile()
    }
    return vapid
  }

  function encrypt(sub, payload) {
    const uaPublic = Buffer.from(sub.keys.p256dh, 'base64url')
    const authSecret = Buffer.from(sub.keys.auth, 'base64url')
    const ecdh = crypto.createECDH('prime256v1')
    ecdh.generateKeys()
    const asPublic = ecdh.getPublicKey()
    const shared = ecdh.computeSecret(uaPublic)
    const salt = crypto.randomBytes(16)
    const keyInfo = Buffer.concat([Buffer.from('WebPush: info\0'), uaPublic, asPublic])
    const ikm = hkdfExpand(hkdfExtract(authSecret, shared), keyInfo, 32)
    const prk = hkdfExtract(salt, ikm)
    const cek = hkdfExpand(prk, Buffer.from('Content-Encoding: aes128gcm\0'), 16)
    const nonce = hkdfExpand(prk, Buffer.from('Content-Encoding: nonce\0'), 12)
    const plain = Buffer.concat([Buffer.from(payload, 'utf8'), Buffer.from([2])])
    const cipher = crypto.createCipheriv('aes-128-gcm', cek, nonce)
    const enc = Buffer.concat([cipher.update(plain), cipher.final()])
    const tag = cipher.getAuthTag()
    const header = Buffer.alloc(21)
    salt.copy(header, 0)
    header.writeUInt32BE(4096, 16)
    header.writeUInt8(asPublic.length, 20)
    return Buffer.concat([header, asPublic, enc, tag])
  }

  async function vapidHeaders(endpoint) {
    const { publicKey, privateKey } = await getVapid()
    const aud = new URL(endpoint).origin
    const head = b64url(JSON.stringify({ typ: 'JWT', alg: 'ES256' }))
    const body = b64url(
      JSON.stringify({ aud, exp: Math.floor(Date.now() / 1000) + 12 * 3600, sub: VAPID_SUBJECT }),
    )
    const pub = Buffer.from(publicKey, 'base64url')
    const key = crypto.createPrivateKey({
      key: {
        kty: 'EC',
        crv: 'P-256',
        x: b64url(pub.subarray(1, 33)),
        y: b64url(pub.subarray(33, 65)),
        d: privateKey,
      },
      format: 'jwk',
    })
    const sig = crypto.sign('sha256', Buffer.from(`${head}.${body}`), { key, dsaEncoding: 'ieee-p1363' })
    return { Authorization: `vapid t=${head}.${body}.${b64url(sig)}, k=${publicKey}` }
  }

  async function sendTo(entry, payload) {
    try {
      const body = encrypt(entry.sub, JSON.stringify(payload))
      const headers = {
        ...(await vapidHeaders(entry.endpoint)),
        'Content-Encoding': 'aes128gcm',
        'Content-Type': 'application/octet-stream',
        TTL: '86400',
        Urgency: 'normal',
      }
      const res = await fetch(entry.endpoint, {
        method: 'POST',
        headers,
        body,
        signal: AbortSignal.timeout(8000),
      })
      if (res.status === 404 || res.status === 410) await removeSub(entry.endpoint)
      else if (!res.ok) console.warn('push rejected:', res.status, await res.text().catch(() => ''))
    } catch (err) {
      console.warn('push failed:', err.message)
    }
  }

  async function publicKey() {
    const v = await getVapid()
    return v.publicKey
  }

  async function subscribe(board, body) {
    const data = body && typeof body === 'object' ? body : {}
    const sub = data.subscription
    const endpoint = sub && typeof sub.endpoint === 'string' ? sub.endpoint.slice(0, 900) : ''
    const p256dh = sub && sub.keys && typeof sub.keys.p256dh === 'string' ? sub.keys.p256dh.slice(0, 200) : ''
    const auth = sub && sub.keys && typeof sub.keys.auth === 'string' ? sub.keys.auth.slice(0, 100) : ''
    if (!/^https:\/\//.test(endpoint) || !p256dh || !auth) return false
    await saveSub({
      endpoint,
      board,
      userId: str(data.userId, 40),
      name: str(data.name, 40),
      sub: { endpoint, keys: { p256dh, auth } },
      addedAt: Date.now(),
    })
    return true
  }

  async function unsubscribe(endpoint) {
    if (endpoint) await removeSub(str(endpoint, 900))
  }

  /** Send a phone notification to everyone on the board except the sender. */
  async function notifyActivity(boardId, sender, kind, rawData) {
    const d = rawData && typeof rawData === 'object' ? rawData : {}
    const targets = [...subs.values()].filter(
      (s) => s.board === boardId && (!sender || !sender.id || s.userId !== sender.id),
    )
    if (!targets.length) return
    const author = (sender && sender.name) || 'GUEST'
    let title = ''
    let text = ''
    let hash = 'home'
    if (kind === 'chat.send') {
      const to = str(d.to, 40)
      const files = Array.isArray(d.files) ? d.files : []
      const msg =
        str(d.text, 400) ||
        (d.image
          ? '🖼 Photo'
          : d.audio
            ? '🎤 Voice message'
            : files.length
              ? '📎 ' + (str(files[0] && files[0].name, 80) || 'file')
              : 'New message')
      title = to ? `✉️ ${author}` : `💬 ${author}`
      text = to ? `DM: ${msg}` : msg
      hash = 'chat'
    } else if (kind === 'post.add') {
      const files = Array.isArray(d.files) ? d.files : []
      title = `📝 ${author}`
      text =
        str(d.text, 200) ||
        (d.image ? '🖼 Photo' : files.length ? '📎 ' + (str(files[0] && files[0].name, 80) || 'file') : 'New post')
      hash = 'community'
    } else if (kind === 'hw.add') {
      title = `📌 ${author}`
      const subject = str(d.subject, 40)
      text = (subject ? subject + ' · ' : '') + (str(d.title, 120) || 'New homework')
      hash = 'homework'
    } else {
      return
    }
    // Direct messages go only to the person they are addressed to.
    const to = kind === 'chat.send' ? str(d.to, 40) : ''
    const list = to ? targets.filter((s) => s.name === to) : targets
    const payload = {
      title,
      body: text.slice(0, 180),
      url: `/?b=${encodeURIComponent(boardId)}#${hash}`,
      tag: `${kind}:${Date.now()}`,
      icon: '/icon-192.png',
    }
    await Promise.all(list.map((entry) => sendTo(entry, payload)))
  }

  return { init, publicKey, subscribe, unsubscribe, notifyActivity }
}
