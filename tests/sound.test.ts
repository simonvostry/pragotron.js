import { afterEach, expect, it, vi } from "vitest";

import { createSound } from "../src/sound";

afterEach(() => {
	vi.unstubAllGlobals();
	vi.restoreAllMocks();
	vi.useRealTimers();
});

it("uses the current output time, rotates samples and never queues a muted or suspended impact", async () => {
	vi.useFakeTimers();
	const start = vi.fn();
	const stop = vi.fn();
	const close = vi.fn(async () => {});
	const suspend = vi.fn(async () => {});
	class Output {
		state = "running";
		currentTime = 15;
		close = close;
		suspend = suspend;
		async decodeAudioData() {
			return { duration: 0.84 };
		}
		createBufferSource() {
			return {
				playbackRate: {},
				connect: () => ({ connect() {} }),
				start,
				stop,
			};
		}
		createGain() {
			return { gain: { setValueAtTime() {}, linearRampToValueAtTime() {} } };
		}
	}
	vi.stubGlobal("AudioContext", Output);
	vi.spyOn(Math, "random").mockReturnValue(0);
	const sound = createSound();
	sound.begin();
	sound.hit(1);
	expect(start).not.toHaveBeenCalled();
	sound.mute(false);
	await Promise.resolve();
	for (let i = 0; i < 4; i++) sound.hit(3);
	expect(start.mock.calls.map(([when]) => when)).toEqual([15, 15, 15, 15]);
	expect(start.mock.calls.map(([, offset]) => offset)).toEqual(
		[2514, 2938, 2689, 2594].map((peak, i) => 0.21 * i + peak / 24000 - 0.006),
	);
	sound.idle();
	vi.advanceTimersByTime(250);
	expect(suspend).toHaveBeenCalledOnce();
	sound.mute(true);
	sound.hit(3);
	expect(start).toHaveBeenCalledTimes(4);
	expect(close).toHaveBeenCalledOnce();
	expect(stop).toHaveBeenCalledTimes(4);
});
vi.mock("../assets/cvaknuti.wav", () => ({
	default: "data:audio/wav;base64,AA==",
}));

it("uses the host audio context without managing its lifetime", async () => {
	const { createClickPlayer } = await import("../src/sound");
	const start = vi.fn(),
		stop = vi.fn(),
		ramp = vi.fn();
	const context = {
		state: "running",
		currentTime: 7,
		decodeAudioData: async () => ({ duration: 0.84 }),
		createBufferSource: () => ({
			start,
			stop,
			playbackRate: {},
			connect: () => ({ connect() {} }),
		}),
		createGain: () => ({
			gain: { setValueAtTime() {}, linearRampToValueAtTime: ramp },
		}),
	} as unknown as AudioContext;
	const player = createClickPlayer();
	player.prepare(context);
	player.hit(context, 1);
	expect(start).not.toHaveBeenCalled();
	await Promise.resolve();
	player.hit(context, 1, 0);
	player.hit(context, 1, 0.5);
	expect(start).toHaveBeenCalledOnce();
	expect(ramp.mock.calls[0][0]).toBeCloseTo(0.1175);
	player.silence();
	expect(stop).toHaveBeenCalledOnce();
});
