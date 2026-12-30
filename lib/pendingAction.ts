"use client";

import { useEffect } from "react";
import { useAuth } from "@/lib/authContext";

/**
 * Finishes what a visitor was doing when we asked them to sign in. Google
 * sign-in leaves the page, so "save this" or "follow that" is noted on the
 * device first and done when they come back signed in. The note lasts half an
 * hour and is used once.
 */
const KEY = "ks_pending_action";
const TTL_MS = 30 * 60 * 1000;

export function setPendingAction(name: string) {
  try {
    localStorage.setItem(KEY, JSON.stringify({ name, at: Date.now() }));
  } catch {
    /* storage blocked: they'll tap the button again after signing in */
  }
}

/** The visitor closed the sign-in box: don't do it later. */
export function clearPendingAction() {
  try {
    localStorage.removeItem(KEY);
  } catch {
    /* ignore */
  }
}

function takePendingAction(name: string): boolean {
  try {
    const saved = JSON.parse(localStorage.getItem(KEY) ?? "null");
    if (saved?.name !== name) return false;
    localStorage.removeItem(KEY);
    return Date.now() - saved.at < TTL_MS;
  } catch {
    return false;
  }
}

/** Runs `run` once if the visitor has just signed in to do `name`. */
export function usePendingAction(name: string, run: () => void) {
  const { user } = useAuth();
  const userId = user?.id;
  useEffect(() => {
    if (userId && takePendingAction(name)) run();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [userId, name]);
}
