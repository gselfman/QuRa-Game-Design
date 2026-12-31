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
  physiologyBus: GainNode | null = null;
  enabled = true;
  volume = 0.38;
  musicEnabled = true;
  musicVolume = 0.3;
  ambienceVolume = 0.55;
  physiologyVolume = 0.85;
  aiming = false;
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
  flightStem: Stem | null = null;
  environment = "booth";
  bulletCam = false;
  windSpeed = 1;
  loadFailures: string[] = [];
  levelId = 1;
  levelMode = "targets";
  themeKey = "theme-01";
  physiology = { pulse: 72, holding: false, breath: 100, active: false };
  physiologyEvents = { heartbeats: 0, breaths: 0 };
  henEvents = { complaints: 0, idle: 0 };
  private themeLoads = new Set<string>();
  private lastBreathAt = -10;
  private heldLastFrame = false;
  private breathNodes = new Set<AudioBufferSourceNode>();
  private breathGains = new Map<AudioBufferSourceNode, GainNode>();
  private complaintIndex = 0;
  private lastComplaintAt = -10;
  private pendingComplaint: {code: string; until: number} | null = null;
  private musicGainTarget = -1;
  private ambientBuffer: AudioBuffer | null = null;

  start() {
    if (!this.ctx) {
      this.ctx = new AudioContext();
      this.output = this.ctx.createGain();
      this.master = this.ctx.createGain();
      this.musicBus = this.ctx.createGain();
      this.ambienceBus = this.ctx.createGain();
      this.physiologyBus = this.ctx.createGain();
      const limiter = this.ctx.createDynamicsCompressor();
      limiter.threshold.value = -12;
      limiter.knee.value = 9;
      limiter.ratio.value = 8;
      limiter.attack.value = 0.003;
      limiter.release.value = 0.15;
      this.master.connect(this.output);
      this.musicBus.connect(this.output);
      this.ambienceBus.connect(this.output);
      this.physiologyBus.connect(this.output);
      this.output.connect(limiter);
      limiter.connect(this.ctx.destination);
      this.output.gain.value = this.enabled ? this.volume : 0;
      this.musicBus.gain.value = this.musicEnabled ? this.musicVolume : 0;
      this.ambienceBus.gain.value = this.ambienceVolume;
      this.physiologyBus.gain.value = this.physiologyVolume;
      this.makeAmbientBuffer();
    }
    void this.ctx.resume().catch(() => { /* A later trusted gesture may unlock audio. */ });
    this.running = true;
    if (!this.loaded) {
      this.loaded = true;
      for (const name of ["gravity-field"])
        void this.loadSample(name, `/assets/audio/${name}.wav`);
      for (const name of ["hen-complaint-1", "hen-complaint-2", "hen-complaint-3", "hen-idle"])
        void this.loadSample(name, `/assets/audio/v052/${name}.wav`).then(ok => {
          if (ok && this.pendingComplaint && this.running && this.ctx && this.ctx.currentTime <= this.pendingComplaint.until) {
            const pending = this.pendingComplaint;
            this.pendingComplaint = null;
            this.henDisgruntled(pending.code);
          }
        });
      void this.loadSample("nature", "/assets/audio/v051/nature-forest.mp3")
        .then((ok) => {
          if (!ok) return;
          this.samples.nature = this.loopSeam(this.samples.nature);
          // Swap the quiet procedural wind bed for actual generated nature.
          if (this.ambientStem && !this.indoors) {
            this.fadeStem(this.ambientStem);
            this.ambientStem = null;
          }
          if (this.running) this.ensureBeds();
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
    this.loadLevelTheme();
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
  setPhysiologyVolume(value: number) {
    this.physiologyVolume = Number.isFinite(value) ? clamp(value) : 0.85;
    if (this.ctx && this.physiologyBus) {
      const gain=this.physiologyBus.gain,now=this.ctx.currentTime;
      gain.cancelScheduledValues(now);
      gain.setValueAtTime(gain.value,now);
      gain.linearRampToValueAtTime(this.physiologyVolume,now+0.06);
    }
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
  setLevelTheme(levelId: number, mode = "targets") {
    const id = Math.max(1, Math.min(11, Math.round(levelId)));
    const key = mode === "paintball" || id === 11
      ? "theme-paintball" : `theme-${String(id).padStart(2, "0")}`;
    this.levelId = id;
    this.levelMode = mode;
    if (this.themeKey === key) {
      this.loadLevelTheme();
      return;
    }
    this.themeKey = key;
    this.fadeStem(this.bedStem);
    this.bedStem = null;
    this.loadLevelTheme();
    this.ensureBeds();
  }
  private loadLevelTheme() {
    if (!this.ctx || this.samples[this.themeKey] || this.themeLoads.has(this.themeKey)) return;
    const key = this.themeKey;
    this.themeLoads.add(key);
    void this.loadSample(key, `/assets/audio/v051/${key}.mp3`).then((ok) => {
      this.themeLoads.delete(key);
      if (!ok) return;
      this.samples[key] = this.loopSeam(this.samples[key]);
      // Only the current cue and two recently decoded cues remain resident.
      // Low-memory phones do not decode all eleven stage themes at once.
      const recent = Object.keys(this.samples).filter((n) => n.startsWith("theme-") && n !== this.themeKey);
      while (recent.length > 2) delete this.samples[recent.shift()!];
      if (key === this.themeKey && this.running) this.ensureBeds();
    });
  }
  updatePhysiology(pulse: number, holding: boolean, breath: number, active: boolean) {
    this.physiology = {
      pulse: clamp(pulse, 50, 150), holding,
      breath: clamp(breath, 0, 100), active,
    };
    if ((!active || holding || this.bulletCam) && this.breathNodes.size) this.stopBreaths();
    this.updateMusicBus();
    if (!active || !this.ctx || !this.enabled || !this.running || this.bulletCam) {
      this.heldLastFrame = holding;
      return;
    }
    if (this.heldLastFrame && !holding) this.lastBreathAt = this.ctx.currentTime - 10;
    this.heldLastFrame = holding;
    if (holding) return;
    const effort = clamp((pulse - 64) / 58 + Math.max(0, 35 - breath) / 90);
    const period = 4.7 - effort * 2.45;
    if (this.ctx.currentTime - this.lastBreathAt >= period) {
      this.lastBreathAt = this.ctx.currentTime;
      this.physiologyEvents.breaths++;
      this.breathSound(effort);
    }
  }
  private breathSound(effort: number) {
    if (!this.ctx || !this.master || !this.enabled) return;
    // Soft filtered turbulent air with natural inhale/exhale envelopes. No
    // pitched oscillator: this is respiration, not a rising electronic cue.
    const inhale = 0.9 - effort * 0.28;
    const exhale = 1.35 - effort * 0.35;
    this.airEnvelope(inhale, 0.14 + effort * 0.17, 1350 + effort * 550, 0, -0.06);
    this.airEnvelope(exhale, 0.18 + effort * 0.21, 1000 + effort * 450, inhale + 0.13, 0.06);
  }
  private stopBreaths() {
    if (!this.ctx) return;
    const now=this.ctx.currentTime;
    for (const source of this.breathNodes) {
      const gain=this.breathGains.get(source);
      if (gain) {gain.gain.cancelScheduledValues(now);gain.gain.setTargetAtTime(0.0001,now,0.008);}
      try {source.stop(now+0.035);} catch {}
    }
    this.breathNodes.clear();
    this.breathGains.clear();
  }
  private airEnvelope(duration: number, level: number, cutoff: number, delay = 0, pan = 0) {
    if (!this.ctx || !this.master || !this.enabled) return;
    const count = Math.ceil(this.ctx.sampleRate * duration);
    const buffer = this.ctx.createBuffer(1, count, this.ctx.sampleRate);
    const data = buffer.getChannelData(0);
    let brown = 0;
    for (let i = 0; i < count; i++) {
      const t = i / count;
      const white = Math.random() * 2 - 1;
      brown = brown * 0.96 + white * 0.04;
      const envelope = Math.pow(Math.sin(Math.PI * t), 1.8);
      data[i] = (white * 0.23 + brown * 3.2) * envelope * (0.85 + 0.15 * Math.sin(t * 43));
    }
    const source = this.ctx.createBufferSource(), gain = this.ctx.createGain();
    const filter = this.ctx.createBiquadFilter(), highpass = this.ctx.createBiquadFilter();
    const panner = this.ctx.createStereoPanner();
    source.buffer = buffer;
    filter.type = "lowpass"; filter.frequency.value = cutoff;
    highpass.type = "highpass"; highpass.frequency.value = 140;
    gain.gain.value = level; panner.pan.value = pan;
    source.connect(highpass); highpass.connect(filter); filter.connect(gain); gain.connect(panner); panner.connect(this.physiologyBus || this.master);
    source.start(this.ctx.currentTime + delay);
    this.breathNodes.add(source);
    this.breathGains.set(source,gain);
    this.track(source, () => { this.breathNodes.delete(source);this.breathGains.delete(source); filter.disconnect(); highpass.disconnect(); gain.disconnect(); panner.disconnect(); });
  }
  setWind(speed: number) {
    this.windSpeed = clamp(Math.abs(speed), 0, 15);
  }
  setBulletCam(active: boolean) {
    if (this.bulletCam === active) return;
    this.bulletCam = active;
    if (active && this.ctx && this.master && this.ambientBuffer && this.enabled && this.running) {
      const source = this.ctx.createBufferSource(), gain = this.ctx.createGain();
      const filter = this.ctx.createBiquadFilter();
      source.buffer = this.ambientBuffer; source.loop = true; source.playbackRate.value = 1.65;
      filter.type = "bandpass"; filter.frequency.value = 1550; filter.Q.value = 0.6;
      gain.gain.setValueAtTime(0.0001, this.ctx.currentTime);
      gain.gain.linearRampToValueAtTime(0.075, this.ctx.currentTime + 0.18);
      source.connect(filter); filter.connect(gain); gain.connect(this.master);
      source.start();
      this.track(source, () => { filter.disconnect(); gain.disconnect(); });
      this.flightStem = { source, gain };
    } else if (this.flightStem) {
      this.fadeStem(this.flightStem);
      this.flightStem = null;
    }
    this.updateMusicBus();
  }
  private updateMusicBus() {
    const duck=this.bulletCam ? 0.42 : this.physiology.active ? (this.aiming ? 0.38 : 0.72) : 1;
    const target=this.musicEnabled ? this.musicVolume*duck : 0;
    if (this.musicBus && this.ctx && Math.abs(target-this.musicGainTarget)>0.0001) {
      this.musicGainTarget=target;
      this.musicBus.gain.setTargetAtTime(
        target,
        this.ctx.currentTime,
        0.12,
      );
    }
  }
  stop() {
    this.generation++;
    this.running = false;
    this.lastBeat = -1;
    this.lastBreathAt = -10;
    this.heldLastFrame = false;
    this.physiology.active = false;
    this.breathNodes.clear();
    this.breathGains.clear();
    this.pendingComplaint=null;
    this.lastComplaintAt=-10;
    this.aiming=false;
    this.bulletCam = false;
    this.musicStem = null;
    this.gravityStem = null;
    this.bedStem = null;
    this.ambientStem = null;
    this.flightStem = null;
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
    bus: GainNode | null = this.master,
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
    gain.connect(bus || this.master);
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
    if (this.samples[this.themeKey] && !this.bedStem)
      this.bedStem = this.stem(this.themeKey, 0.5, this.musicBus);
    if (!this.ambientStem && this.ambientBuffer && this.ambienceBus) {
      const source = this.ctx.createBufferSource(),
        gain = this.ctx.createGain();
      const natural = !this.indoors && this.samples.nature;
      source.buffer = natural || this.ambientBuffer;
      source.loop = true;
      source.playbackRate.value = natural ? 1 : this.indoors ? 0.55 : this.forest ? 0.82 : 1;
      gain.gain.value = this.indoors ? 0.1 : natural ? 0.3 : 0.22;
      source.connect(gain);
      gain.connect(this.ambienceBus);
      source.start();
      this.track(source, () => gain.disconnect());
      this.ambientStem = { source, gain };
    }
  }
  abilityMusic(_time: number, sensory: string, gravity: boolean, ads: boolean) {
    // The calm scene cue remains the musical identity. Glamour raises the
    // player's physiology rather than starting the old synthetic jazz jingle.
    if (!this.ctx) return;
    if (this.musicStem) {
      this.fadeStem(this.musicStem);
      this.musicStem = null;
    }
    if (gravity) {
      if (!this.gravityStem) this.gravityStem = this.stem("gravity-field", 0.2);
    } else if (this.gravityStem) {
      this.fadeStem(this.gravityStem);
      this.gravityStem = null;
    }
    this.bedStem?.gain.gain.setTargetAtTime(
      sensory === "glamour" ? (ads ? 0.27 : 0.34) : this.forest ? 0.42 : 0.5,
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
    const key = this.weaponKey || family;
    if (!this.sample("weapon:" + key + ":fire", family === "airgun" ? 0.95 : 0.85)) {
      this.noise(p.crack, family === "airgun" ? 0.75 : 0.95, p.cutoff);
      this.noise(p.tail * 0.55, 0.3, p.body * 2.4, 0.003);
      this.noise(p.tail, 0.19, 650, 0.025);
      this.noise(0.014, 0.1, family === "airgun" ? 1450 : 4200, 0.008, "bandpass");
      // A soft environmental reflection keeps enclosed and open locations distinct.
      if (!this.indoors && family !== "airgun")
        this.noise(p.tail * 0.65, 0.045, 950, 0.16, "bandpass", -0.35);
    }
    const unlock = p.bolt;
    if (
      !this.sample("weapon:" + key + ":boltOpen", 0.65, 1, unlock)
    ) {
      this.noise(0.045, 0.12, 3400, unlock, "bandpass", 0.25);
      this.noise(0.022, 0.09, 760, unlock + 0.025, "bandpass");
      this.noise(0.1, 0.07, 1700, unlock + 0.05, "highpass", 0.25);
    }
    // Three progressively quieter impacts, with a bright shell ring over the floor thud.
    if (
      p.casing &&
      !this.sample(
        "weapon:" + key + ":casing",
        0.6,
        1,
        unlock + 0.24,
      )
    ) {
      [0, 0.072, 0.126].forEach((delay, i) => {
        const amp = [0.075, 0.032, 0.012][i];
        this.noise(0.035 - i * 0.007, amp * 1.5, p.casing * (1 + i * 0.17), unlock + 0.24 + delay, "bandpass", 0.55);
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
        "weapon:" + key + ":boltClose",
        0.6,
        1,
        unlock + 0.34,
      )
    ) {
      this.noise(0.055, 0.105, 1400, unlock + 0.34);
      this.noise(0.035, 0.09, 260, unlock + 0.37);
      this.noise(0.015, 0.06, 4400, unlock + 0.4, "highpass");
    }
  }
  /** Healthy, irritated poultry reaction; one event per actual hit/fall cue. */
  henDisgruntled(code = "ryaba") {
    if (!this.ctx || !this.enabled || !this.running) return false;
    const now=this.ctx.currentTime;
    if (now-this.lastComplaintAt<0.15) return false;
    const choices=["hen-complaint-1","hen-complaint-2","hen-complaint-3"].filter(name=>!!this.samples[name]);
    if (!choices.length) {
      this.pendingComplaint={code,until:now+1.5};
      return false;
    }
    const rate=({ryaba:0.99,fool:1.04,professor:0.97,fighter:0.95,glamour:1.03} as Record<string,number>)[code]||1;
    const name=choices[this.complaintIndex++%choices.length];
    const played=this.sample(name,0.84,rate,0.015,0);
    if(played){this.lastComplaintAt=now;this.henEvents.complaints++;}
    return played;
  }
  play(name: string, family = "airgun") {
    if (name === "fire") this.weapon(family);
    if (name === "hit") {
      // Dense steel strike + chain rattle + timber mechanism, no reward tune.
      this.noise(0.024, 0.55, 2900, 0, "bandpass");
      this.noise(0.14, 0.22, 420, 0.004);
      this.noise(0.095, 0.12, 1180, 0.018, "bandpass");
      this.noise(0.07, 0.08, 3600, 0.13, "highpass");
      this.noise(0.045, 0.045, 2600, 0.2, "bandpass");
      this.noise(0.19, 0.14, 520, 0.23);
    }
    if (name === "hen-complaint") this.henDisgruntled(family);
    if (name === "hen") {
      this.henDisgruntled(family);
      this.noise(0.35, 0.07, 1200);
    }
    if (name === "miss") {
      this.noise(0.08, 0.19, this.indoors ? 680 : 350);
      this.noise(0.23, 0.065, this.indoors ? 1700 : 2400, 0.025, "bandpass", 0.2);
    }
    if (name === "land") {
      this.noise(0.14, 0.08, 650);
      this.tone(85, 0.11, 0.06, "triangle", 40);
      this.noise(0.2, 0.04, 2700, 0.09, "highpass");
      this.sample("hen-idle", 0.36, 1, 0.1);
    }
    if (name === "cluck") {
      const rate =
        (
          {
            ryaba: 1,
            fool: 1.04,
            professor: 0.98,
            fighter: 0.96,
            glamour: 1.03,
          } as Record<string, number>
        )[family] || 1;
      if(this.ctx && this.ctx.currentTime-this.lastComplaintAt>1 && this.sample("hen-idle", 0.28, rate, 0, (Math.random() - 0.5) * 0.8))this.henEvents.idle++;
    }
    if (name === "gravity") {
      this.tone(86, 0.85, 0.035, "triangle", 40);
      this.tone(520, 0.65, 0.023, "sine", 90);
      this.noise(0.5, 0.02, 1400, 0.1, "bandpass");
    }
    if (name === "round" || name === "won") {
      this.noise(0.025, 0.07, 1800, 0, "bandpass");
      this.noise(0.1, 0.04, 680, 0.05);
    }
    if (name === "water") {
      this.noise(0.65, 0.21, 3800);
      this.noise(0.9, 0.075, 900, 0.08);
    }
    if (name === "wipe") {
      this.noise(0.65, 0.08, 2800);
      this.noise(0.4, 0.055, 1300, 0.55);
    }
    if (name === "breath" || name === "exhale") this.airEnvelope(0.65, 0.14, 1100);
    if (name === "click") this.noise(0.018, 0.065, 1300, 0, "bandpass");
    if (name === "pop") {
      this.noise(0.045, 0.36, 4800);
      this.noise(0.065, 0.12, 240, 0.003);
      this.noise(0.24, 0.025, 3000, 0.045, "highpass", 0.2);
    }
    if (name === "zoom") {
      const now = this.ctx?.currentTime ?? 0;
      if (now - this.lastZoom < 0.065) return;
      this.lastZoom = now;
      this.noise(0.045, 0.055, 2200, 0, "bandpass");
      this.noise(0.018, 0.025, 680, 0.015, "bandpass");
      this.noise(0.065, 0.018, 700, 0.015);
    }
    if (name === "reload") {
      this.noise(0.16, 0.08, 1300, 0, "highpass", 0.2);
      this.noise(0.055, 0.13, 2500, 0.22, "bandpass", 0.2);
      this.noise(0.04, 0.085, 540, 0.25, "bandpass");
      this.noise(0.06, 0.12, 1600, 0.47);
      this.noise(0.04, 0.07, 240, 0.49);
    }
    if (name === "cash" || name === "purchase") {
      this.noise(0.028, 0.045, 2900, 0, "bandpass");
      this.noise(0.055, 0.02, 1400, 0.055, "highpass");
    }
    if (name === "chest") {
      this.noise(0.24, 0.09, 750);
      this.tone(110, 0.11, 0.075, "triangle", 70, 0.04);
      this.noise(0.05, 0.07, 2600, 0.22);
      this.noise(0.1, 0.06, 1800, 0.27, "bandpass");
    }
    if (name === "cover") {
      this.noise(0.34, 0.08, 1200, 0, "bandpass", -0.25);
      this.noise(0.1, 0.045, 450, 0.12);
    }
    if (name === "paint-shot") {
      this.noise(0.035, 0.22, 1900);
      this.noise(0.065, 0.2, 320, 0.002);
      this.noise(0.06, 0.035, 3500, 0.045, "highpass");
    }
    if (name === "paint-hit") {
      this.noise(0.13, 0.21, 1050);
      this.noise(0.27, 0.075, 2600, 0.02, "bandpass");
      this.noise(0.12, 0.16, 180);
    }
    if (name === "bullet-flight") {
      this.noise(1.0, 0.1, 2100, 0, "bandpass", -0.2);
      this.noise(0.45, 0.065, 550, 0.06);
      this.noise(0.55, 0.04, 180, 0.04);
    }
    if (name === "flight-end" || name === "cinematic-impact") {
      this.noise(0.18, 0.045, 1800, 0, "bandpass");
    }
    if (name === "countershot") {
      this.noise(0.06, 0.19, 2200);
      this.noise(0.13, 0.2, 360, 0.003);
      this.noise(0.22, 0.1, 950, 0.09);
    }
    if (name === "glint") {
      this.noise(0.045, 0.018, 2100, 0, "bandpass");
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
    this.aiming=ads;
    this.running = true;
    this.ensureBeds();
    this.abilityMusic(time, sensory, gravity, ads);
    const beat = Math.floor((time * pulse) / 60);
    if (beat !== this.lastBeat) {
      this.lastBeat = beat;
      if (this.physiology.active && !this.bulletCam) {
        this.physiologyEvents.heartbeats++;
        const effort = clamp((pulse - 64) / 58);
        const gain = (ads ? 1 : 0.8) * (0.065 + effort * 0.045);
        const bus=this.physiologyBus||this.master;
        this.tone(58, 0.11, gain, "sine", 43, 0, bus);
        this.tone(51, 0.11, gain * 0.68, "sine", 38, 0.14, bus);
        // Quiet higher partials carry the pulse on laptop/phone speakers;
        // the fundamental remains a low, soft double beat rather than a ping.
        this.tone(128,0.065,gain*0.40,"sine",91,0.006,bus);
        this.tone(112,0.07,gain*0.25,"sine",82,0.147,bus);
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
