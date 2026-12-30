/**
 * The light over the library at this hour: cool from the left in the morning, warm and low from the right at sunset, a
 * lamp at night. No Three.js in this file: the page tints its background with it before the 3D arrives.
 */
type Triple = readonly [number, number, number];

export interface Daylight {
	/** The light that casts shadows: color, power, and where it stands from the middle of the board (pixels). */
	key: Triple;
	power: number;
	from: Triple;
	/** The light from all around. */
	sky: Triple;
	skyPower: number;
	/** The page behind the shelf, from top to bottom. */
	top: Triple;
	mid: Triple;
	bottom: Triple;
}

const NOON: Daylight = {
	key: [255, 252, 247],
	power: 1.6,
	from: [-200, 1100, 1400],
	sky: [255, 255, 255],
	skyPower: 1.6,
	top: [234, 242, 250],
	mid: [245, 247, 247],
	bottom: [250, 245, 234]
};
const MORNING: Daylight = {
	key: [236, 243, 255],
	power: 2,
	from: [-1000, 700, 1200],
	sky: [234, 243, 255],
	skyPower: 1.4,
	top: [226, 238, 251],
	mid: [241, 246, 250],
	bottom: [250, 246, 240]
};
const EVENING: Daylight = {
	key: [255, 180, 104],
	power: 4,
	from: [1000, 420, 1200],
	sky: [255, 220, 192],
	skyPower: 1.4,
	top: [238, 236, 246],
	mid: [250, 242, 236],
	bottom: [253, 232, 210]
};
const NIGHT: Daylight = {
	key: [255, 200, 142],
	power: 2.3,
	from: [-350, 1300, 900],
	sky: [220, 226, 244],
	skyPower: 1.15,
	top: [224, 229, 240],
	mid: [238, 238, 240],
	bottom: [248, 239, 225]
};

const mix = (a: number, b: number, t: number): number => a + (b - a) * t;
const smooth = (from: number, to: number, x: number): number => {
	const t = Math.min(1, Math.max(0, (x - from) / (to - from)));
	return t * t * (3 - 2 * t);
};

function blend(a: Daylight, b: Daylight, t: number): Daylight {
	const three = (p: Triple, q: Triple): Triple => [
		mix(p[0], q[0], t),
		mix(p[1], q[1], t),
		mix(p[2], q[2], t)
	];
	return {
		key: three(a.key, b.key),
		power: mix(a.power, b.power, t),
		from: three(a.from, b.from),
		sky: three(a.sky, b.sky),
		skyPower: mix(a.skyPower, b.skyPower, t),
		top: three(a.top, b.top),
		mid: three(a.mid, b.mid),
		bottom: three(a.bottom, b.bottom)
	};
}

/** Where the library is, in degrees north and east: the plain between Pavia and Alessandria. */
const LATITUDE = 45;
const LONGITUDE = 9;
/** Degrees: the air bends the light, and the sun is a disk, so the day starts a little earlier. */
const HORIZON = -0.833;

const sin = (degrees: number): number => Math.sin((degrees * Math.PI) / 180);
const cos = (degrees: number): number => Math.cos((degrees * Math.PI) / 180);

/** The sun over the library: `hour` is 0 at noon, -1 at dawn and 1 at sunset; `noon` is how high it gets today. */
function sunAt(date: Date): { hour: number; noon: number } {
	const day = (date.getTime() - Date.UTC(date.getUTCFullYear(), 0)) / 864e5;
	const tilt = -23.44 * cos((360 * (day + 10)) / 365);
	// The sun is up to a quarter of an hour early or late on the clock.
	const orbit = (360 * (day - 81)) / 365;
	const minutes = 9.87 * sin(2 * orbit) - 7.53 * cos(orbit) - 1.5 * sin(orbit);
	const turn = (((day % 1) * 360 + LONGITUDE + minutes / 4 + 360) % 360) - 180;
	const half =
		(Math.acos((sin(HORIZON) - sin(LATITUDE) * sin(tilt)) / (cos(LATITUDE) * cos(tilt))) * 180) / Math.PI;
	return { hour: turn / half, noon: 90 - LATITUDE + tilt };
}

export function daylightAt(date: Date): Daylight {
	const { hour, noon } = sunAt(date);
	const day = blend(NOON, hour < 0 ? MORNING : EVENING, smooth(0.3, 0.85, Math.abs(hour)));
	// The colors above are of an equinox: in winter the sun stays lower all day, in summer higher.
	const [x, y, z] = day.from;
	const height = (y * sin(noon)) / sin(90 - LATITUDE);
	return blend({ ...day, from: [x, height, z] }, NIGHT, smooth(1, 1.25, Math.abs(hour)));
}

let visit: Daylight | undefined;

/** shortcut: the hour is read once per visit, or the still board and the moving books would not match; redraw both to follow a tab left open. */
export const daylight = (): Daylight => (visit ??= daylightAt(new Date()));

export const css = (color: Triple): string => `rgb(${color.map(Math.round).join(' ')})`;
