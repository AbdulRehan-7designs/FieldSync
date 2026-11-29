"use client";

import { useEffect, useState } from "react";
import { fetchDistricts } from "@/lib/api";

interface DistrictSelectProps {
  id: string;
  state: string;
  value: string;
  onChange: (district: string) => void;
  className?: string;
  required?: boolean;
  allLabel?: string;
}

export default function DistrictSelect({
  id,
  state,
  value,
  onChange,
  className = "input-field",
  required = false,
  allLabel = "Select district",
}: DistrictSelectProps) {
  const [districts, setDistricts] = useState<string[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    if (!state) {
      setDistricts([]);
      setError(null);
      setLoading(false);
      return () => {
        active = false;
      };
    }

    setLoading(true);
    setError(null);
    fetchDistricts(state)
      .then((items) => {
        if (active) setDistricts(items);
      })
      .catch(() => {
        if (active) {
          setDistricts([]);
          setError("District list could not be loaded.");
        }
      })
      .finally(() => {
        if (active) setLoading(false);
      });

    return () => {
      active = false;
    };
  }, [state]);

  const options =
    value && !districts.some((district) => district.toLowerCase() === value.toLowerCase())
      ? [value, ...districts]
      : districts;
  const placeholder = !state
    ? "Select a state first"
    : loading
      ? "Loading districts…"
      : error
        ? "Districts unavailable"
        : allLabel;

  const noCataloguedDistricts = Boolean(state) && !loading && !error && districts.length === 0;

  if (noCataloguedDistricts) {
    return (
      <div>
        <input
          id={id}
          type="text"
          className={className}
          value={value}
          required={required}
          placeholder="Enter district name"
          onChange={(event) => onChange(event.target.value)}
        />
        <p className="mt-1 text-xs text-gray-500">
          No district list is catalogued for {state}; enter the district name manually.
        </p>
      </div>
    );
  }

  return (
    <div>
      <select
        id={id}
        className={className}
        value={value}
        disabled={!state || loading || Boolean(error)}
        required={required}
        onChange={(event) => onChange(event.target.value)}
      >
        <option value="">{placeholder}</option>
        {options.map((district) => (
          <option key={district} value={district}>
            {district}
          </option>
        ))}
      </select>
      {error && (
        <p role="status" className="mt-1 text-xs text-amber-700">
          {error}
        </p>
      )}
    </div>
  );
}
