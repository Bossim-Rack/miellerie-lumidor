# Miellerie du Lumidor

Reprise du **Domaine Lumidor** (registre de la miellerie) sur le serveur Cloudflare des tavernes : catalogue et carte publique,
stock et fabrication (1 rayon → 2 miels), ventes, commandes (devis sur Discord), dépenses, trésorerie et rapport PDF,
effectifs et salaires, clôture automatique chaque lundi, comptes et rôles.

Ce qui change par rapport au Domaine :
- **Récolte** : plus de calendrier. Chacun déclare ses rayons de la semaine (bouton « +6 », ou une autre quantité, modifiable) ;
  les rayons entrent dans le stock ; le compteur repart à zéro le lundi ; historique des 4 dernières semaines.
  Les intendants voient et corrigent la récolte de tout le monde.
- **Effectifs & salaires** : salaire « selon la récolte » = 100 jusqu'à 100 rayons, puis 100 + 1,25 par rayon au-delà ;
  ou « montant fixe » (ex. cuisiniers à 250). Chaque employé est relié à son compte.
- **Citoyenneté** : 30 ou 60 septimes par employé, ajoutés d'office aux dépenses de chaque semaine.

## Organisation
- `docs/` : le site (GitHub Pages, dépôt `Bossim-Rack/miellerie-lumidor`).
- `serveur/` : le serveur (Code.js + Donnees.js), branche **miellerie** du serveur des tavernes (base D1 « tavernes », tables `miellerie_*`).
- `import/base.xlsx` : export du classeur Google du Domaine, pour la reprise des données (jamais envoyé sur GitHub).

## Commandes
```bash
npm run api:publier        # serveur (passe par le dossier palais-gourmandises)
npm run donnees:importer   # recopie import/base.xlsx dans la base en ligne (REMPLACE les données de la miellerie)
npm run site:publier       # site sur GitHub
```
Les mots de passe des comptes restent les mêmes qu'au Domaine. Le webhook Discord des commandes est à recoller dans l'onglet Comptes.
