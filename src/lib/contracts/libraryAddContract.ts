/**
 * The Contract library's **Add Contract**, its saves and its delete confirm: the rules and the words (the NDA road's
 * walk of 2026-11-29, findings 518, 519, 521 and 527). Pure: no React, no supabase.
 *
 *   - 518: the packet pick opened on the first packet in the list, so a paper landed in a packet nobody picked.
 *   - 519: a paper is kept in a packet, and Add Contract could not make one. The office had to cancel, make the
 *     packet on the Packets tab and start again.
 *   - 521: a save said nothing, and after a new paper's save its form stayed on the screen.
 *   - 527: the delete's confirm did not say what happens to the copies people hold, signed ones among them.
 */

/** The pick's value for a packet that does not exist yet: Save makes it first. Never a packet's id, which is a uuid. */
export const NEW_PACKET = 'new-packet'

export const ADD_CONTRACT_WORDS = {
  /** The pick's first line while nothing is picked. */
  pickPacket: 'Pick a packet…',
  /** The pick's last line. */
  newPacket: 'New packet…',
  /** The box that shows once **New packet…** is picked. */
  newPacketName: 'New packet’s name',
  newPacketHint: 'Save makes this packet, then keeps the paper in it.',
} as const

/**
 * What the packet pick opens on (finding 518). With one packet there is no other to mean, so it is picked. With more,
 * nothing is: the office says which.
 */
export function startingPacket(packets: ReadonlyArray<{ id: string }>): string {
  return packets.length === 1 ? packets[0]!.id : ''
}

const sameName = (a: string, b: string): boolean => a.trim().toLowerCase() === b.trim().toLowerCase()

/**
 * Why Add Contract's Save cannot go, in the order the form is read, or null when it can. Each names its box.
 * `packetNames` are the packets there are; `namesInPacket` the papers of the picked packet (none for a new one).
 */
export function addContractRefusal(input: { packet: string; newPacketName: string; documentName: string; packetNames: readonly string[]; namesInPacket: readonly string[] }): string | null {
  if (!input.packet) return 'Pick a packet for this paper.'
  if (input.packet === NEW_PACKET) {
    const name = input.newPacketName.trim()
    if (!name) return 'Enter the new packet’s name.'
    if (input.packetNames.some((n) => sameName(n, name))) return `A packet named ${name} is already here. Pick it from the list.`
  }
  if (!input.documentName.trim()) return 'Enter a document name.'
  if (input.packet !== NEW_PACKET && input.namesInPacket.some((n) => sameName(n, input.documentName))) return 'A document with this name already exists for that packet.'
  return null
}

const named = (documentName: string): string => documentName.trim() || 'The paper'

/** What a save says once it is done (finding 521), so the office is not left to look for the row. */
export function librarySavedWords(act: 'added' | 'saved' | 'deleted', documentName: string, packetName?: string | null): string {
  const name = named(documentName)
  const packet = (packetName ?? '').trim()
  if (act === 'added') return packet ? `${name} is in the library, in ${packet}.` : `${name} is in the library.`
  if (act === 'deleted') return `${name} is deleted from the library.`
  return `${name} is saved.`
}

/** What a packet's save says once it is done (finding 521). */
export function packetSavedWords(packetName: string): string {
  return `${packetName.trim() || 'The packet'} is saved.`
}

/**
 * The delete confirm's second line (finding 527): what happens to the copies people hold. A copy is a row of its own
 * and stays, a signed one too. `copies` is how many people hold one, when the window knows.
 */
export function libraryDeleteStaysWords(copies: number | null | undefined): string {
  if (copies == null) return 'Copies people already hold stay, signed ones too. Only the library’s entry goes.'
  if (copies <= 0) return 'Nobody holds a copy of this paper.'
  const who = copies === 1 ? '1 person holds a copy of this paper.' : `${copies} people hold a copy of this paper.`
  return `${who} ${copies === 1 ? 'That copy stays' : 'Those copies stay'}, signed or not. Only the library’s entry goes.`
}
