# LC3 Mapper : changelog

Une entrée par version (`VERSION` dans `build.py`), la plus récente en haut. Le workflow
`.github/workflows/device-releases.yml` reprend l'entrée de chaque version comme texte de sa
release GitHub : garder le format `- **<VERSION>** (date) : ...`, les détails en sous-liste
indentée de deux espaces.

- **2.2** (2026-12-17) : performance. L'ordre des LC3 Mappers d'une banque est calculé une
  fois et partagé entre tous (recalculé quand la liste ou les banques changent, et au plus tard
  après 1 s), au lieu d'être relu dans Live plusieurs fois par appui. Avec 16 LC3 Mappers :
  ouverture du Set 933 → 197 objets LiveAPI, Track > 213 → 53, Page Up 340 → 68.
- **2.1** (2026-12-17) : le menu **Bank** est plus large et affiche la banque choisie en
  entier (`Bank 1` au lieu de `Ban...`) ; le bouton Store est un peu plus étroit.
- **2.0** (2026-12-16) : les **banques** remplacent le suivi de la sélection.
  - Chaque LC3 Mapper est dans une banque (1 à 4, menu **Bank** du device, 1 par défaut). Dans
    une banque, l'ordre est celui du Set : master, pistes de gauche à droite, pistes de retour.
  - **Track < >** : LC3 Mapper précédent / suivant de la banque. **Page Up / Down** : banque
    suivante / précédente (banques vides sautées), sur le dernier LC3 Mapper utilisé dans cette
    banque. Toutes les flèches bouclent.
  - **Shift + Page Up** : montrer le LC3 Mapper dans Live (inchangé). **Shift + Page Down** :
    mode édition (avant : Page Down seul). En mode édition, Page Down passe à la page suivante
    et Page Up ne fait rien. Shift + Track < > ne fait rien.
  - Le LC3 ne suit plus la piste sélectionnée dans Live. **Lock** et **Sticky** sont
    supprimés (les anciens Sets se chargent, le réglage sauvé est ignoré).
  - Le bas du device devient un bouton **Take LC3** : un clic amène le LC3 sur ce LC3 Mapper.
  - Écran au repos : `BANK n`, la place dans la banque et la piste (`2/5 Bass`), le nom du
    device. Les flèches sont bleu clair quand elles mènent quelque part, éteintes sinon.
  - À l'ouverture d'un Set : le premier LC3 Mapper de la banque 1 (sinon de la première banque
    non vide) prend le LC3.
- **1.9** (2026-12-14) : ouvrir un Set lie le LC3 à coup sûr.
  - L'état partagé entre LC3 Mappers survit au Set (il est à Max, pour toute la session Live).
    Un LC3 Mapper du Set fermé pouvait y rester comme celui qui a le LC3, voire verrouillé :
    aucun LC3 Mapper du nouveau Set ne prenait alors le LC3. Un LC3 Mapper qui n'existe plus est
    maintenant oublié, avec son Lock, ses contrôles pris et le mode DAW (renvoyé au LC3).
  - Filet de sécurité : si personne n'a le LC3 2,5, 5 ou 10 s après l'ouverture, le LC3 Mapper
    de la piste sélectionnée, sinon le premier du Set, le prend.
