# LC3 Mapper {{VERSION}}

Manuel de référence. Par **MAIIRE**. Pour Ableton Live 12.4 et Max 9.1.4 (macOS), avec un
Novation Launch Control 3 (pas le XL).

LC3 Mapper est un device Max for Live (Audio Effect). Il offre jusqu'à **16 knobs**, et chaque
knob pilote **jusqu'à 4 paramètres de Live** : paramètre de device, macro de rack, volume, pan
ou send. Chaque cible a sa propre plage min / max. Le device garde aussi **8 presets** de
valeurs de knobs. Il se pilote depuis un **Launch Control 3** (encodeurs, écrans, LEDs, et
mapping presque sans souris), et ses paramètres sont rangés en banks pour **Push**.

Le son traverse le device sans être modifié : on peut le poser sur n'importe quelle piste.

## Installation

### Le device

Glisser `LC3 Mapper.amxd` sur une piste. C'est le seul fichier nécessaire : le code JavaScript
est embarqué dedans. On peut poser plusieurs LC3 Mapper dans un Set, par exemple un par piste.

### Le Launch Control 3, une fois

Dans Live > Settings > Link, Tempo & MIDI :

- **Control Surface** : `MaxForLive`, dans un emplacement libre.
- **Input** et **Output** de cet emplacement : le port **DAW** du Launch Control 3 (pas son
  port MIDI principal).
- **Aucun emplacement ne doit utiliser le script Novation `Launch Control 3`.** Mettre sa
  Control Surface sur `None`, et pas seulement ses ports. Relancer Live si besoin. Sinon, ce
  script reçoit les boutons (mute / solo des pistes) et redessine ses couleurs par-dessus.

En bas à gauche du device, l'état du LC3 s'affiche : `LC3: linked` (ce LC3 Mapper a le LC3),
`LC3: locked` (il l'a et le garde), `LC3: idle`, ou `LC3: set MaxForLive` (il manque le
réglage ci-dessus).

## Le device dans Live

L'Info View de Live (en bas à gauche) explique chaque contrôle qu'on survole.

### Colonne de gauche

| Contrôle | Rôle |
|---|---|
| Engrenage (à droite de LC3 MAPPER) | Ouvre les Settings et la page d'aide ; un 2e clic revient aux knobs. |
| KNOBS 2 / 4 / 8 / 16 | Nombre de knobs affichés ; le device se redimensionne. Un knob masqué libère ses cibles mais garde son mapping. |
| 1 à 8 | Presets : un appui rappelle les valeurs des 16 knobs. Orange = courant, grisé = vide. Paramètres Live Preset 1 à Preset 8, mappables en MIDI. |
| Store | Activé, un appui sur un preset y enregistre les valeurs actuelles. |
| LC3: | État du Launch Control 3 (voir Installation). |

### Knobs

- Chaque knob est un paramètre Live (`Knob 1` à `Knob 16`) : il s'automatise et se mappe en
  MIDI comme n'importe quel paramètre.
- Un clic sur **le nom** sous un knob, ou sur sa barre de couleur, le sélectionne (surligné en
  orange) et affiche ses cibles dans le panneau de droite.
- Un nom grisé signale un knob qui ne pilote rien.

### Panneau de droite (le knob sélectionné)

| Contrôle | Rôle |
|---|---|
| Champ de nom | Taper un nom puis Entrée (24 caractères max). Vide : `Knob N`. Un knob sans nom prend celui de sa première cible quand on la mappe (`Echo Feedback`, `Bass Send A`). |
| Bouton de couleur | Ouvre les 16 couleurs (palette des clips de Live). La couleur teinte l'arc du knob, sa barre, le titre et la LED de son encodeur sur le LC3. |
| Reset knob | Sous les couleurs : remet le knob à neuf (cibles libérées, valeur 0, nom et couleur par défaut). |
| Map | Activé, le prochain clic sur un paramètre dans Live le mappe sur cet emplacement. |
| Min / Max | Valeur de la cible quand le knob est à 0 % et à 100 %. Min plus grand que Max inverse le sens. |
| x | Supprime la cible : le paramètre redevient normal. |

La ligne d'un emplacement affiche `Device > Paramètre`, ou `Piste > Send A` pour le mixer.
Un tiret signale un emplacement libre ; Min, Max et x restent grisés tant qu'il est vide.

### Règles de mapping

