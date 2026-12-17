# LC3 Mapper 2.2

Par **MAIIRE**.

Device Max for Live (Audio Effect) : jusqu'à **16 knobs** (16 par défaut ; 2, 4 ou 8 au choix), chacun mappable sur **jusqu'à 4
paramètres de Live** (n'importe quel paramètre de device, macro de rack, volume, pan, send…),
avec une plage min/max par cible, et **8 presets** de valeurs de knobs. Pilotable depuis un
**Novation Launch Control 3** (encodeurs, écran, LEDs, mapping sans souris ou presque) et
rangé en banks pour **Push**.

Le son traverse le device sans modification : on peut le poser sur n'importe quelle piste.
Thème sombre ; la largeur du device suit le nombre de knobs.

**Un seul fichier** : `LC3 Mapper.amxd` contient tout (le code JS y est embarqué). Le glisser
dans Live suffit. **Télécharger la dernière version** (le device et son manuel, en zip ; ce lien
ne change pas d'une version à l'autre) : <https://github.com/ClementVidal/max-for-live-devices/releases/download/lc3-mapper-latest/LC3-Mapper.zip>

Cible : Live 12.4, Max 9.1.4, macOS.

## Utilisation dans Live

En survolant n'importe quel contrôle, l'Info View de Live (en bas à gauche) explique son rôle.

**Colonne de gauche**
- **⚙** (à droite de `LC3 MAPPER`) : les réglages du Launch Control 3 (voir plus bas).
- **KNOBS 2 / 4 / 8 / 16** : nombre de knobs affichés ; le device se redimensionne. Les knobs
  masqués libèrent leurs cibles mais gardent leur mapping, qui revient si on les réaffiche.
- **1 … 8** : presets. Un appui rappelle les valeurs des 16 knobs enregistrées dans ce preset
  (les cibles suivent). Le preset courant est orange, les presets vides sont grisés.
  Chaque bouton est un paramètre Live (`Preset 1` … `Preset 8`) : on peut le mapper en MIDI.
- **Store** : l'activer puis appuyer sur un preset pour y enregistrer les valeurs actuelles.
- **Bank** (menu, sous les presets) : la banque du Launch Control 3 où se trouve ce LC3 Mapper
  (1 à 4, 1 par défaut). Sauvé avec le Set, pas automatisable.
- **Bouton LC3** (en bas) : `Take LC3` ; un clic amène le Launch Control 3 sur ce LC3 Mapper
  (sa banque devient celle du LC3). Affiche `LC3 linked` (orange) quand le LC3 est ici,
  `No MaxForLive` (rouge) s'il manque le réglage de surface.

**Knobs**
- Chaque knob (`Knob 1` … `Knob 16` dans Live) s'automatise ou se mappe en MIDI comme
  n'importe quel paramètre.
- **Le nom** sous un knob (ou la barre de couleur au-dessus) : un clic le sélectionne
  (surligné en orange) et affiche ses cibles dans le panneau de droite. Un nom grisé = un knob
  qui ne pilote rien.

**Panneau de droite (knob sélectionné)**
- **Le champ de nom** : taper un nouveau nom puis Entrée (24 caractères max) ; vide remet
  `Knob N`. Un knob qui n'a pas de nom prend celui de sa première cible quand on la mappe
  (le paramètre puis son device ou sa piste : `Feedback (Echo)`, `Send A (Bass)`) ; on peut toujours le renommer. Le paramètre Live garde son nom `Knob N` (Live ne renomme pas un paramètre).
- **Le bouton de couleur** à droite de `KNOB n` : ouvre les 16 couleurs (palette des clips de
  Live) à la place des emplacements. La couleur colore l'arc du knob, sa barre, le titre, et la
  LED de son encodeur sur le LC3.
- **Reset knob** (sous les couleurs, quand elles sont ouvertes) : remet le knob à neuf. Ses
  cibles sont libérées, sa valeur passe à 0, son nom et sa couleur reviennent par défaut. Les
  autres knobs et les presets ne changent pas.
- **Map** : l'activer, puis cliquer un paramètre dans Live. La ligne affiche
  `Device › Paramètre` (ou `Piste › Send A` pour le mixer). `—` = emplacement libre.
- **Min / Max** : valeur de la cible quand le knob est à 0 % / 100 %. Min > Max inverse le sens.
- **×** : supprime la cible, le paramètre redevient normal.
- Min, Max et × sont grisés tant que l'emplacement est vide.

**Comportements**
- Une cible mappée est « prise » (grisée dans Live) et suit le knob, sans créer d'étapes
  d'annulation (`live.remote~`).
- Un même paramètre ne peut être mappé qu'une fois (`Already on Knob N`). Les paramètres du
  LC3 Mapper lui-même et les clics sur autre chose qu'un paramètre sont refusés ; Map reste alors
  actif pour cliquer à nouveau.
- Mappings, plages, noms, couleurs, presets et banque sont sauvés avec le Set et dans les
  presets du device. Les cibles sont retrouvées par leur chemin Live, mis à jour quand on
  déplace pistes ou devices. Une cible supprimée disparaît de la liste.
- Rappeler un preset bouge les knobs : si un knob a de l'automation, elle est suspendue
  (bouton « Re-Enable Automation »), comme partout dans Live.

## Launch Control 3 (Novation, pas le XL)

### Réglage, une fois

Live > Settings > Link, Tempo & MIDI :
- **Control Surface** : `MaxForLive` dans un emplacement libre ; **Input** et **Output** : le
  port **DAW** du Launch Control 3 (pas le port MIDI principal).
- **Aucun emplacement ne doit utiliser le script Novation `Launch Control 3`** (Control
  Surface sur `None`, pas seulement ses ports ; relancer Live si besoin). Sinon il reçoit les
  boutons (mute / solo des pistes) et redessine ses couleurs.

### Quel LC3 Mapper a le LC3 : les banques

Chaque LC3 Mapper est dans une **banque** (1 à 4, menu **Bank** du device ; 1 par défaut). Une
banque peut contenir autant de LC3 Mappers qu'on veut, rangés dans l'ordre du Set : ceux du
**master**, puis ceux des pistes de gauche à droite, puis ceux des pistes de retour ; sur une
même piste, de gauche à droite (un LC3 Mapper dans un rack compte à la place de son rack).

- **Track < >** : le LC3 Mapper précédent / suivant de la banque (on boucle : après le dernier,
  le premier).
- **Page Up / Down** : la banque suivante / précédente (on boucle ; les banques vides sont
  sautées), sur le dernier LC3 Mapper qui avait le LC3 dans cette banque, sinon son premier.
  Ce souvenir dure le temps de la session Live (pas sauvé).
- **Shift + Page Up** : Live montre le LC3 Mapper qui a le LC3 (sa piste et le device
  sélectionnés, vue des devices ouverte). Le LC3 y reste.
- **Bouton LC3 du device** (`Take LC3`) : le LC3 vient sur ce LC3 Mapper ; sa banque devient
  celle du LC3.
- **Changer la banque** (menu Bank) du LC3 Mapper qui a le LC3 : le LC3 passe dans cette banque
  avec lui.
- Sélectionner une piste dans Live ne change rien : le LC3 ne bouge qu'avec ces commandes.
- **Ouverture d'un Set** : le premier LC3 Mapper de la banque 1 (sinon de la première banque
  non vide) prend le LC3. Si personne ne l'a 2,5, 5 ou 10 s après l'ouverture, ce même LC3
  Mapper le prend.
