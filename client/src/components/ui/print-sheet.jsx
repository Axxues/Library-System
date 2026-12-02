import { createPortal } from "react-dom";

/**
 * Content that exists only on paper. It is rendered outside the app root and shown
 * only while printing, when the rest of the app is hidden (see the print rules in index.css).
 */
export function PrintSheet({ children }) {
  return createPortal(<div className="print-sheet">{children}</div>, document.body);
}
