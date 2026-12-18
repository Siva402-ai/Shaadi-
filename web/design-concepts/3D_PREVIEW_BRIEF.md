# Dedicated 3D Hall Preview — design reference

Reference image: `06-dedicated-3d-hall-preview.png`. This is a visual concept for a **separate 3D Preview tab**. It is not a working screen or an accurate seating chart. Some image-generated table numbers are duplicated or missing; the code/data must supply all real labels.

## Buildable direction

- Keep the existing 2D venue view for precise editing and provide a separate 3D tab for exploring and presenting the same hall.
- Use the 56-table Winter Hall preset as the only source for table IDs, positions, capacity, accessibility, warmth/draught status, occupancy, and selected table. Never derive rules from the picture.
- Render a reusable round-table model and chair model from each table record, with restrained amber, blue, sage, or neutral **floor rings**. Use real text labels from data as overlays or sprites; do not bake labels into textures.
- Model the hall with reusable, feasible assets: floor/walls, raised stage, central dance floor, bar, buffet, north/east heaters, main south doors, and west accessible ramp/route. Keep decor light enough to see tables and routes.
- Provide orbit, top view, reset camera, zoom, and click-to-select. The right detail panel should use the real API state and show capacity, wheelchair slots, occupancy, and assigned guests. Support keyboard selection through a table list outside the WebGL canvas.
- Match the reference's architectural mood: warm stone, ivory walls, elegant lighting and restrained florals. Keep the interface clean and the hall legible. A simple optimized glTF asset set plus procedural placement is enough; avoid making every table a bespoke 3D model.
- Suggested implementation: React Three Fiber + Three.js + Drei; Blender for a small set of reusable glTF assets. Load the 3D tab lazily, use instancing for repeated chairs/tables where practical, and fall back to the 2D plan if WebGL is unavailable.

## Correct hall facts

- 7 rows × 8 columns = 56 tables, 436 chair capacity.
- Warm: T1–T8, T16, T24, T32, T40 (12 tables, 8 chairs each).
- Draughty: T49–T56 (8 tables, 8 chairs each).
- Accessible: T17, T18, T25, T26, T33, T34 (6 tables, 6 chairs + 2 wheelchair slots each).
- Normal: 30 tables, 8 chairs each.
- The generated reference image is decorative; its per-table labels, guest names, and visual chair counts may be wrong. Use the fixture/API to make the actual UI exact.