- **Suppression** du LC3 Mapper qui a le LC3 (ou de sa piste) : un autre le prend aussitôt,
  le dernier qui l'avait dans la banque du LC3, sinon le premier de cette banque, sinon le
  premier de la première banque non vide. Si c'était le dernier LC3 Mapper du Set, le LC3 est
  entièrement libéré (contrôles rendus à Live, retour à son mode normal).

### Sur le LC3

- **Encodeurs** : à la même place que les knobs du device (2 rangées : avec 8 knobs, les 4 de
  gauche de chaque rangée). Leur LED a la couleur du knob, faible à 0 %, pleine à 100 %.
- **Toucher** un encodeur : affiche son écran (nom, valeur) et sélectionne son knob.
- **Valeur à l'écran** : un knob qui n'a qu'**une cible** affiche la valeur de cette cible telle
  que Live l'écrit (`1.20 kHz`, `-6.0 dB`, `Mid`), compte tenu de son min / max. Un knob à
  plusieurs cibles, ou sans cible, affiche son % (0-100).
- **Écran au repos** : la banque (`BANK 1`), la place du LC3 Mapper dans la banque et sa piste
  (`2/5 Bass` : 2e sur 5 ; défile si c'est trop long) et, en grand, le nom du device dans Live
  (`LC3 Mapper` par défaut, ou le nom qu'on lui donne en le renommant). Suit les renommages.
- **8 boutons du bas** : rappellent les presets 1 à 8 (orange = courant, gris = enregistré,
  éteint = vide ; avec Store activé, ils enregistrent). **Shift maintenu** : ils clignotent en
  rouge, et un bouton enregistre les knobs dans son preset.
- **Flèches** : bleu clair quand elles mènent quelque part, éteintes sinon. Track < > : un
  autre LC3 Mapper dans la banque ; Page Up / Down : une autre banque non vide.
- **Shift maintenu** : Track < > s'éteignent (Shift + Track < > ne fait rien), Page Up passe en
  violet léger (Shift + Page Up : montrer le LC3 Mapper dans Live), Page Down en orange faible
  (Shift + Page Down : mode édition).
- **Mode édition** : Page Down orange vif (EDIT MAP), jaune (EDIT KNOB).
- **Mode** et **Function** ne sont pas utilisés : le LC3 s'en sert lui-même (Mode + Function
  change son mode, ce qui casse le lien). Mode n'a pas de CC : sa LED est gérée par le LC3.

### Mode édition (Shift + Page Down) : mapper depuis le LC3

1. **Shift + Page Down** : l'écran principal passe sur 3 lignes, chacune avec un seul rôle : où on est
   (`EDIT 1/2 MAP`) ; ce qu'il faut faire ou le détail de ce qui vient de se passer (16
   caractères, un nom de paramètre plus long défile) ; en gros, le knob édité, ou ce qui est en
   cours. Au repos : `1-4 map 5-8 clr` et le nom du knob.
