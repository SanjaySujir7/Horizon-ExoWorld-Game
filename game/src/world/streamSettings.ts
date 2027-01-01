export const renderDistances = [64, 96, 128, 160, 192, 224, 256, 320, 384] as const
export const defaultRenderDistance = 160
const verticalReachBlocks = 64

export function chunkDistances(blocks: number, chunkSize: number) {
    const horizontal = Math.ceil(blocks / chunkSize)
    const vertical = Math.ceil(verticalReachBlocks / chunkSize)
    return {
        chunkAddDistance: [horizontal, vertical],
        chunkRemoveDistance: [horizontal + 1, vertical + 1],
    }
}
