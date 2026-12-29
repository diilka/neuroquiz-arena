import type { MediaEffect, SfxName } from "../types/game";

class SoundEngine {
  private ctx: AudioContext | null = null;
  private muted = false;
  private volume = 0.7;

  private ensureContext(): AudioContext | null {
    if (typeof window === "undefined") return null;
    if (!this.ctx) {
      const AudioCtx =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext?: typeof AudioContext })
          .webkitAudioContext;
      if (!AudioCtx) return null;
      this.ctx = new AudioCtx();
    }
    if (this.ctx.state === "suspended") {
      void this.ctx.resume();
    }
    return this.ctx;
  }

  public getContext(): AudioContext | null {
    return this.ensureContext();
  }

  public setMuted(muted: boolean): void {
    this.muted = muted;
  }

  public isMuted(): boolean {
    return this.muted;
  }

  public setVolume(volume: number): void {
    this.volume = Math.max(0, Math.min(1, volume));
  }

  public getVolume(): number {
    return this.volume;
  }

  private playTone(
    freq: number,
    startOffset: number,
    duration: number,
    type: OscillatorType = "sine",
    gainLevel = 0.2,
    endFreq?: number,
  ): void {
    if (this.muted || this.volume <= 0.001) return;
    const ctx = this.ensureContext();
    if (!ctx) return;

    const now = ctx.currentTime + startOffset;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();

    osc.type = type;
    osc.frequency.setValueAtTime(freq, now);
    if (endFreq !== undefined) {
      osc.frequency.exponentialRampToValueAtTime(
        Math.max(20, endFreq),
        now + duration,
      );
    }

    const peak = Math.max(0.0001, gainLevel * this.volume);
    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.exponentialRampToValueAtTime(peak, now + 0.015);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + duration);

    osc.connect(gain);
    gain.connect(ctx.destination);

    osc.start(now);
    osc.stop(now + duration + 0.03);
  }

  public playSfx(name: SfxName): void {
    if (this.muted || this.volume <= 0.001) return;

    switch (name) {
      case "round_start": {
        const notes = [261.63, 329.63, 392.0, 493.88, 523.25];
        notes.forEach((f, idx) => {
          this.playTone(f, idx * 0.08, 0.42, "triangle", 0.16);
          this.playTone(f * 0.5, idx * 0.08, 0.45, "sine", 0.12);
        });
        break;
      }

      case "cell_open": {
        this.playTone(659.25, 0, 0.18, "sine", 0.18);
        this.playTone(987.77, 0.06, 0.28, "triangle", 0.14);
        break;
      }

      case "cat_in_bag": {
        const notes = [392.0, 466.16, 554.37, 783.99];
        notes.forEach((f, idx) => {
          this.playTone(f, idx * 0.075, 0.22, "triangle", 0.15);
        });
        break;
      }

      case "auction": {
        const chord = [293.66, 349.23, 440.0, 523.25];
        chord.forEach((f, idx) => {
          this.playTone(f, idx * 0.05, 0.36, "sawtooth", 0.07);
          this.playTone(f, idx * 0.05, 0.36, "sine", 0.12);
        });
        break;
      }

      case "no_risk": {
        const chord = [349.23, 440.0, 523.25, 659.25];
        chord.forEach((f, idx) => {
          this.playTone(f, idx * 0.055, 0.32, "sine", 0.14);
        });
        break;
      }

      case "for_all": {
        this.playTone(261.63, 0, 0.35, "triangle", 0.15);
        this.playTone(392.0, 0.04, 0.35, "triangle", 0.15);
        this.playTone(523.25, 0.08, 0.4, "sine", 0.16);
        this.playTone(659.25, 0.12, 0.45, "sine", 0.14);
        break;
      }

      case "secret_bonus": {
        const sparkle = [392.0, 493.88, 587.33, 739.99, 880.0];
        sparkle.forEach((f, idx) => {
          this.playTone(f, idx * 0.06, 0.28, "sine", 0.15);
        });
        break;
      }

      case "buzz_ready": {
        this.playTone(880.0, 0, 0.16, "sine", 0.18);
        this.playTone(1318.51, 0.02, 0.2, "sine", 0.1);
        break;
      }

      case "buzz_win": {
        this.playTone(329.63, 0, 0.14, "square", 0.1);
        this.playTone(659.25, 0, 0.22, "triangle", 0.18);
        this.playTone(987.77, 0.04, 0.24, "sine", 0.16);
        break;
      }

      case "falsestart": {
        this.playTone(196.0, 0, 0.16, "sawtooth", 0.12, 130.81);
        this.playTone(146.83, 0.12, 0.22, "sawtooth", 0.12, 98.0);
        break;
      }

      case "correct": {
        const triad = [523.25, 659.25, 783.99, 1046.5];
        triad.forEach((f, idx) => {
          this.playTone(f, idx * 0.065, 0.28, "triangle", 0.16);
        });
        break;
      }

      case "wrong": {
        this.playTone(311.13, 0, 0.18, "triangle", 0.16, 261.63);
        this.playTone(233.08, 0.14, 0.28, "sine", 0.16, 174.61);
        break;
      }

      case "tick": {
        this.playTone(1200, 0, 0.045, "triangle", 0.1);
        break;
      }

      case "final_reveal": {
        const swell = [130.81, 196.0, 311.13, 392.0, 523.25];
        swell.forEach((f, idx) => {
          this.playTone(f, idx * 0.04, 0.65, "triangle", 0.13);
        });
        break;
      }

      case "victory": {
        const fanfare = [
          { f: 261.63, t: 0, d: 0.2 },
          { f: 329.63, t: 0.1, d: 0.2 },
          { f: 392.0, t: 0.2, d: 0.2 },
          { f: 523.25, t: 0.3, d: 0.35 },
          { f: 659.25, t: 0.45, d: 0.35 },
          { f: 783.99, t: 0.6, d: 0.45 },
          { f: 1046.5, t: 0.75, d: 0.7 },
        ];
        fanfare.forEach((n) => {
          this.playTone(n.f, n.t, n.d, "triangle", 0.17);
          this.playTone(n.f * 0.5, n.t, n.d, "sine", 0.1);
        });
        break;
      }
    }
  }
}

