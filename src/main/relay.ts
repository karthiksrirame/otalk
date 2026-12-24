import { createHash, randomUUID } from 'node:crypto'
import { createServer, type IncomingMessage, type Server } from 'node:http'
import { networkInterfaces } from 'node:os'
import type { Duplex } from 'node:stream'
import { turnStatus } from './turn'
import type {
  CallSignal,
  CallSignalKind,
  ChatMessage,
  ChatMessageKind,
  Media,
  RelayMember,
  RelayStatus,
  ShareCard
} from '../shared/types'

/**
 * Otalk "clubhouse relay": a tiny dependency-free WebSocket server that lives
 * in the Electron main process. It handles invite-key handshake, presence,
 * clubhouse + 1:1 chat history and WebRTC signaling. Hosting on a LAN or a
 * port-forwarded PC keeps everything self-hosted and free; the same client
 * can point at a small VPS running this relay instead.
 */

const WS_GUID = '258EAFA5-E914-47DA-95CA-C5AB0DC85B11'
const MAX_FRAME = 512 * 1024
const MAX_HISTORY = 500

interface RelayClient {
  id: string
  name: string
  socket: Duplex
  buffer: Buffer
  authed: boolean
  fragments: Buffer[] | null
  fragmentOpcode: number
}

let server: Server | null = null
let activePort: number | null = null
let lastError: string | undefined
const clients = new Map<string, RelayClient>()
const history: ChatMessage[] = []

function inviteKey(): string {
  return (process.env.OTALK_RELAY_KEY || 'OTALK-2026').trim() || 'OTALK-2026'
}

function localAddresses(port: number): string[] {
  const urls = new Set<string>([`ws://localhost:${port}`])
  try {
    for (const list of Object.values(networkInterfaces())) {
      for (const net of list ?? []) {
        if (net.family === 'IPv4' && !net.internal) urls.add(`ws://${net.address}:${port}`)
      }
    }
  } catch {
    // networkInterfaces can fail in restricted environments; localhost still works.
  }
  return [...urls]
}

export function relayStatus(): RelayStatus {
  return {
    running: Boolean(server && activePort),
    port: activePort,
    addresses: activePort ? localAddresses(activePort) : [],
    inviteKey: inviteKey(),
    clients: clients.size,
    ...(lastError ? { error: lastError } : {})
  }
}

export function memberList(): RelayMember[] {
  return Array.from(clients.values())
    .filter((client) => client.authed)
    .map((client) => ({ id: client.id, name: client.name }))
    .sort((a, b) => a.name.localeCompare(b.name))
}

function encodeFrame(opcode: number, payload: Buffer): Buffer {
  const length = payload.length
  let header: Buffer
  if (length < 126) {
    header = Buffer.from([0x80 | opcode, length])
  } else if (length <= 0xffff) {
    header = Buffer.alloc(4)
    header[0] = 0x80 | opcode
    header[1] = 126
    header.writeUInt16BE(length, 2)
  } else {
    header = Buffer.alloc(10)
    header[0] = 0x80 | opcode
    header[1] = 127
    header.writeBigUInt64BE(BigInt(length), 2)
  }
  return Buffer.concat([header, payload])
}

function sendRaw(client: RelayClient, opcode: number, payload: Buffer): void {
  try {
    if (!client.socket.destroyed) client.socket.write(encodeFrame(opcode, payload))
  } catch {
    // Socket closed mid-write; the close handler cleans up.
  }
}

function sendJson(client: RelayClient, value: unknown): void {
  try {
    sendRaw(client, 0x1, Buffer.from(JSON.stringify(value), 'utf8'))
  } catch {
    // Ignore serialization edge cases; never crash the relay.
  }
}

function broadcast(value: unknown, exceptId?: string): void {
  for (const client of clients.values()) {
    if (!client.authed || client.id === exceptId) continue
    sendJson(client, value)
  }
}

function broadcastPresence(): void {
  broadcast({ type: 'presence', members: memberList() })
}

function closeClient(client: RelayClient): void {
  try {
    sendRaw(client, 0x8, Buffer.alloc(0))
  } catch {
    // ignore
  }
  try {
    client.socket.end()
  } catch {
    // ignore
  }
  try {
    client.socket.destroy()
  } catch {
    // ignore
  }
}

