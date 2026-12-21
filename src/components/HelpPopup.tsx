"use client";

import { CircleHelp, X } from "lucide-react";
import { type ReactNode, useEffect, useId, useState } from "react";

export type HelpTab = { label: string; body: (close: () => void) => ReactNode };

// 관리자 화면 위쪽의 [사용방법 · 예제] 단추와 팝업 — 탭으로 나눠 보여 준다.
export function HelpPopup({ title, buttonLabel, tabs }: { title: string; buttonLabel: string; tabs: HelpTab[] }) {
  const [open, setOpen] = useState(false);
  const [tab, setTab] = useState(0);
  const id = useId();
  const close = () => setOpen(false);

  useEffect(() => {
    if (!open) return;
    function onKey(event: KeyboardEvent) {
      if (event.key === "Escape") setOpen(false);
    }
    document.addEventListener("keydown", onKey);
    const previous = document.body.style.overflow;
    document.body.style.overflow = "hidden"; // 팝업 뒤 화면이 스크롤되지 않게
    return () => {
      document.removeEventListener("keydown", onKey);
      document.body.style.overflow = previous;
    };
  }, [open]);

  return (
    <>
      <button type="button" className="guide-link help-popup-open" onClick={() => { setTab(0); setOpen(true); }}>
        <CircleHelp size={16} />
        {buttonLabel}
      </button>
      {open && (
        <div className="modal-backdrop" onClick={close} role="dialog" aria-modal="true" aria-label={title}>
          <div className="modal-card help-popup" onClick={(event) => event.stopPropagation()}>
            <header className="modal-head">
              <div className="modal-title">
                <CircleHelp size={18} />
                <h3>{title}</h3>
              </div>
              <button type="button" className="modal-close" aria-label="닫기" autoFocus onClick={close}>
                <X size={18} />
              </button>
            </header>
            <div className="help-popup-tabs" role="tablist">
              {tabs.map((item, index) => (
                <button key={item.label} type="button" role="tab" id={`${id}-${index}`} aria-selected={tab === index} aria-controls={`${id}-body`} onClick={() => setTab(index)}>
                  {item.label}
                </button>
              ))}
            </div>
            <div className="help-popup-body" role="tabpanel" id={`${id}-body`} aria-labelledby={`${id}-${tab}`} key={tab}>
              {tabs[tab].body(close)}
            </div>
          </div>
        </div>
      )}
    </>
  );
}
