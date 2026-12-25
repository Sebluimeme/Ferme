<!-- BEGIN PROJECT DESIGN FACTS -->
# DESIGN — Pilotage ferme

## Objectif

Permettre des saisies rapides sur le terrain et rendre immédiatement lisibles les tâches, animaux, achats, coûts, chauffage, aides et cartes.

## Choix visuels constatés

- PWA claire, pensée d’abord pour le téléphone et les zones sûres iOS.
- Vert profond de marque `#237549`, fond `#f5f5f7`, surfaces blanches, texte `#1d1d1f`.
- Neutres chauds et états métier distincts ; typographie système/Roboto.
- Contrôles et formulaires adaptés au tactile ; navigation inférieure sur mobile.

## Règles de continuité

- Cible tactile d’au moins 44 px ; taille de saisie de 16 px minimum sur mobile.
- Utiliser le système de formulaire déjà défini dans `src/app/globals.css`; ne pas introduire de grilles à deux colonnes non adaptatives dans les modales.
- Les chiffres, unités, dates et états de synchronisation doivent être explicites.
- Sur la page Chauffage, un choix de mode, de température, de seuil ou une case d’activation enregistre aussitôt le réglage. Une coche grise indique l’attente ; elle devient verte seulement après confirmation du serveur ou de Home Assistant. En cas d’échec, afficher l’erreur et rétablir la valeur connue. Les actions ponctuelles, comme arrêter un chauffage ou programmer un rappel, gardent leur bouton dédié.
- Dans le thermostat D, les boutons « Arrêter »/« Mettre en marche » et « Manuel »/« Suivre le planning » distinguent en vert le choix lu dans l’état récent de Home Assistant. Leur état `aria-pressed` porte aussi cette information ; une commande en attente ne colore pas encore son bouton.
- Quand la protection du ballon A est activée, l’accueil et la page Chauffage affichent un repère à liseré rouge en tête de contenu. Il distingue la surveillance, la coupure effective et l’absence de relevé récent.
- L’accueil place les rappels de reproduction disponibles en tête, puis la distribution rapide du fourrage ; les compteurs généraux et le niveau de citerne restent dans leurs écrans métier.
- La distribution rapide affiche les stocks de foin restants séparés en bottes et en balles, puis le tonnage restant estimé sur le tonnage total et son pourcentage. Elle regroupe ensuite les quatre choix en grille compacte : deux colonnes sur téléphone et une ligne sur grand écran.
- Chaque distribution enregistrée ajoute une ligne indépendante et supprimable dans l’historique, y compris plusieurs fois le même jour.

## Vérifications minimales

- iPhone, Android étroit et bureau ; hors ligne ; erreurs de synchronisation ; formulaires longs ; clavier ; cartes et graphiques.
<!-- END PROJECT DESIGN FACTS -->