2. **Toucher un encodeur** choisit le knob.
3. **Bouton 1 à 4** : démarre le mapping du slot 1 à 4 (`SLOT 2 ?` en gros, `Click in Live`
   au-dessus). Le bouton clignote dans la couleur du knob. **Cliquer** un paramètre dans Live :
   son nom s'affiche (`Time (Echo)`) avec `PRESS 2 = OK` en gros ; rien n'est encore mappé.
   Cliquer un autre paramètre le remplace. Un refus s'affiche 1,5 s : `ALREADY USED` (et sur
   quel knob), `NOT ALLOWED` (un paramètre du LC3 Mapper), `NOT A PARAM`.
4. **Réappuyer sur le même bouton** valide : le dernier paramètre cliqué est mappé (`SET 2`
   pendant 1,5 s ; son bouton d'effacement 5 à 8 s'allume en rouge). Sans clic, le slot garde ce qu'il avait. Appuyer sur
   un autre bouton 1 à 4 abandonne et démarre ce slot-là.
5. **Boutons 5 à 8** : effacer le slot 1 à 4 (rouges quand il y a quelque chose à effacer ;
   `CLEARED 2` et le paramètre retiré pendant 1,5 s).

Boutons 1 à 4 : couleur du knob à pleine intensité (blanc pour le gris) = mappé, à peine
allumé = vide. Les encodeurs pilotent toujours leurs cibles. Shift + bouton enregistre
toujours un preset. **Page Down** (avec ou sans Shift) passe à EDIT KNOB (ci-dessous) ; Page Up
ne fait rien en mode édition ; changer de LC3 Mapper sort du mode. Ouvrir le mode ferme les Settings du device (on voit la carte du knob).

### EDIT KNOB (Page Down une 2e fois) : ranges et couleur depuis le LC3

Page Down devient jaune, l'écran affiche `EDIT 2/2 RANGE`, `Min 1-4 Max 9-12` et, en gros, le
nom du knob. Chaque colonne 1 à 4 est le
slot du bouton en dessous :

