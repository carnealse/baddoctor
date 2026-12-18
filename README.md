# Bad Doctor

Three panels. Eleven doctors. Zero medical qualifications. A party game with original medical comedy, illustrations and characters. All treatment text is fictional.

## Get a table running

Use Node.js 22 or 24. Extract the ZIP and double-click **Start-Bad-Doctor.cmd** on Windows, or run the following from the extracted folder on any desktop OS.

```sh
node play.mjs
```

The server is already built. No npm install, paid service or API key is needed to play.

1. Open [the local game](http://localhost:3000) on the host.
2. Pick **Host**, enter a display name, choose a doctor and select **Family 10+** or **Unhinged 18+**. Hit **Create room**. The host takes the first seat and judges the opening round.
3. On the same trusted network, have each friend open the host's **Same Wi-Fi** URL printed in the terminal. On a phone, localhost points to that phone, so use the host's IP address. Choose **Join** or **Watch**, enter the room code and a name. Adult rooms ask joining players and watchers to confirm their age.
4. Pick a target of **3, 5 or 7** points and start with **3–6** occupied seats. **Add bot** fills a seat. Remove a lobby bot to free its chair for a friend. Watchers take no seats and can arrive mid-game.
5. Leave the terminal running. Stopping the server clears its in-memory rooms.

If your router lists several networks, choose the address on the network your other devices use. A guest Wi-Fi network may isolate devices. A firewall may also block incoming connections. Use the private LAN only. The included HTTP server has no TLS or account system. Keep it off the public internet. To listen only on this computer, set HOST to 127.0.0.1 before starting. To use another port in PowerShell, run the following.

```powershell
$env:PORT = "3030"
node .\play.mjs
```

Use a current browser with hardware acceleration and WebGL for the animated 3D room. A simplified table remains available without WebGL. Use portrait orientation on a phone, swipe the hand horizontally and tap the strip to enlarge it.

## Menu and packs

Open **Menu** beside **How to play** to change **Music**, **Hospital Announcements** or **Sound FX**. The speaker button mutes everything and preserves those settings. If the browser blocks autoplay, click anywhere on the sign-in screen or start typing your name.

Music and announcements play only on the main sign-in screen, including Host, Join and Watch. Both stop as soon as you enter a room. Music plays at 50% gain and fades to 10% during announcements. The first announcement starts after a random 10 to 30 seconds. Each new wait begins when the previous clip ends. Clips shuffle without repeats until all have played.

Put songs in `audio/songs` and announcements in `audio/announcements`. The server scans both folders at startup for MP3, WAV, OGG and M4A files. After changing the files, restart the server and reload the page. No rebuild is needed.

Pick a mode on the sign-in form to choose packs for that game. You can also edit either mode under **Menu → Load packs**. The two lists are saved separately in this browser. Switching tabs in the menu edits a preset without switching the game mode.

- **Family** offers only 10+ cards. The server filters out any other rating.
- **Unhinged** starts with just Default 18+. You can add either rating of any pack, including 10+ by itself. **Select all** explicitly includes 10+ cards. The room stays adults only.
- For a Christmas game, check the Christmas pack you want and uncheck Default. Leaving everything unchecked loads Default 10+ for Family or Default 18+ for Unhinged.
- The host chooses the packs for the whole room. Test Lab follows the same settings. The in-game menu shows the packs in play. Rematches keep those packs.

## Pick a doctor

Choose any portrait at sign-in or open **View in 3D**. Drag the model or focus it and press the left and right arrow keys. Choose a doctor to use that portrait and seated model in the game. Without WebGL the directory shows the portrait instead.

The five new staff members are Dr. Grim, Dr. Snakes, Dr. Acula, Dr. Plague and Dr. Spin. Their names are working labels pending trademark clearance. The six original doctors remain available.

## Play a round

1. The **doctor** reads the symptom aloud. For example, “I see you’ve lost your voice.”
2. Use **Draw 3 causes**. Only the judge sees these three possible explanations. Pick one to read as the **patient**. “I screamed through the entire roller coaster line.”
3. The other players each give the **doctor’s terrible advice**. “Next time, save some for the actual ride.” Everyone starts with five random printed treatments. You keep every card until you play or swap it, including when you become the judge. Tap any card for a private preview. Once per round before submitting, tap **Rx** and confirm **Discard & draw** to replace the selected card in the same slot. Cancel keeps the card. A swap leaves your turn open. Select a card and press **Play treatment** to submit it face down and automatically refill the slot. The judge reveals the anonymous endings one at a time and awards a point for the funniest.
4. **Next round** passes the job clockwise. The first to the target wins. **Case files** holds the winning comics for this match. **Play again** resets scores and history.

### Prescription draws

| Draw | Random printed card | Case match | Blank Rx |
| --- | ---: | ---: | ---: |
| Opening hand | 100% | 0% | 0% |
| Replacement after playing | 95% | 0% | 5% |
| Once per round Rx swap | 75% | 20% | 5% |

A single roll determines each draw. The 20% match looks for the exact patient comeback first, then another treatment on that topic without a reply link. If both are unavailable, you get a random printed card. Random draws can come from any topic. A regular swap excludes the current exact comeback. A printed treatment cannot return after anyone plays it in this match, win or lose. Nobody can draw a card in another hand or a card discarded this round.

Each doctor can hold one **Blank Rx** at a time. Everyone can hold one simultaneously. If you already have one or are on cooldown, the 5% goes to the random pool. A blank can stay in your hand as long as you like. If you swap it away, the next one cannot arrive before three rounds have passed since the draw. Playing one blocks the immediate replacement and the next three full rounds. Play one in round 2 and your next eligible round is 6.

Select a **Blank Rx** during your treatment turn, type up to 90 characters and choose **Preview**. You can edit before pressing **Play treatment**. Your draft stays on your device and resets if you refresh or change seats. The line is revealed anonymously with the other treatments. Winning lines are saved in Case files. Tap a comic to enlarge it, especially on small screens. Family mode has a basic word filter. Play with people you trust.

Refresh the same tab to reconnect. A player leaving through the exit control gives their active seat to a bot. If someone disappears, the host can release their seat after 90 seconds. Another seated player can take over an absent host. Refreshing keeps the tab's seat token, so use a separate device or a fresh tab for a new seat. Close or leave inactive games. Rooms expire after six hours without activity.

## Solo testing

Select the deck on the home screen, open **Test lab** and click **Simulate 6 players**. It starts an isolated six-seat table with all five new doctors and one original doctor. Your pick takes the first seat.

- **1–6** switches the controlled seat. **Watch mode** returns the public projection without hands or unrevealed symptom options.
- **Auto** runs the other seats. Watching with Auto on lets the entire match play out. Bots choose from their printed treatments and leave blank prescriptions for a human to write.
- Turn Auto off for full manual control. **Step** carries out one legal action, including for a seated human in this private test room.
- Collapse the bar to check the ordinary layout. **End test** exits the simulation. A live room cannot accept view switches or debug commands.

## Add cards

The game includes 1,745 printed cards. Both original default decks are unchanged.

| Bank | 10+ | 18+ | Total |
| --- | ---: | ---: | ---: |
| cards/symptoms.json | 77 | 105 | 182 |
| cards/causes.json | 116 | 172 | 288 |
| cards/treatments.json | 310 | 381 | 691 |
| cards/christmas.json | 292 | 292 | 584 |
| **All cards** | **795** | **950** | **1,745** |

Each Christmas rating has 24 symptoms, 48 causes and 220 treatments. Its card numbers start at 10000. Keep IDs unique across all files. To add a new theme, define the available ratings in **packs.ts**, register its JSON in **server/rules.ts**, add the filename to the deck loader in **build.mjs**, and rebuild the client and server. The menu groups packs by theme. Card text stays on the server.

Append a JSON object to the appropriate array. Give it a unique ID, the exact rating, a lowercase topic and up to 96 characters of printed text. For example, the next Family treatment could be

```json
{"id":"tF311","rating":"10+","topic":"voice","text":"Hire a goose to answer the phone."}
```

Begin IDs with `s` for symptoms, `c` for causes or `t` for treatments. Follow with `F` for Family or `U` for Unhinged and a number. Restart the server to validate and load your edits.

- Symptoms rotate by topic. The game treats `ear` and `ears` as the same topic.
- For each symptom, the judge draws three different causes from the same rating. The game offers two topic matches and one general cause tagged `any` when available. General causes fill gaps for topics with few specific causes. Every symptom needs at least three eligible causes in total.
- General treatments tagged `any` can appear in any random draw for their rating. Use a specific topic to make a treatment eligible for a topic match on a swap. To make a direct comeback, add an optional `replyTo` with a cause ID of the same rating and topic. A general cause uses the symptom topic when looking for a matching treatment. If no match is available, the swap draws a random treatment.
- Keep at least 220 printed treatments per independently selectable pack and rating. Six seats playing to seven points can use 185 plays, 30 held cards and five current discards.
- **cards/prescriptions.json** defines the Blank Rx templates, draw percentages, cooldown and write-in limit. These templates are separate from the printed deck. Keep the two percentages at a combined 100 or below and the write-in cap between 1 and 90.

## Character art and models
 
![Dr. Grim, Dr. Snakes, Dr. Acula, Dr. Plague and Dr. Spin](models/Doctor-Lineup.png)

The menu illustration is **static/ward.png**. The sign-in portraits are in **static/night.webp** and **static/faces.webp**. **shared.ts** holds staff names, short bios and the display order. Keep numeric IDs stable for saved selections.

The **models** folder contains one seated GLB per new doctor. Use Blender’s **File → Import → glTF 2.0**. Each model has nine mesh parts parented at their pivots. The game animates these parts in code. The exports have no skeletal animation or standing pose.

**client/night.ts** defines the new character geometry. The game builds the table and the directory from the same model definitions. **npm run build** regenerates the GLBs, fabric map and baked shading using **export-models.mjs**, **fabric.mjs** and **bake.ts**. Save any external edits under a different name because rebuilding replaces the exports. Blender edits do not automatically change the game.

## Source and verification

- **server/rules.ts** manages phase transitions, roles, shuffling, bot decisions, scoring and per-viewer filtering.
- **server/api.ts** authenticates seats and runs version-checked updates. **server/local.ts** serves static assets and uses server-sent revision hints plus periodic authenticated refreshes. The hints contain only revision numbers. The printed decks and raw room data stay on the server.
- **client/game.ts** implements the lobby, HUD, controls, history and session recovery. **client/ward.ts** controls the Babylon.js camera, lights, shadows and card animations. **client/sculpt.ts** builds meshes, **client/staff.ts** rigs the doctors, and **client/theatre.ts** creates the furniture and props. The interactive 3D models sit over a fixed illustrated ward background. **client/icons.ts** contains the custom interface graphics.
- **static/** holds the playable client, local art, styles and fonts. **play.mjs** is the built Node server. **licenses/** contains Babylon.js and font notices.
- **test/rules.ts** exercises score rotation, consent, seat limits, privacy, deck separation, bot control and concurrent moves. **test/network.mjs** starts the packaged server on loopback and runs six clients and a watcher.

Only source changes require the development tools. From this folder run the following with an internet connection for the initial npm install.

```sh
npm ci
npm run check
npm run build
npm test
npm start
```
