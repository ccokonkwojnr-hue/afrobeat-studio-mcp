# Genre rules: review checklist

The rules in `src/groove/genres.ts` are an **encoding of commonly described conventions, not ground truth**. This file lists the judgement calls most likely to be wrong, so a producer can confirm or correct them. After changing a rule, run `npm test` and `npm run eval`.

For each line: mark **keep**, **change to ___**, or **remove**.

## Afrobeats
| Rule | Current value | Question |
|---|---|---|
| tempo | 90–115 BPM | Does this cover the range you actually produce in? Slower or faster sub-styles? |
| kick_syncopation | ≥ 30% of kicks off the quarter grid | Too strict or too loose? |
| kick_clear_of_backbeat | no kick on beats 2 and 4 | Do you ever put a kick there deliberately? |
| backbeat | snare on 2 and 4 | Is the snare/clap pattern more varied (ghost notes, late 4)? |
| hat / shaker density | 8–16 hits per bar | Is the shaker really near-continuous 16ths? |
| swing | 0–20% of a 16th | What swing do you use in FL Studio? |
| bass_root | tonic on beat 1 | Does your bass really land on the root on beat 1? |

## Amapiano
| Rule | Current value | Question |
|---|---|---|
| tempo | 105–118 BPM | Does it need to be tighter or wider? |
| logdrum_present / syncopated | 3–8 hits per bar, ≥ 50% off-beat | Is this the right density and feel? |
| logdrum_root | tonic on the downbeat | Does the phrase resolve there? |
| shaker_density | 12–16 per bar | Right for the shaker pattern? |
| swing | 10–40% | Too wide? |
| not modelled | log-drum glide, piano chords, vocal chops | Which matters most to add? |

## Afro house
| Rule | Current value | Question |
|---|---|---|
| tempo | 116–128 BPM | Right band? |
| kick_four | four on the floor | Always, or sometimes broken? |
| offbeat_openhat | open hat on every off-beat 8th | Always? |
| perc_present | 2–8 per bar | Right? |

## Missing genres or rules you would add
- 
