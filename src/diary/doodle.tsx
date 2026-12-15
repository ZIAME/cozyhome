"use client";
import { STICKERS } from "@/components/Stickers";

/** A little drawing for the empty end of a page: the diary's own decoration, not another feature. */
export const Doodle = ({ kind, note }: { kind: keyof typeof STICKERS; note?: string }) => (
  <div className="k-doodle" aria-hidden="true">{STICKERS[kind]}{note && <span className="ink">{note}</span>}</div>
);
