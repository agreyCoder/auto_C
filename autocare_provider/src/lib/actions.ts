import { useCallback, useRef, useState } from "react";
export function useAction() {
  const [busy, setBusy] = useState(false),
    [message, setMessage] = useState("");
  const active = useRef(false);
  const run = useCallback(
    async (action: () => Promise<unknown>, success = "Saved") => {
      if (active.current) return;
      active.current = true;
      setBusy(true);
      setMessage("");
      try {
        await action();
        setMessage(success);
      } catch (e) {
        setMessage((e as Error).message);
      } finally {
        active.current = false;
        setBusy(false);
      }
    },
    [],
  );
  return { busy, message, run };
}
