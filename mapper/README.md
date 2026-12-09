# Mapper

Device Max for Live (Audio Effect) : jusqu'à **16 knobs**, chacun mappable sur **jusqu'à 4
paramètres de Live** (n'importe quel paramètre de device, macro de rack, volume, pan, send…),
avec une plage min/max par cible, et **8 presets** de valeurs de knobs.

Le son traverse le device sans modification : on peut le poser sur n'importe quelle piste.

Thème sombre. Les knobs sont sur deux rangées, et la largeur du device s'adapte au nombre de
knobs affichés : pas d'espace vide.

**Un seul fichier** : `Mapper.amxd` contient tout (le code JS y est embarqué). Le glisser
dans Live suffit.

## Utilisation

En survolant n'importe quel contrôle, l'Info View de Live (en bas à gauche) explique son rôle.

**Colonne de gauche**
- **KNOBS 2 / 4 / 8 / 16** : nombre de knobs affichés ; le device se redimensionne. Les knobs
  masqués libèrent leurs cibles mais gardent leur mapping, qui revient si on les réaffiche.
- **1 … 8** : presets. Un appui rappelle les valeurs des 16 knobs enregistrées dans ce preset
  (les cibles suivent). Le preset courant est orange, les presets vides sont grisés.
  Chaque bouton est un paramètre Live (`Preset 1` … `Preset 8`) : en mode MIDI Map, on mappe
  chacun sur un pad ou un bouton du contrôleur pour rappeler le preset d'un appui.
- **Store** : l'activer puis appuyer sur un preset pour y enregistrer les valeurs actuelles.

**Knobs**
- Chaque knob (`Knob 1` … `Knob 16` dans Live) s'automatise ou se mappe en MIDI comme
  n'importe quel paramètre.
- **Le nom** sous un knob : un clic le sélectionne (surligné en orange) et affiche son nom et ses
  cibles dans le panneau de droite. Un nom grisé = un knob qui ne pilote rien.

**Panneau de droite (knob sélectionné)**
- **Le champ de nom** : taper un nouveau nom puis Entrée. Il s'affiche sous le knob (24
  caractères max). Un nom vide remet `Knob N`. Le nom est sauvé avec le Set ; le paramètre
  Live garde son nom `Knob N` (Live ne permet pas de renommer un paramètre à la volée).
- **Le bouton de couleur** à droite de `KNOB n` : il montre la couleur du knob (gris par
  défaut). Un clic affiche, à la place des emplacements de la carte, les 16 couleurs (palette des
  clips de Live, 2 rangées de 8) ; un clic sur une couleur l'attribue au knob et ré-affiche les
  emplacements. La couleur colore l'arc du
  knob, la barre sous le knob (comme sur Push ; un clic dessus édite le knob, comme son
  nom), le titre, et la LED de son encodeur sur le
  Launch Control 3. Sauvée avec le Set.
- **Map** : l'activer, puis cliquer un paramètre dans Live. La ligne affiche
  `Device › Paramètre` (ou `Piste › Send A` pour le mixer). `—` = emplacement libre.
- **Min / Max** : valeur de la cible quand le knob est à 0 % / 100 %. Min > Max inverse le sens.
- **×** : supprime la cible, le paramètre redevient normal.
- Min, Max et × sont grisés tant que l'emplacement est vide.

**Launch Control 3 (Novation, pas le XL)**

Quand la piste sélectionnée contient ce Mapper, les encodeurs du LC3 pilotent ses knobs et
l'écran du LC3 affiche, pour le knob tourné, son nom et sa valeur. Les knobs sont à la même place que
sur le device (2 rangées) : avec 16 knobs, les 16 encodeurs ; avec 8, les 4 de gauche de chaque
rangée. Quand on sélectionne une autre piste, le LC3 est relâché et revient en mode normal
(standalone) après 1,5 s si aucun autre Mapper ne le prend. La ligne `LC3:` en bas à gauche indique l'état (`linked`, `idle`, ou
`set MaxForLive` si le réglage ci-dessous manque).

Réglage, une fois, dans Live > Settings > Link, Tempo & MIDI :
- **Control Surface** : `MaxForLive` dans un emplacement libre ; **Input** et **Output** : le port
  **DAW** du Launch Control 3 (pas le port MIDI principal).
- **Aucun emplacement ne doit utiliser le script Novation `Launch Control 3`** (Control Surface
  sur `None`, pas seulement ses ports ; relancer Live si besoin). Sinon il reçoit les boutons
  (ils font mute / solo des pistes) et redessine ses couleurs.
- Dans la section MIDI Ports, rien d'autre à activer pour ce port.

