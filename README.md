# Preciosa

Journal personnel en glassmorphisme : pages web lues, films vus (note sur 10, podium et classement personnel), albums photo, pays visités (carte de drapeaux, progression par continent), prix remportés (vitrine de médailles par année), rubriques personnalisées et 27 trophées avec niveaux d'expérience.

En ligne : https://nguyenlamha26-design.github.io/preciosa/

- **Rubriques personnalisées** : bouton « + Rubrique » dans les onglets ; nom, icône et champs au choix (texte court ou long, nombre, date, étoiles, lien, liste de choix, oui/non).
- **Pièces jointes** : chaque élément de chaque rubrique peut recevoir des PDF, des images (miniatures, visionneuse) et des liens. Fichiers dans IndexedDB (magasin `tep`), 25 Mo maximum chacun, inclus dans la sauvegarde.
- **Langues** : vietnamien, français, anglais (`i18n.js`).
- **Thèmes** : Crépuscule, Océan, Forêt, Lavande, Ambre, Nuit (`styles.css`, attribut `data-theme`).
- **Profils** : portail de connexion ; chaque profil a un nom, un avatar et un code secret gardé haché (SHA-256 salé). Accès invité possible.
- **Données** : tout reste dans le navigateur (textes dans `localStorage`, photos réduites à 1600 px dans IndexedDB). Sauvegarde et restauration par fichier JSON depuis le menu du profil.
- **Accessibilité** : lien d'évitement, navigation au clavier, libellés pour les lecteurs d'écran, respect de « réduire les animations » et « réduire la transparence ».

| Fichier | Rôle |
|---|---|
| `index.html` | page unique |
| `app.js` | portail, onglets, formulaires, photos, trophées |
| `i18n.js` | textes dans les trois langues |
| `quoc-gia.js` | pays par continent (noms via `Intl.DisplayNames`) |
| `styles.css` | verre dépoli et thèmes |

## Publier

Le dossier est publié dans le dépôt `preciosa` (GitHub Pages, branche `main`) :

```bash
git subtree split --prefix preciosa -b preciosa-pages
git push preciosa preciosa-pages:main
```
