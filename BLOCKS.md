# Block diagrams: B-Chain-EQ.WBSps.ca

Written from `blocks.json` by `tools/block_diagrams.py`; do not edit by hand. Solid lines: audio or data. Dotted lines: side chain or control.

## M419B B-Chain EQ

Read from: [rust/src/lib.rs](rust/src/lib.rs)

```mermaid
flowchart LR
    M419B__design[["BELL DESIGN"]]
    M419B__bells["31 THIRD OCTAVE BELLS"]
    M419B__design -.-> M419B__bells
    M419__noise_switch --> M419B__bells
    M419B__bells --> M419__delay
    M419__noise_switch["M419 · NOISE SWITCH"]:::outside
    M419__delay["M419 · OUTPUT DELAY"]:::outside
    classDef outside stroke-dasharray: 4 4
```

| Block | Role | What it does | Parameters |
|---|---|---|---|
| BELL DESIGN | control | 31 third-octave gains, clamped to +/-12 dB; flat bands and bands above 0.45 x rate get no section | – |
| 31 THIRD OCTAVE BELLS | filter | Cascade of magnitude-matched bells, 20 Hz to 20 kHz, one third octave wide, one chain per output; state kept on change | – |

45 parameters of this profile are held by the blocks of M419.
