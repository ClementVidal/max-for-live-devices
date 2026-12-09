# Mapper

Device Max for Live (Audio Effect) : jusqu'à **16 knobs**, chacun mappable sur **jusqu'à 4
paramètres de Live** (n'importe quel paramètre de device, macro de rack, volume, pan, send…),
avec une plage min/max par cible, et **8 presets** de valeurs de knobs.

Le son traverse le device sans modification : on peut le poser sur n'importe quelle piste.

**Un seul fichier** : `Mapper.amxd` contient tout (le code JS y est embarqué). Le glisser
dans Live suffit.

## Utilisation

En survolant n'importe quel contrôle, l'Info View de Live (en bas à gauche) explique son rôle.

**En haut à gauche**
- **2 / 4 / 8 / 16** : nombre de knobs affichés. Les knobs masqués libèrent leurs cibles mais
  gardent leur mapping, qui revient si on les réaffiche.
- **1 … 8** : presets. Un clic rappelle les valeurs des 16 knobs enregistrées dans ce preset
  (les cibles suivent). Les presets vides sont grisés.
- **Store** : l'activer puis cliquer un preset pour y enregistrer les valeurs actuelles.
- **Preset** (le petit nombre) : le preset courant. C'est un paramètre Live : on peut
  l'automatiser ou le mapper à un contrôle MIDI pour changer de preset (les vides sont ignorés).

**Knobs**
- Chaque knob (`Knob 1` … `Knob 16` dans Live) s'automatise ou se mappe en MIDI comme
  n'importe quel paramètre.
- **edit** sous un knob : affiche ses cibles dans le panneau de droite. Le chiffre
  (`edit 2`) indique combien de paramètres il pilote.

**Panneau de droite (cibles du knob sélectionné)**
- **Map** : l'activer, puis cliquer un paramètre dans Live. La ligne affiche
  `Device > Paramètre` (ou `Piste > Send A` pour le mixer).
- **Min / Max** : valeur de la cible quand le knob est à 0 % / 100 %. Min > Max inverse le sens.
- **x** : supprime la cible, le paramètre redevient normal.

Comportements :
- Une cible mappée est « prise » (grisée dans Live) et suit le knob, sans créer d'étapes
  d'annulation (`live.remote~`).
- Un même paramètre ne peut être mappé qu'une fois (`already on knob N`). Les paramètres du
  Mapper lui-même et les clics sur autre chose qu'un paramètre sont refusés ; Map reste alors
  actif pour cliquer à nouveau.
- Mappings, plages et presets sont sauvés avec le Set et dans les presets du device. Les
  cibles sont retrouvées par leur chemin Live, mis à jour quand on déplace pistes ou devices.
  Une cible supprimée disparaît de la liste.
- Rappeler un preset bouge les knobs : comme dans tout Live, si un knob a de l'automation,
  elle est alors suspendue (bouton « Re-Enable Automation »).

## Fichiers

- `Mapper.amxd` : le device, généré. Ne pas l'éditer à la main.
- `build.py` : génère le device avec MaxPyLang (`../.venv/bin/python build.py`) et y embarque
  `mapper.js`.
- `mapper.js` : toute la logique (mapping, plages, presets, sauvegarde).
- `test/mapper.test.js` : tests de la logique hors Max (`node test/mapper.test.js`).
