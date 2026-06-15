// ============================================================
//  FloatingHelp — circular ? button fixed at bottom-right
//  Opens HelpPanel with page-specific content
// ============================================================
import { useState } from "react";
import HelpPanel from "./HelpPanel";

export default function FloatingHelp({ page }) {
  const [open, setOpen] = useState(false);

  return (
    <>
      {/* Floating ? button */}
      <button
        id="floating-help-btn"
        onClick={() => setOpen(true)}
        title="Help & Instructions"
        aria-label="Open help"
        className="fixed z-[80] flex items-center justify-center rounded-full shadow-lg font-bold text-white transition-all hover:scale-110 active:scale-95"
        style={{
          width: 40,
          height: 40,
          // bottom-20 on mobile (above bottom nav ~64px), bottom-6 on desktop
          bottom: "var(--help-btn-bottom, 5rem)",
          right: "1rem",
          background: "linear-gradient(135deg, #3b82f6, #8b5cf6)",
          fontSize: 18,
        }}
      >
        ?
      </button>

      {/* Desktop repositioning via CSS */}
      <style>{`
        @media (min-width: 1024px) {
          #floating-help-btn {
            --help-btn-bottom: 1.5rem;
            right: 1.5rem;
          }
        }
      `}</style>

      {/* Help panel */}
      {open && <HelpPanel page={page} onClose={() => setOpen(false)} />}
    </>
  );
}
