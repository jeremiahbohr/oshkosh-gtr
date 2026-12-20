# OSHKOSH GTR

An open-world 3D browser sandbox built with Three.js & TypeScript. Cruise **Oshkosh**, drive north on I-41 to **Lambeau North** for game-day tailgating, or fly down to **San Bohr City** on Bohr Bay.

**[Play Oshkosh GTR Online](https://jeremiahbohr.github.io/oshkosh-gtr/)** *(Desktop with keyboard + mouse, or iPad in landscape with touch)*

---

## World Highlights

- **Oshkosh, WI:** Drive across downtown Main Street, check out the **EAA Grounds** aircraft ramp, raise/cruise under the **Fox River Drawbridge**, launch boats from the **Oshkosh Marina** across Lake Winnebago and Lake Butte des Morts, deliver hot pizzas near campus, or sit down for a **Friday Fish Fry**.
- **Lambeau North:** Head up North Jackson to packed parking rows, RVs, free brats on Gordy's grill, cornhole courts, and loud tailgaters wearing cheeseheads.
- **San Bohr City:** Cruise coastal Ocean Strip, dodge five levels of police heat, raid the 3-Story Parking Garage, buy up businesses for passive daily income, hit the Boardwalk Neon Arcade, and tackle the multi-act story campaign.

---

## Saving Your Progress

- **Private Browser Saves:** Saves are stored automatically and privately inside your browser (**IndexedDB**) — no account required.
- **Backups Across Devices:** Open **Pause (`ESC`) → Saved Games** or **Title → Load Game** anytime to **Export Save (`.json`)** or **Import Save (`.json`)**.
- **Anonymous Play Counts:** The online version counts anonymous gameplay events (for example, which areas and minigames get played and for how long) with [GoatCounter](https://www.goatcounter.com) to help improve the game. No cookies, accounts, names, or save data are collected.

---

## Quick Controls

- **Walk / Drive / Boat:** Arrow Keys (`↑ ↓ ← →`)
- **360° Camera Look:** `W A S D` or Right-Click Drag
- **Switch Camera View:** `V` (*Chase*, *Close*, *Hood / First-Person*)
- **Enter Vehicle / Board Boat / Enter Building / Talk / Sit / Buy:** `E` or `F`
- **Attack / Fire / Throw:** Left Click or `J` (`Tab`, Scroll Wheel, or `1–8` to swap weapons)
- **Sprint / Nitro Boost / Handbrake Drift:** `Shift` / `Space`
- **Lane Assist Toggle:** `L`
- **Phone & Campaign Contracts:** `P`
- **City Map & Click-to-Drop GPS Pin:** `M`
- **Live Radio:** `R` / `Shift+R` (`0` / `Shift+0` mute)
- **Sun / Rain / Snow Weather Toggle:** `K`
- **Command Guide & Saves:** `H` (Guide) • `ESC` (Pause & Save)

### Touch (iPad and phones)

- **Move / Drive:** left-thumb joystick (it appears wherever your thumb lands in the lower-left)
- **Look Around:** drag a finger anywhere on the 3D view
- **Buttons (lower-right):** `ATTACK` (hold), `USE` to interact or enter vehicles, `SPRINT` / `NITRO` (hold), `AIM` toggle on foot, `DRIFT` (hold) in vehicles, `WEAPON` cycle, `CAM` view, `MAP` city map
- **Phone, Map, Guide, Save, Radio:** tap the buttons in the top-left bar (icons only on phones)
- **Clear the screen:** tap `HIDE` in the top-right corner to hide everything except the touch controls; tap `HUD` to bring it back

### Game Controller (Xbox / PlayStation style)

Plug in a controller and press any button to wake it up.

- **Move / Steer:** left stick • **Look Around:** right stick • **Camera View:** click right stick
- **On Foot:** `RT` attack • `LT` aim • `A` / `✕` sprint (or click left stick)
- **Driving:** `RT` gas • `LT` brake / reverse • `A` / `✕` nitro • `B` / `◯` drift • `X` / `▢` fire
- **Enter / Exit / Interact:** `Y` / `△` • **Weapons:** `LB` / `RB`
- **Pause & Save:** `Start` / `Options` • **Map:** `Back` / `Share` • **D-pad:** up phone, down lane assist, left / right radio
- **Menus:** d-pad or left stick to move, `A` / `✕` to pick, `B` / `◯` to close

---

## Run Locally

Requires **Node.js 22+**.

```bash
npm install
npm run dev
```

For production build:

```bash
npm run build
```

---

## Credits

- 3D Character, Vehicle, Suburban House, Commercial Building & Market `.glb` models: **Kenney Assets (CC0 1.0 Universal)**.
