# Preciosa

Journal personnel en glassmorphisme : pages web lues, films vus (note sur 10, podium et classement personnel), albums photo, pays visités (carte de drapeaux, progression par continent), prix remportés (vitrine de médailles par année), rubriques personnalisées et 27 trophées avec niveaux d'expérience.

En ligne : https://nguyenlamha26-design.github.io/preciosa/

- **Rubriques personnalisées** : bouton « + Rubrique » dans les onglets ; nom, icône et champs au choix (texte court ou long, nombre, date, étoiles, lien, liste de choix, oui/non).
- **Pièces jointes** : chaque élément de chaque rubrique peut recevoir des PDF, des images (miniatures, visionneuse) et des liens. Fichiers dans IndexedDB (magasin `tep`), 25 Mo maximum chacun, inclus dans la sauvegarde.
- **Langues** : vietnamien, français, anglais (`i18n.js`).
- **Thèmes** : Crépuscule, Océan, Forêt, Lavande, Ambre, Nuit (`styles.css`, attribut `data-theme`).
- **Comptes en ligne** : courriel et mot de passe (Supabase Auth, même projet que l'Univers créatif et Cap Études), confirmation par courriel, « mot de passe oublié ». Le journal se synchronise entre appareils (table `preciosa_journaux`, protégée par RLS) ; photos et pièces jointes vont dans un stockage privé par compte (bucket `preciosa`). Installation : `supabase.sql`. Mode invité (tout reste sur l'appareil) et import des anciens profils locaux depuis le menu du profil.
- **Données** : copie locale dans le navigateur (`localStorage` et IndexedDB) pour travailler hors ligne, envoyée en ligne dès que la connexion revient. Sauvegarde et restauration par fichier JSON depuis le menu du profil.
- **Carte de chaque pays** : page `#/du-lich/<code>` ; les régions (geoBoundaries, ADM1) sont coloriées selon le nombre de villes visitées, les villes sont localisées avec Open-Meteo (GeoNames) et leurs coordonnées gardées dans le journal.
- **Téléphones** : onglets sur plusieurs lignes, classement des films en cartes, champs en 16 px (pas de zoom automatique sur iPhone), marges des encoches respectées.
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
