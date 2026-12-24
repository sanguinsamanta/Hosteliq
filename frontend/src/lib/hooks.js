import { useCallback, useEffect, useState } from "react";
import { messageFor } from "./api";

/** Live data. `value` is undefined until the first answer arrives. */
export function useLive(watch) {
  const [state, setState] = useState({ value: undefined, error: null });
  useEffect(
    () =>
      watch(
        (value) => setState({ value, error: null }),
        (error) => setState((s) => ({ ...s, error: messageFor(error) })),
      ),
    [watch],
  );
  return state;
}

/** Runs one action at a time and keeps its error for display. */
export function useAction() {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(null);
  const run = useCallback(async (action) => {
    setBusy(true);
    setError(null);
    try {
      await action();
      return true;
    } catch (e) {
      console.error(e);
      setError(messageFor(e));
      return false;
    } finally {
      setBusy(false);
    }
  }, []);
  return { busy, error, run };
}
