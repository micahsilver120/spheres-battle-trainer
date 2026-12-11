# Board tracer

Scripts that turned a 1200×630 photo of the board into `js/board-data.js`.
The photo itself is not in the repo. Put it at `board.png` next to these scripts to re-run.

Needs Python with `opencv-python-headless`, `numpy`, `scikit-image`.

1. `step2_regions.py` sorts land pixels into spheres by colour, then grows each territory
   from a seed point (`seeds.py`). Growth costs extra across the board's light border lines,
   so borders snap to the printed ones. `helpers.py` adds extra start points where a border
   is too faint to follow.
2. `step3_vector.py` cleans fragments, smooths, and writes outlines plus land adjacency
   (`map_shapes.json`).
3. `step5_links.py` snaps hand-placed sea-zone circles onto the dashed rings.
4. `step6_trace.py` follows the dashed lines out of each sea zone (draft links).
5. `step8_export.py` writes `js/board-data.js`.

A higher-resolution board image would make every step more accurate.
