/* Languages: English and Hungarian (magyar). The interface is written in English in the code. In Hungarian, every text
 * that appears on screen (also later, when panels redraw, and in tooltips) is looked up in the dictionary below.
 * House data is never translated: room, level and house names stay as typed.
 * Patterns: {} stands for any text (a number, a name…); what it stands for is translated too when it is in the dictionary.
 * Changing the language saves the choice and reloads the page (the house is saved first). */
(function (HD) {
  'use strict';
  const KEY = 'hd.lang';
  let lang = 'en';
  try { lang = localStorage.getItem(KEY) || ((navigator.language || '').toLowerCase().startsWith('hu') ? 'hu' : 'en'); } catch (e) { /* private mode */ }
  if (lang !== 'hu') lang = 'en';
  HD.lang = () => lang;
  HD.setLang = (l) => { try { localStorage.setItem(KEY, l); } catch (e) { /* private mode */ } window.dispatchEvent(new Event('pagehide')); location.reload(); };

  const HU = {
    // ---- Roof tab, Cut tool, drawn floors
    'The edges cross each other; the floor may look wrong in 3D.': 'Az élek keresztezik egymást; a padló 3D-ben hibásan jelenhet meg.',
    'Draw floor': 'Födém rajzolása', 'Roof window': 'Tetőablak', 'Roof cutout': 'Tetőkivágás', 'A roof window': 'Tetőablak', Cutout: 'Kivágás', 'Open cutout': 'Nyitott', Shape: 'Forma', Right: 'Jobb',
    'The roof from above: shape, ridge, cutouts and roof windows': 'A tető felülnézetben: forma, gerinc, kivágások és tetőablakok',
    'Draw new ones with Draw floor (B), cut holes with Cut (C).': 'Újat a Födém rajzolása (B) eszközzel rajzolhat, nyílást a Kivágás (C) eszközzel vághat.',
    'Click a floor slab or floor opening to change it.': 'Kattintson egy födémre vagy födémáttörésre a módosításhoz.',
    'Click the corners of the floor slab.': 'Kattintson sorban a födém sarkaira.',
    'Lines run straight or at 45° (Shift: any angle); type a length in cm and press Enter for an exact side.': 'A vonalak egyenesen vagy 45°-ban futnak (Shift: bármilyen szög); pontos oldalhoz írja be a hosszt cm-ben, majd Enter.',
    'Click the first corner or press Enter to finish.': 'Befejezés: kattintson az első sarokra, vagy nyomjon Entert.',
    'Click the corners of a shape, then the first one again, to cut it out of the floor.': 'Kattintson egy forma sarkaira, végül újra az elsőre, hogy kivágja a födémből.',
    'To split a floor or wall in two: click one side, double-click the other.': 'Födém vagy fal kettévágásához: kattintson az egyik oldalára, majd kétszer a másikra.',
    'Click on the roof to place a roof window.': 'Kattintson a tetőre a tetőablak elhelyezéséhez.',
    'Drag a square handle to resize the roof, the round one to shift the ridge.': 'A négyzetes fogantyúkkal méretezheti a tetőt, a kerekkel eltolhatja a gerincet.',
    'Click a cutout to change it.': 'Kivágás módosításához kattintson rá.', 'In 3D, drag the cones for the heights.': '3D-ben a kúpok húzásával állíthatók a magasságok.',
    'Click the corners of a shape on the roof, then the first one again, to cut it out.': 'Kattintson egy forma sarkaira a tetőn, végül újra az elsőre, hogy kivágja.',
    'Back to the whole roof': 'Vissza a teljes tetőhöz', 'Filled with': 'Kitöltés', 'Nothing (open to the sky)': 'Semmi (nyitott az ég felé)', 'Sizes are measured in the plan, seen from above.': 'A méretek alaprajzi méretek, felülnézetben.',
    'Gable (two slopes)': 'Nyeregtető (két lejtés)', 'Hip (slopes on all four sides)': 'Kontytető (mind a négy oldalon lejt)', 'Single slope': 'Félnyeregtető', Flat: 'Lapostető',
    'Roof height': 'Tető magassága', 'Height of the high side': 'A magas oldal magassága', 'Height of the low side': 'Az alacsony oldal magassága', 'High side': 'Magas oldal', 'Ridge off the middle': 'Gerinc eltolása középről',
    'Overhang all around': 'Túlnyúlás körben', 'Roof surface': 'Tetőfelület', 'Add a cutout': 'Kivágás hozzáadása', 'Add a roof window': 'Tetőablak hozzáadása', 'A roof cutout': 'Egy tetőkivágás', 'A floor area': 'Egy födém',
    'Drag to move the whole roof': 'Húzza a teljes tető mozgatásához', 'Drag to move the ridge sideways (it stops in the middle)': 'Húzza a gerinc oldalirányú eltolásához (középen megáll)',
    'Make it a plain rectangle': 'Legyen egyszerű téglalap', 'Change its shape (add corners)': 'Forma módosítása (új sarkok)', 'Drag a square corner to move it, or a round handle in the middle of a side to add a corner there.': 'Húzzon egy négyzetes sarkot az áthelyezéshez, vagy egy oldal közepén lévő kerek fogantyút új sarokhoz.',
    'That is not on the roof.': 'Ez nem a tetőn van.', 'There is no floor slab of this level there. To cut the roof, open the Roof tab.': 'Ezen a szinten ott nincs födém. A tető kivágásához nyissa meg a Tető lapot.',
    'On the roof, draw a closed shape: click its corners, then the first one again.': 'A tetőn zárt formát rajzoljon: kattintson a sarkaira, végül újra az elsőre.',
    'The line goes through a door or window. Cut beside it.': 'A vonal ajtón vagy ablakon megy át. Vágjon mellette.', 'Nothing to split there. Draw the line right across a floor slab or a wall.': 'Ott nincs mit kettévágni. Húzza a vonalat teljesen át egy födémen vagy falon.',
    'Floor split. The new piece is selected.': 'A födém kettévágva. Az új darab van kijelölve.', 'Wall split. The new piece is selected.': 'A fal kettévágva. Az új darab van kijelölve.',
    'The lines cross each other. Draw the shape again without crossing lines.': 'A vonalak keresztezik egymást. Rajzolja újra a formát kereszteződés nélkül.', 'The edges cross each other; the shape may look wrong in 3D.': 'Az élek keresztezik egymást; a forma 3D-ben hibásan jelenhet meg.',
    'Point the mouse in the direction of the line first, then type its length.': 'Előbb mutasson az egérrel a vonal irányába, majd írja be a hosszát.',

    // ---- header, views, panels
    'My houses': 'Házaim', Share: 'Megosztás', Undo: 'Vissza', Redo: 'Újra', 'Undo (Ctrl+Z)': 'Visszavonás (Ctrl+Z)', 'Redo (Ctrl+Y)': 'Újra (Ctrl+Y)',
    'House name': 'A ház neve', View: 'Nézet', Tools: 'Eszközök', Levels: 'Szintek', 'Floor plan': 'Alaprajz', 'Floor plan of the active level': 'Az aktív szint alaprajza', '3D view': '3D nézet',
    'Zoom in': 'Nagyítás', 'Zoom out': 'Kicsinyítés', Fit: 'Teljes nézet', Layers: 'Rétegek', Ortho: 'Orto', Street: 'Utca', Back: 'Hátul', Side: 'Oldal', Top: 'Felül',
    Edit: 'Szerkesztés', House: 'Ház', 'To check': 'Ellenőrizendő', 'Open in a window': 'Megnyitás ablakban', Language: 'Nyelv', 'Dark theme': 'Sötét téma', 'Light theme': 'Világos téma',
    'Open this panel in a floating window (Edit: pinned to the selection)': 'A panel megnyitása lebegő ablakban (Szerkesztés: a kijelöléshez rögzítve)',
    'Show other levels (floating window)': 'Más szintek mutatása (lebegő ablak)',
    'Show, hide or see through levels, roof and ground (floating window)': 'Szintek, tető és terep mutatása, elrejtése, átlátszóvá tétele (lebegő ablak)',
    'Walls between the top level and the roof': 'Falak a legfelső szint és a tető között', 'Untick to end the walls of the top level at its room height': 'Pipát kivéve a legfelső szint falai a belmagasságnál érnek véget',
    'Cut away front walls': 'Elülső falak levágása', 'Only up to this level': 'Csak eddig a szintig',
    'Like the Sims: the wall between each room and you is built low (X)': 'Mint a Simsben: a köztünk és a helyiség közötti fal alacsony (X)',
    'Numpad 5: perspective / orthographic': 'Numerikus 5: perspektivikus / ortogonális',
    'Orthographic view (5 switches back)': 'Ortogonális nézet (az 5 visszavált)', 'Perspective view': 'Perspektivikus nézet',
    'Saved in this browser': 'Mentve ebben a böngészőben', 'Not saved: browser storage is full': 'Nincs mentve: a böngésző tárhelye megtelt',
    'The 3D view could not load. Check your internet connection and reload the page.': 'A 3D nézet nem töltődött be. Ellenőrizze az internetkapcsolatot, és töltse újra az oldalt.',
    'This browser cannot show 3D because WebGL is turned off.': 'Ez a böngésző nem tud 3D-t mutatni, mert a WebGL ki van kapcsolva.',
    // ---- tools
    Select: 'Kijelölés', Wall: 'Fal', Door: 'Ajtó', Window: 'Ablak', Panorama: 'Panoráma', 'Outdoor floor': 'Kültéri burkolat', 'Room name': 'Helyiségnév', Floors: 'Födémek', Terrain: 'Terep',
    'Copy attributes': 'Tulajdonságok másolása', 'Lot boundary': 'Telekhatár', 'Path / driveway': 'Járda / kocsibeálló', 'Add an object': 'Tárgy hozzáadása', 'Add…': 'Hozzáadás…',
    'Add something outdoors': 'Kültéri elem hozzáadása', 'Outdoor…': 'Kültér…', Site: 'Telek',
    'The whole lot from above: boundary, fences, paths, ground (L draws the lot)': 'Az egész telek felülről: határ, kerítések, utak, terep (L: telek rajzolása)',
    'Drag over empty space to select several, Ctrl-click adds or removes. G move, R rotate, S scale. 3D: middle-drag or Alt+left-drag orbits.': 'Üres területen húzva több elemet jelöl ki, Ctrl+kattintás hozzáad vagy elvesz. G mozgatás, R forgatás, S méretezés. 3D: középső gombbal vagy Alt+bal gombbal húzva forgat.',
    'Click to start a wall, click again to end it. Shift: any angle. Esc: stop.': 'Kattintás: fal kezdete, újabb kattintás: vége. Shift: tetszőleges szög. Esc: befejezés.',
    'Click a wall to place a door. On a panorama window it becomes a terrace door. Click an existing door or window to select it.': 'Kattintson egy falra ajtó elhelyezéséhez. Panorámaablakon teraszajtó lesz belőle. Meglévő ajtóra vagy ablakra kattintva kijelöli azt.',
    'Click the lot corners one by one (Shift: any angle). Click the first corner, double-click or press Enter to finish. This replaces the lot boundary.': 'Kattintson sorban a telek sarkaira (Shift: tetszőleges szög). Befejezés: az első sarokra kattintás, dupla kattintás vagy Enter. Ez lecseréli a telekhatárt.',
    'Click the corners of a path or driveway; click the first corner, double-click or press Enter to finish. It lies on the ground.': 'Kattintson a járda vagy kocsibeálló sarkaira; befejezés: az első sarokra kattintás, dupla kattintás vagy Enter. A terepen fekszik.',
    'Click corner by corner (Shift: any angle). Click the first corner, double-click or press Enter to finish; Backspace takes a corner back.': 'Kattintson sarokról sarokra (Shift: tetszőleges szög). Befejezés: az első sarokra kattintás, dupla kattintás vagy Enter; a Backspace visszavesz egy sarkot.',
    'Press on a wall and drag along it to make floor-to-ceiling glass. A click glazes the whole wall.': 'Nyomja le egy falon, és húzza végig rajta: padlótól mennyezetig üveg lesz. Egy kattintás az egész falat üvegezi.',
    'Click a wall to place a window.': 'Kattintson egy falra ablak elhelyezéséhez.',
    'Click the one to copy from (a door, window, wall, object…), then click the ones that should be made the same. Their place stays. Shift-click: copy from another one. Esc: done.': 'Kattintson arra, amiről másol (ajtó, ablak, fal, tárgy…), majd azokra, amelyeknek ugyanilyennek kell lenniük. A helyük marad. Shift+kattintás: másolás egy másikról. Esc: kész.',
    'Click inside a room to name it.': 'Kattintson egy helyiségbe az elnevezéséhez.',
    'Click where it should go.': 'Kattintson oda, ahová kerülnie kell.',
    'Click where it should go. It sits on the ground, a deck or a floor below it by itself.': 'Kattintson oda, ahová kerülnie kell. Magától a terepre, egy teraszra vagy az alatta lévő födémre ül.',
    'Drag an orange point up or down, or click it and type a height. Drag a box (or Ctrl-click) to take several; they go up and down together.': 'Húzzon egy narancs pontot fel vagy le, vagy kattintson rá és írjon be egy magasságot. Kerettel (vagy Ctrl+kattintással) többet is kijelölhet; együtt mozognak fel és le.',
    'Copying from this {}: click others of the same kind to make them the same (their place stays). Shift-click: copy from another one. Esc: done.': 'Másolás erről: {}. Kattintson más, ugyanilyen fajtájú elemekre, hogy ugyanilyenek legyenek (a helyük marad). Shift+kattintás: másolás egy másikról. Esc: kész.',
    // ---- element names
    Opening: 'Nyílás', Object: 'Tárgy', Room: 'Helyiség', 'Floor area': 'Födémfelület', 'Ramp or pit': 'Rámpa vagy akna', Outdoor: 'Kültér', 'Lot side': 'Telekoldal', Lot: 'Telek',
    'Terrain point': 'Tereppont', Roof: 'Tető', 'Double door': 'Kétszárnyú ajtó', 'Garage door': 'Garázskapu', 'Glass wall / sliding door': 'Üvegfal / tolóajtó', 'Panorama window': 'Panorámaablak',
    'Terrace door': 'Teraszajtó', 'Open passage': 'Nyitott átjáró', Stairs: 'Lépcső', Column: 'Oszlop', Chimney: 'Kémény', Fireplace: 'Kandalló', Bath: 'Kád', Basin: 'Mosdó', Toilet: 'WC',
    'Kitchen counter': 'Konyhapult', Wardrobe: 'Szekrény', Table: 'Asztal', Bed: 'Ágy', Sofa: 'Kanapé', Radiator: 'Radiátor', 'Floor slab': 'Födém', 'Floor opening': 'Födémáttörés', Foundation: 'Alap',
    'Outdoor floor (drawn)': 'Kültéri burkolat (rajzolt)', 'Terrace / deck': 'Terasz / fapadló', Pool: 'Medence', 'Gazebo / pergola': 'Pavilon / pergola', 'Outdoor kitchen': 'Kültéri konyha',
    'Lounge sofa': 'Kerti kanapé', 'Sun lounger': 'Napozóágy', 'Dining set': 'Étkezőgarnitúra', Umbrella: 'Napernyő', 'Fire pit': 'Tűzrakó', 'An outdoor floor': 'Kültéri burkolat', 'A path': 'Járda',
    'Wooden boards': 'Fadeszka', 'Stone tiles': 'Kőlap', Concrete: 'Beton', 'Grass pavers': 'Gyeprács', Gravel: 'Kavics', Pavers: 'Térkő', Fence: 'Kerítés', Hedge: 'Sövény', 'Nothing (boundary only)': 'Semmi (csak határ)',
    Bathroom: 'Fürdőszoba', Kitchen: 'Konyha', Bedroom: 'Hálószoba', 'Living room': 'Nappali', 'Dining room': 'Étkező', 'New level': 'Új szint', 'New house': 'Új ház', 'Ground floor': 'Földszint', 'Empty house': 'Üres ház',
    // ---- edit panel
    '{} selected': '{} kijelölve', '{} × {}': '{} × {}', '{} (all kinds)': '{} (minden fajta)', '{} (all {})': '{} (mind: {})',
    '{}. Drag one of them or use the arrow keys to move them together. Ctrl-click takes one out.': '{}. Húzza az egyiket, vagy használja a nyílbillentyűket, és együtt mozognak. Ctrl+kattintás kivesz egyet.',
    '{}. Drag one of them up or down (or use the arrow keys) and they all go up or down together. Ctrl-click takes one out.': '{}. Húzza az egyiket fel vagy le (vagy a nyílbillentyűkkel), és mind együtt mozog. Ctrl+kattintás kivesz egyet.',
    'Which of the selected to edit': 'A kijelöltek közül melyiket szerkessze', 'Edit together': 'Együttes szerkesztés', 'Edit all {} together': 'Együttes szerkesztés ({})', 'Which ones': 'Melyiket',
    'Keep only these {} selected': 'Csak ezek ({}) maradjanak kijelölve', different: 'eltérő', '— different —': '— eltérő —', 'Select it': 'Kijelölés',
    'This is an estimate.': 'Ez becslés.', 'Mark as checked': 'Ellenőrzöttnek jelöl', Copy: 'Másolás', Cut: 'Kivágás', Delete: 'Törlés', Close: 'Bezárás', Open: 'Megnyitás',
    '{} copied. Ctrl+V pastes on any level.': '{} másolva. A Ctrl+V bármely szintre beilleszti.', '{} cut. Ctrl+V pastes on any level.': '{} kivágva. A Ctrl+V bármely szintre beilleszti.',
    'Nothing to copy. Doors and windows are copied together with their wall.': 'Nincs mit másolni. Az ajtók és ablakok a falukkal együtt másolódnak.',
    'Copy something first (Ctrl+C).': 'Előbb másoljon valamit (Ctrl+C).', '{} pasted on {=}.': '{} beillesztve ide: {=}.', 'This element no longer exists.': 'Ez az elem már nem létezik.',
    'Make others of the same kind like this one (A)': 'Más, ugyanilyen fajtájú elemek legyenek ilyenek (A)', 'Copy attributes to others…': 'Tulajdonságok másolása másokra…',
    'Click a wall, opening, object or room in either view to edit it. In 3D, click once to select and then drag to move.': 'Kattintson egy falra, nyílásra, tárgyra vagy helyiségre bármelyik nézetben a szerkesztéshez. 3D-ben egy kattintás kijelöl, utána húzva mozgat.',
    'Level: {=}': 'Szint: {=}', Name: 'Név', 'Floor height from ±0.00': 'Padlószint ±0.00-tól', 'Room height': 'Belmagasság', 'Floor thickness': 'Födémvastagság',
    'Add floor slab': 'Födém hozzáadása', 'Add floor opening': 'Födémáttörés hozzáadása', 'Paste here (Ctrl+V)': 'Beillesztés ide (Ctrl+V)',
    'Find every space enclosed by walls on this level: new spaces get a name (guessed from the objects in them), every name gets its measured area': 'Minden fallal körülzárt tér megkeresése ezen a szinten: az új terek nevet kapnak (a bennük lévő tárgyak alapján), minden név megkapja a mért területét',
    'Recalculate rooms and areas': 'Helyiségek és területek újraszámolása',
    '{} room area updated': '{} helyiség területe frissítve', '{} room areas updated': '{} helyiség területe frissítve', 'new: {=}': 'új: {=}', 'one space, two names: {=}': 'egy tér, két név: {=}',
    'not enclosed by walls (no area): {=}': 'nincs fallal körülzárva (nincs terület): {=}', 'Click a name to rename it. Ctrl+Z undoes all of it.': 'Kattintson egy névre az átnevezéshez. A Ctrl+Z mindet visszavonja.',
    'Add a level on top': 'Új szint felülre', 'Delete “{=}”': '„{=}” törlése', Show: 'Megjelenítés', Dimensions: 'Méretek',
    'These values are estimates: they are missing or hard to read on the drawings. They are amber in the plan. Correct a value if needed, then mark it as checked.': 'Ezek becsült értékek: hiányoznak vagy nehezen olvashatók a rajzokon. Az alaprajzon borostyánszínűek. Szükség esetén javítsa az értéket, majd jelölje ellenőrzöttnek.',
    'Nothing is marked as an estimate.': 'Semmi sincs becslésként megjelölve.', 'Mark all {} as checked': 'Mind ellenőrzöttnek jelölése ({})', Estimate: 'Becslés',
    'Site data': 'Telek adatai', 'Layers (2D)': 'Rétegek (2D)', 'Layers (3D)': 'Rétegek (3D)', Removed: 'Eltávolítva', 'Unpin: follow the selection again': 'Feloldás: újra a kijelölést követi',
    'Pin: keep showing this element': 'Rögzítés: ezt az elemet mutatja tovább', 'Select something first, then pin it.': 'Előbb jelöljön ki valamit, aztán rögzítse.', 'Close window': 'Ablak bezárása',
    'Opacity of {=}': '{=} átlátszósága', '{=} (editing)': '{=} (szerkesztés alatt)', 'Untick to hide, slide to see through. See-through parts cannot be clicked.': 'Pipát kivéve elrejti, a csúszkával átlátszóvá teszi. Az átlátszó részekre nem lehet kattintani.',
    Width: 'Szélesség', Height: 'Magasság', Depth: 'Mélység', Length: 'Hossz', Thickness: 'Vastagság', Left: 'Bal', Type: 'Típus', Kind: 'Fajta', Size: 'Méret', Position: 'Helyzet',
    'Own height (0 = level height)': 'Saját magasság (0 = szintmagasság)', 'Outer wall': 'Külső fal', 'Reaches up to the roof': 'A tetőig ér', 'Start x': 'Kezdet x', 'Start y': 'Kezdet y', 'End x': 'Vég x', 'End y': 'Vég y',
    Opens: 'Nyílik', Sliding: 'Toló', Swinging: 'Nyíló', 'Sill above floor': 'Parapet a padló felett', 'Centre, from wall start': 'Közép, a fal kezdetétől', 'Slide the other way': 'Tolás a másik irányba',
    'Swap hinge side': 'Zsanéroldal csere', 'Open to the other side': 'Nyílás a másik oldalra', 'Panel on the other side': 'Szárny a másik oldalon', 'Walls and openings': 'Falak és nyílások',
    'Angle (°)': 'Szög (°)', Angle: 'Szög', 'Rotate 90°': 'Forgatás 90°-kal', 'Walking direction': 'Járásirány', 'Towards the back': 'Hátrafelé', 'Towards the street': 'Az utca felé', 'To the right': 'Jobbra', 'To the left': 'Balra',
    'Start height, from this floor': 'Kezdőmagasság, ettől a padlótól', 'End height, from this floor': 'Végmagasság, ettől a padlótól', 'Each step': 'Lépcsőfokonként', Steps: 'Lépcsőfokok',
    '{} mm high, {} mm deep': '{} mm magas, {} mm mély', 'Stairs and furniture': 'Lépcsők és bútorok', 'Measured area': 'Mért terület', 'Not enclosed by walls': 'Nincs fallal körülzárva',
    'Area on the drawing (m²)': 'Terület a rajzon (m²)', 'Room names and areas': 'Helyiségnevek és területek', '{} m² (written)': '{} m² (írott)',
    'no moving or turning; corner 1 stays': 'nem mozgatható és nem forgatható; az 1. sarok marad', Nothing: 'Semmi', pieces: 'db', Label: 'Felirat', Terrace: 'Terasz', Deck: 'Terasz',
    'Direction: 0° = to the right in the plan, 90° = down, towards the street.': 'Irány: 0° = jobbra az alaprajzon, 90° = lefelé, az utca felé.',
    'Typing lengths and angles in the table never moves corner 1 or turns side 1.': 'A táblázatba írt hosszak és szögek soha nem mozdítják el az 1. sarkot és nem fordítják el az 1. oldalt.',
    'Angle = the inside angle where the side starts.': 'Szög = a belső szög ott, ahol az oldal kezdődik.', 'Changing it turns that side; lengths stay and the last side closes the lot.': 'Módosítása elfordítja az oldalt; a hosszak maradnak, és az utolsó oldal zárja a telket.',
    '＋ adds a corner in the middle of a side, － removes the corner where it starts.': 'A ＋ egy oldal közepére új sarkot tesz, a － eltávolítja azt a sarkot, ahol az oldal kezdődik.', 'Click a side number for its height and gates.': 'Kattintson egy oldal számára a magasságához és kapuihoz.',
    // ---- outdoor
    'No steps': 'Nincs lépcső', 'Top side (in the plan)': 'Felső oldal (az alaprajzon)', 'Bottom side': 'Alsó oldal', 'Right side': 'Jobb oldal', 'Left side': 'Bal oldal',
    'Top of the deck': 'A terasz felső síkja', 'Top of the floor': 'A burkolat felső síkja', 'Top of the pool edge': 'A medenceperem felső síkja', 'Stands at': 'Magassága',
    'Sits on the ground / deck below by itself': 'Magától a terepre / az alatta lévő teraszra ül', '{}, from ±0.00': '{}, ±0.00-tól', '{} m², {} corners': '{} m², {} sarok',
    'Drag a corner to move it, ＋ adds a corner in the middle of a side, － removes one. The whole floor moves, turns and scales like other objects.': 'Sarkot húzva mozgatja, a ＋ egy oldal közepére új sarkot tesz, a － elvesz egyet. Az egész burkolat úgy mozog, forog és méreteződik, mint más tárgyak.',
    'Steps down': 'Lépcső lefelé', 'Water depth': 'Vízmélység', 'Pergola slats': 'Pergolalécek', 'Solid roof': 'Zárt tető', Surface: 'Felület', Railing: 'Korlát', Posts: 'Oszlopok', Material: 'Anyag',
    'Deck boards (14.5 cm)': 'Teraszdeszka (14,5 cm)', 'Joists (every 40 cm)': 'Párnafák (40 cm-enként)', 'Stone tiles 60 × 60 cm': 'Kőlap 60 × 60 cm', 'Concrete, 15 cm thick': 'Beton, 15 cm vastag',
    'Grass pavers 40 × 60 cm': 'Gyeprács 40 × 60 cm', 'Base under stone / concrete (fill)': 'Alap kő / beton alá (feltöltés)', 'Posts 12 × 12 cm': 'Oszlopok 12 × 12 cm',
    'No terraces, decks, outdoor floors or pools yet. Draw one with the Outdoor floor tool (O) or pick it from the Outdoor list.': 'Még nincs terasz, kültéri burkolat vagy medence. Rajzoljon egyet a Kültéri burkolat eszközzel (O), vagy válassza a Kültér listából.',
    Where: 'Hol', Area: 'Terület', All: 'Összesen', Amount: 'Mennyiség', 'Pool, {} m³': 'Medence, {} m³', 'Waste and cutting (%)': 'Hulladék és vágás (%)', 'To order (estimate)': 'Rendelni (becslés)',
    "A rough estimate from the areas, not a builder's quote: check sizes with your supplier.": 'Durva becslés a területekből, nem árajánlat: a méreteket egyeztesse a szállítóval.', 'Terrace, pool and garden': 'Terasz, medence és kert',
    // ---- roof, terrain
    'This house has a roof': 'A háznak van teteje', 'Ridge height': 'Gerincmagasság', 'Eaves height': 'Ereszmagasság', 'Overhang at the eaves': 'Ereszkinyúlás', 'Overhang at the gables': 'Oromkinyúlás',
    'Ridge runs': 'A gerinc iránya', Covering: 'Fedés', 'Red tiles': 'Piros cserép', 'Dark brown slate': 'Sötétbarna pala', 'Cladding around the top floor': 'Burkolat a felső szint körül', 'Cladding goes down to': 'A burkolat alja', Boiler: 'Kazán', 'Left to right': 'Balról jobbra', 'Back to street': 'Hátulról az utca felé', Pitch: 'Hajlásszög', Slope: 'Lejtés',
    'Ground height here': 'Terepmagasság itt', 'Height at the back edge': 'Magasság a hátsó szélen', 'Height at the street edge': 'Magasság az utcai szélen', 'Single points': 'Egyes pontok',
    'Pick the Terrain tool on the Site tab (T), then drag a point up or down in either view, or click it and type a height. Ctrl-click or drag a box (2D, or 3D on the ground) to take several points; drag one of them and they all go up or down together.': 'Válassza a Terep eszközt a Telek fülön (T), majd húzzon egy pontot fel vagy le bármelyik nézetben, vagy kattintson rá és írjon be magasságot. Ctrl+kattintással vagy kerettel (2D-ben, illetve 3D-ben a terepen) több pontot is kijelölhet; egyet húzva mind együtt mozog.',
    'Ground at the back wall': 'Terep a hátsó falnál', 'Ground at the street wall': 'Terep az utcai falnál', 'Changing these two replaces all points with one even slope.': 'Ezek módosítása minden pontot egyenletes lejtésre cserél.',
    'Resize: click the edge of the green area on the Site tab (or the ground in 3D) and drag a square handle. Edges move in steps of {}, the height grid.': 'Átméretezés: kattintson a zöld terület szélére a Telek fülön (vagy 3D-ben a terepre), és húzzon egy négyzetes fogantyút. A szélek {} lépésekben mozognak (a magassághálózat).',
    'Make the ground bigger': 'Terep nagyítása', Smaller: 'Kisebb', 'Fit to the lot (+600 cm)': 'Telekhez igazítás (+600 cm)', 'Fit to the house (+600 cm)': 'Házhoz igazítás (+600 cm)', 'Add a ramp or pit': 'Rámpa vagy akna hozzáadása',
    'Lowest / highest': 'Legalacsonyabb / legmagasabb', 'Raise (+) or lower (−) all by': 'Mind emelése (+) vagy süllyesztése (−) ennyivel', 'Level them at the average': 'Kiegyenlítés az átlagra', Ground: 'Terep',
    'Edge of the ground: click to resize it': 'A terep széle: kattintson az átméretezéshez', 'Terrain points cannot be deleted. Type a height, or change the size of the ground.': 'Tereppontot nem lehet törölni. Írjon be magasságot, vagy változtassa meg a terep méretét.',
    'Terrain points: drag them up or down, or type a height in the panel.': 'Tereppontok: húzza őket fel vagy le, vagy írjon be magasságot a panelen.',
    // ---- site
    'Add a corner in the middle of side {}': 'Új sarok a(z) {}. oldal közepén', '{} needs at least 3 corners': '{}: legalább 3 sarok kell', 'Remove corner {}': '{}. sarok eltávolítása',
    '{} of {}, from corner {} to {}': '{} / {}, a(z) {}. saroktól a(z) {}. sarokig', 'On this side': 'Ezen az oldalon', 'Car gate {}': '{}. kocsibejáró', 'Gate {}': '{}. kapu', 'Centre, from the side start': 'Közép, az oldal kezdetétől',
    'Remove this gate': 'Kapu eltávolítása', 'Add a gate': 'Kapu hozzáadása', 'Add a car gate': 'Kocsibejáró hozzáadása', 'Add a corner in the middle': 'Új sarok középen',
    'Corner {} is where this side starts. You can also drag a square to move a corner, drag a round handle to add one, or drop a corner on its neighbour.': 'A(z) {}. saroknál kezdődik ez az oldal. Négyzetet húzva sarkot mozgat, kerek fogantyút húzva újat ad hozzá, sarkot a szomszédjára ejtve megszünteti.',
    'A lot needs at least 3 corners. Drag a square to move a corner, or a round handle to add one.': 'A telekhez legalább 3 sarok kell. Négyzetet húzva sarkot mozgat, kerek fogantyúval újat ad hozzá.',
    'No lot yet. Draw it corner by corner with the Lot tool (L), or start with a rectangle around the house and adjust it.': 'Még nincs telek. Rajzolja meg sarokról sarokra a Telekhatár eszközzel (L), vagy induljon egy ház körüli téglalapból, és igazítsa.',
    'Rectangle around the house (+500 cm)': 'Téglalap a ház körül (+500 cm)', 'Lot area': 'Telekterület', 'Boundary length': 'Határ hossza', 'On it': 'Rajta', 'What stands on side {}': 'Mi áll a(z) {}. oldalon',
    'Side {} with {} gate: select it (gates, height)': '{}. oldal, {} kapuval: kijelölés (kapuk, magasság)', 'Side {} with {} gates: select it (gates, height)': '{}. oldal, {} kapuval: kijelölés (kapuk, magasság)',
    'Select side {} (gates, height)': '{}. oldal kijelölése (kapuk, magasság)', 'Length of side {} in cm': 'A(z) {}. oldal hossza cm-ben', 'Angle at corner {}': 'Szög a(z) {}. saroknál',
    'A lot needs at least 3 corners': 'A telekhez legalább 3 sarok kell', 'Remove corner {} (where side {} starts)': '{}. sarok eltávolítása (itt kezdődik a(z) {}. oldal)', Placement: 'Elhelyezés',
    'Corner 1, across (x)': '1. sarok, keresztben (x)', 'Corner 1, back to street (y)': '1. sarok, hátulról az utca felé (y)', 'Side 1 direction (°)': 'Az 1. oldal iránya (°)', 'Turn the lot 90°': 'Telek forgatása 90°-kal',
    'Pin the lot': 'Telek rögzítése', 'Unpin to move or turn the lot by hand.': 'Oldja fel a rögzítést, ha kézzel mozgatná vagy forgatná a telket.', 'Select a side to get the move (✛) and turn (○) handles in the middle of the lot.': 'Jelöljön ki egy oldalt: a telek közepén megjelenik a mozgató (✛) és a forgató (○) fogantyú.',
    'Setback from the boundary': 'Távolság a telekhatártól', 'How the house shows on the Site tab': 'Hogyan látszik a ház a Telek fülön', 'Faded plans': 'Halvány alaprajzok', Outline: 'Körvonal', Hidden: 'Rejtett',
    'House on this tab': 'A ház ezen a fülön', 'Crossing the setback line: {}. Marked red in the plan.': 'Átlépi az elhelyezési vonalat: {}. Pirossal jelölve az alaprajzon.', 'The house, pools and gazebos keep the setback.': 'A ház, a medencék és a pavilonok tartják a távolságot.',
    'No setback set.': 'Nincs megadva távolság.', 'Path {}': '{}. járda', 'The ground grows by itself to cover the lot plus 600 cm. To resize it yourself, click the edge of the green area.': 'A terep magától akkorára nő, hogy lefedje a telket +600 cm-rel. Saját átméretezéshez kattintson a zöld terület szélére.',
    'Edit the ground area': 'Terepterület szerkesztése', 'Remove the lot boundary': 'Telekhatár eltávolítása', 'Lot, fences and paths': 'Telek, kerítések és utak', 'House walls · {=}': 'Házfalak · {=}',
    '{} crosses the setback line': '{} átlépi az elhelyezési vonalat', 'Drag to turn the whole lot (1° steps, Alt: any angle)': 'Húzza az egész telek forgatásához (1°-os lépések, Alt: tetszőleges szög)',
    'Drag to turn (Alt: any angle)': 'Húzza a forgatáshoz (Alt: tetszőleges szög)', 'Drag to add a corner': 'Húzza új sarok hozzáadásához', 'Drag to move the whole lot': 'Húzza az egész telek mozgatásához', 'Side {}: {}. Click to edit.': '{}. oldal: {}. Kattintson a szerkesztéshez.',
    'To remove a corner, use － in the sides table or the Remove corner buttons. The whole boundary goes with “Remove the lot boundary”.': 'Sarok eltávolításához használja a － gombot az oldalak táblázatában vagy a Sarok eltávolítása gombokat. Az egész határt a „Telekhatár eltávolítása” törli.',
    'Lot boundary replaced. Ctrl+Z brings the old one back.': 'Telekhatár lecserélve. A Ctrl+Z visszahozza a régit.', 'Too small: it needs at least 3 corners and 0.1 m².': 'Túl kicsi: legalább 3 sarok és 0,1 m² kell.',
    // ---- tools, G/R/S
    'Select something to move first.': 'Előbb jelöljön ki valamit a mozgatáshoz.', 'Select an object (furniture, stairs…) to rotate.': 'Jelöljön ki egy tárgyat (bútor, lépcső…) a forgatáshoz.',
    'Select a floor, object or ramp to scale.': 'Jelöljön ki egy födémet, tárgyat vagy rámpát a méretezéshez.', 'Rotate {}° (each around its own centre)': 'Forgatás {}° (mindegyik a saját középpontja körül)', 'Scale × {}': 'Méretezés × {}',
    'Move {}, {}': 'Mozgatás {}, {}', '{} · only {}': '{} · csak {}', '{} · typed {}': '{} · beírva: {}', 'type a number': 'írjon be egy számot', 'click or Enter confirms': 'kattintás vagy Enter: jóváhagyás', 'Esc cancels': 'Esc: mégse',
    'X / Y lock': 'X / Y zár', 'X / Y / Z (height) lock': 'X / Y / Z (magasság) zár',
    'Click on a wall of this level to place it.': 'Kattintson ennek a szintnek egy falára az elhelyezéshez.', 'Press on a wall of this level and drag along it.': 'Nyomja le ennek a szintnek egy falán, és húzza végig rajta.',
    'Too short for a panorama window.': 'Túl rövid panorámaablakhoz.', 'This has no attributes to copy. Pick a wall, door, window, object, floor, outdoor part, ramp or path.': 'Ennek nincs másolható tulajdonsága. Válasszon falat, ajtót, ablakot, tárgyat, födémet, kültéri elemet, rámpát vagy járdát.',
    'Only onto the same kind ({}). Shift-click to copy from this one instead.': 'Csak ugyanolyan fajtára ({}). Shift+kattintással inkább erről másol.',
    // ---- library, sharing, QR
    'The browser storage is full. Save the house as a file instead.': 'A böngésző tárhelye megtelt. Mentse inkább fájlba a házat.', 'Unlocking…': 'Feloldás…', Unlock: 'Feloldás', Password: 'Jelszó',
    'Unlocked. Your changes are saved in this browser only.': 'Feloldva. A változtatások csak ebben a böngészőben mentődnek.', 'This house is stored encrypted. Enter the password to open it.': 'Ez a ház titkosítva van tárolva. A megnyitáshoz adja meg a jelszót.',
    'Wrong password.': 'Hibás jelszó.', 'Built in': 'Beépített', 'Needs the password': 'Jelszó kell', 'Delete for good?': 'Végleg törli?', 'Start from nothing': 'Kezdés a semmiből', 'Preset name': 'Mentés neve',
    'Presets are stored in this browser only. Share a code or save a file to move them elsewhere.': 'A mentések csak ebben a böngészőben vannak. Máshová kóddal vagy fájllal viheti át őket.',
    'Save the open house as a preset': 'A nyitott ház mentése', 'Saved as a preset.': 'Elmentve.', 'Save preset': 'Mentés', Overwrite: 'Felülírás', 'Really overwrite?': 'Biztosan felülírja?', 'Save as new': 'Mentés újként', 'A saved house already has this name.': 'Ilyen néven már van mentett ház.', 'Overwritten with the open house.': 'Felülírva a nyitott házzal.', 'Replace this saved house with the one that is open now': 'A mentett ház cseréje a most nyitottra', 'Saved to My houses.': 'Elmentve a Házaim közé.', 'House opened.': 'Ház megnyitva.',
    'Share this house': 'A ház megosztása', 'The code contains the whole house. Whoever opens it gets their own copy to edit; send a new code back to share changes.': 'A kód az egész házat tartalmazza. Aki megnyitja, saját szerkeszthető másolatot kap; a változtatásokat új kóddal küldje vissza.',
    'Copy code': 'Kód másolása', 'Copy link': 'Link másolása', 'Save file': 'Fájl mentése', 'Save 3D picture': '3D kép mentése', 'The 3D view is not available.': 'A 3D nézet nem érhető el.',
    'Links work once HouseDitor is on a website. Until then, send the code.': 'A linkek akkor működnek, ha a HouseDitor egy weboldalon fut. Addig küldje a kódot.', 'Open a shared house': 'Megosztott ház megnyitása', 'Open file': 'Fájl megnyitása',
    'House code': 'Házkód', 'Paste a code or link here': 'Illesszen be ide egy kódot vagy linket', 'Code or link to open': 'Megnyitandó kód vagy link', 'Save as preset': 'Mentés a Házaim közé', 'This file is not a HouseDitor house.': 'Ez a fájl nem HouseDitor ház.',
    'This is not a HouseDitor house.': 'Ez nem HouseDitor ház.', 'The code is damaged or incomplete. Copy the whole code and try again.': 'A kód sérült vagy hiányos. Másolja ki az egész kódot, és próbálja újra.',
    'No house code found. A code starts with {}': 'Nem található házkód. A kód így kezdődik: {}', 'Shared house opened. This is your own copy.': 'Megosztott ház megnyitva. Ez a saját másolata.',
    'This browser cannot unlock here. Open HouseDitor through its web address or Start HouseDitor.cmd.': 'Ez a böngésző itt nem tud feloldani. Nyissa meg a HouseDitort a webcímén vagy a Start HouseDitor.cmd fájllal.',
    'QR code': 'QR-kód', 'Scan QR code': 'QR-kód beolvasása', '‹ Back to Share': '‹ Vissza a megosztáshoz', 'Encrypting and uploading…': 'Titkosítás és feltöltés…', 'Try again': 'Újra',
    'Scan it with a phone camera, or with Share › Scan QR code on another PC.': 'Olvassa be telefonkamerával, vagy másik gépen a Megosztás › QR-kód beolvasása funkcióval.',
    'The house is encrypted in this browser; dpaste.com only stores scrambled text and deletes it after 1 day. The key is inside this QR code and link, so anyone who has them can open the house during that day.': 'A ház ebben a böngészőben titkosítódik; a dpaste.com csak olvashatatlan szöveget tárol, és 1 nap után törli. A kulcs ebben a QR-kódban és linkben van, így aki megkapja, azon a napon megnyithatja a házat.',
    'Share link': 'Megosztási link', 'The upload did not work (no internet, or dpaste.com is not answering).': 'A feltöltés nem sikerült (nincs internet, vagy a dpaste.com nem válaszol).',
    'dpaste.com allows only a few uploads per minute. Wait a minute and press Try again.': 'A dpaste.com percenként csak néhány feltöltést enged. Várjon egy percet, és nyomja meg az Újra gombot.',
    'Show {} QR codes instead (no upload)': 'Inkább {} QR-kód (feltöltés nélkül)', 'This is not a HouseDitor share link.': 'Ez nem HouseDitor megosztási link.', 'Could not reach {}. Check the internet connection and try again.': '{} nem érhető el. Ellenőrizze az internetkapcsolatot, és próbálja újra.',
    '{} is busy right now. Wait a minute and try again.': '{} most túlterhelt. Várjon egy percet, és próbálja újra.', 'This shared house is no longer online (it is kept for 1 day). Ask for a new QR code.': 'Ez a megosztott ház már nincs fent (1 napig tárolódik). Kérjen új QR-kódot.',
    'The shared house could not be opened: the link is incomplete or the online copy was changed.': 'A megosztott házat nem sikerült megnyitni: a link hiányos, vagy az online másolat megváltozott.',
    'Downloading the shared house…': 'A megosztott ház letöltése…', '‹ Previous': '‹ Előző', 'Next ›': 'Következő ›', 'QR code {} of {}': '{}. QR-kód / {}', 'QR code {}': '{}. QR-kód', '{} QR codes to scan': '{} QR-kódot kell beolvasni',
    'One QR code to scan': 'Egy QR-kódot kell beolvasni', 'On the other device: HouseDitor › Share › Scan QR code, then point the camera at each of the {} codes, in any order. It shows which ones are still missing.': 'A másik eszközön: HouseDitor › Megosztás › QR-kód beolvasása, majd irányítsa a kamerát mindegyik kódra (összesen {}), tetszőleges sorrendben. Mutatja, melyik hiányzik még.',
    'On the other device: HouseDitor › Share › Scan QR code, then point the camera at the code.': 'A másik eszközön: HouseDitor › Megosztás › QR-kód beolvasása, majd irányítsa a kamerát a kódra.',
    'A phone’s normal camera works too: each code opens HouseDitor and counts itself, and the last one opens the house.': 'A telefon sima kamerája is jó: minden kód megnyitja a HouseDitort és beszámítja magát, az utolsó pedig megnyitja a házat.',
    '{} of {} scanned · still needed: {}': '{} / {} beolvasva · még kell: {}', 'All {} scanned.': 'Mind beolvasva ({}).', Scanned: 'Beolvasva', 'Still needed': 'Még kell',
    'One of the codes was misread. Please scan them again.': 'Az egyik kódot rosszul olvasta be. Olvassa be őket újra.', 'Ready: “{=}”': 'Kész: „{=}”', 'Open it': 'Megnyitás',
    'That code belongs to another share. Started again with it.': 'Ez a kód egy másik megosztáshoz tartozik. Újrakezdve vele.', 'Code {} of {} scanned.': '{}. kód / {} beolvasva.',
    'No camera here, or it was not allowed. Use “Take a photo” instead.': 'Nincs kamera, vagy nem engedélyezte. Használja inkább a „Fénykép készítése” gombot.',
    'Hold one code at a time in the picture, close enough that it fills most of it.': 'Egyszerre egy kódot tartson a képben, olyan közel, hogy nagy részét kitöltse.',
    'No HouseDitor QR code found in that photo. Get closer, so one code fills most of the picture.': 'Nincs HouseDitor QR-kód a fényképen. Menjen közelebb, hogy egy kód töltse ki a kép nagy részét.',
    'That photo could not be read.': 'A fényképet nem sikerült beolvasni.', 'Use the camera': 'Kamera használata', 'Take a photo': 'Fénykép készítése', 'Start again': 'Újrakezdés',
    'Point the camera at the QR code. (Several numbered codes: any one first; it tells how many there are.)': 'Irányítsa a kamerát a QR-kódra. (Több számozott kód esetén bármelyikkel kezdhet; megmondja, hány van.)',
    'The QR tools could not be loaded. They need an internet connection the first time.': 'A QR-eszközök nem töltődtek be. Első alkalommal internetkapcsolat kell.',
  };
  // patterns: {} = any text; the most specific first
  // {=} = a name from the house (kept as it is), {} = anything else (translated too when known)
  const HOLE = /\{=?\}/g, isPat = (k) => /\{=?\}/.test(k);
  const PAT = Object.keys(HU).filter(isPat).sort((a, b) => b.replace(HOLE, '').length - a.replace(HOLE, '').length)
    .map((k) => [new RegExp('^' + k.split(HOLE).map((s) => s.replace(/[.*+?^$()[\]\\|{}]/g, '\\$&')).join('([\\s\\S]+?)') + '$'), HU[k], (k.match(HOLE) || []).map((x) => x === '{=}'), (HU[k].match(HOLE) || [])]);
  const cache = new Map(), cap = (s) => s.charAt(0).toUpperCase() + s.slice(1);
  function word(s) { // exact, or the same word with a capital (lower-case result)
    if (Object.prototype.hasOwnProperty.call(HU, s) && !isPat(s)) return HU[s];
    const c = cap(s); if (c !== s && Object.prototype.hasOwnProperty.call(HU, c) && !isPat(c)) return HU[c].toLowerCase();
    return null;
  }
  function tr(s, depth) {
    if (!/[A-Za-z]{2}/.test(s) || depth > 4) return s;
    const w = word(s); if (w != null) return w;
    for (const [re, to, raw] of PAT) { const m = s.match(re); if (m) { let i = 0; return to.replace(HOLE, () => { i++; return raw[i - 1] ? m[i] : tr(m[i], depth + 1); }); } }
    const dot = s.split(' · '); if (dot.length > 1) return dot.map((p) => tr(p, depth + 1)).join(' · '); // pieces first: a name may follow
    const num = s.match(/^([\s\S]*?[A-Za-z][\s\S]*?) ([+−±-]?\d[\d.,]*)$/); if (num) { const b = tr(num[1], depth + 1); if (b !== num[1]) return b + ' ' + num[2]; } // Terrace +1.20
    const parts = s.split(/(?<=[.!?])\s+/); // sentences one by one
    if (parts.length > 1) { const out = parts.map((p) => tr(p, depth + 1)); if (out.some((p, k) => p !== parts[k])) return out.join(' '); }
    let m = s.match(/^([\s\S]*?\S)( \([^()]*\))$/); // label (cm), Tool (W): only when the part before the bracket is known
    if (m) { const a = tr(m[1], depth + 1), inner = m[2].slice(2, -1), b = word(inner); if (a !== m[1]) return `${a} (${b || inner})`; }
    const end = s.match(/^([\s\S]*?)([.:!?])$/); if (end) { const b = tr(end[1], depth + 1); if (b !== end[1]) return b + end[2]; } // a full stop at the end
    const list = s.split(', '); // a list: 4 × Wall, 3 × Wardrobe
    if (list.length > 1) { const out = list.map((p) => tr(p, depth + 1)); if (out.some((p, k) => p !== list[k])) return out.join(', '); }
    return s;
  }
  HD.t = (s) => {
    if (lang === 'en' || s == null) return s;
    const str = String(s); if (cache.has(str)) return cache.get(str);
    const m = str.match(/^(\s*)([\s\S]*?)(\s*)$/), out = m[1] + tr(m[2], 0) + m[3];
    if (cache.size > 5000) cache.clear(); cache.set(str, out); return out;
  };
  HD.HU = HU;

  // ---------- translating the page as it changes ----------
  if (lang === 'en' || typeof document === 'undefined') return;
  document.documentElement.lang = 'hu';
  const ATTR = ['title', 'placeholder', 'aria-label'];
  const skip = (el) => !el || el.closest('.t-room, #houseName, textarea, script, style');
  const doText = (n) => { const p = n.parentElement; if (!p || skip(p)) return; const v = n.nodeValue, t = HD.t(v); if (t !== v) n.nodeValue = t; };
  const doAttrs = (el) => { if (el.closest && el.closest('script, style')) return; ATTR.forEach((a) => { const v = el.getAttribute && el.getAttribute(a); if (v) { const t = HD.t(v); if (t !== v) el.setAttribute(a, t); } }); };
  function walk(root) {
    if (root.nodeType === 3) { doText(root); return; }
    if (root.nodeType !== 1) return;
    doAttrs(root);
    root.querySelectorAll('[title], [placeholder], [aria-label]').forEach(doAttrs);
    const tw = document.createTreeWalker(root, NodeFilter.SHOW_TEXT); let n; while ((n = tw.nextNode())) doText(n);
  }
  const mo = new MutationObserver((list) => {
    list.forEach((m) => {
      if (m.type === 'childList') m.addedNodes.forEach(walk);
      else if (m.type === 'characterData') doText(m.target);
      else if (m.type === 'attributes') doAttrs(m.target);
    });
  });
  const start = () => { walk(document.body); mo.observe(document.body, { childList: true, subtree: true, characterData: true, attributes: true, attributeFilter: ATTR }); };
  if (document.body) start(); else document.addEventListener('DOMContentLoaded', start);
})(window.HD);
