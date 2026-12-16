# CORE-02D: Mobile exploration controls
Base: CORE-02C accepted merge 869aaab4.
- Reuse DrakContextBar, drakQuickbarAssignments, existing inventory assignment and gear/food handlers. All 12 assignments remain reachable through four-visible-slot native horizontal scroll. Mobile Exploration slots display total owned (bag + equipment), equipped/ready/missing/blocked state; existing desktop markup retained.
- Selected native resource uses the original primary Attack route with contextual Gather label and replicated range, depletion, tool and availability projection. Server remains sole authority for collision, cooldown, yield and persisted gear. No automatic selection or harvest.
- Two 44px controls reuse the approved right-hand lane only in confirmed Exploration: contextual pickup/nearby NPC interaction and healing potion with live quantity/availability. Pickup and potion use shared existing Menu/desktop dispatch; conditional Menu utilities retained. Existing world interactions (water, fishing, NPCs, chests) retained.
- No inventory/crafting/construction/taming redesign, server-side hotbar persistence, dependencies, server/schema changes or deployment. Existing placement handling and manual modes preserved.
- Physical iPhone and sustained 3D performance deferred as before. Full-client browser and engineering regressions required.
