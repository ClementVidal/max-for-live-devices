# Arpeggiation

Device Max for Live (MIDI Effect) : un **arpégiateur MPE**. Les notes tenues sont jouées
une à une, au tempo de Live. Quatre **modulations**, Gate, Velocity, Ratchet et
Probability, ont chacune un knob mappable en MIDI. Chacune peut aussi être pilotée par une
expression MPE de la note jouée : Pitch (bend), Slide (CC74) ou Pressure.

À placer avant un instrument MPE, sur une piste MIDI. Le device est déclaré MPE
(`is_mpe`) : chaque note arpégée sort sur le canal MPE de sa touche, avec son expression.

**Un seul fichier** : `Arpeggiation.amxd` contient tout (le code JS y est embarqué).

## Utilisation

En survolant n'importe quel contrôle, l'Info View de Live (en bas à gauche) explique son rôle.

**Colonne de gauche**
- **Mode** : ordre des notes. Up, Down, Up-Down, Down-Up, Played (ordre où on les a
  jouées) ou Random.
- **Octaves 1 à 4** : nombre d'octaves parcourues.
- **Hold** : les notes continuent après qu'on a relâché les touches. Un nouvel accord
  (joué une fois toutes les touches relâchées) remplace le précédent.
- **Retrig** : chaque nouvelle note fait repartir l'arpège de son premier pas.

**Rate et Swing**
- **Rate** : durée d'un pas, de 1/4 à 1/64 (D pointé, T triolet). Quand Live joue, les pas
  tombent sur la grille de Live : une note jouée attend le prochain pas. Quand Live est à
  l'arrêt, il n'y a pas de grille : l'arpège démarre dès l'appui sur la touche, puis suit le
  tempo de Live.
- **Swing** : retarde un pas sur deux, jusqu'à un demi-pas à 100 % (50 % ≈ swing « 62 % »
  d'une boîte à rythmes, 67 % ≈ ternaire, 100 % = pointé). La note garde sa durée, ses ratchets
  la suivent. Quand Live joue, ce sont toujours les pas **entre** les temps forts de la grille
  de Live qui sont retardés (à 1/16 : le « e » et le « a » de chaque temps), quel que soit le
  moment où l'on a commencé à jouer. Live à l'arrêt, il n'y a pas de grille : un pas sur deux
  à partir de la première note.

**Modulations** : un knob par modulation (`Gate`, `Velocity`, `Ratchet`, `Probability`
dans Live), automatisable et mappable en MIDI.
- **Sans source MPE**, le knob règle la valeur de Min (0 %) à Max (100 %).
- **Avec une source MPE**, le knob dose l'expression :
  `valeur = Min + (Max − Min) × knob × expression`. À 0 %, pas de modulation (Min) ; à
  100 %, l'expression parcourt toute la plage ; à 50 %, la moitié.
- Une barre orange sous le knob montre l'expression MPE reçue (dernière touche jouée).
- L'expression est lue au début de chaque pas, sur la note que joue ce pas.

Cliquer le nom d'une modulation l'affiche dans le **panneau de droite** :
- **MPE Source** : None, Pitch, Slide ou Pressure. Chaque expression ne pilote qu'une
  modulation : la choisir ici la retire de celle qui l'avait.
- **Min / Max** : plage de la modulation. Min > Max inverse le sens.
  - **Gate** : durée de la note en % du pas (au-delà de 100 %, les notes se chevauchent).
  - **Velocity** : 0 à 127. **× Played** (activé par défaut) multiplie par la vélocité jouée :
    avec 0 à 127 et le knob à 100 %, on garde la vélocité jouée. Désactivé, la vélocité vaut
    exactement Min à Max.
  - **Ratchet** : nombre de notes ajoutées dans le pas (0 à 8, arrondi).
    **Pitch step** transpose chaque répétition (par ex. +12 : do, do+1 oct., do+2 oct.).
    **Time** : écart entre les répétitions. Fit les répartit sur le pas ; avec une durée
    fixe, celles qui dépassent la fin du pas sont coupées.
    **Chance** (100 % par défaut) : la probabilité qu'un pas qui devrait ratcher le fasse.
    Sinon, il joue une seule note. À 50 %, un pas sur deux environ, au hasard.
    **Span** (100 % par défaut) : la part du pas que dure la rafale. Avec Time sur Fit, les
    répétitions se répartissent sur cette part (à 50 %, toutes dans la première moitié du
    pas, puis silence) ; avec une durée fixe, celles qui commencent après sont coupées.
    **Repeat Gate** (75 % par défaut) : durée de chaque répétition, en % de l'écart entre deux
    répétitions (court : roulement staccato ; 100 % : legato). La première note garde le Gate.
  - **Probability** : chance, en %, que le pas joue.

