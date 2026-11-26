/*
 * Collects microphone samples in the browser without playing them back. The shared recorder
 * uses those samples to build a WAV upload for either assistant.
 */

/** Passes microphone sample batches to the recorder running on the main browser thread. */

class SpeechPcm extends AudioWorkletProcessor {
  process(inputs) {
    const input = inputs[0]?.[0]
    if (input?.length) this.port.postMessage(input)
    return true
  }
}
registerProcessor('speech-pcm', SpeechPcm)