| | Colonnes 1 à 4 | Colonne 5 |
|---|---|---|
| Encodeur du haut (1-4, 5) | **min** du slot 1 à 4 | **couleur** du knob (16 couleurs) |
| Encodeur du bas (9-12) | **max** du slot 1 à 4 | - |
| Bouton du bas (5-8) | remet le slot en 0-100 % (jaune si ce n'est pas le cas) | - |

- L'écran de chaque encodeur affiche le paramètre de son slot (`Time`) et `MIN` / `MAX` avec la
  valeur telle que Live l'écrit (`MIN 200 Hz`) ; la couleur affiche son nom. L'écran principal
  montre le slot et son paramètre (`S2 Time (Echo)`) et, en gros, le dernier réglage. Le nom de
  l'encodeur qu'on touche ou tourne défile une fois s'il est trop long (son écran reste affiché
  pendant ce temps), puis revient au début. Un slot vide reste éteint et ne fait rien. Les autres encodeurs sont éteints.
- **Track < >** : knob précédent / suivant.
- Toucher un encodeur ne change pas de knob sur cette page.
- **Page Down** une 3e fois : sortie, les encodeurs reviennent sur leurs knobs.

### Settings (⚙)

Remplacent les knobs et la carte ; le même bouton revient aux knobs. À droite, une **page
d'aide** récapitule chaque commande du LC3 (texte dans `build.py`, liste `HELP` : à tenir à jour
avec `launchcontrol.js`).
- **Reset all knobs** : le device comme neuf (toutes les cibles libérées, knobs à 0, noms et
  couleurs par défaut, presets vidés). Deux clics : le premier demande confirmation (bouton
  rouge « Click again: reset », 3 s). Le nombre de knobs et la banque restent.

## Push

