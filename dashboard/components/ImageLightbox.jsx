"use client";

import { useEffect } from "react";
import { X, ExternalLink } from "lucide-react";

export default function ImageLightbox({ image, onClose }) {
  useEffect(() => {
    if (!image) return;
    const onKey = (e) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [image, onClose]);

  if (!image) return null;

  return (
    <div
      onClick={onClose}
      style={{
        position: "fixed",
        inset: 0,
        zIndex: 9999,
        background: "rgba(2, 6, 23, 0.90)",
        backdropFilter: "blur(6px)",
        display: "flex",
        flexDirection: "column",
        alignItems: "center",
        justifyContent: "center",
        padding: 24,
        gap: 12,
      }}
    >
      <div
        onClick={(e) => e.stopPropagation()}
        style={{
          width: "100%",
          maxWidth: "92vw",
          display: "flex",
          alignItems: "center",
          justifyContent: "space-between",
          gap: 12,
          color: "#f8fafc",
        }}
      >
        <div style={{ fontSize: 13.5, fontWeight: 700, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>
          {image.title || "Image Preview"}
        </div>
        <div style={{ display: "flex", alignItems: "center", gap: 8, flexShrink: 0 }}>
          <a
            href={image.src}
            target="_blank"
            rel="noreferrer"
            className="btn btn-sm"
            style={{ textDecoration: "none" }}
          >
            <ExternalLink size={13} /> Tab Baru
          </a>
          <button type="button" className="btn btn-sm" onClick={onClose} title="Tutup (Esc)">
            <X size={14} /> Tutup
          </button>
        </div>
      </div>

      <img
        src={image.src}
        alt={image.title || "Full Preview"}
        onClick={(e) => e.stopPropagation()}
        style={{
          maxWidth: "92vw",
          maxHeight: "84vh",
          objectFit: "contain",
          borderRadius: 10,
          border: "1px solid rgba(255,255,255,0.16)",
          boxShadow: "0 24px 64px rgba(0,0,0,0.65)",
          imageRendering: image.pixelated ? "pixelated" : "auto",
          background: "#091224",
        }}
      />
    </div>
  );
}
