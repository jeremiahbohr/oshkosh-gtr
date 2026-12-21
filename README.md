# OSHKOSH GTR

An open-world 3D browser sandbox built with Three.js & TypeScript. Cruise **Oshkosh**, drive north on I-41 to **Lambeau North** for game-day tailgating, or fly down to **San Bohr City** on Bohr Bay.

**[Play Oshkosh GTR Online](https://jeremiahbohr.github.io/oshkosh-gtr/)** *(Desktop with keyboard + mouse, or iPad in landscape with touch)*

---

## World Highlights

- **Oshkosh, WI:** Drive across downtown Main Street, climb into one of six planes on the **EAA Grounds** ramp and fly over the city, raise/cruise under the **Fox River Drawbridge**, launch boats from the **Oshkosh Marina** across Lake Winnebago and Lake Butte des Morts, hang out on the **Fox Valley Campus** quad by the Tri Delt house and Weber Hall (and knock the furniture around the lecture hall), deliver hot pizzas near campus, or sit down for a **Friday Fish Fry**.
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
- **Lane Assist Toggle:** `L` (in a boat on the Fox River it steers you around the river's bends when you aren't steering)
- **Phone & Campaign Contracts:** `P`
- **City Map & Click-to-Drop GPS Pin:** `M`
- **Live Radio:** `R` / `Shift+R` (`0` / `Shift+0` mute)
- **Sun / Rain / Snow Weather Toggle:** `K`
- **Command Guide & Saves:** `H` (Guide) • `ESC` (Pause & Save)

### Flying (EAA Grounds planes)

Walk up to any of the six planes on the EAA museum ramp and press `E` (or `USE`).

- **Throttle:** `↑` / `↓` (or push the stick forward / back). The throttle stays where you leave it.
- **Steer on the ground / bank and turn in the air:** `←` / `→` (or stick left / right)
- **Climb:** hold `Space` or `W` (touch: `CLIMB`). Once the speedometer says **HOLD CLIMB!**, holding it lifts you off.
- **Dive / descend:** hold `Shift` or `S` (touch: `DIVE`). Near the ground the nose flattens out by itself, so holding `DIVE` lands you gently.
- **Let go** and the plane levels its wings and holds altitude. Fly too slowly and it stalls and drops its nose.
- **Get out:** land, slow down, then `E` / `USE`. Hitting a building or the ground nose-first wrecks the plane; a new one waits back at EAA.
- **Rooftop landings:** flat roofs work like the ground. When the HUD shows **ROOF: HOLD DIVE**, a flat roof you can reach is straight ahead: hold **DIVE** (Shift / S / touch DIVE) and the landing assist takes over. It glides down to a spot just past the near edge, lines up along the roof, slows to approach speed, flares and sets the plane down. Letting go of DIVE while still high, a hard turn, or **CLIMB** hands the plane back to you. You can still land by hand: come down onto the roof from above, gently and level. A plane a few feet low at the near edge catches the lip and rides up onto the roof; any lower and flying into the side of a building still wrecks it. Pitched house roofs and curved or pointed tops can't be landed on, and fast planes need longer roofs.
- **On the roof:** a rooftop touchdown closes the throttle and the brakes hold whenever the throttle is closed, so the plane stops before the far edge. Rolling to an edge too slow to fly, the wheels stop at the edge unless you're on a takeoff run (throttle above about 60%). Get out and walk around; taller parts of the building block you, and walking off an edge drops you to the street (a long fall hurts). Take off again with full throttle and CLIMB along the roof, or roll off the edge: fast enough and you fly, too slow and the nose drops until you pick up speed.

### Touch (iPad and phones)

- **Move / Drive:** left-thumb joystick (it appears wherever your thumb lands in the lower-left)
- **Driving a car or a boat by touch:** push up for gas and down to brake; steering only starts once your thumb moves clearly sideways and builds up smoothly. With Lane Assist on, the car follows the street and keeps its lane when you aren't steering, and the help fades out as you steer harder
- **Look Around:** drag a finger anywhere on the 3D view
- **Buttons (lower-right):** `ATTACK` (hold), `USE` to interact or enter vehicles, `SPRINT` / `NITRO` (hold), `AIM` toggle on foot, `DRIFT` (hold) in vehicles, `WEAPON` cycle, `CAM` view, `MAP` city map
- **In a plane:** the stick sets throttle and turns; the big `CLIMB` button and `DIVE` above it replace the weapon buttons
- **Phone, Map, Guide, Save, Radio:** tap the buttons in the top-left bar (icons only on phones)
- **Clear the screen:** tap `HIDE` in the top-right corner to hide everything except the touch controls; tap `HUD` to bring it back

### Game Controller (Xbox / PlayStation style)

Plug in a controller and press any button to wake it up.

- **Move / Steer:** left stick • **Look Around:** right stick • **Camera View:** click right stick
- **On Foot:** `RT` attack • `LT` aim • `A` / `✕` sprint (or click left stick)
- **Driving:** `RT` gas • `LT` brake / reverse • `A` / `✕` nitro • `B` / `◯` drift • `X` / `▢` fire
- **Flying:** `RT` / `LT` throttle up / down • left stick to turn • `B` / `◯` climb • `A` / `✕` dive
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
