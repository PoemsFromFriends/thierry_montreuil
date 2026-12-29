# thierry_montreuil
Ceci sont les poemes écrit par thierry montreuil.

Pour ajouter, corriger ou retirer un poème, voir [poemes/LISEZMOI.md](poemes/LISEZMOI.md).

## Maintenance

- `poemes/`: one Markdown file per poem, the only source of the site.
- `nouveautes/`: the Astro site (`npm run dev`, `npm run check:poems`, `npm run build`).
- After a new scrape in `bonus/poem_data/`, run `npm run import:poems` in `nouveautes/`: it only adds new posts by Thierry Montreuil. `imported-ids.json` keeps deleted poems from coming back.
