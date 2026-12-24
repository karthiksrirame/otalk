declare module 'node-turn' {
  interface TurnOptions {
    listeningIps?: string[]
    listeningPort?: number
    relayIps?: string[]
    minPort?: number
    maxPort?: number
    authMech?: 'none' | 'short-term' | 'long-term'
    credentials?: Record<string, string>
    realm?: string
    debugLevel?: string
    log?: (message: string) => void
    externalIps?: string | Record<string, string>
    maxAllocateLifetime?: number
    defaultAllocatetLifetime?: number
  }

  class Turn {
    constructor(options?: TurnOptions)
    start(): void
    stop(): void
  }

  export = Turn
}