- **1.8** (2026-12-14) : l'écran du LC3 en mode édition, plus clair.
  - Chaque ligne a un rôle : l'étape (`EDIT 1/2 MAP`, `EDIT 2/2 RANGE`), ce qu'il faut faire
    ou le détail (16 caractères : `1-4 map 5-8 clr`, `Click in Live`), en gros le knob édité
    ou ce qui est en cours (`SLOT 2 ?`, `PRESS 2 = OK`).
  - `SET 2`, `CLEARED 2` et les refus (`ALREADY USED`, `NOT ALLOWED`, `NOT A PARAM`) restent
    1,5 s, puis l'écran revient à l'état d'avant.
  - Défilement corrigé : le LC3 ne redessinait pas l'écran principal ; l'écran d'un encodeur
    disparaissait avant que son nom bouge (il reste maintenant affiché le temps d'un passage).
- **1.7** (2026-12-14) : l'écran du LC3, plus lisible.
  - Accents : la lettre sans accent au lieu de rien (`Mélodie` → `Melodie`, et non `Mlodie`).
  - Nom automatique d'un knob : le paramètre d'abord, `Feedback (Echo)` au lieu de
    `Echo Feedback` (ce qui distingue les knobs reste visible sur l'écran court).
  - Le nom de l'encodeur qu'on touche ou tourne défile s'il est trop long (2 fois), en jeu
    comme en EDIT KNOB.
  - EDIT KNOB : chaque encodeur montre le paramètre de son slot (`Time`) et `MIN` / `MAX` avec
    la vraie valeur Live (`MIN 200 Hz`, `MAX 8.0 kHz`) ; l'écran principal montre le slot et
    le paramètre en entier (`S2 Echo > Time`) et, en gros, le dernier réglage (`MAX 8.0 kHz`).
  - Messages brefs (1,5 s) sur l'écran principal au repos : `PRESET 3`, `STORED 3`, `LOCKED`,
    `UNLOCKED`.
- **1.6** (2026-12-14) : l'écran du LC3 en mode édition passe sur 3 lignes : le nom complet du
  paramètre cliqué a sa propre ligne, et défile s'il est trop long ; l'état (`SLOT 2 ?`,
  `SET 2`, `REFUSED`…) est en gros en dessous. En EDIT KNOB, le nom de l'encodeur qu'on
  utilise défile aussi.
- **1.5** (2026-12-13)
  - Un knob sans nom prend le nom de sa première cible quand on la mappe (depuis le device ou
    le LC3) : `Echo Feedback`. Pratique depuis le LC3, qui n'a pas de clavier.
  - L'écran du LC3 affiche la vraie valeur d'un knob à une seule cible (`1.20 kHz`, `-6.0 dB`)
    au lieu de son %.
- **1.4** (2026-12-13)
  - Page **EDIT KNOB** sur le LC3 (Page Down une 2e fois) : les encodeurs 1-4 règlent le min des
    slots 1-4, les encodeurs 9-12 leur max, l'encodeur 5 la couleur du knob (16 couleurs) ; les
    boutons 5-8 remettent un slot en 0-100 % ; Track < > passe au knob précédent / suivant.
    Page Down une 3e fois : sortie.
  - **Pin A / Pin B supprimés** : plus de réglage dans les Settings, Shift + Track < > fait comme
    Track < >, les LEDs Track ont une seule couleur. À l'ouverture d'un Set ou à la suppression du
    LC3 Mapper qui a le LC3, le LC3 va au LC3 Mapper de la piste sélectionnée, sinon au premier du
    Set. Les anciens Sets se chargent sans changement (le réglage sauvé est ignoré).
  - Performance (détails dans `PERFORMANCE.md`) : sélectionner une piste sans LC3 Mapper ne coûte
    plus rien à Live ; un seul LC3 Mapper écoute les encodeurs ; les LC3 Mappers sans le LC3
    n'ont plus d'observers actifs ; les chemins des cibles sont vérifiés 8 par seconde (et tout de
    suite quand les pistes changent) au lieu de tout d'un coup ; la sauvegarde pendant qu'on
    tourne un Min / Max est regroupée.
  - Déplacer un LC3 Mapper sur une autre piste est suivi (le LC3 ne s'éteint plus).
  - Supprimer le LC3 Mapper qui a le LC3 le passe à un autre sans relâcher puis reprendre les
    contrôles (deux fois moins de travail pour Live).
- **1.3** (2026-12-11) : mode édition du LC3 : un bouton 1 à 4 démarre le mapping, le paramètre
  cliqué dans Live s'affiche sur l'écran du LC3, réappuyer le mappe (le dernier cliqué gagne).
  Avant : le premier clic mappait aussitôt.
  Supprimer le LC3 Mapper qui a le LC3 le passe à un autre LC3 Mapper du Set ; le dernier
  supprimé libère entièrement le LC3.
- **1.2** (2026-12-09) : Track < > passe au LC3 Mapper précédent / suivant. Le Lock suit le
  LC3 Mapper atteint avec ces boutons.
- **1.1** (2026-12-09) : le device s'appelle **LC3 Mapper** (avant : Mapper ; dossier
  `lc3-mapper/`, fichier `LC3 Mapper.amxd`). Champ du nom de knob centré. Bouton de couleur plus
  étroit ; 16 knobs par défaut (avant : 8) ; **Reset knob** sous les couleurs,
  **Reset all knobs** dans les Settings.
- **1.0** (2026-12-09) : première version finale.
  - 2 à 16 knobs, 4 cibles par knob avec plage min/max, noms et couleurs, 8 presets.
  - Launch Control 3 : liaison automatique au LC3 Mapper de la piste sélectionnée, écran (knobs,
    piste, nom du device), LEDs aux couleurs des knobs, presets sur les 8 boutons,
    navigation entre LC3 Mappers, Lock (Page Up), montrer le LC3 Mapper
    dans Live (Shift + Page Up), mode édition pour mapper depuis le LC3 (Page Down), Sticky.
  - Push : knobs et presets rangés en banks.
  - Settings et page d'aide dans le device.
