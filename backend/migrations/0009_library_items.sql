-- Sources imported from the material library ("Rak materi") remember which library item they came from, so a second
-- import of the same item copies the stored passages instead of asking the AI to read the material again.
ALTER TABLE sources ADD COLUMN library_item text;
CREATE INDEX sources_library_item_idx ON sources(library_item) WHERE library_item IS NOT NULL;
