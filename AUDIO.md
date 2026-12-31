# The four clicks

The mechanical clicks in `assets/cvaknuti.wav` were generated from a text description with [OpenAI Sound](https://deploymentsafety.openai.com/sound) on December 28, 2026. The prompt requested four distinct, isolated flap impacts from an old electromechanical railway display. The tool returned 4.5 seconds of stereo audio at 48 kHz. The generation record does not identify a specific model version.

The four hits were trimmed and converted to mono, 16-bit PCM at 24 kHz for a model railway information panel. The library uses the original panel asset unchanged. The reference videos informed the animation only. Their soundtracks are not included. There are no station announcements, voices or music in the file.

| Clip | Approximate start in generated audio | Peak within 210 ms clip |
| --- | ---: | ---: |
| 1 | 0.312 s | sample 2514 |
| 2 | 1.349 s | sample 2938 |
| 3 | 2.522 s | sample 2689 |
| 4 | 3.719 s | sample 2594 |

The start times were recovered by cross-correlating the edited clips with the original stereo mixdown. The 0.84-second WAV has SHA-256 `964416fe90222310ad62347b51ca9fb85a52c7be1957a1bfba1b3a3f50f47938`.

The build embeds that WAV in the JavaScript module. Playback starts 6 ms before the selected peak and uses a 42 ms gain envelope. Each impact randomly selects a different sample for the next one.

## Reuse

The project's [MIT license](LICENSE) includes the edited effects to the extent the author holds rights in them. They are AI-generated sound effects. See the [Sound documentation](https://help.openai.com/en/articles/20001764-generating-sound-in-chatgpt-and-codex), [European terms on ownership of output](https://openai.com/policies/eu-terms-of-use/) and [service terms](https://openai.com/policies/service-terms/).
