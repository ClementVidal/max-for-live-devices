# LC3 Mapper : rapport de performance (version 2.2)

Mesures refaites le 2026-12-17 pour les banques (2.1) et après leur correction (2.2), voir
« Versions 2.1 et 2.2 : les banques ». Le reste du rapport vient de la passe faite le 2026-12-13 (version 1.4) sur `launchcontrol.js` (le lien avec le Launch Control 3) et
`mapper.js` (les knobs et leurs cibles).

## En bref

- **L'audio n'est pas en jeu.**
  - Le JavaScript du device ne tourne jamais dans le thread audio : Max interdit la Live API
    dans le thread haute priorité.
  - Les valeurs des knobs partent vers leurs cibles par des `live.remote~`, l'objet prévu pour
    ça (pas d'undo, pas d'appel Live API par valeur).
- **Ce qui pouvait peser, c'est l'interface de Live.** Les appels Live API s'exécutent sur le
  thread principal. La passe a donc compté ces appels pour chaque événement, et réduit ceux
  qui grossissaient avec le nombre de Mappers ou de mappings.
- **Deux bugs trouvés en mesurant**, corrigés :
  - après avoir **déplacé** un Mapper sur une autre piste, le LC3 restait éteint (aucun Mapper
    ne le reprenait) ;
  - **supprimer** le Mapper lié relâchait puis reprenait les 49 contrôles du LC3 : 98
    reconstructions de la MIDI map de Live d'un coup.
- Rien dans le device ne boucle sans fin. Chaque tâche répétée a une fréquence fixe et faible,
  et chaque parcours de la Live API a une limite.

## Comment c'est mesuré

`lc3-mapper/test/perf.js` charge 1, 4 ou 16 LC3 Mappers dans un faux Set Live qui partage le
Global, comme dans Max, avec une horloge virtuelle. Pour chaque événement, il compte :

