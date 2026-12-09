# Knob Mapper

Device Max for Live (Audio Effect) : jusqu'à **16 knobs**, chacun mappable sur **jusqu'à 4
paramètres de Live** (n'importe quel paramètre de device, macro de rack, volume, pan, send…),
avec une plage min/max par cible.

Le son traverse le device sans modification : on peut le poser sur n'importe quelle piste.

## Utilisation

1. **Knob Count** (en haut à gauche) : 2, 4, 8 ou 16 knobs affichés. Les knobs masqués
   libèrent leurs cibles mais gardent leur mapping, qui revient si on les réaffiche.
2. Cliquer **edit** sous un knob : le panneau de droite affiche ses 4 cibles.
3. Cliquer **Map** sur une ligne, puis cliquer un paramètre dans Live. La ligne affiche
   `Device > Paramètre` (ou `Piste > Send A` pour le mixer).
4. **Min % / Max %** : plage pilotée sur la cible. Min > Max inverse le sens.
5. **x** : supprime la cible.

Les knobs s'appellent `Knob 1` … `Knob 16` dans Live : on les automatise ou on les mappe à un
contrôleur MIDI comme n'importe quel paramètre.

Comportements :
- Une cible mappée est « prise » (grisée dans Live) et suit le knob : c'est `live.remote~`,
  pas de pollution de l'historique d'annulation.
- Un même paramètre ne peut être mappé qu'une fois (message `already on knob N`), et les
  paramètres du Knob Mapper lui-même sont refusés.
- Si le paramètre cliqué était déjà sélectionné dans Live, le clic ne change pas la sélection
  et rien ne se passe : cliquer un autre paramètre puis revenir.
- Les mappings sont sauvés avec le Set (chemins Live, mis à jour quand on déplace pistes ou
  devices). Une cible supprimée disparaît de la liste.

## Fichiers

- `build.py` : génère `Knob Mapper.amxd` avec MaxPyLang (`../.venv/bin/python build.py`).
- `mapper.js` : toute la logique (mapping, plages, sauvegarde). Doit rester à côté du `.amxd`
  tant que le device n'est pas « Freeze ». Pour le distribuer : ouvrir dans Max et Freeze.
- `test/mapper.test.js` : tests de la logique hors Max (`node test/mapper.test.js`).
