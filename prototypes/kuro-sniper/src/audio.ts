import { assetUrl } from "./asset-url";

// Sound design is layered: synthesized game cues, canonical QuRa clucks and
// an original Sound-generated music bed. These are not recordings of firearms.
export const WEAPON_SOUNDS: Record<
  string,
  {
    crack: number;
    body: number;
    tail: number;
    cutoff: number;
    bolt: number;
    casing: number;
  }
> = {
  airgun: {
    crack: 0.028,
    body: 240,
    tail: 0.1,
    cutoff: 1200,
    bolt: 0.26,
    casing: 0,
  },
  classic: {
    crack: 0.095,
    body: 118,
    tail: 0.72,
    cutoff: 6200,
    bolt: 0.46,
    casing: 2400,
  },
  sport: {
    crack: 0.065,
    body: 170,
    tail: 0.38,
    cutoff: 3800,
    bolt: 0.34,
    casing: 3100,
  },
  sniper: {
    crack: 0.12,
    body: 91,
    tail: 0.9,
    cutoff: 7200,
    bolt: 0.52,
    casing: 2100,
  },
  precision: {
    crack: 0.14,
    body: 76,
    tail: 1.08,
    cutoff: 8200,
    bolt: 0.48,
    casing: 1850,
  },
  final: {
    crack: 0.17,
    body: 59,
    tail: 1.35,
    cutoff: 9600,
    bolt: 0.55,
    casing: 1550,
  },
  paintball: {
    crack: 0.045,
    body: 170,
    tail: 0.13,
    cutoff: 1800,
    bolt: 0.18,
    casing: 0,
  },
};
type Stem = { source: AudioBufferSourceNode; gain: GainNode };
const clamp = (v: number, a = 0, b = 1) => Math.min(b, Math.max(a, v));

export class AudioDirector {
  ctx: AudioContext | null = null;
  master: GainNode | null = null;
  output: GainNode | null = null;
  musicBus: GainNode | null = null;
  ambienceBus: GainNode | null = null;
  enabled = true;
  volume = 0.38;
  musicEnabled = true;
  musicVolume = 0.3;
  ambienceVolume = 0.55;
  lastBeat = -1;
  lastChirp = 0;
  lastRustle = 0;
  lastZoom = -1;
  running = false;
  weaponKey = "";
  weaponClips: Record<string, Record<string, string>> = {};
  samples: Record<string, AudioBuffer> = {};
  active = new Set<AudioScheduledSourceNode>();
  generation = 0;
  loaded = false;
  musicStem: Stem | null = null;
  gravityStem: Stem | null = null;
  bedStem: Stem | null = null;
  ambientStem: Stem | null = null;
  environment = "booth";
  bulletCam = false;
  windSpeed = 1;
  loadFailures: string[] = [];
  private ambientBuffer: AudioBuffer | null = null;
  private musicReady = false;

