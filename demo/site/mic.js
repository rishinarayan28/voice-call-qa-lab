// Runs on the audio thread and hands microphone sound to the page in small pieces.
registerProcessor("mic", class extends AudioWorkletProcessor {
  constructor() { super(); this.buf = new Float32Array(1600); this.n = 0; }
  process([input]) { const x = input[0]; if (x) for (const v of x) { this.buf[this.n++] = v; if (this.n === 1600) { this.port.postMessage(this.buf.slice()); this.n = 0; } } return true; }
});
