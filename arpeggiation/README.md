# Arpeggiation

Device Max for Live (MIDI Effect) : un **arpégiateur MPE à pas** (version 2.0). Un
séquenceur de 1 à 32 pas joue les notes de l'accord tenu, au tempo de Live. Chaque pas dit
**quelle note de l'accord** jouer (1 = la plus grave), avec sa propre vélocité et son propre
gate. **Gate** et **Velocity** ont chacun un knob mappable en MIDI, et peuvent être pilotés
par une expression MPE de la note jouée : Pitch (bend), Slide (CC74) ou Pressure.

À placer avant un instrument MPE, sur une piste MIDI. Le device est déclaré MPE
(`is_mpe`) : chaque note sort sur le canal MPE de sa touche, avec son expression.

**Un seul fichier** : `Arpeggiation.amxd` contient tout (le code JS y est embarqué).

## Utilisation

En survolant n'importe quel contrôle, l'Info View de Live (en bas à gauche) explique son rôle.

**Colonne de gauche**
- **Rate** : durée d'un pas, de 1/4 à 1/64 (D pointé, T triolet). Quand Live joue, les pas
  tombent sur la grille de Live. Live à l'arrêt, la séquence démarre dès la première touche,
  au tempo de Live.
- **Steps** : nombre de pas avant que la séquence boucle (1 à 32).
- **Swing** : retarde un pas sur deux, jusqu'à un demi-pas à 100 %. Quand Live joue, ce
  sont toujours les pas entre les temps forts de la grille de Live (à 1/16 : le « e » et le
  « a »).
- **Hold** : les notes continuent après qu'on a relâché les touches. Un nouvel accord
  (joué une fois toutes les touches relâchées) remplace le précédent.
- **Retrig** : activé, un nouvel accord (joué une fois toutes les touches relâchées) fait
  repartir la séquence du pas 1. Désactivé, quand Live joue, la séquence suit la position
  de la chanson (le pas 1 tombe sur les débuts de mesure quand la séquence divise la
  mesure). Live à l'arrêt, la séquence repart du pas 1 quand on rejoue après avoir tout
  relâché.

**Les pas** (au centre). Trois onglets sous la grille :
- **Notes** : 7 lignes, numérotées de 1 (en bas, la note la plus grave de l'accord) à 7 (la
  plus aiguë). Cliquer une case choisit la note du pas ; glisser peint plusieurs pas.
  Recliquer la note d'un pas le passe en OFF.
  - Un pas qui demande une note que l'accord n'a pas (4 sur un accord de 3 notes) ne joue
    rien. Au-delà de 7 notes tenues, seules les 7 plus graves comptent. La ligne « chord »
    au-dessus de la grille indique combien de notes sont tenues.
- **Rangée ON** (sous la grille, dans les trois onglets) : un pas **OFF** prolonge la note
  précédente (une liaison, dessinée en orange pâle). Cliquer ou glisser allume ou éteint
  les pas.
- **Velocity** / **Gate** : une barre par pas ON, de 0 à 100 % (100 % par défaut), qu'on
  dessine à la souris. Un pas OFF n'a pas de valeur propre.
- **Le dé** ⚄ (en haut à droite) tire au hasard ce que montre l'onglet, sur les pas
  utilisés : les notes (et quels pas sont ON, le premier toujours), les vélocités ou les
  gates.
- La séquence est enregistrée avec le Set.

**Gate et Velocity** : un knob chacun (`Gate`, `Velocity` dans Live), automatisable et
mappable en MIDI.
- `valeur = Min + (Max − Min) × pas × knob × MPE`, où pas, knob et MPE vont de 0 à 1. Sans
  source MPE, MPE = 1. Avec tous les pas à 100 % et sans source, le knob règle seul la
  valeur, de Min à Max.
- **Gate** : durée de la note en % du pas. Une note liée (suivie de pas OFF) dure ce
  pourcentage de toute sa longueur : 3 pas à 50 % = 1,5 pas. Au-delà de 100 % (Max jusqu'à
  200 %), les notes se chevauchent.
- **Velocity** : 0 à 127.
- Une barre orange sous le knob montre l'expression MPE reçue (dernière touche jouée).
- L'expression est lue au début de chaque pas, sur la note que joue ce pas.

Cliquer le nom (Gate, Velocity) l'affiche dans le **panneau de droite** ; les onglets
Velocity et Gate le font aussi :
- **Min / Max** : la plage. Min > Max inverse le sens.
- **MPE Source** : None, Pitch, Slide ou Pressure. Chaque expression ne pilote qu'une
  modulation : la choisir ici la retire de l'autre.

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
   qui prépare la note du pas (hauteur, vélocité, durée, swing) dans un `coll` ;
2. au moment exact du pas, le `coll` est vidé dans un `pipe`, qui joue la note à son
   décalage (swing).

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
- À vérifier dans Live : que la vue des pas (`v8ui` avec le code embarqué) s'affiche et
  répond à la souris, et que la séquence (`pattr` en paramètre caché) est bien rechargée
  avec le Set.
- Non repris de la version 1 (pour l'instant) : Mode, Octaves, Ratchet, Probability,
  Velocity × Played.

Supprimer le device pendant qu'il joue coupe toutes ses notes (pas de note bloquée dans
l'instrument).

## Fichiers

- `Arpeggiation.amxd` : le device, généré. Ne pas l'éditer à la main.
- `build.py` : génère le device avec MaxPyLang (`../.venv/bin/python build.py`) et y
  embarque `arpeggiation.js` et `stepview.js`.
- `arpeggiation.js` : la logique (séquence, horloges, MPE, modulations, panneau, sauvegarde
  de la séquence).
- `stepview.js` : la vue des pas (`v8ui`) : dessin de la grille et des barres, édition à la
  souris.
- `test/arpeggiation.test.js` : tests hors de Max, avec Node
  (`node test/arpeggiation.test.js`). Ils vérifient aussi que le `.amxd` contient les JS à
  jour : reconstruire avant de les lancer.
