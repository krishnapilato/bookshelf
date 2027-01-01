/**
 * What you hear: the sounds of sound.ts put into space, where the book is located, and a light tap under the
 * finger where the phone vibrates.
 */
import type { BookEvent, Felt } from '#lib/shelf3d/held-book.ts';
import type { SoundMade, SoundOrder } from './sound-worker.ts';

/** Vibration in milliseconds: only where something touches something else. */
const BUZZ: Partial<Record<BookEvent, number>> = { land: 8, shut: 13, page: 5, home: 16 };
/** How strong, among them: in a real room a book that stands covers a page. */
const LOUD: Record<BookEvent, number> = {
	lift: 0.3,
	land: 0.16,
	open: 0.24,
	shut: 0.62,
	page: 0.5,
	riffle: 0.32,
	slide: 0.4,
	home: 0.8,
	thud: 0.5
};
const ALL: readonly BookEvent[] = ['lift', 'slide', 'home', 'thud', 'land', 'open', 'shut', 'riffle', 'page'];
/** Each sound in three versions: no page sounds like the one before. */
const VARIANTS = 3;
const WEIGHTS = [0, 1] as const;
const RATE = 48_000;
/** How much room is heard around the sound. */
const WET = 0.15;
/** More hits than that at the same time are just one noise. */
const MAX_THUDS_PER_100MS = 4;
/** The smooth of the scroll: pixels per second to which everything feels, and how strong. */
const ROLL_FULL = 5200;
const ROLL_LOUD = 0.2;

const keyOf = (what: BookEvent, heavy: number, variant: number): string => [what, heavy, variant].join();

class Sound {
	private context: AudioContext | null = null;
	private out: AudioNode | null = null;
	private readonly buffers = new Map<string, AudioBuffer>();
	private walls: ConvolverNode | null = null;
	private roll: { gain: GainNode; filter: BiquadFilterNode } | null = null;
	private recent: number[] = [];

	/** All sounds, calculated out of the page before they serve. */
	prepare(): void {
		const worker = new Worker(new URL('./sound-worker.ts', import.meta.url), { type: 'module' });
		const orders: SoundOrder[] = [
			{ key: 'room', what: 'room', heavy: 0, rate: RATE },
			{ key: 'rolling', what: 'rolling', heavy: 0, rate: RATE }
		];
		for (let variant = 0; variant < VARIANTS; variant++)
			for (const what of ALL)
				for (const heavy of WEIGHTS)
					orders.push({ key: keyOf(what, heavy, variant), what, heavy, rate: RATE });
		let left = orders.length;
		worker.addEventListener('message', ({ data }: MessageEvent<SoundMade>) => {
			const buffer = new AudioBuffer({ length: data.samples.length, sampleRate: RATE });
			buffer.copyToChannel(data.samples, 0);
			this.buffers.set(data.key, buffer);
			if (data.key === 'room' && this.walls) this.walls.buffer = buffer;
			if (--left === 0) worker.terminate();
		});
		for (const order of orders) worker.postMessage(order);
	}

	/** The browser lets you play only after a touch: here you turn on. */
	wake(): void {
		if (this.context) return;
		// At the frequency of the sounds: the echo refuses a different frequency sound, and many devices go to
		// 44.100.
		const context = new AudioContext({ sampleRate: RATE });
		this.context = context;
		// A limiter: so many books together must never scratch.
		const limit = context.createDynamicsCompressor();
		limit.threshold.value = -14;
		limit.ratio.value = 6;
		limit.connect(context.destination);
		this.walls = context.createConvolver();
		this.walls.buffer = this.buffers.get('room') ?? null;
		const wet = context.createGain();
		wet.gain.value = WET;
		const out = context.createGain();
		out.connect(limit);
		out.connect(this.walls).connect(wet).connect(limit);
		this.out = out;
	}

	private crowded(now: number): boolean {
		this.recent = this.recent.filter((at) => now - at < 0.1);
		if (this.recent.length >= MAX_THUDS_PER_100MS) return true;
		this.recent.push(now);
		return false;
	}

