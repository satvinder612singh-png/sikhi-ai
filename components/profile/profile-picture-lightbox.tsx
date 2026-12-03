"use client";

import { useEffect, useRef, useState, type ReactNode } from "react";
import { motion, useReducedMotion } from "framer-motion";
import { Minus, Plus, X } from "lucide-react";
import { ModalPortal } from "@/components/ui/modal-portal";

const zoomLevels = [100, 125, 150, 175, 200];

export function ProfilePictureLightbox({
  src,
  name,
  children,
}: {
  src: string;
  name: string;
  children: ReactNode;
}) {
  const [open, setOpen] = useState(false);
  const trigger = useRef<HTMLButtonElement>(null);

  return (
    <>
      <button
        ref={trigger}
        type="button"
        aria-label={`Enlarge profile picture for ${name}`}
        aria-haspopup="dialog"
        className="block shrink-0 cursor-zoom-in rounded-2xl focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-4"
        onClick={() => setOpen(true)}
      >
        {children}
      </button>
      {open && (
        <ModalPortal>
          <PictureDialog
            src={src}
            name={name}
            onClose={() => {
              setOpen(false);
              trigger.current?.focus();
            }}
          />
        </ModalPortal>
      )}
    </>
  );
}

function PictureDialog({
  src,
  name,
  onClose,
}: {
  src: string;
  name: string;
  onClose: () => void;
}) {
  const dialog = useRef<HTMLDialogElement>(null);
  const viewport = useRef<HTMLDivElement>(null);
  const [step, setStep] = useState(0);
  const [imageFailed, setImageFailed] = useState(false);
  const reduceMotion = useReducedMotion();
  const zoom = zoomLevels[step];

  useEffect(() => {
    const element = dialog.current;
    if (!element) return;
    element.showModal();
    return () => element.close();
  }, []);

  useEffect(() => {
    const element = viewport.current;
    if (!element) return;
    element.scrollLeft = (element.scrollWidth - element.clientWidth) / 2;
    element.scrollTop = (element.scrollHeight - element.clientHeight) / 2;
  }, [zoom]);

  const close = () => {
    dialog.current?.close();
    onClose();
  };

  const controlClass =
    "inline-flex h-11 w-11 items-center justify-center rounded-full border border-white/50 bg-neutral-900 text-white hover:bg-neutral-700 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 disabled:opacity-40";

  return (
    <dialog
      ref={dialog}
      aria-label={`Profile picture for ${name}`}
      className="fixed inset-0 m-0 h-[100dvh] max-h-none w-full max-w-none bg-transparent p-0 text-white backdrop:bg-black/85"
      onCancel={(event) => {
        event.preventDefault();
        close();
      }}
      onKeyDown={(event) => {
        if (event.key === "Escape") {
          event.preventDefault();
          event.stopPropagation();
          close();
        }
      }}
      onClick={(event) => {
        if (event.target === event.currentTarget) close();
      }}
    >
      <motion.div
        initial={reduceMotion ? false : { opacity: 0, scale: 0.97 }}
        animate={{ opacity: 1, scale: 1 }}
        transition={{ duration: reduceMotion ? 0 : 0.2 }}
        className="pointer-events-none flex h-full w-full flex-col items-center justify-center gap-3 p-3 sm:p-6"
      >
        <div className="pointer-events-auto flex w-full max-w-3xl justify-end">
          <button type="button" aria-label="Close profile picture" onClick={close} className={controlClass}>
            <X size={22} aria-hidden="true" />
          </button>
        </div>
        <div
          ref={viewport}
          className={step ? "pointer-events-auto h-[min(68dvh,44rem)] w-full max-w-3xl overflow-auto overscroll-contain" : "h-[min(68dvh,44rem)] w-full max-w-3xl"}
        >
          {imageFailed ? (
            <p className="bg-neutral-900 p-4 text-center" role="status">This profile picture couldn’t be loaded.</p>
          ) : (
            <div className="flex h-full w-full items-center justify-center" style={{ width: `${zoom}%`, height: `${zoom}%` }}>
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                src={src}
                alt={`Profile picture for ${name}`}
                className="pointer-events-auto block h-full w-full rounded-lg object-contain"
                onError={() => setImageFailed(true)}
              />
            </div>
          )}
        </div>
        <div className="pointer-events-auto flex items-center gap-3" role="group" aria-label="Zoom controls">
          <button type="button" aria-label="Zoom out" disabled={imageFailed || step === 0} onClick={() => setStep(step - 1)} className={controlClass}>
            <Minus size={20} aria-hidden="true" />
          </button>
          <button type="button" aria-label={`Reset zoom, currently ${zoom}%`} disabled={imageFailed || step === 0} onClick={() => setStep(0)} className={`${controlClass} w-16 tabular-nums`}>
            {zoom}%
          </button>
          <button type="button" aria-label="Zoom in" disabled={imageFailed || step === zoomLevels.length - 1} onClick={() => setStep(step + 1)} className={controlClass}>
            <Plus size={20} aria-hidden="true" />
          </button>
          <span className="sr-only" role="status">{zoom}% zoom</span>
        </div>
      </motion.div>
    </dialog>
  );
}