| Colonne | Ce que c'est |
|---|---|
| api | objets `LiveAPI` créés (le coût principal d'un accès à Live) |
| get / call | lectures de propriétés / appels de fonctions Live |
| cb | rappels d'observers reçus par le JavaScript |
| task | exécutions de `Task` (timers) |
| midi | messages envoyés au LC3 |
| grab | `grab_control` / `release_control` : chacun fait reconstruire la MIDI map de Live |
| observers | observers actifs après l'événement |

Ce sont des **comptes, pas des temps** : la durée réelle d'un appel Live API ne se mesure que
dans Live. Pour relancer la mesure :

```bash
node lc3-mapper/test/perf.js
```

## Ce qui tourne en permanence (Set au repos)

| Quoi | Fréquence | Coût |
|---|---|---|
| Poll de chaque Mapper (`launchcontrol.js`) | toutes les 100 ms | lit le Global partagé, aucun appel Live ; 1 `get` par seconde pour voir si le device a été déplacé |
| Vérification des chemins des cibles (`mapper.js`) | toutes les secondes | 8 slots sur 64 par seconde, 1 objet LiveAPI par slot mappé ; tour complet en 8 s |
| Envoi MIDI au LC3 | toutes les 10 ms, **seulement** s'il y a des messages en attente | s'arrête dès que la file est vide |
| LEDs des valeurs | regroupées toutes les 40 ms pendant qu'on tourne | rien au repos |

Au repos, avec 16 Mappers : 160 polls par seconde (lecture de variables, de l'ordre de la
microseconde chacun), 16 `get` par seconde, et au plus 128 objets LiveAPI par seconde si les
16 Mappers ont tous leurs 64 slots mappés. Avec 4 Mappers de 16 mappings : 8 par seconde.

### Observers actifs

| Qui | Nombre | Rôle |
|---|---|---|
| Chaque Mapper | 2 | nom de sa piste, nom du device (la piste sélectionnée n'est plus observée depuis la 2.0) |
| Chaque Mapper (`mapper.js`) | 2 | pistes et pistes de retour ajoutées, supprimées ou déplacées |
| **Seulement** le Mapper qui a le LC3 | 49 | 16 encodeurs, 16 touchers, 8 boutons, Shift, Track / Page |

Avant la passe, chaque Mapper qui avait eu le LC3 une fois **gardait ses 49 observers**. Dans
un Set de 16 Mappers parcourus, ça faisait jusqu'à 830 observers, et chaque valeur d'encodeur
appelait les 16 Mappers. Maintenant ils sont libérés dès qu'un Mapper lâche le LC3 :
81 observers pour 16 Mappers (97 en 1.4), et une valeur d'encodeur n'appelle qu'un seul Mapper.

## Événement par événement (16 Mappers, version 1.4)

| Événement | api avant → après | Autres changements |
|---|---|---|
| Ouverture du Set | 231 → 199 | une fois ; 49 grabs (contrôles pris une seule fois pour tout le Set) |
| Sélectionner une piste **sans** Mapper | 81 → **0** | la piste sélectionnée vient de la notification ; chaque Mapper publie sa piste dans le Global |
| Sélectionner la piste d'un autre Mapper | 109 → 56 | 56 : le Mapper qui prend le LC3 crée ses 49 observers |
| Tourner un encodeur (100 valeurs) | 0 → 0 | cb : 1 Mapper appelé par valeur au lieu de tous ceux qui avaient eu le LC3 |
| Track > (passer au Mapper suivant) | 20 → 69 | +49 : les observers du nouveau Mapper (le prix de la libération ci-dessus, une fois par changement) |
| Ajouter un Mapper | 11 → 9 | |
| Déplacer un Mapper sur une autre piste | 87 → 65 | **corrigé** : le LC3 suit maintenant le Mapper déplacé |
| Supprimer le Mapper qui a le LC3 | grabs 98 → **49** | plus de DAW off / on ni d'effacement du LC3 : il passe comme dans un Track > |

## Ajout, suppression, déplacement

**Ajouter un Mapper :**
- il trouve sa piste (2 à 3 lectures), s'inscrit dans le Global avec sa banque et crée ses 2
  observers ;
- `mapper.js` envoie l'état aux 64 `live.remote~` et crée ses banks Push et ses 2 observers ;
- les autres Mappers ne font rien.

**Supprimer un Mapper :**
- il se retire du Global, arrête ses observers et ses 13 timers, même si Max libère l'instance
  de toute façon ;
- **s'il avait le LC3**, il le lâche comme dans un Track > : LEDs et mode DAW restent, et un
  autre Mapper le reprend en moins d'une seconde (le dernier qui l'avait dans la banque du LC3,
  sinon le premier de cette banque, sinon le premier de la première banque non vide). Si personne ne le reprend dans les 5 s, le LC3 repasse en mode normal ;
- si c'était le **dernier** Mapper du Set, le LC3 est rendu à Live (contrôles relâchés, mode
  normal).

**Déplacer un Mapper :**
- sur la même piste : rien à faire ;
- vers une autre piste : il s'en aperçoit en une seconde au plus (1 lecture par seconde). Il
  suit alors le nom de sa nouvelle piste et prend sa nouvelle place dans sa banque ;
- les chemins des paramètres mappés, enregistrés avec le Set pour retrouver les cibles à la
  réouverture, sont revérifiés tout de suite quand des pistes bougent, et sinon en 8 s au plus.

**Glisser un range** (champ du device ou encodeur en EDIT KNOB) : l'état du Set est enregistré
une fois le geste fini (300 ms), et non plus à chaque pas.

