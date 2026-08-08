# Grimoire — dashboard de combat pour MJ

Site statique léger (HTML/CSS/JS vanilla, aucune dépendance de build) pour suivre
l'initiative et les points de vie pendant un combat de D&D.

## Fonctionnalités

- **Liste d'initiative** triée automatiquement par valeur d'initiative décroissante.
  Chaque case affiche : nom, camp (joueur / ennemi / PNJ), initiative, PV actuels / PV max
  avec une barre de vie colorée selon l'état (verte, ambre sous 50 %, rouge sous 25 %).
- **Bouton "Tour suivant"** (et "Précédent") qui fait descendre le marqueur ambré le
  long de la liste ; le round s'incrémente automatiquement en bouclant sur le premier
  combattant. Raccourcis clavier : flèche bas / haut / espace.
- **Comparaison des PV, CR et Sorts** joueurs vs ennemis, avec totaux et barre proportionnelle.
- **Données en JSON** : tout l'état (round, combattant actif, liste) peut être
  exporté en un clic (fichier téléchargé) et réimporté. Vous pouvez donc préparer une
  rencontre à l'avance dans un fichier `.json` et l'importer en séance.
  `sample-encounter.json` pour le format attendu.
- **Sauvegarde automatique** dans le `localStorage` du navigateur : un rechargement
  de page ne perd rien.
- 100 % statique, aucune donnée n'est envoyée à un serveur.

## Développement local

Ouvrez simplement `index.html` dans un navigateur, ou servez le dossier avec
n'importe quel serveur statique, par exemple :

```bash
python3 -m http.server 8000
```
