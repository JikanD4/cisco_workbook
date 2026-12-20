const lessons = [
  {
    "title": "Administration",
    "desc": "Accès Web, SSH, comptes, droits et réglages",
    "path": "Configuration › Système ; Administrateurs",
    "why": "La première étape consiste à protéger l’accès au firewall lui-même, avant de filtrer les communications des utilisateurs. Un accès administrateur n’est pas une règle de transit.",
    "prereq": [
      "Accès local de secours et poste autorisé sur le réseau de gestion.",
      "Identifier la version SNS, les ports et le certificat présenté."
    ],
    "fields": [
      [
        "Poste administrateur",
        "192.168.99.10/24",
        "Client HTTPS"
      ],
      [
        "Interface de gestion",
        "192.168.99.1/24",
        "Passerelle du réseau ADMIN"
      ],
      [
        "Compte",
        "admin-tech (exemple)",
        "Droits limités à ses missions"
      ]
    ],
    "flow": [
      "Poste ADMIN\n192.168.99.10",
      "HTTPS / réseau dédié",
      "Firewall\n192.168.99.1"
    ],
    "steps": [
      [
        "Se connecter",
        "Depuis le poste de gestion, ouvrir https://192.168.99.1 après avoir configuré cette adresse dans un environnement de test. Vérifier le certificat avant authentification."
      ],
      [
        "Créer un administrateur",
        "Dans le module Administrateurs (Système), attribuer les droits à un compte nominatif. Distinguer consultation et modification."
      ],
      [
        "Limiter les accès",
        "Dans les paramètres d’administration, autoriser uniquement le réseau ADMIN ; désactiver SSH si non utilisé. Tester la nouvelle session avant de fermer l’ancienne."
      ],
      [
        "Préparer la suite",
        "Régler l’heure, relever la configuration des interfaces et exporter une sauvegarde."
      ]
    ],
    "tests": [
      [
        "Poste ADMIN",
        "HTTPS vers FW",
        "Accès possible"
      ],
      [
        "Poste LAN",
        "HTTPS administration",
        "Refus attendu"
      ]
    ],
    "fix": [
      [
        "Accès perdu",
        "Vérifier le câblage et la politique d’administration ; utiliser l’accès de secours prévu."
      ],
      [
        "Certificat inattendu",
        "Ne pas saisir les identifiants ; contrôler l’identité du firewall."
      ]
    ],
    "warning": "Conserver un accès de secours local. Ne pas appliquer une restriction distante sans moyen de retour.",
    "source": "https://documentation.stormshield.eu/SNS/v4/fr/Content/User_Configuration_Manual_SNS_v4/Administrators/Administrators_tab.htm",
    "extra": []
  },
  {
    "title": "Interfaces et VLAN",
    "desc": "LAN, WAN, DMZ, interfaces physiques, VLAN et bridge",
    "path": "Configuration › Réseau › Interfaces",
    "why": "Chaque zone dispose de son propre réseau IP. Le firewall devient la passerelle ; les échanges entre zones passent ainsi par ses règles.",
    "prereq": [
      "Quatre ports ou un trunk correctement configuré ; pas de chevauchement entre réseaux.",
      "Préserver le port de gestion pendant les modifications."
    ],
    "fields": [
      [
        "out / WAN",
        "198.51.100.2/24",
        "Passerelle amont 198.51.100.1"
      ],
      [
        "in / LAN",
        "192.168.10.1/24",
        "PC et serveur DNS"
      ],
      [
        "dmz1 / DMZ",
        "192.168.30.1/24",
        "Serveur WEB"
      ],
      [
        "ADMIN",
        "192.168.99.1/24",
        "Gestion"
      ]
    ],
    "flow": [
      "PC-LAN\n192.168.10.10",
      "FW\nLAN / WAN / DMZ",
      "SRV-WEB\n192.168.30.10"
    ],
    "steps": [
      [
        "Repérer les ports",
        "Configuration > Réseau > Interfaces : identifier les interfaces présentes et leur mode. Les noms in, out et dmz1 sont des exemples, pas des garanties de câblage."
      ],
      [
        "Configurer les interfaces",
        "Dans chaque interface, définir l’IPv4 et le masque. Déclarer les zones internes comme protégées selon le plan, et le WAN externe. Appliquer avec accès de secours."
      ],
      [
        "Ajouter un VLAN si nécessaire",
        "Sur le port parent du trunk, créer une interface VLAN, par exemple ID 20 et 192.168.20.1/24. Côté switch, autoriser le VLAN 20 sur le trunk."
      ],
      [
        "Configurer les postes",
        "PC-LAN : 192.168.10.10/24, passerelle 192.168.10.1 ; SRV-WEB : 192.168.30.10/24, passerelle 192.168.30.1."
      ]
    ],
    "tests": [
      [
        "PC-LAN",
        "Lien + passerelle locale",
        "Lien actif ; ICMP si autorisé"
      ],
      [
        "Trunk",
        "VLAN 20",
        "Tags identiques aux deux extrémités"
      ]
    ],
    "fix": [
      [
        "Pas de lien",
        "Vérifier port, câble et activation."
      ],
      [
        "VLAN inaccessible",
        "Comparer VLAN parent, tag, IP et configuration du switch."
      ]
    ],
    "warning": "Modifier l’interface de gestion peut couper la session. Prévoir un retour arrière.",
    "source": "https://documentation.stormshield.eu/SNS/v4/fr/Content/User_Configuration_Manual_SNS_v4/Interfaces/INTERFACES.htm",
    "extra": []
  },
  {
    "title": "Objets réseau",
    "desc": "Hôtes, réseaux, plages, services et groupes",
    "path": "Configuration › Objets › Objets réseau",
    "why": "Les objets sont des noms réutilisables qui représentent des IP, réseaux ou services. Ils rendent les règles lisibles et évitent de ressaisir une adresse à chaque fois.",
    "prereq": [
      "Interfaces configurées ; plan IP connu."
    ],
    "fields": [
      [
        "NET_LAN",
        "Réseau",
        "192.168.10.0/24"
      ],
      [
        "NET_DMZ",
        "Réseau",
        "192.168.30.0/24"
      ],
      [
        "NET_ADMIN",
        "Réseau",
        "192.168.99.0/24"
      ],
      [
        "SRV_WEB",
        "Machine",
        "192.168.30.10"
      ],
      [
        "SRV_DNS",
        "Machine",
        "192.168.10.53"
      ],
      [
        "GW_WAN",
        "Machine",
        "198.51.100.1"
      ],
      [
        "PUB_WEB",
        "Machine",
        "198.51.100.2"
      ],
      [
        "POOL_LAN",
        "Plage IP",
        "192.168.10.100–192.168.10.199"
      ],
      [
        "HTTPS / SSH / DNS",
        "Services",
        "TCP 443 / TCP 22 / TCP+UDP 53"
      ]
    ],
    "flow": [
      "IP ou port",
      "Objet nommé",
      "Règles / NAT / VPN"
    ],
    "steps": [
      [
        "Créer les objets réseau",
        "Configuration > Objets > Objets réseau : ajouter un objet du type correspondant à chaque ligne. Les noms ci-dessus sont libres."
      ],
      [
        "Renseigner les valeurs",
        "Pour les réseaux, saisir adresse et masque ; pour les machines, l’adresse unique ; pour la plage, les bornes."
      ],
      [
        "Vérifier les services",
        "Réutiliser les objets services préexistants si leurs ports et protocoles correspondent. Ne pas confondre objet machine et réseau."
      ],
      [
        "Réutiliser",
        "Choisir NET_LAN comme source et SRV_WEB comme destination dans la fiche Filtrage."
      ]
    ],
    "tests": [
      [
        "NET_LAN",
        "192.168.10.10",
        "Appartient au réseau"
      ],
      [
        "SRV_WEB",
        "192.168.30.11",
        "Ne correspond pas"
      ]
    ],
    "fix": [
      [
        "Mauvais objet",
        "Contrôler le type et le masque."
      ],
      [
        "Modification globale",
        "Examiner les règles réutilisant l’objet avant de changer son IP."
      ]
    ],
    "warning": "Modifier un objet partagé affecte potentiellement plusieurs règles.",
    "source": "https://documentation.stormshield.eu/SNS/v4/fr/Content/User_Configuration_Manual_SNS_v4/Network_objects/NETWORK_OBJECTS.htm",
    "extra": []
  },
  {
    "title": "Routage",
    "desc": "Passerelle par défaut, routes statiques, PBR et route retour",
    "path": "Configuration › Réseau › Routage",
    "why": "Le routage choisit par où sortir. Il ne donne pas l’autorisation de traverser le pare-feu. Les réseaux connectés directement n’ont pas besoin de route statique supplémentaire.",
    "prereq": [
      "Objet GW_WAN créé ; routeur amont joignable ; interfaces actives."
    ],
    "fields": [
      [
        "Route par défaut",
        "GW_WAN (198.51.100.1)",
        "Toutes les destinations non plus spécifiques"
      ],
      [
        "Réseau distant",
        "192.168.40.0/24",
        "Route optionnelle via 192.168.10.254"
      ],
      [
        "Réseaux connectés",
        "LAN, DMZ, ADMIN",
        "Via les interfaces correspondantes"
      ]
    ],
    "flow": [
      "Destination distante",
      "Table de routage\nroute la plus spécifique",
      "Prochain saut"
    ],
    "steps": [
      [
        "Configurer la sortie WAN",
        "Configuration > Réseau > Routage > Routes statiques IPv4. Dans la configuration générale, choisir GW_WAN comme passerelle par défaut."
      ],
      [
        "Ajouter un réseau distant",
        "Créer les objets réseau et routeur nécessaires puis ajouter la route 192.168.40.0/24 via 192.168.10.254 seulement si ce routeur existe réellement."
      ],
      [
        "Contrôler le retour",
        "Le routeur distant doit savoir rejoindre le LAN et la DMZ via le firewall. Vérifier les routes et l’anti-usurpation."
      ],
      [
        "Tester",
        "Contrôler la connectivité du prochain saut puis une destination ; autoriser les tests utiles dans la politique."
      ]
    ],
    "tests": [
      [
        "Vers 192.168.30.10",
        "Route connectée",
        "Interface DMZ"
      ],
      [
        "Vers 192.168.40.10",
        "Route spécifique",
        "192.168.10.254 si configurée"
      ],
      [
        "Vers Internet",
        "Route par défaut",
        "GW_WAN"
      ]
    ],
    "fix": [
      [
        "Paquet aller sans réponse",
        "Vérifier route retour, filtrage et NAT."
      ],
      [
        "Route incorrecte",
        "Comparer masque et prochain saut."
      ]
    ],
    "warning": "Une route n’autorise pas à elle seule un flux : la politique de sécurité reste nécessaire.",
    "source": "https://documentation.stormshield.eu/SNS/v4/fr/Content/User_Configuration_Manual_SNS_v4/Routing/ROUTING.htm",
    "extra": []
  },
  {
    "title": "Filtrage",
    "desc": "Règles, ordre, traces, suivi des connexions et refus implicite",
    "path": "Configuration › Politique de sécurité › Filtrage et NAT › Filtrage",
    "why": "Une politique de filtrage décide quels flux peuvent traverser le firewall. Les règles sont examinées dans leur ordre ; le premier résultat applicable détermine l’action. Sans autorisation applicable, SNS refuse le trafic.",
    "prereq": [
      "Objets de la fiche 03 et interfaces actives.",
      "Sauvegarde de la politique actuelle ; ne pas couper l’administration."
    ],
    "fields": [
      [
        "1 · Passer",
        "NET_ADMIN → SRV_WEB",
        "SSH TCP/22"
      ],
      [
        "2 · Passer",
        "NET_LAN → SRV_WEB",
        "HTTPS TCP/443"
      ],
      [
        "3 · Passer",
        "NET_LAN → destination Internet prévue",
        "HTTPS TCP/443"
      ],
      [
        "4 · Bloquer",
        "NET_DMZ → NET_LAN",
        "Any"
      ],
      [
        "5 · Bloquer",
        "Any → Any",
        "Any ; tracer selon besoin"
      ]
    ],
    "flow": [
      "Source LAN",
      "Règles 1 → 5\nHTTPS : règle 2",
      "Destination WEB"
    ],
    "steps": [
      [
        "Choisir la politique",
        "Configuration > Politique de sécurité > Filtrage et NAT. Sélectionner la politique de test, onglet Filtrage."
      ],
      [
        "Créer une règle standard",
        "Ajouter une règle pour chaque ligne du tableau ; dans l’édition, renseigner action, machines sources, machines destinations et port/service. Pour Internet, limiter la destination selon le besoin plutôt que Any indistinctement."
      ],
      [
        "Ordonner et tracer",
        "Mettre les autorisations spécifiques au-dessus des refus généraux. Activer les traces sur les refus utiles. Les connexions existantes peuvent nécessiter un nouveau test."
      ],
      [
        "Appliquer et activer",
        "Valider la politique et vérifier qu’elle est effectivement sélectionnée comme active. Tester les flux autorisés et refusés."
      ]
    ],
    "tests": [
      [
        "LAN → SRV_WEB",
        "HTTPS",
        "Passer · règle 2"
      ],
      [
        "LAN → SRV_WEB",
        "SSH",
        "Bloquer · règle 5"
      ],
      [
        "DMZ → LAN",
        "Nouvelle connexion",
        "Bloquer · règle 4"
      ]
    ],
    "fix": [
      [
        "Tout passe",
        "Rechercher une autorisation trop large située au-dessus."
      ],
      [
        "Tout bloque",
        "Vérifier politique active, correspondance d’objet, route et traces."
      ]
    ],
    "warning": "Ne pas utiliser Any/Any/Passer pour dépanner en production. Une autorisation précédente peut masquer une règle plus basse.",
    "source": "https://documentation.stormshield.eu/SNS/v4/fr/Content/User_Configuration_Manual_SNS_v4/Filtering_and_NAT/FILTERING_AND_NAT.htm",
    "extra": [
      "Outil intégré : utiliser le simulateur de filtrage pour tester l’ordre des règles. Il ne reproduit pas toutes les fonctions SNS."
    ]
  },
  {
    "title": "NAT et publication",
    "desc": "SNAT, PAT, DNAT, translation de ports et ARP",
    "path": "Configuration › Politique de sécurité › Filtrage et NAT › NAT",
    "why": "SNAT change la source (sortie Internet) ; DNAT change la destination (publication d’un service). Le filtrage SNS utilise les adresses du paquet avant translation. Il faut donc une règle de filtrage ET une règle NAT adaptées.",
    "prereq": [
      "Objets NET_LAN, PUB_WEB, SRV_WEB ; routage opérationnel.",
      "Serveur HTTPS actif dans la DMZ ; utiliser uniquement un environnement de TP."
    ],
    "fields": [
      [
        "SNAT · origine",
        "NET_LAN → Internet",
        "Source translatée : adresse WAN/PUB_WEB"
      ],
      [
        "SNAT · port source",
        "Dynamique / PAT si nécessaire",
        "Plusieurs clients partagent l’IPv4 publique"
      ],
      [
        "DNAT · destination originale",
        "PUB_WEB, TCP/443",
        "198.51.100.2:443"
      ],
      [
        "DNAT · destination translatée",
        "SRV_WEB, TCP/443",
        "192.168.30.10:443"
      ],
      [
        "Filtrage entrant",
        "Client externe prévu → PUB_WEB",
        "HTTPS ; action Passer"
      ]
    ],
    "flow": [
      "Client externe\n198.51.100.50",
      "PUB_WEB:443\nDNAT",
      "SRV_WEB:443\n192.168.30.10"
    ],
    "steps": [
      [
        "Configurer le SNAT",
        "Dans Filtrage et NAT > NAT, créer une règle de translation source. Renseigner NET_LAN comme source et les destinations externes ; définir la source translatée vers l’adresse WAN. Ne pas traduire les flux internes."
      ],
      [
        "Configurer le DNAT",
        "Ajouter une règle de translation destination : destination originale PUB_WEB, port HTTPS ; destination translatée SRV_WEB, port HTTPS. Source originale : clients externes prévus."
      ],
      [
        "Ajouter le filtrage",
        "Dans Filtrage, autoriser HTTPS vers PUB_WEB (adresse originale), et seulement les clients souhaités. Garder les autres services bloqués."
      ],
      [
        "Tester depuis l’extérieur",
        "Depuis le poste WAN de TP, joindre https://198.51.100.2 ; contrôler les traces et le service DMZ. Si une autre IP publique est utilisée, vérifier routage amont et publication ARP selon le cas."
      ]
    ],
    "tests": [
      [
        "LAN → Internet",
        "HTTPS",
        "Source vue : 198.51.100.2"
      ],
      [
        "WAN → 198.51.100.2:443",
        "HTTPS",
        "Reçu par 192.168.30.10:443"
      ],
      [
        "WAN → 198.51.100.2:22",
        "SSH",
        "Refus attendu"
      ]
    ],
    "fix": [
      [
        "NAT présent mais pas de flux",
        "Vérifier le filtrage sur la destination AVANT translation."
      ],
      [
        "Pas de retour",
        "Contrôler la passerelle du serveur, port d’écoute et routes."
      ]
    ],
    "warning": "Les adresses 198.51.100.0/24 sont réservées aux exemples. Adapter les IP publiques et éviter de publier l’administration.",
    "source": "https://documentation.stormshield.eu/SNS/v4/fr/Content/User_Configuration_Manual_SNS_v4/Filtering_and_NAT/NAT_tab_filter_table.htm",
    "extra": [
      "Ces IP publiques sont réservées à la documentation. Ne pas les utiliser comme de véritables adresses Internet."
    ]
  },
  {
    "title": "DHCP",
    "desc": "Serveur DHCP, baux, réservations et relais",
    "path": "Configuration › Réseau › DHCP",
    "why": "Le DHCP distribue les paramètres IP automatiquement. Le serveur fournit les baux ; le relais transmet les demandes à un serveur externe, par exemple Windows Server.",
    "prereq": [
      "Interface LAN 192.168.10.1/24 ; objet POOL_LAN ; DNS 192.168.10.53 opérationnel.",
      "Un seul service DHCP voulu par segment."
    ],
    "fields": [
      [
        "Service",
        "Serveur DHCP",
        "Alternative : relais vers serveur externe"
      ],
      [
        "Plage",
        "POOL_LAN",
        "192.168.10.100 à .199"
      ],
      [
        "Passerelle",
        "192.168.10.1",
        "Objet machine correspondant"
      ],
      [
        "DNS primaire",
        "SRV_DNS",
        "192.168.10.53"
      ],
      [
        "Nom de domaine",
        "entreprise.test",
        "Exemple de domaine interne"
      ],
      [
        "Bail",
        "8 heures (exemple)",
        "Adapter à la durée d’usage"
      ]
    ],
    "flow": [
      "Client sans IP",
      "Discover / Offer\nRequest / Ack",
      "Firewall DHCP\nPOOL_LAN"
    ],
    "steps": [
      [
        "Activer le serveur",
        "Configuration > Réseau > DHCP : sélectionner le service serveur DHCP."
      ],
      [
        "Définir les paramètres",
        "Renseigner domaine, passerelle, DNS puis ajouter la plage POOL_LAN. L’interface protégée correspondante doit exister."
      ],
      [
        "Réserver si besoin",
        "Créer un objet machine avec IP et MAC, puis l’ajouter à la grille de réservations. Éviter les conflits avec IP fixes."
      ],
      [
        "Alternative relais",
        "Si Windows ou Linux fournit DHCP, sélectionner le service relais et les objets serveurs, puis les interfaces d’écoute et de sortie adaptées. Configurer l’étendue sur le serveur distant."
      ],
      [
        "Renouveler",
        "Sur un poste Windows de TP : ipconfig /release puis ipconfig /renew ; inspecter ipconfig /all."
      ]
    ],
    "tests": [
      [
        "PC LAN",
        "Renouvellement",
        "IP .100–.199 /24"
      ],
      [
        "PC LAN",
        "ipconfig /all",
        "GW .1, DNS .53"
      ]
    ],
    "fix": [
      [
        "Adresse 169.254.x.x",
        "Vérifier service, plage, VLAN et présence d’un serveur DHCP."
      ],
      [
        "Mauvaise passerelle",
        "Vérifier les paramètres par défaut et ceux spécifiques à la plage."
      ]
    ],
    "warning": "Ne pas chevaucher les plages ; vérifier la connectivité vers le DNS annoncé.",
    "source": "https://documentation.stormshield.eu/SNS/v4/fr/Content/User_Configuration_Manual_SNS_v4/DHCP/DHCP.htm",
    "extra": []
  },
  {
    "title": "DNS et NTP",
    "desc": "Résolution de noms, DNS interne et synchronisation",
    "path": "Configuration › Réseau / Système : modules DNS et NTP selon version",
    "why": "Le DNS associe les noms aux IP. NTP synchronise les horloges, ce qui facilite la validation des certificats, les VPN et la lecture des journaux.",
    "prereq": [
      "Un serveur DNS interne et une source NTP approuvée ; règles de filtrage adaptées."
    ],
    "fields": [
      [
        "SRV_DNS",
        "192.168.10.53",
        "DNS interne"
      ],
      [
        "web.entreprise.test",
        "192.168.30.10",
        "Enregistrement A sur le serveur DNS"
      ],
      [
        "Clients LAN",
        "DNS 192.168.10.53",
        "Via DHCP ou réglage manuel"
      ],
      [
        "NTP",
        "Serveur approuvé",
        "UDP/123 selon le besoin"
      ]
    ],
    "flow": [
      "PC-LAN",
      "DNS\nweb.entreprise.test",
      "192.168.30.10"
    ],
    "steps": [
      [
        "Configurer la résolution",
        "Régler les DNS du firewall dans les paramètres système appropriés ; pour les postes du LAN, fournir SRV_DNS par DHCP. Ce sont deux réglages distincts."
      ],
      [
        "Choisir le proxy DNS si utile",
        "Dans le module Proxy cache DNS, configurer uniquement les clients autorisés et les serveurs amont. Le cache ne remplace pas un serveur de zone interne."
      ],
      [
        "Configurer l’heure",
        "Dans les réglages système, sélectionner la source NTP approuvée et vérifier le fuseau."
      ],
      [
        "Tester les noms",
        "Depuis un poste LAN : nslookup web.entreprise.test 192.168.10.53 puis test HTTPS. Vérifier que la date des journaux est correcte."
      ]
    ],
    "tests": [
      [
        "nslookup",
        "web.entreprise.test",
        "192.168.30.10"
      ],
      [
        "Horloge",
        "Contrôle date/heure",
        "Cohérente avec les équipements"
      ]
    ],
    "fix": [
      [
        "IP joignable mais nom non résolu",
        "Vérifier serveur DNS, enregistrement et filtrage TCP/UDP 53."
      ],
      [
        "Certificat invalide",
        "Vérifier l’heure avant de modifier la confiance."
      ]
    ],
    "warning": "Éviter un résolveur ouvert sur WAN. Une heure incorrecte perturbe les certificats et l’analyse des traces.",
    "source": "https://documentation.stormshield.eu/SNS/v4/fr/Content/User_Configuration_Manual_SNS_v4/DNS_cache_proxy/Enable_DNS_cache.htm",
    "extra": []
  },
  {
    "title": "VPN IPsec",
    "desc": "Site à site, IKE, ESP, réseaux protégés",
    "path": "Configuration › VPN › VPN IPsec",
    "why": "Un VPN IPsec site à site relie deux réseaux privés en chiffrant le trafic entre leurs firewalls. Le tunnel ne remplace pas le filtrage.",
    "prereq": [
      "Deux sites, réseaux non chevauchants, IP WAN de test, authentification commune et profils compatibles."
    ],
    "fields": [
      [
        "Site A LAN",
        "192.168.10.0/24",
        "WAN 198.51.100.2"
      ],
      [
        "Site B LAN",
        "192.168.50.0/24",
        "WAN 203.0.113.2"
      ],
      [
        "Correspondant A → B",
        "203.0.113.2",
        "IKEv2 si supporté"
      ],
      [
        "Correspondant B → A",
        "198.51.100.2",
        "Même paramètres négociés"
      ],
      [
        "Authentification",
        "Certificats ou PSK forte",
        "Ne jamais publier le secret"
      ],
      [
        "Extrémités de trafic A",
        "NET_LAN → NET_SITE_B",
        "Inverse sur B"
      ]
    ],
    "flow": [
      "Site A\n192.168.10.0/24",
      "Tunnel IPsec\nIKE / ESP",
      "Site B\n192.168.50.0/24"
    ],
    "steps": [
      [
        "Créer les objets",
        "Sur chaque firewall, déclarer réseau local, réseau distant et adresse du correspondant."
      ],
      [
        "Créer le tunnel",
        "Configuration > VPN > VPN IPsec > Politique de chiffrement – Tunnels. Ajouter un tunnel site à site et sélectionner/créer le correspondant. Configurer l’authentification et des profils compatibles conformément à la politique de sécurité."
      ],
      [
        "Renseigner les réseaux",
        "Sur A, LAN A comme extrémité locale et LAN B comme distante ; inverser sur B. Activer la politique sur les deux appareils."
      ],
      [
        "Créer les règles",
        "Autoriser uniquement les services nécessaires entre les réseaux. Pour les flux entrants via IPsec, sélectionner Via : Tunnel VPN IPsec dans la source, configuration avancée."
      ],
      [
        "Contrôler",
        "Lancer un flux autorisé ; consulter la supervision des tunnels et les journaux."
      ]
    ],
    "tests": [
      [
        "A → B",
        "Service autorisé",
        "Tunnel établi, flux reçu"
      ],
      [
        "A → B",
        "Service interdit",
        "Refus même si tunnel actif"
      ]
    ],
    "fix": [
      [
        "Négociation échoue",
        "Comparer IKE, authentification, certificats, propositions et connectivité WAN."
      ],
      [
        "Tunnel actif sans trafic",
        "Comparer sélecteurs, règles, routes, NAT et réseau retour."
      ]
    ],
    "warning": "Ne jamais inscrire une vraie clé pré-partagée dans une fiche ou un export. Choisir les suites cryptographiques selon les recommandations et les capacités.",
    "source": "https://documentation.stormshield.eu/SNS/v4/fr/Content/HowTo_-_IPSec_VPN_-_Authentication_by_pre-shared_key/Setup-Main-Site.htm",
    "extra": []
  },
  {
    "title": "VPN SSL",
    "desc": "Accès nomade, pool, droits et filtrage",
    "path": "Configuration › VPN › VPN SSL ; Utilisateurs › Authentification / Droits d’accès",
    "why": "Le VPN SSL permet à un utilisateur distant de rejoindre des ressources précises. Une adresse virtuelle est attribuée au client ; les droits utilisateur et le filtrage limitent les accès.",
    "prereq": [
      "Annuaire ou utilisateurs valides, certificats, groupe VPN_TECH, accès WAN autorisé au service VPN."
    ],
    "fields": [
      [
        "Réseau clients UDP",
        "10.60.77.0/24",
        "Ne doit pas chevaucher les réseaux internes"
      ],
      [
        "Réseau TCP si activé",
        "10.60.78.0/24",
        "Distinct du pool UDP"
      ],
      [
        "Ressources accessibles",
        "SRV_WEB",
        "Déclarer seulement les ressources nécessaires"
      ],
      [
        "DNS",
        "SRV_DNS",
        "Si résolution interne nécessaire"
      ],
      [
        "Groupe",
        "VPN_TECH",
        "Droit VPN SSL explicite"
      ]
    ],
    "flow": [
      "Portable distant",
      "VPN SSL\nIP virtuelle",
      "SRV_WEB\nHTTPS"
    ],
    "steps": [
      [
        "Préparer les droits",
        "Dans les modules Utilisateurs, créer ou sélectionner VPN_TECH et autoriser l’usage du VPN SSL pour ce groupe."
      ],
      [
        "Activer le service",
        "Configuration > VPN > VPN SSL, configuration générale : choisir les réseaux de clients, ressources accessibles, paramètres DNS et certificats."
      ],
      [
        "Filtrer",
        "Dans Filtrage et NAT, ajouter une règle de source VPN avec utilisateur/groupe et destination SRV_WEB, service HTTPS ; contrôler le champ Via Tunnel VPN SSL selon la version."
      ],
      [
        "Configurer le client",
        "Installer un client compatible ; mode Stormshield ou importer le profil OVPN selon le client. Vérifier l’identité du serveur."
      ],
      [
        "Tester",
        "Se connecter avec un compte habilité, vérifier IP virtuelle, route et accès WEB. Répéter avec un compte non habilité."
      ]
    ],
    "tests": [
      [
        "VPN_TECH",
        "Connexion et HTTPS WEB",
        "Autorisé"
      ],
      [
        "VPN_TECH",
        "SSH WEB non prévu",
        "Refus"
      ],
      [
        "Compte non habilité",
        "Connexion VPN",
        "Refus"
      ]
    ],
    "fix": [
      [
        "Connecté sans accès",
        "Contrôler ressources, filtrage, DNS et route retour du pool VPN."
      ],
      [
        "Authentification échoue",
        "Contrôler droits, certificat, heure et journaux."
      ]
    ],
    "warning": "Ne pas donner accès à tout le LAN par défaut. Les options et clients varient selon la version.",
    "source": "https://documentation.stormshield.eu/SNS/v4/fr/Content/SSL_VPN_Administration/Configuring_SSL_VPN_service.htm",
    "extra": []
  },
  {
    "title": "Authentification",
    "desc": "LDAP, AD, RADIUS, groupes et droits",
    "path": "Configuration › Utilisateurs › Annuaires / Authentification / Droits d’accès",
    "why": "L’annuaire identifie les utilisateurs, tandis que les règles et droits décident ce qu’ils peuvent faire. Il ne suffit pas de connecter Active Directory pour autoriser un VPN.",
    "prereq": [
      "DNS et heure fiables, annuaire AD, certificat de confiance et compte de liaison limité."
    ],
    "fields": [
      [
        "Annuaire",
        "ad.entreprise.test",
        "Exemple FQDN du contrôleur"
      ],
      [
        "Base DN",
        "DC=entreprise,DC=test",
        "À adapter au domaine réel"
      ],
      [
        "Compte de liaison",
        "Compte dédié lecture",
        "Pas de compte Domain Admin"
      ],
      [
        "Groupe",
        "VPN_TECH",
        "Groupe AD des utilisateurs autorisés"
      ],
      [
        "Transport",
        "LDAP sécurisé",
        "Vérifier CA et nom du serveur"
      ]
    ],
    "flow": [
      "Utilisateur",
      "SNS\nAuthentification",
      "Annuaire AD\nGroupe VPN_TECH"
    ],
    "steps": [
      [
        "Créer l’annuaire",
        "Configuration > Utilisateurs > Configuration des annuaires : lancer l’assistant et choisir Microsoft Active Directory."
      ],
      [
        "Renseigner le serveur",
        "Définir nom, serveur, base de recherche et compte de liaison selon la configuration AD. Sécuriser la connexion et vérifier le certificat."
      ],
      [
        "Tester l’annuaire",
        "Vérifier la recherche d’un utilisateur et de son groupe dans le module Utilisateurs."
      ],
      [
        "Associer les droits",
        "Configurer la méthode d’authentification et les droits VPN SSL, puis faire référence au groupe dans les règles voulues."
      ]
    ],
    "tests": [
      [
        "Membre VPN_TECH",
        "Droit VPN SSL",
        "Autorisé"
      ],
      [
        "Non membre",
        "Droit VPN SSL",
        "Refus"
      ]
    ],
    "fix": [
      [
        "Annuaire injoignable",
        "Contrôler DNS, ports, certificat et compte de liaison."
      ],
      [
        "Utilisateur reconnu mais accès refusé",
        "Vérifier droits et correspondance de groupe."
      ]
    ],
    "warning": "Ne pas utiliser un compte administrateur de domaine comme compte de liaison.",
    "source": "https://documentation.stormshield.eu/SNS/v4/fr/Content/User_Configuration_Manual_SNS_v4/Directory_configuration/Connecting_to_a_Microsoft_Active_Directory.htm",
    "extra": []
  },
  {
    "title": "IPS et inspection",
    "desc": "Profils de protection, alertes, filtrage URL et TLS",
    "path": "Configuration › Protection applicative / Politique de sécurité",
    "why": "Le filtrage autorise un flux ; l’inspection de sécurité analyse le protocole et peut détecter un comportement anormal. Le filtrage URL et l’inspection TLS sont des mécanismes distincts.",
    "prereq": [
      "Politique de filtrage opérationnelle, profils disponibles et licences pertinentes."
    ],
    "fields": [
      [
        "Règle HTTPS",
        "NET_LAN → SRV_WEB",
        "Action Passer"
      ],
      [
        "Profil d’inspection",
        "Profil adapté au flux",
        "Choisir et tester en laboratoire"
      ],
      [
        "Exception",
        "Application et destination précises",
        "Motif et durée documentés"
      ],
      [
        "TLS",
        "CA approuvée par les clients",
        "Uniquement sur périmètre autorisé"
      ]
    ],
    "flow": [
      "Flux autorisé",
      "Inspection\nprofil / alarmes",
      "Application"
    ],
    "steps": [
      [
        "Choisir un profil",
        "Configuration > Protection applicative > Profils d’inspection. Examiner les réglages globaux et les profils applicatifs."
      ],
      [
        "Associer à la règle",
        "Dans la politique de filtrage, configurer le niveau d’inspection de la règle voulue selon la version SNS."
      ],
      [
        "Observer",
        "Tester les services légitimes ; consulter les alarmes et identifier le protocole concerné."
      ],
      [
        "Ajuster progressivement",
        "Créer une exception ciblée si justifiée. Pour le filtrage URL et TLS, vérifier options, certificats, obligations de confidentialité et comportement des applications."
      ]
    ],
    "tests": [
      [
        "HTTPS légitime",
        "Inspection active",
        "Service disponible"
      ],
      [
        "Alarme de test autorisée",
        "Journaux IPS",
        "Événement identifiable"
      ]
    ],
    "fix": [
      [
        "Application bloquée",
        "Identifier l’alarme exacte avant de modifier le profil."
      ],
      [
        "Erreur TLS",
        "Vérifier chaîne de confiance, heure, exceptions et compatibilité."
      ]
    ],
    "warning": "Ne pas désactiver globalement l’IPS pour résoudre un faux positif. Respecter les règles de confidentialité et licences.",
    "source": "https://documentation.stormshield.eu/SNS/v4/fr/Content/User_Configuration_Manual_SNS_v4.3_LTSB/Inspection_profiles/Security_inspection.htm",
    "extra": []
  },
  {
    "title": "Supervision et journaux",
    "desc": "Traces de filtrage, connexions, alarmes et syslog",
    "path": "Monitoring / Journaux ; configuration des traces et syslog",
    "why": "Les journaux montrent la décision du firewall sur un flux. Il faut connaître l’heure, les IP et le service recherché pour distinguer filtrage, NAT, inspection ou problème de routage.",
    "prereq": [
      "Règles tracées selon besoin ; horloges synchronisées."
    ],
    "fields": [
      [
        "Heure de test",
        "10:24:05 (exemple)",
        "Repérer la fenêtre temporelle"
      ],
      [
        "Source",
        "192.168.10.10",
        "Poste de test"
      ],
      [
        "Destination",
        "192.168.30.10",
        "Serveur WEB"
      ],
      [
        "Service",
        "TCP/443",
        "HTTPS"
      ],
      [
        "Action et règle",
        "Passer, règle 2",
        "Exemple fictif, pas format SNS exact"
      ]
    ],
    "flow": [
      "Poste test",
      "SNS\ntrace de filtrage",
      "Journaux / Syslog"
    ],
    "steps": [
      [
        "Préparer le test",
        "Noter l’heure et le couple source/destination. Activer le niveau de trace nécessaire sur la règle concernée."
      ],
      [
        "Reproduire",
        "Générer le flux attendu depuis le poste de test, puis relever le résultat réel."
      ],
      [
        "Lire les journaux",
        "Dans Monitoring / Journaux, ouvrir la vue de filtrage ou d’alarmes et appliquer des critères sur heure, IP et port. Comparer à la règle active."
      ],
      [
        "Centraliser",
        "Si nécessaire, configurer les traces vers un collecteur Syslog dans Notifications > Traces – Syslog – IPFIX ; limiter et protéger les accès."
      ]
    ],
    "tests": [
      [
        "LAN → WEB HTTPS",
        "Journal correspondant",
        "Action Passer"
      ],
      [
        "LAN → WEB SSH",
        "Journal si règle tracée",
        "Action Bloquer"
      ]
    ],
    "fix": [
      [
        "Aucune trace",
        "Vérifier niveau de journalisation, heure et si le paquet atteint SNS."
      ],
      [
        "Log autorisé mais service indisponible",
        "Vérifier écoute serveur, routage retour et inspection."
      ]
    ],
    "warning": "Les exemples sont fictifs, pas le format exact SNS. Absence de trace ≠ absence de trafic.",
    "source": "https://documentation.stormshield.eu/SNS/v4/fr/Content/User_Configuration_Manual_SNS_v4/Audit_Logs/Logs-List_of_Views.htm",
    "extra": []
  },
  {
    "title": "Sauvegarde et maintenance",
    "desc": "Export, restauration, mises à jour et retour arrière",
    "path": "Configuration › Système › Maintenance",
    "why": "Une sauvegarde permet de revenir à une configuration connue. Une mise à jour logicielle ne doit pas être improvisée : vérifier le modèle, la version cible et les compatibilités.",
    "prereq": [
      "Accès administrateur, fenêtre de maintenance, emplacement sécurisé et plan de retour."
    ],
    "fields": [
      [
        "Fichier",
        "FW-A_avant_modification (nom libre)",
        "Sauvegarde de configuration"
      ],
      [
        "Emplacement",
        "Support protégé / chiffré",
        "Pas dans le dépôt GitHub"
      ],
      [
        "Version",
        "Version SNS relevée",
        "Vérifier notes de version"
      ],
      [
        "Validation",
        "LAN, WAN, DMZ, VPN",
        "Tests avant et après"
      ]
    ],
    "flow": [
      "Firewall actuel",
      "Sauvegarde protégée",
      "Restauration contrôlée"
    ],
    "steps": [
      [
        "Sauvegarder",
        "Configuration > Système > Maintenance > Sauvegarder. Exporter le fichier et noter version, date et contexte. Protéger les secrets."
      ],
      [
        "Préparer la mise à jour",
        "Lire les notes de version et le chemin de mise à jour ; vérifier licences, HA et clients. Effectuer un test hors production si possible."
      ],
      [
        "Appliquer",
        "Suivre la procédure officielle de la version et du modèle pendant la fenêtre prévue. Ne pas interrompre le processus."
      ],
      [
        "Valider / restaurer",
        "Contrôler les services et journaux. Pour restaurer, vérifier la compatibilité et suivre l’onglet de restauration ; tester sur un environnement dédié."
      ]
    ],
    "tests": [
      [
        "Sauvegarde",
        "Fichier présent et accessible",
        "Oui, emplacement sécurisé"
      ],
      [
        "Après maintenance",
        "Flux et VPN de référence",
        "Résultats conformes"
      ]
    ],
    "fix": [
      [
        "Sauvegarde incompatible",
        "Comparer modèle et version, consulter la procédure."
      ],
      [
        "Service en panne",
        "Utiliser le plan de retour prévu ; ne pas écraser la dernière sauvegarde saine."
      ]
    ],
    "warning": "Une sauvegarde peut contenir des informations sensibles ; ne pas la publier sur GitHub.",
    "source": "https://documentation.stormshield.eu/SNS/v4/fr/Content/Release_Notes_SNS/Checksums.htm",
    "extra": []
  },
  {
    "title": "Haute disponibilité",
    "desc": "Cluster, lien HA, synchronisation et bascule",
    "path": "Configuration › Système › Haute disponibilité",
    "why": "La haute disponibilité SNS repose sur deux membres actifs/passifs : un seul traite normalement le trafic et l’autre est prêt à prendre le relais.",
    "prereq": [
      "Modèles et versions compatibles ; licences ; lien HA dédié ; plan de câblage redondant."
    ],
    "fields": [
      [
        "FW-A",
        "Membre actif (exemple)",
        "Traite les flux"
      ],
      [
        "FW-B",
        "Membre passif (exemple)",
        "Synchronisé"
      ],
      [
        "Lien HA",
        "Interface dédiée",
        "Chiffrer selon l’architecture"
      ],
      [
        "Lien secondaire",
        "Facultatif selon conception",
        "Réduire le point de panne"
      ]
    ],
    "flow": [
      "FW-A\nActif",
      "Lien HA\nSynchronisation",
      "FW-B\nPassif"
    ],
    "steps": [
      [
        "Préparer les membres",
        "Vérifier la compatibilité et la topologie. Sauvegarder chaque configuration avant association."
      ],
      [
        "Créer le cluster",
        "Configuration > Système > Haute disponibilité : utiliser l’assistant de création ; sélectionner l’interface de lien principal et les paramètres adaptés."
      ],
      [
        "Joindre le second membre",
        "Utiliser l’assistant de jonction et contrôler la synchronisation initiale. Vérifier les liens et états dans la supervision."
      ],
      [
        "Tester la continuité",
        "En environnement autorisé, réaliser un test de bascule planifié ; vérifier les services, le rôle et la resynchronisation."
      ]
    ],
    "tests": [
      [
        "Cluster",
        "États actif/passif",
        "Deux membres synchronisés"
      ],
      [
        "Test de bascule",
        "Service de référence",
        "Retour vérifié selon exigences"
      ]
    ],
    "fix": [
      [
        "Synchronisation absente",
        "Contrôler lien dédié, compatibilité et état des membres."
      ],
      [
        "Deux membres actifs",
        "Éviter toute modification improvisée ; appliquer la procédure de récupération de cluster."
      ]
    ],
    "warning": "Ne pas débrancher des liens de production pour tester sans accord et plan de retour.",
    "source": "https://documentation.stormshield.eu/SNS/v4/fr/Content/High_Availability/HA-Setup.htm",
    "extra": []
  },
  {
    "title": "CLI et dépannage",
    "desc": "Console, SSH, diagnostics et méthode par couches",
    "path": "Système › Console CLI (Serverd/NSRPC) ; supervision réseau",
    "why": "Il faut distinguer le shell du firewall, la console propriétaire Serverd et les commandes d’un client Linux. Une méthode par couches évite les changements inutiles.",
    "prereq": [
      "Flux précisément identifié ; autorisation de diagnostic ; documentation CLI de la version."
    ],
    "fields": [
      [
        "1 · Physique",
        "Interfaces et liens",
        "État du port, VLAN"
      ],
      [
        "2 · IP",
        "Adresses et passerelles",
        "ip addr ; ip route (client Linux)"
      ],
      [
        "3 · Connectivité",
        "ping -c 3 192.168.10.1",
        "Client Linux, si ICMP autorisé"
      ],
      [
        "4 · Application",
        "curl -I https://web.entreprise.test",
        "Client Linux, certificat valide"
      ],
      [
        "5 · SNS",
        "Console CLI / journaux",
        "Commandes propriétaires selon guide"
      ]
    ],
    "flow": [
      "Client\nTest IP et service",
      "Firewall\nRoutes / règles / NAT",
      "Serveur\nÉcoute / retour"
    ],
    "steps": [
      [
        "Identifier",
        "Noter IP source, destination, protocole, port, heure et résultat attendu."
      ],
      [
        "Contrôler les couches basses",
        "Vérifier liens, adresses, tags et routes. Tester la passerelle puis la cible, sans conclure uniquement au ping."
      ],
      [
        "Examiner la politique",
        "Vérifier politique active, ordre, NAT et inspection. Utiliser les journaux pour localiser la décision."
      ],
      [
        "Utiliser la CLI",
        "Configuration > Système > Console CLI : consulter les commandes disponibles dans la référence Serverd liée à la version. Ne pas saisir de commandes Linux dans Serverd. Privilégier la lecture."
      ],
      [
        "Valider",
        "Corriger une cause à la fois et reproduire les tests positifs et négatifs."
      ]
    ],
    "tests": [
      [
        "Ping",
        "Passerelle",
        "Réponse si autorisée"
      ],
      [
        "curl",
        "HTTPS cible",
        "Statut HTTP ou erreur explicite"
      ],
      [
        "Journaux",
        "Flux testé",
        "Décision identifiée"
      ]
    ],
    "fix": [
      [
        "Ping OK mais HTTP KO",
        "Vérifier DNS, écoute TCP, TLS et filtrage spécifique."
      ],
      [
        "CLI inconnue",
        "Consulter le guide Serverd de la version, ne pas inventer la syntaxe."
      ]
    ],
    "warning": "Ne pas confondre Serverd et Linux. CONFIG FILTER SHOW affiche la configuration de filtrage générée ; vérifier les arguments et droits de la version. Éviter de diffuser les sorties contenant des informations sensibles.",
    "source": "https://documentation.stormshield.eu/SNS/v4/fr/Content/User_Configuration_Manual_SNS_v4/CLI_Console/CLI_CONSOLE.htm",
    "extra": []
  }
];