Les paramètres sont rangés en banks de 8 : `Knobs` (ou `Knobs 1-8` et `Knobs 9-16` avec 16
knobs), puis `Presets`. Sans banks, Push les prenait par ordre alphabétique (Knob 1, Knob 10 … :
les knobs 2 à 9 étaient inaccessibles). Vérifié dans Live : Live voit bien ces banks (le device
l'écrit dans la fenêtre Max s'il en voit d'autres). Le Push affiche le nom de paramètre Live
(`Knob 1`), pas le nom donné dans le device, et pas sa couleur : Live lit les noms une fois, au
chargement.

## Versions

L'historique des versions est dans [CHANGELOG.md](CHANGELOG.md).

Le numéro de version est dans `build.py` (`VERSION`) : il apparaît dans la description du
device (Info View de Live), en bas de la page d'aide et dans le manuel PDF. Quand une nouvelle
version arrive sur main, une release GitHub `lc3-mapper-v<version>` est créée automatiquement
(workflow `.github/workflows/device-releases.yml`), avec l'entrée du `CHANGELOG.md` comme texte et un
zip du `.amxd` et du manuel ; la release `lc3-mapper-latest` reçoit le même zip sous un nom
fixe (`LC3-Mapper.zip`), d'où le lien de téléchargement ci-dessus. Toutes les versions : [releases de LC3 Mapper](https://github.com/ClementVidal/max-for-live-devices/releases?q=lc3-mapper&expanded=true).

## Développement

### Fichiers

- `CHANGELOG.md` : une entrée par version ; le texte des releases GitHub en est tiré.
- `LC3 Mapper Manual.pdf` : le manuel de référence (en anglais), **généré** depuis
  `manual/manual.md` par `.venv/bin/python lc3-mapper/manual/build_manual.py` (version prise
  dans `build.py` ; le manuel a son propre historique des versions). À mettre à jour et
  régénérer à chaque version.
- `LC3 Mapper.amxd` : le device, **généré**. Ne pas l'éditer à la main ; le committer avec les
  sources.
- `build.py` : génère le device avec MaxPyLang et y embarque les deux JS en `[v8 @embed 1]`.
  `.venv/bin/python lc3-mapper/build.py` depuis la racine du repo.
- `mapper.js` : le device (knobs, cibles, plages, presets, sauvegarde, mise en page, banks Push).
- `launchcontrol.js` : le Launch Control 3.
- `test/*.test.js` : tests hors Max, avec un faux `LiveAPI` :
  `node lc3-mapper/test/mapper.test.js` et `node lc3-mapper/test/launchcontrol.test.js`.
  `mapper.test.js` vérifie aussi que la mise en page de `mapper.js` (`LAYOUT`) correspond au
  device construit : changer l'une sans l'autre fait échouer le test.
- `test/perf.js` : plusieurs LC3 Mappers dans un faux Set, travail Live API compté par
  événement (`node lc3-mapper/test/perf.js`). Résultats et explications : `PERFORMANCE.md`.
  À relancer après tout changement des observers, des timers ou du lien avec le LC3.
- UI : suivre `.claude/skills/m4l-design-system/SKILL.md` (et y consigner tout changement).

JS en ES5 (le moteur v8 de Max l'accepte, et les tests le font tourner tel quel).

### Architecture

```
live.dial ×16, boutons, Map, Min/Max… ──prepend──> mapper.js ──outlet 0/1──> live.remote~ ×64
live.map (clic dans Live) ──deferlow──> mapper.js ──outlet 2──> live.map (écoute on/off)
                                        mapper.js ──outlet 3──> live.thisdevice (largeur)
                                        mapper.js <──outlet 5 / "banks count"──> live.banks
                                        mapper.js ──outlet 4──> launchcontrol.js
launchcontrol.js ──deferlow──> mapper.js
receive mapper_lc3_handover ──> launchcontrol.js        (passage du LC3 d'un LC3 Mapper à l'autre)
pattr mapstate @bindto mapper                            (sauvegarde : getvalueof / setvalueof)
```

**mapper.js → launchcontrol.js** : `knobcount n`, `knobname k nom`, `knobvalue k 0..100`,
`knobcolor k r g b` (0-127), `presetstate p 0|1|2`, `bank n` (menu Bank), `takelc3`
(bouton LC3), `editstate k slotEnAttente m0 m1 m2 m3 état | détail`, `editslot s lo hi label`,
`editcolor i nom`, `knobtext k texte` (valeur telle que Live l'écrit ; sans texte : le %).

**launchcontrol.js → mapper.js** : `ctl k v` (encodeur), `sel k` (toucher), `pbtn p`,
`storepreset p`, `lcedit 0|1|2`, `editmap s`, `editclear s`, `editrange`, `editcolor`, `editresetrange`,
`editstep`, `lclink 0|1` (ce LC3 Mapper a le LC3 : il envoie alors les `knobtext`).

**Sauvegarde** (JSON dans le pattr) : `t` = `[k, s, chemin, lo, hi]` par cible, `p` = presets,
`n` = noms, `c` = preset courant, `col` = couleurs (index de palette). La banque est sauvée
par son menu (paramètre Live caché). Les clés inconnues (`st`, l'ancien Sticky) des anciens Sets sont ignorées. Un état illisible
est ignoré ; les entrées hors limites sont sautées.

**État partagé entre les LC3 Mapper** : `new Global("mapper_launchcontrol3")`. Clés :
`mappers` (ids, dans l'ordre du Set), `owner` (le LC3 Mapper qui a le LC3), `daw` (mode DAW
allumé), `handAt` / `handTo` (passage en cours), `busyUntil` / `busyBy` (MIDI d'un LC3 Mapper
pas encore parti), `grabbed` (contrôles pris), `regrab`, `banks` (banque de chaque LC3
Mapper), `bank` (la banque du LC3), `last` (par banque, le dernier LC3 Mapper qui y avait le
LC3), `bankRev` (compte les changements : le LC3 Mapper qui a le LC3 redessine ses flèches).
`bank` et `last` sont remis à zéro à l'ouverture d'un Set et quand le LC3 Mapper qui avait le
LC3 a disparu.

### Pièges connus (trouvés dans Live, à ne pas défaire)

- **Ne jamais déclarer de contrôle sur CC 1Eh canal 7** (mode de surface) : la surface renvoie
  la dernière valeur d'un contrôle quand on prend / relâche des contrôles, et le LC3 sautait
  dans un mode Custom.
- **Contrôles pris une fois pour toutes** (`grabbed` partagé) : chaque prise / relâche
  reconstruit la table MIDI de Live, qui renvoyait des valeurs au LC3. Ils ne sont relâchés
  qu'au retour en standalone.
- **Pas de DAW off au passage à un autre LC3 Mapper** : chaque LC3 Mapper a sa propre file MIDI, le DAW
  off de l'un passait après le DAW on de l'autre. `dawCheck` remet le LC3 en standalone après
  1,5 s si personne ne l'a pris.
- **Rien ne change Live depuis une notification** (observers LiveAPI) : le travail passe par
  des `Task`, enveloppées dans `safe()` qui écrit l'erreur dans la fenêtre Max.
- **MIDI vers le LC3 par petits paquets** (`pump`) : envoyé d'un bloc, le LC3 en perdait.
- **Déclarer beaucoup de contrôles d'un coup** (240, pour chercher des numéros) a cassé le
  lien : seuls les contrôles utilisés sont déclarés.
- **Couleurs LED** : couleurs d'écran décodées en gamma 2,2 (`ledLevel`), sinon le rouge de
  Live sortait rose. Les couleurs fixes (Page, Track, presets) sont déjà des niveaux LED.
- **Banks Push** : `live.banks` les sauve avec le device ; `mapper.js` efface et recrée tout
  à chaque init (sinon `new` les dupliquerait).

### Numéros non documentés par Novation

Le guide de programmation (v1.1) donne les encodeurs (CC 13-28, canal 16), les 8 boutons
(CC 37-44, canal 1), Shift (CC 3Fh, canal 7) et le SysEx (écran, LEDs). Le reste vient des
autres contrôleurs Novation en mode DAW, déclaré sur les canaux 1 et 16 :
- **Track < >** : CC 103 / 102, confirmés dans Live.
- **Page Up / Down** : CC 106 / 107, relevés dans Live.

### Pas encore vérifié dans Live

Liste à passer sur le Launch Control 3 (cocher au fur et à mesure) :

- [ ] **Largeurs d'écran** (`MAIN_WIDTH` 16, `ENC_WIDTH` 12 dans `launchcontrol.js`) :
  `1-4 map 5-8 clr` tient sur la ligne du milieu de l'écran principal ; un nom de knob de
  12 caractères tient sur l'écran d'un encodeur.
- [ ] **Défilement** : un nom de paramètre long (`Frequency (Instrument Rack)`) défile sur la
  ligne du milieu en mode édition ; le nom long de l'encodeur qu'on tourne défile une fois, son
  écran restant affiché.
- [ ] **Couleurs LED** : flèches bleu clair, Page Up violet léger avec Shift, Page Down orange
  faible avec Shift, orange vif (EDIT MAP), jaune (EDIT KNOB) ; slots du mode édition (couleur
  du knob = mappé, lueur = vide) ; boutons d'effacement rouges.
- [ ] **Flèches éteintes** quand elles ne mènent nulle part : seul dans sa banque (Track < >),
  une seule banque non vide (Page Up / Down) ; Track < > éteintes tant que Shift est maintenu.
- [ ] **Banques** : ordre master → pistes → retours ; Track < > et Page Up / Down bouclent ;
  Page Up / Down reviennent au dernier LC3 Mapper utilisé dans la banque.
- [ ] **Écran au repos** : `BANK 1`, `2/5 <piste>` (défile si trop long), nom du device.
- [ ] **Menu Bank** : `Bank 1` lisible en entier (2.1) ; changer la banque du LC3 Mapper qui a
  le LC3 l'emmène dans cette banque.
- [ ] **Bouton Take LC3** : amène le LC3 depuis un autre LC3 Mapper sans que le LC3 se
  redessine ; affiche `LC3 linked` en orange.
- [ ] **Ouverture d'un Set** : le LC3 se lie seul au premier LC3 Mapper de la banque 1 (y compris
  après avoir fermé un autre Set qui en contenait).
- [ ] **Shift + Page Up** sélectionne la piste et le device, et ouvre la vue des devices.
- [ ] **Fluidité** avec beaucoup de LC3 Mappers (voir `PERFORMANCE.md`).
- [ ] Comment le Push 3 passe d'une bank à l'autre (seule la première a été vue).