function handleDisconnect(client: RelayClient): void {
  const wasAuthed = client.authed
  client.authed = false
  if (wasAuthed && clients.get(client.id) === client) {
    clients.delete(client.id)
    broadcastPresence()
  }
}

function cleanName(value: unknown): string {
  if (typeof value !== 'string') return ''
  return value.replace(/[\u0000-\u001f\u007f]/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 40)
}

function cleanCard(raw: unknown): ShareCard | null {
  if (!raw || typeof raw !== 'object') return null
  const card = raw as Partial<ShareCard>
  if (card.kind !== 'media' && card.kind !== 'episode' && card.kind !== 'review') return null
  const media = card.media as Partial<Media> | undefined
  if (!media || typeof media.id !== 'number' || (media.type !== 'ANIME' && media.type !== 'MANGA')) return null
  if (!media.title || typeof media.title !== 'object') return null
  const clean: ShareCard = {
    kind: card.kind,
    media: media as Media,
    episode: typeof card.episode === 'number' && Number.isFinite(card.episode) ? Math.max(1, Math.floor(card.episode)) : null,
    score:
      typeof card.score === 'number' && Number.isFinite(card.score)
        ? Math.min(10, Math.max(0, Math.round(card.score * 10) / 10))
        : null,
    note: typeof card.note === 'string' ? card.note.trim().slice(0, 600) : null
  }
  if (JSON.stringify(clean).length > 30_000) return null
  return clean
}

function cleanMessage(raw: unknown, from: RelayMember, to: string | null): ChatMessage | null {
  if (!raw || typeof raw !== 'object') return null
  const msg = raw as Record<string, unknown>
  const allowed: ChatMessageKind[] = ['text', 'media', 'episode', 'review']
  let kind: ChatMessageKind = allowed.includes(msg.kind as ChatMessageKind) ? (msg.kind as ChatMessageKind) : 'text'
  const text = typeof msg.text === 'string' ? msg.text.trim().slice(0, 2000) : ''
  const card = cleanCard(msg.card)
  if (card) kind = card.kind
  if (!text && !card) return null
  return { id: randomUUID(), from, to, kind, text, card, at: Date.now() }
}

function cleanCall(raw: unknown): CallSignal | null {
  if (!raw || typeof raw !== 'object') return null
  const call = raw as Partial<CallSignal>
  const kinds: CallSignalKind[] = ['offer', 'answer', 'ice', 'decline', 'end']
  if (typeof call.callId !== 'string' || !call.callId || call.callId.length > 80 || !kinds.includes(call.kind as CallSignalKind)) {
    return null
  }
  const kind = call.kind as CallSignalKind
  const clean: CallSignal = { callId: call.callId, kind }
  if (kind === 'offer' || kind === 'answer') {
    if (!call.sdp || typeof call.sdp.sdp !== 'string' || call.sdp.sdp.length > 60_000) return null
    clean.sdp = { type: kind, sdp: call.sdp.sdp }
  }
  if (kind === 'ice') {
    if (!call.candidate || typeof call.candidate.candidate !== 'string' || call.candidate.candidate.length > 2000) return null
    clean.candidate = {
      candidate: call.candidate.candidate,
      sdpMid: typeof call.candidate.sdpMid === 'string' ? call.candidate.sdpMid : null,
      sdpMLineIndex: typeof call.candidate.sdpMLineIndex === 'number' ? call.candidate.sdpMLineIndex : null,
      usernameFragment: typeof call.candidate.usernameFragment === 'string' ? call.candidate.usernameFragment : null
    }
  }
  return clean
}

