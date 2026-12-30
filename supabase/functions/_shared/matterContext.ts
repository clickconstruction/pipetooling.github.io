import type { Reader } from './devMcpComposites.ts'
export type MatterArgs = Record<string, unknown>
export interface MatterContext {
  userId: string
  reader: Reader
  invoke: (verb: string, input: MatterArgs) => Promise<unknown>
  desk?: (action: string, input: MatterArgs) => Promise<MatterArgs>
  archive: (action: string, input: MatterArgs) => Promise<MatterArgs>
}
export type MatterHandler = (name: string, args: MatterArgs, ctx: MatterContext) => Promise<unknown>
