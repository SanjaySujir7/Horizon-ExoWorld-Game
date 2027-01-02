import WorldgenWorker from './worldgen.worker?worker'
import type { GeneratorVersion } from './generatorVersion'
import type { ChunkRequest, WorldgenResponse } from './worldgen.worker'

type Job = {
    request: ChunkRequest
    done: (result: WorldgenResponse) => void
    attempts: number
}

// Limit both message overhead and the number of chunk installations in one task.
const MAX_BATCH = 8
const MAX_ATTEMPTS = 2

export class WorldgenPool {
    private readonly idle: Worker[] = []
    private readonly queue: Job[] = []
    private readonly count: number

    constructor(count: number, private readonly seed: number, private readonly version: GeneratorVersion) {
        this.count = Math.max(1, count)
        for (let i = 0; i < this.count; i++) this.idle.push(this.createWorker())
    }

    private createWorker(): Worker {
        return new WorldgenWorker()
    }

    generate(x: number, y: number, z: number, size: number, done: Job['done']): void {
        this.queue.push({ request: { x, y, z, size }, done, attempts: 0 })
        const worker = this.idle.pop()
        if (worker) this.dispatch(worker)
    }

    private finishJobs(jobs: Job[], results: WorldgenResponse[]): void {
        for (let i = 0; i < jobs.length; i++) {
            const job = jobs[i]
            const result = results[i] ?? { fill: 0, voxels: null }
            try {
                job.done(result)
            } catch (error) {
                console.error('Chunk completion callback failed:', error)
            }
        }
    }

    private recoverWorker(failedWorker: Worker, jobs: Job[], reason: unknown): void {
        console.error('Worldgen worker failed; replacing worker:', reason)
        failedWorker.onmessage = null
        failedWorker.onerror = null
        failedWorker.onmessageerror = null
        try { failedWorker.terminate() } catch { /* Already terminated. */ }

        // Retry transient failures; fall back to empty AIR so chunks never stall forever.
        for (const job of jobs) {
            if (job.attempts < MAX_ATTEMPTS) {
                this.queue.unshift(job)
            } else {
                console.error('Chunk generation failed permanently, filling AIR:', job.request)
                try { job.done({ fill: 0, voxels: null }) } catch (error) {
                    console.error('Fallback chunk callback failed:', error)
                }
            }
        }

        const replacement = this.createWorker()
        if (this.queue.length) this.dispatch(replacement)
        else this.idle.push(replacement)
    }

    private dispatch(worker: Worker): void {
        const jobs = this.queue.splice(0, MAX_BATCH)
        for (const job of jobs) job.attempts++

        worker.onmessage = (event: MessageEvent<WorldgenResponse[]>) => {
            if (!Array.isArray(event.data) || event.data.length !== jobs.length) {
                this.recoverWorker(worker, jobs, 'Invalid worker response batch')
                return
            }
            this.finishJobs(jobs, event.data)
            if (this.queue.length) this.dispatch(worker)
            else {
                worker.onmessage = null
                worker.onerror = null
                worker.onmessageerror = null
                this.idle.push(worker)
            }
        }
        worker.onerror = (event) => {
            this.recoverWorker(worker, jobs, event.message || event)
        }
        worker.onmessageerror = (event) => {
            this.recoverWorker(worker, jobs, event)
        }
        worker.postMessage({ chunks: jobs.map(job => job.request), seed: this.seed, version: this.version })
    }
}