function handleHello(client: RelayClient, msg: Record<string, unknown>): void {
  const name = cleanName(msg.name)
  if (typeof msg.key !== 'string' || msg.key.trim() !== inviteKey()) {
    sendJson(client, { type: 'error', message: 'That invite key is not right for this clubhouse.' })
    closeClient(client)
    return
  }
  if (!name) {
    sendJson(client, { type: 'error', message: 'Pick a display name before joining.' })
    closeClient(client)
    return
  }
  const requested = typeof msg.id === 'string' && /^[A-Za-z0-9_-]{8,64}$/.test(msg.id) ? msg.id : randomUUID()
  // If a previous socket is still registered for this identity, swap it out.
  const prior = clients.get(requested)
  if (prior && prior !== client) {
    prior.authed = false
    closeClient(prior)
  }
  client.id = requested
  client.name = name
  client.authed = true
  clients.set(requested, client)

  const you: RelayMember = { id: requested, name }
  sendJson(client, {
    type: 'welcome',
    you,
    members: memberList(),
    history: history.filter((message) => !message.to || message.to === requested || message.from.id === requested),
    // Carries the host's embedded TURN relay (LAN URIs + preview credentials) to every joiner.
    turn: turnStatus()
  })
  broadcastPresence()
}

function handleChat(client: RelayClient, msg: Record<string, unknown>, direct: boolean): void {
  const from: RelayMember = { id: client.id, name: client.name }
  let to: string | null = null
  if (direct) {
    if (typeof msg.to !== 'string' || !clients.has(msg.to)) {
      sendJson(client, { type: 'error', message: 'That member just went offline.' })
      return
    }
    to = msg.to
  }
  const message = cleanMessage(msg.message, from, to)
  if (!message) return
  history.push(message)
  if (history.length > MAX_HISTORY) history.splice(0, history.length - MAX_HISTORY)
  if (!to) {
    broadcast({ type: 'chat', message })
    return
  }
  const target = clients.get(to)
  if (target) sendJson(target, { type: 'dm', message })
  sendJson(client, { type: 'dm', message })
}

function handleTyping(client: RelayClient, msg: Record<string, unknown>): void {
  const to = typeof msg.to === 'string' ? msg.to : null
  const payload = { type: 'typing', from: { id: client.id, name: client.name }, to }
  if (to) {
    const target = clients.get(to)
    if (target) sendJson(target, payload)
  } else {
    broadcast(payload, client.id)
  }
}

function handleCall(client: RelayClient, msg: Record<string, unknown>): void {
  if (typeof msg.to !== 'string') return
  const call = cleanCall(msg.call)
  if (!call) return
  const target = clients.get(msg.to)
  if (!target) {
    sendJson(client, { type: 'call-failed', to: msg.to, callId: call.callId, reason: 'offline' })
    return
  }
  sendJson(target, { type: 'call', from: { id: client.id, name: client.name }, call })
}

function handleText(client: RelayClient, text: string): void {
  let parsed: unknown
  try {
    parsed = JSON.parse(text)
  } catch {
    return
  }
  if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) return
  const msg = parsed as Record<string, unknown>
  if (!client.authed) {
    if (msg.type === 'hello') handleHello(client, msg)
    return
  }
  switch (msg.type) {
    case 'chat':
      handleChat(client, msg, false)
      break
    case 'dm':
      handleChat(client, msg, true)
      break
    case 'typing':
      handleTyping(client, msg)
      break
    case 'call':
      handleCall(client, msg)
      break
    default:
      break
  }
}

function consumeFrames(client: RelayClient): void {
  while (true) {
    const buf = client.buffer
    if (buf.length < 2) return
    const first = buf[0]
    const second = buf[1]
    const fin = (first & 0x80) !== 0
    const opcode = first & 0x0f
    const masked = (second & 0x80) !== 0
    if (!masked) throw new Error('Unmasked client frame')
    let length = second & 0x7f
    let offset = 2
    if (length === 126) {
      if (buf.length < 4) return
      length = buf.readUInt16BE(2)
      offset = 4
    } else if (length === 127) {
      if (buf.length < 10) return
      const big = buf.readBigUInt64BE(2)
      if (big > BigInt(MAX_FRAME)) throw new Error('Frame too large')
      length = Number(big)
      offset = 10
    }
    if (length > MAX_FRAME) throw new Error('Frame too large')
    if (buf.length < offset + 4 + length) return
    const mask = buf.subarray(offset, offset + 4)
    offset += 4
    const payload = Buffer.allocUnsafe(length)
    for (let i = 0; i < length; i += 1) payload[i] = buf[offset + i] ^ mask[i % 4]
    offset += length
    client.buffer = buf.subarray(offset)

    if (opcode === 0x8) {
      closeClient(client)
      return
    }
    if (opcode === 0x9) {
      sendRaw(client, 0xa, payload)
      continue
    }
    if (opcode === 0xa) continue
    if (opcode === 0x1) {
      if (fin) {
        handleText(client, payload.toString('utf8'))
      } else {
        client.fragments = [payload]
        client.fragmentOpcode = 0x1
      }
      continue
    }
    if (opcode === 0x0) {
      if (client.fragmentOpcode !== 0x1 || !client.fragments) throw new Error('Unexpected continuation')
      client.fragments.push(payload)
      const total = client.fragments.reduce((sum, part) => sum + part.length, 0)
      if (total > MAX_FRAME) throw new Error('Message too large')
      if (fin) {
        const complete = Buffer.concat(client.fragments)
        client.fragments = null
        client.fragmentOpcode = 0
        handleText(client, complete.toString('utf8'))
      }
      continue
    }
    throw new Error('Unsupported opcode')
  }
}

