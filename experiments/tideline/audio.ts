import type { EventKind, Game } from './core.ts';
export const audibleEvents: readonly EventKind[] = ['start','boost','bump','core','hit','won','lost'];
export const soundPatterns: Partial<Record<EventKind, readonly number[]>> = {
  start: [220,330], boost: [120,420], bump: [88], core: [660,880,1100], hit: [150,65], won: [440,550,660,880], lost: [220,165,110],
};
export class HarborAudio {
  private context?: AudioContext;
  private master?: GainNode;
  private engine?: OscillatorNode;
  private motor?: OscillatorNode;
  private engineGain?: GainNode;
  private motorGain?: GainNode;
  private serial = 0;
  private muted = false;
  private disposed = false;
  readonly signals = { active: false, muted: false, engine: 0, events: {} as Partial<Record<EventKind, number>> };
  constructor(muted = false) { this.muted = muted; this.signals.muted = muted; }
  activate(): void {
    if (this.disposed) return;
    try {
      if (!this.context) {
        const context = new AudioContext(); this.context = context;
        this.master = context.createGain(); this.master.gain.value = this.muted ? 0 : .22; this.master.connect(context.destination);
        const filter = context.createBiquadFilter(); filter.type = 'lowpass'; filter.frequency.value = 550; filter.connect(this.master);
        this.engineGain = context.createGain(); this.engineGain.gain.value = 0; this.engineGain.connect(filter);
        this.motorGain = context.createGain(); this.motorGain.gain.value = 0; this.motorGain.connect(filter);
        this.engine = context.createOscillator(); this.engine.type = 'triangle'; this.engine.frequency.value = 70; this.engine.connect(this.engineGain); this.engine.start();
        this.motor = context.createOscillator(); this.motor.type = 'sawtooth'; this.motor.frequency.value = 35; this.motor.connect(this.motorGain); this.motor.start();
      }
      void this.context.resume().catch(() => undefined); this.signals.active = true;
    } catch { this.signals.active = false; }
  }
  mute(value: boolean): void {
    this.muted = value; this.signals.muted = value;
    if (this.context && this.master) this.master.gain.setTargetAtTime(value ? 0 : .22, this.context.currentTime, .025);
  }
  reset(): void { this.serial = 0; this.silence(); }
  silence(): void {
    if (this.context) {
      this.engineGain?.gain.setTargetAtTime(0,this.context.currentTime,.025);
      this.motorGain?.gain.setTargetAtTime(0,this.context.currentTime,.025);
    }
    this.signals.engine = 0;
  }
  update(game: Game): void {
    const moving = game.phase === 'playing' ? Math.min(1,Math.hypot(game.x-game.previousX,game.z-game.previousZ) * 60 / 5) : 0;
    this.signals.engine = moving;
    if (this.context && this.engine && this.engineGain && this.motor && this.motorGain) {
      const t = this.context.currentTime;
      this.engine.frequency.setTargetAtTime(65 + moving * 65 + (game.boost > 0 ? 65 : 0),t,.045);
      this.motor.frequency.setTargetAtTime(32 + moving * 30,t,.045);
      this.engineGain.gain.setTargetAtTime(moving * .24,t,.045);
      this.motorGain.gain.setTargetAtTime(moving * .055,t,.045);
    }
    for (const event of game.events) {
      if (event.serial <= this.serial) continue;
      this.serial = event.serial;
      if (!audibleEvents.includes(event.kind)) continue;
      this.signals.events[event.kind] = (this.signals.events[event.kind] ?? 0) + 1;
      if (!this.muted) this.play(event.kind);
    }
  }
  private play(kind: EventKind): void {
    const context = this.context; const master = this.master; const notes = soundPatterns[kind];
    if (!context || !master || !notes || this.disposed) return;
    const length = kind === 'won' ? .12 : kind === 'lost' ? .16 : kind === 'boost' ? .09 : .065;
    const voice = context.createOscillator(); const gain = context.createGain();
    voice.type = kind === 'hit' || kind === 'bump' ? 'triangle' : 'sine';
    voice.connect(gain); gain.connect(master);
    const start = context.currentTime;
    voice.frequency.setValueAtTime(notes[0]!,start);
    notes.forEach((note,i) => voice.frequency.exponentialRampToValueAtTime(note,start + .015 + i * length));
    gain.gain.setValueAtTime(0,start); gain.gain.linearRampToValueAtTime(kind === 'hit' ? .5 : .3,start+.008);
    gain.gain.exponentialRampToValueAtTime(.001,start+notes.length*length+.05);
    voice.start(start); voice.stop(start+notes.length*length+.06);
    voice.onended = () => { voice.disconnect(); gain.disconnect(); };
  }
  dispose(): void {
    this.disposed = true; this.engine?.stop(); this.motor?.stop(); this.engine?.disconnect(); this.motor?.disconnect();
    if (this.context) void this.context.close().catch(() => undefined);
  }
}
