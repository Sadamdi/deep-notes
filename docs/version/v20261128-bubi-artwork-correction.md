# Bubi artwork correction

Version v0.0.24 · Status In Progress

- Match the landing face and auth arm layers to the Design Lagi frames.
- Animate the two auth arms independently while keeping the face fixed.
- Match the Home resume and streak artwork framing while preserving server data.
- Check desktop and mobile rendering and reduced motion.

## Implementation

The auth frame uses a stationary face and two SVG arm layers exported from the Sign In frame. The left arm rests above the right and mirrors around its panel edge. Both arms greet once. Figma has no motion tracks for these frames, so a brief CSS animation supplies the requested motion and respects reduced motion.

Desktop landing uses the exported face and bubble layers. Small screens use the Idle illustration from the mobile landing frame and the dedicated form layout for authentication. Home uses the dark resume card, with the Bubi silhouette from its design, and the shared streak card keeps its server count above a tighter face crop.

## Verification

- `pnpm run ci` passed lint, type checks, 38 frontend tests, 113 backend tests, and both builds.
- Four Playwright runs passed across desktop and mobile Chromium. The checks cover 320 px and 390 px layout, loaded artwork, motion on both arms, the resting pose, and reduced motion. Account and workspace requests use API fixtures.
- Desktop browser screenshots were compared visually with the landing, sign-in, and Home artwork references.