- Une cible mappée est « prise » : elle apparaît grisée dans Live et suit le knob, sans créer
  d'étapes d'annulation.
- Un paramètre ne peut être mappé qu'une fois (`Already on <knob>`). Les paramètres du LC3
  Mapper lui-même sont refusés, tout comme les clics sur autre chose qu'un paramètre ; Map
  reste alors actif pour cliquer à nouveau.
- Les cibles sont retrouvées par leur chemin dans Live, mis à jour quand on déplace des pistes
  ou des devices. Une cible supprimée disparaît de la liste.

### Settings (engrenage)

Les Settings remplacent les knobs et le panneau de droite. À droite, une page d'aide rappelle
chaque commande du LC3.

- **Sticky** (activé par défaut) : quand on sélectionne une piste sans LC3 Mapper, le LC3
  reste sur le dernier LC3 Mapper. Désactivé, le LC3 est relâché (il revient à son mode normal
  après 1,5 s). Ce réglage vaut pour tout le Set.
- **Reset all knobs** : remet le device à neuf (toutes les cibles libérées, knobs à 0, noms et
  couleurs par défaut, presets vidés). Il faut deux clics : le premier demande confirmation
  (bouton rouge, 3 s). Le nombre de knobs et le réglage Sticky ne changent pas.

## Le Launch Control 3

{{LC3_DIAGRAM}}

### Référence rapide

| Commande | Action |
|---|---|
| Encodeur 1 à 16 | Pilote le knob placé au même endroit dans le device. |
| Toucher un encodeur | Affiche son écran (nom, valeur) et sélectionne son knob dans le device. |
| Bouton 1 à 8 | Rappelle le preset 1 à 8. |
| Shift + bouton 1 à 8 | Enregistre les knobs dans le preset 1 à 8. |
| Track < / > | LC3 Mapper précédent / suivant du Set, sans changer la piste sélectionnée. |
| Page Up | Lock : le LC3 reste sur ce LC3 Mapper. Un 2e appui le déverrouille. |
| Shift + Page Up | Live montre ce LC3 Mapper (sa piste et le device sélectionnés). |
| Page Down | Mode édition EDIT MAP, puis EDIT KNOB, puis sortie. |

### Écrans

- **Écran au repos** : `LC3 MAPPER`, le nom de la piste puis, en grand, le nom du device dans
  Live (`LC3 Mapper`, ou le nom qu'on lui a donné en le renommant).
- **Écran d'un encodeur** : le nom du knob et sa valeur. Un knob qui n'a **qu'une cible**
  affiche la valeur de cette cible telle que Live l'écrit (`1.20 kHz`, `-6.0 dB`, `Mid`), en
  tenant compte de son min / max. Avec plusieurs cibles, ou aucune, il affiche son % (0 à 100).

### LEDs

| Élément | Au repos | Actif |
|---|---|---|
| Encodeurs | couleur du knob, faible à 0 % | pleine à 100 % |
| Boutons 1 à 8 | gris = preset enregistré, éteint = vide | orange = preset courant ; rouge clignotant avec Shift |
| Track < > | bleu clair, toujours | |
| Page Up | vert faible | vert vif = Lock ; violet léger avec Shift |
| Page Down | orange faible | orange vif = EDIT MAP ; jaune = EDIT KNOB |

Les boutons Mode et Function ne sont pas utilisés : le LC3 s'en sert lui-même (Mode + Function
change son mode, ce qui casserait le lien).

## Quel LC3 Mapper a le LC3

- **La piste sélectionnée** : le LC3 va au LC3 Mapper de cette piste (le premier, s'il y en a
  plusieurs).
- **Piste sans LC3 Mapper** : avec Sticky, le LC3 reste où il est ; sans Sticky, il est
  relâché.
- **Track < >** : LC3 Mapper précédent / suivant du Set (ordre des pistes, puis retours, puis
  master), sans changer la piste sélectionnée. Shift + Track < > fait la même chose.
- **Lock (Page Up)** : le LC3 reste sur ce LC3 Mapper, quelle que soit la piste sélectionnée.
  Le device affiche `LC3: locked`. Track < > le déplacent quand même : le Lock reste actif et
  passe au LC3 Mapper atteint. Page Up à nouveau : le LC3 suit de nouveau la sélection.
- **Ouverture d'un Set** : si la piste sélectionnée n'a pas de LC3 Mapper, le LC3 va au premier
  LC3 Mapper du Set. Un Set s'ouvre toujours déverrouillé.
