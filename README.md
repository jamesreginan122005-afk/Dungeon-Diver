# Dungeon-Diver

A medieval top-down dungeon shooter built from scratch with WebGL2. Dive through 3 stages of randomly generated rooms, fighting undead knights, skeleton archers and sorcerers. Hide behind stone pillars, break crates for mana and health, find new guns, and defeat the Bone Champion, the Grave Marksman and the Arch Sorcerer to win.

Written in plain JavaScript with no frameworks, libraries or image files. All art is drawn in code and all sound is synthesised.

## How to run

Download all the files into one folder and open `index.html` in a desktop browser with WebGL2. A keyboard and mouse are required.

## How to play

The game has 3 stages of 3 rounds each (1-1 to 3-3). Explore the rooms of each round. Doors lock while enemies are alive. Find the portal room to reach the next round. Each stage ends with its own boss.

| Action | Control |
|---|---|
| Move | WASD or arrow keys |
| Aim and shoot | Mouse, hold left button |
| Dash (brief invulnerability, 1.2 s cooldown) | Space |
| Take a weapon / swap weapons | E |
| Pause | P or Esc |

## Menus and settings

The main menu shows a random room with frozen enemies behind **Start** and **Settings**. Pausing lets you resume, change settings or return to the main menu.

| Setting | Effect |
|---|---|
| Music volume | Background tune |
| SFX volume | Shots, hits, pickups and warnings |
| Cursor sensitivity | Crosshair speed (the mouse pointer is locked to the game while playing) |

The screen shows HP, armour and mana bars with icons, and your two weapon slots are at the bottom left.

## Game rules

- **Health and shield:** damage hits the shield first. The shield recharges after 4 seconds without damage.
- **Energy:** most weapons use energy. Defeated enemies drop energy orbs, and sometimes hearts. With too little energy, you fire the free pistol shot.
- **Orbs:** energy and health orbs fly to you when you are within 2 tiles, or from anywhere once the room is cleared.
- **Stone pillars:** indestructible. They block movement and all projectiles, so use them as cover.
- **Wooden crates:** block movement and projectiles until destroyed. Your shots, enemy shots and charge attacks all break them. They may drop energy (ammo) or a heart.
- **Chest room:** holds a new weapon. You can carry two.
- **Bosses:** rounds 1-3, 2-3 and 3-3 end with a boss. Defeat the 3-3 boss to win.
- **Scaling:** enemy health rises each round, and early rounds add more rooms.

### Weapons

| Weapon | Energy | Behaviour |
|---|---|---|
| Spark Pistol | 0 | Steady single shot |
| Scatter Gun | 4 | Five-pellet spread |
| Needle SMG | 1 | Very fast, less accurate |
| Frost Cannon | 6 | Slow, large, heavy damage |

### Enemies
|---|---|
Each fight room has 1-3 undead knights, 1-3 skeleton archers and 1-2 sorcerers. Rooms in rounds 1-2, 2-2 and 3-2 also have one death knight.

| Enemy | Behaviour |

| Undead knight | Chases you (melee) |
| Skeleton archer | Keeps its distance and shoots arrows |
| Sorcerer | Casts a homing orb, slower than you. Each sorcerer has at most one orb at a time. It fades after 5 seconds or when it hits cover |
| Death knight | Only on rounds 1-2, 2-2 and 3-2. Marks your tile in red, pauses, then charges there in a straight line for 2 damage. Pillars stop the charge; crates are smashed |

### Bosses

A yellow **!** appears above a boss before its special attack.

| Round | Boss | Attacks |
|---|---|
| 1-3 | Bone Champion | Melee only. Marks a path, then lunges until it hits a wall or pillar, for 2 damage. Every 4th attack summons 3-5 undead knights (at most 10 mobs in the room) |
| 2-3 | Grave Marksman | Fires a rapid stream of arrows. Special: three volleys in a row (spread, wide fan, tight). Aim lines follow you, lock in red, then fire giant arrows (2 damage) |
| 3-3 | Arch Sorcerer | Alternates a ring of bullets and an aimed burst. Special: summons three homing OR-gate shaped bolts |

### Minimap

White is your room, yellow the chest, red the portal or boss, blue a visited room and grey an unvisited one.

## Project structure

| File | Contents |

| `index.html` | Page, canvas, status bars and menus |
| `game.js` | Renderer, sprites, dungeon generation, game logic, sound, menus and input |
| `README.md` | This documentation |

## Technical design

- **Batched rendering:** all shapes in a frame go into one dynamic vertex buffer (position, color, UV) and are drawn with one `drawArrays` call.
- **Shaders:** the vertex shader converts 800 x 600 game coordinates to clip space. The fragment shader uses UV distance with `smoothstep` to make circles.
- **Sprites:** characters are 8 x 8 text grids in the code, drawn as colored quads.
- **Sound:** music and effects are synthesised with the Web Audio API.
- **Dungeon generation:** a random walk on a 5 x 5 grid creates connected rooms. The last room created holds the portal.
- **Game loop:** fixed 1/120 s physics steps driven by `requestAnimationFrame`.
- **Collision:** bullets and enemies use circle distance checks. Walls clamp positions. Pillars and crates use square overlap checks, and enemies slide around them. Seven room layouts are mirrored from quarter templates.
- **States:** title, playing, paused, game over and victory.
Each fight room has 1-3 undead knights, 1-3 skeleton archers and 1-2 sorcerers. Rooms in rounds 1-2, 2-2 and 3-2 also have one death knight.

| Enemy | Behaviour |
