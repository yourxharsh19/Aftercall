/**
 * AudioWorkletProcessor that continuously resamples 1 or 2 independent audio
 * inputs from AudioContext `sampleRate` to 16 kHz PCM16 (`linear16`), preserving
 * per-channel anti-aliasing filter state, per-channel tail buffers, and shared
 * fractional resampling phase across render quanta with zero cross-channel leakage.
 *
 * - Single-channel mode (`targetChannels: 1`): downmixes `inputs[0]` to mono.
 * - Dual-channel mode (`targetChannels: 2`): downmixes `inputs[0]` -> Channel 0 (You)
 *   and `inputs[1]` -> Channel 1 (Others), interleaving `[ch0, ch1]`.
 */
class Pcm16Processor extends AudioWorkletProcessor {
  constructor(options) {
    super();

    const processorOptions = options?.processorOptions ?? {};
    this.targetSampleRate = processorOptions.targetSampleRate ?? 16000;
    this.targetChannels = processorOptions.targetChannels ?? 1;
    this.chunkSamples = processorOptions.chunkSamples ?? 1600;

    if (
      this.targetSampleRate !== 16000 ||
      (this.targetChannels !== 1 && this.targetChannels !== 2) ||
      !Number.isFinite(sampleRate) ||
      sampleRate <= 0
    ) {
      this.invalidConfig = true;
      this.port.postMessage({
        type: "error",
        message: "Invalid AudioWorklet PCM16 configuration.",
      });
      return;
    }

    this.invalidConfig = false;
    this.ratio = sampleRate / this.targetSampleRate;
    this.tails = Array.from(
      { length: this.targetChannels },
      () => new Float32Array(0),
    );
    this.phase = 0;

    // Independent single-pole IIR anti-aliasing low-pass (~7 kHz) per channel.
    const cutoffHz = 7000;
    const dt = 1 / sampleRate;
    const rc = 1 / (2 * Math.PI * cutoffHz);
    this.lowpassAlpha = dt / (rc + dt);
    this.lowpassStates = new Float64Array(this.targetChannels);

    this.outputBuffer = new Int16Array(
      this.chunkSamples * this.targetChannels,
    );
    this.outputFrameOffset = 0;
    this.stopped = false;

    this.port.onmessage = (event) => {
      if (event.data?.type === "flush") {
        this.stopped = true;
        this.flushPartialChunk();
        this.port.postMessage({ type: "flushed" });
      }
    };
  }

  floatToInt16(sample) {
    const clamped = Math.max(-1, Math.min(1, sample));
    return clamped < 0
      ? Math.round(clamped * 32768)
      : Math.round(clamped * 32767);
  }

  emitChunk(frameCount) {
    const sampleCount = frameCount;
    const totalShorts = frameCount * this.targetChannels;
    const chunk = this.outputBuffer.slice(0, totalShorts);
    const buffer = chunk.buffer;
    this.port.postMessage(
      {
        type: "audio",
        buffer,
        sampleRate: this.targetSampleRate,
        channels: this.targetChannels,
        sampleCount,
      },
      [buffer],
    );
  }

  flushPartialChunk() {
    if (this.outputFrameOffset > 0) {
      this.emitChunk(this.outputFrameOffset);
      this.outputFrameOffset = 0;
    }
  }

  extractMonoFiltered(input, channelIndex, frameCount) {
    const mono = new Float32Array(frameCount);

    if (input && input.length > 0 && input[0] && input[0].length > 0) {
      const sourceChannels = input.length;
      if (sourceChannels === 1) {
        mono.set(input[0]);
      } else {
        for (let i = 0; i < frameCount; i++) {
          let sum = 0;
          for (let c = 0; c < sourceChannels; c++) {
            sum += input[c]?.[i] ?? 0;
          }
          mono[i] = sum / sourceChannels;
        }
      }
    }

    if (this.ratio > 1.05) {
      const alpha = this.lowpassAlpha;
      let state = this.lowpassStates[channelIndex];
      for (let i = 0; i < frameCount; i++) {
        state = state + alpha * (mono[i] - state);
        mono[i] = state;
      }
      this.lowpassStates[channelIndex] = state;
    }

    return mono;
  }

  pushFrame(frameSamples) {
    const baseIndex = this.outputFrameOffset * this.targetChannels;
    for (let ch = 0; ch < this.targetChannels; ch++) {
      this.outputBuffer[baseIndex + ch] = this.floatToInt16(frameSamples[ch]);
    }
    this.outputFrameOffset++;
    if (this.outputFrameOffset >= this.chunkSamples) {
      this.emitChunk(this.chunkSamples);
      this.outputFrameOffset = 0;
    }
  }

  process(inputs) {
    if (this.invalidConfig || this.stopped) {
      return false;
    }

    let frameCount = 0;
    for (let ch = 0; ch < this.targetChannels; ch++) {
      const len = inputs[ch]?.[0]?.length ?? 0;
      if (len > frameCount) {
        frameCount = len;
      }
    }
    if (frameCount === 0) {
      return true;
    }

    const monoChannels = new Array(this.targetChannels);
    for (let ch = 0; ch < this.targetChannels; ch++) {
      monoChannels[ch] = this.extractMonoFiltered(inputs[ch], ch, frameCount);
    }

    if (this.ratio === 1) {
      const frameSamples = new Float32Array(this.targetChannels);
      for (let i = 0; i < frameCount; i++) {
        for (let ch = 0; ch < this.targetChannels; ch++) {
          frameSamples[ch] = monoChannels[ch][i];
        }
        this.pushFrame(frameSamples);
      }
      return true;
    }

    const tailLength = this.tails[0].length;
    const combinedLength = tailLength + frameCount;
    const combinedChannels = new Array(this.targetChannels);
    for (let ch = 0; ch < this.targetChannels; ch++) {
      const combined = new Float32Array(combinedLength);
      combined.set(this.tails[ch], 0);
      combined.set(monoChannels[ch], tailLength);
      combinedChannels[ch] = combined;
    }

    const frameSamples = new Float32Array(this.targetChannels);
    while (this.phase + 1 < combinedLength) {
      const idx = Math.floor(this.phase);
      const frac = this.phase - idx;
      for (let ch = 0; ch < this.targetChannels; ch++) {
        const buf = combinedChannels[ch];
        const s0 = buf[idx];
        const s1 = buf[idx + 1];
        frameSamples[ch] = s0 + (s1 - s0) * frac;
      }
      this.pushFrame(frameSamples);
      this.phase += this.ratio;
    }

    const keepFrom = Math.min(Math.floor(this.phase), combinedLength);
    for (let ch = 0; ch < this.targetChannels; ch++) {
      this.tails[ch] =
        keepFrom < combinedLength
          ? combinedChannels[ch].slice(keepFrom)
          : new Float32Array(0);
    }
    this.phase -= keepFrom;

    return true;
  }
}

registerProcessor("pcm16-processor", Pcm16Processor);