- **Suppression** du LC3 Mapper qui a le LC3, ou de sa piste : un autre LC3 Mapper le prend
  aussitôt (celui de la piste sélectionnée, sinon le premier du Set) et le Lock est retiré. Si
  c'était le dernier LC3 Mapper du Set, le LC3 est entièrement libéré et revient à son mode
  normal.
- **Déplacer** un LC3 Mapper sur une autre piste : il suit sa nouvelle piste.

## Mode édition : EDIT MAP (Page Down)

Ce mode sert à mapper des paramètres depuis le LC3.

1. **Page Down** : l'écran affiche `EDIT` et le knob édité.
2. **Toucher un encodeur** pour choisir le knob.
3. **Bouton 1 à 4** : démarre le mapping du slot 1 à 4. Le bouton clignote dans la couleur du
   knob.
4. **Cliquer un paramètre dans Live** : son nom s'affiche sur l'écran du LC3 (`2? Echo > Time`),
   mais rien n'est encore mappé. Un autre clic le remplace. Un refus (paramètre du LC3 Mapper,
   déjà sur un autre knob) s'affiche aussi.
5. **Le même bouton à nouveau** valide : le dernier paramètre cliqué est mappé. Sans clic, le
   slot garde ce qu'il avait. Un autre bouton 1 à 4 abandonne ce slot et démarre l'autre.
6. **Boutons 5 à 8** : effacent le slot 1 à 4 (rouges quand il y a quelque chose à effacer).

Boutons 1 à 4 : couleur du knob à pleine intensité (blanc pour le gris) = mappé, à peine allumé
= vide. Pendant ce mode, les encodeurs pilotent toujours leurs cibles et Shift + bouton
enregistre toujours un preset. Changer de LC3 Mapper fait sortir du mode.

## EDIT KNOB (Page Down une 2e fois)

Cette page règle les plages et la couleur du knob édité. Page Down passe au jaune, l'écran
affiche `KNOB` et le nom du knob. Chaque colonne 1 à 4 correspond au slot du bouton en dessous.

| Contrôle | Colonnes 1 à 4 | Colonne 5 |
|---|---|---|
| Encodeur du haut (1 à 4, 5) | min du slot 1 à 4 | couleur du knob (16 couleurs) |
| Encodeur du bas (9 à 12) | max du slot 1 à 4 | |
| Bouton du bas (5 à 8) | remet le slot en 0-100 % (jaune s'il ne l'est pas) | |

- L'écran de chaque encodeur affiche par exemple `S2 MAX Echo > Time` et la valeur ; celui de
  la couleur affiche son nom. Un slot vide reste éteint. Les autres encodeurs sont éteints.
- **Track < >** : knob précédent / suivant. Toucher un encodeur ne change pas de knob ici.
- **Page Down** une 3e fois : sortie, les encodeurs reviennent sur leurs knobs.

## Presets

- 8 presets par LC3 Mapper, chacun avec les valeurs des 16 knobs.
- **Rappeler** : bouton 1 à 8 du device ou du LC3. Les knobs bougent : un knob automatisé voit
  son automation suspendue (bouton « Re-Enable Automation » de Live), comme partout dans Live.
- **Enregistrer** : Store puis un preset dans le device, ou Shift + bouton sur le LC3.

## Push

Les paramètres sont rangés en banks de 8 : `Knobs` (ou `Knobs 1-8` et `Knobs 9-16` avec 16
knobs), puis `Presets`. Push affiche le nom de paramètre Live (`Knob 1`), pas le nom donné dans
le device ni sa couleur : Live ne lit ces noms qu'au chargement.

## Sauvegarde

Mappings, plages, noms, couleurs, presets et Sticky sont sauvés avec le Set et dans les presets
du device. Le Lock n'est pas sauvé.

## Dépannage

| Symptôme | Cause et solution |
|---|---|
| `LC3: set MaxForLive` | Aucune Control Surface MaxForLive sur le port DAW du LC3 : voir Installation. |
| Les boutons changent de couleur seuls, ou font mute / solo | Le script Novation `Launch Control 3` est actif : mettre sa Control Surface sur `None`, relancer Live. |
| Un paramètre est refusé | Il est déjà sur un autre knob (`Already on ...`), ou c'est un paramètre du LC3 Mapper lui-même. |

## Versions

{{VERSIONS}}
