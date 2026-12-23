// 1.6.4 Part 26: a made-up NES program for Emu's tests (never a game): an iNES file, mapper 0, 16 KB of 6502 code and 8 KB
// of empty pictures, the battery flag on. At its start it copies the battery memory's first byte ($6000) to the second ($6001)
// and writes 'R' ($52) to the first, so a second start shows what the first one saved; it starts a tone on the APU's first
// pulse channel (about 440 Hz); then, at every vertical blank, it sets the palette's background colour: red ($16), or green
// ($2A) while player 1's A is held. GPL-2.0-or-later.
// 1.6.4 Part 28 item 4a: nesRom(player) watches another player's A: player 2's at $4017, players 3 and 4 as the Four Score gives
// them (the ninth bit read from $4016 and $4017; with no Four Score a standard pad reads 1 there, so it stays green).
//   const nesRom = require('./nesrom.js'); nesRom() -> a Buffer of 24,592 bytes
const CODE = [
  0x78, 0xD8, 0xA2, 0x40, 0x8E, 0x17, 0x40, 0xA2, 0xFF, 0x9A,   // C000 SEI CLD; LDX #$40 STX $4017 (no frame IRQ); LDX #$FF TXS
  0x2C, 0x02, 0x20, 0x10, 0xFB, 0x2C, 0x02, 0x20, 0x10, 0xFB,   // C00A two vertical blanks (BIT $2002 BPL)
  0xA9, 0x01, 0x8D, 0x15, 0x40,                                 // C014 LDA #1 STA $4015: pulse 1 on
  0xA9, 0xBF, 0x8D, 0x00, 0x40,                                 // C019 duty 50 %, held, volume 15
  0xA9, 0xFD, 0x8D, 0x02, 0x40, 0xA9, 0x08, 0x8D, 0x03, 0x40,   // C01E period $0FD (about 440 Hz), a length loaded
  0xAD, 0x00, 0x60, 0x8D, 0x01, 0x60, 0xA9, 0x52, 0x8D, 0x00, 0x60, // C028 $6001 = $6000; $6000 = 'R'
  0xA9, 0x01, 0x8D, 0x16, 0x40, 0xA9, 0x00, 0x8D, 0x16, 0x40,   // C033 loop: strobe the controllers
  0xAD, 0x16, 0x40, 0x29, 0x01, 0xF0, 0x04,                     // C03D A held? (the first bit read)
  0xA2, 0x2A, 0xD0, 0x02, 0xA2, 0x16,                           // C044 X = green ($2A) : red ($16)
  0x2C, 0x02, 0x20, 0x10, 0xFB,                                 // C04A wait for the vertical blank
  0xA9, 0x00, 0x8D, 0x01, 0x20,                                 // C04F rendering off
  0xA9, 0x3F, 0x8D, 0x06, 0x20, 0xA9, 0x00, 0x8D, 0x06, 0x20, 0x8E, 0x07, 0x20, // C054 $3F00 = X
  0xA9, 0x00, 0x8D, 0x06, 0x20, 0x8D, 0x06, 0x20,               // C061 the address back to 0
  0xA9, 0x0A, 0x8D, 0x01, 0x20,                                 // C069 the background on, its left edge too
  0x4C, 0x33, 0xC0];                                            // C06E JMP loop
module.exports = (player) => {
  const p = player || 1, port = p % 2 ? 0x16 : 0x17;   // C03D: (LDY #8: LDA $40xx DEY BNE: eight bits passed over) LDA $40xx
  let code = CODE; if (p != 1) code = CODE.slice(0, 0x3D).concat(p > 2 ? [0xA0, 0x08, 0xAD, port, 0x40, 0x88, 0xD0, 0xFA] : [], [0xAD, port, 0x40], CODE.slice(0x40));
  const h = Buffer.from([0x4E, 0x45, 0x53, 0x1A, 1, 1, 0x02, 0, 0, 0, 0, 0, 0, 0, 0, 0]);   // "NES^Z", 16 KB code, 8 KB pictures, battery
  const prg = Buffer.alloc(16384, 0xEA); Buffer.from(code).copy(prg, 0);
  for (const v of [0x3FFA, 0x3FFC, 0x3FFE]) prg.writeUInt16LE(0xC000, v);   // NMI, reset and IRQ all at $C000 (NMI and IRQ never asked for)
  return Buffer.concat([h, prg, Buffer.alloc(8192)]) };
