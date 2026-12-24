import { createSocket } from 'node:dgram'
import { networkInterfaces } from 'node:os'
import Turn from 'node-turn'
import type { TurnStatus } from '../shared/types'

/**
 * Embedded TURN relay (STUN/TURN, RFC 5389 + RFC 5766) for 1:1 voice calls.
 * Runs inside the Electron main process alongside the clubhouse relay, so a
 * host on a strict or carrier-grade NAT path can bounce WebRTC media through
 * their own machine. Pure JS (node-turn), no external binary.
 */

const DEFAULT_PORT = 3478
const TURN_REALM = 'otalk.clubhouse'
const USERNAME = process.env.OTALK_TURN_USER?.trim() || 'otalk'
const PASSWORD = process.env.OTALK_TURN_PASS?.trim() || 'otalk-preview-turn'

let server: Turn | null = null
let info: TurnStatus = idleTurn()

function idleTurn(error?: string): TurnStatus {
  return { running: false, port: null, username: USERNAME, password: PASSWORD, urls: [], error }
}

function localIPv4(): string[] {
  const out = new Set<string>()
  const interfaces = networkInterfaces()
  for (const entries of Object.values(interfaces)) {
    for (const entry of entries ?? []) {
      if (entry.family === 'IPv4' && !entry.internal) out.add(entry.address)
    }
  }
  return [...out]
}

function canBindUdp(port: number): Promise<boolean> {
  return new Promise((resolve) => {
    const probe = createSocket('udp4')
    let settled = false
    const finish = (ok: boolean): void => {
      if (settled) return
      settled = true
      try {
        probe.close()
      } catch {
        // already closed
      }
      resolve(ok)
    }
    probe.once('error', () => finish(false))
    probe.once('listening', () => finish(true))
    try {
      probe.bind({ address: '0.0.0.0', port, exclusive: true })
    } catch {
      finish(false)
    }
  })
}

export function turnStatus(): TurnStatus {
  return info
}

export async function startTurn(port?: number): Promise<TurnStatus> {
  if (server) return info
  const envPort = Number(process.env.OTALK_TURN_PORT)
  const wanted =
    typeof port === 'number' && Number.isInteger(port) && port > 0 && port < 65536
      ? port
      : Number.isInteger(envPort) && envPort > 0 && envPort < 65536
        ? envPort
        : DEFAULT_PORT

  const free = await canBindUdp(wanted)
  if (!free) {
    info = idleTurn(`UDP port ${wanted} is already in use on this PC, so the TURN relay did not start.`)
    return info
  }

  try {
    // Chromium ignores loopback TURN servers and rejects relayed candidates answered as 0.0.0.0,
    // so listen and relay on this PC's real IPv4 addresses.
    const hosts = localIPv4()
    if (hosts.length === 0) {
      info = idleTurn('No LAN/Wi-Fi IPv4 address found, so the TURN relay did not start.')
      return info
    }
    const externalIp = process.env.OTALK_TURN_EXTERNAL_IP?.trim()
    const minPort = Number(process.env.OTALK_TURN_MIN_PORT) || 49200
    const maxPort = Number(process.env.OTALK_TURN_MAX_PORT) || 49299
    const instance = new Turn({
      listeningIps: hosts,
      relayIps: hosts,
      listeningPort: wanted,
      minPort,
      maxPort,
      ...(externalIp ? { externalIps: externalIp } : {}),
      authMech: 'long-term',
      credentials: { [USERNAME]: PASSWORD },
      realm: TURN_REALM,
      debugLevel: 'FATAL',
      log: () => undefined
    })
    instance.start()
    server = instance
    info = {
      running: true,
      port: wanted,
      username: USERNAME,
      password: PASSWORD,
      urls: hosts.map((host) => `turn:${host}:${wanted}?transport=udp`)
    }
  } catch (err) {
    server = null
    info = idleTurn(err instanceof Error ? err.message : 'Could not start the TURN relay.')
  }
  return info
}

export function stopTurn(): TurnStatus {
  const current = server
  server = null
  if (current) {
    try {
      current.stop()
    } catch {
      // socket may already be closed
    }
  }
  info = idleTurn()
  return info
}