function attachSocket(req: IncomingMessage, socket: Duplex): void {
  const key = req.headers['sec-websocket-key']
  if (typeof key !== 'string' || !key) {
    socket.destroy()
    return
  }
  const accept = createHash('sha1')
    .update(key + WS_GUID)
    .digest('base64')
  socket.write(
    'HTTP/1.1 101 Switching Protocols\r\n' +
      'Upgrade: websocket\r\n' +
      'Connection: Upgrade\r\n' +
      `Sec-WebSocket-Accept: ${accept}\r\n\r\n`
  )
  const client: RelayClient = {
    id: '',
    name: '',
    socket,
    buffer: Buffer.alloc(0),
    authed: false,
    fragments: null,
    fragmentOpcode: 0
  }
  socket.on('data', (chunk: Buffer) => {
    try {
      client.buffer = Buffer.concat([client.buffer, chunk])
      if (client.buffer.length > MAX_FRAME * 2) throw new Error('Buffer too large')
      consumeFrames(client)
    } catch {
      closeClient(client)
    }
  })
  socket.on('close', () => handleDisconnect(client))
  socket.on('error', () => handleDisconnect(client))
}

/** Start hosting the relay. One relay per app instance. */
export async function startRelay(requestedPort: unknown = 47800): Promise<RelayStatus> {
  const parsed = Math.trunc(Number(requestedPort))
  const port = Number.isInteger(parsed) && parsed >= 1024 && parsed <= 65535 ? parsed : 47800
  if (server && activePort) return relayStatus()
  lastError = undefined

  const nextServer = createServer((req, res) => {
    res.writeHead(200, { 'Content-Type': 'text/plain; charset=utf-8' })
    res.end(req.method === 'OPTIONS' ? '' : 'Otalk clubhouse relay')
  })
  nextServer.on('upgrade', (req, socket) => attachSocket(req, socket as unknown as Duplex))
  nextServer.on('clientError', (_err, socket) => {
    try {
      socket.destroy()
    } catch {
      // ignore
    }
  })

  try {
    await new Promise<void>((resolve, reject) => {
      const onError = (error: Error): void => reject(error)
      nextServer.once('error', onError)
      nextServer.listen(port, '0.0.0.0', () => {
        nextServer.off('error', onError)
        resolve()
      })
    })
  } catch (error) {
    lastError = error instanceof Error ? error.message : 'Could not open the relay port.'
    try {
      nextServer.close()
    } catch {
      // ignore
    }
    return relayStatus()
  }

  nextServer.on('error', (error) => {
    lastError = error.message
  })
  server = nextServer
  activePort = port
  return relayStatus()
}

/** Stop hosting and disconnect every guest. */
export async function stopRelay(): Promise<RelayStatus> {
  for (const client of Array.from(clients.values())) {
    client.authed = false
    closeClient(client)
  }
  clients.clear()
  history.length = 0
  const old = server
  server = null
  activePort = null
  if (old) {
    await new Promise<void>((resolve) => {
      try {
        old.close(() => resolve())
      } catch {
        resolve()
      }
      // close() waits for keep-alive sockets; force any stragglers shut.
      try {
        old.closeAllConnections?.()
      } catch {
        // ignore
      }
      setTimeout(resolve, 800)
    })
  }
  return relayStatus()
}
