"use client";
import { useEffect } from "react";
import { KEYS, readStored, writeStored } from "@/shared/lib/storage";

/** Opening a district's home with nothing saved yet makes it 우리 동네. */
export function RememberDistrict({ gu }: { gu: string }) {
  useEffect(() => {
    if (!readStored(KEYS.district)) writeStored(KEYS.district, gu);
  }, [gu]);
  return null;
}
