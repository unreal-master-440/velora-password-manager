import { createHash } from 'node:crypto'

const fingerprint = (text: string) => createHash('sha256').update(text).digest('hex')
interface Clipboard {
  readText(): Promise<string>
  writeText(s: string): Promise<void>
  clear(): void
}

export class TimedClipboard {
  private timer?: NodeJS.Timeout
  private last?: string
  private queue = Promise.resolve()
  private version = 0
  constructor(
    private clipboard: Clipboard,
    private ttl = 30_000,
  ) {}

  private run(task: () => Promise<void>) {
    const operation = this.queue.then(task)
    this.queue = operation.catch(() => {})
    return operation
  }
  copy(text: string, sensitive: boolean) {
    return this.run(async () => {
      await this.clipboard.writeText(text)
      clearTimeout(this.timer)
      const version = ++this.version
      this.last = sensitive ? fingerprint(text) : undefined
      if (sensitive)
        this.timer = setTimeout(() => {
          void this.clear(version)
        }, this.ttl)
    })
  }
  clear(expected?: number) {
    return this.run(async () => {
      if (expected !== undefined && expected !== this.version) return
      clearTimeout(this.timer)
      if (this.last && this.last === fingerprint(await this.clipboard.readText())) this.clipboard.clear()
      this.last = undefined
    }).catch(() => {
      /* System clipboard unavailable. */
    })
  }
}
