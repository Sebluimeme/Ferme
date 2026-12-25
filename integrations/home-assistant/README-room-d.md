# Protection Meross du bâtiment D

`ferme_room_d.yaml` s'exécute dans Home Assistant. La température native `sensor.sous_station_bat_a_temperature_cuve` commande le thermostat `climate.smart_thermostat_2308108824334860120148e1e9d6496e` indépendamment du PC Ferme.

La protection est désactivée à sa première installation. Les helpers Home Assistant conservent son état, les deux seuils et l'état du thermostat avant coupure. Valeurs initiales : coupure à 63 °C, reprise à 66 °C. Si la sonde A est indisponible pendant que la protection est activée, le chauffage D est coupé ; il ne reprend qu'après un relevé valide au seuil haut ou une désactivation volontaire.

Lors d'une coupure, Home Assistant mémorise si D chauffait, son mode Meross et sa consigne. À la reprise, il restaure uniquement un chauffage précédemment actif. Un arrêt manuel demandé depuis Ferme pendant la coupure efface cette restauration.

Le service `ferme-chauffage-room-d.service` sur le PC reste utilisé pour transmettre les commandes et réglages depuis l'application via Firebase, ainsi que pour publier leur statut. L'automatisme de coupure et de reprise n'utilise ni ce service ni Firebase. Si le PC est éteint, la protection déjà activée continue dans Home Assistant ; l'application ne peut plus modifier ses réglages ou commander D jusqu'au retour du relais.

Installation : copier le package dans `/config/packages/`, vérifier avec `homeassistant.check_config`, recharger `input_boolean`, `input_number`, `input_text` puis l'automatisation `ferme_room_d_protection`. Initialiser les seuils à 63/66 °C avant l'activation. Ne jamais fixer `initial` sur les helpers : leurs valeurs doivent être restaurées après redémarrage.
