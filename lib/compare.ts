"use client";

import { useEffect, useState } from "react";

/**
 * The visitor's compare list: up to 3 listings from the same top-level
 * category, kept in localStorage so it survives moving between pages. Every
 * CompareToggle and the CompareTray stay in step through a window event.
 */
import { MAX_COMPARE } from "@/lib/compare-limits";

export { MAX_COMPARE };

export interface CompareItem {
  id: string;
  name: string;
  /** Top-level category name ("Housing & stays"); only matching items can be compared. */
  group: string;
}

const KEY = "ks_compare";
const EVENT = "ks-compare-change";

function read(): CompareItem[] {
  try {
    const list = JSON.parse(localStorage.getItem(KEY) ?? "[]");
    return Array.isArray(list) ? list.slice(0, MAX_COMPARE) : [];
  } catch {
    return [];
  }
}

function write(list: CompareItem[]) {
  try {
    localStorage.setItem(KEY, JSON.stringify(list));
  } catch {
    /* ignore */
  }
  window.dispatchEvent(new Event(EVENT));
}

export type AddResult = "added" | "full" | "other-category";

export function addToCompare(item: CompareItem): AddResult {
  const list = read();
  if (list.some((i) => i.id === item.id)) return "added";
  if (list.length > 0 && list[0].group !== item.group) return "other-category";
  if (list.length >= MAX_COMPARE) return "full";
  write([...list, item]);
  return "added";
}

/** Starts a new list with just this item (after "other-category"). */
export function replaceCompare(item: CompareItem) {
  write([item]);
}

export function removeFromCompare(id: string) {
  write(read().filter((i) => i.id !== id));
}

export function clearCompare() {
  write([]);
}

export function useCompareList(): CompareItem[] {
  const [list, setList] = useState<CompareItem[]>([]);
  useEffect(() => {
    const sync = () => setList(read());
    sync();
    window.addEventListener(EVENT, sync);
    window.addEventListener("storage", sync);
    return () => {
      window.removeEventListener(EVENT, sync);
      window.removeEventListener("storage", sync);
    };
  }, []);
  return list;
}