  start() {
    if (!this.ctx) {
      this.ctx = new AudioContext();
      this.output = this.ctx.createGain();
      this.master = this.ctx.createGain();
      this.musicBus = this.ctx.createGain();
      this.ambienceBus = this.ctx.createGain();
      const limiter = this.ctx.createDynamicsCompressor();
      limiter.threshold.value = -12;
      limiter.knee.value = 9;
      limiter.ratio.value = 8;
      limiter.attack.value = 0.003;
      limiter.release.value = 0.15;
      this.master.connect(this.output);
      this.musicBus.connect(this.output);
      this.ambienceBus.connect(this.output);
      this.output.connect(limiter);
      limiter.connect(this.ctx.destination);
      this.output.gain.value = this.enabled ? this.volume : 0;
      this.musicBus.gain.value = this.musicEnabled ? this.musicVolume : 0;
      this.ambienceBus.gain.value = this.ambienceVolume;
      this.makeAmbientBuffer();
    }
    void this.ctx.resume();
    this.running = true;
    if (!this.loaded) {
      this.loaded = true;
      for (const name of ["hen-cluck", "glamour-jazz", "gravity-field"])
        void this.loadSample(name, `/assets/audio/${name}.wav`);
      void this.loadSample(
        "qura-groove",
        "/assets/audio/qura-field-theme.mp3",
      ).then((ok) => {
        this.musicReady = ok;
        if (ok) {
          this.samples["qura-groove"] = this.loopSeam(
            this.samples["qura-groove"],
          );
          if (this.running) this.ensureBeds();
        }
      });
      void fetch(assetUrl("/assets/audio/weapons/manifest.json"))
        .then((r) => {
          if (!r.ok) throw Error("manifest");
          return r.json();
        })
        .then(async (data) => {
          for (const [key, clips] of Object.entries(data.weapons ?? {})) {
            this.weaponClips[key] = clips as Record<string, string>;
            for (const [event, file] of Object.entries(
              clips as Record<string, string>,
            ))
              await this.loadSample(
                "weapon:" + key + ":" + event,
                "/assets/audio/weapons/" + file,
              );
          }
        })
        .catch(() => this.loadFailures.push("weapon-manifest"));
    }
    this.ensureBeds();
  }
  private async loadSample(name: string, path: string) {
    try {
      const response = await fetch(assetUrl(path));
      if (!response.ok) throw Error(String(response.status));
      const bytes = await response.arrayBuffer();
      this.samples[name] = await this.ctx!.decodeAudioData(bytes);
      return true;
    } catch {
      this.loadFailures.push(name);
      return false;
    }
  }
  private loopSeam(input: AudioBuffer) {
    // Overlap only a copy of the decoded bed; preserve the generated original.
    if (!this.ctx) return input;
    const overlap = Math.min(
        Math.floor(input.sampleRate * 0.35),
        Math.floor(input.length / 8),
      ),
      length = input.length - overlap;
    const result = this.ctx.createBuffer(
      input.numberOfChannels,
      length,
      input.sampleRate,
    );
    for (let c = 0; c < input.numberOfChannels; c++) {
      const original = input.getChannelData(c),
        out = result.getChannelData(c);
      out.set(original.subarray(0, length));
      for (let i = 0; i < overlap; i++) {
        const t = i / (overlap - 1);
        out[i] =
          original[length + i] * Math.cos((t * Math.PI) / 2) +
          original[i] * Math.sin((t * Math.PI) / 2);
      }
    }
    return result;
  }
  set(enabled: boolean, volume = this.volume) {
    this.enabled = enabled;
    this.volume = clamp(volume);
    if (this.output && this.ctx)
      this.output.gain.setTargetAtTime(
        enabled ? this.volume : 0,
        this.ctx.currentTime,
        0.025,
      );
    if (!enabled) this.stop();
  }
  setMusicVolume(volume: number) {
    this.musicVolume = clamp(volume);
    this.updateMusicBus();
  }
  setMusicEnabled(enabled: boolean) {
    this.musicEnabled = enabled;
    this.updateMusicBus();
  }
  setEnvironment(id: string) {
    if (this.environment === id) return;
    this.environment = id;
    this.lastChirp = 0;
    this.lastRustle = 0;
    if (this.ambientStem) {
      this.fadeStem(this.ambientStem);
      this.ambientStem = null;
    }
    if (this.running) this.ensureBeds();
  }
  setWind(speed: number) {
    this.windSpeed = clamp(Math.abs(speed), 0, 15);
  }
  setBulletCam(active: boolean) {
    if (this.bulletCam === active) return;
    this.bulletCam = active;
    this.updateMusicBus();
  }
  private updateMusicBus() {
    if (this.musicBus && this.ctx)
      this.musicBus.gain.setTargetAtTime(
        this.musicEnabled ? this.musicVolume * (this.bulletCam ? 0.42 : 1) : 0,
        this.ctx.currentTime,
        0.12,
      );
  }
  stop() {
    this.generation++;
    this.running = false;
    this.lastBeat = -1;
    this.bulletCam = false;
    this.musicStem = null;
    this.gravityStem = null;
    this.bedStem = null;
    this.ambientStem = null;
    for (const node of this.active) {
      try {
        node.stop();
      } catch {}
    }
    this.active.clear();
    this.updateMusicBus();
  }
  track(node: AudioScheduledSourceNode, cleanup: () => void) {
    this.active.add(node);
    node.onended = () => {
      this.active.delete(node);
      node.disconnect();
      cleanup();
    };
  }
  tone(
    freq: number,
    duration: number,
    level: number,
    type: OscillatorType = "sine",
    end?: number,
    delay = 0,
  ) {
    if (!this.ctx || !this.master || !this.enabled) return;
    const now = this.ctx.currentTime + delay,
      o = this.ctx.createOscillator(),
      gain = this.ctx.createGain();
    o.type = type;
    o.frequency.setValueAtTime(freq, now);
    if (end)
      o.frequency.exponentialRampToValueAtTime(
        Math.max(10, end),
        now + duration,
      );
    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.linearRampToValueAtTime(
      level,
      now + Math.min(0.006, duration * 0.15),
    );
    gain.gain.exponentialRampToValueAtTime(0.0001, now + duration);
    o.connect(gain);
    gain.connect(this.master);
    o.start(now);
    o.stop(now + duration + 0.01);
    this.track(o, () => gain.disconnect());
  }
  noise(
    duration: number,
    level: number,
    cutoff = 900,
    delay = 0,
    type: BiquadFilterType = "lowpass",
    pan = 0,
  ) {
    if (!this.ctx || !this.master || !this.enabled) return;
    const count = Math.ceil(this.ctx.sampleRate * duration),
      buffer = this.ctx.createBuffer(1, count, this.ctx.sampleRate),
      data = buffer.getChannelData(0);
    let brown = 0;
    for (let i = 0; i < count; i++) {
      const white = Math.random() * 2 - 1;
      brown = (brown + 0.035 * white) / 1.035;
      data[i] =
        (type === "lowpass" ? 0.65 * white + brown * 4 : white) *
        Math.exp((-i / count) * 5);
    }
    const source = this.ctx.createBufferSource(),
      gain = this.ctx.createGain(),
      filter = this.ctx.createBiquadFilter(),
      panner = this.ctx.createStereoPanner();
    source.buffer = buffer;
    filter.type = type;
    filter.frequency.value = cutoff;
    filter.Q.value = 0.7;
    gain.gain.value = level;
    panner.pan.value = clamp(pan, -1, 1);
    source.connect(filter);
    filter.connect(gain);
    gain.connect(panner);
    panner.connect(this.master);
    source.start(this.ctx.currentTime + delay);
    this.track(source, () => {
      filter.disconnect();
      gain.disconnect();
      panner.disconnect();
    });
  }
  sample(name: string, level: number, rate = 1, delay = 0, pan = 0) {
    if (!this.ctx || !this.master || !this.enabled || !this.samples[name])
      return false;
    const source = this.ctx.createBufferSource(),
      gain = this.ctx.createGain(),
      panner = this.ctx.createStereoPanner();
    source.buffer = this.samples[name];
    source.playbackRate.value = rate;
    gain.gain.value = level;
    panner.pan.value = clamp(pan, -1, 1);
    source.connect(gain);
    gain.connect(panner);
    panner.connect(this.master);
    source.start(this.ctx.currentTime + delay);
    this.track(source, () => {
      gain.disconnect();
      panner.disconnect();
    });
    return true;
  }
  stem(
    name: string,
    level: number,
    bus: GainNode | null = this.master,
  ): Stem | null {
    if (!this.ctx || !bus || !this.enabled || !this.samples[name]) return null;
    const source = this.ctx.createBufferSource(),
      gain = this.ctx.createGain();
    source.buffer = this.samples[name];
    source.loop = true;
    gain.gain.setValueAtTime(0.0001, this.ctx.currentTime);
    gain.gain.linearRampToValueAtTime(level, this.ctx.currentTime + 0.25);
    source.connect(gain);
    gain.connect(bus);
    source.start();
    this.track(source, () => gain.disconnect());
    return { source, gain };
  }
  fadeStem(stem: Stem | null) {
    if (!stem || !this.ctx) return;
    stem.gain.gain.cancelScheduledValues(this.ctx.currentTime);
    stem.gain.gain.setTargetAtTime(0.0001, this.ctx.currentTime, 0.08);
    try {
      stem.source.stop(this.ctx.currentTime + 0.4);
    } catch {}
  }
  private makeAmbientBuffer() {
    if (!this.ctx) return;
    const length = this.ctx.sampleRate * 6,
      buffer = this.ctx.createBuffer(2, length, this.ctx.sampleRate);
    for (let c = 0; c < 2; c++) {
      const data = buffer.getChannelData(c);
      let previous = 0;
      for (let i = 0; i < length; i++) {
        previous = 0.985 * previous + (Math.random() * 2 - 1) * 0.025;
        const wave = 0.75 + 0.2 * Math.sin((i / length) * Math.PI * 4 + c);
        data[i] = previous * wave;
      }
      const seam = 1024;
      for (let i = 0; i < seam; i++) {
        const t = i / seam;
        data[i] = data[length - seam + i] * (1 - t) + data[i] * t;
      }
    }
    this.ambientBuffer = buffer;
  }
  private get indoors() {
    return this.environment === "booth" || this.environment === "gallery";
  }
  private get forest() {
    return /forest|paintball|duel/.test(this.environment);
  }
  private ensureBeds() {
    if (!this.ctx || !this.enabled || !this.running) return;
    if (this.musicReady && !this.bedStem)
      this.bedStem = this.stem("qura-groove", 0.55, this.musicBus);
    if (!this.ambientStem && this.ambientBuffer && this.ambienceBus) {
      const source = this.ctx.createBufferSource(),
        gain = this.ctx.createGain();
      source.buffer = this.ambientBuffer;
      source.loop = true;
      source.playbackRate.value = this.indoors ? 0.55 : this.forest ? 0.82 : 1;
      gain.gain.value = this.indoors ? 0.1 : 0.3;
      source.connect(gain);
      gain.connect(this.ambienceBus);
      source.start();
      this.track(source, () => gain.disconnect());
      this.ambientStem = { source, gain };
    }
  }
  abilityMusic(_time: number, sensory: string, gravity: boolean, ads: boolean) {
    // Existing original assets retain each hen's sonic identity. Never synthesize
    // a replacement song if a generated music asset cannot be loaded.
    if (!this.ctx) return;
    if (sensory === "glamour") {
      if (!this.musicStem)
        this.musicStem = this.stem(
          "glamour-jazz",
          ads ? 0.4 : 0.52,
          this.musicBus,
        );
      this.musicStem?.gain.gain.setTargetAtTime(
        ads ? 0.4 : 0.52,
        this.ctx.currentTime,
        0.15,
      );
    } else if (this.musicStem) {
      this.fadeStem(this.musicStem);
      this.musicStem = null;
    }
    if (gravity) {
      if (!this.gravityStem) this.gravityStem = this.stem("gravity-field", 0.4);
    } else if (this.gravityStem) {
      this.fadeStem(this.gravityStem);
      this.gravityStem = null;
    }
    this.bedStem?.gain.gain.setTargetAtTime(
      sensory === "glamour" ? 0.15 : this.forest ? 0.36 : 0.55,
      this.ctx.currentTime,
      0.25,
    );
  }
  weapon(family: string) {
    if (family === "paintball") {
      this.play("paint-shot");
      return;
    }
    const p = WEAPON_SOUNDS[family] || WEAPON_SOUNDS.airgun;
    if (!this.sample("weapon:" + this.weaponKey + ":fire", 0.75)) {
      this.noise(p.crack, 0.56, p.cutoff);
      this.tone(p.body, p.tail * 0.55, 0.21, "triangle", p.body * 0.38);
      this.noise(p.tail, 0.14, 650, 0.025);
      this.tone(
        family === "airgun" ? 1350 : 2900,
        0.022,
        0.05,
        "triangle",
        400,
      );
      // A soft environmental reflection keeps enclosed and open locations distinct.
      if (!this.indoors && family !== "airgun")
        this.noise(p.tail * 0.65, 0.045, 950, 0.16, "bandpass", -0.35);
    }
    const unlock = p.bolt;
    if (
      !this.sample("weapon:" + this.weaponKey + ":boltOpen", 0.65, 1, unlock)
    ) {
      this.noise(0.045, 0.12, 3400, unlock, "bandpass", 0.25);
      this.tone(760, 0.025, 0.055, "square", 330, unlock + 0.025);
      this.noise(0.1, 0.07, 1700, unlock + 0.05, "highpass", 0.25);
    }
    // Three progressively quieter impacts, with a bright shell ring over the floor thud.
    if (
      p.casing &&
      !this.sample(
        "weapon:" + this.weaponKey + ":casing",
        0.6,
        1,
        unlock + 0.24,
      )
    ) {
      [0, 0.072, 0.126].forEach((delay, i) => {
        const amp = [0.075, 0.032, 0.012][i];
        this.tone(
          p.casing * (1 + i * 0.17),
          0.09,
          amp,
          "sine",
          undefined,
          unlock + 0.24 + delay,
        );
        this.noise(
          0.027,
          amp * 0.7,
          this.indoors ? 2100 : 1200,
          unlock + 0.24 + delay,
          "bandpass",
          0.55,
        );
      });
    }
    if (
      !this.sample(
        "weapon:" + this.weaponKey + ":boltClose",
        0.6,
        1,
        unlock + 0.34,
      )
    ) {
      this.noise(0.055, 0.105, 1400, unlock + 0.34);
      this.tone(220, 0.035, 0.045, "triangle", 100, unlock + 0.37);
      this.noise(0.015, 0.06, 4400, unlock + 0.4, "highpass");
    }
  }
  play(name: string, family = "airgun") {
    if (name === "fire") this.weapon(family);
    if (name === "hit") {
      this.tone(1640, 0.45, 0.16, "sine", 1460);
      this.tone(2780, 0.2, 0.035);
      this.noise(0.065, 0.11, 850, 0.09);
      this.tone(270, 0.075, 0.075, "triangle", 90, 0.16);
      this.noise(0.16, 0.035, 1900, 0.24, "highpass");
      this.sample("hen-cluck", 0.46, 1.04, 0.23);
    }
    if (name === "hen") {
      if (!this.sample("hen-cluck", 0.58, 1.17)) {
        this.tone(420, 0.18, 0.13, "triangle", 240);
        this.tone(560, 0.2, 0.1, "triangle", 320, 0.16);
      }
      this.noise(0.35, 0.07, 1200);
    }
    if (name === "miss") {
      this.tone(230, 0.13, 0.075, "sawtooth", 145);
      this.tone(155, 0.17, 0.055, "triangle", 83, 0.11);
    }
    if (name === "land") {
      this.noise(0.14, 0.08, 650);
      this.tone(85, 0.11, 0.06, "triangle", 40);
      this.noise(0.2, 0.04, 2700, 0.09, "highpass");
      this.sample("hen-cluck", 0.28, 1.02, 0.1);
    }
    if (name === "cluck") {
      const rate =
        (
          {
            ryaba: 1,
            fool: 1.16,
            professor: 0.92,
            fighter: 0.84,
            glamour: 1.12,
          } as Record<string, number>
        )[family] || 1;
      this.sample("hen-cluck", 0.24, rate, 0, (Math.random() - 0.5) * 0.8);
    }
    if (name === "gravity") {
      this.tone(86, 0.85, 0.035, "triangle", 40);
      this.tone(520, 0.65, 0.023, "sine", 90);
      this.noise(0.5, 0.02, 1400, 0.1, "bandpass");
    }
    if (name === "round" || name === "won") {
      [523, 659, 784].forEach((n, i) =>
        this.tone(n, 0.35, 0.075, "sine", undefined, i * 0.09),
      );
    }
    if (name === "water") {
      this.noise(0.65, 0.21, 3800);
      this.noise(0.9, 0.075, 900, 0.08);
    }
    if (name === "wipe") {
      this.noise(0.65, 0.08, 2800);
      this.noise(0.4, 0.055, 1300, 0.55);
    }
    if (name === "breath" || name === "exhale") this.noise(0.6, 0.045, 400);
    if (name === "click") this.tone(480, 0.035, 0.04, "sine", 350);
    if (name === "pop") {
      this.noise(0.045, 0.36, 4800);
      this.tone(320, 0.065, 0.07, "sine", 70);
      this.noise(0.24, 0.025, 3000, 0.045, "highpass", 0.2);
    }
    if (name === "zoom") {
      const now = this.ctx?.currentTime ?? 0;
      if (now - this.lastZoom < 0.065) return;
      this.lastZoom = now;
      this.noise(0.045, 0.055, 2200, 0, "bandpass");
      this.tone(930, 0.025, 0.018, "triangle", 760);
      this.noise(0.065, 0.018, 700, 0.015);
    }
    if (name === "reload") {
      this.noise(0.16, 0.08, 1300, 0, "highpass", 0.2);
      this.noise(0.055, 0.13, 2500, 0.22, "bandpass", 0.2);
      this.tone(540, 0.04, 0.055, "triangle", 240, 0.25);
      this.noise(0.06, 0.12, 1600, 0.47);
      this.tone(210, 0.04, 0.045, "triangle", 100, 0.49);
    }
    if (name === "cash" || name === "purchase") {
      this.tone(
        name === "cash" ? 1460 : 980,
        0.11,
        0.06,
        "sine",
        name === "cash" ? 1820 : 1460,
      );
      this.noise(0.025, 0.025, 4200, 0.01, "highpass");
    }
    if (name === "chest") {
      this.noise(0.24, 0.09, 750);
      this.tone(110, 0.11, 0.075, "triangle", 70, 0.04);
      this.noise(0.05, 0.07, 2600, 0.22);
      this.tone(1840, 0.38, 0.07, "sine", 1520, 0.27);
    }
    if (name === "cover") {
      this.noise(0.34, 0.08, 1200, 0, "bandpass", -0.25);
      this.noise(0.1, 0.045, 450, 0.12);
    }
    if (name === "paint-shot") {
      this.noise(0.035, 0.22, 1900);
      this.tone(160, 0.065, 0.1, "triangle", 60);
      this.noise(0.06, 0.035, 3500, 0.045, "highpass");
    }
    if (name === "paint-hit") {
      this.noise(0.13, 0.21, 1050);
      this.noise(0.27, 0.075, 2600, 0.02, "bandpass");
      this.tone(110, 0.12, 0.08, "sine", 44);
    }
    if (name === "bullet-flight") {
      this.noise(1.0, 0.1, 2100, 0, "bandpass", -0.2);
      this.noise(0.45, 0.065, 550, 0.06);
      this.tone(120, 0.55, 0.035, "sine", 55);
    }
    if (name === "flight-end" || name === "cinematic-impact") {
      this.noise(0.18, 0.045, 1800, 0, "bandpass");
    }
    if (name === "countershot") {
      this.noise(0.06, 0.19, 2200);
      this.tone(180, 0.13, 0.1, "triangle", 75);
      this.noise(0.22, 0.1, 950, 0.09);
    }
    if (name === "glint") {
      this.tone(2100, 0.07, 0.018, "sine", 2700);
    }
    if (name === "rustle") {
      this.noise(0.35, 0.035, 2700, 0, "highpass", (Math.random() - 0.5) * 1.5);
    }
  }
  tick(
    time: number,
    pulse: number,
    ads: boolean,
    sensory = "none",
    gravity = false,
  ) {
    if (!this.ctx || !this.enabled) return;
    this.running = true;
    this.ensureBeds();
    this.abilityMusic(time, sensory, gravity, ads);
    const beat = Math.floor((time * pulse) / 60);
    if (beat !== this.lastBeat) {
      this.lastBeat = beat;
      if (ads && !this.bulletCam) {
        this.tone(58, 0.11, 0.038);
        this.tone(51, 0.12, 0.023, "sine", undefined, 0.14);
      }
    }
    if (this.ambientStem) {
      const gust =
        0.7 + 0.18 * Math.sin(time * 0.41) + 0.12 * Math.sin(time * 0.19 + 2);
      const level =
        (this.indoors ? 0.09 : 0.21 + this.windSpeed * 0.016) * gust;
      this.ambientStem.gain.gain.setTargetAtTime(
        level,
        this.ctx.currentTime,
        0.5,
      );
    }
    if (time < this.lastChirp) this.lastChirp = time;
    if (time < this.lastRustle) this.lastRustle = time;
    if (time - this.lastChirp > (this.forest ? 11 : this.indoors ? 17 : 14)) {
      this.lastChirp = time;
      if (this.indoors) {
        this.noise(0.25, 0.023, 360);
        this.tone(115, 0.16, 0.012, "triangle", 92, 0.035);
      } else {
        this.tone(1980, 0.07, 0.01, "sine", 2460);
        this.tone(2350, 0.09, 0.007, "sine", 1790, 0.16);
      }
    }
    if (time - this.lastRustle > (this.forest ? 5.3 : 8.7)) {
      this.lastRustle = time;
      this.noise(
        this.indoors ? 0.18 : 0.48,
        this.indoors ? 0.018 : 0.032,
        this.indoors ? 800 : 2700,
        0,
        this.indoors ? "bandpass" : "highpass",
        Math.sin(time) * 0.7,
      );
    }
  }
}
