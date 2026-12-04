import assert from "node:assert/strict";
import { test } from "node:test";
import {
  buildDirectionsUrl,
  DEFAULT_ROUTE_OPTIONS,
  fetchDepartureEstimates,
  fetchRoutes,
  formatTallinnDateTime,
  getDepartureAt,
  getSupportedExclusions,
  parseDirectionsResponse,
  parseTallinnDeparture,
  toTallinnInputValue,
} from "../src/lib/directions.ts";

const START = [24.745, 59.437];
const END = [24.79, 59.42];
const NOW = Date.parse("2026-12-04T10:00:00Z");
const TOKEN = "test-public-token";

function makeRoute(overrides = {}) {
  return {
    distance: 2400,
    duration: 600,
    geometry: {
      type: "LineString",
      coordinates: [START, END],
    },
    legs: [
      {
        steps: [
          {
            distance: 2400,
            maneuver: {
              type: "depart",
              instruction: "Head east.",
            },
          },
        ],
      },
    ],
    ...overrides,
  };
}

test("driving uses traffic routing, full geometry, steps and alternatives", () => {
  const url = buildDirectionsUrl(START, END, DEFAULT_ROUTE_OPTIONS, TOKEN, NOW);
  assert.match(url.pathname, /mapbox\/driving-traffic\//);
  assert.equal(url.searchParams.get("alternatives"), "true");
  assert.equal(url.searchParams.get("steps"), "true");
  assert.equal(url.searchParams.get("geometries"), "geojson");
  assert.equal(url.searchParams.get("overview"), "full");
  assert.equal(url.searchParams.get("depart_at"), "2026-12-04T10:00:00Z");
});

test("leave-now driving timestamps omit nonzero fractional seconds", () => {
  const url = buildDirectionsUrl(
    START,
    END,
    DEFAULT_ROUTE_OPTIONS,
    TOKEN,
    NOW + 789,
  );
  assert.equal(url.searchParams.get("depart_at"), "2026-12-04T10:00:00Z");
});

test("scheduled driving uses Mapbox's whole-second UTC format", () => {
  const options = {
    ...DEFAULT_ROUTE_OPTIONS,
    departure: "2026-12-04T12:30",
  };
  const url = buildDirectionsUrl(
    START,
    END,
    options,
    TOKEN,
    getDepartureAt(options, NOW),
  );
  assert.equal(url.searchParams.get("depart_at"), "2026-12-04T10:30:00Z");
});

test("walking omits traffic/departure and disables alternatives", () => {
  const options = {
    ...DEFAULT_ROUTE_OPTIONS,
    mode: "walking",
    departure: "2026-12-05T12:00",
    exclusions: ["motorway", "toll", "ferry", "unpaved"],
  };
  const url = buildDirectionsUrl(START, END, options, TOKEN, NOW);
  assert.match(url.pathname, /mapbox\/walking\//);
  assert.equal(url.searchParams.get("alternatives"), "false");
  assert.equal(url.searchParams.has("depart_at"), false);
  assert.equal(url.searchParams.get("exclude"), "ferry");
  assert.equal(getDepartureAt(options, NOW), NOW);
});

test("cycling supports alternatives and only the applicable avoidance", () => {
  const options = {
    ...DEFAULT_ROUTE_OPTIONS,
    mode: "cycling",
    exclusions: ["motorway", "ferry"],
  };
  const url = buildDirectionsUrl(START, END, options, TOKEN, NOW);
  assert.match(url.pathname, /mapbox\/cycling\//);
  assert.equal(url.searchParams.get("alternatives"), "true");
  assert.equal(url.searchParams.has("depart_at"), false);
  assert.deepEqual(getSupportedExclusions(options), ["ferry"]);
});

test("driving forwards all supported exclusions", () => {
  const url = buildDirectionsUrl(
    START,
    END,
    {
      ...DEFAULT_ROUTE_OPTIONS,
      exclusions: ["motorway", "toll", "ferry", "unpaved"],
    },
    TOKEN,
    NOW,
  );
  assert.equal(url.searchParams.get("exclude"), "motorway,toll,ferry,unpaved");
});

test("Tallinn time conversion handles winter, summer and date rollover", () => {
  assert.equal(
    parseTallinnDeparture("2026-12-04T12:30"),
    Date.parse("2026-12-04T10:30:00Z"),
  );
  assert.equal(
    parseTallinnDeparture("2026-07-04T12:30"),
    Date.parse("2026-07-04T09:30:00Z"),
  );
  assert.equal(
    toTallinnInputValue(Date.parse("2026-12-04T23:30:00Z")),
    "2026-12-05T01:30",
  );
  assert.match(formatTallinnDateTime(NOW), /12:00/);
});

test("invalid dates and nonexistent DST times are rejected", () => {
  for (const input of [
    "not-a-date",
    "2026-02-30T12:00",
    "2026-03-29T03:30",
    "2026-12-04T25:00",
  ]) {
    assert.equal(Number.isNaN(parseTallinnDeparture(input)), true);
  }
});

test("departures must be future times; leave-now uses the request timestamp", () => {
  assert.equal(getDepartureAt(DEFAULT_ROUTE_OPTIONS, NOW), NOW);
  assert.throws(
    () =>
      getDepartureAt(
        { ...DEFAULT_ROUTE_OPTIONS, departure: "2026-12-04T11:00" },
        NOW,
      ),
    /future departure/,
  );
  assert.equal(
    getDepartureAt(
      { ...DEFAULT_ROUTE_OPTIONS, departure: "2026-12-04T12:30" },
      NOW,
    ),
    NOW + 30 * 60_000,
  );
});

test("parses multiple routes and keeps the camera-compatible geometry", () => {
  const routes = parseDirectionsResponse({
    code: "Ok",
    routes: [makeRoute(), makeRoute({ duration: 650 })],
  });
  assert.equal(routes.length, 2);
  assert.deepEqual(routes[0].geometry, {
    type: "LineString",
    coordinates: [START, END],
  });
  assert.equal(routes[1].duration, 650);
});

test("surfaces exclusion violations", () => {
  const route = makeRoute();
  route.legs[0].notifications = [{ type: "violation", subtype: "toll" }];
  const [parsed] = parseDirectionsResponse({
    code: "Ok",
    routes: [route],
  });
  assert.match(parsed.warnings[0], /restriction could not be honored/);
});

test("rejects missing routes, malformed geometry, invalid numbers and steps", () => {
  const invalidRoutes = [
    makeRoute({ duration: -1 }),
    makeRoute({ distance: Infinity }),
    makeRoute({ geometry: { type: "Point", coordinates: START } }),
    makeRoute({
      geometry: {
        type: "LineString",
        coordinates: [START, [200, 59]],
      },
    }),
    makeRoute({ legs: [] }),
    makeRoute({ legs: [{ steps: [{ distance: 1 }] }] }),
  ];
  for (const route of invalidRoutes) {
    assert.throws(
      () => parseDirectionsResponse({ code: "Ok", routes: [route] }),
      /invalid route/,
    );
  }
  assert.throws(
    () => parseDirectionsResponse({ code: "Ok", routes: [] }),
    /invalid route/,
  );
  assert.throws(
    () => parseDirectionsResponse({ code: "NoRoute" }),
    /No route found/,
  );
  assert.throws(
    () => parseDirectionsResponse({ code: "NoSegment" }),
    /No route found/,
  );
  assert.throws(() => parseDirectionsResponse(null), /invalid response/);
});

test("request failures are safe and include actionable authorization/rate-limit errors", async (context) => {
  for (const [status, message] of [
    [401, /authorization failed/],
    [403, /authorization failed/],
    [429, /Too many route requests/],
    [500, /Could not load directions/],
  ]) {
    context.mock.method(
      globalThis,
      "fetch",
      async () => new Response("", { status }),
    );
    await assert.rejects(
      fetchRoutes(
        START,
        END,
        DEFAULT_ROUTE_OPTIONS,
        TOKEN,
        NOW,
        new AbortController().signal,
      ),
      message,
    );
    context.mock.restoreAll();
  }
});

test("requests pass their cancellation signal through", async (context) => {
  const controller = new AbortController();
  context.mock.method(globalThis, "fetch", async (_url, options) => {
    assert.equal(options.signal, controller.signal);
    return Response.json({ code: "Ok", routes: [makeRoute()] });
  });
  const routes = await fetchRoutes(
    START,
    END,
    DEFAULT_ROUTE_OPTIONS,
    TOKEN,
    NOW,
    controller.signal,
  );
  assert.equal(routes[0].duration, 600);
});

test("cancelled requests reject instead of producing a route", async (context) => {
  const controller = new AbortController();
  context.mock.method(globalThis, "fetch", async (_url, options) => {
    options.signal.throwIfAborted();
    return Response.json({ code: "Ok", routes: [makeRoute()] });
  });
  controller.abort();
  await assert.rejects(
    fetchRoutes(
      START,
      END,
      DEFAULT_ROUTE_OPTIONS,
      TOKEN,
      NOW,
      controller.signal,
    ),
    { name: "AbortError" },
  );
});

test("malformed JSON does not produce a successful route", async (context) => {
  context.mock.method(
    globalThis,
    "fetch",
    async () => new Response("not JSON"),
  );
  await assert.rejects(
    fetchRoutes(
      START,
      END,
      DEFAULT_ROUTE_OPTIONS,
      TOKEN,
      NOW,
      new AbortController().signal,
    ),
    SyntaxError,
  );
});

test("comparison makes exactly three forecasts with shared settings and cancellation", async (context) => {
  const departures = [];
  const controller = new AbortController();
  context.mock.method(Date, "now", () => NOW);
  context.mock.method(globalThis, "fetch", async (url, options) => {
    assert.equal(options.signal, controller.signal);
    assert.equal(url.searchParams.get("exclude"), "toll");
    departures.push(url.searchParams.get("depart_at"));
    return Response.json({ code: "Ok", routes: [makeRoute()] });
  });
  const estimates = await fetchDepartureEstimates(
    START,
    END,
    { ...DEFAULT_ROUTE_OPTIONS, exclusions: ["toll"] },
    TOKEN,
    controller.signal,
  );
  assert.equal(estimates.length, 3);
  assert.deepEqual(
    estimates.map((estimate) => estimate.departureAt),
    [NOW, NOW + 30 * 60_000, NOW + 60 * 60_000],
  );
  assert.deepEqual(departures, [
    "2026-12-04T10:00:00Z",
    "2026-12-04T10:30:00Z",
    "2026-12-04T11:00:00Z",
  ]);
});
