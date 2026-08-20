import { appendFile, mkdir } from 'node:fs/promises'
import { dirname, resolve } from 'node:path'
import type { DiagnosticRecordV1 } from '../types.js'

export class JsonlReporter {
  readonly outputPath: string
  private queue: Promise<void> = Promise.resolve()
  private prepared = false

  constructor(
    outputPath: string,
    private readonly onError: (error: unknown) => void,
  ) {
    this.outputPath = resolve(outputPath)
  }

  append(record: DiagnosticRecordV1): void {
    this.queue = this.queue
      .then(async () => {
        if (!this.prepared) {
          await mkdir(dirname(this.outputPath), { recursive: true })
          this.prepared = true
        }
        await appendFile(this.outputPath, `${JSON.stringify(record)}\n`, 'utf8')
      })
      .catch((error: unknown) => {
        this.onError(error)
      })
  }

  async flush(): Promise<void> {
    await this.queue
  }
}
