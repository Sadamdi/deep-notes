# Rak materi (material library)

Starter materials a student can turn into a workspace without uploading anything. `catalog.json` lists 22 fields
with three materials each; `items/<id>.json` holds the text of each material page by page, so answers can cite pages.
The build copies this folder to `dist/library`, which the server update already ships.

## Licences and attribution

Only openly licensed material is included, and every item in `catalog.json` names its authors, licence and source:

- **Ensiklopedia**: articles from Wikipedia bahasa Indonesia, licensed
  [CC BY-SA 4.0](https://creativecommons.org/licenses/by-sa/4.0/deed.id). `sourceUrl` points to the exact revision
  (`oldid`) that was used; the authors are the Wikipedia contributors listed in that article's history.
- **Jurnal**: open-access review and research articles licensed
  [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/deed.id), from MDPI, PLOS, Frontiers and BioMed
  Central/SpringerOpen. `sourceUrl` is the DOI. The builder refuses a paper whose own text does not state a CC BY
  licence, or that states a NonCommercial or NoDerivatives licence.

The text was extracted from the publishers' PDFs and changed only by removing reference lists and joining broken
lines. The app shows the licence and a link to the original on every material.

## Rebuilding

`agents/library/build_library.py` downloads, checks and extracts everything listed in
`agents/library/catalog_input.json` (downloads are cached in `agents/library/.cache`, which is not committed):

```
python agents/library/build_library.py            # all fields
python agents/library/build_library.py hukum      # one field
```
