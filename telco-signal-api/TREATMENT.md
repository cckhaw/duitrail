# Telco Signal API: treatment

Style: **Circuit Board** (30 fps, 1920×1080). Language: English only, one subtitle line. Length: about 50 s. Voice: one calm English voice (edge-tts if online, else Kokoro). Source of facts: https://telcosignal.khaw.cc (a sandbox developer portal; synthetic data only; no certification or compliance claimed).

## Facts the film may use (and nothing else)

- One API through which banks and other participants ask a mobile operator a narrow fraud-prevention question about a phone number. Each question is a "signal".
- Every request is authenticated three ways: client certificate (mutual TLS), certificate-bound access token (lives at most 5 minutes), signed request (JWS header).
- Every request carries a consent reference. Numbers are never stored (only keyed hashes).
- Behind the API, several telcos with different interfaces: one CAMARA-style, one proprietary text protocol, one through an aggregator. The platform hides the difference.
- Four results: TRUE, FALSE, UNAVAILABLE, NOT_SUPPORTED. FALSE only on an explicit telco negative. Timeouts and errors are UNAVAILABLE and are not charged. Time budget 2 s.
- Eight signals: SIM swap, device swap, call forwarding, KYC match, number recycling, KYC tenure, device location, device roaming.
- Tagline on the site: "Unknown is not safe". Sandbox banner: "synthetic data only, not approved for live data".
- Not used: pricing (none on the site), any logo or colour of the real site, any claim of compliance, any real phone number.

## Three candidate structures

1. **One request's journey.** A bank's question enters, passes three gates, fans out to three telcos, and comes back as one answer. Clear and linear; risks being a flow chart.
2. **The eight-signal list.** Eight components on one board, lit one by one. Covers the product, but it is a list and has no turn.
3. **The silence.** Same request to three telcos; one answers, one speaks nonsense, one says nothing. The API refuses to guess. Strong idea, thin on context alone.

**Chosen: 1 with the turn of 3, closing on 2 as a pull-out.** The journey gives the context in 24 s; the turn is the moment two of three trace lights go dark and the board answers UNAVAILABLE, not FALSE. The eight signals arrive as the pull-out reveals the board was always built for eight questions. Opening and ending differ from the usual "packet races across a map": we open inside one pad and end on the board's title block printing the product's one rule.

## Logline and arc

A bank asks one question; three telcos answer in three ways; the API only ever says what it knows.

- Setup (0–24 s): the question, the three gates, consent, the fan-out.
- Turn (24–38 s): one clean answer, one garbled, one silent; the board answers TRUE, UNAVAILABLE, UNAVAILABLE.
- Ending (38–50 s): the eight signals light; pull out; title block prints UNKNOWN IS NOT SAFE; the power LED stays on.

## Benchmark

- Learn from: macro PCB photography and assembly drawings (gold sheen, shallow depth of field, designators); the pacing of the library's own Circuit Board demo is not consulted until after this treatment.
- Do not take: any real board layout, logo, part marking or the real site's branding.

## Light colours

Amber = the request (the question travelling). Silver-cyan = the answer coming back. Red appears once only: the malformed answer from Telco B. Silence is shown as copper that stays dark, never red.

## Shots

| # | Time | Frame / angle | Move | Why |
|---|---|---|---|---|
| 1 | 0–3 | Macro on one via and pad, straight down | Locked, then crash zoom out of the pad as light leaves | Hook: something already moving |
| 2 | 3–9 | Medium on three gate pads in series: CERT, TOKEN, SIGNED | Ride the pulse, head on a third | Three checks read as three clicks |
| 3 | 9–14 | Close on a pad CONSENT REF; a second dim pulse stops dead before it | Locked macro hold | Every request needs its own consent |
| 4 | 14–24 | Wide: router chip, three traces to chips A, B, C | Rise while following | Whole length visible; three dialects tagged CAMARA / TEXT / AGGREGATOR |
| 5 | 24–29 | Medium on chip A, answer returns in silver, result pad flashes TRUE | Crash zoom onto the pad | Arrival |
| 6 | 29–33 | Chip B: answer returns, glitches red once, the trace dies | Whip along trace from A to B | Nonsense is not an answer |
| 7 | 33–38 | Chip C: a silk tag "2 S" fills; nothing comes back; the trace stays dark | Locked macro hold, no score | The silence is the turn |
| 8 | 38–44 | Router board, eight footprints light in sweep | Pull-out | The product is eight questions |
| 9 | 44–50 | Whole board, title block, power LED | Continuous pull-out to the title block | Echo: the rule, then the LED |

## Beat sheet and voice (subtitles are the voice lines)

- 0–3: a pad glows; amber leaves it; silk plots SIM SWAPPED? No voice, hum only.
- 3–9: "A bank asks one question about one phone number. It proves who it is three ways: certificate, token, signature." One relay click per gate.
- 9–14: "And every request carries its own consent." The second pulse, with no consent, stops before the pad.
- 14–24: "Behind the API, three telcos speak three different languages. The platform speaks to each in its own."
- 24–29: "When a telco answers clearly, you get true, or false." A silver pulse; pad TRUE.
- 29–33: "When it answers nonsense..." red flash, trace dies.
- 33–38: "...or says nothing, you get unavailable. False only ever means an explicit no." The tag counts to 2 s; copper stays dark; pad UNAVAILABLE.
- 38–44: "Eight signals: SIM swap, device swap, call forwarding, identity match, number recycling, line tenure, location, roaming." One footprint lights per name.
- 44–50: "Unknown is not safe." Title block prints UNKNOWN IS NOT SAFE; under it, small: TELCO SIGNAL API · SANDBOX · SYNTHETIC DATA. LED on.

## Cue map

Tempo 100 BPM, 4/4, bar = 2.4 s, about 21 bars. Hum at 50 Hz (G1), the board's mains. Sections: bars 1–2 hum only; bars 2–6 add soft 16th ticks and a sine bell on each gate; bars 7–10 add pad and kick as the fan-out rises; bars 10–16 beds at full, dropping out entirely at bar 14 for the silence (bars 14–16, hum only); bars 16–21 return with a glockenspiel line that ends on the LED's single bell. Every cut and pad flash lands on a beat; subtitles enter with the voice.

## Sound design

| Section | Bed | Foley | Music |
|---|---|---|---|
| Hook | 50 Hz hum | grain scratch as silk plots | none |
| Gates | hum | two-click relay per gate | ticks and bell enter |
| Consent | hum | a soft thunk where the pulse stops | ticks continue |
| Fan-out | hum + pad | whoosh of light, relay clicks at each chip | kick enters |
| Answers | hum | TRUE: relay + bright bell; garbled: filtered noise burst; silence: nothing | full, then dropped |
| Eight signals | hum + pad | one tick per footprint | glockenspiel line |
| Ending | hum | LED bell | long tone |

Voice leads: bed 15–18 dB under speech. Mix around −16 LUFS before mastering; delivery target −14 LUFS (DIRECTOR.md §1).

## Subtitle and title design

Dark translucent plate in the bottom safe area, one English line (the upper line's place and size: 34 px at 1080p), open-licence sans subset to the characters used. The board prints only key words in silkscreen (CERT, TOKEN, SIGNED, CONSENT REF, TRUE, UNAVAILABLE, 2 S, the eight signal names, the title block). Latin labels in capitals; all lettering is checked against the routed font before building. Title caps at least 60 px.

## Open items

- No voice, music, logos or fonts were supplied: synthesised score, generated voice, no logo.
- ffmpeg 7+ is required for the mux and render; the container has 6.1.
