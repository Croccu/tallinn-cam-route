# Tallinn Cam Route

A work-in-progress app for checking traffic cameras along a route through Tallinn, built with Next.js, React, strict TypeScript, colocated CSS, and Mapbox GL JS.

## Current functionality

- Landing page at `/`, with a traffic-photo hero and static Tallinn map preview.
- Route planner at `/plan`, with an interactive map centered on Tallinn, zoom and rotation controls, and responsive resizing.
- Start and destination autocomplete limited to the Tallinn area, with keyboard navigation and a swap button.
- Traffic-aware driving, walking, and cycling routes, with route fitting and turn-by-turn directions.
- Journey summaries with duration, distance, departure, arrival, and last-update times in Tallinn time.
- Selectable alternative routes where supported, including camera-location counts.
- Road-type preferences: avoid motorways, tolls, ferries, and unpaved roads when driving; avoid ferries when walking or cycling.
- Manual refresh and optional one-minute updates for leave-now driving while the tab is visible.
- Scheduled driving departures and on-demand comparisons of leaving now, in 30 minutes, and in an hour.
- Recoverable messages for missing or invalid configuration and map/directions loading errors.

Select an address suggestion for both endpoints to calculate a route automatically. Selecting another route updates its directions, map geometry, and the existing route-camera lookup.

Driving uses Mapbox's `driving-traffic` profile. Live traffic is used where available, with typical conditions otherwise; future departures are forecasts, not guarantees. Walking does not support alternative routes, and alternatives for other modes are not guaranteed. Road exclusions are best-effort; provider-reported violations appear as warnings. Arbitrary street avoidance is not implemented.

Automatic updates preserve the last successful route if a refresh fails and show a stale-estimate warning. Scheduled departures and walking/cycling routes do not automatically refresh. Every routing refresh consumes a Directions API request; departure comparison makes three additional requests using the current road preferences and recommended routes, independently of the selected alternative or scheduled departure.

## Local setup

Install Node.js compatible with Next.js 16 and npm. Node.js 22 LTS is a suitable choice.

1. Install dependencies:

   ```bash
   npm ci
   ```

2. Create `.env.local` in the project root and set a Mapbox public access token:

   ```dotenv
   NEXT_PUBLIC_MAPBOX_TOKEN=your_mapbox_public_access_token
   ```

   Obtain a token from your [Mapbox account](https://account.mapbox.com/access-tokens/). This `NEXT_PUBLIC_` value is included in the browser bundle: use a public token, not a secret token, and configure URL restrictions for your deployment. Local environment files are ignored by Git.

3. Start the development server:

   ```bash
   npm run dev
   ```

4. Open [http://localhost:3000](http://localhost:3000).

Restart the development server after changing `.env.local`. Configuration is validated centrally in `src/lib/env.ts`: only public Mapbox tokens (`pk.`) are accepted. Missing, malformed, or secret tokens disable map/geocoding requests and display a configuration message. Token validation checks format, not account permissions or expiry. Loading map tiles and directions requires a network connection and an authorized token.

## Validation

The routing tests use Node.js's built-in test runner and type stripping (Node.js 22.6 or newer). They cover request options, response validation, cancellation, provider errors, departure comparisons, and Tallinn timezone/DST handling. They use mocked requests, not live Mapbox calls.

Run the available checks:

```bash
npm test
npm run format:check
npm run lint
npm run build
npx --no-install tsc --noEmit
```

Run the build before the standalone type check on a fresh checkout so Next.js can generate its route types. The build also checks TypeScript. The app uses Google-hosted Geist fonts through `next/font`, so the build may need network access to download them.

Run `npm run format` to format source files with Prettier. Formatting uses two-space indentation, an 80-character target line width, and one JSX attribute per line for elements with multiple attributes. Separate logical sections with blank lines and keep control flow explicit rather than compressing it into one-liners or nested ternaries.

For a manual smoke check:
- Open `/` and follow the planner links to `/plan`.
- Verify that the map is centered on Tallinn, navigation controls work, and resizing the window keeps the map fitted to its panel.
- Type at least three characters in each address field. Select suggestions with the mouse and with the arrow/Enter keys; Escape should close the list.
- Select both endpoints and verify the route, duration, distance, and turn-by-turn directions. Swap points, then edit or clear an endpoint and verify the old route is cleared.
- Switch between driving, walking, and cycling; check mode labels, supported preferences, and whether alternative selection updates the map and camera lookup.
- Choose a future departure in Tallinn time; verify the arrival forecast and compare leaving now versus later.
- Verify manual refresh, automatic refresh only in visible tabs for leave-now driving, and retention of the last successful route after a failed refresh.
- Change endpoints or modes while requests are in flight; verify outdated responses do not replace the current route.
- Navigate away and back to check map/control cleanup.
- With the token unset and the server restarted, verify that configuration messages appear instead of maps.

## Production

Set `NEXT_PUBLIC_MAPBOX_TOKEN` in the build environment, then run:

```bash
npm run build
npm start
```

Public environment variables are embedded at build time; changing the token for a production deployment requires rebuilding the app.

## Project structure

- `src/app/`: Thin route entry points, root layout, and global resets/theme/third-party CSS.
- `src/components/<ComponentName>/`: PascalCase UI folders containing `<ComponentName>.tsx` and `<ComponentName>.css`. Simple component-specific types stay beside the implementation; separate `.types.ts` files are reserved for substantial or reused types. Import named components directly from their implementation files, such as `@/components/MapView/MapView`; do not add per-component `index.ts` barrels. Styles use component-scoped BEM names.
- `src/components/Hero/` and `src/components/MapSection/`: Server-rendered landing-page sections.
- `src/components/PlannerPage/` and `src/components/RoutePlanner/`: Planner shell and interactive endpoint/route state.
- `src/components/AddressInput/`, `src/components/RouteForm/`, `src/components/DirectionsList/`, and `src/components/MapView/`: Planner presentation.
- `src/hooks/useMapbox.ts`: Mapbox initialization, resizing, and teardown.
- `src/hooks/useRouteLayer.ts`: Selected-route GeoJSON rendering, endpoint markers, and route fitting without resetting the viewport on timed refresh.
- `src/hooks/useRoutes.ts`: Abortable route requests, alternative selection, refresh lifecycle, and departure comparisons.
- `src/lib/directions.ts`: Directions API request building, response validation, supported preferences, and Tallinn-time helpers.
- `src/components/RouteSettings/` and `src/components/RouteOverview/`: Planning controls, journey summaries, alternative selection, and forecast comparisons.
- `src/hooks/useAddressSuggestions.ts`: Debounced, abortable autocomplete requests.
- `src/lib/`: Validated environment configuration, geocoding, map constants, and route geometry/formatting utilities.
- `src/types/`: Shared domain models in camelCase `.types.ts` files and the third-party Directions module declaration.

Follow `AGENTS.md` for architecture and naming rules. TypeScript explicitly enables `strict`, `noImplicitAny`, and `noUncheckedIndexedAccess`.
