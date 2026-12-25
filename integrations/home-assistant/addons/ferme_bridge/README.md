# Extension locale Ferme Bridge

Cette extension exécute les relais Ferme directement sur Home Assistant OS. Son accès à l'API Home Assistant passe par le jeton éphémère Supervisor ; le jeton Home Assistant de ce PC n'est pas copié dans l'extension. Les identifiants Firebase et Weather Underground sont lus depuis `/config/ferme-bridge.env`, hors du dépôt Git.

La configuration contient quatre drapeaux `FERME_BRIDGE_IRRIGATION`, `FERME_BRIDGE_HEATING_TELEMETRY`, `FERME_BRIDGE_HEATING_CONTROL` et `FERME_BRIDGE_ROOM_D`. Chacun vaut `0` ou `1`. Ne jamais activer un flux ici tant que son service PC équivalent tourne : deux consommateurs pourraient traiter la même commande.

Le package est assemblé par `node scripts/package-ha-addon.mjs /tmp/ferme-addon` depuis la racine du projet. Après copie dans `/addons/ferme_bridge`, recharger le magasin d'extensions et installer `local_ferme_bridge`. Les modifications du code nécessitent une nouvelle version, une copie puis `ha apps rebuild local_ferme_bridge`.

Le conteneur inclut `tzdata` et utilise `Europe/Paris` pour préserver les heures du planning d'arrosage, y compris au changement d'heure.

## État installé le 25 décembre 2026

Les quatre flux sont activés sur `local_ferme_bridge` (démarrage automatique) : arrosage et météo, relevés chauffage, réglages fioul, commandes D. Les services PC `ferme-ha-bridge`, `ferme-chauffage-bridge`, `ferme-chauffage-control` et `ferme-chauffage-room-d` sont désactivés. La citerne 2 utilise séparément le package Home Assistant `citerne_ferme_sync.yaml` ; son minuteur PC est désactivé. Les fichiers de ces anciens services restent disponibles pour un éventuel retour arrière.