Le script Novation n'est pas utilisé : Mapper déclare lui-même les 16 encodeurs (CC 13-28,
canal 16) auprès de la surface MaxForLive, met le LC3 en mode DAW, et écrit l'écran en SysEx
(guide de programmation Novation v1.1). Il choisit aussi le mode de surface **DAW Control** (le LC3 garde son
dernier mode : en DAW Mixer ou en mode Custom, seul l'écran répond). S'il y a plusieurs Mapper sur la piste, le premier prend
le contrôleur. Pendant le lien :
- chaque encodeur utilisé prend la couleur de son knob, faible à 0 %, pleine à 100 % : on lit
  la valeur des knobs d'un coup d'œil ;
- **toucher** un encodeur (sans le tourner) affiche son écran et sélectionne son knob dans la
  carte du device ;
- l'**écran au repos** affiche `MAPPER`, et en dessous, en grand, le nom de la piste.
- les boutons **Track < >** passent le LC3 au Mapper précédent / suivant du Set (dans l'ordre
  des pistes, puis des retours et du master), sans changer la piste sélectionnée dans Live.
  Leurs LEDs sont bleu clair, faibles quand il y a un autre Mapper, fortes à l'appui ; Shift
  maintenu, fortes du côté où un Mapper épinglé (Pin A / Pin B) attend. Sélectionner une piste dans Live rend
  le LC3 au Mapper de cette piste (ou le relâche s'il n'y en a pas). Les numéros de CC de ces
  boutons ne sont pas dans le guide Novation : ceux utilisés (102 / 103, canaux 1 et
  16) sont à vérifier ; la fenêtre Max indique chaque appui reçu.
- **Shift + Track <** passe le LC3 au Mapper **Pin A**, **Shift + Track >** au Mapper
  **Pin B** (rien s'il y est déjà, ou si aucun Mapper n'a ce pin). Le bouton Function n'est
  pas utilisé : le LC3 s'en sert lui-même (Mode + Function change de mode).

**Settings (⚙ à droite de `MAPPER`)** : remplace les knobs et la carte par les réglages ; le
même bouton revient aux knobs.
- **Pin A** / **Pin B** : le Mapper où Shift + Track < (Pin A) / Shift + Track > (Pin B)
  amène le LC3. Un seul de chaque par Set : l'activer ici le désactive sur l'autre. Un
  Mapper peut avoir les deux.
- **Sticky** : activé, sélectionner une piste sans Mapper laisse le LC3 sur le dernier Mapper ;
  désactivé, le LC3 est relâché. Réglage du LC3 : le même pour tous les Mapper du Set.
- Tout est sauvé avec le Set. À l'ouverture d'un Set, si la piste sélectionnée n'a pas de
  Mapper, le LC3 va au Mapper Pin A, sinon Pin B, sinon au premier Mapper du Set.

Les 8 boutons sous les encodeurs rappellent les presets 1 à 8 (avec Store activé, ils
enregistrent). Leur LED suit le device : orange = preset courant, gris = preset enregistré,
éteint = vide. **Shift maintenu** : les boutons clignotent en rouge, et un bouton enregistre
les knobs dans son preset.

**Mode édition (Page Up)** : mapper depuis le LC3.
- **Page Up** entre en mode édition (son LED, orange faible en temps normal, devient orange
  vif ; l'écran affiche `EDIT` et le knob édité). **Page Up** à nouveau ou **Page Down** en sort ; changer de Mapper aussi.
- **Toucher un encodeur** choisit le knob à éditer.
- **Boutons 1 à 4** : mapper le slot 1 à 4 du knob. Le bouton clignote dans la couleur du
  knob : cliquer alors le paramètre dans Live. L'écran affiche le paramètre mappé, ou le
  refus (`Already on Knob N`…). Réappuyer annule.
- **Boutons 5 à 8** : effacer le slot 1 à 4 (rouges quand il y a quelque chose à effacer).
- Couleurs des boutons 1 à 4 : couleur du knob à pleine intensité (blanc pour le gris par
  défaut) = slot mappé, à peine allumé = vide.
- Les encodeurs continuent de piloter leurs cibles, pour vérifier un mapping tout de suite.
- Les numéros de CC de Page ne sont pas dans le guide Novation : CC 104 / 106 pour Up,
  105 / 107 pour Down (canaux 1 et 16) ; la fenêtre Max indique lequel est reçu.

**Couleurs des LEDs** : les couleurs de knob (celles de Live, pour l'écran) sont converties
pour les LEDs (gamma 2,2) : un rouge s'affiche rouge, plus rose.

**Push** : les paramètres sont rangés en banks de 8 : `Knobs 1-8`, `Knobs 9-16` (selon le
nombre de knobs), puis `Presets`. On passe d'une bank à l'autre avec les boutons de page du
Push. Sans banks, le Push les prenait par ordre alphabétique (Knob 1, Knob 10…).

Comportements :
- Une cible mappée est « prise » (grisée dans Live) et suit le knob, sans créer d'étapes
  d'annulation (`live.remote~`).
- Un même paramètre ne peut être mappé qu'une fois (`Already on Knob N`). Les paramètres du
  Mapper lui-même et les clics sur autre chose qu'un paramètre sont refusés ; Map reste alors
  actif pour cliquer à nouveau.
- Mappings, plages, noms et presets sont sauvés avec le Set et dans les presets du device. Les
  cibles sont retrouvées par leur chemin Live, mis à jour quand on déplace pistes ou devices.
  Une cible supprimée disparaît de la liste.
- Rappeler un preset bouge les knobs : comme dans tout Live, si un knob a de l'automation,
  elle est alors suspendue (bouton « Re-Enable Automation »).

## Fichiers

- `Mapper.amxd` : le device, généré. Ne pas l'éditer à la main.
- `build.py` : génère le device avec MaxPyLang (`../.venv/bin/python build.py`) et y embarque
  `mapper.js`.
- `mapper.js` : toute la logique (mapping, plages, presets, sauvegarde).
- `launchcontrol.js` : le lien avec le Launch Control 3 (embarqué aussi).
- `test/*.test.js` : tests de la logique hors Max (`node test/mapper.test.js`, `node test/launchcontrol.test.js`).