export const soundEngine = new SoundEngine();

export interface TrackPlayOptions {
  mediaUrl: string;
  effect: MediaEffect;
  clipDurationSec: number;
  unmuteOriginal: boolean;
  onEnded?: () => void;
}

export class SigameTrackProcessor {
  private bufferCache = new Map<string, AudioBuffer>();
  private sourceNode: AudioBufferSourceNode | null = null;
  private gainNode: GainNode | null = null;
  private analyserNode: AnalyserNode | null = null;
  private freqData: Uint8Array<ArrayBuffer> = new Uint8Array(64);
  private startedAtCtxTime = 0;
  private expectedDurationSec = 0;
  private playing = false;
  private loadSeq = 0;
  private muted = false;
  private volume = 0.85;

  public setMuted(muted: boolean): void {
    this.muted = muted;
    this.syncGain();
  }

  public setVolume(volume: number): void {
    this.volume = Math.max(0, Math.min(1, volume));
    this.syncGain();
  }

  private syncGain(): void {
    const ctx = soundEngine.getContext();
    if (!ctx || !this.gainNode) return;
    this.gainNode.gain.setValueAtTime(
      this.muted ? 0 : this.volume,
      ctx.currentTime,
    );
  }

  private async getDecodedBuffer(
    url: string,
    ctx: AudioContext,
  ): Promise<AudioBuffer> {
    const cached = this.bufferCache.get(url);
    if (cached) return cached;

    const res = await fetch(url);
    if (!res.ok) {
      throw new Error(`Не удалось загрузить аудио (${res.status})`);
    }
    const arrayBuffer = await res.arrayBuffer();
    const decoded = await ctx.decodeAudioData(arrayBuffer);
    this.bufferCache.set(url, decoded);
    return decoded;
  }

  private findBestChorusSlice(
    buffer: AudioBuffer,
    sliceSec: number,
  ): { startSec: number; endSec: number } {
    const duration = buffer.duration;
    if (duration <= sliceSec + 2) {
      return { startSec: 0, endSec: duration };
    }

    const sampleRate = buffer.sampleRate;
    const channelData = buffer.getChannelData(0);
    const stepSec = 0.5;
    const stepSamples = Math.max(1, Math.floor(stepSec * sampleRate));

    const startBound = Math.min(4.0, duration * 0.18);
    const endBound = Math.max(sliceSec, duration - 1.5);
    const maxStart = Math.max(startBound, endBound - sliceSec);

    const startBlock = Math.floor(startBound / stepSec);
    const maxStartBlock = Math.floor(maxStart / stepSec);
    const windowBlocks = Math.max(1, Math.round(sliceSec / stepSec));
    const totalBlocks = Math.ceil(channelData.length / stepSamples);

    const blockEnergies = new Float64Array(totalBlocks);
    for (let b = startBlock; b < totalBlocks; b += 1) {
      const from = b * stepSamples;
      const to = Math.min(channelData.length, from + stepSamples);
      let sumSq = 0;
      for (let i = from; i < to; i += 1) {
        const s = channelData[i];
        sumSq += s * s;
      }
      blockEnergies[b] = sumSq;
    }

    let bestStartSec = startBound;
    let bestRms = -1;

    for (let b = startBlock; b <= maxStartBlock; b += 1) {
      const endBlock = Math.min(totalBlocks, b + windowBlocks);
      let windowSumSq = 0;
      for (let k = b; k < endBlock; k += 1) {
        windowSumSq += blockEnergies[k];
      }
      const sampleCount = Math.max(
        1,
        Math.min(channelData.length, endBlock * stepSamples) - b * stepSamples,
      );
      const rms = windowSumSq / sampleCount;
      if (rms > bestRms) {
        bestRms = rms;
        bestStartSec = b * stepSec;
      }
    }

    const clampedStart = Math.max(0, Math.min(bestStartSec, duration - 1));
    const clampedEnd = Math.min(duration, clampedStart + sliceSec);
    return { startSec: clampedStart, endSec: clampedEnd };
  }

