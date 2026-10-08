import { useRef, useState } from "react";

export function useSavedFlash() {
  const [saved, setSaved] = useState(false);
  const timer = useRef(0);

  function flash() {
    setSaved(true);
    window.clearTimeout(timer.current);
    timer.current = window.setTimeout(() => setSaved(false), 1500);
  }

  return { saved, flash };
}
