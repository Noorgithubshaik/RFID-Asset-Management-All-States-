// Renders a pop-up straight into <body>.
// The page content (.main-content / .page-content) is animated with a CSS transform, and a
// transformed parent turns "position: fixed" into "fixed to that parent": a pop-up rendered
// inside the page then starts below the top bar and leaves the menus un-dimmed. In <body> the
// backdrop covers the whole window and the dialog is centred on it.
// While it is open the page behind it does not scroll.
import { useEffect } from "react";
import { createPortal } from "react-dom";

export default function ModalPortal({ children }) {
  useEffect(() => {
    const prev = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => { document.body.style.overflow = prev; };
  }, []);
  if (typeof document === "undefined") return null;
  return createPortal(children, document.body);
}
