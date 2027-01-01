export const CURRENT_GENERATOR = 4
export type GeneratorVersion = 1 | 2 | 3 | typeof CURRENT_GENERATOR
export const SUPPORTED_GENERATORS: readonly GeneratorVersion[] = [1, 2, 3, CURRENT_GENERATOR]
