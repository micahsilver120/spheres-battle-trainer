# Realistic map (proof of concept)

Bends real coastlines and country borders onto the original board's layout, for Europe, North
Africa and the Middle East. The output is `preview/realistic-map.html`, which shows the classic
board and the realistic version side by side.

Data: Natural Earth 1:50m Admin 0 countries (public domain),
https://raw.githubusercontent.com/nvkelso/natural-earth-vector/master/geojson/ne_50m_admin_0_countries.geojson
It is not kept in this repo: download it to a folder of your own.

Needs Python with `shapely`, `numpy` and `scipy` (`python -m pip install shapely numpy scipy`).

    node -e "import('./js/boards/original.js').then(b=>require('fs').writeFileSync(process.argv[1], JSON.stringify({vb:b.BOARD_VIEWBOX, spheres:b.SPHERES, terr:b.TERRITORIES, seas:b.SEAS, links:b.LINKS})))" board.json
    python -P tools/realistic-map/build.py ne_50m_admin_0_countries.geojson board.json preview/realistic-map.html

Which real countries make up each territory is set in `TERRITORY_COUNTRIES` in build.py.
Land not listed there (most of Russia, the Caucasus) is split along the board's own borders.

Version 2 cleanup: Mercator (true shapes) with one uniform scale for the whole map plus small local
nudges toward board positions (so countries aren't stretched); only borders between territories;
inlets closed, thin spits and small islands dropped; land kept out of the sea-zone circles (as on
the board); pieces that poke into a neighbour are handed to that neighbour.
