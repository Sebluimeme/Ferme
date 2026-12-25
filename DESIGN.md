<!-- BEGIN PROJECT DESIGN FACTS -->
# DESIGN — Pilotage ferme

## Objectif

Permettre des saisies rapides sur le terrain et rendre immédiatement lisibles les tâches, animaux, achats, coûts, chauffage, aides et cartes.

## Parcours et résultat attendu

- Public : équipe de la ferme. Téléphone en priorité, bureau pour la consultation détaillée.
- Accueil : voir les rappels de reproduction disponibles, enregistrer une distribution, puis repérer les tâches urgentes. Une action dans une liste doit être utilisable au clavier et garder le nom complet de l’animal, de la tâche ou du véhicule.
- Connexion : identifier les deux champs sans dépendre de leur contenu ; conserver l’adresse saisie après une erreur ; afficher le résultat réel de la tentative.
- Écrans métier : une saisie enregistrée doit être vérifiable à la réouverture. Si le réseau ou la synchronisation échoue, l’état affiché doit correspondre à la conservation effective des données.
- Dépenses : photographier plusieurs pages ou joindre un PDF, relire les valeurs proposées, choisir le type de justificatif et répartir le total entre les productions. Le document et le brouillon restent sur l’appareil jusqu’à l’enregistrement confirmé. Un état des sommes ou une dépense similaire demande une vérification explicite du double comptage.
- À l’ajout d’une dépense, choisir « Scanner un document » ou « Saisir manuellement ». Le premier chemin place la photo et le PDF avant les champs ; le second place les champs avant le justificatif facultatif. Les deux utilisent la même validation et la même sauvegarde.
- « Scanner un document » ouvre l’appareil photo sur l’action de l’utilisateur. Le choix d’une photo ou d’un PDF reste accessible. Après sélection, la lecture démarre et propose directement montant, date, référence, intitulé et type d’achat quand ils sont reconnus ; toute proposition reste corrigeable avant enregistrement.
- Pour une affectation, demander d’abord le type de dépense et l’activité concernée. L’association à une machine du parc ne s’affiche que pour carburant, entretien/réparation ou achat de matériel, sauf pour permettre de corriger un ancien lien. La reproduction animale est distincte des semences végétales. Les anciennes catégories comptables restent lisibles sans migration automatique.

## Choix visuels constatés

- PWA claire, pensée d’abord pour le téléphone et les zones sûres iOS.
- Vert profond de marque `#237549`, fond `#f5f5f7`, surfaces blanches, texte `#1d1d1f`.
- Neutres chauds et états métier distincts ; typographie système/Roboto.
- Contrôles et formulaires adaptés au tactile ; navigation inférieure sur mobile.
- Thèmes clair et sombre automatiques. Les deux doivent être vérifiés ; la couleur d’action reste verte, conformément à la marque existante.
- Composants communs : `src/components/ui/FarmUI.tsx` et ses styles, navigation dans `AppFrame.module.css`, formulaires partagés dans `src/app/globals.css`. Le projet utilise déjà Tailwind et des composants maison : une nouvelle bibliothèque de composants demande une justification sur un besoin concret.
- Tokens sémantiques `--farm-*` dans `src/app/globals.css` ; les nouvelles couleurs d’interface doivent en dériver. Grille d’espacement de 4 px, cartes de 20 px, contrôles de 14 px et action principale en pilule.

## Règles de continuité

- Cible tactile d’au moins 44 px ; taille de saisie de 16 px minimum sur mobile.
- Utiliser le système de formulaire déjà défini dans `src/app/globals.css`; ne pas introduire de grilles à deux colonnes non adaptatives dans les modales.
- Les chiffres, unités, dates et états de synchronisation doivent être explicites.
- L’accueil place les rappels de reproduction disponibles en tête, puis la distribution rapide du fourrage ; les compteurs généraux et le niveau de citerne restent dans leurs écrans métier.
- La distribution rapide affiche les stocks de foin restants séparés en bottes et en balles, puis le tonnage restant estimé sur le tonnage total et son pourcentage. Elle regroupe ensuite les quatre choix en grille compacte : deux colonnes sur téléphone et une ligne sur grand écran.
- Chaque distribution enregistrée ajoute une ligne indépendante et supprimable dans l’historique, y compris plusieurs fois le même jour.

## Méthode pour les prochains écrans

1. Décrire la tâche, les données indispensables, les états vide/chargement/erreur et le résultat vérifiable.
2. Réutiliser les tokens, la navigation et les composants existants avant d’ajouter un composant. Garder les libellés, données et comportements métier.
3. Vérifier un écran complet à 320, 390 et 1280 px en clair et sombre, puis au clavier. Corriger le débordement, la taille des cibles et les contrastes observés.
4. Pour une nouvelle direction visuelle, utiliser des captures fournies par Sébastien comme références explicites. Une capture sert à cadrer le style, pas à prouver le fonctionnement.

## Vérifications minimales

- iPhone, Android étroit et bureau ; hors ligne ; erreurs de synchronisation ; formulaires longs ; clavier ; cartes et graphiques.
- 25 décembre 2026 : build Next.js et contrôle TypeScript réussis. Écran de connexion vérifié dans Chromium en clair et sombre ; à 320, 390 et 1280 px, champs de 16 px, bouton de 56 px, focus par label et Tab, sans débordement horizontal. Audit `ux-ui` de la version de production : 0 erreur sur cet écran.
- Le signalement de couleurs hors tokens concerne encore les utilitaires Tailwind et les anciens écrans ; la migration doit se faire écran par écran. L’accueil après connexion, les parcours métier, l’installation sur appareil réel et la synchronisation hors ligne restent à vérifier avec une session autorisée.
<!-- END PROJECT DESIGN FACTS -->
