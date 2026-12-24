"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { ChevronDown, Search } from "lucide-react";
import {
  getCountries,
  getCountryCallingCode,
} from "libphonenumber-js";

function isoToFlag(iso) {
  return iso
    .toUpperCase()
    .replace(/./g, (c) => String.fromCodePoint(127397 + c.charCodeAt(0)));
}

const COUNTRIES = (() => {
  let regionNames = null;
  try {
    regionNames = new Intl.DisplayNames(["en"], { type: "region" });
  } catch {
    regionNames = null;
  }
  return getCountries()
    .map((iso) => {
      let dialCode;
      try {
        dialCode = getCountryCallingCode(iso);
      } catch {
        return null;
      }
      let name = iso;
      try {
        name = regionNames?.of(iso) || iso;
      } catch {
        name = iso;
      }
      return { iso, name, dialCode, flag: isoToFlag(iso) };
    })
    .filter((c) => c !== null)
    .sort((a, b) => a.name.localeCompare(b.name));
})();

export function getDialCode(iso) {
  try {
    return getCountryCallingCode(iso);
  } catch {
    return "";
  }
}

export default function CountryCodeSelect({ value, onChange, disabled }) {
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState("");
  const wrapRef = useRef(null);

  const selected =
    COUNTRIES.find((c) => c.iso === value) ||
    COUNTRIES.find((c) => c.iso === "IN") ||
    COUNTRIES[0];

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return COUNTRIES;
    const qDigits = q.replace(/^\+/, "");
    return COUNTRIES.filter(
      (c) =>
        c.name.toLowerCase().includes(q) ||
        c.iso.toLowerCase().includes(q) ||
        (qDigits && c.dialCode.includes(qDigits))
    );
  }, [query]);

  useEffect(() => {
    if (!open) return;
    const onDown = (e) => {
      if (wrapRef.current && !wrapRef.current.contains(e.target)) {
        setOpen(false);
        setQuery("");
      }
    };
    document.addEventListener("mousedown", onDown);
    return () => document.removeEventListener("mousedown", onDown);
  }, [open]);

  const pick = (iso) => {
    onChange(iso);
    setOpen(false);
    setQuery("");
  };

  return (
    <div ref={wrapRef} className="contents">
      <button
        type="button"
        disabled={disabled}
        onClick={() => setOpen((o) => !o)}
        className="flex shrink-0 items-center gap-1.5 rounded-xl border border-slate-200 bg-slate-50 px-2.5 text-xs text-slate-800 disabled:opacity-60 focus:outline-none focus:border-sky-400 transition-colors"
        aria-label="Select country code"
      >
        <span className="text-base leading-none">{selected.flag}</span>
        <span className="font-semibold">+{selected.dialCode}</span>
        <ChevronDown
          className={`size-3.5 text-slate-400 transition-transform ${
            open ? "rotate-180" : ""
          }`}
        />
      </button>

      {open && (
        <div className="basis-full w-full order-last">
          <div className="rounded-xl border border-slate-200 bg-white overflow-hidden shadow-sm">
            <div className="flex items-center gap-2 border-b border-slate-100 px-3 py-2">
              <Search className="size-3.5 text-slate-400 shrink-0" />
              <input
                autoFocus
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="Search country or code"
                className="flex-1 bg-transparent text-xs text-slate-800 placeholder:text-slate-300 outline-none"
              />
            </div>
            <ul className="max-h-52 overflow-y-auto py-1">
              {filtered.length === 0 && (
                <li className="px-3 py-3 text-center text-2xs text-slate-400">
                  No matching country
                </li>
              )}
              {filtered.map((c) => (
                <li key={c.iso}>
                  <button
                    type="button"
                    onClick={() => pick(c.iso)}
                    className={`flex w-full items-center gap-2.5 px-3 py-2 text-left text-xs hover:bg-slate-50 transition-colors ${
                      c.iso === value ? "bg-sky-50" : ""
                    }`}
                  >
                    <span className="text-base leading-none">{c.flag}</span>
                    <span className="flex-1 truncate text-slate-700">
                      {c.name}
                    </span>
                    <span className="text-slate-400">+{c.dialCode}</span>
                  </button>
                </li>
              ))}
            </ul>
          </div>
        </div>
      )}
    </div>
  );
}
