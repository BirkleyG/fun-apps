import { useEffect, useRef } from "react";
import { createPortal } from "react-dom";
import { Icon } from "./Icon";

export function Sheet({ title, subtitle, onClose, children, footer, wide }) {
  useEffect(() => {
    const onKey = (e) => e.key === "Escape" && onClose?.();
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onClose]);
  return createPortal(
    <div className="overlay" onMouseDown={(e) => e.target === e.currentTarget && onClose?.()}>
      <div className="sheet" role="dialog" aria-modal="true" aria-label={title} style={wide ? { maxWidth: 560 } : undefined}>
        <div className="sheet-head">
          <div>
            <h2>{title}</h2>
            {subtitle && <p className="small muted" style={{ marginTop: 3 }}>{subtitle}</p>}
          </div>
          <button className="icon-btn" onClick={onClose} aria-label="Close"><Icon type="x" size={16} /></button>
        </div>
        <div className="sheet-body">{children}</div>
        {footer && <div className="sheet-foot">{footer}</div>}
      </div>
    </div>,
    document.body,
  );
}

export function Toggle({ on, onChange, label }) {
  return <button role="switch" aria-checked={!!on} aria-label={label} className={`toggle ${on ? "on" : ""}`} onClick={() => onChange(!on)} />;
}

export function Toast({ toast, onDone }) {
  const timer = useRef();
  useEffect(() => {
    if (!toast) return;
    clearTimeout(timer.current);
    timer.current = setTimeout(onDone, toast.ms || 4500);
    return () => clearTimeout(timer.current);
  }, [toast, onDone]);
  if (!toast) return null;
  return createPortal(
    <div className="toast" role="status" key={toast.id}>
      <span>{toast.text}</span>
      {toast.action && <button onClick={() => { toast.action.run(); onDone(); }}>{toast.action.label}</button>}
    </div>,
    document.body,
  );
}

export function Card({ title, subtitle, right, children, className = "", style }) {
  return (
    <section className={`card card-pad ${className}`} style={style}>
      {(title || right) && (
        <div className="card-head">
          <div>{title && <h3>{title}</h3>}{subtitle && <p>{subtitle}</p>}</div>
          {right}
        </div>
      )}
      {children}
    </section>
  );
}
