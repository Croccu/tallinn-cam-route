import { getSupportedExclusions, toTallinnInputValue } from "@/lib/directions";
import type {
  RoadExclusion,
  RouteOptions,
  TravelMode,
} from "@/types/route.types";
import "./RouteSettings.css";

type RouteSettingsProps = {
  options: RouteOptions;
  onChange: (options: RouteOptions) => void;
};

const MODES: Array<{
  value: TravelMode;
  label: string;
}> = [
  {
    value: "driving",
    label: "Drive",
  },
  {
    value: "walking",
    label: "Walk",
  },
  {
    value: "cycling",
    label: "Cycle",
  },
];

const EXCLUSIONS: Array<{
  value: RoadExclusion;
  label: string;
}> = [
  {
    value: "motorway",
    label: "Motorways",
  },
  {
    value: "toll",
    label: "Tolls",
  },
  {
    value: "ferry",
    label: "Ferries",
  },
  {
    value: "unpaved",
    label: "Unpaved roads",
  },
];

export function RouteSettings({ options, onChange }: RouteSettingsProps) {
  function changeMode(mode: TravelMode) {
    const next = {
      ...options,
      mode,
      departure: "",
    };
    onChange({
      ...next,
      exclusions: getSupportedExclusions(next),
    });
  }

  function toggleExclusion(value: RoadExclusion, isChecked: boolean) {
    onChange({
      ...options,
      exclusions: isChecked
        ? [...options.exclusions, value]
        : options.exclusions.filter((exclusion) => exclusion !== value),
    });
  }

  return (
    <section
      className="route-settings"
      aria-label="Route settings"
    >
      <fieldset className="route-settings__fieldset">
        <legend className="route-settings__legend">Travel mode</legend>
        <div className="route-settings__modes">
          {MODES.map((mode) => (
            <label
              key={mode.value}
              className="route-settings__mode"
            >
              <input
                type="radio"
                name="travel-mode"
                value={mode.value}
                checked={options.mode === mode.value}
                onChange={() => changeMode(mode.value)}
              />
              {mode.label}
            </label>
          ))}
        </div>
      </fieldset>

      {options.mode === "driving" && (
        <div className="route-settings__departure">
          <label className="route-settings__label">
            Departure
            <select
              className="route-settings__input"
              value={options.departure ? "later" : "now"}
              onChange={(event) =>
                onChange({
                  ...options,
                  departure:
                    event.target.value === "later"
                      ? toTallinnInputValue(Date.now() + 30 * 60_000)
                      : "",
                })
              }
            >
              <option value="now">Leave now</option>
              <option value="later">Leave later</option>
            </select>
          </label>
          {options.departure && (
            <label className="route-settings__label">
              Departure date and time (Tallinn)
              <input
                className="route-settings__input"
                type="datetime-local"
                value={options.departure}
                required
                onChange={(event) =>
                  onChange({ ...options, departure: event.target.value })
                }
              />
            </label>
          )}
        </div>
      )}

      <details className="route-settings__preferences">
        <summary>Route preferences</summary>
        <fieldset className="route-settings__fieldset">
          <legend className="route-settings__legend">
            Avoid where possible
          </legend>
          {EXCLUSIONS.filter(
            (exclusion) =>
              options.mode === "driving" || exclusion.value === "ferry",
          ).map((exclusion) => (
            <label
              key={exclusion.value}
              className="route-settings__checkbox"
            >
              <input
                type="checkbox"
                checked={options.exclusions.includes(exclusion.value)}
                onChange={(event) =>
                  toggleExclusion(exclusion.value, event.target.checked)
                }
              />
              {exclusion.label}
            </label>
          ))}
        </fieldset>
        <p className="route-settings__note">
          Restrictions are best-effort; some roads may be unavoidable.
        </p>
      </details>

      {options.mode === "driving" && !options.departure && (
        <label className="route-settings__checkbox">
          <input
            type="checkbox"
            checked={options.hasAutoRefresh}
            onChange={(event) =>
              onChange({
                ...options,
                hasAutoRefresh: event.target.checked,
              })
            }
          />
          Update estimates every minute while this tab is visible
        </label>
      )}
      <p className="route-settings__note">
        {options.mode === "driving"
          ? "Traffic-aware estimates use live and typical conditions where available. Future departures are forecasts."
          : "Travel estimates do not include live traffic."}
      </p>
    </section>
  );
}
