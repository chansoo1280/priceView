import type { Metadata } from "next";

export const metadata: Metadata = { title: "앱 소개" };

/** `/settings/intro`: 설정 > 사용자 가이드 > 앱 소개 보기 (spec 006). */
export { AppIntroPage as default } from "@/pages/app-intro";
