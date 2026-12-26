/* Rudolf OS 1.6.5: the microphone's sound for a Library game (desktop/gamemic165.js), on the page's sound thread: one channel, handed to
   the desktop in pieces of 20 ms (960 at 48,000 a second). It keeps nothing and plays nothing. GPL-2.0-or-later. */
class GameMic extends AudioWorkletProcessor {
	constructor() { super(); this.b = new Float32Array(960); this.k = 0 }
	process(inputs) {
		const c = inputs[0]; if (!c || !c.length) return true;
		for (let i = 0; i < c[0].length; i++) {
			let v = 0; for (const x of c) v += x[i]; this.b[this.k++] = v / c.length;
			if (this.k == 960) { this.port.postMessage(this.b, [this.b.buffer]); this.b = new Float32Array(960); this.k = 0 }
		}
		return true;
	}
}
registerProcessor('game-mic', GameMic);
