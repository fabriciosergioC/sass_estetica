"use client";

import { useCallback, useEffect, useRef, useState } from "react";

/**
 * Assinatura desenhada na tela (mouse/caneta/dedo).
 *
 * É assinatura eletrônica simples: registra a imagem + nome/CPF/data, NÃO é certificado
 * ICP-Brasil. O texto do termo deixa isso explícito para não induzir ninguém a erro.
 */
export function SignaturePad({
  onChange,
  disabled = false,
}: {
  onChange: (dataUrl: string | null) => void;
  disabled?: boolean;
}) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const drawing = useRef(false);
  const hasStroke = useRef(false);
  const [signed, setSigned] = useState(false);

  const fitCanvas = useCallback(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const rect = canvas.getBoundingClientRect();
    const ratio = window.devicePixelRatio || 1;
    canvas.width = Math.max(1, Math.round(rect.width * ratio));
    canvas.height = Math.max(1, Math.round(rect.height * ratio));
    const ctx = canvas.getContext("2d");
    if (!ctx) return;
    ctx.setTransform(ratio, 0, 0, ratio, 0, 0);
    ctx.lineWidth = 2.2;
    ctx.lineCap = "round";
    ctx.lineJoin = "round";
    ctx.strokeStyle = "#f4f4f5";
    hasStroke.current = false;
    setSigned(false);
    onChange(null);
  }, [onChange]);

  useEffect(() => {
    fitCanvas();
    window.addEventListener("resize", fitCanvas);
    return () => window.removeEventListener("resize", fitCanvas);
  }, [fitCanvas]);

  function point(event: React.PointerEvent<HTMLCanvasElement>) {
    const rect = event.currentTarget.getBoundingClientRect();
    return { x: event.clientX - rect.left, y: event.clientY - rect.top };
  }

  function start(event: React.PointerEvent<HTMLCanvasElement>) {
    if (disabled) return;
    const canvas = canvasRef.current;
    const ctx = canvas?.getContext("2d");
    if (!canvas || !ctx) return;
    canvas.setPointerCapture(event.pointerId);
    drawing.current = true;
    const p = point(event);
    ctx.beginPath();
    ctx.moveTo(p.x, p.y);
  }

  function move(event: React.PointerEvent<HTMLCanvasElement>) {
    if (!drawing.current || disabled) return;
    const ctx = canvasRef.current?.getContext("2d");
    if (!ctx) return;
    const p = point(event);
    ctx.lineTo(p.x, p.y);
    ctx.stroke();
    hasStroke.current = true;
    if (!signed) setSigned(true);
  }

  function end(event: React.PointerEvent<HTMLCanvasElement>) {
    if (!drawing.current) return;
    drawing.current = false;
    const canvas = canvasRef.current;
    if (!canvas || !hasStroke.current) return;
    try {
      canvas.releasePointerCapture(event.pointerId);
    } catch {
      // Alguns navegadores já liberam automaticamente.
    }
    onChange(canvas.toDataURL("image/png"));
  }

  function clear() {
    const canvas = canvasRef.current;
    const ctx = canvas?.getContext("2d");
    if (!canvas || !ctx) return;
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    hasStroke.current = false;
    setSigned(false);
    onChange(null);
  }

  return (
    <div className="space-y-2">
      <div className="overflow-hidden rounded-lg border border-zinc-700 bg-zinc-950">
        <canvas
          ref={canvasRef}
          className="block h-40 w-full cursor-crosshair"
          style={{ touchAction: "none" }}
          onPointerDown={start}
          onPointerMove={move}
          onPointerUp={end}
          onPointerLeave={end}
          aria-label="Área de assinatura"
        />
      </div>
      <div className="flex items-center justify-between gap-2">
        <p className="text-xs text-zinc-500">
          {signed ? "Assinatura capturada." : "Assine com o dedo, mouse ou caneta."}
        </p>
        <button
          type="button"
          onClick={clear}
          disabled={disabled}
          className="rounded-md border border-zinc-700 px-2 py-1 text-xs text-zinc-300 hover:border-zinc-500 disabled:opacity-50"
        >
          Limpar
        </button>
      </div>
    </div>
  );
}
