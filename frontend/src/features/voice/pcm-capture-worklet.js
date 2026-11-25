/** Resamples mono microphone frames to little-endian 16 kHz PCM using area averaging. */
class PcmCapture extends AudioWorkletProcessor {
  remaining = sampleRate / 16000;
  sum = 0;
  output = new Int16Array(320);
  index = 0;

  process(inputs) {
    for (const value of inputs[0]?.[0] ?? []) {
      let width = 1;
      while (width > 1e-8) {
        const used = Math.min(width, this.remaining);
        this.sum += value * used;
        this.remaining -= used;
        width -= used;
        if (this.remaining < 1e-8) {
          const sample = Math.max(-1, Math.min(1, this.sum * 16000 / sampleRate));
          this.output[this.index++] = sample < 0 ? sample * 32768 : sample * 32767;
          this.sum = 0;
          this.remaining = sampleRate / 16000;
        }
        if (this.index === this.output.length) {
          this.port.postMessage(this.output.buffer, [this.output.buffer]);
          this.output = new Int16Array(320);
          this.index = 0;
        }
      }
    }
    return true;
  }
}
registerProcessor('ayu-pcm-capture', PcmCapture);