### Settings (l'engrenage ⚙ à droite du titre)

L'engrenage remplace le panneau de droite par les réglages globaux du device, et ouvre à
leur droite une **aide** : ce que fait chaque partie du device, en une ligne (le device
s'élargit le temps de l'afficher). Cliquer à nouveau l'engrenage, ou le nom d'une modulation,
ramène le panneau.

- **Pitch Tracking** (désactivé par défaut) : désactivé, l'instrument ne reçoit **jamais** le
  bend des doigts (il reçoit un bend neutre) : glisser le doigt ne change pas la hauteur des
  notes. Pitch peut quand même piloter une modulation. Activé, chaque note suit le bend de sa
  touche.
- **MPE Thru — Slide / Pressure** : désactivé (par défaut), une expression qui pilote une
  modulation **n'est pas envoyée à l'instrument** (par exemple, Pressure pilote la Velocity
  sans que l'instrument réagisse aussi à la pression). Activé, l'instrument la reçoit aussi.
  Une expression qui ne pilote rien passe toujours.
- **Reading — Relative / Absolute** (Relative par défaut), pour toutes les modulations : en
  Relative, Pitch et Slide se comptent **depuis la valeur qu'avait la note à son début**.
  Une note démarre donc sans modulation, où que le doigt se pose ; c'est en bougeant qu'on module.
  - Pitch : l'écart au bend de départ, dans un sens ou l'autre (maximum à Pitch Range).
  - Slide : l'écart au slide de départ, dans un sens ou l'autre (maximum à 64 d'écart).
  - En Absolute : Pitch = écart à la hauteur de la touche, Slide = valeur brute / 127.
  - Pressure est toujours absolue.
- **Dead Zone** (5 % par défaut, jusqu'à 50 %), pour toutes les modulations : le début de la
  course de l'expression ne fait rien (doigt posé, petit tremblement), puis le reste couvre
  toute la plage. Par exemple, à 20 %, une pression de 60 % donne la moitié de la modulation.
- **Pitch Range** : combien de demi-tons de bend (vers le haut ou le bas) donnent
  l'expression Pitch maximale. Le bend MPE est supposé à ±48 demi-tons (standard MPE).

Le reste du MIDI (CC, pressure…) traverse le device. Slide et Pressure, quand elles ne
pilotent rien (ou que leur Thru est activé), continuent d'arriver à l'instrument, sur le canal
de chaque touche ; le bend seulement avec Pitch Tracking.

## Timing

Le JavaScript tourne dans le fil basse priorité de Max : il ne décide jamais du moment où une
note démarre. Une horloge Max (`metro`) bat la grille dans le fil haute priorité :
1. environ 30 ms avant chaque pas (moins aux vitesses très rapides), un `delay` réveille le JS,
   qui prépare les notes du pas (hauteur, vélocité, ratchets, swing) dans un `coll` ;
2. au moment exact du pas, le `coll` est vidé dans un `pipe`, qui joue chaque note à son
   décalage (swing, ratchets).

Les notes tombent donc pile sur la grille, même si le JS a du retard, sans latence ajoutée.
L'expression est lue ~30 ms avant le pas. Seuls le premier pas (rien n'a pu être préparé) et
la fin des notes (note off, envoyée par le JS) peuvent trembler de quelques millisecondes.

Tout le MIDI que le JS envoie (note off, expressions, MIDI qui traverse) passe lui aussi par le
`pipe`, en messages entiers : il sort du même fil que les notes. Envoyés octet par octet depuis
le fil basse priorité, ses octets pouvaient s'intercaler entre ceux d'une note et corrompre
les deux (un note off qui tombe avec le note on suivant, à 100 % de gate par exemple).

## Limites connues

- Si le JS a plus de ~30 ms de retard (Live très chargé), le pas préparé part un pas trop
  tard.
- À vérifier dans Live : que `midiin` reçoit bien chaque note sur son canal MPE avec
  `is_mpe` activé, et que le menu et les barres (`multislider`) s'affichent comme prévu.

Supprimer le device pendant qu'il joue coupe toutes ses notes (pas de note bloquée dans
l'instrument).

## Fichiers

- `Arpeggiation.amxd` : le device, généré. Ne pas l'éditer à la main.
- `build.py` : génère le device avec MaxPyLang (`../.venv/bin/python build.py`) et y
  embarque `arpeggiation.js`.
- `arpeggiation.js` : la logique (séquence, horloges, MPE, modulations, panneau).
- `test/arpeggiation.test.js` : tests hors de Max, avec Node
  (`node test/arpeggiation.test.js`). Ils vérifient aussi que le `.amxd` contient le JS à
  jour : reconstruire avant de les lancer.