	play(what: BookEvent, felt: Felt): void {
		const { context, out } = this;
		const { heavy = 0.4, force = 1 } = felt;
		const variant = Math.floor(Math.random() * VARIANTS);
		const buffer = this.buffers.get(keyOf(what, Math.round(heavy), variant));
		if (!context || !out || !buffer) return;
		if (context.state === 'suspended') void context.resume();
		if (what === 'thud' && this.crowded(context.currentTime)) return;
		const source = context.createBufferSource();
		source.buffer = buffer;
		// Never twice the same: a higher or lower attic, slower or stronger.
		source.playbackRate.value = 0.94 + Math.random() * 0.12;
		const gain = context.createGain();
		gain.gain.value = LOUD[what] * force * (0.85 + Math.random() * 0.3);
		source
			.connect(gain)
			.connect(this.place(context, felt, buffer.duration / source.playbackRate.value))
			.connect(out);
		source.start();
	}

	/** Move the paper through a short arc in front of the listener. */
	private place(
		context: AudioContext,
		{ x = 0, y = 0, near = 0, sweep = 0 }: Felt,
		duration: number
	): PannerNode {
		const place = context.createPanner();
		place.panningModel = 'HRTF';
		place.refDistance = 0.8;
		place.rolloffFactor = 0.55;
		const center = x * 1.1;
		const depth = -1.24 + near * 0.55;
		place.positionX.value = center;
		place.positionY.value = y * 0.56 - 0.18;
		place.positionZ.value = depth;
		if (sweep) {
			const now = context.currentTime;
			const end = now + duration * 0.85;
			const edge = sweep * 0.32;
			place.positionX.setValueAtTime(center + edge, now).linearRampToValueAtTime(center - edge, end);
			place.positionZ
				.setValueAtTime(depth, now)
				.linearRampToValueAtTime(depth + 0.12, (now + end) / 2)
				.linearRampToValueAtTime(depth, end);
		}
		return place;
	}

	/**
	 * The shelf that flows: the faster it goes, the more the smooth is strong and clear. `pace` in pixels per
	 * second.
	 */
	rolling(pace: number): void {
		const { context, out } = this;
		const buffer = this.buffers.get('rolling');
		if (!context || !out || !buffer) return;
		const speed = Math.min(1, Math.abs(pace) / ROLL_FULL);
		if (!this.roll && speed > 0.01) this.roll = this.startRolling(context, out, buffer);
		if (!this.roll) return;
		const now = context.currentTime;
		this.roll.gain.gain.setTargetAtTime(ROLL_LOUD * speed ** 1.3, now, 0.06);
		this.roll.filter.frequency.setTargetAtTime(500 + 4200 * speed, now, 0.08);
	}

	private startRolling(
		context: AudioContext,
		out: AudioNode,
		buffer: AudioBuffer
	): { gain: GainNode; filter: BiquadFilterNode } {
		const source = context.createBufferSource();
		source.buffer = buffer;
		source.loop = true;
		const filter = context.createBiquadFilter();
		filter.type = 'lowpass';
		const gain = context.createGain();
		gain.gain.value = 0;
		source.connect(filter).connect(gain).connect(out);
		source.start();
		return { gain, filter };
	}
}

const sound = new Sound();

/**
 * The sounds are prepared on a steady page, and turn on at the first touch or button. Returns how to stop
 * waiting.
 */
export function wakeOnTouch(): () => void {
	if (typeof AudioContext === 'undefined' || typeof AudioBuffer === 'undefined') return () => undefined;
	let prepared = false;
	const prepare = () => {
		if (!prepared) sound.prepare();
		prepared = true;
	};
	const later = setTimeout(prepare, 1500);
	const wake = () => {
		stop();
		prepare();
		// Turn on the audio costs tens of milliseconds to the browser: to the touch, when nothing moves.
		sound.wake();
	};
	const stop = () => {
		clearTimeout(later);
		window.removeEventListener('pointerdown', wake, true);
		window.removeEventListener('keydown', wake, true);
	};
	window.addEventListener('pointerdown', wake, true);
	window.addEventListener('keydown', wake, true);
	return stop;
}

/** Something moved: it feels, and on the phone it touches. */
export function feel(what: BookEvent, felt: Felt = {}): void {
	// The browser lets you play and vibrate only after a touch: who arrives from a link has not yet touched.
	if (!('userActivation' in navigator) || !navigator.userActivation.hasBeenActive) return;
	sound.play(what, felt);
	const buzz = BUZZ[what];
	if (buzz !== undefined && 'vibrate' in navigator) navigator.vibrate(buzz);
}

/** The shelf runs at this speed in pixels per second. */
export function feelRolling(pace: number): void {
	sound.rolling(pace);
}
