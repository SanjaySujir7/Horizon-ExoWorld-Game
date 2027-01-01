import WorldgenWorker from './worldgen.worker?worker'
import type { GeneratorVersion } from './generatorVersion'
import type { ChunkRequest, WorldgenResponse } from './worldgen.worker'

type Job = { request: ChunkRequest; done: (result: WorldgenResponse) => void }

// Limit both message overhead and the number of chunk installations in one task.
const MAX_BATCH = 8

export class WorldgenPool {
    private readonly idle: Worker[] = []
    private readonly queue: Job[] = []

    constructor(count: number, private readonly seed: number, private readonly version: GeneratorVersion) {
        for (let i = 0; i < count; i++) this.idle.push(new WorldgenWorker())
    }

    generate(x: number, y: number, z: number, size: number, done: Job['done']): void {
        this.queue.push({ request: { x, y, z, size }, done })
        const worker = this.idle.pop()
        if (worker) this.dispatch(worker)
    }

    private dispatch(worker: Worker): void {
        const jobs = this.queue.splice(0, MAX_BATCH)
        worker.onmessage = (event: MessageEvent<WorldgenResponse[]>) => {
            for (let i = 0; i < jobs.length; i++) jobs[i].done(event.data[i])
            if (this.queue.length) this.dispatch(worker)
            else {
                worker.onmessage = null
                this.idle.push(worker)
            }
        }
        worker.postMessage({ chunks: jobs.map(job => job.request), seed: this.seed, version: this.version })
    }
}
