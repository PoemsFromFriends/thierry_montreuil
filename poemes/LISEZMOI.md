# Vos poèmes

Chaque fichier de ce dossier est un poème. Dès qu'un changement est enregistré, le site se met à jour tout seul, en quelques minutes.

## Ajouter un poème

1. En haut à droite, cliquez sur **Add file** → **Create new file**.
2. Donnez un nom au fichier : c'est le titre du poème, suivi de `.md`.
   Exemple : `Le vent du soir.md`
3. Écrivez ou collez le poème. Les retours à la ligne sont conservés.
4. Cliquez sur le bouton vert **Commit changes…**, puis encore sur **Commit changes**.

N'oubliez pas le `.md` à la fin du nom, sinon le poème n'apparaît pas.

C'est tout : **pas de numéro à écrire**, le site numérote les poèmes tout seul et place le nouveau à la fin. Les lignes `numero` et `id` que vous voyez dans les anciens poèmes ne sont pas à recopier.

## Corriger un poème

1. Ouvrez le fichier.
2. Cliquez sur le crayon ✏️.
3. Corrigez, puis **Commit changes…**.

Les lignes entre les deux `---` en haut du fichier sont des informations sur le poème (titre, date…). Vous pouvez modifier le titre et la date, ne touchez pas au reste.

## Retirer un poème

1. Ouvrez le fichier.
2. Cliquez sur **⋯** en haut à droite → **Delete file**.
3. **Commit changes…**.

## Indiquer une date (facultatif)

Tout en haut du fichier, écrivez :

```
---
date: 12/03/2024
---
```

puis le poème en dessous.

## Ajouter une photo

1. Ouvrez le dossier `images`, puis **Add file** → **Upload files**, et envoyez la photo. Donnez-lui un nom simple, sans espace, par exemple `mer.jpg`.
2. Dans le poème, à l'endroit voulu, ajoutez cette ligne :

```
![](images/mer.jpg)
```

## Le site ne change pas ?

Attendez quelques minutes. S'il ne change toujours pas, prévenez la personne qui s'occupe du site.
