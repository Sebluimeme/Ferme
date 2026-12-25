# Protection Meross du bâtiment D

`ferme_room_d.yaml` s'exécute dans Home Assistant. La température native `sensor.sous_station_bat_a_temperature_cuve` commande le thermostat `climate.smart_thermostat_2308108824334860120148e1e9d6496e` indépendamment du PC Ferme.

La protection est désactivée à sa première installation. Les helpers Home Assistant conservent son état, les deux seuils et l'état du thermostat avant coupure. Valeurs initiales : coupure à 63 °C, reprise à 66 °C. Si la sonde A est indisponible pendant que la protection est activée, le chauffage D est coupé ; il ne reprend qu'après un relevé valide au seuil haut ou une désactivation volontaire.

Lors d'une coupure, Home Assistant mémorise si D chauffait, son mode Meross et sa consigne. À la reprise, il restaure uniquement un chauffage précédemment actif. Un arrêt manuel demandé depuis Ferme pendant la coupure efface cette restauration.

L’extension locale `Ferme Bridge` sur Home Assistant transmet les commandes et réglages depuis l’application via Firebase et publie leur statut. La coupure et la reprise s’exécutent directement dans Home Assistant. L’application et la protection continuent donc à fonctionner quand le PC est éteint.

Installation : copier le package dans `/config/packages/`, vérifier avec `homeassistant.check_config`, recharger `input_boolean`, `input_number`, `input_text` puis l'automatisation `ferme_room_d_protection`. Initialiser les seuils à 63/66 °C avant l'activation. Ne jamais fixer `initial` sur les helpers : leurs valeurs doivent être restaurées après redémarrage.