  private createReversedClipBuffer(
    ctx: AudioContext,
    sourceBuffer: AudioBuffer,
    startSec: number,
    endSec: number,
  ): AudioBuffer {
    const sampleRate = sourceBuffer.sampleRate;
    const startSample = Math.max(
      0,
      Math.min(sourceBuffer.length - 1, Math.floor(startSec * sampleRate)),
    );
    const endSample = Math.max(
      startSample + 1,
      Math.min(sourceBuffer.length, Math.floor(endSec * sampleRate)),
    );
    const sliceSamples = endSample - startSample;
    const channels = sourceBuffer.numberOfChannels;
    const reversed = ctx.createBuffer(channels, sliceSamples, sampleRate);

    for (let ch = 0; ch < channels; ch += 1) {
      const srcSlice = sourceBuffer
        .getChannelData(ch)
        .slice(startSample, endSample);
      srcSlice.reverse();
      reversed.copyToChannel(srcSlice, ch);
    }

    return reversed;
  }

  public async loadAndPlay(options: TrackPlayOptions): Promise<void> {
    const seq = ++this.loadSeq;
    this.stopInternal(false);

    const ctx = soundEngine.getContext();
    if (!ctx) {
      throw new Error("Web Audio API не поддерживается в этом браузере");
    }
    if (ctx.state === "suspended") {
      await ctx.resume();
    }

    const rawBuffer = await this.getDecodedBuffer(options.mediaUrl, ctx);
    if (seq !== this.loadSeq) return;

    const { effect, clipDurationSec, unmuteOriginal, onEnded } = options;

    const baseClipSec = Math.max(2, clipDurationSec || 10);
    const chorus = this.findBestChorusSlice(rawBuffer, baseClipSec);

    let bufferToPlay = rawBuffer;
    let playbackRate = 1.0;
    let bufferOffset = chorus.startSec;
    let bufferDuration = Math.max(1, chorus.endSec - chorus.startSec);

    if (unmuteOriginal) {
      playbackRate = 1.0;
      bufferOffset = chorus.startSec;
      bufferDuration = Math.max(
        1,
        Math.min(rawBuffer.duration, chorus.startSec + 16) - chorus.startSec,
      );
    } else if (effect === "audio_reversed") {
      bufferToPlay = this.createReversedClipBuffer(
        ctx,
        rawBuffer,
        chorus.startSec,
        chorus.endSec,
      );
      bufferOffset = 0;
      bufferDuration = bufferToPlay.duration;
    } else if (effect === "audio_fast") {
      playbackRate = 1.5;
    } else if (effect === "audio_slow") {
      playbackRate = 0.68;
    }

    const maxPlaySec = bufferDuration / playbackRate;

    const source = ctx.createBufferSource();
    source.buffer = bufferToPlay;
    source.playbackRate.value = playbackRate;

    const gain = ctx.createGain();
    gain.gain.value = this.muted ? 0 : this.volume;

    const analyser = ctx.createAnalyser();
    analyser.fftSize = 128;
    analyser.smoothingTimeConstant = 0.76;

    source.connect(gain);
    gain.connect(analyser);
    analyser.connect(ctx.destination);

    this.freqData = new Uint8Array(new ArrayBuffer(analyser.frequencyBinCount));
    this.sourceNode = source;
    this.gainNode = gain;
    this.analyserNode = analyser;
    this.startedAtCtxTime = ctx.currentTime;
    this.expectedDurationSec = maxPlaySec;
    this.playing = true;

    source.onended = () => {
      if (this.sourceNode === source) {
        this.playing = false;
        this.sourceNode = null;
        onEnded?.();
      }
    };

    source.start(0, bufferOffset, bufferDuration);
  }

  private stopInternal(bumpSeq: boolean): void {
    if (bumpSeq) {
      this.loadSeq += 1;
    }
    if (this.sourceNode) {
      try {
        this.sourceNode.onended = null;
        this.sourceNode.stop();
      } catch {
        // Ignore if already stopped
      }
      this.sourceNode.disconnect();
      this.sourceNode = null;
    }
    if (this.gainNode) {
      this.gainNode.disconnect();
      this.gainNode = null;
    }
    if (this.analyserNode) {
      this.analyserNode.disconnect();
      this.analyserNode = null;
    }
    this.playing = false;
  }

  public stop(): void {
    this.stopInternal(true);
  }

  public getFrequencyData(): Uint8Array {
    if (!this.analyserNode || !this.playing) {
      this.freqData.fill(0);
      return this.freqData;
    }
    this.analyserNode.getByteFrequencyData(this.freqData);
    return this.freqData;
  }

  public getProgress(): {
    current: number;
    duration: number;
    isPlaying: boolean;
  } {
    const ctx = soundEngine.getContext();
    if (!ctx || !this.playing) {
      return {
        current: 0,
        duration: this.expectedDurationSec,
        isPlaying: false,
      };
    }
    const elapsed = Math.max(0, ctx.currentTime - this.startedAtCtxTime);
    return {
      current: Math.min(elapsed, this.expectedDurationSec),
      duration: this.expectedDurationSec,
      isPlaying: this.playing,
    };
  }
}
