# TinyPulse-412 Devpost Submission

## Elevator pitch

TinyPulse-412 is a pocket chiptune synth and precision metronome built around the 8-pin ATtiny412, paired with an interactive KiCad PCB inspector and a live register-level hardware simulator. It turns a small embedded design into an auditable bench artifact with firmware math, power budgeting, BOM evidence, and digest-stamped exports.

## Links

- Live demo: [https://aariv.xyz/tinypulse-412/](https://aariv.xyz/tinypulse-412/)
- Repository: [https://github.com/draarivpatel-ui/tinypulse-412](https://github.com/draarivpatel-ui/tinypulse-412)

## 60-second judge demo script

0. **One click, 0 to 30 seconds:** Open the live demo and press **Run 30s Judge Demo** above the fold. The page drives the lab through five edits (prescaler, mode, OLED brightness, buttons held, tamper check) and prints each engine result into the **Live proof** card, then restores the settings. The steps below explain the same panels by hand.

1. **0 to 8 seconds:** Open the live demo. Point out the fabrication-status warning first: the project honestly says the copper is **not fabrication-ready** because split power/ground islands must be rerouted before the Gerber zips are uploaded.
2. **8 to 18 seconds:** In the **Interactive 2-Layer PCB Layout Inspector**, change **Solder Mask Finish**, toggle **F.Cu (Top Copper)** or **B.Cu (Back Copper)**, and click net buttons such as **VDD (+3V)**, **GND**, and **PA3 / PWM** to highlight the canvas traces.
3. **18 to 30 seconds:** In the **Live ATtiny412 Register & Audio Simulator**, click **Enable WebAudio Synth**, then press **Press SW1 (PA6): Step Pitch Note** and **Press SW2 (PA7): Cycle BPM Tempo**. Point to the OLED canvas, D1 and D2 indicators, `TCA0.SINGLE.CMP0`, and `PORTA.DIR / OUT` changing with the simulated hardware.
4. **30 to 42 seconds:** In the **ATtiny412 Register Tuning & Power Budget Lab**, choose a note in **Note**, click a **DIV** CLKSEL chip, and move the **BPM**, **OLED**, or **LED duty** sliders. Show the quantized output, cents error, mode current, and CR2032 runtime update together.
5. **42 to 52 seconds:** Scroll to the register comparator table and pitch chart. Click a row or chart point to load that exact note and prescaler into the simulator rather than rounding to the nearest scale note.
6. **52 to 60 seconds:** Press **Verify Digest**, then **1-Unit Tamper Demo**, to show the SHA-256 proof catch a single-unit edit. Finish with **Run Self-Tests** and the 29 deterministic in-page checks.

## Inspiration

Small microcontrollers can feel invisible: the proof usually sits in separate schematic, PCB, firmware, BOM, and spreadsheet files. TinyPulse-412 was inspired by the Hack Club 8-Pin Grant constraint and by the idea that an 8-pin chip can be both a real musical instrument and a transparent teaching artifact.

## What it does

TinyPulse-412 designs a CR2032-powered ATtiny412 board that plays pentatonic chiptune notes and metronome clicks through a piezo transducer, displays status on an SSD1306 OLED header, multiplexes two buttons and two LEDs onto two pins, and exposes UPDI programming through a header or SOIC-8 clip area. The web page renders the KiCad copper and silkscreen layers, simulates registers, audio, buttons, LEDs, and the OLED, computes exact TCA0 compare values, models CR2032 runtime, renders the verified BOM, and exports digest-stamped JSON, CSV, Markdown, and share links.

## How we built it

The hardware side uses KiCad 8 schematic and PCB files, generated RS-274X Gerbers, a DigiKey and OSH Park BOM, OpenSCAD enclosure CAD, and bare-metal AVR-GCC C11 firmware. The web workbench is dependency-free HTML, CSS, and JavaScript. `attiny-lab.js` is a UMD module shared by Node and the browser, implementing the register math, power model, canonical JSON, SHA-256 proof, CSV escaping, and fail-closed `#tplab=` state codec.

## Challenges

The design pushes an 8-pin MCU hard: hardware I2C, timer-generated audio, multiplexed inputs and LEDs, a coin-cell power budget, and a clipped programming workflow all share very few pins. The web simulator had to mirror firmware behavior instead of becoming a decorative demo. Most importantly, the static copper audit found real layout defects, so the project now presents the board as evidence and simulation work while clearly warning that it is not fabrication-ready.

## Accomplishments

- A complete 8-pin ATtiny412 synth and metronome concept with firmware, schematic, PCB, enclosure, BOM, and generated manufacturing artifacts.
- A live browser simulator that connects canvas PCB inspection, WebAudio, register readouts, button multiplexing, OLED behavior, and lab state.
- Exact TCA0 register calculations for 17 notes across 6 silicon prescalers, with cents-error visualization.
- A CR2032 power model that includes OLED brightness, LED duty, metronome rate, TDM scanning, and held buttons.
- Deterministic digest-stamped proof exports, a hostile-input-resistant share codec, and 29 in-page self-tests.
- Honest fabrication-status disclosure instead of overstating the current board layout.

## What we learned

Hardware credibility comes from traceability. When the simulator traces mirror the KiCad segments, the BOM matches the rendered table, the register formulas match firmware constants, and the same digest appears in every export, a judge can follow the evidence instead of taking the demo on faith.

## What's next

The next step is to reroute and independently revalidate the split copper islands before fabrication. After that, priorities are flashing the firmware to physical hardware, measuring real current draw, refining the enclosure fit, adding more scales and rhythms, and documenting the UPDI programming workflow with photographs.

## AI-assistance disclosure

This project was created by Aariv Patel with AI-assisted pair programming used for drafting, debugging, and test review. The author inspected the implementation, edited the behavior, and remains responsible for the submitted work.

## Local verification

Exact local test command from the README and CI workflow:

```sh
node --test
```

Node 22 is used in CI. The firmware build command is `make -C firmware all` when `avr-gcc` is installed, but it is separate from the Node verification suite.

`node tools/shots.mjs` (optional, needs Google Chrome) replays the judge demo in headless Chrome, checks the proof lines against the lab module, and re-captures the screenshots in `docs/`.