**Valeur à l'écran du LC3** (1.5) : seul le Mapper qui a le LC3 la calcule, et seulement pour
un knob à une seule cible. Un appel Live API (`str_for_value`) par knob qui bouge, au plus toutes
les 40 ms (25 par seconde pendant qu'on tourne), depuis un Task (jamais dans le thread
haute priorité, où l'automation fait bouger les knobs). Rien quand la valeur n'a pas changé ;
le min / max du paramètre est lu une seule fois. Les Mappers sans le LC3 ne font rien, même
avec de l'automation.

## Versions 2.1 et 2.2 : les banques

Depuis la 2.0, le LC3 ne suit plus la piste sélectionnée : **sélectionner une piste ne coûte
plus aucun appel Live** (seulement le poll habituel). Les flèches font passer le LC3 d'un
Mapper à l'autre dans une banque (Track < >) ou d'une banque à l'autre (Page Up / Down).

Objets LiveAPI créés (api) avec 16 Mappers (la moitié en banque 2), en 2.1 puis en 2.2 ; les
autres colonnes ne changent pas entre les deux :

| Événement | api 2.1 | api 2.2 | get | call | midi | grab |
|---|---|---|---|---|---|---|
| Ouverture du Set | 933 | **197** | 131 | 356 | 209 | 49 |
| Au repos, 10 s | 30 | 30 | 160 | 0 | 0 | 0 |
| 8 Mappers passés en banque 2 | 48 | 16 | 16 | 9 | 9 | 0 |
| Sélectionner une piste | 0 | **0** | 16 | 0 | 0 | 0 |
| Tourner un encodeur (100 valeurs) | 0 | 0 | 0 | 1 | 1 | 0 |
| Track > (Mapper suivant de la banque) | 213 | **53** | 35 | 255 | 206 | 0 |
| Page Up (banque 2) | 340 | **68** | 19 | 255 | 206 | 0 |
| Bouton Take LC3 (sur un autre Mapper) | 150 | 54 | 35 | 246 | 197 | 0 |
| Ajouter un Mapper | 61 | 27 | 40 | 9 | 9 | 0 |
| Déplacer un Mapper sur une autre piste | 61 | 27 | 25 | 9 | 9 | 0 |
| Supprimer le Mapper qui a le LC3 | 213 | 69 | 35 | 304 | 206 | 49 |

**Régression de la 2.0, corrigée en 2.2** : par rapport à la 1.4, l'ouverture du Set (199 → 933 objets
LiveAPI), Track > (69 → 213) et Page Up (340) en créent beaucoup plus. La cause :
`orderedMappers()` (l'ordre des Mappers d'une banque) crée un objet LiveAPI par Mapper du Set
à chaque appel, et il est appelé plusieurs fois par événement : à l'ouverture, chacun des 16
Mappers cherche qui doit prendre le LC3 ; après un passage, le Mapper qui a le LC3 redessine
l'écran et les 4 flèches, et Page Up parcourt jusqu'à 3 banques. Ce sont des objets créés sur
le thread principal, pas dans le thread audio, et aucun ne s'accumule (les observers restent à
81). La 2.2 garde cet ordre dans le Global, partagé par tous les Mappers : il est recalculé quand
la liste des Mappers ou les banques changent, et au plus tard après 1 s (`ORDER_MS` : une
piste déplacée dans Live change l'ordre sans prévenir). Un événement coûte donc au plus une
lecture de l'ordre (16 objets LiveAPI avec 16 Mappers). Dans `perf.js`, les événements
s'enchaînent en moins d'une seconde de temps réel : chacun profite de l'ordre gardé par le
précédent, et dans Live un événement isolé peut coûter ces 16 objets en plus.

## Ce qui n'est pas vérifiable ici

- **Les temps réels** dans Live : la mesure compte les appels, elle ne les chronomètre pas.
  Pour vérifier :
  1. ouvrir un Set avec beaucoup de Mappers ;
  2. tourner un encodeur, enchaîner Track < > et Page Up / Down rapidement ;
  3. regarder si l'interface de Live reste fluide (le CPU meter de Live mesure l'audio, pas
     l'interface).
- **Le déplacement d'un device dans Live** : la doc Cycling '74 ne dit pas si Live garde
  l'instance JavaScript ou la recrée. Les deux cas sont gérés : si elle est recréée, c'est un
  ajout plus une suppression, et la reprise du LC3 s'applique.
- **Les observers arrêtés** avec `property = ""` : c'est la pratique courante, mais la doc ne
  le décrit pas. Si Live ne les arrêtait pas, on reviendrait au coût d'avant (rappels ignorés
  par les Mappers sans le LC3), sans bug.
