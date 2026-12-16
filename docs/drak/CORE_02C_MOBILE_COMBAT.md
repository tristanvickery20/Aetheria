# CORE-02C: Mobile combat controls
Base: accepted CORE-02B merge e3e4b7af. Scope: client presentation only.
- Existing primary attack handler remains in TouchControls, 68px visual target in approved mobile media query. Attack feedback displays server-reported recovery; invalid/dead targets are visibly disabled on mobile. Server remains authoritative, including preferred-weapon engagement.
- Arc is a portal of cloned existing Hotbar slot elements (same callbacks and cooldown state), only during explicitly confirmed Drak Combat mode; legacy jobs use their existing skill assignments. Wizard shows five existing cantrip/spell slots; Fighter shows Second Wind, Off-hand, and level-eligible Action Surge. Rest and all original assignments remain in the four-visible-slot strip.
- Five nonoverlapping 44px targets with 34px circular visuals; 4px separation. Owner clarification supersedes the shared lane: standalone Tools removed from approved mobile layout. Existing Menu renders the same conditional utility functions; no additional HUD control. Desktop/portrait Tools unchanged. Immediate actions close mobile Menu; auto-potion settings remain reachable.
- No server, database, damage, D20, resource cost, cooldown duration, dependencies or desktop layout changes.
- No new class unlocks. Supported Drak creation classes are Fighter and Wizard (legacy Novice also accepted by API).
- Full-client evidence must cover both Drak classes, desktop, supported mobile layouts, action dispatch, blocked targets, cooldown and utility access. Physical iPhone and 3D performance remain deferred.

- Mobile combat uses independent pointer-up confirmation, including secondary touch while the other thumb holds movement. Drag/cancel/off-control release does not dispatch; compatibility click suppressed. Desktop keyboard/mouse path unchanged. Mobile Hotbar retains existing cooldown tracker across manual mode transitions, without active exploration keyboard bindings.
