import wav from "../assets/cvaknuti.wav";

// Peak sample positions in the four equal 24 kHz clips.
export const flapPeaks = [2514, 2938, 2689, 2594].map((frame) => frame / 24000);

export const clickWav = wav;

/** Embedded samples for an AudioContext managed by the host. */
export function createClickPlayer() {
	let samples: AudioBuffer | undefined;
	let sample = Math.floor(Math.random() * flapPeaks.length);
	const playing = new Set<AudioBufferSourceNode>();

	function prepare(context: AudioContext) {
		if (!samples) {
			const bytes = Uint8Array.from(
				atob(wav.slice(wav.indexOf(",") + 1)),
				(ch) => ch.charCodeAt(0),
			);
			const decoded = (buffer: AudioBuffer) => {
				samples = buffer;
			};
			const failed = () => {
				/* Keep the display running without audio. */
			};
			context
				.decodeAudioData(bytes.buffer, decoded, failed)
				?.then(decoded, failed);
		}
	}
	function silence() {
		for (const source of playing) source.stop();
		playing.clear();
	}

	// Start directly on the painted impact. Never queue a missed hit.

	function hit(context: AudioContext, count: number, level = 1) {
		if (!samples || !(level > 0) || context.state !== "running") return;
		const source = context.createBufferSource();
		const gain = context.createGain();
		const rate = 0.9 + Math.random() * 0.2;
		const length = samples.duration / flapPeaks.length;
		const offset = sample * length + flapPeaks[sample] - 0.006;
		const now = context.currentTime;
		source.buffer = samples;
		source.playbackRate.value = rate;
		const volume = Math.min(0.35, 0.21 + 0.025 * count) * Math.min(level, 1);
		gain.gain.setValueAtTime(0, now);
		gain.gain.linearRampToValueAtTime(volume, now + 0.002);
		gain.gain.setValueAtTime(volume, now + 0.012);
		gain.gain.linearRampToValueAtTime(0, now + 0.042);
		source.connect(gain).connect(context.destination);
		playing.add(source);
		source.onended = () => {
			playing.delete(source);
			source.disconnect();
			gain.disconnect();
		};
		source.start(now, offset, 0.042 * rate);
		sample = (sample + 1 + Math.floor(Math.random() * 3)) % flapPeaks.length;
	}

	return { prepare, hit, silence, ready: () => !!samples };
}
export function createSound() {
	let muted = true;
	let moving = false;
	let context: AudioContext | undefined;
	const clicks = createClickPlayer();
	const { silence } = clicks;
	let idleTimer: ReturnType<typeof setTimeout> | undefined;
	function enable() {
		clearTimeout(idleTimer);
		if (muted) return;
		try {
			if (!context) {
				const Audio =
					window.AudioContext ??
					(window as Window & { webkitAudioContext?: typeof AudioContext })
						.webkitAudioContext;
				if (!Audio) return;
				context = new Audio({ latencyHint: "interactive" });
				context.onstatechange = () => {
					if (context?.state !== "running") silence();
				};
				clicks.prepare(context);
			}
			if (context.state !== "running") void context.resume().catch(() => {});
		} catch {
			/* Audio may be disabled by the browser. */
		}
	}
	function begin() {
		moving = true;
		enable();
	}

	// Suspend the output between animations and reuse the decoded buffer.

	function idle() {
		moving = false;
		clearTimeout(idleTimer);
		if (!context) return;
		idleTimer = setTimeout(() => {
			if (context?.state !== "running") return;
			void context
				.suspend()
				.then(() => {
					// The next animation may already have started.
					if (moving && !muted) enable();
				})
				.catch(() => {});
		}, 250);
	}

	function stop() {
		silence();
		idle();
	}

	function hit(count: number) {
		if (!muted && context && !document.hidden) clicks.hit(context, count);
	}
	// Safari may need another gesture after a session is restored.
	function unlock() {
		if (context?.state === "running" || muted) return;
		enable();
		if (!moving) idle();
	}

	function mute(value: boolean) {
		muted = value;
		if (!muted) return unlock();
		clearTimeout(idleTimer);
		silence();
		if (context) {
			context.onstatechange = null;
			void context.close().catch(() => {});
			context = undefined;
		}
	}
	return { begin, idle, hit, stop, mute, unlock };
}
