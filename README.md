# Afrobeat Studio MCP
[![M8ven Score](https://m8ven.ai/badge/mcp/ccokonkwojnr-hue-afrobeat-studio-mcp-7h8puv?v=c9353761919eaf968615184c370cf7cb)](https://m8ven.ai/mcp/ccokonkwojnr-hue-afrobeat-studio-mcp-7h8puv?s=readme)
[![CI](https://github.com/ccokonkwojnr-hue/afrobeat-studio-mcp/actions/workflows/ci.yml/badge.svg)](https://github.com/ccokonkwojnr-hue/afrobeat-studio-mcp/actions/workflows/ci.yml)

An [MCP](https://modelcontextprotocol.io) server that lets Claude (or any MCP client) **analyse a mix** and **generate Afrobeats / amapiano / afro-house MIDI grooves**, then **score them against explicit, editable genre rules**.

Built by [Christian Okonkwo (ChukieXtra)](https://christianokonkwojnr.com), producer and full-stack/AI builder. It reuses the mix-analysis logic from [CX Mix Translator](https://github.com/ccokonkwojnr-hue/cx-mix-translator), ported from the browser's Web Audio API to plain Node.

## Web UI

**Live: https://ccokonkwojnr-hue.github.io/afrobeat-studio-mcp/** (runs entirely in your browser; audio is never uploaded)

```bash
npm install && npm run web      # http://localhost:4173 (or use the hosted version below)
```

Generate a groove, see it as a step grid, audition it with a rough in-browser synth, read the per-rule pass/fail with reasons, and download the exact `.mid`. Drop a WAV bounce to get tempo, key, loudness and the six translation checks. Everything runs locally.

![Afrobeat Studio UI](docs/ui.png)

## Tools

| Tool | What it does |
|---|---|
| `analyze_track` | WAV in → tempo (BPM), key, integrated loudness (LUFS, BS.1770-4), peak, crest factor, mono correlation, stereo width |
| `critique_mix` | Six translation findings (mono compatibility, vocal presence, low end, harshness, stereo width, limiter) with ranked actions |
| `generate_groove` | Preview a groove for a genre as a step grid, with its rule check. No file written |
| `export_midi` | Same params + seed → a `.mid` file for FL Studio (drums on channel 10, bass/log drum on their own tracks, swing baked in) |
| `evaluate_pattern` | Score **any** `.mid` file against a genre's rules, with pass/fail and a reason per rule |
| `list_genre_rules` | Show the rules and why each exists |

Genres: `afrobeats`, `amapiano`, `afrohouse`. Same seed + params always reproduces the same groove.

## Quick start

```bash
npm install
npm run build
npm test          # 25 tests, including a real MCP client↔server run over stdio and the web API
npm run eval      # writes eval/RESULTS.md
```

Claude Desktop (`claude_desktop_config.json`):

```json
{
  "mcpServers": {
    "afrobeat-studio": {
      "command": "node",
      "args": ["/absolute/path/to/afrobeat-studio-mcp/dist/server.js"]
    }
  }
}
```

Then ask Claude: *"Make an 8-bar amapiano groove in A minor at 112 BPM and export it"*, or *"Check this bounce for translation problems: /path/to/mix.wav"*.

Example output of `generate_groove` (afrobeats, seed 21, A minor), bar 1:

```
bar 1  | 1   .   2   .   3   .   4   .
kick    | x . . . . . . . . . x . . . . .
snare   | . . . . x . . . . . . . x . . x
hat     | x . x . x . x . x . x . x . x .
shaker  | x x x x x x . . x x x x x x x x
perc    | . . . . . . . . . x . . . . x .
bass    | x . . . . . . . . . x . . . . .
```

Ready-made examples are in [`examples/`](examples/).

## How it works

```
src/audio/    wav · biquad · analysis (ported from CX Mix Translator) · warnings · loudness · tempo · key · fft
src/groove/   genres (rules as data) · generate (seeded, rule-aware) · evaluate (rule engine)
src/midi/     write (SMF type 1, 480 PPQ) · read (any .mid → 16th-note grid)
src/tools/    thin wrappers that become MCP tools
eval/         reproducible evaluation harness
```

- **Rules are data.** Every genre rule is an entry in `src/groove/genres.ts` with a `why`. A domain expert can change a threshold and re-run `npm run eval`.
- **Browser parity.** Web Audio treats a low/high-pass filter's Q as decibels; the port reproduces that so band energies match the browser app.
- **No native dependencies.** Own WAV decoder, FFT, biquads, K-weighting and MIDI reader/writer.

## Evaluation (summary, full tables in [`eval/RESULTS.md`](eval/RESULTS.md))

| Check | Result |
|---|---|
| Generator vs its own rules (300 grooves) | 100% pass. Expected: rules and generator are co-designed, so this shows consistency, **not authenticity** |
| Cross-genre discrimination | A groove scored against the *wrong* genre passes 0% of the time (mean rule score 11–58%) |
| Deliberately broken grooves | Targeted rule catches the break in 100% of cases across 17 mutation/genre pairs (unit-style by design) |
| MIDI write → read | Drum steps, bars, tempo and rule score preserved in 100% of 300 grooves |
| Tempo on synthetic click tracks (80–130 BPM) | 96% within ±1.5 BPM; one 3:2 error (114→76) |
| Key on synthetic chord progressions (24 keys) | 92% exact; two fifth-related misses (C♯ major, D♯ major) |

## Limitations (read before relying on it)

- **The genre rules are my encoding of commonly described conventions, not ground truth.** Passing them means "consistent with the rules", not "sounds authentic". Validating that needs expert listening or labelled examples.
- Audio tests use **synthetic** signals so the true answer is known. Accuracy on real, dense mixes is not yet measured.
- `critique_mix` is a heuristic risk check; it does not replace listening on real systems.
- WAV input only for now (convert MP3/FLAC to WAV first).
- Amapiano log-drum modelling is a simplified pitched-hit pattern (no glide/portamento).

## Review the rules

See [RULES_REVIEW.md](RULES_REVIEW.md): the judgement calls most worth a producer's second opinion.

## Roadmap

- Expert-reviewed rule sets plus a small labelled set of real grooves to measure agreement
- MP3/FLAC decoding; validation on real mixes
- More genres (highlife, afro-fusion), chord/melody generation
- Remote (HTTP) MCP deployment with a browser demo

## Attribution

Mix analysis and the six translation warnings are ported from the author's own [CX Mix Translator](https://github.com/ccokonkwojnr-hue/cx-mix-translator) (MIT).

## License

MIT
