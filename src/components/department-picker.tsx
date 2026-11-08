"use client";

import { useMemo, useState } from "react";
import { DEPARTMENTS } from "@/lib/domain/departments";
import { inputClass } from "@/components/ui";

/** Searchable multi-select of French departments, submitted as repeated `name` fields. */
export function DepartmentPicker({ name, defaultValue = [], id }: { name: string; defaultValue?: string[]; id: string }) {
  const [selected, setSelected] = useState<string[]>(defaultValue);
  const [query, setQuery] = useState("");

  const matches = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return [];
    return DEPARTMENTS.filter(
      (d) => !selected.includes(d.code) && (d.code.toLowerCase().startsWith(q) || d.name.toLowerCase().includes(q)),
    ).slice(0, 6);
  }, [query, selected]);

  function add(code: string) {
    setSelected((s) => [...s, code].sort());
    setQuery("");
  }

  return (
    <div className="flex flex-col gap-2">
      {selected.map((c) => (
        <input key={c} type="hidden" name={name} value={c} />
      ))}
      <input
        id={id}
        className={inputClass}
        placeholder="Tape un numéro ou un nom : 33, Gironde…"
        value={query}
        onChange={(e) => setQuery(e.target.value)}
        onKeyDown={(e) => {
          if (e.key === "Enter") {
            e.preventDefault();
            if (matches[0]) add(matches[0].code);
          }
        }}
        autoComplete="off"
      />
      {matches.length > 0 ? (
        <ul className="overflow-hidden rounded-xl border border-line" role="listbox" aria-label="Départements trouvés">
          {matches.map((d) => (
            <li key={d.code}>
              <button
                type="button"
                className="min-h-12 w-full border-b border-line bg-surface px-4 text-left last:border-0 hover:bg-surface-2"
                onClick={() => add(d.code)}
              >
                <span className="font-semibold">{d.code}</span> · {d.name}
              </button>
            </li>
          ))}
        </ul>
      ) : null}
      {selected.length > 0 ? (
        <ul className="flex flex-wrap gap-2" aria-label="Départements choisis">
          {selected.map((c) => (
            <li key={c}>
              <button
                type="button"
                onClick={() => setSelected((s) => s.filter((x) => x !== c))}
                className="min-h-10 rounded-full border border-brand/60 bg-brand/10 px-3 text-sm"
                aria-label={`Retirer le département ${c}`}
              >
                {c} ✕
              </button>
            </li>
          ))}
        </ul>
      ) : null}
    </div>
  );
}
